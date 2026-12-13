import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/**
 * Badge trạng thái tài khoản (plan quan-ly-nguoi-dung §6.2): "Active" nền xanh `#007D48`,
 * "Locked" xám đậm. testid `user-status-<id>`.
 */
export function UserStatusBadge({ id, active }: { id: number; active: number }) {
  const isActive = active === 1;
  return (
    <Badge
      data-testid={`user-status-${id}`}
      className={cn(
        "border-transparent",
        isActive ? "bg-[#007D48] text-white" : "bg-zinc-700 text-white dark:bg-zinc-600"
      )}
    >
      {isActive ? "Active" : "Locked"}
    </Badge>
  );
}
