/**
 * API thanh toán payOS (plan thanh-toan-payos §5.3, §5.4): cổng sandbox công khai
 * (`GET` / `POST /payment/public/sandbox/{orderCode}`) và webhook công khai `POST /shop-order/public/payos-webhook`.
 * Trả response thô để test tự kiểm status.
 */
export class PaymentApi {
  /** @param {import('./ApiClient.js').ApiClient} client */
  constructor(client) {
    this.client = client;
  }

  /** Thông tin link sandbox. @param {number | string} orderCode */
  sandboxGet(orderCode) {
    return this.client.get(`/payment/public/sandbox/${orderCode}`);
  }

  /**
   * Bấm "Pay" / "Cancel Payment" trên trang sandbox. `body` gửi nguyên văn để thử `action` sai.
   * @param {number | string} orderCode
   * @param {'PAY' | 'CANCEL' | Record<string, unknown>} actionOrBody
   */
  sandboxAct(orderCode, actionOrBody) {
    const body = typeof actionOrBody === 'string' ? { action: actionOrBody } : actionOrBody;
    return this.client.post(`/payment/public/sandbox/${orderCode}`, body);
  }

  /** Như `sandboxAct`, khẳng định 200, trả `{ redirectUrl }`. @param {number} orderCode @param {'PAY' | 'CANCEL'} action */
  async sandboxActOk(orderCode, action) {
    return this.client.expectOk(await this.sandboxAct(orderCode, action));
  }

  /** Gửi webhook dạng payOS (body đã ký sẵn bằng `utils/payos.js`). @param {unknown} body */
  webhook(body) {
    return this.client.post('/shop-order/public/payos-webhook', body);
  }
}
