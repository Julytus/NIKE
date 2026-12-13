import { createApi } from '../../api/index.js';
import { USER_MESSAGES as M } from '../../data/user-admin.js';
import { expect, test } from '../../fixtures/index.js';

/**
 * Lát `du-lieu-demo` (plan/du-lieu-demo.md §5.3, §9 TC-01 → TC-07): `POST /test-support/demo-data` nạp lại dữ liệu
 * mẫu rồi sinh 36 khách `@example.com`, 180 đơn, yêu thích (tất định). Gọi `reset` bên trong nên toàn bộ file ở pha
 * `@reset` (một worker, project `api`). Cuối file nạp lại demo để DB local còn dữ liệu trình diễn.
 * TC-08 → TC-11 là JUnit (`DemoDataGeneratorTest`, `DemoDataRunnerTest`), TC-12 → TC-14 là chạy tay / hồi quy.
 */

const DEMO_DOMAIN = '@example.com';
const PASSWORD = 'Admin@123';
const CUSTOMERS = 36;
const ORDERS = 180;
const STATUSES = ['PLACED', 'CONFIRMED', 'SHIPPING', 'DELIVERED', 'CANCELLED'];
const FREE_SHIPPING_THRESHOLD = 5_000_000;
const SHIPPING_FEE = 30_000;
const FORBIDDEN_TEST_SUPPORT =
  "You don't have permission to perform this action. Path: /test-support/, Action: UPDATE";

/** @typedef {import('../../api/index.js').Api} Api */
/** @typedef {Record<string, any>} Order */

/** @param {Api} admin */
async function loadDemo(admin) {
  return admin.client.expectOk(await admin.testSupport.demoData());
}

/** Mọi đơn của khách demo (một trang, `limit` tối đa 200). @param {Api} admin @returns {Promise<Order[]>} */
async function demoOrders(admin) {
  const page = await admin.client.expectOk(
    await admin.orderAdmin.list({ keyword: DEMO_DOMAIN, limit: 200 })
  );
  expect(page.items, 'một trang đủ mọi đơn demo').toHaveLength(page.total);
  return page.items;
}

/** Mọi khách demo. @param {Api} admin */
async function demoCustomers(admin) {
  return admin.userAdmin.listOk({ keyword: DEMO_DOMAIN, limit: 100 });
}

/** `yyyy-MM-ddTHH:mm:ss` (giờ server) → số mili giây, null giữ null. @param {string | null} value */
const ms = (value) => (value == null ? null : new Date(value).getTime());

/**
 * Bất biến tiền + mốc thời gian của một đơn (plan §5.2). `now` là mốc so sánh "không ở tương lai".
 * @param {Order} order
 * @param {number} now
 */
function expectConsistentOrder(order, now) {
  const tag = `đơn ${order.code} (${order.status})`;
  expect(order.code, tag).toMatch(/^DH\d{10}$/);
  expect(STATUSES, tag).toContain(order.status);
  expect(order.shippingFee, tag).toBe(order.subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE);
  expect(order.total, tag).toBe(order.subtotal + order.shippingFee);

  const created = ms(order.createdTime);
  const steps = [order.confirmedTime, order.shippedTime, order.deliveredTime].map(ms);
  let previous = /** @type {number} */ (created);
  for (const step of steps) {
    if (step == null) continue;
    expect(step, `${tag}: mốc tăng dần`).toBeGreaterThanOrEqual(previous);
    previous = step;
  }
  expect(
    Math.max(previous, ms(order.cancelledTime) ?? 0),
    `${tag}: không có mốc ở tương lai`
  ).toBeLessThanOrEqual(now);

  switch (order.status) {
    case 'DELIVERED':
      expect(
        steps.every((s) => s != null),
        `${tag}: đủ 3 mốc`
      ).toBe(true);
      break;
    case 'SHIPPING':
      expect([steps[0], steps[1]].every((s) => s != null) && steps[2] == null, tag).toBe(true);
      break;
    case 'CONFIRMED':
      expect(steps[0] != null && steps[1] == null && steps[2] == null, tag).toBe(true);
      break;
    case 'PLACED':
      expect(
        steps.every((s) => s == null),
        tag
      ).toBe(true);
      break;
    case 'CANCELLED':
      expect(order.cancelledTime, tag).not.toBeNull();
      expect(['CUSTOMER', 'STORE'], tag).toContain(order.cancelledBy);
      expect(ms(order.cancelledTime), tag).toBeGreaterThanOrEqual(created ?? 0);
      if (order.cancelledBy === 'CUSTOMER') expect(order.confirmedTime, tag).toBeNull();
      else expect(order.confirmedTime, tag).not.toBeNull();
      expect(order.shippedTime, tag).toBeNull();
      expect(order.deliveredTime, tag).toBeNull();
      break;
    default:
      break;
  }
  if (order.status !== 'CANCELLED') expect(order.cancelledTime, tag).toBeNull();
}

