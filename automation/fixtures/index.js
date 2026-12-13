import { test as base, expect } from '@playwright/test';
import * as allure from 'allure-js-commons';

import { createApi } from '../api/index.js';
import { accounts } from '../data/accounts.js';
import { AdminDashboardPage } from '../pages/AdminDashboardPage.js';
import { AdminLayout } from '../pages/AdminLayout.js';
import { AdminProductFormPage } from '../pages/AdminProductFormPage.js';
import { AdminProductListPage } from '../pages/AdminProductListPage.js';
import { AdminLoginPage } from '../pages/AdminLoginPage.js';
import { AdminOrderDetailPage } from '../pages/AdminOrderDetailPage.js';
import { AdminOrderListPage } from '../pages/AdminOrderListPage.js';
import { AdminUserListPage } from '../pages/AdminUserListPage.js';
import { CartPage } from '../pages/CartPage.js';
import { CheckoutPage } from '../pages/CheckoutPage.js';
import { FavoritesPage } from '../pages/FavoritesPage.js';
import { HomePage } from '../pages/HomePage.js';
import { InfoPage } from '../pages/InfoPage.js';
import { NotFoundPage } from '../pages/NotFoundPage.js';
import { OrderDetailPage } from '../pages/OrderDetailPage.js';
import { OrderResultPage } from '../pages/OrderResultPage.js';
import { OrdersPage } from '../pages/OrdersPage.js';
import { PaymentSandboxPage } from '../pages/PaymentSandboxPage.js';
import { PermissionPage } from '../pages/PermissionPage.js';
import { ProductDetailPage } from '../pages/ProductDetailPage.js';
import { ProductListPage } from '../pages/ProductListPage.js';
import { ResourcePage } from '../pages/ResourcePage.js';
import { RolePage } from '../pages/RolePage.js';
import { SignInPage } from '../pages/SignInPage.js';
import { labelsForFile, severityForTags } from '../utils/report-labels.js';

/** @typedef {'admin' | 'noaccess' | 'customer' | 'khach1' | 'khach2'} Role */

/**
 * @typedef {{
 *   api: import('../api/index.js').Api,
 *   apiAs: (role: Role) => Promise<import('../api/index.js').Api>,
 *   loginPage: AdminLoginPage,
 *   adminLayout: AdminLayout,
 *   adminDashboardPage: AdminDashboardPage,
 *   adminProductListPage: AdminProductListPage,
 *   adminProductFormPage: AdminProductFormPage,
 *   adminOrderListPage: AdminOrderListPage,
 *   adminOrderDetailPage: AdminOrderDetailPage,
 *   adminUserListPage: AdminUserListPage,
 *   rolePage: RolePage,
 *   permissionPage: PermissionPage,
 *   resourcePage: ResourcePage,
 *   homePage: HomePage,
 *   infoPage: InfoPage,
 *   notFoundPage: NotFoundPage,
 *   signInPage: SignInPage,
 *   productListPage: ProductListPage,
 *   productDetailPage: ProductDetailPage,
 *   cartPage: CartPage,
 *   favoritesPage: FavoritesPage,
 *   checkoutPage: CheckoutPage,
 *   orderResultPage: OrderResultPage,
 *   ordersPage: OrdersPage,
 *   orderDetailPage: OrderDetailPage,
 *   paymentSandboxPage: PaymentSandboxPage,
 *   allureLabels: void,
 * }} TestFixtures
 * @typedef {{ tokenCache: { get: (role: Role) => Promise<string> } }} WorkerFixtures
 */

/**
 * `test` dùng chung cho mọi spec:
 * - `api`: API client chưa đăng nhập.
 * - `apiAs(role)`: API client đã gắn token của vai trò (đăng nhập bằng API một lần mỗi worker).
 * - Page object: `loginPage`, `adminLayout`, `adminDashboardPage`, `adminProductListPage`, `adminProductFormPage`, `adminOrderListPage`, `adminOrderDetailPage`, `adminUserListPage`, `rolePage`, `permissionPage`, `resourcePage`, `homePage`, `infoPage`, `notFoundPage`, `signInPage`, `productListPage`, `productDetailPage`, `cartPage`, `favoritesPage`, `checkoutPage`, `orderResultPage`, `ordersPage`, `orderDetailPage`, `paymentSandboxPage`.
 * - `allureLabels` (tự chạy): gắn nhãn Allure epic / feature / severity + link tới plan theo đường dẫn spec
 *   (plan ci-bao-cao §6.3), spec không phải tự gắn.
 * Đăng nhập giao diện dùng `test.use({ storageState: storageStateOf('admin') })` (tạo ở auth.setup.js).
 * @type {import('@playwright/test').TestType<
 *   import('@playwright/test').PlaywrightTestArgs & import('@playwright/test').PlaywrightTestOptions & TestFixtures,
 *   import('@playwright/test').PlaywrightWorkerArgs & import('@playwright/test').PlaywrightWorkerOptions & WorkerFixtures
 * >}
 */
