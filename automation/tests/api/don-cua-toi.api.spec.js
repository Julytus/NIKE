import { createApi } from '../../api/index.js';
import {
  MY_ORDER_MESSAGES as MY,
  MY_ORDER_SIZES as S,
  ORDER_MESSAGES as M,
  orderBody,
  soldOutMessage,
} from '../../data/orders.js';
import { seedSizeOf } from '../../data/seed-products.js';
import { expect, test } from '../../fixtures/index.js';
import { newCustomer } from '../../utils/accounts.js';

/**
 * Lát `don-cua-toi` (plan/don-cua-toi.md §5, §9 TC-01 → TC-08): `GET /shop-order/my-list` (đơn của tôi, phân trang,
 * kèm dòng), `POST /shop-order/cancel/{id}` (chỉ chủ đơn, chỉ PLACED, hoàn kho, chống huỷ hai lần),
 * `POST /test-support/order-status`. Thuộc pha `@stock` (test nào cũng tạo đơn). Mỗi test dùng khách mới
 * (`newCustomer`) nên danh sách đơn riêng, và size riêng của lát (`MY_ORDER_SIZES`) nên đếm tồn kho chính xác được.
 */

const INVALID_TOKEN = 'abc.def.ghi';
const UNKNOWN_CODE = 'DH0000000000';

/** @typedef {{ sizeId: number, quantity: number }} CartItem */
/** @typedef {import('../../api/index.js').Api} Api */

/**
 * Khách mới + API client mang token của khách đó.
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {Api} anonymous
 * @param {import('@playwright/test').TestInfo} testInfo
 */
async function customerApi(request, anonymous, testInfo) {
  const customer = await newCustomer(anonymous, testInfo);
  return { customer, api: createApi(request, customer.token) };
}

/**
 * Tồn kho hiện tại của một size (đọc `GET /product/public/get` của sản phẩm chứa size).
 * @param {Api} api
 * @param {number} sizeId
 */
async function stockNow(api, sizeId) {
  const found = seedSizeOf(sizeId);
  if (!found) throw new Error(`size ${sizeId} không có trong products.json`);
  const detail = await api.client.expectOk(await api.product.get(found.product.slug));
  const size = detail.sizes.find((/** @type {{ id: number }} */ s) => s.id === sizeId);
  return /** @type {number} */ (size.stock);
}

/**
 * Đặt đơn COD và khẳng định 200, trả đơn.
 * @param {Api} api
 * @param {CartItem[]} items
 */
async function placeOk(api, items) {
  return api.client.expectOk(await api.order.create(orderBody(items)));
}

/** Đặt tồn kho của nhiều size về `stock`. @param {Api} admin @param {number[]} sizeIds @param {number} stock */
async function setStocks(admin, sizeIds, stock) {
  for (const sizeId of new Set(sizeIds)) await admin.testSupport.setStockOk(sizeId, stock);
}

/** Mã đơn của trang `my-list`. @param {{ items: { code: string }[] }} page */
const codesOf = (page) => page.items.map((o) => o.code);

