import type { ShopOrderStatus } from "@/lib/types/shop-order";

/** Chữ hiển thị của trạng thái đơn (plan don-cua-toi §6.2). */
export const ORDER_STATUS_LABELS: Record<ShopOrderStatus, string> = {
  PLACED: "Order Placed",
  CONFIRMED: "Confirmed",
  SHIPPING: "Shipped",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled"
};

/** Màu chấm trạng thái (plan don-cua-toi §6.2). */
export const ORDER_STATUS_COLORS: Record<ShopOrderStatus, string> = {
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

/** Khách chỉ tự huỷ được đơn chưa được cửa hàng xác nhận (plan don-cua-toi §5.3, backend `CANCELLABLE`). */
export const canCancel = (status: ShopOrderStatus): boolean => status === "PLACED";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * "2026-12-01T10:15:00" → "Dec 1, 2026" (plan don-cua-toi §6.2). Backend trả giờ địa phương không kèm múi giờ,
 * nên đọc thẳng phần ngày thay vì qua `Date` (tránh lệch ngày theo múi giờ của trình duyệt).
 */
export function formatOrderDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return `${MONTHS[(m ?? 1) - 1]} ${d}, ${y}`;
}

/** "1 item" / "<n> items" (plan don-cua-toi §6.2). */
export const itemsLabel = (n: number): string => `${n} ${n === 1 ? "item" : "items"}`;
