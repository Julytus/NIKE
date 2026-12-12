import { Link } from "@tanstack/react-router";
import { ShoppingBag } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia
} from "@/components/ui/empty";

/** `/admin/orders/<mã không có>` (plan quan-ly-don-hang §6.3): H1 "Order not found" + "Back to Orders". */
export function OrderNotFound() {
  return (
    <Empty className="min-h-[50vh]">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <ShoppingBag />
        </EmptyMedia>
        <h1 className="text-lg font-medium tracking-tight">Order not found</h1>
        <EmptyDescription>This order doesn&apos;t exist or was removed.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button asChild>
          <Link to="/admin/orders">Back to Orders</Link>
        </Button>
      </EmptyContent>
    </Empty>
  );
}
