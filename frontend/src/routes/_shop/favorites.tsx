import { createFileRoute } from "@tanstack/react-router";
import { FavoritesPage } from "@/components/shop/favorite/favorites-page";
import { requireShopSignIn } from "@/lib/shop/require-sign-in";

/** Trang `/favorites` (plan yeu-thich §6.3): bắt đăng nhập, `<title>` "Favourites | Nike". */
export const Route = createFileRoute("/_shop/favorites")({
  beforeLoad: ({ location }) => requireShopSignIn(location),
  head: () => ({ meta: [{ title: "Favourites | Nike" }] }),
  component: FavoritesPage
});
