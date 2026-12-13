import { BASE_URL } from '../utils/env.js';

/**
 * Dữ liệu lát `thanh-toan-payos` (plan/thanh-toan-payos.md §5, §6, §9): khoá ký sandbox, message lỗi §5.7,
 * chuỗi giao diện §6, size riêng của lát.
 */

/** Khoá ký webhook của cổng sandbox (mặc định `payos.sandbox-checksum-key`, §5.3). */
export const SANDBOX_CHECKSUM_KEY =
  process.env.PAYOS_SANDBOX_CHECKSUM_KEY ?? 'nike-sandbox-checksum-key';

export const PAYMENT_PAYOS = 'PAYOS';
export const STATUS_PENDING_PAYMENT = 'PENDING_PAYMENT';
/** Thời hạn thanh toán (§4): 15 phút. */
export const PAYMENT_WINDOW_MS = 15 * 60 * 1000;
/** `paymentRef` của sandbox: "SBX" + 10 số (§4). */
export const SANDBOX_REF_RE = /^SBX\d{10}$/;

/** Message lỗi §5.7 (nguyên văn). */
export const PAYOS_MESSAGES = Object.freeze({
  paymentMethod: 'This payment method is not available.',
  gatewayDown:
    "Couldn't connect to the payment service. Please try again or choose Cash on Delivery.",
  notFound: 'Order not found.',
  invalidSignature: 'Invalid signature.',
  linkNotFound: 'Payment link not found.',
  linkInactive: 'This payment link is no longer active.',
  linkExpired: 'This payment link has expired.',
  invalidRequest: 'Invalid request',
  alreadyCancelled: 'This order has already been cancelled.',
  invalidGateway: 'Invalid gateway.',
  emptyBag: 'Your bag is empty.',
  /** @param {string} to */
  cannotChange: (to) => `Can't change this order from Awaiting Payment to ${to}.`,
});

/** Kết quả webhook (§5.3). */
export const OUTCOME = Object.freeze({
  paid: 'PAID',
  duplicate: 'DUPLICATE',
  ignored: 'IGNORED',
  notFound: 'NOT_FOUND',
  amountMismatch: 'AMOUNT_MISMATCH',
  latePayment: 'LATE_PAYMENT',
});

/** Chuỗi giao diện §6 (nguyên văn; hàm nhận phần thay đổi). */
export const PAYOS_UI = Object.freeze({
  option: 'Bank Transfer (payOS)',
  optionHint: 'Scan a VietQR code with your banking app. Pay within 15 minutes.',
  cod: 'Cash on Delivery',
  placeOrder: 'Place Order',
  continueToPayment: 'Continue to Payment',
  redirecting: 'Redirecting…',
  // Trang kết quả §6.2
  pendingTitle: 'Waiting for your payment',
  /** @param {string} hhmm */
  pendingNote: (hhmm) =>
    `Complete your payment by ${hhmm} or this order will be cancelled automatically.`,
  autoUpdate: 'This page updates automatically once your payment is confirmed.',
  continuePayment: 'Continue Payment',
  cancelOrder: 'Cancel Order',
  paidTitle: 'Thank you for your order',
  /** @param {string} amount "2.959.000 ₫" */
  paidNote: (amount) => `Paid ${amount} via payOS.`,
  cancelledTitle: 'Payment cancelled',
  /** @param {string} code */
  cancelledNote: (code) => `Order ${code} has been cancelled. Your bag is still saved.`,
  expiredTitle: 'Payment time expired',
  /** @param {string} code */
  expiredNote: (code) =>
    `Order ${code} was cancelled because payment wasn't completed within 15 minutes. Your bag is still saved.`,
  returnToBag: 'Return to Bag',
  viewOrder: 'View Order',
  // /orders §6.3
  awaitingLabel: 'Awaiting Payment',
  /** @param {string} hhmm */
  awaitingNote: (hhmm) => `Complete your payment by ${hhmm} to place this order.`,
  paymentExpiredLine: "Payment wasn't completed in time.",
  /** @param {string} date "Dec 13, 2026" */
  paidOn: (date) => `Paid on ${date}`,
  orderCancelledToast: 'Order cancelled',
  // Sandbox §6.4
  sandboxTitle: 'Payment Sandbox',
  sandboxBanner: 'Test payment — no real money is charged.',
  /** @param {string} amount */
  pay: (amount) => `Pay ${amount}`,
  cancelPayment: 'Cancel Payment',
  processing: 'Processing…',
  backToStore: 'Back to store',
  // Quản trị §6.5
  /** @param {number} n */
  adminTab: (n) => `Awaiting Payment (${n})`,
  adminPayment: 'Payment: Bank Transfer (payOS)',
  /** @param {number} oc */
  adminOrderCode: (oc) => `payOS order code: ${oc}`,
  adminAwaiting: 'Waiting for the customer to pay online.',
  viewDetails: 'View Details',
});

