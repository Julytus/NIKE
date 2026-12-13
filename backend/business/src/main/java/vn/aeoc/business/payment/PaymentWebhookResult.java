package vn.aeoc.business.payment;

/**
 * Kết quả xử lý webhook payOS (plan thanh-toan-payos §5.3): {@code outcome} là một trong các hằng bên dưới.
 */
public record PaymentWebhookResult(Long orderCode, String outcome) {
    public static final String PAID = "PAID";
    public static final String DUPLICATE = "DUPLICATE";
    public static final String IGNORED = "IGNORED";
    public static final String NOT_FOUND = "NOT_FOUND";
    public static final String AMOUNT_MISMATCH = "AMOUNT_MISMATCH";
    public static final String LATE_PAYMENT = "LATE_PAYMENT";
}
