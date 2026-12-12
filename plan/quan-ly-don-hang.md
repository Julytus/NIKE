---
title: Quản lý đơn hàng (quản trị) — /admin/orders (lọc theo trạng thái, tìm), chi tiết đơn, xác nhận → giao → đã giao, cửa hàng huỷ đơn (hoàn kho)
slug: quan-ly-don-hang
status: done   # draft → approved → in-progress → done | blocked
dot: plan/thiet-ke-giay.md §1 (Quản trị: đơn hàng đổi trạng thái), §4 `shop_order` (vòng đời trạng thái), §5 "Quản trị đơn", §9 lát 3.2; plan/don-cua-toi.md §4 (hằng trạng thái, hoàn kho), §11 câu 2 (thay dần `test-support/order-status`)
module_be: business       # business.shoporder: thêm ShopOrderAdminController + hàm quản trị trong ShopOrderService / ShopOrderRepository
resource_code: SHOP_ORDER # migration V4, uri `/shop-order/`, actions VIEW / UPDATE, module CATALOG
created: 2026-12-12
approved: 2026-12-12
---

# Quản lý đơn hàng (quản trị)

> Phân công riêng cho lát này (người dùng chốt 12/12/2026): Claude lập plan, viết spec nghiệm thu, tự review, chạy E2E, viết tài liệu; **agy (`gemini-4-neon-high`, qua Orca) code backend (§7.2) và frontend (§8)**. Các lát khác vẫn theo `CLAUDE.md`.

## 1. Mục tiêu và phạm vi

Nhân viên có quyền `SHOP_ORDER` vào **`/admin/orders`** để xem mọi đơn của cửa hàng, lọc theo trạng thái (tab có đếm số đơn), tìm theo mã đơn / tên / SĐT / email, mở chi tiết một đơn và **đưa đơn đi tiếp theo vòng đời**: "Order Placed" → **Confirm Order** → "Confirmed" → **Mark as Shipped** → "Shipped" → **Mark as Delivered** → "Delivered". Đơn chưa giao đi (Order Placed / Confirmed) thì cửa hàng **huỷ** được; huỷ thì hàng được cộng trả kho như khi khách tự huỷ. Khách thấy ngay trạng thái mới ở `/orders/$code`.

| Có làm | Không làm (để plan khác) |
|---|---|
| Migration `V4__shop_order_admin.sql`: cột mốc thời gian `confirmed_time`, `shipped_time`, `delivered_time`, cột `cancelled_by` (`CUSTOMER` / `STORE`), index `(status, created_time)`, resource `SHOP_ORDER` | Bảng lịch sử đổi trạng thái (ai đổi, lúc nào) — §11 câu 2 |
| `GET /shop-order/list`, `GET /shop-order/status-count`, `GET /shop-order/detail`, `POST /shop-order/status/{id}` (chuyển trạng thái có điều kiện, huỷ thì hoàn kho, chống đổi đồng thời) | Lý do huỷ, thao tác hàng loạt (chọn nhiều đơn), in phiếu giao, sửa địa chỉ / dòng hàng của đơn |
| Khách tự huỷ ghi `cancelled_by = CUSTOMER`; trang `/orders/$code` của khách hiện "Cancelled by Nike on …" khi cửa hàng huỷ | Email / thông báo cho khách khi đổi trạng thái |
| Trang `/admin/orders` (tab trạng thái có đếm, tìm, bảng, menu từng dòng), `/admin/orders/$code` (dòng hàng, tổng, khách, giao hàng, mốc thời gian, nút chuyển trạng thái, hộp huỷ), nhóm sidebar **"Sales"** → **"Orders"** kèm số đơn chờ xác nhận | Đơn payOS `PENDING_PAYMENT` (lát `thanh-toan-payos` tự thêm vào bảng chuyển trạng thái) |
| `automation/`: `OrderAdminApi`, page object danh sách + chi tiết, bảng quyết định chuyển trạng thái (data-driven), test đồng thời admin ↔ khách, nối luồng `e2e-flows` (đặt → quản trị duyệt → giao → khách thấy "Delivered"), quét a11y 2 trang | Giao diện quản trị trên mobile (như `quan-ly-giay`) |

`POST /test-support/order-status` của lát `don-cua-toi` **giữ nguyên** (đặt thẳng trạng thái, không ghi mốc thời gian, không đổi kho) để dựng nhanh trạng thái đầu cho bảng quyết định.

## 2. Tác nhân và phân quyền

| Tác nhân | Quyền (resource `SHOP_ORDER`, uri `/shop-order/`) | Ghi chú |
|---|---|---|
| `admin@nike.local` (Administrator, operator) | VIEW, UPDATE | Operator có toàn quyền nên không cần dòng `permission` |
| Chức vụ được cấp VIEW (không UPDATE) | VIEW | Xem danh sách + chi tiết; không có nút chuyển trạng thái / huỷ, hiện dòng "You can view this order but not change its status." |
| `noaccess@nike.local`, khách (`khach1@`, `free@`, khách mới) | — | API 403 "You don't have permission to perform this action. Path: /shop-order/, Action: <VIEW\|UPDATE>"; giao diện: không có nhóm "Sales"; vào thẳng URL thì "You don't have permission to view this page." |
| Chưa đăng nhập | — | API 401 "Please sign in"; `/admin/**` chuyển `/login` như cũ |

Ánh xạ: `list`, `status-count`, `detail` → VIEW; `status/{id}` → UPDATE (cả khi huỷ). Các endpoint của khách (`create`, `get`, `my-list`, `cancel/{id}`) cùng tiền tố `/shop-order/` nhưng **không** gọi `checkPermission`, giữ nguyên như lát `dat-hang` / `don-cua-toi`.

## 3. Luồng nghiệp vụ

**Bảng chuyển trạng thái (cửa hàng)** — mọi ô khác là lỗi:

| Từ \ Sang | CONFIRMED | SHIPPING | DELIVERED | CANCELLED |
|---|---|---|---|---|
| `PLACED` | ✓ "Confirm Order" | — | — | ✓ "Cancel Order" (hoàn kho) |
| `CONFIRMED` | — | ✓ "Mark as Shipped" | — | ✓ "Cancel Order" (hoàn kho) |
| `SHIPPING` | — | — | ✓ "Mark as Delivered" | — |
| `DELIVERED`, `CANCELLED` | — | — | — | — (trạng thái cuối) |

Không nhảy bước (Order Placed → Shipped), không lùi, đơn đã giao đi (Shipped) không huỷ được. Đổi về `PLACED` luôn bị từ chối. Khách vẫn chỉ tự huỷ được đơn `PLACED` (lát `don-cua-toi`).

**Luồng chính: duyệt và giao một đơn**
1. Nhân viên đăng nhập `/login` → sidebar nhóm "Sales" → "Orders" (bên cạnh có số **3** = số đơn "Order Placed") → `/admin/orders`. Tab "All (12)" đang chọn, bảng 10 đơn mới nhất trước, "12 orders".
2. Bấm tab **"Order Placed (3)"** → URL `?status=PLACED`, bảng còn 3 đơn.
3. Bấm mã "DH2612120031" → `/admin/orders/DH2612120031`: H1 "Order DH2612120031", badge "Order Placed", "Placed on 12/12/2026 10:15"; khối "Items" (ảnh, tên, size, đơn giá, số lượng, thành tiền), "Summary" (Subtotal / Shipping / Total, "Cash on Delivery"), "Customer" (tên + email tài khoản), "Delivery" (người nhận, SĐT, địa chỉ, ghi chú), "Timeline".
4. Bấm **Confirm Order** → `POST /shop-order/status/31 {status: "CONFIRMED"}` → toast "Order confirmed", badge "Confirmed", Timeline có dòng "Confirmed · 12/12/2026 10:20", nút chính đổi thành **Mark as Shipped**. Số cạnh "Orders" ở sidebar giảm 1.
5. Bấm **Mark as Shipped** → toast "Order marked as shipped"; nút "Cancel Order" biến mất. Bấm **Mark as Delivered** → toast "Order marked as delivered", không còn nút thao tác nào.
6. Khách mở `/orders/DH2612120031`: trạng thái "Delivered", tiến trình sáng đủ 4 bước, "This order can no longer be cancelled.".

