# Đơn của tôi: danh sách /orders, chi tiết /orders/$code, khách tự huỷ đơn chưa xử lý (hoàn kho)

> Lát 2.4 · plan: [plan/don-cua-toi.md](../../plan/don-cua-toi.md) · module: `entity`, `business.shoporder`, `business.product` (hoàn kho), `business.testsupport`; `frontend/` (khu cửa hàng), `automation/`

## 1. Mục tiêu

Sau lát `dat-hang`, khách đặt xong chỉ thấy trang xác nhận một lần. Lát này cho khách **đã đăng nhập** mở mục **"Orders"** ở menu tài khoản để xem mọi đơn của mình (mới nhất trước), mở từng đơn để xem tiến trình, địa chỉ giao, các dòng hàng và tổng tiền. Đơn còn ở trạng thái **"Order Placed"** (cửa hàng chưa xác nhận) có nút **"Cancel Order"**; huỷ thì đơn chuyển "Cancelled" và số lượng của từng dòng được cộng trả lại kho ngay trong một transaction.

| Có làm | Không làm (để lát sau) |
|---|---|
| Migration `V3__shop_order_cancelled_time.sql`: cột `shop_order.cancelled_time` | Lý do huỷ, huỷ một phần, đổi / trả hàng |
| `GET /shop-order/my-list` (phân trang, kèm dòng hàng), `POST /shop-order/cancel/{id}` (hoàn kho, chống huỷ hai lần đồng thời); `get` trả thêm `cancelledTime` | Quản trị đổi trạng thái đơn (lát `quan-ly-don-hang`); huỷ đơn payOS `PENDING_PAYMENT` (lát `thanh-toan-payos`) |
| `POST /test-support/order-status` (đặt trạng thái đơn để test, chỉ profile local / test) | Email / thông báo khi huỷ |
| Trang `/orders`, `/orders/$code`, mục "Orders" ở menu desktop + mobile, link "View Order" ở trang xác nhận | Lọc / tìm đơn theo trạng thái hay mã |

## 2. Tác nhân và phân quyền

| Tác nhân | Quyền | Ghi chú |
|---|---|---|
| Người đã đăng nhập (mọi chức vụ) | `my-list`, `get`, `cancel` trên **đơn của mình** | Không `checkPermission`, không thêm `resource`. Đơn của người khác (kể cả admin gọi đơn của khách): `cancel` / `get` → 404 "Order not found." để không lộ đơn có tồn tại hay không |
| Chưa đăng nhập | — | API 401 "Please sign in"; giao diện `/orders`, `/orders/$code` → `/signin?redirect=<đường dẫn>` |
| Operator (`admin@nike.local`) | `POST /test-support/order-status` | Như `test-support/stock`: controller chỉ có ở profile local / test |

## 3. Luồng hoạt động

**Luồng chính: xem và huỷ đơn**
1. Khách bấm "Hi, <tên>" → **Orders** → `/orders`: các thẻ đơn mới nhất trước, mỗi thẻ có ngày đặt ("Dec 1, 2026"), mã `DH…`, trạng thái, tối đa 4 ảnh nhỏ (+ "+n" nếu nhiều hơn), "3 items · 7.519.000 ₫" và link "View Order".
2. Bấm "View Order" → `/orders/DH…`: tiến trình 4 bước "Order Placed → Confirmed → Shipped → Delivered", địa chỉ giao, các dòng, tổng, "Cash on Delivery" và nút **Cancel Order**.
3. Bấm "Cancel Order" → hộp "Cancel this order?" ("Your items will be returned to stock. This can't be undone.") → xác nhận.
4. `POST /shop-order/cancel/{id}` chuyển `PLACED → CANCELLED` có điều kiện, cộng trả tồn kho từng dòng, ghi `cancelled_time`. Toast "Order cancelled"; trang thay tiến trình bằng "Cancelled on <ngày>" và nút huỷ biến mất; `/orders` hiện thẻ "Cancelled".

