package vn.aeoc.business.testsupport;

/**
 * Kết quả gọi {@code POST /api/test-support/hold-email} (plan sua-loi-dang-ky-trung-email §5.2).
 */
public record HoldEmailResult(String email, long heldMs, boolean rolledBack) {
}
