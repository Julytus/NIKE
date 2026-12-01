import { Link } from "@tanstack/react-router";
import { PackageX } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle
} from "@/components/ui/empty";

/** `/admin/products/<id không có>` (plan quan-ly-giay §3 E5). */
export function ProductNotFound() {
  return (
    <Empty className="min-h-[50vh]">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <PackageX />
        </EmptyMedia>
        <EmptyTitle>Product not found</EmptyTitle>
        <EmptyDescription>It may have been removed or the link is wrong.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button asChild>
          <Link to="/admin/products">Back to Products</Link>
        </Button>
      </EmptyContent>
    </Empty>
  );
}
