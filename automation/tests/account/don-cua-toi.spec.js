/* global window -- dùng trong evaluate (chạy ở trình duyệt) */
import { createApi } from '../../api/index.js';
import {
  DELIVERY,
  MY_ORDER_MESSAGES as MY,
  MY_ORDER_SIZES as S,
  ORDER_PROGRESS_STEPS,
  formatOrderDate,
  itemsText,
  orderBody,
} from '../../data/orders.js';
import { seedSizeOf } from '../../data/seed-products.js';
import { expect, test } from '../../fixtures/index.js';
import { newCustomer } from '../../utils/accounts.js';
import { setCart } from '../../utils/cart-storage.js';
import { docShot } from '../../utils/doc-shot.js';
import { formatVnd } from '../../utils/format.js';
import { laneOf } from '../../utils/lane.js';
import { apiPath, collectPageErrors, countRequests } from '../../utils/network.js';
import { scanVietnamese } from '../../utils/vietnamese.js';

/**
 * Lát `don-cua-toi` (plan/don-cua-toi.md §6, §9 TC-09 → TC-16): mục "Orders" ở menu tài khoản, trang `/orders`
 * (thẻ đơn, "Load More", rỗng), `/orders/$code` (tiến trình, huỷ có xác nhận, khoá huỷ, "Order Not Found"), link
 * "View Order" ở trang xác nhận, mobile. Pha `@stock` (test nào cũng tạo đơn). Mỗi test một khách mới
 * (`newCustomer`, tên "QA Orders") đăng nhập qua `/signin`; đơn chuẩn bị bằng API. TC-17 nằm ở
 * `tests/e2e-flows/kiem-thu-hoi-quy.spec.js`, TC-18 ở `tests/a11y/kiem-thu-giao-dien.spec.js`.
 * Desktop bỏ qua mobile-chrome; TC-16 chỉ chạy mobile-chrome.
 */

const MOBILE = 'mobile-chrome';
const NAME = 'QA Orders';
const MY_LIST_URL = apiPath('/shop-order/my-list');
const CANCELLED_TOAST = 'Order cancelled';

/** @typedef {import('@playwright/test').Page} Page */
/** @typedef {import('../../api/index.js').Api} Api */
/** @typedef {{ sizeId: number, quantity: number }} CartItem */

/** Pathname hiện tại. @param {Page} page */
const pathOf = (page) => new URL(page.url()).pathname;

/**
 * Khách mới + API client của khách đó.
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {Api} anonymous
 * @param {import('@playwright/test').TestInfo} testInfo
 */
async function newOrdersCustomer(request, anonymous, testInfo) {
  const customer = await newCustomer(anonymous, testInfo);
  return { customer, api: createApi(request, customer.token) };
}

/**
 * Đăng nhập qua `/signin?redirect=<redirect>` rồi chờ về đúng trang.
 * @param {Page} page
 * @param {import('../../pages/SignInPage.js').SignInPage} signInPage
 * @param {{ email: string, password: string }} customer
 * @param {string} redirect
 */
async function signInTo(page, signInPage, customer, redirect) {
  await signInPage.goto({ redirect });
  await signInPage.signIn(customer);
  await expect.poll(() => pathOf(page)).toBe(redirect);
}

/** Đặt đơn COD qua API, khẳng định 200. @param {Api} api @param {CartItem[]} items */
async function placeOk(api, items) {
  return api.client.expectOk(await api.order.create(orderBody(items)));
}

/** Đặt tồn kho của nhiều size. @param {Api} admin @param {number[]} sizeIds @param {number} stock */
async function setStocks(admin, sizeIds, stock) {
  for (const sizeId of new Set(sizeIds)) await admin.testSupport.setStockOk(sizeId, stock);
}

/** Tồn kho hiện tại của một size. @param {Api} api @param {number} sizeId */
async function stockNow(api, sizeId) {
  const found = seedSizeOf(sizeId);
  if (!found) throw new Error(`size ${sizeId} không có trong products.json`);
  const detail = await api.client.expectOk(await api.product.get(found.product.slug));
  return /** @type {number} */ (
    detail.sizes.find((/** @type {{ id: number }} */ s) => s.id === sizeId).stock
  );
}

