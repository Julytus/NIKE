package vn.aeoc.authenticate.service.auth;

import com.github.benmanes.caffeine.cache.Cache;
import com.google.gson.Gson;
import lombok.extern.slf4j.Slf4j;
import org.apache.commons.lang3.StringUtils;
import org.mindrot.jbcrypt.BCrypt;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.aeoc.authenticate.repository.auth.UserRepository;
import vn.aeoc.authenticate.service.RestService;
import vn.aeoc.authenticate.service.cache.CacheKeyFactory;
import vn.aeoc.authenticate.util.PasswordPolicy;
import vn.aeoc.base.constant.ErrorCode;
import vn.aeoc.base.exception.AppException;
import vn.aeoc.base.service.BaseService;
import vn.aeoc.base.util.CommonUtils;
import vn.aeoc.base.util.QueryExecutor;
import vn.aeoc.entity.data.mysql.auth.Role;
import vn.aeoc.entity.data.mysql.auth.User;
import vn.aeoc.entity.data.response.TokenResponse;

import java.util.Locale;
import java.util.Set;

import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static vn.aeoc.authenticate.util.SecurityUtils.toSimpleSecurityUser;

/** Đăng nhập, cấp / gia hạn token, đổi / khôi phục mật khẩu, kiểm quyền theo role. */
@Slf4j(topic = "USER-SERVICE")
@Service
public class UserService extends BaseService<UserRepository, User, Integer> {
    private final PermissionService permissionService;
    private final JWTService jwtService;
    private final RestService restService;
    private final Cache<String, Object> authCache;
    private final RefreshTokenService refreshTokenService;
    private final RoleService roleService;

    public UserService(UserRepository repository,
                       PermissionService permissionService,
                       JWTService jwtService,
                       RestService restService,
                       @Qualifier("authCache") Cache<String, Object> authCache,
                       RefreshTokenService refreshTokenService,
                       RoleService roleService,
                       QueryExecutor queryExecutor) {
        super(repository, queryExecutor);
        this.permissionService = permissionService;
        this.jwtService = jwtService;
        this.restService = restService;
        this.authCache = authCache;
        this.refreshTokenService = refreshTokenService;
        this.roleService = roleService;
    }

    public User getUserById(Integer userId) {
        if (CommonUtils.NVL(userId) <= 0) throw new AppException(ErrorCode.LOGIN);
        User cached = (User) authCache.get(CacheKeyFactory.authUser(userId),
                key -> repository.getUserById(userId));
        return copyUser(cached);
    }

    /** Tài khoản đã đặt mật khẩu chưa (mật khẩu không nằm trong cache user). */
    public boolean hasPassword(Integer userId) {
        String hashed = repository.getUserPasswordById(userId);
        return hashed != null && !hashed.isBlank();
    }

    public User getUserByPhone(String phone) {
        return repository.getUserByPhone(phone);
    }

    public User getUserByEmail(String email) {
        return repository.getUserByEmail(email);
    }

    /**
     * Tạo hoặc cập nhật khách demo theo email (plan du-lieu-demo §3 bước 3): đã có thì dùng lại {@code id} và
     * cập nhật các cột nhân khẩu học / trạng thái; chưa có thì chèn mới.
     */
    public User upsertDemoCustomer(User customer) {
        User existing = repository.getUserByEmail(customer.getEmail());
        if (existing != null && existing.getId() != null) {
            customer.setId(existing.getId());
            repository.updateDemoCustomer(customer);
            if (Integer.valueOf(0).equals(customer.getActive())) {
                refreshTokenService.revokeAll(existing.getId());
            }
            evictAuthUser(existing.getId());
            return customer;
        }
        customer.setId(null);
        return insert(customer);
    }

    /** SĐT đã có của các tài khoản không khớp {@code emailKeyword} (dùng khi sinh SĐT khách demo). */
    public Set<String> listPhonesExcludingEmail(String emailKeyword) {
        return repository.listPhonesExcludingEmail(emailKeyword);
    }

    /** Đếm tài khoản theo email chứa {@code emailKeyword} và trạng thái {@code active} (null = tất cả). */
    public long countByEmailContains(String emailKeyword, Integer active) {
        return repository.countByEmailContains(emailKeyword, active);
    }

