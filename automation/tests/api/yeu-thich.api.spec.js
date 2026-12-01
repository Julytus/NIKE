import { createApi } from '../../api/index.js';
import { imageSuffixOf } from '../../data/seed-products.js';
import { expect, test } from '../../fixtures/index.js';
import { newCustomer } from '../../utils/accounts.js';

/**
 * Lát `yeu-thich` (plan/yeu-thich.md §5, §9 TC-01 → TC-06): API yêu thích của khách đã đăng nhập
 * `GET /favorite/my-list`, `POST /favorite/add`, `POST /favorite/remove`.
 * - TC-01 → TC-05 ở pha thường: chỉ ghi bảng `favorite` của khách mới (`newCustomer`), không đổi tồn kho / danh mục.
 * - TC-06 nằm trong describe `@stock` vì phải ẩn / xuất bản giày (sản phẩm QA tạo bằng `ProductAdminApi`).
 * Giày dùng (đang PUBLISHED): 1 "Nike Air Force 1 '07", 14 "Nike Alphafly 4", 24 "Air Jordan 1 Low SE 'Magic Ball'";
 * giày ẩn: 31. Thứ tự `my-list` là `created_time DESC, id DESC` nên thêm liên tiếp trong cùng một giây vẫn xác định.
 */

const AF1 = 1;
const ALPHAFLY = 14;
const MAGIC_BALL = 24;
const HIDDEN = 31;
const NOT_FOUND = 'Product not found';
const MALFORMED = 'Malformed request body';
const NOT_ALLOWED = 'HTTP method not supported';
const INVALID_TOKEN = 'abc.def.ghi';

/** @typedef {import('../../api/index.js').Api} Api */

/** Id các giày của kết quả `my-list`. @param {{ id: number }[]} list */
const idsOf = (list) => list.map((p) => p.id);

/**
 * Khách mới + API client mang token của khách đó.
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {Api} anonymous
 * @param {import('@playwright/test').TestInfo} testInfo
 */
async function customerApi(request, anonymous, testInfo) {
  const customer = await newCustomer(anonymous, testInfo, { prefix: 'fav', name: 'QA Favourite' });
  return { customer, api: createApi(request, customer.token) };
}

