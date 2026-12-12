import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { AdminPermissionGuard } from "@/components/admin/admin-permission-guard";
import { OrderListPage } from "@/components/admin/order/order-list";
import { orderListSearchSchema, type OrderListSearch } from "@/lib/admin-order-search";

const RESOURCE_CODE = "SHOP_ORDER";

/** Danh sách đơn hàng quản trị `/admin/orders` (plan quan-ly-don-hang §6.2); bộ lọc + trang nằm trên URL. */
export const Route = createFileRoute("/admin/orders/")({
  validateSearch: orderListSearchSchema,
  head: () => ({ meta: [{ title: "Orders | Nike Admin" }] }),
  component: OrdersRoute
});

function OrdersRoute() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });

  const handleSearchChange = (next: OrderListSearch, replace: boolean) =>
    void navigate({ search: next, replace });

  return (
    <AdminPermissionGuard code={RESOURCE_CODE}>
      <OrderListPage search={search} onSearchChange={handleSearchChange} />
    </AdminPermissionGuard>
  );
}
