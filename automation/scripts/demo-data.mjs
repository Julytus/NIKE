/**
 * Nạp lại dữ liệu demo (plan du-lieu-demo §5.4): đăng nhập admin rồi gọi `POST /test-support/demo-data`
 * (nạp lại dữ liệu mẫu giày + 36 khách, 180 đơn, yêu thích). Dùng sau khi chạy test, vì test gọi `reset` xoá đơn demo.
 *
 * Dùng: pnpm demo:data   (backend profile local phải đang chạy; đổi địa chỉ bằng API_URL)
 */
import { accounts } from '../data/accounts.js';
import { API_URL } from '../utils/env.js';

/** `584670000` → `584.670.000`. @param {number} value */
const vnd = (value) => value.toLocaleString('de-DE');

/**
 * POST JSON, trả `result` khi `code` 200; ngược lại ném lỗi kèm message của API.
 * @param {string} path
 * @param {unknown} [body]
 * @param {string} [token]
 */
async function post(path, body, token) {
  /** @type {Record<string, string>} */
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || json?.code !== 200) {
    throw new Error(`${path}: HTTP ${res.status} ${json?.message ?? ''}`.trim());
  }
  return json.result;
}

try {
  const { token } = await post('/user/authenticate', {
    email: accounts.admin.email,
    plainPassword: accounts.admin.password,
  });
  const s = await post('/test-support/demo-data', undefined, token);
  console.log(
    `Demo data: ${s.customers} customers (${s.lockedCustomers} locked), ${s.orders} orders, ` +
      `${s.favorites} favorites, delivered revenue ${vnd(s.deliveredRevenue)} ₫`
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  if (error instanceof TypeError)
    console.error(`Không gọi được ${API_URL} — backend đã chạy chưa?`);
  process.exit(1);
}
