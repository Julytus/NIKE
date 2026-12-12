import { DASHBOARD_TEXT as T } from '../data/dashboard.js';

import { BasePage } from './BasePage.js';

/**
 * Dashboard quản trị ở `/admin` (plan dashboard-giay §6): nút chọn kỳ, 4 thẻ số, biểu đồ "Revenue by day" (kèm bảng
 * ẩn cho trình đọc màn hình), bảng "Top products" / "Low stock"; người không có VIEW `DASHBOARD` thấy trang chào.
 */
export class AdminDashboardPage extends BasePage {
  path = '/admin';

  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    super(page);
    this.heading = page.getByRole('heading', { level: 1, name: /^Hi[, ]/ });
    this.subtitle = page.getByText(T.subtitle, { exact: true });
    this.periodGroup = page.getByRole('group', { name: T.periodGroup, exact: true });
    this.viewOrders = page
      .getByTestId('dashboard-pending')
      .getByRole('link', { name: T.viewOrders, exact: true });
    this.chart = page.getByTestId('dashboard-chart');
    this.chartEmpty = page.getByTestId('dashboard-chart-empty');
    /** Dòng của bảng ẩn (sr-only) dưới biểu đồ, một dòng mỗi ngày. */
    this.dayRows = page.getByTestId('dashboard-day');
    this.tooltip = page.getByTestId('dashboard-chart-tooltip');
    this.topProducts = page.getByTestId('dashboard-top-products');
    this.topRows = page.getByTestId('dashboard-top-row');
    this.lowStock = page.getByTestId('dashboard-low-stock');
    this.lowRows = page.getByTestId('dashboard-low-row');
    this.skeleton = page.getByTestId('dashboard-skeleton');
    this.busy = page.locator('[aria-busy="true"]');
    this.loadError = page.getByText(T.loadError, { exact: true });
    this.tryAgain = page.getByRole('button', { name: T.tryAgain, exact: true });
    /** Trang chào cũ (không có VIEW `DASHBOARD`). */
    this.welcome = page.getByText(T.welcome, { exact: true });
    this.accountCard = page.getByText('Account', { exact: true });
  }

  /**
   * Mở `/admin` (kỳ 30 → `?days=30`; truyền chuỗi để thử giá trị sai) và chờ H1.
   * @param {{ days?: number | string }} [options]
   */
  async open({ days } = {}) {
    await this.goto(days === undefined ? this.path : `${this.path}?days=${days}`);
    await this.heading.waitFor();
  }

  /** Nút chọn kỳ "Last 7 days" / "Last 30 days". @param {string} name */
  period(name) {
    return this.periodGroup.getByRole('button', { name, exact: true });
  }

  /**
   * Thẻ số theo testid (`STAT.*`): `root`, `value` (số lớn, testid `dashboard-stat-value`).
   * Nhãn phạm vi và dòng phụ không có testid → kiểm bằng `toContainText` trên `root`.
   * @param {string} testId
   */
  stat(testId) {
    const root = this.page.getByTestId(testId);
    return { root, value: root.getByTestId('dashboard-stat-value') };
  }

  /**
   * Dòng của bảng ẩn theo nhãn ngày ngắn, vd "Dec 11" (không khớp nhầm "Dec 1").
   * @param {string} label
   */
  dayRow(label) {
    return this.dayRows.filter({ hasText: new RegExp(`\\b${label}\\b`) });
  }

  /**
   * Rê chuột lên cột thứ `index` (0-based) trong `days` cột: lấy khung vùng vẽ theo lưới ngang của recharts
   * (`.recharts-cartesian-grid`, rộng đúng vùng vẽ) rồi đặt chuột giữa dải của cột đó.
   * @param {number} index
   * @param {number} days
   */
  async hoverDay(index, days) {
    const grid = this.chart.locator('.recharts-cartesian-grid').first();
    const box = await grid.boundingBox();
    if (!box) throw new Error('Không thấy vùng vẽ của biểu đồ');
    await this.page.mouse.move(
      box.x + ((index + 0.5) * box.width) / days,
      box.y + box.height * 0.75
    );
  }

  /** Link tên sản phẩm (ở "Top products" hoặc "Low stock"). @param {string} name */
  productLink(name) {
    return this.page.getByRole('link', { name, exact: true });
  }
}
