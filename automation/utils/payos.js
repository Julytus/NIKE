import crypto from 'node:crypto';

/**
 * Ký `data` của webhook payOS như `PayosSignature.signData` ở backend (plan thanh-toan-payos §5.3):
 * sắp khoá a → z, nối `k=v&…`; giá trị null / undefined / "null" / "undefined" → chuỗi rỗng, object / mảng → JSON
 * đã sắp khoá; HMAC-SHA256 hex bằng checksum key.
 * @param {Record<string, unknown>} data
 * @param {string} key
 */
export function signPayosData(data, key) {
  const raw = Object.keys(data)
    .sort()
    .map((k) => `${k}=${signValue(data[k])}`)
    .join('&');
  return crypto.createHmac('sha256', key).update(raw, 'utf8').digest('hex');
}

/** @param {unknown} v */
function signValue(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v === 'null' || v === 'undefined' ? '' : v;
  if (typeof v === 'object') return JSON.stringify(sortDeep(v));
  return String(v);
}

/** @param {unknown} v @returns {unknown} */
function sortDeep(v) {
  if (Array.isArray(v)) return v.map(sortDeep);
  if (v && typeof v === 'object') {
    /** @type {Record<string, unknown>} */
    const out = {};
    for (const k of Object.keys(v).sort())
      out[k] = sortDeep(/** @type {Record<string, unknown>} */ (v)[k]);
    return out;
  }
  return v;
}

/** Mã giao dịch ngẫu nhiên kiểu ngân hàng ("FT" + 11 số). */
export const randomReference = () => `FT${String(crypto.randomInt(1e11)).padStart(11, '0')}`;

/**
 * Body webhook payOS (dạng §5.3) cho một đơn, đã ký bằng `key`. `data` ghi đè bằng `dataOverrides` **trước** khi ký;
 * `overrides` ghi đè lớp ngoài (`code`, `signature`…) sau khi ký.
 * @param {{ payosOrderCode: number, total: number, code: string }} order
 * @param {{ key: string, data?: Record<string, unknown>, overrides?: Record<string, unknown> }} options
 */
export function webhookBody(order, { key, data: dataOverrides = {}, overrides = {} }) {
  const data = {
    orderCode: order.payosOrderCode,
    amount: order.total,
    description: order.code,
    accountNumber: '12345678',
    reference: randomReference(),
    transactionDateTime: '2026-12-13 10:23:41',
    currency: 'VND',
    paymentLinkId: crypto.randomUUID().replace(/-/g, ''),
    code: '00',
    desc: 'success',
    counterAccountBankId: '',
    counterAccountBankName: '',
    counterAccountName: '',
    counterAccountNumber: '',
    virtualAccountName: '',
    virtualAccountNumber: '',
    ...dataOverrides,
  };
  return {
    code: '00',
    desc: 'success',
    success: true,
    data,
    signature: signPayosData(data, key),
    ...overrides,
  };
}