**Luồng thay thế**
- A1 (cửa hàng huỷ): ở đơn "Order Placed" hoặc "Confirmed" bấm **Cancel Order** → hộp "Cancel order DH…?" → **Cancel Order** → server chuyển `CANCELLED`, ghi `cancelled_time`, `cancelled_by = STORE`, cộng trả kho từng dòng → toast "Order cancelled". Khách thấy hộp "Cancelled by Nike on Dec 12, 2026".
- A2 (thao tác nhanh từ bảng): menu "⋯" của dòng có "View Details", bước tiếp theo ("Confirm Order" / "Mark as Shipped" / "Mark as Delivered") và "Cancel Order" (mở cùng hộp xác nhận). Xong thì dòng và số trên tab cập nhật.
- A3 (tìm): gõ email khách "qa-orders-…@nike.local" (hoặc mã đơn, tên người nhận, SĐT) → bảng lọc theo cả tab đang chọn; số trên các tab cũng tính theo từ khoá. Bộ lọc nằm trên URL (`keyword`, `status`, `page`), F5 vẫn giữ.
- A4 (chỉ có VIEW): không có nút thao tác, menu dòng chỉ có "View Details".

**Ngoại lệ**
- E1 (đơn vừa đổi ở nơi khác): nhân viên mở đơn "Order Placed", trong lúc đó khách tự huỷ. Bấm "Confirm Order" → 400 "Can't change this order from Cancelled to Confirmed." → toast lỗi nguyên văn, trang tải lại đơn: badge "Cancelled", không còn nút.
- E2 (hai nhân viên cùng bấm): một người thắng, người kia nhận "This order is already Confirmed." rồi trang tải lại.
- E3: `/admin/orders/DH0000000000` → "Order not found" + "Back to Orders".
- E4: không có đơn khớp bộ lọc → "No orders match your filters." + "Clear Filters". Chưa có đơn nào → "No orders yet.".
- E5: lỗi mạng khi tải → `AdminListError` / `AdminLoadError` có sẵn ("Try Again").

```mermaid
sequenceDiagram
  actor N as Nhân viên
  participant FE as /admin/orders/$code
  participant BE as ShopOrderAdminController / ShopOrderService
  participant DB as MySQL
  N->>FE: Confirm Order / Mark as … / Cancel Order
  FE->>BE: POST /shop-order/status/{id} {status}
  BE->>BE: checkPermission(UPDATE)
  BE->>DB: SELECT đơn → không có: 404
  BE->>BE: bảng chuyển trạng thái (từ trạng thái vừa đọc) → sai: 400
  BE->>DB: UPDATE shop_order SET status=?, <mốc>_time=now, updated_time=now WHERE id=? AND status=<trạng thái vừa đọc>
  alt 0 dòng (bị đổi ở nơi khác)
    BE->>DB: SELECT status … FOR UPDATE
    BE-->>FE: 400 theo trạng thái mới (already … / Can't change … from … to …)
  else 1 dòng
    opt sang CANCELLED
      BE->>DB: UPDATE product_size SET stock = stock + qty (sizeId tăng dần)
    end
    BE-->>FE: đơn mới (kèm items, khách)
  end
```

## 4. Cơ sở dữ liệu

Migration: **`V4__shop_order_admin.sql`** (đang có V1 → V3). Viết idempotent: cột / index kiểm `information_schema` rồi `PREPARE` / `EXECUTE` (như `V3`), resource dùng `INSERT … WHERE NOT EXISTS`.

| Bảng | Cột | Kiểu | Ràng buộc / ghi chú |
|---|---|---|---|
| `shop_order` | `confirmed_time` | DATETIME NULL | Ghi khi sang `CONFIRMED` (cửa hàng) |
| | `shipped_time` | DATETIME NULL | Ghi khi sang `SHIPPING` |
| | `delivered_time` | DATETIME NULL | Ghi khi sang `DELIVERED` |
| | `cancelled_by` | VARCHAR(10) NULL | `CUSTOMER` (khách tự huỷ, lát `don-cua-toi`) / `STORE` (cửa hàng huỷ); NULL khi chưa huỷ |
| | index `idx_shop_order_status_time` | `(status, created_time)` | Phục vụ lọc theo tab + sắp mới nhất |
| `resource` | 1 dòng | | `name` "Order Management", `description` "Customer orders: review, confirm, ship, cancel", `code` `SHOP_ORDER`, `uri` `/shop-order/`, `actions` `["VIEW", "UPDATE"]`, `active` 1, `module_id` = module `CATALOG` |

Cột mới đặt sau `cancelled_time`. Mỗi lần đổi trạng thái đặt `updated_time` = mốc vừa ghi. Mốc của bước trước giữ nguyên (đơn Delivered có đủ 3 mốc). `test-support/order-status` không ghi mốc nào. Không có migration dữ liệu cho đơn cũ (đơn huỷ trước V4 có `cancelled_by` NULL; giao diện coi NULL như khách huỷ).
Hoàn kho khi cửa hàng huỷ dùng lại đúng cách của khách huỷ: `ProductStockService.increase` cho từng dòng có `size_id`, theo `size_id` tăng dần, bỏ dòng size NULL.
`test-support/reset` đã xoá toàn bộ `shop_order*`, không phải sửa `ShoeSeedService`.

## 5. Hợp đồng API (cố định — nguồn sự thật cho cả BE và FE)

Mọi response bọc `{ "code": …, "message": …, "result": … }`. Body / response là entity `ShopOrder`.
POJO `ShopOrder` thêm 4 field cột (`confirmedTime`, `shippedTime`, `deliveredTime`, `cancelledBy`), có trong **mọi** response đơn (kể cả `create` / `get` / `my-list` / `cancel` của khách; `null` khi chưa có). Thêm 2 field JOIN chỉ có ở API quản trị: `customerName`, `customerEmail` (`@JsonInclude(NON_NULL)`, nên response của khách không đổi shape ngoài 4 field cột).
Hằng mới trong `ShopOrder`: `CANCELLED_BY_CUSTOMER = "CUSTOMER"`, `CANCELLED_BY_STORE = "STORE"`, `TRANSITIONS` (map bảng §3).

### 5.1 `GET /api/shop-order/list` — VIEW

Query: `keyword` (trim; rỗng = bỏ qua; LIKE không phân biệt hoa thường trên `code`, `receiver_name`, `phone`, và email tài khoản đặt `user_app.email` — điều kiện bảng khác viết bằng `DSL.exists`), `status` (một trong 5 trạng thái; giá trị khác thì 0 dòng; bỏ trống = mọi trạng thái), `page` (mặc định 1), `limit` (mặc định 10). Sắp `created_time DESC, id DESC`. **Không** kèm `items` (`null`).

`GET /api/shop-order/list?keyword=qa-orders&status=PLACED&page=1&limit=10` → `result`:
```json
{
  "total": 1,
  "page": 1,
  "items": [
    {
      "id": 31, "code": "DH2612120031", "userId": 40, "receiverName": "QA Orders", "phone": "0901234567",
      "address": "12 Nguyen Hue Street, Ben Nghe Ward, District 1, Ho Chi Minh City", "note": null,
      "itemCount": 3, "subtotal": 7519000, "shippingFee": 0, "total": 7519000, "paymentMethod": "COD",
      "status": "PLACED", "createdTime": "2026-12-12T10:15:00", "updatedTime": "2026-12-12T10:15:00",
      "cancelledTime": null, "confirmedTime": null, "shippedTime": null, "deliveredTime": null, "cancelledBy": null,
      "customerName": "QA Orders", "customerEmail": "qa-orders-chromium-4821@nike.local",
      "items": null
    }
  ]
}
```

### 5.2 `GET /api/shop-order/status-count?keyword=` — VIEW

