import { orderBody } from '../../data/orders.js';
import invalid from '../../data/product-admin-invalid.json' with { type: 'json' };
import { imageFile, qaProduct } from '../../data/product-admin.js';
import {
  seedBySlug,
  seedCategories,
  seedProducts,
  sizeIdOf,
  stockOf,
  totalStockOf,
} from '../../data/seed-products.js';
import { expect, test } from '../../fixtures/index.js';
import { sleep } from '../../utils/network.js';

/**
 * Lát `quan-ly-giay` (plan/quan-ly-giay.md §5, §9 TC-01 → TC-15): API quản trị sản phẩm `/product/list|get|update|
 * image/upload|image/update|change-status` (resource `PRODUCT`).
 * - Describe đọc (TC-01 → TC-04) chạy ở pha thường: không ghi gì.
 * - Describe `@stock` (TC-05 → TC-15) ghi dữ liệu: sản phẩm QA luôn thuộc Football, tên bắt đầu "QA ", và được ẩn lại
 *   ở cuối test (plan §7.1 bước 4, §11 câu 5). TC-14 / TC-15 dùng sản phẩm 27 / 26 (không test @stock nào khác dùng)
 *   thay vì 1 / 24 như plan để không giẫm lên dat-hang chạy song song (plan §12).
 */

const NOT_FOUND = 'Not found';
const MISSING_ID = 'Missing required parameter: id';
const forbidden = (/** @type {string} */ action) =>
  `You don't have permission to perform this action. Path: /product/, Action: ${action}`;

/** @typedef {import('../../api/index.js').Api} Api */

/** Tên danh mục theo slug trong seed. @param {string} slug */
const categoryNameOf = (slug) => seedCategories.find((c) => c.slug === slug)?.name;

/**
 * Body sửa sản phẩm đã có: đủ các field sửa được của `p` (như form luôn gửi đủ), `overrides` ghi đè.
 * @param {Record<string, any>} p sản phẩm từ `get`
 * @param {Record<string, unknown>} [overrides]
 */
function editBody(p, overrides = {}) {
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    styleCode: p.styleCode,
    subtitle: p.subtitle,
    categoryId: p.categoryId,
    gender: p.gender,
    description: p.description,
    price: p.price,
    salePrice: p.salePrice,
    badge: p.badge,
    ...overrides,
  };
}

/** Nhãn size dạng chuỗi của danh sách size. @param {Record<string, any>[]} sizes */
const labelsOf = (sizes) => sizes.map((s) => s.sizeLabel);

/** Giờ Việt Nam (UTC+7) của lúc này, dạng mili giây "coi như UTC" để so với `createdTime` không có múi giờ. */
const vnNow = () => Date.now() + 7 * 3600 * 1000;
const asVn = (/** @type {string} */ localDateTime) => Date.parse(`${localDateTime}Z`);

