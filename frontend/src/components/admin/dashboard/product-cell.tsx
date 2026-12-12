import { Link } from "@tanstack/react-router";
import { ImageOff } from "lucide-react";

/** Ô sản phẩm trong hai bảng dashboard: ảnh 40×40 (hoặc `ImageOff`) + tên (link khi có VIEW `PRODUCT`). */
export function ProductCell({
  productId,
  name,
  imageUrl,
  canViewProducts
}: {
  productId: number;
  name: string;
  imageUrl: string | null;
  canViewProducts: boolean;
}) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <div className="bg-muted flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md">
        {imageUrl ? (
          <img src={imageUrl} alt="" className="size-full object-cover" />
        ) : (
          <ImageOff className="text-muted-foreground size-4" aria-hidden="true" />
        )}
      </div>
      {canViewProducts ? (
        <Link
          to="/admin/products/$id"
          params={{ id: String(productId) }}
          className="truncate font-medium underline-offset-4 hover:underline"
        >
          {name}
        </Link>
      ) : (
        <span className="truncate font-medium">{name}</span>
      )}
    </div>
  );
}
