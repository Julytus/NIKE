import { OrderResultPage } from './OrderResultPage.js';
import { gotoSettled } from '../utils/navigation.js';

/**
 * Trang chi tiết đơn `/orders/$code` (plan don-cua-toi §6.3): "‹ Back to Orders", H1 "Order <mã>", "Placed on …",
 * trạng thái, tiến trình 4 bước (hoặc hộp "Cancelled on …"), nút "Cancel Order" + hộp xác nhận, dòng khoá huỷ.
 * Kế thừa `OrderResultPage` để dùng lại locator của khối giao tới / dòng / tổng / thanh toán / "Order Not Found"
 * (cùng component, cùng testid).
 */
export class OrderDetailPage extends OrderResultPage {
  path = '/orders';

  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    super(page);
    this.backToOrders = this.main.getByRole('link', { name: /Back to Orders$/ });
    this.placedDate = page.getByTestId('order-placed-date');
    this.status = page.getByTestId('order-status');
    this.progress = page.getByTestId('order-progress');
    this.progressSteps = this.progress.getByRole('listitem');
    this.currentStep = this.progress.locator('[aria-current="step"]');
    this.cancelledNote = page.getByTestId('order-cancelled-note');
    this.cancelButton = page.getByTestId('order-cancel');
    this.cancelLocked = page.getByTestId('order-cancel-locked');
    // Lát thanh-toan-payos §6.3: đơn chờ trả / đã trả qua payOS
    this.awaitingNote = page.getByTestId('order-awaiting-note');
    this.paidDate = page.getByTestId('order-paid-date');

    this.cancelDialog = page.getByRole('alertdialog', { name: 'Cancel this order?' });
    this.cancelDialogText = this.cancelDialog.getByText(
      "Your items will be returned to stock. This can't be undone.",
      { exact: true }
    );
    this.keepOrder = this.cancelDialog.getByRole('button', { name: 'Keep Order', exact: true });
    this.confirmCancel = this.cancelDialog.getByRole('button', {
      name: /^(Cancel Order|Cancelling…)$/,
    });
  }

  /** Mở chi tiết đơn `code`. @param {string} code */
  async goto(code) {
    await gotoSettled(this.page, `${this.path}/${code}`);
  }

  /** Bấm "Cancel Order" và chờ hộp xác nhận mở. */
  async openCancel() {
    await this.cancelButton.click();
    await this.cancelDialog.waitFor({ state: 'visible' });
  }
}
