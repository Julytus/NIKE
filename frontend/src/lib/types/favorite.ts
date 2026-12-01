import type { ProductBadge } from "@/lib/types/product";

/**
 * Một phần tử của `GET /favorite/my-list` (plan yeu-thich §5.1): field thẻ sản phẩm + `favoritedTime`.
 * Các field khác của `Product` (mô tả, size, tồn kho…) backend trả `null` nên không khai báo.
 */
export interface FavoriteDTO {
  id: number;
  slug: string;
  name: string;
  subtitle: string;
  gender: string;
  categoryId: number;
  price: number;
  salePrice: number | null;
  badge: ProductBadge | null;
  status: string;
  imageUrl: string;
  /** Lúc thích (ISO, giờ server) */
  favoritedTime: string;
}

/** Dòng yêu thích như `POST /favorite/add` trả (plan yeu-thich §5.2). */
export interface FavoriteRowDTO {
  id: number;
  userId: number;
  productId: number;
  createdTime: string;
}

/** Body `POST /favorite/add` và `/favorite/remove`: `user_id` luôn lấy từ token, không gửi. */
export interface FavoriteRequest {
  productId: number;
}
