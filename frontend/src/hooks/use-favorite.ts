import { useLocation, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { signInSearch } from "@/lib/sign-in-redirect";
import { useAuthStore } from "@/lib/stores/auth";
import {
  addFavoriteMutationOptions,
  createFavoritesQueryOptions,
  removeFavoriteMutationOptions
} from "@/lib/tanstack/options/favorite";

/** Khoá sessionStorage giữ giày khách bấm ♡ lúc chưa đăng nhập (plan yeu-thich §3 A1). */
export const PENDING_FAVORITE_KEY = "nike.pendingFavorite";

/** Ghi khoá tạm; storage bị chặn thì bỏ qua (khách đăng nhập xong phải bấm lại). */
function rememberPending(productId: number) {
  try {
    sessionStorage.setItem(PENDING_FAVORITE_KEY, String(productId));
  } catch {
    // bỏ qua
  }
}

/**
 * Trạng thái yêu thích của một giày (plan yeu-thich §8 bước 2): `isFavorite` đọc từ cache `my-list`,
 * `toggle` thêm / bỏ (cập nhật lạc quan). Chưa đăng nhập thì `toggle` ghi `nike.pendingFavorite` rồi chuyển sang
 * `/signin?redirect=<trang hiện tại>`. `ready` = đã biết trạng thái (đăng nhập thì chờ `my-list`).
 */
export function useFavorite(productId: number | null | undefined) {
  const navigate = useNavigate();
  const location = useLocation();
  const signedIn = Boolean(useAuthStore((s) => s.accessToken));
  const list = useQuery(createFavoritesQueryOptions(signedIn));
  const add = useMutation(addFavoriteMutationOptions);
  const remove = useMutation(removeFavoriteMutationOptions);

  const isFavorite =
    signedIn && productId != null && (list.data?.some((p) => p.id === productId) ?? false);
  const pending = add.isPending || remove.isPending;
  const ready = productId != null && (!signedIn || !list.isPending);

  const toggle = () => {
    if (productId == null || pending) return;
    if (!signedIn) {
      rememberPending(productId);
      void navigate({ to: "/signin", search: signInSearch(location) });
    } else if (isFavorite) remove.mutate(productId);
    else add.mutate(productId);
  };

  return { isFavorite, toggle, pending, ready, signedIn };
}
