import { useRef } from "react";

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

/**
 * Hộp xác nhận khoá tài khoản (plan quan-ly-nguoi-dung §6.4). Không dùng `AlertDialogAction` (tự đóng khi bấm)
 * để hộp giữ mở trong lúc gọi API; luôn mount để hiệu ứng đóng không nhấp nháy tên rỗng.
 */
export function UserLockDialog({
  user,
  open,
  isPending,
  onOpenChange,
  onConfirm
}: {
  user: { name: string } | null;
  open: boolean;
  isPending: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}) {
  const lastNameRef = useRef("");
  if (user?.name) lastNameRef.current = user.name;
  const name = user?.name ?? lastNameRef.current;

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!isPending) onOpenChange(next);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Lock this account?</AlertDialogTitle>
          <AlertDialogDescription>
            {`${name} will be signed out and won't be able to sign in until you unlock the account.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
          <Button type="button" variant="destructive" disabled={isPending} onClick={onConfirm}>
            Lock Account
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
