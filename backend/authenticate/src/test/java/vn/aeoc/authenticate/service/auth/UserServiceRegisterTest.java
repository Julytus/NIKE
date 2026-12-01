package vn.aeoc.authenticate.service.auth;

import com.github.benmanes.caffeine.cache.Cache;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import vn.aeoc.authenticate.repository.auth.UserRepository;
import vn.aeoc.authenticate.service.RestService;
import vn.aeoc.base.exception.AppException;
import vn.aeoc.base.util.QueryExecutor;
import vn.aeoc.entity.data.mysql.auth.Role;
import vn.aeoc.entity.data.mysql.auth.User;
import vn.aeoc.entity.data.response.TokenResponse;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * TC-07 (plan sua-deadlock-dang-ky §9): đăng ký cấp token bằng `issueForNewUser` (không dọn token hết hạn trong
 * transaction đăng ký), đăng nhập / refresh (`issueTokens`) vẫn dùng `issue`. Mọi phụ thuộc giả lập bằng Mockito.
 */
class UserServiceRegisterTest {
    private static final int NEW_USER_ID = 503;

    private final UserRepository repository = mock(UserRepository.class);
    private final JWTService jwtService = mock(JWTService.class);
    private final RefreshTokenService refreshTokenService = mock(RefreshTokenService.class);
    private final RoleService roleService = mock(RoleService.class);
    private UserService service;

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() {
        service = new UserService(repository, mock(PermissionService.class), jwtService, mock(RestService.class),
                mock(Cache.class), refreshTokenService, roleService, mock(QueryExecutor.class));
        when(jwtService.generateJwt(any())).thenReturn("jwt-test");
    }

    private static User registerRequest() {
        User request = new User();
        request.setName("QA Race");
        request.setEmail("qa-race@nike.local");
        request.setPlainPassword("Admin@123");
        return request;
    }

    private void stubDefaultRole() {
        Role customer = new Role();
        customer.setId(2);
        when(roleService.getDefaultCustomerRole()).thenReturn(customer);
    }

    @Test
    void tc07_registerDungIssueForNewUser() {
        stubDefaultRole();
        when(repository.getUserByEmail("qa-race@nike.local")).thenReturn(null);
        when(repository.insertReturning(any(User.class))).thenAnswer(inv -> {
            User saved = inv.getArgument(0);
            saved.setId(NEW_USER_ID);
            return saved;
        });
        when(refreshTokenService.issueForNewUser(NEW_USER_ID)).thenReturn("refresh-moi");
        when(refreshTokenService.issue(anyInt())).thenThrow(new AssertionError("register không được gọi issue"));

        TokenResponse response = service.register(registerRequest());

        assertEquals("jwt-test", response.getToken());
        assertEquals("refresh-moi", response.getRefreshToken());
        assertEquals(NEW_USER_ID, response.getUserId());
        verify(refreshTokenService).issueForNewUser(NEW_USER_ID);
        verify(refreshTokenService, never()).issue(anyInt());
    }

    @Test
    void tc07_emailDaTonTaiKhongCapToken() {
        stubDefaultRole();
        User existing = new User();
        existing.setId(9);
        when(repository.getUserByEmail("qa-race@nike.local")).thenReturn(existing);

        AppException e = assertThrows(AppException.class, () -> service.register(registerRequest()));

        assertEquals("This email is already registered.", e.getMessage());
        verify(refreshTokenService, never()).issueForNewUser(anyInt());
        verify(refreshTokenService, never()).issue(anyInt());
    }

    @Test
    void tc07_issueTokensDangNhapVanDungIssue() {
        User user = new User();
        user.setId(11);
        user.setEmail("khach1@nike.local");
        user.setRoleId(2);
        when(refreshTokenService.issue(11)).thenReturn("refresh-dang-nhap");

        TokenResponse response = service.issueTokens(user);

        assertEquals("refresh-dang-nhap", response.getRefreshToken());
        assertEquals(11, response.getUserId());
        verify(refreshTokenService).issue(11);
        verify(refreshTokenService, never()).issueForNewUser(anyInt());
    }
}
