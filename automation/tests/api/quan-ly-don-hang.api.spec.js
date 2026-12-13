import { createApi } from '../../api/index.js';
import { seedRoleNames } from '../../data/accounts.js';
import {
  ADMIN_ORDER_MESSAGES as M,
  ADMIN_ORDER_SIZES as S,
  ORDER_STATUSES,
  TRANSITION_CASES,
} from '../../data/order-admin.js';
import { MY_ORDER_MESSAGES as MY, orderBody } from '../../data/orders.js';
import { seedSizeOf } from '../../data/seed-products.js';
import { expect, test } from '../../fixtures/index.js';
import { newCustomer } from '../../utils/accounts.js';

/**
 * Lát `quan-ly-don-hang` (plan/quan-ly-don-hang.md §5, §9 TC-01 → TC-10): API quản trị đơn hàng
 * `GET /shop-order/list`, `GET /shop-order/status-count`, `GET /shop-order/detail`, `POST /shop-order/status/{id}`
 * (resource `SHOP_ORDER`, VIEW / UPDATE).
 * - Pha thường: TC-04 (quyền, không tạo đơn).
 * - Pha `@stock`: TC-01 → TC-03, TC-05 → TC-09 (tạo đơn, đổi kho). Mọi test lọc bằng email của khách mới
 *   (`newCustomer`) vì DB có đơn của test khác chạy song song; size riêng của lát (`ADMIN_ORDER_SIZES`).
 * - Pha `@reset`: TC-10 (cấp tạm VIEW cho chức vụ "No Access" — đổi quyền dùng chung, plan §11 câu 3).
 */

const INVALID_TOKEN = 'abc.def.ghi';
const UNKNOWN_CODE = 'DH0000000000';
const UNKNOWN_ID = 999999;
const NO_MATCH = 'zzz-khong-co';
const CUSTOMER_NAME = 'QA Orders';
const TIME_FIELDS = /** @type {const} */ ([
  'confirmedTime',
  'shippedTime',
  'deliveredTime',
  'cancelledTime',
  'cancelledBy',
]);

/** @typedef {{ sizeId: number, quantity: number }} CartItem */
/** @typedef {import('../../api/index.js').Api} Api */
/** @typedef {Record<string, any>} Order */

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
 * Đặt đơn COD và khẳng định 200, trả đơn.
 * @param {Api} api
 * @param {CartItem[]} items
 * @param {Record<string, unknown>} [overrides]
 */
async function placeOk(api, items, overrides) {
  return /** @type {Order} */ (
    api.client.expectOk(await api.order.create(orderBody(items, overrides)))
  );
}

