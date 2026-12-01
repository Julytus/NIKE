import { BasePage } from './BasePage.js';
import { HeaderComponent } from './components/HeaderComponent.js';
import { ProductCard } from './components/ProductCard.js';

/**
 * Một thẻ ở `/favorites` (`data-testid="favorite-card"`, `data-product-id`) — plan yeu-thich §6.3: thẻ `ProductCard`
 * (tên, phụ đề, giá, giá gốc gạch) cộng nút tim "Remove <tên> from Favourites" (`favorite-remove`).
 */
export class FavoriteCard extends ProductCard {
  /** @param {import('@playwright/test').Locator} root */
  constructor(root) {
    super(root);
    this.remove = root.getByTestId('favorite-remove');
  }

  /** `data-product-id` của thẻ. */
  async productId() {
    return Number(await this.root.getAttribute('data-product-id'));
  }
}

/**
 * Trang `/favorites` (plan yeu-thich §6.3): H1 "Favourites" + số mục, lưới thẻ, bỏ yêu thích, trạng thái
 * trống / đang tải / lỗi. Bắt đăng nhập ở `beforeLoad`.
 */
export class FavoritesPage extends BasePage {
  path = '/favorites';

  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    super(page);
    this.header = new HeaderComponent(page);
    this.main = page.getByRole('main');
    this.heading = this.main.getByRole('heading', { level: 1 });
    /** Số mục màu xám cạnh H1, vd "(3)". */
    this.count = page.getByTestId('favorites-count');
    this.cards = this.main.getByTestId('favorite-card');

    this.empty = page.getByTestId('favorites-empty');
    this.shopAllShoes = this.main.getByRole('link', { name: 'Shop All Shoes', exact: true });
    this.skeleton = page.getByTestId('favorites-skeleton');
    this.error = this.main.getByText("Couldn't load your favourites.", { exact: true });
    this.tryAgain = this.main.getByRole('button', { name: 'Try Again', exact: true });
  }

  /** Thẻ thứ `i` (0-based). @param {number} i */
  card(i) {
    return new FavoriteCard(this.cards.nth(i));
  }

  /** Thẻ theo tên giày hiển thị (khớp chính xác `product-name`). @param {string} name */
  cardByName(name) {
    return new FavoriteCard(
      this.cards.filter({
        has: this.page.getByTestId('product-name').getByText(name, { exact: true }),
      })
    );
  }

  /** `data-product-id` của mọi thẻ theo thứ tự. */
  async productIds() {
    const ids = await this.cards.evaluateAll((els) =>
      els.map((el) => el.getAttribute('data-product-id'))
    );
    return ids.map(Number);
  }

  /** Tên các thẻ theo thứ tự. */
  names() {
    return this.cards.getByTestId('product-name').allTextContents();
  }
}
