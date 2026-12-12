import { createApi } from '../../api/index.js';
import { seedRoleNames } from '../../data/accounts.js';
import {
  DASHBOARD_LIST_LIMIT,
  DASHBOARD_MESSAGES as M,
  DASHBOARD_SIZES as S,
  SUMMARY_KEYS,
  addDays,
  expectImageOf,
  expectedLowStock,
} from '../../data/dashboard.js';
import { orderBody } from '../../data/orders.js';
import { seedSizeOf } from '../../data/seed-products.js';
import { expect, test } from '../../fixtures/index.js';
import { newCustomer } from '../../utils/accounts.js';

/**
 * Lát `dashboard-giay` (plan/dashboard-giay.md §5, §9 TC-01 → TC-10): `GET /dashboard/summary?days=7|30`
 * (resource `DASHBOARD` VIEW) và `POST /test-support/order-time` (lùi ngày đặt / ngày giao của đơn).
 * - Pha thường: TC-01 → TC-04 (hình dạng + bất biến, quyền, tham số sai — không tạo đơn). Số liệu là toàn cục,
 *   test khác tạo / giao đơn song song nên chỉ kiểm bất biến trong một response.
 * - Pha `@reset` (một worker, chạy riêng): TC-05 → TC-10 khẳng định từng con số; mỗi test tự `testSupport.reset()`
 *   ở đầu (0 đơn, tồn kho như `products.json`). T = `to` của response (ngày theo server).
 */

const INVALID_TOKEN = 'abc.def.ghi';
const UNKNOWN_CODE = 'DH0000000000';
const BAD_PERIODS = [0, -7, 8, 31, 365];

/** @typedef {import('../../api/index.js').Api} Api */
/** @typedef {{ sizeId: number, quantity: number }} CartItem */
/** @typedef {Record<string, any>} Order */
/** @typedef {Record<string, any>} Summary */

/**
 * Khách mới + API client mang token của khách đó.
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {Api} anonymous
 * @param {import('@playwright/test').TestInfo} testInfo
 */
async function customerApi(request, anonymous, testInfo) {
  const customer = await newCustomer(anonymous, testInfo, { prefix: 'dashboard' });
  return createApi(request, customer.token);
}

/** Đặt đơn COD, khẳng định 200, trả đơn. @param {Api} api @param {CartItem[]} items */
async function placeOk(api, items) {
  return /** @type {Order} */ (api.client.expectOk(await api.order.create(orderBody(items))));
}

/** Giao đơn: CONFIRMED → SHIPPING → DELIVERED, trả đơn sau cùng. @param {Api} admin @param {Order} order */
async function deliver(admin, order) {
  await admin.orderAdmin.changeStatusOk(order.id, 'CONFIRMED');
  await admin.orderAdmin.changeStatusOk(order.id, 'SHIPPING');
  return /** @type {Order} */ (await admin.orderAdmin.changeStatusOk(order.id, 'DELIVERED'));
}

/** Giá đang bán của size. @param {number} sizeId */
function priceOf(sizeId) {
  const found = seedSizeOf(sizeId);
  if (!found) throw new Error(`size ${sizeId} không có trong products.json`);
  return found.product.salePrice ?? found.product.price;
}

/** "2026-12-06T00:00" / "2026-12-06T00:00:00.000" → "2026-12-06T00:00:00". @param {string} s */
const ts = (s) => (s.length === 16 ? `${s}:00` : s.slice(0, 19));

/** Σ field của mảng. @param {Record<string, number>[]} rows @param {string} field */
const sum = (rows, field) => rows.reduce((total, r) => total + r[field], 0);

/**
 * Bất biến của một response (plan §5.1): đủ khoá, `daily` liên tục từ `from` đến `to`, tổng = Σ ngày, thứ tự hai bảng.
 * @param {Summary} s
 * @param {number} days
 */
