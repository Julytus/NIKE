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
 * Đơn payOS (plan thanh-toan-payos §3) bắt đầu ở {@code PENDING_PAYMENT}: trả xong → {@code PLACED}; khách huỷ / quá hạn →
 * {@code CANCELLED}.
 */
@Data
public class ShopOrder {
    /** Đơn payOS chờ khách trả tiền (plan thanh-toan-payos §3); cửa hàng không đổi được trạng thái này. */
    public static final String STATUS_PENDING_PAYMENT = "PENDING_PAYMENT";
    public static final String STATUS_PLACED = "PLACED";
    public static final String STATUS_CONFIRMED = "CONFIRMED";
    public static final String STATUS_SHIPPING = "SHIPPING";
    public static final String STATUS_DELIVERED = "DELIVERED";
    public static final String STATUS_CANCELLED = "CANCELLED";
    /** Mọi trạng thái hợp lệ (test-support/order-status và quản trị kiểm theo tập này). */
    public static final Set<String> STATUSES =
            Set.of(STATUS_PENDING_PAYMENT, STATUS_PLACED, STATUS_CONFIRMED, STATUS_SHIPPING, STATUS_DELIVERED,
                    STATUS_CANCELLED);
    /** Trạng thái khách được tự huỷ (plan don-cua-toi §11.1, thanh-toan-payos §5.5). */
    public static final Set<String> CANCELLABLE = Set.of(STATUS_PLACED, STATUS_PENDING_PAYMENT);
    public static final String PAYMENT_COD = "COD";
    /** Chuyển khoản VietQR qua payOS (plan thanh-toan-payos §5.1). */
    public static final String PAYMENT_PAYOS = "PAYOS";
    public static final String CANCELLED_BY_CUSTOMER = "CUSTOMER";
    public static final String CANCELLED_BY_STORE = "STORE";
    /** Hệ thống huỷ vì quá hạn thanh toán (plan thanh-toan-payos §3 A4). */
    public static final String CANCELLED_BY_SYSTEM = "SYSTEM";

    /** Bảng chuyển trạng thái quản trị (plan quan-ly-don-hang §3): không nhảy bước, không lùi, Shipped không huỷ được. */
    public static final Map<String, Set<String>> TRANSITIONS = Map.of(
            STATUS_PENDING_PAYMENT, Set.of(),
            STATUS_PLACED, Set.of(STATUS_CONFIRMED, STATUS_CANCELLED),
            STATUS_CONFIRMED, Set.of(STATUS_SHIPPING, STATUS_CANCELLED),
            STATUS_SHIPPING, Set.of(STATUS_DELIVERED),
            STATUS_DELIVERED, Set.of(),
            STATUS_CANCELLED, Set.of()
    );

    /** Nhãn tiếng Anh hiển thị / thông báo lỗi (plan quan-ly-don-hang §5.4). */
    public static final Map<String, String> LABELS = Map.of(
            STATUS_PENDING_PAYMENT, "Awaiting Payment",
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
    /** {@code CUSTOMER} / {@code STORE} / {@code SYSTEM}; NULL khi chưa huỷ (hoặc đơn huỷ trước V4). */
    private String cancelledBy;

    /* Thanh toán payOS (plan thanh-toan-payos §4) — đơn COD để NULL cả 5 cột. */
    /** {@code orderCode} gửi payOS = epochSecond(created) × 10000 + id % 10000. */
    private Long payosOrderCode;
    /** {@code checkoutUrl} của cổng (payOS thật hoặc trang sandbox). */
    private String paymentUrl;
    /** created + 15 phút; quá hạn mà chưa trả thì job huỷ đơn. */
    private LocalDateTime paymentExpiresAt;
    /** Lúc ghi nhận đã trả (giờ server). */
    private LocalDateTime paidTime;
    /** Mã giao dịch ({@code reference}) từ payOS / sandbox. */
    private String paymentRef;

    /** Không phải cột: tên và email tài khoản đặt (JOIN user_app) — chỉ điền ở API quản trị (plan quan-ly-don-hang §5). */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    private String customerName;
    @JsonInclude(JsonInclude.Include.NON_NULL)
    private String customerEmail;

    /** Dòng đơn theo thứ tự đặt — không phải cột (request: chỉ đọc sizeId, quantity). */
    private List<ShopOrderItem> items;
}
