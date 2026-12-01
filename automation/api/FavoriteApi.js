import { API_URL } from '../utils/env.js';

/**
 * API yêu thích của khách đã đăng nhập (plan yeu-thich §5): `GET /favorite/my-list`, `POST /favorite/add|remove`.
 * Trả response thô để test tự kiểm status / message. `productId` luôn lấy từ token ở phía server (user_id), không
 * nằm trong body.
 */
export class FavoriteApi {
  /** @param {import('./ApiClient.js').ApiClient} client */
  constructor(client) {
    this.client = client;
  }

  myList() {
    return this.client.get('/favorite/my-list');
  }

  /**
   * `arg` là số → gửi `{ productId: arg }`; object / chuỗi → gửi nguyên văn dạng JSON (kiểm "Malformed request body");
   * `undefined` → không gửi body.
   * @param {number | unknown} [arg]
   */
  add(arg) {
    return this.#post('/favorite/add', arg);
  }

  /** Như `add`. @param {number | unknown} [arg] */
  remove(arg) {
    return this.#post('/favorite/remove', arg);
  }

  /** Gọi sai method (TC-03). */
  addWithGet() {
    return this.client.get('/favorite/add');
  }

  /** Gọi sai method. */
  removeWithGet() {
    return this.client.get('/favorite/remove');
  }

  /**
   * @param {string} path
   * @param {unknown} arg
   */
  #post(path, arg) {
    const body = typeof arg === 'number' ? { productId: arg } : arg;
    return this.client.request.post(`${API_URL}${path}`, {
      headers: { ...this.client.headers(), 'Content-Type': 'application/json' },
      data: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  /* ---------- Hàm tiện ích chuẩn bị dữ liệu (khẳng định thành công) ---------- */

  /**
   * Thích lần lượt các sản phẩm. Thứ tự `my-list` là `created_time DESC, id DESC` nên trong cùng một giây vẫn xác định. Trả các dòng `add`.
   * @param {number[]} productIds
   */
  async addAll(productIds) {
    const rows = [];
    for (const id of productIds) {
      rows.push(await this.client.expectOk(await this.add(id)));
    }
    return rows;
  }
}
