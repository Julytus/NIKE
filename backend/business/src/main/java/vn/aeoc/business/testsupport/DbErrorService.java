package vn.aeoc.business.testsupport;

import org.jooq.DSLContext;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;
import vn.aeoc.base.constant.ErrorCode;
import vn.aeoc.base.exception.AppException;

/**
 * Thực thi câu SQL gây lỗi CSDL thật trên MySQL để kiểm thử {@code GlobalExceptionHandler}
 * (plan sua-loi-csdl-tim-kiem §5.2). Chỉ có ở profile {@code local} / {@code test}.
 */
@Service
@Profile({"local", "test"})
public class DbErrorService {
    private static final String SQL_DEADLOCK =
            "SIGNAL SQLSTATE '40001' SET MYSQL_ERRNO = 1213, "
                    + "MESSAGE_TEXT = 'Deadlock found when trying to get lock; try restarting transaction'";
    private static final String SQL_LOCK_TIMEOUT =
            "SIGNAL SQLSTATE 'HY000' SET MYSQL_ERRNO = 1205, "
                    + "MESSAGE_TEXT = 'Lock wait timeout exceeded; try restarting transaction'";
    private static final String SQL_CONSTRAINT =
            "SIGNAL SQLSTATE '23000' SET MYSQL_ERRNO = 1062, "
                    + "MESSAGE_TEXT = 'Duplicate entry ''test'' for key ''uk_test_support'''";
    private static final String SQL_OTHER = "SELECT * FROM test_support_missing_table";

    private final DSLContext dslContext;

    public DbErrorService(DSLContext dslContext) {
        this.dslContext = dslContext;
    }

    /**
     * Gây lỗi CSDL thật tương ứng {@code kind}; không bắt exception để {@code GlobalExceptionHandler} xử lý.
     */
    public void trigger(String kind) {
        if (kind == null) {
            throw new AppException(ErrorCode.BAD_REQUEST, "Unknown kind: null");
        }
        switch (kind) {
            case "DEADLOCK" -> dslContext.execute(SQL_DEADLOCK);
            case "LOCK_TIMEOUT" -> dslContext.execute(SQL_LOCK_TIMEOUT);
            case "CONSTRAINT" -> dslContext.execute(SQL_CONSTRAINT);
            case "OTHER" -> dslContext.fetch(SQL_OTHER);
            default -> throw new AppException(ErrorCode.BAD_REQUEST, "Unknown kind: " + kind);
        }
    }
}
