import { Link } from "@tanstack/react-router";
import { ImageOff } from "lucide-react";

import { OrderDetailActions } from "@/components/admin/order/order-actions";
import { OrderStatusBadge } from "@/components/admin/order/order-status-badge";
import { OrderTimeline } from "@/components/admin/order/order-timeline";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator
} from "@/components/ui/breadcrumb";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/ui/table";
import { useCanView } from "@/hooks/use-can-view";
import { getLastOrderListSearch } from "@/lib/admin-order-search";
import { formatAdminDate } from "@/lib/shop/order-status";
import type { PaymentMethod, ShopOrderDTO } from "@/lib/types/shop-order";
import { formatVnd } from "@/lib/utils/money";

const RESOURCE_CODE = "SHOP_ORDER";

const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  COD: "Cash on Delivery",
  PAYOS: "Bank Transfer (payOS)"
};

/**
 * Trang chi tiết đơn hàng quản trị `/admin/orders/$code` (plan quan-ly-don-hang §6.3):
 * Breadcrumb "Orders / <mã>", đầu trang H1 + badge + ngày đặt + nút thao tác (hoặc dòng chỉ xem),
 * bố cục 2 cột trên desktop (`lg:grid-cols-3`, dưới 1024px thành 1 cột): Items + Summary | Customer + Delivery + Timeline.
 */
export function OrderDetail({ order }: { order: ShopOrderDTO }) {
  const { can } = useCanView();
  const canUpdate = can(RESOURCE_CODE, "UPDATE");

  return (
    <div className="container mx-auto flex flex-col gap-6 p-6">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link to="/admin/orders" search={getLastOrderListSearch()}>
                Orders
              </Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>{order.code}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-bold tracking-tight">Order {order.code}</h1>
            <OrderStatusBadge status={order.status} data-testid="admin-order-status" />
          </div>
          <p className="text-muted-foreground text-sm">
            Placed on {formatAdminDate(order.createdTime)}
          </p>
        </div>

        <OrderDetailActions order={order} canUpdate={canUpdate} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Items</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Product</TableHead>
                      <TableHead className="text-right">Price</TableHead>
                      <TableHead className="text-right">Qty</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(order.items ?? []).map((item) => (
                      <TableRow key={item.id} data-testid="admin-order-item">
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <div className="bg-muted flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md">
                              {item.imageUrl ? (
                                <img
                                  src={item.imageUrl}
                                  alt=""
                                  className="size-full object-cover"
                                />
                              ) : (
                                <ImageOff
                                  className="text-muted-foreground size-5"
                                  aria-hidden="true"
                                />
                              )}
                            </div>
                            <div className="flex min-w-0 flex-col">
                              <a
                                href={`/t/${item.productSlug}`}
                                target="_blank"
                                rel="noreferrer"
                                className="font-medium hover:underline"
                              >
                                {item.productName}
                              </a>
                              <span className="text-muted-foreground text-xs">
                                Size {item.sizeLabel}
                              </span>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap tabular-nums">
                          {formatVnd(item.unitPrice)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{item.quantity}</TableCell>
                        <TableCell className="text-right font-medium whitespace-nowrap tabular-nums">
                          {formatVnd(item.lineTotal)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Summary</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-sm">
              <div className="flex items-center justify-between gap-4">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="tabular-nums">{formatVnd(order.subtotal)}</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-muted-foreground">Shipping</span>
                <span className="tabular-nums">
                  {order.shippingFee === 0 ? "Free" : formatVnd(order.shippingFee)}
                </span>
              </div>
              <Separator />
              <div className="flex items-center justify-between gap-4 text-base font-semibold">
                <span>Total</span>
                <span className="tabular-nums">{formatVnd(order.total)}</span>
              </div>
              <Separator />
              {/* Khối thanh toán (plan thanh-toan-payos §6.5): phương thức, mã đơn payOS, thời điểm trả + mã giao dịch */}
              <div data-testid="admin-order-payment" className="flex flex-col gap-1">
                <p>Payment: {PAYMENT_LABELS[order.paymentMethod] ?? order.paymentMethod}</p>
                {order.payosOrderCode !== null && (
                  <p className="text-muted-foreground tabular-nums">
                    payOS order code: {order.payosOrderCode}
                  </p>
                )}
                {order.paidTime && (
                  <p className="text-muted-foreground tabular-nums">
                    Paid at {formatAdminDate(order.paidTime)}
                  </p>
                )}
                {order.paymentRef && (
                  <p className="text-muted-foreground break-all">Reference: {order.paymentRef}</p>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Customer</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-1 text-sm">
              <p className="font-medium">{order.customerName ?? order.receiverName}</p>
              {order.customerEmail && (
                <p className="text-muted-foreground break-all">{order.customerEmail}</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Delivery</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-1.5 text-sm">
              <p className="font-medium">{order.receiverName}</p>
              <p className="tabular-nums">{order.phone}</p>
              <p className="text-muted-foreground">{order.address}</p>
              {order.note && (
                <p className="text-muted-foreground pt-1">Note: {order.note}</p>
              )}
            </CardContent>
          </Card>

          <OrderTimeline order={order} />
        </div>
      </div>
    </div>
  );
}
