package vn.aeoc.business.payment.controller;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import vn.aeoc.authenticate.controller.BaseController;
import vn.aeoc.authenticate.service.auth.UserService;
import vn.aeoc.authenticate.util.Mapper;
import vn.aeoc.base.config.model.ApiResponse;
import vn.aeoc.business.payment.PaymentWebhookResult;
import vn.aeoc.business.shoporder.service.ShopOrderService;

/**
 * Webhook payOS (plan thanh-toan-payos §5.3): công khai (path {@code /…/public/…}), tin cậy bằng chữ ký HMAC trên
 * {@code data}. Body đọc dạng {@link JsonNode} vì chữ ký tính trên đúng các field gốc.
 */
@RestController
public class PayosWebhookController extends BaseController {
    private final ShopOrderService shopOrderService;

    public PayosWebhookController(ShopOrderService shopOrderService, UserService userService) {
        super(userService);
        this.shopOrderService = shopOrderService;
    }

    @PostMapping("/shop-order/public/payos-webhook")
    public ResponseEntity<ApiResponse<PaymentWebhookResult>> webhook(@RequestBody JsonNode body) {
        return Mapper.map(shopOrderService.handleWebhook(body), ApiResponse::okEntity);
    }
}
