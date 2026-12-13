import axiosInstance from "@/lib/axios/instance";
import type { ApiResponse } from "@/lib/types/common";
import type { SandboxAction, SandboxActionResultDTO, SandboxLinkDTO } from "@/lib/types/payment-sandbox";

/** `GET /payment/public/sandbox/{orderCode}` — thông tin link thanh toán giả lập (plan thanh-toan-payos §5.4). */
export async function getSandboxLink(orderCode: string): Promise<SandboxLinkDTO> {
  const res = await axiosInstance.get<ApiResponse<SandboxLinkDTO>>(`/payment/public/sandbox/${orderCode}`);
  return res.data.result;
}

/** `POST /payment/public/sandbox/{orderCode}` — bấm "Pay" / "Cancel Payment" trên trang sandbox (§5.4). */
export async function actOnSandboxLink(
  orderCode: string,
  action: SandboxAction
): Promise<SandboxActionResultDTO> {
  const res = await axiosInstance.post<ApiResponse<SandboxActionResultDTO>>(
    `/payment/public/sandbox/${orderCode}`,
    { action }
  );
  return res.data.result;
}
