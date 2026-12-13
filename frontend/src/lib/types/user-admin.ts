import type { PagedResult } from "@/lib/types/common";

/** Trạng thái lọc ở `GET /user/list` (plan quan-ly-nguoi-dung §5.1). */
export type UserStatusFilter = "ACTIVE" | "LOCKED";

/** Một tài khoản ở trang quản trị (`UserAdminView`, plan §5): không bao giờ có mật khẩu / token. */
export interface UserAdminDTO {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  roleId: number;
  roleName: string;
  /** 1 = chức vụ toàn quyền */
  isOperator: number;
  /** 1 = hoạt động, 0 = bị khoá */
  active: number;
  /** ISO `2026-12-13T09:15:00` */
  regisDate: string;
}

export type UserAdminPage = PagedResult<UserAdminDTO>;

/** `GET /user/role-options` (plan §5.2): mọi chức vụ, sắp theo tên, kèm số tài khoản. */
export interface RoleOptionDTO {
  id: number;
  name: string;
  isOperator: number;
  isDefault: number;
  userCount: number;
}

/** Query `GET /user/list`. */
export interface UserAdminListParams {
  keyword?: string;
  roleId?: number;
  status?: UserStatusFilter;
  page?: number;
  limit?: number;
}

/** Body `POST /user/create` (plan §5.3). */
export interface UserCreateRequest {
  name: string;
  email: string;
  phone: string | null;
  roleId: number;
  plainPassword: string;
}

/** Body `POST /user/update/{id}` (plan §5.4): gửi đủ ba field, không đổi email. */
export interface UserUpdateRequest {
  name: string;
  phone: string | null;
  roleId: number;
}
