---
title: Đơn của tôi — danh sách /orders, chi tiết /orders/$code, khách tự huỷ đơn chưa xử lý (hoàn kho)
slug: don-cua-toi
status: done   # draft → approved → in-progress → done | blocked
dot: plan/thiet-ke-giay.md §1 (lịch sử đơn, huỷ đơn chưa giao), §4 quy tắc huỷ + hoàn kho, §5 "Đơn hàng" (`my-list`, `get`, `cancel`), §9 lát 2.4; plan/dat-hang.md §1 (bảng tách lát)
module_be: business       # business.shoporder (thêm myList, cancel) + business.product.service.ProductStockService (increase) + testsupport (order-status)
resource_code: —          # API của khách đã đăng nhập, chỉ thấy đơn của mình; không thêm resource (SHOP_ORDER để lát quan-ly-don-hang)
created: 2026-12-01
approved: 2026-12-01
---

# Đơn của tôi

## 1. Mục tiêu và phạm vi

Khách đã đăng nhập mở **"Orders"** từ menu tài khoản để xem mọi đơn mình đã đặt, đơn mới nhất trước. Bấm vào một đơn để xem chi tiết: trạng thái, ngày đặt, giao tới, các dòng hàng, tổng tiền. Đơn còn **"Order Placed"** (chưa được cửa hàng xác nhận) có nút **"Cancel Order"**. Huỷ thì đơn chuyển "Cancelled" và **số lượng của từng dòng được cộng trả lại kho** ngay trong một transaction.

| Có làm | Không làm (để plan khác) |
|---|---|
| Migration `V<n>`: thêm cột `shop_order.cancelled_time` | Lý do huỷ, huỷ một phần đơn, đổi / trả hàng |
| `GET /shop-order/my-list` (phân trang, kèm dòng hàng để hiện ảnh nhỏ), `POST /shop-order/cancel/{id}` (hoàn kho, chống huỷ hai lần đồng thời); `get` trả thêm `cancelledTime` | Quản trị đổi trạng thái đơn (lát `quan-ly-don-hang`); đơn payOS `PENDING_PAYMENT` (lát `thanh-toan-payos` sẽ tự thêm vào danh sách được huỷ) |
| `POST /test-support/order-status` (đặt trạng thái đơn để test các trạng thái chưa có giao diện quản trị, chỉ profile local / test) | Email / thông báo khi huỷ |
| Trang `/orders` (thẻ đơn, "Load More", rỗng, lỗi), `/orders/$code` (tiến trình trạng thái, huỷ có xác nhận), mục "Orders" ở menu tài khoản (desktop + mobile), link "View Order" ở trang xác nhận đặt hàng | Lọc / tìm đơn theo trạng thái, theo mã |
| `automation/`: `OrderApi.myList / cancel`, `TestSupportApi.setOrderStatus`, tài khoản khách tạo mới cho từng test (cô lập số đơn), page object `OrdersPage` + `OrderDetailPage`; nối luồng `e2e-flows` (đặt → xem → huỷ → kho trả lại); quét a11y 2 trang | |

## 2. Tác nhân và phân quyền

| Tác nhân | Quyền | Ghi chú |
|---|---|---|
| Người đã đăng nhập (mọi chức vụ) | `my-list`, `get`, `cancel` **trên đơn của mình** | Không `checkPermission`. Đơn của người khác: `get` / `cancel` → 404 "Order not found." (không lộ đơn có tồn tại hay không) |
| Chưa đăng nhập | — | API 401 "Please sign in". Giao diện `/orders`, `/orders/$code` → `/signin?redirect=<đường dẫn>` |
| Operator (`admin@nike.local`) | `POST /test-support/order-status` | Như `test-support/stock`: controller chỉ có ở profile local / test |

## 3. Luồng nghiệp vụ

**Luồng chính: xem và huỷ đơn**
1. Khách đăng nhập, bấm "Hi, <tên>" → **Orders** → `/orders`. Trang hiện các thẻ đơn mới nhất trước. Mỗi thẻ có: ngày đặt "Dec 1, 2026", mã "DH2612010012", trạng thái "Order Placed", tối đa 4 ảnh nhỏ (+ "+2" nếu nhiều hơn), "3 items · 7.519.000 ₫", và link "View Order".
2. Bấm "View Order" → `/orders/DH2612010012`. Trang có: tiến trình 4 bước "Order Placed → Confirmed → Shipped → Delivered" (bước 1 đang sáng), giao tới, các dòng, tổng, "Cash on Delivery", và nút **Cancel Order**.
3. Bấm "Cancel Order" → hộp "Cancel this order?" ("Your items will be returned to stock. This can't be undone.") → bấm **Cancel Order**.
4. `POST /shop-order/cancel/{id}` → server chuyển đơn `PLACED → CANCELLED` có điều kiện, cộng trả tồn kho từng dòng, ghi `cancelled_time`. Toast "Order cancelled". Trang thay tiến trình bằng "Cancelled on Dec 1, 2026" và nút huỷ biến mất. Quay lại `/orders`: thẻ có trạng thái "Cancelled".

**Luồng thay thế**
- A1: đơn `CONFIRMED` / `SHIPPING` / `DELIVERED` → không có nút huỷ. Thay vào đó là dòng "This order can no longer be cancelled.". Tiến trình sáng tới bước tương ứng.
- A2: hơn 10 đơn → nút **Load More** tải thêm 10.
- A3: chưa có đơn → "You haven't placed any orders yet." + nút "Shop All Shoes" (`/w`).
- A4: từ trang xác nhận `/checkout/result/$code`, bấm link mới **"View Order"** → `/orders/$code`.
- A5: chưa đăng nhập mở `/orders/DH…` → `/signin?redirect=/orders/DH…` → đăng nhập xong quay lại đúng đơn.

