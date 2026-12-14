import { createApi } from '../../api/index.js';
import { storageStateOf } from '../../data/accounts.js';
import { DELIVERY, formatOrderDate, orderBody } from '../../data/orders.js';
import {
  PAYMENT_PAYOS,
  PAYOS_MESSAGES as M,
  PAYOS_SIZES as S,
  PAYOS_UI as UI,
  hhmmOf,
} from '../../data/payos.js';
import { expectedCartCheck } from '../../data/seed-products.js';
import { expect, test } from '../../fixtures/index.js';
import { AdminOrderDetailPage } from '../../pages/AdminOrderDetailPage.js';
import { AdminOrderListPage } from '../../pages/AdminOrderListPage.js';
import { newCustomer } from '../../utils/accounts.js';
import { readCart, setCart } from '../../utils/cart-storage.js';
import { openProjectContext } from '../../utils/contexts.js';
import { docShot } from '../../utils/doc-shot.js';
import { formatVnd } from '../../utils/format.js';
import { laneOf } from '../../utils/lane.js';
import { apiPath } from '../../utils/network.js';

/**
 * Lát `thanh-toan-payos` (plan/thanh-toan-payos.md §6, §9 TC-25 → TC-33): chọn "Bank Transfer (payOS)" ở `/checkout`,
 * trang thanh toán giả lập `/payment/sandbox/$orderCode`, 4 trạng thái trang kết quả (chờ / đã trả / huỷ / hết hạn,
 * tự cập nhật), "Awaiting Payment" ở `/orders/$code` và quản trị. Pha `@stock` (test nào cũng tạo đơn). Cổng `SANDBOX`
 * do global-setup đặt. Mỗi test một khách mới đăng nhập qua `/signin`; size theo làn (`PAYOS_SIZES.uiLanes`, không đếm tồn).
 * TC-29 giả lập 502 bằng `page.route` thay cho `sandboxDown: true` (cờ toàn cục làm test payOS ở làn khác đỏ — §12);
 * phần backend của E3 đã có ở API TC-13.
 */

const PENDING_TIMEOUT = 12_000;

/** @typedef {import('@playwright/test').Page} Page */
/** @typedef {import('../../api/index.js').Api} Api */
/** @typedef {{ id: number, code: string, total: number, payosOrderCode: number, paymentUrl: string, paymentExpiresAt: string, paidTime: string | null }} Order */

/** Pathname hiện tại. @param {Page} page */
const pathOf = (page) => new URL(page.url()).pathname;

/**
 * Chuẩn bị: tồn size của làn, khách mới + API của khách.
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {Api} anonymous
 * @param {(role: 'admin') => Promise<Api>} apiAs
 * @param {import('@playwright/test').TestInfo} testInfo
 */
