/**
 * API phân quyền: `POST /permission/update` đặt lại đúng danh sách action của từng cặp (chức vụ, tài nguyên);
 * `actions` rỗng = gỡ hết quyền trên tài nguyên đó. Dùng ở TC-10 lát quan-ly-don-hang (chức vụ chỉ có VIEW).
 */
export class PermissionApi {
  /** @param {import('./ApiClient.js').ApiClient} client */
  constructor(client) {
    this.client = client;
  }

  /**
   * Server đọc `actions` là chuỗi JSON (như frontend gửi), nên mảng được `JSON.stringify` trước khi gửi.
   * @param {{ roleId: number, resourceId: number, actions: string[] }[]} items
   */
  update(items) {
    return this.client.post(
      '/permission/update',
      items.map((item) => ({ ...item, actions: JSON.stringify(item.actions) }))
    );
  }

  /** Như `update`, khẳng định thành công. @param {{ roleId: number, resourceId: number, actions: string[] }[]} items */
  async updateOk(items) {
    return this.client.expectOk(await this.update(items));
  }
}
