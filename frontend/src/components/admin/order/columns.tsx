import { type ColumnDef } from "@tanstack/react-table";
import { Link } from "@tanstack/react-router";
import { MoreHorizontal } from "lucide-react";

import { OrderStatusBadge } from "@/components/admin/order/order-status-badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import {
  formatAdminDate,
  nextActionLabel,
  nextStatus,
  storeCanCancel
} from "@/lib/shop/order-status";
import type { AdminShopOrderListItem, ShopOrderStatus } from "@/lib/types/shop-order";
import { formatVnd } from "@/lib/utils/money";

/**
 * Cột bảng đơn hàng quản trị (plan quan-ly-don-hang §6.2):
 * Order, Date, Customer, Items, Total, Status, menu "⋯".
 * Chỉ cột Order có `<Link>` để danh sách mã dòng duy nhất là mã đơn.
 */
export const createOrderColumns = ({
  canUpdate,
  isMutating,
  onAdvance,
  onCancel
}: {
  canUpdate: boolean;
  isMutating: boolean;
  onAdvance: (order: AdminShopOrderListItem, next: ShopOrderStatus) => void;
  onCancel: (order: AdminShopOrderListItem) => void;
}): ColumnDef<AdminShopOrderListItem>[] => [
  {
    accessorKey: "code",
    header: "Order",
    enableHiding: false,
    cell: ({ row }) => (
      <Link
        to="/admin/orders/$code"
        params={{ code: row.original.code }}
        className="font-semibold tracking-tight whitespace-nowrap hover:underline"
      >
        {row.original.code}
      </Link>
    )
  },
  {
    accessorKey: "createdTime",
    header: "Date",
    cell: ({ row }) => (
      <span className="text-muted-foreground text-sm whitespace-nowrap tabular-nums">
        {formatAdminDate(row.original.createdTime)}
      </span>
    )
  },
  {
    accessorKey: "receiverName",
    header: "Customer",
    cell: ({ row }) => (
      <div className="flex min-w-0 flex-col">
        <span className="truncate text-sm font-medium">{row.original.receiverName}</span>
        {row.original.customerEmail && (
          <span className="text-muted-foreground truncate text-xs">
            {row.original.customerEmail}
          </span>
        )}
      </div>
    )
  },
  {
    accessorKey: "itemCount",
    header: "Items",
    cell: ({ row }) => <span className="text-sm tabular-nums">{row.original.itemCount}</span>
  },
  {
    accessorKey: "total",
    header: "Total",
    cell: ({ row }) => (
      <span className="text-sm font-medium whitespace-nowrap tabular-nums">
        {formatVnd(row.original.total)}
      </span>
    )
  },
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) => (
      <OrderStatusBadge status={row.original.status} data-testid="admin-order-status" />
    )
  },
  {
    id: "rowActions",
    header: () => <span className="sr-only">Actions</span>,
    enableHiding: false,
    cell: ({ row }) => {
      const order = row.original;
      const next = canUpdate ? nextStatus(order.status) : null;
      const nextLabel = canUpdate ? nextActionLabel(order.status) : null;
      const cancellable = canUpdate && storeCanCancel(order.status);
      const hasMutationItems = Boolean((next && nextLabel) || cancellable);

      return (
        <div className="flex justify-end">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="text-muted-foreground data-[state=open]:bg-muted flex size-8"
                aria-label={`Actions for order ${order.code}`}
              >
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuGroup>
                <DropdownMenuItem asChild>
                  <Link to="/admin/orders/$code" params={{ code: order.code }}>
                    View Details
                  </Link>
                </DropdownMenuItem>
              </DropdownMenuGroup>
              {hasMutationItems && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuGroup>
                    {next && nextLabel && (
                      <DropdownMenuItem
                        disabled={isMutating}
                        onClick={() => onAdvance(order, next)}
                      >
                        {nextLabel}
                      </DropdownMenuItem>
                    )}
                    {cancellable && (
                      <DropdownMenuItem
                        disabled={isMutating}
                        className="text-destructive focus:text-destructive"
                        onClick={() => onCancel(order)}
                      >
                        Cancel Order
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuGroup>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      );
    }
  }
];
