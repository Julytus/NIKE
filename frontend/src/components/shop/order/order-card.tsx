import { Link } from "@tanstack/react-router";
import { ShopButton } from "@/components/shop/ui/shop-button";
import { formatOrderDate, itemsLabel } from "@/lib/shop/order-status";
import type { ShopOrderDTO } from "@/lib/types/shop-order";
import { formatVnd } from "@/lib/utils/money";
import { OrderStatusLabel } from "./order-status-label";

/** Số ảnh nhỏ tối đa trên thẻ; đơn nhiều dòng hơn thì thêm ô "+<số dòng còn lại>" (plan don-cua-toi §6.2, TC-09). */
const MAX_THUMBS = 4;
const THUMB = "size-14 shrink-0 overflow-hidden rounded-[4px] bg-(--sh-surface) lg:size-16";

/**
 * Một thẻ đơn ở `/orders` (plan don-cua-toi §6.2, §6.4): ngày · mã · trạng thái; hàng ảnh; "<n> items · <tổng>" và
 * "View Order" (mobile: xuống dòng riêng, rộng hết thẻ).
 */
export function OrderCard({ order }: { order: ShopOrderDTO }) {
  const thumbs = order.items.slice(0, MAX_THUMBS);
  const more = order.items.length - thumbs.length;

  return (
    <li
      data-testid="order-card"
      data-order-code={order.code}
      className="flex flex-col gap-4 rounded-[12px] border border-(--sh-border) p-4 lg:p-6"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <span data-testid="order-card-date" className="font-medium">
          {formatOrderDate(order.createdTime)}
        </span>
        <span data-testid="order-card-code" className="text-(--sh-muted)">
          {order.code}
        </span>
        <OrderStatusLabel status={order.status} testId="order-card-status" className="ml-auto" />
      </div>

      <div className="flex gap-2">
        {thumbs.map((item) => (
          <div key={item.id} className={THUMB}>
            {item.imageUrl && (
              <img src={item.imageUrl} alt={item.productName} loading="lazy" className="size-full object-cover" />
            )}
          </div>
        ))}
        {more > 0 && (
          <div
            data-testid="order-card-more"
            className={`${THUMB} flex items-center justify-center text-sm font-medium text-(--sh-muted)`}
          >
            +{more}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <p data-testid="order-card-summary" className="text-base">
          {itemsLabel(order.itemCount)} · {formatVnd(order.total)}
        </p>
        <ShopButton asChild variant="outline" size="sm" className="w-full lg:w-auto">
          <Link to="/orders/$code" params={{ code: order.code }} aria-label={`View order ${order.code}`}>
            View Order
          </Link>
        </ShopButton>
      </div>
    </li>
  );
}
