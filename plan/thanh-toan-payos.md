---
title: Thanh toán payOS — chuyển khoản VietQR, trang thanh toán giả lập (sandbox) cho test, webhook kiểm chữ ký + chống xử lý lặp, tự huỷ đơn quá 15 phút (hoàn kho)
slug: thanh-toan-payos
status: done      # draft → approved → in-progress → done | blocked
dot: plan/thiet-ke-giay.md §0 D9 (COD + payOS), §4 `shop_order` (PENDING_PAYMENT, payos_order_code, paid_time; job 15 phút), §5 "Đơn hàng" (payos-webhook), §9 lát 2.3a, §10 (webhook sai chữ ký, gọi lặp, tự huỷ); plan/dat-hang.md §11 câu 1, 12 (tách lát, `/checkout/result/$code` làm returnUrl / cancelUrl)
module_be: business       # business.payment (gateway: payOS thật + sandbox, webhook, job) + sửa business.shoporder (create PAYOS, payment-check, huỷ, quản trị, dashboard)
resource_code: —          # không thêm resource: API khách chỉ cần token, webhook / sandbox công khai, quản trị dùng SHOP_ORDER có sẵn (V4)
created: 2026-12-13
approved: 2026-12-13
---

# Thanh toán payOS

## 1. Mục tiêu và phạm vi

Khách đã đăng nhập chọn **"Bank Transfer (payOS)"** ở `/checkout` và được chuyển sang trang thanh toán payOS (quét VietQR bằng app ngân hàng). Trả xong thì quay về `/checkout/result/$code` và thấy đơn đã thanh toán. Huỷ hoặc quá 15 phút thì đơn tự huỷ và trả lại kho, giỏ hàng vẫn còn. Automation test chạy toàn bộ luồng không cần tiền thật nhờ **cổng sandbox**: một trang thanh toán giả lập do chính hệ thống cung cấp, ký webhook bằng khoá riêng. Cổng đang dùng đổi được lúc chạy qua `test-support`.

| Có làm | Không làm (để plan khác) |
|---|---|
| V6: `shop_order` thêm `payos_order_code` (UNIQUE), `payment_url`, `payment_expires_at`, `paid_time`, `payment_ref`; trạng thái mới `PENDING_PAYMENT`; `cancelled_by` thêm `SYSTEM` | Hoàn tiền (refund) qua payOS, trả một phần, đổi phương thức sau khi đặt |
| `POST /shop-order/create` nhận `"PAYOS"`: giữ kho như COD, tạo link (hết hạn 15 phút), trả `paymentUrl`; cổng lỗi → rollback, 502 | Đăng ký webhook URL trên my.payos.vn / đường hầm công khai (người dùng tự làm khi muốn thử webhook thật, §11 câu 3) |
| `POST /shop-order/payment-check/{id}`: hỏi cổng trạng thái thật (đã trả / huỷ / hết hạn) → cập nhật đơn; **chạy được ở local không cần webhook** | Tạo lại link mới cho đơn đã hết hạn ("Pay Again"), đặt lại đơn từ đơn huỷ |
| `POST /shop-order/public/payos-webhook`: kiểm chữ ký HMAC, kiểm số tiền, chống xử lý lặp bằng UPDATE có điều kiện | Email / thông báo khi thanh toán xong |
| Job mỗi phút: đơn `PENDING_PAYMENT` quá hạn → hỏi cổng; đã trả thì ghi nhận, chưa thì huỷ link + huỷ đơn (`SYSTEM`) + hoàn kho | Thanh toán thẻ, ví, trả góp |
| Cổng sandbox: `GET` / `POST /payment/public/sandbox/{orderCode}` + trang `/payment/sandbox/$orderCode` ("Pay" / "Cancel Payment") | Quản trị cấu hình payOS trên giao diện (khoá vẫn ở `backend/.env`) |
| `test-support`: đổi cổng (`PAYOS` / `SANDBOX`, giả lập cổng sập, tắt webhook sandbox), đẩy hạn thanh toán về quá khứ, chạy job ngay | |
| FE: lựa chọn thanh toán thứ hai ở `/checkout`, 4 trạng thái ở trang kết quả (chờ trả / đã trả / khách huỷ / hết hạn), tự hỏi lại mỗi 5 giây khi đang chờ; "Awaiting Payment" ở `/orders`, `/orders/$code` (Continue Payment, Cancel Order); quản trị: tab + nhãn "Awaiting Payment", khối thanh toán ở chi tiết, không có nút đổi trạng thái khi đơn chưa trả | |
| Dashboard không tính đơn payOS **chưa từng thanh toán** (đang chờ / huỷ vì chưa trả) | |

## 2. Tác nhân và phân quyền

| Tác nhân | Quyền | Ghi chú |
|---|---|---|
| Khách đã đăng nhập | token hợp lệ (như `shop-order/create`, `get`, `cancel`) | `payment-check/{id}`: chỉ đơn của mình (của người khác → 404 như `cancel`) |
| payOS (máy chủ) | công khai `/shop-order/public/payos-webhook` | Tin cậy bằng **chữ ký HMAC-SHA256** trên `data` (checksum key), không bằng token |
| Người mở link sandbox | công khai `/payment/public/sandbox/**` | Như trang thanh toán payOS thật: ai có link đều mở được. Chỉ hoạt động khi cổng đang là `SANDBOX`, ngược lại 404 |
| Quản trị | `SHOP_ORDER` VIEW / UPDATE (có sẵn) | Thấy đơn "Awaiting Payment", **không** đổi được trạng thái của nó |
| Automation (operator) | `/test-support/` (chỉ profile `local`, `test`) | Như các endpoint test-support hiện có |

## 3. Luồng nghiệp vụ

Vòng đời đơn payOS: `PENDING_PAYMENT` → (đã trả) `PLACED` → `CONFIRMED` → `SHIPPING` → `DELIVERED`; hoặc `PENDING_PAYMENT` → `CANCELLED` (khách huỷ: `CUSTOMER`; quá hạn: `SYSTEM`). Đơn COD không đổi.

**Cổng thanh toán** (`payos.gateway`, đổi được lúc chạy bằng `test-support/payment-gateway`):

| Cổng | Tạo link | Trạng thái link | Webhook |
|---|---|---|---|
| `PAYOS` | `PayosClient.createLink` (có sẵn) → `checkoutUrl` của payOS | `PayosClient.getStatus` | payOS gửi tới `/shop-order/public/payos-webhook` (cần URL công khai; local thường **không** có → dựa vào `payment-check` + job) |
| `SANDBOX` | lưu link trong bộ nhớ, `checkoutUrl` = `{frontend-url}/payment/sandbox/{payosOrderCode}` | đọc từ bộ nhớ (`PENDING` / `PAID` / `CANCELLED` / `EXPIRED`) | bấm "Pay" → sandbox **tự ký** payload bằng `payos.sandbox-checksum-key` rồi gọi đúng hàm xử lý webhook (tắt được để giả lập local không có webhook) |

**Luồng chính (trả thành công):**
1. Khách ở `/checkout` chọn "Bank Transfer (payOS)", nút đổi thành **"Continue to Payment"**, bấm.
2. BE (một transaction, như COD §5.3 của dat-hang): kiểm → trừ kho → ghi đơn `PENDING_PAYMENT`, sinh `code`, `payos_order_code`, `payment_expires_at = now + 15 phút` → gọi cổng tạo link → lưu `payment_url` → trả đơn kèm `paymentUrl`.
3. FE **không** xoá giỏ, chuyển trang tới `paymentUrl` (`window.location.assign`).
4. Khách quét QR / bấm "Pay". payOS (hoặc sandbox) chuyển về `returnUrl` = `/checkout/result/{code}?code=00&id=…&cancel=false&status=PAID&orderCode=…`.
5. Webhook (nếu có) đổi đơn `PENDING_PAYMENT → PLACED`, ghi `paid_time`, `payment_ref`.
6. Trang kết quả tải đơn. Nếu còn `PENDING_PAYMENT` thì gọi `payment-check` (BE hỏi cổng: `PAID` → đổi như bước 5). Thấy `PLACED` + `status=PAID` trên URL → bỏ các dòng của đơn khỏi giỏ, xoá query khỏi URL (`replace`) → hiện **"Thank you for your order"** + "Paid … via payOS."

