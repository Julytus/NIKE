package vn.aeoc.base.exception;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import org.jooq.exception.DataAccessException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockHttpServletRequest;
import vn.aeoc.base.constant.ErrorCode;

import java.sql.SQLException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatObject;

/**
 * Plan sua-loi-csdl-tim-kiem §9: TC-12, TC-13 — phân loại {@link DataAccessException} và ghi log đúng mức.
 */
class GlobalExceptionHandlerTest {

    private final GlobalExceptionHandler handler = new GlobalExceptionHandler();
    private final MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/x");

    private Logger logger;
    private ListAppender<ILoggingEvent> appender;

    @BeforeEach
    void setUp() {
        logger = (Logger) LoggerFactory.getLogger(GlobalExceptionHandler.class);
        appender = new ListAppender<>();
        appender.start();
        logger.addAppender(appender);
    }

    @AfterEach
    void tearDown() {
        logger.detachAppender(appender);
        appender.stop();
    }

    @Test
    void tc12_classifyAndStatusForSqlStatesAndVendorCodes() {
        // Luật 1: deadlock 1213, lock timeout 1205, SQLState 40xxx, 08xxx → 503 SERVICE_BUSY
        assertBusy(new DataAccessException("deadlock", new SQLException("Deadlock", "40001", 1213)));
        assertBusy(new DataAccessException("timeout", new SQLException("Lock timeout", "HY000", 1205)));
        assertBusy(new DataAccessException("rollback", new SQLException("Rollback", "40001", 0)));
        assertBusy(new DataAccessException("conn", new SQLException("Comm link failure", "08S01", 0)));

        // Luật 2: SQLState 23xxx (ràng buộc), 22xxx (dữ liệu sai), hoặc MySQL 1364 / 1366 (HY000) → 400 BAD_REQUEST + "Invalid data"
        assertInvalid(new DataAccessException("dup", new SQLException("Duplicate entry", "23000", 1062)));
        assertInvalid(new DataAccessException("trunc", new SQLException("Data too long", "22001", 1406)));
        assertInvalid(new DataAccessException("no default",
                new SQLException("Field 'name' doesn't have a default value", "HY000", 1364)));
        assertInvalid(new DataAccessException("wrong type",
                new SQLException("Incorrect integer value", "HY000", 1366)));

        // Luật 3: lỗi SQL khác → 500 INTERNAL_ERROR, không có field error
        assertOther(new DataAccessException("missing table", new SQLException("Table missing", "42S02", 1146)));
    }

    @Test
    void tc12_findsNestedSqlExceptionAndHandlesMissingOrCyclicCause() {
        SQLException nested = new SQLException("Deadlock nested", "40001", 1213);
        DataAccessException depthTwo = new DataAccessException("outer", new RuntimeException("mid", nested));
        assertThatObject(GlobalExceptionHandler.findSqlException(depthTwo)).isSameAs(nested);
        assertBusy(depthTwo);

        DataAccessException noCause = new DataAccessException("no sql cause");
        assertThatObject(GlobalExceptionHandler.findSqlException(noCause)).isNull();
        assertOther(noCause);

        // Chuỗi cause có vòng lặp không treo vô hạn
        RuntimeException cyclic = new RuntimeException("loop") {
            @Override
            public synchronized Throwable getCause() {
                return this;
            }
        };
        assertThatObject(GlobalExceptionHandler.findSqlException(cyclic)).isNull();
        assertThat(GlobalExceptionHandler.classify(cyclic)).isEqualTo(GlobalExceptionHandler.DbErrorKind.OTHER);
    }

    @Test
    void tc13_logsBusyAsErrorWithStackTrace() {
        DataAccessException ex = new DataAccessException(
                "jooq", new SQLException("Deadlock found", "40001", 1213));

        handler.handleDataAccessException(ex, request);

        assertThat(appender.list).hasSize(1);
        ILoggingEvent event = appender.list.get(0);
        assertThat(event.getLevel()).isEqualTo(Level.ERROR);
        assertThat(event.getThrowableProxy()).isNotNull();
        assertThat(event.getFormattedMessage())
                .isEqualTo("Database error [POST /api/x] sqlState=40001 vendorCode=1213: Deadlock found");
    }

    @Test
    void tc13_logsConstraintAsWarnWithoutStackTrace() {
        DataAccessException ex = new DataAccessException(
                "jooq", new SQLException("Duplicate entry", "23000", 1062));

        handler.handleDataAccessException(ex, request);

        assertThat(appender.list).hasSize(1);
        ILoggingEvent event = appender.list.get(0);
        assertThat(event.getLevel()).isEqualTo(Level.WARN);
        assertThat(event.getThrowableProxy()).isNull();
        assertThat(event.getFormattedMessage())
                .isEqualTo("Database error [POST /api/x] sqlState=23000 vendorCode=1062: Duplicate entry");
    }

