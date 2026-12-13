import { createApi } from '../../api/index.js';
import { orderBody } from '../../data/orders.js';
import { expect, test } from '../../fixtures/index.js';
import { newCustomer } from '../../utils/accounts.js';
import { uniqueTitle } from '../../utils/unique.js';

/**
 * Lát `sua-loi-csdl-tim-kiem` (plan/sua-loi-csdl-tim-kiem.md §5, §9 TC-01 → TC-11):
 * - #23 (BUG-04): `GlobalExceptionHandler` phân loại lỗi CSDL — tạm thời → 503 `SERVICE_BUSY`, ràng buộc → 400 như cũ,
 *   còn lại → 500 không lộ SQL. Lỗi thật do `POST /test-support/db-error` gây ra (`SIGNAL SQLSTATE` / bảng không tồn tại).
 * - #24 (BUG-17): từ khoá tìm kiếm quản trị hiểu `%` `_` theo nghĩa đen (`containsIgnoreCase`).
 * Pha thường: TC-01 → TC-08, TC-10 (phần người dùng / chức vụ), TC-11. Pha `@stock`: TC-09 + TC-10 phần đơn (tạo đơn).
 * TC-12 → TC-14 là JUnit (`GlobalExceptionHandlerTest`, `SearchConditionsTest`), TC-15 là chạy hồi quy.
 */

const BUSY = Object.freeze({
  code: 503,
  errorCode: 'SERVICE_BUSY',
  message: 'The system is busy. Please try again in a moment',
});
const INTERNAL = Object.freeze({
  code: 500,
  errorCode: 'INTERNAL_ERROR',
  message: 'Something went wrong. Please try again later',
});
const MASKED = /^Invalid (request|data)$/;
const EMAIL_EXISTS = 'This email is already registered.';
const FORBIDDEN_TEST_SUPPORT =
  "You don't have permission to perform this action. Path: /test-support/, Action: UPDATE";
const PASSWORD = 'Admin@123';
/** Size riêng của lát (không spec nào khác dùng), chỉ để có một đơn mã `DH…` ở TC-09. */
const ORDER_SIZE = 1801;

/** @typedef {import('../../api/index.js').Api} Api */
/** @typedef {Record<string, any>} Row */

/** Đuôi duy nhất dạng chữ thường không dấu, vd `lx3k9a1b2c`. */
const stamp = () => uniqueTitle('x').split(' ')[1];

/**
 * Mọi dòng có chứa `literal` ở ít nhất một trong các cột `keys`.
 * @param {Row[]} items
 * @param {string[]} keys
 * @param {string} literal
 */
function expectEveryContains(items, keys, literal) {
  const misses = items.filter((row) => !keys.some((k) => String(row[k] ?? '').includes(literal)));
  expect(
    misses.map((row) => keys.map((k) => row[k]).join(' | ')),
    `các dòng không chứa '${literal}'`
  ).toEqual([]);
}