Số đơn theo trạng thái với **cùng điều kiện `keyword`** như 5.1 (không lọc `status`). Luôn đủ 6 khoá, trạng thái không có đơn là 0, `ALL` = tổng:
```json
{ "ALL": 12, "PLACED": 3, "CONFIRMED": 2, "SHIPPING": 1, "DELIVERED": 5, "CANCELLED": 1 }
```
Một câu `SELECT status, COUNT(*) … GROUP BY status`.

### 5.3 `GET /api/shop-order/detail?code=DH2612120031` — VIEW

Đơn **bất kỳ** (không kiểm chủ đơn) như 5.1, kèm `items` theo thứ tự đặt (như `get` của khách):
```json
{
  "id": 31, "code": "DH2612120031", "…": "…", "status": "CONFIRMED",
  "createdTime": "2026-12-12T10:15:00", "updatedTime": "2026-12-12T10:20:00", "confirmedTime": "2026-12-12T10:20:00",
  "shippedTime": null, "deliveredTime": null, "cancelledTime": null, "cancelledBy": null,
  "customerName": "QA Orders", "customerEmail": "qa-orders-chromium-4821@nike.local",
  "items": [
    { "id": 51, "orderId": 31, "sizeId": 1106, "productId": 11, "productSlug": "nike-v5-rnr",
      "productName": "Nike V5 RNR", "productSubtitle": "Women's Shoes", "sizeLabel": "EU 38",
      "imageUrl": "http://localhost:9020/nike-public/products/nike-v5-rnr/1.webp",
      "unitPrice": 1909000, "quantity": 2, "lineTotal": 3818000 }
  ]
}
```
Mã được trim; không có → 404.

### 5.4 `POST /api/shop-order/status/{id}` — UPDATE

Request `{ "status": "CONFIRMED" }` (chỉ đọc `status`, mọi field khác bị bỏ qua). Response `result` = đơn sau khi đổi, như 5.3.
Thứ tự xử lý (một `@Transactional`):
1. `checkPermission(UPDATE)`.
2. Đơn theo `id` không có → 404.
3. `status` null / không thuộc 5 trạng thái → 400 "Invalid status.".
4. `status` = trạng thái hiện tại → 400 "This order is already <Nhãn>."; không có trong `TRANSITIONS[hiện tại]` → 400 "Can't change this order from <Nhãn hiện tại> to <Nhãn đích>.".
5. `UPDATE … SET status, <mốc>, updated_time [, cancelled_by = 'STORE'] WHERE id = ? AND status = <hiện tại>`. Đổi 0 dòng → đọc lại `SELECT status … FOR UPDATE` và báo lỗi bước 4 theo trạng thái mới đó.
6. Sang `CANCELLED` → cộng trả kho (§4). Đọc lại đơn (kèm items, khách) và trả về.

Nhãn trong message (cùng bảng §6.2 của `don-cua-toi`): `PLACED` "Order Placed", `CONFIRMED` "Confirmed", `SHIPPING` "Shipped", `DELIVERED` "Delivered", `CANCELLED` "Cancelled".

### 5.5 Đổi ở API của khách (lát `don-cua-toi`)

`POST /shop-order/cancel/{id}`: ghi thêm `cancelled_by = 'CUSTOMER'` trong cùng câu UPDATE có điều kiện. Hợp đồng còn lại không đổi.

### 5.6 Lỗi

| Tình huống | Endpoint | HTTP | Message (nguyên văn) |
|---|---|---|---|
| Không token / token sai | cả 4 | 401 | Please sign in / Invalid or tampered token |
| Thiếu VIEW (noaccess, khách) | list, status-count, detail | 403 | You don't have permission to perform this action. Path: /shop-order/, Action: VIEW |
| Thiếu UPDATE | status | 403 | You don't have permission to perform this action. Path: /shop-order/, Action: UPDATE |
| Mã không có | detail | 404 | Order not found. |
| Thiếu `code` | detail | 400 | Missing required parameter: code |
| `id` không có | status | 404 | Order not found. |
| `id` không phải số (`/status/abc`) | status | 400 | Invalid parameter: id |
| `status` thiếu / null / không thuộc 5 trạng thái | status | 400 | Invalid status. |
| Body không phải JSON | status | 400 | Malformed request body |
| Đã ở trạng thái đích | status | 400 | This order is already <Nhãn>. (vd "This order is already Confirmed.") |
| Chuyển không có trong bảng §3 | status | 400 | Can't change this order from <Nhãn> to <Nhãn>. (vd "Can't change this order from Shipped to Cancelled.") |
| GET vào `status/{id}` | status | 405 | HTTP method not supported |

Quyền được kiểm **trước** 404 (noaccess gọi `status/999999` nhận 403).

## 6. Giao diện (chuỗi cố định — test E2E chọn theo đúng các chuỗi này)

### 6.1 Sidebar

Nhóm mới **"Sales"** nằm giữa "Catalog" và "System", có mục **"Orders"** (icon `ShoppingBag`, `/admin/orders`, chỉ hiện khi `canView("SHOP_ORDER")`). Bên phải mục là số đơn `PLACED` (từ `status-count` không từ khoá) dạng badge nhỏ (testid `admin-orders-pending`, aria-label "<n> orders to confirm"); 0 thì không hiện. Số này được làm mới sau mỗi lần đổi trạng thái.

### 6.2 `/admin/orders` — danh sách

- `<title>` "Orders | Nike Admin". H1 **"Orders"**, mô tả "Review, confirm and ship customer orders.".
- **Tab trạng thái** (`Tabs`, `role="tab"`): "All (<n>)", "Order Placed (<n>)", "Confirmed (<n>)", "Shipped (<n>)", "Delivered (<n>)", "Cancelled (<n>)" — số lấy từ `status-count` với từ khoá hiện tại. Chọn tab thì đặt `?status=` (All = bỏ khoá) và về trang 1.
- Ô tìm (`TableSearchFilter` có sẵn) placeholder **"Search by order code, name, phone or email..."**. Gõ xong (debounce như trang Products) thì đặt `?keyword=` và về trang 1.
- Đếm: **"<n> orders"** (1 → "1 order"), testid `admin-order-count`.
- Cột: **"Order"** (mã là link sang chi tiết) · **"Date"** (`dd/MM/yyyy HH:mm` của `createdTime`) · **"Customer"** (`receiverName`, dòng dưới mờ là `customerEmail`) · **"Items"** (`itemCount`) · **"Total"** (`formatVnd`) · **"Status"** (badge, bảng dưới) · menu "⋯" (aria-label "Actions for order <mã>"): "View Details"; khi có UPDATE thêm bước tiếp theo ("Confirm Order" / "Mark as Shipped" / "Mark as Delivered") và "Cancel Order" (chỉ khi Order Placed / Confirmed, mở hộp §6.3).
- testid: `admin-order-row` (mỗi dòng, `data-order-code`), `admin-order-status` (badge trong dòng).
- Phân trang có sẵn của `DataTableAdvanced` (10 dòng / trang).
- Rỗng: có từ khoá hoặc tab khác All → "No orders match your filters." + nút "Clear Filters" (xoá `keyword` + `status`); không có gì → "No orders yet.". Đang tải: skeleton bảng có sẵn.

| `status` | Nhãn | Badge |
|---|---|---|
| `PLACED` | Order Placed | `secondary` (xám) |
| `CONFIRMED` | Confirmed | viền xanh `#1151FF` |
| `SHIPPING` | Shipped | nền xanh `#1151FF`, chữ trắng |
| `DELIVERED` | Delivered | nền xanh lá `#007D48`, chữ trắng |
| `CANCELLED` | Cancelled | `destructive` (đỏ) |

Nhãn dùng chung `lib/shop/order-status.ts` của cửa hàng.

### 6.3 `/admin/orders/$code` — chi tiết

