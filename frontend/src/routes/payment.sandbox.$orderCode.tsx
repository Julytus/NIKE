import { createFileRoute } from "@tanstack/react-router";
import { SandboxPage } from "@/components/payment/sandbox-page";

/**
 * Trang thanh toán giả lập `/payment/sandbox/$orderCode` (plan thanh-toan-payos §6.4): route gốc (không header / footer
 * cửa hàng), không bắt đăng nhập — đóng vai trang của cổng payOS khi backend dùng cổng `SANDBOX`.
 */
export const Route = createFileRoute("/payment/sandbox/$orderCode")({
  head: () => ({ meta: [{ title: "Payment Sandbox" }] }),
  component: SandboxRoute
});

function SandboxRoute() {
  const { orderCode } = Route.useParams();
  return <SandboxPage key={orderCode} orderCode={orderCode} />;
}
