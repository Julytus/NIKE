import { faker } from '@faker-js/faker';

import { expect, test } from '../../fixtures/index.js';

/**
 * Lát `sua-loi-dang-ky-trung-email` (plan/sua-loi-dang-ky-trung-email.md §9 TC-01 → TC-04), issue #13 (BUG-05):
 * nhiều request đăng ký cùng email đang chờ khoá của một transaction chèn trước; transaction đó rollback thì InnoDB
 * deadlock giữa các request chờ. `POST /test-support/hold-email` đóng vai transaction chèn trước (giữ rồi rollback)
 * để tái hiện chắc chắn. Chỉ ghi `user_app` rồi rollback / tạo tài khoản mới → pha thường.
 * TC-05 → TC-08 là JUnit (`AccountServiceRegisterRetryTest`, `DbErrorsTest`), TC-09 là chạy hồi quy.
 */

const PASSWORD = 'Admin@123';
const EMAIL_EXISTS = 'This email is already registered.';
const HOLD_RANGE = 'holdMs must be between 100 and 5000';
const FORBIDDEN_TEST_SUPPORT =
  "You don't have permission to perform this action. Path: /test-support/, Action: UPDATE";

/** @typedef {import('../../api/index.js').Api} Api */

/**
 * Email mới cho mỗi lần gọi: `qa-hold-<project>-<nhãn>-<base36 thời gian><4 ký tự>@nike.local`.
 * @param {import('@playwright/test').TestInfo} testInfo
 * @param {string | number} label
 */
const holdEmail = (testInfo, label) =>
  `qa-hold-${testInfo.project.name}-${label}-${Date.now().toString(36)}${faker.string.alphanumeric(4).toLowerCase()}@nike.local`;

/** @param {number} ms */
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Gửi `count` request đăng ký cùng `email` đồng thời; trả `{ status, body }` theo thứ tự gửi.
 * @param {Api} anonymous
 * @param {string} email
 * @param {number} count
 */
async function registerSameEmail(anonymous, email, count) {
  return Promise.all(
    Array.from({ length: count }, async (_, i) => {
      const res = await anonymous.account.register({
        name: `QA Hold ${i}`,
        email,
        plainPassword: PASSWORD,
      });
      return { status: res.status(), body: await res.json().catch(() => null) };
    })
  );
}

test.describe('Đăng ký trùng email khi bên giữ khoá rollback — API', () => {
  test(
    'TC-01 bên giữ khoá rollback, 8 request cùng email: 1 thành công, 7 EMAIL_EXISTS, không 503',
    { tag: '@smoke' },
    async ({ api: anonymous, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      const ROUNDS = 3;
      const PER_ROUND = 8;

      for (let round = 1; round <= ROUNDS; round += 1) {
        const email = holdEmail(testInfo, `r${round}`);
        const holding = admin.testSupport.holdEmail({ email, holdMs: 2000 });
        await pause(500);
        const outcomes = await registerSameEmail(anonymous, email, PER_ROUND);
        const held = await admin.client.expectOk(await holding);
        expect(held).toMatchObject({ email, rolledBack: true });
        expect(held.heldMs).toBeGreaterThanOrEqual(2000);

        const summary = outcomes.map(
          (o) => `${o.status} ${o.body?.errorCode ?? ''} ${o.body?.message ?? ''}`
        );
        const winners = outcomes.filter((o) => o.status === 200);
        expect(winners, `vòng ${round}: ${summary.join(' | ')}`).toHaveLength(1);
        expect(winners[0].body.result).toMatchObject({
          token: expect.any(String),
          refreshToken: expect.any(String),
          userId: expect.any(Number),
        });
        const losers = outcomes.filter((o) => o.status !== 200);
        expect(
          losers.map((o) => `${o.status} ${o.body?.message}`),
          `vòng ${round}: ${summary.join(' | ')}`
        ).toEqual(Array(PER_ROUND - 1).fill(`400 ${EMAIL_EXISTS}`));

        const users = await admin.userAdmin.listOk({ keyword: email });
        expect(users.total, `vòng ${round}: số tài khoản có email ${email}`).toBe(1);
      }
    }
  );

  test(
    'TC-02 một request chờ bên giữ khoá rollback rồi đăng ký được',
    { tag: '@regression' },
    async ({ api: anonymous, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      const email = holdEmail(testInfo, 'single');
      const holding = admin.testSupport.holdEmail({ email, holdMs: 1500 });
      await pause(300);

      const started = Date.now();
      const res = await anonymous.account.register({
        name: 'QA Hold Single',
        email,
        plainPassword: PASSWORD,
      });
      const elapsed = Date.now() - started;
      const registered = await anonymous.client.expectOk(res);
      await admin.client.expectOk(await holding);

      expect(registered.userId).toEqual(expect.any(Number));
      expect(elapsed, 'request đăng ký phải chờ khoá của bên giữ').toBeGreaterThanOrEqual(1000);
      await anonymous.client.expectOk(await anonymous.auth.login({ email, password: PASSWORD }));
    }
  );

  test(
    'TC-03 hold-email rollback, không để lại tài khoản',
    { tag: '@regression' },
    async ({ api: anonymous, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      const email = holdEmail(testInfo, 'clean');
      const held = await admin.client.expectOk(
        await admin.testSupport.holdEmail({ email: `  ${email.toUpperCase()} `, holdMs: 200 })
      );
      expect(held).toMatchObject({ email, rolledBack: true });
      expect(held.heldMs).toBeGreaterThanOrEqual(200);

      const check = await anonymous.client.expectOk(await anonymous.account.checkEmail({ email }));
      expect(check).toMatchObject({ email, exists: false });
    }
  );

  test(
    'TC-04 hold-email: đầu vào sai, email đã có, thiếu token, không phải operator',
    { tag: '@regression' },
    async ({ api: anonymous, apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      const email = holdEmail(testInfo, 'bad');
      const cases = [
        { body: { email: '', holdMs: 500 }, message: 'Email is required' },
        { body: { email: '   ', holdMs: 500 }, message: 'Email is required' },
        { body: { email }, message: HOLD_RANGE },
        { body: { email, holdMs: 50 }, message: HOLD_RANGE },
        { body: { email, holdMs: 6000 }, message: HOLD_RANGE },
        { body: { email: 'admin@nike.local', holdMs: 200 }, message: EMAIL_EXISTS },
      ];
      for (const { body, message } of cases) {
        await admin.client.expectError(await admin.testSupport.holdEmail(body), 400, message);
      }

      await anonymous.client.expectError(
        await anonymous.testSupport.holdEmail({ email, holdMs: 200 }),
        401,
        'Please sign in'
      );
      const noaccess = await apiAs('noaccess');
      await noaccess.client.expectError(
        await noaccess.testSupport.holdEmail({ email, holdMs: 200 }),
        403,
        FORBIDDEN_TEST_SUPPORT
      );
    }
  );
});
