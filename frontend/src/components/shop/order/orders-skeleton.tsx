import { Skeleton } from "@/components/ui/skeleton";

const BAR = "h-4 rounded-full bg-(--sh-surface)";

/** 3 khung xương thẻ đơn lúc tải `/orders` (plan don-cua-toi §6.2). */
export function OrdersSkeleton() {
  return (
    <div data-testid="orders-skeleton" aria-busy="true" className="flex flex-col gap-4">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex flex-col gap-4 rounded-[12px] border border-(--sh-border) p-4 lg:p-6">
          <Skeleton className={`${BAR} w-1/2`} />
          <div className="flex gap-2">
            {[0, 1, 2].map((j) => (
              <Skeleton key={j} className="size-14 rounded-[4px] bg-(--sh-surface) lg:size-16" />
            ))}
          </div>
          <Skeleton className={`${BAR} w-1/3`} />
        </div>
      ))}
    </div>
  );
}
