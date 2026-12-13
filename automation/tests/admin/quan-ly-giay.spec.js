import { storageStateOf } from '../../data/accounts.js';
import { imageFile, qaName, slugify } from '../../data/product-admin.js';
import { seedBySlug, sizeIdOf, sizesOf, totalStockOf } from '../../data/seed-products.js';
import { expect, test } from '../../fixtures/index.js';
import { ProductDetailPage } from '../../pages/ProductDetailPage.js';
import { docShot } from '../../utils/doc-shot.js';
import { formatVnd } from '../../utils/format.js';
import { laneOf } from '../../utils/lane.js';
import { apiPath, countRequests } from '../../utils/network.js';

/**
 * Lát `quan-ly-giay` (plan/quan-ly-giay.md §6, §9 TC-16 → TC-23): giao diện quản trị sản phẩm `/admin/products`,
 * `/admin/products/new`, `/admin/products/$id`. Chỉ chạy desktop (admin dùng shadcn responsive, plan §1).
 * - Describe đọc (TC-16 → TC-18): pha thường, không ghi.
 * - Describe `@stock` (TC-19 → TC-23): ghi dữ liệu; sản phẩm QA thuộc Football, tên "QA …", ẩn lại ở cuối test.
 *   TC-21 dùng sản phẩm riêng theo làn (project) thay vì sản phẩm 1 để ba trình duyệt chạy song song không giẫm nhau (plan §12).
 */

const NO_PERMISSION = "You don't have permission to view this page.";
const AF1 = 'nike-air-force-1-07';

test.beforeEach(({ isMobile }) => {
  test.skip(isMobile, 'Giao diện quản trị chỉ kiểm thử trên desktop (plan §1)');
});

test.describe('Quản lý giày — giao diện đọc', () => {
  test.describe('admin', () => {
    test.use({ storageState: storageStateOf('admin') });

    test(
      'TC-16 danh sách, tìm, lọc trên URL',
      { tag: '@smoke' },
      async ({ adminLayout, adminProductListPage: list, page }, testInfo) => {
        await adminLayout.goto();
        await expect(adminLayout.greeting).toBeVisible();
        await expect(adminLayout.navGroup('Catalog')).toBeVisible();
        await adminLayout.navItem('Products').click();

        await expect(page).toHaveURL(/\/admin\/products$/);
        await expect(page).toHaveTitle('Products | Nike Admin');
        await expect(list.heading).toBeVisible();
        await expect(list.count).toHaveText('31 products');
        await expect(list.rows).toHaveCount(10);
        await docShot(page, testInfo, '01-danh-sach-san-pham');

        // Tìm "air force"
        await list.searchFor('air force');
        await expect(page).toHaveURL(/keyword=air(\+|%20)force/);
        await expect(list.rows).toHaveCount(1);
        const af1 = list.row("Nike Air Force 1 '07");
        await expect(af1.root).toContainText('CW2288-111');
        await expect(af1.category).toHaveText('Lifestyle');
        await expect(af1.gender).toHaveText('Men');
        await expect(af1.price).toHaveText(formatVnd(2929000));
        await expect(af1.status).toHaveText('Published');
        await expect(list.count).toHaveText('1 product');
        await docShot(page, testInfo, '02-tim-kiem');

        await page.reload({ waitUntil: 'load' });
        await expect(list.rows).toHaveCount(1);

        // Xoá ô tìm, lọc Hidden
        await list.searchFor('');
        await expect(page).not.toHaveURL(/keyword=/);
        await list.choose(list.statusFilter, 'Hidden');
        await expect(list.rows).toHaveCount(1);
        const hidden = list.row('Nike Air Max Plus Premium');
        await expect(hidden.status).toHaveText('Hidden');

        // Tất cả trạng thái + Football
        await list.choose(list.statusFilter, 'All statuses');
        await list.choose(list.categoryFilter, 'Football');
        await expect(list.count).toHaveText('2 products');
        await docShot(page, testInfo, '03-loc-danh-muc');

        // Phân trang khi chưa lọc
        await list.open();
        await expect(list.rows).toHaveCount(10);
        const firstPage = await list.rowNames();
        await list.pageButton(2).click();
        await expect(page).toHaveURL(/page=2/);
        await expect(list.rows).toHaveCount(10);
        const secondPage = await list.rowNames();
        expect(secondPage.filter((n) => firstPage.includes(n))).toEqual([]);
      }
    );

    test(
      'TC-18 xem form sản phẩm có sẵn',
      { tag: '@regression' },
      async ({ adminProductListPage: list, adminProductFormPage: form, page }, testInfo) => {
        const seed = seedBySlug(AF1);
        // Bảng sắp theo `updated_time` giảm dần (§5.1) nên Air Force 1 không nằm ở trang 1: tìm trước khi bấm
        await list.open({ keyword: 'air force' });
        await list.row("Nike Air Force 1 '07").name.click();

        await expect(page).toHaveURL(/\/admin\/products\/1$/);
        await expect(page.getByRole('heading', { level: 1 })).toHaveText("Nike Air Force 1 '07");
        await expect(form.status).toHaveText('Published');
        await expect(form.field('Name')).toHaveValue(seed.name);
        await expect(form.field('Slug')).toHaveValue(seed.slug);
        await expect(form.field('Style Code')).toHaveValue(seed.styleCode);
        await expect(form.field('Subtitle')).toHaveValue(seed.subtitle);
        await expect(form.selected('Category')).toHaveText('Lifestyle');
        await expect(form.selected('Gender')).toHaveText('Men');
        await expect(form.field('Price')).toHaveValue('2.929.000');
        await expect(form.selected('Badge')).toHaveText('Bestseller');

        await expect(form.sizeRows).toHaveCount(13);
        await expect(form.sizeRow('EU 47').stock).toHaveValue('0');
        await expect(form.totalStock).toHaveText(`Total stock: ${totalStockOf(seed)}`);
        await expect(form.images).toHaveCount(5);
        await expect(form.imageCard(0).cover).toBeVisible();
        await expect(form.imageCount).toHaveText('5/5 images');
        await expect(form.uploadButton).toBeDisabled();
        await docShot(page, testInfo, '04-form-san-pham');

        await form.openProduct(999999);
        await expect(form.notFound).toBeVisible();
        await expect(form.backToProducts).toBeVisible();
      }
    );
  });

  test.describe('noaccess', () => {
    test.use({ storageState: storageStateOf('noaccess') });

    test('TC-17 quyền trên giao diện', { tag: '@regression' }, async ({ adminLayout, page }) => {
      /** @type {string[]} */
      const failures = [];
      page.on('response', (res) => {
        if (apiPath('/product/list').test(res.url()) && res.status() === 200)
          failures.push(res.url());
      });

      await adminLayout.goto();
      await expect(adminLayout.greeting).toBeVisible();
      await expect(adminLayout.navItem('Products')).toHaveCount(0);
      await expect(adminLayout.navGroup('Catalog')).toHaveCount(0);

      for (const path of ['/admin/products', '/admin/products/1']) {
        await page.goto(path, { waitUntil: 'load' });
        await expect(page.getByText(NO_PERMISSION)).toBeVisible();
      }
      expect(failures).toEqual([]);
    });
  });
});

