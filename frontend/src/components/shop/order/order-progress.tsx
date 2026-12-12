import { Check } from "lucide-react";
import { ORDER_PROGRESS, ORDER_STATUS_LABELS, progressIndex } from "@/lib/shop/order-status";
import type { ShopOrderStatus } from "@/lib/types/shop-order";
import { cn } from "@/lib/utils";

/**
 * Tiến trình 4 bước của đơn (plan don-cua-toi §6.3): bước đã qua / đang ở tô đen (màu chữ đặt trên chính `<li>`,
 * TC-11), bước hiện tại có `aria-current="step"`. Desktop xếp ngang có vạch nối; mobile xếp dọc (§6.4).
 * Đơn huỷ không dùng component này.
 */
export function OrderProgress({ status }: { status: ShopOrderStatus }) {
  const current = progressIndex(status);

  return (
    <ol
      aria-label="Order progress"
      data-testid="order-progress"
      className="flex flex-col gap-4 lg:flex-row lg:gap-0"
    >
      {ORDER_PROGRESS.map((step, i) => {
        const reached = i <= current;
        return (
          <li
            key={step}
            aria-current={i === current ? "step" : undefined}
            className={cn(
              "flex items-center gap-3 text-sm lg:flex-1 lg:flex-col lg:items-start lg:gap-2",
              reached ? "font-medium text-(--sh-fg)" : "text-(--sh-muted)"
            )}
          >
            <span aria-hidden="true" className="flex items-center lg:w-full">
              <span
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center rounded-full border",
                  reached ? "border-(--sh-fg) bg-(--sh-fg) text-white" : "border-(--sh-input-border) bg-(--sh-bg)",
                  i === current && "ring-2 ring-(--sh-fg) ring-offset-2"
                )}
              >
                {reached && <Check className="size-3.5" strokeWidth={3} />}
              </span>
              {i < ORDER_PROGRESS.length - 1 && (
                <span
                  className={cn(
                    "mx-2 hidden h-0.5 flex-1 lg:block",
                    i < current ? "bg-(--sh-fg)" : "bg-(--sh-border)"
                  )}
                />
              )}
            </span>
            {ORDER_STATUS_LABELS[step]}
          </li>
        );
      })}
    </ol>
  );
}
