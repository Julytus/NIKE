package vn.aeoc.business.payment.payos;

import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

@Data
@Component
@ConfigurationProperties(prefix = "payos")
public class PayosProperties {
    private String baseUrl = "https://api-merchant.payos.vn";
    private String clientId;
    private String apiKey;
    private String checksumKey;
    /** Cổng khi khởi động: {@code PAYOS} (mặc định) hoặc {@code SANDBOX}; đổi lúc chạy qua test-support (plan thanh-toan-payos §3). */
    private String gateway = "PAYOS";
    /** Khoá ký / kiểm webhook của cổng sandbox. */
    private String sandboxChecksumKey = "nike-sandbox-checksum-key";

    public boolean isConfigured() {
        return clientId != null && !clientId.isBlank()
                && apiKey != null && !apiKey.isBlank()
                && checksumKey != null && !checksumKey.isBlank();
    }
}