function expectInvariants(s, days) {
  expect(Object.keys(s).sort()).toEqual(SUMMARY_KEYS);
  expect(s.days).toBe(days);
  expect(s.to).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(s.from).toBe(addDays(s.to, -(days - 1)));
  expect(s.daily.map((/** @type {{ date: string }} */ d) => d.date)).toEqual(
    Array.from({ length: days }, (_, i) => addDays(s.from, i))
  );
  for (const d of s.daily) {
    expect(Object.keys(d).sort()).toEqual(['date', 'deliveredOrders', 'revenue']);
    expect(d.revenue).toBeGreaterThanOrEqual(0);
    expect(d.deliveredOrders).toBeGreaterThanOrEqual(0);
  }
  expect(s.revenue).toBe(sum(s.daily, 'revenue'));
  expect(s.deliveredOrders).toBe(sum(s.daily, 'deliveredOrders'));
  expect(s.cancelledOrders).toBeLessThanOrEqual(s.placedOrders);
  expect(s.pendingOrders).toBeGreaterThanOrEqual(0);

  expect(s.topProducts.length).toBeLessThanOrEqual(DASHBOARD_LIST_LIMIT);
  for (const p of s.topProducts) {
    expect(Object.keys(p).sort()).toEqual(['imageUrl', 'name', 'productId', 'quantity', 'revenue']);
  }
  for (let i = 1; i < s.topProducts.length; i++) {
    const [a, b] = [s.topProducts[i - 1], s.topProducts[i]];
    const inOrder =
      a.quantity > b.quantity ||
      (a.quantity === b.quantity &&
        (a.revenue > b.revenue || (a.revenue === b.revenue && a.productId < b.productId)));
    expect(inOrder, `topProducts[${i - 1}] trước [${i}]`).toBe(true);
  }

  const low = s.lowStock;
  expect(Object.keys(low).sort()).toEqual(['lowSizes', 'products', 'soldOutSizes']);
  expect(low.products.length).toBeLessThanOrEqual(DASHBOARD_LIST_LIMIT);
  for (const p of low.products) {
    expect(Object.keys(p).sort()).toEqual([
      'imageUrl',
      'lowSizes',
      'name',
      'productId',
      'soldOutSizes',
      'totalStock',
    ]);
    expect(p.soldOutSizes + p.lowSizes).toBeGreaterThan(0);
  }
  for (let i = 1; i < low.products.length; i++) {
    const [a, b] = [low.products[i - 1], low.products[i]];
    const [na, nb] = [a.soldOutSizes + a.lowSizes, b.soldOutSizes + b.lowSizes];
    const inOrder =
      na > nb ||
      (na === nb &&
        (a.totalStock < b.totalStock ||
          (a.totalStock === b.totalStock && a.productId < b.productId)));
    expect(inOrder, `lowStock.products[${i - 1}] trước [${i}]`).toBe(true);
  }
}

test.describe('Dashboard — API', () => {
  test('TC-01 hình dạng + bất biến của response', { tag: '@smoke' }, async ({ apiAs }) => {
    const admin = await apiAs('admin');
    for (const [query, days] of /** @type {const} */ ([
      [{}, 7],
      [{ days: 7 }, 7],
      [{ days: '' }, 7],
      [{ days: 30 }, 30],
    ])) {
      await test.step(`summary(${JSON.stringify(query)}) → ${days} ngày`, async () => {
        expectInvariants(await admin.dashboard.summaryOk(query), days);
      });
    }
  });

  test(
    'TC-02 quyền summary: noaccess / khách / chưa đăng nhập',
    { tag: '@regression' },
    async ({ request, api: anonymous, apiAs }) => {
      for (const role of /** @type {const} */ (['noaccess', 'khach1'])) {
        const api = await apiAs(role);

        await test.step(`${role}: 403 VIEW, kể cả khi days sai`, async () => {
          await api.client.expectError(await api.dashboard.summary(), 403, M.denyView);
          await api.client.expectError(await api.dashboard.summary({ days: 8 }), 403, M.denyView);
        });
      }

      await test.step('không token: 401 "Please sign in"; token sai: 401', async () => {
        await anonymous.client.expectError(await anonymous.dashboard.summary(), 401, M.signIn);
        const bad = createApi(request, INVALID_TOKEN);
        await bad.client.expectError(await bad.dashboard.summary(), 401, M.invalidToken);
      });
    }
  );

  test('TC-03 days sai, sai method', { tag: '@regression' }, async ({ apiAs }) => {
    const admin = await apiAs('admin');
    for (const days of BAD_PERIODS) {
      await test.step(`days=${days} → 400 "${M.invalidPeriod}"`, async () => {
        await admin.client.expectError(
          await admin.dashboard.summary({ days }),
          400,
          M.invalidPeriod
        );
      });
    }
    await admin.client.expectError(
      await admin.dashboard.summary({ days: 'abc' }),
      400,
      M.invalidDays
    );
    await admin.client.expectError(
      await admin.dashboard.summaryWithPost(),
      405,
      M.methodNotAllowed
    );
  });

  test(
    'TC-04 test-support/order-time: quyền + lỗi; dòng resource DASHBOARD',
    { tag: '@regression' },
    async ({ api: anonymous, apiAs }) => {
      const admin = await apiAs('admin');
      const body = { code: UNKNOWN_CODE, createdTime: '2026-12-05T23:59:59' };

      await test.step('không token 401; noaccess / khách 403 UPDATE', async () => {
        await anonymous.client.expectError(
          await anonymous.testSupport.setOrderTime(body),
          401,
          M.signIn
        );
        for (const role of /** @type {const} */ (['noaccess', 'khach1'])) {
          const api = await apiAs(role);
          await api.client.expectError(
            await api.testSupport.setOrderTime(body),
            403,
            M.denyTestSupport
          );
        }
      });

      await test.step('admin: mã không có / thiếu mã → 404; thời gian sai định dạng → 400', async () => {
        await admin.client.expectError(
          await admin.testSupport.setOrderTime(body),
          404,
          M.orderNotFound
        );
        await admin.client.expectError(
          await admin.testSupport.setOrderTime({}),
          404,
          M.orderNotFound
        );
        await admin.client.expectError(
          await admin.testSupport.setOrderTime({ code: UNKNOWN_CODE, createdTime: 'hôm qua' }),
          400,
          M.malformed
        );
      });

      await test.step('resource DASHBOARD (V5): uri, actions, cùng module với PRODUCT', async () => {
        const resources = await admin.client.expectOk(await admin.resource.list());
        const byCode = (/** @type {string} */ code) =>
          resources.items.find((/** @type {{ code: string }} */ r) => r.code === code);
        const dashboard = byCode('DASHBOARD');
        expect(dashboard, 'resource DASHBOARD').toMatchObject({
          name: 'Dashboard',
          description: 'Store overview: revenue, orders, best sellers, low stock',
          uri: '/dashboard/',
        });
        expect(JSON.parse(dashboard.actions)).toEqual(['VIEW']);
        expect(dashboard.moduleId).toBe(byCode('PRODUCT').moduleId);
      });
    }
  );
});

