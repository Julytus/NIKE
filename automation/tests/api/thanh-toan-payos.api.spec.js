import { createApi } from '../../api/index.js';
import { ORDER_CODE_RE, orderBody } from '../../data/orders.js';
import {
  OUTCOME,
  PAYMENT_PAYOS,
  PAYOS_MESSAGES as M,
  PAYOS_SIZES as S,
  SANDBOX_CHECKSUM_KEY,
  SANDBOX_REF_RE,
  STATUS_PENDING_PAYMENT,
  epochSecondOf,
  resultUrl,
  sandboxUrl,
} from '../../data/payos.js';
import { expectedCartCheck, seedSizeOf } from '../../data/seed-products.js';
import { expect, test } from '../../fixtures/index.js';
import { newCustomer } from '../../utils/accounts.js';
import { webhookBody } from '../../utils/payos.js';

/**
 * Lát `thanh-toan-payos` (plan/thanh-toan-payos.md §5, §9 TC-01 → TC-19): tạo đơn PAYOS (giữ kho, link 15 phút),
 * cổng sandbox (`GET` / `POST /payment/public/sandbox/{orderCode}`), webhook kiểm chữ ký + chống xử lý lặp,
 * `payment-check`, job hết hạn, khách huỷ, quản trị, dashboard, test-support.
 * - Describe `@stock` (pha stock, nhiều worker): mọi test tạo đơn; cổng giữ nguyên `SANDBOX` mặc định do global-setup đặt.
 * - Describe `@reset` (pha reset, một worker, chạy riêng): TC-11, TC-13, TC-17 đổi cờ toàn cục của cổng
 *   (`sandboxWebhook: false`, `sandboxDown: true`, chuyển `PAYOS`) — chạy song song với pha stock sẽ làm test payOS
 *   khác đỏ ngẫu nhiên, nên tách khỏi describe `serial` của plan (§12); TC-16 khẳng định số dashboard toàn cục.
 * Mỗi test dùng khách mới (`newCustomer`) và size riêng của lát (`PAYOS_SIZES`, sản phẩm Nike Precision 8 Low).
 */

const UNKNOWN_CODE = 'DH0000000000';
const OVERDUE_ORDER_CODE = 999;

/** @typedef {import('../../api/index.js').Api} Api */
/**
 * @typedef {{
 *   id: number, code: string, status: string, total: number, payosOrderCode: number, paymentUrl: string | null,
 *   paymentExpiresAt: string | null, paidTime: string | null, paymentRef: string | null, createdTime: string,
 *   cancelledBy: string | null, cancelledTime: string | null
 * }} Order
 */

/**
 * Khách mới + API client mang token của khách đó.
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {Api} anonymous
 * @param {import('@playwright/test').TestInfo} testInfo
 */
async function customerApi(request, anonymous, testInfo) {
  const customer = await newCustomer(anonymous, testInfo, { prefix: 'payos', name: 'QA PayOS' });
  return { customer, api: createApi(request, customer.token) };
}

/** Tồn kho hiện tại của một size. @param {Api} api @param {number} sizeId */
async function stockNow(api, sizeId) {
  const found = seedSizeOf(sizeId);
  if (!found) throw new Error(`size ${sizeId} không có trong products.json`);
  const detail = await api.client.expectOk(await api.product.get(found.product.slug));
  return /** @type {number} */ (
    detail.sizes.find((/** @type {{ id: number }} */ s) => s.id === sizeId).stock
  );
}

/**
 * Đặt đơn PAYOS 1 đôi size `sizeId`, khẳng định 200.
 * @param {Api} api
 * @param {number} sizeId
 * @returns {Promise<Order>}
 */
async function placePayos(api, sizeId) {
  return api.client.expectOk(
    await api.order.create(orderBody([{ sizeId, quantity: 1 }], { paymentMethod: PAYMENT_PAYOS }))
  );
}

/** Đơn hiện tại theo mã. @param {Api} api @param {string} code @returns {Promise<Order>} */
async function orderNow(api, code) {
  return api.client.expectOk(await api.order.get(code));
}

/** Body webhook ký đúng bằng khoá sandbox. @param {Order} order @param {Record<string, unknown>} [data] */
const signed = (order, data = {}) => webhookBody(order, { key: SANDBOX_CHECKSUM_KEY, data });