    @Test
    void tc13_logsOtherDbErrorAndNullRequestAsErrorWithStackTrace() {
        DataAccessException ex = new DataAccessException(
                "jooq", new SQLException("Table missing", "42S02", 1146));

        handler.handleDataAccessException(ex, request);

        assertThat(appender.list).hasSize(1);
        ILoggingEvent event = appender.list.get(0);
        assertThat(event.getLevel()).isEqualTo(Level.ERROR);
        assertThat(event.getThrowableProxy()).isNotNull();
        assertThat(event.getFormattedMessage())
                .isEqualTo("Database error [POST /api/x] sqlState=42S02 vendorCode=1146: Table missing");

        appender.list.clear();
        handler.handleDataAccessException(new DataAccessException("raw error"), null);

        assertThat(appender.list).hasSize(1);
        ILoggingEvent nullReqEvent = appender.list.get(0);
        assertThat(nullReqEvent.getLevel()).isEqualTo(Level.ERROR);
        assertThat(nullReqEvent.getThrowableProxy()).isNotNull();
        assertThat(nullReqEvent.getFormattedMessage())
                .isEqualTo("Database error [unknown] sqlState=null vendorCode=null: raw error");
    }

    @Test
    void tc13_handleExceptionLogsErrorAndPreservesResponse() {
        ResponseEntity<ApiErrorResponse> res = handler.handleException(new IllegalStateException("boom"), request);

        assertThat(res.getStatusCode().value()).isEqualTo(500);
        assertThat(res.getBody()).isNotNull();
        assertThat(res.getBody().code()).isEqualTo(500);
        assertThat(res.getBody().errorCode()).isEqualTo(ErrorCode.INTERNAL_ERROR.name());
        assertThat(res.getBody().message()).isEqualTo(ErrorCode.INTERNAL_ERROR.message);
        assertThat(res.getBody().error()).isEqualTo("boom");

        assertThat(appender.list).hasSize(1);
        ILoggingEvent event = appender.list.get(0);
        assertThat(event.getLevel()).isEqualTo(Level.ERROR);
        assertThat(event.getThrowableProxy()).isNotNull();
        assertThat(event.getFormattedMessage()).isEqualTo("Unhandled error [POST /api/x]");
    }

    private void assertBusy(DataAccessException ex) {
        assertThat(GlobalExceptionHandler.classify(ex)).isEqualTo(GlobalExceptionHandler.DbErrorKind.BUSY);
        ResponseEntity<ApiErrorResponse> res = handler.handleDataAccessException(ex, request);
        assertThat(res.getStatusCode().value()).isEqualTo(503);
        assertThat(res.getBody()).isNotNull();
        assertThat(res.getBody().code()).isEqualTo(503);
        assertThat(res.getBody().errorCode()).isEqualTo("SERVICE_BUSY");
        assertThat(res.getBody().message()).isEqualTo("The system is busy. Please try again in a moment");
        assertThat(res.getBody().error()).isNull();
    }

    private void assertInvalid(DataAccessException ex) {
        assertThat(GlobalExceptionHandler.classify(ex)).isEqualTo(GlobalExceptionHandler.DbErrorKind.INVALID);
        ResponseEntity<ApiErrorResponse> res = handler.handleDataAccessException(ex, request);
        assertThat(res.getStatusCode().value()).isEqualTo(400);
        assertThat(res.getBody()).isNotNull();
        assertThat(res.getBody().code()).isEqualTo(400);
        assertThat(res.getBody().errorCode()).isEqualTo("BAD_REQUEST");
        assertThat(res.getBody().message()).isEqualTo("Invalid request");
        assertThat(res.getBody().error()).isEqualTo("Invalid data");
    }

    private void assertOther(DataAccessException ex) {
        assertThat(GlobalExceptionHandler.classify(ex)).isEqualTo(GlobalExceptionHandler.DbErrorKind.OTHER);
        ResponseEntity<ApiErrorResponse> res = handler.handleDataAccessException(ex, request);
        assertThat(res.getStatusCode().value()).isEqualTo(500);
        assertThat(res.getBody()).isNotNull();
        assertThat(res.getBody().code()).isEqualTo(500);
        assertThat(res.getBody().errorCode()).isEqualTo("INTERNAL_ERROR");
        assertThat(res.getBody().message()).isEqualTo("Something went wrong. Please try again later");
        assertThat(res.getBody().error()).isNull();
    }
}
