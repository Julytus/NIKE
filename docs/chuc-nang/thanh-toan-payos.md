# Thanh toán payOS: chuyển khoản VietQR, trang thanh toán giả lập cho test, webhook kiểm chữ ký, tự huỷ đơn quá 15 phút

> Lát 2.3a · plan: [plan/thanh-toan-payos.md](../../plan/thanh-toan-payos.md) · module: `entity`, `business.payment`, `business.shoporder`, `business.testsupport`; `frontend/` (checkout, đơn của tôi, quản trị đơn, trang sandbox), `automation/`

## 1. Mục tiêu

Khách đã đăng nhập chọn **"Bank Transfer (payOS)"** ở `/checkout`, được chuyển sang trang thanh toán (quét VietQR bằng app ngân hàng), trả xong thì quay về `/checkout/result/$code` và thấy đơn đã thanh toán. Huỷ hoặc quá 15 phút không trả thì đơn tự huỷ, kho được trả lại và giỏ hàng vẫn còn nguyên. Để automation test chạy được toàn bộ luồng mà không mất tiền thật, hệ thống có thêm một **cổng sandbox**: trang thanh toán giả lập do chính backend cung cấp, tự ký webhook bằng khoá riêng. Cổng đang dùng (`PAYOS` thật hay `SANDBOX`) đổi được lúc chạy qua `test-support`.

| Có làm | Không làm (để lát sau) |
|---|---|
| Migration `V6__shop_order_payos.sql`: 5 cột mới ở `shop_order`, trạng thái `PENDING_PAYMENT`, `cancelled_by = SYSTEM` | Hoàn tiền (refund) qua payOS, trả một phần, đổi phương thức sau khi đặt |
| `create` nhận `paymentMethod = "PAYOS"`: giữ kho, tạo link 15 phút; cổng lỗi thì rollback, trả 502 | Cho quản trị huỷ / đổi trạng thái đơn đang chờ trả (job tự huỷ sau 15 phút) |
| `POST /shop-order/payment-check/{id}`: hỏi cổng, chạy được ở local không cần webhook | Cảnh báo cho quản trị khi khách trả sau khi đơn đã bị huỷ (chỉ ghi log) |
| Webhook công khai kiểm chữ ký HMAC-SHA256, chống xử lý lặp và xử lý đồng thời | Lưu link sandbox xuống DB (link nằm trong bộ nhớ, restart backend là mất) |
| Job mỗi 60 giây huỷ đơn quá hạn + hoàn kho (hỏi cổng trước, đã trả thì ghi nhận chứ không huỷ) | Hướng dẫn mở URL webhook công khai (cloudflared) cho môi trường local |
| Cổng `SANDBOX` + trang `/payment/sandbox/$orderCode`; 3 endpoint `test-support` đổi cổng, ép quá hạn, chạy job | |
| Giao diện: lựa chọn thanh toán ở `/checkout`, 4 trạng thái trang kết quả, "Awaiting Payment" ở `/orders` và quản trị | |

## 2. Tác nhân và phân quyền

| Tác nhân | Quyền | Ghi chú |
|---|---|---|
| Khách đã đăng nhập | token hợp lệ | `payment-check/{id}` chỉ cho đơn của mình, đơn người khác trả 404 "Order not found." như `cancel` |
| payOS (máy chủ) | công khai `/shop-order/public/payos-webhook` | Tin cậy bằng chữ ký HMAC-SHA256 trên `data`, không bằng token |
| Người mở link sandbox | công khai `/payment/public/sandbox/**` | Như trang thanh toán payOS thật: ai có link đều mở được. Chỉ hoạt động khi cổng là `SANDBOX`, ngược lại 404 |
| Quản trị | `SHOP_ORDER` VIEW / UPDATE (có sẵn) | Thấy đơn "Awaiting Payment" nhưng không đổi được trạng thái của nó. Lát này không thêm resource mới |
| Automation (operator) | `/test-support/` (chỉ profile `local` / `test`) | Như các endpoint `test-support` có sẵn; khách thường nhận 403 |

## 3. Luồng hoạt động

Vòng đời đơn payOS: `PENDING_PAYMENT` → (đã trả) `PLACED` → `CONFIRMED` → `SHIPPING` → `DELIVERED`; hoặc `PENDING_PAYMENT` → `CANCELLED` (khách huỷ: `CUSTOMER`; quá hạn: `SYSTEM`). Đơn COD không đổi.