/** Màu chữ tính được của phần tử. @param {import('@playwright/test').Locator} locator */
const colorOf = (locator) => locator.evaluate((el) => window.getComputedStyle(el).color);

test.describe('Đơn của tôi — giao diện @stock', () => {
  test.describe('desktop', () => {
    test.beforeEach(({}, testInfo) => {
      test.skip(testInfo.project.name === MOBILE, 'Nhóm desktop (mobile: TC-16)');
    });

    test(
      'TC-09 vào Orders từ menu, xem thẻ đơn',
      { tag: '@smoke' },
      async (
        { page, request, api: anonymous, apiAs, signInPage, ordersPage: orders },
        testInfo
      ) => {
        const errors = collectPageErrors(page);
        const admin = await apiAs('admin');
        await setStocks(admin, [...S.twoLines, ...S.sixLines], 20);
        const { customer, api } = await newOrdersCustomer(request, anonymous, testInfo);
        const [a, b] = S.twoLines;
        const small = await placeOk(api, [
          { sizeId: a, quantity: 1 },
          { sizeId: b, quantity: 2 },
        ]);
        const big = await placeOk(
          api,
          S.sixLines.map((sizeId) => ({ sizeId, quantity: 1 }))
        );

        await signInTo(page, signInPage, customer, '/');
        await orders.header.openOrders(NAME);

        await expect(page).toHaveTitle('Orders | Nike');
        await expect(orders.heading).toHaveText('Orders');
        await expect(orders.list).toBeVisible();
        await expect(orders.cards).toHaveCount(2);
        expect(await orders.codes()).toEqual([big.code, small.code]);

        await test.step('thẻ 1: đơn 6 dòng → 4 ảnh + "+2"', async () => {
          const card = orders.card(0);
          await expect(card.date).toHaveText(formatOrderDate(big.createdTime));
          await expect(card.code).toHaveText(big.code);
          await expect(card.status).toHaveText('Order Placed');
          await expect(card.thumbs).toHaveCount(4);
          await expect(card.thumbs.first()).toHaveAttribute('alt', big.items[0].productName);
          await expect(card.more).toHaveText('+2');
          await expect(card.summary).toHaveText(`${itemsText(6)} · ${formatVnd(big.total)}`);
          await expect(card.view).toHaveAttribute('aria-label', `View order ${big.code}`);
          await expect(card.view).toHaveText('View Order');
        });

        await test.step('thẻ 2: đơn 2 dòng, 3 đôi', async () => {
          const card = orders.card(1);
          await expect(card.code).toHaveText(small.code);
          await expect(card.thumbs).toHaveCount(2);
          await expect(card.more).toHaveCount(0);
          await expect(card.summary).toHaveText(`${itemsText(3)} · ${formatVnd(small.total)}`);
        });

        await expect(orders.loadMore).toHaveCount(0);
        expect(await scanVietnamese(orders.main)).toEqual([]);
        await docShot(page, testInfo, '01-orders-danh-sach');
        expect(errors).toEqual([]);
      }
    );

    test(
      'TC-10 chi tiết + huỷ đơn',
      { tag: '@smoke' },
      async (
        {
          page,
          request,
          api: anonymous,
          apiAs,
          signInPage,
          ordersPage: orders,
          orderDetailPage: detail,
        },
        testInfo
      ) => {
        const errors = collectPageErrors(page);
        const size = S.detailLanes[laneOf(testInfo)];
        const admin = await apiAs('admin');
        await admin.testSupport.setStockOk(size, 20);
        const { customer, api } = await newOrdersCustomer(request, anonymous, testInfo);
        const order = await placeOk(api, [{ sizeId: size, quantity: 2 }]);
        const cancels = countRequests(page, apiPath(`/shop-order/cancel/${order.id}`), {
          method: 'POST',
        });

        await signInTo(page, signInPage, customer, '/orders');
        await orders.cardOf(order.code).view.click();
        await expect.poll(() => pathOf(page)).toBe(`/orders/${order.code}`);

        await test.step('đọc trang chi tiết', async () => {
          await expect(page).toHaveTitle(`Order ${order.code} | Nike`);
          await expect(detail.heading).toHaveText(`Order ${order.code}`);
          await expect(detail.placedDate).toHaveText(
            `Placed on ${formatOrderDate(order.createdTime)}`
          );
          await expect(detail.status).toHaveText('Order Placed');
          await expect(detail.progressSteps).toHaveText([...ORDER_PROGRESS_STEPS]);
          await expect(detail.currentStep).toHaveCount(1);
          await expect(detail.currentStep).toHaveText('Order Placed');
          await expect(detail.receiver).toHaveText(DELIVERY.receiverName);
          await expect(detail.items).toHaveCount(1);
          await expect(detail.item(0).name).toHaveText(order.items[0].productName);
          await expect(detail.item(0).qty).toHaveText('Qty 2');
          await expect(detail.total).toHaveText(formatVnd(order.total));
          await expect(detail.payment).toHaveText('Cash on Delivery');
          await expect(detail.cancelButton).toHaveText('Cancel Order');
          await expect(detail.cancelLocked).toHaveCount(0);
          expect(await scanVietnamese(detail.main)).toEqual([]);
          await docShot(page, testInfo, '02-order-chi-tiet');
        });

        await test.step('"Keep Order" → không gửi request', async () => {
          await detail.openCancel();
          await expect(detail.cancelDialogText).toBeVisible();
          await docShot(page, testInfo, '03-hop-huy-don');
          await detail.keepOrder.click();
          await expect(detail.cancelDialog).toBeHidden();
          expect(cancels.count).toBe(0);
          await expect(detail.cancelButton).toBeVisible();
        });

        await test.step('"Cancel Order" → huỷ, đúng 1 request', async () => {
          await detail.openCancel();
          await detail.confirmCancel.click();
          await expect(detail.toast(CANCELLED_TOAST)).toBeVisible();
          await expect(detail.status).toHaveText('Cancelled');
          const now = await api.client.expectOk(await api.order.get(order.code));
          expect(now.status).toBe('CANCELLED');
          await expect(detail.cancelledNote).toHaveText(
            `Cancelled on ${formatOrderDate(now.cancelledTime)}`
          );
          await expect(detail.progress).toHaveCount(0);
          await expect(detail.cancelButton).toHaveCount(0);
          expect(cancels.count).toBe(1);
          await docShot(page, testInfo, '04-da-huy');
        });

        await test.step('"Back to Orders" → thẻ "Cancelled"', async () => {
          await detail.backToOrders.click();
          await expect.poll(() => pathOf(page)).toBe('/orders');
          await expect(orders.cardOf(order.code).status).toHaveText('Cancelled');
        });

        expect(await stockNow(anonymous, size)).toBe(20);
        expect(errors).toEqual([]);
      }
    );

    test(
      'TC-11 đơn không huỷ được + lỗi huỷ do đổi trạng thái',
      { tag: '@regression' },
      async (
        { page, request, api: anonymous, apiAs, signInPage, orderDetailPage: detail },
        testInfo
      ) => {
        const admin = await apiAs('admin');
        await admin.testSupport.setStockOk(S.misc, 20);
        const { customer, api } = await newOrdersCustomer(request, anonymous, testInfo);
        const line = [{ sizeId: S.misc, quantity: 1 }];
        const shipped = await placeOk(api, line);
        const racing = await placeOk(api, line);
        await admin.testSupport.setOrderStatusOk(shipped.code, 'SHIPPING');

        await test.step('đơn SHIPPING: tiến trình tới "Shipped", khoá huỷ', async () => {
          await signInTo(page, signInPage, customer, `/orders/${shipped.code}`);
          await expect(detail.status).toHaveText('Shipped');
          await expect(detail.progressSteps).toHaveText([...ORDER_PROGRESS_STEPS]);
          await expect(detail.currentStep).toHaveText('Shipped');
          await expect(detail.progressSteps.nth(2)).toHaveAttribute('aria-current', 'step');
          const colors = await Promise.all(
            [0, 1, 2, 3].map((i) => colorOf(detail.progressSteps.nth(i)))
          );
          expect(new Set(colors.slice(0, 3)).size, `màu 3 bước đầu: ${colors}`).toBe(1);
          expect(colors[3], `bước 4 chưa tới phải khác màu: ${colors}`).not.toBe(colors[0]);
          await expect(detail.cancelLocked).toHaveText(MY.cannotCancel);
          await expect(detail.cancelButton).toHaveCount(0);
          await docShot(page, testInfo, '05-khong-huy-duoc');
        });

        await test.step('đơn vừa được xác nhận lúc khách bấm huỷ → toast lỗi, tải lại', async () => {
          await detail.goto(racing.code);
          await expect(detail.cancelButton).toBeVisible();
          await admin.testSupport.setOrderStatusOk(racing.code, 'CONFIRMED');
          await detail.openCancel();
          await detail.confirmCancel.click();
          await expect(detail.toast(MY.cannotCancel)).toBeVisible();
          await expect(detail.status).toHaveText('Confirmed');
          await expect(detail.cancelButton).toHaveCount(0);
          await expect(detail.cancelLocked).toHaveText(MY.cannotCancel);
        });
      }
    );

    test(
      'TC-12 rỗng + bắt đăng nhập',
      { tag: '@regression' },
      async ({ page, request, api: anonymous, signInPage, ordersPage: orders }, testInfo) => {
        const { customer } = await newOrdersCustomer(request, anonymous, testInfo);

        await orders.goto();
        await expect.poll(() => pathOf(page)).toBe('/signin');
        expect(new URL(page.url()).searchParams.get('redirect')).toBe('/orders');
        await signInPage.signIn(customer);
        await expect.poll(() => pathOf(page)).toBe('/orders');

        await expect(orders.empty).toContainText("You haven't placed any orders yet.");
        await expect(orders.cards).toHaveCount(0);
        await docShot(page, testInfo, '06-chua-co-don');
        await orders.shopAllShoes.click();
        await expect.poll(() => pathOf(page)).toBe('/w');
      }
    );

    test(
      'TC-13 không thấy đơn',
      { tag: '@regression' },
      async (
        { page, request, api: anonymous, apiAs, signInPage, orderDetailPage: detail },
        testInfo
      ) => {
        const admin = await apiAs('admin');
        const khach1 = await apiAs('khach1');
        await admin.testSupport.setStockOk(S.misc, 20);
        const other = await placeOk(khach1, [{ sizeId: S.misc, quantity: 1 }]);
        const { customer } = await newOrdersCustomer(request, anonymous, testInfo);

        for (const [label, code] of [
          ['đơn của khách khác', other.code],
          ['mã không có', 'DH0000000000'],
        ]) {
          await test.step(label, async () => {
            if (label === 'đơn của khách khác')
              await signInTo(page, signInPage, customer, `/orders/${code}`);
            else await detail.goto(code);
            await expect(detail.notFound).toBeVisible();
            await expect(detail.heading).toHaveText('Order Not Found');
            await expect(detail.notFoundText).toBeVisible();
            await expect(detail.notFoundBack).toBeVisible();
          });
        }
        await detail.notFoundBack.click();
        await expect.poll(() => pathOf(page)).toBe('/orders');
      }
    );

    test(
      'TC-14 Load More',
      { tag: '@regression' },
      async (
        { page, request, api: anonymous, apiAs, signInPage, ordersPage: orders },
        testInfo
      ) => {
        const admin = await apiAs('admin');
        await setStocks(admin, S.many, 20);
        const { customer, api } = await newOrdersCustomer(request, anonymous, testInfo);
        const created = [];
        for (const sizeId of S.many)
          created.push((await placeOk(api, [{ sizeId, quantity: 1 }])).code);
        const lists = countRequests(page, MY_LIST_URL, { method: 'GET' });

        await signInTo(page, signInPage, customer, '/orders');
        await expect(orders.cards).toHaveCount(10);
        await expect(orders.loadMore).toHaveText('Load More');

        await orders.loadMore.click();
        await expect(orders.cards).toHaveCount(12);
        await expect(orders.loadMore).toHaveCount(0);
        expect(await orders.codes()).toEqual([...created].reverse());
        expect(lists.urls.map((u) => new URL(u).searchParams.get('page'))).toEqual(['1', '2']);
      }
    );

    test(
      'TC-15 từ trang xác nhận sang chi tiết',
      { tag: '@regression' },
      async (
        {
          page,
          request,
          api: anonymous,
          apiAs,
          signInPage,
          checkoutPage: checkout,
          orderResultPage: result,
          orderDetailPage: detail,
        },
        testInfo
      ) => {
        const admin = await apiAs('admin');
        await admin.testSupport.setStockOk(S.misc, 20);
        const { customer } = await newOrdersCustomer(request, anonymous, testInfo);
        await signInTo(page, signInPage, customer, '/');
        await setCart(page, [{ sizeId: S.misc, quantity: 1 }]);

        await checkout.goto();
        await expect(checkout.items).toHaveCount(1);
        await checkout.fillDelivery(DELIVERY);
        await checkout.placeOrder.click();
        await expect
          .poll(() => pathOf(page), { timeout: 15_000 })
          .toMatch(/^\/checkout\/result\/DH\d{10}$/);
        const code = pathOf(page).split('/').pop() ?? '';

        await expect(result.viewOrder).toHaveText('View Order');
        await result.viewOrder.click();
        await expect.poll(() => pathOf(page)).toBe(`/orders/${code}`);
        await expect(detail.heading).toHaveText(`Order ${code}`);
        await expect(detail.status).toHaveText('Order Placed');
        await expect(detail.cancelButton).toBeVisible();
      }
    );
  });

  test.describe('mobile', () => {
    test.beforeEach(({}, testInfo) => {
      test.skip(testInfo.project.name !== MOBILE, 'Chỉ mobile-chrome');
    });

    test(
      'TC-16 mobile: menu → Orders → chi tiết → huỷ',
      { tag: '@regression' },
      async (
        {
          page,
          request,
          api: anonymous,
          apiAs,
          signInPage,
          ordersPage: orders,
          orderDetailPage: detail,
        },
        testInfo
      ) => {
        const errors = collectPageErrors(page);
        const admin = await apiAs('admin');
        await admin.testSupport.setStockOk(S.misc, 20);
        const { customer, api } = await newOrdersCustomer(request, anonymous, testInfo);
        const order = await placeOk(api, [{ sizeId: S.misc, quantity: 1 }]);

        await signInTo(page, signInPage, customer, '/');
        await orders.header.openOrders(NAME);
        await expect(orders.heading).toHaveText('Orders');

        await test.step('"View Order" rộng hết thẻ', async () => {
          const card = orders.cardOf(order.code);
          await expect(card.view).toBeVisible();
          const cardBox = await card.root.boundingBox();
          const viewBox = await card.view.boundingBox();
          expect(viewBox?.width ?? 0).toBeGreaterThan((cardBox?.width ?? Infinity) * 0.8);
          await docShot(page, testInfo, '07-orders-mobile');
          await card.view.click();
        });

        await test.step('tiến trình xếp dọc', async () => {
          await expect.poll(() => pathOf(page)).toBe(`/orders/${order.code}`);
          await expect(detail.progressSteps).toHaveCount(4);
          const boxes = [];
          for (let i = 0; i < 4; i++) boxes.push(await detail.progressSteps.nth(i).boundingBox());
          for (let i = 1; i < 4; i++) {
            expect(boxes[i]?.y ?? 0).toBeGreaterThan(boxes[i - 1]?.y ?? 0);
            expect(Math.abs((boxes[i]?.x ?? 0) - (boxes[0]?.x ?? 0))).toBeLessThan(2);
          }
          await docShot(page, testInfo, '08-order-chi-tiet-mobile');
        });

        await test.step('huỷ đơn', async () => {
          await detail.openCancel();
          await detail.confirmCancel.click();
          await expect(detail.toast(CANCELLED_TOAST)).toBeVisible();
          await expect(detail.status).toHaveText('Cancelled');
          await expect(detail.cancelButton).toHaveCount(0);
        });

        expect(errors).toEqual([]);
      }
    );
  });
});
