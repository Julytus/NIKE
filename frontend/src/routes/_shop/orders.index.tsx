import { createFileRoute } from "@tanstack/react-router";
import { OrdersListPage } from "@/components/shop/order/orders-list-page";
import { requireShopSignIn } from "@/lib/shop/require-sign-in";

/** Trang `/orders` (plan don-cua-toi §6.2): bắt đăng nhập, `<title>` "Orders | Nike". */
export const Route = createFileRoute("/_shop/orders/")({
  beforeLoad: ({ location }) => requireShopSignIn(location),
  head: () => ({ meta: [{ title: "Orders | Nike" }] }),
  component: OrdersListPage
});