**Luồng thay thế**
- Đơn `CONFIRMED` / `SHIPPING` / `DELIVERED`: không có nút huỷ, thay bằng dòng "This order can no longer be cancelled."; tiến trình sáng tới bước tương ứng.
- Hơn 10 đơn: nút **Load More** tải thêm 10 đơn.
- Chưa có đơn: "You haven't placed any orders yet." + nút "Shop All Shoes" (`/w`).
- Từ trang xác nhận `/checkout/result/$code` bấm link **"View Order"** → `/orders/$code`.
- Chưa đăng nhập mở `/orders/DH…` → `/signin?redirect=/orders/DH…` → đăng nhập xong quay lại đúng đơn.

**Ngoại lệ**
- Mã đơn không có hoặc của người khác: "Order Not Found" ("We couldn't find this order in your account.") + "Back to Orders".
- Lúc bấm huỷ thì đơn đã `CONFIRMED`: server 400 "This order can no longer be cancelled." → toast, trang tải lại và nút huỷ biến mất.
- Huỷ hai lần / hai tab cùng lúc: chỉ một lần thành công, lần còn lại 400 "This order has already been cancelled."; kho chỉ được cộng một lần.
- Lỗi mạng khi tải: "Couldn't load your orders." / "Couldn't load your order." + "Try Again".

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
    BE->>DB: SELECT … FOR UPDATE (đọc lại trạng thái mới nhất)
    BE-->>FE: 400 already cancelled / can no longer be cancelled
  else 1 dòng
    BE->>DB: UPDATE product_size SET stock = stock + qty (theo sizeId tăng dần)
    BE-->>FE: đơn CANCELLED
  end
```

## 4. Cơ sở dữ liệu

Migration [`V3__shop_order_cancelled_time.sql`](../../backend/app/src/main/resources/db/migration/V3__shop_order_cancelled_time.sql) (số `V3` vì `V2` đã dùng cho `favorite`). MySQL 8 không có `ADD COLUMN IF NOT EXISTS`, nên migration kiểm `information_schema.COLUMNS` rồi chạy `PREPARE` / `EXECUTE` để chạy lại không lỗi.

| Bảng | Cột | Kiểu | Ghi chú |
|---|---|---|---|
| `shop_order` | `cancelled_time` | DATETIME NULL | Ghi lúc huỷ, đặt sau `updated_time` |

Không thêm index: `idx_shop_order_user (user_id, created_time)` đã phục vụ `my-list`. Trạng thái là hằng trong entity `ShopOrder`: `PLACED` → `CONFIRMED` → `SHIPPING` → `DELIVERED`, hoặc `CANCELLED`; tập được huỷ `CANCELLABLE = {PLACED}`. Lát này chỉ cho khách đi `PLACED → CANCELLED`, các bước khác để lát `quan-ly-don-hang`.

Hoàn kho: `UPDATE product_size SET stock = stock + ? WHERE id = ?` cho từng dòng có `size_id`; dòng có size đã bị xoá (`size_id` NULL do FK `SET NULL`) thì bỏ qua; sản phẩm đang ẩn vẫn được cộng kho.

## 5. API

Prefix `/api`, response bọc `{ code, message, result }`. Controller: [`ShopOrderController`](../../backend/business/src/main/java/vn/aeoc/business/shoporder/controller/ShopOrderController.java), nghiệp vụ ở [`ShopOrderService`](../../backend/business/src/main/java/vn/aeoc/business/shoporder/service/ShopOrderService.java).

| Method | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/shop-order/my-list?page=1&limit=10` | Đơn của người gọi, `created_time DESC, id DESC`, trả `{ total, page, items }`; mỗi đơn kèm `items` (dòng hàng) lấy bằng **một truy vấn cho cả trang** (`fetchGroups`) |
| GET | `/shop-order/get?code=` | Như lát `dat-hang`, thêm `cancelledTime` |
| POST | `/shop-order/cancel/{id}` | Không body; trả đơn sau huỷ (`status` "CANCELLED", `cancelledTime` = `updatedTime`) |
| POST | `/test-support/order-status` | `{ code, status }` đặt thẳng trạng thái, không đổi kho, không ghi `cancelled_time`; chỉ operator, profile local / test |

