package vn.aeoc.business.payment;

/**
 * Body + kết quả của {@code POST /test-support/payment-gateway} (plan thanh-toan-payos §5.6). Không phải bảng nên là
 * record nhỏ trong gói payment; request chỉ đọc {@code gateway}, {@code sandboxDown}, {@code sandboxWebhook}.
 */
public record PaymentGatewayState(String gateway, String previous, Boolean sandboxDown, Boolean sandboxWebhook) {}
