import { createApi } from '../../api/index.js';
import { storageStateOf } from '../../data/accounts.js';
import {
  ADMIN_ORDER_MESSAGES as M,
  ADMIN_ORDER_SIZES as S,
  ADMIN_ORDER_TEXT as T,
  CANCEL_ACTION,
  NEXT_ACTION,
  STATUS_LABEL,
  TIMELINE_LABEL as TL,
  formatAdminDate,
  ordersText,
} from '../../data/order-admin.js';
import { DELIVERY, formatOrderDate, orderBody } from '../../data/orders.js';
import { seedSizeOf } from '../../data/seed-products.js';
import { expect, test } from '../../fixtures/index.js';
import { OrderDetailPage } from '../../pages/OrderDetailPage.js';
import { newCustomer } from '../../utils/accounts.js';
import { openSignedIn } from '../../utils/contexts.js';
import { docShot } from '../../utils/doc-shot.js';
import { formatVnd } from '../../utils/format.js';
import { laneOf } from '../../utils/lane.js';
import { apiPath, countRequests } from '../../utils/network.js';

/**
 * Lát `quan-ly-don-hang` (plan/quan-ly-don-hang.md §6, §9 TC-11 → TC-17): giao diện quản trị đơn hàng
 * `/admin/orders` (tab trạng thái có đếm, tìm, bảng, menu dòng) và `/admin/orders/$code` (chi tiết, Confirm / Ship /
 * Deliver / Cancel, Timeline), nhóm sidebar "Sales" → "Orders" kèm số đơn chờ xác nhận. Chỉ desktop (plan §1).
 * - Pha thường: TC-16 (quyền, không thấy đơn, rỗng — không tạo đơn).
 * - Pha `@stock`: TC-11 → TC-15, TC-17. Đơn chuẩn bị bằng API cho khách mới (`newCustomer`, tên "QA Orders");
 *   bảng luôn lọc bằng email của khách đó vì DB có đơn của test khác chạy song song.
 * TC-18 nằm ở `tests/e2e-flows/kiem-thu-hoi-quy.spec.js`, TC-19 ở `tests/a11y/kiem-thu-giao-dien.spec.js`.
 */

const UNKNOWN_CODE = 'DH0000000000';
const NO_MATCH = 'zzz-khong-co';
const STATUS_URL = /\/api\/shop-order\/status\/\d+$/;
const LIST_URL = apiPath('/shop-order/list');
const COUNT_URL = apiPath('/shop-order/status-count');
const DATE_TIME = /\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}/;

/** @typedef {import('@playwright/test').Page} Page */
/** @typedef {import('../../api/index.js').Api} Api */
/** @typedef {{ sizeId: number, quantity: number }} CartItem */
/** @typedef {Record<string, any>} Order */

test.beforeEach(({ isMobile }) => {
  test.skip(isMobile, 'Giao diện quản trị chỉ kiểm thử trên desktop (plan §1)');
});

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
 * Đặt đơn COD qua API, khẳng định 200.
 * @param {Api} api
 * @param {CartItem[]} items
 * @param {Record<string, unknown>} [overrides]
 */
