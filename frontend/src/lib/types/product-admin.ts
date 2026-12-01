import type { PagedResult } from "@/lib/types/common";

export type ProductStatus = "DRAFT" | "PUBLISHED" | "HIDDEN";
export type ProductGender = "MEN" | "WOMEN" | "UNISEX" | "BOYS" | "GIRLS";
export type ProductBadge = "JUST_IN" | "BESTSELLER";

/** Ảnh sản phẩm như backend trả (plan quan-ly-giay §5.2); `sortOrder` liên tục 1..n. */
export interface AdminProductImage {
  id: number;
  productId: number;
  url: string;
  sortOrder: number;
}

/** Một size của sản phẩm (plan quan-ly-giay §5.2). */
export interface AdminProductSize {
  id: number;
  productId: number;
  sizeLabel: string;
  sizeValue: number;
  stock: number;
}

/** Sản phẩm ở trang quản trị (plan quan-ly-giay §5.1, §5.2). `images` / `sizes` chỉ có ở `get` và `update`. */
export interface AdminProduct {
  id: number;
  slug: string;
  styleCode: string;
  name: string;
  subtitle: string;
  gender: ProductGender;
  categoryId: number;
  categoryName: string | null;
  description: string;
  price: number;
  salePrice: number | null;
  badge: ProductBadge | null;
  status: ProductStatus;
  createdTime: string;
  updatedTime: string;
  imageUrl: string | null;
  imageCount: number;
  totalStock: number;
  images: AdminProductImage[] | null;
  sizes: AdminProductSize[] | null;
}

/** `GET /product/list` (plan §5.1). Khoá không có giá trị thì không gửi. */
export interface AdminProductListParams {
  keyword?: string;
  categoryId?: number;
  status?: ProductStatus;
  page?: number;
  limit?: number;
}

export type AdminProductListDTO = PagedResult<AdminProduct>;

/** Một dòng size gửi lên: `id` / `sizeLabel` do server quản (plan §5.3). */
export interface AdminProductSizeInput {
  sizeValue: number;
  stock: number;
}

/** Body `POST /product/update`: không có `id` = thêm mới (plan §5.3). */
export interface AdminProductUpsertRequest {
  id?: number;
  name: string;
  slug: string;
  styleCode: string;
  subtitle: string;
  categoryId: number;
  gender: ProductGender;
  description: string;
  price: number;
  salePrice: number | null;
  badge: ProductBadge | null;
  sizes: AdminProductSizeInput[];
}

/** Body `POST /product/image/update`: danh sách ảnh giữ lại theo thứ tự mới (plan §5.5). */
export interface AdminProductImagesRequest {
  productId: number;
  imageIds: number[];
}

export interface AdminProductImageUploadRequest {
  productId: number;
  file: File;
}

/** Body `POST /product/change-status` (plan §5.6). */
export interface AdminProductStatusRequest {
  id: number;
  status: Exclude<ProductStatus, "DRAFT">;
}