test.describe('Quản lý giày — giao diện ghi @stock', () => {
  test.use({ storageState: storageStateOf('admin') });

  /** Id sản phẩm QA tạo trong test hiện tại — ẩn lại ở cuối (plan §11 câu 5). */
  /** @type {number[]} */
  let created = [];

  test.beforeEach(() => {
    created = [];
  });

  test.afterEach(async ({ apiAs }) => {
    const admin = await apiAs('admin');
    for (const id of created) await admin.productAdmin.hideQuietly(id);
  });

  test(
    'TC-19 thêm, tải ảnh, xuất bản, xem ở cửa hàng, ẩn',
    { tag: '@smoke' },
    async ({ adminProductFormPage: form, page, context }, testInfo) => {
      const name = qaName(testInfo);
      const slug = slugify(name);
      const styleCode = `QA${Math.floor(1000 + Math.random() * 9000)}-${Math.floor(100 + Math.random() * 900)}`;

      await form.gotoNew();
      await form.field('Name').fill(name);
      await expect(form.field('Slug')).toHaveValue(slug);
      await form.field('Style Code').fill(styleCode);
      await form.field('Subtitle').fill("Men's Shoes");
      await form.choose('Category', 'Football');
      await form.choose('Gender', 'Unisex');
      await form.field('Description').fill('Test product created by automation.');
      await form.field('Price').fill('2500000');
      await expect(form.field('Price')).toHaveValue('2.500.000');
      await form.choose('Badge', 'Just In');

      await form.addStandardSizes();
      await expect(form.sizeRows).toHaveCount(13);
      await form.sizeRow('EU 42').stock.fill('10');
      await form.sizeRow('EU 43').stock.fill('10');
      await expect(form.totalStock).toHaveText('Total stock: 20');
      await docShot(page, testInfo, '05-them-san-pham');

      await form.save();
      await expect(form.toast('Product created')).toBeVisible();
      await expect(page).toHaveURL(/\/admin\/products\/\d+$/);
      const id = Number(/\/admin\/products\/(\d+)$/.exec(page.url())?.[1]);
      created.push(id);
      await expect(form.status).toHaveText('Draft');

      await form.uploadImage(imageFile('png'));
      await expect(form.toast('Image uploaded').first()).toBeVisible();
      await expect(form.images).toHaveCount(1);
      await form.uploadImage(imageFile('webp'));
      await expect(form.images).toHaveCount(2);
      await expect(form.imageCount).toHaveText('2/5 images');
      await docShot(page, testInfo, '06-tai-anh');

      await form.publish();
      await expect(form.toast('Product published')).toBeVisible();
      await expect(form.status).toHaveText('Published');
      await expect(form.hideButton).toBeVisible();

      const popupPromise = context.waitForEvent('page');
      await form.viewInStore.click();
      const store = await popupPromise;
      const pdp = new ProductDetailPage(store);
      await expect(pdp.heading).toHaveText(name);
      await expect(pdp.price).toHaveText(formatVnd(2500000));
      await expect(pdp.sizes).toHaveCount(13);
      await expect(pdp.sizeGrid.locator('[role="radio"]:not([disabled])')).toHaveCount(2);
      await store.close();

      await form.hide();
      await expect(form.confirmDialog).toContainText('Hide this product?');
      await form.confirm('Hide');
      await expect(form.toast('Product hidden')).toBeVisible();
      await expect(form.status).toHaveText('Hidden');

      await page.goto(`/t/${slug}`, { waitUntil: 'load' });
      await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toHaveText(
        'Product Not Found'
      );
    }
  );

  test(
    'TC-20 validate form (client + server)',
    { tag: '@regression' },
    async ({ adminProductFormPage: form, page }, testInfo) => {
      const updates = countRequests(page, apiPath('/product/update'), { method: 'POST' });

      await form.gotoNew();
      await form.save();
      const required = {
        Name: 'Please enter a product name.',
        Slug: 'Please enter a slug.',
        'Style Code': 'Please enter a style code.',
        Subtitle: 'Please enter a subtitle.',
        Category: 'Please choose a category.',
        Gender: 'Please choose a gender.',
        Description: 'Please enter a description.',
        Price: 'Please enter a price.',
      };
      for (const [label, message] of Object.entries(required)) {
        await expect(form.fieldError(label)).toHaveText(message);
      }
      expect(updates.count).toBe(0);
      await docShot(page, testInfo, '07-loi-validate');

      // Slug sai, giá giảm không nhỏ hơn giá
      await form.field('Slug').fill('Bad Slug');
      await form.field('Price').fill('1000000');
      await form.field('Sale Price').fill('1000000');
      // Hai dòng size trùng, size lẻ, tồn kho âm
      await form.addSize();
      await form.addSize();
      await form.addSize();
      await form.sizeRowAt(0).size.fill('42');
      await form.sizeRowAt(0).stock.fill('1');
      await form.sizeRowAt(1).size.fill('42');
      await form.sizeRowAt(1).stock.fill('1');
      await form.sizeRowAt(2).size.fill('42.3');
      await form.sizeRowAt(2).stock.fill('-1');
      await form.save();

      await expect(form.fieldError('Slug')).toHaveText(
        'Use lowercase letters, numbers and hyphens only.'
      );
      await expect(form.fieldError('Sale Price')).toHaveText(
        'Sale price must be lower than the price.'
      );
      await expect(form.sizeRowAt(1).error).toContainText('This size is already listed.');
      await expect(form.sizeRowAt(2).error).toContainText(
        'Enter a size between 16 and 50 (steps of 0.5).'
      );
      await expect(form.sizeRowAt(2).error).toContainText(
        'Stock must be a whole number from 0 to 9999.'
      );
      expect(updates.count).toBe(0);

      // Sửa hết cho hợp lệ, trừ Style Code trùng seed
      const name = qaName(testInfo);
      await form.sizeRowAt(2).remove.click();
      await form.sizeRowAt(1).remove.click();
      await form.field('Name').fill(name);
      await form.field('Slug').fill(slugify(name));
      await form.field('Style Code').fill('CW2288-111');
      await form.field('Subtitle').fill("Men's Shoes");
      await form.choose('Category', 'Football');
      await form.choose('Gender', 'Unisex');
      await form.field('Description').fill('Test product created by automation.');
      await form.field('Sale Price').fill('');
      await form.save();

      await expect(form.fieldError('Style Code')).toHaveText('This style code is already in use.');
      await expect(page).toHaveURL(/\/admin\/products\/new$/);
      await expect(form.field('Name')).toHaveValue(name);
      expect(updates.count).toBe(1);
    }
  );

  test(
    'TC-21 sửa tồn kho sản phẩm có sẵn',
    { tag: '@regression' },
    async ({ adminProductFormPage: form, apiAs, page }, testInfo) => {
      const slug = ['caitlin-1-midnight-fever', 'nike-st-dynamite-werewolf', 'nike-v5-rnr'][
        laneOf(testInfo)
      ];
      const seed = seedBySlug(slug);
      const sizeId = sizeIdOf(slug, 'EU 38');
      const admin = await apiAs('admin');
      await admin.testSupport.setStockOk(sizeId, 20);

      try {
        await form.openProduct(seed.id);
        await form.sizeRow('EU 38').stock.fill('0');
        const sent = page.waitForRequest(apiPath('/product/update'));
        await form.save();
        const body = (await sent).postDataJSON();
        await expect(form.toast('Product saved')).toBeVisible();
        expect(body.sizes).toHaveLength(sizesOf(seed.gender).length);
        await expect(form.totalStock).toHaveText(`Total stock: ${totalStockOf(seed) - 20}`);

        const pdp = new ProductDetailPage(page);
        await pdp.goto(slug);
        await expect(pdp.size(38)).toBeDisabled();
      } finally {
        await admin.testSupport.setStockOk(sizeId, 20);
      }
    }
  );

  test(
    'TC-22 quản lý ảnh',
    { tag: '@regression' },
    async ({ adminProductFormPage: form, apiAs, page }, testInfo) => {
      const admin = await apiAs('admin');
      const p = await admin.productAdmin.createQaProduct(
        testInfo,
        {},
        { images: ['png', 'jpg', 'webp'] }
      );
      created.push(p.id);
      const [a, b, c] = p.images.map((/** @type {{ id: number }} */ i) => i.id);

      await form.openProduct(p.id);
      await expect(form.images).toHaveCount(3);

      // Move right ảnh 1: thứ tự b, a, c
      await form.moveRight(0);
      await expect(form.toast('Images updated')).toBeVisible();
      await expect.poll(() => form.imageIds()).toEqual([b, a, c]);
      await expect(form.imageCard(0).cover).toBeVisible();

      // Delete ảnh 3: Cancel rồi Delete
      await form.deleteImage(2);
      await expect(form.confirmDialog).toContainText('Delete this image?');
      await form.confirm('Cancel');
      await expect(form.images).toHaveCount(3);
      await form.deleteImage(2);
      await form.confirm('Delete');
      await expect.poll(() => form.imageIds()).toEqual([b, a]);
      await expect(form.imageCount).toHaveText('2/5 images');
      await docShot(page, testInfo, '08-quan-ly-anh');

      // File .gif: client chặn, không gửi request tải lên
      const uploads = countRequests(page, apiPath('/product/image/upload'), { method: 'POST' });
      await form.uploadImage(imageFile('gif'));
      await expect(form.toast('Only JPG, PNG or WEBP images are allowed.')).toBeVisible();
      expect(uploads.count).toBe(0);

      // Tải thêm 3 ảnh cho đủ 5
      for (const [i, kind] of /** @type {const} */ (['png', 'jpg', 'webp']).entries()) {
        await form.uploadImage(imageFile(kind));
        await expect(form.images).toHaveCount(3 + i);
      }
      await expect(form.imageCount).toHaveText('5/5 images');
      await expect(form.uploadButton).toBeDisabled();
      await expect(form.maxImagesNote).toBeVisible();

      // Xoá ảnh cuối khi đang Published: server chặn, ảnh còn nguyên
      const published = await admin.productAdmin.createQaProduct(
        testInfo,
        {},
        { images: ['png'], publish: true }
      );
      created.push(published.id);
      await form.openProduct(published.id);
      await expect(form.images).toHaveCount(1);
      await form.deleteImage(0);
      await form.confirm('Delete');
      await expect(form.toast('A published product needs at least one image.')).toBeVisible();
      await expect(form.images).toHaveCount(1);
    }
  );

  test(
    'TC-23 rời trang khi chưa lưu, lỗi xuất bản',
    { tag: '@regression' },
    async ({ adminLayout, adminProductFormPage: form, apiAs, page }, testInfo) => {
      const admin = await apiAs('admin');
      const p = await admin.productAdmin.createQaProduct(testInfo);
      created.push(p.id);

      await form.openProduct(p.id);
      const edited = `${p.name} edited`;
      await form.field('Name').fill(edited);
      await adminLayout.navItem('Products').click();
      await expect(form.confirmDialog).toContainText('Discard unsaved changes?');
      await form.confirm('Keep Editing');
      await expect(page).toHaveURL(new RegExp(`/admin/products/${p.id}$`));
      await expect(form.field('Name')).toHaveValue(edited);

      await adminLayout.navItem('Products').click();
      await form.confirm('Discard');
      await expect(page).toHaveURL(/\/admin\/products(\?.*)?$/);

      await form.openProduct(p.id);
      await form.publish();
      await expect(form.toast('Add at least one image before publishing.')).toBeVisible();
      await expect(form.status).toHaveText('Draft');
    }
  );
});