- `<title>` "Order <mã> | Nike Admin". Breadcrumb "Orders / <mã>" ("Orders" về danh sách, giữ bộ lọc cũ).
- Đầu trang: H1 **"Order <mã>"**, badge trạng thái (testid `admin-order-status`), dòng "Placed on <dd/MM/yyyy HH:mm>". Bên phải là nút thao tác (chỉ khi có UPDATE):
  - Nút chính (đen) theo trạng thái: `PLACED` **"Confirm Order"**, `CONFIRMED` **"Mark as Shipped"**, `SHIPPING` **"Mark as Delivered"**; testid `admin-order-next`.
  - **"Cancel Order"** (viền, chữ đỏ) khi `PLACED` / `CONFIRMED`; testid `admin-order-cancel`.
  - Đang gửi: nút vừa bấm đổi chữ "Updating…", mọi nút thao tác bị khoá.
- Thiếu UPDATE: không có nút, hiện dòng xám "You can view this order but not change its status." (testid `admin-order-readonly`). Đơn `DELIVERED` / `CANCELLED` (có UPDATE): không có nút, không có dòng chữ.
- Bố cục desktop 2 cột (dưới 1024px thành 1 cột):
  - Trái — `Card` **"Items"**: bảng cột "Product" (ảnh 48×48, tên là link `/t/<productSlug>` mở tab mới, dòng dưới "Size <sizeLabel>"), "Price", "Qty", "Total"; testid mỗi dòng `admin-order-item`. `Card` **"Summary"**: "Subtotal", "Shipping" (0 → "Free"), "Total" (đậm), "Payment" "Cash on Delivery".
  - Phải — `Card` **"Customer"**: `customerName`, `customerEmail`. `Card` **"Delivery"**: người nhận, SĐT, địa chỉ, "Note: …" (không có thì không hiện). `Card` **"Timeline"** (testid `admin-order-timeline`, `<ol>`): các mốc đã có theo thứ tự thời gian, mỗi `<li>` = nhãn + thời gian `dd/MM/yyyy HH:mm`: "Order placed" (`createdTime`), "Confirmed", "Shipped", "Delivered", và "Cancelled by customer" / "Cancelled by store" (`cancelledBy`, NULL coi như customer). Đơn chưa huỷ thì các bước chưa tới hiện mờ với "—".
- **Hộp huỷ** (`AlertDialog`, luôn mount như trang khách): tiêu đề **"Cancel order <mã>?"**, mô tả **"Items will go back to stock and the customer will see this order as cancelled. This can't be undone."**, nút **"Keep Order"** và **"Cancel Order"** (đỏ; khi gửi thì "Cancelling…" và khoá, hộp chưa đóng). Chuyển trạng thái khác không có hộp xác nhận.
- Toast thành công: "Order confirmed" / "Order marked as shipped" / "Order marked as delivered" / "Order cancelled". Lỗi: toast nguyên văn message rồi tải lại chi tiết. Thành công hay lỗi đều invalidate danh sách, `status-count` và chi tiết.
- Không thấy: H1 "Order not found", "This order doesn't exist or was removed.", nút "Back to Orders" → `/admin/orders`. Đang tải: skeleton. Lỗi khác: `AdminLoadError`.

### 6.4 Trang khách (lát `don-cua-toi`)

`/orders/$code`, đơn `CANCELLED`: hộp `order-cancelled-note` hiện "Cancelled by Nike on <MMM d, yyyy>" khi `cancelledBy` = `STORE`, giữ "Cancelled on <MMM d, yyyy>" khi `CUSTOMER` / NULL. Không đổi gì khác.

## 7. Việc spec nghiệm thu (Claude) + backend (agy)

### 7.1 Spec nghiệm thu (Claude, viết trước khi giao code)

1. **Mới** `api/OrderAdminApi.js`: `list(query)`, `statusCount(query)`, `detail(code)` (`code === undefined` thì không gửi tham số), `changeStatus(id, status | body)` (id là chuỗi bất kỳ để thử `abc`), `changeStatusWithGet(id)`, `changeStatusOk(id, status)`. `api/index.js` thêm `orderAdmin`. **Mới** `api/PermissionApi.js`: `update(items)` (cho TC-10).
2. **Mới** `data/order-admin.js`: `ADMIN_ORDER_SIZES` — size dành riêng cho lát này, lấy từ các sản phẩm chưa spec `@stock` nào dùng (đề xuất Nike V5 RNR 11xx, Nike Zoom Fly 6 17xx, Nike S.T. Dynamite 22xx, Air Jordan 1 Low SE 'Lola Bunny' 26xx; lúc viết spec kiểm lại bằng grep và tồn 20 trong seed), theo làn (`laneOf`) khi cần đếm tồn chính xác; `ADMIN_ORDER_MESSAGES`; `STATUS_LABEL`; `ACTION_LABEL` / `ACTION_TOAST`; `TRANSITION_CASES` (25 ca từ bảng §3: từ × sang → `ok` hoặc message); `formatAdminDate(iso)` (`dd/MM/yyyy HH:mm`).
3. Page object **mới**: `pages/AdminOrderListPage.js` (`goto(query)`, `heading`, `tab(name)`, `tabCount(name)`, `search`, `count`, `rows`, `row(code)` → `code`, `date`, `customer`, `items`, `total`, `status`, `actions`; `menuItem(name)`, `clearFilters`, `emptyState`) và `pages/AdminOrderDetailPage.js` (`goto(code)`, `heading`, `status`, `placedOn`, `next`, `cancel`, `readonly`, `cancelDialog` → `confirm`, `keep`; `items`, `summary(label)`, `customer`, `delivery`, `timeline`, `timelineStep(label)`, `notFound`, `backToOrders`). `fixtures/index.js` thêm `adminOrderListPage`, `adminOrderDetailPage`. `AdminLayout` thêm `pendingOrders` (badge §6.1).
4. Spec:
   - `tests/api/quan-ly-don-hang.api.spec.js`: describe pha thường TC-04; describe `quan-ly-don-hang @stock` TC-01 → TC-03, TC-05 → TC-09; describe `quan-ly-don-hang quyền chỉ VIEW @reset` TC-10 (§11 câu 3).
   - `tests/admin/quan-ly-don-hang.spec.js`: TC-16 ở pha thường; TC-11 → TC-15, TC-17 trong describe `@stock`. Chỉ desktop (`test.skip(isMobile)`).
   - `tests/e2e-flows/kiem-thu-hoi-quy.spec.js`: thêm TC-18 (describe `@stock @flow`).
   - `tests/a11y/kiem-thu-giao-dien.spec.js`: thêm TC-19.
   - Mọi test lọc dữ liệu bằng **email của khách mới** (`newCustomer`) làm `keyword`, vì DB có đơn của test khác chạy song song.
5. **Sửa spec lát trước vì §5 thêm field** (ghi §12): `tests/api/dat-hang.api.spec.js` (`normalizeOrder` bỏ thêm 4 field mới và kiểm là `null`), `tests/api/don-cua-toi.api.spec.js` TC-03 (loại `cancelledBy` khỏi phần "giữ nguyên", kiểm `cancelledBy` = "CUSTOMER") và TC-07 (`toMatchObject` có thêm 4 field `null`). Nếu spec nào khẳng định danh sách nhóm sidebar của admin thì thêm "Sales".
6. `check:tags`: mọi test có `@smoke` hoặc `@regression`.

### 7.2 Backend (agy — `gemini-4-neon-high`, module `business`, package `business.shoporder`)