    /**
     * @return user đăng nhập nếu có quyền {@code action} trên {@code URI}; không có quyền => User rỗng (id null).
     */
    public User checkPermission(Integer userId, String URI, String action) {
        User user = getUserById(userId);
        // Bị khoá => chặn ngay, không chờ access token hết hạn
        if (CommonUtils.NVL(user.getId()) > 0 && CommonUtils.NVL(user.getActive()) != 1) {
            throw new AppException(ErrorCode.LOCK_ACCOUNT);
        }

        Role role = permissionService.getRole(user.getRoleId());
        if (role == null) return new User();
        if (Integer.valueOf(1).equals(role.getIsOperator())) return user;

        if (permissionService.checkPermission(role.getId(), URI, action) <= 0) {
            log.warn("Không có quyền: roleId {}, URI {}, action {}", role.getId(), URI, action);
            return new User();
        }
        return user;
    }

    /** Sai mật khẩu => INVALID_AUTHENTICATION_INFO. */
    public void verifyPassword(User user, User userDb) {
        if (user == null || user.getPlainPassword() == null || userDb.getPassword() == null
                || !BCrypt.checkpw(user.getPlainPassword(), userDb.getPassword())) {
            throw new AppException(ErrorCode.INVALID_AUTHENTICATION_INFO);
        }
    }

    /** Cấp cặp access token (JWT ngắn hạn) + refresh token lưu MySQL (dài hạn). */
    public TokenResponse issueTokens(User userDb) {
        return buildTokens(userDb, refreshTokenService.issue(userDb.getId()));
    }

    private TokenResponse buildTokens(User userDb, String refreshToken) {
        return new TokenResponse(
                jwtService.generateJwt(toSimpleSecurityUser(userDb)),
                refreshToken,
                userDb.getId());
    }

    @Transactional
    public TokenResponse register(User request) {
        // Bước 1: Họ tên
        if (request == null || request.getName() == null) {
            throw new AppException(ErrorCode.BAD_REQUEST, "Please enter your full name.");
        }
        String name = request.getName().trim();
        if (name.isEmpty()) {
            throw new AppException(ErrorCode.BAD_REQUEST, "Please enter your full name.");
        }

        // Bước 2: Email
        if (request.getEmail() == null) {
            throw new AppException(ErrorCode.BAD_REQUEST, "Please enter a valid email address.");
        }
        String email = request.getEmail().trim().toLowerCase(Locale.ROOT);
        if (email.isEmpty() || !email.contains("@")) {
            throw new AppException(ErrorCode.BAD_REQUEST, "Please enter a valid email address.");
        }

        // Bước 3: Mật khẩu
        PasswordPolicy.validate(request.getPlainPassword());

        // Bước 4: Role mặc định khách hàng (is_default = 1 AND is_operator = 0)
        Role defaultRole = roleService.getDefaultCustomerRole();
        if (defaultRole == null || defaultRole.getId() == null) {
            throw new AppException(ErrorCode.REGISTRATION_DISABLED);
        }

        // Bước 5: Kiểm tra email đã tồn tại
        User existingUser = repository.getUserByEmail(email);
        if (existingUser != null && existingUser.getId() != null) {
            throw new AppException(ErrorCode.EMAIL_EXISTS);
        }

        // Bước 6: Tạo user_app mới
        User newUser = new User();
        newUser.setName(name);
        newUser.setEmail(email);
        newUser.setPassword(BCrypt.hashpw(request.getPlainPassword(), BCrypt.gensalt()));
        newUser.setHasPassword(1);
        newUser.setRoleId(defaultRole.getId());
        newUser.setActive(1);
        newUser.setFirstTime(1);

        User savedUser;
        try {
            savedUser = insert(newUser);
        } catch (org.jooq.exception.DataAccessException e) {
            if (isUniqueViolation(e)) {
                throw new AppException(ErrorCode.EMAIL_EXISTS);
            }
            throw e;
        }

        if (savedUser == null) {
            savedUser = newUser;
        }
        if (savedUser.getId() == null) {
            savedUser.setId(newUser.getId());
        }
        if (savedUser.getName() == null) {
            savedUser.setName(newUser.getName());
        }
        if (savedUser.getEmail() == null) {
            savedUser.setEmail(newUser.getEmail());
        }
        if (savedUser.getRoleId() == null) {
            savedUser.setRoleId(newUser.getRoleId());
        }

        // Bước 7: Cấp token. User mới chưa có token để dọn nên bỏ bước xoá token hết hạn (tránh deadlock gap lock)
        return buildTokens(savedUser, refreshTokenService.issueForNewUser(savedUser.getId()));
    }