**Ngoại lệ**
- E1: mã đơn không có hoặc của người khác → "Order Not Found" ("We couldn't find this order in your account.") + "Back to Orders".
- E2: lúc khách bấm huỷ thì đơn đã chuyển `CONFIRMED` (cửa hàng vừa xác nhận) → server 400 "This order can no longer be cancelled." → toast lỗi, trang tải lại đơn và nút huỷ biến mất.
- E3: bấm huỷ hai lần / hai tab cùng lúc → chỉ một lần thành công. Lần còn lại nhận 400 "This order has already been cancelled.". Kho chỉ được cộng một lần.
- E4: lỗi mạng khi tải → "Couldn't load your orders." / "Couldn't load your order." + "Try Again".

```mermaid
sequenceDiagram
  actor K as Khách
  participant FE as /orders/$code
  participant BE as ShopOrderService
  participant DB as MySQL
  K->>FE: Cancel Order → xác nhận
  FE->>BE: POST /shop-order/cancel/{id}
  BE->>DB: SELECT đơn (user_id = khách) → không có: 404
  BE->>DB: UPDATE shop_order SET status=CANCELLED, cancelled_time=now WHERE id=? AND status='PLACED'
  alt 0 dòng
    BE-->>FE: 400 already cancelled / can no longer be cancelled
  else 1 dòng
    BE->>DB: UPDATE product_size SET stock = stock + qty (từng dòng có size_id)
    BE-->>FE: đơn CANCELLED
  end
```

## 4. Cơ sở dữ liệu

Migration: `V<n>__shop_order_cancelled_time.sql`, với `n` là số tiếp theo lúc cook. Hiện chỉ có `V1__baseline.sql` nên nếu cook lát này đầu tiên thì là `V2`; lát `yeu-thich` cũng thêm migration, lát nào cook sau thì lấy số sau.

| Bảng | Cột | Kiểu | Ràng buộc / ghi chú |
|---|---|---|---|
| `shop_order` | `cancelled_time` | DATETIME NULL | Ghi lúc huỷ. MySQL 8 không có `ADD COLUMN IF NOT EXISTS`, nên viết idempotent bằng cách kiểm `information_schema.COLUMNS` rồi chạy `PREPARE` / `EXECUTE` |

Không thêm index: `idx_shop_order_user (user_id, created_time)` đã phục vụ `my-list`.
Trạng thái (hằng trong `ShopOrder`): `PLACED` → `CONFIRMED` → `SHIPPING` → `DELIVERED`, hoặc `CANCELLED`. Lát này chỉ cho **khách** đi `PLACED → CANCELLED`. Các bước khác do lát `quan-ly-don-hang` làm; trong lúc chờ, test dùng `test-support/order-status`.
Hoàn kho: `UPDATE product_size SET stock = stock + ? WHERE id = ?` cho từng dòng có `size_id` khác null. Size đã bị xoá (`size_id` NULL do FK `SET NULL`) thì bỏ qua dòng đó. Sản phẩm đang ẩn vẫn được cộng kho.

## 5. Hợp đồng API (cố định — nguồn sự thật cho cả BE và FE)

Entity `ShopOrder` thêm field `cancelledTime` (cột mới). `items` đã có.

### 5.1 `GET /api/shop-order/my-list?page=1&limit=10` — cần đăng nhập

Đơn có `user_id` = người gọi, sắp `created_time DESC, id DESC`. `page` mặc định 1, `limit` mặc định 10. Mỗi đơn **kèm `items`**: lấy bằng một truy vấn cho cả trang, không lặp N lần.
```json
{
  "total": 12,
  "page": 1,
  "items": [
    {
      "id": 31, "code": "DH2612010031", "userId": 40, "receiverName": "QA Orders", "phone": "0901234567",
      "address": "12 Nguyen Hue Street, Ben Nghe Ward, District 1, Ho Chi Minh City", "note": null,
      "itemCount": 3, "subtotal": 7519000, "shippingFee": 0, "total": 7519000, "paymentMethod": "COD",
      "status": "PLACED", "createdTime": "2026-12-01T10:15:00", "updatedTime": "2026-12-01T10:15:00", "cancelledTime": null,
      "items": [
        { "id": 51, "orderId": 31, "sizeId": 206, "productId": 2, "productSlug": "nike-dunk-low-retro",
          "productName": "Nike Dunk Low Retro", "productSubtitle": "Men's Shoes", "sizeLabel": "EU 42",
          "imageUrl": "http://localhost:9020/nike-public/products/nike-dunk-low-retro/1.webp",
          "unitPrice": 3519000, "quantity": 1, "lineTotal": 3519000 }
      ]
    }
  ]
}
```

### 5.2 `GET /api/shop-order/get?code=` — không đổi (plan `dat-hang` §5.2), chỉ thêm `cancelledTime`

### 5.3 `POST /api/shop-order/cancel/{id}` — cần đăng nhập, chỉ chủ đơn

Không có body. Response `result` = đơn sau khi huỷ, như `get`: `status` "CANCELLED", `cancelledTime` = `updatedTime` = thời điểm huỷ.
Thứ tự: đơn có và thuộc người gọi → `UPDATE … WHERE id = ? AND status IN ('PLACED')`. Nếu 0 dòng thì đọc lại đơn: đã `CANCELLED` → lỗi "already", còn lại → lỗi "can no longer". Nếu 1 dòng thì cộng kho từng dòng. Tất cả trong một `@Transactional`.

