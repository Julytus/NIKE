import { Separator } from "@/components/ui/separator";
import { formatOrderDate } from "@/lib/shop/order-status";
import type { PaymentMethod, ShopOrderDTO } from "@/lib/types/shop-order";
import { formatVnd } from "@/lib/utils/money";

/** Tên hiển thị của phương thức thanh toán (plan dat-hang §6.4, thanh-toan-payos §6.3). */
export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  COD: "Cash on Delivery",
  PAYOS: "Bank Transfer (payOS)"
};

/**
 * Tổng của một đơn (plan dat-hang §6.8 mục 6): Subtotal · Delivery ("Free" khi phí 0) · Total · Payment Method
 * (đơn payOS đã trả thêm dòng xám "Paid on …", plan thanh-toan-payos §6.3). Lát `don-cua-toi` dùng lại.
 */
export function OrderTotals({
  order
}: {
  order: Pick<ShopOrderDTO, "subtotal" | "shippingFee" | "total" | "paymentMethod" | "paidTime">;
}) {
  return (
    <div className="flex flex-col gap-3 text-base">
      <Row label="Subtotal" testId="order-subtotal" value={formatVnd(order.subtotal)} />
      <Row
        label="Delivery"
        testId="order-shipping"
        value={order.shippingFee === 0 ? "Free" : formatVnd(order.shippingFee)}
      />
      <Separator className="bg-(--sh-border)" />
      <Row label="Total" testId="order-total" value={formatVnd(order.total)} className="font-medium" />
      <Row
        label="Payment Method"
        testId="order-payment"
        value={PAYMENT_LABELS[order.paymentMethod] ?? order.paymentMethod}
      />
      {order.paidTime && (
        <p data-testid="order-paid-date" className="text-right text-sm text-(--sh-muted)">
          Paid on {formatOrderDate(order.paidTime)}
        </p>
      )}
    </div>
  );
}

function Row({
  label,
  value,
  testId,
  className
}: {
  label: string;
  value: string;
  testId: string;
  className?: string;
}) {
  return (
    <div className={`flex items-start justify-between gap-4 ${className ?? ""}`}>
      <span>{label}</span>
      <span data-testid={testId} className="shrink-0 text-right">
        {value}
      </span>
    </div>
  );
}