| Tình huống | Endpoint | HTTP | Thông báo |
|---|---|---|---|
| Không token / token sai | my-list, cancel | 401 | Please sign in / Invalid or tampered token |
| Đơn không có hoặc của người khác | cancel | 404 | Order not found. |
| Đơn đã `CANCELLED` | cancel | 400 | This order has already been cancelled. |
| Đơn `CONFIRMED` / `SHIPPING` / `DELIVERED` | cancel | 400 | This order can no longer be cancelled. |
| `id` không phải số | cancel | 400 | Invalid parameter: id |
| GET vào `cancel` | cancel | 405 | HTTP method not supported |
| Không phải operator | order-status | 403 | You don't have permission to perform this action. Path: /test-support/, Action: UPDATE |
| Mã không có / `status` ngoài 5 trạng thái | order-status | 404 / 400 | Order not found. / Invalid status. |

Điểm đáng chú ý ở cài đặt:
- `cancel` là `@Transactional`: kiểm đơn thuộc người gọi → `UPDATE … WHERE id = ? AND status IN ('PLACED')` (`cancelIfStatus`, trả số dòng). Nếu 0 dòng thì **đọc lại bằng `SELECT … FOR UPDATE`** (`lockStatus`) để lấy trạng thái mới nhất rồi mới báo "already" hay "can no longer"; đọc thường sẽ dính snapshot REPEATABLE READ và báo nhầm khi hai request huỷ cùng lúc.
- Tồn kho được cộng theo `sizeId` **tăng dần** để các transaction cùng lúc khoá theo một thứ tự, tránh deadlock.
- `ProductStockService.increase` + `ProductSizeRepository.increaseStock` là phép đối xứng của lệnh trừ kho có điều kiện ở lát `dat-hang`.

## 6. Giao diện

**Route** `_shop/orders.index.tsx` (`/orders`, `<title>` "Orders | Nike") và `_shop/orders.$code.tsx` (`<title>` "Order <mã> | Nike"), cả hai bắt đăng nhập ở `beforeLoad`. Thành phần ở `components/shop/order/`: `orders-list-page`, `order-card`, `orders-skeleton`, `order-detail-page`, `order-progress`, `order-status-label`, `cancel-order-dialog`, `order-sections` (khối Delivery / Items / Totals tách từ trang xác nhận để dùng chung). Nhãn, màu và `canCancel` nằm ở `lib/shop/order-status.ts`. Danh sách dùng `useInfiniteQuery` (key `["shop-order","my-list"]`), chi tiết key `["shop-order","detail",code]`; huỷ xong `setQueryData` chi tiết và invalidate `my-list`. Nhóm key `["shop-order"]` được xoá khi đổi tài khoản.

![Danh sách đơn](img/don-cua-toi/01-orders-danh-sach.png)
`/orders` với các thẻ đơn mới nhất trước: ngày, mã, trạng thái có chấm màu, ảnh nhỏ kèm ô "+n", tóm tắt số món · tổng tiền và link "View Order" (TC-09).

![Chi tiết đơn](img/don-cua-toi/02-order-chi-tiet.png)
Trang chi tiết đơn còn "Order Placed": tiến trình 4 bước (bước 1 sáng), thông tin giao hàng, các dòng, tổng tiền và nút "Cancel Order" (TC-10).

![Hộp xác nhận huỷ](img/don-cua-toi/03-hop-huy-don.png)
Hộp "Cancel this order?" với hai nút "Keep Order" và "Cancel Order" (TC-10).

![Đơn đã huỷ](img/don-cua-toi/04-da-huy.png)
Sau khi huỷ: tiến trình được thay bằng hộp "Cancelled on <ngày>", trạng thái "Cancelled", không còn nút huỷ (TC-10).

![Đơn không huỷ được](img/don-cua-toi/05-khong-huy-duoc.png)
Đơn đã "Shipped": ba bước đầu tô đen, thay nút huỷ bằng dòng "This order can no longer be cancelled." (TC-11).