test.describe('Quản lý giày — API đọc', () => {
  test('TC-01 danh sách mặc định', { tag: '@smoke' }, async ({ apiAs }) => {
    const admin = await apiAs('admin');
    const result = await admin.client.expectOk(await admin.productAdmin.list());

    expect(result.total).toBe(31);
    expect(result.page).toBe(1);
    expect(result.items).toHaveLength(10);
    for (const item of result.items) {
      const seed = seedProducts.find((p) => p.id === item.id);
      expect(seed, `sản phẩm ${item.id} có trong products.json`).toBeDefined();
      if (!seed) continue;
      expect(item.categoryName).toBe(categoryNameOf(seed.category));
      expect(item.imageCount).toBe(5);
      expect(String(item.imageUrl)).toMatch(new RegExp(`/products/${seed.slug}/1\\.webp$`));
      expect(item.totalStock).toBe(totalStockOf(seed));
      expect(item.status).toBe(seed.status);
      // `images` / `sizes` chỉ có ở `get`: ở danh sách vắng mặt (NON_NULL) → đọc ra null
      expect(item.images ?? null).toBeNull();
      expect(item.sizes ?? null).toBeNull();
    }
    // Thứ tự: updatedTime giảm dần; bằng nhau thì id giảm dần
    for (let i = 1; i < result.items.length; i += 1) {
      const a = result.items[i - 1];
      const b = result.items[i];
      const ordered =
        a.updatedTime > b.updatedTime || (a.updatedTime === b.updatedTime && a.id > b.id);
      expect(ordered, `${a.id} (${a.updatedTime}) phải đứng trước ${b.id} (${b.updatedTime})`).toBe(
        true
      );
    }
  });

  /** @type {{ name: string, query: Record<string, string | number>, total: number, ids?: number[], count?: number, page?: number }[]} */
  const filterCases = [
    { name: 'keyword "air force"', query: { keyword: 'air force' }, total: 1, ids: [1] },
    { name: 'keyword theo style code "cw2288"', query: { keyword: 'cw2288' }, total: 1, ids: [1] },
    {
      name: 'keyword có khoảng trắng, hoa thường',
      query: { keyword: '  AIR FORCE  ' },
      total: 1,
      ids: [1],
    },
    { name: 'status HIDDEN', query: { status: 'HIDDEN' }, total: 1, ids: [31] },
    { name: 'categoryId 5 (Football)', query: { categoryId: 5 }, total: 2 },
    {
      name: 'categoryId 1 + PUBLISHED, limit 5, trang 3',
      query: { categoryId: 1, status: 'PUBLISHED', limit: 5, page: 3 },
      total: 12,
      count: 2,
      page: 3,
    },
    { name: 'keyword không có kết quả', query: { keyword: 'zzz' }, total: 0, ids: [] },
  ];
  for (const c of filterCases) {
    test(`TC-02 lọc + phân trang: ${c.name}`, { tag: '@regression' }, async ({ apiAs }) => {
      const admin = await apiAs('admin');
      const result = await admin.client.expectOk(await admin.productAdmin.list(c.query));

      expect(result.total).toBe(c.total);
      if (c.page) expect(result.page).toBe(c.page);
      if (c.ids) expect(result.items.map((/** @type {{ id: number }} */ i) => i.id)).toEqual(c.ids);
      if (c.count !== undefined) expect(result.items).toHaveLength(c.count);
      if (c.query.status === 'HIDDEN') {
        expect(result.items[0].name).toBe('Nike Air Max Plus Premium');
        expect(result.items[0].status).toBe('HIDDEN');
      }
    });
  }

  test('TC-03 xem chi tiết', { tag: '@regression' }, async ({ apiAs }) => {
    const admin = await apiAs('admin');
    const { productAdmin } = admin;

    const p1 = await admin.client.expectOk(await productAdmin.get(1));
    const seed1 = seedBySlug('nike-air-force-1-07');
    expect(p1.images.map((/** @type {{ sortOrder: number }} */ i) => i.sortOrder)).toEqual([
      1, 2, 3, 4, 5,
    ]);
    expect(p1.sizes).toHaveLength(13);
    const values = p1.sizes.map((/** @type {{ sizeValue: number }} */ s) => Number(s.sizeValue));
    expect(values).toEqual([...values].sort((a, b) => a - b));
    expect(p1.sizes.find((/** @type {{ id: number }} */ s) => s.id === 113)).toMatchObject({
      sizeLabel: 'EU 47',
      stock: 0,
    });
    expect(p1.categoryName).toBe('Lifestyle');
    expect(p1.totalStock).toBe(totalStockOf(seed1));
    expect(p1.totalStock).toBe(240);
    expect(p1.imageCount).toBe(5);

    const hidden = await admin.client.expectOk(await productAdmin.get(31));
    expect(hidden.status).toBe('HIDDEN');

    await admin.client.expectError(await productAdmin.get(999999), 404, NOT_FOUND);
    await admin.client.expectError(await productAdmin.get(), 400, MISSING_ID);
  });

  test('TC-04 quyền', { tag: '@regression' }, async ({ api, apiAs }) => {
    const admin = await apiAs('admin');
    const before = await admin.client.expectOk(await admin.productAdmin.get(1));

    // Ghi dùng id 999999 để nếu quyền hỏng thì lỗi là 404 chứ không làm hỏng dữ liệu thật.
    /** @type {[string, string, (a: Api) => Promise<import('@playwright/test').APIResponse>][]} */
    const calls = [
      ['list', 'VIEW', (a) => a.productAdmin.list()],
      ['get', 'VIEW', (a) => a.productAdmin.get(1)],
      ['update (thêm)', 'ADD', (a) => a.productAdmin.update({ name: 'QA no access' })],
      [
        'update (sửa)',
        'UPDATE',
        (a) => a.productAdmin.update({ id: 999999, name: 'QA no access' }),
      ],
      ['image/upload', 'UPDATE', (a) => a.productAdmin.uploadImage(999999, imageFile('png'))],
      ['image/update', 'UPDATE', (a) => a.productAdmin.updateImages(999999, [1])],
      ['change-status', 'UPDATE', (a) => a.productAdmin.changeStatus(999999, 'HIDDEN')],
    ];

    for (const role of /** @type {const} */ (['noaccess', 'khach1'])) {
      const user = await apiAs(role);
      for (const [name, action, call] of calls) {
        await test.step(`${role}: ${name} → 403 ${action}`, async () => {
          await user.client.expectError(await call(user), 403, forbidden(action));
        });
      }
    }
    for (const [name, , call] of calls) {
      await test.step(`không token: ${name} → 401`, async () => {
        await api.client.expectError(await call(api), 401, 'Please sign in');
      });
    }

    const after = await admin.client.expectOk(await admin.productAdmin.get(1));
    expect(after).toEqual(before);
  });
});

