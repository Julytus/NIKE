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

/**
 * Tạo một tài khoản nhân viên mới qua `POST /user/create` (plan quan-ly-nguoi-dung §7.1 bước 2) rồi đăng nhập.
 * Mọi test khoá / đổi chức vụ chỉ dùng tài khoản do test tạo, không đụng `khach1`, `noaccess`, `admin`.
 * Email `qa-<prefix>-<project>-<số>@nike.local`, mật khẩu `Staff@2026`. Trả `{ id, email, password, name, phone,
 * roleId, roleName, token, refreshToken, userId }`.
 * @param {import('../api/index.js').Api} admin API client mang token có quyền ADD `USER`
 * @param {import('@playwright/test').TestInfo} testInfo
 * @param {{ roleId?: number, prefix?: string, name?: string, phone?: string | null, login?: boolean }} [options]
 *   `roleId` mặc định 2 ("No Access"); `login: false` bỏ bước đăng nhập (token `null`)
 */
export async function newStaff(
  admin,
  testInfo,
  { roleId = 2, prefix = 'staff', name = 'QA Staff', phone = null, login = true } = {}
) {
  const password = 'Staff@2026';
  const email = `qa-${prefix}-${testInfo.project.name}-${Date.now().toString(36)}${faker.string.alphanumeric(4).toLowerCase()}@nike.local`;
  const user = await admin.userAdmin.createOk({
    name,
    email,
    phone,
    roleId,
    plainPassword: password,
  });
  const session = login
    ? await admin.auth.loginOk({ email, password })
    : { token: null, refreshToken: null, userId: user.id };
  return { ...user, password, ...session };
}