1. Migration `V4__shop_order_admin.sql` (§4) → `sh scripts/ai/backend-restart.sh` → `mvn -q -DskipTests package` sinh lại jOOQ (`SHOP_ORDER.CONFIRMED_TIME`…).
2. `entity/.../shoporder/ShopOrder.java`: 4 field cột, `customerName` + `customerEmail` (`@JsonInclude(NON_NULL)`), hằng `CANCELLED_BY_*`, `TRANSITIONS` (`Map<String, Set<String>>` bất biến), `LABELS` (nhãn §5.4).
3. `ShopOrderRepository`:
   - `adminCondition(keyword, status)` — chỉ tham chiếu `SHOP_ORDER`; email qua `DSL.exists(selectOne().from(USER_APP).where(USER_APP.ID.eq(SHOP_ORDER.USER_ID).and(USER_APP.EMAIL.likeIgnoreCase(…))))`.
   - `adminList(keyword, status, pageable)` (`getListByCriteriaWithJoin` + `mergeFields(USER_APP.NAME.as("customer_name"), USER_APP.EMAIL.as("customer_email"))`, `SHOP_ORDER.join(USER_APP)`), `adminCount(keyword, status)` (`getCountWithCriteria`), `countByStatus(keyword)` (`GROUP BY status`, trả `Map<String, Long>`), `adminGetByCode(code)`.
   - Thay `cancelIfStatus` bằng `changeStatusIf(id, Collection<String> from, String to, LocalDateTime now, String cancelledBy)`: đặt `status`, `updated_time`, và cột mốc theo `to` (`CONFIRMED` → `confirmed_time`, `SHIPPING` → `shipped_time`, `DELIVERED` → `delivered_time`, `CANCELLED` → `cancelled_time` + `cancelled_by`). Khách huỷ gọi với `from = CANCELLABLE`, `cancelledBy = CUSTOMER`.
4. `ShopOrderService`: tách `restock(List<ShopOrderItem>)` (dùng chung cho khách huỷ và cửa hàng huỷ); thêm `adminList` (`pageQuery`), `statusCount` (đủ 6 khoá), `adminGet(code)` (kèm items), `changeStatus(id, status)` (`@Transactional`, thứ tự §5.4). Hằng message `ALREADY_IN` (`"This order is already %s."`), `CANNOT_CHANGE` (`"Can't change this order from %s to %s."`). `test-support/order-status` giữ nguyên hành vi.
5. **Mới** `controller/ShopOrderAdminController extends BaseController`: `URI = "/shop-order/"`, 4 endpoint §5.1–5.4, `checkPermission` là dòng đầu tiên.
6. Unit test: `ShopOrderServiceTest` thêm TC-20 → TC-22; các test cũ của `cancel` sửa theo tên hàm mới (`changeStatusIf`).
7. Nghiệm thu của agy: `mvn -q "-Djooq.codegen.skip=true" -pl business -am test` xanh; restart thấy Flyway áp V4; `pnpm test:api` (pha `@stock` có spec lát này) xanh.

## 8. Việc frontend (agy — `gemini-4-neon-high`)

1. `pnpm api:types`. `src/lib/types/shop-order.ts`: thêm 4 field + `customerName?`, `customerEmail?`, kiểu `OrderStatusCount`, `CancelledBy`.
2. **Mới** `src/lib/axios/shop-order-admin.ts` (`getAdminOrders`, `getOrderStatusCount`, `getAdminOrder(code)`, `changeOrderStatus(id, status)`), `src/lib/tanstack/options/shop-order-admin.ts` (key `["admin-orders", "list", …]`, `["admin-orders", "count", keyword]`, `["admin-orders", "detail", code]`; mutation `onSuccess` `setQueryData` chi tiết + toast theo §6.3; `onError` toast nguyên văn; `onSettled` invalidate `["admin-orders"]`).
3. `src/lib/shop/order-status.ts`: thêm `nextStatus(status)`, `nextActionLabel(status)`, `storeCanCancel(status)`, `formatAdminDate(iso)`.
4. Route **mới**: `src/routes/admin/orders.index.tsx` (search params có validate: `keyword`, `status`, `page`), `src/routes/admin/orders.$code.tsx`. Bọc bằng `AdminPermissionGuard code="SHOP_ORDER"`.
5. Component **mới** ở `src/components/admin/order/`: `order-list.tsx`, `columns.tsx`, `order-status-tabs.tsx`, `order-status-badge.tsx`, `order-detail.tsx`, `order-actions.tsx` (nút chính + huỷ + hộp xác nhận, dùng chung cho menu dòng), `order-timeline.tsx`, `order-not-found.tsx`.
6. `components/admin/sidebar/admin-sidebar.tsx`: nhóm "Sales" + badge số đơn chờ (§6.1).
7. Cửa hàng: `components/shop/order/order-detail-page.tsx` (hoặc nơi render `order-cancelled-note`) đổi chữ theo `cancelledBy` (§6.4).
8. Chữ giao diện đúng nguyên văn §6; testid §6; phần tử tương tác có nhãn / aria-label.
9. Nghiệm thu của agy: `pnpm build` xanh, `pnpm lint` 0 error, chạy `tests/admin/quan-ly-don-hang.spec.js --project=chromium` (spec Claude viết sẵn, **không sửa spec**).

Component shadcn dùng: có sẵn trong `components/ui/`: `tabs`, `table`, `badge`, `button`, `card`, `dropdown-menu`, `alert-dialog`, `breadcrumb`, `separator`, `skeleton`, `sonner`, `tooltip`, `empty`; không cần `shadcn add`.

## 9. Test case

"khách mới" = tài khoản `newCustomer` (0 đơn); `email` của khách đó dùng làm `keyword` để cô lập. "đặt đơn" = `order.create(orderBody(items))` bằng token khách, trước đó `setStock` các size về 20. "admin" / "noaccess" / "khach1" là token hoặc `storageState` có sẵn. Size lấy từ `ADMIN_ORDER_SIZES`. Không ghi project = chromium (UI quản trị chỉ desktop).