test.describe('Quản lý giày — API ghi @stock', () => {
  /** Id sản phẩm QA do test hiện tại tạo — ẩn lại ở cuối (plan §11 câu 5). */
  /** @type {number[]} */
  let created = [];

  test.beforeEach(() => {
    created = [];
  });

  test.afterEach(async ({ apiAs }) => {
    const admin = await apiAs('admin');
    for (const id of created) await admin.productAdmin.hideQuietly(id);
  });

  /**
   * Tạo sản phẩm QA qua API và ghi nhận để dọn.
   * @param {Api} admin
   * @param {import('@playwright/test').TestInfo} testInfo
   * @param {Record<string, unknown>} [overrides]
   * @param {{ images?: ('png' | 'jpg' | 'webp')[], publish?: boolean }} [options]
   */
  async function createQa(admin, testInfo, overrides, options) {
    const product = await admin.productAdmin.createQaProduct(testInfo, overrides, options);
    created.push(product.id);
    return product;
  }

  test(
    'TC-05 thêm sản phẩm, field do server quản',
    { tag: '@smoke' },
    async ({ api, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      const body = qaProduct(testInfo, {
        id: 0,
        status: 'PUBLISHED',
        createdTime: '2020-01-01T00:00:00',
        updatedTime: '2020-01-01T00:00:00',
        imageCount: 9,
        totalStock: 999,
        imageUrl: 'http://example.test/x.png',
        categoryName: 'Hacked',
        images: [{ id: 1, productId: 1, url: 'http://example.test/y.png', sortOrder: 1 }],
        sizes: [
          { id: 106, sizeLabel: 'XX', sizeValue: 42, stock: 10 },
          { sizeValue: 43, stock: 10 },
          { sizeValue: 40.5, stock: 0 },
        ],
      });

      const result = await admin.client.expectOk(await admin.productAdmin.update(body));
      created.push(result.id);

      expect(result.id).toBeGreaterThan(31);
      expect(result).toMatchObject({
        slug: body.slug,
        styleCode: body.styleCode,
        name: body.name,
        status: 'DRAFT',
        categoryName: 'Football',
        imageUrl: null,
        imageCount: 0,
        totalStock: 20,
        images: [],
      });
      expect(result.createdTime).toBe(result.updatedTime);
      expect(Math.abs(asVn(result.createdTime) - vnNow())).toBeLessThan(60_000);
      expect(labelsOf(result.sizes)).toEqual(['EU 40.5', 'EU 42', 'EU 43']);
      expect(result.sizes.map((/** @type {{ stock: number }} */ s) => s.stock)).toEqual([
        0, 10, 10,
      ]);
      expect(result.sizes.map((/** @type {{ id: number }} */ s) => s.id)).not.toContain(106);
      for (const s of result.sizes) expect(s.productId).toBe(result.id);

      expect(await admin.client.expectOk(await admin.productAdmin.get(result.id))).toEqual(result);
      // Nháp không lên cửa hàng
      await api.client.expectError(await api.product.get(body.slug), 404, 'Product not found');
    }
  );

  test('TC-06 chuẩn hoá chuỗi, giá giảm 0', { tag: '@regression' }, async ({ apiAs }, testInfo) => {
    const admin = await apiAs('admin');
    const base = qaProduct(testInfo);
    const body = {
      ...base,
      name: `  ${base.name}  `,
      slug: ` ${base.slug} `,
      styleCode: `  ${base.styleCode} `,
      salePrice: 0,
      badge: '',
    };

    const result = await admin.client.expectOk(await admin.productAdmin.update(body));
    created.push(result.id);

    expect(result).toMatchObject({
      name: base.name,
      slug: base.slug,
      styleCode: base.styleCode,
      salePrice: null,
      badge: null,
    });
  });

  test('TC-07 lỗi nghiệp vụ của update', { tag: '@regression' }, async ({ apiAs }, testInfo) => {
    const admin = await apiAs('admin');
    const { productAdmin } = admin;
    const p = await createQa(admin, testInfo);

    for (const [index, c] of invalid.cases.entries()) {
      await test.step(c.name, async () => {
        /** @type {import('@playwright/test').APIResponse} */
        let res;
        if (c.target === 'imageUpdate') {
          res = await productAdmin.postJson('/product/image/update', c.raw);
        } else if (c.target === 'changeStatus') {
          res = await productAdmin.postJson('/product/change-status', c.raw);
        } else if ('raw' in c) {
          res = await productAdmin.update(c.raw);
        } else {
          // Tên chứa tên của P để cuối test đếm được "không có dòng mới nào"
          const body = qaProduct(testInfo, { name: `${p.name} case ${index}`, ...(c.set ?? {}) });
          res = await productAdmin.update(c.editMissing ? { ...body, id: 999999 } : body);
        }
        await admin.client.expectError(res, c.status, c.message);
      });
    }

    const list = await admin.client.expectOk(await productAdmin.list({ keyword: p.name }));
    expect(list.items.map((/** @type {{ id: number }} */ i) => i.id)).toEqual([p.id]);
  });

  test('TC-08 sửa thông tin, size giữ id', { tag: '@regression' }, async ({ apiAs }, testInfo) => {
    const admin = await apiAs('admin');
    const { productAdmin } = admin;
    const p = await createQa(admin, testInfo, {
      sizes: [
        { sizeValue: 40, stock: 5 },
        { sizeValue: 41, stock: 5 },
        { sizeValue: 42, stock: 5 },
      ],
    });
    const idOf = Object.fromEntries(
      p.sizes.map((/** @type {{ sizeValue: number, id: number }} */ s) => [
        Number(s.sizeValue),
        s.id,
      ])
    );
    await sleep(1100); // updated_time có độ phân giải giây

    const first = await admin.client.expectOk(
      await productAdmin.update(
        editBody(p, {
          name: `${p.name} v2`,
          sizes: [
            { sizeValue: 41, stock: 7 },
            { sizeValue: 42, stock: 0 },
            { sizeValue: 44, stock: 3 },
          ],
        })
      )
    );
    expect(first.name).toBe(`${p.name} v2`);
    expect(first.slug).toBe(p.slug);
    expect(labelsOf(first.sizes)).toEqual(['EU 41', 'EU 42', 'EU 44']);
    expect(first.sizes[0]).toMatchObject({ id: idOf[41], stock: 7 });
    expect(first.sizes[1]).toMatchObject({ id: idOf[42], stock: 0 });
    expect(first.sizes[2].stock).toBe(3);
    expect(Object.values(idOf)).not.toContain(first.sizes[2].id);
    expect(first.totalStock).toBe(10);
    expect(first.updatedTime > p.updatedTime).toBe(true);

    // Không gửi `sizes` → không đụng size
    const second = await admin.client.expectOk(
      await productAdmin.update(editBody(first, { name: `${p.name} v3` }))
    );
    expect(second.name).toBe(`${p.name} v3`);
    expect(second.sizes).toEqual(first.sizes);

    // Slug của sản phẩm QA khác
    const other = await createQa(admin, testInfo);
    await admin.client.expectError(
      await productAdmin.update(editBody(second, { slug: other.slug })),
      400,
      'This slug is already in use.'
    );
  });

  test(
    'TC-09 xuất bản / ẩn ra cửa hàng',
    { tag: '@regression' },
    async ({ api, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      const { productAdmin } = admin;
      const p = await createQa(admin, testInfo, { sizes: [] });
      const NO_IMAGE = 'Add at least one image before publishing.';

      await admin.client.expectError(
        await productAdmin.changeStatus(p.id, 'PUBLISHED'),
        400,
        NO_IMAGE
      );

      const withSize = await admin.client.expectOk(
        await productAdmin.update(editBody(p, { sizes: [{ sizeValue: 42, stock: 2 }] }))
      );
      const sizeId = withSize.sizes[0].id;
      await admin.client.expectError(
        await productAdmin.changeStatus(p.id, 'PUBLISHED'),
        400,
        NO_IMAGE
      );

      await admin.client.expectOk(await productAdmin.uploadImage(p.id, imageFile('png')));
      const published = await admin.client.expectOk(
        await productAdmin.changeStatus(p.id, 'PUBLISHED')
      );
      expect(published.status).toBe('PUBLISHED');

      const publicState = async () => {
        const get = await api.product.get(p.slug);
        const list = await api.client.expectOk(await api.product.list({ q: p.name }));
        const check = await api.client.expectOk(await api.cart.check([{ sizeId, quantity: 1 }]));
        return { get, list, check };
      };

      const live = await publicState();
      const detail = await api.client.expectOk(live.get);
      expect(detail).toMatchObject({ slug: p.slug, price: 2500000, salePrice: null });
      expect(detail.sizes).toHaveLength(1);
      expect(live.list.items.map((/** @type {{ id: number }} */ i) => i.id)).toContain(p.id);
      expect(live.check.items[0].status).toBe('AVAILABLE');

      await admin.client.expectOk(await productAdmin.changeStatus(p.id, 'HIDDEN'));
      const gone = await publicState();
      await api.client.expectError(gone.get, 404, 'Product not found');
      expect(gone.list.items.map((/** @type {{ id: number }} */ i) => i.id)).not.toContain(p.id);
      expect(gone.check.items[0].status).toBe('UNAVAILABLE');

      await admin.client.expectError(
        await productAdmin.changeStatus(p.id, 'DRAFT'),
        400,
        'Invalid status.'
      );
      await admin.client.expectError(
        await productAdmin.changeStatus(p.id, 'abc'),
        400,
        'Invalid status.'
      );
      await admin.client.expectError(
        await productAdmin.changeStatus(999999, 'HIDDEN'),
        404,
        NOT_FOUND
      );

      const hiddenAt = (await admin.client.expectOk(await productAdmin.get(p.id))).updatedTime;
      await sleep(1100);
      const again = await admin.client.expectOk(await productAdmin.changeStatus(p.id, 'HIDDEN'));
      expect(again.status).toBe('HIDDEN');
      expect(again.updatedTime).toBe(hiddenAt);
    }
  );

  test(
    'TC-10 thiếu size khi xuất bản, chặn xoá hết khi đang bán',
    { tag: '@regression' },
    async ({ apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      const { productAdmin } = admin;
      const p = await createQa(admin, testInfo, { sizes: [] }, { images: ['png'] });

      await admin.client.expectError(
        await productAdmin.changeStatus(p.id, 'PUBLISHED'),
        400,
        'Add at least one size before publishing.'
      );
      await admin.client.expectOk(
        await productAdmin.update(editBody(p, { sizes: [{ sizeValue: 42, stock: 2 }] }))
      );
      await admin.client.expectOk(await productAdmin.changeStatus(p.id, 'PUBLISHED'));

      await admin.client.expectError(
        await productAdmin.update(editBody(p, { sizes: [] })),
        400,
        'A published product needs at least one size.'
      );
      await admin.client.expectError(
        await productAdmin.updateImages(p.id, []),
        400,
        'A published product needs at least one image.'
      );

      await admin.client.expectOk(await productAdmin.changeStatus(p.id, 'HIDDEN'));
      const emptied = await admin.client.expectOk(
        await productAdmin.update(editBody(p, { sizes: [] }))
      );
      expect(emptied.sizes).toEqual([]);
    }
  );

  test(
    'TC-11 tải ảnh thành công, giới hạn 5',
    { tag: '@regression' },
    async ({ apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      const { productAdmin } = admin;
      const p = await createQa(admin, testInfo);
      /** @type {('png' | 'jpg' | 'webp')[]} */
      const kinds = ['png', 'jpg', 'webp', 'png', 'webp'];
      const ext = { png: 'png', jpg: 'jpg', webp: 'webp' };

      /** @type {Record<string, any>[]} */
      let list = [];
      for (const [i, kind] of kinds.entries()) {
        list = await admin.client.expectOk(await productAdmin.uploadImage(p.id, imageFile(kind)));
        expect(list).toHaveLength(i + 1);
        expect(list.map((img) => img.sortOrder)).toEqual(list.map((_, k) => k + 1));
        const added = list[i];
        expect(added.productId).toBe(p.id);
        expect(String(added.url)).toContain(`/products/${p.slug}/`);
        expect(String(added.url)).toMatch(new RegExp(`\\.${ext[kind]}$`));
      }

      const res = await admin.client.request.get(list[0].url);
      expect(res.status()).toBe(200);
      expect(res.headers()['content-type']).toBe('image/png');

      const after = await admin.client.expectOk(await productAdmin.get(p.id));
      expect(after.imageUrl).toBe(list[0].url);
      expect(after.imageCount).toBe(5);

      await admin.client.expectError(
        await productAdmin.uploadImage(p.id, imageFile('png')),
        400,
        'A product can have up to 5 images.'
      );
    }
  );

  test('TC-12 lỗi tải ảnh', { tag: '@regression' }, async ({ apiAs }, testInfo) => {
    const admin = await apiAs('admin');
    const khach1 = await apiAs('khach1');
    const { productAdmin } = admin;
    const p = await createQa(admin, testInfo);
    const ONLY = 'Only JPG, PNG or WEBP images are allowed.';

    /** @type {{ name: string, file?: ReturnType<typeof imageFile>, productId?: number, status: number, message: string }[]} */
    const cases = [
      { name: 'không có phần file', status: 400, message: 'Please choose an image.' },
      {
        name: 'file 0 byte',
        file: imageFile('empty'),
        status: 400,
        message: 'Please choose an image.',
      },
      { name: '.gif thật', file: imageFile('gif'), status: 415, message: ONLY },
      { name: '.svg', file: imageFile('svg'), status: 415, message: ONLY },
      {
        name: 'HTML đổi tên .png',
        file: imageFile('fakePng'),
        status: 415,
        message: "File content doesn't match the .png format",
      },
      {
        name: 'webp 10MB + 1 byte',
        file: imageFile('big'),
        status: 413,
        message: 'File exceeds the allowed size (10MB)',
      },
      {
        name: 'productId không tồn tại',
        file: imageFile('png'),
        productId: 999999,
        status: 404,
        message: NOT_FOUND,
      },
    ];
    for (const c of cases) {
      await test.step(c.name, async () => {
        await admin.client.expectError(
          await productAdmin.uploadImage(c.productId ?? p.id, c.file),
          c.status,
          c.message
        );
      });
    }
    await test.step('khach1 không có quyền', async () => {
      await khach1.client.expectError(
        await khach1.productAdmin.uploadImage(p.id, imageFile('png')),
        403,
        forbidden('UPDATE')
      );
    });

    const after = await admin.client.expectOk(await productAdmin.get(p.id));
    expect(after.imageCount).toBe(0);
    expect(after.images).toEqual([]);
  });

  test('TC-13 sắp xếp + xoá ảnh', { tag: '@regression' }, async ({ apiAs }, testInfo) => {
    const admin = await apiAs('admin');
    const { productAdmin } = admin;
    const p = await createQa(admin, testInfo, {}, { images: ['png', 'jpg', 'webp'] });
    const [a, b, c] = p.images;
    const mismatch = "Image list doesn't match this product.";

    const list = await admin.client.expectOk(await productAdmin.updateImages(p.id, [c.id, a.id]));
    expect(list.map((/** @type {{ id: number }} */ i) => i.id)).toEqual([c.id, a.id]);
    expect(list.map((/** @type {{ sortOrder: number }} */ i) => i.sortOrder)).toEqual([1, 2]);
    const after = await admin.client.expectOk(await productAdmin.get(p.id));
    expect(after.imageUrl).toBe(c.url);
    expect(after.images.map((/** @type {{ id: number }} */ i) => i.id)).not.toContain(b.id);

    const p1 = await admin.client.expectOk(await productAdmin.get(1));
    const foreign = p1.images[0].id;
    await admin.client.expectError(
      await productAdmin.updateImages(p.id, [a.id, foreign]),
      400,
      mismatch
    );
    await admin.client.expectError(
      await productAdmin.updateImages(p.id, [a.id, a.id]),
      400,
      mismatch
    );
    expect((await admin.client.expectOk(await productAdmin.get(1))).images).toHaveLength(5);
    expect((await admin.client.expectOk(await productAdmin.get(p.id))).images).toHaveLength(2);

    await admin.client.expectError(await productAdmin.updateImages(999999, [a.id]), 404, NOT_FOUND);
  });

  test(
    'TC-14 sửa tồn kho sản phẩm seed → cửa hàng + giỏ',
    { tag: '@regression' },
    async ({ api, apiAs }) => {
      const admin = await apiAs('admin');
      const { productAdmin } = admin;
      const slug = 'air-jordan-mule';
      const seed = seedBySlug(slug);
      const sizeId = sizeIdOf(slug, 'EU 42');
      await admin.testSupport.setStockOk(sizeId, 20);

      try {
        const p = await admin.client.expectOk(await productAdmin.get(seed.id));
        const body = editBody(p, {
          sizes: p.sizes.map(
            (/** @type {{ id: number, sizeValue: number, stock: number }} */ s) => ({
              sizeValue: Number(s.sizeValue),
              stock: s.id === sizeId ? 0 : s.stock,
            })
          ),
        });
        const updated = await admin.client.expectOk(await productAdmin.update(body));

        const size = updated.sizes.find((/** @type {{ id: number }} */ s) => s.id === sizeId);
        expect(size).toMatchObject({ sizeLabel: 'EU 42', stock: 0 });
        expect(updated.sizes).toHaveLength(p.sizes.length);

        const detail = await api.client.expectOk(await api.product.get(slug));
        expect(detail.sizes.find((/** @type {{ id: number }} */ s) => s.id === sizeId).stock).toBe(
          0
        );
        const check = await api.client.expectOk(await api.cart.check([{ sizeId, quantity: 1 }]));
        expect(check.items[0].status).toBe('OUT_OF_STOCK');
      } finally {
        await admin.testSupport.setStockOk(sizeId, 20);
      }
      const restored = await admin.client.expectOk(await productAdmin.get(seed.id));
      expect(restored.totalStock).toBe(totalStockOf(seed));
      expect(stockOf(seed).find((s) => s.sizeLabel === 'EU 42')?.stock).toBe(20);
    }
  );

  test('TC-15 sửa giá không đổi đơn đã đặt', { tag: '@regression' }, async ({ api, apiAs }) => {
    const admin = await apiAs('admin');
    const khach1 = await apiAs('khach1');
    const { productAdmin } = admin;
    const slug = 'air-jordan-1-low-se-lola-bunny';
    const seed = seedBySlug(slug);
    const sizeId = sizeIdOf(slug, 'EU 42');
    await admin.testSupport.setStockOk(sizeId, 20);

    try {
      const order = await khach1.client.expectOk(
        await khach1.order.create(orderBody([{ sizeId, quantity: 1 }]))
      );
      expect(order.items[0].unitPrice).toBe(3669000);

      const p = await admin.client.expectOk(await productAdmin.get(seed.id));
      await admin.client.expectOk(await productAdmin.update(editBody(p, { salePrice: 2999000 })));

      const again = await khach1.client.expectOk(await khach1.order.get(order.code));
      expect(again.items[0].unitPrice).toBe(3669000);
      expect(again.total).toBe(3699000);
      const detail = await api.client.expectOk(await api.product.get(slug));
      expect(detail.salePrice).toBe(2999000);
    } finally {
      const p = await admin.client.expectOk(await productAdmin.get(seed.id));
      await admin.client.expectOk(await productAdmin.update(editBody(p, { salePrice: null })));
    }
    expect((await api.client.expectOk(await api.product.get(slug))).salePrice).toBeNull();
  });
});