### 5.4 `POST /api/test-support/order-status` — operator, chỉ profile local / test

Request `{ "code": "DH2612010031", "status": "DELIVERED" }`. Đặt thẳng trạng thái, **không** đổi kho, không ghi `cancelled_time`. Response `result` = đơn (như `get` nhưng không kiểm chủ đơn).

### 5.5 Lỗi

| Tình huống | Endpoint | HTTP | Message (nguyên văn) |
|---|---|---|---|
| Không token / token sai | my-list, cancel | 401 | Please sign in / Invalid or tampered token |
| Đơn không có hoặc của người khác (kể cả admin gọi đơn của khách) | cancel | 404 | Order not found. |
| Đơn đã `CANCELLED` | cancel | 400 | This order has already been cancelled. |
| Đơn `CONFIRMED` / `SHIPPING` / `DELIVERED` | cancel | 400 | This order can no longer be cancelled. |
| `id` không phải số (`/cancel/abc`) | cancel | 400 | Invalid parameter: id (lỗi khung sẵn có, plan tieng-anh-cua-hang §5) |
| GET vào `cancel` | cancel | 405 | HTTP method not supported |
| Không phải operator | test-support/order-status | 403 | You don't have permission to perform this action. Path: /test-support/, Action: UPDATE |
| Mã không có | test-support/order-status | 404 | Order not found. |
| `status` không thuộc 5 trạng thái | test-support/order-status | 400 | Invalid status. |

## 6. Giao diện (chuỗi cố định — test E2E chọn theo đúng các chuỗi này)

### 6.1 Lối vào

- Menu tài khoản desktop (`account-menu.tsx`): thêm mục **"Orders"** (icon `Package`, testid `account-menu-orders`) phía trên "Admin" / "Sign Out".
- Menu mobile (`mobile-menu.tsx`), khi đã đăng nhập: thêm link **"Orders"** (icon `Package`) đứng đầu danh sách link nhỏ, trước "Favourites".
- Trang xác nhận `/checkout/result/$code`: dưới "Continue Shopping" thêm link chữ **"View Order"** → `/orders/<code>` (testid `order-view-link`).

### 6.2 `/orders`

- Route `routes/_shop/orders.index.tsx`, bắt đăng nhập ở `beforeLoad` như `/checkout`. `<title>` **"Orders | Nike"**. Khối giữa rộng tối đa 880px. H1 **"Orders"** (28px / 500).
- Danh sách `<ul aria-label="Orders">`. Mỗi `<li data-testid="order-card" data-order-code>` là một khối viền 1px bo 12px:
  - Hàng trên: ngày `MMM d, yyyy` (testid `order-card-date`, vd "Dec 1, 2026"), mã (testid `order-card-code`), trạng thái (testid `order-card-status`, chấm màu + chữ, xem bảng dưới).
  - Hàng ảnh: tối đa 4 ảnh 64×64 nền xám (`alt` = tên sản phẩm). Đơn có hơn 4 dòng thì ô cuối là "+<n>" (testid `order-card-more`).
  - Hàng dưới: "<itemCount> item(s) · <total>" (testid `order-card-summary`, 1 → "1 item"); bên phải là link **"View Order"** (aria-label "View order <mã>").
- Còn trang tiếp thì có nút **"Load More"** ở cuối (`useInfiniteQuery`). Đang tải thì nút thành "Loading…" và bị khoá.
- Rỗng (testid `orders-empty`): "You haven't placed any orders yet." + nút đen **"Shop All Shoes"** → `/w`.
- Đang tải: 3 khung xương thẻ (`orders-skeleton`, `aria-busy`). Lỗi: `SectionError` "Couldn't load your orders." + "Try Again".

| `status` | Chữ hiển thị | Màu chấm |
|---|---|---|
| `PLACED` | Order Placed | #707072 |
| `CONFIRMED` | Confirmed | #1151FF |
| `SHIPPING` | Shipped | #1151FF |
| `DELIVERED` | Delivered | #007D48 |
| `CANCELLED` | Cancelled | #D30005 |

### 6.3 `/orders/$code`

- Route `routes/_shop/orders.$code.tsx`, bắt đăng nhập. `<title>` **"Order <mã> | Nike"**. Link nhỏ **"‹ Back to Orders"** ở trên cùng.
- H1 **"Order DH2612010031"**. Dưới H1: "Placed on Dec 1, 2026" (testid `order-placed-date`) · trạng thái (testid `order-status`, chữ như bảng 6.2).
- **Tiến trình** (testid `order-progress`, `<ol aria-label="Order progress">`): 4 bước "Order Placed", "Confirmed", "Shipped", "Delivered". Bước đã qua hoặc đang ở thì tô đen, bước hiện tại có `aria-current="step"`. Đơn `CANCELLED` thì không có tiến trình, thay bằng hộp đỏ nhạt **"Cancelled on Dec 1, 2026"** (testid `order-cancelled-note`).
- Phần còn lại dùng lại component của trang xác nhận (`order-items`, `order-totals`, khối "Delivery Details", "Payment Method"), giữ nguyên testid (`order-receiver`, `order-item`, `order-total`…).
- `PLACED`: nút viền **"Cancel Order"** (testid `order-cancel`). Hộp `AlertDialog`: tiêu đề **"Cancel this order?"**, mô tả **"Your items will be returned to stock. This can't be undone."**, nút **"Keep Order"** và **"Cancel Order"** (đen; khi gửi thì đổi "Cancelling…" và bị khoá). Thành công: toast **"Order cancelled"**, cập nhật cache của `get` + `my-list`. Lỗi: toast nguyên văn rồi tải lại đơn.
- `CONFIRMED` / `SHIPPING` / `DELIVERED`: không có nút, có dòng xám **"This order can no longer be cancelled."** (testid `order-cancel-locked`).
- Không thấy: dùng lại `order-not-found` (H1 "Order Not Found", "We couldn't find this order in your account."), nhưng link đổi thành **"Back to Orders"** → `/orders`. Đang tải: `order-skeleton`. Lỗi khác: "Couldn't load your order." + "Try Again".