**Luồng thay thế / ngoại lệ:**
- A1. Khách bấm huỷ ở trang payOS / "Cancel Payment" ở sandbox → về `cancelUrl` (`…?cancel=true&status=CANCELLED`) → trang kết quả gọi `payment-check` → cổng báo `CANCELLED` → huỷ đơn (`CUSTOMER`) + hoàn kho → **"Payment cancelled"**, giỏ vẫn còn, nút "Return to Bag".
- A2. Khách quay lại trang kết quả khi chưa trả (nút Back, mở lại link) → **"Waiting for your payment"** + "Continue Payment" (mở lại `paymentUrl`) + "Cancel Order". Trang tự gọi `payment-check` mỗi 5 giây cho tới khi hết `PENDING_PAYMENT`.
- A3. Khách huỷ ở `/orders/$code` hoặc trang kết quả ("Cancel Order", hộp thoại có sẵn của don-cua-toi) → `POST /shop-order/cancel/{id}` (nay nhận cả `PENDING_PAYMENT`) → huỷ + hoàn kho + huỷ link ở cổng (bỏ qua lỗi cổng).
- A4. Quá 15 phút chưa trả → job (mỗi 60 giây) hỏi cổng: `PAID` thì ghi nhận như bước 5; còn lại thì huỷ link, huỷ đơn (`SYSTEM`) + hoàn kho. Trang kết quả đang mở tự đổi sang **"Payment time expired"**. Cổng lỗi khi hỏi → bỏ qua đơn đó, lượt sau thử lại.
- A5. Webhook gọi lặp / nhiều webhook cùng lúc / webhook đua với job: đổi trạng thái bằng `UPDATE … WHERE status = 'PENDING_PAYMENT'`; bên thua đổi 0 dòng → trả `DUPLICATE` (webhook) hoặc không làm gì (job / check). Chỉ đúng một lần ghi `paid_time` hoặc một lần hoàn kho.
- E1. Webhook sai chữ ký / thiếu chữ ký / `data` bị sửa → 400 "Invalid signature.", đơn không đổi.
- E2. Webhook đúng chữ ký nhưng `orderCode` không có (payOS gửi `orderCode: 123` khi bạn lưu URL webhook) → 200 `NOT_FOUND` (để payOS chấp nhận URL). `code` ≠ "00" → 200 `IGNORED`. Số tiền ≠ `total` → 200 `AMOUNT_MISMATCH`, đơn giữ nguyên, ghi log lỗi.
- E3. Cổng lỗi khi tạo link (payOS sập / chưa cấu hình khoá / sandbox bị đặt `down`) → rollback cả transaction (kho trả lại, không có đơn) → 502 "Couldn't connect to the payment service. Please try again or choose Cash on Delivery." FE hiện nguyên văn dưới Summary, giỏ giữ nguyên.
- E4. Webhook `PAID` tới khi đơn đã `CANCELLED` (trả đúng giây cuối, job đã huỷ) → 200 `LATE_PAYMENT`, đơn giữ nguyên, ghi log lỗi để cửa hàng hoàn tiền tay (§11 câu 5).
- E5. Quản trị đổi trạng thái đơn `PENDING_PAYMENT` → 400 "Can't change this order from Awaiting Payment to <đích>." (bảng chuyển trạng thái: `PENDING_PAYMENT` không có bước nào cho cửa hàng).

```mermaid
sequenceDiagram
  actor K as Khách
  participant FE as Frontend
  participant BE as Backend
  participant G as Cổng (payOS / sandbox)
  participant DB as MySQL
  K->>FE: Continue to Payment
  FE->>BE: POST /shop-order/create (PAYOS)
  BE->>DB: trừ kho + đơn PENDING_PAYMENT (1 transaction)
  BE->>G: createLink(orderCode, amount, expiredAt +15')
  G-->>BE: checkoutUrl
  BE-->>FE: order + paymentUrl
  FE->>G: chuyển trang tới paymentUrl
  K->>G: quét QR / Pay
  G-->>BE: webhook (data + signature)
  BE->>DB: UPDATE … SET PLACED WHERE status=PENDING_PAYMENT
  G-->>FE: redirect /checkout/result/{code}?status=PAID
  FE->>BE: GET /shop-order/get (+ payment-check nếu còn chờ)
  BE->>G: getStatus (chỉ khi còn PENDING_PAYMENT)
  BE-->>FE: PLACED
  FE-->>K: Thank you for your order · bỏ dòng khỏi giỏ
  Note over BE: Job 60s: PENDING_PAYMENT quá hạn → getStatus → PAID: ghi nhận / khác: huỷ + hoàn kho (SYSTEM)
```

## 4. Cơ sở dữ liệu

Migration: `V6__shop_order_payos.sql` (sau `V5__dashboard.sql`). Idempotent theo khuôn V3 / V4 (kiểm `information_schema` + `PREPARE`). Không có resource mới.

| Bảng | Cột | Kiểu | Ràng buộc / ghi chú |
|---|---|---|---|
| `shop_order` | `payos_order_code` | BIGINT NULL | UNIQUE `uk_shop_order_payos_code`. Chỉ đơn PAYOS. = `epochSecond(created) × 10000 + id % 10000` (≈ 1,8·10¹³ < 2⁵³ ≈ 9·10¹⁵, duy nhất kể cả sau `test-support/reset`, vì payOS từ chối `orderCode` đã dùng) |
| | `payment_url` | VARCHAR(500) NULL | `checkoutUrl` của cổng |
| | `payment_expires_at` | DATETIME NULL | `created_time + 15 phút`; job / check dùng |
| | `paid_time` | DATETIME NULL | lúc ghi nhận đã trả (giờ server) |
| | `payment_ref` | VARCHAR(100) NULL | `reference` giao dịch từ payOS / sandbox (`SBX` + 10 số) |
| | `status` | (có sẵn) | thêm giá trị `PENDING_PAYMENT` (VARCHAR(20) đủ) |
| | `payment_method` | (có sẵn) | thêm `PAYOS` |
| | `cancelled_by` | (có sẵn) | thêm `SYSTEM` (quá hạn thanh toán) |

Index: `idx_shop_order_pay_expiry (status, payment_expires_at)` cho job. Đơn COD để NULL cả 5 cột mới.

## 5. Hợp đồng API (cố định — nguồn sự thật cho cả BE và FE)

Mọi response bọc `{ "code", "message", "result" }`. Ví dụ dùng Nike Air Force 1 '07 size EU 40 (2.929.000 ₫) + phí giao 30.000 ₫ = 2.959.000 ₫.

### 5.1 `POST /api/shop-order/create` — token (sửa)

Request như dat-hang §5.1, `paymentMethod` nhận **`"COD"` hoặc `"PAYOS"`** (đúng chữ hoa; khác → "This payment method is not available."). Thứ tự kiểm giữ nguyên dat-hang §5.3. Với `PAYOS`: `status = PENDING_PAYMENT`, sau khi ghi dòng đơn thì gọi cổng **trong cùng transaction** (cổng lỗi → ném 502 → rollback cả kho lẫn đơn).

Tham số tạo link: `orderCode = payosOrderCode`, `amount = total`, `description = code` (12 ký tự), `items` = các dòng (`productName` + " " + `sizeLabel`, `quantity`, `unitPrice`), `returnUrl = cancelUrl = {system.frontend-url}/checkout/result/{code}`, `expiredAt = paymentExpiresAt` (epoch giây, giờ `Asia/Ho_Chi_Minh`).

Response `result` (thêm 5 field mới vào `ShopOrder`, đơn COD trả `null`):
```json
{
  "id": 41, "code": "DH2612130041", "status": "PENDING_PAYMENT", "paymentMethod": "PAYOS",
  "subtotal": 2929000, "shippingFee": 30000, "total": 2959000, "itemCount": 1,
  "payosOrderCode": 17971320000041,
  "paymentUrl": "http://localhost:4500/payment/sandbox/17971320000041",
  "paymentExpiresAt": "2026-12-13T10:35:00", "paidTime": null, "paymentRef": null,
  "createdTime": "2026-12-13T10:20:00", "cancelledTime": null, "cancelledBy": null,
  "items": [ { "sizeId": 104, "productName": "Nike Air Force 1 '07", "sizeLabel": "EU 40", "unitPrice": 2929000, "quantity": 1, "lineTotal": 2929000 } ]
}
```
Với cổng `PAYOS`, `paymentUrl` là `https://pay.payos.vn/web/<paymentLinkId>`.

### 5.2 `POST /api/shop-order/payment-check/{id}` — token, chỉ đơn của mình

Không body. Đơn không có / của người khác → 404 "Order not found.". Đơn **không** ở `PENDING_PAYMENT` → trả nguyên đơn, không gọi cổng. Còn `PENDING_PAYMENT` → hỏi cổng:

| Cổng trả | Việc làm |
|---|---|
| `PAID` và `amount = total` | `PENDING_PAYMENT → PLACED`, `paid_time = now`, `payment_ref` |
| `PAID` nhưng `amount ≠ total` | giữ nguyên, log lỗi |
| `CANCELLED` | huỷ (`CUSTOMER`), `cancelled_time`, hoàn kho |
| `EXPIRED`, hoặc `now > payment_expires_at` | huỷ link, huỷ (`SYSTEM`), hoàn kho |
| `PENDING` / `PROCESSING` | giữ nguyên |
| cổng lỗi | giữ nguyên, log cảnh báo (trang kết quả sẽ hỏi lại sau 5 giây) |

Response `result`: đơn sau khi cập nhật, kèm `items` (cùng dạng 5.1).

### 5.3 `POST /api/shop-order/public/payos-webhook` — công khai

