import { createFileRoute } from "@tanstack/react-router";
import { OrderDetailPage } from "@/components/shop/order/order-detail-page";
import { requireShopSignIn } from "@/lib/shop/require-sign-in";

/** Chi tiết đơn `/orders/$code` (plan don-cua-toi §6.3): bắt đăng nhập, chỉ chủ đơn xem được. */
export const Route = createFileRoute("/_shop/orders/$code")({
  beforeLoad: ({ location }) => requireShopSignIn(location),
  head: ({ params }) => ({ meta: [{ title: `Order ${params.code} | Nike` }] }),
  component: OrderDetailRoute
});

function OrderDetailRoute() {
  const { code } = Route.useParams();
  return <OrderDetailPage key={code} code={code} />;
}
