import { createApi } from '../../api/index.js';
import { accounts, storageStateOf } from '../../data/accounts.js';
import {
  DASHBOARD_30,
  DASHBOARD_7,
  DASHBOARD_EMPTY,
  DASHBOARD_SIZES,
  DASHBOARD_TEXT as T,
  STAT,
  chartRange,
  formatCount,
  okBody,
} from '../../data/dashboard.js';
import { orderBody } from '../../data/orders.js';
import { expect, test } from '../../fixtures/index.js';
import { AdminOrderListPage } from '../../pages/AdminOrderListPage.js';
import { newCustomer } from '../../utils/accounts.js';
import { docShot } from '../../utils/doc-shot.js';
import { formatVnd } from '../../utils/format.js';
import { laneOf } from '../../utils/lane.js';
import {
  SIMULATED_ERROR,
  apiPath,
  collectPageErrors,
  countRequests,
  sleep,
} from '../../utils/network.js';

/**
 * Lát `dashboard-giay` (plan/dashboard-giay.md §6, §9 TC-11 → TC-16): dashboard ở `/admin` — nút chọn kỳ (URL
 * `?days=30`), 4 thẻ số, biểu đồ "Revenue by day" + bảng ẩn, "Top products", "Low stock"; người không có VIEW
 * `DASHBOARD` thấy trang chào cũ. Chỉ desktop (plan §1).
 * - Pha thường: TC-11 → TC-14, TC-15b mock `dashboard/summary` (`@mock`, số cố định như §5.1); TC-15a không mock.
 * - Pha `@stock`: TC-16 số thật (giao diện = response vừa nhận), link sang đơn / sản phẩm, cập nhật khi quay lại.
 * TC-17 nằm ở `tests/e2e-flows/kiem-thu-hoi-quy.spec.js` (luồng TC-18), TC-18 ở `tests/a11y/` (TC-42),
 * TC-19 ở `tests/visual/` (TC-13).
 */

const SUMMARY_URL = apiPath('/dashboard/summary');
const PERMISSION_URL = apiPath('/permission/resource');

/** @typedef {import('@playwright/test').Page} Page */
/** @typedef {import('../../pages/AdminDashboardPage.js').AdminDashboardPage} AdminDashboardPage */
/** @typedef {Record<string, any>} Summary */

test.beforeEach(({ isMobile }) => {
  test.skip(isMobile, 'Giao diện quản trị chỉ kiểm thử trên desktop (plan §1)');
});

/**
 * Mock `GET /dashboard/summary`: trả `pick(days)`; ghi lại giá trị `days` của từng request (null = không gửi).
 * @param {Page} page
 * @param {(days: string | null) => unknown} [pick]
 */
async function mockSummary(page, pick = () => DASHBOARD_7) {
  /** @type {(string | null)[]} */
  const calls = [];
  await page.route(SUMMARY_URL, async (route) => {
    const days = new URL(route.request().url()).searchParams.get('days');
    calls.push(days);
    await route.fulfill({ json: okBody(pick(days)) });
  });
  return calls;
}

/** Chờ response `GET /dashboard/summary` kế tiếp, trả `result`. @param {Page} page */
async function nextSummary(page) {
  const response = await page.waitForResponse(
    (r) => SUMMARY_URL.test(r.url()) && r.request().method() === 'GET'
  );
  return /** @type {Summary} */ ((await response.json()).result);
}

/**
 * Khẳng định mọi thẻ, bảng ẩn, "Top products", "Low stock" khớp từng giá trị của response `s`.
 * @param {AdminDashboardPage} dash
 * @param {Summary} s
 */
