/* global window -- dùng trong page.evaluate (chạy ở trình duyệt) */
import { createApi } from '../../api/index.js';
import { seedBySlug, sizeIdOf } from '../../data/seed-products.js';
import { expect, test } from '../../fixtures/index.js';
import { newCustomer } from '../../utils/accounts.js';
import { setCart } from '../../utils/cart-storage.js';
import { docShot } from '../../utils/doc-shot.js';
import { formatVnd } from '../../utils/format.js';
import { abortRoute, apiPath, collectPageErrors, fail500 } from '../../utils/network.js';
import { scanVietnamese } from '../../utils/vietnamese.js';

/**
 * Lát `yeu-thich` (plan/yeu-thich.md §6, §9 TC-07 → TC-13): nút "Favourite" / "Favourited" ở `/t/$slug`, trang
 * `/favorites`, nút ♡ ở dòng giỏ + khối "Favourites" cuối `/cart`, khách chưa đăng nhập bấm ♡ rồi đăng nhập
 * (tự thêm), mobile, lỗi mạng khi thích (`@mock`). Mỗi test dùng một khách mới (`newCustomer`) nên danh sách
 * yêu thích riêng; giao diện đăng nhập qua `/signin`. TC-14 (a11y) nằm ở `tests/a11y/kiem-thu-giao-dien.spec.js`.
 * Desktop bỏ qua mobile-chrome; TC-12 chỉ chạy mobile-chrome.
 */

const MOBILE = 'mobile-chrome';
const ADD_URL = apiPath('/favorite/add');
const REMOVE_URL = apiPath('/favorite/remove');
const FAILED_TOAST = "Couldn't update your favourites. Please try again.";

const AF1 = seedBySlug('nike-air-force-1-07');
const ALPHAFLY = seedBySlug('nike-alphafly-4');
const CALM = seedBySlug('nike-calm-2-0');
const MAGIC_BALL = seedBySlug('air-jordan-1-low-se-magic-ball');

/** @typedef {import('@playwright/test').Page} Page */

/** Pathname hiện tại. @param {Page} page */
const pathOf = (page) => new URL(page.url()).pathname;

/**
 * Ghi lại body JSON của các request `POST …/favorite/add` và `…/favorite/remove`.
 * @param {Page} page
 */
function watchFavorite(page) {
  const state = {
    adds: /** @type {unknown[]} */ ([]),
    removes: /** @type {unknown[]} */ ([]),
  };
  page.on('request', (req) => {
    if (req.method() !== 'POST') return;
    const path = new URL(req.url()).pathname;
    if (ADD_URL.test(path)) state.adds.push(req.postDataJSON());
    if (REMOVE_URL.test(path)) state.removes.push(req.postDataJSON());
  });
  return state;
}

/**
 * Khách mới + API client của khách đó (để chuẩn bị / kiểm danh sách yêu thích).
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {import('../../api/index.js').Api} anonymous
 * @param {import('@playwright/test').TestInfo} testInfo
 */
async function newFavouriteCustomer(request, anonymous, testInfo) {
  const customer = await newCustomer(anonymous, testInfo, { prefix: 'fav', name: 'QA Favourite' });
  return { customer, api: createApi(request, customer.token) };
}

/**
 * Đăng nhập qua `/signin?redirect=<redirect>` rồi chờ về đúng trang.
 * @param {Page} page
 * @param {import('../../pages/SignInPage.js').SignInPage} signInPage
 * @param {{ email: string, password: string }} customer
 * @param {string} redirect đường dẫn (không query) sẽ về sau khi đăng nhập
 */
async function signInTo(page, signInPage, customer, redirect) {
  await signInPage.goto({ redirect });
  await signInPage.signIn(customer);
  await expect.poll(() => pathOf(page)).toBe(redirect);
}

/** Id các giày trong `my-list`. @param {{ id: number }[]} list */
const idsOf = (list) => list.map((p) => p.id);

