import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { Check, Clock, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { SectionError } from "@/components/shop/home/section-error";
import { ShopButton } from "@/components/shop/ui/shop-button";
import { apiErrorOf } from "@/lib/axios/error";
import { formatTime, resultState, type PaymentResultState } from "@/lib/shop/order-status";
import { useCart } from "@/lib/stores/cart";
import {
  createPaymentCheckQueryOptions,
  createShopOrderQueryOptions
} from "@/lib/tanstack/options/shop-order";
import type { ShopOrderDTO } from "@/lib/types/shop-order";
import { cn } from "@/lib/utils";
import { formatVnd } from "@/lib/utils/money";
import { CancelOrderDialog } from "./cancel-order-dialog";
import { OrderNotFound } from "./order-not-found";
import { OrderSections } from "./order-sections";
import { OrderSkeleton } from "./order-skeleton";

/**
 * Trang kết quả đơn `/checkout/result/$code` (plan dat-hang §6.8, thanh-toan-payos §6.2). Đặt COD xong, `/checkout`
 * đã nạp sẵn đơn vào cache nên trang hiện ngay; mở thẳng URL (hoặc payOS chuyển về) thì tải `GET /shop-order/get`
 * (404 → "Order Not Found"). Đơn payOS có 4 trạng thái (`data-state`): chờ trả (hỏi `payment-check` mỗi 5 giây),
 * đã trả, đã huỷ, hết hạn. `paidRedirect` = query `status=PAID` của payOS: chỉ khi đó mới bỏ các dòng của đơn khỏi giỏ.
 */
export function OrderResultPage({ code, paidRedirect = false }: { code: string; paidRedirect?: boolean }) {
  const { data, error, isPending, isError, refetch } = useQuery(createShopOrderQueryOptions(code));

  let body: React.ReactNode;
  if (isPending) body = <OrderSkeleton />;
  else if (isError)
    body =
      apiErrorOf(error).status === 404 ? (
        <OrderNotFound />
      ) : (
        <SectionError message="Couldn't load your order." onRetry={() => void refetch()} />
      );
  else body = <OrderResult order={data} paidRedirect={paidRedirect} />;

  return <div className="mx-auto w-full max-w-[752px] px-4 pt-6 pb-16 lg:pt-10">{body}</div>;
}

/** Icon đầu trang theo trạng thái (§6.2): ✓ xanh, đồng hồ nền xám, ✕ đỏ. */
function ResultIcon({ state }: { state: PaymentResultState | null }) {
  const Icon = state === "pending" ? Clock : state === "cancelled" || state === "expired" ? X : Check;
  return (
    <span
      className={cn(
        "flex size-12 items-center justify-center rounded-full",
        state === "pending"
          ? "bg-(--sh-surface) text-(--sh-fg)"
          : state === "cancelled" || state === "expired"
            ? "bg-(--sh-danger) text-white"
            : "bg-(--sh-success) text-white"
      )}
    >
      <Icon aria-hidden="true" className="size-7" strokeWidth={2.5} />
    </span>
  );
}

const TITLES: Record<PaymentResultState, string> = {
  pending: "Waiting for your payment",
  paid: "Thank you for your order",
  cancelled: "Payment cancelled",
  expired: "Payment time expired"
};

function OrderResult({ order, paidRedirect }: { order: ShopOrderDTO; paidRedirect: boolean }) {
  const state = resultState(order);
  const [cancelOpen, setCancelOpen] = useState(false);
  const removeMany = useCart((s) => s.removeMany);
  const navigate = useNavigate();

  // Đơn chờ trả: hỏi cổng ngay và mỗi 5 giây; kết quả ghi vào cache `get` nên rời trạng thái chờ là query tự tắt
  useQuery({ ...createPaymentCheckQueryOptions(order), enabled: state === "pending" });

  // Vừa trả xong (payOS chuyển về kèm `status=PAID`): bỏ các dòng của đơn khỏi giỏ một lần, rồi xoá query khỏi URL
  // (`replace`) để mở lại trang không xoá giỏ nữa (§6.2). Huỷ / hết hạn không đụng giỏ.
  const cleared = useRef(false);
  useEffect(() => {
    if (state !== "paid" || !paidRedirect || cleared.current) return;
    cleared.current = true;
    removeMany(order.items.map((i) => i.sizeId));
    void navigate({
      to: "/checkout/result/$code",
      params: { code: order.code },
      search: {},
      replace: true
    });
  }, [state, paidRedirect, order, removeMany, navigate]);

  const ended = state === "cancelled" || state === "expired";

  return (
    <div data-testid="order-result" data-state={state ?? undefined} className="flex flex-col gap-8">
      <div className="flex flex-col items-start gap-4">
        <ResultIcon state={state} />
        <h1 className="text-[28px] font-medium">{state ? TITLES[state] : TITLES.paid}</h1>
        <div className="flex flex-col gap-1 text-base">
          <p>
            <span className="text-(--sh-muted)">Order number</span>{" "}
            <span data-testid="order-code" className="font-medium">
              {order.code}
            </span>
          </p>
          <PayNote order={order} state={state} />
        </div>
      </div>

      {state === "pending" && (
        <div className="flex flex-col gap-3 sm:flex-row">
          <ShopButton asChild variant="primary" className="w-full sm:w-auto">
            <a href={order.paymentUrl ?? undefined} data-testid="order-continue-payment">
              Continue Payment
            </a>
          </ShopButton>
          <ShopButton
            variant="outline"
            data-testid="order-cancel"
            className="w-full sm:w-auto"
            onClick={() => setCancelOpen(true)}
          >
            Cancel Order
          </ShopButton>
        </div>
      )}
      {/* Luôn mount để đơn đổi trạng thái (đã huỷ) không gỡ hộp đang mở (như don-cua-toi) */}
      {order.paymentMethod === "PAYOS" && (
        <CancelOrderDialog order={order} open={cancelOpen} onOpenChange={setCancelOpen} />
      )}

      <OrderSections order={order} />

      {state !== "pending" && (
        <div className="flex flex-col items-start gap-4">
          {/* Đơn payOS: nút rộng hết màn ở mobile (§6.6); đơn COD giữ nguyên như dat-hang §6.8 */}
          <ShopButton asChild variant="primary" className={cn(state && "w-full sm:w-auto")}>
            {ended ? <Link to="/cart">Return to Bag</Link> : <Link to="/w">Continue Shopping</Link>}
          </ShopButton>
          <Link
            to="/orders/$code"
            params={{ code: order.code }}
            data-testid="order-view-link"
            className="text-base font-medium underline underline-offset-4 hover:text-(--sh-muted)"
          >
            View Order
          </Link>
        </div>
      )}
    </div>
  );
}

/** Dòng dưới mã đơn (testid `order-pay-note`, §6.2); đơn COD giữ câu của dat-hang §6.8. */
function PayNote({ order, state }: { order: ShopOrderDTO; state: PaymentResultState | null }) {
  switch (state) {
    case "pending":
      return (
        <div data-testid="order-pay-note" className="flex flex-col gap-1">
          <p>
            Complete your payment by {formatTime(order.paymentExpiresAt ?? "")} or this order will be cancelled
            automatically.
          </p>
          <p className="text-sm text-(--sh-muted)">
            This page updates automatically once your payment is confirmed.
          </p>
        </div>
      );
    case "paid":
      return <p data-testid="order-pay-note">Paid {formatVnd(order.total)} via payOS.</p>;
    case "cancelled":
      return (
        <p data-testid="order-pay-note">Order {order.code} has been cancelled. Your bag is still saved.</p>
      );
    case "expired":
      return (
        <p data-testid="order-pay-note">
          Order {order.code} was cancelled because payment wasn&apos;t completed within 15 minutes. Your bag is
          still saved.
        </p>
      );
    default:
      return <p data-testid="order-pay-note">Pay {formatVnd(order.total)} in cash when your order arrives.</p>;
  }
}
