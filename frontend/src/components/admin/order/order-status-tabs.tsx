import type { ReactNode } from "react";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ORDER_STATUS_LABELS } from "@/lib/shop/order-status";
import type { OrderStatusCount, ShopOrderStatus } from "@/lib/types/shop-order";

type TabKey = "ALL" | ShopOrderStatus;

const ORDER_TABS: readonly { value: TabKey; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "PENDING_PAYMENT", label: ORDER_STATUS_LABELS.PENDING_PAYMENT },
  { value: "PLACED", label: ORDER_STATUS_LABELS.PLACED },
  { value: "CONFIRMED", label: ORDER_STATUS_LABELS.CONFIRMED },
  { value: "SHIPPING", label: ORDER_STATUS_LABELS.SHIPPING },
  { value: "DELIVERED", label: ORDER_STATUS_LABELS.DELIVERED },
  { value: "CANCELLED", label: ORDER_STATUS_LABELS.CANCELLED }
];

/**
 * Thanh tab trạng thái kèm đếm (plan quan-ly-don-hang §6.2): "All (<n>)", "Awaiting Payment (<n>)" (plan
 * thanh-toan-payos §6.5), "Order Placed (<n>)"…
 * Đặt `toolbar` giữa `TabsList` và `TabsContent` để thanh tìm kiếm không bị unmount khi đổi tab,
 * đồng thời giữ đủ `TabsContent` cho mọi `TabsTrigger` (khớp `aria-controls` theo WCAG 2.1 AA).
 */
export function OrderStatusTabs({
  status,
  counts,
  onChange,
  toolbar,
  children
}: {
  status?: ShopOrderStatus;
  counts?: OrderStatusCount;
  onChange: (next?: ShopOrderStatus) => void;
  toolbar?: ReactNode;
  children: ReactNode;
}) {
  const activeTab: TabKey = status ?? "ALL";

  return (
    <Tabs
      value={activeTab}
      onValueChange={(value) => onChange(value === "ALL" ? undefined : (value as ShopOrderStatus))}
      className="flex flex-col gap-4"
    >
      <TabsList className="h-auto w-fit max-w-full flex-wrap justify-start">
        {ORDER_TABS.map((tab) => (
          <TabsTrigger key={tab.value} value={tab.value} className="flex-none px-3 py-1.5">
            {tab.label} ({counts?.[tab.value] ?? 0})
          </TabsTrigger>
        ))}
      </TabsList>
      {toolbar}
      {ORDER_TABS.map((tab) => (
        <TabsContent key={tab.value} value={tab.value} className="flex flex-col gap-4">
          {tab.value === activeTab ? children : null}
        </TabsContent>
      ))}
    </Tabs>
  );
}
