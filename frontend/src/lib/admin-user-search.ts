import { z } from "zod";

/**
 * Bộ lọc trên URL `/admin/users` (plan quan-ly-nguoi-dung §6.1): `keyword`, `roleId`, `status`, `page`.
 * Khoá không có giá trị thì bỏ khỏi URL; giá trị sai thì bỏ khoá đó (`.catch`).
 * Router đọc `keyword=0900000000` thành số nên nhận cả số lẫn chuỗi.
 */
export const userListSearchSchema = z.object({
  keyword: z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim() || undefined)
    .optional()
    .catch(undefined),
  roleId: z.coerce.number().int().positive().optional().catch(undefined),
  status: z.enum(["ACTIVE", "LOCKED"]).optional().catch(undefined),
  page: z.coerce.number().int().min(2).optional().catch(undefined)
});

export type UserListSearch = z.output<typeof userListSearchSchema>;