Request (dạng payOS, `signature` = HMAC-SHA256 hex của `data` sắp khoá a→z nối `k=v&…`, `PayosSignature.signData` có sẵn):
```json
{
  "code": "00", "desc": "success", "success": true,
  "data": {
    "orderCode": 17971320000041, "amount": 2959000, "description": "DH2612130041",
    "accountNumber": "12345678", "reference": "FT25347123456", "transactionDateTime": "2026-12-13 10:23:41",
    "currency": "VND", "paymentLinkId": "9f3c…", "code": "00", "desc": "success",
    "counterAccountBankId": "", "counterAccountBankName": "", "counterAccountName": "", "counterAccountNumber": "",
    "virtualAccountName": "", "virtualAccountNumber": ""
  },
  "signature": "4b1d…"
}
```
Khoá kiểm: `payos.checksum-key` khi cổng là `PAYOS`, `payos.sandbox-checksum-key` (mặc định `nike-sandbox-checksum-key`) khi là `SANDBOX`.

Thứ tự xử lý → `result`:
1. Thiếu `data` / `signature`, hoặc chữ ký sai → **400** "Invalid signature."
2. `code` ≠ "00" hoặc `data.code` ≠ "00" → 200 `{ "orderCode": …, "outcome": "IGNORED" }`
3. Không có đơn có `payos_order_code` này → 200 `"NOT_FOUND"`
4. `data.amount` ≠ `total` → 200 `"AMOUNT_MISMATCH"` (log lỗi)
5. Đơn đã `CANCELLED` → 200 `"LATE_PAYMENT"` (log lỗi)
6. `UPDATE … SET status='PLACED', paid_time, payment_ref WHERE id=? AND status='PENDING_PAYMENT'` đổi 1 dòng → 200 `"PAID"`; đổi 0 dòng (đã xử lý) → 200 `"DUPLICATE"`

```json
{ "code": 200, "message": "Success", "result": { "orderCode": 17971320000041, "outcome": "PAID" } }
```

### 5.4 Sandbox — công khai, chỉ khi cổng là `SANDBOX` (không thì mọi path 404 "Payment link not found.")

**`GET /api/payment/public/sandbox/{orderCode}`**
```json
{ "orderCode": 17971320000041, "amount": 2959000, "description": "DH2612130041", "status": "PENDING",
  "expiredAt": "2026-12-13T10:35:00",
  "returnUrl": "http://localhost:4500/checkout/result/DH2612130041",
  "cancelUrl": "http://localhost:4500/checkout/result/DH2612130041" }
```
`status`: `PENDING` / `PAID` / `CANCELLED` / `EXPIRED` (`PENDING` mà quá `expiredAt` thì trả `EXPIRED`). Không có link → 404 "Payment link not found." (link nằm trong bộ nhớ, restart backend là mất).

**`POST /api/payment/public/sandbox/{orderCode}`** body `{ "action": "PAY" | "CANCEL" }`
- Link không ở `PENDING` → 400 "This payment link is no longer active."; `PENDING` nhưng quá hạn → 400 "This payment link has expired."; `action` khác → 400 "Invalid request".
- `PAY`: link → `PAID`, `reference = "SBX" + 10 số`; nếu webhook sandbox đang bật (mặc định) thì dựng payload như 5.3, ký bằng sandbox key, gọi **cùng hàm service** của webhook (không qua HTTP). Trả `{ "redirectUrl": "<returnUrl>?code=00&id=<orderCode>&cancel=false&status=PAID&orderCode=<orderCode>" }`.
- `CANCEL`: link → `CANCELLED` (không có webhook, như payOS). Trả `{ "redirectUrl": "<cancelUrl>?code=00&id=<orderCode>&cancel=true&status=CANCELLED&orderCode=<orderCode>" }`.

### 5.5 Đổi ở API có sẵn

| API | Thay đổi |
|---|---|
| `POST /shop-order/cancel/{id}` | `CANCELLABLE` = {`PLACED`, `PENDING_PAYMENT`}. Huỷ đơn PAYOS chưa trả thì gọi `cancelLink` ở cổng sau khi đổi trạng thái (lỗi cổng bỏ qua). Message giữ nguyên |
| `GET /shop-order/get`, `my-list`, `detail`, `list` | thêm 5 field mới (5.1) |
| `GET /shop-order/status-count` | thêm khoá `PENDING_PAYMENT`, đứng ngay sau `ALL`; `ALL` tính cả nó. `list?status=PENDING_PAYMENT` lọc được |
| `POST /shop-order/status/{id}` | `TRANSITIONS[PENDING_PAYMENT] = {}`; `LABELS[PENDING_PAYMENT] = "Awaiting Payment"` |
| `GET /dashboard/summary` | `placedOrders`, `cancelledOrders`, `pendingOrders` **bỏ** đơn `payment_method = 'PAYOS' AND paid_time IS NULL` (đơn chưa từng trả); doanh thu vốn chỉ tính DELIVERED |
| `POST /test-support/reset` | xoá thêm toàn bộ link sandbox trong bộ nhớ (cổng đang chọn giữ nguyên) |

### 5.6 `test-support` (profile local / test, operator)

| Endpoint | Body | `result` | Lỗi |
|---|---|---|---|
| `POST /test-support/payment-gateway` | `{ "gateway": "SANDBOX", "sandboxDown": false, "sandboxWebhook": true }` (thiếu `sandboxDown` / `sandboxWebhook` = `false` / `true`) | `{ "gateway": "SANDBOX", "previous": "PAYOS", "sandboxDown": false, "sandboxWebhook": true }` | `gateway` ≠ `PAYOS` / `SANDBOX` → 400 "Invalid gateway." |
| `POST /test-support/payment-expire` | `{ "code": "DH2612130041" }` | đơn sau khi lùi `payment_expires_at` về `now − 1 phút` (link sandbox cũng lùi `expiredAt`) | không có đơn → 404 "Order not found."; đơn không phải PAYOS → 400 "Invalid request" |
| `POST /test-support/run-payment-expiry` | không | `{ "checked": 2, "paid": 0, "cancelled": 2 }` (chạy job ngay trên luồng request) | — |

`sandboxDown: true` → sandbox `createLink` ném lỗi cổng (E3). `sandboxWebhook: false` → "Pay" ở sandbox chỉ đổi link, không gọi webhook (giả lập local với payOS thật, không có URL công khai).

### 5.7 Lỗi

| Tình huống | HTTP | Message |
|---|---|---|
| `paymentMethod` không phải `COD` / `PAYOS` | 400 | This payment method is not available. |
| Cổng lỗi khi tạo link | 502 | Couldn't connect to the payment service. Please try again or choose Cash on Delivery. |
| `payment-check` đơn không có / của người khác | 404 | Order not found. |
| Webhook thiếu / sai chữ ký | 400 | Invalid signature. |
| Sandbox: không có link / cổng không phải SANDBOX | 404 | Payment link not found. |
| Sandbox: link không còn chờ | 400 | This payment link is no longer active. |
| Sandbox: link quá hạn | 400 | This payment link has expired. |
| Quản trị đổi trạng thái đơn chờ trả | 400 | Can't change this order from Awaiting Payment to Confirmed. (hoặc "to Cancelled.") |
| Khách huỷ đơn đã huỷ (giữ nguyên) | 400 | This order has already been cancelled. |
| test-support cổng sai | 400 | Invalid gateway. |

## 6. Giao diện (chuỗi cố định — test E2E chọn theo đúng các chuỗi này)

### 6.1 `/checkout` — khối "Payment"

- `RadioGroup` "Payment Method" có **2 lựa chọn**, mặc định **Cash on Delivery** (giữ nguyên chữ):
  - **"Bank Transfer (payOS)"** (testid `checkout-payment-payos`), mô tả **"Scan a VietQR code with your banking app. Pay within 15 minutes."**
- Lựa chọn đang chọn có viền đen 1px, lựa chọn kia viền `--sh-border`. Bàn phím mũi tên đổi được (Radix).
- Nút gửi ở Summary: COD **"Place Order"** (giữ nguyên); PAYOS **"Continue to Payment"**. Đang gửi: chữ đang gửi hiện có của COD, PAYOS là **"Redirecting…"**; sau khi nhận `paymentUrl` nút vẫn khoá cho tới khi trang chuyển.
- Lỗi 502 (E3): hiện nguyên văn ở chỗ lỗi gửi đơn hiện có dưới Summary; giỏ, form giữ nguyên.

### 6.2 `/checkout/result/$code` — trang kết quả (testid `order-result`, thêm `data-state`)

Route nhận query tuỳ ý của payOS (`code`, `id`, `cancel`, `status`, `orderCode`), không báo lỗi. Đơn COD giữ nguyên như dat-hang §6.8.

| `data-state` | Điều kiện | Icon | H1 | Dòng dưới mã đơn (testid `order-pay-note`) | Nút |
|---|---|---|---|---|---|
| `pending` | `PENDING_PAYMENT` | đồng hồ, nền xám | **Waiting for your payment** | **Complete your payment by 10:35 or this order will be cancelled automatically.** (giờ `HH:mm` của `paymentExpiresAt`) + dòng nhỏ **"This page updates automatically once your payment is confirmed."** | đen **"Continue Payment"** (link `paymentUrl`, testid `order-continue-payment`) · viền **"Cancel Order"** (hộp thoại don-cua-toi §6.3) |
| `paid` | PAYOS + `paidTime` ≠ null (mọi trạng thái sau) | ✓ xanh (như COD) | **Thank you for your order** | **Paid 2.959.000 ₫ via payOS.** | "Continue Shopping" · "View Order" (như COD) |
| `cancelled` | PAYOS, `CANCELLED`, `paidTime` null, `cancelledBy` ≠ `SYSTEM` | ✕ đỏ | **Payment cancelled** | **Order DH2612130041 has been cancelled. Your bag is still saved.** | đen **"Return to Bag"** → `/cart` · link "View Order" |
| `expired` | như trên, `cancelledBy` = `SYSTEM` | ✕ đỏ | **Payment time expired** | **Order DH2612130041 was cancelled because payment wasn't completed within 15 minutes. Your bag is still saved.** | như `cancelled` |

