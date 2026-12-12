import { useMutation } from "@tanstack/react-query";
import { ShopButton } from "@/components/shop/ui/shop-button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "@/components/ui/alert-dialog";
import { cancelShopOrderMutationOptions } from "@/lib/tanstack/options/shop-order";
import type { ShopOrderDTO } from "@/lib/types/shop-order";

/**
 * Hộp xác nhận huỷ đơn (plan don-cua-toi §6.3). Nút "Cancel Order" không dùng `AlertDialogAction` (tự đóng khi bấm)
 * để hộp còn mở, hiện "Cancelling…" và khoá trong lúc gửi; xong (thành công hay lỗi) mới đóng. Toast + cập nhật cache
 * nằm ở `cancelShopOrderMutationOptions`. Trang giữ hộp luôn được mount (chỉ nút mở là có điều kiện) để đơn đổi
 * trạng thái không gỡ hộp đang mở.
 */
export function CancelOrderDialog({
  order,
  open,
  onOpenChange
}: {
  order: Pick<ShopOrderDTO, "id" | "code">;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const cancel = useMutation(cancelShopOrderMutationOptions);

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!cancel.isPending) onOpenChange(next);
      }}
    >
      <AlertDialogContent className="shop rounded-[20px] border-(--sh-border) bg-(--sh-bg) p-6 text-(--sh-fg) sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-xl font-medium">Cancel this order?</AlertDialogTitle>
          <AlertDialogDescription className="text-base text-(--sh-muted)">
            Your items will be returned to stock. This can&apos;t be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="mt-2 gap-3">
          <AlertDialogCancel asChild>
            <ShopButton variant="outline" disabled={cancel.isPending}>
              Keep Order
            </ShopButton>
          </AlertDialogCancel>
          <ShopButton
            variant="primary"
            disabled={cancel.isPending}
            onClick={() => cancel.mutate(order, { onSettled: () => onOpenChange(false) })}
          >
            {cancel.isPending ? "Cancelling…" : "Cancel Order"}
          </ShopButton>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
