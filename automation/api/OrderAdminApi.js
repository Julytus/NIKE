import { API_URL } from '../utils/env.js';

/**
 * API quản trị đơn hàng (plan quan-ly-don-hang §5, resource `SHOP_ORDER`): `GET /shop-order/list` (lọc từ khoá +
 * trạng thái, phân trang), `GET /shop-order/status-count`, `GET /shop-order/detail?code=` (đơn bất kỳ, kèm dòng),
 * `POST /shop-order/status/{id}` (chuyển trạng thái theo bảng §3). Trả response thô để test tự kiểm status.
 */
export class OrderAdminApi {
  /** @param {import('./ApiClient.js').ApiClient} client */
  constructor(client) {
    this.client = client;
  }

  /**
   * Danh sách đơn. Khoá có giá trị `undefined` không được gửi (server dùng mặc định).
   * @param {{ keyword?: string, status?: string, page?: number, limit?: number }} [query]
   */
  list(query = {}) {
    return this.client.get('/shop-order/list', definedParams(query));
  }

  /**
   * Số đơn theo trạng thái với cùng điều kiện `keyword` như `list`.
   * @param {{ keyword?: string }} [query]
   */
  statusCount(query = {}) {
    return this.client.get('/shop-order/status-count', definedParams(query));
  }

  /**
   * Chi tiết đơn bất kỳ. `code === undefined` → không gửi tham số `code`.
   * @param {string} [code]
   */
  detail(code) {
    return this.client.get('/shop-order/detail', code === undefined ? undefined : { code });
  }

  /**
   * Chuyển trạng thái. `id` có thể là chuỗi bất kỳ (vd `abc`). Tham số thứ hai:
   * chuỗi → body `{ status }`; `{ raw: '…' }` → gửi nguyên văn chuỗi đó (body không phải JSON);
   * object khác → `JSON.stringify` (vd `{}`, `{ status: null }`, có thêm field lạ).
   * @param {number | string} id
   * @param {string | Record<string, unknown> | { raw: string }} statusOrBody
   */
  changeStatus(id, statusOrBody) {
    let data;
    if (typeof statusOrBody === 'string') data = JSON.stringify({ status: statusOrBody });
    else if (statusOrBody && 'raw' in statusOrBody) data = String(statusOrBody.raw);
    else data = JSON.stringify(statusOrBody);
    return this.client.request.post(`${API_URL}/shop-order/status/${id}`, {
      headers: { ...this.client.headers(), 'Content-Type': 'application/json' },
      data,
    });
  }

  /** Gọi sai method (GET) vào `status/{id}`. @param {number | string} id */
  changeStatusWithGet(id) {
    return this.client.get(`/shop-order/status/${id}`);
  }

  /**
   * Chuyển trạng thái và khẳng định thành công, trả đơn sau khi đổi.
   * @param {number} id
   * @param {string} status
   */
  async changeStatusOk(id, status) {
    return this.client.expectOk(await this.changeStatus(id, status));
  }
}

/**
 * Bỏ các khoá `undefined` khỏi query.
 * @param {Record<string, string | number | undefined>} query
 */
function definedParams(query) {
  /** @type {Record<string, string | number>} */
  const params = {};
  for (const [key, value] of Object.entries(query)) if (value !== undefined) params[key] = value;
  return params;
}
