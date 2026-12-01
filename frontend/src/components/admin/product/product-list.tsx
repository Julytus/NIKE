import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { flexRender, getCoreRowModel, useReactTable } from "@tanstack/react-table";
import { Link } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";

import { AdminListError } from "@/components/admin/admin-list-error";
import { createProductColumns } from "@/components/admin/product/columns";
import { HideProductDialog } from "@/components/admin/product/product-status-actions";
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
import { rememberListSearch, type ProductListSearch } from "@/lib/admin-product-search";
import { productCategoriesQueryOptions } from "@/lib/tanstack/options/product";
import {
  changeAdminProductStatusMutationOptions,
  createAdminProductListQueryOptions
} from "@/lib/tanstack/options/product-admin";
import type { AdminProduct } from "@/lib/types/product-admin";

const PAGE_SIZE = 10;
const RESOURCE_CODE = "PRODUCT";

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "DRAFT", label: "Draft" },
  { value: "PUBLISHED", label: "Published" },
  { value: "HIDDEN", label: "Hidden" }
];

/** Số trang hiện ở thanh phân trang: trang đầu, cuối và 1 trang mỗi bên trang hiện tại; chỗ hở là `null`. */
function pageWindow(current: number, last: number): (number | null)[] {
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
 * Trang danh sách giày quản trị (plan quan-ly-giay §6.2): ô tìm + lọc luôn hiện, bộ lọc và trang nằm trên URL
 * (`search`), bảng 10 dòng, menu "⋯" từng dòng. Không dùng `DataTableAdvanced` vì bảng này cần phân trang
 * theo số trang và lọc trên URL.
 */
export function ProductListPage({
  search,
  onSearchChange
}: {
  search: ProductListSearch;
  onSearchChange: (next: ProductListSearch, replace: boolean) => void;
}) {
  const { can } = useCanView();
  const canAdd = can(RESOURCE_CODE, "ADD");
  const canUpdate = can(RESOURCE_CODE, "UPDATE");
  const [hiding, setHiding] = useState<AdminProduct | null>(null);

  const page = typeof search.page === "number" ? search.page : 1;
  const keyword = search.keyword ? String(search.keyword) : "";

  useEffect(() => {
    rememberListSearch(search);
  }, [search]);

  const categories = useQuery(productCategoriesQueryOptions);
  const { data, isFetching, isError, refetch } = useQuery(
    createAdminProductListQueryOptions({
      keyword: keyword || undefined,
      categoryId: search.categoryId,
      status: search.status,
      page,
      limit: PAGE_SIZE
    })
  );
  const changeStatus = useMutation(changeAdminProductStatusMutationOptions);

  const filterFields = useMemo<TableSearchFilterField[]>(
    () => [
      { key: "keyword", label: "Search", placeholder: "Search by name or style code..." },
      {
        key: "categoryId",
        label: "Category",
        type: "select",
        placeholder: "All categories",
        options: [
          { value: "", label: "All categories" },
          ...(categories.data ?? []).map((c) => ({ value: String(c.id), label: c.name }))
        ]
      },
      {
        key: "status",
        label: "Status",
        type: "select",
        placeholder: "All statuses",
        options: STATUS_OPTIONS
      }
    ],
    [categories.data]
  );

  const filterValues = useMemo(
    () => ({
      keyword,
      categoryId: search.categoryId ? String(search.categoryId) : "",
      status: search.status ?? ""
    }),
    [keyword, search.categoryId, search.status]
  );
  const hasFilter = Object.values(filterValues).some(Boolean);

  const { mutate: publish } = changeStatus;
  const columns = useMemo(
    () =>
      createProductColumns({
        canUpdate,
        onPublish: (product) => publish({ id: product.id, status: "PUBLISHED" }),
        onHide: setHiding
      }),
    [canUpdate, publish]
  );

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const table = useReactTable({ data: items, columns, getCoreRowModel: getCoreRowModel() });
  const isEmpty = !isFetching && !isError && items.length === 0;

  const handleFilter = (values: Record<string, string>) => {
    const next: ProductListSearch = {};
    if (values.keyword?.trim()) next.keyword = values.keyword.trim();
    if (values.categoryId) next.categoryId = Number(values.categoryId);
    if (values.status) next.status = values.status as ProductListSearch["status"];
    onSearchChange(next, true); // đổi lọc luôn về trang 1
  };

  const goToPage = (target: number) =>
    onSearchChange({ ...search, page: target > 1 ? target : undefined }, false);

  return (
    <div className="container mx-auto flex flex-col gap-6 p-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Products</h1>
          <p className="text-muted-foreground text-sm">Manage shoes, images, sizes and stock.</p>
        </div>
        {canAdd && (
          <Button asChild size="sm">
            <Link to="/admin/products/new">
              <Plus className="size-4" />
              Add Product
            </Link>
          </Button>
        )}
      </div>

      {isError && <AdminListError onRetry={() => void refetch()} />}

      <TableSearchFilter
        fields={filterFields}
        values={filterValues}
        onChange={handleFilter}
        hideClear={isEmpty && hasFilter}
      />

      <p data-testid="admin-product-count" className="text-muted-foreground text-sm">
        {total} {total === 1 ? "product" : "products"}
      </p>

      <div className="overflow-hidden rounded-lg border" aria-busy={isFetching}>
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
                data-testid="admin-product-row"
                data-product-id={row.original.id}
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
                      {hasFilter ? "No products match your filters." : "No products yet."}
                    </p>
                    {hasFilter && (
                      <Button variant="outline" size="sm" onClick={() => handleFilter({})}>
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
            <ChevronLeft className="size-4" />
            Previous
          </Button>
          {pageWindow(page, lastPage).map((p, i) =>
            p === null ? (
              <span key={`gap-${i}`} aria-hidden className="text-muted-foreground px-1">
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
            <ChevronRight className="size-4" />
          </Button>
        </nav>
      )}

      <HideProductDialog
        open={hiding !== null}
        onOpenChange={(open) => {
          if (!open) setHiding(null);
        }}
        onConfirm={() => {
          if (hiding) changeStatus.mutate({ id: hiding.id, status: "HIDDEN" });
        }}
      />
    </div>
  );
}
