import axiosInstance from "@/lib/axios/instance";
import type { ApiResponse } from "@/lib/types/common";
import type {
  AdminOrderListParams,
  AdminShopOrderPage,
  OrderStatusCount,
  ShopOrderDTO,
  ShopOrderStatus
} from "@/lib/types/shop-order";

/** `GET /shop-order/list` (plan quan-ly-don-hang §5.1). */
export async function getAdminOrders(req: AdminOrderListParams = {}): Promise<AdminShopOrderPage> {
  const params: Record<string, unknown> = {
    page: req.page ?? 1,
    limit: req.limit ?? 10
  };
  if (req.keyword?.trim()) params.keyword = req.keyword.trim();
  if (req.status) params.status = req.status;

  const res = await axiosInstance.get<ApiResponse<AdminShopOrderPage>>("/shop-order/list", {
    params
  });
  return res.data.result;
}

/** `GET /shop-order/status-count` (plan quan-ly-don-hang §5.2): không truyền `keyword` khi rỗng. */
export async function getOrderStatusCount(keyword?: string): Promise<OrderStatusCount> {
  const params: Record<string, string> = {};
  if (keyword?.trim()) params.keyword = keyword.trim();

  const res = await axiosInstance.get<ApiResponse<OrderStatusCount>>("/shop-order/status-count", {
    params
  });
  return res.data.result;
}

/** `GET /shop-order/detail?code=` (plan quan-ly-don-hang §5.3): đơn bất kỳ kèm items và thông tin khách. */
export async function getAdminOrder(code: string): Promise<ShopOrderDTO> {
  const res = await axiosInstance.get<ApiResponse<ShopOrderDTO>>("/shop-order/detail", {
    params: { code }
  });
  return res.data.result;
}

/** `POST /shop-order/status/{id}` (plan quan-ly-don-hang §5.4): chuyển trạng thái theo bảng §3. */
export async function changeOrderStatus(id: number, status: ShopOrderStatus): Promise<ShopOrderDTO> {
  const res = await axiosInstance.post<ApiResponse<ShopOrderDTO>>(`/shop-order/status/${id}`, {
    status
  });
  return res.data.result;
}