/** Gửi webhook, khẳng định 200, trả `outcome`. @param {Api} api @param {unknown} body */
async function webhookOutcome(api, body) {
  const result = await api.client.expectOk(await api.payment.webhook(body));
  return /** @type {string} */ (result.outcome);
}

/** Query cuối `redirectUrl` của sandbox (§5.4). @param {number} oc @param {boolean} cancel */
const redirectQuery = (oc, cancel) =>
  `?code=00&id=${oc}&cancel=${cancel}&status=${cancel ? 'CANCELLED' : 'PAID'}&orderCode=${oc}`;

test.describe('Thanh toán payOS — API @stock', () => {
  test(
    'TC-01 tạo đơn PAYOS',
    { tag: '@smoke' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      await admin.testSupport.setStockOk(S.create, 20);
      const { api } = await customerApi(request, anonymous, testInfo);

      const order = await placePayos(api, S.create);
      const check = expectedCartCheck([{ sizeId: S.create, quantity: 1 }]);
      expect(order).toMatchObject({
        status: STATUS_PENDING_PAYMENT,
        paymentMethod: PAYMENT_PAYOS,
        subtotal: check.subtotal,
        shippingFee: check.shippingFee,
        total: check.total,
        itemCount: 1,
        paidTime: null,
        paymentRef: null,
        cancelledTime: null,
        cancelledBy: null,
      });
      expect(order.code).toMatch(ORDER_CODE_RE);
      expect(order.paymentUrl).toBe(sandboxUrl(order.payosOrderCode));
      expect(epochSecondOf(order.paymentExpiresAt ?? '') - epochSecondOf(order.createdTime)).toBe(
        900
      );

      await test.step('payosOrderCode = epochSecond(created) × 10000 + id % 10000', async () => {
        expect(order.payosOrderCode % 10000).toBe(order.id % 10000);
        expect(order.payosOrderCode).toBe(
          epochSecondOf(order.createdTime) * 10000 + (order.id % 10000)
        );
        expect(Number.isSafeInteger(order.payosOrderCode)).toBe(true);
      });

      expect(await stockNow(anonymous, S.create)).toBe(19);
      expect(await orderNow(api, order.code)).toEqual(order);
    }
  );

  test(
    'TC-02 thông tin link sandbox',
    { tag: '@regression' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      await (await apiAs('admin')).testSupport.setStockOk(S.misc, 100);
      const { api } = await customerApi(request, anonymous, testInfo);
      const order = await placePayos(api, S.misc);

      const link = await anonymous.client.expectOk(
        await anonymous.payment.sandboxGet(order.payosOrderCode)
      );
      expect(link).toEqual({
        orderCode: order.payosOrderCode,
        amount: order.total,
        description: order.code,
        status: 'PENDING',
        expiredAt: order.paymentExpiresAt,
        returnUrl: resultUrl(order.code),
        cancelUrl: resultUrl(order.code),
      });
    }
  );

  test(
    'TC-03 sandbox PAY (webhook bật)',
    { tag: '@smoke' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      await admin.testSupport.setStockOk(S.pay, 20);
      const { api } = await customerApi(request, anonymous, testInfo);
      const order = await placePayos(api, S.pay);
      const oc = order.payosOrderCode;

      await test.step('action sai → 400 "Invalid request", link vẫn chờ', async () => {
        await anonymous.client.expectError(
          await anonymous.payment.sandboxAct(oc, { action: 'REFUND' }),
          400,
          M.invalidRequest
        );
        await anonymous.client.expectError(
          await anonymous.payment.sandboxAct(oc, {}),
          400,
          M.invalidRequest
        );
        expect(
          (await anonymous.client.expectOk(await anonymous.payment.sandboxGet(oc))).status
        ).toBe('PENDING');
      });

      const { redirectUrl } = await anonymous.payment.sandboxActOk(oc, 'PAY');
      expect(redirectUrl).toBe(`${resultUrl(order.code)}${redirectQuery(oc, false)}`);

      const paid = await orderNow(api, order.code);
      expect(paid.status).toBe('PLACED');
      expect(paid.paidTime).not.toBeNull();
      expect(paid.paymentRef).toMatch(SANDBOX_REF_RE);
      expect(await stockNow(anonymous, S.pay)).toBe(19);
      expect((await anonymous.client.expectOk(await anonymous.payment.sandboxGet(oc))).status).toBe(
        'PAID'
      );

      await anonymous.client.expectError(
        await anonymous.payment.sandboxAct(oc, 'PAY'),
        400,
        M.linkInactive
      );
    }
  );

  test(
    'TC-04 webhook đúng chữ ký + gọi lặp',
    { tag: '@smoke' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      await (await apiAs('admin')).testSupport.setStockOk(S.misc, 100);
      const { api } = await customerApi(request, anonymous, testInfo);
      const order = await placePayos(api, S.misc);
      const body = signed(order);

      const first = await anonymous.client.expectOk(await anonymous.payment.webhook(body));
      expect(first).toEqual({ orderCode: order.payosOrderCode, outcome: OUTCOME.paid });
      const afterFirst = await orderNow(api, order.code);
      expect(afterFirst.status).toBe('PLACED');
      expect(afterFirst.paymentRef).toBe(body.data.reference);
      expect(afterFirst.paidTime).not.toBeNull();

      expect(await webhookOutcome(anonymous, body)).toBe(OUTCOME.duplicate);
      const afterSecond = await orderNow(api, order.code);
      expect(afterSecond.paidTime).toBe(afterFirst.paidTime);
      expect(afterSecond.paymentRef).toBe(body.data.reference);
    }
  );

  test(
    'TC-05 webhook sai chữ ký',
    { tag: '@regression' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      await (await apiAs('admin')).testSupport.setStockOk(S.misc, 100);
      const { api } = await customerApi(request, anonymous, testInfo);
      const order = await placePayos(api, S.misc);

      const tampered = signed(order);
      tampered.data = { ...tampered.data, amount: order.total + 1000 };
      /** @type {[string, unknown][]} */
      const cases = [
        ['thiếu signature', { ...signed(order), signature: undefined }],
        ['signature "abc"', { ...signed(order), signature: 'abc' }],
        ['ký đúng rồi sửa data.amount', tampered],
        ['ký bằng khoá khác', webhookBody(order, { key: 'another-checksum-key' })],
        ['thiếu data', { ...signed(order), data: undefined }],
      ];
      for (const [name, body] of cases) {
        await test.step(name, async () => {
          await anonymous.client.expectError(
            await anonymous.payment.webhook(body),
            400,
            M.invalidSignature
          );
        });
      }
      expect((await orderNow(api, order.code)).status).toBe(STATUS_PENDING_PAYMENT);
    }
  );

  test(
    'TC-06 webhook bỏ qua: không có đơn / code khác "00"',
    { tag: '@regression' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      await (await apiAs('admin')).testSupport.setStockOk(S.misc, 100);
      const { api } = await customerApi(request, anonymous, testInfo);
      const order = await placePayos(api, S.misc);

      await test.step('(a) orderCode 123 (payOS gửi khi lưu URL webhook) → NOT_FOUND', async () => {
        const result = await anonymous.client.expectOk(
          await anonymous.payment.webhook(signed(order, { orderCode: 123 }))
        );
        expect(result).toEqual({ orderCode: 123, outcome: OUTCOME.notFound });
      });

      await test.step('(b) data.code "01" → IGNORED', async () => {
        expect(await webhookOutcome(anonymous, signed(order, { code: '01', desc: 'failed' }))).toBe(
          OUTCOME.ignored
        );
      });

      await test.step('(b) code ngoài "01" → IGNORED', async () => {
        expect(await webhookOutcome(anonymous, { ...signed(order), code: '01' })).toBe(
          OUTCOME.ignored
        );
      });

      expect((await orderNow(api, order.code)).status).toBe(STATUS_PENDING_PAYMENT);
    }
  );

  test(
    'TC-07 webhook sai số tiền',
    { tag: '@regression' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      await (await apiAs('admin')).testSupport.setStockOk(S.misc, 100);
      const { api } = await customerApi(request, anonymous, testInfo);
      const order = await placePayos(api, S.misc);

      expect(await webhookOutcome(anonymous, signed(order, { amount: order.total - 1000 }))).toBe(
        OUTCOME.amountMismatch
      );
      const now = await orderNow(api, order.code);
      expect(now).toMatchObject({
        status: STATUS_PENDING_PAYMENT,
        paidTime: null,
        paymentRef: null,
      });
    }
  );

  test(
    'TC-08 sandbox CANCEL → payment-check huỷ, hoàn kho',
    { tag: '@smoke' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      await admin.testSupport.setStockOk(S.sandboxCancel, 20);
      const { api } = await customerApi(request, anonymous, testInfo);
      const order = await placePayos(api, S.sandboxCancel);
      const oc = order.payosOrderCode;
      expect(await stockNow(anonymous, S.sandboxCancel)).toBe(19);

      const { redirectUrl } = await anonymous.payment.sandboxActOk(oc, 'CANCEL');
      expect(redirectUrl).toBe(`${resultUrl(order.code)}${redirectQuery(oc, true)}`);
      // CANCEL không gửi webhook (như payOS): đơn chỉ đổi khi hỏi cổng
      expect((await orderNow(api, order.code)).status).toBe(STATUS_PENDING_PAYMENT);

      const checked = await api.client.expectOk(await api.order.paymentCheck(order.id));
      expect(checked).toMatchObject({
        code: order.code,
        status: 'CANCELLED',
        cancelledBy: 'CUSTOMER',
        paidTime: null,
      });
      expect(checked.cancelledTime).not.toBeNull();
      expect(checked.items).toHaveLength(1);
      expect(await stockNow(anonymous, S.sandboxCancel)).toBe(20);

      await test.step('check lần nữa → không đổi, không hoàn kho thêm', async () => {
        const again = await api.client.expectOk(await api.order.paymentCheck(order.id));
        expect(again).toEqual(checked);
        expect(await stockNow(anonymous, S.sandboxCancel)).toBe(20);
      });
    }
  );

  test(
    'TC-09 payment-check: chờ / COD / người khác / không có',
    { tag: '@regression' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      await (await apiAs('admin')).testSupport.setStockOk(S.misc, 100);
      const a = await customerApi(request, anonymous, testInfo);
      const b = await customerApi(request, anonymous, testInfo);
      const pending = await placePayos(a.api, S.misc);
      const cod = await a.api.client.expectOk(
        await a.api.order.create(orderBody([{ sizeId: S.misc, quantity: 1 }]))
      );

      const p = await a.api.client.expectOk(await a.api.order.paymentCheck(pending.id));
      expect(p.status).toBe(STATUS_PENDING_PAYMENT);
      expect(p.items).toHaveLength(1);

      const c = await a.api.client.expectOk(await a.api.order.paymentCheck(cod.id));
      expect(c).toEqual(await orderNow(a.api, cod.code));
      expect(c.status).toBe('PLACED');

      await b.api.client.expectError(await b.api.order.paymentCheck(pending.id), 404, M.notFound);
      await a.api.client.expectError(await a.api.order.paymentCheck(999999), 404, M.notFound);
      await anonymous.client.expectError(await anonymous.order.paymentCheck(pending.id), 401);
    }
  );

  test(
    'TC-10 quá hạn → job huỷ (SYSTEM), hoàn kho',
    { tag: '@smoke' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      await admin.testSupport.setStockOk(S.expire, 20);
      const { api } = await customerApi(request, anonymous, testInfo);
      const order = await placePayos(api, S.expire);
      expect(await stockNow(anonymous, S.expire)).toBe(19);

      const expired = await admin.testSupport.expirePaymentOk(order.code);
      expect(expired.code).toBe(order.code);
      expect(epochSecondOf(expired.paymentExpiresAt)).toBeLessThan(
        epochSecondOf(order.paymentExpiresAt ?? '')
      );

      const run = await admin.testSupport.runPaymentExpiryOk();
      expect(run.checked).toBeGreaterThanOrEqual(1);
      expect(run.cancelled).toBeGreaterThanOrEqual(1);

      const now = await orderNow(api, order.code);
      expect(now).toMatchObject({ status: 'CANCELLED', cancelledBy: 'SYSTEM', paidTime: null });
      expect(await stockNow(anonymous, S.expire)).toBe(20);
      expect(
        (await anonymous.client.expectOk(await anonymous.payment.sandboxGet(order.payosOrderCode)))
          .status
      ).toBe('EXPIRED');
      await anonymous.client.expectError(
        await anonymous.payment.sandboxAct(order.payosOrderCode, 'PAY'),
        400,
        M.linkExpired
      );
    }
  );

  test(
    'TC-12 khách huỷ đơn chờ trả',
    { tag: '@smoke' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      await admin.testSupport.setStockOk(S.customerCancel, 20);
      const { api } = await customerApi(request, anonymous, testInfo);
      const order = await placePayos(api, S.customerCancel);
      expect(await stockNow(anonymous, S.customerCancel)).toBe(19);

      const cancelled = await api.client.expectOk(await api.order.cancel(order.id));
      expect(cancelled).toMatchObject({ status: 'CANCELLED', cancelledBy: 'CUSTOMER' });
      expect(await stockNow(anonymous, S.customerCancel)).toBe(20);

      await api.client.expectError(await api.order.cancel(order.id), 400, M.alreadyCancelled);
      expect(await stockNow(anonymous, S.customerCancel)).toBe(20);
      expect(
        (await anonymous.client.expectOk(await anonymous.payment.sandboxGet(order.payosOrderCode)))
          .status
      ).toBe('CANCELLED');
    }
  );

  test(
    'TC-14 validate phương thức + COD không đổi',
    { tag: '@regression' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      await (await apiAs('admin')).testSupport.setStockOk(S.misc, 100);
      const { api } = await customerApi(request, anonymous, testInfo);
      const items = [{ sizeId: S.misc, quantity: 1 }];

      for (const [name, overrides] of /** @type {[string, Record<string, unknown>][]} */ ([
        ['"payos" (chữ thường)', { paymentMethod: 'payos' }],
        ['"CARD"', { paymentMethod: 'CARD' }],
        ['thiếu paymentMethod', { paymentMethod: undefined }],
      ])) {
        await test.step(name, async () => {
          await api.client.expectError(
            await api.order.create(orderBody(items, overrides)),
            400,
            M.paymentMethod
          );
        });
      }
      await api.client.expectError(
        await api.order.create(orderBody([], { paymentMethod: PAYMENT_PAYOS })),
        400,
        M.emptyBag
      );

      const cod = await api.client.expectOk(await api.order.create(orderBody(items)));
      expect(cod).toMatchObject({
        status: 'PLACED',
        paymentMethod: 'COD',
        payosOrderCode: null,
        paymentUrl: null,
        paymentExpiresAt: null,
        paidTime: null,
        paymentRef: null,
      });
    }
  );

  test(
    'TC-15 quản trị với đơn chờ trả',
    { tag: '@regression' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      await admin.testSupport.setStockOk(S.misc, 100);
      const { api, customer } = await customerApi(request, anonymous, testInfo);
      const order = await placePayos(api, S.misc);

      const counts = await admin.client.expectOk(
        await admin.orderAdmin.statusCount({ keyword: customer.email })
      );
      expect(Object.keys(counts)).toEqual([
        'ALL',
        'PENDING_PAYMENT',
        'PLACED',
        'CONFIRMED',
        'SHIPPING',
        'DELIVERED',
        'CANCELLED',
      ]);
      expect(counts).toEqual({
        ALL: 1,
        PENDING_PAYMENT: 1,
        PLACED: 0,
        CONFIRMED: 0,
        SHIPPING: 0,
        DELIVERED: 0,
        CANCELLED: 0,
      });

      const page = await admin.client.expectOk(
        await admin.orderAdmin.list({ keyword: customer.email, status: STATUS_PENDING_PAYMENT })
      );
      expect(page.total).toBe(1);
      expect(page.items[0]).toMatchObject({
        code: order.code,
        status: STATUS_PENDING_PAYMENT,
        paymentMethod: PAYMENT_PAYOS,
        payosOrderCode: order.payosOrderCode,
      });

      await admin.client.expectError(
        await admin.orderAdmin.changeStatus(order.id, 'CONFIRMED'),
        400,
        M.cannotChange('Confirmed')
      );
      await admin.client.expectError(
        await admin.orderAdmin.changeStatus(order.id, 'CANCELLED'),
        400,
        M.cannotChange('Cancelled')
      );
      expect((await orderNow(api, order.code)).status).toBe(STATUS_PENDING_PAYMENT);
    }
  );

  test(
    'TC-18 nhiều webhook cùng lúc',
    { tag: '@regression' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      await (await apiAs('admin')).testSupport.setStockOk(S.misc, 100);
      const { api } = await customerApi(request, anonymous, testInfo);
      const order = await placePayos(api, S.misc);
      const body = signed(order);

      const outcomes = await Promise.all(
        Array.from({ length: 5 }, () => webhookOutcome(anonymous, body))
      );
      expect(outcomes.filter((o) => o === OUTCOME.paid)).toHaveLength(1);
      expect(outcomes.filter((o) => o === OUTCOME.duplicate)).toHaveLength(4);
      expect((await orderNow(api, order.code)).status).toBe('PLACED');
    }
  );

  test(
    'TC-19 webhook đua job hết hạn',
    { tag: '@regression' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      await admin.testSupport.setStockOk(S.race, 20);
      const { api } = await customerApi(request, anonymous, testInfo);
      const order = await placePayos(api, S.race);
      await admin.testSupport.expirePaymentOk(order.code);

      const [outcome] = await Promise.all([
        webhookOutcome(anonymous, signed(order)),
        admin.testSupport.runPaymentExpiryOk(),
      ]);
      const final = await orderNow(api, order.code);
      const stock = await stockNow(anonymous, S.race);
      // Chỉ một trong hai kết cục hợp lệ, không có trạng thái lẫn (đã trả mà vẫn hoàn kho, hoặc huỷ mà ghi paid_time)
      const actual = {
        status: final.status,
        cancelledBy: final.cancelledBy,
        paid: final.paidTime !== null,
        stock,
        outcome,
      };
      const won = {
        status: 'PLACED',
        cancelledBy: null,
        paid: true,
        stock: 19,
        outcome: OUTCOME.paid,
      };
      const lost = {
        status: 'CANCELLED',
        cancelledBy: 'SYSTEM',
        paid: false,
        stock: 20,
        outcome: OUTCOME.latePayment,
      };
      expect([won, lost]).toContainEqual(actual);
    }
  );
});

