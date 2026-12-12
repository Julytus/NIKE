import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";

import { AdminListError } from "@/components/admin/admin-list-error";
import { AdminPermissionGuard } from "@/components/admin/admin-permission-guard";
import { OrderDetail } from "@/components/admin/order/order-detail";
import { OrderNotFound } from "@/components/admin/order/order-not-found";
import { Skeleton } from "@/components/ui/skeleton";
import { apiErrorOf } from "@/lib/axios/error";
import { createAdminOrderDetailQueryOptions } from "@/lib/tanstack/options/shop-order-admin";

const RESOURCE_CODE = "SHOP_ORDER";

/** Chi tiết đơn hàng quản trị `/admin/orders/$code` (plan quan-ly-don-hang §6.3); 404 → "Order not found". */
export const Route = createFileRoute("/admin/orders/$code")({
  head: ({ params }) => ({ meta: [{ title: `Order ${params.code} | Nike Admin` }] }),
  component: OrderDetailRoute
});

function OrderDetailRoute() {
  return (
    <AdminPermissionGuard code={RESOURCE_CODE}>
      <OrderDetailPage />
    </AdminPermissionGuard>
  );
}

function OrderDetailPage() {
  const { code } = Route.useParams();
  const { data, error, isError, refetch } = useQuery(createAdminOrderDetailQueryOptions(code));

  if (isError && apiErrorOf(error).status === 404) return <OrderNotFound />;
  if (isError) {
    return (
      <div className="container mx-auto p-6">
        <AdminListError title="Couldn't load this order" onRetry={() => void refetch()} />
      </div>
    );
  }
  if (!data) {
    return (
      <div className="container mx-auto flex flex-col gap-6 p-6" aria-busy="true">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-10 w-72" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="flex flex-col gap-6 lg:col-span-2">
            <Skeleton className="h-64 w-full" />
            <Skeleton className="h-44 w-full" />
          </div>
          <div className="flex flex-col gap-6">
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-36 w-full" />
            <Skeleton className="h-44 w-full" />
          </div>
        </div>
      </div>
    );
  }

  return <OrderDetail key={data.code} order={data} />;
}
