import { useMutation, useQuery } from "@tanstack/react-query";
import { ShopShell } from "@/components/shop/layout/shop-shell";
import { SectionError } from "@/components/shop/home/section-error";
import { ShopButton } from "@/components/shop/ui/shop-button";
import { Skeleton } from "@/components/ui/skeleton";
import { apiErrorOf } from "@/lib/axios/error";
import { formatTime } from "@/lib/shop/order-status";
import {
  createSandboxActionMutationOptions,
  createSandboxLinkQueryOptions
} from "@/lib/tanstack/options/payment-sandbox";
import type { SandboxLinkDTO } from "@/lib/types/payment-sandbox";
import { formatVnd } from "@/lib/utils/money";

const LINK_NOT_FOUND = "Payment link not found.";
const LINK_INACTIVE = "This payment link is no longer active.";
const LINK_EXPIRED = "This payment link has expired.";
const ACTION_FAILED = "Couldn't process this payment. Please try again.";

/**
 * Trang thanh toán giả lập (plan thanh-toan-payos §6.4): thẻ 420px giữa nền xám — dải vàng "Test payment — …",
 * H1 "Payment Sandbox", Order / Amount / Expires at, nút "Pay <tiền>" + "Cancel Payment". Bấm → khoá cả hai, nút vừa
 * bấm đổi "Processing…" → `POST` → chuyển hẳn sang `redirectUrl` (trang kết quả của cửa hàng). Link không còn chờ
 * (lúc tải hoặc POST trả 400) → thông báo + "Back to store" về `returnUrl`; 404 → "Payment link not found." + về `/`.
 */
export function SandboxPage({ orderCode }: { orderCode: string }) {
  const { data, error, isPending, isError, refetch } = useQuery(createSandboxLinkQueryOptions(orderCode));

  let body: React.ReactNode;
  if (isPending)
    body = (
      <div aria-busy="true" className="flex flex-col gap-3">
        <Skeleton className="h-5 w-full bg-(--sh-surface)" />
        <Skeleton className="h-5 w-2/3 bg-(--sh-surface)" />
        <Skeleton className="h-[60px] w-full rounded-[30px] bg-(--sh-surface)" />
      </div>
    );
  else if (isError)
    body =
      apiErrorOf(error).status === 404 ? (
        <Ended message={LINK_NOT_FOUND} backHref="/" />
      ) : (
        <SectionError message="Couldn't load this payment link." onRetry={() => void refetch()} />
      );
  else body = <SandboxLink link={data} orderCode={orderCode} />;

  return (
    <ShopShell className="flex min-h-full items-start justify-center bg-(--sh-surface) px-4 py-10 sm:items-center">
      <main
        id="shop-main"
        tabIndex={-1}
        className="flex w-full max-w-[420px] flex-col overflow-hidden rounded-[20px] bg-(--sh-bg) outline-none"
      >
        <p
          data-testid="sandbox-banner"
          className="bg-[#FEDF35] px-6 py-3 text-center text-sm font-medium text-(--sh-fg)"
        >
          Test payment — no real money is charged.
        </p>
        <div className="flex flex-col gap-6 p-6">
          <h1 className="text-2xl font-medium">Payment Sandbox</h1>
          {body}
        </div>
      </main>
    </ShopShell>
  );
}

function SandboxLink({ link, orderCode }: { link: SandboxLinkDTO; orderCode: string }) {
  const action = useMutation(createSandboxActionMutationOptions(orderCode));
  const amount = formatVnd(link.amount);

  // Chờ trả mà quá hạn thì backend đã trả "EXPIRED"; POST bị từ chối (400) cũng coi như link hết dùng được
  const rejected = action.isError && apiErrorOf(action.error).status === 400;
  const endedMessage = rejected
    ? (apiErrorOf(action.error).message ?? LINK_INACTIVE)
    : link.status === "EXPIRED"
      ? LINK_EXPIRED
      : link.status !== "PENDING"
        ? LINK_INACTIVE
        : null;
  // Đã nhận `redirectUrl` thì giữ khoá cho tới khi trình duyệt rời trang
  const busy = action.isPending || action.isSuccess;

  const act = (next: "PAY" | "CANCEL") =>
    action.mutate(next, { onSuccess: (res) => window.location.assign(res.redirectUrl) });

  return (
    <div className="flex flex-col gap-6">
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-base">
        <dt className="text-(--sh-muted)">Order</dt>
        <dd className="text-right font-medium break-all">{link.description}</dd>
        <dt className="text-(--sh-muted)">Amount</dt>
        <dd data-testid="sandbox-amount" className="text-right font-medium">
          {amount}
        </dd>
        <dt className="text-(--sh-muted)">Expires at</dt>
        <dd data-testid="sandbox-expires" className="text-right font-medium">
          {formatTime(link.expiredAt)}
        </dd>
      </dl>

      {endedMessage ? (
        <Ended message={endedMessage} backHref={link.returnUrl} />
      ) : (
        <div className="flex flex-col gap-3">
          {action.isError && (
            <p role="alert" className="text-sm text-(--sh-danger)">
              {ACTION_FAILED}
            </p>
          )}
          <ShopButton
            variant="primary"
            disabled={busy}
            aria-busy={(busy && action.variables === "PAY") || undefined}
            onClick={() => act("PAY")}
            className="h-[60px] w-full rounded-[30px]"
          >
            {busy && action.variables === "PAY" ? "Processing…" : `Pay ${amount}`}
          </ShopButton>
          <ShopButton
            variant="outline"
            disabled={busy}
            aria-busy={(busy && action.variables === "CANCEL") || undefined}
            onClick={() => act("CANCEL")}
            className="h-[60px] w-full rounded-[30px]"
          >
            {busy && action.variables === "CANCEL" ? "Processing…" : "Cancel Payment"}
          </ShopButton>
        </div>
      )}
    </div>
  );
}

/** Link không dùng được: thông báo + "Back to store" (`returnUrl` là URL đầy đủ của cửa hàng → `<a>`, tải lại trang). */
function Ended({ message, backHref }: { message: string; backHref: string }) {
  return (
    <div className="flex flex-col items-start gap-4">
      <p role="status" className="text-base">
        {message}
      </p>
      <a href={backHref} className="text-base font-medium underline underline-offset-4 hover:text-(--sh-muted)">
        Back to store
      </a>
    </div>
  );
}
