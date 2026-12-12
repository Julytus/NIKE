package vn.aeoc.entity.data.mysql.shoporder;

import lombok.Data;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;

/**
 * Đơn hàng của khách (bảng {@code shop_order}, plan dat-hang §4). Dùng làm body của {@code POST /shop-order/create}
 * (chỉ đọc thông tin giao hàng, {@code paymentMethod}, {@code items}) và làm response của create / get / my-list / cancel.
 * Trạng thái (plan don-cua-toi §4): {@code PLACED → CONFIRMED → SHIPPING → DELIVERED}, hoặc {@code CANCELLED}.
 */
@Data
public class ShopOrder {
    public static final String STATUS_PLACED = "PLACED";
    public static final String STATUS_CONFIRMED = "CONFIRMED";
    public static final String STATUS_SHIPPING = "SHIPPING";
    public static final String STATUS_DELIVERED = "DELIVERED";
    public static final String STATUS_CANCELLED = "CANCELLED";
    /** Mọi trạng thái hợp lệ (test-support/order-status kiểm theo tập này). */
    public static final Set<String> STATUSES =
            Set.of(STATUS_PLACED, STATUS_CONFIRMED, STATUS_SHIPPING, STATUS_DELIVERED, STATUS_CANCELLED);
    /** Trạng thái khách được tự huỷ (plan don-cua-toi §11.1: chỉ PLACED; payOS sẽ thêm PENDING_PAYMENT). */
    public static final Set<String> CANCELLABLE = Set.of(STATUS_PLACED);
    public static final String PAYMENT_COD = "COD";

    private Integer id;
    /** "DH" + yyMMdd + id % 10000; NULL chỉ trong lúc transaction tạo đơn đang chạy. */
    private String code;
    private Integer userId;
    private String receiverName;
    private String phone;
    private String address;
    private String note;
    /** Σ quantity. */
    private Integer itemCount;
    /** Σ lineTotal. */
    private Long subtotal;
    private Long shippingFee;
    /** subtotal + shippingFee. */
    private Long total;
    private String paymentMethod;
    private String status;
    private LocalDateTime createdTime;
    private LocalDateTime updatedTime;
    /** Lúc khách huỷ đơn; NULL khi chưa huỷ (plan don-cua-toi §4). */
    private LocalDateTime cancelledTime;

    /** Dòng đơn theo thứ tự đặt — không phải cột (request: chỉ đọc sizeId, quantity). */
    private List<ShopOrderItem> items;
}
