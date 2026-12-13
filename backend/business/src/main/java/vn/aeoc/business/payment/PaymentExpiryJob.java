package vn.aeoc.business.payment;

import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import vn.aeoc.business.shoporder.service.ShopOrderService;

/**
 * Mỗi phút xử lý đơn PAYOS quá hạn thanh toán (plan thanh-toan-payos §3 A4): hỏi cổng, đã trả thì ghi nhận, chưa thì
 * huỷ link + huỷ đơn ({@code SYSTEM}) + hoàn kho. Automation chạy ngay qua {@code test-support/run-payment-expiry}.
 */
@Slf4j
@Component
public class PaymentExpiryJob {
    private final ShopOrderService shopOrderService;

    public PaymentExpiryJob(ShopOrderService shopOrderService) {
        this.shopOrderService = shopOrderService;
    }

    @Scheduled(fixedDelay = 60_000, initialDelay = 60_000)
    public void run() {
        PaymentExpiryResult result = shopOrderService.expireOverdue();
        if (result.checked() > 0) {
            log.info("Payment expiry: checked={}, paid={}, cancelled={}",
                    result.checked(), result.paid(), result.cancelled());
        }
    }
}