**Hai cổng thanh toán** (cấu hình `payos.gateway`, đổi lúc chạy bằng `test-support/payment-gateway`):

| Cổng | Tạo link | Hỏi trạng thái link | Webhook |
|---|---|---|---|
| `PAYOS` | `PayosClient.createLink` → `checkoutUrl` của payOS | `PayosClient.getStatus` | payOS gọi `/shop-order/public/payos-webhook`; local thường không có URL công khai nên dựa vào `payment-check` và job |
| `SANDBOX` | lưu link trong bộ nhớ, `checkoutUrl` = `<frontend-url>/payment/sandbox/<payosOrderCode>` | đọc từ bộ nhớ (`PENDING` / `PAID` / `CANCELLED` / `EXPIRED`) | bấm "Pay" thì sandbox tự ký payload bằng `payos.sandbox-checksum-key` rồi gọi đúng hàm xử lý webhook (tắt được để giả lập môi trường không có webhook) |

**Luồng chính (trả thành công)**
1. Khách ở `/checkout` chọn "Bank Transfer (payOS)"; nút gửi đổi thành "Continue to Payment", bấm.
2. Backend, trong một transaction: kiểm giỏ → trừ kho có điều kiện → ghi đơn `PENDING_PAYMENT` với `code`, `payos_order_code`, `payment_expires_at = now + 15 phút` → gọi cổng tạo link → lưu `payment_url` → trả đơn kèm `paymentUrl`.
3. Frontend không xoá giỏ, chuyển trang tới `paymentUrl`.
4. Khách quét QR / bấm "Pay"; cổng chuyển về `returnUrl` = `/checkout/result/<code>?code=00&id=…&cancel=false&status=PAID&orderCode=…`.
5. Webhook (nếu có) đổi đơn `PENDING_PAYMENT → PLACED`, ghi `paid_time` và `payment_ref`.
6. Trang kết quả tải đơn; còn `PENDING_PAYMENT` thì gọi `payment-check` (backend hỏi cổng, thấy `PAID` thì đổi như bước 5). Thấy `PLACED` kèm `status=PAID` trên URL thì bỏ các dòng của đơn khỏi giỏ, xoá query khỏi URL và hiện "Thank you for your order".

**Luồng thay thế**
- A1 (huỷ ở trang thanh toán): về `cancelUrl` (`?cancel=true&status=CANCELLED`), trang kết quả gọi `payment-check`, cổng báo `CANCELLED` thì huỷ đơn (`CUSTOMER`) và hoàn kho. Trang hiện "Payment cancelled", giỏ còn, nút "Return to Bag".
- A2 (quay lại khi chưa trả, ví dụ nút Back): trang hiện "Waiting for your payment" với "Continue Payment" và "Cancel Order"; tự gọi `payment-check` mỗi 5 giây cho tới khi hết `PENDING_PAYMENT`.
- A3 (khách tự huỷ đơn chờ trả ở `/orders/$code` hoặc trang kết quả): `POST /shop-order/cancel/{id}` nay nhận cả `PENDING_PAYMENT`; huỷ + hoàn kho + huỷ link ở cổng (lỗi cổng được bỏ qua).
- A4 (quá 15 phút): job hỏi cổng; `PAID` thì ghi nhận, còn lại huỷ link, huỷ đơn (`SYSTEM`) và hoàn kho. Cổng lỗi thì bỏ qua đơn đó, lượt sau thử lại. Trang kết quả đang mở tự đổi sang "Payment time expired".
- A5 (webhook gọi lặp, nhiều webhook cùng lúc, webhook đua với job): mọi đổi trạng thái dùng `UPDATE … WHERE status = 'PENDING_PAYMENT'`; bên thua đổi 0 dòng nên trả `DUPLICATE` (webhook) hoặc không làm gì (job / check). Chỉ đúng một lần ghi `paid_time` hoặc một lần hoàn kho.