![Chưa có đơn](img/don-cua-toi/06-chua-co-don.png)
Khách mới chưa có đơn: "You haven't placed any orders yet." và nút "Shop All Shoes" (TC-12).

![Danh sách đơn trên mobile](img/don-cua-toi/07-orders-mobile.png)
Trên điện thoại thẻ đơn dùng ảnh 56×56, "View Order" xuống dòng riêng và rộng hết thẻ (TC-16).

![Chi tiết đơn trên mobile](img/don-cua-toi/08-order-chi-tiet-mobile.png)
Chi tiết đơn trên mobile, tiến trình xếp dọc (TC-16).

![Luồng huỷ đơn](img/don-cua-toi/09-luong-huy-don.png)
Luồng xuyên suốt đặt → xem → huỷ trên desktop: sau huỷ, size vừa hết hàng trên `/t/…` bấm được trở lại (TC-17).

![Luồng huỷ đơn trên mobile](img/don-cua-toi/09-luong-huy-don-mobile.png)
Cùng luồng ở mobile-chrome (TC-17).

Một số chi tiết:
- Lối vào: mục "Orders" (`account-menu-orders`) trong menu "Hi, <tên>" ở desktop; link "Orders" ở menu ☰ mobile khi đã đăng nhập; link "View Order" (`order-view-link`) ở trang xác nhận đặt hàng.
- Nút xác nhận huỷ không dùng `AlertDialogAction` để hộp còn mở khi đang "Cancelling…"; hộp luôn được mount nên khi đơn đổi trạng thái hộp đang mở không bị gỡ.
- `order-not-found` nhận prop link: ở `/orders/$code` là "Back to Orders" → `/orders`.

## 7. Kiểm thử

Test nghiệm thu viết trước khi code: API ở [`don-cua-toi.api.spec.js`](../../automation/tests/api/don-cua-toi.api.spec.js) (TC-01 → TC-08), giao diện ở [`don-cua-toi.spec.js`](../../automation/tests/account/don-cua-toi.spec.js) (TC-09 → TC-16), luồng TC-17 trong `tests/e2e-flows/kiem-thu-hoi-quy.spec.js`, a11y TC-18 trong `tests/a11y/kiem-thu-giao-dien.spec.js`, JUnit ở [`ShopOrderServiceTest.java`](../../backend/business/src/test/java/vn/aeoc/business/shoporder/service/ShopOrderServiceTest.java). Mỗi test dùng một khách mới do `newCustomer` tạo để danh sách đơn riêng; cả nhóm nằm trong pha `@stock`.

| ID | Loại | Nội dung | Kết quả |
|---|---|---|---|
| TC-01 | api | Danh sách đơn của tôi: thứ tự, `items` khớp `get`, phân trang, cô lập theo người dùng (`@smoke`) | Pass |
| TC-02 | api | Rỗng; không token / token sai → 401 | Pass |
| TC-03 | api | Huỷ đơn: trạng thái, `cancelledTime`, tồn kho được cộng trả (`@smoke`) | Pass |
| TC-04 | api | Luật huỷ: đã huỷ, CONFIRMED / SHIPPING / DELIVERED, đơn người khác, `abc`, 401, 405 | Pass |
| TC-05 | api | 3 request huỷ đồng thời × 3 vòng: đúng 1 thành công, kho chỉ cộng một lần | Pass |
| TC-06 | api | Huỷ trả hàng về kho, đặt lại được | Pass |
| TC-07 | api | `test-support/order-status`: 200 / 403 / 401 / 404 / 400 | Pass |
| TC-08 | api | Phân trang 12 đơn (10 + 2 + rỗng, mã không trùng) | Pass |
| TC-09 | e2e | Vào Orders từ menu, thẻ đơn (ngày, ảnh, "+2", "6 items") (`@smoke`) | Pass |
| TC-10 | e2e | Chi tiết + huỷ đơn (Keep Order không gọi API; huỷ đúng 1 request; kho trả lại) (`@smoke`) | Pass |
| TC-11 | e2e | Đơn không huỷ được; đơn đổi sang CONFIRMED giữa chừng → toast + tải lại | Pass |
| TC-12 | e2e | Rỗng + bắt đăng nhập, "Shop All Shoes" | Pass |
| TC-13 | e2e | Không thấy đơn (của người khác / mã không có) | Pass |
| TC-14 | e2e | Load More (10 + 2, đúng 2 request `my-list`) | Pass |
| TC-15 | e2e | Từ trang xác nhận bấm "View Order" | Pass |
| TC-16 | e2e | Mobile: menu ☰, thẻ, tiến trình dọc, huỷ | Pass |
| TC-17 | e2e | Luồng đặt → xem → huỷ → kho trả lại (`e2e-flows`) | Pass |
| TC-18 | e2e | a11y `/orders` + `/orders/$code`, kể cả hộp huỷ đơn | Pass |
| TC-19 | unit | `cancel` (đơn người khác, 2 message lỗi, hoàn kho đúng từng dòng, bỏ size null) | Pass |
| TC-20 | unit | `myList` gắn dòng theo lô, trang rỗng không truy vấn dòng | Pass |

