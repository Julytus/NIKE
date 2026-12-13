import { type ColumnDef } from "@tanstack/react-table";
import { MoreHorizontal } from "lucide-react";

import { UserStatusBadge } from "@/components/admin/user/user-status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import type { UserAdminDTO } from "@/lib/types/user-admin";

const JOINED_FORMAT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric"
});

/** `2026-12-13T09:15:00` → `Dec 13, 2026` (cột Joined, plan §6.2). */
export function formatJoined(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : JOINED_FORMAT.format(date);
}

/**
 * Cột bảng tài khoản (plan quan-ly-nguoi-dung §6.2): Name, Email, Phone, Role, Status, Joined, menu "⋯".
 * Menu ẩn hẳn khi không có UPDATE, hoặc người xem không phải operator mà hàng là tài khoản operator.
 * Hàng của chính mình: menu chỉ có "Edit".
 */
export const createUserColumns = ({
  meId,
  isOperatorViewer,
  canUpdate,
  isMutating,
  onEdit,
  onLock,
  onUnlock
}: {
  meId: number | undefined;
  isOperatorViewer: boolean;
  canUpdate: boolean;
  isMutating: boolean;
  onEdit: (user: UserAdminDTO) => void;
  onLock: (user: UserAdminDTO) => void;
  onUnlock: (user: UserAdminDTO) => void;
}): ColumnDef<UserAdminDTO>[] => [
  {
    accessorKey: "name",
    header: "Name",
    cell: ({ row }) => (
      <span className="text-sm font-medium whitespace-nowrap">
        {row.original.name}
        {row.original.id === meId && (
          <span className="text-muted-foreground ml-1 font-normal">(You)</span>
        )}
      </span>
    )
  },
  {
    accessorKey: "email",
    header: "Email",
    cell: ({ row }) => <span className="text-sm whitespace-nowrap">{row.original.email}</span>
  },
  {
    accessorKey: "phone",
    header: "Phone",
    cell: ({ row }) => (
      <span className="text-sm whitespace-nowrap tabular-nums">{row.original.phone ?? "—"}</span>
    )
  },
  {
    accessorKey: "roleName",
    header: "Role",
    cell: ({ row }) => (
      <span className="flex items-center gap-2 text-sm whitespace-nowrap">
        {row.original.roleName}
        {row.original.isOperator === 1 && <Badge variant="outline">Full access</Badge>}
      </span>
    )
  },
  {
    accessorKey: "active",
    header: "Status",
    cell: ({ row }) => <UserStatusBadge id={row.original.id} active={row.original.active} />
  },
  {
    accessorKey: "regisDate",
    header: "Joined",
    cell: ({ row }) => (
      <span className="text-muted-foreground text-sm whitespace-nowrap tabular-nums">
        {formatJoined(row.original.regisDate)}
      </span>
    )
  },
  {
    id: "rowActions",
    // Tiêu đề không chữ (bảng gắn `aria-label="Actions"` cho `<th>`), để tên cột đọc được chỉ là 6 cột §6.2
    header: () => null,
    enableHiding: false,
    cell: ({ row }) => {
      const user = row.original;
      const isSelf = user.id === meId;
      const hidden = !canUpdate || (!isOperatorViewer && user.isOperator === 1);
      if (hidden) return null;

      return (
        <div className="flex justify-end">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="text-muted-foreground data-[state=open]:bg-muted flex size-8"
                aria-label={`Actions for ${user.email}`}
              >
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuItem onClick={() => onEdit(user)}>Edit</DropdownMenuItem>
              {!isSelf && (
                <>
                  <DropdownMenuSeparator />
                  {user.active === 1 ? (
                    <DropdownMenuItem
                      disabled={isMutating}
                      className="text-destructive focus:text-destructive"
                      onClick={() => onLock(user)}
                    >
                      Lock Account
                    </DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem disabled={isMutating} onClick={() => onUnlock(user)}>
                      Unlock Account
                    </DropdownMenuItem>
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
