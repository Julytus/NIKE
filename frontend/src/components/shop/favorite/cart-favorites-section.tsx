import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { SectionError } from "@/components/shop/home/section-error";
import { ProductCard } from "@/components/shop/product/product-card";
import { ProductRail } from "@/components/shop/product/product-rail";
import { useAuthStore } from "@/lib/stores/auth";
import { createFavoritesQueryOptions, isPlaceholder } from "@/lib/tanstack/options/favorite";

const TITLE = "Favourites";
const HEADING_ID = "cart-favorites-title";
const LINK_CLASS = "underline underline-offset-2 hover:text-(--sh-muted)";

/**
 * Khối "Favourites" cuối trang giỏ (plan yeu-thich §6.2): chưa đăng nhập → lời mời "Join Us or Sign In"
 * (quay lại `/cart`); đã đăng nhập → dải thẻ (`ProductRail`) hoặc "There are no items saved to your favourites.".
 */
export function CartFavoritesSection() {
  const signedIn = Boolean(useAuthStore((s) => s.accessToken));
  const { data, isPending, isError, refetch } = useQuery(createFavoritesQueryOptions(signedIn));
  const items = data?.filter((p) => !isPlaceholder(p)) ?? [];

  if (signedIn && items.length > 0) {
    return (
      <section data-testid="cart-favorites" aria-labelledby={HEADING_ID}>
        <ProductRail title={TITLE} headingId={HEADING_ID}>
          {items.map((p) => (
            <li key={p.id}>
              <ProductCard product={p} />
            </li>
          ))}
        </ProductRail>
      </section>
    );
  }

  let body: React.ReactNode = null;
  if (!signedIn) {
    body = (
      <p className="text-base">
        Want to view your favourites?{" "}
        <Link to="/signin" search={{ redirect: "/cart" }} className={LINK_CLASS}>
          Join Us
        </Link>{" "}
        or{" "}
        <Link to="/signin" search={{ redirect: "/cart" }} className={LINK_CLASS}>
          Sign In
        </Link>
      </p>
    );
  } else if (isError) {
    body = <SectionError message="Couldn't load your favourites." onRetry={() => void refetch()} />;
  } else if (!isPending) {
    body = <p className="text-base">There are no items saved to your favourites.</p>;
  }

  return (
    <section data-testid="cart-favorites" aria-labelledby={HEADING_ID} aria-busy={signedIn && isPending}>
      <h2 id={HEADING_ID} className="mb-4 text-2xl font-medium">
        {TITLE}
      </h2>
      {body}
    </section>
  );
}
