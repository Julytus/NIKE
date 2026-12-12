import { useInfiniteQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { SectionError } from "@/components/shop/home/section-error";
import { ShopButton } from "@/components/shop/ui/shop-button";
import { myShopOrdersInfiniteOptions } from "@/lib/tanstack/options/shop-order";
import { OrderCard } from "./order-card";
import { OrdersSkeleton } from "./orders-skeleton";

/**
 * Trang `/orders` (plan don-cua-toi §6.2): H1 "Orders", thẻ đơn mới nhất trước, "Load More" khi còn trang sau,
 * trạng thái rỗng / đang tải / lỗi. Route đã bắt đăng nhập ở `beforeLoad`.
 */
export function OrdersListPage() {
  const { data, isPending, isError, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } =
    useInfiniteQuery(myShopOrdersInfiniteOptions);
  const orders = data?.pages.flatMap((p) => p.items) ?? [];

  let body: React.ReactNode;
  if (isPending) body = <OrdersSkeleton />;
  else if (isError && !data)
    body = <SectionError message="Couldn't load your orders." onRetry={() => void refetch()} />;
  else if (orders.length === 0)
    body = (
      <div data-testid="orders-empty" className="flex flex-col items-start gap-6">
        <p className="text-base">You haven&apos;t placed any orders yet.</p>
        <ShopButton asChild variant="primary">
          <Link to="/w">Shop All Shoes</Link>
        </ShopButton>
      </div>
    );
  else
    body = (
      <>
        <ul aria-label="Orders" className="flex flex-col gap-4">
          {orders.map((order) => (
            <OrderCard key={order.id} order={order} />
          ))}
        </ul>
        {hasNextPage && (
          <ShopButton
            variant="outline"
            className="self-center"
            disabled={isFetchingNextPage}
            onClick={() => void fetchNextPage()}
          >
            {isFetchingNextPage ? "Loading…" : "Load More"}
          </ShopButton>
        )}
      </>
    );

  return (
    <div className="mx-auto flex w-full max-w-[880px] flex-col gap-6 px-4 pt-6 pb-16 lg:px-6 lg:pt-10">
      <h1 className="text-[28px] font-medium">Orders</h1>
      {body}
    </div>
  );
}
