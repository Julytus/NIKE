package vn.aeoc.business.payment;

import org.springframework.stereotype.Component;
import vn.aeoc.base.constant.ErrorCode;
import vn.aeoc.base.exception.AppException;
import vn.aeoc.business.payment.payos.PayosProperties;

import java.util.concurrent.atomic.AtomicReference;

/**
 * Giữ cổng thanh toán đang dùng (plan thanh-toan-payos §3): khởi tạo từ {@code payos.gateway}, đổi lúc chạy qua
 * {@code test-support/payment-gateway}. Restart backend là về lại cấu hình.
 */
@Component
public class PaymentGateways {
    public static final String PAYOS = "PAYOS";
    public static final String SANDBOX = "SANDBOX";
    public static final String INVALID_GATEWAY = "Invalid gateway.";

    private final PayosGateway payos;
    private final SandboxGateway sandbox;
    private final AtomicReference<String> current;

    public PaymentGateways(PayosGateway payos, SandboxGateway sandbox, PayosProperties properties) {
        this.payos = payos;
        this.sandbox = sandbox;
        this.current = new AtomicReference<>(SANDBOX.equalsIgnoreCase(properties.getGateway()) ? SANDBOX : PAYOS);
    }

    public PaymentGateway current() {
        return isSandbox() ? sandbox : payos;
    }

    public boolean isSandbox() {
        return SANDBOX.equals(current.get());
    }

    public SandboxGateway sandbox() {
        return sandbox;
    }

    /**
     * Đổi cổng (plan §5.6). Thiếu {@code sandboxDown} = {@code false}, thiếu {@code sandboxWebhook} = {@code true};
     * hai cờ áp cho cổng sandbox kể cả khi chuyển sang {@code PAYOS}.
     */
    public PaymentGatewayState switchTo(PaymentGatewayState request) {
        String gateway = request == null ? null : request.gateway();
        if (!PAYOS.equals(gateway) && !SANDBOX.equals(gateway)) {
            throw new AppException(ErrorCode.BAD_REQUEST, INVALID_GATEWAY);
        }
        boolean down = Boolean.TRUE.equals(request.sandboxDown());
        boolean webhook = !Boolean.FALSE.equals(request.sandboxWebhook());
        sandbox.configure(down, webhook);
        String previous = current.getAndSet(gateway);
        return new PaymentGatewayState(gateway, previous, down, webhook);
    }
}