**Ngoại lệ**
- E1: webhook thiếu / sai chữ ký, hoặc `data` bị sửa → 400 "Invalid signature.", đơn không đổi.
- E2: chữ ký đúng nhưng `orderCode` không có (payOS gửi `orderCode: 123` khi lưu URL webhook) → 200 `NOT_FOUND`; `code` ≠ "00" → `IGNORED`; số tiền khác `total` → `AMOUNT_MISMATCH` (đơn giữ nguyên, ghi log lỗi).
- E3: cổng lỗi khi tạo link → rollback cả kho lẫn đơn → 502 "Couldn't connect to the payment service. Please try again or choose Cash on Delivery."; giỏ giữ nguyên.
- E4: webhook `PAID` tới khi đơn đã `CANCELLED` (trả đúng giây cuối, job đã huỷ) → 200 `LATE_PAYMENT`, đơn giữ nguyên, ghi log để cửa hàng hoàn tiền tay.
- E5: quản trị đổi trạng thái đơn chờ trả → 400 "Can't change this order from Awaiting Payment to <đích>."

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
  BE->>DB: UPDATE … SET PLACED WHERE status = PENDING_PAYMENT
  G-->>FE: redirect /checkout/result/{code}?status=PAID
  FE->>BE: GET /shop-order/get (+ payment-check nếu còn chờ)
  BE->>G: getStatus (chỉ khi còn PENDING_PAYMENT)
  BE-->>FE: PLACED
  FE-->>K: Thank you for your order, bỏ dòng khỏi giỏ
  Note over BE: Job 60 giây: PENDING_PAYMENT quá hạn → getStatus → PAID: ghi nhận / khác: huỷ + hoàn kho (SYSTEM)
