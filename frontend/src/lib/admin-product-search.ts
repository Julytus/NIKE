import { z } from "zod";

/**
 * Bộ lọc trên URL `/admin/products` (plan quan-ly-giay §6.2): `keyword`, `categoryId`, `status`, `page`.
 * Khoá không có giá trị thì bỏ khỏi URL; giá trị sai thì bỏ khoá đó (`.catch`). Router đọc `keyword=2288`
 * thành số nên nhận cả số lẫn chuỗi.
 */
export const productListSearchSchema = z.object({
  keyword: z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim())
    .optional()
    .catch(undefined),
  categoryId: z.coerce.number().int().positive().optional().catch(undefined),
  status: z.enum(["DRAFT", "PUBLISHED", "HIDDEN"]).optional().catch(undefined),
  page: z.coerce.number().int().min(2).optional().catch(undefined)
});

export type ProductListSearch = z.output<typeof productListSearchSchema>;

/**
 * Bộ lọc lần cuối của trang danh sách: "Cancel", breadcrumb và "Back to Products" ở form quay về đúng
 * danh sách đang xem (plan §6.3). Chỉ nhớ trong phiên làm việc, không cần lưu trữ lâu.
 */
let lastListSearch: ProductListSearch = {};

export const rememberListSearch = (search: ProductListSearch) => {
  lastListSearch = search;
};

export const getLastListSearch = (): ProductListSearch => lastListSearch;
