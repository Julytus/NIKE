/**
 * API quản lý người dùng (plan quan-ly-nguoi-dung §5, resource `USER`): `GET /user/list`, `GET /user/role-options`,
 * `POST /user/create`, `POST /user/update/{id}`, `POST /user/status/{id}`. Hàm thường trả response thô để test tự
 * kiểm status; hàm `…Ok` khẳng định 200 và trả `result`.
 */
export class UserAdminApi {
  /** @param {import('./ApiClient.js').ApiClient} client */
  constructor(client) {
    this.client = client;
  }

  /**
   * Danh sách tài khoản. Khoá có giá trị `undefined` không được gửi (server dùng mặc định).
   * @param {{ keyword?: string, roleId?: number | string, status?: string, page?: number, limit?: number }} [query]
   */
  list(query = {}) {
    /** @type {Record<string, string | number>} */
    const params = {};
    for (const [key, value] of Object.entries(query)) if (value !== undefined) params[key] = value;
    return this.client.get('/user/list', params);
  }

  /** Như `list`, khẳng định thành công, trả `{ total, page, items }`. @param {Parameters<UserAdminApi['list']>[0]} [query] */
  async listOk(query) {
    return this.client.expectOk(await this.list(query));
  }

  roleOptions() {
    return this.client.get('/user/role-options');
  }

  async roleOptionsOk() {
    return /** @type {{ id: number, name: string, isOperator: number, isDefault: number, userCount: number }[]} */ (
      this.client.expectOk(await this.roleOptions())
    );
  }

  /** Gửi nguyên body (dùng được cho dữ liệu sai). @param {unknown} body */
  create(body) {
    return this.client.post('/user/create', body);
  }

  /** @param {{ name: string, email: string, phone?: string | null, roleId: number, plainPassword: string }} body */
  async createOk(body) {
    return this.client.expectOk(await this.create(body));
  }

  /** @param {number | string} id @param {unknown} body */
  update(id, body) {
    return this.client.post(`/user/update/${id}`, body);
  }

  /** @param {number} id @param {{ name: string, phone: string | null, roleId: number, email?: string }} body */
  async updateOk(id, body) {
    return this.client.expectOk(await this.update(id, body));
  }

  /** Khoá (`0`) / mở khoá (`1`); giá trị khác để kiểm lỗi. @param {number | string} id @param {unknown} active */
  setStatus(id, active) {
    return this.client.post(`/user/status/${id}`, { active });
  }

  /** @param {number} id @param {0 | 1} active */
  async setStatusOk(id, active) {
    return this.client.expectOk(await this.setStatus(id, active));
  }
}
