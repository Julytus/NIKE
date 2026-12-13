import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { flexRender, getCoreRowModel, useReactTable } from "@tanstack/react-table";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";

import { AdminListError } from "@/components/admin/admin-list-error";
import { pageWindow } from "@/components/admin/order/order-list";
import { createUserColumns } from "@/components/admin/user/columns";
import { UserFormDialog } from "@/components/admin/user/user-dialog";
import { UserFilters } from "@/components/admin/user/user-filters";
import { UserLockDialog } from "@/components/admin/user/user-lock-dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import { useCanView } from "@/hooks/use-can-view";
import type { UserListSearch } from "@/lib/admin-user-search";
import { meQueryOptions } from "@/lib/tanstack/options/auth";
import {
  createAdminUsersQueryOptions,
  createUserMutationOptions,
  setUserStatusMutationOptions,
  updateUserMutationOptions,
  userRoleOptionsQueryOptions
} from "@/lib/tanstack/options/user-admin";
import { ErrorResponseWarper } from "@/lib/types/common";
import type { UserAdminDTO, UserStatusFilter } from "@/lib/types/user-admin";

const PAGE_SIZE = 10;
const RESOURCE_CODE = "USER";

/**
 * Trang quản trị người dùng `/admin/users` (plan quan-ly-nguoi-dung §6): bộ lọc trên URL, bảng 10 dòng,
 * dialog "Add User" / "Edit User", hộp xác nhận khoá, mở khoá gọi ngay.
 */