async function expectMatches(dash, s) {
  const revenue = dash.stat(STAT.revenue);
  await expect(revenue.value).toHaveText(formatVnd(s.revenue));
  await expect(revenue.root).toContainText(T.delivered(s.deliveredOrders));
  await expect(revenue.root).toContainText(T.scope(s.days));
  const orders = dash.stat(STAT.orders);
  await expect(orders.value).toHaveText(formatCount(s.placedOrders));
  await expect(orders.root).toContainText(T.cancelled(s.cancelledOrders));
  await expect(dash.stat(STAT.pending).value).toHaveText(formatCount(s.pendingOrders));
  const restock = dash.stat(STAT.restock);
  await expect(restock.value).toHaveText(
    formatCount(s.lowStock.soldOutSizes + s.lowStock.lowSizes)
  );
  await expect(restock.root).toContainText(
    T.restockNote(s.lowStock.soldOutSizes, s.lowStock.lowSizes)
  );

  await expect(dash.chart).toContainText(chartRange(s));
  if (s.revenue === 0) {
    await expect(dash.chartEmpty).toContainText(T.chartEmpty);
  } else {
    await expect(dash.dayRows).toHaveCount(s.days);
    for (const [i, day] of s.daily.entries()) {
      const cells = dash.dayRows.nth(i).locator('td, th');
      await expect(cells.nth(1)).toHaveText(formatVnd(day.revenue));
      await expect(cells.nth(2)).toHaveText(formatCount(day.deliveredOrders));
    }
  }

  await expect(dash.topRows).toHaveCount(s.topProducts.length);
  for (const [i, p] of s.topProducts.entries()) {
    await expect(dash.topRows.nth(i).locator('td, th')).toHaveText([
      p.name,
      formatCount(p.quantity),
      formatVnd(p.revenue),
    ]);
  }
  await expect(dash.lowRows).toHaveCount(s.lowStock.products.length);
  for (const [i, p] of s.lowStock.products.entries()) {
    await expect(dash.lowRows.nth(i).locator('td, th')).toHaveText([
      p.name,
      formatCount(p.soldOutSizes),
      formatCount(p.lowSizes),
      formatCount(p.totalStock),
    ]);
  }
}

