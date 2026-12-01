import { faker } from '@faker-js/faker';

import { sleep } from './network.js';

/** Số lần thử đăng ký tối đa (xem ghi chú deadlock ở `newCustomer`). */
const REGISTER_ATTEMPTS = 4;

/**
 * Tạo một khách hàng mới (0 đơn, 0 yêu thích) qua API để mỗi test có dữ liệu riêng, không bị test khác (khach1 /
 * khach2) chen vào (plan don-cua-toi §7.1 bước 2, plan yeu-thich §7.1 bước 2). Email `qa-<prefix>-<project>-<số>@nike.local`,
 * mật khẩu `Admin@123`. Trả `{ email, password, name, token, refreshToken, userId }`; `account` dùng để đăng nhập qua
 * giao diện (`signInPage.signIn(account)`).
 *
 * Đăng ký song song nhiều tài khoản mới đôi khi bị MySQL báo deadlock ở `refresh_token` (gap lock của
 * `deleteExpiredByUserId` trong transaction đăng ký → backend trả 400 "Invalid data", transaction đã rollback nên không
 * để lại user). Thử lại với email mới tối đa 4 lần thay vì làm test đỏ ngẫu nhiên (plan yeu-thich §12).
 * @param {import('../api/index.js').Api} api API client chưa đăng nhập (hoặc bất kỳ — chỉ dùng `account` / `auth`)
 * @param {import('@playwright/test').TestInfo} testInfo
 * @param {{ prefix?: string, name?: string }} [options] mặc định `orders` / "QA Orders" (lát don-cua-toi)
 */
export async function newCustomer(api, testInfo, { prefix = 'orders', name = 'QA Orders' } = {}) {
  const password = 'Admin@123';
  for (let attempt = 1; ; attempt += 1) {
    const email = `qa-${prefix}-${testInfo.project.name}-${Date.now().toString(36)}${faker.string.alphanumeric(4).toLowerCase()}@nike.local`;
    const res = await api.account.register({ name, email, plainPassword: password });
    if (res.status() === 400 && attempt < REGISTER_ATTEMPTS) {
      await sleep(100 * attempt);
      continue;
    }
    await api.client.expectOk(res);
    const login = await api.auth.loginOk({ email, password });
    return { email, password, name, ...login };
  }
}