test.describe('Yêu thích — giao diện (desktop)', () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name === MOBILE, 'Nhóm desktop (mobile: TC-12)');
  });

  test(
    'TC-07 thích / bỏ thích ở trang chi tiết',
    { tag: '@smoke' },
    async (
      {
        page,
        request,
        api: anonymous,
        signInPage,
        productDetailPage: pdp,
        favoritesPage: favorites,
      },
      testInfo
    ) => {
      const errors = collectPageErrors(page);
      const { customer, api } = await newFavouriteCustomer(request, anonymous, testInfo);
      const watch = watchFavorite(page);
      await signInTo(page, signInPage, customer, `/t/${AF1.slug}`);

      await test.step('ban đầu "Favourite", chưa nhấn', async () => {
        await expect(pdp.heading).toHaveText(AF1.name);
        await expect(pdp.favorite).toBeEnabled();
        await expect(pdp.favorite).toHaveText('Favourite');
        await expect(pdp.favorite).toHaveAttribute('aria-pressed', 'false');
      });

      await test.step('bấm → "Favourited", đúng 1 request add', async () => {
        await pdp.favorite.click();
        await expect(pdp.favorite).toHaveText('Favourited');
        await expect(pdp.favorite).toHaveAttribute('aria-pressed', 'true');
        await expect(pdp.favoriteStatus).toHaveText('Added to Favourites');
        await expect.poll(() => watch.adds).toEqual([{ productId: AF1.id }]);
        expect(watch.removes).toEqual([]);
      });

      await test.step('F5 vẫn "Favourited"', async () => {
        await page.reload({ waitUntil: 'load' });
        await expect(pdp.favorite).toHaveAttribute('aria-pressed', 'true');
        await expect(pdp.favorite).toHaveText('Favourited');
      });

      await test.step('icon ♡ trên header → /favorites', async () => {
        await pdp.header.favoritesLink.click();
        await expect.poll(() => pathOf(page)).toBe('/favorites');
        await expect(page).toHaveTitle('Favourites | Nike');
        await expect(favorites.heading).toHaveText('Favourites');
        await expect(favorites.count).toHaveText('(1)');
        await expect(favorites.cards).toHaveCount(1);
        const card = favorites.card(0);
        await expect(card.name).toHaveText(AF1.name);
        await expect(card.price).toHaveText(formatVnd(AF1.price));
        expect(await scanVietnamese(favorites.main)).toEqual([]);
        await docShot(page, testInfo, '01-favourites-co-the');
      });

      await test.step('quay lại trang chi tiết, bấm lần nữa → bỏ thích', async () => {
        await favorites.card(0).name.click();
        await expect.poll(() => pathOf(page)).toBe(`/t/${AF1.slug}`);
        await expect(pdp.favorite).toHaveAttribute('aria-pressed', 'true');
        await docShot(page, testInfo, '02-pdp-favourited');
        await pdp.favorite.click();
        await expect(pdp.favorite).toHaveText('Favourite');
        await expect(pdp.favorite).toHaveAttribute('aria-pressed', 'false');
        await expect(pdp.favoriteStatus).toHaveText('Removed from Favourites');
        await expect.poll(() => watch.removes).toEqual([{ productId: AF1.id }]);
        await expect.poll(async () => api.client.expectOk(await api.favorite.myList())).toEqual([]);
      });
      expect(errors).toEqual([]);
    }
  );

  test(
    'TC-08 khách chưa đăng nhập bấm ♡ → đăng nhập → tự thêm',
    { tag: '@regression' },
    async ({ page, request, api: anonymous, signInPage, productDetailPage: pdp }, testInfo) => {
      const { customer, api } = await newFavouriteCustomer(request, anonymous, testInfo);

      await pdp.goto(ALPHAFLY.slug);
      await expect(pdp.heading).toHaveText(ALPHAFLY.name);
      await expect(pdp.favorite).toHaveText('Favourite');
      await pdp.favorite.click();
      await expect.poll(() => pathOf(page)).toBe('/signin');
      expect(new URL(page.url()).searchParams.get('redirect')).toBe(`/t/${ALPHAFLY.slug}`);

      await signInPage.signIn(customer);
      await expect.poll(() => pathOf(page)).toBe(`/t/${ALPHAFLY.slug}`);
      await expect(pdp.favorite).toHaveAttribute('aria-pressed', 'true');
      await expect(pdp.favorite).toHaveText('Favourited');
      expect(idsOf(await api.client.expectOk(await api.favorite.myList()))).toEqual([ALPHAFLY.id]);
      expect(
        await page.evaluate(() => window.sessionStorage.getItem('nike.pendingFavorite'))
      ).toBeNull();

      // F5 không gọi add lần nữa
      const watch = watchFavorite(page);
      await page.reload({ waitUntil: 'load' });
      await expect(pdp.favorite).toHaveAttribute('aria-pressed', 'true');
      expect(watch.adds).toEqual([]);
    }
  );

  test(
    'TC-09 trang Favourites: thứ tự, bỏ thích, rỗng',
    { tag: '@regression' },
    async ({ page, request, api: anonymous, signInPage, favoritesPage: favorites }, testInfo) => {
      const { customer, api } = await newFavouriteCustomer(request, anonymous, testInfo);
      await api.favorite.addAll([AF1.id, CALM.id, MAGIC_BALL.id]);
      await signInTo(page, signInPage, customer, '/favorites');

      await test.step('3 thẻ theo thứ tự thêm gần nhất → cũ nhất', async () => {
        await expect(favorites.cards).toHaveCount(3);
        await expect(favorites.count).toHaveText('(3)');
        expect(await favorites.names()).toEqual([MAGIC_BALL.name, CALM.name, AF1.name]);
        expect(await favorites.productIds()).toEqual([MAGIC_BALL.id, CALM.id, AF1.id]);
        const calm = favorites.cardByName(CALM.name);
        await expect(calm.price).toHaveText(formatVnd(815000));
        await expect(calm.originalPrice).toHaveText(formatVnd(1019000));
        await expect(calm.root).toContainText('% off');
        await docShot(page, testInfo, '03-favourites-danh-sach');
      });

      await test.step('bấm thẻ → trang chi tiết, quay lại', async () => {
        await favorites.card(2).name.click();
        await expect.poll(() => pathOf(page)).toBe(`/t/${AF1.slug}`);
        await page.goBack({ waitUntil: 'load' });
        await expect(favorites.cards).toHaveCount(3);
      });

      await test.step('bỏ "Nike Calm 2.0" → còn 2, F5 vẫn 2', async () => {
        const removed = page.waitForResponse((res) => REMOVE_URL.test(new URL(res.url()).pathname));
        await favorites.cardByName(CALM.name).remove.click();
        await expect(favorites.cards).toHaveCount(2);
        await expect(favorites.count).toHaveText('(2)');
        await removed;
        await page.reload({ waitUntil: 'load' });
        await expect(favorites.cards).toHaveCount(2);
        await expect(favorites.count).toHaveText('(2)');
        expect(await favorites.names()).toEqual([MAGIC_BALL.name, AF1.name]);
      });

      await test.step('bỏ hết → trạng thái rỗng, "Shop All Shoes" → /w', async () => {
        await favorites.card(0).remove.click();
        await favorites.card(0).remove.click();
        await expect(favorites.empty).toHaveText(
          'Items added to your Favourites will be saved here.'
        );
        await expect(favorites.cards).toHaveCount(0);
        await docShot(page, testInfo, '04-favourites-rong');
        await favorites.shopAllShoes.click();
        await expect.poll(() => pathOf(page)).toBe('/w');
        await expect.poll(async () => api.client.expectOk(await api.favorite.myList())).toEqual([]);
      });
    }
  );

  test(
    'TC-10 /favorites bắt đăng nhập',
    { tag: '@regression' },
    async (
      { page, request, api: anonymous, signInPage, homePage, favoritesPage: favorites },
      testInfo
    ) => {
      const { customer } = await newFavouriteCustomer(request, anonymous, testInfo);
      await homePage.goto('/');
      await homePage.header.favoritesLink.click();
      await expect.poll(() => pathOf(page)).toBe('/signin');
      expect(new URL(page.url()).searchParams.get('redirect')).toBe('/favorites');

      await signInPage.signIn(customer);
      await expect.poll(() => pathOf(page)).toBe('/favorites');
      await expect(favorites.empty).toBeVisible();
    }
  );

  test(
    'TC-11 giỏ hàng: ♡ ở dòng + khối Favourites',
    { tag: '@regression' },
    async ({ page, request, api: anonymous, signInPage, cartPage: cart }, testInfo) => {
      const { customer } = await newFavouriteCustomer(request, anonymous, testInfo);
      await setCart(page, [
        { sizeId: sizeIdOf(AF1.slug, 'EU 42'), quantity: 1 },
        { sizeId: sizeIdOf(ALPHAFLY.slug, 'EU 42'), quantity: 2 },
      ]);

      await test.step('(a) chưa đăng nhập: khối mời đăng nhập, ♡ dòng 1 → /signin', async () => {
        await cart.goto();
        await expect(cart.items).toHaveCount(2);
        await expect(cart.favoritesHeading).toBeVisible();
        await expect(cart.favoritesSection).toContainText(
          'Want to view your favourites? Join Us or Sign In'
        );
        await expect(cart.favoritesJoinUs).toHaveAttribute('href', /redirect=%2Fcart/);
        await expect(cart.favoritesSignIn).toHaveAttribute('href', /redirect=%2Fcart/);

        await cart.lineFavorite(0).click();
        await expect.poll(() => pathOf(page)).toBe('/signin');
        expect(new URL(page.url()).searchParams.get('redirect')).toBe('/cart');

        await signInPage.signIn(customer);
        await expect.poll(() => pathOf(page)).toBe('/cart');
        await expect(cart.lineFavorite(0)).toHaveAttribute('aria-pressed', 'true');
        await expect(cart.favoritesCards).toHaveCount(1);
      });

      await test.step('(b) đã đăng nhập: ♡ dòng 2 → 2 thẻ (Alphafly trước)', async () => {
        await expect(cart.lineFavorite(1)).toHaveAttribute('aria-pressed', 'false');
        await cart.lineFavorite(1).click();
        await expect(cart.lineFavorite(1)).toHaveAttribute('aria-pressed', 'true');
        await expect(cart.favoritesCards).toHaveCount(2);
        await expect(cart.favoritesCards.getByTestId('product-name')).toHaveText([
          ALPHAFLY.name,
          AF1.name,
        ]);
        await docShot(page, testInfo, '05-gio-hang-favourites');
      });

      await test.step('bỏ ♡ dòng 1 → còn 1 thẻ, giỏ không đổi', async () => {
        await cart.lineFavorite(0).click();
        await expect(cart.lineFavorite(0)).toHaveAttribute('aria-pressed', 'false');
        await expect(cart.favoritesCards).toHaveCount(1);
        await expect(cart.favoritesCards.getByTestId('product-name')).toHaveText([ALPHAFLY.name]);
        await expect(cart.items).toHaveCount(2);
        await expect(cart.item(0).qty).toHaveText('1');
        await expect(cart.item(1).qty).toHaveText('2');
      });
    }
  );
});

