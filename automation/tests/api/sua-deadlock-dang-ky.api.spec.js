import { faker } from '@faker-js/faker';

import { createApi } from '../../api/index.js';
import { accounts } from '../../data/accounts.js';
import { expect, test } from '../../fixtures/index.js';

/**
 * Lát `sua-deadlock-dang-ky` (plan/sua-deadlock-dang-ky.md §9 TC-01 → TC-04): đăng ký / đăng nhập đồng thời không còn
 * bị MySQL deadlock ở `refresh_token` (trước đây thỉnh thoảng trả 400 "Invalid data" dù dữ liệu hợp lệ).
 * Chỉ ghi bảng `user_app` / `refresh_token`, không đổi kho nên nằm ở pha thường (không `@stock`).
 * TC-05 → TC-07 là unit test JUnit (`RefreshTokenServiceTest`, `UserServiceRegisterTest`), TC-08 là chạy `pnpm test:api`.
 */

const PASSWORD = 'Admin@123';
const ROUNDS = 5;
const PER_ROUND = 16;
const EMAIL_EXISTS = 'This email is already registered.';
const SESSION_EXPIRED = 'Your session has expired. Please sign in again.';
/** Message mà `GlobalExceptionHandler` dùng khi che lỗi DB (deadlock) thành 400. */
const MASKED_DB_ERROR = /Invalid (request|data)/;

/** @typedef {import('../../api/index.js').Api} Api */

/**
 * Email duy nhất: `qa-race-<project>-<vòng>-<i>-<base36 thời gian><4 ký tự ngẫu nhiên>@nike.local`.
 * @param {import('@playwright/test').TestInfo} testInfo
 * @param {number | string} round
 * @param {number | string} i
 */
const raceEmail = (testInfo, round, i) =>
  `qa-race-${testInfo.project.name}-${round}-${i}-${Date.now().toString(36)}${faker.string.alphanumeric(4).toLowerCase()}@nike.local`;

/**
 * Gửi `count` request đăng ký cùng lúc với email khác nhau; trả `[{ email, name, res }]` theo thứ tự gửi.
 * @param {Api} api
 * @param {import('@playwright/test').TestInfo} testInfo
 * @param {number | string} round
 * @param {number} count
 */
async function registerMany(api, testInfo, round, count) {
  return Promise.all(
    Array.from({ length: count }, async (_, i) => {
      const email = raceEmail(testInfo, round, i);
      const name = `QA Race ${round}-${i}`;
      const res = await api.account.register({ name, email, plainPassword: PASSWORD });
      return { email, name, res };
    })
  );
}

/**
 * Khẳng định mọi response là 200 (kèm danh sách lỗi nếu có) và trả về `result` của từng cái.
 * @param {{ email: string, res: import('@playwright/test').APIResponse }[]} batch
 */
async function expectAllRegistered(batch) {
  const outcomes = await Promise.all(
    batch.map(async ({ email, res }) => ({
      email,
      status: res.status(),
      body: await res.json().catch(() => null),
    }))
  );
  const failed = outcomes.filter((o) => o.status !== 200 || o.body?.code !== 200);
  expect(
    failed.map((o) => `${o.email}: HTTP ${o.status} ${o.body?.message ?? ''}`),
    `${failed.length}/${outcomes.length} request đăng ký lỗi`
  ).toEqual([]);
  return outcomes.map((o) => o.body.result);
}

/** @param {{ token: string, refreshToken: string, userId: number }} result */
function expectTokenShape(result) {
  expect(result.token.split('.')).toHaveLength(3);
  expect(result.refreshToken).toHaveLength(43);
  expect(result.userId).toEqual(expect.any(Number));
}

