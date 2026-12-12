import { ORDER_STATUS_COLORS, ORDER_STATUS_LABELS } from "@/lib/shop/order-status";
import type { ShopOrderStatus } from "@/lib/types/shop-order";
import { cn } from "@/lib/utils";

/**
 * Trạng thái đơn: chấm màu + chữ (plan don-cua-toi §6.2). Chấm chỉ để trang trí (`aria-hidden`), nên `testId`
 * của khối chỉ chứa chữ trạng thái.
 */
export function OrderStatusLabel({
  status,
  testId,
  className
}: {
  status: ShopOrderStatus;
  testId: string;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-medium", className)}>
      <span
        aria-hidden="true"
        className="size-2 shrink-0 rounded-full"
        style={{ backgroundColor: ORDER_STATUS_COLORS[status] }}
      />
      <span data-testid={testId}>{ORDER_STATUS_LABELS[status] ?? status}</span>
    </span>
  );
}
