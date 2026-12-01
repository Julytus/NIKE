import { keepPreviousData, queryOptions, type MutationOptions } from "@tanstack/react-query";
import type { AxiosError } from "axios";

import { apiErrorOf } from "@/lib/axios/error";
import {
  changeAdminProductStatus,
  getAdminProduct,
  getAdminProductList,
  updateAdminProductImages,
  uploadAdminProductImage,
  upsertAdminProduct
} from "@/lib/axios/product-admin";
import { PRODUCTS_QUERY_KEY } from "@/lib/tanstack/options/product";
import type { ErrorResponse } from "@/lib/types/common";
import type {
  AdminProduct,
  AdminProductImage,
  AdminProductImagesRequest,
  AdminProductImageUploadRequest,
  AdminProductListParams,
  AdminProductStatusRequest,
  AdminProductUpsertRequest
} from "@/lib/types/product-admin";

export const ADMIN_PRODUCTS_QUERY_KEY = ["admin-products"] as const;

/** Lỗi server đã hiện ngay dưới ô nhập (plan quan-ly-giay §6.3) nên không bật thêm toast. */
export const SLUG_IN_USE = "This slug is already in use.";
export const STYLE_CODE_IN_USE = "This style code is already in use.";

/** Ghi sản phẩm làm mới cả danh sách / chi tiết quản trị lẫn cửa hàng (không cache ở backend). */
const INVALIDATES = [ADMIN_PRODUCTS_QUERY_KEY, PRODUCTS_QUERY_KEY];

type MutationError = AxiosError<ErrorResponse>;

export const createAdminProductListQueryOptions = (req: AdminProductListParams) =>
  queryOptions({
    queryKey: [...ADMIN_PRODUCTS_QUERY_KEY, "list", req],
    queryFn: () => getAdminProductList(req),
    placeholderData: keepPreviousData,
    retry: 1
  });

/** 404 là kết quả hợp lệ ("Product not found"), không thử lại. */
export const createAdminProductQueryOptions = (id: number) =>
  queryOptions({
    queryKey: [...ADMIN_PRODUCTS_QUERY_KEY, "detail", id],
    queryFn: () => getAdminProduct(id),
    retry: (count, error) => apiErrorOf(error).status !== 404 && count < 1
  });

export const createUpsertAdminProductMutationOptions = (
  isEdit: boolean
): MutationOptions<AdminProduct, MutationError, AdminProductUpsertRequest> => ({
  mutationKey: [...ADMIN_PRODUCTS_QUERY_KEY, "upsert"],
  mutationFn: upsertAdminProduct,
  meta: {
    invalidatesQuery: INVALIDATES,
    successMessage: isEdit ? "Product saved" : "Product created",
    errorMessage: "Couldn't save product",
    silentError: (error) => {
      const message = apiErrorOf(error).message;
      return message === SLUG_IN_USE || message === STYLE_CODE_IN_USE;
    }
  }
});

export const uploadAdminProductImageMutationOptions: MutationOptions<
  AdminProductImage[],
  MutationError,
  AdminProductImageUploadRequest
> = {
  mutationKey: [...ADMIN_PRODUCTS_QUERY_KEY, "image-upload"],
  mutationFn: uploadAdminProductImage,
  meta: {
    invalidatesQuery: INVALIDATES,
    successMessage: "Image uploaded",
    errorMessage: "Couldn't upload image"
  }
};

export const updateAdminProductImagesMutationOptions: MutationOptions<
  AdminProductImage[],
  MutationError,
  AdminProductImagesRequest
> = {
  mutationKey: [...ADMIN_PRODUCTS_QUERY_KEY, "image-update"],
  mutationFn: updateAdminProductImages,
  meta: {
    invalidatesQuery: INVALIDATES,
    successMessage: "Images updated",
    errorMessage: "Couldn't update images"
  }
};

export const changeAdminProductStatusMutationOptions: MutationOptions<
  AdminProduct,
  MutationError,
  AdminProductStatusRequest
> = {
  mutationKey: [...ADMIN_PRODUCTS_QUERY_KEY, "change-status"],
  mutationFn: changeAdminProductStatus,
  meta: {
    invalidatesQuery: INVALIDATES,
    successMessage: (data) =>
      (data as AdminProduct).status === "PUBLISHED" ? "Product published" : "Product hidden",
    errorMessage: "Couldn't change product status"
  }
};
