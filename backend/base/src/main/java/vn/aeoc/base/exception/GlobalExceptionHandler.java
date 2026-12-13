package vn.aeoc.base.exception;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.ConstraintViolationException;
import org.jooq.exception.DataAccessException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.servlet.resource.NoResourceFoundException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.servlet.NoHandlerFoundException;

import vn.aeoc.base.constant.ErrorCode;
import vn.aeoc.base.exception.ApiErrorResponse.FieldViolation;

import java.sql.SQLException;
import java.util.Collections;
import java.util.IdentityHashMap;
import java.util.List;
import java.util.Set;

@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);
    private static final String DEFAULT_VALIDATION_ERROR = "Invalid data";

    /** Phân loại lỗi CSDL theo SQLState / mã lỗi MySQL (plan sua-loi-csdl-tim-kiem §5.1). */
    enum DbErrorKind {
        BUSY,
        INVALID,
        OTHER
    }

    @ExceptionHandler(AppException.class)
    public ResponseEntity<ApiErrorResponse> handleAppException(AppException ex, HttpServletRequest request) {
        ErrorCode errorCode = ex.getErrorCode() != null ? ex.getErrorCode() : resolveErrorCode(ex.getStatusCode());
        String message = ex.getMessage() != null ? ex.getMessage() : errorCode.message;
        return buildResponse(request, errorCode, message, null);
    }

    /** Body {@code @Valid} sai ràng buộc: trả đủ mọi field lỗi, không chỉ field đầu tiên. */
    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ApiErrorResponse> handleValidationException(
            MethodArgumentNotValidException ex,
            HttpServletRequest request
    ) {
        List<FieldViolation> violations = ex.getBindingResult().getAllErrors().stream()
                .map(error -> new FieldViolation(
                        error instanceof FieldError fieldError ? fieldError.getField() : error.getObjectName(),
                        messageOf(error.getDefaultMessage())))
                .toList();
        return validationResponse(request, violations);
    }

    /** Ràng buộc đặt trực tiếp trên tham số (query, path) của controller. */
    @ExceptionHandler(HandlerMethodValidationException.class)
    public ResponseEntity<ApiErrorResponse> handleMethodValidation(
            HandlerMethodValidationException ex,
            HttpServletRequest request
    ) {
        List<FieldViolation> violations = ex.getAllValidationResults().stream()
                .flatMap(result -> result.getResolvableErrors().stream()
                        .map(error -> new FieldViolation(
                                result.getMethodParameter().getParameterName(),
                                messageOf(error.getDefaultMessage()))))
                .toList();
        return validationResponse(request, violations);
    }

    @ExceptionHandler(ConstraintViolationException.class)
    public ResponseEntity<ApiErrorResponse> handleConstraintViolation(
            ConstraintViolationException ex,
            HttpServletRequest request
    ) {
        List<FieldViolation> violations = ex.getConstraintViolations().stream()
                .map(violation -> new FieldViolation(violation.getPropertyPath().toString(),
                        messageOf(violation.getMessage())))
                .toList();
        return validationResponse(request, violations);
    }

    /** JSON hỏng hoặc sai kiểu (vd. chữ vào field số): lỗi của client, không phải 500. */
    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ApiErrorResponse> handleUnreadable(
            HttpMessageNotReadableException ex,
            HttpServletRequest request
    ) {
        return buildResponse(request, ErrorCode.BAD_REQUEST, "Malformed request body", null);
    }

    @ExceptionHandler(MissingServletRequestParameterException.class)
    public ResponseEntity<ApiErrorResponse> handleMissingParameter(
            MissingServletRequestParameterException ex,
            HttpServletRequest request
    ) {
        return buildResponse(request, ErrorCode.BAD_REQUEST,
                "Missing required parameter: " + ex.getParameterName(), null);
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<ApiErrorResponse> handleTypeMismatch(
            MethodArgumentTypeMismatchException ex,
            HttpServletRequest request
    ) {
        return buildResponse(request, ErrorCode.BAD_REQUEST, "Invalid parameter: " + ex.getName(), null);
    }

    @ExceptionHandler(DataAccessException.class)
    public ResponseEntity<ApiErrorResponse> handleDataAccessException(
            DataAccessException ex,
            HttpServletRequest request
    ) {
        SQLException sqlEx = findSqlException(ex);
        DbErrorKind kind = classify(ex);
        String sqlState = sqlEx != null ? sqlEx.getSQLState() : null;
        Integer vendorCode = sqlEx != null ? sqlEx.getErrorCode() : null;
        String detail = sqlEx != null ? sqlEx.getMessage() : ex.getMessage();
        String req = resolveRequest(request);

        return switch (kind) {
            case BUSY -> {
                log.error("Database error [{}] sqlState={} vendorCode={}: {}", req, sqlState, vendorCode, detail, ex);
                yield buildResponse(request, ErrorCode.SERVICE_BUSY, ErrorCode.SERVICE_BUSY.message, null);
            }
            case INVALID -> {
                log.warn("Database error [{}] sqlState={} vendorCode={}: {}", req, sqlState, vendorCode, detail);
                yield buildResponse(request, ErrorCode.BAD_REQUEST, ErrorCode.BAD_REQUEST.message,
                        DEFAULT_VALIDATION_ERROR);
            }
            case OTHER -> {
                log.error("Database error [{}] sqlState={} vendorCode={}: {}", req, sqlState, vendorCode, detail, ex);
                yield buildResponse(request, ErrorCode.INTERNAL_ERROR, ErrorCode.INTERNAL_ERROR.message, null);
            }
        };
    }

    /** Tìm {@link SQLException} đầu tiên trong chuỗi {@code cause} (kể cả chính {@code ex}), tránh vòng lặp. */
    static SQLException findSqlException(Throwable ex) {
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
     * Phân loại lỗi CSDL theo thứ tự luật §5.1:
     * 1) deadlock (1213), lock timeout (1205), SQLState 40xxx / 08xxx → {@code BUSY};
     * 2) SQLState 23xxx (ràng buộc) / 22xxx (dữ liệu sai), hoặc mã lỗi MySQL 1364 / 1366 → {@code INVALID};
     * 3) còn lại hoặc không có {@link SQLException} → {@code OTHER}.
     */
    static DbErrorKind classify(Throwable ex) {
        SQLException sqlEx = findSqlException(ex);
        if (sqlEx == null) {
            return DbErrorKind.OTHER;
        }
        int vendorCode = sqlEx.getErrorCode();
        String sqlState = sqlEx.getSQLState();
        if (vendorCode == 1213 || vendorCode == 1205
                || (sqlState != null && (sqlState.startsWith("40") || sqlState.startsWith("08")))) {
            return DbErrorKind.BUSY;
        }
        if (vendorCode == 1364 || vendorCode == 1366
                || (sqlState != null && (sqlState.startsWith("23") || sqlState.startsWith("22")))) {
            return DbErrorKind.INVALID;
        }
        return DbErrorKind.OTHER;
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<ApiErrorResponse> handleMaxUploadSize(
            MaxUploadSizeExceededException ex,
            HttpServletRequest request
    ) {
        return buildResponse(request, ErrorCode.FILE_TOO_LARGE, ErrorCode.FILE_TOO_LARGE.message, null);
    }

    @ExceptionHandler({NoResourceFoundException.class, NoHandlerFoundException.class})
    public ResponseEntity<ApiErrorResponse> handleMissingApi(Exception ex, HttpServletRequest request) {
        return ResponseEntity.status(404).body(ApiErrorResponse.of(resolvePath(request), ErrorCode.DATA_NOT_FOUND,
                "API not found", null));
    }

    // Gọi sai method (vd GET một endpoint POST) là lỗi của client: 405, không phải 500.
    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    public ResponseEntity<ApiErrorResponse> handleMethodNotSupported(
            HttpRequestMethodNotSupportedException ex,
            HttpServletRequest request
    ) {
        return buildResponse(request, ErrorCode.METHOD_NOT_ALLOWED, ErrorCode.METHOD_NOT_ALLOWED.message,
                ex.getMessage());
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiErrorResponse> handleException(Exception ex, HttpServletRequest request) {
        log.error("Unhandled error [{}]", resolveRequest(request), ex);
        return buildResponse(request, ErrorCode.INTERNAL_ERROR, ErrorCode.INTERNAL_ERROR.message, ex.getMessage());
    }

    private ResponseEntity<ApiErrorResponse> validationResponse(HttpServletRequest request,
                                                                List<FieldViolation> violations) {
        return ResponseEntity.status(ErrorCode.BAD_REQUEST.code)
                .body(ApiErrorResponse.validation(resolvePath(request), violations));
    }

    private String messageOf(String message) {
        return message != null ? message : DEFAULT_VALIDATION_ERROR;
    }

    private ResponseEntity<ApiErrorResponse> buildResponse(HttpServletRequest request, ErrorCode errorCode, String message, String error) {
        return ResponseEntity.status(errorCode.code).body(buildBody(request, errorCode, message, error));
    }

    private ApiErrorResponse buildBody(HttpServletRequest request, ErrorCode errorCode, String message, String error) {
        return ApiErrorResponse.of(resolvePath(request), errorCode, message, error);
    }

    private ErrorCode resolveErrorCode(int statusCode) {
        for (ErrorCode value : ErrorCode.values()) {
            if (value.code == statusCode) {
                return value;
            }
        }
        return ErrorCode.INTERNAL_ERROR;
    }

    private String resolvePath(HttpServletRequest request) {
        return request != null ? request.getRequestURI() : "unknown";
    }

    private String resolveRequest(HttpServletRequest request) {
        if (request == null) {
            return "unknown";
        }
        String method = request.getMethod() != null ? request.getMethod() : "?";
        String uri = request.getRequestURI() != null ? request.getRequestURI() : "unknown";
        return method + " " + uri;
    }
}
