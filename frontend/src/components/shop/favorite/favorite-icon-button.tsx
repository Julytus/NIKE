import { Heart } from "lucide-react";
import { ShopButton } from "@/components/shop/ui/shop-button";
import { useFavorite } from "@/hooks/use-favorite";
import { cn } from "@/lib/utils";

/**
 * Nút tròn 40px chỉ có icon tim (plan yeu-thich §6.2, §6.3): bật / tắt yêu thích của một giày.
 * `variant="toggle"` (dòng giỏ): có `aria-pressed`, nhãn "Add … to Favourites" / "Remove … from Favourites".
 * `variant="remove"` (thẻ ở `/favorites`): tim tô đen nền trắng, nhãn luôn "Remove … from Favourites".
 */
export function FavoriteIconButton({
  productId,
  name,
  variant,
  testId,
  className
}: {
  productId: number;
  name: string;
  variant: "toggle" | "remove";
  testId: string;
  className?: string;
}) {
  const { isFavorite, toggle, pending, ready } = useFavorite(productId);
  const remove = variant === "remove";
  const filled = remove || isFavorite;
  const label = filled ? `Remove ${name} from Favourites` : `Add ${name} to Favourites`;

  return (
    <ShopButton
      variant="outline"
      size="icon-lg"
      data-testid={testId}
      aria-label={label}
      aria-pressed={remove ? undefined : isFavorite}
      disabled={!ready || pending}
      onClick={toggle}
      className={cn(
        remove && "border-transparent bg-white shadow-sm hover:border-transparent hover:bg-(--sh-surface)",
        className
      )}
    >
      <Heart aria-hidden className={cn(filled && "fill-current")} />
    </ShopButton>
  );
}
