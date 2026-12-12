import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";

import { AdminListError } from "@/components/admin/admin-list-error";
import { DashboardSkeleton } from "@/components/admin/dashboard/dashboard-skeleton";
import { LowStockCard } from "@/components/admin/dashboard/low-stock";
import { PeriodSwitch } from "@/components/admin/dashboard/period-switch";
import { RevenueChart } from "@/components/admin/dashboard/revenue-chart";
import { StatCard } from "@/components/admin/dashboard/stat-card";
import { TopProductsCard } from "@/components/admin/dashboard/top-products";
import { deliveredOrdersLabel, formatCount, periodScopeLabel } from "@/lib/dashboard";
import { createDashboardSummaryQueryOptions } from "@/lib/tanstack/options/dashboard";
import type { DashboardDays } from "@/lib/types/dashboard";
import { cn } from "@/lib/utils";
import { formatVnd } from "@/lib/utils/money";

/**
 * Trang tổng quan cửa hàng ở `/admin` khi người dùng có VIEW `DASHBOARD` (plan dashboard-giay §6.2):
 * đầu trang (H1 + nút chọn kỳ) → 4 thẻ số → biểu đồ cột "Revenue by day" → hai bảng "Top products" / "Low stock".
 */
export function DashboardPage({
  greeting,
  days,
  onDaysChange,
  canViewOrders,
  canViewProducts
}: {
  greeting: string;
  days: DashboardDays;
  onDaysChange: (days: DashboardDays) => void;
  canViewOrders: boolean;
  canViewProducts: boolean;
}) {
  const { data, isFetching, isError, refetch } = useQuery(
    createDashboardSummaryQueryOptions(days)
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight">{greeting}</h1>
          <p className="text-muted-foreground">Here&apos;s how your store is doing.</p>
        </div>
        <PeriodSwitch value={days} onChange={onDaysChange} />
      </div>

      {!data ? (
        isError && !isFetching ? (
          <AdminListError
            title="Couldn't load the dashboard"
            onRetry={() => void refetch()}
          />
        ) : (
          <DashboardSkeleton />
        )
      ) : (
        <div
          aria-busy={isFetching ? "true" : undefined}
          className={cn("flex flex-col gap-6 transition-opacity", isFetching && "opacity-60")}
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              testId="dashboard-revenue"
              title="Revenue"
              scope={periodScopeLabel(data.days)}
              value={formatVnd(data.revenue)}
              note={deliveredOrdersLabel(data.deliveredOrders)}
            />
            <StatCard
              testId="dashboard-orders"
              title="Orders"
              scope={periodScopeLabel(data.days)}
              value={formatCount(data.placedOrders)}
              note={`${formatCount(data.cancelledOrders)} cancelled`}
            />
            <StatCard
              testId="dashboard-pending"
              title="To confirm"
              scope="Right now"
              value={formatCount(data.pendingOrders)}
              note={
                canViewOrders ? (
                  <Link
                    to="/admin/orders"
                    search={{ status: "PLACED" }}
                    className="text-primary inline-flex items-center gap-1 font-medium underline-offset-4 hover:underline"
                  >
                    View orders
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Link>
                ) : (
                  <span>Waiting for confirmation</span>
                )
              }
            />
            <StatCard
              testId="dashboard-restock"
              title="Sizes to restock"
              scope="Right now"
              value={formatCount(data.lowStock.soldOutSizes + data.lowStock.lowSizes)}
              note={`${formatCount(data.lowStock.soldOutSizes)} sold out · ${formatCount(data.lowStock.lowSizes)} low`}
            />
          </div>

          <RevenueChart
            from={data.from}
            to={data.to}
            revenue={data.revenue}
            daily={data.daily}
          />

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <TopProductsCard products={data.topProducts} canViewProducts={canViewProducts} />
            <LowStockCard
              products={data.lowStock.products}
              canViewProducts={canViewProducts}
            />
          </div>
        </div>
      )}
    </div>
  );
}