| Tổng hợp | Kết quả |
|---|---|
| Tổng TC | 20/20 pass (8 API + 10 giao diện + 2 unit) |
| JUnit `ShopOrderServiceTest` | 11/11 pass (gồm TC-19 × 3, TC-20 × 2); module `business` 73 test, 0 lỗi |
| Playwright API `don-cua-toi.api.spec.js` | 8/8; `pnpm test:api` đủ 3 pha: 146 + 36 + 3 pass |
| Playwright giao diện `account/don-cua-toi.spec.js`, chromium | 11/11 (TC-16 bỏ qua đúng thiết kế, chỉ chạy mobile) |
| TC-16 / TC-17 / TC-18, chromium + mobile-chrome | 9/9 |
| Hồi quy `checkout/dat-hang.spec.js` (trang xác nhận đã đổi), chromium | 13/13 |
| Smoke `api` + `chromium` | pha thường 49 pass (5 bỏ qua), pha `@stock` 13 pass |
| Chạy `--headed` (slowMo 400) | chromium 12/12, mobile-chrome (TC-16, TC-17) 6/6; chụp ảnh 01 → 09 |
| `pnpm build`, `pnpm lint` | Xanh (frontend 0 lỗi, 1 cảnh báo cũ) |

## 8. Điểm lệch plan, lỗi đã biết và việc còn lại

Lệch plan (không đổi hợp đồng API):
- **Số migration** là `V3` (không phải `V2` như §4 của plan) vì lát `yeu-thich` đã lấy `V2`.
- **Lỗi `id` sai kiểu**: `/cancel/abc` trả 400 "Invalid parameter: id" theo handler chung (`MethodArgumentTypeMismatchException`), không phải "Invalid request" như plan ghi ban đầu; plan và spec đã sửa theo quy ước chung.
- **Dữ liệu test**: các size ghi ở §9 đang bị `dat-hang.api.spec.js` đặt tồn và đếm chính xác ở cùng pha `@stock`, nên spec dùng bộ size riêng (`MY_ORDER_SIZES`, theo làn từng project) và tính kết quả mong đợi từ `products.json` thay cho số ghi cứng. TC-09 làm đơn 6 dòng để khớp "4 ảnh + +2, 6 items".
- **Tên file frontend**: dùng file domain sẵn có `lib/types|axios|tanstack/options/shop-order.ts` thay cho `order.ts` trong plan; key cache `["shop-order", …]`.
- **Spec lát trước**: `dat-hang.api.spec.js` bỏ thêm `cancelledTime` khi so sánh đơn, vì `get` / `create` nay trả thêm field này.
- `lockStatus` (`SELECT … FOR UPDATE`) là bổ sung của cài đặt để TC-05 không báo nhầm trạng thái.

Việc còn lại: huỷ đơn `PENDING_PAYMENT` (lát `thanh-toan-payos`), quản trị đổi trạng thái đơn (`quan-ly-don-hang`), lọc đơn theo trạng thái.
