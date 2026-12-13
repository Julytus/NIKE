package vn.aeoc.authenticate.service.auth;

import com.github.benmanes.caffeine.cache.Cache;
import org.mindrot.jbcrypt.BCrypt;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.aeoc.authenticate.repository.auth.UserRepository;
import vn.aeoc.authenticate.service.cache.CacheKeyFactory;
import vn.aeoc.base.config.extention.paging.Page;
import vn.aeoc.base.config.extention.paging.Pageable;
import vn.aeoc.base.constant.ErrorCode;
import vn.aeoc.base.exception.AppException;
import vn.aeoc.base.service.BaseService;
import vn.aeoc.base.util.QueryExecutor;
import vn.aeoc.entity.data.mysql.auth.Role;
import vn.aeoc.entity.data.mysql.auth.RoleOption;
import vn.aeoc.entity.data.mysql.auth.User;
import vn.aeoc.entity.data.mysql.auth.UserAdminView;

import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.regex.Pattern;

/**
 * Quản lý người dùng (plan quan-ly-nguoi-dung §5): danh sách, tạo tài khoản nhân viên, sửa tên / SĐT / chức vụ,
 * khoá / mở khoá. Plan §5.6 yêu cầu backend tự kiểm dữ liệu và trả message nguyên văn (API dùng được không qua FE).
 * Luật operator: người gọi không phải operator thì không gán chức vụ operator, không sửa / khoá tài khoản operator.
 * Không ai tự đổi chức vụ hay tự khoá, nên luôn còn ít nhất một operator hoạt động.
 */
@Service
public class UserAdminService extends BaseService<UserRepository, User, Integer> {
    static final String NAME_REQUIRED = "Please enter a full name.";
    static final String NAME_TOO_LONG = "Name must be at most 100 characters.";
    static final String EMAIL_INVALID = "Please enter a valid email address.";
    static final String PHONE_INVALID = "Enter a valid 10-digit phone number starting with 0.";
    static final String ROLE_INVALID = "Please choose a valid role.";
    static final String PASSWORD_LENGTH = "Password must be 8 to 72 characters.";
    static final String OWN_ROLE = "You can't change your own role.";
    static final String OWN_LOCK = "You can't lock your own account.";
    static final String OPERATOR_ONLY = "Only administrators can manage administrator accounts.";
    static final String NOT_FOUND = "Account not found.";

    private static final int MAX_LIMIT = 100;
    private static final Pattern EMAIL = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");
    private static final Pattern PHONE = Pattern.compile("^0\\d{9}$");
    private static final Pattern PHONE_SEPARATORS = Pattern.compile("[\\s.\\-]");

    private final RoleService roleService;
    private final RefreshTokenService refreshTokenService;
    private final Cache<String, Object> authCache;

    public UserAdminService(UserRepository repository,
                            RoleService roleService,
                            RefreshTokenService refreshTokenService,
                            @Qualifier("authCache") Cache<String, Object> authCache,
                            QueryExecutor queryExecutor) {
        super(repository, queryExecutor);
        this.roleService = roleService;
        this.refreshTokenService = refreshTokenService;
        this.authCache = authCache;
    }

    public Page<UserAdminView> list(String keyword, Integer roleId, String status, Pageable pageable) {
        if (pageable.getPage() == null || pageable.getPage() <= 0) pageable.setPage(1);
        if (pageable.getLimit() == null || pageable.getLimit() <= 0) pageable.setLimit(Pageable.DEFAULT_LIMIT);
        if (pageable.getLimit() > MAX_LIMIT) pageable.setLimit(MAX_LIMIT);
        Page<User> page = pageQuery(pageable,
                () -> repository.listAdmin(keyword, roleId, status, pageable),
                () -> repository.countAdmin(keyword, roleId, status));
        // User bỏ field null khi ra JSON và có field không được lộ → đổi sang UserAdminView.
        return new Page<>(page.getTotal(), page.getPage(),
                page.getItems().stream().map(UserAdminView::of).toList());
    }

    public List<RoleOption> roleOptions() {
        return roleService.listOptions();
    }

    @Transactional
    public UserAdminView create(User actor, User request) {
        if (request == null) throw new AppException(ErrorCode.BAD_REQUEST);
        String name = normalizeName(request.getName());
        String email = normalizeEmail(request.getEmail());
        String phone = normalizePhone(request.getPhone());
        Role role = requireRole(request.getRoleId());
        String password = request.getPlainPassword();
        if (password == null || password.length() < 8 || password.length() > 72) {
            throw new AppException(ErrorCode.BAD_REQUEST, PASSWORD_LENGTH);
        }
        checkOperatorRule(actor, isOperator(role.getIsOperator()), false);
        if (repository.existsEmail(email)) throw new AppException(ErrorCode.EMAIL_EXISTS);
        if (phone != null && repository.existsPhone(phone, null)) throw new AppException(ErrorCode.DUPLICATED_USER);

        // Field do server quản lý: không lấy từ client.
        User user = new User();
        user.setName(name);
        user.setEmail(email);
        user.setPhone(phone);
        user.setRoleId(role.getId());
        user.setPassword(BCrypt.hashpw(password, BCrypt.gensalt()));
        user.setHasPassword(1);
        user.setActive(1);
        user.setFirstTime(1);
        User saved;
        try {
            saved = insert(user);
        } catch (RuntimeException e) {
            throw translateDuplicate(e);
        }
        return UserAdminView.of(repository.getUserById(saved.getId()));
    }

