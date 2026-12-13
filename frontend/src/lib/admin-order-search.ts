import { z } from "zod";

/**
 * Bộ lọc trên URL `/admin/orders` (plan quan-ly-don-hang §6.2): `keyword`, `status`, `page`.
 * Khoá không có giá trị thì bỏ khỏi URL; giá trị sai thì bỏ khoá đó (`.catch`).
 * Router đọc `keyword=0901234567` thành số nên nhận cả số lẫn chuỗi.
 */
export const orderListSearchSchema = z.object({
  keyword: z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim() || undefined)
    .optional()
    .catch(undefined),
  status: z
    .enum(["PENDING_PAYMENT", "PLACED", "CONFIRMED", "SHIPPING", "DELIVERED", "CANCELLED"])
    .optional()
    .catch(undefined),
  page: z.coerce.number().int().min(2).optional().catch(undefined)
});

export type OrderListSearch = z.output<typeof orderListSearchSchema>;

/**
 * Ghi nhớ bộ lọc gần nhất của `/admin/orders` trong phiên để breadcrumb "Orders" ở trang chi tiết
 * quay về đúng danh sách đang xem (plan quan-ly-don-hang §6.3).
 */
let lastOrderListSearch: OrderListSearch = {};

export const rememberOrderListSearch = (search: OrderListSearch) => {
  lastOrderListSearch = search;
};

export const getLastOrderListSearch = (): OrderListSearch => lastOrderListSearch;
