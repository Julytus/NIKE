import { keepPreviousData, mutationOptions, queryOptions } from "@tanstack/react-query";

import { apiErrorOf } from "@/lib/axios/error";
import {
  changeOrderStatus,
  getAdminOrder,
  getAdminOrders,
  getOrderStatusCount
} from "@/lib/axios/shop-order-admin";
import { queryClient } from "@/lib/tanstack/query-client";
import type { AdminOrderListParams, ShopOrderDTO, ShopOrderStatus } from "@/lib/types/shop-order";

/** Gốc mọi query quản trị đơn hàng; invalidate key này làm mới danh sách, đếm tab, badge sidebar và chi tiết. */
export const ADMIN_ORDERS_QUERY_KEY = ["admin-orders"] as const;

const detailKey = (code: string) => [...ADMIN_ORDERS_QUERY_KEY, "detail", code] as const;

const STATUS_SUCCESS_TOAST: Partial<Record<ShopOrderStatus, string>> = {
  CONFIRMED: "Order confirmed",
  SHIPPING: "Order marked as shipped",
  DELIVERED: "Order marked as delivered",
  CANCELLED: "Order cancelled"
};

export const createAdminOrdersQueryOptions = (req: AdminOrderListParams) =>
  queryOptions({
    queryKey: [...ADMIN_ORDERS_QUERY_KEY, "list", req],
    queryFn: () => getAdminOrders(req),
    placeholderData: keepPreviousData,
    retry: 1
  });

/** Đếm số đơn theo trạng thái (tab danh sách có từ khoá; sidebar truyền undefined). */
export const createOrderStatusCountQueryOptions = (keyword?: string) => {
  const normalized = keyword?.trim() || undefined;
  return queryOptions({
    queryKey: [...ADMIN_ORDERS_QUERY_KEY, "count", normalized],
    queryFn: () => getOrderStatusCount(normalized),
    placeholderData: keepPreviousData,
    retry: 1
  });
};

/** Chi tiết một đơn theo mã; 404 ("Order not found") không thử lại. */
export const createAdminOrderDetailQueryOptions = (code: string) =>
  queryOptions({
    queryKey: detailKey(code),
    queryFn: () => getAdminOrder(code),
    retry: (count, error) => apiErrorOf(error).status !== 404 && count < 1
  });

export interface ChangeAdminOrderStatusVariables {
  id: number;
  status: ShopOrderStatus;
}

/**
 * Chuyển trạng thái đơn (plan quan-ly-don-hang §6.3).
 * Thành công: ghi đơn mới vào cache chi tiết, `MutationCache` hiện toast §6.3.
 * Lỗi (vd đơn vừa đổi ở nơi khác): `MutationCache` hiện nguyên văn message backend.
 * `onSettled` trong `MutationCache` luôn invalidate `["admin-orders"]` (cả thành công lẫn lỗi) để làm mới
 * danh sách, số tab, badge sidebar và tải lại chi tiết khi gặp lỗi.
 */
export const changeAdminOrderStatusMutationOptions = mutationOptions({
  mutationKey: [...ADMIN_ORDERS_QUERY_KEY, "status"],
  mutationFn: ({ id, status }: ChangeAdminOrderStatusVariables) => changeOrderStatus(id, status),
  networkMode: "always",
  onSuccess: (order) => {
    queryClient.setQueryData(detailKey(order.code), order);
  },
  meta: {
    invalidatesQuery: [ADMIN_ORDERS_QUERY_KEY],
    successMessage: (data) => STATUS_SUCCESS_TOAST[(data as ShopOrderDTO).status] ?? "",
    errorMessage: "Couldn't update order status"
  }
});
