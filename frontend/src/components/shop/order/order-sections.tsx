import { Separator } from "@/components/ui/separator";
import type { ShopOrderDTO } from "@/lib/types/shop-order";
import { OrderItems } from "./order-items";
import { OrderTotals } from "./order-totals";

/**
 * Phần thân của một đơn: "Delivery Details", "Items (<n>)", tổng + "Payment Method", mỗi khối cách nhau một đường kẻ.
 * Dùng chung cho trang xác nhận (plan dat-hang §6.8) và chi tiết `/orders/$code` (plan don-cua-toi §6.3), giữ nguyên testid.
 */
export function OrderSections({ order }: { order: ShopOrderDTO }) {
  return (
    <>
      <Separator className="bg-(--sh-border)" />

      <section aria-labelledby="order-delivery-title" className="flex flex-col gap-3">
        <h2 id="order-delivery-title" className="text-xl font-medium">
          Delivery Details
        </h2>
        <div className="flex flex-col gap-1 text-base break-words">
          <p data-testid="order-receiver" className="font-medium">
            {order.receiverName}
          </p>
          <p data-testid="order-phone">{order.phone}</p>
          <p data-testid="order-address">{order.address}</p>
          {order.note && (
            <p data-testid="order-note" className="text-(--sh-muted)">
              {order.note}
            </p>
          )}
        </div>
      </section>

      <Separator className="bg-(--sh-border)" />

      <section aria-labelledby="order-items-title" className="flex flex-col gap-6">
        <h2 id="order-items-title" className="text-xl font-medium">
          Items ({order.itemCount})
        </h2>
        <OrderItems items={order.items} />
      </section>

      <Separator className="bg-(--sh-border)" />

      <OrderTotals order={order} />
    </>
  );
}
