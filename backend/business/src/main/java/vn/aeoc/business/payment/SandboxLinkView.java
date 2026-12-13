package vn.aeoc.business.payment;

import java.time.LocalDateTime;

/** {@code GET /payment/public/sandbox/{orderCode}} (plan thanh-toan-payos §5.4). */
public record SandboxLinkView(long orderCode, long amount, String description, String status,
                              LocalDateTime expiredAt, String returnUrl, String cancelUrl) {}
