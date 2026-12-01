import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { SectionError } from "@/components/shop/home/section-error";
import { ProductCard } from "@/components/shop/product/product-card";
import { ShopButton } from "@/components/shop/ui/shop-button";
import { createFavoritesQueryOptions, isPlaceholder } from "@/lib/tanstack/options/favorite";
import { FavoriteIconButton } from "./favorite-icon-button";
import { FavoritesSkeleton } from "./favorites-skeleton";

/**
 * Trang `/favorites` (plan yeu-thich §6.3): H1 + số mục, lưới thẻ (3 cột từ 960px, dưới đó 2 cột) có nút tim bỏ yêu
 * thích ở góc ảnh, trạng thái trống / đang tải / lỗi. Route đã bắt đăng nhập ở `beforeLoad`.
 */
export function FavoritesPage() {
  const { data, isPending, isError, refetch } = useQuery(createFavoritesQueryOptions(true));
  const items = data?.filter((p) => !isPlaceholder(p)) ?? [];

  let body: React.ReactNode;
  if (isPending) body = <FavoritesSkeleton />;
  else if (isError)
    body = <SectionError message="Couldn't load your favourites." onRetry={() => void refetch()} />;
  else if (items.length === 0)
    body = (
      <div className="flex flex-col items-start gap-6">
        <p data-testid="favorites-empty" className="text-base">
          Items added to your Favourites will be saved here.
        </p>
        <ShopButton asChild variant="primary">
          <Link to="/w">Shop All Shoes</Link>
        </ShopButton>
      </div>
    );
  else
    body = (
      <ul
        aria-label="Favourites"
        className="grid grid-cols-2 gap-x-1 gap-y-8 min-[960px]:grid-cols-3 min-[960px]:gap-x-3 min-[960px]:gap-y-12"
      >
        {items.map((p) => (
          <li key={p.id} data-testid="favorite-card" data-product-id={p.id} className="relative">
            <ProductCard product={p} testId="favorite-card-link" showDiscount />
            <FavoriteIconButton
              productId={p.id}
              name={p.name}
              variant="remove"
              testId="favorite-remove"
              className="absolute top-3 right-3"
            />
          </li>
        ))}
      </ul>
    );

  return (
    <div className="mx-auto flex w-full max-w-[1148px] flex-col gap-6 px-4 pt-6 pb-16 lg:px-6 lg:pt-10">
      <div className="flex items-baseline gap-2">
        <h1 className="text-2xl font-medium">Favourites</h1>
        {data && !isError && (
          <span data-testid="favorites-count" className="text-2xl text-(--sh-muted)">
            ({items.length})
          </span>
        )}
      </div>
      {body}
    </div>
  );
}
