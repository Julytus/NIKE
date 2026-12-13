package vn.aeoc.business.testsupport;

import org.jooq.DSLContext;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import vn.aeoc.authenticate.service.auth.UserService;
import vn.aeoc.base.constant.ErrorCode;
import vn.aeoc.base.exception.AppException;
import vn.aeoc.base.util.CommonUtils;
import vn.aeoc.entity.data.mysql.auth.User;

import java.util.Locale;
import java.util.concurrent.TimeUnit;

import static vn.entity.backend.tables.UserApp.USER_APP;

/**
 * Giữ khoá ghi một email trong transaction rồi rollback để tái hiện chắc chắn deadlock khi đăng ký đồng thời
 * (plan sua-loi-dang-ky-trung-email §5.2). Chỉ có ở profile {@code local} / {@code test}.
 */
@Service
@Profile({"local", "test"})
public class HoldEmailService {
    private static final int MIN_HOLD_MS = 100;
    private static final int MAX_HOLD_MS = 5000;

    private final DSLContext dslContext;
    private final UserService userService;
    private final TransactionTemplate transactionTemplate;

    public HoldEmailService(DSLContext dslContext,
                            UserService userService,
                            PlatformTransactionManager transactionManager) {
        this.dslContext = dslContext;
        this.userService = userService;
        this.transactionTemplate = new TransactionTemplate(transactionManager);
    }

    /**
     * Chèn tạm một dòng {@code user_app} trong transaction, ngủ {@code holdMs} mili giây rồi rollback để không để lại
     * dữ liệu. {@code JooqConfig} đã bọc {@code TransactionAwareDataSourceProxy} nên câu chèn dùng chung transaction
     * với {@link TransactionTemplate}.
     */
    public HoldEmailResult hold(String email, Integer holdMs) {
        if (email == null || email.trim().isEmpty()) {
            throw new AppException(ErrorCode.BAD_REQUEST, "Email is required");
        }
        if (holdMs == null || holdMs < MIN_HOLD_MS || holdMs > MAX_HOLD_MS) {
            throw new AppException(ErrorCode.BAD_REQUEST, "holdMs must be between 100 and 5000");
        }

        String normalizedEmail = email.trim().toLowerCase(Locale.ROOT);
        User existing = userService.getUserByEmail(normalizedEmail);
        if (existing != null && CommonUtils.NVL(existing.getId()) > 0) {
            throw new AppException(ErrorCode.EMAIL_EXISTS);
        }

        Long heldMs = transactionTemplate.execute(status -> {
            dslContext.insertInto(USER_APP)
                    .set(USER_APP.NAME, "hold")
                    .set(USER_APP.EMAIL, normalizedEmail)
                    .execute();

            long startNanos = System.nanoTime();
            long targetNanos = TimeUnit.MILLISECONDS.toNanos(holdMs);
            long remainingNanos = targetNanos;
            while (remainingNanos > 0) {
                long sleepMillis = remainingNanos / 1_000_000L;
                int sleepNanos = (int) (remainingNanos % 1_000_000L);
                try {
                    Thread.sleep(sleepMillis, sleepNanos);
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    break;
                }
                remainingNanos = targetNanos - (System.nanoTime() - startNanos);
            }

            long elapsedMs = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - startNanos);
            status.setRollbackOnly();
            return elapsedMs;
        });

        return new HoldEmailResult(normalizedEmail, heldMs == null ? 0L : heldMs, true);
    }
}
