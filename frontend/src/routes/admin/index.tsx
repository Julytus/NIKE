import { useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { AdminWelcome } from "@/components/admin/dashboard/admin-welcome";
import { DashboardPage } from "@/components/admin/dashboard/dashboard-page";
import { DashboardSkeleton } from "@/components/admin/dashboard/dashboard-skeleton";
import { useCanView } from "@/hooks/use-can-view";
import { dashboardDaysOf, dashboardSearchSchema } from "@/lib/dashboard";
import { meQueryOptions } from "@/lib/tanstack/options/auth";
import type { DashboardDays } from "@/lib/types/dashboard";

const RESOURCE_CODE = "DASHBOARD";

/**
 * Trang chủ quản trị `/admin` (plan dashboard-giay §6):
 * - Có VIEW `DASHBOARD` → tổng quan cửa hàng (`DashboardPage`), chọn kỳ 7 / 30 ngày trên URL.
 * - Không có quyền → trang chào kèm thẻ Account (`AdminWelcome`), không gọi API dashboard.
 * - Chưa biết quyền → chỉ H1 + skeleton để không nháy trang chào.
 */
export const Route = createFileRoute("/admin/")({
  validateSearch: dashboardSearchSchema,
  head: () => ({ meta: [{ title: "Dashboard | Nike Admin" }] }),
  component: AdminHomePage
});

function AdminHomePage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { data: me } = useQuery(meQueryOptions);
  const { canView, isPending: permissionsPending } = useCanView();

  const greeting = me?.name ? `Hi, ${me.name}` : "Hi there";

  if (permissionsPending) {
    return (
      <div className="flex flex-col gap-6">
        <h1 className="text-2xl font-bold tracking-tight">{greeting}</h1>
        <DashboardSkeleton />
      </div>
    );
  }

  if (!canView(RESOURCE_CODE)) {
    return <AdminWelcome user={me} />;
  }

  const days = dashboardDaysOf(search);

  const handleDaysChange = (nextDays: DashboardDays) => {
    if (nextDays === days) return;
    void navigate({ search: nextDays === 30 ? { days: 30 } : {} });
  };

  return (
    <DashboardPage
      greeting={greeting}
      days={days}
      onDaysChange={handleDaysChange}
      canViewOrders={canView("SHOP_ORDER")}
      canViewProducts={canView("PRODUCT")}
    />
  );
}
