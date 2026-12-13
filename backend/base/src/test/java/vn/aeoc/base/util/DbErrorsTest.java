package vn.aeoc.base.util;

import org.junit.jupiter.api.Test;

import java.sql.SQLException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatObject;

/**
 * Plan sua-loi-dang-ky-trung-email §9: TC-08 ({@link DbErrors}).
 */
class DbErrorsTest {

    @Test
    void tc08_isDeadlockVoiMa1213HoacSqlState40001() {
        assertThat(DbErrors.isDeadlock(new SQLException("Deadlock", "40001", 1213))).isTrue();
        assertThat(DbErrors.isDeadlock(new SQLException("Serialization failure", "40001", 0))).isTrue();
        assertThat(DbErrors.isDeadlock(new SQLException("Deadlock vendor code", "HY000", 1213))).isTrue();
    }

    @Test
    void tc08_timSqlExceptionOCauseCap2() {
        SQLException nested = new SQLException("Deadlock nested", "40001", 1213);
        RuntimeException outer = new RuntimeException("outer", new IllegalStateException("mid", nested));

        assertThatObject(DbErrors.findSqlException(outer)).isSameAs(nested);
        assertThat(DbErrors.isDeadlock(outer)).isTrue();
    }

    @Test
    void tc08_khongPhaiDeadlockVoiLoiKhacHoacNull() {
        assertThat(DbErrors.isDeadlock(new SQLException("Lock wait timeout", "HY000", 1205))).isFalse();
        assertThat(DbErrors.isDeadlock(new SQLException("Duplicate entry", "23000", 1062))).isFalse();
        assertThat(DbErrors.isDeadlock(new RuntimeException("no sql cause"))).isFalse();
        assertThatObject(DbErrors.findSqlException(new RuntimeException("no sql cause"))).isNull();
        assertThat(DbErrors.isDeadlock(null)).isFalse();
        assertThatObject(DbErrors.findSqlException(null)).isNull();
    }

    @Test
    void tc08_chuoiCauseVongLapKhongTreo() {
        RuntimeException first = new RuntimeException("first");
        RuntimeException second = new RuntimeException("second", first);
        first.initCause(second);

        assertThatObject(DbErrors.findSqlException(first)).isNull();
        assertThat(DbErrors.isDeadlock(first)).isFalse();
    }
}