```

## 4. Cơ sở dữ liệu

Migration [`V6__shop_order_payos.sql`](../../backend/app/src/main/resources/db/migration/V6__shop_order_payos.sql), viết chạy lại không lỗi (kiểm `information_schema` rồi `PREPARE`, cùng khuôn V3 / V4). Không thêm bảng hay resource.

| Bảng | Cột | Kiểu | Ghi chú |
|---|---|---|---|
| `shop_order` | `payos_order_code` | BIGINT NULL | UNIQUE `uk_shop_order_payos_code`. = `epochSecond(created) × 10000 + id % 10000` (≈ 1,8·10¹³, nhỏ hơn 2⁵³, không trùng kể cả sau `test-support/reset` vì payOS từ chối `orderCode` đã dùng) |
| | `payment_url` | VARCHAR(500) NULL | `checkoutUrl` của cổng |
| | `payment_expires_at` | DATETIME NULL | `created_time + 15 phút`; job và `payment-check` dùng |
| | `paid_time` | DATETIME NULL | lúc ghi nhận đã trả |
| | `payment_ref` | VARCHAR(100) NULL | mã giao dịch từ payOS, hoặc `SBX` + 10 số ở sandbox |
| | `status`, `payment_method`, `cancelled_by` | có sẵn | thêm giá trị `PENDING_PAYMENT`, `PAYOS`, `SYSTEM` |

Index `idx_shop_order_pay_expiry (status, payment_expires_at)` phục vụ job. Đơn COD để NULL cả 5 cột mới. Jooq được sinh lại sau migration.

## 5. API

Prefix `/api`, response bọc `{ code, message, result }`. Gói mới `business.payment` (cổng, job, hai controller công khai [`PayosWebhookController`](../../backend/business/src/main/java/vn/aeoc/business/payment/controller/PayosWebhookController.java) và [`PaymentSandboxController`](../../backend/business/src/main/java/vn/aeoc/business/payment/controller/PaymentSandboxController.java)); phần đơn hàng nằm ở [`ShopOrderService`](../../backend/business/src/main/java/vn/aeoc/business/shoporder/service/ShopOrderService.java).

| Method | Path | Quyền | Mô tả |
|---|---|---|---|
| POST | `/shop-order/create` (sửa) | token | `paymentMethod` nhận `COD` hoặc `PAYOS`; PAYOS trả `PENDING_PAYMENT` kèm `payosOrderCode`, `paymentUrl`, `paymentExpiresAt` |
| POST | `/shop-order/payment-check/{id}` | token, chỉ đơn của mình | Đơn không còn chờ thì trả nguyên đơn; còn chờ thì hỏi cổng và cập nhật (bảng bên dưới) |
| POST | `/shop-order/public/payos-webhook` | công khai (chữ ký) | Xử lý theo thứ tự: chữ ký → `code` → có đơn → số tiền → đã huỷ → UPDATE có điều kiện |
| GET | `/payment/public/sandbox/{orderCode}` | công khai, chỉ cổng `SANDBOX` | `amount`, `description` (= mã đơn), `status`, `expiredAt`, `returnUrl`, `cancelUrl` |
| POST | `/payment/public/sandbox/{orderCode}` | như trên | Body `{ "action": "PAY" \| "CANCEL" }`, trả `{ redirectUrl }` |
| POST | `/shop-order/cancel/{id}` (sửa) | token | Huỷ được cả đơn `PENDING_PAYMENT`, kèm huỷ link ở cổng |
| GET | `/shop-order/status-count` (sửa) | `SHOP_ORDER` VIEW | Thêm khoá `PENDING_PAYMENT` ngay sau `ALL` (7 khoá); `list?status=PENDING_PAYMENT` lọc được |
| POST | `/shop-order/status/{id}` (sửa) | `SHOP_ORDER` UPDATE | `PENDING_PAYMENT` không có bước chuyển nào; nhãn "Awaiting Payment" |
| GET | `/dashboard/summary` (sửa) | `DASHBOARD` VIEW | `placedOrders`, `cancelledOrders`, `pendingOrders` bỏ đơn PAYOS chưa từng trả |
| POST | `/test-support/payment-gateway` | operator, `local` / `test` | Đổi cổng (`sandboxDown`, `sandboxWebhook` tuỳ chọn), trả `previous` |
| POST | `/test-support/payment-expire` | như trên | Lùi `payment_expires_at` của đơn PAYOS về 1 phút trước |
| POST | `/test-support/run-payment-expiry` | như trên | Chạy job ngay, trả `{ checked, paid, cancelled }` |

`payment-check` xử lý theo kết quả cổng trả:

| Cổng trả | Việc làm |
|---|---|
| `PAID` và `amount = total` | `PENDING_PAYMENT → PLACED`, ghi `paid_time`, `payment_ref` |
| `PAID` nhưng sai số tiền | giữ nguyên, ghi log lỗi |
| `CANCELLED` | huỷ (`CUSTOMER`), hoàn kho |
| `EXPIRED`, hoặc đã quá `payment_expires_at` | huỷ link, huỷ (`SYSTEM`), hoàn kho |
| `PENDING` / `PROCESSING`, hoặc cổng lỗi | giữ nguyên (trang kết quả hỏi lại sau 5 giây) |

Kết quả webhook (`result.outcome`): `PAID`, `DUPLICATE`, `IGNORED`, `NOT_FOUND`, `AMOUNT_MISMATCH`, `LATE_PAYMENT`.

| Tình huống | HTTP | Message |
|---|---|---|
| `paymentMethod` không phải `COD` / `PAYOS` | 400 | This payment method is not available. |
| Cổng lỗi khi tạo link | 502 | Couldn't connect to the payment service. Please try again or choose Cash on Delivery. |
| `payment-check` đơn không có / của người khác | 404 | Order not found. |
| Webhook thiếu / sai chữ ký | 400 | Invalid signature. |
| Sandbox: không có link, hoặc cổng không phải `SANDBOX` | 404 | Payment link not found. |
| Sandbox: link không còn chờ | 400 | This payment link is no longer active. |
| Sandbox: link quá hạn | 400 | This payment link has expired. |
| Sandbox: `action` khác `PAY` / `CANCEL` | 400 | Invalid request |
| Quản trị đổi trạng thái đơn chờ trả | 400 | Can't change this order from Awaiting Payment to Confirmed. (hoặc "to Cancelled.") |
| Khách huỷ đơn đã huỷ | 400 | This order has already been cancelled. |
| `test-support`: cổng sai | 400 | Invalid gateway. |
| `test-support/payment-expire`: không có đơn / đơn không phải PAYOS | 404 / 400 | Order not found. / Invalid request |

## 6. Giao diện

**`/checkout`**: khối "Payment Method" có hai lựa chọn, mặc định "Cash on Delivery"; lựa chọn thứ hai "Bank Transfer (payOS)" có mô tả "Scan a VietQR code with your banking app. Pay within 15 minutes.". Nút gửi ở Order Summary đổi theo lựa chọn: "Place Order" (COD), "Continue to Payment" (payOS), "Redirecting…" khi đang gửi. Lỗi 502 hiện nguyên văn dưới Summary, giỏ và form giữ nguyên.

![Checkout chọn payOS](img/thanh-toan-payos/01-checkout-payos.png)
Đã chọn "Bank Transfer (payOS)", nút gửi đọc "Continue to Payment" (TC-25).

![Lỗi cổng ở checkout](img/thanh-toan-payos/07-checkout-cong-loi.png)
Cổng sập: ở lại `/checkout`, hiện thông báo lỗi 502, giỏ giữ nguyên và vẫn đặt được bằng COD (TC-29).

**`/payment/sandbox/$orderCode`**: trang gốc không có header / footer cửa hàng, không bắt đăng nhập, `<title>` "Payment Sandbox". Dải vàng "Test payment — no real money is charged.", mã đơn, số tiền, giờ hết hạn, nút "Pay 2.959.000 ₫" và "Cancel Payment". Link không còn dùng được thì ẩn hai nút, hiện "This payment link is no longer active." (hoặc "…has expired.") cùng "Back to store"; link không tồn tại hiện "Payment link not found.".

![Trang sandbox](img/thanh-toan-payos/02-sandbox.png)
Trang thanh toán giả lập với dải cảnh báo, số tiền và hai nút (TC-25, TC-26).

**`/checkout/result/$code`** (có `data-state`): route chấp nhận các query của payOS (`code`, `id`, `cancel`, `status`, `orderCode`) mà không báo lỗi.

| `data-state` | Điều kiện | H1 | Nội dung chính |
|---|---|---|---|
| `pending` | `PENDING_PAYMENT` | Waiting for your payment | "Complete your payment by HH:mm or this order will be cancelled automatically."; "Continue Payment", "Cancel Order"; tự hỏi `payment-check` mỗi 5 giây |
| `paid` | có `paidTime` | Thank you for your order | "Paid <tiền> via payOS."; giỏ được dọn khi vừa về từ cổng với `status=PAID` |
| `cancelled` | PAYOS, huỷ, chưa trả, không do `SYSTEM` | Payment cancelled | "Order <code> has been cancelled. Your bag is still saved."; "Return to Bag" |
| `expired` | như trên, huỷ do `SYSTEM` | Payment time expired | "…wasn't completed within 15 minutes. Your bag is still saved." |

![Kết quả đã trả](img/thanh-toan-payos/03-ket-qua-da-tra.png)
Sau khi trả ở sandbox: "Thank you for your order" và "Paid … via payOS.", icon túi không còn số (TC-25).

![Kết quả đã huỷ](img/thanh-toan-payos/04-ket-qua-da-huy.png)
Bấm "Cancel Payment": "Payment cancelled" kèm nút "Return to Bag" (TC-26).

![Kết quả chờ trả](img/thanh-toan-payos/05-ket-qua-cho-tra.png)
Quay lại khi chưa trả: "Waiting for your payment" kèm giờ hết hạn, trang tự cập nhật khi đã trả (TC-27).

![Kết quả hết hạn](img/thanh-toan-payos/06-ket-qua-het-han.png)
Sau khi job huỷ đơn quá hạn: "Payment time expired" (TC-28).

**`/orders`, `/orders/$code`**: trạng thái mới "Awaiting Payment" (chấm cam). Đơn chờ trả không có tiến trình 4 bước mà có hộp "Complete your payment by HH:mm to place this order." cùng "Continue Payment" và "Cancel Order"; đơn bị job huỷ thêm dòng "Payment wasn't completed in time.". Khối "Payment Method" ghi "Bank Transfer (payOS)", đã trả thêm "Paid on <ngày>".

![Đơn chờ trả](img/thanh-toan-payos/08-don-cho-tra.png)
Chi tiết đơn của khách ở trạng thái "Awaiting Payment" (TC-30).

**Quản trị**: `/admin/orders` thêm tab "Awaiting Payment (n)" ngay sau "All" và badge cùng tên; menu dòng của đơn chờ trả chỉ có "View Details". Chi tiết đơn hiện khối "Payment: Bank Transfer (payOS)", mã `payOS order code`, và khi đã trả có "Paid at …" cùng "Reference: …"; đơn chờ trả thay hàng nút bằng "Waiting for the customer to pay online.". Timeline thêm mốc "Paid"; đơn bị job huỷ ghi "Cancelled: payment expired". Số trên mục "Orders" ở sidebar vẫn là số đơn `PLACED`.

![Danh sách quản trị](img/thanh-toan-payos/09-quan-tri-danh-sach.png)
Tab "Awaiting Payment (1)" đang chọn, đơn chờ trả chỉ có "View Details" (TC-32).

![Chi tiết quản trị](img/thanh-toan-payos/10-quan-tri-chi-tiet.png)
Chi tiết đơn chờ trả không có nút Confirm / Cancel (TC-32).

Ghi chú: chữ badge "Awaiting Payment" dùng `#A33A00` (tối: `#FF8A4C`) trên nền `#FA5400` 15% thay vì `#FA5400` đúng như plan, vì cặp màu gốc chỉ đạt khoảng 2,9:1, không đạt WCAG AA.

