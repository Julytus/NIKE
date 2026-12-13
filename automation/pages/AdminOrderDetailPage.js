import { BasePage } from './BasePage.js';
import { cancelDialogOf } from './AdminOrderListPage.js';

/**
 * Trang quản trị chi tiết đơn `/admin/orders/$code` (plan quan-ly-don-hang §6.3): H1 "Order <mã>", badge trạng
 * thái, "Placed on …", nút bước tiếp theo / "Cancel Order" (hoặc dòng chỉ xem), các khối Items / Summary /
 * Customer / Delivery / Timeline, hộp xác nhận huỷ, "Order not found".
 */
export class AdminOrderDetailPage extends BasePage {
  path = '/admin/orders';

  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    super(page);
    this.heading = page.getByRole('heading', { level: 1 });
    this.status = page.getByTestId('admin-order-status');
    this.placedOn = page.getByText(/^Placed on \d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/);
    this.next = page.getByTestId('admin-order-next');
    this.cancel = page.getByTestId('admin-order-cancel');
    this.readonly = page.getByTestId('admin-order-readonly');
    // Lát thanh-toan-payos §6.5: dòng "Waiting for the customer to pay online." thay hàng nút; khối thanh toán
    this.awaitingNote = page.getByTestId('admin-order-awaiting');
    this.paymentBlock = page.getByText(/^Payment: /).locator('xpath=..');
    this.items = page.getByTestId('admin-order-item');
    this.timeline = page.getByTestId('admin-order-timeline');
    this.timelineSteps = this.timeline.getByRole('listitem');
    this.breadcrumbOrders = page
      .getByRole('navigation', { name: 'breadcrumb' })
      .getByRole('link', { name: 'Orders', exact: true });
    this.notFound = page.getByRole('heading', { name: 'Order not found', exact: true });
    this.notFoundText = page.getByText("This order doesn't exist or was removed.", { exact: true });
    this.backToOrders = page
      .getByRole('link', { name: 'Back to Orders', exact: true })
      .or(page.getByRole('button', { name: 'Back to Orders', exact: true }))
      .first();
  }

  /** Mở chi tiết đơn `code`. @param {string} code */
  async open(code) {
    await this.goto(`${this.path}/${code}`);
  }

  /** Khối `Card` có tiêu đề `title` ("Items", "Summary", "Customer", "Delivery", "Timeline"). @param {string} title */
  card(title) {
    return this.page.locator('[data-slot="card"]').filter({
      has: this.page.locator('[data-slot="card-title"]').getByText(title, { exact: true }),
    });
  }

  /** Mốc Timeline có nhãn bắt đầu bằng `label` (vd "Confirmed"). @param {string} label */
  timelineStep(label) {
    return this.timelineSteps.filter({ hasText: label });
  }

  /** Hộp xác nhận huỷ đơn `code`. @param {string} code */
  cancelDialog(code) {
    return cancelDialogOf(this.page, code);
  }
}
