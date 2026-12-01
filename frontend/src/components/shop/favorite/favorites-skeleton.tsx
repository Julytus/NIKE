import { Skeleton } from "@/components/ui/skeleton";

/** Khung xương `/favorites` đang tải (plan yeu-thich §6.3): 6 thẻ, cùng lưới với trang thật. */
export function FavoritesSkeleton() {
  return (
    <ul
      data-testid="favorites-skeleton"
      aria-busy="true"
      aria-label="Loading favourites"
      className="grid grid-cols-2 gap-x-1 gap-y-8 min-[960px]:grid-cols-3 min-[960px]:gap-x-3 min-[960px]:gap-y-12"
    >
      {Array.from({ length: 6 }, (_, i) => (
        <li key={i} className="flex flex-col">
          <Skeleton className="aspect-square rounded-none bg-(--sh-surface)" />
          <div className="flex flex-col gap-2 pt-3">
            <Skeleton className="h-4 w-3/4 rounded-sm bg-(--sh-surface)" />
            <Skeleton className="h-4 w-1/3 rounded-sm bg-(--sh-surface)" />
          </div>
        </li>
      ))}
    </ul>
  );
}
