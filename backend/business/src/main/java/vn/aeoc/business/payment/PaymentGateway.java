package vn.aeoc.business.payment;

import vn.aeoc.business.payment.payos.PayosClient;
import vn.aeoc.business.payment.payos.PayosCreateLinkRequest;
import vn.aeoc.business.payment.payos.PayosCreateLinkResult;

/**
 * Cổng thanh toán của đơn PAYOS (plan thanh-toan-payos §3): payOS thật ({@link PayosGateway}) hoặc trang thanh toán giả
 * lập ({@link SandboxGateway}). Cổng đang dùng chọn bằng {@link PaymentGateways}.
 */
public interface PaymentGateway {
    String PENDING = "PENDING";
    String PAID = "PAID";
    String CANCELLED = "CANCELLED";
    String EXPIRED = "EXPIRED";

    /** Tạo link; cổng lỗi / chưa cấu hình → {@code AppException} (người gọi đổi thành 502 của §5.7). */
    PayosCreateLinkResult createLink(PayosCreateLinkRequest request);

    /** Trạng thái link ({@code PENDING} / {@code PROCESSING} / {@code PAID} / {@code CANCELLED} / {@code EXPIRED}); lỗi → ném. */
    PayosClient.PaymentLinkStatus getStatus(long orderCode);

    /** Huỷ link; không bao giờ ném (lỗi cổng chỉ ghi log). */
    void cancelLink(long orderCode);

    /** Khoá kiểm chữ ký webhook của cổng này. */
    String checksumKey();
}
