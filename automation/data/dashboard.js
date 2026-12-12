import { expect } from '@playwright/test';

import { LOW_STOCK_MAX, publishedProducts, stockOf } from './seed-products.js';

/**
 * Dữ liệu + kết quả mong đợi của lát `dashboard-giay` (plan/dashboard-giay.md §3, §5, §6, §9).
 */

/** Hai kỳ hợp lệ của `GET /dashboard/summary` (plan §5.1). */
export const DASHBOARD_PERIODS = Object.freeze([7, 30]);

/** Số dòng tối đa của `topProducts` và `lowStock.products` (plan §5.1). */
export const DASHBOARD_LIST_LIMIT = 5;

/**
 * Size dành riêng cho lát này. Mọi size đều tồn 20 trong `products.json`, grep `tests/`, `data/` không spec `@stock`
 * nào khác đặt / đếm tồn các size này (Nike Vomero 18 1501 → 1504; 1506 → 1509 là của `flows.js`).
 * Pha `@reset` chạy một mình (một worker, tự reset đầu mỗi test) nên dùng size nào cũng được.
 */
export const DASHBOARD_SIZES = Object.freeze({
  /** UI TC-16 (`@stock`): một size mỗi làn (`laneOf`). */
  uiLanes: [1501, 1502, 1503, 1504],
  /** API TC-06: Nike Revolution 8 EU 38.5, 1.909.000 ₫ (dưới 5.000.000 ₫ → phí giao 30.000 ₫). */
  revenue: 1301,
  /** API TC-07: Nike Revolution 8 EU 39. */
  boundary: 1302,
  /**
   * API TC-08: A Air Force 1 '07 (2.929.000, hai size), B Nike Marina (769.000), C Dunk Low Retro (3.519.000 > B),
   * D Nike Offcourt, E Pegasus 42 (3.829.000 > F), F Victori One (889.000; `fUndelivered` = đơn 9 đôi không giao).
   */
  ranking: {
    a: [101, 102],
    b: 301,
    c: 202,
    d: 601,
    e: 1601,
    f: 1002,
    fUndelivered: 1003,
  },
  /** API TC-09: 4 size đang 20 của Nike Air Force 1 '07 (id 1) → 0, 1, 3, 4; size của sản phẩm ẩn (id 31). */
  threshold: [101, 102, 103, 104],
  hidden: 3101,
});

/** Message lỗi §5.3 (nguyên văn). */
export const DASHBOARD_MESSAGES = Object.freeze({
  signIn: 'Please sign in',
  invalidToken: 'Invalid or tampered token',
  denyView: "You don't have permission to perform this action. Path: /dashboard/, Action: VIEW",
  denyTestSupport:
    "You don't have permission to perform this action. Path: /test-support/, Action: UPDATE",
  invalidPeriod: 'Invalid period.',
  invalidDays: 'Invalid parameter: days',
  methodNotAllowed: 'HTTP method not supported',
  orderNotFound: 'Order not found.',
  invalidRequest: 'Invalid request',
  malformed: 'Malformed request body',
});

/** Chuỗi giao diện §6 (nguyên văn). */
export const DASHBOARD_TEXT = Object.freeze({
  title: 'Dashboard | Nike Admin',
  subtitle: "Here's how your store is doing.",
  welcome: 'Pick a feature from the sidebar to get started.',
  periodGroup: 'Period',
  last7: 'Last 7 days',
  last30: 'Last 30 days',
  rightNow: 'Right now',
  revenue: 'Revenue',
  orders: 'Orders',
  toConfirm: 'To confirm',
  restock: 'Sizes to restock',
  viewOrders: 'View orders',
  waiting: 'Waiting for confirmation',
  chartTitle: 'Revenue by day',
  chartEmpty: 'No revenue in this period yet.',
  chartEmptyHint: 'Revenue is counted once an order is delivered.',
  topTitle: 'Top products',
  topDescription: 'Best sellers by pairs delivered',
  topEmpty: 'No products sold in this period yet.',
  lowTitle: 'Low stock',
  lowDescription: 'Products with sizes sold out or down to 3 pairs or fewer',
  lowEmpty: 'All sizes are well stocked.',
  loadError: "Couldn't load the dashboard",
  tryAgain: 'Try Again',
  /** "1 order delivered" / "<n> orders delivered". @param {number} n */
  delivered: (n) => `${formatCount(n)} ${n === 1 ? 'order' : 'orders'} delivered`,
  /** "<n> cancelled". @param {number} n */
  cancelled: (n) => `${formatCount(n)} cancelled`,
  /** "<a> sold out · <b> low". @param {number} a @param {number} b */
  restockNote: (a, b) => `${formatCount(a)} sold out · ${formatCount(b)} low`,
  /** Nhãn phạm vi của thẻ theo kỳ. @param {number} days */
  scope: (days) => (days === 30 ? 'Last 30 days' : 'Last 7 days'),
});