test.describe('Dữ liệu demo — API @reset', () => {
  test('TC-01 nạp demo trả tóm tắt đúng và tất định', { tag: '@regression' }, async ({ apiAs }) => {
    const admin = await apiAs('admin');
    const first = await loadDemo(admin);
    const second = await loadDemo(admin);

    expect(first).toMatchObject({ customers: CUSTOMERS, lockedCustomers: 2, orders: ORDERS });
    expect(Object.keys(first.byStatus).sort()).toEqual([...STATUSES].sort());
    expect(STATUSES.reduce((sum, s) => sum + first.byStatus[s], 0)).toBe(ORDERS);
    expect(first.byStatus.DELIVERED).toBeGreaterThanOrEqual(100);
    expect(first.byStatus.CANCELLED).toBeGreaterThanOrEqual(10);
    expect(first.favorites).toBeGreaterThanOrEqual(80);
    expect(first.favorites).toBeLessThanOrEqual(160);
    expect(first.deliveredRevenue).toBeGreaterThan(0);
    expect(first.seededAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/);

    expect(
      { ...second, seededAt: null },
      'hai lần nạp liên tiếp ra cùng số liệu (trừ seededAt)'
    ).toEqual({ ...first, seededAt: null });
  });

  test(
    'TC-02 khách demo giống thật, nạp lại không tạo trùng',
    { tag: '@regression' },
    async ({ apiAs }) => {
      const admin = await apiAs('admin');
      await loadDemo(admin);
      await loadDemo(admin);
      const page = await demoCustomers(admin);

      expect(page.total, 'không nhân đôi khách khi nạp lại').toBe(CUSTOMERS);
      expect(page.items).toHaveLength(CUSTOMERS);
      const withDiacritics = page.items.filter((/** @type {any} */ u) => /[À-ỹ]/.test(u.name));
      expect(withDiacritics.length, 'tên tiếng Việt có dấu').toBeGreaterThanOrEqual(30);
      for (const u of page.items) {
        expect(u.email, u.name).toMatch(/^[a-z]+\.[a-z]+\d{2}\d*@example\.com$/);
        expect(u.phone, u.email).toMatch(/^0\d{9}$/);
      }
      expect(
        new Set(page.items.map((/** @type {any} */ u) => u.phone)).size,
        'SĐT đôi một khác'
      ).toBe(CUSTOMERS);
      expect(page.items.filter((/** @type {any} */ u) => u.active === 0)).toHaveLength(2);
    }
  );

  test(
    'TC-03 đơn demo nhất quán tiền và mốc thời gian',
    { tag: '@regression' },
    async ({ apiAs }) => {
      const admin = await apiAs('admin');
      const summary = await loadDemo(admin);
      const now = Date.now() + 60_000; // lệch đồng hồ máy test / server tối đa 1 phút
      const orders = await demoOrders(admin);

      expect(orders).toHaveLength(ORDERS);
      expect(new Set(orders.map((o) => o.code)).size, 'mã đơn đôi một khác').toBe(ORDERS);
      expect(orders.filter((o) => o.status === 'PENDING_PAYMENT')).toEqual([]);
      for (const order of orders) expectConsistentOrder(order, now);

      const counts = await admin.client.expectOk(
        await admin.orderAdmin.statusCount({ keyword: DEMO_DOMAIN })
      );
      expect(counts).toMatchObject({ ALL: ORDERS, ...summary.byStatus });

      // Chi tiết: 2 đơn mỗi trạng thái (nếu có) + 2 đơn PAYOS.
      const picks = [
        ...STATUSES.flatMap((s) => orders.filter((o) => o.status === s).slice(0, 2)),
        ...orders.filter((o) => o.paymentMethod === 'PAYOS').slice(0, 2),
      ];
      expect(picks.length).toBeGreaterThanOrEqual(8);
      for (const picked of picks) {
        const detail = await admin.client.expectOk(await admin.orderAdmin.detail(picked.code));
        const tag = `đơn ${detail.code}`;
        expect(detail.items.length, tag).toBeGreaterThanOrEqual(1);
        expect(detail.items.length, tag).toBeLessThanOrEqual(3);
        for (const item of detail.items) {
          expect(item.lineTotal, tag).toBe(item.unitPrice * item.quantity);
          expect([1, 2], tag).toContain(item.quantity);
          expect(item.productSlug, tag).toEqual(expect.any(String));
          expect(item.sizeLabel, tag).toEqual(expect.any(String));
        }
        expect(
          new Set(detail.items.map((/** @type {any} */ i) => i.sizeId)).size,
          `${tag}: không trùng size`
        ).toBe(detail.items.length);
        expect(detail.subtotal, tag).toBe(
          detail.items.reduce((/** @type {number} */ s, /** @type {any} */ i) => s + i.lineTotal, 0)
        );
        expect(detail.itemCount, tag).toBe(
          detail.items.reduce((/** @type {number} */ s, /** @type {any} */ i) => s + i.quantity, 0)
        );
        expect(detail.customerEmail, tag).toMatch(/@example\.com$/);
      }
    }
  );

  test('TC-04 dashboard có số sau khi nạp demo', { tag: '@regression' }, async ({ apiAs }) => {
    const admin = await apiAs('admin');
    await loadDemo(admin);

    const month = await admin.client.expectOk(await admin.dashboard.summary({ days: 30 }));
    expect(month.revenue).toBeGreaterThan(0);
    expect(month.deliveredOrders).toBeGreaterThanOrEqual(10);
    expect(
      month.daily.filter((/** @type {any} */ d) => d.revenue > 0).length
    ).toBeGreaterThanOrEqual(15);
    expect(month.topProducts).toHaveLength(5);
    const quantities = month.topProducts.map((/** @type {any} */ p) => p.quantity);
    expect(quantities).toEqual([...quantities].sort((x, y) => y - x));

    const week = await admin.client.expectOk(await admin.dashboard.summary({ days: 7 }));
    expect(week.revenue).toBeGreaterThan(0);
  });

  test(
    'TC-05 khách demo đăng nhập, thấy đơn và yêu thích của mình; khách bị khoá không vào được',
    { tag: '@regression' },
    async ({ api: anonymous, apiAs, request }) => {
      const admin = await apiAs('admin');
      await loadDemo(admin);
      const customers = (await demoCustomers(admin)).items;
      const orders = await demoOrders(admin);

      /** @type {Map<string, number>} */
      const perEmail = new Map();
      for (const o of orders)
        perEmail.set(o.customerEmail, (perEmail.get(o.customerEmail) ?? 0) + 1);
      const active = customers.filter((/** @type {any} */ u) => u.active === 1);
      for (const u of active)
        expect(perEmail.get(u.email) ?? 0, `${u.email} có ≥ 1 đơn`).toBeGreaterThan(0);

      const top = [...active].sort(
        (/** @type {any} */ x, /** @type {any} */ y) =>
          (perEmail.get(y.email) ?? 0) - (perEmail.get(x.email) ?? 0)
      )[0];
      const login = await anonymous.client.expectOk(
        await anonymous.auth.login({ email: top.email, password: PASSWORD })
      );
      const own = createApi(request, login.token);
      const mine = await own.client.expectOk(await own.order.myList({ limit: 100 }));
      expect(mine.total).toBe(perEmail.get(top.email));
      const favorites = await own.client.expectOk(await own.favorite.myList());
      expect(favorites.length).toBeLessThanOrEqual(8);

      const locked = customers.find((/** @type {any} */ u) => u.active === 0);
      await anonymous.client.expectError(
        await anonymous.auth.login({ email: locked.email, password: PASSWORD }),
        403,
        M.locked
      );
    }
  );

  test(
    'TC-06 tồn kho và tài khoản seed không bị đụng',
    { tag: '@regression' },
    async ({ apiAs }) => {
      const admin = await apiAs('admin');
      const before = await admin.client.expectOk(await admin.testSupport.reset());
      await loadDemo(admin);
      const after = await admin.client.expectOk(await admin.testSupport.summary());

      expect(after.totalStock).toBe(before.totalStock);
      expect(after.outOfStockSizes).toBe(before.outOfStockSizes);
      const seeded = await admin.client.expectOk(
        await admin.orderAdmin.list({ keyword: 'khach1@nike.local' })
      );
      expect(seeded.total).toBe(0);
    }
  );

  test(
    'TC-07 reset xoá đơn demo, giữ khách; demo-data cần quyền operator',
    { tag: '@regression' },
    async ({ api: anonymous, apiAs }) => {
      const admin = await apiAs('admin');
      await loadDemo(admin);
      await admin.client.expectOk(await admin.testSupport.reset());

      const orders = await admin.client.expectOk(
        await admin.orderAdmin.list({ keyword: DEMO_DOMAIN })
      );
      expect(orders.total).toBe(0);
      expect((await demoCustomers(admin)).total).toBe(CUSTOMERS);

      await anonymous.client.expectError(
        await anonymous.testSupport.demoData(),
        401,
        'Please sign in'
      );
      const noaccess = await apiAs('noaccess');
      await noaccess.client.expectError(
        await noaccess.testSupport.demoData(),
        403,
        FORBIDDEN_TEST_SUPPORT
      );

      // Để DB local còn dữ liệu trình diễn sau khi chạy test.
      expect((await loadDemo(admin)).orders).toBe(ORDERS);
    }
  );
});
