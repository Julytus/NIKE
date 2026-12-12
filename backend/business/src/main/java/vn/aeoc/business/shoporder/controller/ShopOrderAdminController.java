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
import vn.aeoc.base.config.extention.paging.Page;
import vn.aeoc.base.config.extention.paging.Pageable;
import vn.aeoc.base.config.model.ApiResponse;
import vn.aeoc.business.shoporder.service.ShopOrderService;
import vn.aeoc.entity.data.mysql.shoporder.ShopOrder;

import java.security.Principal;
import java.util.Map;

/**
 * API quản trị đơn hàng (plan quan-ly-don-hang §5): resource {@code SHOP_ORDER} (uri {@code /shop-order/}),
 * quyền VIEW cho list / status-count / detail, quyền UPDATE cho status/{id}.
 * Các endpoint của khách ở {@link ShopOrderController} không gọi checkPermission.
 */
@RestController
public class ShopOrderAdminController extends BaseController {
    private static final String URI = "/shop-order/";

    private final ShopOrderService shopOrderService;

    public ShopOrderAdminController(ShopOrderService shopOrderService, UserService userService) {
        super(userService);
        this.shopOrderService = shopOrderService;
    }

    /** Danh sách đơn có lọc và phân trang (plan §5.1). */
    @GetMapping(URI + "list")
    public ResponseEntity<ApiResponse<Page<ShopOrder>>> list(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String status,
            @ParameterObject Pageable pageable,
            Principal principal) {
        checkPermission(principal, URI, "VIEW");
        return Mapper.map(shopOrderService.adminList(keyword, status, pageable), ApiResponse::okEntity);
    }

    /** Đếm số đơn theo trạng thái với cùng keyword (plan §5.2). */
    @GetMapping(URI + "status-count")
    public ResponseEntity<ApiResponse<Map<String, Long>>> statusCount(
            @RequestParam(required = false) String keyword,
            Principal principal) {
        checkPermission(principal, URI, "VIEW");
        return Mapper.map(shopOrderService.statusCount(keyword), ApiResponse::okEntity);
    }

    /** Chi tiết một đơn bất kỳ theo mã (plan §5.3). */
    @GetMapping(URI + "detail")
    public ResponseEntity<ApiResponse<ShopOrder>> detail(
            @RequestParam String code,
            Principal principal) {
        checkPermission(principal, URI, "VIEW");
        return Mapper.map(shopOrderService.adminGet(code), ApiResponse::okEntity);
    }

    /** Chuyển trạng thái đơn theo bảng §3; chỉ đọc {@code body.status} (plan §5.4). */
    @PostMapping(URI + "status/{id}")
    public ResponseEntity<ApiResponse<ShopOrder>> changeStatus(
            @PathVariable Integer id,
            @RequestBody ShopOrder body,
            Principal principal) {
        checkPermission(principal, URI, "UPDATE");
        return Mapper.map(shopOrderService.changeStatus(id, body == null ? null : body.getStatus()),
                ApiResponse::okEntity);
    }
}
