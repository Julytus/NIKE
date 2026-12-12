# Quản lý đơn hàng: /admin/orders, chi tiết đơn, xác nhận → giao → đã giao, cửa hàng huỷ đơn (hoàn kho)

> Lát 3.2 · plan: [plan/quan-ly-don-hang.md](../../plan/quan-ly-don-hang.md) · module: `entity`, `business.shoporder`; `frontend/` (khu quản trị), `automation/`

## 1. Mục tiêu

Sau các lát `dat-hang` và `don-cua-toi`, đơn của khách chỉ có thể chuyển sang "Cancelled" do khách tự huỷ. Lát này cho nhân viên có quyền `SHOP_ORDER` vào **`/admin/orders`** để xem mọi đơn của cửa hàng, lọc theo trạng thái (tab có đếm số đơn), tìm theo mã đơn / tên / SĐT / email, mở chi tiết một đơn và đưa đơn đi tiếp theo vòng đời: "Order Placed" → **Confirm Order** → "Confirmed" → **Mark as Shipped** → "Shipped" → **Mark as Delivered** → "Delivered". Đơn chưa giao đi (Order Placed / Confirmed) thì cửa hàng huỷ được; huỷ thì hàng được cộng trả kho như khi khách tự huỷ. Khách thấy ngay trạng thái mới ở `/orders/$code`.

| Có làm | Không làm (để lát sau) |
|---|---|
| Migration `V4__shop_order_admin.sql`: cột mốc `confirmed_time`, `shipped_time`, `delivered_time`, cột `cancelled_by` (`CUSTOMER` / `STORE`), index `(status, created_time)`, resource `SHOP_ORDER` | Bảng lịch sử đổi trạng thái (ai đổi, lúc nào) |
| `GET /shop-order/list`, `status-count`, `detail`, `POST /shop-order/status/{id}` (bảng chuyển trạng thái, huỷ thì hoàn kho, chống đổi đồng thời) | Lý do huỷ, thao tác hàng loạt, in phiếu giao, sửa địa chỉ / dòng hàng |
| Khách tự huỷ ghi `cancelled_by = CUSTOMER`; trang `/orders/$code` hiện "Cancelled by Nike on …" khi cửa hàng huỷ | Email / thông báo cho khách khi đổi trạng thái |
| Trang `/admin/orders`, `/admin/orders/$code`, nhóm sidebar **"Sales"** → **"Orders"** kèm số đơn chờ xác nhận | Đơn payOS `PENDING_PAYMENT` (lát `thanh-toan-payos`); quản trị trên mobile |

`POST /test-support/order-status` của lát `don-cua-toi` được giữ nguyên (đặt thẳng trạng thái, không ghi mốc, không đổi kho) để dựng nhanh trạng thái đầu cho bảng quyết định trong test.

## 2. Tác nhân và phân quyền

| Tác nhân | Quyền (resource `SHOP_ORDER`, uri `/shop-order/`) | Ghi chú |
|---|---|---|
| `admin@nike.local` (operator) | VIEW, UPDATE | Operator có toàn quyền nên không cần dòng `permission` |
| Chức vụ chỉ có VIEW | VIEW | Xem danh sách + chi tiết; không có nút thao tác, hiện "You can view this order but not change its status." |
| `noaccess@nike.local`, khách | — | API 403 "You don't have permission to perform this action. Path: /shop-order/, Action: VIEW\|UPDATE"; giao diện không có nhóm "Sales", vào thẳng URL thì "You don't have permission to view this page." |
| Chưa đăng nhập | — | API 401 "Please sign in"; `/admin/**` chuyển `/login` |

`list`, `status-count`, `detail` kiểm VIEW; `status/{id}` kiểm UPDATE (kể cả khi huỷ) và được kiểm **trước** 404. Các endpoint của khách (`create`, `get`, `my-list`, `cancel/{id}`) cùng tiền tố `/shop-order/` nhưng không gọi `checkPermission`.

## 3. Luồng hoạt động

**Bảng chuyển trạng thái (cửa hàng)** — mọi ô khác là lỗi:

| Từ \ Sang | CONFIRMED | SHIPPING | DELIVERED | CANCELLED |
|---|---|---|---|---|
| `PLACED` | ✓ Confirm Order | — | — | ✓ Cancel Order (hoàn kho) |
| `CONFIRMED` | — | ✓ Mark as Shipped | — | ✓ Cancel Order (hoàn kho) |
| `SHIPPING` | — | — | ✓ Mark as Delivered | — |
| `DELIVERED`, `CANCELLED` | — | — | — | — (trạng thái cuối) |

Không nhảy bước, không lùi, đơn đã giao đi không huỷ được, không bao giờ đổi về `PLACED`. Khách vẫn chỉ tự huỷ được đơn `PLACED`.

**Luồng chính: duyệt và giao một đơn**
1. Nhân viên vào sidebar nhóm "Sales" → "Orders" (kèm số đơn "Order Placed" đang chờ) → `/admin/orders`: tab "All (n)", bảng 10 đơn mới nhất trước.
2. Bấm tab "Order Placed (n)" → URL `?status=PLACED`; gõ email / mã / tên / SĐT vào ô tìm → URL `?keyword=`; số trên các tab tính theo từ khoá. Bộ lọc nằm trên URL nên F5 vẫn giữ.
3. Bấm mã đơn → `/admin/orders/DH…`: badge trạng thái, "Placed on …", khối Items, Summary, Customer, Delivery và Timeline.
4. Bấm **Confirm Order** → toast "Order confirmed", badge "Confirmed", Timeline thêm dòng "Confirmed", nút chính đổi thành **Mark as Shipped**; số chờ ở sidebar giảm 1.
5. **Mark as Shipped** → toast "Order marked as shipped", nút "Cancel Order" biến mất. **Mark as Delivered** → toast "Order marked as delivered", không còn nút nào.
6. Khách mở `/orders/<mã>` thấy "Delivered", tiến trình sáng đủ 4 bước, "This order can no longer be cancelled.".

**Luồng thay thế**
- Cửa hàng huỷ: ở đơn "Order Placed" / "Confirmed" bấm **Cancel Order** → hộp "Cancel order DH…?" → **Cancel Order**: đơn thành `CANCELLED`, ghi `cancelled_time` + `cancelled_by = STORE`, cộng trả kho; khách thấy "Cancelled by Nike on <ngày>".
- Thao tác nhanh từ menu "⋯" của dòng: "View Details", bước tiếp theo và "Cancel Order".
- Chỉ có quyền VIEW: không có nút thao tác, menu dòng chỉ có "View Details".

**Ngoại lệ**
- Đơn vừa đổi ở nơi khác (khách huỷ trong lúc nhân viên đang mở): bấm "Confirm Order" → 400 "Can't change this order from Cancelled to Confirmed." → toast nguyên văn, trang tải lại, badge "Cancelled", hết nút.
- Hai nhân viên cùng bấm: một người thắng, người kia nhận "This order is already Confirmed.".
- Mã không có: H1 "Order not found" + "Back to Orders". Không đơn khớp bộ lọc: "No orders match your filters." + "Clear Filters"; chưa có đơn nào: "No orders yet.".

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
  BE->>BE: bảng chuyển trạng thái → sai: 400
  BE->>DB: UPDATE shop_order SET status, mốc, updated_time WHERE id=? AND status=<hiện tại>
  alt 0 dòng (bị đổi ở nơi khác)
    BE->>DB: SELECT status … FOR UPDATE
    BE-->>FE: 400 theo trạng thái mới
  else 1 dòng
    opt sang CANCELLED
      BE->>DB: UPDATE product_size SET stock = stock + qty (sizeId tăng dần)
    end
    BE-->>FE: đơn mới (kèm items, khách)
  end