export const test = base.extend({
  allureLabels: [
    // eslint-disable-next-line no-empty-pattern
    async ({}, use, testInfo) => {
      const l = labelsForFile(testInfo.file);
      await allure.epic(l.epic);
      await allure.feature(l.feature);
      const severity = severityForTags(testInfo.tags);
      if (severity) await allure.severity(severity);
      // URL + tên lấy theo mẫu `links.tms` ở playwright.config.js: <repo>/blob/main/plan/<slug>.md
      if (l.hasPlan) await allure.tms(l.slug);
      await use();
    },
    { auto: true },
  ],

  tokenCache: [
    async ({ playwright }, use) => {
      const context = await playwright.request.newContext();
      /** @type {Map<Role, Promise<string>>} */
      const cache = new Map();
      const get = (/** @type {Role} */ role) => {
        if (!cache.has(role)) {
          cache.set(
            role,
            createApi(context)
              .auth.loginOk(accounts[role])
              .then((r) => r.token)
          );
        }
        return /** @type {Promise<string>} */ (cache.get(role));
      };
      await use({ get });
      await context.dispose();
    },
    { scope: 'worker' },
  ],

  api: async ({ request }, use) => {
    await use(createApi(request));
  },

  apiAs: async ({ request, tokenCache }, use) => {
    await use(async (role) => createApi(request, await tokenCache.get(role)));
  },

  loginPage: async ({ page }, use) => {
    await use(new AdminLoginPage(page));
  },

  adminLayout: async ({ page }, use) => {
    await use(new AdminLayout(page));
  },

  adminDashboardPage: async ({ page }, use) => {
    await use(new AdminDashboardPage(page));
  },

  adminProductListPage: async ({ page }, use) => {
    await use(new AdminProductListPage(page));
  },

  adminProductFormPage: async ({ page }, use) => {
    await use(new AdminProductFormPage(page));
  },

  adminOrderListPage: async ({ page }, use) => {
    await use(new AdminOrderListPage(page));
  },

  adminOrderDetailPage: async ({ page }, use) => {
    await use(new AdminOrderDetailPage(page));
  },

  adminUserListPage: async ({ page }, use) => {
    await use(new AdminUserListPage(page));
  },

  rolePage: async ({ page }, use) => {
    await use(new RolePage(page));
  },

  permissionPage: async ({ page }, use) => {
    await use(new PermissionPage(page));
  },

  resourcePage: async ({ page }, use) => {
    await use(new ResourcePage(page));
  },

  homePage: async ({ page }, use) => {
    await use(new HomePage(page));
  },

  infoPage: async ({ page }, use) => {
    await use(new InfoPage(page));
  },

  notFoundPage: async ({ page }, use) => {
    await use(new NotFoundPage(page));
  },

  signInPage: async ({ page }, use) => {
    await use(new SignInPage(page));
  },

  productListPage: async ({ page }, use) => {
    await use(new ProductListPage(page));
  },

  productDetailPage: async ({ page }, use) => {
    await use(new ProductDetailPage(page));
  },

  cartPage: async ({ page }, use) => {
    await use(new CartPage(page));
  },

  favoritesPage: async ({ page }, use) => {
    await use(new FavoritesPage(page));
  },

  checkoutPage: async ({ page }, use) => {
    await use(new CheckoutPage(page));
  },

  orderResultPage: async ({ page }, use) => {
    await use(new OrderResultPage(page));
  },

  ordersPage: async ({ page }, use) => {
    await use(new OrdersPage(page));
  },

  orderDetailPage: async ({ page }, use) => {
    await use(new OrderDetailPage(page));
  },

  paymentSandboxPage: async ({ page }, use) => {
    await use(new PaymentSandboxPage(page));
  },
});

export { expect };