test.describe('Dashboard — có quyền (admin)', () => {
  test.use({ storageState: storageStateOf('admin') });

  test(
    'TC-11 nội dung dashboard @mock',
    { tag: '@smoke' },
    async ({ page, adminDashboardPage: dash }, testInfo) => {
      const errors = collectPageErrors(page);
      await mockSummary(page);
      await dash.open();

      await expect(page).toHaveTitle(T.title);
      await expect(dash.heading).toHaveText('Hi, Administrator');
      await expect(dash.subtitle).toBeVisible();
      await expect(dash.period(T.last7)).toHaveAttribute('aria-pressed', 'true');
      await expect(dash.period(T.last30)).toHaveAttribute('aria-pressed', 'false');

      await test.step('4 thẻ số', async () => {
        const revenue = dash.stat(STAT.revenue);
        await expect(revenue.root).toContainText(T.revenue);
        await expect(revenue.root).toContainText(T.last7);
        await expect(revenue.value).toHaveText('11.939.000 ₫');
        await expect(revenue.root).toContainText('2 orders delivered');
        const orders = dash.stat(STAT.orders);
        await expect(orders.root).toContainText(T.orders);
        await expect(orders.value).toHaveText('5');
        await expect(orders.root).toContainText('1 cancelled');
        const pending = dash.stat(STAT.pending);
        await expect(pending.root).toContainText(T.toConfirm);
        await expect(pending.root).toContainText(T.rightNow);
        await expect(pending.value).toHaveText('1');
        await expect(dash.viewOrders).toHaveAttribute('href', '/admin/orders?status=PLACED');
        const restock = dash.stat(STAT.restock);
        await expect(restock.root).toContainText(T.restock);
        await expect(restock.root).toContainText(T.rightNow);
        await expect(restock.value).toHaveText('61');
        await expect(restock.root).toContainText('58 sold out · 3 low');
      });

      await test.step('biểu đồ + bảng ẩn 7 dòng', async () => {
        await expect(dash.chart).toContainText(T.chartTitle);
        await expect(dash.chart).toContainText('Dec 6, 2026 – Dec 12, 2026');
        await expect(dash.chartEmpty).toHaveCount(0);
        await expect(dash.dayRows).toHaveCount(7);
        const dec11 = dash.dayRow('Dec 11').locator('td, th');
        await expect(dec11.nth(1)).toHaveText('10.000.000 ₫');
        await expect(dec11.nth(2)).toHaveText('1');
      });

      await test.step('hai bảng', async () => {
        await expect(dash.topProducts).toContainText(T.topTitle);
        await expect(dash.topProducts).toContainText(T.topDescription);
        await expect(dash.topRows).toHaveCount(2);
        await expect(dash.topRows.nth(0).locator('td, th')).toHaveText([
          'Nike Zoom Fly 6',
          '2',
          '10.000.000 ₫',
        ]);
        await expect(dash.topRows.nth(1).locator('td, th')).toHaveText([
          'Nike Revolution 8',
          '1',
          '1.909.000 ₫',
        ]);
        await expect(dash.lowStock).toContainText(T.lowTitle);
        await expect(dash.lowStock).toContainText(T.lowDescription);
        await expect(dash.lowRows).toHaveCount(2);
        await expect(dash.lowRows.nth(0).locator('td, th')).toHaveText([
          'Nike P-6000',
          '11',
          '0',
          '0',
        ]);
        await expect(dash.lowRows.nth(1).locator('td, th')).toHaveText([
          'Nike Vaporfly 4',
          '10',
          '1',
          '3',
        ]);
        await expect(dash.productLink('Nike Zoom Fly 6')).toHaveAttribute(
          'href',
          '/admin/products/17'
        );
        await expect(dash.productLink('Nike P-6000')).toHaveAttribute('href', '/admin/products/9');
      });

      await expect(dash.accountCard).toHaveCount(0);
      await expect(dash.welcome).toHaveCount(0);
      await docShot(page, testInfo, '01-dashboard-7-ngay');

      await test.step('rê chuột lên cột Dec 11 → tooltip', async () => {
        await dash.hoverDay(5, 7);
        await expect(dash.tooltip).toBeVisible();
        await expect(dash.tooltip).toContainText('Dec 11, 2026');
        await expect(dash.tooltip).toContainText('10.000.000 ₫');
        await expect(dash.tooltip).toContainText('1 order delivered');
        await docShot(page, testInfo, '02-tooltip');
      });

      expect(errors).toEqual([]);
    }
  );

  test(
    'TC-12 đổi kỳ, URL, F5, Back, days sai @mock',
    { tag: '@regression' },
    async ({ page, adminDashboardPage: dash }, testInfo) => {
      const calls = await mockSummary(page, (days) => (days === '30' ? DASHBOARD_30 : DASHBOARD_7));
      await dash.open();
      const revenue = dash.stat(STAT.revenue);
      await expect(revenue.value).toHaveText('11.939.000 ₫');

      await test.step('bấm "Last 30 days" → ?days=30, đúng 1 request days=30', async () => {
        await dash.period(T.last30).click();
        await expect(page).toHaveURL(/\/admin\?days=30$/);
        await expect(dash.period(T.last30)).toHaveAttribute('aria-pressed', 'true');
        await expect(dash.period(T.last7)).toHaveAttribute('aria-pressed', 'false');
        await expect(revenue.value).toHaveText('17.218.000 ₫');
        await expect(revenue.root).toContainText(T.last30);
        await expect(dash.stat(STAT.orders).root).toContainText(T.last30);
        await expect(dash.stat(STAT.orders).value).toHaveText('9');
        await expect(dash.stat(STAT.pending).root).toContainText(T.rightNow);
        await expect(dash.stat(STAT.restock).root).toContainText(T.rightNow);
        await expect(dash.dayRows).toHaveCount(30);
        await expect(dash.topRows).toHaveCount(3);
        await expect(dash.chart).toContainText('Nov 13, 2026 – Dec 12, 2026');
        expect(calls.filter((d) => d === '30')).toHaveLength(1);
        await docShot(page, testInfo, '03-dashboard-30-ngay');
      });

      await test.step('F5 giữ kỳ 30', async () => {
        await page.reload({ waitUntil: 'load' });
        await expect(dash.period(T.last30)).toHaveAttribute('aria-pressed', 'true');
        await expect(revenue.value).toHaveText('17.218.000 ₫');
      });

      await test.step('Back → 7 ngày, URL không có days', async () => {
        await page.goBack({ waitUntil: 'load' });
        await expect.poll(() => new URL(page.url()).search).toBe('');
        await expect(dash.period(T.last7)).toHaveAttribute('aria-pressed', 'true');
        await expect(revenue.value).toHaveText('11.939.000 ₫');
        await expect(dash.dayRows).toHaveCount(7);
      });

      for (const bad of ['abc', '8']) {
        await test.step(`/admin?days=${bad} → kỳ 7 ngày, không request days lạ`, async () => {
          const from = calls.length;
          await dash.open({ days: bad });
          await expect(dash.period(T.last7)).toHaveAttribute('aria-pressed', 'true');
          await expect(revenue.value).toHaveText('11.939.000 ₫');
          expect(calls.length).toBeGreaterThan(from);
          for (const d of calls.slice(from)) expect([null, '7']).toContain(d);
        });
      }
    }
  );

  test(
    'TC-13 kỳ chưa có doanh thu, đủ hàng @mock',
    { tag: '@regression' },
    async ({ page, adminDashboardPage: dash }, testInfo) => {
      await mockSummary(page, () => DASHBOARD_EMPTY);
      await dash.open();

      const revenue = dash.stat(STAT.revenue);
      await expect(revenue.value).toHaveText('0 ₫');
      await expect(revenue.root).toContainText('0 orders delivered');
      await expect(dash.chartEmpty).toContainText(T.chartEmpty);
      await expect(dash.chartEmpty).toContainText(T.chartEmptyHint);
      await expect(dash.chart.locator('.recharts-surface')).toHaveCount(0);
      await expect(dash.topProducts).toContainText(T.topEmpty);
      await expect(dash.topRows).toHaveCount(0);
      await expect(dash.stat(STAT.restock).value).toHaveText('0');
      await expect(dash.lowStock).toContainText(T.lowEmpty);
      await expect(dash.lowRows).toHaveCount(0);
      await docShot(page, testInfo, '04-dashboard-rong');
    }
  );

  test(
    'TC-14 API lỗi rồi thử lại; trạng thái tải @mock',
    { tag: '@regression' },
    async ({ page, adminDashboardPage: dash }, testInfo) => {
      let failing = true;
      await page.route(SUMMARY_URL, async (route) => {
        if (failing) {
          await route.fulfill({ status: 500, json: SIMULATED_ERROR });
          return;
        }
        await sleep(800);
        await route.fulfill({ json: okBody(DASHBOARD_7) });
      });
      await dash.open();

      await expect(dash.loadError).toBeVisible({ timeout: 15_000 });
      await expect(dash.heading).toHaveText('Hi, Administrator');
      await expect(dash.period(T.last7)).toBeVisible();
      await expect(dash.period(T.last30)).toBeVisible();
      await expect(dash.toast(/./)).toHaveCount(0);
      await docShot(page, testInfo, '05-loi-tai');

      failing = false;
      await dash.tryAgain.click();
      await expect(dash.busy.first()).toBeAttached();
      await expect(dash.stat(STAT.revenue).value).toHaveText('11.939.000 ₫');
      await expect(dash.loadError).toHaveCount(0);
      await expect(dash.busy).toHaveCount(0);
      await expect(dash.toast(/./)).toHaveCount(0);
    }
  );
});