## 7. Kiểm thử

Test nghiệm thu viết trước khi code: API ở [`thanh-toan-payos.api.spec.js`](../../automation/tests/api/thanh-toan-payos.api.spec.js) (TC-01 → TC-15, TC-17 → TC-19 `@stock`; TC-16 `@reset`), giao diện ở [`thanh-toan-payos.spec.js`](../../automation/tests/checkout/thanh-toan-payos.spec.js) (TC-25 → TC-33, `@stock`), a11y TC-34 trong `tests/a11y/kiem-thu-giao-dien.spec.js`, visual TC-35 trong `tests/visual/kiem-thu-giao-dien.spec.js`; unit ở `PayosSignatureTest` và [`ShopOrderPaymentTest`](../../backend/business/src/test/java/vn/aeoc/business/shoporder/service/ShopOrderPaymentTest.java). Cổng được tự chuyển sang `SANDBOX` ở `global-setup.js` và trả lại ở `global-teardown.js`.

| ID | Loại | Nội dung | Kết quả |
|---|---|---|---|
| TC-01 | api | Tạo đơn PAYOS: `PENDING_PAYMENT`, `paymentUrl`, hạn 15 phút, `payosOrderCode`, tồn giảm 1 | Pass |
| TC-02 | api | `GET sandbox` trả đúng số tiền, mã đơn, `returnUrl` = `cancelUrl`, `expiredAt` | Pass |
| TC-03 | api | Sandbox PAY: đơn `PLACED`, `paymentRef` `SBX…`; PAY lần 2 và `REFUND` bị từ chối | Pass |
| TC-04 | api | Webhook đúng chữ ký, gọi hai lần: `PAID` rồi `DUPLICATE`, `paidTime` không đổi | Pass |
| TC-05 | api | Webhook sai chữ ký (4 ca): 400, đơn vẫn chờ | Pass |
| TC-06 | api | Webhook `NOT_FOUND` (orderCode 123) và `IGNORED` (`code` "01") | Pass |
| TC-07 | api | Webhook sai số tiền: `AMOUNT_MISMATCH`, đơn vẫn chờ | Pass |
| TC-08 | api | Sandbox CANCEL rồi `payment-check`: huỷ `CUSTOMER`, hoàn kho đúng 1 lần | Pass |
| TC-09 | api | `payment-check`: đơn chờ, đơn COD, đơn người khác (404), id không có (404) | Pass |
| TC-10 | api | Quá hạn rồi job: huỷ `SYSTEM`, hoàn kho; sandbox "EXPIRED", PAY bị từ chối | Pass |
| TC-11 | api | Không có webhook: `payment-check` và job đều ghi nhận đã trả, không huỷ, không hoàn kho | Pass |
| TC-12 | api | Khách huỷ đơn chờ trả: hoàn kho, huỷ lần 2 lỗi, link sandbox "CANCELLED" | Pass |
| TC-13 | api | Cổng sập: 502, rollback, kho và `my-list` không đổi | Pass |
| TC-14 | api | Validate `paymentMethod` (`payos`, `CARD`, thiếu), `items: []`; COD không đổi | Pass |
| TC-15 | api | Quản trị: khoá `PENDING_PAYMENT` ở `status-count` / `list`, đổi trạng thái bị chặn | Pass |
| TC-16 | api | Dashboard bỏ đơn chưa trả (`@reset`) | Pass |
| TC-17 | api | `test-support` (gateway sai, quyền, `payment-expire`) và sandbox 404 (`serial`) | Pass |
| TC-18 | api | 5 webhook đồng thời: đúng 1 `PAID`, 4 `DUPLICATE` | Pass |
| TC-19 | api | Webhook đua job hết hạn: trạng thái cuối nhất quán (không lẫn) | Pass |
| TC-20 | unit | `PayosSignature`: chữ ký mẫu, `verify` false khi `data` bị sửa | Pass |
| TC-21 | unit | `payosOrderCodeOf`: giá trị theo giây + id, duy nhất, nhỏ hơn 2⁵³ | Pass |
| TC-22 | unit | `create` PAYOS: tham số `createLink`, `expiredAt` +900 giây; cổng lỗi → 502, không gọi `updatePayment` | Pass |
| TC-23 | unit | `handleWebhook`: 6 ca (sai chữ ký, `IGNORED`, `NOT_FOUND`, `AMOUNT_MISMATCH`, `LATE_PAYMENT`, `PAID` / `DUPLICATE`) | Pass |
| TC-24 | unit | `expireOverdue`: 3 đơn (PAID / PENDING / cổng lỗi) → `{checked:3, paid:1, cancelled:1}` | Pass |
| TC-25 | e2e | Trả thành công trên giao diện (`@smoke`) | Pass |
| TC-26 | e2e | Huỷ ở sandbox, giỏ còn, "Return to Bag" | Pass |
| TC-27 | e2e | Trang chờ tự cập nhật sang "Thank you" trong ≤ 10 giây | Pass |
| TC-28 | e2e | Hết hạn: trang tự đổi sang "Payment time expired" | Pass |
| TC-29 | e2e | Cổng sập ở `/checkout`, rồi chọn COD đặt được | Pass |
| TC-30 | e2e | `/orders/$code` đơn chờ trả: hộp chờ, "Continue Payment", huỷ | Pass |
| TC-31 | e2e | Chi tiết đơn đã trả: "Bank Transfer (payOS)", "Paid on …" | Pass |
| TC-32 | e2e | Quản trị: tab "Awaiting Payment", chỉ "View Details", không nút Confirm / Cancel | Pass |
| TC-33 | e2e | Sandbox: link không dùng được và link không tồn tại | Pass |
| TC-34 | e2e | a11y 4 màn (`checkout-payos`, kết quả `pending`, sandbox, kết quả `cancelled`), `chromium` + `mobile-chrome` | Pass |
| TC-35 | e2e | Ảnh chuẩn kết quả `pending` + sandbox, `chromium` + `mobile-chrome` | Pass |