export function UserListPage({
  search,
  onSearchChange
}: {
  search: UserListSearch;
  onSearchChange: (next: UserListSearch, replace: boolean) => void;
}) {
  const { can } = useCanView();
  const canAdd = can(RESOURCE_CODE, "ADD");
  const canUpdate = can(RESOURCE_CODE, "UPDATE");
  const { data: me } = useQuery(meQueryOptions);
  const isOperatorViewer = me?.isOperator === 1;

  const [dialog, setDialog] = useState<{ open: boolean; user: UserAdminDTO | null }>({
    open: false,
    user: null
  });
  const [locking, setLocking] = useState<UserAdminDTO | null>(null);

  const page = search.page ?? 1;
  const keyword = search.keyword ?? "";

  const { data, isFetching, isError, refetch } = useQuery(
    createAdminUsersQueryOptions({
      keyword: keyword || undefined,
      roleId: search.roleId,
      status: search.status,
      page,
      limit: PAGE_SIZE
    })
  );
  const rolesQuery = useQuery(userRoleOptionsQueryOptions);
  const roles = useMemo(() => rolesQuery.data ?? [], [rolesQuery.data]);
  // Người xem không phải operator không được gán chức vụ operator (plan §2, §6.3)
  const assignableRoles = useMemo(
    () => (isOperatorViewer ? roles : roles.filter((r) => r.isOperator !== 1)),
    [roles, isOperatorViewer]
  );

  const closeDialog = () => setDialog((d) => ({ ...d, open: false }));
  const createMutation = useMutation({ ...createUserMutationOptions, onSuccess: closeDialog });
  const updateMutation = useMutation({ ...updateUserMutationOptions, onSuccess: closeDialog });
  const activeMutation = dialog.user ? updateMutation : createMutation;
  const dialogError = activeMutation.error
    ? ErrorResponseWarper(activeMutation.error, "Couldn't save user")
    : undefined;

  const { mutate: mutateStatus, isPending: isStatusPending } = useMutation(
    setUserStatusMutationOptions
  );

  const columns = useMemo(
    () =>
      createUserColumns({
        meId: me?.id,
        isOperatorViewer,
        canUpdate,
        isMutating: isStatusPending,
        onEdit: (user) => setDialog({ open: true, user }),
        onLock: setLocking,
        onUnlock: (user) => mutateStatus({ id: user.id, active: 1 })
      }),
    [me?.id, isOperatorViewer, canUpdate, isStatusPending, mutateStatus]
  );

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const table = useReactTable({ data: items, columns, getCoreRowModel: getCoreRowModel() });
  const isEmpty = !isFetching && !isError && items.length === 0;

  // Đổi bộ lọc đưa về trang 1; gõ tìm thay mục lịch sử hiện tại, chọn ô lọc thì thêm mục (Back quay lại)
  const filterBase = (): UserListSearch => ({
    keyword: keyword || undefined,
    roleId: search.roleId,
    status: search.status
  });
  const handleKeywordChange = (next: string) =>
    onSearchChange({ ...filterBase(), keyword: next || undefined }, true);
  const handleRoleChange = (roleId?: number) => onSearchChange({ ...filterBase(), roleId }, false);
  const handleStatusChange = (status?: UserStatusFilter) =>
    onSearchChange({ ...filterBase(), status }, false);
  const goToPage = (target: number) =>
    onSearchChange({ ...search, page: target > 1 ? target : undefined }, false);

  const openDialog = (user: UserAdminDTO | null) => {
    createMutation.reset();
    updateMutation.reset();
    setDialog({ open: true, user });
  };

  return (
    <div className="container mx-auto flex flex-col gap-6 p-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-bold tracking-tight">Users</h1>
        <p className="text-muted-foreground text-sm">
          Manage staff and customer accounts, their roles and access.
        </p>
      </div>

      {isError && <AdminListError title="Couldn't load users" onRetry={() => void refetch()} />}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <UserFilters
          keyword={keyword}
          roleId={search.roleId}
          status={search.status}
          roles={roles}
          onKeywordChange={handleKeywordChange}
          onRoleChange={handleRoleChange}
          onStatusChange={handleStatusChange}
        />
        {canAdd && (
          <Button onClick={() => openDialog(null)} className="self-start lg:self-auto">
            <Plus data-icon="inline-start" />
            Add User
          </Button>
        )}
      </div>

      <div className="overflow-x-auto rounded-lg border" aria-busy={isFetching}>
        <Table>
          <TableHeader className="bg-muted">
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <TableHead
                    key={header.id}
                    className="font-bold"
                    aria-label={header.column.id === "rowActions" ? "Actions" : undefined}
                  >
                    {flexRender(header.column.columnDef.header, header.getContext())}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.map((row) => (
              <TableRow
                key={row.id}
                data-testid="admin-user-row"
                data-user-email={row.original.email}
              >
                {row.getVisibleCells().map((cell) => (
                  <TableCell key={cell.id}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </TableCell>
                ))}
              </TableRow>
            ))}
            {!data &&
              isFetching &&
              Array.from({ length: 5 }, (_, i) => (
                <TableRow key={`skeleton-${i}`}>
                  <TableCell colSpan={columns.length}>
                    <Skeleton className="h-8 w-full" />
                  </TableCell>
                </TableRow>
              ))}
            {isEmpty && (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className="text-muted-foreground h-32 text-center text-sm"
                >
                  No users found.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {lastPage > 1 && (
        <nav aria-label="Pagination" className="flex items-center justify-end gap-1">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => goToPage(page - 1)}
          >
            <ChevronLeft data-icon="inline-start" />
            Previous
          </Button>
          {pageWindow(page, lastPage).map((p, i) =>
            p === null ? (
              <span key={`gap-${i}`} aria-hidden="true" className="text-muted-foreground px-1">
                …
              </span>
            ) : (
              <Button
                key={p}
                variant={p === page ? "default" : "outline"}
                size="sm"
                aria-current={p === page ? "page" : undefined}
                onClick={() => goToPage(p)}
              >
                {p}
              </Button>
            )
          )}
          <Button
            variant="outline"
            size="sm"
            disabled={page >= lastPage}
            onClick={() => goToPage(page + 1)}
          >
            Next
            <ChevronRight data-icon="inline-end" />
          </Button>
        </nav>
      )}

      <UserFormDialog
        open={dialog.open}
        user={dialog.user}
        isSelf={dialog.user !== null && dialog.user.id === me?.id}
        roles={assignableRoles}
        isLoading={activeMutation.isPending}
        serverError={dialogError}
        onOpenChange={(open) => setDialog((d) => ({ ...d, open }))}
        onCreate={(values) => createMutation.mutate(values)}
        onUpdate={(id, payload) => updateMutation.mutate({ id, payload })}
      />

      <UserLockDialog
        user={locking}
        open={locking !== null}
        isPending={isStatusPending}
        onOpenChange={(open) => {
          if (!open) setLocking(null);
        }}
        onConfirm={() => {
          if (!locking) return;
          mutateStatus({ id: locking.id, active: 0 }, { onSettled: () => setLocking(null) });
        }}
      />
    </div>
  );
}