- Khi `pending`: gọi `payment-check` ngay khi tải và **mỗi 5 giây** (TanStack `refetchInterval`), dừng khi rời trạng thái chờ; kết quả ghi vào cache của `get`.
- Vào `paid` với query `status=PAID` → bỏ các `sizeId` của đơn khỏi giỏ (`removeMany`), rồi `navigate({ search: {}, replace: true })` để lần mở lại không xoá nữa. Vào `cancelled` / `expired` thì không đụng giỏ.
- Hộp thoại "Cancel Order" thành công → trang chuyển sang `cancelled` (toast "Order cancelled" như don-cua-toi).

### 6.3 `/orders`, `/orders/$code`

- Bảng trạng thái don-cua-toi §6.2 thêm: `PENDING_PAYMENT` → **"Awaiting Payment"**, chấm **#FA5400**.
- `/orders/$code` khi `PENDING_PAYMENT`: không có tiến trình 4 bước; hộp vàng nhạt (testid `order-awaiting-note`) **"Complete your payment by 10:35 to place this order."** + nút đen **"Continue Payment"** + nút viền "Cancel Order" (hộp thoại có sẵn). Đơn `CANCELLED` + `SYSTEM`: hộp đỏ có sẵn "Cancelled on Dec 13, 2026" thêm dòng **"Payment wasn't completed in time."**
- Khối "Payment Method": `PAYOS` → **"Bank Transfer (payOS)"**; đã trả thêm dòng xám **"Paid on Dec 13, 2026"** (testid `order-paid-date`).

### 6.4 `/payment/sandbox/$orderCode` — trang thanh toán giả lập

Route gốc `routes/payment.sandbox.$orderCode.tsx` (không header / footer cửa hàng, không bắt đăng nhập). `<title>` **"Payment Sandbox"**. Thẻ giữa rộng 420px, nền trắng trên nền xám:
- Dải vàng trên cùng (testid `sandbox-banner`): **"Test payment — no real money is charged."**
- H1 **"Payment Sandbox"**; danh sách mô tả: **"Order"** → `description`; **"Amount"** → `2.959.000 ₫` (testid `sandbox-amount`); **"Expires at"** → `10:35` (testid `sandbox-expires`).
- Nút đen rộng hết thẻ **"Pay 2.959.000 ₫"**, dưới là nút viền **"Cancel Payment"**. Bấm → khoá cả hai, nút bấm đổi **"Processing…"** → `POST` → `window.location.assign(redirectUrl)`.
- `status` ≠ `PENDING` khi tải, hoặc POST trả 400: ẩn hai nút, hiện **"This payment link is no longer active."** (hoặc "This payment link has expired.") + link **"Back to store"** → `returnUrl`. 404: **"Payment link not found."** + link "Back to store" → `/`.

### 6.5 Quản trị

- `/admin/orders`: tab **"Awaiting Payment (n)"** đứng ngay sau "All"; badge trạng thái **"Awaiting Payment"** (cam, `#FA5400` 15% nền). Menu dòng của đơn chờ trả **không** có bước tiếp / huỷ, chỉ có "View Details".
- `/admin/orders/$code`: khối thanh toán hiện **"Payment: Bank Transfer (payOS)"**, **"payOS order code: 17971320000041"**, đã trả **"Paid at 13/12/2026 10:23"** + **"Reference: FT25347123456"**; đơn chờ trả thay hàng nút bằng dòng xám **"Waiting for the customer to pay online."** (testid `admin-order-awaiting`). Timeline thêm mốc **"Paid"** khi có `paidTime`.
- Sidebar: số trên "Orders" vẫn là số `PLACED` (không cộng đơn chờ trả).

### 6.6 Mobile

Checkout 2 lựa chọn xếp dọc rộng hết màn. Trang kết quả, `/orders/$code`: nút xếp dọc rộng hết màn. Sandbox: thẻ rộng hết màn trừ lề 16px.

## 7. Việc spec nghiệm thu + backend (Claude, phiên A)

### 7.1 Spec nghiệm thu (viết trước khi code)

1. `automation/api/PaymentApi.js` (`sandboxGet`, `sandboxAct`, `webhook`), `OrderApi.paymentCheck(id)`, `TestSupportApi.setPaymentGateway(Ok)`, `expirePayment(Ok)`, `runPaymentExpiry(Ok)`; `api/index.js` thêm `payment`.
2. `automation/utils/payos.js`: `signPayosData(data, key)` (HMAC-SHA256 như `PayosSignature.signData`, dùng `node:crypto`), `webhookBody(order, overrides)`; `data/payos.js`: `SANDBOX_CHECKSUM_KEY`, chuỗi §5.7 / §6, `PAYOS_SIZES` (size riêng theo làn, **chọn ở phiên A**: sản phẩm chưa spec `@stock` nào dùng, grep `tests/`, `data/`, ghi §12).
3. `global-setup.js`: sau reset gọi `payment-gateway { gateway: "SANDBOX" }` và lưu `previous` vào `test-results/.payment-gateway`; thêm `global-teardown.js` đặt lại `previous` (pha `@reset` cũng vậy). Test cần `sandboxDown` / `sandboxWebhook: false` nằm trong describe `serial` riêng, đặt lại mặc định ở `afterEach`.
4. Page object: `CheckoutPage` (`paymentOption(name)`, `submitButton`), `OrderResultPage` (`state`, `payNote`, `continuePayment`, `returnToBag`, `cancelOrder`), `PaymentSandboxPage` (mới), `OrderDetailPage` (`awaitingNote`, `continuePayment`, `paidDate`), `AdminOrderDetailPage` (`awaitingNote`, `paymentBlock`); fixture tương ứng.
5. Spec: `tests/api/thanh-toan-payos.api.spec.js` (TC-01 → TC-19, cả file `@stock`; TC-16 trong describe `@reset`), `tests/checkout/thanh-toan-payos.spec.js` (TC-25 → TC-33, `@stock`), a11y TC-34, visual TC-35.
6. Sửa spec cũ theo plan (ghi §12): `dat-hang.api` TC-04 + `order-invalid.json` (ca `"PAYOS"` nay hợp lệ → đổi thành `"CARD"`); `quan-ly-don-hang` (status-count đủ **7** khoá, tab mới); `dashboard-giay` nếu khẳng định số khoá; visual TC-44 (`ADMIN_ORDER_COUNT` thêm `PENDING_PAYMENT`) và TC-09 `checkout.png` → chụp lại ảnh chuẩn `admin-orders.png`, `checkout*.png`.

### 7.2 Backend (module `business`)

1. `V6__shop_order_payos.sql` (§4) → `backend-restart.sh` → `mvn -q -DskipTests package` sinh jOOQ.
2. `entity/.../shoporder/ShopOrder.java`: hằng `STATUS_PENDING_PAYMENT`, `PAYMENT_PAYOS`, `CANCELLED_BY_SYSTEM`; `STATUSES`, `CANCELLABLE`, `TRANSITIONS`, `LABELS` thêm như §5.5; 5 field mới.
3. `business.payment`:
   - `PaymentGateway` (interface): `createLink(PayosCreateLinkRequest)`, `getStatus(long)`, `cancelLink(long)`, `checksumKey()`.
   - `PayosGateway` (bọc `PayosClient` có sẵn), `SandboxGateway` (`ConcurrentHashMap<Long, SandboxLink>`, cờ `down` / `webhook`, `clear()`), `PaymentGateways` (giữ cổng hiện tại trong `AtomicReference`, khởi tạo từ `payos.gateway`, `current()`, `switchTo(...)`).
   - `PayosProperties` thêm `gateway` (mặc định `PAYOS`), `sandboxChecksumKey` (mặc định `nike-sandbox-checksum-key`); `application.yml` `gateway: ${PAYOS_GATEWAY:PAYOS}`, `sandbox-checksum-key: ${PAYOS_SANDBOX_CHECKSUM_KEY:nike-sandbox-checksum-key}`; `.env.example` thêm 2 dòng.
   - `PayosWebhookController` (`/shop-order/public/payos-webhook`, body `JsonNode` vì chữ ký tính trên field gốc) và `PaymentSandboxController` (`/payment/public/sandbox/{orderCode}`). Kết quả webhook / sandbox là record nhỏ trong `business.payment` (không phải bảng, nên không trái quy tắc "không DTO").
   - `PaymentExpiryJob`: `@Scheduled(fixedDelay = 60_000, initialDelay = 60_000)` → `ShopOrderService.expireOverdue()`.