/** Đặt tồn kho của nhiều size về `stock`. @param {Api} admin @param {number[]} sizeIds @param {number} stock */
async function setStocks(admin, sizeIds, stock) {
  for (const sizeId of new Set(sizeIds)) await admin.testSupport.setStockOk(sizeId, stock);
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

/** Mã đơn của một trang danh sách. @param {{ items: { code: string }[] }} page */
const codesOf = (page) => page.items.map((o) => o.code);

/**
 * Đơn như API quản trị trả (5.1 / 5.3): đơn của khách + `customerName` / `customerEmail`.
 * @param {Order} order đơn từ API của khách
 * @param {string} email
 * @param {{ withItems?: boolean }} [options] `false` = danh sách (`items` null)
 */
function asAdminOrder(order, email, { withItems = true } = {}) {
  return {
    ...order,
    customerName: CUSTOMER_NAME,
    customerEmail: email,
    items: withItems ? order.items : null,
  };
}

/**
 * Gửi đồng thời, trả `[status, message]` của từng response theo thứ tự gửi.
 * @param {Promise<import('@playwright/test').APIResponse>[]} calls
 */
async function race(calls) {
  const responses = await Promise.all(calls);
  return Promise.all(
    responses.map(async (r) => {
      const body = await r.json();
      return /** @type {[number, string]} */ ([r.status(), body.message]);
    })
  );
}

/** Kết quả gọn của một response trong `race`: "won" (200) hoặc "<HTTP> <message>". @param {[number, string]} r */
const outcome = ([status, message]) => (status === 200 ? 'won' : `${status} ${message}`);

test.describe('Quản lý đơn hàng — API quyền', () => {
  test(
    'TC-04 quyền: noaccess / khách / chưa đăng nhập',
    { tag: '@regression' },
    async ({ request, api: anonymous, apiAs }) => {
      const noaccess = await apiAs('noaccess');
      const khach1 = await apiAs('khach1');
      const bad = createApi(request, INVALID_TOKEN);

      /** @param {Api} api */
      const reads = (api) => [
        () => api.orderAdmin.list(),
        () => api.orderAdmin.statusCount(),
        () => api.orderAdmin.detail(UNKNOWN_CODE),
      ];

      for (const [name, api] of /** @type {const} */ ([
        ['noaccess', noaccess],
        ['khach1', khach1],
      ])) {
        await test.step(`${name}: 403 VIEW cho 3 endpoint đọc, 403 UPDATE trước cả 404`, async () => {
          for (const call of reads(api))
            await api.client.expectError(await call(), 403, M.denyView);
          await api.client.expectError(
            await api.orderAdmin.changeStatus(UNKNOWN_ID, 'CONFIRMED'),
            403,
            M.denyUpdate
          );
        });
      }

      await test.step('không token: 401 "Please sign in"; token sai: 401', async () => {
        for (const [api, message] of /** @type {const} */ ([
          [anonymous, M.signIn],
          [bad, M.invalidToken],
        ])) {
          for (const call of reads(api)) await api.client.expectError(await call(), 401, message);
          await api.client.expectError(
            await api.orderAdmin.changeStatus(UNKNOWN_ID, 'CONFIRMED'),
            401,
            message
          );
        }
      });

      await test.step('API của khách không bị ảnh hưởng: khach1 my-list 200', async () => {
        await khach1.client.expectOk(await khach1.order.myList());
      });
    }
  );
});

test.describe('Quản lý đơn hàng — API @stock', () => {
  test(
    'TC-01 danh sách + tìm + phân trang',
    { tag: '@smoke' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      await admin.testSupport.setStockOk(S.list, 20);
      const a = await customerApi(request, anonymous, testInfo);
      const b = await customerApi(request, anonymous, testInfo);
      const receiver = `QA Admin ${Date.now()}`;
      const line = [{ sizeId: S.list, quantity: 1 }];

      const o1 = await placeOk(a.api, line, { receiverName: receiver });
      const o2 = await placeOk(a.api, line, { receiverName: receiver });
      const o3 = await placeOk(a.api, line, { receiverName: receiver });
      const ob = await placeOk(b.api, line);
      const expected = [o3, o2, o1].map((o) =>
        asAdminOrder(o, a.customer.email, { withItems: false })
      );

      await test.step('tìm theo email: 3 đơn mới nhất trước, không kèm dòng, mốc null', async () => {
        const page = await admin.client.expectOk(
          await admin.orderAdmin.list({ keyword: a.customer.email })
        );
        expect(page).toMatchObject({ total: 3, page: 1 });
        expect(page.items).toEqual(expected);
        for (const order of page.items)
          for (const field of TIME_FIELDS) expect(order[field], field).toBeNull();
        expect(codesOf(page)).not.toContain(ob.code);
      });

      await test.step('từ khoá có khoảng trắng + chữ hoa → như trên', async () => {
        const page = await admin.client.expectOk(
          await admin.orderAdmin.list({ keyword: `  ${a.customer.email.toUpperCase()} ` })
        );
        expect(page.total).toBe(3);
        expect(page.items).toEqual(expected);
      });

      await test.step('theo mã đơn → đúng 1 đơn', async () => {
        const page = await admin.client.expectOk(await admin.orderAdmin.list({ keyword: o2.code }));
        expect(page.total).toBe(1);
        expect(page.items).toEqual([expected[1]]);
      });

      await test.step('theo tên người nhận → 3 đơn', async () => {
        const page = await admin.client.expectOk(
          await admin.orderAdmin.list({ keyword: receiver })
        );
        expect(page.total).toBe(3);
        expect(codesOf(page)).toEqual([o3.code, o2.code, o1.code]);
      });

      await test.step('trang 2, limit 2 → đơn cũ nhất', async () => {
        const page = await admin.client.expectOk(
          await admin.orderAdmin.list({ keyword: a.customer.email, limit: 2, page: 2 })
        );
        expect(page).toMatchObject({ total: 3, page: 2 });
        expect(codesOf(page)).toEqual([o1.code]);
      });

      await test.step('không khớp → rỗng', async () => {
        expect(
          await admin.client.expectOk(await admin.orderAdmin.list({ keyword: NO_MATCH }))
        ).toEqual({ total: 0, page: 1, items: [] });
      });
    }
  );

  test(
    'TC-02 lọc theo trạng thái + đếm',
    { tag: '@regression' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      await admin.testSupport.setStockOk(S.list, 20);
      const { customer, api } = await customerApi(request, anonymous, testInfo);
      const line = [{ sizeId: S.list, quantity: 1 }];
      /** @type {Record<string, Order>} */
      const byStatus = {};
      for (const status of ORDER_STATUSES) byStatus[status] = await placeOk(api, line);

      const steps = /** @type {Record<string, string[]>} */ ({
        PLACED: [],
        CONFIRMED: ['CONFIRMED'],
        SHIPPING: ['CONFIRMED', 'SHIPPING'],
        DELIVERED: ['CONFIRMED', 'SHIPPING', 'DELIVERED'],
        CANCELLED: ['CANCELLED'],
      });
      for (const [status, path] of Object.entries(steps))
        for (const to of path) await admin.orderAdmin.changeStatusOk(byStatus[status].id, to);

      await test.step('mỗi trạng thái đúng 1 đơn', async () => {
        for (const status of ORDER_STATUSES) {
          const page = await admin.client.expectOk(
            await admin.orderAdmin.list({ keyword: customer.email, status })
          );
          expect(page.total, status).toBe(1);
          expect(codesOf(page), status).toEqual([byStatus[status].code]);
          expect(page.items[0].status).toBe(status);
        }
      });

      await test.step('trạng thái lạ → 0 đơn', async () => {
        const page = await admin.client.expectOk(
          await admin.orderAdmin.list({ keyword: customer.email, status: 'LOST' })
        );
        expect(page).toMatchObject({ total: 0, items: [] });
      });

      await test.step('status-count theo từ khoá: đủ 7 khoá (thanh-toan-payos thêm PENDING_PAYMENT)', async () => {
        expect(
          await admin.client.expectOk(
            await admin.orderAdmin.statusCount({ keyword: customer.email })
          )
        ).toEqual({
          ALL: 5,
          PENDING_PAYMENT: 0,
          PLACED: 1,
          CONFIRMED: 1,
          SHIPPING: 1,
          DELIVERED: 1,
          CANCELLED: 1,
        });
        expect(
          await admin.client.expectOk(await admin.orderAdmin.statusCount({ keyword: NO_MATCH }))
        ).toEqual({
          ALL: 0,
          PENDING_PAYMENT: 0,
          PLACED: 0,
          CONFIRMED: 0,
          SHIPPING: 0,
          DELIVERED: 0,
          CANCELLED: 0,
        });
      });
    }
  );

  test(
    'TC-03 chi tiết đơn bất kỳ',
    { tag: '@regression' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      const [s1, s2] = S.detail;
      await setStocks(admin, S.detail, 20);
      const { customer, api } = await customerApi(request, anonymous, testInfo);
      const order = await placeOk(api, [
        { sizeId: s1, quantity: 2 },
        { sizeId: s2, quantity: 1 },
      ]);
      const mine = await api.client.expectOk(await api.order.get(order.code));

      const detail = await admin.client.expectOk(await admin.orderAdmin.detail(order.code));
      expect(detail.items).toHaveLength(2);
      expect(detail).toEqual(asAdminOrder(mine, customer.email));

      const trimmed = await admin.client.expectOk(await admin.orderAdmin.detail(` ${order.code} `));
      expect(trimmed).toEqual(detail);

      await admin.client.expectError(await admin.orderAdmin.detail(UNKNOWN_CODE), 404, M.notFound);
      await admin.client.expectError(await admin.orderAdmin.detail(), 400, M.missingCode);
    }
  );

  test(
    'TC-05 vòng đời đầy đủ, không đổi kho',
    { tag: '@smoke' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      const size = S.lifecycle;
      await admin.testSupport.setStockOk(size, 20);
      const { customer, api } = await customerApi(request, anonymous, testInfo);
      const order = await placeOk(api, [{ sizeId: size, quantity: 2 }]);
      expect(await stockNow(anonymous, size)).toBe(18);

      /** Khách đọc lại đơn: cùng trạng thái + mốc như admin vừa nhận. @param {Order} changed */
      const customerSees = async (changed) => {
        const mine = await api.client.expectOk(await api.order.get(order.code));
        expect(asAdminOrder(mine, customer.email)).toEqual(changed);
      };

      const confirmed = await test.step('Confirm', async () => {
        const o = await admin.orderAdmin.changeStatusOk(order.id, 'CONFIRMED');
        expect(o).toMatchObject({
          id: order.id,
          code: order.code,
          status: 'CONFIRMED',
          shippedTime: null,
          deliveredTime: null,
          cancelledTime: null,
          cancelledBy: null,
          customerName: CUSTOMER_NAME,
          customerEmail: customer.email,
          items: order.items,
          total: order.total,
        });
        expect(o.confirmedTime).toBeTruthy();
        expect(o.confirmedTime).toBe(o.updatedTime);
        await customerSees(o);
        return o;
      });

      await test.step('khách không huỷ được đơn đã xác nhận', async () => {
        await api.client.expectError(await api.order.cancel(order.id), 400, MY.cannotCancel);
      });

      const shipped = await test.step('Ship', async () => {
        const o = await admin.orderAdmin.changeStatusOk(order.id, 'SHIPPING');
        expect(o).toMatchObject({
          status: 'SHIPPING',
          confirmedTime: confirmed.confirmedTime,
          deliveredTime: null,
          cancelledTime: null,
          cancelledBy: null,
        });
        expect(o.shippedTime).toBeTruthy();
        expect(o.shippedTime).toBe(o.updatedTime);
        await customerSees(o);
        return o;
      });

      await test.step('Deliver', async () => {
        const o = await admin.orderAdmin.changeStatusOk(order.id, 'DELIVERED');
        expect(o).toMatchObject({
          status: 'DELIVERED',
          confirmedTime: confirmed.confirmedTime,
          shippedTime: shipped.shippedTime,
          cancelledTime: null,
          cancelledBy: null,
        });
        expect(o.deliveredTime).toBeTruthy();
        expect(o.deliveredTime).toBe(o.updatedTime);
        await customerSees(o);
      });

      expect(await stockNow(anonymous, size)).toBe(18);
    }
  );

  test(
    'TC-06 cửa hàng huỷ → hoàn kho; khách huỷ ghi CUSTOMER',
    { tag: '@smoke' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      const [a, b] = S.storeCancel;
      await setStocks(admin, S.storeCancel, 20);
      const { api } = await customerApi(request, anonymous, testInfo);

      const o1 = await placeOk(api, [
        { sizeId: a, quantity: 2 },
        { sizeId: b, quantity: 1 },
      ]);
      const o2 = await placeOk(api, [{ sizeId: a, quantity: 1 }]);
      const o3 = await placeOk(api, [{ sizeId: b, quantity: 1 }]);
      expect(await stockNow(anonymous, a)).toBe(17);
      expect(await stockNow(anonymous, b)).toBe(18);

      await test.step('đơn 1 (Order Placed): cửa hàng huỷ', async () => {
        const o = await admin.orderAdmin.changeStatusOk(o1.id, 'CANCELLED');
        expect(o).toMatchObject({ status: 'CANCELLED', cancelledBy: 'STORE', confirmedTime: null });
        expect(o.cancelledTime).toBeTruthy();
        expect(o.cancelledTime).toBe(o.updatedTime);
      });

      await test.step('đơn 2 (Confirmed): cửa hàng huỷ, giữ confirmedTime', async () => {
        const confirmed = await admin.orderAdmin.changeStatusOk(o2.id, 'CONFIRMED');
        const o = await admin.orderAdmin.changeStatusOk(o2.id, 'CANCELLED');
        expect(o).toMatchObject({
          status: 'CANCELLED',
          cancelledBy: 'STORE',
          confirmedTime: confirmed.confirmedTime,
        });
        expect(o.cancelledTime).toBe(o.updatedTime);
      });

      await test.step('đơn 3: khách tự huỷ → CUSTOMER', async () => {
        const o = await api.client.expectOk(await api.order.cancel(o3.id));
        expect(o).toMatchObject({ status: 'CANCELLED', cancelledBy: 'CUSTOMER' });
        const detail = await admin.client.expectOk(await admin.orderAdmin.detail(o3.code));
        expect(detail.cancelledBy).toBe('CUSTOMER');
      });

      await test.step('kho trả đủ, my-list đúng cancelledBy', async () => {
        expect(await stockNow(anonymous, a)).toBe(20);
        expect(await stockNow(anonymous, b)).toBe(20);
        const list = await api.client.expectOk(await api.order.myList());
        expect(
          list.items.map((/** @type {Order} */ o) => [o.code, o.status, o.cancelledBy])
        ).toEqual([
          [o3.code, 'CANCELLED', 'CUSTOMER'],
          [o2.code, 'CANCELLED', 'STORE'],
          [o1.code, 'CANCELLED', 'STORE'],
        ]);
      });
    }
  );

  // TC-07: bảng quyết định chuyển trạng thái (plan §3), một test cho mỗi ca (từ, sang).
  for (const { from, to, expected } of TRANSITION_CASES) {
    const valid = expected === 'ok';

    test(
      `TC-07 chuyển trạng thái ${from} → ${to}: ${valid ? 'hợp lệ' : 'lỗi'}`,
      { tag: '@regression' },
      async ({ request, api: anonymous, apiAs }, testInfo) => {
        const admin = await apiAs('admin');
        await admin.testSupport.setStockOk(S.transitions, 30);
        const { api } = await customerApi(request, anonymous, testInfo);
        const order = await placeOk(api, [{ sizeId: S.transitions, quantity: 1 }]);
        if (from !== 'PLACED') await admin.testSupport.setOrderStatusOk(order.code, from);
        const before = await admin.client.expectOk(await admin.orderAdmin.detail(order.code));
        expect(before.status).toBe(from);

        const res = await admin.orderAdmin.changeStatus(order.id, to);
        const body = await res.json();
        const after = await admin.client.expectOk(await admin.orderAdmin.detail(order.code));
        // Hợp lệ: 200 + trạng thái mới; lỗi: 400 đúng message, đơn giữ nguyên (cả `updatedTime`).
        expect({ http: res.status(), message: body.message, order: after }).toEqual(
          valid
            ? { http: 200, message: body.message, order: { ...after, status: to } }
            : { http: 400, message: expected, order: before }
        );
        expect(after.status).toBe(valid ? to : from);
      }
    );
  }

  test(
    'TC-08 dữ liệu sai',
    { tag: '@regression' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      await admin.testSupport.setStockOk(S.list, 20);
      const { api } = await customerApi(request, anonymous, testInfo);
      const order = await placeOk(api, [{ sizeId: S.list, quantity: 1 }]);
      const { orderAdmin, client } = admin;

      await test.step('id không có / không phải số', async () => {
        await client.expectError(
          await orderAdmin.changeStatus(UNKNOWN_ID, 'CONFIRMED'),
          404,
          M.notFound
        );
        await client.expectError(
          await orderAdmin.changeStatus('abc', 'CONFIRMED'),
          400,
          M.invalidId
        );
      });

      await test.step('status thiếu / null / lạ / sai hoa thường → "Invalid status."', async () => {
        for (const body of [{}, { status: null }, { status: 'LOST' }, { status: 'confirmed' }]) {
          await client.expectError(
            await orderAdmin.changeStatus(order.id, body),
            400,
            M.invalidStatus
          );
        }
      });

      await test.step('body không phải JSON / sai method', async () => {
        await client.expectError(
          await orderAdmin.changeStatus(order.id, { raw: 'abc' }),
          400,
          M.malformed
        );
        await client.expectError(
          await orderAdmin.changeStatusWithGet(order.id),
          405,
          M.methodNotAllowed
        );
        const now = await client.expectOk(await orderAdmin.detail(order.code));
        expect(now.status).toBe('PLACED');
      });

      await test.step('field lạ trong body bị bỏ qua', async () => {
        const changed = await client.expectOk(
          await orderAdmin.changeStatus(order.id, { status: 'CONFIRMED', id: 1, total: 1 })
        );
        expect(changed).toMatchObject({ id: order.id, status: 'CONFIRMED', total: order.total });
      });
    }
  );

  test(
    'TC-09 đồng thời: cửa hàng ↔ khách, hai nhân viên',
    { tag: '@regression' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      const size = S.concurrent;
      const { api } = await customerApi(request, anonymous, testInfo);
      const line = [{ sizeId: size, quantity: 2 }];

      for (let round = 1; round <= 3; round++) {
        await test.step(`vòng ${round}: cửa hàng huỷ + khách huỷ cùng lúc`, async () => {
          await admin.testSupport.setStockOk(size, 20);
          const order = await placeOk(api, line);
          const [store, customer] = await race([
            admin.orderAdmin.changeStatus(order.id, 'CANCELLED'),
            api.order.cancel(order.id),
          ]);
          // Đúng một bên thắng; bên thua nhận message "already" của phía mình.
          expect([
            { store: 'won', customer: `400 ${MY.alreadyCancelled}` },
            { store: `400 ${M.already('CANCELLED')}`, customer: 'won' },
          ]).toContainEqual({ store: outcome(store), customer: outcome(customer) });
          expect(await stockNow(anonymous, size)).toBe(20);
        });
      }

      for (let round = 1; round <= 3; round++) {
        await test.step(`vòng ${round}: cửa hàng xác nhận + khách huỷ cùng lúc`, async () => {
          await admin.testSupport.setStockOk(size, 20);
          const order = await placeOk(api, line);
          const [store, customer] = await race([
            admin.orderAdmin.changeStatus(order.id, 'CONFIRMED'),
            api.order.cancel(order.id),
          ]);
          const now = await admin.client.expectOk(await admin.orderAdmin.detail(order.code));
          // Bên thắng quyết định trạng thái cuối và tồn kho.
          expect([
            {
              store: 'won',
              customer: `400 ${MY.cannotCancel}`,
              status: 'CONFIRMED',
              stock: 18,
            },
            {
              store: `400 ${M.cannotChange('CANCELLED', 'CONFIRMED')}`,
              customer: 'won',
              status: 'CANCELLED',
              stock: 20,
            },
          ]).toContainEqual({
            store: outcome(store),
            customer: outcome(customer),
            status: now.status,
            stock: await stockNow(anonymous, size),
          });
        });
      }

      await test.step('hai nhân viên cùng xác nhận', async () => {
        await admin.testSupport.setStockOk(size, 20);
        const order = await placeOk(api, line);
        const results = await race([
          admin.orderAdmin.changeStatus(order.id, 'CONFIRMED'),
          admin.orderAdmin.changeStatus(order.id, 'CONFIRMED'),
        ]);
        expect(results.map(outcome).sort()).toEqual([`400 ${M.already('CONFIRMED')}`, 'won']);
        expect(await stockNow(anonymous, size)).toBe(18);
      });
    }
  );
});

// Cấp tạm VIEW cho chức vụ "No Access" làm đổi quyền dùng chung → pha `@reset` (một worker, chạy riêng).
test.describe('Quản lý đơn hàng — API quyền chỉ VIEW @reset', () => {
  test.describe.configure({ mode: 'serial' });

  test(
    'TC-10 chức vụ chỉ có VIEW',
    { tag: '@regression' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      const noaccess = await apiAs('noaccess');

      const role = await admin.role.findByName(seedRoleNames.noaccess);
      expect(role, 'chức vụ No Access').toBeTruthy();
      const resources = await admin.client.expectOk(await admin.resource.list());
      const resource = resources.items.find(
        (/** @type {{ code: string }} */ r) => r.code === 'SHOP_ORDER'
      );
      expect(resource, 'resource SHOP_ORDER (V4)').toMatchObject({
        name: 'Order Management',
        description: 'Customer orders: review, confirm, ship, cancel',
        uri: '/shop-order/',
      });
      expect(JSON.parse(resource.actions)).toEqual(['VIEW', 'UPDATE']);
      const modules = await admin.client.expectOk(await admin.resource.listModules());
      const catalog = modules.items.find(
        (/** @type {{ code: string }} */ m) => m.code === 'CATALOG'
      );
      expect(resource.moduleId).toBe(catalog.id);

      await admin.testSupport.setStockOk(S.viewOnly, 20);
      const { customer, api } = await customerApi(request, anonymous, testInfo);
      const order = await placeOk(api, [{ sizeId: S.viewOnly, quantity: 1 }]);
      const grant = (/** @type {string[]} */ actions) =>
        admin.permission.updateOk([{ roleId: role.id, resourceId: resource.id, actions }]);

      await grant(['VIEW']);
      try {
        const page = await noaccess.client.expectOk(
          await noaccess.orderAdmin.list({ keyword: customer.email })
        );
        expect(codesOf(page)).toEqual([order.code]);
        await noaccess.client.expectOk(await noaccess.orderAdmin.detail(order.code));
        await noaccess.client.expectError(
          await noaccess.orderAdmin.changeStatus(order.id, 'CONFIRMED'),
          403,
          M.denyUpdate
        );
        const now = await admin.client.expectOk(await admin.orderAdmin.detail(order.code));
        expect(now.status).toBe('PLACED');
      } finally {
        await grant([]);
      }

      await noaccess.client.expectError(await noaccess.orderAdmin.list(), 403, M.denyView);
    }
  );
});
