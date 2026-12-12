import { BasePage } from './BasePage.js';

/**
 * Trang quản trị danh sách đơn `/admin/orders` (plan quan-ly-don-hang §6.2): tab trạng thái có đếm, ô tìm, đếm
 * "<n> orders", bảng (cột Order / Date / Customer / Items / Total / Status, menu "⋯"), trạng thái rỗng.
 * Bộ lọc nằm trên URL (`keyword`, `status`, `page`).
 */
export class AdminOrderListPage extends BasePage {
  path = '/admin/orders';

  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    super(page);
    this.heading = page.getByRole('heading', { name: 'Orders', exact: true, level: 1 });
    this.description = page.getByText('Review, confirm and ship customer orders.', {
      exact: true,
    });
    this.search = page.getByPlaceholder('Search by order code, name, phone or email...');
    this.count = page.getByTestId('admin-order-count');
    this.rows = page.getByTestId('admin-order-row');
    this.noMatch = page.getByText('No orders match your filters.', { exact: true });
    this.noOrders = page.getByText('No orders yet.', { exact: true });
    this.clearFiltersButton = page.getByRole('button', { name: 'Clear Filters', exact: true });
  }

  /**
   * Mở `/admin/orders` với query (`keyword`, `status`, `page`) và chờ tiêu đề.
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
   * Tab trạng thái theo tên (không kèm số), vd "Order Placed" → tab "Order Placed (3)".
   * @param {string} name
   */
  tab(name) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return this.page.getByRole('tab', { name: new RegExp(`^${escaped} \\(\\d+\\)$`) });
  }

  /** Bấm "Clear Filters" ở trạng thái rỗng. */
  async clearFilters() {
    await this.clearFiltersButton.click();
  }

  /** Mã đơn (link) của mọi dòng đang hiện, theo thứ tự. */
  async rowCodes() {
    return this.rows.getByRole('link').allInnerTexts();
  }

  /**
   * Dòng của đơn `code`: `root`, link mã, badge trạng thái, nút menu "⋯".
   * @param {string} code
   */
  row(code) {
    const root = this.page.locator(`[data-testid="admin-order-row"][data-order-code="${code}"]`);
    return {
      root,
      code: root.getByRole('link', { name: code, exact: true }),
      status: root.getByTestId('admin-order-status'),
      actions: root.getByRole('button', { name: `Actions for order ${code}`, exact: true }),
    };
  }

  /**
   * Ô của dòng `code` ở cột có tiêu đề `column` ("Date", "Customer", "Items", "Total"…). Vị trí cột đọc từ
   * `<thead>` nên không phụ thuộc bảng có cột chọn hay không.
   * @param {string} code
   * @param {string} column
   */
  async cell(code, column) {
    const headers = (await this.page.locator('table thead th').allInnerTexts()).map((h) =>
      h.trim()
    );
    const index = headers.indexOf(column);
    if (index < 0) throw new Error(`Không có cột "${column}" (đang có: ${headers.join(' | ')})`);
    return this.row(code).root.locator('td').nth(index);
  }

  /** Mở menu "⋯" của dòng `code`. @param {string} code */
  async openActions(code) {
    await this.row(code).actions.click();
  }

  /** Mục trong menu "⋯" đang mở. @param {string} name vd "View Details", "Confirm Order" */
  menuItem(name) {
    return this.page.getByRole('menuitem', { name, exact: true });
  }

  /** Mọi mục của menu "⋯" đang mở. */
  menuItems() {
    return this.page.getByRole('menuitem');
  }

  /** Hộp xác nhận huỷ đơn `code` (dùng chung với trang chi tiết). @param {string} code */
  cancelDialog(code) {
    return cancelDialogOf(this.page, code);
  }
}

/**
 * Hộp "Cancel order <mã>?" (plan §6.3): `root`, `description`, `keep`, `confirm`.
 * @param {import('@playwright/test').Page} page
 * @param {string} code
 */
export function cancelDialogOf(page, code) {
  const root = page.getByRole('alertdialog', { name: `Cancel order ${code}?` });
  return {
    root,
    description: root.getByText(
      "Items will go back to stock and the customer will see this order as cancelled. This can't be undone.",
      { exact: true }
    ),
    keep: root.getByRole('button', { name: 'Keep Order', exact: true }),
    confirm: root.getByRole('button', { name: /^(Cancel Order|Cancelling…)$/ }),
  };
}