4. `ShopOrderService`: `create` nhánh PAYOS (§5.1), `paymentCheck(userId, id)`, `handleWebhook(JsonNode)`, `markPaid(...)` (UPDATE có điều kiện), `expireOverdue()` (trả `{checked, paid, cancelled}`), `cancel` mở rộng + `cancelLink`; `statusCount` thêm khoá; `payosOrderCodeOf(created, id)` (static, cho unit test). Mọi đổi trạng thái dùng `changeStatusIf` / UPDATE `WHERE status = 'PENDING_PAYMENT'`, hoàn kho theo `sizeId` tăng dần như `cancel` hiện có.
5. `ShopOrderRepository`: `markPaid`, `listOverdue(now)`, `getByPayosOrderCode`, `updatePayment(id, code, url, expiresAt)`, `expirePayment(id, at)`; dashboard: điều kiện bỏ đơn PAYOS chưa trả ở `countPlacedBetween` + `countByStatus` khi dùng cho dashboard.
6. `TestSupportController`: 3 endpoint §5.6; `ShoeSeedService.reset` gọi `SandboxGateway.clear()`.
7. Unit test: `ShopOrderPaymentTest` (TC-20 → TC-24), giữ `PayosSignatureTest`.
8. Nghiệm thu phiên A: `mvn -pl business,app -am test`, restart, `pnpm test:api` (3 pha) xanh.

## 8. Việc frontend (Claude, phiên B)

1. `lib/types/shop-order.ts`: `PaymentMethod = "COD" | "PAYOS"`, `ShopOrderStatus` thêm `PENDING_PAYMENT`, `CancelledBy` thêm `SYSTEM`, 5 field mới; `OrderStatusCount` thêm khoá.
2. `lib/shop/order-status.ts`: nhãn / màu `PENDING_PAYMENT`, `canCancel` gồm `PENDING_PAYMENT`, `formatTime(iso)` → `HH:mm`, `resultState(order)` (§6.2).
3. `lib/axios/shop-order.ts` + `lib/tanstack/options/shop-order.ts`: `paymentCheck(id)` (mutation + query có `refetchInterval` 5 000 khi chờ); `lib/axios/payment-sandbox.ts` + options.
4. `components/shop/checkout/payment-method.tsx`: 2 lựa chọn, nhận `value` / `onChange`; `checkout-page.tsx`: state phương thức, body `paymentMethod`, nhánh PAYOS (`setQueryData`, **không** `removeMany`, `window.location.assign(paymentUrl)`); `checkout-summary.tsx`: chữ nút theo phương thức.
5. `components/shop/order/order-result-page.tsx`: 4 trạng thái §6.2, xoá giỏ khi `paid` + `status=PAID`; route `checkout.result.$code.tsx` thêm `validateSearch` cho query payOS (tuỳ chọn, không báo lỗi).
6. `order-detail-page.tsx`, `order-totals.tsx` (`PAYMENT_LABELS.PAYOS`, "Paid on …"), `order-status-label.tsx` (§6.3).
7. `routes/payment.sandbox.$orderCode.tsx` + `components/payment/sandbox-page.tsx` (§6.4).
8. Quản trị: `order-status-tabs.tsx` (tab mới), `order-status-badge.tsx`, `columns.tsx` (menu dòng), `order-detail.tsx` (khối thanh toán, dòng chờ, mốc "Paid"), `order-timeline.tsx`.
9. `pnpm build`, `pnpm lint` xanh.

Component shadcn dùng: có sẵn `radio-group`, `button`, `alert-dialog`, `badge`, `tabs`, `skeleton`; không cần `shadcn add`. Icon lucide: `Clock`, `X`, `Check`.

## 9. Test case

Size / sản phẩm cụ thể chọn ở phiên A (§7.1 mục 2). "Đơn PAYOS mới" = khách mới tạo trong test (`newCustomer`) đặt 1 đôi bằng API, cổng `SANDBOX`. Mọi test tạo đơn nằm trong describe `@stock`.

