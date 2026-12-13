import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { OrderResultPage } from "@/components/shop/order/order-result-page";
import { requireShopSignIn } from "@/lib/shop/require-sign-in";

/** Giá trị query bất kỳ (router đọc "17971320000041" thành số, "false" thành boolean); sai kiểu thì bỏ, không báo lỗi. */
const queryValue = z.union([z.string(), z.number(), z.boolean()]).optional().catch(undefined);

/**
 * Query payOS / sandbox gắn vào returnUrl / cancelUrl (plan thanh-toan-payos §3, §6.2): `code`, `id`, `cancel`,
 * `status`, `orderCode`. Trang chỉ dùng `status` ("PAID" → bỏ dòng khỏi giỏ); trạng thái thật luôn đọc từ backend.
 */
const payosSearchSchema = z.object({
  code: queryValue,
  id: queryValue,
  cancel: queryValue,
  status: queryValue,
  orderCode: queryValue
});

/** Trang kết quả đơn `/checkout/result/$code` (plan dat-hang §6.8, thanh-toan-payos §6.2): bắt đăng nhập, chỉ chủ đơn xem được. */
export const Route = createFileRoute("/_shop/checkout/result/$code")({
  validateSearch: payosSearchSchema,
  beforeLoad: ({ location }) => requireShopSignIn(location),
  head: () => ({ meta: [{ title: "Order Confirmation | Nike" }] }),
  component: OrderResultRoute
});

function OrderResultRoute() {
  const { code } = Route.useParams();
  const { status } = Route.useSearch();
  return <OrderResultPage key={code} code={code} paidRedirect={status === "PAID"} />;
}
