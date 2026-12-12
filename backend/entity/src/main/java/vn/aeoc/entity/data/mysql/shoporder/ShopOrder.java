package vn.aeoc.entity.data.mysql.shoporder;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.Data;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Đơn hàng của khách (bảng {@code shop_order}, plan dat-hang §4). Dùng làm body của {@code POST /shop-order/create}
 * (chỉ đọc thông tin giao hàng, {@code paymentMethod}, {@code items}) và làm response của create / get / my-list / cancel
 * cũng như các API quản trị (plan quan-ly-don-hang §5).
 * Trạng thái (plan don-cua-toi §4): {@code PLACED → CONFIRMED → SHIPPING → DELIVERED}, hoặc {@code CANCELLED}.
 */
@Data
public class ShopOrder {
    public static final String STATUS_PLACED = "PLACED";
    public static final String STATUS_CONFIRMED = "CONFIRMED";
    public static final String STATUS_SHIPPING = "SHIPPING";
    public static final String STATUS_DELIVERED = "DELIVERED";
    public static final String STATUS_CANCELLED = "CANCELLED";
    /** Mọi trạng thái hợp lệ (test-support/order-status và quản trị kiểm theo tập này). */
    public static final Set<String> STATUSES =
            Set.of(STATUS_PLACED, STATUS_CONFIRMED, STATUS_SHIPPING, STATUS_DELIVERED, STATUS_CANCELLED);
    /** Trạng thái khách được tự huỷ (plan don-cua-toi §11.1: chỉ PLACED; payOS sẽ thêm PENDING_PAYMENT). */
    public static final Set<String> CANCELLABLE = Set.of(STATUS_PLACED);
    public static final String PAYMENT_COD = "COD";
    public static final String CANCELLED_BY_CUSTOMER = "CUSTOMER";
    public static final String CANCELLED_BY_STORE = "STORE";

    /** Bảng chuyển trạng thái quản trị (plan quan-ly-don-hang §3): không nhảy bước, không lùi, Shipped không huỷ được. */
    public static final Map<String, Set<String>> TRANSITIONS = Map.of(
            STATUS_PLACED, Set.of(STATUS_CONFIRMED, STATUS_CANCELLED),
            STATUS_CONFIRMED, Set.of(STATUS_SHIPPING, STATUS_CANCELLED),
            STATUS_SHIPPING, Set.of(STATUS_DELIVERED),
            STATUS_DELIVERED, Set.of(),
            STATUS_CANCELLED, Set.of()
    );

    /** Nhãn tiếng Anh hiển thị / thông báo lỗi (plan quan-ly-don-hang §5.4). */
    public static final Map<String, String> LABELS = Map.of(
            STATUS_PLACED, "Order Placed",
            STATUS_CONFIRMED, "Confirmed",
            STATUS_SHIPPING, "Shipped",
            STATUS_DELIVERED, "Delivered",
            STATUS_CANCELLED, "Cancelled"
    );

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
    /** Lúc huỷ đơn; NULL khi chưa huỷ (plan don-cua-toi §4). */
    private LocalDateTime cancelledTime;
    /** Các mốc chuyển trạng thái do cửa hàng thực hiện (plan quan-ly-don-hang §4). */
    private LocalDateTime confirmedTime;
    private LocalDateTime shippedTime;
    private LocalDateTime deliveredTime;
    /** {@code CUSTOMER} / {@code STORE}; NULL khi chưa huỷ (hoặc đơn huỷ trước V4). */
    private String cancelledBy;

    /** Không phải cột: tên và email tài khoản đặt (JOIN user_app) — chỉ điền ở API quản trị (plan quan-ly-don-hang §5). */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    private String customerName;
    @JsonInclude(JsonInclude.Include.NON_NULL)
    private String customerEmail;

    /** Dòng đơn theo thứ tự đặt — không phải cột (request: chỉ đọc sizeId, quantity). */
    private List<ShopOrderItem> items;
}
