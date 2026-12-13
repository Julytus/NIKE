import { API_URL } from '../utils/env.js';

/**
 * API đơn hàng của khách đã đăng nhập (plan dat-hang §5): `POST /shop-order/create` (đặt COD),
 * `GET /shop-order/get?code=` (chỉ chủ đơn); plan don-cua-toi §5: `GET /shop-order/my-list` (đơn của tôi, phân trang),
 * `POST /shop-order/cancel/{id}` (khách huỷ đơn PLACED / PENDING_PAYMENT, hoàn kho); plan thanh-toan-payos §5.2:
 * `POST /shop-order/payment-check/{id}` (hỏi cổng trạng thái thanh toán). Trả response thô để test tự kiểm status.
 */
export class OrderApi {
  /** @param {import('./ApiClient.js').ApiClient} client */
  constructor(client) {
    this.client = client;
  }

  /**
   * Gửi nguyên `body` dạng JSON (kể cả mảng / chuỗi sai để kiểm validate §5.3).
   * `body === undefined` → không gửi body (vẫn có `Content-Type: application/json`).
   * @param {unknown} [body]
   */
  create(body) {
    return this.client.request.post(`${API_URL}/shop-order/create`, {
      headers: { ...this.client.headers(), 'Content-Type': 'application/json' },
      data: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  /** Gọi sai method (TC-11). */
  createWithGet() {
    return this.client.get('/shop-order/create');
  }

  /**
   * `code === undefined` → không gửi tham số `code`.
   * @param {string} [code]
   */
  get(code) {
    return this.client.get('/shop-order/get', code === undefined ? undefined : { code });
  }

  /**
   * Đơn của người gọi, mới nhất trước. Tham số `undefined` → không gửi (server dùng mặc định page 1, limit 10).
   * @param {{ page?: number, limit?: number }} [query]
   */
  myList({ page, limit } = {}) {
    /** @type {Record<string, number>} */
    const params = {};
    if (page !== undefined) params.page = page;
    if (limit !== undefined) params.limit = limit;
    return this.client.get('/shop-order/my-list', params);
  }

  /**
   * Huỷ đơn. `id` có thể là chuỗi bất kỳ (vd `abc`) để thử lỗi kiểu tham số. Không gửi body.
   * @param {number | string} id
   */
  cancel(id) {
    return this.client.post(`/shop-order/cancel/${id}`);
  }

  /** Gọi sai method (GET) vào `cancel`. @param {number | string} id */
  cancelWithGet(id) {
    return this.client.get(`/shop-order/cancel/${id}`);
  }

  /**
   * Hỏi cổng trạng thái thanh toán của đơn PAYOS chờ trả (plan thanh-toan-payos §5.2). Không gửi body.
   * @param {number | string} id
   */
  paymentCheck(id) {
    return this.client.post(`/shop-order/payment-check/${id}`);
  }
}
