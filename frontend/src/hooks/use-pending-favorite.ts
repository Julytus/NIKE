import { useEffect } from "react";
import { useMutation } from "@tanstack/react-query";
import { PENDING_FAVORITE_KEY } from "@/hooks/use-favorite";
import { useShopSession } from "@/lib/stores/shop-session";
import { addPendingFavoriteMutationOptions } from "@/lib/tanstack/options/favorite";

/** Đọc rồi xoá khoá ngay (tránh thêm hai lần khi effect chạy lại); storage bị chặn → null. */
function takePending(): number | null {
  try {
    const raw = sessionStorage.getItem(PENDING_FAVORITE_KEY);
    if (raw === null) return null;
    sessionStorage.removeItem(PENDING_FAVORITE_KEY);
    const id = Number(raw);
    return Number.isInteger(id) && id > 0 ? id : null;
  } catch {
    return null;
  }
}

/**
 * Gắn ở layout `_shop` (plan yeu-thich §8 bước 2, §3 A1): khi đã có người dùng mà còn khoá `nike.pendingFavorite`
 * thì gọi `add` một lần rồi xoá khoá. Lỗi (vd 404 giày vừa ẩn) hiện toast, không thử lại.
 */
export function usePendingFavorite() {
  const user = useShopSession((s) => s.user);
  const { mutate } = useMutation(addPendingFavoriteMutationOptions);

  useEffect(() => {
    if (!user) return;
    const id = takePending();
    if (id !== null) mutate(id);
  }, [user, mutate]);
}
