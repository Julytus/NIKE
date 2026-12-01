import { createFileRoute } from "@tanstack/react-router";

import { AdminAccessDenied } from "@/components/admin/admin-access-denied";
import { AdminPermissionGuard } from "@/components/admin/admin-permission-guard";
import { ProductForm } from "@/components/admin/product/product-form";
import { useCanView } from "@/hooks/use-can-view";

const RESOURCE_CODE = "PRODUCT";

/** Thêm giày `/admin/products/new` (plan quan-ly-giay §6.3); cần quyền ADD. */
export const Route = createFileRoute("/admin/products/new")({
  head: () => ({ meta: [{ title: "New Product | Nike Admin" }] }),
  component: NewProductRoute
});

function NewProductRoute() {
  return (
    <AdminPermissionGuard code={RESOURCE_CODE}>
      <NewProductPage />
    </AdminPermissionGuard>
  );
}

function NewProductPage() {
  const { can } = useCanView();
  if (!can(RESOURCE_CODE, "ADD")) return <AdminAccessDenied />;
  return (
    <div className="container mx-auto p-6">
      <ProductForm product={null} />
    </div>
  );
}
