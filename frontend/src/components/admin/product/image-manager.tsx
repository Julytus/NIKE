import { useRef, useState, type ChangeEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Trash2 } from "lucide-react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  updateAdminProductImagesMutationOptions,
  uploadAdminProductImageMutationOptions
} from "@/lib/tanstack/options/product-admin";
import type { AdminProductImage } from "@/lib/types/product-admin";

export const MAX_IMAGES = 5;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const ALLOWED_EXTENSIONS = /\.(jpe?g|png|webp)$/i;

/** Đúng loại khi MIME nằm trong danh sách; trình duyệt không báo MIME thì xét theo đuôi. */
const isAllowedImage = (file: File): boolean =>
  file.type ? ALLOWED_TYPES.includes(file.type) : ALLOWED_EXTENSIONS.test(file.name);

/**
 * Khối "Images" (plan quan-ly-giay §6.3): lưới thẻ ảnh, "Move left" / "Move right" / "Delete image" gửi ngay
 * `image/update`, "Upload Image" gửi multipart. Chưa lưu sản phẩm (`productId` null) thì khoá cả khối.
 */
export function ImageManager({
  productId,
  images,
  readOnly
}: {
  productId: number | null;
  images: AdminProductImage[];
  readOnly: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [deleting, setDeleting] = useState<AdminProductImage | null>(null);

  const upload = useMutation(uploadAdminProductImageMutationOptions);
  const reorder = useMutation(updateAdminProductImagesMutationOptions);
  const busy = upload.isPending || reorder.isPending;
  const full = images.length >= MAX_IMAGES;

  if (productId === null) {
    return (
      <p className="text-muted-foreground text-sm">Save the product first to upload images.</p>
    );
  }

  const send = (ids: number[]) => reorder.mutate({ productId, imageIds: ids });

  const move = (index: number, delta: -1 | 1) => {
    const ids = images.map((image) => image.id);
    [ids[index], ids[index + delta]] = [ids[index + delta], ids[index]];
    send(ids);
  };

  const handleFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // chọn lại đúng file đó vẫn nhận
    if (!file) return;
    // Chặn trước, không gửi request (plan §6.3)
    if (!isAllowedImage(file)) {
      toast.error("Only JPG, PNG or WEBP images are allowed.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      toast.error("File exceeds the allowed size (10MB)");
      return;
    }
    upload.mutate({ productId, file });
  };

  return (
    <div className="flex flex-col gap-4">
      {images.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
          {images.map((image, index) => (
            <li
              key={image.id}
              data-testid="product-image"
              data-image-id={image.id}
              className="flex flex-col gap-2"
            >
              <div className="bg-muted relative aspect-square overflow-hidden rounded-md border">
                <img
                  src={image.url}
                  alt={`Product image ${index + 1}`}
                  className="size-full object-cover"
                />
                {index === 0 && (
                  <Badge className="absolute top-2 left-2" variant="secondary">
                    Cover
                  </Badge>
                )}
              </div>
              {!readOnly && (
                <div className="flex items-center justify-between">
                  <div className="flex gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      aria-label="Move left"
                      disabled={busy || index === 0}
                      onClick={() => move(index, -1)}
                    >
                      <ArrowLeft />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      aria-label="Move right"
                      disabled={busy || index === images.length - 1}
                      onClick={() => move(index, 1)}
                    >
                      <ArrowRight />
                    </Button>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Delete image"
                    disabled={busy}
                    onClick={() => setDeleting(image)}
                  >
                    <Trash2 />
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {!readOnly && (
          <>
            <input
              ref={inputRef}
              type="file"
              className="hidden"
              accept="image/jpeg,image/png,image/webp"
              aria-label="Image file"
              tabIndex={-1}
              onChange={handleFile}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={full || busy}
              onClick={() => inputRef.current?.click()}
            >
              {upload.isPending ? "Uploading…" : "Upload Image"}
            </Button>
          </>
        )}
        <span data-testid="image-count" className="text-muted-foreground text-sm">
          {images.length}/{MAX_IMAGES} images
        </span>
        {full && <span className="text-muted-foreground text-sm">Maximum 5 images.</span>}
      </div>
      <p className="text-muted-foreground text-sm">
        The first image is used on product cards. The second shows on hover.
      </p>

      <AlertDialog open={deleting !== null} onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this image?</AlertDialogTitle>
            <AlertDialogDescription>
              The image is removed from this product. This can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deleting) send(images.filter((i) => i.id !== deleting.id).map((i) => i.id));
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
