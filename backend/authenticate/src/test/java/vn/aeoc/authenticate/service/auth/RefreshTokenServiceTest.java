package vn.aeoc.authenticate.service.auth;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import vn.aeoc.authenticate.repository.auth.RefreshTokenRepository;
import vn.aeoc.base.util.QueryExecutor;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.HexFormat;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

/**
 * TC-05, TC-06 (plan sua-deadlock-dang-ky §9): đường cấp refresh token. `issue` (đăng nhập / refresh) vẫn dọn token
 * hết hạn trước khi chèn; `issueForNewUser` (đăng ký) chỉ chèn, tránh gap lock cuối index `refresh_token.user_id`.
 */
class RefreshTokenServiceTest {
    private static final Duration TTL = Duration.ofDays(30);
    private static final int TTL_SECONDS = (int) TTL.toSeconds();

    private final RefreshTokenRepository repository = mock(RefreshTokenRepository.class);
    private final RefreshTokenService service =
            new RefreshTokenService(repository, mock(QueryExecutor.class), TTL);

    @Test
    void tc05_issueVanDonTokenHetHanTruocKhiChen() throws Exception {
        String token = service.issue(7);

        InOrder order = inOrder(repository);
        order.verify(repository).deleteExpiredByUserId(7);
        ArgumentCaptor<String> hash = ArgumentCaptor.forClass(String.class);
        order.verify(repository).insert(eq(7), hash.capture(), eq(TTL_SECONDS));
        assertEquals(43, token.length());
        assertEquals(64, hash.getValue().length());
        assertEquals(sha256(token), hash.getValue());
    }

    @Test
    void tc06_issueForNewUserChiChenKhongDon() throws Exception {
        String first = service.issueForNewUser(7);
        String second = service.issueForNewUser(7);

        verify(repository, never()).deleteExpiredByUserId(anyInt());
        verify(repository, never()).deleteByUserId(anyInt());
        ArgumentCaptor<String> hashes = ArgumentCaptor.forClass(String.class);
        verify(repository, times(2)).insert(eq(7), hashes.capture(), eq(TTL_SECONDS));
        assertNotEquals(first, second);
        assertEquals(43, first.length());
        assertEquals(sha256(first), hashes.getAllValues().get(0));
        assertEquals(sha256(second), hashes.getAllValues().get(1));
    }

    private static String sha256(String value) throws Exception {
        return HexFormat.of().formatHex(
                MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
    }
}
