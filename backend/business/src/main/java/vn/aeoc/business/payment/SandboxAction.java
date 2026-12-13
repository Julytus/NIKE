package vn.aeoc.business.payment;

/**
 * Body {@code POST /payment/public/sandbox/{orderCode}} ({@code action} = {@code PAY} / {@code CANCEL}) và kết quả
 * ({@code redirectUrl}) — plan thanh-toan-payos §5.4.
 */
public final class SandboxAction {
    private SandboxAction() {}

    public record Request(String action) {}

    public record Redirect(String redirectUrl) {}
}
