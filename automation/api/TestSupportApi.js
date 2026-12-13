/**
 * API hỗ trợ kiểm thử (chỉ có ở profile `local` / `test`, chỉ role operator):
 * `GET /test-support/summary` đếm dữ liệu mẫu, `POST /test-support/reset` nạp lại từ `products.json`,
 * `POST /test-support/stock` đặt tồn kho một size (plan dat-hang §5.4), `POST /test-support/order-status` đặt thẳng
 * trạng thái đơn (plan don-cua-toi §5.4), `POST /test-support/order-time` đặt thẳng ngày đặt / ngày giao của đơn
 * (plan dashboard-giay §5.2); plan thanh-toan-payos §5.6: `POST /test-support/payment-gateway` (đổi cổng PAYOS / SANDBOX,
 * giả lập cổng sập, tắt webhook sandbox), `payment-expire` (lùi hạn thanh toán), `run-payment-expiry` (chạy job ngay);
 * plan sua-loi-csdl-tim-kiem §5.2: `POST /test-support/db-error` (gây lỗi CSDL thật để kiểm `GlobalExceptionHandler`);
 * plan sua-loi-dang-ky-trung-email §5.2: `POST /test-support/hold-email`; plan du-lieu-demo §5.3: `POST /test-support/demo-data`.
 */
export class TestSupportApi {
  /** @param {import('./ApiClient.js').ApiClient} client */
  constructor(client) {
    this.client = client;
  }

  summary() {
    return this.client.get('/test-support/summary');
  }

  reset() {
    return this.client.post('/test-support/reset');
  }

  /**
   * Đặt tồn kho của một size. `stock === undefined` → bỏ khoá `stock` khỏi body.
   * @param {number} sizeId
   * @param {number} [stock]
   */
  setStock(sizeId, stock) {
    return this.client.post(
      '/test-support/stock',
      stock === undefined ? { id: sizeId } : { id: sizeId, stock }
    );
  }

  /**
   * Đặt tồn kho và khẳng định thành công (chuẩn bị dữ liệu test).
   * @param {number} sizeId
   * @param {number} stock
   */
  async setStockOk(sizeId, stock) {
    return this.client.expectOk(await this.setStock(sizeId, stock));
  }

  /**
   * Đặt thẳng trạng thái đơn (không đổi kho, không ghi `cancelled_time`).
   * @param {string} code
   * @param {string} status
   */
  setOrderStatus(code, status) {
    return this.client.post('/test-support/order-status', { code, status });
  }

  /**
   * Đặt trạng thái đơn và khẳng định thành công.
   * @param {string} code
   * @param {string} status
   */
  async setOrderStatusOk(code, status) {
    return this.client.expectOk(await this.setOrderStatus(code, status));
  }

  /**
   * Đặt thẳng `createdTime` / `deliveredTime` (chuỗi `yyyy-MM-ddTHH:mm:ss` giờ VN) của đơn; field không gửi thì
   * giữ nguyên. Gửi nguyên `body` để thử body sai (`{}`, thời gian sai định dạng).
   * @param {Record<string, unknown>} body
   */
  setOrderTime(body) {
    return this.client.post('/test-support/order-time', body);
  }

  /** Như `setOrderTime`, khẳng định thành công, trả đơn sau khi đổi. @param {Record<string, unknown>} body */
  async setOrderTimeOk(body) {
    return this.client.expectOk(await this.setOrderTime(body));
  }

  /**
   * Đổi cổng thanh toán. Gửi nguyên `body` để thử body sai.
   * @param {{ gateway?: string, sandboxDown?: boolean, sandboxWebhook?: boolean } | Record<string, unknown>} body
   */
  setPaymentGateway(body) {
    return this.client.post('/test-support/payment-gateway', body);
  }

  /**
   * Đổi cổng và khẳng định thành công, trả `{ gateway, previous, sandboxDown, sandboxWebhook }`.
   * @param {{ gateway: 'PAYOS' | 'SANDBOX', sandboxDown?: boolean, sandboxWebhook?: boolean }} body
   */
  async setPaymentGatewayOk(body) {
    return this.client.expectOk(await this.setPaymentGateway(body));
  }

  /** Lùi hạn thanh toán của đơn PAYOS về `now − 1 phút`. @param {string} code */
  expirePayment(code) {
    return this.client.post('/test-support/payment-expire', { code });
  }

  /** Như `expirePayment`, khẳng định thành công, trả đơn. @param {string} code */
  async expirePaymentOk(code) {
    return this.client.expectOk(await this.expirePayment(code));
  }

  /** Chạy job hết hạn thanh toán ngay. */
  runPaymentExpiry() {
    return this.client.post('/test-support/run-payment-expiry');
  }

  /** Như `runPaymentExpiry`, khẳng định thành công, trả `{ checked, paid, cancelled }`. */
  async runPaymentExpiryOk() {
    return this.client.expectOk(await this.runPaymentExpiry());
  }

  /**
   * Cho backend chạy một câu SQL gây lỗi CSDL thật (plan sua-loi-csdl-tim-kiem §5.2); không bao giờ trả 200.
   * `kind === undefined` → gửi `{}` (thiếu `kind`).
   * @param {'DEADLOCK' | 'LOCK_TIMEOUT' | 'CONSTRAINT' | 'OTHER' | string} [kind]
   */
  dbError(kind) {
    return this.client.post('/test-support/db-error', kind === undefined ? {} : { kind });
  }

  /**
   * Giữ khoá một email trong transaction `holdMs` ms rồi rollback (plan sua-loi-dang-ky-trung-email §5.2),
   * để tái hiện deadlock khi nhiều request đăng ký cùng email đang chờ. Trả về sau khi đã rollback.
   * @param {{ email?: string, holdMs?: number }} body
   */
  holdEmail(body) {
    return this.client.post('/test-support/hold-email', body);
  }

  /**
   * Nạp lại dữ liệu mẫu (như `reset`) rồi nạp dữ liệu demo: 36 khách `@example.com`, 180 đơn, yêu thích
   * (plan du-lieu-demo §5.3). Trả tóm tắt `{ customers, lockedCustomers, orders, byStatus, favorites, deliveredRevenue, seededAt }`.
   */
  demoData() {
    return this.client.post('/test-support/demo-data');
  }
}
