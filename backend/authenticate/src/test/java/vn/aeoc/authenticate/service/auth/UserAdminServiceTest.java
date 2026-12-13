package vn.aeoc.authenticate.service.auth;

import com.github.benmanes.caffeine.cache.Cache;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mindrot.jbcrypt.BCrypt;
import org.mockito.ArgumentCaptor;
import vn.aeoc.authenticate.repository.auth.UserRepository;
import vn.aeoc.authenticate.service.cache.CacheKeyFactory;
import vn.aeoc.base.exception.AppException;
import vn.aeoc.base.util.QueryExecutor;
import vn.aeoc.entity.data.mysql.auth.Role;
import vn.aeoc.entity.data.mysql.auth.User;
import vn.aeoc.entity.data.mysql.auth.UserAdminView;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Plan quan-ly-nguoi-dung §9 TC-13 (tạo: chuẩn hoá + băm + trùng email), TC-14 (khoá / mở khoá), TC-15 (luật operator).
 * Mọi phụ thuộc giả lập bằng Mockito.
 */
class UserAdminServiceTest {
    private static final int ACTOR_ID = 1;
    private static final int TARGET_ID = 7;
    private static final int STAFF_ROLE = 2;
    private static final int OPERATOR_ROLE = 1;

    private final UserRepository repository = mock(UserRepository.class);
    private final RoleService roleService = mock(RoleService.class);
    private final RefreshTokenService refreshTokenService = mock(RefreshTokenService.class);
    @SuppressWarnings("unchecked")
    private final Cache<String, Object> authCache = mock(Cache.class);
    private UserAdminService service;

    @BeforeEach
    void setUp() {
        service = new UserAdminService(repository, roleService, refreshTokenService, authCache,
                new QueryExecutor(Runnable::run));
        when(roleService.getById(STAFF_ROLE)).thenReturn(role(STAFF_ROLE, 0));
        when(roleService.getById(OPERATOR_ROLE)).thenReturn(role(OPERATOR_ROLE, 1));
        when(repository.getUserById(anyInt())).thenAnswer(inv -> user(inv.getArgument(0), STAFF_ROLE, 0));
    }

    private static Role role(int id, int isOperator) {
        Role role = new Role();
        role.setId(id);
        role.setIsOperator(isOperator);
        return role;
    }

    private static User user(int id, int roleId, int isOperator) {
        User user = new User();
        user.setId(id);
        user.setName("QA");
        user.setEmail("qa" + id + "@nike.local");
        user.setRoleId(roleId);
        user.setIsOperator(isOperator);
        user.setActive(1);
        return user;
    }

    private static User operator() {
        return user(ACTOR_ID, OPERATOR_ROLE, 1);
    }

    private static User createRequest() {
        User request = new User();
        request.setName("  Linh Tran ");
        request.setEmail(" Linh.Tran@NIKE.local ");
        request.setPhone("090.123.4567");
        request.setRoleId(STAFF_ROLE);
        request.setPlainPassword("Staff@2026");
        return request;
    }

    private static User status(int active) {
        User request = new User();
        request.setActive(active);
        return request;
    }

    // ===== TC-13 =====

    @Test
    void tc13_createChuanHoaVaBamMatKhau() {
        when(repository.insertReturning(any(User.class))).thenAnswer(inv -> {
            User saved = inv.getArgument(0);
            saved.setId(42);
            return saved;
        });

        UserAdminView view = service.create(operator(), createRequest());

        ArgumentCaptor<User> captor = ArgumentCaptor.forClass(User.class);
        verify(repository).insertReturning(captor.capture());
        User inserted = captor.getValue();
        assertThat(inserted.getName()).isEqualTo("Linh Tran");
        assertThat(inserted.getEmail()).isEqualTo("linh.tran@nike.local");
        assertThat(inserted.getPhone()).isEqualTo("0901234567");
        assertThat(inserted.getRoleId()).isEqualTo(STAFF_ROLE);
        assertThat(BCrypt.checkpw("Staff@2026", inserted.getPassword())).isTrue();
        assertThat(inserted.getActive()).isEqualTo(1);
        assertThat(inserted.getHasPassword()).isEqualTo(1);
        assertThat(inserted.getFirstTime()).isEqualTo(1);
        assertThat(view.getId()).isEqualTo(42);
    }

    @Test
    void tc13_emailDaCoThiKhongInsert() {
        when(repository.existsEmail("linh.tran@nike.local")).thenReturn(true);

        assertThatThrownBy(() -> service.create(operator(), createRequest()))
                .isInstanceOf(AppException.class)
                .hasMessage("This email is already registered.");
        verify(repository, never()).insertReturning(any());
    }

    @Test
    void tc13_insertTrungIndexEmailCungMessage() {
        when(repository.insertReturning(any(User.class))).thenThrow(new org.springframework.dao.DuplicateKeyException(
                "Duplicate entry 'linh.tran@nike.local' for key 'user_app.user_app_email_uindex'"));

        assertThatThrownBy(() -> service.create(operator(), createRequest()))
                .isInstanceOf(AppException.class)
                .hasMessage("This email is already registered.");
    }