| ID | Loại | Mô tả | Tiền điều kiện | Bước | Kết quả mong đợi |
|---|---|---|---|---|---|
| TC-01 | api | Tạo đơn PAYOS | size S tồn 20 | `create` PAYOS 1 đôi | 200; `status` "PENDING_PAYMENT", `paymentMethod` "PAYOS"; `paymentUrl` = `<FE>/payment/sandbox/<payosOrderCode>`; `paymentExpiresAt − createdTime` = 15 phút; `paidTime` null; `payosOrderCode % 10000` = `id % 10000`; tồn S = 19 |
| TC-02 | api | Thông tin link sandbox | TC-01 | `GET sandbox/<payosOrderCode>` | `amount` = `total`, `description` = `code`, `status` "PENDING", `returnUrl` = `cancelUrl` = `<FE>/checkout/result/<code>`, `expiredAt` = `paymentExpiresAt` |
| TC-03 | api | Sandbox PAY (webhook bật) | đơn PAYOS mới | `POST sandbox {action:"PAY"}` rồi `get` | `redirectUrl` kết thúc `?code=00&id=<oc>&cancel=false&status=PAID&orderCode=<oc>`; đơn "PLACED", `paidTime` ≠ null, `paymentRef` khớp `/^SBX\d{10}$/`; tồn vẫn giảm 1; `GET sandbox` → "PAID"; PAY lần 2 → 400 "This payment link is no longer active."; `{action:"REFUND"}` → 400 "Invalid request" |
| TC-04 | api | Webhook đúng chữ ký + gọi lặp | đơn PAYOS mới | test tự ký `webhookBody` bằng `SANDBOX_CHECKSUM_KEY`, gửi 2 lần | lần 1 `outcome` "PAID", lần 2 "DUPLICATE"; `paidTime` sau lần 2 không đổi; `paymentRef` = `data.reference` |
| TC-05 | api | Webhook sai chữ ký (data-driven) | đơn PAYOS mới | 4 ca: thiếu `signature`; `signature` "abc"; ký đúng rồi sửa `data.amount`; ký bằng khoá khác | cả 4: 400 "Invalid signature."; đơn vẫn "PENDING_PAYMENT" |
| TC-06 | api | Webhook bỏ qua | — / đơn PAYOS mới | (a) ký đúng `orderCode` 123; (b) ký đúng `code` "01" | (a) 200 "NOT_FOUND"; (b) 200 "IGNORED", đơn vẫn chờ |
| TC-07 | api | Webhook sai số tiền | đơn PAYOS mới | ký đúng với `amount = total − 1000` | 200 "AMOUNT_MISMATCH"; đơn vẫn "PENDING_PAYMENT" |
| TC-08 | api | Sandbox CANCEL → payment-check huỷ | đơn PAYOS mới, tồn S = x | `POST sandbox {action:"CANCEL"}`; `payment-check/{id}` | `redirectUrl` có `cancel=true&status=CANCELLED`; đơn "CANCELLED", `cancelledBy` "CUSTOMER"; tồn S = x + 1; gọi `payment-check` lần nữa → không đổi, tồn vẫn x + 1 |
| TC-09 | api | payment-check: chờ / COD / người khác / không có | đơn PAYOS mới của A, đơn COD của A | A check đơn chờ; A check đơn COD; B check đơn của A; A check id 999999 | chờ → vẫn "PENDING_PAYMENT"; COD → trả nguyên đơn "PLACED"; B → 404 "Order not found."; 999999 → 404 "Order not found." |
| TC-10 | api | Quá hạn → job huỷ (SYSTEM) | đơn PAYOS mới, tồn x | `payment-expire`; `run-payment-expiry`; `get`; `POST sandbox PAY` | job `cancelled` ≥ 1; đơn "CANCELLED", `cancelledBy` "SYSTEM"; tồn x + 1; `GET sandbox` → "EXPIRED"; PAY → 400 "This payment link has expired." |
| TC-11 | api | Không webhook: check + job ghi nhận đã trả | `sandboxWebhook:false`; 2 đơn PAYOS mới P, Q | PAY P → `get` P → `payment-check` P; PAY Q → `payment-expire` Q → `run-payment-expiry` | P: sau PAY vẫn "PENDING_PAYMENT", sau check "PLACED"; Q: "PLACED" (job hỏi cổng thấy PAID, **không** huỷ), tồn của Q không cộng lại |
| TC-12 | api | Khách huỷ đơn chờ trả | đơn PAYOS mới, tồn x | `cancel/{id}` 2 lần; `GET sandbox` | lần 1 "CANCELLED" "CUSTOMER", tồn x + 1; lần 2 400 "This order has already been cancelled."; sandbox "CANCELLED" |
| TC-13 | api | Cổng sập → rollback | `sandboxDown:true`; tồn x; đếm `my-list` = n | `create` PAYOS | 502 "Couldn't connect to the payment service. Please try again or choose Cash on Delivery."; tồn vẫn x; `my-list` vẫn n |
| TC-14 | api | Validate phương thức + COD không đổi | — | `paymentMethod` "payos", "CARD", thiếu; PAYOS + `items: []`; COD hợp lệ | 3 ca đầu 400 "This payment method is not available."; `items: []` 400 "Your bag is empty."; COD → "PLACED", `paymentUrl` / `payosOrderCode` null |
| TC-15 | api | Quản trị với đơn chờ trả | đơn PAYOS mới của khách mới (email E) | admin `status-count?keyword=E`; `list?status=PENDING_PAYMENT&keyword=E`; `status/{id}` CONFIRMED rồi CANCELLED | khoá theo thứ tự ALL, PENDING_PAYMENT, PLACED…; `ALL` 1, `PENDING_PAYMENT` 1; list 1 dòng; 400 "Can't change this order from Awaiting Payment to Confirmed." và "… to Cancelled." |
| TC-16 | api | Dashboard bỏ đơn chưa trả (`@reset`) | reset | tạo 3 đơn PAYOS: P trả (sandbox), Q chờ, R quá hạn + job; `dashboard/summary?days=7` | `placedOrders` 1, `cancelledOrders` 0, `pendingOrders` 1 (chỉ P) |
| TC-17 | api | test-support + sandbox 404 (describe `serial`) | — | `payment-gateway {gateway:"STRIPE"}`; khach1 gọi `payment-gateway`; `payment-expire` mã "DH0000000000"; `payment-expire` đơn COD; `GET sandbox/999`; chuyển `PAYOS` → `GET sandbox/<oc của đơn có thật>` → chuyển lại `SANDBOX` | 400 "Invalid gateway."; 403; 404 "Order not found."; 400 "Invalid request"; 404 "Payment link not found." × 2; lần chuyển trả `previous` đúng |
| TC-18 | api | Nhiều webhook cùng lúc | đơn PAYOS mới | gửi song song 5 webhook đúng chữ ký | đúng 1 "PAID", 4 "DUPLICATE"; đơn "PLACED" |
| TC-19 | api | Webhook đua job hết hạn | đơn PAYOS mới (webhook sandbox tắt), tồn x; `payment-expire` | song song: webhook đúng chữ ký + `run-payment-expiry` | trạng thái cuối "PLACED" và tồn x, **hoặc** "CANCELLED" và tồn x + 1 (không có trạng thái lẫn); nếu "CANCELLED" thì webhook trả "LATE_PAYMENT" |
| TC-20 | unit | Chữ ký payOS | `PayosSignature` | `signData` với payload mẫu của tài liệu payOS + khoá mẫu; `verify` với `data` bị sửa 1 field | ra đúng chữ ký mẫu; `verify` false |
| TC-21 | unit | `payosOrderCodeOf` | `created` 2026-12-13 10:20:00 (+07, epoch 1797132000) | gọi với id 41 và id 42 | 17971320000041 và 17971320000042; cùng id 41 nhưng giây sau → 17971320010041; mọi giá trị < 2⁵³ |
| TC-22 | unit | `create` PAYOS | Clock cố định, mock cổng | `create` | gọi `createLink` với `amount` = total, `description` = code, `returnUrl` = `cancelUrl` = `<FE>/checkout/result/<code>`, `expiredAt` = now + 900 giây; trạng thái PENDING_PAYMENT; cổng ném lỗi → `AppException` 502 đúng message, không gọi `updatePayment` |
| TC-23 | unit | `handleWebhook` | mock repository / cổng | 6 ca §5.3 (sai chữ ký, code "01", không có đơn, sai tiền, đã huỷ, `markPaid` trả 1 / 0) | đúng 400 / "IGNORED" / "NOT_FOUND" / "AMOUNT_MISMATCH" / "LATE_PAYMENT" / "PAID" / "DUPLICATE"; chỉ ca "PAID" gọi `markPaid` thành công, không ca nào hoàn kho |
| TC-24 | unit | `expireOverdue` | 3 đơn quá hạn, cổng trả PAID / PENDING / ném lỗi | gọi hàm | đơn 1 `markPaid`; đơn 2 `cancelLink` + huỷ SYSTEM + `increase` kho; đơn 3 không đổi; kết quả `{checked:3, paid:1, cancelled:1}` |
| TC-25 | e2e | Trả thành công trên giao diện `@smoke` | khách mới đăng nhập, giỏ 1 đôi size S | `/checkout` → chọn "Bank Transfer (payOS)" → nút đọc "Continue to Payment" → điền giao hàng → bấm → trang sandbox → "Pay 2.959.000 ₫" (số theo sản phẩm) | sandbox hiện "Test payment — no real money is charged.", "Payment Sandbox", số tiền đúng; về `/checkout/result/<code>` (query đã bị xoá); `data-state` "paid", H1 "Thank you for your order", "Paid <tiền> via payOS."; icon túi không còn số; `/orders` thẻ đơn "Order Placed" |
| TC-26 | e2e | Huỷ ở sandbox, giỏ còn | như TC-25 | tới sandbox → "Cancel Payment" | `data-state` "cancelled", H1 "Payment cancelled", "Order <code> has been cancelled. Your bag is still saved."; "Return to Bag" → `/cart` có đúng dòng size S |
| TC-27 | e2e | Chờ trả → trang tự cập nhật | đơn PAYOS tạo trên giao diện, ở sandbox bấm Back của trình duyệt về `/checkout/result/<code>` (hoặc mở thẳng) | thấy trạng thái chờ; test gọi API sandbox PAY | trước: H1 "Waiting for your payment", "Complete your payment by HH:mm or this order will be cancelled automatically.", "Continue Payment" trỏ tới `paymentUrl`; trong ≤ 10 giây (không F5) đổi sang "Thank you for your order" |
| TC-28 | e2e | Hết hạn → trang tự cập nhật | trang kết quả đang chờ | test gọi `payment-expire` + `run-payment-expiry` | trong ≤ 10 giây H1 "Payment time expired", câu "…wasn't completed within 15 minutes. Your bag is still saved." |
| TC-29 | e2e | Cổng sập ở `/checkout` | `sandboxDown:true` | chọn payOS → bấm "Continue to Payment" | ở lại `/checkout`, hiện "Couldn't connect to the payment service. Please try again or choose Cash on Delivery."; giỏ giữ nguyên; chọn lại "Cash on Delivery" → "Place Order" đặt được |
| TC-30 | e2e | `/orders/$code` của đơn chờ trả | đơn PAYOS mới (API) của khách đang đăng nhập | mở `/orders/<code>` → "Cancel Order" → xác nhận | trạng thái "Awaiting Payment"; hộp "Complete your payment by HH:mm to place this order."; "Continue Payment"; không có tiến trình; sau huỷ: toast "Order cancelled", trạng thái "Cancelled" |
| TC-31 | e2e | Chi tiết đơn đã trả | đơn PAYOS đã PAY | mở `/orders/<code>` | "Payment Method" "Bank Transfer (payOS)", "Paid on <MMM d, yyyy>"; tiến trình ở bước "Order Placed" |
| TC-32 | e2e | Quản trị thấy đơn chờ trả | đơn PAYOS mới của khách email E | admin `/admin/orders` → tìm E → tab "Awaiting Payment (1)" → mở đơn | badge "Awaiting Payment"; menu dòng chỉ "View Details"; chi tiết: "Payment: Bank Transfer (payOS)", "Waiting for the customer to pay online.", không có nút Confirm / Cancel |
| TC-33 | e2e | Trang sandbox: link không dùng được | đơn PAYOS đã PAY; mã 999 | mở `/payment/sandbox/<oc đã trả>`; mở `/payment/sandbox/999` | "This payment link is no longer active." + "Back to store", không có nút Pay; "Payment link not found." |
| TC-34 | e2e | A11y `@a11y` | `chromium` + `mobile-chrome` | quét axe: `/checkout` đã chọn payOS; trang sandbox; kết quả `pending` và `cancelled` | 0 vi phạm WCAG 2.1 AA mới |
| TC-35 | e2e | Visual `@visual` | mock `get` / `sandbox` cố định | chụp kết quả `pending`, trang sandbox (`chromium` + `mobile-chrome`) | ảnh chuẩn mới; chạy lại lệch 0 pixel |

Ánh xạ: §5.1 → TC-01, 13, 14, 22, 25; §5.2 → TC-08, 09, 11; §5.3 → TC-04 → 07, 18, 19, 23; §5.4 → TC-02, 03, 08, 10, 33; §5.5 → TC-12, 15, 16, 30, 32; §5.6 → TC-10, 11, 13, 17; job → TC-10, 11, 19, 24.

## 10. Tiêu chí hoàn thành

- [x] Mọi TC ở §9 pass; `pnpm test:api` 3 pha, smoke `api` + `chromium` + `mobile-chrome` (firefox / webkit do người dùng chạy), `@a11y` + `@visual` xanh
- [x] Spec cũ sửa theo §7.1 mục 6 xanh; ảnh chuẩn thay đổi đã xem bằng mắt
- [x] `mvn test`, `pnpm build`, `pnpm lint` xanh
- [ ] **Kiểm tay với payOS thật** (người dùng, `PAYOS_GATEWAY=PAYOS`): admin hạ giá một đôi xuống 2.000 ₫ (payOS nhận tối thiểu 2.000 ₫ — §11 câu 2), đặt bằng "Bank Transfer (payOS)", quét QR trả, quay về thấy "Thank you for your order" (qua `payment-check`, không cần webhook); một lần bấm huỷ trên trang payOS → "Payment cancelled". Ảnh chụp cho tài liệu
- [x] Có `docs/chuc-nang/thanh-toan-payos.md`

