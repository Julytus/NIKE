import { sizesOf } from './seed-products.js';

/**
 * Dữ liệu cho lát `quan-ly-giay` (plan/quan-ly-giay.md §7.1 bước 2): thân sản phẩm QA hợp lệ, lưới size theo giới tính
 * và các file ảnh mẫu (viết sẵn bằng byte) để tải lên.
 */

/** Giá trị size chuẩn theo giới tính — khớp `ShoeSeedData` (lấy từ `products.json` qua `sizesOf`). */
export const ADULT_SIZES = sizesOf('MEN').map((s) => s.sizeValue);
export const WOMEN_SIZES = sizesOf('WOMEN').map((s) => s.sizeValue);
export const KIDS_SIZES = sizesOf('BOYS').map((s) => s.sizeValue);

/** Danh mục Football (id 5 trong seed): sản phẩm QA luôn thuộc danh mục này để không lẫn vào các test khác. */
export const FOOTBALL_ID = 5;

/** Chuỗi ngẫu nhiên `digits` chữ số. @param {number} digits */
const randomDigits = (digits) =>
  String(Math.floor(Math.random() * 10 ** digits)).padStart(digits, '0');

/**
 * Bỏ dấu, chữ thường, ký tự khác chữ / số thành "-", gộp "-" liên tiếp, cắt "-" đầu và cuối (plan §6.3).
 * @param {string} text
 */
export function slugify(text) {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Tên QA duy nhất, bắt đầu bằng "QA ": `QA tc05 api 483920`.
 * @param {import('@playwright/test').TestInfo} testInfo
 */
export function qaName(testInfo) {
  const tc = (/TC-\d{2}/.exec(testInfo.title)?.[0] ?? 'TC-00').toLowerCase().replace('-', '');
  return `QA ${tc} ${testInfo.project.name} ${randomDigits(6)}`;
}

/**
 * Body `POST /product/update` hợp lệ (thêm mới) với tên / slug / style code duy nhất, category Football,
 * gender Unisex, 2 size (EU 42, 43, tồn 10). `overrides` ghi đè từng field (gồm `sizes`).
 * @param {import('@playwright/test').TestInfo} testInfo
 * @param {Record<string, unknown>} [overrides]
 * @returns {Record<string, any>}
 */
export function qaProduct(testInfo, overrides = {}) {
  const name = qaName(testInfo);
  return {
    name,
    slug: slugify(name),
    styleCode: `QA${randomDigits(4)}-${randomDigits(3)}`,
    subtitle: "Men's Shoes",
    categoryId: FOOTBALL_ID,
    gender: 'UNISEX',
    description: 'Test product created by automation.',
    price: 2500000,
    salePrice: null,
    badge: null,
    sizes: [
      { sizeValue: 42, stock: 10 },
      { sizeValue: 43, stock: 10 },
    ],
    ...overrides,
  };
}

/** @typedef {{ name: string, mimeType: string, buffer: Buffer }} UploadFile */

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64'
);
const JPG = Buffer.from(
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=',
  'base64'
);
const WEBP = Buffer.from('UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==', 'base64');
const GIF = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');

/** Dung lượng tối đa của một ảnh (byte). */
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

/** WebP hợp lệ về chữ ký (RIFF…WEBP) đệm tới `bytes` byte. @param {number} bytes */
function paddedWebp(bytes) {
  const buffer = Buffer.alloc(bytes);
  WEBP.copy(buffer);
  return buffer;
}

/**
 * File mẫu để tải lên.
 * - `png` / `jpg` / `webp`: ảnh 1×1 thật.
 * - `fakePng`: HTML đổi đuôi `.png`; `gif`, `svg`: loại không được phép; `empty`: 0 byte đuôi `.png`.
 * - `big`: webp hợp lệ về chữ ký, dài `10MB + 1 byte`.
 * @param {'png' | 'jpg' | 'webp' | 'fakePng' | 'gif' | 'svg' | 'empty' | 'big'} kind
 * @returns {UploadFile}
 */
export function imageFile(kind) {
  switch (kind) {
    case 'png':
      return { name: 'sample.png', mimeType: 'image/png', buffer: PNG };
    case 'jpg':
      return { name: 'sample.jpg', mimeType: 'image/jpeg', buffer: JPG };
    case 'webp':
      return { name: 'sample.webp', mimeType: 'image/webp', buffer: WEBP };
    case 'fakePng':
      return {
        name: 'fake.png',
        mimeType: 'image/png',
        buffer: Buffer.from('<html><body><script>alert(1)</script></body></html>'),
      };
    case 'gif':
      return { name: 'animated.gif', mimeType: 'image/gif', buffer: GIF };
    case 'svg':
      return {
        name: 'vector.svg',
        mimeType: 'image/svg+xml',
        buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"></svg>'),
      };
    case 'empty':
      return { name: 'empty.png', mimeType: 'image/png', buffer: Buffer.alloc(0) };
    case 'big':
      return { name: 'big.webp', mimeType: 'image/webp', buffer: paddedWebp(MAX_IMAGE_BYTES + 1) };
    default:
      throw new Error(`imageFile: loại không biết ${kind}`);
  }
}
