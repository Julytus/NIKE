package vn.aeoc.business.testsupport;

import org.springframework.context.annotation.Profile;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import vn.aeoc.authenticate.controller.BaseController;
import vn.aeoc.authenticate.service.auth.UserService;
import vn.aeoc.authenticate.util.Mapper;
import vn.aeoc.base.config.model.ApiResponse;
import vn.aeoc.business.demo.DemoDataService;
import vn.aeoc.business.demo.DemoSummary;
import vn.aeoc.business.payment.PaymentExpiryResult;
import vn.aeoc.business.payment.PaymentGatewayState;
import vn.aeoc.business.payment.PaymentGateways;
import vn.aeoc.business.product.seed.ShoeSeedService;
import vn.aeoc.business.product.service.ProductStockService;
import vn.aeoc.business.shoporder.service.ShopOrderService;
import vn.aeoc.entity.data.mysql.product.ProductSize;
import vn.aeoc.entity.data.mysql.shoporder.ShopOrder;

import java.security.Principal;

/**
 * API hỗ trợ automation test (plan du-lieu-giay §5, sua-loi-csdl-tim-kiem §5.2,
 * sua-loi-dang-ky-trung-email §5.2, du-lieu-demo §5.3): chỉ có ở profile local / test. Gồm {@code summary},
 * {@code reset}, {@code demo-data}, {@code stock}, {@code order-status}, {@code order-time},
 * {@code payment-gateway}, {@code payment-expire}, {@code run-payment-expiry}, {@code db-error}, {@code hold-email}.
 * Không có dòng resource cho URI này nên chỉ role operator (hoặc API key) qua được checkPermission.
 */
@RestController
@Profile({"local", "test"})
public class TestSupportController extends BaseController {
    private static final String URI = "/test-support/";

    private final ShoeSeedService shoeSeedService;
    private final DemoDataService demoDataService;
    private final ProductStockService productStockService;
    private final ShopOrderService shopOrderService;
    private final PaymentGateways paymentGateways;
    private final DbErrorService dbErrorService;
    private final HoldEmailService holdEmailService;

    public TestSupportController(ShoeSeedService shoeSeedService, DemoDataService demoDataService,
                                 ProductStockService productStockService, ShopOrderService shopOrderService,
                                 PaymentGateways paymentGateways, DbErrorService dbErrorService,
                                 HoldEmailService holdEmailService, UserService userService) {
        super(userService);
        this.shoeSeedService = shoeSeedService;
        this.demoDataService = demoDataService;
        this.productStockService = productStockService;
        this.shopOrderService = shopOrderService;
        this.paymentGateways = paymentGateways;
        this.dbErrorService = dbErrorService;
        this.holdEmailService = holdEmailService;
    }

    public record DbErrorRequest(String kind) {
    }

    public record HoldEmailRequest(String email, Integer holdMs) {
    }

    @GetMapping(URI + "summary")
    public ResponseEntity<ApiResponse<SeedSummary>> summary(Principal principal) {
        checkPermission(principal, URI, "VIEW");
        return Mapper.map(shoeSeedService.summary(), ApiResponse::okEntity);
    }

    @PostMapping(URI + "reset")
    public ResponseEntity<ApiResponse<SeedSummary>> reset(Principal principal) {
        checkPermission(principal, URI, "UPDATE");
        SeedSummary summary = shoeSeedService.reset();
        // Xoá luôn link sandbox trong bộ nhớ; cổng đang chọn giữ nguyên (plan thanh-toan-payos §5.5)
        paymentGateways.sandbox().clear();
        return Mapper.map(summary, ApiResponse::okEntity);
    }

    /**
     * Nạp lại dữ liệu mẫu giày (như {@code reset}) rồi nạp dữ liệu demo: 36 khách {@code @example.com}, 180 đơn,
     * yêu thích (plan du-lieu-demo §5.3).
     */
    @PostMapping(URI + "demo-data")
    public ResponseEntity<ApiResponse<DemoSummary>> demoData(Principal principal) {
        checkPermission(principal, URI, "UPDATE");
        shoeSeedService.reset();
        paymentGateways.sandbox().clear();
        return Mapper.map(demoDataService.seed(), ApiResponse::okEntity);
    }