| ID | Loại | Mô tả | Tiền điều kiện | Bước | Kết quả mong đợi |
|---|---|---|---|---|---|
| TC-01 | api | Danh sách + tìm + phân trang `@smoke` | khách mới A đặt 3 đơn (`receiverName` "QA Admin <số>"); khách mới B đặt 1 đơn | admin `list({keyword: A.email})`; `list({keyword: "  " + A.email.toUpperCase() + " "})`; `list({keyword: <mã đơn 2>})`; `list({keyword: "QA Admin <số>"})`; `list({keyword: A.email, limit: 2, page: 2})`; `list({keyword: "zzz-khong-co"})` | lần 1: `total` 3, 3 đơn mới nhất trước, mỗi đơn có `customerName` "QA Orders", `customerEmail` = A.email, `items` null, 4 field mốc null; lần 2: giống lần 1 (trim + không phân biệt hoa thường); mã: 1 đơn đúng mã; tên người nhận: 3 đơn; trang 2: `page` 2, 1 đơn (đơn cũ nhất); "zzz": `total` 0, `items` []; không lần nào có đơn của B |
| TC-02 | api | Lọc theo trạng thái + đếm | khách mới có 5 đơn, dùng `changeStatusOk` đưa về 5 trạng thái khác nhau (PLACED; CONFIRMED; CONFIRMED→SHIPPING; →SHIPPING→DELIVERED; CANCELLED) | `list({keyword: email, status: X})` với 5 trạng thái; `status: "LOST"`; `statusCount({keyword: email})`; `statusCount({keyword: "zzz-khong-co"})` | mỗi trạng thái đúng 1 đơn, đúng mã; LOST: `total` 0; count: `{ALL:5, PLACED:1, CONFIRMED:1, SHIPPING:1, DELIVERED:1, CANCELLED:1}`; zzz: đủ 6 khoá đều 0 |
| TC-03 | api | Chi tiết đơn bất kỳ | khách mới đặt `[{s1,2},{s2,1}]` | admin `detail(code)`; `detail(" " + code + " ")`; `detail("DH0000000000")`; `detail()` | 200, `items` 2 dòng giống `get(code)` của khách, `customerName` / `customerEmail` đúng; các field còn lại bằng `get` của khách; trim: như trên; 404 "Order not found."; 400 "Missing required parameter: code" |
| TC-04 | api | Quyền (pha thường) | — | `list`, `statusCount`, `detail("DH0000000000")` bằng noaccess, khach1, không token; `changeStatus(999999, "CONFIRMED")` bằng noaccess, khach1, không token, token `abc.def.ghi`; khach1 vẫn gọi `myList()` | noaccess / khach1: 403 "… Path: /shop-order/, Action: VIEW" (3 endpoint đọc), "… Action: UPDATE" (`status`, trước cả 404); không token: 401 "Please sign in"; token sai: 401 "Invalid or tampered token"; `myList` của khach1: 200 (API khách không bị ảnh hưởng) |
| TC-05 | api | Vòng đời đầy đủ, không đổi kho `@smoke` | khách mới; `setStock(<size làn>, 20)`; đặt `[{size,2}]` (tồn 18) | admin `changeStatus` CONFIRMED → SHIPPING → DELIVERED; sau mỗi bước khách `get(code)`; khách `cancel(id)` sau bước CONFIRMED; đọc tồn | CONFIRMED: `confirmedTime` khác null = `updatedTime`, các mốc khác null; SHIPPING: `shippedTime` = `updatedTime`, `confirmedTime` giữ nguyên; DELIVERED: đủ 3 mốc, `cancelledTime` / `cancelledBy` null; `get` của khách cùng `status` và mốc; khách huỷ sau CONFIRMED: 400 "This order can no longer be cancelled."; tồn vẫn 18 |
| TC-06 | api | Cửa hàng huỷ → hoàn kho; khách huỷ ghi CUSTOMER `@smoke` | khách mới; `setStock` 2 size (làn) = 20 | đặt đơn 1 `[{a,2},{b,1}]`, admin huỷ (`CANCELLED`) khi PLACED; đặt đơn 2 `[{a,1}]`, admin CONFIRMED rồi huỷ; đặt đơn 3 `[{b,1}]`, khách tự `cancel`; đọc tồn; khách `myList()`; admin `detail` đơn 3 | đơn 1 và 2: 200, `status` CANCELLED, `cancelledBy` "STORE", `cancelledTime` = `updatedTime`; đơn 2 giữ `confirmedTime`; đơn 3: `cancelledBy` "CUSTOMER"; tồn a = 20, b = 20; `myList` có 3 đơn CANCELLED với đúng `cancelledBy` |
| TC-07 | api | Bảng quyết định chuyển trạng thái (25 ca, data-driven) | khách mới; mỗi ca 1 đơn, đặt trạng thái đầu bằng `test-support/order-status` | với mỗi (từ, sang) trong `TRANSITION_CASES`: admin `changeStatus(id, sang)`; ca lỗi thì `detail(code)` | 5 ca hợp lệ (§3): 200, `status` = sang; 5 ca trùng: 400 "This order is already <Nhãn>."; 15 ca còn lại: 400 "Can't change this order from <Nhãn từ> to <Nhãn sang>."; ca lỗi không đổi `status` / `updatedTime` |
| TC-08 | api | Dữ liệu sai | khách mới có 1 đơn PLACED | `changeStatus(999999, "CONFIRMED")`; `changeStatus("abc", "CONFIRMED")`; body `{}`; `{status: null}`; `{status: "LOST"}`; `{status: "confirmed"}`; body chuỗi `"abc"`; `changeStatusWithGet(id)`; body `{status: "CONFIRMED", id: 1, total: 1}` | 404 "Order not found."; 400 "Invalid parameter: id"; 400 "Invalid status." × 4; 400 "Malformed request body"; 405 "HTTP method not supported"; ca cuối: 200, `total` của đơn không đổi |
| TC-09 | api | Đồng thời: cửa hàng ↔ khách, hai nhân viên | khách mới; `setStock(<size làn>, 20)` | 3 vòng: đặt `[{size,2}]`, `Promise.all` admin `CANCELLED` + khách `cancel`; 3 vòng: đặt, `Promise.all` admin `CONFIRMED` + khách `cancel`; 1 vòng: đặt, `Promise.all` 2 × admin `CONFIRMED` | vòng huỷ–huỷ: đúng 1 × 200; bên thua nhận "This order is already Cancelled." (admin) hoặc "This order has already been cancelled." (khách); tồn = 20 sau mỗi vòng; vòng xác nhận–huỷ: đúng 1 × 200; trạng thái cuối khớp bên thắng (CONFIRMED thì khách nhận "This order can no longer be cancelled.", tồn 18; CANCELLED thì admin nhận "Can't change this order from Cancelled to Confirmed.", tồn 20); hai admin: 1 × 200, 1 × 400 "This order is already Confirmed." |
| TC-10 | api | Chức vụ chỉ có VIEW (`@reset`, §11 câu 3) | admin cấp `[{roleId: <No Access>, resourceId: <SHOP_ORDER>, actions: ["VIEW"]}]`; khách mới có 1 đơn | noaccess `list({keyword: email})`, `detail(code)`, `changeStatus(id, "CONFIRMED")`; admin thu hồi (`actions: []`, trong `finally`); noaccess `list()` | 200 (1 đơn); 200; 403 "… Action: UPDATE", đơn vẫn PLACED; sau thu hồi: 403 "… Action: VIEW" |
| TC-11 | e2e | Sidebar, tab, tìm, bảng `@smoke` | khách mới có 3 đơn: PLACED, CONFIRMED, DELIVERED (API) | admin mở `/admin` → sidebar "Orders"; gõ email khách vào ô tìm; F5; bấm tab "Confirmed"; bấm "All" | sidebar có nhóm "Sales" / "Orders" và `admin-orders-pending` hiện số > 0; URL `/admin/orders`, `<title>` "Orders \| Nike Admin", H1 "Orders"; sau tìm: URL có `keyword`, "3 orders", tab "All (3)", "Order Placed (1)", "Confirmed (1)", "Shipped (0)", "Delivered (1)", "Cancelled (0)"; dòng đầu là đơn mới nhất: mã, `formatAdminDate(createdTime)`, "QA Orders" + email, số món, tổng `formatVnd`, badge đúng nhãn; F5 giữ nguyên; tab Confirmed: URL `status=CONFIRMED`, "1 order"; All: 3 dòng |
| TC-12 | e2e | Chi tiết + duyệt → giao → đã giao `@smoke` | khách mới đặt `[{s1,2},{s2,1}]` (API) | admin tìm email → bấm mã; đọc trang; bấm "Confirm Order"; "Mark as Shipped"; "Mark as Delivered"; khách (context riêng) mở `/orders/<code>` | URL `/admin/orders/<code>`, `<title>` "Order <code> \| Nike Admin", H1, badge "Order Placed", "Placed on …"; 2 `admin-order-item`; Summary / Customer / Delivery đúng đơn; Timeline chỉ có "Order placed"; mỗi bước: đúng 1 request `POST …/status/<id>` với `status` đúng, toast đúng §6.3, badge đổi, Timeline thêm dòng có thời gian; sau Shipped không còn "Cancel Order"; sau Delivered không còn nút nào; trang khách: "Delivered", bước "Delivered" `aria-current="step"`, có `order-cancel-locked` |
| TC-13 | e2e | Cửa hàng huỷ đơn, hoàn kho, khách thấy "Cancelled by Nike" | khách mới; `setStock(<size làn>, 20)`; đặt `[{size,2}]` | admin mở chi tiết, "Confirm Order"; "Cancel Order" → "Keep Order"; "Cancel Order" → "Cancel Order"; đọc tồn qua API; khách mở `/orders/<code>` | hộp "Cancel order <code>?" đúng mô tả; Keep Order: không có request `status`, badge vẫn "Confirmed"; huỷ: đúng 1 request `{status: "CANCELLED"}`, toast "Order cancelled", badge "Cancelled", Timeline có "Cancelled by store", không còn nút; tồn = 20; trang khách: `order-cancelled-note` "Cancelled by Nike on <MMM d, yyyy>" |
| TC-14 | e2e | Đơn vừa đổi ở nơi khác | khách mới có 1 đơn PLACED | admin mở chi tiết; khách huỷ qua API; admin bấm "Confirm Order" | toast "Can't change this order from Cancelled to Confirmed."; trang tải lại: badge "Cancelled", Timeline "Cancelled by customer", không còn nút |
| TC-15 | e2e | Thao tác nhanh từ menu dòng | khách mới có 2 đơn PLACED | admin tìm email; menu "Actions for order <mã 1>" → "Confirm Order"; menu đơn 2 → "Cancel Order" → hộp → "Cancel Order" | sau xác nhận: badge dòng 1 "Confirmed", tab "Order Placed (1)", "Confirmed (1)", toast "Order confirmed"; menu đơn đã Confirmed có "Mark as Shipped"; sau huỷ: badge dòng 2 "Cancelled", "Order Placed (0)", "Cancelled (1)"; menu của đơn Cancelled chỉ còn "View Details" |
| TC-16 | e2e | Quyền + không thấy + rỗng (pha thường) | noaccess; admin | noaccess mở `/admin`, `/admin/orders`, `/admin/orders/DH0000000000`; admin mở `/admin/orders/DH0000000000` → "Back to Orders"; admin tìm "zzz-khong-co" → "Clear Filters" | noaccess: sidebar không có "Sales" / "Orders", hai trang hiện "You don't have permission to view this page.", không có response 200 của `shop-order/list`; admin: H1 "Order not found", "This order doesn't exist or was removed.", nút về `/admin/orders`; tìm: "No orders match your filters.", "0 orders"; Clear Filters: URL không còn `keyword`, ô tìm trống |
| TC-17 | e2e | Số chờ xác nhận ở sidebar cập nhật | khách mới có 1 đơn PLACED; đọc `statusCount()` (không từ khoá) = n | admin mở chi tiết đơn, "Confirm Order" | trước: `admin-orders-pending` = n (aria-label "<n> orders to confirm"); sau: n − 1 không cần F5 (khi n − 1 = 0 thì badge biến mất). Chạy `test.describe.configure({ mode: 'serial' })` trong làn riêng vì số toàn cục; nếu test song song làm số đổi thì so với `statusCount()` đọc lại ngay sau thao tác |
| TC-18 | e2e | Luồng xuyên suốt: đặt → quản trị duyệt → giao → khách thấy Delivered (`e2e-flows`, `@flow`) | khách mới; `setStock(<size làn>, 5)` | khách thêm size ở `/t/…` → checkout → đặt (UI); admin (context riêng) `/admin/orders` tìm email → mở đơn → Confirm → Ship → Deliver (UI); khách F5 `/orders/<code>` | khách: "Order Placed" → sau khi admin làm xong là "Delivered", không có "Cancel Order"; admin: Timeline đủ 4 mốc; tồn API = 4 |
| TC-19 | e2e | a11y `/admin/orders` + `/admin/orders/$code` (bổ sung `kiem-thu-giao-dien`) | admin; chromium; khách mới 1 đơn | quét axe WCAG 2.1 AA danh sách (đã tìm email), chi tiết, và lúc mở hộp "Cancel order …?" | không có vi phạm mới ngoài `a11y-known.json` |
| TC-20 | unit | `changeStatus` theo bảng quyết định | mock repository + `ProductStockService` + clock giả | 25 ca (từ, sang); `getById` null; `status` null / "LOST" | ca hợp lệ: gọi `changeStatusIf(id, {từ}, sang, now, STORE nếu huỷ)` 1 lần; huỷ thì `increase` đúng từng dòng (sizeId tăng dần, bỏ size null), ca khác không gọi `increase`; ca lỗi: đúng message §5.6, không gọi `changeStatusIf`; 404 / "Invalid status." đúng thứ tự §5.4 |
| TC-21 | unit | Thua khi đổi đồng thời | mock: `changeStatusIf` trả 0, `lockStatus` trả lần lượt CANCELLED / CONFIRMED | `changeStatus(id, CONFIRMED)` | lần 1: "Can't change this order from Cancelled to Confirmed."; lần 2: "This order is already Confirmed."; không gọi `increase` |
| TC-22 | unit | `statusCount` + `adminList` | mock | repository trả `{PLACED: 2, DELIVERED: 1}`; `adminList` trang có 2 đơn | count: đủ 6 khoá, `ALL` 3, các trạng thái khác 0; `adminList` dùng `pageQuery`, không gọi `listByOrders` (danh sách không kèm items) |