test.describe('Đơn của tôi — API @stock', () => {
  test(
    'TC-01 danh sách đơn của tôi',
    { tag: '@smoke' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      await setStocks(admin, S.list, 20);
      const [s1, s2, s3, s4] = S.list;
      const a = await customerApi(request, anonymous, testInfo);
      const b = await customerApi(request, anonymous, testInfo);

      const o1 = await placeOk(a.api, [{ sizeId: s1, quantity: 1 }]);
      const o2 = await placeOk(a.api, [
        { sizeId: s1, quantity: 1 },
        { sizeId: s2, quantity: 2 },
      ]);
      const o3 = await placeOk(a.api, [{ sizeId: s3, quantity: 1 }]);
      const ob = await placeOk(b.api, [{ sizeId: s4, quantity: 1 }]);

      await test.step('A: 3 đơn, mới nhất trước, kèm dòng', async () => {
        const page = await a.api.client.expectOk(await a.api.order.myList());
        expect(page.total).toBe(3);
        expect(page.page).toBe(1);
        expect(codesOf(page)).toEqual([o3.code, o2.code, o1.code]);
        expect(codesOf(page)).not.toContain(ob.code);
        expect(page.items.map((/** @type {{ items: unknown[] }} */ o) => o.items.length)).toEqual([
          1, 2, 1,
        ]);
        for (const order of page.items) {
          expect(order.cancelledTime).toBeNull();
          expect(order.status).toBe('PLACED');
          const detail = await a.api.client.expectOk(await a.api.order.get(order.code));
          expect(order).toEqual(detail);
        }
      });

      await test.step('A: trang 2, limit 2 → đơn đầu tiên', async () => {
        const page = await a.api.client.expectOk(await a.api.order.myList({ limit: 2, page: 2 }));
        expect(page).toMatchObject({ total: 3, page: 2 });
        expect(codesOf(page)).toEqual([o1.code]);
      });

      await test.step('B: chỉ thấy đơn của mình', async () => {
        const page = await b.api.client.expectOk(await b.api.order.myList());
        expect(page.total).toBe(1);
        expect(codesOf(page)).toEqual([ob.code]);
      });
    }
  );

  test(
    'TC-02 rỗng + chưa đăng nhập',
    { tag: '@regression' },
    async ({ request, api: anonymous }, testInfo) => {
      const { api } = await customerApi(request, anonymous, testInfo);

      expect(await api.client.expectOk(await api.order.myList())).toEqual({
        total: 0,
        page: 1,
        items: [],
      });
      await anonymous.client.expectError(await anonymous.order.myList(), 401, M.signIn);
      const bad = createApi(request, INVALID_TOKEN);
      await bad.client.expectError(await bad.order.myList(), 401, M.invalidToken);
    }
  );

  test(
    'TC-03 huỷ đơn, hoàn kho',
    { tag: '@smoke' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      const [x, y] = S.cancel;
      await setStocks(admin, S.cancel, 20);
      const { api } = await customerApi(request, anonymous, testInfo);

      const order = await placeOk(api, [
        { sizeId: x, quantity: 2 },
        { sizeId: y, quantity: 1 },
      ]);
      expect(await stockNow(anonymous, x)).toBe(18);
      expect(await stockNow(anonymous, y)).toBe(19);

      const cancelled = await api.client.expectOk(await api.order.cancel(order.id));
      expect(cancelled.status).toBe('CANCELLED');
      expect(cancelled.cancelledTime).toBeTruthy();
      expect(cancelled.cancelledTime).toBe(cancelled.updatedTime);
      // Lát quan-ly-don-hang §5.5: khách tự huỷ ghi `cancelledBy` = "CUSTOMER".
      expect(cancelled.cancelledBy).toBe('CUSTOMER');
      // eslint-disable-next-line no-unused-vars
      const { status, updatedTime, cancelledTime, cancelledBy, ...rest } = cancelled;
      // eslint-disable-next-line no-unused-vars
      const { status: s0, updatedTime: u0, cancelledTime: c0, cancelledBy: b0, ...before } = order;
      expect(b0).toBeNull();
      expect(rest).toEqual(before);

      expect(await api.client.expectOk(await api.order.get(order.code))).toEqual(cancelled);
      const list = await api.client.expectOk(await api.order.myList());
      expect(list.items).toEqual([cancelled]);

      expect(await stockNow(anonymous, x)).toBe(20);
      expect(await stockNow(anonymous, y)).toBe(20);
    }
  );

  test(
    'TC-04 luật huỷ',
    { tag: '@regression' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      const [first, other] = S.rules;
      await setStocks(admin, S.rules, 20);
      const a = await customerApi(request, anonymous, testInfo);
      const b = await customerApi(request, anonymous, testInfo);

      const o1 = await placeOk(a.api, [{ sizeId: first, quantity: 1 }]);
      const others = [];
      for (let i = 0; i < 4; i++)
        others.push(await placeOk(a.api, [{ sizeId: other, quantity: 1 }]));
      const [confirmed, shipping, delivered, placed] = others;

      await test.step('huỷ hai lần → lần 2 "already", kho cộng một lần', async () => {
        await a.api.client.expectOk(await a.api.order.cancel(o1.id));
        expect(await stockNow(anonymous, first)).toBe(20);
        await a.api.client.expectError(await a.api.order.cancel(o1.id), 400, MY.alreadyCancelled);
        expect(await stockNow(anonymous, first)).toBe(20);
      });

      await test.step('CONFIRMED / SHIPPING / DELIVERED → "can no longer"', async () => {
        await admin.testSupport.setOrderStatusOk(confirmed.code, 'CONFIRMED');
        await admin.testSupport.setOrderStatusOk(shipping.code, 'SHIPPING');
        await admin.testSupport.setOrderStatusOk(delivered.code, 'DELIVERED');
        for (const [order, status] of /** @type {const} */ ([
          [confirmed, 'CONFIRMED'],
          [shipping, 'SHIPPING'],
          [delivered, 'DELIVERED'],
        ])) {
          await a.api.client.expectError(await a.api.order.cancel(order.id), 400, MY.cannotCancel);
          const now = await a.api.client.expectOk(await a.api.order.get(order.code));
          expect(now.status).toBe(status);
          expect(now.cancelledTime).toBeNull();
        }
      });

      await test.step('khách khác / admin → 404, đơn vẫn PLACED', async () => {
        await b.api.client.expectError(await b.api.order.cancel(placed.id), 404, M.notFound);
        await admin.client.expectError(await admin.order.cancel(placed.id), 404, M.notFound);
        const now = await a.api.client.expectOk(await a.api.order.get(placed.code));
        expect(now.status).toBe('PLACED');
      });

      await test.step('id không có / không phải số / không token / sai method', async () => {
        await a.api.client.expectError(await a.api.order.cancel(999999), 404, M.notFound);
        await a.api.client.expectError(
          await a.api.order.cancel('abc'),
          400,
          'Invalid parameter: id'
        );
        await anonymous.client.expectError(await anonymous.order.cancel(placed.id), 401, M.signIn);
        await a.api.client.expectError(
          await a.api.order.cancelWithGet(placed.id),
          405,
          M.methodNotAllowed
        );
        const now = await a.api.client.expectOk(await a.api.order.get(placed.code));
        expect(now.status).toBe('PLACED');
      });

      // 4 đơn của `other` chưa đơn nào huỷ được → không cộng lại kho.
      expect(await stockNow(anonymous, other)).toBe(16);
    }
  );

  test(
    'TC-05 huỷ đồng thời',
    { tag: '@regression' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      const size = S.concurrent;
      await admin.testSupport.setStockOk(size, 20);
      const { api } = await customerApi(request, anonymous, testInfo);

      for (let round = 1; round <= 3; round++) {
        await test.step(`vòng ${round}: 3 request cancel cùng lúc`, async () => {
          const order = await placeOk(api, [{ sizeId: size, quantity: 3 }]);
          expect(await stockNow(anonymous, size)).toBe(17);

          const responses = await Promise.all([1, 2, 3].map(() => api.order.cancel(order.id)));
          const bodies = await Promise.all(responses.map((r) => r.json()));
          const statuses = responses.map((r) => r.status()).sort();
          expect(statuses, JSON.stringify(bodies)).toEqual([200, 400, 400]);
          const errors = bodies.filter((b) => b.code !== 200).map((b) => b.message);
          expect(errors).toEqual([MY.alreadyCancelled, MY.alreadyCancelled]);

          expect(await stockNow(anonymous, size)).toBe(20);
        });
      }
    }
  );

  test(
    'TC-06 huỷ trả đôi cuối cho khách khác đặt',
    { tag: '@regression' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      const size = S.lastPair;
      await admin.testSupport.setStockOk(size, 1);
      const a = await customerApi(request, anonymous, testInfo);
      const b = await customerApi(request, anonymous, testInfo);
      const line = [{ sizeId: size, quantity: 1 }];

      const order = await placeOk(a.api, line);
      expect(await stockNow(anonymous, size)).toBe(0);
      await b.api.client.expectError(
        await b.api.order.create(orderBody(line)),
        400,
        soldOutMessage(size)
      );

      await a.api.client.expectOk(await a.api.order.cancel(order.id));
      expect(await stockNow(anonymous, size)).toBe(1);

      await placeOk(b.api, line);
      expect(await stockNow(anonymous, size)).toBe(0);
    }
  );

  test(
    'TC-07 test-support/order-status',
    { tag: '@regression' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      const khach1 = await apiAs('khach1');
      const size = S.status;
      await admin.testSupport.setStockOk(size, 20);
      const { api } = await customerApi(request, anonymous, testInfo);
      const order = await placeOk(api, [{ sizeId: size, quantity: 1 }]);
      expect(await stockNow(anonymous, size)).toBe(19);

      await test.step('admin đặt DELIVERED: không đổi kho, không ghi cancelledTime', async () => {
        const result = await admin.testSupport.setOrderStatusOk(order.code, 'DELIVERED');
        expect(result).toMatchObject({
          id: order.id,
          code: order.code,
          status: 'DELIVERED',
          cancelledTime: null,
          // Lát quan-ly-don-hang §4: test-support không ghi mốc nào.
          confirmedTime: null,
          shippedTime: null,
          deliveredTime: null,
          cancelledBy: null,
          items: order.items,
        });
        const now = await api.client.expectOk(await api.order.get(order.code));
        expect(now.status).toBe('DELIVERED');
        expect(await stockNow(anonymous, size)).toBe(19);
      });

      await test.step('lỗi quyền / mã / trạng thái', async () => {
        await khach1.client.expectError(
          await khach1.testSupport.setOrderStatus(order.code, 'PLACED'),
          403,
          M.accessDenied
        );
        await anonymous.client.expectError(
          await anonymous.testSupport.setOrderStatus(order.code, 'PLACED'),
          401,
          M.signIn
        );
        await admin.client.expectError(
          await admin.testSupport.setOrderStatus(UNKNOWN_CODE, 'PLACED'),
          404,
          M.notFound
        );
        await admin.client.expectError(
          await admin.testSupport.setOrderStatus(order.code, 'LOST'),
          400,
          MY.invalidStatus
        );
        const now = await api.client.expectOk(await api.order.get(order.code));
        expect(now.status).toBe('DELIVERED');
      });

      await test.step('đặt lại PLACED → khách huỷ được, kho trả lại', async () => {
        await admin.testSupport.setOrderStatusOk(order.code, 'PLACED');
        const cancelled = await api.client.expectOk(await api.order.cancel(order.id));
        expect(cancelled.status).toBe('CANCELLED');
        expect(await stockNow(anonymous, size)).toBe(20);
      });
    }
  );

  test(
    'TC-08 phân trang nhiều đơn',
    { tag: '@regression' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      await setStocks(admin, S.many, 20);
      const { api } = await customerApi(request, anonymous, testInfo);
      const created = [];
      for (const sizeId of S.many)
        created.push((await placeOk(api, [{ sizeId, quantity: 1 }])).code);
      const newestFirst = [...created].reverse();

      const p1 = await api.client.expectOk(await api.order.myList());
      expect(p1).toMatchObject({ total: 12, page: 1 });
      expect(codesOf(p1)).toEqual(newestFirst.slice(0, 10));

      const p2 = await api.client.expectOk(await api.order.myList({ page: 2 }));
      expect(p2).toMatchObject({ total: 12, page: 2 });
      expect(codesOf(p2)).toEqual(newestFirst.slice(10));

      const p3 = await api.client.expectOk(await api.order.myList({ page: 3 }));
      expect(p3).toEqual({ total: 12, page: 3, items: [] });

      const all = [...codesOf(p1), ...codesOf(p2)];
      expect(new Set(all).size).toBe(12);
    }
  );
});