```

## 4. Cơ sở dữ liệu

Migration [`V4__shop_order_admin.sql`](../../backend/app/src/main/resources/db/migration/V4__shop_order_admin.sql), viết chạy lại không lỗi: cột / index kiểm `information_schema` rồi `PREPARE` / `EXECUTE`, resource dùng `INSERT … WHERE NOT EXISTS`.

| Bảng | Cột | Kiểu | Ghi chú |
|---|---|---|---|
| `shop_order` | `confirmed_time` | DATETIME NULL | Ghi khi sang `CONFIRMED` |
| | `shipped_time` | DATETIME NULL | Ghi khi sang `SHIPPING` |
| | `delivered_time` | DATETIME NULL | Ghi khi sang `DELIVERED` |
| | `cancelled_by` | VARCHAR(10) NULL | `CUSTOMER` / `STORE`; NULL khi chưa huỷ (đơn huỷ trước V4 cũng NULL, giao diện coi như khách huỷ) |
| | index `idx_shop_order_status_time` | `(status, created_time)` | Phục vụ lọc theo tab và sắp mới nhất |
| `resource` | 1 dòng | | "Order Management", code `SHOP_ORDER`, uri `/shop-order/`, actions `["VIEW", "UPDATE"]`, module `CATALOG` |

Mỗi lần đổi trạng thái đặt `updated_time` bằng mốc vừa ghi; mốc của bước trước giữ nguyên nên đơn Delivered có đủ 3 mốc. Quyết định lưu mốc bằng cột trên `shop_order` thay cho bảng lịch sử: đơn giản, đủ cho Timeline, nhưng không ghi *ai* đổi.

## 5. API

Prefix `/api`, response bọc `{ code, message, result }`. Controller mới [`ShopOrderAdminController`](../../backend/business/src/main/java/vn/aeoc/business/shoporder/controller/ShopOrderAdminController.java); nghiệp vụ ở `ShopOrderService`, truy vấn ở `ShopOrderRepository`.

| Method | Đường dẫn | Quyền | Mô tả |
|---|---|---|---|
| GET | `/shop-order/list?keyword=&status=&page=1&limit=10` | VIEW | Mọi đơn, `created_time DESC, id DESC`, `{ total, page, items }`; không kèm `items` (dòng hàng); mỗi đơn có `customerName`, `customerEmail`. `keyword` (trim, không phân biệt hoa thường) khớp mã, tên người nhận, SĐT, email tài khoản đặt |
| GET | `/shop-order/status-count?keyword=` | VIEW | `{ ALL, PLACED, CONFIRMED, SHIPPING, DELIVERED, CANCELLED }`, luôn đủ 6 khoá, một câu `GROUP BY status` |
| GET | `/shop-order/detail?code=` | VIEW | Đơn bất kỳ kèm `items` theo thứ tự đặt |
| POST | `/shop-order/status/{id}` body `{ "status": "CONFIRMED" }` | UPDATE | Chuyển trạng thái theo bảng §3; trả đơn sau đổi như `detail` |

Mọi response đơn (kể cả của khách: `create`, `get`, `my-list`, `cancel`) nay có thêm 4 field `confirmedTime`, `shippedTime`, `deliveredTime`, `cancelledBy` (`null` khi chưa có). Chỉ **thêm** field nên không phải thay đổi phá vỡ.

| Tình huống | Endpoint | HTTP | Thông báo |
|---|---|---|---|
| Không token / token sai | cả 4 | 401 | Please sign in / Invalid or tampered token |
| Thiếu VIEW / UPDATE | đọc / status | 403 | You don't have permission to perform this action. Path: /shop-order/, Action: VIEW / UPDATE |
| Mã không có / `id` không có | detail / status | 404 | Order not found. |
| Thiếu `code` | detail | 400 | Missing required parameter: code |
| `id` không phải số | status | 400 | Invalid parameter: id |
| `status` thiếu / null / ngoài 5 trạng thái | status | 400 | Invalid status. |
| Body không phải JSON | status | 400 | Malformed request body |
| Đã ở trạng thái đích | status | 400 | This order is already Confirmed. |
| Chuyển không có trong bảng | status | 400 | Can't change this order from Shipped to Cancelled. |
| GET vào `status/{id}` | status | 405 | HTTP method not supported |

Điểm đáng chú ý ở cài đặt:
- `changeStatus` là `@Transactional`: đọc đơn → kiểm bảng chuyển → `UPDATE … WHERE id = ? AND status = <hiện tại>` (`changeStatusIf`, thay `cancelIfStatus` của lát trước, ghi cột mốc theo trạng thái đích). Trả 0 dòng thì đọc lại bằng `SELECT … FOR UPDATE` (`lockStatus`) để báo lỗi theo trạng thái mới nhất.
- Hoàn kho tách thành `restock(items)` dùng chung cho khách huỷ và cửa hàng huỷ, cộng theo `size_id` tăng dần để tránh deadlock, bỏ dòng size NULL.
- Điều kiện tìm email dùng `DSL.exists(… USER_APP …)` nên `adminCondition` chỉ tham chiếu bảng `SHOP_ORDER` và dùng được cho cả list lẫn count.

## 6. Giao diện

**Route** `admin/orders.index.tsx` (`/admin/orders`, `<title>` "Orders | Nike Admin", search params `keyword`, `status`, `page` có validate) và `admin/orders.$code.tsx`, cả hai bọc `AdminPermissionGuard code="SHOP_ORDER"`. Thành phần ở `components/admin/order/`: `order-list`, `columns`, `order-status-tabs`, `order-status-badge`, `order-detail`, `order-actions` (nút chính + huỷ + hộp xác nhận, dùng chung cho menu dòng), `order-timeline`, `order-not-found`. Nhãn / bước tiếp theo nằm ở `lib/shop/order-status.ts` (`nextStatus`, `nextActionLabel`, `storeCanCancel`, `formatAdminDate`). Mutation dùng `meta` để toast và invalidate nhóm `["admin-orders"]` (danh sách, `status-count`, chi tiết). Sidebar có nhóm **"Sales"** → "Orders" kèm badge số đơn chờ (`admin-orders-pending`).

![Danh sách đơn](img/quan-ly-don-hang/01-danh-sach-don.png)
`/admin/orders` với tab trạng thái có đếm số đơn, ô tìm, bảng đơn (mã, ngày, khách, số món, tổng, badge) và badge số đơn chờ ở sidebar (TC-11).

![Chi tiết đơn](img/quan-ly-don-hang/02-chi-tiet-don.png)
Chi tiết đơn "Order Placed": khối Items, Summary, Customer, Delivery, Timeline mới chỉ có "Order placed" và nút "Confirm Order" / "Cancel Order" (TC-12).

![Đơn đã giao](img/quan-ly-don-hang/03-da-giao.png)
Sau Confirm → Ship → Deliver: badge "Delivered", Timeline đủ mốc, không còn nút thao tác (TC-12).

![Hộp huỷ đơn](img/quan-ly-don-hang/04-hop-huy-don.png)
Hộp "Cancel order <mã>?" với hai nút "Keep Order" và "Cancel Order" (TC-13).

![Cửa hàng huỷ đơn](img/quan-ly-don-hang/05-cua-hang-huy.png)
Đơn sau khi cửa hàng huỷ: badge "Cancelled", Timeline có "Cancelled by store", hết nút (TC-13).

![Khách thấy Nike huỷ](img/quan-ly-don-hang/06-khach-thay-nike-huy.png)
Trang `/orders/$code` của khách hiện "Cancelled by Nike on <ngày>" (TC-13).

![Menu dòng](img/quan-ly-don-hang/07-menu-dong.png)
Menu "⋯" của một dòng: "View Details", bước tiếp theo và "Cancel Order" (TC-15).

![Không có quyền](img/quan-ly-don-hang/09-khong-co-quyen.png)
Tài khoản `noaccess` vào `/admin/orders`: "You don't have permission to view this page." (TC-16).

![Không thấy đơn](img/quan-ly-don-hang/10-khong-thay-don.png)
Mã đơn không có: "Order not found" và nút "Back to Orders" (TC-16).

![Luồng quản trị duyệt](img/quan-ly-don-hang/11-luong-quan-tri-duyet.png)
Luồng xuyên suốt: khách đặt trên giao diện, quản trị duyệt → giao → đã giao, khách F5 thấy "Delivered" (TC-18).

Một số chi tiết:
- Hộp huỷ luôn được mount và nút xác nhận không dùng `AlertDialogAction`, nên khi đang "Cancelling…" hộp chưa đóng; đang gửi thì mọi nút thao tác bị khoá ("Updating…").
- Timeline của đơn chưa huỷ luôn hiện đủ 4 bước, bước chưa tới mờ với "—".
- Giao diện quản trị chỉ hỗ trợ desktop (dưới 1024px bố cục 1 cột nhưng chưa kiểm thử mobile).

## 7. Kiểm thử

Test nghiệm thu viết trước khi code: API ở [`quan-ly-don-hang.api.spec.js`](../../automation/tests/api/quan-ly-don-hang.api.spec.js) (TC-01 → TC-10), giao diện ở [`quan-ly-don-hang.spec.js`](../../automation/tests/admin/quan-ly-don-hang.spec.js) (TC-11 → TC-17), luồng TC-18 trong `tests/e2e-flows/kiem-thu-hoi-quy.spec.js`, a11y TC-19 trong `tests/a11y/kiem-thu-giao-dien.spec.js`, JUnit ở [`ShopOrderServiceTest.java`](../../backend/business/src/test/java/vn/aeoc/business/shoporder/service/ShopOrderServiceTest.java). Mỗi test dùng một khách mới (`newCustomer`) và lấy email làm `keyword` để cô lập khỏi đơn của test chạy song song. Phần tạo đơn / đổi kho nằm trong pha `@stock`; TC-10 đổi quyền dùng chung nên nằm ở pha `@reset` (chỉ project `api`). Phần mới của automation: `OrderAdminApi`, `PermissionApi`, `data/order-admin.js`, `AdminOrderListPage`, `AdminOrderDetailPage`, `utils/contexts.js` (mở context thứ hai để mô phỏng admin và khách cùng lúc).

| ID | Loại | Nội dung | Kết quả |
|---|---|---|---|
| TC-01 | api | Danh sách + tìm (mã, tên, email, trim / hoa thường) + phân trang, không lẫn đơn khách khác (`@smoke`) | Pass |
| TC-02 | api | Lọc theo 5 trạng thái, `LOST` → 0, `status-count` đủ 6 khoá | Pass |
| TC-03 | api | `detail` đơn bất kỳ khớp `get` của khách; trim; 404; thiếu `code` → 400 | Pass |
| TC-04 | api | Quyền: noaccess / khách 403, không token / token sai 401, API khách không bị ảnh hưởng | Pass |
| TC-05 | api | Vòng đời Confirmed → Shipped → Delivered ghi đúng mốc, không đổi kho, khách không huỷ được sau Confirmed (`@smoke`) | Pass |
| TC-06 | api | Cửa hàng huỷ → `cancelledBy` "STORE" + hoàn kho; khách huỷ → "CUSTOMER" (`@smoke`) | Pass |
| TC-07 | api | Bảng quyết định 25 ca (5 hợp lệ, 5 trùng, 15 sai bước), mỗi ca một test | Pass |
| TC-08 | api | Dữ liệu sai: id lạ / `abc`, `status` thiếu / lạ / chữ thường, body không JSON, GET → 405, field thừa bị bỏ qua | Pass |
| TC-09 | api | Đồng thời: cửa hàng ↔ khách huỷ, xác nhận ↔ huỷ, hai nhân viên cùng xác nhận; kho luôn đúng | Pass |
| TC-10 | api | Chức vụ chỉ có VIEW: xem được, đổi trạng thái 403, thu hồi lại 403 VIEW (`@reset`) | Pass |
| TC-11 | e2e | Sidebar "Sales" / "Orders", tab có đếm, tìm theo email, F5 giữ bộ lọc, bảng (`@smoke`) | Pass |
| TC-12 | e2e | Chi tiết + Confirm → Ship → Deliver, toast, Timeline, khách thấy "Delivered" (`@smoke`) | Pass |
| TC-13 | e2e | Cửa hàng huỷ: hộp xác nhận, Keep Order không gọi API, hoàn kho, khách thấy "Cancelled by Nike" | Pass |
| TC-14 | e2e | Đơn vừa bị khách huỷ → toast lỗi nguyên văn, trang tải lại | Pass |
| TC-15 | e2e | Thao tác nhanh từ menu dòng, số trên tab cập nhật | Pass |
| TC-16 | e2e | Không quyền, không thấy đơn, bộ lọc rỗng + "Clear Filters" (tách 16a noaccess / 16b admin) | Pass |
| TC-17 | e2e | Badge đơn chờ ở sidebar giảm sau khi xác nhận, không cần F5 | Pass |
| TC-18 | e2e | Luồng xuyên suốt: khách đặt → quản trị duyệt → giao → khách thấy Delivered, tồn kho đúng (`e2e-flows`) | Pass |
| TC-19 | e2e | a11y `/admin/orders`, `/admin/orders/$code`, hộp huỷ (axe WCAG 2.1 AA) | Pass |
| TC-20 | unit | `changeStatus` theo bảng quyết định 25 ca, hoàn kho đúng từng dòng | Pass |
| TC-21 | unit | Thua khi đổi đồng thời: báo "Can't change …" / "already …" theo trạng thái mới, không hoàn kho | Pass |
| TC-22 | unit | `statusCount` đủ 6 khoá, `adminList` không kèm dòng hàng | Pass |

| Tổng hợp | Kết quả |
|---|---|
| Tổng TC | 22/22 pass (10 API + 9 giao diện + 3 unit) |
| JUnit | `ShopOrderServiceTest` 15/15 (gồm TC-20 → TC-22); module `business` 77 test, 0 lỗi |
| Playwright API (gồm hồi quy `dat-hang.api`, `don-cua-toi.api`) | pha thường 1/1, `@stock` 56/56, `@reset` 1/1; `pnpm test:api` đủ 3 pha: 147 + 68 + 4 pass |
| Playwright giao diện, chromium | pha thường 19/19 (`admin/quan-ly-don-hang` + a11y gồm TC-19), pha `@stock` 21/21 (gồm TC-18, a11y) |
| Smoke `api` + `chromium` | pha thường 49 pass (5 bỏ qua), pha `@stock` 18 pass |
| Chạy `--headed` (slowMo 400) | 6/6 + 10/10 + TC-18 5/5; chụp 10 ảnh tài liệu |
| `pnpm build`, `pnpm lint` | Xanh (frontend 0 lỗi, 1 cảnh báo cũ ở `data-table-advanced.tsx`) |

## 8. Điểm lệch plan, lỗi đã biết và việc còn lại

Phân công riêng cho lát này: Claude lập plan, viết spec, review, chạy E2E và viết tài liệu; agy (`gemini-4-neon-high`, qua Orca) code backend và frontend, mỗi bên một lượt, Claude review theo `backend/AGENTS.md` / `frontend/AGENTS.md` và chạy lại toàn bộ nghiệm thu. Không ghi nhận vòng sửa lại nào sau review.

Lệch plan (không đổi hợp đồng API):
- **Size dữ liệu test**: Nike V5 RNR / S.T. Dynamite / AJ1 Lola Bunny bị spec `quan-ly-giay` lưu cả sản phẩm (ghi đè tồn mọi size) nên đổi sang Nike Zoom Fly 6 (17xx, trừ 1705) cho API và Nike Alphafly 4 (14xx) cho giao diện.
- TC-11 đặt `receiverName` = "QA Orders" để cột Customer khớp chữ trong plan; TC-16 tách 16a / 16b vì khác `storageState`; TC-17 so badge với response `status-count` mà sidebar vừa nhận (tránh lệch do test song song); TC-10 kiểm thêm dòng `resource` SHOP_ORDER; TC-18 / TC-19 bỏ mobile-chrome.
- **Cài đặt chuyển trạng thái**: khi thua race, backend khoá đọc lại trạng thái, và nếu bước chuyển vẫn hợp lệ từ trạng thái mới (chỉ xảy ra với huỷ: đơn vừa sang Confirmed vẫn huỷ được) thì UPDATE lại thay vì báo lỗi; các ca còn lại báo "already / can't change" theo trạng thái mới đúng plan.
- **Giao diện**: danh sách tự dựng `Table` + phân trang 10 dòng theo `?page=` thay vì `DataTableAdvanced`; lỗi tải chi tiết dùng `AdminListError` (có nút "Try Again") thay `AdminLoadError`.
- **Spec lát trước** sửa vì response đơn thêm field: `dat-hang.api` (`normalizeOrder` kiểm 4 field mới là `null`), `don-cua-toi.api` TC-03 (`cancelledBy` "CUSTOMER") và TC-07.

Việc còn lại: đơn payOS `PENDING_PAYMENT` (lát `thanh-toan-payos`), bảng lịch sử đổi trạng thái (ai đổi), quản trị trên mobile, lát `dashboard-giay` có thể dùng chung nhóm "Sales".