test.describe('Dashboard — không có quyền (noaccess)', () => {
  test.use({ storageState: storageStateOf('noaccess') });

  test(
    'TC-15a không có quyền: trang chào cũ, không gọi summary',
    { tag: '@regression' },
    async ({ page, adminDashboardPage: dash, adminLayout }, testInfo) => {
      const summaries = countRequests(page, SUMMARY_URL);
      // Quyền đã tải xong (trang chào chỉ hiện khi biết chắc không có VIEW DASHBOARD, plan §6.1).
      const permissions = page.waitForResponse((r) => PERMISSION_URL.test(r.url()));
      await dash.open();
      await permissions;
      await adminLayout.openSidebar();
      await expect(adminLayout.menuItem('Home')).toBeVisible();
      await expect(dash.welcome).toBeVisible();
      await expect(dash.accountCard).toBeVisible();
      await expect(page.getByText(`Email: ${accounts.noaccess.email}`)).toBeVisible();
      await expect(page.getByText(T.revenue, { exact: true })).toHaveCount(0);
      await expect(dash.periodGroup).toHaveCount(0);
      await expect(page.getByRole('button', { name: T.last7 })).toHaveCount(0);
      expect(summaries.count).toBe(0);
      await docShot(page, testInfo, '06-khong-quyen');
    }
  );

  test(
    'TC-15b chỉ có quyền DASHBOARD @mock',
    { tag: '@regression' },
    async ({ page, adminDashboardPage: dash, adminLayout }, testInfo) => {
      await page.route(PERMISSION_URL, (route) =>
        route.fulfill({ json: okBody([{ code: 'DASHBOARD', actions: '["VIEW"]' }]) })
      );
      await mockSummary(page);
      await dash.open();

      await expect(dash.stat(STAT.revenue).value).toHaveText('11.939.000 ₫');
      await expect(dash.stat(STAT.pending).root).toContainText(T.waiting);
      await expect(dash.viewOrders).toHaveCount(0);
      await expect(dash.topRows).toHaveCount(2);
      await expect(dash.lowRows).toHaveCount(2);
      await expect(dash.topProducts.getByRole('link')).toHaveCount(0);
      await expect(dash.lowStock.getByRole('link')).toHaveCount(0);
      await expect(dash.topRows.nth(0)).toContainText('Nike Zoom Fly 6');
      await adminLayout.openSidebar();
      await expect(adminLayout.menuItem('Home')).toBeVisible();
      await expect(adminLayout.menuItem('Orders')).toHaveCount(0);
      await expect(adminLayout.menuItem('Products')).toHaveCount(0);
      await docShot(page, testInfo, '07-chi-quyen-dashboard');
    }
  );
});