    @Test
    void tc13_insertTrungIndexSdtMessageSdt() {
        when(repository.insertReturning(any(User.class))).thenThrow(new org.springframework.dao.DuplicateKeyException(
                "Duplicate entry '0901234567' for key 'user_app.user_app_phone_uindex'"));

        assertThatThrownBy(() -> service.create(operator(), createRequest()))
                .isInstanceOf(AppException.class)
                .hasMessage("This phone number is already registered.");
    }

    // ===== TC-14 =====

    @Test
    void tc14_khoaThuHoiTokenVaXoaCache() {
        UserAdminView view = service.setStatus(operator(), TARGET_ID, status(0));

        verify(repository, times(1)).setActive(TARGET_ID, 0);
        verify(refreshTokenService, times(1)).revokeAll(TARGET_ID);
        verify(authCache, times(1)).invalidate(CacheKeyFactory.authUser(TARGET_ID));
        assertThat(view.getId()).isEqualTo(TARGET_ID);
    }

    @Test
    void tc14_khongTuKhoaChinhMinh() {
        assertThatThrownBy(() -> service.setStatus(operator(), ACTOR_ID, status(0)))
                .isInstanceOf(AppException.class)
                .hasMessage("You can't lock your own account.")
                .extracting(e -> ((AppException) e).getStatusCode()).isEqualTo(400);
        verify(repository, never()).setActive(anyInt(), anyInt());
        verify(refreshTokenService, never()).revokeAll(anyInt());
    }

    @Test
    void tc14_moKhoaKhongXoaRefreshToken() {
        service.setStatus(operator(), TARGET_ID, status(1));

        verify(repository).setActive(TARGET_ID, 1);
        verify(refreshTokenService, never()).revokeAll(anyInt());
        verify(authCache).invalidate(CacheKeyFactory.authUser(TARGET_ID));
    }

    @Test
    void tc14_activeKhac01() {
        assertThatThrownBy(() -> service.setStatus(operator(), TARGET_ID, status(2)))
                .isInstanceOf(AppException.class)
                .hasMessage("Invalid request");
        verify(repository, never()).setActive(anyInt(), anyInt());
    }

    @Test
    void tc14_khongCoTaiKhoan404() {
        when(repository.getUserById(999)).thenReturn(new User());

        assertThatThrownBy(() -> service.setStatus(operator(), 999, status(0)))
                .isInstanceOf(AppException.class)
                .hasMessage("Account not found.")
                .extracting(e -> ((AppException) e).getStatusCode()).isEqualTo(404);
    }

    @Test
    void doiChucVuCuaChinhMinh400() {
        User request = new User();
        request.setName("Administrator");
        request.setRoleId(STAFF_ROLE);
        when(repository.getUserById(ACTOR_ID)).thenReturn(operator());

        assertThatThrownBy(() -> service.update(operator(), ACTOR_ID, request))
                .isInstanceOf(AppException.class)
                .hasMessage("You can't change your own role.");
        verify(repository, never()).updateProfile(any());
    }

    // ===== TC-15: bảng quyết định luật operator =====

    @ParameterizedTest(name = "actor operator={0}, gán operator={1}, đích operator={2} → 403={3}")
    @CsvSource({
            "1, true,  false, false",
            "1, false, true,  false",
            "1, false, false, false",
            "0, true,  false, true",
            "0, false, true,  true",
            "0, false, false, false",
    })
    void tc15_luatOperator(int actorOperator, boolean targetRole, boolean targetUser, boolean forbidden) {
        User actor = user(5, actorOperator == 1 ? OPERATOR_ROLE : 9, actorOperator);
        if (forbidden) {
            assertThatThrownBy(() -> UserAdminService.checkOperatorRule(actor, targetRole, targetUser))
                    .isInstanceOf(AppException.class)
                    .hasMessage("Only administrators can manage administrator accounts.")
                    .extracting(e -> ((AppException) e).getStatusCode()).isEqualTo(403);
        } else {
            assertThatCode(() -> UserAdminService.checkOperatorRule(actor, targetRole, targetUser))
                    .doesNotThrowAnyException();
        }
    }

    @Test
    void tc15_nguoiThuongKhoaOperatorBiChanKhongGhi() {
        User manager = user(5, 9, 0);
        when(repository.getUserById(ACTOR_ID)).thenReturn(operator());

        assertThatThrownBy(() -> service.setStatus(manager, ACTOR_ID, status(0)))
                .isInstanceOf(AppException.class)
                .hasMessage("Only administrators can manage administrator accounts.");
        verify(repository, never()).setActive(anyInt(), anyInt());
        verify(authCache, never()).invalidate(eq(CacheKeyFactory.authUser(ACTOR_ID)));
    }
}
