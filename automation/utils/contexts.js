import { expect } from '@playwright/test';

import { SignInPage } from '../pages/SignInPage.js';

/**
 * Mở thêm một browser context cùng cấu hình project đang chạy (baseURL, viewport, locale…), dùng cho test cần hai
 * người cùng lúc (vd quản trị duyệt đơn ↔ khách xem đơn, plan quan-ly-don-hang TC-12, TC-13, TC-18).
 * `browser.newContext()` không tự nhận `use` của project nên phải chép các khoá cần thiết.
 * @param {import('@playwright/test').Browser} browser
 * @param {import('@playwright/test').TestInfo} testInfo
 * @param {{ storageState?: string }} [options] file storageState (đăng nhập sẵn), vd `storageStateOf('admin')`
 */
export async function openProjectContext(browser, testInfo, { storageState } = {}) {
  const u = testInfo.project.use;
  const context = await browser.newContext({
    baseURL: u.baseURL,
    locale: u.locale,
    timezoneId: u.timezoneId,
    viewport: u.viewport,
    userAgent: u.userAgent,
    deviceScaleFactor: u.deviceScaleFactor,
    isMobile: u.isMobile,
    hasTouch: u.hasTouch,
    storageState,
  });
  return { context, page: await context.newPage() };
}

/**
 * Context mới cho một khách (chưa có storageState): đăng nhập qua `/signin?redirect=<path>` rồi chờ về `path`.
 * @param {import('@playwright/test').Browser} browser
 * @param {import('@playwright/test').TestInfo} testInfo
 * @param {{ email: string, password: string }} customer
 * @param {string} path
 */
export async function openSignedIn(browser, testInfo, customer, path) {
  const opened = await openProjectContext(browser, testInfo);
  const signIn = new SignInPage(opened.page);
  await signIn.goto({ redirect: path });
  await signIn.signIn(customer);
  await expect.poll(() => new URL(opened.page.url()).pathname).toBe(path);
  return opened;
}
