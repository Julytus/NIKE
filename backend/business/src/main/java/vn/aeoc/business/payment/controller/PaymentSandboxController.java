package vn.aeoc.business.payment.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import vn.aeoc.authenticate.controller.BaseController;
import vn.aeoc.authenticate.service.auth.UserService;
import vn.aeoc.authenticate.util.Mapper;
import vn.aeoc.base.config.model.ApiResponse;
import vn.aeoc.business.payment.PaymentSandboxService;
import vn.aeoc.business.payment.SandboxAction;
import vn.aeoc.business.payment.SandboxLinkView;

/**
 * Trang thanh toán giả lập (plan thanh-toan-payos §5.4): công khai như link payOS thật, chỉ hoạt động khi cổng là
 * {@code SANDBOX}.
 */
@RestController
public class PaymentSandboxController extends BaseController {
    private static final String URI = "/payment/public/sandbox/";

    private final PaymentSandboxService sandboxService;

    public PaymentSandboxController(PaymentSandboxService sandboxService, UserService userService) {
        super(userService);
        this.sandboxService = sandboxService;
    }

    @GetMapping(URI + "{orderCode}")
    public ResponseEntity<ApiResponse<SandboxLinkView>> get(@PathVariable Long orderCode) {
        return Mapper.map(sandboxService.get(orderCode), ApiResponse::okEntity);
    }

    @PostMapping(URI + "{orderCode}")
    public ResponseEntity<ApiResponse<SandboxAction.Redirect>> act(
            @PathVariable Long orderCode, @RequestBody(required = false) SandboxAction.Request request) {
        return Mapper.map(sandboxService.act(orderCode, request), ApiResponse::okEntity);
    }
}