| Tổng hợp | Kết quả |
|---|---|
| Tổng TC | 35/35 pass (19 API + 5 unit + 11 giao diện) |
| JUnit | module `business` 87 test (`ShopOrderPaymentTest` 5, `PayosSignatureTest` 4, `ShopOrderServiceTest` 16), `app` 3 test, 0 lỗi |
| Playwright API (`pnpm test:api`, 3 pha) | thường 151/151, `@stock` 83/83, `@reset` 14/14; spec của lát 15/15 `@stock` + 4/4 `@reset` |
| Playwright giao diện, `chromium` | `thanh-toan-payos.spec.js` 9/9; nhóm `tests/checkout/` + `don-cua-toi` + `quan-ly-don-hang` UI: thường 6/6, `@stock` 35/35 (2 bỏ qua chỉ chạy trên mobile, có từ trước) |
| a11y TC-34 | 2/2 (`chromium` + `mobile-chrome`), 0 vi phạm WCAG 2.1 AA |
| Visual | thường 36/36 (2 bỏ qua), `@stock` 6/6, 0 pixel lệch sau khi cập nhật ảnh chuẩn |
| Smoke `api` + `chromium` + `mobile-chrome` | thường 62/62, `@stock` 30/30, `@reset` 1/1 |
| Chạy `--headed` (slowMo 400) | 9/9, chụp 10 ảnh tài liệu |
| `mvn test`, `pnpm build`, `pnpm lint` | Xanh (frontend 0 lỗi, 1 cảnh báo cũ ở `data-table-advanced.tsx`; automation 0 lỗi) |

