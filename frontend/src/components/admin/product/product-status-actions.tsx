import { ExternalLink } from "lucide-react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { ProductStatus } from "@/lib/types/product-admin";

/** Hộp xác nhận ẩn sản phẩm (plan quan-ly-giay §3 A4), dùng ở form và ở menu "⋯" của bảng. */
export function HideProductDialog({
  open,
  onOpenChange,
  onConfirm
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Hide this product?</AlertDialogTitle>
          <AlertDialogDescription>
            It will disappear from the store. Orders already placed are not affected.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>Hide</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/**
 * Nút "View in Store" (khi Published) và "Publish" / "Hide" ở đầu form (plan quan-ly-giay §6.3).
 * Publish gửi ngay; Hide hỏi xác nhận ở trang cha qua `onHide`.
 */
export function ProductStatusActions({
  slug,
  status,
  canUpdate,
  isPending,
  onPublish,
  onHide
}: {
  slug: string;
  status: ProductStatus;
  canUpdate: boolean;
  isPending: boolean;
  onPublish: () => void;
  onHide: () => void;
}) {
  return (
    <>
      {status === "PUBLISHED" && (
        <Button variant="outline" asChild>
          <a href={`/t/${slug}`} target="_blank" rel="noreferrer">
            <ExternalLink />
            View in Store
          </a>
        </Button>
      )}
      {canUpdate &&
        (status === "PUBLISHED" ? (
          <Button type="button" variant="outline" onClick={onHide} disabled={isPending}>
            Hide
          </Button>
        ) : (
          <Button type="button" variant="outline" onClick={onPublish} disabled={isPending}>
            Publish
          </Button>
        ))}
    </>
  );
}
