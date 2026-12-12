import { Package } from "lucide-react";

import { ProductCell } from "@/components/admin/dashboard/product-cell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia } from "@/components/ui/empty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import { formatCount } from "@/lib/dashboard";
import type { DashboardTopProduct } from "@/lib/types/dashboard";
import { formatVnd } from "@/lib/utils/money";

/** Bảng 5 sản phẩm bán chạy nhất theo số đôi đã giao trong kỳ (plan dashboard-giay §6.2). */
export function TopProductsCard({
  products,
  canViewProducts
}: {
  products: DashboardTopProduct[];
  canViewProducts: boolean;
}) {
  return (
    <Card data-testid="dashboard-top-products">
      <CardHeader>
        <CardTitle>Top products</CardTitle>
        <CardDescription>Best sellers by pairs delivered</CardDescription>
      </CardHeader>
      <CardContent>
        {products.length === 0 ? (
          <Empty className="min-h-[200px] border border-dashed py-8">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Package aria-hidden="true" />
              </EmptyMedia>
              <EmptyDescription>No products sold in this period yet.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead className="text-right">Sold</TableHead>
                <TableHead className="text-right">Revenue</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {products.map((product) => (
                <TableRow key={product.productId} data-testid="dashboard-top-row">
                  <TableCell className="max-w-[220px]">
                    <ProductCell
                      productId={product.productId}
                      name={product.name}
                      imageUrl={product.imageUrl}
                      canViewProducts={canViewProducts}
                    />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatCount(product.quantity)}
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {formatVnd(product.revenue)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