test.describe('Yêu thích — API', () => {
  test(
    'TC-01 thêm + danh sách',
    { tag: '@smoke' },
    async ({ request, api: anonymous }, testInfo) => {
      const { api } = await customerApi(request, anonymous, testInfo);
      const me = await api.client.expectOk(await api.account.me());

      const rows = await api.favorite.addAll([AF1, ALPHAFLY, MAGIC_BALL]);
      expect(rows.map((r) => r.productId)).toEqual([AF1, ALPHAFLY, MAGIC_BALL]);
      for (const row of rows) {
        expect(row.userId).toBe(me.id);
        expect(row.id).toBeGreaterThan(0);
        expect(row.createdTime).toBeTruthy();
      }

      const list = await api.client.expectOk(await api.favorite.myList());
      expect(idsOf(list)).toEqual([MAGIC_BALL, ALPHAFLY, AF1]);
      const magic = list[0];
      expect(magic).toMatchObject({
        slug: 'air-jordan-1-low-se-magic-ball',
        name: "Air Jordan 1 Low SE 'Magic Ball'",
        subtitle: expect.any(String),
        price: 3669000,
        status: 'PUBLISHED',
      });
      expect(magic.imageUrl).toMatch(/^https?:\/\//);
      expect(magic.imageUrl.endsWith(imageSuffixOf('air-jordan-1-low-se-magic-ball'))).toBe(true);
      expect(magic.favoritedTime).toBeTruthy();
      expect(magic.description ?? null).toBeNull();
      expect(magic.sizes ?? null).toBeNull();

      // add lần hai: trả dòng cũ (cùng id và createdTime), danh sách không đổi
      const again = await api.client.expectOk(await api.favorite.add(AF1));
      expect(again.id).toBe(rows[0].id);
      expect(again.createdTime).toBe(rows[0].createdTime);
      expect(idsOf(await api.client.expectOk(await api.favorite.myList()))).toEqual([
        MAGIC_BALL,
        ALPHAFLY,
        AF1,
      ]);
    }
  );

  test(
    'TC-02 bỏ yêu thích',
    { tag: '@regression' },
    async ({ request, api: anonymous }, testInfo) => {
      const { api } = await customerApi(request, anonymous, testInfo);
      await api.favorite.addAll([AF1, ALPHAFLY]);

      expect(await api.client.expectOk(await api.favorite.remove(ALPHAFLY))).toBe(true);
      expect(idsOf(await api.client.expectOk(await api.favorite.myList()))).toEqual([AF1]);

      // gọi lặp và productId không tồn tại vẫn 200 true
      expect(await api.client.expectOk(await api.favorite.remove(ALPHAFLY))).toBe(true);
      expect(await api.client.expectOk(await api.favorite.remove(999999))).toBe(true);
      expect(idsOf(await api.client.expectOk(await api.favorite.myList()))).toEqual([AF1]);
    }
  );

  test('TC-03 lỗi thêm', { tag: '@regression' }, async ({ request, api: anonymous }, testInfo) => {
    const { api } = await customerApi(request, anonymous, testInfo);
    const cases = /** @type {[string, unknown, number, string][]} */ ([
      ['productId không tồn tại', 999999, 404, NOT_FOUND],
      ['giày ẩn (id 31)', HIDDEN, 404, NOT_FOUND],
      ['body {}', {}, 404, NOT_FOUND],
      ['productId null', { productId: null }, 404, NOT_FOUND],
      ['productId sai kiểu', { productId: 'abc' }, 400, MALFORMED],
      ['body là chuỗi', 'x', 400, MALFORMED],
    ]);
    for (const [label, body, status, message] of cases) {
      await test.step(label, async () => {
        await api.client.expectError(await api.favorite.add(body), status, message);
      });
    }
    await test.step('remove: productId sai kiểu', async () => {
      await api.client.expectError(await api.favorite.remove({ productId: 'abc' }), 400, MALFORMED);
    });
    await test.step('GET vào add / remove', async () => {
      await api.client.expectError(await api.favorite.addWithGet(), 405, NOT_ALLOWED);
      await api.client.expectError(await api.favorite.removeWithGet(), 405, NOT_ALLOWED);
    });
    expect(await api.client.expectOk(await api.favorite.myList())).toEqual([]);
  });

  test(
    'TC-04 cô lập theo người dùng + đăng nhập',
    { tag: '@regression' },
    async ({ request, api: anonymous }, testInfo) => {
      const a = await customerApi(request, anonymous, testInfo);
      const b = await customerApi(request, anonymous, testInfo);
      await a.api.client.expectOk(await a.api.favorite.add(AF1));

      expect(await b.api.client.expectOk(await b.api.favorite.myList())).toEqual([]);
      expect(await b.api.client.expectOk(await b.api.favorite.remove(AF1))).toBe(true);
      expect(idsOf(await a.api.client.expectOk(await a.api.favorite.myList()))).toEqual([AF1]);

      const guest = createApi(request);
      await guest.client.expectError(await guest.favorite.myList(), 401, 'Please sign in');
      await guest.client.expectError(await guest.favorite.add(AF1), 401, 'Please sign in');
      await guest.client.expectError(await guest.favorite.remove(AF1), 401, 'Please sign in');

      const forged = createApi(request, INVALID_TOKEN);
      await forged.client.expectError(
        await forged.favorite.add(AF1),
        401,
        'Invalid or tampered token'
      );
    }
  );

  test(
    'TC-05 thêm đồng thời',
    { tag: '@regression' },
    async ({ request, api: anonymous }, testInfo) => {
      const { api } = await customerApi(request, anonymous, testInfo);
      const results = await Promise.all(
        Array.from({ length: 5 }, async () =>
          api.client.expectOk(await api.favorite.add(MAGIC_BALL))
        )
      );
      expect(new Set(results.map((r) => r.id)).size).toBe(1);
      expect(results.every((r) => r.productId === MAGIC_BALL)).toBe(true);
      const list = await api.client.expectOk(await api.favorite.myList());
      expect(idsOf(list)).toEqual([MAGIC_BALL]);
    }
  );
});

test.describe('Yêu thích — giày ẩn / xuất bản lại @stock', () => {
  test(
    'TC-06 giày bị ẩn rồi xuất bản lại',
    { tag: '@regression' },
    async ({ request, api: anonymous, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      const { api } = await customerApi(request, anonymous, testInfo);
      const product = await admin.productAdmin.createQaProduct(
        testInfo,
        {},
        { images: ['png'], publish: true }
      );
      try {
        await api.favorite.addAll([product.id, AF1]);
        const before = await api.client.expectOk(await api.favorite.myList());
        expect(idsOf(before)).toEqual([AF1, product.id]);
        const originalTime = before[1].favoritedTime;
        expect(originalTime).toBeTruthy();

        await admin.client.expectOk(await admin.productAdmin.changeStatus(product.id, 'HIDDEN'));
        expect(idsOf(await api.client.expectOk(await api.favorite.myList()))).toEqual([AF1]);
        await api.client.expectError(await api.favorite.add(product.id), 404, NOT_FOUND);

        await admin.client.expectOk(await admin.productAdmin.changeStatus(product.id, 'PUBLISHED'));
        const back = await api.client.expectOk(await api.favorite.myList());
        expect(idsOf(back)).toEqual([AF1, product.id]);
        expect(back[1].favoritedTime).toBe(originalTime);
      } finally {
        await admin.productAdmin.hideQuietly(product.id);
      }
    }
  );
});