    /** Đặt tồn kho một size để chuẩn bị dữ liệu test (plan dat-hang §5.4); chỉ đọc {@code id}, {@code stock}. */
    @PostMapping(URI + "stock")
    public ResponseEntity<ApiResponse<ProductSize>> stock(@RequestBody ProductSize request, Principal principal) {
        checkPermission(principal, URI, "UPDATE");
        return Mapper.map(productStockService.setStock(request), ApiResponse::okEntity);
    }

    /**
     * Đặt thẳng trạng thái đơn (plan don-cua-toi §5.4) để test các trạng thái chưa có giao diện quản trị; chỉ đọc
     * {@code code}, {@code status}. Không đổi kho, không ghi {@code cancelled_time}.
     */
    @PostMapping(URI + "order-status")
    public ResponseEntity<ApiResponse<ShopOrder>> orderStatus(@RequestBody ShopOrder request, Principal principal) {
        checkPermission(principal, URI, "UPDATE");
        return Mapper.map(shopOrderService.setStatus(request.getCode(), request.getStatus()), ApiResponse::okEntity);
    }

    /**
     * Đặt thẳng ngày đặt / ngày giao của một đơn (plan dashboard-giay §5.2) để kiểm biên ngày; chỉ đọc
     * {@code code}, {@code createdTime}, {@code deliveredTime}. Không đổi trạng thái, kho, {@code updated_time}, mã đơn.
     */
    @PostMapping(URI + "order-time")
    public ResponseEntity<ApiResponse<ShopOrder>> orderTime(@RequestBody ShopOrder request, Principal principal) {
        checkPermission(principal, URI, "UPDATE");
        return Mapper.map(
                shopOrderService.setTimes(
                        request == null ? null : request.getCode(),
                        request == null ? null : request.getCreatedTime(),
                        request == null ? null : request.getDeliveredTime()),
                ApiResponse::okEntity);
    }

    /**
     * Đổi cổng thanh toán lúc chạy (plan thanh-toan-payos §5.6): {@code PAYOS} / {@code SANDBOX}, giả lập cổng sập
     * ({@code sandboxDown}), tắt webhook của sandbox ({@code sandboxWebhook: false}).
     */
    @PostMapping(URI + "payment-gateway")
    public ResponseEntity<ApiResponse<PaymentGatewayState>> paymentGateway(
            @RequestBody(required = false) PaymentGatewayState request, Principal principal) {
        checkPermission(principal, URI, "UPDATE");
        return Mapper.map(paymentGateways.switchTo(request), ApiResponse::okEntity);
    }

    /** Lùi hạn thanh toán của một đơn PAYOS về {@code now − 1 phút}; chỉ đọc {@code code}. */
    @PostMapping(URI + "payment-expire")
    public ResponseEntity<ApiResponse<ShopOrder>> paymentExpire(@RequestBody(required = false) ShopOrder request,
                                                                Principal principal) {
        checkPermission(principal, URI, "UPDATE");
        return Mapper.map(shopOrderService.expirePayment(request == null ? null : request.getCode()),
                ApiResponse::okEntity);
    }

    /** Chạy job hết hạn thanh toán ngay trên luồng request. */
    @PostMapping(URI + "run-payment-expiry")
    public ResponseEntity<ApiResponse<PaymentExpiryResult>> runPaymentExpiry(Principal principal) {
        checkPermission(principal, URI, "UPDATE");
        return Mapper.map(shopOrderService.expireOverdue(), ApiResponse::okEntity);
    }

    /** Gây lỗi CSDL thật qua MySQL (plan sua-loi-csdl-tim-kiem §5.2); không bao giờ trả 200. */
    @PostMapping(URI + "db-error")
    public ResponseEntity<ApiResponse<Void>> dbError(@RequestBody(required = false) DbErrorRequest request,
                                                     Principal principal) {
        checkPermission(principal, URI, "UPDATE");
        dbErrorService.trigger(request == null ? null : request.kind());
        return Mapper.map((Void) null, ApiResponse::okEntity);
    }

    /**
     * Giữ khoá ghi một email trong transaction rồi rollback để tái hiện deadlock khi đăng ký đồng thời
     * (plan sua-loi-dang-ky-trung-email §5.2).
     */
    @PostMapping(URI + "hold-email")
    public ResponseEntity<ApiResponse<HoldEmailResult>> holdEmail(
            @RequestBody(required = false) HoldEmailRequest request,
            Principal principal) {
        checkPermission(principal, URI, "UPDATE");
        return Mapper.map(
                holdEmailService.hold(
                        request == null ? null : request.email(),
                        request == null ? null : request.holdMs()),
                ApiResponse::okEntity);
    }
}
