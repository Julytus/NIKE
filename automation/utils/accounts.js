import { faker } from '@faker-js/faker';

/**
 * Tạo một khách hàng mới (0 đơn, 0 yêu thích) qua API để mỗi test có dữ liệu riêng, không bị test khác (khach1 /
 * khach2) chen vào (plan don-cua-toi §7.1 bước 2, plan yeu-thich §7.1 bước 2). Email `qa-<prefix>-<project>-<số>@nike.local`,
 * mật khẩu `Admin@123`. Trả `{ email, password, name, token, refreshToken, userId }`; `account` dùng để đăng nhập qua
 * giao diện (`signInPage.signIn(account)`).
 *
 * Đăng ký đúng một lần: backend đã sửa deadlock đăng ký đồng thời (plan sua-deadlock-dang-ky), nên lỗi quay lại thì
 * test đỏ ngay thay vì được che bằng thử lại.
 * @param {import('../api/index.js').Api} api API client chưa đăng nhập (hoặc bất kỳ — chỉ dùng `account` / `auth`)
 * @param {import('@playwright/test').TestInfo} testInfo
 * @param {{ prefix?: string, name?: string }} [options] mặc định `orders` / "QA Orders" (lát don-cua-toi)
 */
export async function newCustomer(api, testInfo, { prefix = 'orders', name = 'QA Orders' } = {}) {
  const password = 'Admin@123';
  const email = `qa-${prefix}-${testInfo.project.name}-${Date.now().toString(36)}${faker.string.alphanumeric(4).toLowerCase()}@nike.local`;
  await api.client.expectOk(await api.account.register({ name, email, plainPassword: password }));
  const login = await api.auth.loginOk({ email, password });
  return { email, password, name, ...login };
}