## 10. Tiêu chí hoàn thành

- [x] Mọi TC ở §9 pass (pha thường, `@stock`, `@reset`; unit)
- [x] `mvn test`, `pnpm build`, `pnpm lint` (frontend + automation), `pnpm check:tags` xanh
- [x] Spec lát trước sửa theo §7.1 mục 5 vẫn xanh (`dat-hang`, `don-cua-toi`)
- [x] Smoke `api` + `chromium` xanh
- [x] Có `docs/chuc-nang/quan-ly-don-hang.md`

## 11. Rủi ro / câu hỏi mở

1. **Bảng chuyển trạng thái chặt** (§3): không nhảy bước, không lùi, đơn đã "Shipped" không huỷ được, không đưa về "Order Placed". Bạn đồng ý không? (Nếu muốn cho huỷ cả đơn Shipped — ví dụ khách từ chối nhận — thì thêm `SHIPPING → CANCELLED` có hoàn kho.)
2. **Lưu mốc thời gian bằng 4 cột** trên `shop_order` (`confirmed_time`, `shipped_time`, `delivered_time`, `cancelled_by`) thay cho bảng lịch sử riêng. Đơn giản, đủ cho Timeline và dashboard, nhưng **không ghi ai đổi**. Bạn có cần bảng lịch sử (ai, lúc nào, từ → sang) không?
3. **Test quyền "chỉ VIEW" (TC-10)**: chưa có API gán chức vụ cho tài khoản, nên test tạm cấp VIEW cho chức vụ "No Access" rồi thu hồi. Việc này đổi quyền dùng chung, nên đặt ở pha `@reset` (một worker, chạy riêng, chỉ project `api`). Bạn đồng ý, hay bỏ TC-10 (phần ẩn nút theo quyền chỉ review code)?
4. **Nhóm sidebar mới "Sales"** cho "Orders" (thay vì để chung nhóm "Catalog" với "Products"). Lát `dashboard-giay` có thể đặt thêm vào nhóm này. Đồng ý không?
5. **Field mới có mặt ở mọi response đơn** (§5): spec của `dat-hang` / `don-cua-toi` phải sửa phần so sánh (§7.1 mục 5). Đây là đổi hợp đồng đã merge nhưng chỉ **thêm** field (không phá client), nên commit không đánh `!`.
6. Số đơn chờ ở sidebar (TC-17) là số toàn cục, dễ bị test song song làm lệch; test so với `statusCount()` đọc lại chứ không so số cố định.
7. Phân công: agy (`gemini-4-neon-high`) code §7.2 + §8 qua Orca, Claude review theo checklist `backend/AGENTS.md` / `frontend/AGENTS.md` và chạy toàn bộ E2E. Hướng dẫn Orca ở `.claude/skills/cook/references/orca.md` còn trỏ đường dẫn / tài khoản dự án cũ (`DoAn`, `downbeat`); lúc cook sẽ dùng đường dẫn repo NikeShoes và `admin@nike.local`.

## 12. Nhật ký thực hiện (do /cook và /doc-chuc-nang ghi — nối các phiên A/B/C)