test.describe('Yêu thích — mobile', () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== MOBILE, 'Chỉ mobile-chrome');
  });

  test(
    'TC-12 mobile',
    { tag: '@regression' },
    async (
      {
        page,
        request,
        api: anonymous,
        signInPage,
        homePage,
        favoritesPage: favorites,
        productDetailPage: pdp,
      },
      testInfo
    ) => {
      const { customer, api } = await newFavouriteCustomer(request, anonymous, testInfo);
      await api.favorite.addAll([AF1.id, MAGIC_BALL.id]);
      await signInTo(page, signInPage, customer, '/');

      await test.step('menu ☰ → "Favourites", lưới 2 cột', async () => {
        const menu = await homePage.header.openMobileMenu();
        await menu.link('Favourites').click();
        await expect.poll(() => pathOf(page)).toBe('/favorites');
        await expect(favorites.cards).toHaveCount(2);
        const first = await favorites.card(0).root.boundingBox();
        const second = await favorites.card(1).root.boundingBox();
        expect(Math.abs((first?.y ?? 0) - (second?.y ?? 1))).toBeLessThan(2);
        expect(second?.x ?? 0).toBeGreaterThan((first?.x ?? 0) + 50);
        await docShot(page, testInfo, '06-favourites-mobile');
      });

      await test.step('bỏ thẻ Air Force 1 → còn 1 (để trang chi tiết của nó về "Favourite")', async () => {
        await favorites.cardByName(AF1.name).remove.click();
        await expect(favorites.cards).toHaveCount(1);
        await expect(favorites.count).toHaveText('(1)');
      });

      await test.step('trang chi tiết: nút "Favourite" rộng hết màn hình, bấm được', async () => {
        await pdp.goto(AF1.slug);
        await expect(pdp.favorite).toBeEnabled();
        await expect(pdp.favorite).toHaveText('Favourite');
        const box = await pdp.favorite.boundingBox();
        const width = page.viewportSize()?.width ?? 0;
        expect(box?.width ?? 0).toBeGreaterThan(width * 0.8);
        await pdp.favorite.click();
        await expect(pdp.favorite).toHaveAttribute('aria-pressed', 'true');
      });
    }
  );
});

