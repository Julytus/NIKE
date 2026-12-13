import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatAdminDate } from "@/lib/shop/order-status";
import type { ShopOrderDTO } from "@/lib/types/shop-order";
import { cn } from "@/lib/utils";

interface TimelineEntry {
  label: string;
  time: string | null;
  cancelled?: boolean;
}

const CANCELLED_LABELS = {
  STORE: "Cancelled by store",
  CUSTOMER: "Cancelled by customer",
  SYSTEM: "Cancelled: payment expired"
} as const;

function buildTimeline(order: ShopOrderDTO): TimelineEntry[] {
  // Đơn payOS đã trả có thêm mốc "Paid" ngay sau "Order placed" (plan thanh-toan-payos §6.5)
  const paid: TimelineEntry[] = order.paidTime ? [{ label: "Paid", time: order.paidTime }] : [];
  if (order.status !== "CANCELLED") {
    return [
      { label: "Order placed", time: order.createdTime },
      ...paid,
      { label: "Confirmed", time: order.confirmedTime },
      { label: "Shipped", time: order.shippedTime },
      { label: "Delivered", time: order.deliveredTime }
    ];
  }

  const entries: TimelineEntry[] = [{ label: "Order placed", time: order.createdTime }, ...paid];
  if (order.confirmedTime) entries.push({ label: "Confirmed", time: order.confirmedTime });
  if (order.shippedTime) entries.push({ label: "Shipped", time: order.shippedTime });
  if (order.deliveredTime) entries.push({ label: "Delivered", time: order.deliveredTime });
  entries.push({
    label: CANCELLED_LABELS[order.cancelledBy ?? "CUSTOMER"],
    time: order.cancelledTime ?? order.updatedTime,
    cancelled: true
  });
  return entries;
}

/**
 * Khối Timeline các mốc thời gian của đơn hàng (plan quan-ly-don-hang §6.3):
 * đơn chưa huỷ hiện đủ 4 bước (bước chưa tới là "—"); đơn đã huỷ chỉ hiện các mốc đã có + bên huỷ.
 */
export function OrderTimeline({ order }: { order: ShopOrderDTO }) {
  const steps = buildTimeline(order);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Timeline</CardTitle>
      </CardHeader>
      <CardContent>
        <ol data-testid="admin-order-timeline" className="flex flex-col gap-3">
          {steps.map((step) => (
            <li
              key={step.label}
              className={cn(
                "flex items-center justify-between gap-3 text-sm",
                !step.time && "text-muted-foreground"
              )}
            >
              <span className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className={cn(
                    "size-2 shrink-0 rounded-full",
                    step.cancelled
                      ? "bg-destructive"
                      : step.time
                        ? "bg-primary"
                        : "bg-muted-foreground/40"
                  )}
                />
                <span className={cn(step.time && "font-medium", step.cancelled && "text-destructive")}>
                  {step.label}
                </span>
              </span>
              <span className="text-muted-foreground shrink-0 tabular-nums">
                {step.time ? formatAdminDate(step.time) : "—"}
              </span>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}
