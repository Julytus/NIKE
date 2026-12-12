import { BasePage } from './BasePage.js';
import { HeaderComponent } from './components/HeaderComponent.js';

/**
 * Một thẻ đơn ở `/orders` (`<li data-testid="order-card" data-order-code>`) — plan don-cua-toi §6.2: ngày, mã,
 * trạng thái, tối đa 4 ảnh nhỏ (+ "+<n>"), "<n> items · <tổng>", link "View Order".
 */
export class OrderCard {
  /** @param {import('@playwright/test').Locator} root */
  constructor(root) {
    this.root = root;
    this.date = root.getByTestId('order-card-date');
    this.code = root.getByTestId('order-card-code');
    this.status = root.getByTestId('order-card-status');
    this.thumbs = root.getByRole('img');
    this.more = root.getByTestId('order-card-more');
    this.summary = root.getByTestId('order-card-summary');
    this.view = root.getByRole('link', { name: /^View order DH\d{10}$/ });
  }

  /** `data-order-code` của thẻ. */
  async orderCode() {
    return this.root.getAttribute('data-order-code');
  }
}

/**
 * Trang `/orders` (plan don-cua-toi §6.2): H1 "Orders", danh sách thẻ đơn mới nhất trước, "Load More", trạng thái
 * rỗng / đang tải / lỗi. Bắt đăng nhập ở `beforeLoad`.
 */
export class OrdersPage extends BasePage {
  path = '/orders';

  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    super(page);
    this.header = new HeaderComponent(page);
    this.main = page.getByRole('main');
    this.heading = this.main.getByRole('heading', { level: 1 });
    this.list = this.main.getByRole('list', { name: 'Orders', exact: true });
    this.cards = this.main.getByTestId('order-card');
    this.loadMore = this.main.getByRole('button', { name: /^(Load More|Loading…)$/ });

    this.empty = page.getByTestId('orders-empty');
    this.shopAllShoes = this.main.getByRole('link', { name: 'Shop All Shoes', exact: true });
    this.skeleton = page.getByTestId('orders-skeleton');
    this.error = this.main.getByText("Couldn't load your orders.", { exact: true });
    this.tryAgain = this.main.getByRole('button', { name: 'Try Again', exact: true });
  }

  /** Thẻ thứ `i` (0-based). @param {number} i */
  card(i) {
    return new OrderCard(this.cards.nth(i));
  }

  /** Thẻ theo mã đơn. @param {string} code */
  cardOf(code) {
    return new OrderCard(
      this.main.locator(`[data-testid="order-card"][data-order-code="${code}"]`)
    );
  }

  /** Mã đơn của mọi thẻ theo thứ tự. */
  async codes() {
    return this.cards.evaluateAll((els) => els.map((el) => el.getAttribute('data-order-code')));
  }
}