## 8. Điểm lệch plan, lỗi đã biết và việc còn lại

Một người làm cả hai phía (Claude) nên spec viết trước, code sau; không sửa spec cho xanh, chỉ sửa khi spec sai so với plan. Không có vòng sửa backend nào; phía frontend có một lần sửa spec (mục dưới).

Lệch plan:
- **Spec sai, không phải code**: `continueToPayment` của `thanh-toan-payos.spec.js` đọc body `create` bằng `waitForResponse` sau khi trình duyệt đã chuyển sang sandbox nên Playwright báo "Response body is not available". Nay chuyển tiếp qua `page.route` + `route.fetch()` để đọc body; mọi kiểm tra giữ nguyên.
- **Spec cũ phải sửa** vì hợp đồng đổi: `dat-hang.api` TC-04 và `order-invalid.json` (ca `"PAYOS"` nay hợp lệ nên đổi thành `"CARD"`); `data/orders.js` `expectedOrder` thêm 5 field payOS = null cho đơn COD (plan bỏ sót); `quan-ly-don-hang` (status-count 7 khoá, tab mới); visual TC-44 (`ADMIN_ORDER_COUNT` thêm `PENDING_PAYMENT`) và ảnh chuẩn `admin-orders.png`, `checkout.png`, `checkout-errors.png`.
- **Chuỗi giao diện thêm ngoài §6 của plan**: timeline quản trị "Cancelled: payment expired" cho đơn huỷ do `SYSTEM` (nếu không sẽ hiện sai "Cancelled by customer"); sandbox lỗi mạng khi bấm Pay / Cancel hiện "Couldn't process this payment. Please try again."; màu chữ badge như ghi chú ở mục 6.
- **Frontend gọn hơn plan**: `payment-check` ở trang kết quả chỉ cần một query có `refetchInterval` 5 giây (plan ghi "mutation + query").
- **Môi trường**: `backend/.env` có `FRONTEND_URL=http://localhost:4200` (giá trị cũ từ LUT, trước giờ chưa dùng) làm link sandbox và `returnUrl` sai cổng; đã sửa thành `http://localhost:4500` (cổng Vite).
- **Size dữ liệu test**: spec API dùng Nike Precision 8 Low (sản phẩm 19) size 1902–1905 và 1907–1912; spec giao diện dùng Ja 4 (sản phẩm 20) size 2004–2007 theo làn, chọn vì chưa spec `@stock` nào dùng.

