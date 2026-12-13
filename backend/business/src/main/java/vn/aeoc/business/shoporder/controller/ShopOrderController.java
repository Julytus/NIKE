package vn.aeoc.business.shoporder.controller;

import org.springdoc.core.annotations.ParameterObject;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.aeoc.authenticate.controller.BaseController;
import vn.aeoc.authenticate.service.auth.UserService;
import vn.aeoc.authenticate.util.Mapper;
import vn.aeoc.authenticate.util.SecurityUtils;
import vn.aeoc.base.config.extention.paging.Page;
import vn.aeoc.base.config.extention.paging.Pageable;
import vn.aeoc.base.config.model.ApiResponse;
import vn.aeoc.business.shoporder.service.ShopOrderService;
import vn.aeoc.entity.data.mysql.shoporder.ShopOrder;

import java.security.Principal;

/**
 * Đơn hàng của khách đã đăng nhập (plan dat-hang §2, §5): chỉ cần token hợp lệ (JwtAuthenticationFilter chặn khi
 * thiếu), không checkPermission, không resource; mỗi người chỉ thấy đơn của mình (plan don-cua-toi §2: cả my-list, cancel).
 */
@RestController
public class ShopOrderController extends BaseController {
    private static final String URI = "/shop-order/";

    private final ShopOrderService shopOrderService;

    public ShopOrderController(ShopOrderService shopOrderService, UserService userService) {
        super(userService);
        this.shopOrderService = shopOrderService;
    }

    /** Đặt hàng COD / PAYOS (plan dat-hang §5.1, thanh-toan-payos §5.1). */
    @PostMapping(URI + "create")
    public ResponseEntity<ApiResponse<ShopOrder>> create(@RequestBody ShopOrder request, Principal principal) {
        return Mapper.map(shopOrderService.create(SecurityUtils.userId(principal), request), ApiResponse::okEntity);
    }

    /** Xem một đơn của chính mình theo mã (plan §5.2). */
    @GetMapping(URI + "get")
    public ResponseEntity<ApiResponse<ShopOrder>> get(@RequestParam String code, Principal principal) {
        return Mapper.map(shopOrderService.get(SecurityUtils.userId(principal), code), ApiResponse::okEntity);
    }

    /** Đơn của tôi, mới nhất trước, kèm dòng (plan don-cua-toi §5.1). */
    @GetMapping(URI + "my-list")
    public ResponseEntity<ApiResponse<Page<ShopOrder>>> myList(@ParameterObject Pageable pageable, Principal principal) {
        return Mapper.map(shopOrderService.myList(SecurityUtils.userId(principal), pageable), ApiResponse::okEntity);
    }

    /**
     * Hỏi cổng trạng thái thanh toán của đơn PAYOS chờ trả của mình (plan thanh-toan-payos §5.2); chạy được ở local không
     * cần webhook.
     */
    @PostMapping(URI + "payment-check/{id}")
    public ResponseEntity<ApiResponse<ShopOrder>> paymentCheck(@PathVariable Integer id, Principal principal) {
        return Mapper.map(shopOrderService.paymentCheck(SecurityUtils.userId(principal), id), ApiResponse::okEntity);
    }

    /** Khách huỷ đơn PLACED / PENDING_PAYMENT của mình, hoàn kho (plan don-cua-toi §5.3, thanh-toan-payos §5.5). */
    @PostMapping(URI + "cancel/{id}")
    public ResponseEntity<ApiResponse<ShopOrder>> cancel(@PathVariable Integer id, Principal principal) {
        return Mapper.map(shopOrderService.cancel(SecurityUtils.userId(principal), id), ApiResponse::okEntity);
    }
}
