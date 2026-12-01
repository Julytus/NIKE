import type { ComponentProps } from "react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { ProductStatus } from "@/lib/types/product-admin";

const STATUS_LABEL: Record<ProductStatus, string> = {
  DRAFT: "Draft",
  PUBLISHED: "Published",
  HIDDEN: "Hidden"
};

/** Badge trạng thái: Draft xám, Published xanh, Hidden viền (plan quan-ly-giay §6.2). */
export function ProductStatusBadge({
  status,
  className,
  ...props
}: { status: ProductStatus } & Omit<ComponentProps<typeof Badge>, "variant">) {
  return (
    <Badge
      variant={status === "DRAFT" ? "secondary" : status === "HIDDEN" ? "outline" : "default"}
      className={cn(
        status === "PUBLISHED" && "bg-emerald-700 text-white",
        className
      )}
      {...props}
    >
      {STATUS_LABEL[status]}
    </Badge>
  );
}
