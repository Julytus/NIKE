/** Trạng thái link ở cổng sandbox (plan thanh-toan-payos §5.4). */
export type SandboxLinkStatus = "PENDING" | "PAID" | "CANCELLED" | "EXPIRED";

/** `result` của `GET /payment/public/sandbox/{orderCode}` (plan thanh-toan-payos §5.4). */
export interface SandboxLinkDTO {
  orderCode: number;
  amount: number;
  /** Mã đơn của cửa hàng (12 ký tự). */
  description: string;
  status: SandboxLinkStatus;
  /** Hạn thanh toán, giờ server không kèm múi giờ. */
  expiredAt: string;
  returnUrl: string;
  cancelUrl: string;
}

/** Nút bấm trên trang sandbox (plan thanh-toan-payos §5.4). */
export type SandboxAction = "PAY" | "CANCEL";

/** `result` của `POST /payment/public/sandbox/{orderCode}`: trang kết quả kèm query kiểu payOS. */
export interface SandboxActionResultDTO {
  redirectUrl: string;
}