/** testid 4 thẻ số (plan §6.2). */
export const STAT = Object.freeze({
  revenue: 'dashboard-revenue',
  orders: 'dashboard-orders',
  pending: 'dashboard-pending',
  restock: 'dashboard-restock',
});

/** Số đếm có dấu chấm ngăn nghìn như tiền: 1234 → "1.234". @param {number} n */
export const formatCount = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-12-06" → "Dec 6" (nhãn trục X). @param {string} date */
export function shortDay(date) {
  const [, m, d] = date.split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}`;
}

/** "2026-12-06" → "Dec 6, 2026" (tooltip, dòng mô tả biểu đồ). @param {string} date */
export function longDay(date) {
  const [y] = date.split('-');
  return `${shortDay(date)}, ${y}`;
}

/** Dòng mô tả của thẻ "Revenue by day": "Dec 6, 2026 – Dec 12, 2026". @param {{ from: string, to: string }} s */
export const chartRange = (s) => `${longDay(s.from)} – ${longDay(s.to)}`;

/**
 * Cộng `n` ngày vào ngày `yyyy-MM-dd` (lịch thuần, không múi giờ).
 * @param {string} date
 * @param {number} n
 */
export function addDays(date, n) {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}

/**
 * `daily` đủ `days` ngày từ `from`, ngày có trong `entries` lấy số đó, còn lại 0.
 * @param {string} from
 * @param {number} days
 * @param {Record<string, [number, number]>} entries ngày → [revenue, deliveredOrders]
 */
function dailyOf(from, days, entries) {
  return Array.from({ length: days }, (_, i) => {
    const date = addDays(from, i);
    const [revenue, deliveredOrders] = entries[date] ?? [0, 0];
    return { date, revenue, deliveredOrders };
  });
}

const MINIO = 'http://localhost:9020/nike-public/products';
/** URL ảnh số 1 thật của sản phẩm mẫu (MinIO local). @param {string} slug */
const img = (slug) => `${MINIO}/${slug}/1.webp`;

const LOW_STOCK_SAMPLE = Object.freeze({
  soldOutSizes: 58,
  lowSizes: 3,
  products: [
    {
      productId: 9,
      name: 'Nike P-6000',
      imageUrl: img('nike-p-6000'),
      soldOutSizes: 11,
      lowSizes: 0,
      totalStock: 0,
    },
    {
      productId: 18,
      name: 'Nike Vaporfly 4',
      imageUrl: img('nike-vaporfly-4'),
      soldOutSizes: 10,
      lowSizes: 1,
      totalStock: 3,
    },
  ],
});

/** Response mẫu kỳ 7 ngày — đúng ví dụ §5.1 (hôm nay 12/12/2026). */
export const DASHBOARD_7 = Object.freeze({
  days: 7,
  from: '2026-12-06',
  to: '2026-12-12',
  revenue: 11_939_000,
  deliveredOrders: 2,
  placedOrders: 5,
  cancelledOrders: 1,
  pendingOrders: 1,
  daily: dailyOf('2026-12-06', 7, {
    '2026-12-11': [10_000_000, 1],
    '2026-12-12': [1_939_000, 1],
  }),
  topProducts: [
    {
      productId: 17,
      name: 'Nike Zoom Fly 6',
      imageUrl: img('nike-zoom-fly-6'),
      quantity: 2,
      revenue: 10_000_000,
    },
    {
      productId: 13,
      name: 'Nike Revolution 8',
      imageUrl: img('nike-revolution-8'),
      quantity: 1,
      revenue: 1_909_000,
    },
  ],
  lowStock: LOW_STOCK_SAMPLE,
});

/** Response mẫu kỳ 30 ngày (13/11 → 12/12/2026): thêm một đơn giao ngày 20/11, số đơn khác kỳ 7 ngày. */
export const DASHBOARD_30 = Object.freeze({
  days: 30,
  from: '2026-11-13',
  to: '2026-12-12',
  revenue: 17_218_000,
  deliveredOrders: 3,
  placedOrders: 9,
  cancelledOrders: 2,
  pendingOrders: 1,
  daily: dailyOf('2026-11-13', 30, {
    '2026-11-20': [5_279_000, 1],
    '2026-12-11': [10_000_000, 1],
    '2026-12-12': [1_939_000, 1],
  }),
  topProducts: [
    ...DASHBOARD_7.topProducts,
    {
      productId: 5,
      name: 'Nike Air Max 95 Big Bubble Premium',
      imageUrl: img('nike-air-max-95-big-bubble-premium'),
      quantity: 1,
      revenue: 5_279_000,
    },
  ],
  lowStock: LOW_STOCK_SAMPLE,
});

/** Response mẫu kỳ chưa có đơn, mọi size đủ hàng (A1 + A2). */
export const DASHBOARD_EMPTY = Object.freeze({
  days: 7,
  from: '2026-12-06',
  to: '2026-12-12',
  revenue: 0,
  deliveredOrders: 0,
  placedOrders: 0,
  cancelledOrders: 0,
  pendingOrders: 0,
  daily: dailyOf('2026-12-06', 7, {}),
  topProducts: [],
  lowStock: { soldOutSizes: 0, lowSizes: 0, products: [] },
});

/** Body `{ code, message, result }` cho `route.fulfill`. @param {unknown} result */
export const okBody = (result) => ({ code: 200, message: 'Success', result });

/**
 * `lowStock` mong đợi tính từ `products.json` (chỉ `PUBLISHED`) + tồn vừa đặt (plan §5.1): đếm size hết
 * (`stock = 0`) / sắp hết (`1 ≤ stock ≤ 3`); `products` là 5 sản phẩm có ít nhất một size như vậy, xếp theo
 * (hết + sắp hết) giảm dần, `totalStock` tăng dần, `productId` tăng dần. `imageUrl` so theo đuôi.
 * Size id của dữ liệu mẫu = productId × 100 + thứ tự (1-based) trong lưới size.
 * @param {Record<number, number>} [overrides] size id → tồn mới
 */
export function expectedLowStock(overrides = {}) {
  let soldOutSizes = 0;
  let lowSizes = 0;
  const rows = [];
  for (const p of publishedProducts()) {
    const stocks = stockOf(p).map((s, i) => overrides[p.id * 100 + i + 1] ?? s.stock);
    const soldOut = stocks.filter((n) => n === 0).length;
    const low = stocks.filter((n) => n >= 1 && n <= LOW_STOCK_MAX).length;
    soldOutSizes += soldOut;
    lowSizes += low;
    if (soldOut + low > 0) {
      rows.push({
        productId: p.id,
        name: p.name,
        imageUrl: expectImageOf(p.slug),
        soldOutSizes: soldOut,
        lowSizes: low,
        totalStock: stocks.reduce((sum, n) => sum + n, 0),
      });
    }
  }
  rows.sort(
    (a, b) =>
      b.soldOutSizes + b.lowSizes - (a.soldOutSizes + a.lowSizes) ||
      a.totalStock - b.totalStock ||
      a.productId - b.productId
  );
  return { soldOutSizes, lowSizes, products: rows.slice(0, DASHBOARD_LIST_LIMIT) };
}

/**
 * Matcher bất đối xứng cho URL ảnh số 1 của sản phẩm (đuôi `/products/<slug>/1.webp`).
 * @param {string} slug
 */
export const expectImageOf = (slug) =>
  expect.stringMatching(
    new RegExp(`/products/${slug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/1\\.webp$`)
  );

/** Các khoá của `DashboardSummary` (§5.1). */
export const SUMMARY_KEYS = Object.freeze(
  [
    'days',
    'from',
    'to',
    'revenue',
    'deliveredOrders',
    'placedOrders',
    'cancelledOrders',
    'pendingOrders',
    'daily',
    'topProducts',
    'lowStock',
  ].sort()
);
