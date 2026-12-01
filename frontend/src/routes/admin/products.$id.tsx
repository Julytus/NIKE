import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";

import { AdminListError } from "@/components/admin/admin-list-error";
import { AdminPermissionGuard } from "@/components/admin/admin-permission-guard";
import { ProductForm } from "@/components/admin/product/product-form";
import { ProductNotFound } from "@/components/admin/product/product-not-found";
import { Skeleton } from "@/components/ui/skeleton";
import { apiErrorOf } from "@/lib/axios/error";
import { createAdminProductQueryOptions } from "@/lib/tanstack/options/product-admin";

const RESOURCE_CODE = "PRODUCT";

/** Sửa giày `/admin/products/$id` (plan quan-ly-giay §6.3): form 4 khối; id không có → "Product not found". */
export const Route = createFileRoute("/admin/products/$id")({
  head: () => ({ meta: [{ title: "Product | Nike Admin" }] }),
  component: EditProductRoute
});

function EditProductRoute() {
  return (
    <AdminPermissionGuard code={RESOURCE_CODE}>
      <EditProductPage />
    </AdminPermissionGuard>
  );
}

function EditProductPage() {
  const { id } = Route.useParams();
  const productId = /^\d+$/.test(id) ? Number(id) : 0;
  const { data, error, isError, refetch } = useQuery({
    ...createAdminProductQueryOptions(productId),
    enabled: productId > 0
  });

  if (productId === 0 || (isError && apiErrorOf(error).status === 404)) return <ProductNotFound />;
  if (isError) return <AdminListError title="Couldn't load this product" onRetry={() => void refetch()} />;
  if (!data) {
    return (
      <div className="container mx-auto flex flex-col gap-4 p-6" aria-busy="true">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }
  return (
    <div className="container mx-auto p-6">
      <ProductForm key={data.id} product={data} />
    </div>
  );
}
