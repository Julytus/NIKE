import type { ShopOrderDTO, ShopOrderStatus } from "@/lib/types/shop-order";

/** Chữ hiển thị của trạng thái đơn (plan don-cua-toi §6.2, thanh-toan-payos §6.3). */
export const ORDER_STATUS_LABELS: Record<ShopOrderStatus, string> = {
  PENDING_PAYMENT: "Awaiting Payment",
  PLACED: "Order Placed",
  CONFIRMED: "Confirmed",
  SHIPPING: "Shipped",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled"
};

/** Màu chấm trạng thái (plan don-cua-toi §6.2, thanh-toan-payos §6.3). */
export const ORDER_STATUS_COLORS: Record<ShopOrderStatus, string> = {
  PENDING_PAYMENT: "#FA5400",
  PLACED: "#707072",
  CONFIRMED: "#1151FF",
  SHIPPING: "#1151FF",
  DELIVERED: "#007D48",
  CANCELLED: "#D30005"
};

/** 4 bước tiến trình ở `/orders/$code` theo thứ tự (plan don-cua-toi §6.3); đơn huỷ không có tiến trình. */
export const ORDER_PROGRESS: readonly ShopOrderStatus[] = ["PLACED", "CONFIRMED", "SHIPPING", "DELIVERED"];

/** Vị trí bước hiện tại trong `ORDER_PROGRESS`; `-1` với đơn đã huỷ. */
export const progressIndex = (status: ShopOrderStatus): number => ORDER_PROGRESS.indexOf(status);

/**
 * Khách tự huỷ được đơn chưa được cửa hàng xác nhận hoặc chưa trả (plan don-cua-toi §5.3, thanh-toan-payos §5.5,
 * backend `CANCELLABLE`).
 */
export const canCancel = (status: ShopOrderStatus): boolean =>
  status === "PLACED" || status === "PENDING_PAYMENT";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * "2026-12-01T10:15:00" → "Dec 1, 2026" (plan don-cua-toi §6.2). Backend trả giờ địa phương không kèm múi giờ,
 * nên đọc thẳng phần ngày thay vì qua `Date` (tránh lệch ngày theo múi giờ của trình duyệt).
 */
export function formatOrderDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return `${MONTHS[(m ?? 1) - 1]} ${d}, ${y}`;
}

/** "2026-12-13T10:35:00" → "10:35" (plan thanh-toan-payos §6.2): lấy nguyên giờ server, không đổi múi giờ. */
export function formatTime(iso: string): string {
  return iso.slice(11, 16);
}

/** Trạng thái trang kết quả của đơn payOS (plan thanh-toan-payos §6.2); đơn COD là `null` (giữ trang cũ). */
export type PaymentResultState = "pending" | "paid" | "cancelled" | "expired";

/**
 * `data-state` của trang kết quả (plan thanh-toan-payos §6.2): chờ trả → `pending`; đã có `paidTime` → `paid`
 * (mọi trạng thái sau đó); huỷ chưa trả → `expired` khi hệ thống huỷ (quá 15 phút), còn lại `cancelled`.
 */
export function resultState(
  order: Pick<ShopOrderDTO, "paymentMethod" | "status" | "paidTime" | "cancelledBy">
): PaymentResultState | null {
  if (order.paymentMethod !== "PAYOS") return null;
  if (order.status === "PENDING_PAYMENT") return "pending";
  if (order.paidTime) return "paid";
  if (order.status === "CANCELLED") return order.cancelledBy === "SYSTEM" ? "expired" : "cancelled";
  return "paid";
}

/** "1 item" / "<n> items" (plan don-cua-toi §6.2). */
export const itemsLabel = (n: number): string => `${n} ${n === 1 ? "item" : "items"}`;

/** Bước kế tiếp trong vòng đời đơn quản trị (plan quan-ly-don-hang §3); trạng thái cuối trả `null`. */
export function nextStatus(status: ShopOrderStatus): ShopOrderStatus | null {
  switch (status) {
    case "PLACED":
      return "CONFIRMED";
    case "CONFIRMED":
      return "SHIPPING";
    case "SHIPPING":
      return "DELIVERED";
    default:
      return null;
  }
}

/** Nhãn nút bước tiếp theo ở quản trị (plan quan-ly-don-hang §6.3). */
export function nextActionLabel(status: ShopOrderStatus): string | null {
  switch (status) {
    case "PLACED":
      return "Confirm Order";
    case "CONFIRMED":
      return "Mark as Shipped";
    case "SHIPPING":
      return "Mark as Delivered";
    default:
      return null;
  }
}

/** Cửa hàng huỷ được đơn chưa giao đi (plan quan-ly-don-hang §3: PLACED / CONFIRMED). */
export const storeCanCancel = (status: ShopOrderStatus): boolean =>
  status === "PLACED" || status === "CONFIRMED";

/**
 * "2026-12-12T10:15:00" → "12/12/2026 10:15" (plan quan-ly-don-hang §6.2).
 * Lấy nguyên giờ server trả, không đổi múi giờ trình duyệt.
 */
export function formatAdminDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso);
  return match ? `${match[3]}/${match[2]}/${match[1]} ${match[4]}:${match[5]}` : iso;
}
