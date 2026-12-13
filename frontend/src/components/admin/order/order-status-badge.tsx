import type { ComponentProps } from "react";

import { Badge } from "@/components/ui/badge";
import { ORDER_STATUS_LABELS } from "@/lib/shop/order-status";
import type { ShopOrderStatus } from "@/lib/types/shop-order";
import { cn } from "@/lib/utils";

/**
 * Badge trạng thái đơn hàng ở quản trị (plan quan-ly-don-hang §6.2):
 * PLACED xám (`secondary`), CONFIRMED viền `#1151FF`, SHIPPING nền `#1151FF`,
 * DELIVERED nền `#007D48`, CANCELLED đỏ (`destructive`); PENDING_PAYMENT cam `#FA5400` trên nền cam 15%
 * (plan thanh-toan-payos §6.5).
 */
export function OrderStatusBadge({
  status,
  className,
  ...props
}: { status: ShopOrderStatus } & Omit<ComponentProps<typeof Badge>, "variant">) {
  const variant =
    status === "PLACED"
      ? "secondary"
      : status === "CONFIRMED"
        ? "outline"
        : status === "CANCELLED"
          ? "destructive"
          : "default";

  return (
    <Badge
      variant={variant}
      className={cn(
        status === "CONFIRMED" && "border-[#1151FF] text-[#1151FF]",
        status === "SHIPPING" && "border-transparent bg-[#1151FF] text-white",
        status === "DELIVERED" && "border-transparent bg-[#007D48] text-white",
        status === "PENDING_PAYMENT" &&
          "border-transparent bg-[#FA5400]/15 text-[#A33A00] dark:text-[#FF8A4C]",
        className
      )}
      {...props}
    >
      {ORDER_STATUS_LABELS[status]}
    </Badge>
  );
}
