import { imageFile, qaProduct } from '../data/product-admin.js';
import { API_URL } from '../utils/env.js';

/**
 * API quản trị sản phẩm (resource `PRODUCT`, plan quan-ly-giay §5): danh sách, chi tiết, thêm / sửa (kèm size + tồn kho),
 * tải ảnh (multipart), sắp xếp / xoá ảnh, xuất bản / ẩn. Trả response thô để test tự kiểm status.
 */
export class ProductAdminApi {
  /** @param {import('./ApiClient.js').ApiClient} client */
  constructor(client) {
    this.client = client;
  }

  /**
   * `GET /product/list`; khoá có giá trị `undefined` thì không gửi.
   * @param {{ keyword?: string, categoryId?: number, status?: string, page?: number, limit?: number }} [query]
   */
  list(query = {}) {
    /** @type {Record<string, string | number>} */
    const params = {};
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) params[key] = value;
    }
    return this.client.get('/product/list', params);
  }

  /** `id === undefined` thì không gửi tham số. @param {number} [id] */
  get(id) {
    return this.client.get('/product/get', id === undefined ? undefined : { id });
  }

  /**
   * Gửi JSON nguyên văn (kể cả chuỗi / mảng sai để kiểm "Malformed request body").
   * @param {string} path đường dẫn sau `/api`
   * @param {unknown} body
   */
  postJson(path, body) {
    return this.client.request.post(`${API_URL}${path}`, {
      headers: { ...this.client.headers(), 'Content-Type': 'application/json' },
      data: JSON.stringify(body),
    });
  }

  /** Thêm (không `id`) hoặc sửa (có `id`). @param {unknown} body */
  update(body) {
    return this.postJson('/product/update', body);
  }

  /**
   * Tải một ảnh (multipart `productId` + `file`). `file === undefined` → chỉ gửi `productId`.
   * @param {number} productId
   * @param {import('../data/product-admin.js').UploadFile} [file]
   */
  uploadImage(productId, file) {
    return this.client.request.post(`${API_URL}/product/image/upload`, {
      headers: this.client.headers(),
      multipart: file ? { productId: String(productId), file } : { productId: String(productId) },
    });
  }

  /**
   * Danh sách ảnh giữ lại theo thứ tự mới; ảnh không có trong danh sách bị xoá.
   * @param {number} productId
   * @param {number[]} imageIds
   */
  updateImages(productId, imageIds) {
    return this.postJson('/product/image/update', { productId, imageIds });
  }

  /**
   * @param {number} id
   * @param {string | null} status
   */
  changeStatus(id, status) {
    return this.postJson('/product/change-status', { id, status });
  }

  /* ---------- Hàm tiện ích chuẩn bị dữ liệu (khẳng định thành công) ---------- */

  /**
   * Tạo sản phẩm QA qua API: `update` + tải ảnh + (tuỳ chọn) xuất bản. Trả sản phẩm sau cùng (như `get`).
   * @param {import('@playwright/test').TestInfo} testInfo
   * @param {Record<string, unknown>} [overrides] ghi đè field của `qaProduct`
   * @param {{ images?: ('png' | 'jpg' | 'webp')[], publish?: boolean }} [options]
   * @returns {Promise<Record<string, any>>}
   */
  async createQaProduct(testInfo, overrides = {}, { images = [], publish = false } = {}) {
    const body = qaProduct(testInfo, overrides);
    let product = await this.client.expectOk(await this.update(body));
    for (const kind of images) {
      await this.client.expectOk(await this.uploadImage(product.id, imageFile(kind)));
    }
    if (publish) {
      await this.client.expectOk(await this.changeStatus(product.id, 'PUBLISHED'));
    }
    if (images.length || publish) {
      product = await this.client.expectOk(await this.get(product.id));
    }
    return product;
  }

  /**
   * Ẩn một sản phẩm QA (dọn cuối test, nuốt lỗi để không che lỗi thật của test).
   * @param {number} id
   */
  async hideQuietly(id) {
    try {
      await this.changeStatus(id, 'HIDDEN');
    } catch {
      /* bỏ qua */
    }
  }
}
