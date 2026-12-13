package vn.aeoc.business.payment;

/** Kết quả một lượt job hết hạn thanh toán (plan thanh-toan-payos §5.6 {@code run-payment-expiry}). */
public record PaymentExpiryResult(int checked, int paid, int cancelled) {}
