import { BasePage } from './BasePage.js';

/**
 * Form thêm / sửa sản phẩm `/admin/products/new` và `/admin/products/$id` (plan quan-ly-giay §6.3): các khối General,
 * Pricing, "Sizes & Stock", Images; nút Save / Publish / Hide / View in Store.
 */
export class AdminProductFormPage extends BasePage {
  path = '/admin/products/new';

  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    super(page);
    this.root = page.getByTestId('admin-product-form');
    this.status = page.getByTestId('admin-product-status');
    this.saveButton = page.getByRole('button', { name: /^(Save|Saving…)$/ });
    this.publishButton = page.getByRole('button', { name: 'Publish', exact: true });
    this.hideButton = page.getByRole('button', { name: 'Hide', exact: true });
    this.cancelButton = page.getByRole('button', { name: 'Cancel', exact: true });
    this.viewInStore = page
      .getByRole('link', { name: 'View in Store', exact: true })
      .or(page.getByRole('button', { name: 'View in Store', exact: true }))
      .first();
    this.confirmDialog = page.getByRole('alertdialog');
    this.notFound = page.getByText('Product not found', { exact: true });
    this.backToProducts = page
      .getByRole('link', { name: 'Back to Products', exact: true })
      .or(page.getByRole('button', { name: 'Back to Products', exact: true }))
      .first();
    this.readOnlyNote = page.getByText('You can view this product but not edit it.');

    // Khối Sizes & Stock
    this.sizeRows = page.getByTestId('size-row');
    this.addSizeButton = page.getByRole('button', { name: 'Add Size', exact: true });
    this.addStandardSizesButton = page.getByRole('button', {
      name: 'Add Standard Sizes',
      exact: true,
    });
    this.totalStock = page.getByText(/^Total stock: /);
    this.noSizesNote = page.getByText(
      "No sizes yet. Customers can't buy this product until you add sizes."
    );

    // Khối Images
    this.images = page.getByTestId('product-image');
    this.imageCount = page.getByTestId('image-count');
    this.uploadButton = page.getByRole('button', { name: /^(Upload Image|Uploading…)$/ });
    this.fileInput = page.locator('input[type="file"]');
    this.maxImagesNote = page.getByText('Maximum 5 images.');
    this.saveFirstNote = page.getByText('Save the product first to upload images.');
  }

  /** Mở trang thêm mới và chờ form. */
  async gotoNew() {
    await this.goto('/admin/products/new');
    await this.root.waitFor();
  }

  /** Mở form sửa sản phẩm `id` và chờ form (hoặc trang "Product not found"). @param {number} id */
  async openProduct(id) {
    await this.goto(`/admin/products/${id}`);
    await this.root.or(this.notFound).first().waitFor();
  }

  /** Ô nhập theo nhãn §6.3 ("Name", "Slug", "Style Code", "Subtitle", "Description", "Price", "Sale Price"). @param {string} label */
  field(label) {
    return this.page.getByLabel(label, { exact: true });
  }

  /**
   * Chọn mục của select theo nhãn ("Category", "Gender", "Badge").
   * @param {string} label
   * @param {string} option vd "Football", "Unisex", "Just In"
   */
  async choose(label, option) {
    await this.page.getByRole('combobox', { name: label, exact: true }).click();
    await this.page.getByRole('option', { name: option, exact: true }).click();
  }

  /** Giá trị hiện của select (chữ trên hộp). @param {string} label */
  selected(label) {
    return this.page.getByRole('combobox', { name: label, exact: true });
  }

  /** Thông báo lỗi dưới ô `label`. @param {string} label */
  fieldError(label) {
    return this.page
      .locator('[data-slot="field"]')
      .filter({ has: this.page.getByLabel(label, { exact: true }) })
      .locator('[data-slot="field-error"]');
  }

  /** Dòng "<n>% off" dưới ô Sale Price. */
  get discountNote() {
    return this.page.getByText(/^\d+% off$/);
  }

  /* ---------- Sizes & Stock ---------- */

  /**
   * Dòng size theo nhãn "EU 42" (nhận ra qua nút xoá "Remove size EU 42"); dòng mới chưa có size dùng `sizeRows.nth(i)`.
   * @param {string} label
   */
  sizeRow(label) {
    const root = this.sizeRows.filter({
      has: this.page.getByRole('button', { name: `Remove size ${label}`, exact: true }),
    });
    return this.sizeCells(root);
  }

  /** Dòng size thứ `index` (0-based) theo vị trí. @param {number} index */
  sizeRowAt(index) {
    return this.sizeCells(this.sizeRows.nth(index));
  }

  /** @param {import('@playwright/test').Locator} root */
  sizeCells(root) {
    const inputs = root.locator('input');
    return {
      root,
      size: inputs.first(),
      stock: inputs.last(),
      remove: root.getByRole('button', { name: /^Remove size/ }),
      error: root.locator('[data-slot="field-error"], [role="alert"]'),
    };
  }

  async addSize() {
    await this.addSizeButton.click();
  }

  async addStandardSizes() {
    await this.addStandardSizesButton.click();
  }

  /* ---------- Images ---------- */

  /**
   * Chọn file ảnh để tải lên (input file ẩn).
   * @param {string | { name: string, mimeType: string, buffer: Buffer }} file đường dẫn hoặc file trong bộ nhớ
   */
  async uploadImage(file) {
    await this.fileInput.setInputFiles(file);
  }

  /** @param {number} index */
  imageCard(index) {
    const root = this.images.nth(index);
    return {
      root,
      cover: root.getByText('Cover', { exact: true }),
      moveLeft: root.getByRole('button', { name: 'Move left', exact: true }),
      moveRight: root.getByRole('button', { name: 'Move right', exact: true }),
      remove: root.getByRole('button', { name: 'Delete image', exact: true }),
    };
  }

  /** @param {number} index */
  async moveLeft(index) {
    await this.imageCard(index).moveLeft.click();
  }

  /** @param {number} index */
  async moveRight(index) {
    await this.imageCard(index).moveRight.click();
  }

  /** Bấm "Delete image" của thẻ `index` (chưa xác nhận: dùng `confirmDelete()`). @param {number} index */
  async deleteImage(index) {
    await this.imageCard(index).remove.click();
  }

  /** Thứ tự `data-image-id` của các thẻ ảnh đang hiện. */
  async imageIds() {
    return this.images.evaluateAll((els) =>
      els.map((el) => Number(el.getAttribute('data-image-id')))
    );
  }

  /* ---------- Hành động ---------- */

  async save() {
    await this.saveButton.click();
  }

  async publish() {
    await this.publishButton.click();
  }

  /** Bấm "Hide" (hộp xác nhận hiện sau đó: `confirmDialog`). */
  async hide() {
    await this.hideButton.click();
  }

  /** Nút trong hộp xác nhận. @param {string} name vd "Hide", "Delete", "Cancel", "Discard", "Keep Editing" */
  async confirm(name) {
    await this.confirmDialog.getByRole('button', { name, exact: true }).click();
  }
}
