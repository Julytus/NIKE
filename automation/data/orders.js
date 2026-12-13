import { expectedCartCheck, seedSizeOf } from './seed-products.js';

/**
 * Dữ liệu + kết quả mong đợi của lát `dat-hang` (plan/dat-hang.md §5, §9). Giá / tổng tính từ `products.json`
 * qua `expectedCartCheck` (cùng luật giỏ của lát gio-hang), không ghi cứng số trong test.
 */

/** @typedef {{ sizeId: number, quantity: number }} CartItem */
/** @typedef {{ receiverName: string, phone: string, address: string, note: string | null }} Delivery */

/** Thông tin giao hàng hợp lệ (plan §3 bước 3), tên = tên tài khoản khach1. */
export const DELIVERY = Object.freeze({
  receiverName: 'Customer One',
  phone: '0901234567',
  address: '12 Nguyen Hue Street, Ben Nghe Ward, District 1, Ho Chi Minh City',
  note: 'Please call before delivery.',
});

/** Mã đơn: "DH" + yyMMdd + 4 số (plan §4). */
export const ORDER_CODE_RE = /^DH\d{10}$/;

export const PAYMENT_COD = 'COD';
export const STATUS_PLACED = 'PLACED';

/** Message lỗi §5.5 (nguyên văn). */
export const ORDER_MESSAGES = Object.freeze({
  signIn: 'Please sign in',
  invalidToken: 'Invalid or tampered token',
  malformed: 'Malformed request body',
  emptyBag: 'Your bag is empty.',
  receiverName: "Please enter the recipient's name.",
  phone: 'Please enter a phone number.',
  address: 'Please enter a delivery address.',
  paymentMethod: 'This payment method is not available.',
  invalidRequest: 'Invalid request',
  notFound: 'Order not found.',
  missingCode: 'Missing required parameter: code',
  methodNotAllowed: 'HTTP method not supported',
  accessDenied:
    "You don't have permission to perform this action. Path: /test-support/, Action: UPDATE",
  stockNotFound: 'Not found',
  invalidStock: 'Stock must be 0 or more.',
});

/** Dòng UNAVAILABLE (size không tồn tại / sản phẩm không PUBLISHED). */
export const UNAVAILABLE_MESSAGE =
  'An item in your bag is no longer available. Please update your bag.';

/** Size Pegasus 42 dùng cho TC-18, một size cho mỗi project (`laneOf`). */
export const PEGASUS_LANES = [1603, 1604, 1605, 1606];

/**
 * Body `POST /shop-order/create` = giao hàng hợp lệ + COD + `items`, ghi đè bằng `overrides`.
 * @param {CartItem[]} items
 * @param {Record<string, unknown>} [overrides]
 */
export const orderBody = (items, overrides = {}) => ({
  ...DELIVERY,
  paymentMethod: PAYMENT_COD,
  items,
  ...overrides,
});

/** Sản phẩm + size của dữ liệu mẫu; không có thì ném lỗi (lỗi dữ liệu test). @param {number} sizeId */
function seedOf(sizeId) {
  const found = seedSizeOf(sizeId);
  if (!found) throw new Error(`size ${sizeId} không có trong products.json`);
  return found;
}

/** "<name> (<sizeLabel>) is sold out. Please update your bag." @param {number} sizeId */
export function soldOutMessage(sizeId) {
  const { product, size } = seedOf(sizeId);
  return `${product.name} (${size.sizeLabel}) is sold out. Please update your bag.`;
}

/** "Only <n> left of <name> (<sizeLabel>). Please update your bag." @param {number} sizeId @param {number} n */
export function onlyLeftMessage(sizeId, n) {
  const { product, size } = seedOf(sizeId);
  return `Only ${n} left of ${product.name} (${size.sizeLabel}). Please update your bag.`;
}

/**
 * Đơn mong đợi khi mọi dòng đều mua được (trừ `id`, `code`, `userId`, thời gian; dòng không có `id` /
 * `orderId`; `imageUrl` là đuôi `/products/<slug>/1.webp`). Dựng từ `expectedCartCheck`.
 * @param {CartItem[]} items
 * @param {Delivery} [delivery]
 */
export function expectedOrder(items, delivery = DELIVERY) {
  const check = expectedCartCheck(items);
  const notAvailable = check.items.find((l) => l.status !== 'AVAILABLE');
  if (notAvailable)
    throw new Error(`size ${notAvailable.sizeId} không mua được (${notAvailable.status})`);
  return {
    receiverName: delivery.receiverName,
    phone: delivery.phone,
    address: delivery.address,
    note: delivery.note,
    itemCount: check.itemCount,
    subtotal: check.subtotal,
    shippingFee: check.shippingFee,
    total: check.total,
    paymentMethod: PAYMENT_COD,
    status: STATUS_PLACED,
    // 5 field thanh toán payOS (plan thanh-toan-payos §5.1, §5.5): đơn COD luôn null
    payosOrderCode: null,
    paymentUrl: null,
    paymentExpiresAt: null,
    paidTime: null,
    paymentRef: null,
    items: check.items.map((l) => ({
      sizeId: l.sizeId,
      productId: l.productId,
      productSlug: l.slug,
      productName: l.name,
      productSubtitle: l.subtitle,
      sizeLabel: l.sizeLabel,
      imageUrl: l.imageUrl,
      unitPrice: l.unitPrice,
      quantity: l.quantity,
      lineTotal: l.lineTotal,
    })),
  };
}

