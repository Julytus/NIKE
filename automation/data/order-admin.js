import { ORDER_STATUSES, ORDER_STATUS_LABEL } from './orders.js';

/**
 * Dữ liệu + kết quả mong đợi của lát `quan-ly-don-hang` (plan/quan-ly-don-hang.md §3, §5, §6, §9).
 */

/**
 * Size dành riêng cho lát này. Plan §7.1 đề xuất Nike V5 RNR / S.T. Dynamite / AJ1 Low SE 'Lola Bunny', nhưng
 * `quan-ly-giay` (TC-21 giao diện, TC-15 API) lưu cả sản phẩm đó qua `product/update` — ghi đè tồn kho mọi size
 * — nên đổi sang Nike Zoom Fly 6 (id 17, trừ 1705 của `order-shipping.json`) cho API và Nike Alphafly 4 (id 14)
 * cho giao diện: grep `tests/`, `data/` không spec `@stock` nào khác đặt / đếm tồn các size này (ghi §12 plan).
 * Mọi size đều tồn 20 trong `products.json`. Mảng 4 phần tử = một size mỗi làn (`laneOf`).
 */
export const ADMIN_ORDER_SIZES = Object.freeze({
  /** API TC-01, TC-02, TC-08: nhiều đơn 1 đôi, không đếm tồn. */
  list: 1707,
  /** API TC-03: đơn 2 dòng, không đếm tồn. */
  detail: [1708, 1709],
  /** API TC-05: đếm tồn chính xác. */
  lifecycle: 1701,
  /** API TC-06: hai size a, b, đếm tồn chính xác. */
  storeCancel: [1702, 1703],
  /** API TC-09: đếm tồn chính xác. */
  concurrent: 1706,
  /** API TC-07: 25 đơn 1 đôi, đặt tồn 30 ở đầu test, không đếm tồn. */
  transitions: 1710,
  /** API TC-10 (pha `@reset`). */
  viewOnly: 1711,
  /** UI TC-13: đếm tồn chính xác, theo làn. */
  cancelLanes: [1402, 1403, 1404, 1405],
  /** UI TC-18 (e2e-flows): tồn 5, đếm chính xác, theo làn. */
  flowLanes: [1406, 1407, 1408, 1409],
  /** UI TC-11, TC-12, TC-14, TC-15, TC-17, TC-19: không đếm tồn. TC-12 dùng cả hai (đơn 2 dòng). */
  misc: [1410, 1411],
});

/** Nhãn trạng thái (plan §5.4, dùng chung bảng §6.2 của don-cua-toi). */
export const STATUS_LABEL = ORDER_STATUS_LABEL;
export { ORDER_STATUSES };

/** Bảng chuyển trạng thái của cửa hàng (plan §3). */
export const TRANSITIONS = Object.freeze({
  PLACED: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['SHIPPING', 'CANCELLED'],
  SHIPPING: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
});

/** Message lỗi §5.6 (nguyên văn). */
export const ADMIN_ORDER_MESSAGES = Object.freeze({
  signIn: 'Please sign in',
  invalidToken: 'Invalid or tampered token',
  denyView: "You don't have permission to perform this action. Path: /shop-order/, Action: VIEW",
  denyUpdate:
    "You don't have permission to perform this action. Path: /shop-order/, Action: UPDATE",
  notFound: 'Order not found.',
  missingCode: 'Missing required parameter: code',
  invalidId: 'Invalid parameter: id',
  invalidStatus: 'Invalid status.',
  malformed: 'Malformed request body',
  methodNotAllowed: 'HTTP method not supported',
  /** "This order is already <Nhãn>." @param {string} status */
  already: (status) => `This order is already ${labelOf(status)}.`,
  /** "Can't change this order from <Nhãn> to <Nhãn>." @param {string} from @param {string} to */
  cannotChange: (from, to) => `Can't change this order from ${labelOf(from)} to ${labelOf(to)}.`,
});

/** @param {string} status */
function labelOf(status) {
  const label = /** @type {Record<string, string>} */ (STATUS_LABEL)[status];
  if (!label) throw new Error(`trạng thái lạ: ${status}`);
  return label;
}

/**
 * 25 ca (từ × sang) của bảng quyết định (TC-07): `expected` = `'ok'` hoặc message lỗi nguyên văn.
 * @type {readonly { from: string, to: string, expected: string }[]}
 */
export const TRANSITION_CASES = Object.freeze(
  ORDER_STATUSES.flatMap((from) =>
    ORDER_STATUSES.map((to) => ({
      from,
      to,
      expected:
        from === to
          ? ADMIN_ORDER_MESSAGES.already(to)
          : /** @type {Record<string, string[]>} */ (TRANSITIONS)[from].includes(to)
            ? 'ok'
            : ADMIN_ORDER_MESSAGES.cannotChange(from, to),
    }))
  )
);