### 6.4 Mobile

Cùng bố cục một cột, lề 16px. Thẻ đơn: ảnh 56×56; "View Order" xuống dòng riêng, rộng hết thẻ. Tiến trình xếp dọc.

## 7. Việc backend + automation (Claude, phiên A)

### 7.1 Spec nghiệm thu (viết trước khi code)

1. `api/OrderApi.js` thêm `myList({ page, limit })`, `cancel(id)` (`id` là chuỗi bất kỳ để thử `abc`), `cancelWithGet(id)`. `api/TestSupportApi.js` thêm `setOrderStatus(code, status)`.
2. **Mới** `utils/accounts.js` (hoặc thêm vào `data/accounts.js` nếu hợp hơn): `newCustomer(api, testInfo)` đăng ký tài khoản `qa-orders-<project>-<số ngẫu nhiên>@nike.local` / `Admin@123`, tên "QA Orders", trả `{ email, password, token }`. Lý do: mỗi test có danh sách đơn riêng, không bị test `@stock` khác (khach1 / khach2) chen đơn vào.
3. `data/orders.js` thêm `ORDER_STATUS_LABEL` (bảng 6.2), `formatOrderDate(iso)` ("Dec 1, 2026").
4. Page object **mới**: `pages/OrdersPage.js` (`goto()`, `heading`, `cards`, `card(code)` → `date`, `code`, `status`, `thumbs`, `more`, `summary`, `view`; `loadMore`, `empty`, `shopAllShoes`, `error`, `tryAgain`, `skeleton`) và `pages/OrderDetailPage.js` (`goto(code)`, `heading`, `placedDate`, `status`, `progressSteps`, `currentStep`, `cancelledNote`, `cancelButton`, `cancelDialog` → `confirm`, `keep`; `cancelLocked`, `backToOrders`, `notFound`, cộng các locator dùng lại từ `OrderResultPage`). `fixtures/index.js` thêm hai fixture tương ứng. `pages/components/Header` (hoặc nơi đang có account menu) thêm `openOrders()`.
5. Spec (bọc cả file trong `test.describe('… @stock')`, vì test nào cũng tạo đơn):
   - `tests/api/don-cua-toi.api.spec.js`: TC-01 → TC-08.
   - `tests/account/don-cua-toi.spec.js`: TC-09 → TC-15 (desktop), TC-16 (mobile-chrome).
   - `tests/e2e-flows/kiem-thu-hoi-quy.spec.js`: thêm TC-17 (luồng mới).
   - `tests/a11y/kiem-thu-giao-dien.spec.js`: thêm TC-18.
6. `data/shop-routes.json`: không thêm `/orders` (trang bắt đăng nhập). Quét chữ tiếng Việt của hai trang nằm trong TC-09 / TC-10.

### 7.2 Backend

1. Migration `V<n>__shop_order_cancelled_time.sql` (§4) → restart → `mvn package` sinh lại jOOQ. Thêm `cancelledTime` vào POJO `ShopOrder` nếu POJO viết tay.
2. `ShopOrder`: hằng `STATUS_CONFIRMED`, `STATUS_SHIPPING`, `STATUS_DELIVERED`, `STATUS_CANCELLED`, `STATUSES`, `CANCELLABLE = Set.of(STATUS_PLACED)`.
3. `ShopOrderRepository`: `listByUser(userId, pageable)`, `countByUser(userId)` (dùng `getListByCriteria` / `getCountWithCriteria`), `cancelIfStatus(id, Set<String> from, LocalDateTime now)` trả số dòng, `updateStatus(id, status)`. `ShopOrderItemRepository.listByOrders(List<Integer>)` (`fetchGroups`).
4. `ProductStockService.increase(sizeId, quantity)` (`UPDATE … SET stock = stock + ?`).
5. `ShopOrderService`: `myList(userId, pageable)` (`pageQuery` rồi gắn `items` theo lô), `cancel(userId, id)` (`@Transactional`, §5.3), `setStatus(code, status)` (cho test-support). Hằng message: `ALREADY_CANCELLED`, `CANNOT_CANCEL`, `INVALID_STATUS`.
6. `ShopOrderController`: `GET my-list`, `POST cancel/{id}`. `TestSupportController`: `POST order-status` (`checkPermission(principal, URI, "UPDATE")` như `stock`).
7. Unit test: `ShopOrderServiceTest` thêm TC-19, TC-20.

## 8. Việc frontend (Claude, phiên B)

1. `pnpm api:types`. `src/lib/types/order.ts` thêm `cancelledTime`, kiểu `OrderStatus`. `src/lib/axios/order.ts` thêm `getMyOrders(page)`, `cancelOrder(id)`. `src/lib/tanstack/options/order.ts` thêm `myOrdersInfiniteQueryOptions`, `cancelOrderMutationOptions` (thành công thì `setQueryData` cho `get` và invalidate `my-list`).
2. **Mới** `src/lib/shop/order-status.ts`: nhãn, màu, `progressIndex(status)`, `canCancel(status)`, `formatOrderDate`.
3. Route **mới** `src/routes/_shop/orders.index.tsx`, `src/routes/_shop/orders.$code.tsx` (bắt đăng nhập như `checkout.index.tsx`).
4. Component **mới** ở `src/components/shop/order/`: `order-card.tsx`, `orders-list-page.tsx`, `order-detail-page.tsx`, `order-progress.tsx`, `order-status-label.tsx`, `cancel-order-dialog.tsx`. Sửa `order-not-found.tsx` (nhận prop link), `order-result-page.tsx` (link "View Order").
5. `account-menu.tsx`, `mobile-menu.tsx`: mục "Orders" (§6.1).

