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
import vn.aeoc.business.product.seed.ShoeSeedService;
import vn.aeoc.business.product.service.ProductStockService;
import vn.aeoc.business.shoporder.service.ShopOrderService;
import vn.aeoc.entity.data.mysql.product.ProductSize;
import vn.aeoc.entity.data.mysql.shoporder.ShopOrder;

import java.security.Principal;

/**
 * API hỗ trợ automation test (plan du-lieu-giay §5): chỉ có ở profile local / test.
 * Không có dòng resource cho URI này nên chỉ role operator (hoặc API key) qua được checkPermission.
 */
@RestController
@Profile({"local", "test"})
public class TestSupportController extends BaseController {
    private static final String URI = "/test-support/";

    private final ShoeSeedService shoeSeedService;
    private final ProductStockService productStockService;
    private final ShopOrderService shopOrderService;

    public TestSupportController(ShoeSeedService shoeSeedService, ProductStockService productStockService,
                                 ShopOrderService shopOrderService, UserService userService) {
        super(userService);
        this.shoeSeedService = shoeSeedService;
        this.productStockService = productStockService;
        this.shopOrderService = shopOrderService;
    }

    @GetMapping(URI + "summary")
    public ResponseEntity<ApiResponse<SeedSummary>> summary(Principal principal) {
        checkPermission(principal, URI, "VIEW");
        return Mapper.map(shoeSeedService.summary(), ApiResponse::okEntity);
    }

    @PostMapping(URI + "reset")
    public ResponseEntity<ApiResponse<SeedSummary>> reset(Principal principal) {
        checkPermission(principal, URI, "UPDATE");
        return Mapper.map(shoeSeedService.reset(), ApiResponse::okEntity);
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
}
