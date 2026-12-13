import { accounts } from './data/accounts.js';
import { API_URL } from './utils/env.js';

/**
 * Chạy một lần trước mọi test:
 * 1. Backend chưa chạy thì dừng ngay với hướng dẫn rõ ràng, thay vì để hàng loạt test đỏ khó hiểu
 *    (plan khung-automation, ngoại lệ E1).
 * 2. Đăng nhập admin, gọi `POST /test-support/reset` để dữ liệu cửa hàng về đúng `products.json`
 *    (plan du-lieu-giay §3). Bỏ qua khi đặt `E2E_SKIP_RESET=1`.
 * 3. Chuyển cổng thanh toán sang `SANDBOX` (plan thanh-toan-payos §7.1 mục 3) để test payOS chạy không cần tiền thật,
 *    và trả về hàm teardown đặt lại cổng cũ (`previous`) khi lần chạy kết thúc. Giữ `previous` trong closure thay vì
 *    file `test-results/.payment-gateway` vì Playwright dọn `outputDir` ở đầu lần chạy (plan §12).
 */
export default async function globalSetup() {
  const url = `${API_URL}/v3/api-docs`;
  let status = 0;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    status = res.status;
  } catch {
    status = 0;
  }
  if (status !== 200) {
    const origin = new URL(API_URL).origin;
    throw new Error(`Backend chưa chạy ở ${origin} — chạy: sh scripts/ai/backend-restart.sh`);
  }

  let token;
  try {
    token = await adminToken();
    if (process.env.E2E_SKIP_RESET !== '1') await postJson('/test-support/reset', undefined, token);
  } catch (e) {
    throw new Error(`Không reset được dữ liệu test: ${e instanceof Error ? e.message : e}`);
  }

  let previous;
  try {
    ({ previous } = await postJson('/test-support/payment-gateway', { gateway: 'SANDBOX' }, token));
  } catch (e) {
    throw new Error(
      `Không chuyển được cổng thanh toán sang SANDBOX: ${e instanceof Error ? e.message : e}`
    );
  }
  return async () => {
    // Token admin sống lâu hơn một lần chạy; đăng nhập lại cho chắc (lần chạy dài / backend restart giữa chừng).
    await postJson(
      '/test-support/payment-gateway',
      { gateway: previous },
      await adminToken()
    ).catch((e) => console.warn(`Không đặt lại cổng thanh toán về ${previous}: ${e.message}`));
  };
}

/** Đăng nhập admin (operator) qua API, trả access token. */
async function adminToken() {
  const login = await postJson('/user/authenticate', {
    email: accounts.admin.email,
    plainPassword: accounts.admin.password,
  });
  return /** @type {string} */ (login.token);
}

/**
 * @param {string} path
 * @param {unknown} body
 * @param {string} [token]
 */
async function postJson(path, body, token) {
  /** @type {Record<string, string>} */
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(120_000),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || json?.code !== 200) {
    throw new Error(json?.message ?? `HTTP ${res.status} ${path}`);
  }
  return json.result;
}
