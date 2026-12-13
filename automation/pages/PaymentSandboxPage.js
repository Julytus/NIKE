import { BasePage } from './BasePage.js';

/**
 * Trang thanh toán giả lập `/payment/sandbox/$orderCode` (plan thanh-toan-payos §6.4): dải vàng "Test payment — …",
 * H1 "Payment Sandbox", Order / Amount / Expires at, nút "Pay <tiền>" + "Cancel Payment"; khi link không dùng được
 * thì hiện thông báo + link "Back to store".
 */
export class PaymentSandboxPage extends BasePage {
  path = '/payment/sandbox';

  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    super(page);
    this.banner = page.getByTestId('sandbox-banner');
    this.heading = page.getByRole('heading', { level: 1 });
    this.amount = page.getByTestId('sandbox-amount');
    this.expires = page.getByTestId('sandbox-expires');
    this.payButton = page.getByRole('button', { name: /^(Pay .+|Processing…)$/ });
    this.cancelButton = page.getByRole('button', { name: /^(Cancel Payment|Processing…)$/ });
    this.backToStore = page.getByRole('link', { name: 'Back to store', exact: true });
  }

  /** Mở trang sandbox của `orderCode`. @param {number | string} orderCode */
  async goto(orderCode) {
    await super.goto(`${this.path}/${orderCode}`);
  }

  /** Thông báo nguyên văn trên trang. @param {string} text */
  message(text) {
    return this.page.getByText(text, { exact: true });
  }
}
