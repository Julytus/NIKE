import { mutationOptions, queryOptions } from "@tanstack/react-query";

import { actOnSandboxLink, getSandboxLink } from "@/lib/axios/payment-sandbox";
import type { SandboxAction } from "@/lib/types/payment-sandbox";

export const PAYMENT_SANDBOX_QUERY_KEY = ["payment-sandbox"] as const;

/**
 * Link thanh toán giả lập (plan thanh-toan-payos §6.4). Lỗi 404 / 400 là kết quả hợp lệ (trang hiện thông báo)
 * nên không thử lại; luôn tải mới khi mở trang (trạng thái link đổi theo thời gian).
 */
export const createSandboxLinkQueryOptions = (orderCode: string) =>
  queryOptions({
    queryKey: [...PAYMENT_SANDBOX_QUERY_KEY, orderCode],
    queryFn: () => getSandboxLink(orderCode),
    staleTime: 0,
    gcTime: 0,
    retry: false
  });

/**
 * "Pay" / "Cancel Payment" (§6.4). Lỗi 400 hiện thẳng trên thẻ (thay hai nút) nên tắt toast; thành công thì trang
 * chuyển hẳn sang `redirectUrl`, không cần toast hay làm mới dữ liệu.
 */
export const createSandboxActionMutationOptions = (orderCode: string) =>
  mutationOptions({
    mutationKey: [...PAYMENT_SANDBOX_QUERY_KEY, "action", orderCode],
    mutationFn: (action: SandboxAction) => actOnSandboxLink(orderCode, action),
    networkMode: "always",
    meta: { silentError: true }
  });
