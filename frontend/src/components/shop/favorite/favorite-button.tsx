import { Heart } from "lucide-react";
import { useState } from "react";
import { ShopButton } from "@/components/shop/ui/shop-button";
import { useFavorite } from "@/hooks/use-favorite";
import { cn } from "@/lib/utils";

/**
 * Nút "Favourite" / "Favourited" ở trang chi tiết (plan yeu-thich §6.1): nút viền cao 60px, tim rỗng / tô đen,
 * `aria-pressed`. Đang tải `my-list` thì khoá. Vùng `role="status"` (sr-only) đọc kết quả sau khi bấm.
 */
export function FavoriteButton({ productId, className }: { productId: number; className?: string }) {
  const { isFavorite, toggle, pending, ready, signedIn } = useFavorite(productId);
  const [announcement, setAnnouncement] = useState("");

  const onClick = () => {
    if (signedIn) setAnnouncement(isFavorite ? "Removed from Favourites" : "Added to Favourites");
    toggle();
  };

  return (
    <div className={className}>
      <ShopButton
        variant="outline"
        data-testid="pdp-favorite"
        aria-pressed={isFavorite}
        disabled={!ready || pending}
        onClick={onClick}
        className="h-[60px] w-full rounded-[30px]"
      >
        {isFavorite ? "Favourited" : "Favourite"}
        <Heart aria-hidden className={cn("size-6", isFavorite && "fill-current")} />
      </ShopButton>
      <span role="status" className="sr-only">
        {announcement}
      </span>
    </div>
  );
}