async function placeOk(api, items, overrides) {
  return /** @type {Order} */ (
    api.client.expectOk(await api.order.create(orderBody(items, overrides)))
  );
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

/**
 * Chờ request `POST /shop-order/status/{id}` kế tiếp, trả body JSON đã gửi.
 * @param {Page} page
 */
function nextStatusRequest(page) {
  return page
    .waitForRequest((r) => STATUS_URL.test(r.url()) && r.method() === 'POST')
    .then((r) => r.postDataJSON());
}

/**
 * Chờ response `status-count` **không từ khoá** (nguồn của số ở sidebar §6.1), trả số đơn PLACED.
 * @param {Page} page
 */
function nextPendingCount(page) {
  return page
    .waitForResponse(
      (r) => COUNT_URL.test(r.url()) && !new URL(r.url()).searchParams.get('keyword')
    )
    .then(async (r) => /** @type {number} */ ((await r.json()).result.PLACED));
}

/**
 * Số ở badge sidebar dạng "<text>|<aria-label>"; không có badge → "0|".
 * @param {import('../../pages/AdminLayout.js').AdminLayout} layout
 */
async function pendingBadge(layout) {
  if ((await layout.pendingOrders.count()) === 0) return '0|';
  return `${(await layout.pendingOrders.innerText()).trim()}|${await layout.pendingOrders.getAttribute('aria-label')}`;
}

/** Giá trị mong đợi của `pendingBadge`. @param {number} n */
const expectedBadge = (n) => (n > 0 ? `${n}|${n} orders to confirm` : '0|');

test.describe('Quản lý đơn hàng — giao diện (pha thường)', () => {
  test.describe('noaccess', () => {
    test.use({ storageState: storageStateOf('noaccess') });

    test(
      'TC-16a không quyền: không có "Sales", hai trang báo không có quyền',
      { tag: '@regression' },
      async ({ adminLayout, page }, testInfo) => {
        /** @type {number[]} */
        const listOk = [];
        page.on('response', (r) => {
          if (LIST_URL.test(r.url()) && r.status() === 200) listOk.push(r.status());
        });

        await adminLayout.goto();
        await expect(adminLayout.greeting).toBeVisible();
        await expect(adminLayout.navGroup('Sales')).toHaveCount(0);
        await expect(adminLayout.menuItem('Orders')).toHaveCount(0);

        await page.goto('/admin/orders', { waitUntil: 'load' });
        await expect(page.getByText(T.noPermission, { exact: true })).toBeVisible();
        await docShot(page, testInfo, '09-khong-co-quyen');

        await page.goto(`/admin/orders/${UNKNOWN_CODE}`, { waitUntil: 'load' });
        await expect(page.getByText(T.noPermission, { exact: true })).toBeVisible();
        expect(listOk).toEqual([]);
      }
    );
  });

  test.describe('admin', () => {
    test.use({ storageState: storageStateOf('admin') });

    test(
      'TC-16b đơn không có + bộ lọc rỗng',
      { tag: '@regression' },
      async ({ adminOrderDetailPage: detail, adminOrderListPage: list, page }, testInfo) => {
        await detail.open(UNKNOWN_CODE);
        await expect(detail.notFound).toBeVisible();
        await expect(detail.notFoundText).toBeVisible();
        await docShot(page, testInfo, '10-khong-thay-don');
        await detail.backToOrders.click();
        await expect(page).toHaveURL(/\/admin\/orders$/);
        await expect(list.heading).toBeVisible();

        await list.searchFor(NO_MATCH);
        await expect(page).toHaveURL(/keyword=zzz-khong-co/);
        await expect(list.noMatch).toBeVisible();
        await expect(list.count).toHaveText('0 orders');
        await list.clearFilters();
        await expect(page).not.toHaveURL(/keyword=/);
        await expect(list.search).toHaveValue('');
      }
    );
  });
});

test.describe('Quản lý đơn hàng — giao diện @stock', () => {
  test.use({ storageState: storageStateOf('admin') });

  test(
    'TC-11 sidebar, tab, tìm, bảng',
    { tag: '@smoke' },
    async (
      { adminLayout, adminOrderListPage: list, page, request, api: anonymous, apiAs },
      testInfo
    ) => {
      const admin = await apiAs('admin');
      const [size] = S.misc;
      await admin.testSupport.setStockOk(size, 20);
      const { customer, api } = await newOrdersCustomer(request, anonymous, testInfo);
      // Người nhận = tên tài khoản "QA Orders" (plan TC-11: cột Customer hiện "QA Orders" + email).
      const asSelf = { receiverName: customer.name };
      const line = [{ sizeId: size, quantity: 1 }];
      const placed = await placeOk(api, line, asSelf);
      const confirmed = await placeOk(api, line, asSelf);
      const delivered = await placeOk(api, [{ sizeId: size, quantity: 2 }], asSelf);
      await admin.orderAdmin.changeStatusOk(confirmed.id, 'CONFIRMED');
      for (const to of ['CONFIRMED', 'SHIPPING', 'DELIVERED'])
        await admin.orderAdmin.changeStatusOk(delivered.id, to);

      await test.step('sidebar: nhóm "Sales" → "Orders" có số chờ xác nhận', async () => {
        await adminLayout.goto();
        await expect(adminLayout.greeting).toBeVisible();
        await expect(adminLayout.navGroup('Sales')).toBeVisible();
        await expect(adminLayout.pendingOrders).toHaveText(/^[1-9]\d*$/);
        await adminLayout.navItem('Orders').click();
        await expect(page).toHaveURL(/\/admin\/orders$/);
        await expect(page).toHaveTitle(T.listTitle);
        await expect(list.heading).toBeVisible();
        await expect(list.description).toBeVisible();
      });

      const tabs = {
        All: 3,
        'Order Placed': 1,
        Confirmed: 1,
        Shipped: 0,
        Delivered: 1,
        Cancelled: 0,
      };
      const expectTabs = async () => {
        for (const [name, n] of Object.entries(tabs))
          await expect(list.tab(name)).toHaveText(`${name} (${n})`);
      };

      await test.step('tìm theo email khách: 3 đơn, số trên tab theo từ khoá', async () => {
        await list.searchFor(customer.email);
        await expect(page).toHaveURL(/keyword=/);
        await expect(list.count).toHaveText(ordersText(3));
        await expect(list.rows).toHaveCount(3);
        await expectTabs();
        await docShot(page, testInfo, '01-danh-sach-don');
      });

      await test.step('dòng đầu là đơn mới nhất, đủ cột', async () => {
        expect(await list.rowCodes()).toEqual([delivered.code, confirmed.code, placed.code]);
        const code = delivered.code;
        await expect(await list.cell(code, 'Date')).toHaveText(
          formatAdminDate(delivered.createdTime)
        );
        const customerCell = await list.cell(code, 'Customer');
        await expect(customerCell).toContainText(customer.name);
        await expect(customerCell).toContainText(customer.email);
        await expect(await list.cell(code, 'Items')).toHaveText(String(delivered.itemCount));
        await expect(await list.cell(code, 'Total')).toHaveText(formatVnd(delivered.total));
        await expect(list.row(code).status).toHaveText(STATUS_LABEL.DELIVERED);
        await expect(list.row(confirmed.code).status).toHaveText(STATUS_LABEL.CONFIRMED);
        await expect(list.row(placed.code).status).toHaveText(STATUS_LABEL.PLACED);
      });

      await test.step('F5 giữ nguyên bộ lọc', async () => {
        await page.reload({ waitUntil: 'load' });
        await expect(list.search).toHaveValue(customer.email);
        await expect(list.rows).toHaveCount(3);
        await expectTabs();
      });

      await test.step('tab "Confirmed" → 1 đơn; "All" → 3 đơn', async () => {
        await list.tab('Confirmed').click();
        await expect(page).toHaveURL(/status=CONFIRMED/);
        await expect(list.count).toHaveText('1 order');
        expect(await list.rowCodes()).toEqual([confirmed.code]);
        await list.tab('All').click();
        await expect(page).not.toHaveURL(/status=/);
        await expect(list.rows).toHaveCount(3);
      });
    }
  );

  test(
    'TC-12 chi tiết + duyệt → giao → đã giao',
    { tag: '@smoke' },
    async (
      {
        adminOrderListPage: list,
        adminOrderDetailPage: detail,
        page,
        browser,
        request,
        api: anonymous,
        apiAs,
      },
      testInfo
    ) => {
      const admin = await apiAs('admin');
      const [s1, s2] = S.misc;
      for (const size of S.misc) await admin.testSupport.setStockOk(size, 20);
      const { customer, api } = await newOrdersCustomer(request, anonymous, testInfo);
      const order = await placeOk(api, [
        { sizeId: s1, quantity: 2 },
        { sizeId: s2, quantity: 1 },
      ]);
      const { code } = order;
      const statusRequests = countRequests(page, STATUS_URL, { method: 'POST' });

      await test.step('tìm email → bấm mã đơn', async () => {
        await list.open({ keyword: customer.email });
        await expect(list.rows).toHaveCount(1);
        await list.row(code).code.click();
        await expect(page).toHaveURL(new RegExp(`/admin/orders/${code}$`));
      });

      await test.step('đầu trang + các khối', async () => {
        await expect(page).toHaveTitle(`Order ${code} | Nike Admin`);
        await expect(detail.heading).toHaveText(`Order ${code}`);
        await expect(detail.status).toHaveText(STATUS_LABEL.PLACED);
        await expect(detail.placedOn).toHaveText(`Placed on ${formatAdminDate(order.createdTime)}`);
        await expect(detail.next).toHaveText(NEXT_ACTION.PLACED.label);
        await expect(detail.cancel).toHaveText(CANCEL_ACTION.label);
        await expect(detail.readonly).toHaveCount(0);

        await expect(detail.items).toHaveCount(2);
        for (const [i, line] of order.items.entries()) {
          const row = detail.items.nth(i);
          await expect(row).toContainText(line.productName);
          await expect(row).toContainText(`Size ${line.sizeLabel}`);
          await expect(row).toContainText(formatVnd(line.unitPrice));
          await expect(row).toContainText(formatVnd(line.lineTotal));
          await expect(row.getByRole('link', { name: line.productName })).toHaveAttribute(
            'href',
            `/t/${line.productSlug}`
          );
        }
        const summary = detail.card('Summary');
        await expect(summary).toContainText(formatVnd(order.subtotal));
        await expect(summary).toContainText(
          order.shippingFee === 0 ? 'Free' : formatVnd(order.shippingFee)
        );
        await expect(summary).toContainText(formatVnd(order.total));
        await expect(summary).toContainText(T.payment);
        const customerCard = detail.card('Customer');
        await expect(customerCard).toContainText('QA Orders');
        await expect(customerCard).toContainText(customer.email);
        const delivery = detail.card('Delivery');
        await expect(delivery).toContainText(DELIVERY.receiverName);
        await expect(delivery).toContainText(DELIVERY.phone);
        await expect(delivery).toContainText(DELIVERY.address);
        await expect(delivery).toContainText(`Note: ${DELIVERY.note}`);

        await expect(detail.timelineStep(TL.placed)).toContainText(
          formatAdminDate(order.createdTime)
        );
        for (const label of [TL.confirmed, TL.shipped, TL.delivered])
          await expect(detail.timelineStep(label)).toContainText('—');
        await docShot(page, testInfo, '02-chi-tiet-don');
      });

      for (const [from, step] of /** @type {const} */ ([
        ['PLACED', TL.confirmed],
        ['CONFIRMED', TL.shipped],
        ['SHIPPING', TL.delivered],
      ])) {
        const action = NEXT_ACTION[from];

        await test.step(`bấm "${action.label}"`, async () => {
          const sent = nextStatusRequest(page);
          await detail.next.click();
          expect(await sent).toEqual({ status: action.to });
          await expect(detail.toast(action.toast)).toBeVisible();
          await expect(detail.status).toHaveText(
            STATUS_LABEL[/** @type {keyof typeof STATUS_LABEL} */ (action.to)]
          );
          await expect(detail.timelineStep(step)).toContainText(DATE_TIME);
        });
      }

      await test.step('đã giao: không còn nút nào', async () => {
        await expect(detail.next).toHaveCount(0);
        await expect(detail.cancel).toHaveCount(0);
        await expect(detail.readonly).toHaveCount(0);
        expect(statusRequests.count).toBe(3);
        await docShot(page, testInfo, '03-da-giao');
      });

      await test.step('khách xem /orders/<mã>: "Delivered"', async () => {
        const { context, page: customerPage } = await openSignedIn(
          browser,
          testInfo,
          customer,
          `/orders/${code}`
        );
        try {
          const mine = new OrderDetailPage(customerPage);
          await expect(mine.status).toHaveText(STATUS_LABEL.DELIVERED);
          await expect(mine.currentStep).toContainText('Delivered');
          await expect(mine.cancelLocked).toBeVisible();
          await expect(mine.cancelButton).toHaveCount(0);
        } finally {
          await context.close();
        }
      });
    }
  );

  test(
    'TC-13 cửa hàng huỷ đơn, hoàn kho, khách thấy "Cancelled by Nike"',
    { tag: '@regression' },
    async (
      { adminOrderDetailPage: detail, page, browser, request, api: anonymous, apiAs },
      testInfo
    ) => {
      const admin = await apiAs('admin');
      const size = S.cancelLanes[laneOf(testInfo)];
      await admin.testSupport.setStockOk(size, 20);
      const { customer, api } = await newOrdersCustomer(request, anonymous, testInfo);
      const { code } = await placeOk(api, [{ sizeId: size, quantity: 2 }]);
      expect(await stockNow(anonymous, size)).toBe(18);
      const dialog = detail.cancelDialog(code);

      await detail.open(code);
      await detail.next.click();
      await expect(detail.toast(NEXT_ACTION.PLACED.toast)).toBeVisible();
      await expect(detail.status).toHaveText(STATUS_LABEL.CONFIRMED);

      await test.step('"Cancel Order" → "Keep Order": không gửi gì', async () => {
        const statusRequests = countRequests(page, STATUS_URL, { method: 'POST' });
        await detail.cancel.click();
        await expect(dialog.root).toBeVisible();
        await expect(dialog.description).toBeVisible();
        await docShot(page, testInfo, '04-hop-huy-don');
        await dialog.keep.click();
        await expect(dialog.root).toBeHidden();
        await expect(detail.status).toHaveText(STATUS_LABEL.CONFIRMED);
        expect(statusRequests.count).toBe(0);
      });

      await test.step('"Cancel Order" → xác nhận: huỷ, hoàn kho', async () => {
        await detail.cancel.click();
        const sent = nextStatusRequest(page);
        await dialog.confirm.click();
        expect(await sent).toEqual({ status: 'CANCELLED' });
        await expect(detail.toast(CANCEL_ACTION.toast)).toBeVisible();
        await expect(detail.status).toHaveText(STATUS_LABEL.CANCELLED);
        await expect(detail.timelineStep(TL.cancelledByStore)).toContainText(DATE_TIME);
        await expect(detail.next).toHaveCount(0);
        await expect(detail.cancel).toHaveCount(0);
        await docShot(page, testInfo, '05-cua-hang-huy');
        expect(await stockNow(anonymous, size)).toBe(20);
      });

      await test.step('khách thấy "Cancelled by Nike on …"', async () => {
        const now = await admin.client.expectOk(await admin.orderAdmin.detail(code));
        const { context, page: customerPage } = await openSignedIn(
          browser,
          testInfo,
          customer,
          `/orders/${code}`
        );
        try {
          const mine = new OrderDetailPage(customerPage);
          await expect(mine.cancelledNote).toHaveText(
            `Cancelled by Nike on ${formatOrderDate(now.cancelledTime)}`
          );
          await docShot(customerPage, testInfo, '06-khach-thay-nike-huy');
        } finally {
          await context.close();
        }
      });
    }
  );

  test(
    'TC-14 đơn vừa đổi ở nơi khác',
    { tag: '@regression' },
    async ({ adminOrderDetailPage: detail, request, api: anonymous, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      const [size] = S.misc;
      await admin.testSupport.setStockOk(size, 20);
      const { api } = await newOrdersCustomer(request, anonymous, testInfo);
      const order = await placeOk(api, [{ sizeId: size, quantity: 1 }]);

      await detail.open(order.code);
      await expect(detail.status).toHaveText(STATUS_LABEL.PLACED);
      await api.client.expectOk(await api.order.cancel(order.id));

      await detail.next.click();
      await expect(detail.toast(M.cannotChange('CANCELLED', 'CONFIRMED'))).toBeVisible();
      await expect(detail.status).toHaveText(STATUS_LABEL.CANCELLED);
      await expect(detail.timelineStep(TL.cancelledByCustomer)).toBeVisible();
      await expect(detail.next).toHaveCount(0);
      await expect(detail.cancel).toHaveCount(0);
    }
  );

  test(
    'TC-15 thao tác nhanh từ menu dòng',
    { tag: '@regression' },
    async ({ adminOrderListPage: list, page, request, api: anonymous, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      const [size] = S.misc;
      await admin.testSupport.setStockOk(size, 20);
      const { customer, api } = await newOrdersCustomer(request, anonymous, testInfo);
      const first = await placeOk(api, [{ sizeId: size, quantity: 1 }]);
      const second = await placeOk(api, [{ sizeId: size, quantity: 1 }]);

      await list.open({ keyword: customer.email });
      await expect(list.rows).toHaveCount(2);

      await test.step('menu đơn 1 → "Confirm Order"', async () => {
        await list.openActions(first.code);
        await expect(list.menuItems()).toHaveText([
          'View Details',
          'Confirm Order',
          'Cancel Order',
        ]);
        await docShot(page, testInfo, '07-menu-dong');
        await list.menuItem(NEXT_ACTION.PLACED.label).click();
        await expect(list.toast(NEXT_ACTION.PLACED.toast)).toBeVisible();
        await expect(list.row(first.code).status).toHaveText(STATUS_LABEL.CONFIRMED);
        await expect(list.tab('Order Placed')).toHaveText('Order Placed (1)');
        await expect(list.tab('Confirmed')).toHaveText('Confirmed (1)');
      });

      await test.step('menu đơn đã xác nhận có "Mark as Shipped"', async () => {
        await list.openActions(first.code);
        await expect(list.menuItems()).toHaveText([
          'View Details',
          'Mark as Shipped',
          'Cancel Order',
        ]);
        await page.keyboard.press('Escape');
        await expect(list.menuItems()).toHaveCount(0);
      });

      await test.step('menu đơn 2 → "Cancel Order" → xác nhận', async () => {
        await list.openActions(second.code);
        await list.menuItem(CANCEL_ACTION.label).click();
        const dialog = list.cancelDialog(second.code);
        await expect(dialog.root).toBeVisible();
        await dialog.confirm.click();
        await expect(list.toast(CANCEL_ACTION.toast)).toBeVisible();
        await expect(list.row(second.code).status).toHaveText(STATUS_LABEL.CANCELLED);
        await expect(list.tab('Order Placed')).toHaveText('Order Placed (0)');
        await expect(list.tab('Cancelled')).toHaveText('Cancelled (1)');
      });

      await test.step('menu đơn đã huỷ chỉ còn "View Details"', async () => {
        await list.openActions(second.code);
        await expect(list.menuItems()).toHaveText(['View Details']);
        await list.menuItem('View Details').click();
        await expect(page).toHaveURL(new RegExp(`/admin/orders/${second.code}$`));
      });
    }
  );

  test.describe('số chờ xác nhận', () => {
    test.describe.configure({ mode: 'serial' });

    test(
      'TC-17 số chờ xác nhận ở sidebar cập nhật không cần F5',
      { tag: '@regression' },
      async (
        { adminLayout, adminOrderDetailPage: detail, page, request, api: anonymous, apiAs },
        testInfo
      ) => {
        const admin = await apiAs('admin');
        const [size] = S.misc;
        await admin.testSupport.setStockOk(size, 20);
        const { api } = await newOrdersCustomer(request, anonymous, testInfo);
        const order = await placeOk(api, [{ sizeId: size, quantity: 1 }]);

        // Số là toàn cục (test khác chạy song song cũng đặt đơn) → so với response status-count mà sidebar
        // vừa nhận, không so số cố định (plan §11 câu 6).
        const initial = nextPendingCount(page);
        await detail.open(order.code);
        const before = await initial;
        expect(before).toBeGreaterThan(0);
        await expect.poll(() => pendingBadge(adminLayout)).toBe(expectedBadge(before));

        const refreshed = nextPendingCount(page);
        await detail.next.click();
        await expect(detail.toast(NEXT_ACTION.PLACED.toast)).toBeVisible();
        const after = await refreshed;
        await expect.poll(() => pendingBadge(adminLayout)).toBe(expectedBadge(after));
        expect(page.url()).toContain(`/admin/orders/${order.code}`);
      }
    );
  });
});