/** Nút bước tiếp theo theo trạng thái hiện tại (plan §6.3). */
export const NEXT_ACTION = Object.freeze({
  PLACED: { label: 'Confirm Order', to: 'CONFIRMED', toast: 'Order confirmed' },
  CONFIRMED: { label: 'Mark as Shipped', to: 'SHIPPING', toast: 'Order marked as shipped' },
  SHIPPING: { label: 'Mark as Delivered', to: 'DELIVERED', toast: 'Order marked as delivered' },
});

export const CANCEL_ACTION = Object.freeze({
  label: 'Cancel Order',
  to: 'CANCELLED',
  toast: 'Order cancelled',
});

/** Nhãn từng mốc của Timeline (plan §6.3). */
export const TIMELINE_LABEL = Object.freeze({
  placed: 'Order placed',
  confirmed: 'Confirmed',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelledByCustomer: 'Cancelled by customer',
  cancelledByStore: 'Cancelled by store',
});

/** Chuỗi cố định của trang quản trị đơn (plan §6). */
export const ADMIN_ORDER_TEXT = Object.freeze({
  listTitle: 'Orders | Nike Admin',
  description: 'Review, confirm and ship customer orders.',
  searchPlaceholder: 'Search by order code, name, phone or email...',
  noMatch: 'No orders match your filters.',
  noOrders: 'No orders yet.',
  readonly: 'You can view this order but not change its status.',
  cancelDescription:
    "Items will go back to stock and the customer will see this order as cancelled. This can't be undone.",
  notFoundTitle: 'Order not found',
  notFoundText: "This order doesn't exist or was removed.",
  noPermission: "You don't have permission to view this page.",
  payment: 'Cash on Delivery',
});

/** Tên tab trạng thái (plan §6.2), theo thứ tự hiển thị. */
export const STATUS_TABS = Object.freeze([
  'All',
  'Awaiting Payment',
  'Order Placed',
  'Confirmed',
  'Shipped',
  'Delivered',
  'Cancelled',
]);

/**
 * "dd/MM/yyyy HH:mm" từ chuỗi thời gian server "2026-12-12T10:15:00" (lấy nguyên văn, không đổi múi giờ).
 * @param {string} iso
 */
export function formatAdminDate(iso) {
  const [date, time] = iso.split('T');
  const [y, m, d] = date.split('-');
  return `${d}/${m}/${y} ${time.slice(0, 5)}`;
}

/** "1 order" / "<n> orders". @param {number} n */
export const ordersText = (n) => `${n} ${n === 1 ? 'order' : 'orders'}`;

/**
 * Mock `GET /shop-order/status-count` cho ảnh chuẩn `admin-orders.png` (visual TC-44): nhãn tab cố định; đủ 7 khoá,
 * `PENDING_PAYMENT` đứng ngay sau `ALL` (plan thanh-toan-payos §5.5).
 */
export const ADMIN_ORDER_COUNT = Object.freeze({
  ALL: 13,
  PENDING_PAYMENT: 1,
  PLACED: 4,
  CONFIRMED: 3,
  SHIPPING: 2,
  DELIVERED: 2,
  CANCELLED: 1,
});

/**
 * Mock 3 dòng `GET /shop-order/list` cho visual TC-44 (thân bảng bị che, chỉ cần số dòng và dạng dữ liệu đúng).
 * @type {ReadonlyArray<Record<string, unknown>>}
 */
export const ADMIN_ORDER_ROWS = Object.freeze(
  /** @type {const} */ (['PLACED', 'CONFIRMED', 'DELIVERED']).map((status, i) => ({
    id: 900 + i,
    code: `DH26121300${i + 1}`,
    userId: 5,
    receiverName: 'QA Visual',
    phone: '0900000000',
    address: '1 Test Street',
    note: null,
    itemCount: i + 1,
    subtotal: 2_929_000 * (i + 1),
    shippingFee: 0,
    total: 2_929_000 * (i + 1),
    paymentMethod: 'COD',
    status,
    createdTime: '2026-12-13T08:00:00Z',
    updatedTime: '2026-12-13T08:00:00Z',
    cancelledTime: null,
    confirmedTime: null,
    shippedTime: null,
    deliveredTime: null,
    cancelledBy: null,
    payosOrderCode: null,
    paymentUrl: null,
    paymentExpiresAt: null,
    paidTime: null,
    paymentRef: null,
    customerName: 'QA Visual',
    customerEmail: 'qa.visual@nike.local',
    items: null,
  }))
);
