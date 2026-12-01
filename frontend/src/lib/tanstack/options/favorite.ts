import { queryOptions, type MutationOptions } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import { toast } from "sonner";

import { addFavorite, getFavorites, removeFavorite } from "@/lib/axios/favorite";
import { queryClient } from "@/lib/tanstack/query-client";
import type { ErrorResponse } from "@/lib/types/common";
import type { FavoriteDTO } from "@/lib/types/favorite";

export const FAVORITES_QUERY_KEY = ["favorites"] as const;
const FAVORITES_LIST_KEY = [...FAVORITES_QUERY_KEY, "list"] as const;

/** `my-list` của người đang đăng nhập; chưa đăng nhập thì không gọi (`enabled`). Cache xoá khi đổi / thoát tài khoản. */
export const createFavoritesQueryOptions = (signedIn: boolean) =>
  queryOptions({
    queryKey: FAVORITES_LIST_KEY,
    queryFn: getFavorites,
    enabled: signedIn,
    retry: 1
  });

/** Thẻ tạm của cập nhật lạc quan khi thêm: `slug` rỗng → danh sách lọc bỏ bằng `isPlaceholder`. */
const PLACEHOLDER: FavoriteDTO = {
  id: 0,
  slug: "",
  name: "",
  subtitle: "",
  gender: "",
  categoryId: 0,
  price: 0,
  salePrice: null,
  badge: null,
  status: "PUBLISHED",
  imageUrl: "",
  favoritedTime: ""
};

type FavoriteError = AxiosError<ErrorResponse>;
type FavoriteContext = { previous: FavoriteDTO[] | undefined };

/** Toast lỗi dùng chung (plan yeu-thich §6.4): 404 → giày không còn bán, còn lại → lỗi chung. */
function notifyFailure(err: FavoriteError) {
  toast.error(
    err.response?.status === 404
      ? "This product is no longer available."
      : "Couldn't update your favourites. Please try again."
  );
}

/** Sửa cache `my-list` ngay (cập nhật lạc quan), trả bản cũ để `onError` trả lại. Chưa tải xong thì không đụng. */
async function patchList(update: (list: FavoriteDTO[]) => FavoriteDTO[]): Promise<FavoriteContext> {
  await queryClient.cancelQueries({ queryKey: FAVORITES_LIST_KEY });
  const previous = queryClient.getQueryData<FavoriteDTO[]>(FAVORITES_LIST_KEY);
  if (previous) queryClient.setQueryData(FAVORITES_LIST_KEY, update(previous));
  return { previous };
}

const restoreList = (_err: FavoriteError, _productId: number, context?: FavoriteContext) => {
  if (context?.previous) queryClient.setQueryData(FAVORITES_LIST_KEY, context.previous);
};

/**
 * Thêm yêu thích, cập nhật lạc quan: thêm ngay một thẻ tạm (`slug` rỗng, danh sách không hiện) để nút đổi trạng thái;
 * `onSettled` (meta) tải lại `my-list` lấy thẻ thật. Toast lỗi nằm ở `onError` vì message cố định theo plan §6.4,
 * không dùng message của backend (`silentError`).
 */
export const addFavoriteMutationOptions: MutationOptions<unknown, FavoriteError, number, FavoriteContext> = {
  mutationKey: [...FAVORITES_QUERY_KEY, "add"],
  mutationFn: addFavorite,
  onMutate: (productId) =>
    patchList((list) =>
      list.some((p) => p.id === productId)
        ? list
        : [{ ...PLACEHOLDER, id: productId, favoritedTime: new Date().toISOString() }, ...list]
    ),
  onError: (err, productId, context) => {
    restoreList(err, productId, context);
    notifyFailure(err);
  },
  meta: { invalidatesQuery: [FAVORITES_QUERY_KEY], silentError: true }
};

/**
 * Thêm không lạc quan: dùng cho "tự thêm sau khi đăng nhập" (plan yeu-thich §3 A1), để nút chỉ đổi sang
 * "Favourited" khi server đã ghi.
 */
export const addPendingFavoriteMutationOptions: MutationOptions<unknown, FavoriteError, number> = {
  mutationKey: [...FAVORITES_QUERY_KEY, "add-pending"],
  mutationFn: addFavorite,
  onError: (err) => notifyFailure(err),
  meta: { invalidatesQuery: [FAVORITES_QUERY_KEY], silentError: true }
};

/** Bỏ yêu thích, cập nhật lạc quan: thẻ / nút đổi ngay, lỗi thì trả lại + toast. */
export const removeFavoriteMutationOptions: MutationOptions<unknown, FavoriteError, number, FavoriteContext> = {
  mutationKey: [...FAVORITES_QUERY_KEY, "remove"],
  mutationFn: removeFavorite,
  onMutate: (productId) => patchList((list) => list.filter((p) => p.id !== productId)),
  onError: (err, productId, context) => {
    restoreList(err, productId, context);
    notifyFailure(err);
  },
  meta: { invalidatesQuery: [FAVORITES_QUERY_KEY], silentError: true }
};

export const isPlaceholder = (p: FavoriteDTO) => p.slug === "";
