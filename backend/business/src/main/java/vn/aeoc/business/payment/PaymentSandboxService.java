package vn.aeoc.business.payment;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import vn.aeoc.base.constant.ErrorCode;
import vn.aeoc.base.exception.AppException;
import vn.aeoc.business.payment.payos.PayosSignature;
import vn.aeoc.business.shoporder.service.ShopOrderService;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;

/**
 * Trang thanh toán giả lập (plan thanh-toan-payos §5.4): chỉ hoạt động khi cổng đang là {@code SANDBOX}, ngược lại mọi
 * path 404. "Pay" (webhook sandbox bật) tự dựng payload dạng payOS, ký bằng khoá sandbox rồi gọi đúng hàm xử lý webhook
 * {@link ShopOrderService#handleWebhook} (không qua HTTP).
 */
@Slf4j
@Service
public class PaymentSandboxService {
    public static final String LINK_NOT_FOUND = "Payment link not found.";
    public static final String LINK_INACTIVE = "This payment link is no longer active.";
    public static final String LINK_EXPIRED = "This payment link has expired.";
    private static final String PAY = "PAY";
    private static final String CANCEL = "CANCEL";
    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final DateTimeFormatter TX_TIME = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final PaymentGateways gateways;
    private final ShopOrderService shopOrderService;

    public PaymentSandboxService(PaymentGateways gateways, ShopOrderService shopOrderService) {
        this.gateways = gateways;
        this.shopOrderService = shopOrderService;
    }

    public SandboxLinkView get(Long orderCode) {
        SandboxGateway sandbox = gateways.sandbox();
        SandboxGateway.Link link = require(orderCode);
        synchronized (link) {
            return new SandboxLinkView(link.getOrderCode(), link.getAmount(), link.getDescription(),
                    sandbox.statusOf(link), link.getExpiredAt(), link.getReturnUrl(), link.getCancelUrl());
        }
    }

    /**
     * Thứ tự kiểm (§5.4): link không còn chờ → "no longer active" (đã hết hạn → "has expired"); chờ nhưng quá hạn →
     * "has expired"; {@code action} khác PAY / CANCEL → "Invalid request".
     */
    public SandboxAction.Redirect act(Long orderCode, SandboxAction.Request request) {
        SandboxGateway sandbox = gateways.sandbox();
        SandboxGateway.Link link = require(orderCode);
        String action = request == null ? null : request.action();
        synchronized (link) {
            String status = sandbox.statusOf(link);
            if (PaymentGateway.EXPIRED.equals(status)) {
                throw badRequest(LINK_EXPIRED);
            }
            if (!PaymentGateway.PENDING.equals(status)) {
                throw badRequest(LINK_INACTIVE);
            }
            if (PAY.equals(action)) {
                sandbox.markPaid(link);
            } else if (CANCEL.equals(action)) {
                sandbox.markCancelled(link);
            } else {
                throw new AppException(ErrorCode.BAD_REQUEST);
            }
        }
        long oc = link.getOrderCode();
        if (PAY.equals(action)) {
            if (sandbox.isWebhook()) {
                sendWebhook(link, sandbox.checksumKey());
            }
            return new SandboxAction.Redirect(link.getReturnUrl()
                    + "?code=00&id=" + oc + "&cancel=false&status=PAID&orderCode=" + oc);
        }
        return new SandboxAction.Redirect(link.getCancelUrl()
                + "?code=00&id=" + oc + "&cancel=true&status=CANCELLED&orderCode=" + oc);
    }

    /** Lỗi khi xử lý webhook không làm hỏng "Pay": link đã PAID, payment-check / job sẽ ghi nhận sau. */
    private void sendWebhook(SandboxGateway.Link link, String key) {
        ObjectNode data = MAPPER.createObjectNode();
        data.put("orderCode", link.getOrderCode());
        data.put("amount", link.getAmount());
        data.put("description", link.getDescription());
        data.put("accountNumber", "0000000000");
        data.put("reference", link.getReference());
        data.put("transactionDateTime", LocalDateTime.now(ZONE).format(TX_TIME));
        data.put("currency", "VND");
        data.put("paymentLinkId", "sandbox-" + link.getOrderCode());
        data.put("code", "00");
        data.put("desc", "success");
        for (String empty : new String[]{"counterAccountBankId", "counterAccountBankName", "counterAccountName",
                "counterAccountNumber", "virtualAccountName", "virtualAccountNumber"}) {
            data.put(empty, "");
        }
        ObjectNode body = MAPPER.createObjectNode();
        body.put("code", "00");
        body.put("desc", "success");
        body.put("success", true);
        body.set("data", data);
        body.put("signature", PayosSignature.signData(data, key));
        try {
            shopOrderService.handleWebhook(body);
        } catch (RuntimeException e) {
            log.warn("Sandbox webhook lỗi cho orderCode {}: {}", link.getOrderCode(), e.getMessage());
        }
    }

    private SandboxGateway.Link require(Long orderCode) {
        if (!gateways.isSandbox() || orderCode == null) {
            throw new AppException(ErrorCode.DATA_NOT_FOUND, LINK_NOT_FOUND);
        }
        return gateways.sandbox().find(orderCode)
                .orElseThrow(() -> new AppException(ErrorCode.DATA_NOT_FOUND, LINK_NOT_FOUND));
    }

    private static AppException badRequest(String message) {
        return new AppException(ErrorCode.BAD_REQUEST, message);
    }
}