test.describe('Sửa lỗi CSDL bị che — API', () => {
  test('TC-01 deadlock trả 503 SERVICE_BUSY', { tag: '@smoke' }, async ({ apiAs }) => {
    const admin = await apiAs('admin');
    const body = await admin.client.expectError(
      await admin.testSupport.dbError('DEADLOCK'),
      503,
      BUSY.message
    );
    expect(body).toMatchObject(BUSY);
    expect(body).not.toHaveProperty('error');
  });

  test(
    'TC-02 lock wait timeout trả 503 SERVICE_BUSY',
    { tag: '@regression' },
    async ({ apiAs }) => {
      const admin = await apiAs('admin');
      const body = await admin.client.expectError(
        await admin.testSupport.dbError('LOCK_TIMEOUT'),
        503,
        BUSY.message
      );
      expect(body).toMatchObject(BUSY);
      expect(body).not.toHaveProperty('error');
    }
  );

  test(
    'TC-03 vi phạm ràng buộc giữ nguyên 400 "Invalid data"',
    { tag: '@regression' },
    async ({ apiAs }) => {
      const admin = await apiAs('admin');
      const body = await admin.client.expectError(
        await admin.testSupport.dbError('CONSTRAINT'),
        400,
        'Invalid request'
      );
      expect(body).toMatchObject({ code: 400, errorCode: 'BAD_REQUEST', error: 'Invalid data' });
    }
  );

  test('TC-04 lỗi CSDL khác trả 500, không lộ SQL', { tag: '@regression' }, async ({ apiAs }) => {
    const admin = await apiAs('admin');
    const res = await admin.testSupport.dbError('OTHER');
    const text = await res.text();
    expect(text).not.toContain('test_support_missing_table');
    const body = JSON.parse(text);
    expect(res.status()).toBe(500);
    expect(body).toMatchObject(INTERNAL);
    expect(body).not.toHaveProperty('error');
  });

  test(
    'TC-05 db-error: kind sai, thiếu token, không phải operator',
    { tag: '@regression' },
    async ({ api: anonymous, apiAs }) => {
      const admin = await apiAs('admin');
      await admin.client.expectError(
        await admin.testSupport.dbError('FOO'),
        400,
        'Unknown kind: FOO'
      );
      await admin.client.expectError(await admin.testSupport.dbError(), 400, 'Unknown kind: null');
      await anonymous.client.expectError(
        await anonymous.testSupport.dbError('DEADLOCK'),
        401,
        'Please sign in'
      );
      const noaccess = await apiAs('noaccess');
      await noaccess.client.expectError(
        await noaccess.testSupport.dbError('DEADLOCK'),
        403,
        FORBIDDEN_TEST_SUPPORT
      );
    }
  );

  test(
    'TC-11 đăng ký trùng email đồng thời không còn 400 "Invalid data" (#13)',
    { tag: '@regression' },
    async ({ api: anonymous }, testInfo) => {
      const ROUNDS = 5;
      const PER_ROUND = 8;
      for (let round = 1; round <= ROUNDS; round++) {
        await test.step(`vòng ${round}: ${PER_ROUND} request cùng email`, async () => {
          const email = `qa-dbrace-${testInfo.project.name}-${round}-${stamp()}@nike.local`;
          const responses = await Promise.all(
            Array.from({ length: PER_ROUND }, (_, i) =>
              anonymous.account.register({ name: `QA DbRace ${i}`, email, plainPassword: PASSWORD })
            )
          );
          const outcomes = await Promise.all(
            responses.map(async (r) => {
              const body = await r.json().catch(() => null);
              return { status: r.status(), message: body?.message, error: body?.error };
            })
          );
          const masked = outcomes.filter(
            (o) => MASKED.test(o.message ?? '') || MASKED.test(o.error ?? '')
          );
          expect(masked, 'không còn lỗi CSDL bị che thành "Invalid …"').toEqual([]);
          expect(
            outcomes.filter((o) => o.status === 200),
            JSON.stringify(outcomes)
          ).toHaveLength(1);
          const others = outcomes
            .filter((o) => o.status !== 200)
            .filter(
              (o) =>
                !(o.status === 400 && o.message === EMAIL_EXISTS) &&
                !(o.status === 503 && o.message === BUSY.message)
            );
          expect(others, 'response khác 200 chỉ là "email đã đăng ký" hoặc 503').toEqual([]);
        });
      }
    }
  );
});