/** URL trang sandbox của một `payosOrderCode` (§3, cổng SANDBOX). @param {number} oc */
export const sandboxUrl = (oc) => `${BASE_URL}/payment/sandbox/${oc}`;
/** URL trang kết quả = returnUrl = cancelUrl (§5.1). @param {string} code */
export const resultUrl = (code) => `${BASE_URL}/checkout/result/${code}`;

/**
 * Epoch giây của chuỗi giờ server "2026-12-13T10:20:00" (giờ Asia/Ho_Chi_Minh, +07:00).
 * @param {string} local
 */
export const epochSecondOf = (local) => Date.parse(`${local}+07:00`) / 1000;

/** "HH:mm" của chuỗi giờ server (lấy nguyên văn, không đổi múi giờ). @param {string} local */
export const hhmmOf = (local) => local.slice(11, 16);

/**
 * Size riêng của lát (plan §7.1 mục 2, chọn ở phiên A — §12): không spec `@stock` nào khác dùng các size này, và không
 * spec `@stock` nào kiểm tổng tồn của hai sản phẩm.
 * - API: Nike Precision 8 Low (sản phẩm 19, giá sale 2.000.000 ₫; 1906 thuộc dat-hang nên bỏ). Mỗi test đếm tồn một size.
 * - UI: Ja 4 "Blur" EP (sản phẩm 20, 3.669.000 ₫), một size mỗi làn (`laneOf`), không đếm tồn.
 */
export const PAYOS_SIZES = Object.freeze({
  /** TC-01 (đếm tồn). */
  create: 1902,
  /** TC-03 (đếm tồn). */
  pay: 1903,
  /** TC-02, 04 → 07, 09, 14, 15, 17, 18: đơn 1 đôi, không đếm tồn. */
  misc: 1904,
  /** TC-08 (đếm tồn). */
  sandboxCancel: 1905,
  /** TC-10 (đếm tồn). */
  expire: 1907,
  /** TC-11 (đếm tồn của Q). */
  noWebhook: 1908,
  /** TC-12 (đếm tồn). */
  customerCancel: 1909,
  /** TC-13 (đếm tồn). */
  gatewayDown: 1910,
  /** TC-19 (đếm tồn). */
  race: 1911,
  /** TC-16 (`@reset`). */
  dashboard: 1912,
  /** UI TC-25 → TC-33, theo làn. */
  uiLanes: [2004, 2005, 2006, 2007],
});

/**
 * Đơn payOS chờ trả cố định cho visual TC-35 (mock `GET /shop-order/get` + `payment-check`): Ja 4 EU 42,
 * 3.669.000 ₫ + phí giao 30.000 ₫. Ảnh không phụ thuộc giờ chạy (hạn trả cố định 10:35).
 */
export const VISUAL_PAYOS_ORDER = Object.freeze({
  id: 990,
  code: 'DH2612130990',
  userId: 5,
  receiverName: 'QA Visual',
  phone: '0900000000',
  address: '1 Test Street, District 1, Ho Chi Minh City',
  note: null,
  itemCount: 1,
  subtotal: 3_669_000,
  shippingFee: 30_000,
  total: 3_699_000,
  paymentMethod: PAYMENT_PAYOS,
  status: STATUS_PENDING_PAYMENT,
  createdTime: '2026-12-13T10:20:00',
  updatedTime: '2026-12-13T10:20:00',
  cancelledTime: null,
  confirmedTime: null,
  shippedTime: null,
  deliveredTime: null,
  cancelledBy: null,
  payosOrderCode: 17971320000990,
  paymentUrl: sandboxUrl(17971320000990),
  paymentExpiresAt: '2026-12-13T10:35:00',
  paidTime: null,
  paymentRef: null,
  items: [
    {
      id: 9901,
      orderId: 990,
      sizeId: 2005,
      productId: 20,
      productSlug: 'ja-4-blur-ep',
      productName: 'Ja 4 "Blur" EP',
      productSubtitle: 'Basketball Shoes',
      sizeLabel: 'EU 42',
      imageUrl: null,
      unitPrice: 3_669_000,
      quantity: 1,
      lineTotal: 3_669_000,
    },
  ],
});

/** Link sandbox cố định cho visual TC-35 (mock `GET /payment/public/sandbox/{orderCode}`). */
export const VISUAL_SANDBOX_LINK = Object.freeze({
  orderCode: VISUAL_PAYOS_ORDER.payosOrderCode,
  amount: VISUAL_PAYOS_ORDER.total,
  description: VISUAL_PAYOS_ORDER.code,
  status: 'PENDING',
  expiredAt: VISUAL_PAYOS_ORDER.paymentExpiresAt,
  returnUrl: resultUrl(VISUAL_PAYOS_ORDER.code),
  cancelUrl: resultUrl(VISUAL_PAYOS_ORDER.code),
});