test.describe('Đăng ký / đăng nhập đồng thời — API', () => {
  test(
    'TC-01 đăng ký nhiều tài khoản khác nhau đồng thời, mọi request 200',
    { tag: '@smoke' },
    async ({ api }, testInfo) => {
      const allRefreshTokens = new Set();

      for (let round = 1; round <= ROUNDS; round += 1) {
        const batch = await registerMany(api, testInfo, round, PER_ROUND);
        const results = await expectAllRegistered(batch);

        results.forEach(expectTokenShape);
        expect(new Set(results.map((r) => r.userId)).size, `vòng ${round}: userId trùng`).toBe(
          PER_ROUND
        );
        results.forEach((r) => allRefreshTokens.add(r.refreshToken));
      }

      expect(allRefreshTokens.size, 'refreshToken đôi một khác nhau').toBe(ROUNDS * PER_ROUND);
    }
  );

  test(
    'TC-02 token cấp lúc đăng ký đồng thời dùng được (me, refresh một lần)',
    { tag: '@regression' },
    async ({ api, request }, testInfo) => {
      const batch = await registerMany(api, testInfo, 'tk', PER_ROUND);
      const results = await expectAllRegistered(batch);
      const picks = [0, Math.floor(PER_ROUND / 2), PER_ROUND - 1];

      for (const index of picks) {
        const { email, name } = batch[index];
        const registered = results[index];
        // Mỗi tài khoản một client riêng để không đổi token của client khác.
        const own = createApi(request, registered.token);

        const me = await own.client.expectOk(await own.account.me());
        expect(me.email).toBe(email);
        expect(me.name).toBe(name);
        expect(me.id).toBe(registered.userId);

        const refreshed = await own.client.expectOk(
          await own.auth.refresh(registered.refreshToken)
        );
        expect(refreshed.token).toEqual(expect.any(String));
        expect(refreshed.refreshToken).not.toBe(registered.refreshToken);

        // Token dùng một lần: dùng lại token cũ thì hết phiên (chứng tỏ bản ghi refresh_token đã được tạo đúng).
        const reuse = await own.auth.refresh(registered.refreshToken);
        await own.client.expectError(reuse, 401, SESSION_EXPIRED);
      }
    }
  );

  test(
    'TC-03 đăng ký trùng email đồng thời: một thắng, còn lại EMAIL_EXISTS',
    { tag: '@regression' },
    async ({ api }, testInfo) => {
      const email = raceEmail(testInfo, 'dup', 0);
      const outcomes = await Promise.all(
        Array.from({ length: 8 }, async () => {
          const res = await api.account.register({
            name: 'QA Race Dup',
            email,
            plainPassword: PASSWORD,
          });
          return { status: res.status(), body: await res.json().catch(() => null) };
        })
      );

      const summary = outcomes.map((o) => `${o.status} ${o.body?.message ?? ''}`);
      expect(
        outcomes.filter((o) => o.status === 200),
        summary.join(' | ')
      ).toHaveLength(1);
      const losers = outcomes.filter((o) => o.status !== 200);
      expect(losers).toHaveLength(7);
      for (const loser of losers) {
        expect(loser.status).toBe(400);
        expect(loser.body?.message).toBe(EMAIL_EXISTS);
        expect(loser.body?.message).not.toMatch(MASKED_DB_ERROR);
      }

      await api.client.expectOk(await api.auth.login({ email, password: PASSWORD }));
    }
  );

  test(
    'TC-04 đăng nhập đồng thời cùng một tài khoản, chen thêm đăng ký',
    { tag: '@regression' },
    async ({ api }, testInfo) => {
      const logins = Array.from({ length: 12 }, () => api.auth.login(accounts.khach1));
      const registers = registerMany(api, testInfo, 'mix', 6);

      const loginResults = await Promise.all(
        logins.map(async (pending) => {
          const res = await pending;
          return { status: res.status(), body: await res.json().catch(() => null) };
        })
      );
      const registerResults = await expectAllRegistered(await registers);

      // Ghi kèm status + message của request lỗi để lần đỏ hiếm gặp có dữ liệu phân loại (issue #15)
      const failed = loginResults.filter((r) => r.status !== 200);
      expect(
        loginResults.map((r) => r.status),
        JSON.stringify(failed)
      ).toEqual(Array(12).fill(200));
      const tokens = loginResults.map((r) => r.body.result.refreshToken);
      expect(new Set(tokens).size, 'refreshToken đăng nhập đôi một khác nhau').toBe(12);
      registerResults.forEach(expectTokenShape);
    }
  );
});
