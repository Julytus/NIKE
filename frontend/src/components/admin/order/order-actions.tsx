import { useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { nextActionLabel, nextStatus, storeCanCancel } from "@/lib/shop/order-status";
import { changeAdminOrderStatusMutationOptions } from "@/lib/tanstack/options/shop-order-admin";
import type { ShopOrderDTO } from "@/lib/types/shop-order";

/**
 * Hộp xác nhận huỷ đơn phía cửa hàng (plan quan-ly-don-hang §6.3), dùng chung cho trang chi tiết
 * và menu "⋯" của bảng danh sách. Không dùng `AlertDialogAction` (tự đóng khi bấm) để giữ hộp mở
 * với chữ "Cancelling…" trong lúc gọi API; luôn mount để đơn đổi trạng thái không gỡ hộp đang mở.
 */
export function CancelOrderAlertDialog({
  order,
  open,
  isPending,
  onOpenChange,
  onConfirm
}: {
  order: { id: number; code: string } | null;
  open: boolean;
  isPending: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}) {
  // Giữ mã đơn gần nhất để hiệu ứng đóng dialog không nhấp nháy chuỗi rỗng
  const lastCodeRef = useRef("");
  if (order?.code) lastCodeRef.current = order.code;
  const code = order?.code ?? lastCodeRef.current;

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!isPending) onOpenChange(next);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Cancel order {code}?</AlertDialogTitle>
          <AlertDialogDescription>
            Items will go back to stock and the customer will see this order as cancelled. This
            can&apos;t be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Keep Order</AlertDialogCancel>
          <Button type="button" variant="destructive" disabled={isPending} onClick={onConfirm}>
            {isPending ? "Cancelling…" : "Cancel Order"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/**
 * Cụm nút thao tác ở đầu trang chi tiết đơn (plan quan-ly-don-hang §6.3):
 * - Thiếu UPDATE: hiện dòng chỉ xem `admin-order-readonly`.
 * - Có UPDATE: nút chính theo bước tiếp theo (`admin-order-next`) + "Cancel Order" (`admin-order-cancel`)
 *   khi PLACED / CONFIRMED; đang gửi thì nút vừa bấm đổi "Updating…" và khoá mọi nút thao tác.
 * - DELIVERED / CANCELLED (có UPDATE): không nút, không dòng chỉ xem.
 * - PENDING_PAYMENT (đơn payOS chưa trả): dòng xám `admin-order-awaiting` thay mọi nút (plan thanh-toan-payos §6.5).
 */
export function OrderDetailActions({
  order,
  canUpdate
}: {
  order: ShopOrderDTO;
  canUpdate: boolean;
}) {
  const [cancelOpen, setCancelOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<"next" | "cancel" | null>(null);
  const changeStatus = useMutation(changeAdminOrderStatusMutationOptions);

  // Đơn payOS chưa trả: cửa hàng không có bước nào (plan thanh-toan-payos §5.5, §6.5), job tự huỷ khi quá hạn
  if (order.status === "PENDING_PAYMENT") {
    return (
      <p data-testid="admin-order-awaiting" className="text-muted-foreground text-sm">
        Waiting for the customer to pay online.
      </p>
    );
  }

  if (!canUpdate) {
    return (
      <p data-testid="admin-order-readonly" className="text-muted-foreground text-sm">
        You can view this order but not change its status.
      </p>
    );
  }

  const next = nextStatus(order.status);
  const nextLabel = nextActionLabel(order.status);
  const cancellable = storeCanCancel(order.status);
  const isPending = changeStatus.isPending;

  const handleAdvance = () => {
    if (!next) return;
    setPendingAction("next");
    changeStatus.mutate(
      { id: order.id, status: next },
      { onSettled: () => setPendingAction(null) }
    );
  };

  const handleConfirmCancel = () => {
    setPendingAction("cancel");
    changeStatus.mutate(
      { id: order.id, status: "CANCELLED" },
      {
        onSettled: () => {
          setPendingAction(null);
          setCancelOpen(false);
        }
      }
    );
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {cancellable && (
        <Button
          type="button"
          variant="outline"
          data-testid="admin-order-cancel"
          disabled={isPending}
          className="border-destructive/50 text-destructive hover:bg-destructive/10 hover:text-destructive"
          onClick={() => setCancelOpen(true)}
        >
          {isPending && pendingAction === "cancel" ? "Updating…" : "Cancel Order"}
        </Button>
      )}
      {next && nextLabel && (
        <Button
          type="button"
          data-testid="admin-order-next"
          disabled={isPending}
          onClick={handleAdvance}
        >
          {isPending && pendingAction === "next" ? "Updating…" : nextLabel}
        </Button>
      )}
      <CancelOrderAlertDialog
        order={order}
        open={cancelOpen}
        isPending={isPending && pendingAction === "cancel"}
        onOpenChange={setCancelOpen}
        onConfirm={handleConfirmCancel}
      />
    </div>
  );
}
