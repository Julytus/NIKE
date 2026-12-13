package vn.aeoc.business.payment;

import org.springframework.stereotype.Component;
import vn.aeoc.authenticate.config.property.SystemProperties;
import vn.aeoc.base.constant.ErrorCode;
import vn.aeoc.base.exception.AppException;
import vn.aeoc.business.payment.payos.PayosClient;
import vn.aeoc.business.payment.payos.PayosCreateLinkRequest;
import vn.aeoc.business.payment.payos.PayosCreateLinkResult;
import vn.aeoc.business.payment.payos.PayosProperties;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ThreadLocalRandom;

/**
 * Cổng giả lập cho automation test (plan thanh-toan-payos §3, §5.4): link lưu trong bộ nhớ (restart backend là mất),
 * {@code checkoutUrl} = {@code {frontend-url}/payment/sandbox/{orderCode}}, khoá webhook = {@code payos.sandbox-checksum-key}.
 * Cờ {@code down} giả lập cổng sập khi tạo link, cờ {@code webhook} bật / tắt việc "Pay" gọi webhook.
 * Mọi đổi trạng thái một link đồng bộ trên chính link đó.
 */
@Component
public class SandboxGateway implements PaymentGateway {
    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final Map<Long, Link> links = new ConcurrentHashMap<>();
    private final PayosProperties properties;
    private final SystemProperties systemProperties;
    private final Clock clock = Clock.system(ZONE);
    private volatile boolean down;
    private volatile boolean webhook = true;

    public SandboxGateway(PayosProperties properties, SystemProperties systemProperties) {
        this.properties = properties;
        this.systemProperties = systemProperties;
    }

    /** Một link sandbox; đọc / ghi trong {@code synchronized (link)}. */
    public static final class Link {
        private final long orderCode;
        private final long amount;
        private final String description;
        private final String returnUrl;
        private final String cancelUrl;
        private LocalDateTime expiredAt;
        private String status = PENDING;
        private String reference;

        Link(PayosCreateLinkRequest request, LocalDateTime expiredAt) {
            this.orderCode = request.orderCode();
            this.amount = request.amount();
            this.description = request.description();
            this.returnUrl = request.returnUrl();
            this.cancelUrl = request.cancelUrl();
            this.expiredAt = expiredAt;
        }

        public long getOrderCode() {
            return orderCode;
        }

        public long getAmount() {
            return amount;
        }

        public String getDescription() {
            return description;
        }

        public String getReturnUrl() {
            return returnUrl;
        }

        public String getCancelUrl() {
            return cancelUrl;
        }

        public LocalDateTime getExpiredAt() {
            return expiredAt;
        }

        public String getStoredStatus() {
            return status;
        }

        public String getReference() {
            return reference;
        }
    }

    @Override
    public PayosCreateLinkResult createLink(PayosCreateLinkRequest request) {
        if (down) {
            throw new AppException(ErrorCode.PAYMENT_GATEWAY_ERROR);
        }
        LocalDateTime expiredAt = LocalDateTime.ofInstant(Instant.ofEpochSecond(request.expiredAt()), ZONE);
        links.put(request.orderCode(), new Link(request, expiredAt));
        String base = systemProperties.getFrontendUrl().replaceAll("/+$", "");
        return new PayosCreateLinkResult(base + "/payment/sandbox/" + request.orderCode(),
                "sandbox-" + request.orderCode());
    }

    /** Link không có (vd sau restart) → coi như chưa trả: {@code PENDING} (job tự huỷ khi tới hạn — plan §11 câu 8). */
    @Override
    public PayosClient.PaymentLinkStatus getStatus(long orderCode) {
        Link link = links.get(orderCode);
        if (link == null) {
            return new PayosClient.PaymentLinkStatus(PENDING, null, null, null);
        }
        synchronized (link) {
            return new PayosClient.PaymentLinkStatus(statusOf(link), link.amount, link.reference, null);
        }
    }

    /** Link đang chờ → {@code CANCELLED}; đang chờ nhưng đã quá hạn → giữ {@code EXPIRED} (như payOS). */
    @Override
    public void cancelLink(long orderCode) {
        Link link = links.get(orderCode);
        if (link == null) {
            return;
        }
        synchronized (link) {
            if (PENDING.equals(link.status)) {
                link.status = isOverdue(link) ? EXPIRED : CANCELLED;
            }
        }
    }

    @Override
    public String checksumKey() {
        return properties.getSandboxChecksumKey();
    }

    public Optional<Link> find(long orderCode) {
        return Optional.ofNullable(links.get(orderCode));
    }

    /** Trạng thái hiển thị: {@code PENDING} mà quá {@code expiredAt} thì là {@code EXPIRED}. Gọi trong {@code synchronized (link)}. */
    public String statusOf(Link link) {
        return PENDING.equals(link.status) && isOverdue(link) ? EXPIRED : link.status;
    }

    /** "Pay": link → {@code PAID}, {@code reference} = "SBX" + 10 số. Gọi trong {@code synchronized (link)}. */
    public void markPaid(Link link) {
        link.status = PAID;
        link.reference = "SBX" + ThreadLocalRandom.current().nextLong(1_000_000_000L, 10_000_000_000L);
    }

    /** "Cancel Payment": link → {@code CANCELLED}. Gọi trong {@code synchronized (link)}. */
    public void markCancelled(Link link) {
        link.status = CANCELLED;
    }

    /** test-support/payment-expire: lùi hạn của link (nếu có). */
    public void expire(long orderCode, LocalDateTime at) {
        Link link = links.get(orderCode);
        if (link != null) {
            synchronized (link) {
                link.expiredAt = at;
            }
        }
    }

    /** test-support/reset: xoá mọi link. */
    public void clear() {
        links.clear();
    }

    public void configure(boolean down, boolean webhook) {
        this.down = down;
        this.webhook = webhook;
    }

    public boolean isDown() {
        return down;
    }

    public boolean isWebhook() {
        return webhook;
    }

    private boolean isOverdue(Link link) {
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS).isAfter(link.expiredAt);
    }
}