test.describe('Tìm kiếm quản trị hiểu % _ theo nghĩa đen — API', () => {
  test('TC-06 tìm người dùng với % và _', { tag: '@smoke' }, async ({ apiAs }) => {
    const admin = await apiAs('admin');
    const tail = stamp();
    const name = `AUTO-100% ${tail}`;
    const created = await admin.userAdmin.createOk({
      name,
      email: `qa-pct-${tail}@nike.local`,
      phone: null,
      roleId: 2,
      plainPassword: 'Staff@2026',
    });

    await test.step('"100% <stamp>" → đúng người vừa tạo', async () => {
      const page = await admin.userAdmin.listOk({ keyword: `100% ${tail}` });
      expect(page.total).toBe(1);
      expect(page.items[0]).toMatchObject({ id: created.id, name });
    });

    await test.step('"100_ <stamp>" → 0 dòng (_ không còn là ký tự đại diện)', async () => {
      const page = await admin.userAdmin.listOk({ keyword: `100_ ${tail}` });
      expect(page.total).toBe(0);
    });

    const all = await admin.userAdmin.listOk({ limit: 1 });
    for (const literal of ['%', '_']) {
      await test.step(`"${literal}" → chỉ dòng chứa '${literal}'`, async () => {
        const page = await admin.userAdmin.listOk({ keyword: literal, limit: 100 });
        expect(page.total).toBeLessThan(all.total);
        expectEveryContains(page.items, ['name', 'email', 'phone'], literal);
      });
    }
  });

  test('TC-07 tìm chức vụ với % và _', { tag: '@regression' }, async ({ apiAs }) => {
    const admin = await apiAs('admin');
    const tail = stamp();
    const role = await admin.role.create(`AUTO-50%_off-${tail}`);
    try {
      const names = async (/** @type {string} */ keyword) =>
        (await admin.client.expectOk(await admin.role.list({ keyword, limit: 50 }))).items.map(
          (/** @type {Row} */ r) => r.name
        );
      expect(await names(`50%_off-${tail}`)).toEqual([role.name]);
      expect(await names(`50__off-${tail}`)).toEqual([]);
      expect(await names(`50%%off-${tail}`)).toEqual([]);
    } finally {
      await admin.role.delete(role.id);
    }
  });

  test('TC-08 tìm module / resource với _ và %', { tag: '@regression' }, async ({ apiAs }) => {
    const admin = await apiAs('admin');
    /** @param {string} keyword */
    const resources = async (keyword) =>
      admin.client.expectOk(await admin.resource.list({ keyword, limit: 200 }));
    /** @param {string} keyword */
    const modules = async (keyword) =>
      admin.client.expectOk(await admin.resource.listModules({ keyword, limit: 200 }));

    await test.step('"_" → chỉ dòng có gạch dưới thật (vẫn có SHOP_ORDER)', async () => {
      const resPage = await resources('_');
      expectEveryContains(resPage.items, ['name', 'code', 'uri'], '_');
      expect(resPage.items.map((/** @type {Row} */ r) => r.code)).toContain('SHOP_ORDER');

      const modPage = await modules('_');
      expectEveryContains(modPage.items, ['name', 'code'], '_');
    });

    await test.step('"%" → 0 dòng (dữ liệu mẫu không có ký tự %)', async () => {
      expect((await resources('%')).total).toBe(0);
      expect((await modules('%')).total).toBe(0);
    });
  });

  test(
    'TC-10 từ khoá thường vẫn tìm đúng (người dùng, chức vụ)',
    { tag: '@regression' },
    async ({ apiAs }) => {
      const admin = await apiAs('admin');
      const users = await admin.userAdmin.listOk({ keyword: 'ADMIN@NIKE' });
      expect(users.items.map((/** @type {Row} */ u) => u.email)).toContain('admin@nike.local');
      const roles = await admin.client.expectOk(
        await admin.role.list({ keyword: 'administrator' })
      );
      expect(roles.items.map((/** @type {Row} */ r) => r.name)).toContain('Administrator');
    }
  );
});

test.describe('Tìm đơn quản trị hiểu _ theo nghĩa đen — API @stock', () => {
  test(
    'TC-09 tìm đơn với "D_" không còn khớp mọi mã DH… (kèm TC-10 phần đơn)',
    { tag: '@regression' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      await admin.testSupport.setStockOk(ORDER_SIZE, 50);
      const customer = await newCustomer(anonymous, testInfo, {
        prefix: 'dbsearch',
        name: 'QA Db Search',
      });
      const shopper = createApi(request, customer.token);
      const order = await shopper.client.expectOk(
        await shopper.order.create(orderBody([{ sizeId: ORDER_SIZE, quantity: 1 }]))
      );
      expect(order.code).toMatch(/^DH\d+$/);

      const dh = await admin.client.expectOk(await admin.orderAdmin.list({ keyword: 'DH' }));
      expect(dh.total).toBeGreaterThanOrEqual(1);

      const wildcard = await admin.client.expectOk(await admin.orderAdmin.list({ keyword: 'D_' }));
      expect(wildcard.total).toBe(0);
      const counts = await admin.client.expectOk(
        await admin.orderAdmin.statusCount({ keyword: 'D_' })
      );
      expect(counts.ALL).toBe(0);

      await test.step('TC-10: mã đơn đầy đủ → đúng 1 đơn', async () => {
        const exact = await admin.client.expectOk(
          await admin.orderAdmin.list({ keyword: order.code })
        );
        expect(exact.items.map((/** @type {Row} */ o) => o.code)).toEqual([order.code]);
      });
    }
  );
});
