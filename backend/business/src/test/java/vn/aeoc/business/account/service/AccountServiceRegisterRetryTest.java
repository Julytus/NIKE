package vn.aeoc.business.account.service;

import org.jooq.exception.DataAccessException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import vn.aeoc.authenticate.service.auth.UserService;
import vn.aeoc.base.constant.ErrorCode;
import vn.aeoc.base.exception.AppException;
import vn.aeoc.entity.data.mysql.auth.User;
import vn.aeoc.entity.data.response.TokenResponse;

import java.sql.SQLException;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Plan sua-loi-dang-ky-trung-email §9: TC-05, TC-06, TC-07 ({@link AccountService#register}).
 */
class AccountServiceRegisterRetryTest {
    private UserService userService;
    private AccountService service;

    @BeforeEach
    void setUp() {
        userService = mock(UserService.class);
        service = new AccountService(userService);
    }

    private static User registerRequest(String email) {
        User user = new User();
        user.setName("QA User");
        user.setEmail(email);
        user.setPlainPassword("Admin@123");
        return user;
    }

    private static DataAccessException deadlockException(String message) {
        return new DataAccessException(
                message,
                new SQLException("Deadlock found when trying to get lock", "40001", 1213));
    }

    @Test
    void tc05_deadlockMotLanThuLaiThanhCong() {
        User request = registerRequest(" Retry1@nike.local ");
        TokenResponse expected = new TokenResponse("jwt-2", "rt-2", 42);
        when(userService.register(any()))
                .thenThrow(deadlockException("Deadlock"))
                .thenReturn(expected);

        TokenResponse result = service.register(request);

        assertThat(result).isSameAs(expected);
        verify(userService, times(2)).register(any());
    }

    @Test
    void tc06_deadlockBaLanLienTiepNemLoiCuoi() {
        User request = registerRequest("retry3@nike.local");
        DataAccessException first = deadlockException("Deadlock #1");
        DataAccessException second = deadlockException("Deadlock #2");
        DataAccessException third = deadlockException("Deadlock #3");
        when(userService.register(any())).thenThrow(first, second, third);

        assertThatThrownBy(() -> service.register(request))
                .isSameAs(third);

        verify(userService, times(3)).register(any());
    }

    static Stream<RuntimeException> nonRetryableErrors() {
        return Stream.of(
                new AppException(ErrorCode.EMAIL_EXISTS),
                new DataAccessException("Lock timeout", new SQLException("Lock wait timeout exceeded", "HY000", 1205)),
                new DataAccessException("Duplicate", new SQLException("Duplicate entry", "23000", 1062)),
                new IllegalStateException("unexpected state")
        );
    }

    @ParameterizedTest
    @MethodSource("nonRetryableErrors")
    void tc07_khongThuLaiVoiLoiKhac(RuntimeException error) {
        User request = registerRequest("other@nike.local");
        when(userService.register(any())).thenThrow(error);

        assertThatThrownBy(() -> service.register(request))
                .isSameAs(error);

        verify(userService, times(1)).register(any());
    }
}