// Số liệu toàn cục → khẳng định chính xác ở pha `@reset` (một worker, không test nào chạy song song).
test.describe('dashboard-giay số liệu @reset', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeEach(async ({ apiAs }) => {
    const admin = await apiAs('admin');
    await admin.client.expectOk(await admin.testSupport.reset());
  });

  test('TC-05 cửa hàng chưa có đơn', { tag: '@regression' }, async ({ apiAs }) => {
    const admin = await apiAs('admin');
    for (const days of [7, 30]) {
      await test.step(`${days} ngày: mọi số 0, lowStock như products.json`, async () => {
        const s = await admin.dashboard.summaryOk({ days });
        expectInvariants(s, days);
        expect(s).toMatchObject({
          revenue: 0,
          deliveredOrders: 0,
          placedOrders: 0,
          cancelledOrders: 0,
          pendingOrders: 0,
          topProducts: [],
        });
        for (const d of s.daily) expect(d).toMatchObject({ revenue: 0, deliveredOrders: 0 });
        const expected = expectedLowStock();
        expect(s.lowStock).toEqual(expected);
        expect(expected).toMatchObject({ soldOutSizes: 58, lowSizes: 3 });
        expect(s.lowStock.products.slice(0, 2)).toMatchObject([
          { name: 'Nike P-6000', soldOutSizes: 11, lowSizes: 0, totalStock: 0 },
          { name: 'Nike Vaporfly 4', soldOutSizes: 10, lowSizes: 1, totalStock: 3 },
        ]);
      });
    }
  });

  test(
    'TC-06 chỉ đơn đã giao mới là doanh thu',
    { tag: '@smoke' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      const customer = await customerApi(request, anonymous, testInfo);
      const line = [{ sizeId: S.revenue, quantity: 1 }];
      const orders = [];
      for (let i = 0; i < 6; i++) orders.push(await placeOk(customer, line));
      const [placed, confirmed, shipping, delivered, cancelled, forced] = orders;
      expect(placed.status).toBe('PLACED');

      await admin.orderAdmin.changeStatusOk(confirmed.id, 'CONFIRMED');
      await admin.orderAdmin.changeStatusOk(shipping.id, 'CONFIRMED');
      await admin.orderAdmin.changeStatusOk(shipping.id, 'SHIPPING');
      await deliver(admin, delivered);
      await admin.orderAdmin.changeStatusOk(cancelled.id, 'CANCELLED');
      // Đặt DELIVERED bằng test-support: không có delivered_time → không tính (E4).
      await admin.testSupport.setOrderStatusOk(forced.code, 'DELIVERED');

      const s = await admin.dashboard.summaryOk();
      expectInvariants(s, 7);
      expect(delivered.total).toBe(priceOf(S.revenue) + 30_000);
      expect(s).toMatchObject({
        revenue: delivered.total,
        deliveredOrders: 1,
        placedOrders: 6,
        cancelledOrders: 1,
        pendingOrders: 1,
      });
      expect(s.daily.at(-1)).toEqual({ date: s.to, revenue: delivered.total, deliveredOrders: 1 });
      const product = /** @type {NonNullable<ReturnType<typeof seedSizeOf>>} */ (
        seedSizeOf(S.revenue)
      ).product;
      expect(s.topProducts).toEqual([
        {
          productId: product.id,
          name: product.name,
          imageUrl: expectImageOf(product.slug),
          quantity: 1,
          revenue: delivered.subtotal,
        },
      ]);
    }
  );

  test(
    'TC-07 biên ngày của kỳ 7 / 30',
    { tag: '@regression' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      const customer = await customerApi(request, anonymous, testInfo);
      const orders = [];
      for (let i = 0; i < 5; i++) {
        const order = await placeOk(customer, [{ sizeId: S.boundary, quantity: 1 }]);
        await deliver(admin, order);
        orders.push(order);
      }
      const T = (await admin.dashboard.summaryOk()).to;
      const deliveredAt = [
        `${T}T23:59:59`,
        `${addDays(T, -6)}T00:00:00`,
        `${addDays(T, -7)}T23:59:59`,
        `${addDays(T, -29)}T00:00:00`,
        `${addDays(T, -30)}T23:59:59`,
      ];

      await test.step('order-time đặt deliveredTime, không đổi trạng thái / mã / ngày đặt', async () => {
        for (const [i, order] of orders.entries()) {
          const after = await admin.testSupport.setOrderTimeOk({
            code: order.code,
            deliveredTime: deliveredAt[i],
          });
          expect(after).toMatchObject({ id: order.id, code: order.code, status: 'DELIVERED' });
          expect(ts(after.deliveredTime)).toBe(deliveredAt[i]);
          expect(ts(after.createdTime)).toBe(ts(order.createdTime));
          expect(after.items).toHaveLength(1);
        }
      });

      const total = (/** @type {number[]} */ idx) => idx.reduce((t, i) => t + orders[i].total, 0);

      await test.step('7 ngày: đơn 1, 2 → daily[6], daily[0]', async () => {
        const s = await admin.dashboard.summaryOk({ days: 7 });
        expectInvariants(s, 7);
        expect(s.to).toBe(T);
        expect(s).toMatchObject({ deliveredOrders: 2, revenue: total([0, 1]), placedOrders: 5 });
        expect(s.daily[0]).toMatchObject({ deliveredOrders: 1, revenue: orders[1].total });
        expect(s.daily[6]).toMatchObject({ deliveredOrders: 1, revenue: orders[0].total });
      });

      await test.step('30 ngày: đơn 1 → 4 → daily[29], [23], [22], [0]', async () => {
        const s = await admin.dashboard.summaryOk({ days: 30 });
        expectInvariants(s, 30);
        expect(s).toMatchObject({
          deliveredOrders: 4,
          revenue: total([0, 1, 2, 3]),
          placedOrders: 5,
        });
        const days = s.daily.flatMap((/** @type {{ deliveredOrders: number }} */ d, i) =>
          d.deliveredOrders ? [i] : []
        );
        expect(days).toEqual([0, 22, 23, 29]);
        expect(s.daily[0].revenue).toBe(orders[3].total);
        expect(s.daily[22].revenue).toBe(orders[2].total);
        expect(s.daily[23].revenue).toBe(orders[1].total);
        expect(s.daily[29].revenue).toBe(orders[0].total);
      });

      await test.step('createdTime đơn 4 = T−6 00:00, đơn 5 = T−7 23:59:59 → 7 ngày còn 4, 30 ngày 5', async () => {
        await admin.testSupport.setOrderTimeOk({
          code: orders[3].code,
          createdTime: `${addDays(T, -6)}T00:00:00`,
        });
        const after = await admin.testSupport.setOrderTimeOk({
          code: orders[4].code,
          createdTime: `${addDays(T, -7)}T23:59:59`,
        });
        expect(ts(after.deliveredTime)).toBe(deliveredAt[4]);
        expect((await admin.dashboard.summaryOk({ days: 7 })).placedOrders).toBe(4);
        expect((await admin.dashboard.summaryOk({ days: 30 })).placedOrders).toBe(5);
      });

      await test.step('không gửi thời gian nào → 400 "Invalid request"', async () => {
        await admin.client.expectError(
          await admin.testSupport.setOrderTime({ code: orders[0].code }),
          400,
          M.invalidRequest
        );
      });
    }
  );

  test(
    'TC-08 xếp hạng sản phẩm bán chạy',
    { tag: '@regression' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      const customer = await customerApi(request, anonymous, testInfo);
      const R = S.ranking;
      const plan = [
        [
          { sizeId: R.a[0], quantity: 2 },
          { sizeId: R.a[1], quantity: 3 },
        ],
        [{ sizeId: R.b, quantity: 3 }],
        [{ sizeId: R.c, quantity: 3 }],
        [{ sizeId: R.d, quantity: 2 }],
        [{ sizeId: R.e, quantity: 1 }],
        [{ sizeId: R.f, quantity: 1 }],
      ];
      expect(priceOf(R.c)).toBeGreaterThan(priceOf(R.b));
      expect(priceOf(R.e)).toBeGreaterThan(priceOf(R.f));

      /** Đơn lúc đặt (có `items`), đã giao xong. @type {Order[]} */
      const delivered = [];
      for (const items of plan) {
        const order = await placeOk(customer, items);
        await deliver(admin, order);
        delivered.push(order);
      }
      await placeOk(customer, [{ sizeId: R.fUndelivered, quantity: 9 }]);

      const s = await admin.dashboard.summaryOk();
      expectInvariants(s, 7);
      /** Dòng mong đợi của sản phẩm theo các đơn đã giao. @param {number} index */
      const row = (index) => {
        const order = delivered[index];
        const product = /** @type {NonNullable<ReturnType<typeof seedSizeOf>>} */ (
          seedSizeOf(plan[index][0].sizeId)
        ).product;
        return {
          productId: product.id,
          name: product.name,
          imageUrl: expectImageOf(product.slug),
          quantity: order.items.reduce(
            (/** @type {number} */ t, /** @type {Order} */ l) => t + l.quantity,
            0
          ),
          revenue: order.items.reduce(
            (/** @type {number} */ t, /** @type {Order} */ l) => t + l.lineTotal,
            0
          ),
        };
      };
      // A, C, B, D, E — F (1 đôi đã giao, rẻ hơn E; đơn 9 đôi chưa giao) không có mặt.
      expect(s.topProducts).toEqual([row(0), row(2), row(1), row(3), row(4)]);
      expect(s.topProducts.map((/** @type {{ quantity: number }} */ p) => p.quantity)).toEqual([
        5, 3, 3, 2, 1,
      ]);
    }
  );

  test(
    'TC-09 ngưỡng tồn kho thấp 0 / 1 / 3 / 4, sản phẩm ẩn',
    { tag: '@regression' },
    async ({ apiAs }) => {
      const admin = await apiAs('admin');
      const before = (await admin.dashboard.summaryOk()).lowStock;
      expect(before).toEqual(expectedLowStock());

      /** @type {Record<number, number>} */
      const overrides = {};
      for (const [i, stock] of [0, 1, 3, 4].entries()) {
        overrides[S.threshold[i]] = stock;
        await admin.testSupport.setStockOk(S.threshold[i], stock);
      }
      overrides[S.hidden] = 0;
      await admin.testSupport.setStockOk(S.hidden, 0);

      const after = (await admin.dashboard.summaryOk()).lowStock;
      expect(after.soldOutSizes).toBe(before.soldOutSizes + 1);
      expect(after.lowSizes).toBe(before.lowSizes + 2);
      expect(after.products[2]).toMatchObject({
        productId: 1,
        name: "Nike Air Force 1 '07",
        soldOutSizes: 2,
        lowSizes: 2,
      });
      expect(
        after.products.slice(0, 2).map((/** @type {{ productId: number }} */ p) => p.productId)
      ).toEqual([9, 18]);
      expect(after).toEqual(expectedLowStock(overrides));
    }
  );

  test('TC-10 chức vụ được cấp VIEW', { tag: '@regression' }, async ({ apiAs }) => {
    const admin = await apiAs('admin');
    const noaccess = await apiAs('noaccess');
    const role = await admin.role.findByName(seedRoleNames.noaccess);
    expect(role, 'chức vụ No Access').toBeTruthy();
    const resources = await admin.client.expectOk(await admin.resource.list());
    const resource = resources.items.find(
      (/** @type {{ code: string }} */ r) => r.code === 'DASHBOARD'
    );
    expect(resource, 'resource DASHBOARD (V5)').toBeTruthy();
    const grant = (/** @type {string[]} */ actions) =>
      admin.permission.updateOk([{ roleId: role.id, resourceId: resource.id, actions }]);

    await grant(['VIEW']);
    try {
      const s = await noaccess.dashboard.summaryOk();
      expect(s.days).toBe(7);
    } finally {
      await grant([]);
    }
    await noaccess.client.expectError(await noaccess.dashboard.summary(), 403, M.denyView);
  });
});
