/**
 * Điều hướng ổn định cho Firefox / WebKit (issue #25, BUG-19).
 *
 * Ngay sau một lần đổi URL do router của trang (đăng nhập xong chuyển hướng, đặt hàng xong sang trang kết quả),
 * Firefox (`NS_BINDING_ABORTED`, `NS_ERROR_FAILURE`) và WebKit ("Frame load interrupted") có thể báo lần `history.replaceState`
 * còn dở của router thành một điều hướng mới và huỷ `page.goto` vừa gọi. Trang không lỗi: chỉ `goto` bị cắt.
 * Helper chỉ thử lại đúng loại lỗi đó (tối đa 3 lần); lỗi khác (404, timeout, mất kết nối) vẫn ném ra ngay.
 */

/** Thông báo của trình duyệt khi `goto` bị một điều hướng khác cắt ngang. */
const INTERRUPTED =
  /NS_BINDING_ABORTED|NS_ERROR_FAILURE|Frame load interrupted|net::ERR_ABORTED|interrupted by another navigation/;
const MAX_ATTEMPTS = 3;

/**
 * `page.goto` chờ `load`, thử lại khi bị điều hướng còn dở của trang trước cắt ngang.
 * @param {import('@playwright/test').Page} page
 * @param {string} url
 * @param {Parameters<import('@playwright/test').Page['goto']>[1]} [options]
 */
export async function gotoSettled(page, url, options = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await page.goto(url, { waitUntil: 'load', ...options });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (attempt >= MAX_ATTEMPTS || !INTERRUPTED.test(message)) throw error;
      // Để điều hướng đang chen ngang chạy xong rồi mới gọi lại
      await page.waitForLoadState('load').catch(() => {});
    }
  }
}
