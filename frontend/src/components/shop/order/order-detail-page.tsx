import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { useState } from "react";
import { SectionError } from "@/components/shop/home/section-error";
import { ShopButton } from "@/components/shop/ui/shop-button";
import { apiErrorOf } from "@/lib/axios/error";
import { canCancel, formatOrderDate, formatTime } from "@/lib/shop/order-status";
import { createShopOrderQueryOptions } from "@/lib/tanstack/options/shop-order";
import type { ShopOrderDTO } from "@/lib/types/shop-order";
import { CancelOrderDialog } from "./cancel-order-dialog";
import { OrderNotFound } from "./order-not-found";
import { OrderProgress } from "./order-progress";
import { OrderSections } from "./order-sections";
import { OrderSkeleton } from "./order-skeleton";
import { OrderStatusLabel } from "./order-status-label";

/**
 * Chi tiết đơn `/orders/$code` (plan don-cua-toi §6.3): "‹ Back to Orders", H1 "Order <mã>", ngày đặt · trạng thái,
 * tiến trình (đơn huỷ: hộp "Cancelled on …"; đơn payOS chờ trả: hộp vàng "Complete your payment by …" + "Continue Payment",
 * plan thanh-toan-payos §6.3), nút "Cancel Order" (đơn "PLACED" / chờ trả) hoặc dòng khoá huỷ, rồi giao tới /
 * dòng / tổng dùng chung với trang xác nhận. 404 (không có / của người khác) → "Order Not Found" + "Back to Orders".
 */
export function OrderDetailPage({ code }: { code: string }) {
  const { data, error, isPending, isError, refetch } = useQuery(createShopOrderQueryOptions(code));
  const notFound = isError && apiErrorOf(error).status === 404;

  let body: React.ReactNode;
  if (isPending) body = <OrderSkeleton />;
  else if (notFound) body = <OrderNotFound back="orders" />;
  else if (isError) body = <SectionError message="Couldn't load your order." onRetry={() => void refetch()} />;
  else body = <OrderDetail order={data} />;

  return (
    <div className="mx-auto flex w-full max-w-[880px] flex-col gap-6 px-4 pt-6 pb-16 lg:px-6 lg:pt-10">
      {!notFound && (
        <Link
          to="/orders"
          className="-ml-1 flex items-center gap-1 self-start rounded-sm text-sm font-medium hover:text-(--sh-muted) focus-visible:ring-2 focus-visible:ring-(--sh-fg)/50 focus-visible:outline-none"
        >
          <ChevronLeft aria-hidden="true" className="size-4" />
          Back to Orders
        </Link>
      )}
      {body}
    </div>
  );
}

function OrderDetail({ order }: { order: ShopOrderDTO }) {
  const [cancelOpen, setCancelOpen] = useState(false);
  const cancelled = order.status === "CANCELLED";
  const awaiting = order.status === "PENDING_PAYMENT";

  return (
    <div data-testid="order-detail" className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-[28px] font-medium break-words">Order {order.code}</h1>
        <p className="flex flex-wrap items-center gap-x-2 text-base">
          <span data-testid="order-placed-date">Placed on {formatOrderDate(order.createdTime)}</span>
          <span aria-hidden="true" className="text-(--sh-muted)">
            ·
          </span>
          <OrderStatusLabel status={order.status} testId="order-status" />
        </p>
      </div>

      {cancelled ? (
        <p
          data-testid="order-cancelled-note"
          className="rounded-[12px] bg-[#FDEDED] p-4 text-base font-medium text-(--sh-danger)"
        >
          {order.cancelledBy === "STORE" ? "Cancelled by Nike on " : "Cancelled on "}
          {formatOrderDate(order.cancelledTime ?? order.updatedTime)}
          {order.cancelledBy === "SYSTEM" && (
            <span className="mt-1 block font-normal">Payment wasn&apos;t completed in time.</span>
          )}
        </p>
      ) : awaiting ? (
        <p data-testid="order-awaiting-note" className="rounded-[12px] bg-[#FEF6E6] p-4 text-base font-medium">
          Complete your payment by {formatTime(order.paymentExpiresAt ?? "")} to place this order.
        </p>
      ) : (
        <OrderProgress status={order.status} />
      )}

      {canCancel(order.status) ? (
        <div className="flex flex-col gap-3 sm:flex-row">
          {awaiting && order.paymentUrl && (
            <ShopButton asChild variant="primary" className="w-full sm:w-auto">
              <a href={order.paymentUrl} data-testid="order-continue-payment">
                Continue Payment
              </a>
            </ShopButton>
          )}
          <ShopButton
            variant="outline"
            data-testid="order-cancel"
            className={awaiting ? "w-full sm:w-auto" : "self-start"}
            onClick={() => setCancelOpen(true)}
          >
            Cancel Order
          </ShopButton>
        </div>
      ) : (
        !cancelled && (
          <p data-testid="order-cancel-locked" className="text-base text-(--sh-muted)">
            This order can no longer be cancelled.
          </p>
        )
      )}
      <CancelOrderDialog order={order} open={cancelOpen} onOpenChange={setCancelOpen} />

      <OrderSections order={order} />
    </div>
  );
}
