package vn.aeoc.business.demo;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.io.InputStream;
import java.util.List;

/**
 * Từ điển tên, địa chỉ, ghi chú và đầu số Việt Nam đọc từ {@code classpath:seed/demo/vi-VN.json}
 * (plan du-lieu-demo §5.2). Hàm thuần: không Spring, không DB.
 */
public record DemoLocaleData(
        List<String> familyNames,
        List<String> femaleNames,
        List<String> maleNames,
        List<Address> addresses,
        List<String> notes,
        List<String> phonePrefixes
) {
    public static final String CLASSPATH_JSON = "seed/demo/vi-VN.json";

    private static final ObjectMapper MAPPER = new ObjectMapper()
            .configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);

    public record Address(String street, String ward, String district, String city) {
    }

    /** Đọc {@code classpath:seed/demo/vi-VN.json}. */
    public static DemoLocaleData load() {
        try (InputStream in = DemoLocaleData.class.getClassLoader().getResourceAsStream(CLASSPATH_JSON)) {
            if (in == null) {
                throw new IllegalStateException("Không tìm thấy classpath:" + CLASSPATH_JSON);
            }
            return parse(in);
        } catch (IOException e) {
            throw new IllegalStateException("Không đọc được " + CLASSPATH_JSON + ": " + e.getMessage(), e);
        }
    }

    /** Đọc và kiểm tra tối thiểu dữ liệu từ luồng JSON (dùng cho cả runtime và unit test). */
    public static DemoLocaleData parse(InputStream in) {
        DemoLocaleData data;
        try {
            data = MAPPER.readValue(in, DemoLocaleData.class);
        } catch (IOException e) {
            throw new IllegalStateException(CLASSPATH_JSON + ": JSON không hợp lệ: " + e.getMessage(), e);
        }
        if (empty(data.familyNames()) || empty(data.femaleNames()) || empty(data.maleNames())
                || empty(data.addresses()) || empty(data.notes()) || empty(data.phonePrefixes())) {
            throw new IllegalStateException(CLASSPATH_JSON + ": thiếu danh sách dữ liệu bắt buộc");
        }
        return new DemoLocaleData(
                List.copyOf(data.familyNames()),
                List.copyOf(data.femaleNames()),
                List.copyOf(data.maleNames()),
                List.copyOf(data.addresses()),
                List.copyOf(data.notes()),
                List.copyOf(data.phonePrefixes()));
    }

    private static boolean empty(List<?> list) {
        return list == null || list.isEmpty();
    }
}
