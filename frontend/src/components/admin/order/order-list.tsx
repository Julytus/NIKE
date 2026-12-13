import { useCallback, useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { flexRender, getCoreRowModel, useReactTable } from "@tanstack/react-table";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { AdminListError } from "@/components/admin/admin-list-error";
import { createOrderColumns } from "@/components/admin/order/columns";
import { CancelOrderAlertDialog } from "@/components/admin/order/order-actions";
import { OrderStatusTabs } from "@/components/admin/order/order-status-tabs";
import {
  TableSearchFilter,
  type TableSearchFilterField
} from "@/components/admin/table/table-search-filter";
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
import { rememberOrderListSearch, type OrderListSearch } from "@/lib/admin-order-search";
import {
  changeAdminOrderStatusMutationOptions,
  createAdminOrdersQueryOptions,
  createOrderStatusCountQueryOptions
} from "@/lib/tanstack/options/shop-order-admin";
import type { AdminShopOrderListItem, ShopOrderStatus } from "@/lib/types/shop-order";

const PAGE_SIZE = 10;
const RESOURCE_CODE = "SHOP_ORDER";

const FILTER_FIELDS: TableSearchFilterField[] = [
  {
    key: "keyword",
    label: "Search",
    placeholder: "Search by order code, name, phone or email..."
  }
];

/** Số trang hiện ở thanh phân trang: trang đầu, cuối và 1 trang mỗi bên trang hiện tại; chỗ hở là `null`. */
export function pageWindow(current: number, last: number): (number | null)[] {
  const pages = [1, last, current - 1, current, current + 1].filter((p) => p >= 1 && p <= last);
  const sorted = [...new Set(pages)].sort((a, b) => a - b);
  const result: (number | null)[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) result.push(null);
    result.push(p);
  });
  return result;
}

/**
 * Trang danh sách đơn hàng quản trị `/admin/orders` (plan quan-ly-don-hang §6.2):
 * tab trạng thái có đếm theo từ khoá, ô tìm debounce, đếm "<n> orders", bảng 10 dòng,
 * menu "⋯" thao tác nhanh và hộp xác nhận huỷ dùng chung.
 */
export function OrderListPage({
  search,
  onSearchChange
}: {
  search: OrderListSearch;
  onSearchChange: (next: OrderListSearch, replace: boolean) => void;
}) {
  const { can } = useCanView();
  const canUpdate = can(RESOURCE_CODE, "UPDATE");
  const [cancelling, setCancelling] = useState<AdminShopOrderListItem | null>(null);

  const page = typeof search.page === "number" ? search.page : 1;
  const keyword = search.keyword ? String(search.keyword) : "";

  useEffect(() => {
    rememberOrderListSearch(search);
  }, [search]);

  const { data, isFetching, isError, refetch } = useQuery(
    createAdminOrdersQueryOptions({
      keyword: keyword || undefined,
      status: search.status,
      page,
      limit: PAGE_SIZE
    })
  );
  const countsQuery = useQuery(createOrderStatusCountQueryOptions(keyword || undefined));
  const changeStatus = useMutation(changeAdminOrderStatusMutationOptions);

  const filterValues = useMemo(() => ({ keyword }), [keyword]);
  const hasFilter = Boolean(keyword || search.status);

  const { mutate: mutateStatus, isPending: isMutating } = changeStatus;
  const columns = useMemo(
    () =>
      createOrderColumns({
        canUpdate,
        isMutating,
        onAdvance: (order, next) => mutateStatus({ id: order.id, status: next }),
        onCancel: setCancelling
      }),
    [canUpdate, isMutating, mutateStatus]
  );

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const table = useReactTable({ data: items, columns, getCoreRowModel: getCoreRowModel() });
  const isEmpty = !isFetching && !isError && items.length === 0;

  const handleKeywordChange = useCallback(
    (values: Record<string, string>) => {
      const next: OrderListSearch = {};
      if (values.keyword?.trim()) next.keyword = values.keyword.trim();
      if (search.status) next.status = search.status;
      onSearchChange(next, true);
    },
    [onSearchChange, search.status]
  );

  const handleStatusChange = (status?: ShopOrderStatus) => {
    const next: OrderListSearch = {};
    if (keyword) next.keyword = keyword;
    if (status) next.status = status;
    onSearchChange(next, true);
  };

  const handleClearFilters = () => onSearchChange({}, true);

  const goToPage = (target: number) =>
    onSearchChange({ ...search, page: target > 1 ? target : undefined }, false);

  return (
    <div className="container mx-auto flex flex-col gap-6 p-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-bold tracking-tight">Orders</h1>
        <p className="text-muted-foreground text-sm">
          Review, confirm and ship customer orders.
        </p>
      </div>

      {isError && (
        <AdminListError
          title="Couldn't load orders"
          onRetry={() => {
            void refetch();
            void countsQuery.refetch();
          }}
        />
      )}

      <OrderStatusTabs
        status={search.status}
        counts={countsQuery.data}
        onChange={handleStatusChange}
        toolbar={
          <TableSearchFilter
            fields={FILTER_FIELDS}
            values={filterValues}
            onChange={handleKeywordChange}
            hideClear={isEmpty && hasFilter}
          />
        }
      >
        <p data-testid="admin-order-count" className="text-muted-foreground text-sm">
          {total} {total === 1 ? "order" : "orders"}
        </p>

        <div className="overflow-x-auto rounded-lg border" aria-busy={isFetching}>
          <Table>
            <TableHeader className="bg-muted">
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id}>
                  {headerGroup.headers.map((header) => (
                    <TableHead key={header.id} className="font-bold">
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
                  data-testid="admin-order-row"
                  data-order-code={row.original.code}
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
                      <Skeleton className="h-12 w-full" />
                    </TableCell>
                  </TableRow>
                ))}
              {isEmpty && (
                <TableRow>
                  <TableCell colSpan={columns.length} className="h-32 text-center">
                    <div className="flex flex-col items-center gap-3">
                      <p className="text-muted-foreground text-sm">
                        {hasFilter ? "No orders match your filters." : "No orders yet."}
                      </p>
                      {hasFilter && (
                        <Button variant="outline" size="sm" onClick={handleClearFilters}>
                          Clear Filters
                        </Button>
                      )}
                    </div>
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
      </OrderStatusTabs>

      <CancelOrderAlertDialog
        order={cancelling}
        open={cancelling !== null}
        isPending={isMutating}
        onOpenChange={(open) => {
          if (!open) setCancelling(null);
        }}
        onConfirm={() => {
          if (!cancelling) return;
          mutateStatus(
            { id: cancelling.id, status: "CANCELLED" },
            { onSettled: () => setCancelling(null) }
          );
        }}
      />
    </div>
  );
}