Component shadcn dùng: có sẵn `alert-dialog`, `skeleton`, `sonner`, `separator`; không cần thêm. Nút dùng `ShopButton` của cửa hàng.

## 9. Test case

Tiền điều kiện chung: "khách mới" = tài khoản do `newCustomer` tạo trong test (0 đơn). "đặt đơn" = `order.create(orderBody(items))` bằng token khách đó, trước đó `setStock` các size dùng tới về 20. Giao diện: khách mới đăng nhập qua `/signin` bằng `SignInPage`. Không ghi project = chromium, firefox, webkit; "mobile" = mobile-chrome. Size theo làn (`laneOf`) để các project không đụng nhau.

| ID | Loại | Mô tả | Tiền điều kiện | Bước | Kết quả mong đợi |
|---|---|---|---|---|---|
| TC-01 | api | Danh sách đơn của tôi `@smoke` | khách mới A đặt 3 đơn lần lượt: `[{206,1}]`, `[{206,1},{1906,2}]`, `[{1305,1}]`; khách mới B đặt 1 đơn | A `myList()`; A `myList({limit:2, page:2})`; B `myList()` | A: `total` 3, 3 đơn theo thứ tự đặt ngược (đơn 3, 2, 1), mỗi đơn có `items` đúng số dòng (1, 2, 1) và bằng `get(code).items`, `cancelledTime` null, không có đơn của B; trang 2 limit 2: `page` 2, 1 đơn (đơn 1); B: `total` 1 |
| TC-02 | api | Rỗng + chưa đăng nhập | khách mới | `myList()`; `myList()` không token; `myList()` token `abc.def.ghi` | `{ total: 0, page: 1, items: [] }`; 401 "Please sign in"; 401 "Invalid or tampered token" |
| TC-03 | api | Huỷ đơn, hoàn kho `@smoke` | khách mới; `setStock(1307, 20)`, `setStock(206, 20)` | đặt `[{1307,2},{206,1}]` → đọc tồn; `cancel(id)`; `get(code)`; `myList()`; đọc tồn | sau đặt: 1307 = 18, 206 = 19; `cancel`: 200, `status` "CANCELLED", `cancelledTime` khác null và = `updatedTime`, các field khác giữ nguyên; `get` giống hệt `cancel`; `myList` có trạng thái CANCELLED; tồn 1307 = 20, 206 = 20 |
| TC-04 | api | Luật huỷ | khách mới A có 4 đơn; khách mới B | huỷ đơn 1 hai lần; `setOrderStatus` đơn 2 CONFIRMED, đơn 3 SHIPPING, đơn 4 DELIVERED rồi huỷ từng đơn; B huỷ đơn của A (đặt mới, đang PLACED); admin huỷ đơn đó; `cancel(999999)`; `cancel("abc")`; không token; `cancelWithGet` | lần 2: 400 "This order has already been cancelled."; CONFIRMED / SHIPPING / DELIVERED: 400 "This order can no longer be cancelled."; B và admin: 404 "Order not found."; đơn vẫn PLACED; 999999: 404 "Order not found."; "abc": 400 "Invalid parameter: id"; không token: 401 "Please sign in"; GET: 405 "HTTP method not supported"; tồn chỉ được cộng một lần (đơn 1) |
| TC-05 | api | Huỷ đồng thời | khách mới; `setStock(1308, 20)` | đặt `[{1308,3}]`; 3 request `cancel(id)` cùng lúc (`Promise.all`); 3 vòng | mỗi vòng: đúng 1 × 200, 2 × 400 "This order has already been cancelled."; tồn 1308 = 20 sau mỗi vòng (không thành 23 / 26) |
| TC-06 | api | Huỷ không đụng đơn khác + đặt lại được | khách mới; `setStock(1306, 1)` | đặt `[{1306,1}]` (tồn 0); khách mới khác đặt `[{1306,1}]` → lỗi; huỷ đơn đầu; khách kia đặt lại | lần đặt thứ hai: 400 "Nike Revolution 8 (EU 42) is sold out. Please update your bag."; sau huỷ tồn 1306 = 1; đặt lại: 200, tồn 0 |
| TC-07 | api | `test-support/order-status` | khách mới có 1 đơn | admin `setOrderStatus(code, "DELIVERED")`; khach1 gọi; không token; mã "DH0000000000"; `status "LOST"`; admin đặt lại "PLACED" | admin: 200, `status` DELIVERED, tồn không đổi, `cancelledTime` null; khach1: 403 "… Path: /test-support/, Action: UPDATE"; không token: 401; mã sai: 404 "Order not found."; LOST: 400 "Invalid status."; đặt lại PLACED: huỷ được (200) |
| TC-08 | api | Phân trang nhiều đơn | khách mới; 12 đơn `[{2401..2412 theo làn, 1}]` | `myList()`; `myList({page:2})`; `myList({page:3})` | trang 1: `total` 12, 10 đơn; trang 2: 2 đơn; trang 3: `items` []; 12 mã khác nhau, không trùng giữa các trang |
| TC-09 | e2e | Vào Orders từ menu, xem thẻ đơn `@smoke` | khách mới đặt 2 đơn: `[{206,1},{1906,2}]` và 5 dòng (6 size khác nhau, mỗi size 1 đôi) | đăng nhập; mở menu "Hi, QA Orders" → "Orders" | URL `/orders`, `<title>` "Orders \| Nike", H1 "Orders"; 2 `order-card`, đơn 5 dòng đứng đầu; thẻ 1: `order-card-date` = `formatOrderDate(createdTime)`, `order-card-code` đúng, "Order Placed", 4 ảnh + `order-card-more` "+2", summary "6 items · <total>"; thẻ 2: 2 ảnh, "3 items · 7.519.000 ₫"; không có "Load More"; `findVietnamese(main)` rỗng; không `pageerror` |
| TC-10 | e2e | Chi tiết + huỷ đơn `@smoke` | khách mới; `setStock(<size làn>, 20)`; đặt `[{size,2}]` | từ `/orders` bấm "View Order"; đọc trang; bấm "Cancel Order" → "Keep Order"; bấm lại → "Cancel Order"; về "Back to Orders"; đọc tồn qua API | URL `/orders/<code>`, `<title>` "Order <code> \| Nike", H1 "Order <code>", "Placed on …"; `order-progress` 4 bước, bước "Order Placed" `aria-current="step"`; giao tới / dòng / tổng / "Cash on Delivery" đúng đơn; Keep Order: không có request `cancel`, nút vẫn còn; Cancel Order: đúng 1 request `POST …/cancel/<id>`, toast "Order cancelled", `order-status` "Cancelled", `order-cancelled-note` "Cancelled on <ngày>", không còn `order-progress` và `order-cancel`; `/orders`: thẻ "Cancelled"; tồn size = 20 |
| TC-11 | e2e | Đơn không huỷ được + lỗi huỷ do đổi trạng thái | khách mới có 2 đơn PLACED; API đặt đơn 1 SHIPPING | mở đơn 1; mở đơn 2, sau đó API đặt đơn 2 CONFIRMED, rồi bấm "Cancel Order" → xác nhận | đơn 1: `order-status` "Shipped", bước "Shipped" `aria-current`, 3 bước đầu tô đen, `order-cancel-locked` "This order can no longer be cancelled.", không có `order-cancel`; đơn 2: toast "This order can no longer be cancelled.", trang tải lại: "Confirmed", không còn nút huỷ |
| TC-12 | e2e | Rỗng + bắt đăng nhập | khách mới (0 đơn), chưa đăng nhập | mở `/orders` → đăng nhập ở `/signin`; bấm "Shop All Shoes" | `/signin?redirect=/orders` → sau đăng nhập URL `/orders`; `orders-empty` "You haven't placed any orders yet."; "Shop All Shoes" → `/w` |
| TC-13 | e2e | Không thấy đơn | khach1 có 1 đơn; khách mới B đăng nhập | B mở `/orders/<mã của khach1>`; mở `/orders/DH0000000000`; bấm "Back to Orders" | cả hai: H1 "Order Not Found", "We couldn't find this order in your account."; link "Back to Orders" → `/orders` |
| TC-14 | e2e | Load More | khách mới; 12 đơn (API) | mở `/orders`; bấm "Load More" | 10 thẻ, có "Load More"; sau bấm: 12 thẻ, không còn "Load More"; đúng 2 request `my-list` (`page=1`, `page=2`) |
| TC-15 | e2e | Từ trang xác nhận sang chi tiết | khách mới đăng nhập, giỏ 1 dòng | đặt hàng qua `/checkout`; ở trang xác nhận bấm "View Order" | URL `/orders/<code>`, H1 "Order <code>", "Order Placed", có "Cancel Order" |
| TC-16 | e2e | Mobile | mobile; khách mới có 1 đơn | mở menu ☰ → "Orders"; "View Order"; huỷ đơn | menu có link "Orders"; thẻ hiện "View Order" rộng hết thẻ; tiến trình xếp dọc; huỷ thành công, toast "Order cancelled" |
| TC-17 | e2e | Luồng xuyên suốt: đặt → xem → huỷ → kho trả lại (`e2e-flows`, `@flow`) | khách mới; `setStock(<size làn>, 1)` | thêm size vào giỏ ở `/t/…` → checkout → đặt; ở `/t/…` size đó mờ ("sold out"); "View Order" → huỷ; F5 `/t/…` | sau đặt: nút size `aria-disabled`; sau huỷ: size bấm được, API `stock` 1; `my-list` có đơn CANCELLED |
| TC-18 | e2e | a11y `/orders` + `/orders/$code` (bổ sung `kiem-thu-giao-dien`) | chromium + mobile; khách mới 1 đơn | quét axe WCAG 2.1 AA hai trang, kể cả lúc mở hộp "Cancel this order?" | không có vi phạm mới ngoài `a11y-known.json` |
| TC-19 | unit | `cancel` | mock repository + `ProductStockService` | đơn của người khác; `cancelIfStatus` trả 0 với đơn CANCELLED / DELIVERED; trả 1 với 3 dòng (1 dòng `sizeId` null) | 404 "Order not found." và không gọi update; đúng 2 message §5.5, không gọi `increase`; 1 dòng: `increase` gọi 2 lần đúng (sizeId, quantity), bỏ dòng null, trả đơn đọc lại |
| TC-20 | unit | `myList` gắn dòng theo lô | mock | 3 đơn, `listByOrders` trả map | `listByOrders` gọi đúng 1 lần với 3 id; mỗi đơn có `items` đúng nhóm; trang rỗng thì không gọi `listByOrders` |