/**
 * "yyMMdd" của `createdTime` dạng "2026-11-19T14:05:09" → "261119".
 * @param {string} createdTime
 */
export function yymmddOf(createdTime) {
  const [y, m, d] = createdTime.slice(0, 10).split('-');
  return `${y.slice(2)}${m}${d}`;
}

// ---------------------------------------------------------------------------------------------------------------
// Lát `don-cua-toi` (plan/don-cua-toi.md §5, §6.2, §9)
// ---------------------------------------------------------------------------------------------------------------

/** 5 trạng thái đơn (plan don-cua-toi §4). */
export const ORDER_STATUSES = Object.freeze([
  'PLACED',
  'CONFIRMED',
  'SHIPPING',
  'DELIVERED',
  'CANCELLED',
]);

/** Chữ hiển thị của trạng thái (plan don-cua-toi §6.2). */
export const ORDER_STATUS_LABEL = Object.freeze({
  PLACED: 'Order Placed',
  CONFIRMED: 'Confirmed',
  SHIPPING: 'Shipped',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
});

/** 4 bước của tiến trình ở `/orders/$code` (plan don-cua-toi §6.3). */
export const ORDER_PROGRESS_STEPS = Object.freeze([
  'Order Placed',
  'Confirmed',
  'Shipped',
  'Delivered',
]);

/** Message lỗi của lát don-cua-toi §5.5 (nguyên văn). */
export const MY_ORDER_MESSAGES = Object.freeze({
  alreadyCancelled: 'This order has already been cancelled.',
  cannotCancel: 'This order can no longer be cancelled.',
  invalidStatus: 'Invalid status.',
});

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Ngày kiểu "Dec 1, 2026" từ chuỗi thời gian server "2026-12-01T10:15:00" (lấy nguyên ngày, không đổi múi giờ —
 * plan don-cua-toi §11.4).
 * @param {string} iso
 */
export function formatOrderDate(iso) {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}

/** "1 item" / "<n> items". @param {number} n */
export const itemsText = (n) => `${n} ${n === 1 ? 'item' : 'items'}`;

/**
 * Size dành riêng cho lát don-cua-toi: không spec `@stock` nào khác dùng (dat-hang, gio-hang, flows, a11y,
 * visual, quan-ly-giay đều dùng size khác), nên đếm tồn chính xác không bị test song song chen vào.
 * Plan §9 ghi 206 / 1906 / 130x / 240x nhưng các size đó đang bị `dat-hang.api.spec.js` đặt tồn và đếm chính xác
 * cùng pha → đổi sang size riêng (ghi ở §12 plan). Mảng 4 phần tử = một size mỗi làn (`laneOf`).
 */
export const MY_ORDER_SIZES = Object.freeze({
  /** API TC-01: 3 đơn của A (dòng 1, 2, 1) + 1 đơn của B. Không đếm tồn. */
  list: [301, 302, 303, 304],
  /** API TC-03: đếm tồn chính xác. */
  cancel: [1002, 1003],
  /** API TC-04: [đơn 1 (đếm tồn), các đơn khác]. */
  rules: [1004, 1005],
  /** API TC-05: đếm tồn chính xác. */
  concurrent: 1006,
  /** API TC-06: tồn 1, đếm chính xác. */
  lastPair: 1007,
  /** API TC-07: tồn không đổi khi đổi trạng thái. */
  status: 1008,
  /** API TC-08 + UI TC-14: 12 đơn, mỗi đơn 1 đôi (11 size atwo còn hàng, size đầu dùng 2 lần). Không đếm tồn. */
  many: [2101, 2102, 2103, 2104, 2105, 2106, 2107, 2108, 2109, 2110, 2111, 2101],
  /** UI TC-09: đơn 2 dòng (1 + 2 đôi). */
  twoLines: [305, 306],
  /** UI TC-09: đơn 6 dòng, 6 sản phẩm khác nhau (4 ảnh + "+2"). */
  sixLines: [307, 1009, 2003, 2507, 2907, 409],
  /** UI TC-10: đếm tồn chính xác, theo làn. */
  detailLanes: [2903, 2904, 2905, 2906],
  /** UI TC-11, TC-13, TC-15, TC-16, TC-18: đơn 1 đôi, không đếm tồn. */
  misc: 308,
  /** UI TC-17 (e2e-flows): tồn 1, theo làn (Jordan Spizike Low EU 39 / 40 / 40.5 / 41). */
  flowLanes: [2502, 2503, 2504, 2505],
});
