package vn.aeoc.base.util;

import java.sql.SQLException;
import java.util.Collections;
import java.util.IdentityHashMap;
import java.util.Set;

/**
 * Tiện ích tra cứu và nhận diện lỗi CSDL trong chuỗi {@code cause} của ngoại lệ
 * (plan sua-loi-dang-ky-trung-email §7).
 */
public final class DbErrors {
    private static final int MYSQL_ERRNO_DEADLOCK = 1213;
    private static final String SQLSTATE_SERIALIZATION_FAILURE = "40001";

    private DbErrors() {
    }

    /**
     * Tìm {@link SQLException} đầu tiên trong chuỗi {@code cause} (kể cả chính {@code ex}), tránh vòng lặp.
     */
    public static SQLException findSqlException(Throwable ex) {
        Set<Throwable> visited = Collections.newSetFromMap(new IdentityHashMap<>());
        Throwable current = ex;
        while (current != null && visited.add(current)) {
            if (current instanceof SQLException sqlEx) {
                return sqlEx;
            }
            current = current.getCause();
        }
        return null;
    }

    /**
     * Trả {@code true} khi chuỗi nguyên nhân chứa {@link SQLException} deadlock
     * (mã MySQL 1213 hoặc SQLState {@code 40001}). Không khớp lock wait timeout (1205).
     */
    public static boolean isDeadlock(Throwable ex) {
        SQLException sqlEx = findSqlException(ex);
        if (sqlEx == null) {
            return false;
        }
        return sqlEx.getErrorCode() == MYSQL_ERRNO_DEADLOCK
                || SQLSTATE_SERIALIZATION_FAILURE.equals(sqlEx.getSQLState());
    }
}