test.describe('Dashboard — số thật @stock', () => {
  test.use({ storageState: storageStateOf('admin') });

  test(
    'TC-16 giao diện = API, link, cập nhật khi quay lại',
    { tag: '@smoke' },
    async ({ page, request, api, apiAs, adminDashboardPage: dash, adminLayout }, testInfo) => {
      const sizeId = DASHBOARD_SIZES.uiLanes[laneOf(testInfo)];
      const admin = await apiAs('admin');
      await admin.testSupport.setStockOk(sizeId, 20);
      const customer = await newCustomer(api, testInfo, { prefix: 'dashboard' });
      const before = await admin.dashboard.summaryOk();
      const shopper = createApi(request, customer.token);
      const order = await shopper.client.expectOk(
        await shopper.order.create(orderBody([{ sizeId, quantity: 1 }]))
      );

      const r1 = nextSummary(page);
      await dash.open();
      const R1 = await r1;

      await test.step('mọi thẻ, bảng ẩn, hai bảng khớp response R1', async () => {
        expect(R1.pendingOrders).toBeGreaterThanOrEqual(1);
        await expectMatches(dash, R1);
        await docShot(page, testInfo, '08-so-lieu-that');
      });

      await test.step('"View orders" → /admin/orders?status=PLACED, tab "Order Placed"', async () => {
        await dash.viewOrders.click();
        await expect(page).toHaveURL(/\/admin\/orders\?status=PLACED$/);
        await expect(new AdminOrderListPage(page).tab('Order Placed')).toHaveAttribute(
          'aria-selected',
          'true'
        );
      });

      await test.step('giao đơn bằng API → "Home": số mới, không F5', async () => {
        await admin.orderAdmin.changeStatusOk(order.id, 'CONFIRMED');
        await admin.orderAdmin.changeStatusOk(order.id, 'SHIPPING');
        await admin.orderAdmin.changeStatusOk(order.id, 'DELIVERED');
        const r2 = nextSummary(page);
        await adminLayout.navigate('Home');
        const R2 = await r2;
        expect(R2.revenue).toBeGreaterThanOrEqual(before.revenue + order.total);
        expect(R2.deliveredOrders).toBeGreaterThanOrEqual(before.deliveredOrders + 1);
        await expect(dash.stat(STAT.revenue).value).toHaveText(formatVnd(R2.revenue));
        await expectMatches(dash, R2);

        const first = R2.lowStock.products[0];
        await dash.lowStock.getByRole('link', { name: first.name, exact: true }).click();
        await expect(page).toHaveURL(new RegExp(`/admin/products/${first.productId}$`));
      });
    }
  );
});
