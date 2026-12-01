import { type ColumnDef } from "@tanstack/react-table";
import { Link } from "@tanstack/react-router";
import { ImageOff, MoreVertical } from "lucide-react";

import { GENDERS } from "@/components/admin/product/product-schema";
import { ProductStatusBadge } from "@/components/admin/product/product-status-badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import type { AdminProduct } from "@/lib/types/product-admin";
import { formatVnd } from "@/lib/utils/money";

const GENDER_LABEL = new Map<string, string>(GENDERS.map((g) => [g.value, g.label]));

/** "2026-09-01T09:00:00" → "01/09/2026 09:00" (giờ server, không đổi múi giờ). */
export function formatUpdated(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  return match ? `${match[3]}/${match[2]}/${match[1]} ${match[4]}:${match[5]}` : value;
}

/**
 * Cột bảng sản phẩm (plan quan-ly-giay §6.2). Thứ tự cột cố định: ảnh, Product, Category, Gender, Price,
 * Stock, Status, Updated, menu "⋯". `canUpdate` bật mục Publish / Hide.
 */
export const createProductColumns = ({
  canUpdate,
  onPublish,
  onHide
}: {
  canUpdate: boolean;
  onPublish: (product: AdminProduct) => void;
  onHide: (product: AdminProduct) => void;
}): ColumnDef<AdminProduct>[] => [
  {
    id: "image",
    header: () => <span className="sr-only">Image</span>,
    enableHiding: false,
    cell: ({ row }) => (
      <div className="bg-muted flex size-12 items-center justify-center overflow-hidden rounded-md">
        {row.original.imageUrl ? (
          <img src={row.original.imageUrl} alt="" className="size-full object-cover" />
        ) : (
          <ImageOff className="text-muted-foreground size-5" aria-hidden />
        )}
      </div>
    )
  },
  {
    accessorKey: "name",
    header: "Product",
    enableHiding: false,
    cell: ({ row }) => (
      <div className="flex min-w-0 flex-col">
        <Link
          to="/admin/products/$id"
          params={{ id: String(row.original.id) }}
          className="max-w-[260px] truncate font-bold tracking-tight hover:underline"
        >
          {row.original.name}
        </Link>
        <span className="text-muted-foreground text-xs">{row.original.styleCode}</span>
      </div>
    )
  },
  {
    accessorKey: "categoryName",
    header: "Category",
    cell: ({ row }) => <span className="text-sm">{row.original.categoryName ?? "—"}</span>
  },
  {
    accessorKey: "gender",
    header: "Gender",
    cell: ({ row }) => (
      <span className="text-sm">{GENDER_LABEL.get(row.original.gender) ?? row.original.gender}</span>
    )
  },
  {
    accessorKey: "price",
    header: "Price",
    cell: ({ row }) => {
      const { price, salePrice } = row.original;
      return salePrice == null ? (
        <span className="text-sm">{formatVnd(price)}</span>
      ) : (
        <span className="flex flex-col text-sm">
          <span>{formatVnd(salePrice)}</span>
          <s className="text-muted-foreground text-xs">{formatVnd(price)}</s>
        </span>
      );
    }
  },
  {
    accessorKey: "totalStock",
    header: "Stock",
    cell: ({ row }) =>
      row.original.totalStock === 0 ? (
        <span className="text-destructive text-sm font-medium">Out of stock</span>
      ) : (
        <span className="text-sm">{row.original.totalStock}</span>
      )
  },
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) => <ProductStatusBadge status={row.original.status} />
  },
  {
    accessorKey: "updatedTime",
    header: "Updated",
    cell: ({ row }) => (
      <span className="text-muted-foreground text-sm whitespace-nowrap">
        {formatUpdated(row.original.updatedTime)}
      </span>
    )
  },
  {
    id: "rowActions",
    header: () => <span className="sr-only">Actions</span>,
    enableHiding: false,
    cell: ({ row }) => {
      const product = row.original;
      return (
        <div className="flex justify-end">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                className="text-muted-foreground data-[state=open]:bg-muted flex size-8"
                size="icon"
                aria-label={`Actions for ${product.name}`}
              >
                <MoreVertical className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-40">
              <DropdownMenuItem asChild>
                <Link to="/admin/products/$id" params={{ id: String(product.id) }}>
                  Edit
                </Link>
              </DropdownMenuItem>
              {product.status === "PUBLISHED" && (
                <DropdownMenuItem asChild>
                  <a href={`/t/${product.slug}`} target="_blank" rel="noreferrer">
                    View in Store
                  </a>
                </DropdownMenuItem>
              )}
              {canUpdate && (
                <>
                  <DropdownMenuSeparator />
                  {product.status === "PUBLISHED" ? (
                    <DropdownMenuItem onClick={() => onHide(product)}>Hide</DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem onClick={() => onPublish(product)}>Publish</DropdownMenuItem>
                  )}
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      );
    }
  }
];