// Đổi cờ toàn cục của cổng / khẳng định số dashboard toàn cục → pha `@reset` (một worker, không test nào chạy song song).
test.describe('Thanh toán payOS — API cổng + dashboard @reset', () => {
  test.describe.configure({ mode: 'serial' });

  test.afterEach(async ({ apiAs }) => {
    const admin = await apiAs('admin');
    await admin.testSupport.setPaymentGatewayOk({ gateway: 'SANDBOX' });
  });

  test(
    'TC-11 không webhook: check + job ghi nhận đã trả',
    { tag: '@regression' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      const switched = await admin.testSupport.setPaymentGatewayOk({
        gateway: 'SANDBOX',
        sandboxWebhook: false,
      });
      expect(switched).toEqual({
        gateway: 'SANDBOX',
        previous: 'SANDBOX',
        sandboxDown: false,
        sandboxWebhook: false,
      });
      await admin.testSupport.setStockOk(S.misc, 100);
      await admin.testSupport.setStockOk(S.noWebhook, 20);
      const { api } = await customerApi(request, anonymous, testInfo);

      await test.step('P: PAY không gửi webhook → vẫn chờ; payment-check → PLACED', async () => {
        const p = await placePayos(api, S.misc);
        await anonymous.payment.sandboxActOk(p.payosOrderCode, 'PAY');
        expect((await orderNow(api, p.code)).status).toBe(STATUS_PENDING_PAYMENT);
        const checked = await api.client.expectOk(await api.order.paymentCheck(p.id));
        expect(checked.status).toBe('PLACED');
        expect(checked.paidTime).not.toBeNull();
        expect(checked.paymentRef).toMatch(SANDBOX_REF_RE);
      });

      await test.step('Q: PAY rồi quá hạn → job hỏi cổng thấy PAID, ghi nhận (không huỷ)', async () => {
        const q = await placePayos(api, S.noWebhook);
        await anonymous.payment.sandboxActOk(q.payosOrderCode, 'PAY');
        await admin.testSupport.expirePaymentOk(q.code);
        const run = await admin.testSupport.runPaymentExpiryOk();
        expect(run.paid).toBeGreaterThanOrEqual(1);
        const now = await orderNow(api, q.code);
        expect(now.status).toBe('PLACED');
        expect(now.paidTime).not.toBeNull();
        expect(await stockNow(anonymous, S.noWebhook)).toBe(19);
      });
    }
  );

  test(
    'TC-13 cổng sập → rollback',
    { tag: '@regression' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      await admin.testSupport.setStockOk(S.gatewayDown, 20);
      const { api } = await customerApi(request, anonymous, testInfo);
      const before = (await api.client.expectOk(await api.order.myList())).total;
      expect(
        await admin.testSupport.setPaymentGatewayOk({ gateway: 'SANDBOX', sandboxDown: true })
      ).toMatchObject({ gateway: 'SANDBOX', sandboxDown: true, sandboxWebhook: true });

      await api.client.expectError(
        await api.order.create(
          orderBody([{ sizeId: S.gatewayDown, quantity: 1 }], { paymentMethod: PAYMENT_PAYOS })
        ),
        502,
        M.gatewayDown
      );
      expect(await stockNow(anonymous, S.gatewayDown)).toBe(20);
      expect((await api.client.expectOk(await api.order.myList())).total).toBe(before);
    }
  );

  test(
    'TC-16 dashboard bỏ đơn chưa trả',
    { tag: '@regression' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      await admin.client.expectOk(await admin.testSupport.reset());
      await admin.testSupport.setStockOk(S.dashboard, 20);
      const { api } = await customerApi(request, anonymous, testInfo);

      const p = await placePayos(api, S.dashboard);
      await placePayos(api, S.dashboard);
      const r = await placePayos(api, S.dashboard);
      await anonymous.payment.sandboxActOk(p.payosOrderCode, 'PAY');
      await admin.testSupport.expirePaymentOk(r.code);
      await admin.testSupport.runPaymentExpiryOk();

      const s = await admin.dashboard.summaryOk({ days: 7 });
      expect(s).toMatchObject({ placedOrders: 1, cancelledOrders: 0, pendingOrders: 1 });
    }
  );

  test(
    'TC-17 test-support + sandbox 404',
    { tag: '@regression' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      const khach1 = await apiAs('khach1');
      await admin.testSupport.setStockOk(S.misc, 100);
      const { api } = await customerApi(request, anonymous, testInfo);

      await admin.client.expectError(
        await admin.testSupport.setPaymentGateway({ gateway: 'STRIPE' }),
        400,
        M.invalidGateway
      );
      await khach1.client.expectError(
        await khach1.testSupport.setPaymentGateway({ gateway: 'SANDBOX' }),
        403
      );
      await admin.client.expectError(
        await admin.testSupport.expirePayment(UNKNOWN_CODE),
        404,
        M.notFound
      );
      const cod = await api.client.expectOk(
        await api.order.create(orderBody([{ sizeId: S.misc, quantity: 1 }]))
      );
      await admin.client.expectError(
        await admin.testSupport.expirePayment(cod.code),
        400,
        M.invalidRequest
      );
      await anonymous.client.expectError(
        await anonymous.payment.sandboxGet(OVERDUE_ORDER_CODE),
        404,
        M.linkNotFound
      );

      const order = await placePayos(api, S.misc);

      await test.step('cổng PAYOS → mọi path sandbox 404', async () => {
        expect(await admin.testSupport.setPaymentGatewayOk({ gateway: 'PAYOS' })).toMatchObject({
          gateway: 'PAYOS',
          previous: 'SANDBOX',
        });
        await anonymous.client.expectError(
          await anonymous.payment.sandboxGet(order.payosOrderCode),
          404,
          M.linkNotFound
        );
        await anonymous.client.expectError(
          await anonymous.payment.sandboxAct(order.payosOrderCode, 'PAY'),
          404,
          M.linkNotFound
        );
        expect(await admin.testSupport.setPaymentGatewayOk({ gateway: 'SANDBOX' })).toMatchObject({
          gateway: 'SANDBOX',
          previous: 'PAYOS',
        });
      });

      expect(
        (await anonymous.client.expectOk(await anonymous.payment.sandboxGet(order.payosOrderCode)))
          .status
      ).toBe('PENDING');
    }
  );
});