## 11. Rủi ro / câu hỏi mở

1. **Cổng mặc định khi chạy local.** Đề xuất: `PAYOS_GATEWAY` mặc định `PAYOS` (bạn đã điền khoá thật), automation tự chuyển sang `SANDBOX` ở `global-setup` rồi trả lại ở `global-teardown`. Nếu bạn đang thử payOS thật đúng lúc chạy test thì đơn đó dùng sandbox. Nếu test bị dừng giữa chừng, cổng kẹt ở `SANDBOX` cho tới khi restart backend. Phương án khác: mặc định `SANDBOX`, chỉ bật `PAYOS` khi muốn thử tay.
2. **Tiền thật khi thử tay.** Mỗi đơn payOS thật chuyển đúng `total` (giày 2–5 triệu). Đề xuất: lúc thử thì hạ giá một đôi xuống 2.000 ₫ ở `/admin/products` và chọn đơn ≥ 5.000.000 ₫ để miễn phí giao, hoặc chấp nhận phí 30.000 ₫. Hoặc bạn chỉ thử đến bước quét QR rồi huỷ.
3. **Webhook thật ở local.** payOS chỉ gửi webhook tới URL công khai (my.payos.vn → Kênh thanh toán → Webhook). Plan không phụ thuộc webhook ở local nhờ `payment-check` + job. Muốn thử thì chạy `cloudflared tunnel --url http://localhost:9500` rồi lưu `https://<tunnel>/api/shop-order/public/payos-webhook` (payOS gửi thử `orderCode` 123 → trả 200 `NOT_FOUND`, hợp lệ). Có làm hướng dẫn này trong tài liệu không?
4. **`description` = mã đơn 12 ký tự.** Tài liệu payOS: tối đa 25 ký tự, nhưng tài khoản ngân hàng **không** liên kết qua payOS chỉ được 9 ký tự. Nếu tài khoản của bạn bị giới hạn 9 thì dùng `id` dạng `DH` + 7 số cuối. Bạn kiểm giúp loại tài khoản trên my.payos.vn.
5. **Trả tiền sau khi đơn đã bị huỷ** (E4, cực hiếm vì job hỏi cổng trước khi huỷ và link hết hạn cùng lúc): chỉ ghi log + `outcome` "LATE_PAYMENT", hoàn tiền làm tay. Có cần hiện cảnh báo cho quản trị không? Đề xuất: không, ngoài phạm vi.
6. **Gọi payOS trong transaction đang giữ khoá kho** (tối đa ~15 giây theo timeout của `PayosClient`): đơn giản, rollback tự nhiên khi cổng lỗi. Đổi lại, hai khách mua cùng size có thể phải chờ nhau vài giây. Chấp nhận cho đồ án?
7. **Giỏ hàng khi chọn payOS:** giữ giỏ tới khi thấy "paid", huỷ / hết hạn thì giỏ còn nguyên (§6.2). Khác COD (xoá ngay khi đặt). Đồng ý?
8. **Link sandbox lưu trong bộ nhớ**: restart backend mất link → trang sandbox "Payment link not found.", đơn vẫn bị job huỷ khi tới hạn (job coi cổng không biết link = chưa trả). Chấp nhận?
9. **Admin không huỷ được đơn chờ trả** (job tự huỷ sau 15 phút). Đồng ý, hay cho admin huỷ?

## 12. Nhật ký thực hiện (do /cook và /doc-chuc-nang ghi — nối các phiên A/B/C)

