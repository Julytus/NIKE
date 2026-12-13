import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { AdminPermissionGuard } from "@/components/admin/admin-permission-guard";
import { UserListPage } from "@/components/admin/user/user-list";
import { userListSearchSchema, type UserListSearch } from "@/lib/admin-user-search";

const RESOURCE_CODE = "USER";

/** Quản lý người dùng `/admin/users` (plan quan-ly-nguoi-dung §6); bộ lọc + trang nằm trên URL. */
export const Route = createFileRoute("/admin/users")({
  validateSearch: userListSearchSchema,
  head: () => ({ meta: [{ title: "Users | Nike Admin" }] }),
  component: UsersRoute
});

function UsersRoute() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });

  // Bỏ khoá không có giá trị để URL gọn (`?keyword=khach1`, không có `roleId=`)
  const handleSearchChange = (next: UserListSearch, replace: boolean) =>
    void navigate({
      search: Object.fromEntries(
        Object.entries(next).filter(([, v]) => v !== undefined && v !== "")
      ) as UserListSearch,
      replace
    });

  return (
    <AdminPermissionGuard code={RESOURCE_CODE}>
      <UserListPage search={search} onSearchChange={handleSearchChange} />
    </AdminPermissionGuard>
  );
}
