import { CheckCircle2 } from "lucide-react";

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
import type { DashboardLowStockProduct } from "@/lib/types/dashboard";

/** Bảng 5 sản phẩm có size hết hàng hoặc tồn ≤ 3 đôi (plan dashboard-giay §6.2). */
export function LowStockCard({
  products,
  canViewProducts
}: {
  products: DashboardLowStockProduct[];
  canViewProducts: boolean;
}) {
  return (
    <Card data-testid="dashboard-low-stock">
      <CardHeader>
        <CardTitle>Low stock</CardTitle>
        <CardDescription>
          Products with sizes sold out or down to 3 pairs or fewer
        </CardDescription>
      </CardHeader>
      <CardContent>
        {products.length === 0 ? (
          <Empty className="min-h-[200px] border border-dashed py-8">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <CheckCircle2 aria-hidden="true" />
              </EmptyMedia>
              <EmptyDescription>All sizes are well stocked.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead className="text-right">Sold out</TableHead>
                <TableHead className="text-right">Low</TableHead>
                <TableHead className="text-right">In stock</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {products.map((product) => (
                <TableRow key={product.productId} data-testid="dashboard-low-row">
                  <TableCell className="max-w-[200px]">
                    <ProductCell
                      productId={product.productId}
                      name={product.name}
                      imageUrl={product.imageUrl}
                      canViewProducts={canViewProducts}
                    />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatCount(product.soldOutSizes)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatCount(product.lowSizes)}
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {formatCount(product.totalStock)}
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
