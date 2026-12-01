import axiosInstance from "@/lib/axios/instance";
import type { ApiResponse } from "@/lib/types/common";
import type {
  AdminProduct,
  AdminProductImage,
  AdminProductImagesRequest,
  AdminProductImageUploadRequest,
  AdminProductListDTO,
  AdminProductListParams,
  AdminProductStatusRequest,
  AdminProductUpsertRequest
} from "@/lib/types/product-admin";

/** `GET /product/list` (plan quan-ly-giay §5.1). */
export async function getAdminProductList(
  req: AdminProductListParams = {}
): Promise<AdminProductListDTO> {
  const params: Record<string, unknown> = { page: req.page ?? 1, limit: req.limit ?? 10 };
  if (req.keyword?.trim()) params.keyword = req.keyword.trim();
  if (req.categoryId) params.categoryId = req.categoryId;
  if (req.status) params.status = req.status;

  const res = await axiosInstance.get<ApiResponse<AdminProductListDTO>>("/product/list", {
    params
  });
  return res.data.result;
}

/** `GET /product/get?id=` (§5.2): sản phẩm mọi trạng thái kèm ảnh + size. */
export async function getAdminProduct(id: number): Promise<AdminProduct> {
  const res = await axiosInstance.get<ApiResponse<AdminProduct>>("/product/get", {
    params: { id }
  });
  return res.data.result;
}

/** `POST /product/update` (§5.3): thêm (không `id`) hoặc sửa kèm danh sách size. */
export async function upsertAdminProduct(payload: AdminProductUpsertRequest): Promise<AdminProduct> {
  const res = await axiosInstance.post<ApiResponse<AdminProduct>>("/product/update", payload);
  return res.data.result;
}

/** `POST /product/image/upload` (§5.4): multipart, trả danh sách ảnh sau khi thêm. */
export async function uploadAdminProductImage(
  req: AdminProductImageUploadRequest
): Promise<AdminProductImage[]> {
  const body = new FormData();
  body.append("productId", String(req.productId));
  body.append("file", req.file);
  // Không tự đặt Content-Type: trình duyệt thêm boundary
  const res = await axiosInstance.post<ApiResponse<AdminProductImage[]>>(
    "/product/image/upload",
    body
  );
  return res.data.result;
}

/** `POST /product/image/update` (§5.5): ảnh giữ lại theo thứ tự mới, ảnh vắng mặt bị xoá. */
export async function updateAdminProductImages(
  req: AdminProductImagesRequest
): Promise<AdminProductImage[]> {
  const res = await axiosInstance.post<ApiResponse<AdminProductImage[]>>(
    "/product/image/update",
    req
  );
  return res.data.result;
}

/** `POST /product/change-status` (§5.6): xuất bản hoặc ẩn. */
export async function changeAdminProductStatus(
  req: AdminProductStatusRequest
): Promise<AdminProduct> {
  const res = await axiosInstance.post<ApiResponse<AdminProduct>>("/product/change-status", req);
  return res.data.result;
}
