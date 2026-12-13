package vn.aeoc.business.account.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import vn.aeoc.authenticate.service.auth.UserService;
import vn.aeoc.base.constant.ErrorCode;
import vn.aeoc.base.exception.AppException;
import vn.aeoc.base.util.CommonUtils;
import vn.aeoc.base.util.DbErrors;
import vn.aeoc.entity.data.mysql.auth.User;
import vn.aeoc.entity.data.response.CheckEmailResponse;
import vn.aeoc.entity.data.response.TokenResponse;

import java.util.Locale;

@Slf4j
@Service
public class AccountService {
    /** Số lần chạy tối đa khi đăng ký gặp deadlock (1 lần đầu + tối đa 2 lần thử lại). */
    static final int MAX_REGISTER_ATTEMPTS = 3;
    /** Cùng giới hạn độ dài email với {@code /account/register} (cột user_app.email). */
    static final int EMAIL_MAX_LENGTH = 255;
    static final String MSG_EMAIL_EMPTY = "Please enter your email.";
    static final String MSG_EMAIL_INVALID = "Please enter a valid email address.";

    private final UserService userService;

    public AccountService(UserService userService) {
        this.userService = userService;
    }

    /**
     * Đăng ký tài khoản mới; thử lại khi InnoDB chọn transaction làm nạn nhân deadlock (mã 1213 / SQLState 40001).
     * Vòng thử lại phải nằm ở đây (ngoài {@code @Transactional} của {@link UserService#register}): sau deadlock
     * MySQL đã rollback transaction nên không thể chạy lại trong cùng transaction; mỗi lần gọi qua proxy Spring
     * là một transaction mới. Không thêm {@code @Transactional} vào {@link AccountService}.
     */
    public TokenResponse register(User request) {
        String rawEmail = request == null ? null : request.getEmail();
        String email = rawEmail == null ? "" : rawEmail.trim().toLowerCase(Locale.ROOT);
        for (int attempt = 1; ; attempt++) {
            try {
                return userService.register(request);
            } catch (RuntimeException e) {
                if (DbErrors.isDeadlock(e) && attempt < MAX_REGISTER_ATTEMPTS) {
                    log.warn("Đăng ký gặp deadlock, thử lại lần {}/{}: email={}",
                            attempt, MAX_REGISTER_ATTEMPTS - 1, email);
                    continue;
                }
                throw e;
            }
        }
    }

    /**
     * Email đã có tài khoản chưa (plan dang-nhap-nike §5.1) — bước 1 của trang /signin.
     * Chuẩn hoá trim + chữ thường; trống → "Please enter your email."; không có @ hoặc > 255 ký tự →
     * "Please enter a valid email address.". Tài khoản bị khoá vẫn tính là đã có. Chỉ đọc DB.
     */
    public CheckEmailResponse checkEmail(User request) {
        String raw = request == null ? null : request.getEmail();
        String email = raw == null ? "" : raw.trim().toLowerCase(Locale.ROOT);
        if (email.isEmpty()) {
            throw new AppException(ErrorCode.BAD_REQUEST, MSG_EMAIL_EMPTY);
        }
        if (!email.contains("@") || email.length() > EMAIL_MAX_LENGTH) {
            throw new AppException(ErrorCode.BAD_REQUEST, MSG_EMAIL_INVALID);
        }
        User user = userService.getUserByEmail(email);
        boolean exists = user != null && CommonUtils.NVL(user.getId()) > 0;
        return new CheckEmailResponse(email, exists);
    }

    /** Thông tin tài khoản đang đăng nhập (plan go-lut §5.2): không trả mật khẩu, không còn trường gói. */
    public User me(Integer userId) {
        if (userId == null || userId <= 0) {
            throw new AppException(ErrorCode.LOGIN);
        }
        User user = userService.getUserById(userId);
        if (user == null || user.getId() == null) {
            throw new AppException(ErrorCode.LOGIN);
        }
        if (CommonUtils.NVL(user.getActive()) != 1) {
            throw new AppException(ErrorCode.LOCK_ACCOUNT);
        }
        User result = new User();
        result.setId(user.getId());
        result.setIsOperator(CommonUtils.NVL(user.getIsOperator()));
        result.setRoleId(user.getRoleId());
        result.setRoleName(user.getRoleName());
        result.setName(user.getName());
        result.setEmail(user.getEmail());
        result.setHasPassword(userService.hasPassword(userId) ? 1 : 0);
        result.setActive(user.getActive());
        result.setFirstTime(CommonUtils.NVL(user.getFirstTime()));
        return result;
    }
}