Lỗi đã biết / lưu ý:
- Trong 4 lần chạy cả nhóm `@stock` (4 worker) có 2 lần một test (TC-25 hoặc TC-26) đỏ ở bước chờ trang sandbox, vì Vite dev server chạy sẵn từ trước không trả module `src/lib/axios/account.ts` trong hơn 10 giây sau lần tải lại trang đầy đủ. Chạy riêng 8/8 và các lần sau đều xanh. Nếu lặp lại thì khởi động lại `pnpm dev` hoặc chạy với `E2E_FRONTEND=preview`.
- Link sandbox nằm trong bộ nhớ: restart backend thì trang sandbox báo "Payment link not found.", đơn vẫn bị job huỷ khi tới hạn (cổng không biết link được coi là chưa trả).
- Cổng mặc định khi chạy local là `PAYOS`; automation chuyển sang `SANDBOX` ở `global-setup` và trả lại ở `global-teardown`. Nếu bài test bị dừng giữa chừng, cổng kẹt ở `SANDBOX` tới khi restart backend.
- Backend gọi payOS trong transaction đang giữ khoá kho (tối đa khoảng 15 giây theo timeout của `PayosClient`), nên hai khách mua cùng size có thể chờ nhau vài giây.

Việc còn lại (chưa làm trong lát này):
- **Kiểm tay với payOS thật** (`PAYOS_GATEWAY=PAYOS`): hạ giá một đôi xuống 2.000 ₫ (mức tối thiểu payOS nhận), đặt bằng "Bank Transfer (payOS)", quét QR, quay về thấy "Thank you for your order" qua `payment-check`; một lần huỷ trên trang payOS thấy "Payment cancelled". Phần này người dùng làm, chưa có ảnh chụp.
- Smoke đủ 5 project (thêm `firefox`, `webkit`) do người dùng chạy; đã chạy `api`, `chromium`, `mobile-chrome`.
- Trả tiền sau khi đơn đã bị huỷ chỉ ghi log và trả `LATE_PAYMENT`; hoàn tiền làm tay.