| Thời điểm | Sự kiện |
|---|---|
| 2026-12-13 | Lập plan (draft). Client payOS có sẵn ở `business.payment.payos` (createLink / getStatus / cancelLink / chữ ký); `mock-pay` cũ đã gỡ ở `go-lut` nên thêm cổng sandbox. Migration tiếp theo V6 |
| 2026-12-13 | /cook phiên A bắt đầu: status → in-progress. Preflight: Docker nike-mysql / nike-minio healthy, backend :9500 = 200. File bẩn có sẵn (không thuộc lát): jOOQ generated (`backend/entity/src/main/generated/**`, chỉ khác CRLF), `automation/data/order-admin.js` (ADMIN_ORDER_COUNT/ROWS của visual TC-44), ảnh visual `admin-roles/cart*.png`, `admin-orders.png`, `admin-products.png` (chưa track), `automation/tests/visual/kiem-thu-giao-dien.spec.js`, `frontend/src/routeTree.gen.ts`, `plan/README.md`, `plan/kiem-thu-giao-dien.md` |
| 2026-12-13 | Spec nghiệm thu viết xong (chưa có backend nên chưa chạy): `api/PaymentApi.js`, `OrderApi.paymentCheck`, `TestSupportApi.setPaymentGateway(Ok)/expirePayment(Ok)/runPaymentExpiry(Ok)`, `utils/payos.js` (`signPayosData`, `webhookBody`), `data/payos.js`, page object `PaymentSandboxPage` (mới) + bổ sung `CheckoutPage` / `OrderResultPage` / `OrderDetailPage` / `AdminOrderDetailPage`, fixture `paymentSandboxPage`; `tests/api/thanh-toan-payos.api.spec.js` (15 test `@stock` + 4 test `@reset`), `tests/checkout/thanh-toan-payos.spec.js` (TC-25 → TC-33, `@stock`). Size chọn (§7.1 mục 2): API = Nike Precision 8 Low (sp 19) 1902–1905, 1907–1912 (1906 thuộc dat-hang), UI = Ja 4 (sp 20) 2004–2007 theo làn — không spec `@stock` nào dùng các size này hay kiểm tổng tồn của 2 sản phẩm (sp 22 / 23 / 26 / 27 tuy chưa ai dùng theo ID nhưng quan-ly-giay kiểm tổng tồn / đổi giá). Sửa spec cũ: `order-invalid.json` ca `"PAYOS"` → `"CARD"`; `quan-ly-don-hang.api` TC-02 status-count 7 khoá. **Lệch plan (tổ chức test, không đổi §5/§6):** (1) TC-11, TC-13, TC-17 chuyển từ describe `serial` của pha stock sang describe `@reset` (một worker) vì `sandboxWebhook:false` / `sandboxDown:true` / cổng `PAYOS` là cờ toàn cục — bật trong pha stock (nhiều worker + 4 trình duyệt) làm test payOS khác đỏ ngẫu nhiên; (2) TC-29 giả lập 502 bằng `page.route` thay cho `sandboxDown` (cùng lý do; phần backend E3 đã có ở TC-13); (3) global-setup giữ `previous` trong closure và trả hàm teardown (Playwright hỗ trợ) thay cho file `test-results/.payment-gateway` + `global-teardown.js` (outputDir bị dọn đầu lần chạy). TC-34 (a11y), TC-35 (visual) và sửa ảnh chuẩn visual TC-44 / TC-09 làm ở phiên B cùng giao diện. Ràng buộc cài đặt rút ra từ test: sandbox `cancelLink` trên link đã quá hạn giữ `EXPIRED` (TC-10: job huỷ link rồi `GET sandbox` vẫn "EXPIRED", PAY → "has expired"); webhook `markPaid` đổi 0 dòng mà đơn đã `CANCELLED` → `LATE_PAYMENT` (TC-19) |
| 2026-12-13 | Backend xong (module `business`): V6 `V6__shop_order_payos.sql` (5 cột + `uk_shop_order_payos_code` + `idx_shop_order_pay_expiry`, Flyway đã áp, jOOQ sinh lại); `ShopOrder` (hằng PENDING_PAYMENT / PAYOS / SYSTEM, CANCELLABLE, TRANSITIONS, LABELS "Awaiting Payment", 5 field); `business.payment`: `PaymentGateway`, `PayosGateway`, `SandboxGateway` (link trong bộ nhớ, cờ down / webhook), `PaymentGateways` (AtomicReference, `payos.gateway`), `PaymentSandboxService`, `PaymentExpiryJob` (`@Scheduled` 60 s), record `PaymentGatewayState` / `PaymentWebhookResult` / `PaymentExpiryResult` / `SandboxLinkView` / `SandboxAction`, controller `PayosWebhookController` + `PaymentSandboxController` (công khai, khớp mẫu `/…/public/…` của JwtAuthenticationFilter); `ShopOrderService`: create PAYOS (gọi cổng trong transaction, lỗi → 502), `paymentCheck`, `handleWebhook`, `expireOverdue` (mỗi đơn huỷ trong `TransactionTemplate` riêng), `cancel` gọi `cancelLink` khi PAYOS chưa trả, `statusCount` 7 khoá, `payosOrderCodeOf`, `expirePayment`; `ShopOrderRepository`: `getByPayosOrderCode`, `updatePayment`, `markPaid` (UPDATE có điều kiện), `listOverdue`, `expirePayment`, dashboard `countPlacedBetween` bỏ đơn PAYOS `paid_time IS NULL`; `TestSupportController`: `payment-gateway`, `payment-expire`, `run-payment-expiry`, `reset` xoá link sandbox; `SystemProperties.frontendUrl`; `PayosProperties.gateway` / `sandboxChecksumKey`; `application.yml` + `.env.example` thêm `PAYOS_GATEWAY`, `PAYOS_SANDBOX_CHECKSUM_KEY`. Unit test: `ShopOrderPaymentTest` (TC-21 → TC-24), `PayosSignatureTest` thêm TC-20 (vector tính độc lập bằng `node:crypto` trên payload mẫu payOS); `ShopOrderServiceTest` cập nhật theo plan (constructor mới; tcU1 phương thức lạ "PAYOS" → "CARD"; tc19 CANCELLABLE có PENDING_PAYMENT; tc22 status-count 7 khoá) |
| 2026-12-13 | Tự review backend theo checklist `backend/AGENTS.md`: sửa `updatePayment` / `markPaid` từ jOOQ viết tay sang `updateByCondition`; 2 controller công khai đổi sang `extends BaseController`. Endpoint test-support gọi `checkPermission` đầu tiên; không DTO ngoài các record kết quả plan §7.2 mục 3 cho phép; không resource mới (đúng §2). **Môi trường:** `backend/.env` có `FRONTEND_URL=http://localhost:4200` (giá trị cũ từ LUT, trước giờ chưa dùng) → link sandbox / returnUrl sai cổng → sửa đúng dòng đó thành `http://localhost:4500` (cổng Vite). Spec cũ thêm phải sửa (§7.1 mục 6 bỏ sót): `data/orders.js` `expectedOrder` thêm 5 field payOS = null cho đơn COD (dat-hang.api TC-01/TC-02 so khớp toàn bộ khoá) |
| 2026-12-13 | Nghiệm thu phiên A: `mvn -q -Djooq.codegen.skip=true -pl business,app -am test` xanh; restart OK (Flyway v6); spec lát: 15/15 `@stock` + 4/4 `@reset` xanh; `pnpm test:api` 3 pha: thường 151/151, stock 83/83, reset 14/14; teardown trả cổng về `PAYOS` (đã kiểm `previous`); `pnpm lint` 0 lỗi (31 cảnh báo cũ, file của lát sạch). Còn cho phiên B: §8 frontend, TC-25 → TC-33 (spec đã viết), TC-34 a11y + TC-35 visual (viết cùng giao diện), cập nhật visual TC-44 (`ADMIN_ORDER_COUNT` thêm `PENDING_PAYMENT`) + TC-09 `checkout*.png`, `STATUS_TABS` của quan-ly-don-hang UI thêm "Awaiting Payment". **phiên A xong** |
| 2026-12-13 | /cook phiên B: frontend xong. `lib/types/shop-order.ts` (`PAYOS`, `PENDING_PAYMENT`, `SYSTEM`, 5 field, status-count 7 khoá), `lib/types/payment-sandbox.ts` (mới); `lib/shop/order-status.ts` (nhãn / màu `PENDING_PAYMENT`, `canCancel`, `formatTime`, `resultState`); `lib/axios/shop-order.ts` `checkShopOrderPayment` + `lib/axios/payment-sandbox.ts` (mới); options `createPaymentCheckQueryOptions` (query `refetchInterval` 5 000, ghi đè cache `get`, `enabled` chỉ khi chờ — §8 mục 3 ghi "mutation + query", chỉ cần query) + `options/payment-sandbox.ts` (mới); `checkout-form.ts` `toCreateRequest(…, paymentMethod)`; checkout `payment-method.tsx` (2 lựa chọn, testid `checkout-payment-cod` / `-payos` trên khung), `checkout-page.tsx` (nhánh PAYOS `window.location.assign`, không `removeMany`), `checkout-summary.tsx` ("Continue to Payment" / "Redirecting…"); `order-result-page.tsx` (4 `data-state`, xoá giỏ khi `paid` + `status=PAID` rồi `navigate({ search: {}, replace })`), route `checkout.result.$code.tsx` `validateSearch` 5 khoá payOS; `order-detail-page.tsx` (`order-awaiting-note`, "Continue Payment", dòng "Payment wasn't completed in time."), `order-totals.tsx` (`PAYOS`, `order-paid-date`); route gốc `payment.sandbox.$orderCode.tsx` + `components/payment/sandbox-page.tsx` (bọc `ShopShell`); quản trị: `admin-order-search.ts` (enum thêm `PENDING_PAYMENT`), tab "Awaiting Payment", badge, `order-actions.tsx` (`admin-order-awaiting` thay nút), `order-detail.tsx` (khối `admin-order-payment`: "Payment: …", "payOS order code: …", "Paid at …", "Reference: …" — đơn COD nay hiện "Payment: Cash on Delivery" thay hàng 2 cột), `order-timeline.tsx` (mốc "Paid"). Không thêm component shadcn. `pnpm api:types` khớp type tay. **Lệch / bổ sung ngoài §6 (chuỗi mới, ghi lại để duyệt):** (1) timeline quản trị đơn `SYSTEM` huỷ: "Cancelled: payment expired" (trước đó sẽ hiện sai "Cancelled by customer"); (2) sandbox lỗi mạng khi bấm Pay / Cancel: "Couldn't process this payment. Please try again." (400 vẫn hiện message backend như §6.4); (3) badge "Awaiting Payment" chữ `#A33A00` (tối `#FF8A4C`) trên nền `#FA5400` 15% thay chữ `#FA5400` — `#FA5400` trên nền đó chỉ ~2,9:1, không đạt WCAG AA |
| 2026-12-13 | Spec: sửa `continueToPayment` của `tests/checkout/thanh-toan-payos.spec.js` — **spec sai (không phải code)**: đọc body `create` bằng `waitForResponse` sau khi trình duyệt đã `window.location.assign` sang sandbox (đúng §3 bước 3) → Playwright báo "Response body is not available…"; nay chuyển tiếp qua `page.route` + `route.fetch()` để đọc body, mọi kiểm tra giữ nguyên. Thêm TC-34 (`tests/a11y/kiem-thu-giao-dien.spec.js`, describe `@a11y @stock`, 4 lần quét: `checkout-payos`, `order-result-pending`, `payment-sandbox`, `order-result-cancelled`; đơn khach1 size Ja 4 theo làn, cuối test huỷ ở sandbox) và TC-35 (`tests/visual/kiem-thu-giao-dien.spec.js`, mock `get` / `payment-check` / `sandbox` bằng `VISUAL_PAYOS_ORDER` / `VISUAL_SANDBOX_LINK` ở `data/payos.js`). `data/order-admin.js`: `STATUS_TABS` + `ADMIN_ORDER_COUNT` (ALL 13, PENDING_PAYMENT 1) + 5 field payOS null trong `ADMIN_ORDER_ROWS`. Ảnh chuẩn (đã xem bằng mắt): mới `order-result-pending.png`, `payment-sandbox.png` (chromium + mobile-chrome); chụp lại `admin-orders.png` (chromium), `checkout.png` + `checkout-errors.png` (mobile-chrome; chromium không đổi vì khối Payment nằm dưới khung nhìn) |
| 2026-12-13 | Nghiệm thu phiên B: `pnpm build` xanh, `pnpm lint` 0 lỗi (1 cảnh báo cũ `data-table-advanced.tsx`); automation lint 0 lỗi (file của lát sạch). Spec lát `thanh-toan-payos.spec.js` 9/9 (chromium, headless); nhóm `tests/checkout/` + `don-cua-toi` + `quan-ly-don-hang` UI: thường 6/6, stock 35/35 (2 skip mobile-only có sẵn); TC-34 a11y 2/2 (chromium + mobile-chrome, 0 vi phạm); visual toàn bộ: thường 36/36 (2 skip), stock 6/6, 0 pixel lệch sau khi cập nhật; smoke `api + chromium + mobile-chrome`: thường 62/62, stock 30/30, reset 1/1. Chạy có giao diện (`--headed`, slowMo 400): 9/9, 10 ảnh ở `docs/chuc-nang/img/thanh-toan-payos/` (01 → 10). **Ghi chú môi trường:** 2 trong 4 lần chạy cả nhóm stock (4 worker) có 1 test đỏ ở bước chờ trang sandbox (TC-25 / TC-26): trace cho thấy Vite dev server (pid 5656, đang chạy sẵn từ trước) không trả module `src/lib/axios/account.ts` trong > 10 giây sau lần tải lại trang đầy đủ; chạy riêng 8/8 và các lần chạy nhóm sau xanh. Không phải lỗi trang; nếu lặp lại khi chạy định kỳ thì khởi động lại `pnpm dev` hoặc dùng `E2E_FRONTEND=preview`. Còn ở §10: smoke đủ 5 project (người dùng chạy), kiểm tay với payOS thật, tài liệu (phiên C). **phiên B xong** |
| 2026-12-13 | /doc-chuc-nang: viết `docs/chuc-nang/thanh-toan-payos.md` (10 ảnh), 35/35 TC pass (JUnit 87 test), status → done. Còn mở: kiểm tay với payOS thật (người dùng, §10) và smoke firefox / webkit. **phiên C xong** |