test.describe('Yêu thích — mạng lỗi', () => {
  test(
    'TC-13 lỗi mạng khi thích → trả lại trạng thái',
    { tag: ['@regression', '@mock'] },
    async (
      {
        page,
        request,
        api: anonymous,
        signInPage,
        productDetailPage: pdp,
        favoritesPage: favorites,
      },
      testInfo
    ) => {
      test.skip(testInfo.project.name === MOBILE, 'Hành vi như desktop');
      const { customer, api } = await newFavouriteCustomer(request, anonymous, testInfo);
      await signInTo(page, signInPage, customer, `/t/${AF1.slug}`);
      await expect(pdp.favorite).toBeEnabled();

      await test.step('add trả 500 → nút về "Favourite" + toast', async () => {
        await page.route(ADD_URL, fail500);
        await pdp.favorite.click();
        await expect(pdp.toast(FAILED_TOAST).first()).toBeVisible();
        await expect(pdp.favorite).toHaveText('Favourite');
        await expect(pdp.favorite).toHaveAttribute('aria-pressed', 'false');
        await page.unroute(ADD_URL, fail500);
      });

      await test.step('bỏ route, thích thành công', async () => {
        await pdp.favorite.click();
        await expect(pdp.favorite).toHaveAttribute('aria-pressed', 'true');
        await expect
          .poll(async () => idsOf(await api.client.expectOk(await api.favorite.myList())))
          .toEqual([AF1.id]);
      });

      await test.step('remove bị cắt → thẻ hiện lại + toast, API vẫn còn', async () => {
        await page.route(REMOVE_URL, abortRoute);
        await favorites.goto();
        await expect(favorites.cards).toHaveCount(1);
        await favorites.card(0).remove.click();
        await expect(favorites.toast(FAILED_TOAST).first()).toBeVisible();
        await expect(favorites.cards).toHaveCount(1);
        await expect(favorites.count).toHaveText('(1)');
        expect(idsOf(await api.client.expectOk(await api.favorite.myList()))).toEqual([AF1.id]);
      });
    }
  );
});
