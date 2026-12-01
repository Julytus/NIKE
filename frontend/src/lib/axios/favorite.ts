import axiosInstance from "@/lib/axios/instance";
import type { ApiResponse } from "@/lib/types/common";
import type { FavoriteDTO, FavoriteRequest, FavoriteRowDTO } from "@/lib/types/favorite";

/** `GET /favorite/my-list` — giày PUBLISHED đã thích, mới nhất trước (plan yeu-thich §5.1). */
export async function getFavorites(): Promise<FavoriteDTO[]> {
  const res = await axiosInstance.get<ApiResponse<FavoriteDTO[]>>("/favorite/my-list");
  return res.data.result;
}

/** `POST /favorite/add` — thêm (gọi lặp vẫn 200, trả dòng cũ); 404 khi giày không còn bán (§5.2). */
export async function addFavorite(productId: number): Promise<FavoriteRowDTO> {
  const body: FavoriteRequest = { productId };
  const res = await axiosInstance.post<ApiResponse<FavoriteRowDTO>>("/favorite/add", body);
  return res.data.result;
}

/** `POST /favorite/remove` — bỏ yêu thích, chưa có vẫn 200 `true` (§5.3). */
export async function removeFavorite(productId: number): Promise<boolean> {
  const body: FavoriteRequest = { productId };
  const res = await axiosInstance.post<ApiResponse<boolean>>("/favorite/remove", body);
  return res.data.result;
}