async function setup(request, anonymous, apiAs, testInfo) {
  const sizeId = S.uiLanes[laneOf(testInfo)];
  const admin = await apiAs('admin');
  await admin.testSupport.setStockOk(sizeId, 50);
  const customer = await newCustomer(anonymous, testInfo, { prefix: 'payos', name: 'QA PayOS' });
  return { sizeId, admin, customer, api: createApi(request, customer.token) };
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

/** Đặt đơn PAYOS 1 đôi qua API. @param {Api} api @param {number} sizeId @returns {Promise<Order>} */
async function placePayos(api, sizeId) {
  return api.client.expectOk(
    await api.order.create(orderBody([{ sizeId, quantity: 1 }], { paymentMethod: PAYMENT_PAYOS }))
  );
}

/**
 * Ở `/checkout` (đã có giỏ, đã đăng nhập): chọn payOS, điền giao hàng, bấm "Continue to Payment", chờ tới trang
 * sandbox. Trả đơn vừa tạo (đọc từ response `create`).
 * @param {Page} page
 * @param {import('../../pages/CheckoutPage.js').CheckoutPage} checkout
 * @returns {Promise<Order>}
 */
async function continueToPayment(page, checkout) {
  await expect(checkout.items).toHaveCount(1);
  await expect(checkout.submitButton).toHaveText(UI.placeOrder);
  await checkout.payos.check();
  await expect(checkout.payos).toBeChecked();
  await expect(checkout.payosOption).toContainText(UI.optionHint);
  await expect(checkout.submitButton).toHaveText(UI.continueToPayment);
  await checkout.fillDelivery(DELIVERY);
  // Trang chuyển hẳn sang paymentUrl ngay khi nhận response (`window.location.assign`), nên `waitForResponse` không
  // còn đọc được body: chuyển tiếp request qua `route.fetch()` và đọc body ở đây, response giữ nguyên.
  /** @type {Order | undefined} */
  let order;
  await page.route(apiPath('/shop-order/create'), async (route) => {
    const response = await route.fetch();
    order = (await response.json()).result;
    await route.fulfill({ response });
  });
  await checkout.submitButton.click();
  await expect.poll(() => order?.payosOrderCode).toBeTruthy();
  await page.waitForURL(`**/payment/sandbox/${order?.payosOrderCode}`);
  // Không `unroute` ở đây: trang sandbox đang tải, tắt chặn mạng lúc này làm Chromium treo luôn vài chunk JS
  // (trang trắng, BUG-21). Bộ chặn chỉ khớp `create` nên để nguyên tới hết test là vô hại.
  return /** @type {Order} */ (order);
}

test.describe('Thanh toán payOS — giao diện @stock', () => {
  test(
    'TC-25 trả thành công trên giao diện',
    { tag: '@smoke' },
    async (
      {
        page,
        request,
        api: anonymous,
        apiAs,
        signInPage,
        checkoutPage,
        paymentSandboxPage: sandbox,
        orderResultPage: result,
        ordersPage,
      },
      testInfo
    ) => {
      const { sizeId, customer } = await setup(request, anonymous, apiAs, testInfo);
      const amount = formatVnd(expectedCartCheck([{ sizeId, quantity: 1 }]).total);
      await setCart(page, [{ sizeId, quantity: 1 }]);
      await signInTo(page, signInPage, customer, '/checkout');

      const order = await continueToPayment(page, checkoutPage);
      await docShot(page, testInfo, '01-checkout-payos');

      await test.step('trang sandbox', async () => {
        await expect(sandbox.banner).toHaveText(UI.sandboxBanner);
        await expect(sandbox.heading).toHaveText(UI.sandboxTitle);
        await expect(page).toHaveTitle(UI.sandboxTitle);
        await expect(sandbox.amount).toHaveText(amount);
        await expect(sandbox.expires).toHaveText(hhmmOf(order.paymentExpiresAt));
        await expect(sandbox.payButton).toHaveText(UI.pay(amount));
        await docShot(page, testInfo, '02-sandbox');
      });

      await sandbox.payButton.click();
      await page.waitForURL(`**/checkout/result/${order.code}`);
      await expect.poll(() => new URL(page.url()).search).toBe('');
      await expect(result.result).toHaveAttribute('data-state', 'paid');
      await expect(result.heading).toHaveText(UI.paidTitle);
      await expect(result.payNote).toHaveText(UI.paidNote(amount));
      await expect(result.header.cartLink).toHaveAccessibleName('Bag');
      expect(await readCart(page)).toEqual([]);
      await docShot(page, testInfo, '03-ket-qua-da-tra');

      await ordersPage.goto();
      await expect(ordersPage.cardOf(order.code).status).toHaveText('Order Placed');
    }
  );

  test(
    'TC-26 huỷ ở sandbox, giỏ còn',
    { tag: '@smoke' },
    async (
      {
        page,
        request,
        api: anonymous,
        apiAs,
        signInPage,
        checkoutPage,
        paymentSandboxPage: sandbox,
        orderResultPage: result,
        cartPage,
      },
      testInfo
    ) => {
      const { sizeId, customer } = await setup(request, anonymous, apiAs, testInfo);
      await setCart(page, [{ sizeId, quantity: 1 }]);
      await signInTo(page, signInPage, customer, '/checkout');
      const order = await continueToPayment(page, checkoutPage);

      await sandbox.cancelButton.click();
      await page.waitForURL(`**/checkout/result/${order.code}**`);
      await expect(result.result).toHaveAttribute('data-state', 'cancelled');
      await expect(result.heading).toHaveText(UI.cancelledTitle);
      await expect(result.payNote).toHaveText(UI.cancelledNote(order.code));
      await docShot(page, testInfo, '04-ket-qua-da-huy');

      await result.returnToBag.click();
      await expect.poll(() => pathOf(page)).toBe('/cart');
      await expect(cartPage.items).toHaveCount(1);
      await expect(cartPage.itemBySizeId(sizeId).root).toBeVisible();
    }
  );

  test(
    'TC-27 chờ trả → trang tự cập nhật',
    { tag: '@regression' },
    async (
      { page, request, api: anonymous, apiAs, signInPage, orderResultPage: result },
      testInfo
    ) => {
      const { sizeId, customer, api } = await setup(request, anonymous, apiAs, testInfo);
      const order = await placePayos(api, sizeId);
      await signInTo(page, signInPage, customer, `/checkout/result/${order.code}`);

      await expect(result.result).toHaveAttribute('data-state', 'pending');
      await expect(result.heading).toHaveText(UI.pendingTitle);
      await expect(result.payNote).toContainText(UI.pendingNote(hhmmOf(order.paymentExpiresAt)));
      await expect(result.payNote).toContainText(UI.autoUpdate);
      await expect(result.continuePayment).toHaveText(UI.continuePayment);
      await expect(result.continuePayment).toHaveAttribute('href', order.paymentUrl);
      await expect(result.cancelOrder).toBeVisible();
      await docShot(page, testInfo, '05-ket-qua-cho-tra');

      await anonymous.payment.sandboxActOk(order.payosOrderCode, 'PAY');
      await expect(result.heading).toHaveText(UI.paidTitle, { timeout: PENDING_TIMEOUT });
      await expect(result.result).toHaveAttribute('data-state', 'paid');
    }
  );

  test(
    'TC-28 hết hạn → trang tự cập nhật',
    { tag: '@regression' },
    async (
      { page, request, api: anonymous, apiAs, signInPage, orderResultPage: result },
      testInfo
    ) => {
      const { sizeId, customer, api, admin } = await setup(request, anonymous, apiAs, testInfo);
      const order = await placePayos(api, sizeId);
      await signInTo(page, signInPage, customer, `/checkout/result/${order.code}`);
      await expect(result.result).toHaveAttribute('data-state', 'pending');

      await admin.testSupport.expirePaymentOk(order.code);
      await admin.testSupport.runPaymentExpiryOk();
      await expect(result.heading).toHaveText(UI.expiredTitle, { timeout: PENDING_TIMEOUT });
      await expect(result.result).toHaveAttribute('data-state', 'expired');
      await expect(result.payNote).toHaveText(UI.expiredNote(order.code));
      await expect(result.returnToBag).toBeVisible();
      await docShot(page, testInfo, '06-ket-qua-het-han');
    }
  );

  test(
    'TC-29 cổng sập ở /checkout',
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
      },
      testInfo
    ) => {
      const { sizeId, customer } = await setup(request, anonymous, apiAs, testInfo);
      await setCart(page, [{ sizeId, quantity: 1 }]);
      await signInTo(page, signInPage, customer, '/checkout');
      await page.route(apiPath('/shop-order/create'), (route) =>
        route.fulfill({ status: 502, json: { code: 502, errorCode: 502, message: M.gatewayDown } })
      );

      await expect(checkout.items).toHaveCount(1);
      await checkout.payos.check();
      await checkout.fillDelivery(DELIVERY);
      await checkout.submitButton.click();
      await expect(checkout.error).toHaveText(M.gatewayDown);
      expect(pathOf(page)).toBe('/checkout');
      expect(await readCart(page)).toEqual([{ sizeId, quantity: 1 }]);
      await expect(checkout.fullName).toHaveValue(DELIVERY.receiverName);
      await docShot(page, testInfo, '07-checkout-cong-loi');

      await page.unroute(apiPath('/shop-order/create'));
      await checkout.cod.check();
      await expect(checkout.submitButton).toHaveText(UI.placeOrder);
      await checkout.submitButton.click();
      await expect.poll(() => pathOf(page)).toMatch(/^\/checkout\/result\/DH\d{10}$/);
      await expect(result.heading).toHaveText(UI.paidTitle);
    }
  );

  test(
    'TC-30 /orders/$code của đơn chờ trả',
    { tag: '@regression' },
    async (
      { page, request, api: anonymous, apiAs, signInPage, orderDetailPage: detail },
      testInfo
    ) => {
      const { sizeId, customer, api } = await setup(request, anonymous, apiAs, testInfo);
      const order = await placePayos(api, sizeId);
      await signInTo(page, signInPage, customer, `/orders/${order.code}`);

      await expect(detail.status).toHaveText(UI.awaitingLabel);
      await expect(detail.awaitingNote).toContainText(
        UI.awaitingNote(hhmmOf(order.paymentExpiresAt))
      );
      await expect(detail.continuePayment).toHaveText(UI.continuePayment);
      await expect(detail.continuePayment).toHaveAttribute('href', order.paymentUrl);
      await expect(detail.progress).toHaveCount(0);
      await expect(detail.payment).toContainText(UI.option);
      await docShot(page, testInfo, '08-don-cho-tra');

      await detail.openCancel();
      await detail.confirmCancel.click();
      await expect(detail.toast(UI.orderCancelledToast)).toBeVisible();
      await expect(detail.status).toHaveText('Cancelled');
      await expect(detail.awaitingNote).toHaveCount(0);
    }
  );

  test(
    'TC-31 chi tiết đơn đã trả',
    { tag: '@regression' },
    async (
      { page, request, api: anonymous, apiAs, signInPage, orderDetailPage: detail },
      testInfo
    ) => {
      const { sizeId, customer, api } = await setup(request, anonymous, apiAs, testInfo);
      const order = await placePayos(api, sizeId);
      await anonymous.payment.sandboxActOk(order.payosOrderCode, 'PAY');
      const paid = await api.client.expectOk(await api.order.get(order.code));
      await signInTo(page, signInPage, customer, `/orders/${order.code}`);

      await expect(detail.payment).toContainText(UI.option);
      await expect(detail.paidDate).toHaveText(UI.paidOn(formatOrderDate(paid.paidTime)));
      await expect(detail.status).toHaveText('Order Placed');
      await expect(detail.currentStep).toContainText('Order Placed');
      await expect(detail.awaitingNote).toHaveCount(0);
    }
  );

  test(
    'TC-32 quản trị thấy đơn chờ trả',
    { tag: '@regression' },
    async ({ browser, request, api: anonymous, apiAs, isMobile }, testInfo) => {
      test.skip(isMobile, 'Giao diện quản trị chỉ kiểm thử trên desktop');
      const { sizeId, customer, api } = await setup(request, anonymous, apiAs, testInfo);
      const order = await placePayos(api, sizeId);
      const { context, page } = await openProjectContext(browser, testInfo, {
        storageState: storageStateOf('admin'),
      });
      try {
        const list = new AdminOrderListPage(page);
        await list.goto();
        await list.searchFor(customer.email);
        const tab = list.tab(UI.awaitingLabel);
        await expect(tab).toHaveText(UI.adminTab(1));
        await tab.click();
        const row = list.row(order.code);
        await expect(row.status).toHaveText(UI.awaitingLabel);
        await list.openActions(order.code);
        await expect(list.menuItems()).toHaveText([UI.viewDetails]);
        await docShot(page, testInfo, '09-quan-tri-danh-sach');
        await page.keyboard.press('Escape');

        const detail = new AdminOrderDetailPage(page);
        await detail.open(order.code);
        await expect(page.getByText(UI.adminPayment, { exact: true })).toBeVisible();
        await expect(
          page.getByText(UI.adminOrderCode(order.payosOrderCode), { exact: true })
        ).toBeVisible();
        await expect(detail.awaitingNote).toHaveText(UI.adminAwaiting);
        await expect(detail.next).toHaveCount(0);
        await expect(detail.cancel).toHaveCount(0);
        await docShot(page, testInfo, '10-quan-tri-chi-tiet');
      } finally {
        await context.close();
      }
    }
  );

  test(
    'TC-33 trang sandbox: link không dùng được',
    { tag: '@regression' },
    async ({ request, api: anonymous, apiAs, paymentSandboxPage: sandbox }, testInfo) => {
      const { sizeId, api } = await setup(request, anonymous, apiAs, testInfo);
      const order = await placePayos(api, sizeId);
      await anonymous.payment.sandboxActOk(order.payosOrderCode, 'PAY');

      await sandbox.goto(order.payosOrderCode);
      await expect(sandbox.message(M.linkInactive)).toBeVisible();
      await expect(sandbox.backToStore).toBeVisible();
      await expect(sandbox.payButton).toHaveCount(0);
      await expect(sandbox.cancelButton).toHaveCount(0);

      await sandbox.goto(999);
      await expect(sandbox.message(M.linkNotFound)).toBeVisible();
      await expect(sandbox.backToStore).toHaveAttribute('href', '/');
    }
  );
});
