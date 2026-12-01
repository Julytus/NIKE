import { BasePage } from './BasePage.js';

/**
 * Trang quản trị danh sách sản phẩm `/admin/products` (plan quan-ly-giay §6.2): bảng 10 dòng, ô tìm, lọc Category /
 * Status, đếm "<n> products", bộ lọc nằm trên URL (`keyword`, `categoryId`, `status`, `page`).
 */
export class AdminProductListPage extends BasePage {
  path = '/admin/products';

  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    super(page);
    this.heading = page.getByRole('heading', { name: 'Products', exact: true });
    this.addButton = page
      .getByRole('button', { name: 'Add Product', exact: true })
      .or(page.getByRole('link', { name: 'Add Product', exact: true }))
      .first();
    this.search = page.getByPlaceholder('Search by name or style code...');
    this.categoryFilter = page.getByRole('combobox', { name: 'Category', exact: true });
    this.statusFilter = page.getByRole('combobox', { name: 'Status', exact: true });
    this.count = page.getByTestId('admin-product-count');
    this.rows = page.getByTestId('admin-product-row');
    this.emptyState = page.getByText('No products match your filters.');
    this.clearFiltersButton = page.getByRole('button', { name: 'Clear Filters', exact: true });
  }

  /**
   * Mở `/admin/products` với query (khoá `keyword`, `categoryId`, `status`, `page`) và chờ tiêu đề.
   * @param {Record<string, string | number>} [query]
   */
  async open(query = {}) {
    const qs = new URLSearchParams(
      Object.entries(query).map(([k, v]) => /** @type {[string, string]} */ ([k, String(v)]))
    ).toString();
    await this.goto(qs ? `${this.path}?${qs}` : this.path);
    await this.heading.waitFor();
  }

  /** Gõ vào ô tìm (có độ trễ trước khi lọc). @param {string} keyword */
  async searchFor(keyword) {
    await this.search.fill(keyword);
  }

  /**
   * Chọn một mục của select lọc (Radix Select: bấm hộp rồi bấm tuỳ chọn).
   * @param {import('@playwright/test').Locator} trigger `categoryFilter` hoặc `statusFilter`
   * @param {string} option vd "Hidden", "All statuses", "Football"
   */
  async choose(trigger, option) {
    await trigger.click();
    await this.page.getByRole('option', { name: option, exact: true }).click();
  }

  /** Bấm "Clear Filters" ở trạng thái rỗng. */
  async clearFilters() {
    await this.clearFiltersButton.click();
  }

  /** Nút phân trang theo số trang. @param {number} n */
  pageButton(n) {
    return this.page
      .getByRole('button', { name: String(n), exact: true })
      .or(this.page.getByRole('link', { name: String(n), exact: true }))
      .first();
  }

  /**
   * Dòng của sản phẩm có tên đúng `name`, kèm các ô con theo cột §6.2.
   * @param {string} name
   */
  row(name) {
    const root = this.rows.filter({ has: this.page.getByRole('link', { name, exact: true }) });
    const cells = root.locator('td');
    return {
      root,
      name: root.getByRole('link', { name, exact: true }),
      /** Dòng mờ dưới tên: style code. */
      styleCode: cells.nth(1).locator('div, span, p').last(),
      category: cells.nth(2),
      gender: cells.nth(3),
      price: cells.nth(4),
      stock: cells.nth(5),
      status: cells.nth(6),
      updated: cells.nth(7),
      actions: root.getByRole('button', { name: `Actions for ${name}`, exact: true }),
    };
  }

  /** Tên sản phẩm (link) của mọi dòng đang hiện, theo thứ tự. */
  async rowNames() {
    return this.rows.getByRole('link').allInnerTexts();
  }

  /** Mục trong menu "⋯" đang mở. @param {string} name vd "Edit", "Publish", "Hide", "View in Store" */
  menuItem(name) {
    return this.page.getByRole('menuitem', { name, exact: true });
  }
}
