import { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";

import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import type { RoleOptionDTO, UserStatusFilter } from "@/lib/types/user-admin";

const ALL = "__all__";
const SEARCH_DEBOUNCE_MS = 300;

/**
 * Hàng công cụ trang `/admin/users` (plan quan-ly-nguoi-dung §6.1): ô tìm (debounce 300 ms),
 * lọc chức vụ "All roles" + "<tên> (<số tài khoản>)", lọc trạng thái "All statuses" / "Active" / "Locked".
 * Giá trị lấy từ URL; ô tìm giữ bản nháp riêng và đồng bộ lại khi URL đổi (F5, Back).
 */
export function UserFilters({
  keyword,
  roleId,
  status,
  roles,
  onKeywordChange,
  onRoleChange,
  onStatusChange
}: {
  keyword: string;
  roleId?: number;
  status?: UserStatusFilter;
  roles: RoleOptionDTO[];
  onKeywordChange: (keyword: string) => void;
  onRoleChange: (roleId?: number) => void;
  onStatusChange: (status?: UserStatusFilter) => void;
}) {
  const [draft, setDraft] = useState(keyword);
  const onKeywordChangeRef = useRef(onKeywordChange);

  useEffect(() => {
    onKeywordChangeRef.current = onKeywordChange;
  }, [onKeywordChange]);

  // URL đổi từ ngoài (F5, Back, bỏ lọc): đưa ô tìm về đúng từ khoá, giữ nguyên nếu bản nháp đã khớp
  useEffect(() => {
    setDraft((d) => (d.trim() === keyword ? d : keyword));
  }, [keyword]);

  useEffect(() => {
    if (draft.trim() === keyword) return;
    const timer = setTimeout(() => onKeywordChangeRef.current(draft.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [draft, keyword]);

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
      <div className="relative w-full sm:max-w-xs">
        <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
        <Input
          type="search"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Search by name, email or phone..."
          aria-label="Search users"
          className="pl-8"
        />
      </div>

      <Select
        value={roleId ? String(roleId) : ALL}
        onValueChange={(v) => onRoleChange(v === ALL ? undefined : Number(v))}
      >
        <SelectTrigger aria-label="Filter by role" className="w-full sm:w-48">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>All roles</SelectItem>
          {roles.map((r) => (
            <SelectItem key={r.id} value={String(r.id)}>
              {`${r.name} (${r.userCount})`}
            </SelectItem>
          ))}
          {/* roleId trên URL không có trong danh sách: vẫn có mục để ô chọn không trống */}
          {roleId && roles.length > 0 && !roles.some((r) => r.id === roleId) && (
            <SelectItem value={String(roleId)}>{`Role #${roleId}`}</SelectItem>
          )}
        </SelectContent>
      </Select>

      <Select
        value={status ?? ALL}
        onValueChange={(v) => onStatusChange(v === ALL ? undefined : (v as UserStatusFilter))}
      >
        <SelectTrigger aria-label="Filter by status" className="w-full sm:w-40">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>All statuses</SelectItem>
          <SelectItem value="ACTIVE">Active</SelectItem>
          <SelectItem value="LOCKED">Locked</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}