    @Transactional
    public UserAdminView update(User actor, Integer id, User request) {
        User current = requireUser(id);
        if (request == null) throw new AppException(ErrorCode.BAD_REQUEST);
        String name = normalizeName(request.getName());
        String phone = normalizePhone(request.getPhone());
        Role role = requireRole(request.getRoleId());
        if (Objects.equals(actor.getId(), current.getId()) && !Objects.equals(role.getId(), current.getRoleId())) {
            throw new AppException(ErrorCode.BAD_REQUEST, OWN_ROLE);
        }
        checkOperatorRule(actor, isOperator(role.getIsOperator()), isOperator(current.getIsOperator()));
        if (phone != null && repository.existsPhone(phone, current.getId())) {
            throw new AppException(ErrorCode.DUPLICATED_USER);
        }

        User changes = new User();
        changes.setId(current.getId());
        changes.setName(name);
        changes.setPhone(phone);
        changes.setRoleId(role.getId());
        try {
            repository.updateProfile(changes);
        } catch (RuntimeException e) {
            throw translateDuplicate(e);
        }
        evict(current.getId());
        return UserAdminView.of(repository.getUserById(current.getId()));
    }

    @Transactional
    public UserAdminView setStatus(User actor, Integer id, User request) {
        Integer active = request == null ? null : request.getActive();
        if (active == null || (active != 0 && active != 1)) throw new AppException(ErrorCode.BAD_REQUEST);
        User current = requireUser(id);
        if (active == 0 && Objects.equals(actor.getId(), current.getId())) {
            throw new AppException(ErrorCode.BAD_REQUEST, OWN_LOCK);
        }
        checkOperatorRule(actor, false, isOperator(current.getIsOperator()));

        repository.setActive(current.getId(), active);
        if (active == 0) {
            // Khoá: thu hồi mọi phiên (refresh token); access token còn hạn bị JwtAuthenticationFilter chặn.
            refreshTokenService.revokeAll(current.getId());
        }
        evict(current.getId());
        return UserAdminView.of(repository.getUserById(current.getId()));
    }

    /**
     * Người gọi không phải operator mà chức vụ đích là operator, hoặc tài khoản đang sửa có chức vụ operator → 403.
     */
    static void checkOperatorRule(User actor, boolean targetRoleIsOperator, boolean targetUserIsOperator) {
        if (isOperator(actor.getIsOperator())) return;
        if (targetRoleIsOperator || targetUserIsOperator) {
            throw new AppException(ErrorCode.FORBIDDEN, OPERATOR_ONLY);
        }
    }

    private User requireUser(Integer id) {
        User user = id == null ? null : repository.getUserById(id);
        if (user == null || user.getId() == null) throw new AppException(ErrorCode.DATA_NOT_FOUND, NOT_FOUND);
        return user;
    }

    private Role requireRole(Integer roleId) {
        Role role = roleId == null ? null : roleService.getById(roleId);
        if (role == null || role.getId() == null) throw new AppException(ErrorCode.BAD_REQUEST, ROLE_INVALID);
        return role;
    }

    private void evict(Integer userId) {
        authCache.invalidate(CacheKeyFactory.authUser(userId));
    }

    private static boolean isOperator(Integer flag) {
        return Integer.valueOf(1).equals(flag);
    }

    private static String normalizeName(String raw) {
        String name = raw == null ? "" : raw.trim();
        if (name.isEmpty()) throw new AppException(ErrorCode.BAD_REQUEST, NAME_REQUIRED);
        if (name.length() > 100) throw new AppException(ErrorCode.BAD_REQUEST, NAME_TOO_LONG);
        return name;
    }

    private static String normalizeEmail(String raw) {
        String email = raw == null ? "" : raw.trim().toLowerCase(Locale.ROOT);
        if (email.isEmpty() || email.length() > 255 || !EMAIL.matcher(email).matches()) {
            throw new AppException(ErrorCode.BAD_REQUEST, EMAIL_INVALID);
        }
        return email;
    }

    /** Bỏ khoảng trắng / "." / "-"; rỗng → null; có giá trị thì phải là 10 số bắt đầu bằng 0. */
    private static String normalizePhone(String raw) {
        if (raw == null) return null;
        String phone = PHONE_SEPARATORS.matcher(raw).replaceAll("");
        if (phone.isEmpty()) return null;
        if (!PHONE.matcher(phone).matches()) throw new AppException(ErrorCode.BAD_REQUEST, PHONE_INVALID);
        return phone;
    }

    /** Hai request cùng lúc vượt qua bước kiểm trùng → unique index của DB chặn; đổi sang message trùng. */
    private static RuntimeException translateDuplicate(RuntimeException e) {
        for (Throwable cause = e; cause != null; cause = cause.getCause()) {
            String msg = cause.getMessage();
            if (msg != null && msg.contains("Duplicate entry")) {
                return new AppException(msg.contains("user_app_phone_uindex")
                        ? ErrorCode.DUPLICATED_USER : ErrorCode.EMAIL_EXISTS);
            }
        }
        return e;
    }
}
