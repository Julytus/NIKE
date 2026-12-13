import type { CartItem } from "@/lib/types/cart";
import type { PagedResult } from "@/lib/types/common";

/** Phương thức thanh toán (plan dat-hang §5.1, thanh-toan-payos §5.1). */
export type PaymentMethod = "COD" | "PAYOS";

/**
 * Trạng thái đơn (plan don-cua-toi §6.2). `PENDING_PAYMENT` = đơn payOS chưa trả (plan thanh-toan-payos §3);
 * khách tự huỷ được đơn "PLACED" / "PENDING_PAYMENT".
 */
export type ShopOrderStatus =
  | "PENDING_PAYMENT"
  | "PLACED"
  | "CONFIRMED"
  | "SHIPPING"
  | "DELIVERED"
  | "CANCELLED";

/**
 * Ai huỷ đơn (plan quan-ly-don-hang §4); `SYSTEM` = job huỷ đơn payOS quá 15 phút (plan thanh-toan-payos §3 A4).
 * Đơn cũ trước V4 có thể là `null` (coi như khách).
 */
export type CancelledBy = "CUSTOMER" | "STORE" | "SYSTEM";

/** Một dòng đơn — thông tin sản phẩm chụp lại lúc đặt (plan dat-hang §5.1). */
export interface ShopOrderItemDTO {
  id: number;
  orderId: number;
  sizeId: number;
  productId: number;
  productSlug: string;
  productName: string;
  productSubtitle: string | null;
  sizeLabel: string;
  imageUrl: string | null;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

/** `result` của `POST /shop-order/create`, `GET /shop-order/get` và `GET /shop-order/detail` (plan §5). */
export interface ShopOrderDTO {
  id: number;
  code: string;
  userId: number;
  receiverName: string;
  phone: string;
  address: string;
  note: string | null;
  itemCount: number;
  subtotal: number;
  shippingFee: number;
  total: number;
  paymentMethod: PaymentMethod;
  status: ShopOrderStatus;
  createdTime: string;
  updatedTime: string;
  /** Thời điểm huỷ đơn; `null` khi chưa huỷ (plan don-cua-toi §5). */
  cancelledTime: string | null;
  /** Các mốc chuyển trạng thái do cửa hàng thực hiện (plan quan-ly-don-hang §5). */
  confirmedTime: string | null;
  shippedTime: string | null;
  deliveredTime: string | null;
  /** Bên huỷ đơn (`CUSTOMER` / `STORE`); `null` khi chưa huỷ hoặc đơn cũ trước V4. */
  cancelledBy: CancelledBy | null;
  /** Mã đơn bên payOS (plan thanh-toan-payos §5.1); đơn COD là `null`. */
  payosOrderCode: number | null;
  /** Link trang thanh toán (payOS hoặc sandbox); đơn COD là `null`. */
  paymentUrl: string | null;
  /** Hạn thanh toán (tạo đơn + 15 phút), giờ server không kèm múi giờ; đơn COD là `null`. */
  paymentExpiresAt: string | null;
  /** Thời điểm ghi nhận đã trả; `null` khi chưa trả hoặc đơn COD. */
  paidTime: string | null;
  /** Mã giao dịch ngân hàng (`reference` của payOS); `null` khi chưa trả. */
  paymentRef: string | null;
  /** Tên tài khoản đặt (chỉ có ở API quản trị). */
  customerName?: string;
  /** Email tài khoản đặt (chỉ có ở API quản trị). */
  customerEmail?: string;
  items: ShopOrderItemDTO[];
}

/** Một dòng trong `GET /shop-order/list` (plan quan-ly-don-hang §5.1): danh sách không kèm `items`. */
export type AdminShopOrderListItem = Omit<ShopOrderDTO, "items"> & {
  items: ShopOrderItemDTO[] | null;
};

/** `result` của `GET /shop-order/list` (plan quan-ly-don-hang §5.1). */
export type AdminShopOrderPage = PagedResult<AdminShopOrderListItem>;

/** Tham số `GET /shop-order/list` (plan quan-ly-don-hang §5.1). */
export interface AdminOrderListParams {
  keyword?: string;
  status?: ShopOrderStatus;
  page?: number;
  /** Số dòng mỗi trang (mặc định 10). */
  limit?: number;
}

/** `result` của `GET /shop-order/status-count` (plan quan-ly-don-hang §5.2, thanh-toan-payos §5.5): luôn đủ 7 khoá. */
export type OrderStatusCount = Record<"ALL" | ShopOrderStatus, number>;

/** `result` của `GET /shop-order/my-list` — mỗi đơn kèm `items` (plan don-cua-toi §5.1). */
export type ShopOrderPage = PagedResult<ShopOrderDTO>;

/** Body `POST /shop-order/create`; giá / tổng do server tính lại từ DB. */
export interface CreateShopOrderRequest {
  receiverName: string;
  phone: string;
  address: string;
  note: string | null;
  paymentMethod: PaymentMethod;
  items: CartItem[];
}