    private boolean isUniqueViolation(org.jooq.exception.DataAccessException e) {
        if (e instanceof org.jooq.exception.IntegrityConstraintViolationException) {
            return true;
        }
        Throwable cause = e;
        while (cause != null) {
            String name = cause.getClass().getSimpleName();
            if (name.contains("DuplicateKey") || name.contains("IntegrityConstraintViolation")) {
                return true;
            }
            String msg = cause.getMessage();
            if (msg != null && (msg.toLowerCase().contains("duplicate") || msg.contains("Duplicate entry"))) {
                return true;
            }
            cause = cause.getCause();
        }
        return false;
    }

    /** Đổi refresh token cũ (dùng 1 lần) lấy cặp token mới; user bị khoá / xoá => thu hồi mọi phiên. */
    public TokenResponse refresh(String refreshToken) {
        Integer userId = refreshTokenService.consume(refreshToken);
        User user = getUserById(userId);
        if (user == null || CommonUtils.NVL(user.getId()) <= 0 || CommonUtils.NVL(user.getActive()) != 1) {
            refreshTokenService.revokeAll(userId);
            throw new AppException(ErrorCode.REFRESH_TOKEN_INVALID);
        }
        return issueTokens(user);
    }

    public void logout(String refreshToken) {
        refreshTokenService.revoke(refreshToken);
    }

    public User updateUserPassword(Integer id, String oldPassword, String newPassword) {
        if (CommonUtils.NVL(id) <= 0) {
            throw new AppException("Invalid user", BAD_REQUEST.value());
        }
        if (StringUtils.isAnyBlank(oldPassword, newPassword)) {
            throw new AppException("Old and new passwords are required", BAD_REQUEST.value());
        }
        PasswordPolicy.validate(newPassword);
        if (oldPassword.equals(newPassword)) {
            throw new AppException("New password must be different from the old one", BAD_REQUEST.value());
        }

        String currentPassword = repository.getUserPasswordById(id);
        if (StringUtils.isBlank(currentPassword)) {
            throw new AppException("User not found", BAD_REQUEST.value());
        }
        if (!BCrypt.checkpw(oldPassword, currentPassword)) {
            throw new AppException("Old password is incorrect", BAD_REQUEST.value());
        }

        repository.updatePass(id, BCrypt.hashpw(newPassword, BCrypt.gensalt()));
        evictAuthUser(id);
        // Đổi mật khẩu => đăng xuất mọi thiết bị (access token còn lại tự hết hạn)
        refreshTokenService.revokeAll(id);
        return getUserById(id);
    }

    /** Lấy thông tin user từ access token Google (chỉ dùng khi bật system.enabled-google-login). */
    public User authByGoogle(String token) {
        String httpHeaders = String.format("""
                [{"key": "Authorization", "value": "Bearer %s"}]
                """, token);
        try {
            String response = restService.callApiFromPartner(
                    "https://www.googleapis.com/oauth2/v3/userinfo", "GET", null, null, httpHeaders, null);
            return new Gson().fromJson(response, User.class);
        } catch (Exception e) {
            log.error("Lỗi khi gọi Google UserInfo API: {}", e.getMessage(), e);
            throw new AppException(ErrorCode.BAD_REQUEST, "Couldn't verify with Google");
        }
    }

    private void evictAuthUser(Integer userId) {
        if (userId != null) authCache.invalidate(CacheKeyFactory.authUser(userId));
    }

    /** Bản sao để caller sửa thoải mái mà không đụng object trong cache. */
    private static User copyUser(User source) {
        if (source == null) return new User();
        User copy = new User();
        copy.setId(source.getId());
        copy.setIsOperator(source.getIsOperator());
        copy.setRoleId(source.getRoleId());
        copy.setRoleName(source.getRoleName());
        copy.setName(source.getName());
        copy.setAlias(source.getAlias());
        copy.setAvatar(source.getAvatar());
        copy.setPhone(source.getPhone());
        copy.setPhoneVerified(source.getPhoneVerified());
        copy.setEmail(source.getEmail());
        copy.setRegisDate(source.getRegisDate() == null ? null : new java.sql.Timestamp(source.getRegisDate().getTime()));
        copy.setActive(source.getActive());
        copy.setFirstTime(source.getFirstTime());
        copy.setGender(source.getGender());
        return copy;
    }
}
