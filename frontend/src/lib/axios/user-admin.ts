import axiosInstance from "@/lib/axios/instance";
import type { ApiResponse } from "@/lib/types/common";
import type {
  RoleOptionDTO,
  UserAdminDTO,
  UserAdminListParams,
  UserAdminPage,
  UserCreateRequest,
  UserUpdateRequest
} from "@/lib/types/user-admin";

/** `GET /user/list` (plan quan-ly-nguoi-dung §5.1): chỉ gửi bộ lọc có giá trị. */
export async function getAdminUsers(req: UserAdminListParams = {}): Promise<UserAdminPage> {
  const params: Record<string, unknown> = {
    page: req.page ?? 1,
    limit: req.limit ?? 10
  };
  if (req.keyword?.trim()) params.keyword = req.keyword.trim();
  if (req.roleId) params.roleId = req.roleId;
  if (req.status) params.status = req.status;

  const res = await axiosInstance.get<ApiResponse<UserAdminPage>>("/user/list", { params });
  return res.data.result;
}

/** `GET /user/role-options` (plan §5.2). */
export async function getUserRoleOptions(): Promise<RoleOptionDTO[]> {
  const res = await axiosInstance.get<ApiResponse<RoleOptionDTO[]>>("/user/role-options");
  return res.data.result;
}

/** `POST /user/create` (plan §5.3). */
export async function createUser(payload: UserCreateRequest): Promise<UserAdminDTO> {
  const res = await axiosInstance.post<ApiResponse<UserAdminDTO>>("/user/create", payload);
  return res.data.result;
}

/** `POST /user/update/{id}` (plan §5.4). */
export async function updateUser(id: number, payload: UserUpdateRequest): Promise<UserAdminDTO> {
  const res = await axiosInstance.post<ApiResponse<UserAdminDTO>>(`/user/update/${id}`, payload);
  return res.data.result;
}

/** `POST /user/status/{id}` (plan §5.5): `active` 0 = khoá, 1 = mở khoá. */
export async function setUserStatus(id: number, active: 0 | 1): Promise<UserAdminDTO> {
  const res = await axiosInstance.post<ApiResponse<UserAdminDTO>>(`/user/status/${id}`, {
    active
  });
  return res.data.result;
}
