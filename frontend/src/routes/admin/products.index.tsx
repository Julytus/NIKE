import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { AdminPermissionGuard } from "@/components/admin/admin-permission-guard";
import { ProductListPage } from "@/components/admin/product/product-list";
import { productListSearchSchema, type ProductListSearch } from "@/lib/admin-product-search";

const RESOURCE_CODE = "PRODUCT";

/** Danh sách giày quản trị `/admin/products` (plan quan-ly-giay §6.2); bộ lọc + trang nằm trên URL. */
export const Route = createFileRoute("/admin/products/")({
  validateSearch: productListSearchSchema,
  head: () => ({ meta: [{ title: "Products | Nike Admin" }] }),
  component: ProductsRoute
});

function ProductsRoute() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });

  const handleSearchChange = (next: ProductListSearch, replace: boolean) =>
    void navigate({ search: next, replace });

  return (
    <AdminPermissionGuard code={RESOURCE_CODE}>
      <ProductListPage search={search} onSearchChange={handleSearchChange} />
    </AdminPermissionGuard>
  );
}