## 10. Tiêu chí hoàn thành

- [x] Mọi TC ở §9 pass (pha `@stock`; unit)
- [x] `mvn test`, `pnpm build`, `pnpm lint` (frontend + automation), `pnpm check:tags` xanh
- [x] Smoke `api` + `chromium` xanh
- [x] Có `docs/chuc-nang/don-cua-toi.md`

## 11. Rủi ro / câu hỏi mở

1. **Chỉ huỷ được đơn `PLACED`** (thiết kế tổng nói `PENDING_PAYMENT` / `PLACED`; payOS chưa làm nên lát `thanh-toan-payos` tự thêm `PENDING_PAYMENT`). Bạn đồng ý không?
2. **Cần `test-support/order-status`** để test các trạng thái `CONFIRMED` / `SHIPPING` / `DELIVERED` trước khi có lát `quan-ly-don-hang`. Endpoint chỉ có ở profile local / test. Bạn đồng ý không?
3. Danh sách đơn không có lọc theo trạng thái (nike.com cũng chỉ là một danh sách). Bạn có cần thêm tab "All / In Progress / Completed / Cancelled" không?
4. Ngày hiển thị kiểu tiếng Anh "Dec 1, 2026" (D6 chữ giao diện tiếng Anh). Giờ server là giờ Việt Nam; FE hiện nguyên ngày của `createdTime`, không đổi múi giờ.
5. Thêm migration (`cancelled_time`), nên lát nào cook trước giữa `don-cua-toi` và `yeu-thich` sẽ lấy `V2`. Cook xong thì ghi số thật vào §12.