| Thời điểm | Sự kiện |
|---|---|
| 2026-12-12 | Lập plan (draft). Người dùng chốt: Claude plan + test, agy `gemini-4-neon-high` code BE + FE qua Orca, làm trước `dashboard-giay` |
| 2026-12-12 | Người dùng duyệt → approved. §11 theo đề xuất mặc định của plan (bảng chuyển trạng thái chặt, 4 cột mốc, TC-10 ở pha `@reset`, nhóm sidebar "Sales") |
| 2026-12-12 | /cook phiên A: status → in-progress. Preflight: Docker `nike-mysql` / `nike-minio` healthy, backend :9500 200, Orca 1.4.232 sẵn sàng. File bẩn sẵn có: `plan/README.md` (thêm dòng lát), `plan/quan-ly-don-hang.md` (chưa track) |
| 2026-12-12 | Spec nghiệm thu xong (Claude): `api/OrderAdminApi.js`, `api/PermissionApi.js`, `data/order-admin.js`, `pages/AdminOrderListPage.js`, `pages/AdminOrderDetailPage.js`, `utils/contexts.js` (mở context thứ hai cùng cấu hình project), fixture + `AdminLayout.pendingOrders`; `tests/api/quan-ly-don-hang.api.spec.js` (TC-04 pha thường; TC-01 → TC-03, TC-05 → TC-09 `@stock`, TC-07 tách 25 test data-driven; TC-10 `@reset`), `tests/admin/quan-ly-don-hang.spec.js` (TC-16a/b pha thường; TC-11 → TC-15, TC-17 `@stock`), TC-18 ở `e2e-flows`, TC-19 ở `a11y`. Lint 0 lỗi, `check:tags` 0 lỗi, `--list` nạp được cả 3 pha |
| 2026-12-12 | Lệch plan (spec): (1) size riêng đổi khỏi đề xuất §7.1 — Nike V5 RNR / S.T. Dynamite / AJ1 Lola Bunny bị `quan-ly-giay` lưu cả sản phẩm (`product/update` ghi đè tồn mọi size) → dùng Nike Zoom Fly 6 (17xx, trừ 1705) cho API, Nike Alphafly 4 (14xx) cho giao diện; (2) TC-11 đặt `receiverName` = "QA Orders" để cột Customer hiện đúng chữ plan ghi (mặc định `orderBody` là "Customer One"); (3) TC-16 tách 16a (noaccess) / 16b (admin) vì khác storageState; (4) TC-17 so badge với response `status-count` (không từ khoá) mà sidebar vừa nhận, không so số đọc riêng — tránh lệch do test song song (§11 câu 6); (5) TC-10 kiểm thêm dòng `resource` SHOP_ORDER đúng §4; TC-18 / TC-19 bỏ mobile-chrome (quản trị chỉ desktop). Sửa spec lát trước theo §7.1 mục 5: `dat-hang.api` (`normalizeOrder` kiểm 4 field null), `don-cua-toi.api` TC-03 (`cancelledBy` "CUSTOMER"), TC-07 (4 field null). Không spec nào khẳng định danh sách nhóm sidebar → không phải sửa |
| 2026-12-12 | Task backend cho agy: `plan/tasks/quan-ly-don-hang-be.md` |
| 2026-12-12 | Backend xong (agy): migration `V4__shop_order_admin.sql` (Flyway v4), jOOQ codegen, `ShopOrder`, `ShopOrderRepository`, `ShopOrderService`, `ShopOrderAdminController`, `ShopOrderServiceTest` (TC-20→TC-22). Nghiệm thu: `mvn test -pl business -am` 77/77 (ShopOrderServiceTest 15/15); Playwright API: pha thường 1/1, `@stock` 56/56 (`quan-ly-don-hang`, `dat-hang`, `don-cua-toi`), `@reset` 1/1 |
| 2026-12-12 | Orca: đăng ký repo NikeShoes; Claude không chạy trong terminal Orca nên tạo terminal điều phối `term_6bd57cb2-9b07-4138-be04-0ff14fbc11ff` (tiêu đề "COORD claude quan-ly-don-hang") làm `--from` / `check --terminal`; run `run_2f4810715829`. Backend giao agy `gemini-4-neon-high` (dispatch `ctx_2192dda5a9ca`), `worker_done` succeeded sau ~8 phút, đã release. Phiên B dùng lại run + terminal điều phối này (còn sống thì `--from` handle trên; mất thì tạo terminal mới rồi `run-create` lại) |
| 2026-12-12 | Claude review backend theo `backend/AGENTS.md`: V4 idempotent đúng §4; `ShopOrder` 4 field + `customerName/Email` NON_NULL + `TRANSITIONS` / `LABELS`; repository `adminCondition` chỉ tham chiếu `SHOP_ORDER` (email qua `DSL.exists`), `changeStatusIf` thay `cancelIfStatus`; controller `checkPermission` dòng đầu. Lệch nhỏ chấp nhận: thua race thì khoá đọc lại trạng thái, nếu bước chuyển vẫn hợp lệ từ trạng thái mới (thực tế chỉ có huỷ: đơn vừa sang Confirmed vẫn huỷ được) thì UPDATE lại thay vì báo lỗi — §5.4 bước 5 không chặn trường hợp này; ca còn lại báo "already / can't change" theo trạng thái mới đúng plan |
| 2026-12-12 | Claude tự chạy lại: `mvn -pl business -am test` 77 test, 0 lỗi (ShopOrderServiceTest có TC-20 → TC-22); backend :9500 đã áp V4. API lát: pha thường 1/1, `@stock` 56/56 (gồm `dat-hang.api`, `don-cua-toi.api` đã sửa), `@reset` 1/1. `pnpm test:api` toàn bộ: 147 + 68 + 4 passed. **phiên A xong** |
| 2026-12-12 | /cook phiên B: task frontend `plan/tasks/quan-ly-don-hang-fe.md`; giao agy `gemini-4-neon-high` qua run `run_2f4810715829`, `--from` terminal điều phối cũ, dispatch `ctx_81e690efebff` |
| 2026-12-12 | Preflight thiếu: backend :9500 đang tắt khi giao việc → agy escalation, Claude chạy `backend-restart.sh` (200) rồi reply. Frontend xong (agy, `worker_done` sau ~8 phút, đã release): `lib/types/shop-order.ts`, `api.gen.ts`, `lib/shop/order-status.ts` (+`nextStatus`, `nextActionLabel`, `storeCanCancel`, `formatAdminDate`), `lib/admin-order-search.ts` (schema URL + nhớ bộ lọc cho breadcrumb), `lib/axios/shop-order-admin.ts`, `lib/tanstack/options/shop-order-admin.ts` (toast / invalidate qua `meta`), `components/admin/order/*` (8 file), `routes/admin/orders.index.tsx`, `orders.$code.tsx`, sidebar (`admin-main.tsx` thêm `badge`, mục đang mở khớp cả route con; `admin-sidebar.tsx` nhóm "Sales"), `shop/order/order-detail-page.tsx` ("Cancelled by Nike on …") |
| 2026-12-12 | Claude review frontend theo `frontend/AGENTS.md`: chuỗi / testid đúng §6, HTTP qua `axiosInstance`, toast + invalidate ở `meta` mutation, sidebar không gọi `status-count` khi thiếu quyền. Lệch nhỏ chấp nhận: (1) danh sách tự dựng `Table` + phân trang 10 dòng thay `DataTableAdvanced` (tab bao quanh bảng, phân trang theo `?page=`); (2) lỗi tải chi tiết dùng `AdminListError` (có nút thử lại) thay `AdminLoadError` (component đó dành cho lỗi tải tài khoản); (3) Timeline đơn chưa huỷ luôn hiện đủ 4 bước, bước chưa tới mờ "—" (đúng §6.3) |
| 2026-12-12 | Nghiệm thu Claude tự chạy: `pnpm build` xanh, `pnpm lint` 0 error (1 warning sẵn có ở `data-table-advanced.tsx`). Headless chromium: pha thường 19/19 (`admin/quan-ly-don-hang` + `a11y/kiem-thu-giao-dien` gồm TC-19), `@stock` 21/21 (`admin/quan-ly-don-hang`, `e2e-flows/kiem-thu-hoi-quy` gồm TC-18, a11y). Smoke api + chromium: 49 passed / 5 skipped + `@stock` 18 passed. Headed slowMo 400: 6/6 + 10/10 + TC-18 5/5; ảnh tài liệu 10 file ở `docs/chuc-nang/img/quan-ly-don-hang/` (01 → 07, 09 → 11). **phiên B xong** |
| 2026-12-12 | /doc-chuc-nang phiên C: viết `docs/chuc-nang/quan-ly-don-hang.md` (10 ảnh), status → done, commit + push `feature/quan-ly-don-hang` + mở PR vào `main`. 22/22 TC pass |
