/**
 * API dashboard quản trị (plan dashboard-giay §5.1, resource `DASHBOARD` VIEW): `GET /dashboard/summary?days=7|30`.
 * Trả response thô để test tự kiểm status.
 */
export class DashboardApi {
  /** @param {import('./ApiClient.js').ApiClient} client */
  constructor(client) {
    this.client = client;
  }

  /**
   * Số liệu tổng hợp. Khoá `days` có giá trị `undefined` không được gửi (server dùng mặc định 7);
   * nhận cả chuỗi để thử giá trị sai (`abc`, `""`).
   * @param {{ days?: number | string }} [query]
   */
  summary(query = {}) {
    return this.client.get(
      '/dashboard/summary',
      query.days === undefined ? undefined : { days: query.days }
    );
  }

  /** Như `summary`, khẳng định 200 và trả `result`. @param {{ days?: number | string }} [query] */
  async summaryOk(query = {}) {
    return this.client.expectOk(await this.summary(query));
  }

  /** Gọi sai method (POST) vào `summary`. */
  summaryWithPost() {
    return this.client.post('/dashboard/summary');
  }
}