## 12. Nhật ký thực hiện (do /cook và /doc-chuc-nang ghi — nối các phiên A/B/C)

| Thời điểm | Sự kiện |
|---|---|
| 2026-12-01 | Lập plan (draft) |
| 2026-12-01 | Người dùng duyệt → approved. §11 theo đề xuất mặc định của plan |
| 2026-12-12 | `/cook` phiên A bắt đầu → `in-progress`. Preflight: Docker `nike-mysql` / `nike-minio` chạy, backend :9500 200. File bẩn có sẵn: `CLAUDE.md`, `plan/README.md` (sửa từ trước), `plan/don-cua-toi.md` (chưa commit). Nhánh hiện tại `fix/reset-pha-rieng` (không đổi nhánh) |
| 2026-12-12 | Spec nghiệm thu viết trước khi code: `tests/api/don-cua-toi.api.spec.js` (TC-01 → TC-08), `tests/account/don-cua-toi.spec.js` (TC-09 → TC-16), TC-17 thêm vào `tests/e2e-flows/kiem-thu-hoi-quy.spec.js` (describe `@stock @flow`), TC-18 vào `tests/a11y/kiem-thu-giao-dien.spec.js` (describe mới `A11y đơn của tôi @a11y @stock`). Mới: `pages/OrdersPage.js`, `pages/OrderDetailPage.js` (kế thừa `OrderResultPage`), fixture `ordersPage` / `orderDetailPage`, `HeaderComponent.openOrders(name)` (desktop: menu "Hi, …" → "Orders"; mobile: ☰ → link "Orders"), `OrderResultPage.viewOrder` (`order-view-link`) + `notFoundBack` (link "Back to Orders" **trong** `order-not-found`), `OrderApi.myList / cancel / cancelWithGet`, `TestSupportApi.setOrderStatus(Ok)`, `data/orders.js` (`ORDER_STATUS_LABEL`, `ORDER_PROGRESS_STEPS`, `MY_ORDER_MESSAGES`, `formatOrderDate`, `itemsText`, `MY_ORDER_SIZES`). `newCustomer` đã có sẵn ở `utils/accounts.js` (mặc định `qa-orders-…`, "QA Orders") |
| 2026-12-12 | **Lệch §9 (dữ liệu test, không đổi hợp đồng):** size 206 / 1906 / 1305–1308 / 2401–2412 trong §9 đang bị `dat-hang.api.spec.js` đặt tồn + đếm chính xác cùng pha `@stock` (chạy song song) → dùng size riêng `MY_ORDER_SIZES` (marina 301–308, Victori One 1002–1009, atwo 2101–2111, Mercurial 2903–2907 theo làn cho TC-10, Spizike 2502–2505 theo làn cho TC-17, …; đã kiểm không spec `@stock` nào khác dùng, đều tồn 20 trong seed). Kết quả mong đợi tính từ `products.json` (`expectedOrder`, `soldOutMessage`) thay cho số ghi cứng 7.519.000 / "Nike Revolution 8 (EU 42)". TC-09: §9 ghi "5 dòng (6 size…)" nhưng kết quả mong đợi là 4 ảnh + "+2", "6 items" → làm đơn **6 dòng**, 6 sản phẩm khác nhau. TC-08 / TC-14: 12 đơn trên 11 size (size đầu dùng 2 lần), mã đơn vẫn khác nhau |
| 2026-12-12 | **Sửa §5.5 + TC-04:** `/cancel/abc` trả 400 **"Invalid parameter: id"** (handler chung `MethodArgumentTypeMismatchException`, quy ước đã chốt ở plan tieng-anh-cua-hang, `danh-sach-giay` test `Invalid parameter: page`), không phải "Invalid request" như plan ghi → sửa plan + spec theo quy ước chung, không đổi handler (đổi sẽ vỡ lát khác) |
| 2026-12-12 | **Spec lát trước:** `tests/api/dat-hang.api.spec.js` `normalizeOrder` bỏ thêm `cancelledTime` (và kiểm là `null`) vì §5.2 lát này thêm field vào `get` / `create` — trước khi sửa 5 test dat-hang đỏ do `toEqual` thừa field |
| 2026-12-12 | Backend: migration **`V3__shop_order_cancelled_time.sql`** (kiểm `information_schema` + `PREPARE`, Flyway đã áp v3) → jOOQ sinh lại `SHOP_ORDER.CANCELLED_TIME`. `ShopOrder`: hằng trạng thái, `STATUSES`, `CANCELLABLE = {PLACED}`, field `cancelledTime`. `ShopOrderRepository`: `listByUser` (created_time DESC, id DESC), `countByUser`, `cancelIfStatus` (UPDATE có điều kiện), `lockStatus` (`SELECT … FOR UPDATE` — đọc lại trạng thái mới nhất khi UPDATE đổi 0 dòng, tránh snapshot REPEATABLE READ báo nhầm "can no longer" ở TC-05), `updateStatus`. `ShopOrderItemRepository.listByOrders` (`fetchGroups`). `ProductSizeRepository.increaseStock` + `ProductStockService.increase`. `ShopOrderService.myList / cancel (@Transactional, cộng kho theo sizeId tăng dần, bỏ dòng size NULL) / setStatus`. `ShopOrderController`: `GET my-list`, `POST cancel/{id}`. `TestSupportController`: `POST order-status` (`checkPermission(…, "UPDATE")`) |
| 2026-12-12 | Tự review diff backend theo checklist `backend/AGENTS.md`: đạt (sửa 1 dòng trống thừa). `mvn test` module business: 73 test, 0 lỗi (ShopOrderServiceTest 11, gồm TC-19 ×3, TC-20 ×2). Restart OK. API lát: `don-cua-toi.api.spec.js` 8/8 xanh; `pnpm test:api` đủ 3 pha: 146 + 36 + 3 pass |
| 2026-12-12 | Ghi chú cho phiên B: TC-11 so **màu chữ tính được của từng `<li>`** trong `order-progress` (3 bước đầu cùng màu, bước 4 khác màu) → đặt class màu trên chính `<li>`. TC-16 cần "View Order" rộng > 80% thẻ và 4 `<li>` tiến trình xếp dọc cùng `x`. TC-13 bấm link "Back to Orders" nằm **trong** `order-not-found`. Card: ảnh là `<img alt=tên>` (ô "+n" không phải img). `order-card-status` / `order-status` chỉ chứa chữ (chấm màu không có text). Spec UI chưa chạy (chưa có frontend) |
| 2026-12-12 | **phiên A xong** |
| 2026-12-12 | `/cook` phiên B bắt đầu. `pnpm api:types` khớp type tay (`cancelledTime` nullable, `my-list`, `cancel/{id}`, `test-support/order-status`) |
| 2026-12-12 | Frontend: **lệch tên file §8 (không đổi hành vi):** dùng file domain có sẵn `lib/types/shop-order.ts`, `lib/axios/shop-order.ts` (`getMyShopOrders`, `cancelShopOrder`), `lib/tanstack/options/shop-order.ts` thay cho `order.ts` plan ghi. Key cache đổi thành `["shop-order","detail",code]` / `["shop-order","my-list"]` (tránh mã đơn trùng nhánh danh sách); `["shop-order"]` thêm vào `USER_SCOPED_KEYS` (xoá khi đổi tài khoản); đặt đơn cũng invalidate `my-list`. Huỷ: `onSuccess` `setQueryData` chi tiết, `onError` invalidate chi tiết, `meta` toast "Order cancelled" + invalidate `my-list`. Mới: `lib/shop/order-status.ts`, `components/shop/order/{order-card, orders-list-page, orders-skeleton, order-detail-page, order-progress, order-status-label, cancel-order-dialog, order-sections}.tsx` (`order-sections` = Delivery / Items / Totals tách từ trang xác nhận để dùng chung), routes `_shop/orders.index.tsx`, `_shop/orders.$code.tsx`. Sửa `order-not-found` (prop `back`), `order-result-page` (link `order-view-link`), `account-menu` (`account-menu-orders`), `mobile-menu` (link "Orders" khi đã đăng nhập). Không thêm component shadcn. Nút xác nhận huỷ không dùng `AlertDialogAction` (để hộp còn mở khi "Cancelling…"); hộp luôn mount để đơn đổi trạng thái không gỡ hộp đang mở |
| 2026-12-12 | Tự review diff theo checklist `frontend/AGENTS.md`: đạt. `pnpm build` xanh, `pnpm lint` 0 error (1 warning cũ `data-table-advanced`) |
| 2026-12-12 | E2E headless: `account/don-cua-toi.spec.js` chromium 11/11 (TC-16 skip đúng); TC-16 / TC-17 / TC-18 chromium + mobile-chrome 9/9; `checkout/dat-hang.spec.js` chromium 13/13 (trang xác nhận đã đổi). Smoke api + chromium: pha thường 49 pass (5 skip), pha stock 13 pass, pha reset không có test @smoke. Chạy `--headed` slowMo 400: chromium 12/12, mobile-chrome (TC-16, TC-17) 6/6. Ảnh tài liệu `docs/chuc-nang/img/don-cua-toi/` 01 → 09 (+ `09-luong-huy-don-mobile`). Không sửa spec ở phiên B |
| 2026-12-12 | **phiên B xong** |
| 2026-12-12 | `/doc-chuc-nang` xong → `done`. Tài liệu `docs/chuc-nang/don-cua-toi.md` (10 ảnh), 20/20 TC pass (JUnit 11, Playwright 18). Commit + push `fix/reset-pha-rieng`, PR vào `main` |
