import { keepPreviousData, mutationOptions, queryOptions } from "@tanstack/react-query";

import {
  createUser,
  getAdminUsers,
  getUserRoleOptions,
  setUserStatus,
  updateUser
} from "@/lib/axios/user-admin";
import type {
  UserAdminDTO,
  UserAdminListParams,
  UserCreateRequest,
  UserUpdateRequest
} from "@/lib/types/user-admin";

/** Gốc mọi query trang `/admin/users`; invalidate key này làm mới cả bảng lẫn số tài khoản ở ô lọc chức vụ. */
export const ADMIN_USERS_QUERY_KEY = ["admin-users"] as const;

/** Mutation đổi tài khoản làm đổi `userCount` của chức vụ, nên làm mới cả danh sách chức vụ ở trang Roles. */
const INVALIDATES = [ADMIN_USERS_QUERY_KEY, ["roles"]];

export const createAdminUsersQueryOptions = (req: UserAdminListParams) =>
  queryOptions({
    queryKey: [...ADMIN_USERS_QUERY_KEY, "list", req],
    queryFn: () => getAdminUsers(req),
    placeholderData: keepPreviousData,
    retry: 1
  });

export const userRoleOptionsQueryOptions = queryOptions({
  queryKey: [...ADMIN_USERS_QUERY_KEY, "role-options"],
  queryFn: getUserRoleOptions,
  retry: 1
});

/**
 * Tạo tài khoản (plan quan-ly-nguoi-dung §6.3). Lỗi server hiện trong dialog (`silentError`),
 * không bắn toast để dialog giữ nguyên dữ liệu và message nằm đúng chỗ.
 */
export const createUserMutationOptions = mutationOptions({
  mutationKey: [...ADMIN_USERS_QUERY_KEY, "create"],
  mutationFn: (payload: UserCreateRequest) => createUser(payload),
  meta: {
    invalidatesQuery: INVALIDATES,
    successMessage: "User created",
    errorMessage: "Couldn't create user",
    silentError: true
  }
});

export interface UpdateUserVariables {
  id: number;
  payload: UserUpdateRequest;
}

/** Sửa tên / SĐT / chức vụ (plan §6.3); lỗi hiện trong dialog như khi tạo. */
export const updateUserMutationOptions = mutationOptions({
  mutationKey: [...ADMIN_USERS_QUERY_KEY, "update"],
  mutationFn: ({ id, payload }: UpdateUserVariables) => updateUser(id, payload),
  meta: {
    invalidatesQuery: INVALIDATES,
    successMessage: "User updated",
    errorMessage: "Couldn't update user",
    silentError: true
  }
});

export interface SetUserStatusVariables {
  id: number;
  active: 0 | 1;
}

/** Khoá / mở khoá (plan §6.4): toast theo trạng thái mới; lỗi toast nguyên văn message server. */
export const setUserStatusMutationOptions = mutationOptions({
  mutationKey: [...ADMIN_USERS_QUERY_KEY, "status"],
  mutationFn: ({ id, active }: SetUserStatusVariables) => setUserStatus(id, active),
  meta: {
    invalidatesQuery: [ADMIN_USERS_QUERY_KEY],
    successMessage: (data) =>
      (data as UserAdminDTO).active === 1 ? "Account unlocked" : "Account locked",
    errorMessage: "Couldn't update account status"
  }
});
