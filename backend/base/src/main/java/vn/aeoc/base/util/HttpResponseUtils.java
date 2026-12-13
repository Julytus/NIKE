package vn.aeoc.base.util;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import vn.aeoc.base.constant.ErrorCode;

import java.io.IOException;
import java.util.HashMap;
import java.util.Map;

//Sử dụng khi cần trả lỗi nhất quán
public final class HttpResponseUtils {

    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();

    private HttpResponseUtils() {
    }

    /** Lỗi theo {@link ErrorCode}: body có thêm {@code errorCode} = tên enum (vd "LOCK_ACCOUNT") để FE nhận diện. */
    public static void writeError(HttpServletResponse response, HttpServletRequest request, ErrorCode errorCode) throws IOException {
        write(response, request, errorCode.getCode(), errorCode.getMessage(), errorCode.name());
    }

    public static void writeError(HttpServletResponse response, HttpServletRequest request, int statusCode, String message) throws IOException {
        write(response, request, statusCode, message, null);
    }

    private static void write(HttpServletResponse response, HttpServletRequest request,
                              int statusCode, String message, String errorCode) throws IOException {
        response.setStatus(statusCode);
        response.setContentType("application/json;charset=UTF-8");

        Map<String, Object> body = new HashMap<>();
        body.put("path", request.getRequestURI());
        body.put("message", message);
        body.put("code", statusCode);
        if (errorCode != null) {
            body.put("errorCode", errorCode);
        }

        response.getWriter().write(OBJECT_MAPPER.writeValueAsString(body));
    }
}


