---
title: Dashboard giày — /admin hiện doanh thu, số đơn, sản phẩm bán chạy, tồn kho thấp (7 / 30 ngày)
slug: dashboard-giay
status: done             # draft → approved → in-progress → done | blocked
dot: plan/thiet-ke-giay.md §1 (Quản trị: dashboard doanh thu), §3 `business.dashboard` (doanh thu, số đơn, sản phẩm bán chạy, tồn kho thấp), §5 "Dashboard", §9 lát 3.3; plan/quan-ly-don-hang.md §4 (các cột mốc thời gian), §11 câu 2
module_be: business       # business.dashboard (mới) gọi ShopOrderService + ProductStockService; business.testsupport thêm 1 endpoint
resource_code: DASHBOARD  # migration V5, uri `/dashboard/`, actions VIEW, module CATALOG
created: 2026-12-12
approved: 2026-12-12
---

# Dashboard giày

> Phân công riêng cho lát này (người dùng chốt 12/12/2026, như `quan-ly-don-hang`): Claude lập plan, viết spec nghiệm thu, tự review, chạy E2E, viết tài liệu; **agy (`gemini-4-neon-high`, qua Orca) code backend (§7.2) và frontend (§8)**. Các lát khác vẫn theo `CLAUDE.md`.

## 1. Mục tiêu và phạm vi

Nhân viên có quyền `DASHBOARD` vào **`/admin`** (mục "Home" ở sidebar) là thấy ngay tình hình cửa hàng trong 7 hoặc 30 ngày gần nhất: thu được bao nhiêu, có bao nhiêu đơn, đơn nào đang chờ xác nhận, giày nào bán chạy, giày nào sắp hết hàng. Từ mỗi số bấm được sang đúng trang để xử lý. Người không có quyền vẫn thấy trang chào như hiện nay.

| Có làm | Không làm (để plan khác) |
|---|---|
| Migration `V5__dashboard.sql`: chỉ thêm dòng resource `DASHBOARD` | Bảng tổng hợp sẵn, cache số liệu (dữ liệu đồ án nhỏ, truy vấn thẳng) |
| `GET /dashboard/summary?days=7\|30`: doanh thu, số đơn, doanh thu từng ngày, 5 giày bán chạy, tồn kho thấp | Chọn khoảng ngày tuỳ ý, so với kỳ trước, xuất Excel, doanh thu theo danh mục |
| `/admin`: nút chọn kỳ (trên URL), 4 thẻ số, biểu đồ cột "Revenue by day", bảng "Top products", bảng "Low stock" | Tự làm mới theo thời gian thực, thông báo khi hết hàng |
| `POST /test-support/order-time` (chỉ profile `local` / `test`): lùi ngày đặt / ngày giao của đơn để kiểm biên ngày | Đơn payOS, hoàn tiền (lát `thanh-toan-payos`) |
| `automation/`: `DashboardApi`, `AdminDashboardPage`, test số liệu chính xác ở pha `@reset`, mock giao diện, nối luồng `e2e-flows`, a11y, ảnh chuẩn mới; sửa các spec đang khẳng định dashboard **không tồn tại** (§7.1 mục 6) | Thiết kế riêng cho điện thoại (chỉ cần xếp một cột, không vỡ) |

## 2. Tác nhân và phân quyền

| Tác nhân | Quyền (resource `DASHBOARD`, uri `/dashboard/`) | Ghi chú |
|---|---|---|
| `admin@nike.local` (Administrator, operator) | VIEW | Operator có toàn quyền nên không cần dòng `permission` |
| Chức vụ được cấp VIEW | VIEW | Thấy đủ số liệu. Link sang đơn hàng chỉ hiện khi có VIEW `SHOP_ORDER`; link sang sản phẩm chỉ hiện khi có VIEW `PRODUCT`; thiếu quyền thì hiện chữ thường |
| `noaccess@nike.local`, khách | — | API 403 "You don't have permission to perform this action. Path: /dashboard/, Action: VIEW"; `/admin` vẫn là trang chào + thẻ "Account" như cũ, **không** gọi `dashboard/summary` |
| Chưa đăng nhập | — | API 401 "Please sign in"; `/admin` chuyển `/login` như cũ |

`POST /test-support/order-time` dùng quyền `/test-support/` UPDATE như các endpoint `test-support` khác (chỉ operator).

## 3. Luồng nghiệp vụ

**Cách tính (một định nghĩa dùng cho mọi chỗ trên trang)**

| Số | Tính từ | Theo kỳ? |
|---|---|---|
| Revenue | Σ `shop_order.total` (gồm phí giao hàng) của đơn `DELIVERED` có `delivered_time` trong kỳ. Đơn COD chỉ thu được tiền khi giao xong, nên đơn chưa giao **không** tính | có |
| Revenue by day | Như trên, nhóm theo ngày của `delivered_time`; ngày không có đơn là 0 | có |
| Orders | Số đơn có `created_time` trong kỳ, mọi trạng thái; trong đó bao nhiêu đơn hiện là `CANCELLED` | có |
| To confirm | Số đơn đang `PLACED`, không giới hạn ngày (trùng số badge cạnh "Orders" ở sidebar) | không |
| Top products | Dòng hàng của các đơn được tính vào Revenue, nhóm theo sản phẩm: số đôi, Σ `line_total` (không gồm phí giao). Xếp số đôi giảm dần, rồi tiền giảm dần, rồi `productId` tăng dần; lấy 5 | có |
| Low stock | Size của sản phẩm `PUBLISHED`: hết hàng (`stock = 0`) và sắp hết (`1 ≤ stock ≤ 3`, cùng ngưỡng "Just a few left" ở cửa hàng) | không |

**Kỳ** `days` = 7 hoặc 30 ngày, **gồm cả hôm nay**, theo giờ `Asia/Ho_Chi_Minh`: `to` = hôm nay, `from` = hôm nay − (days − 1); tính từ `from 00:00:00` đến trước `00:00:00` ngày mai. Ví dụ hôm nay 12/12/2026: 7 ngày = 06/12 → 12/12; 30 ngày = 13/11 → 12/12.

**Luồng chính: xem tình hình rồi xử lý**
1. Nhân viên đăng nhập `/login` → `/admin`: "Hi, Administrator", "Here's how your store is doing.", nút "Last 7 days" đang chọn.
2. Bốn thẻ: Revenue "11.939.000 ₫" ("2 orders delivered"), Orders "5" ("1 cancelled"), To confirm "1", Sizes to restock "61" ("58 sold out · 3 low").
3. Biểu đồ "Revenue by day" có 7 cột; rê chuột lên cột Dec 11 thấy "10.000.000 ₫", "1 order delivered".
4. Bấm **Last 30 days** → URL `/admin?days=30`, Revenue / Orders / biểu đồ / Top products đổi theo; To confirm và Low stock giữ nguyên.
5. Bấm "View orders" ở thẻ To confirm → `/admin/orders?status=PLACED`; duyệt và giao đơn xong bấm "Home" → số đã cập nhật, không cần F5.
6. Ở "Low stock" bấm "Nike P-6000" → `/admin/products/9` để nhập thêm tồn.

**Luồng thay thế**
- A1 (kỳ chưa có đơn giao): Revenue "0 ₫", chỗ biểu đồ hiện "No revenue in this period yet.", Top products hiện "No products sold in this period yet."; các khối khác bình thường.
- A2 (mọi size đủ hàng): Sizes to restock "0", bảng Low stock hiện "All sizes are well stocked.".
- A3 (chỉ có quyền `DASHBOARD`): đủ số liệu, không có link "View orders" và link sản phẩm.

**Ngoại lệ**
- E1 (không có quyền): trang chào như cũ (§2).
- E2 (API lỗi / mất mạng): vẫn có lời chào và nút chọn kỳ; nội dung thay bằng khung "Couldn't load the dashboard" + "Try Again". Bấm thử lại thành công thì hiện số liệu.
- E3 (`?days=` sai trên URL, vd `/admin?days=abc`, `?days=8`): giao diện bỏ khoá sai, dùng 7 ngày. Gọi thẳng API với giá trị đó thì 400 (§5.3).
- E4 (đơn `DELIVERED` không có `delivered_time` — chỉ xảy ra khi đặt trạng thái bằng `test-support/order-status`): không tính vào Revenue / Top products.

```mermaid
sequenceDiagram
  actor N as Nhân viên
  participant FE as /admin
  participant BE as DashboardController / DashboardService
  participant SO as ShopOrderService
  participant PS as ProductStockService
  N->>FE: mở /admin hoặc đổi kỳ
  FE->>FE: canView("DASHBOARD")? không → trang chào, dừng
  FE->>BE: GET /dashboard/summary?days=7
  BE->>BE: checkPermission(VIEW) → days ∈ {7, 30}? không: 400
  BE->>BE: from / to theo giờ VN
  BE->>SO: doanh thu theo ngày, số đơn đặt / huỷ, đơn chờ, top 5
  BE->>PS: số size hết / sắp hết, 5 sản phẩm cần nhập
  BE->>BE: lấp ngày trống = 0; revenue, deliveredOrders = tổng các ngày
  BE-->>FE: DashboardSummary
```

## 4. Cơ sở dữ liệu

Migration: **`V5__dashboard.sql`** (đang có V1 → V4). Không thêm bảng, cột hay index: lọc đơn `DELIVERED` / `PLACED` đã dùng được `idx_shop_order_status_time` (tiền tố `status`). Vì schema không đổi, không cần sinh lại jOOQ.

| Bảng | Nội dung | Ghi chú |
|---|---|---|
| `resource` | 1 dòng: `name` "Dashboard", `description` "Store overview: revenue, orders, best sellers, low stock", `code` `DASHBOARD`, `uri` `/dashboard/`, `actions` `["VIEW"]`, `active` 1, `module_id` = module `CATALOG` | `INSERT … WHERE NOT EXISTS`, chép mẫu cuối `V4` |

Đọc từ: `shop_order` (`total`, `status`, `created_time`, `delivered_time`), `shop_order_item` (`product_id`, `quantity`, `line_total`), `product`, `product_image` (ảnh `sort_order = 1`), `product_size`.
`test-support/reset` đã xoá toàn bộ đơn và nạp lại tồn kho, không phải sửa `ShoeSeedService`.

## 5. Hợp đồng API (cố định — nguồn sự thật cho cả BE và FE)

Mọi response bọc `{ "code": …, "message": …, "result": … }`.

### 5.1 `GET /api/dashboard/summary?days=7` — VIEW

`days`: 7 (mặc định khi không gửi hoặc gửi rỗng) hoặc 30. Response `result`:
```json
{
  "days": 7,
  "from": "2026-12-06",
  "to": "2026-12-12",
  "revenue": 11939000,
  "deliveredOrders": 2,
  "placedOrders": 5,
  "cancelledOrders": 1,
  "pendingOrders": 1,
  "daily": [
    { "date": "2026-12-06", "revenue": 0, "deliveredOrders": 0 },
    { "date": "2026-12-07", "revenue": 0, "deliveredOrders": 0 },
    { "date": "2026-12-08", "revenue": 0, "deliveredOrders": 0 },
    { "date": "2026-12-09", "revenue": 0, "deliveredOrders": 0 },
    { "date": "2026-12-10", "revenue": 0, "deliveredOrders": 0 },
    { "date": "2026-12-11", "revenue": 10000000, "deliveredOrders": 1 },
    { "date": "2026-12-12", "revenue": 1939000, "deliveredOrders": 1 }
  ],
  "topProducts": [
    { "productId": 17, "name": "Nike Zoom Fly 6", "imageUrl": "http://localhost:9020/nike-public/products/nike-zoom-fly-6/1.webp", "quantity": 2, "revenue": 10000000 },
    { "productId": 13, "name": "Nike Revolution 8", "imageUrl": "http://localhost:9020/nike-public/products/nike-revolution-8/1.webp", "quantity": 1, "revenue": 1909000 }
  ],
  "lowStock": {
    "soldOutSizes": 58,
    "lowSizes": 3,
    "products": [
      { "productId": 9, "name": "Nike P-6000", "imageUrl": "http://localhost:9020/nike-public/products/nike-p-6000/1.webp", "soldOutSizes": 11, "lowSizes": 0, "totalStock": 0 },
      { "productId": 18, "name": "Nike Vaporfly 4", "imageUrl": "http://localhost:9020/nike-public/products/nike-vaporfly-4/1.webp", "soldOutSizes": 10, "lowSizes": 1, "totalStock": 3 }
    ]
  }
}
```

Quy tắc của response:
- `from`, `to`, `date` là chuỗi `yyyy-MM-dd` (giờ Việt Nam). `daily` luôn đủ `days` phần tử, tăng dần liên tục từ `from` đến `to`, ngày không có đơn giao là 0.
- `revenue` = Σ `daily[].revenue`; `deliveredOrders` = Σ `daily[].deliveredOrders`.
- `cancelledOrders` là phần đã huỷ **trong** `placedOrders` (đơn đặt trong kỳ), không phải đơn bị huỷ trong kỳ.
- `topProducts`: 0 → 5 phần tử. `name`, `imageUrl` lấy theo sản phẩm **hiện tại** (đổi tên thì hiện tên mới); dòng hàng có `product_id` NULL bị bỏ qua. `imageUrl` là `null` khi sản phẩm không có ảnh.
- `lowStock.soldOutSizes` / `lowSizes` đếm trên mọi sản phẩm `PUBLISHED`. `lowStock.products`: 0 → 5 sản phẩm có ít nhất một size hết hoặc sắp hết, xếp theo (số size hết + sắp hết) giảm dần, rồi `totalStock` tăng dần, rồi `productId` tăng dần; `totalStock` là tổng tồn mọi size của sản phẩm.

Trong ví dụ: đơn 1 có 2 đôi Zoom Fly 6 (5.000.000 × 2, miễn phí giao) = 10.000.000; đơn 2 có 1 đôi Revolution 8 (1.909.000 + phí giao 30.000) = 1.939.000.

### 5.2 `POST /api/test-support/order-time` — `/test-support/` UPDATE (chỉ profile `local` / `test`)

Đặt thẳng ngày đặt / ngày giao của một đơn. Request (body là entity `ShopOrder`, chỉ đọc 3 field này):
```json
{ "code": "DH2612120031", "createdTime": "2026-12-05T23:59:59", "deliveredTime": "2026-12-06T00:00:00" }
```
Field thời gian không gửi (hoặc `null`) thì giữ nguyên cột đó. Không đổi trạng thái, kho, `updated_time` hay mã đơn. Response `result` = đơn sau khi đổi, kèm `items` (như `order-status`).

### 5.3 Lỗi

| Tình huống | Endpoint | HTTP | Message (nguyên văn) |
|---|---|---|---|
| Không token / token sai | cả 2 | 401 | Please sign in / Invalid or tampered token |
| Thiếu VIEW (noaccess, khách) | summary | 403 | You don't have permission to perform this action. Path: /dashboard/, Action: VIEW |
| Không phải operator | order-time | 403 | You don't have permission to perform this action. Path: /test-support/, Action: UPDATE |
| `days` là số khác 7 / 30 (0, −7, 8, 31, 365) | summary | 400 | Invalid period. |
| `days` không phải số (`abc`) | summary | 400 | Invalid parameter: days |
| POST vào `summary` | summary | 405 | HTTP method not supported |
| `code` thiếu / không có đơn | order-time | 404 | Order not found. |
| Không gửi cả `createdTime` lẫn `deliveredTime` | order-time | 400 | Invalid request |
| Thời gian sai định dạng (`"hôm qua"`) | order-time | 400 | Malformed request body |

Quyền kiểm **trước** `Invalid period.` (noaccess gọi `days=8` nhận 403). Backend phải chặn `days` lạ vì số phần tử `daily` phụ thuộc vào nó.

## 6. Giao diện (chuỗi cố định — test E2E chọn theo đúng các chuỗi này)

Route `/admin`, sidebar giữ nguyên mục "Home", `<title>` giữ "Dashboard | Nike Admin". H1 giữ **"Hi, <tên>"** (nhiều spec cũ chờ lời chào này).

### 6.1 Không có VIEW `DASHBOARD`

Giữ nguyên trang hiện tại: "Pick a feature from the sidebar to get started." + thẻ "Account". Trong lúc chưa biết quyền (`useCanView().isPending`) chỉ hiện H1 và skeleton, không nháy trang chào.

### 6.2 Có VIEW `DASHBOARD`

Không còn thẻ "Account" (tên, email, chức vụ đã có ở menu người dùng góc phải). Từ trên xuống:

**Đầu trang.** Trái: H1, dòng "Here's how your store is doing.". Phải: nhóm nút `role="group"` aria-label **"Period"** gồm hai nút **"Last 7 days"**, **"Last 30 days"**, nút đang chọn có `aria-pressed="true"`. Chọn 30 → URL `?days=30`; chọn 7 → bỏ khoá `days`. Mỗi lần đổi là một mục lịch sử (Back quay lại kỳ trước), F5 giữ kỳ.

**Bốn thẻ số** (1 cột trên điện thoại, 2 cột từ 640px, 4 cột từ 1280px):

| testid | Tiêu đề | Nhãn phạm vi | Số lớn | Dòng phụ |
|---|---|---|---|---|
| `dashboard-revenue` | "Revenue" | "Last 7 days" / "Last 30 days" | `formatVnd(revenue)` | "<n> orders delivered" (1 → "1 order delivered") |
| `dashboard-orders` | "Orders" | như trên | `placedOrders` | "<n> cancelled" |
| `dashboard-pending` | "To confirm" | "Right now" | `pendingOrders` | link **"View orders"** → `/admin/orders?status=PLACED`; thiếu VIEW `SHOP_ORDER` thì chữ "Waiting for confirmation" |
| `dashboard-restock` | "Sizes to restock" | "Right now" | `soldOutSizes + lowSizes` | "<a> sold out · <b> low" |

Số lớn có testid `dashboard-stat-value` trong từng thẻ. Số đếm ≥ 1000 có dấu chấm ngăn nghìn như tiền.

**Thẻ "Revenue by day"** (testid `dashboard-chart`), dòng mô tả "<from> – <to>" kiểu "Dec 6, 2026 – Dec 12, 2026".
- Biểu đồ cột một chuỗi (recharts qua `components/ui/chart.tsx`), màu `--chart-1`, đầu cột bo 4px, lưới ngang mảnh, **không** có chú giải (chỉ một chuỗi), không có số trên từng cột, cao 280px, rộng hết thẻ.
- Trục X nhãn "Dec 6" (kỳ 30 ngày thì tự thưa bớt nhãn); trục Y rút gọn "0", "5M", "10M".
- Rê chuột lên cột: khung (testid `dashboard-chart-tooltip`) "Dec 11, 2026", "10.000.000 ₫", "1 order delivered".
- Không có animation lúc vẽ. Hình vẽ đặt `aria-hidden` (tắt `accessibilityLayer` của recharts để không còn phần tử nhận focus bên trong); kèm **bảng ẩn cho trình đọc màn hình** (`sr-only`), caption "Revenue by day", cột "Date", "Revenue", "Orders delivered", đủ `days` dòng (testid dòng `dashboard-day`).
- Mọi ngày đều 0: thay biểu đồ bằng "No revenue in this period yet." và dòng mờ "Revenue is counted once an order is delivered." (testid `dashboard-chart-empty`).

**Hai bảng cạnh nhau** (một cột dưới 1024px):

| | "Top products" (testid `dashboard-top-products`) | "Low stock" (testid `dashboard-low-stock`) |
|---|---|---|
| Mô tả | "Best sellers by pairs delivered" | "Products with sizes sold out or down to 3 pairs or fewer" |
| Cột | "Product" · "Sold" · "Revenue" | "Product" · "Sold out" · "Low" · "In stock" |
| Dòng | testid `dashboard-top-row`: ảnh 40×40 + tên, `quantity`, `formatVnd(revenue)` | testid `dashboard-low-row`: ảnh + tên, `soldOutSizes`, `lowSizes`, `totalStock` |
| Rỗng | "No products sold in this period yet." | "All sizes are well stocked." |

Tên sản phẩm là link sang `/admin/products/<productId>`; thiếu VIEW `PRODUCT` thì là chữ thường. Cột số căn phải. Không có ảnh thì dùng biểu tượng `ImageOff` như chi tiết đơn.

**Trạng thái.** Tải lần đầu: skeleton đúng bố cục (testid `dashboard-skeleton`, `aria-busy="true"`). Đổi kỳ hoặc tải lại: giữ số cũ, vùng nội dung `aria-busy="true"` và mờ nhẹ cho tới khi có số mới. Lỗi: `AdminListError` với title **"Couldn't load the dashboard"** và nút "Try Again" có sẵn. Không có toast.

Mọi ngày giờ hiển thị lấy từ response, không dùng đồng hồ trình duyệt.

## 7. Việc spec nghiệm thu (Claude) + backend (agy)

### 7.1 Spec nghiệm thu (Claude, viết trước khi giao code)

1. **Mới** `api/DashboardApi.js`: `summary(query)` (khoá `undefined` không gửi; nhận cả chuỗi để thử `abc`), `summaryOk(query)`, `summaryWithPost()`. `api/index.js` thêm `dashboard`. `api/TestSupportApi.js` thêm `setOrderTime(body)`, `setOrderTimeOk(body)`.
2. **Mới** `data/dashboard.js`: `DASHBOARD_MESSAGES`, `DASHBOARD_TEXT` (chuỗi §6), `DASHBOARD_7` / `DASHBOARD_30` / `DASHBOARD_EMPTY` (response mẫu cố định cho mock, ảnh thật từ dữ liệu mẫu), `expectedLowStock(overrides)` (tính từ `products.json` + tồn vừa đặt, không ghi cứng 58 / 3), `addDays(date, n)`, `DASHBOARD_SIZES`.
   Size cho pha `@stock` đề xuất Nike Vomero 18 `1501` → `1504` (theo `laneOf`; luồng F1 dùng 1506 → 1509); lúc viết spec grep lại. Pha `@reset` chạy một mình nên dùng size nào cũng được.
3. Page object **mới** `pages/AdminDashboardPage.js`: `goto({ days })`, `heading`, `period(name)`, `stat(testid)` → `value`, `note`, `scope`; `viewOrders`, `chart`, `chartEmpty`, `dayRows`, `dayRow(date)`, `hoverDay(index)`, `tooltip`, `topRows`, `lowRows`, `productLink(name)`, `loadError`, `tryAgain`, `welcome`. `fixtures/index.js` thêm `adminDashboardPage`.
4. Spec mới:
   - `tests/api/dashboard-giay.api.spec.js`: pha thường TC-01 → TC-04; describe `dashboard-giay số liệu @reset` TC-05 → TC-10 (mỗi test tự `testSupport.reset()` ở đầu).
   - `tests/admin/dashboard-giay.spec.js`: TC-11 → TC-15 ở pha thường (TC-11 → TC-14 và TC-15b gắn `@mock`); TC-16 trong describe `@stock`. Chỉ desktop.
5. Nối spec có sẵn:
   - `tests/e2e-flows/kiem-thu-hoi-quy.spec.js`: thêm chặng vào luồng **TC-18** (giữ ID của luồng, ở plan này là TC-17).
   - `tests/a11y/kiem-thu-giao-dien.spec.js`: thêm test **TC-42** (TC-18 của plan này).
   - `tests/visual/kiem-thu-giao-dien.spec.js` **TC-13**: mock `dashboard/summary` bằng `DASHBOARD_7` rồi chụp lại `admin-dashboard.png` cho `chromium` + `mobile-chrome` (TC-19 của plan này).
6. **Sửa spec lát trước vì dashboard được thêm lại có chủ đích** (ghi §12; cùng cách lát `du-lieu-giay` đã làm với module `CATALOG`):
   - `tests/api/go-lut.api.spec.js`: TC-05 bỏ dòng `GET /dashboard/summary`; TC-10 bỏ `DASHBOARD` khỏi danh sách phải vắng.
   - `tests/system/go-lut.spec.js`: TC-17 bỏ khẳng định không có chữ "Revenue" và sửa tên test; TC-19 bỏ `'Dashboard'` khỏi danh sách phải vắng.
   - `tests/api/du-lieu-giay.api.spec.js`: TC-09 bỏ `DASHBOARD`.
7. `check:tags`: mọi test có `@smoke` hoặc `@regression`.

**Vì sao số chính xác nằm ở pha `@reset`:** dashboard là số toàn cục, test khác tạo và giao đơn song song sẽ làm lệch. Pha `@reset` chạy một worker, reset xong là 0 đơn, nên khẳng định được từng con số. Ở pha `@stock` chỉ kiểm "giao diện = response" và "tăng ít nhất bằng đơn vừa giao".

### 7.2 Backend (agy — `gemini-4-neon-high`, module `business`)

1. Migration `V5__dashboard.sql` (§4).
2. `entity/.../data/mysql/dashboard/DashboardSummary.java` (POJO không phải bảng, kiểu `ProductFacets`): các field §5.1, lớp con static `Day`, `TopProduct`, `LowStock`, `LowStockProduct` (`@Data @NoArgsConstructor @AllArgsConstructor`). Ngày dùng `LocalDate`.
3. `ShopOrderRepository`:
   - `deliveredByDay(LocalDateTime from, LocalDateTime to)`: `SELECT DATE(delivered_time), SUM(total), COUNT(*) … WHERE status = 'DELIVERED' AND delivered_time >= from AND delivered_time < to GROUP BY 1`.
   - `countPlacedBetween(from, to)` và `countPlacedBetween(from, to, status)` trên `created_time`.
   - `updateTimes(id, createdTime, deliveredTime)`: chỉ set cột khác null.
4. `ShopOrderItemRepository.topDelivered(from, to, limit)`: `shop_order_item ⨝ shop_order ⨝ product`, cùng điều kiện như trên, nhóm theo `product.id`, ảnh `sort_order = 1` bằng subquery (mẫu `ProductSizeRepository.listCartRows`), thứ tự §5.1.
5. `ShopOrderService`: hàm mỏng gọi các truy vấn trên; số đơn chờ dùng lại `statusCount(null)`; thêm `setTimes(code, createdTime, deliveredTime)` cho `test-support` (404 "Order not found." → 400 `BAD_REQUEST` khi cả hai null → ghi).
6. `ProductSizeRepository` + `ProductStockService`: hằng `LOW_STOCK_MAX = 3`; `lowStock(int limit)` trả `LowStock` (một câu đếm size hết / sắp hết, một câu nhóm theo sản phẩm có `HAVING`), chỉ sản phẩm `PUBLISHED`.
7. **Mới** `business/dashboard/service/DashboardService.java`: không có repository nên không kế thừa `BaseService`; nhận `ShopOrderService`, `ProductStockService`, `Clock` (cách tạo `Clock` như `ShopOrderService`: zone `Asia/Ho_Chi_Minh`, constructor thứ hai cho unit test). `summary(int days)` `@Transactional(readOnly = true)`: kiểm `days` ∈ {7, 30} → 400 "Invalid period."; tính `from` / `to`; lấp ngày trống; `revenue`, `deliveredOrders` cộng từ `daily`. Không gọi repository của package khác.
8. **Mới** `business/dashboard/controller/DashboardController.java extends BaseController`: `URI = "/dashboard/"`, `GET summary` với `@RequestParam(defaultValue = "7") Integer days`, `checkPermission(principal, URI, "VIEW")` là dòng đầu tiên.
9. `TestSupportController`: `POST order-time`.
10. `app/src/test/.../ApplicationContextTest.java`: bỏ `"vn.aeoc.business.dashboard"` khỏi `REMOVED_PACKAGES` (package này được tạo lại có chủ đích), sửa comment tương ứng.
11. Unit test: `DashboardServiceTest` TC-20 → TC-22, `ShopOrderServiceTest` thêm TC-23.
12. Nghiệm thu của agy: `mvn -q "-Djooq.codegen.skip=true" -pl business -am test` xanh; restart thấy Flyway áp V5; spec API của lát xanh ở pha thường và pha `@reset`.

## 8. Việc frontend (agy — `gemini-4-neon-high`)

1. `pnpm api:types`. **Mới** `src/lib/types/dashboard.ts` (`DashboardSummaryDTO`, `DashboardDays = 7 | 30`).
2. **Mới** `src/lib/axios/dashboard.ts` (`getDashboardSummary(days)`), `src/lib/tanstack/options/dashboard.ts` (`DASHBOARD_QUERY_KEY = ["dashboard"]`, `createDashboardSummaryQueryOptions(days)`, `placeholderData: keepPreviousData`, `retry: 1`; giữ `staleTime` mặc định 0 để quay lại trang là tải lại).
3. **Mới** `src/lib/dashboard.ts`: `dashboardSearchSchema` (`days` chỉ nhận 30, giá trị khác bỏ bằng `.catch(undefined)`), `shortDay("2026-12-06")` → "Dec 6" (đọc thẳng chuỗi, không qua `Date`), `compactVnd(10000000)` → "10M". Ngày đầy đủ dùng lại `formatOrderDate`, tiền dùng `formatVnd`.
4. `src/routes/admin/index.tsx`: `validateSearch`; `isPending` → skeleton; có `canView("DASHBOARD")` → `DashboardPage`; không → trang chào hiện có (tách sang `admin-welcome.tsx`). Không bọc `AdminPermissionGuard` vì người không quyền vẫn vào được trang này.
5. **Mới** `src/components/admin/dashboard/`: `dashboard-page.tsx` (query, trạng thái tải / lỗi, bố cục), `period-switch.tsx`, `stat-card.tsx`, `revenue-chart.tsx` (biểu đồ + bảng `sr-only` + trạng thái rỗng), `top-products.tsx`, `low-stock.tsx`, `product-cell.tsx` (ảnh + tên, có hoặc không có link), `dashboard-skeleton.tsx`, `admin-welcome.tsx`.
6. recharts: `isAnimationActive={false}`, `accessibilityLayer={false}`, `radius={[4, 4, 0, 0]}`; màu chỉ lấy từ biến `--chart-1` để chạy đúng cả nền sáng lẫn tối. Chữ trên trục dùng màu chữ, không dùng màu cột.
7. Sidebar, `AdminLayout`, các trang admin khác: **không sửa**.
8. Nghiệm thu của agy: `pnpm build` xanh, `pnpm lint` 0 error, `tests/admin/dashboard-giay.spec.js --project=chromium` xanh cả hai pha (**không sửa spec**).

Component shadcn dùng: có sẵn trong `components/ui/`: `card`, `chart`, `table`, `button`, `skeleton`, `alert` (qua `AdminListError`); không cần `shadcn add`.

## 9. Test case

"admin" / "noaccess" / "khach1" là token hoặc `storageState` có sẵn. "khách mới" = `newCustomer`. "đặt đơn" = `order.create(orderBody(items))` bằng token khách. "giao đơn" = admin `changeStatusOk` CONFIRMED → SHIPPING → DELIVERED. T = `to` của `summary()` (ngày theo server, không lấy đồng hồ máy chạy test). Không ghi project = `api` (loại api) hoặc `chromium` (loại e2e).

| ID | Loại | Mô tả | Tiền điều kiện | Bước | Kết quả mong đợi |
|---|---|---|---|---|---|
| TC-01 | api | Hình dạng + bất biến của response `@smoke` | pha thường | admin `summary()`, `summary({days: 7})`, `summary({days: ""})`, `summary({days: 30})` | 200; 3 lần đầu `days` 7, lần cuối 30; đủ đúng các khoá §5.1; `daily` có 7 / 30 phần tử, ngày liên tục từ `from` đến `to`; `from` = T − 6 / T − 29; Σ `daily.revenue` = `revenue`; Σ `daily.deliveredOrders` = `deliveredOrders`; `topProducts` và `lowStock.products` ≤ 5 phần tử, đúng thứ tự §5.1; `cancelledOrders` ≤ `placedOrders` |
| TC-02 | api | Quyền `summary` | pha thường | `summary()` và `summary({days: 8})` bằng noaccess, khach1; `summary()` không token, token `abc.def.ghi` | noaccess / khach1: 403 "… Path: /dashboard/, Action: VIEW" cả khi `days` sai; 401 "Please sign in"; 401 "Invalid or tampered token" |
| TC-03 | api | `days` sai, sai method | pha thường | admin `days` = 0, −7, 8, 31, 365; `abc`; `POST /dashboard/summary` | 400 "Invalid period." × 5; 400 "Invalid parameter: days"; 405 "HTTP method not supported" |
| TC-04 | api | `test-support/order-time`: quyền + lỗi; dòng resource | pha thường | `setOrderTime({code: "DH0000000000", createdTime: …})` bằng không token, noaccess, khach1, admin; admin body `{}`; admin `createdTime: "hôm qua"`; admin `resource.list()` | 401 "Please sign in"; 403 "… Path: /test-support/, Action: UPDATE" × 2; 404 "Order not found." × 2; 400 "Malformed request body"; có resource `DASHBOARD`: name "Dashboard", uri `/dashboard/`, actions `["VIEW"]`, cùng module với `PRODUCT` |
| TC-05 | api | Cửa hàng chưa có đơn (`@reset`) | vừa reset | admin `summary()`, `summary({days: 30})` | `revenue`, `deliveredOrders`, `placedOrders`, `cancelledOrders`, `pendingOrders` đều 0; mọi `daily` là 0; `topProducts` []; `lowStock` bằng `expectedLowStock()` (58 hết, 3 sắp hết; dòng đầu Nike P-6000 11 / 0 / 0, dòng hai Nike Vaporfly 4 10 / 1 / 3) |
| TC-06 | api | Chỉ đơn đã giao mới là doanh thu (`@reset`) `@smoke` | reset; khách mới đặt 6 đơn, mỗi đơn 1 đôi dưới 5.000.000 ₫ | để nguyên 1; CONFIRMED 1; SHIPPING 1; giao 1; huỷ 1; 1 đơn đặt `DELIVERED` bằng `order-status` (không có `delivered_time`); `summary()` | `revenue` = `total` của đúng đơn đã giao (gồm 30.000 phí giao); `deliveredOrders` 1; `placedOrders` 6; `cancelledOrders` 1; `pendingOrders` 1; phần tử `daily` cuối có `revenue` đó; `topProducts` 1 dòng, `revenue` = `subtotal` (không gồm phí giao) |
| TC-07 | api | Biên ngày của kỳ 7 / 30 (`@reset`) | reset; khách mới đặt và giao 5 đơn | `order-time` đặt `deliveredTime`: (1) T 23:59:59; (2) T−6 00:00:00; (3) T−7 23:59:59; (4) T−29 00:00:00; (5) T−30 23:59:59; `summary` 7 và 30. Sau đó `createdTime` đơn 4 = T−6 00:00:00, đơn 5 = T−7 23:59:59; `summary` lại. Cuối cùng `setOrderTime({code})` không có thời gian | 7 ngày: `deliveredOrders` 2, rơi vào `daily[0]` và `daily[6]`; 30 ngày: 4, rơi vào `daily[0]`, `[22]`, `[23]`, `[29]`; `revenue` = tổng `total` của đúng các đơn đó; `placedOrders` 7 ngày từ 5 còn 4, 30 ngày vẫn 5; lần cuối: 400 "Invalid request" |
| TC-08 | api | Xếp hạng sản phẩm bán chạy (`@reset`) | reset; đặt tồn đủ cho 6 sản phẩm A → F | giao các đơn: A 5 đôi (một đơn 2 size, 2 + 3); B 3; C 3 (giá C > B); D 2; E 1, F 1 (giá E > F); đặt thêm đơn F 9 đôi **không** giao; `summary()` | đúng 5 dòng theo thứ tự A, C, B, D, E; `quantity` 5, 3, 3, 2, 1; `revenue` = Σ `lineTotal`; `name`, `imageUrl` đúng sản phẩm; F không có mặt |
| TC-09 | api | Ngưỡng tồn kho thấp 0 / 1 / 3 / 4, sản phẩm ẩn (`@reset`) | reset; ghi `lowStock` ban đầu | `setStock` 4 size đang 20 của Nike Air Force 1 '07 (id 1): 0, 1, 3, 4; `setStock` một size của sản phẩm ẩn (id 31) = 0 | `soldOutSizes` +1, `lowSizes` +2 (size còn 4 đôi không tính; sản phẩm ẩn không tính); Air Force 1 '07 đứng thứ ba, sau P-6000 và Vaporfly 4: 2 hết, 2 sắp hết, `totalStock` đúng tổng; toàn khối bằng `expectedLowStock(overrides)` |
| TC-10 | api | Chức vụ được cấp VIEW (`@reset`) | reset | admin cấp `DASHBOARD` VIEW cho "No Access" (`permission.updateOk`); noaccess `summary()`; admin thu hồi (trong `finally`); noaccess `summary()` | 200, `days` 7; sau thu hồi 403 "… Path: /dashboard/, Action: VIEW" (hiệu lực ngay, không cần đăng nhập lại) |
| TC-11 | e2e | Nội dung dashboard (`@mock`) `@smoke` | admin; mock `DASHBOARD_7` (số như §5.1) | mở `/admin`; đọc trang; rê chuột lên cột Dec 11 | `<title>` "Dashboard \| Nike Admin", H1 "Hi, Administrator", "Here's how your store is doing."; "Last 7 days" `aria-pressed` true; Revenue "11.939.000 ₫" + "2 orders delivered"; Orders "5" + "1 cancelled"; To confirm "1" + "View orders"; Sizes to restock "61" + "58 sold out · 3 low"; mô tả biểu đồ "Dec 6, 2026 – Dec 12, 2026"; bảng ẩn 7 dòng, dòng Dec 11 "10.000.000 ₫" / "1"; tooltip "Dec 11, 2026", "10.000.000 ₫", "1 order delivered"; Top products 2 dòng, Low stock 2 dòng đúng số; không còn thẻ "Account"; không có lỗi trên trang |
| TC-12 | e2e | Đổi kỳ, URL, F5, Back, `days` sai (`@mock`) | admin; mock trả `DASHBOARD_7` / `DASHBOARD_30` theo query | bấm "Last 30 days"; F5; Back; mở `/admin?days=abc`, `/admin?days=8` | đúng 1 request `days=30`; URL `?days=30`; nút 30 được chọn; nhãn phạm vi Revenue / Orders "Last 30 days", To confirm / Sizes to restock vẫn "Right now"; bảng ẩn 30 dòng; F5 giữ kỳ 30; Back về 7 ngày, URL không có `days`; hai URL sai: kỳ 7 ngày, không có request nào mang `days` khác 7 |
| TC-13 | e2e | Kỳ chưa có doanh thu, đủ hàng (`@mock`) | admin; mock `DASHBOARD_EMPTY` | mở `/admin` | Revenue "0 ₫" + "0 orders delivered"; "No revenue in this period yet." + "Revenue is counted once an order is delivered."; không có biểu đồ; "No products sold in this period yet."; Sizes to restock "0"; "All sizes are well stocked." |
| TC-14 | e2e | API lỗi rồi thử lại; trạng thái tải (`@mock`) | admin; mock 500 cho mọi lần gọi đầu, sau đó `DASHBOARD_7` trả chậm 800 ms | mở `/admin`; bấm "Try Again" | H1 và nút chọn kỳ vẫn có; "Couldn't load the dashboard", không có toast; sau thử lại: có `aria-busy="true"` trong lúc chờ rồi hiện Revenue "11.939.000 ₫", khung lỗi biến mất |
| TC-15a | e2e | Không có quyền | noaccess, không mock | mở `/admin`; chờ menu tải xong | "Pick a feature from the sidebar to get started.", thẻ "Account" có email; không có chữ "Revenue" hay nút "Last 7 days"; 0 request `dashboard/summary` |
| TC-15b | e2e | Chỉ có quyền `DASHBOARD` (`@mock`) | noaccess; mock `permission/resource` = `DASHBOARD` VIEW, mock `DASHBOARD_7` | mở `/admin` | đủ số liệu; To confirm ghi "Waiting for confirmation", không có link "View orders"; tên sản phẩm ở hai bảng không phải link; sidebar không có "Orders", "Products" |
| TC-16 | e2e | Số thật: giao diện = API, link, cập nhật khi quay lại (`@stock`) `@smoke` | khách mới; `setStock(<size làn>, 20)`; `summaryOk()` trước = B; đặt đơn 1 đôi | admin mở `/admin` (bắt response R1); bấm "View orders"; giao đơn bằng API; bấm "Home" (bắt response R2); bấm một tên trong Low stock | mọi thẻ, bảng ẩn, Top products, Low stock khớp từng giá trị với R1; "View orders" → `/admin/orders?status=PLACED`, tab "Order Placed" đang chọn; R2: `revenue` ≥ B + `total` đơn, `deliveredOrders` ≥ B + 1, thẻ Revenue = `formatVnd(R2.revenue)` mà không F5; bấm tên → `/admin/products/<id>` |
| TC-17 | e2e | Luồng xuyên suốt: nối vào luồng TC-18 của `e2e-flows` | như luồng đó; đọc `summaryOk()` trước khi giao | sau chặng "Mark as Delivered", quản trị bấm "Home" | Revenue trên trang = response vừa nhận và ≥ số trước + `total` của đơn; các chặng cũ của luồng không đổi |
| TC-18 | e2e | a11y dashboard (TC-42 ở `a11y/kiem-thu-giao-dien`), `chromium` + `mobile-chrome` | admin; mock `DASHBOARD_7`, rồi `DASHBOARD_EMPTY` | quét axe WCAG 2.1 AA hai trạng thái | không có vi phạm mới ngoài `a11y-known.json`; TC-30 (quét `/admin` dữ liệu thật) vẫn xanh |
| TC-19 | e2e | Ảnh chuẩn dashboard (sửa TC-13 ở `visual/kiem-thu-giao-dien`), `chromium` + `mobile-chrome` | admin; mock `DASHBOARD_7`; Playwright server Docker | `pnpm test:visual:update` một lần, xem ảnh bằng mắt, rồi `pnpm test:visual` | hai ảnh `admin-dashboard.png` mới: không vỡ bố cục, điện thoại xếp một cột, nhãn trục không đè nhau; chạy lại lệch 0 pixel; các ảnh khác không đổi |
| TC-20 | unit | `summary` lấp ngày trống và cộng tổng | `Clock` 2026-12-12 10:00 giờ VN; mock service trả 2 ngày có đơn | `summary(7)`, `summary(30)` | gọi truy vấn với khoảng [2026-12-06T00:00, 2026-12-13T00:00) và [2026-11-13T00:00, 2026-12-13T00:00); `daily` đủ 7 / 30 ngày, đúng chỗ; tổng = Σ ngày |
| TC-21 | unit | `days` không hợp lệ | mock | `summary` với 0, −7, 8, 31, 365 | `AppException` "Invalid period."; không gọi service nào |
| TC-22 | unit | "Hôm nay" theo giờ Việt Nam | `Clock` ở 2026-12-31T17:30:00Z | `summary(7)` | `to` 2027-01-01, `from` 2026-12-26 |
| TC-23 | unit | `setTimes` của `test-support` | mock repository | mã không có; cả hai thời gian null; chỉ `createdTime` | 404 "Order not found."; 400, không ghi; ghi đúng một cột, không đổi trạng thái / `updated_time` |

## 10. Tiêu chí hoàn thành

- [x] Mọi TC ở §9 pass (pha thường, `@stock`, `@reset`; unit)
- [x] `mvn test`, `pnpm build`, `pnpm lint` (frontend + automation), `pnpm check:tags` xanh
- [x] Spec lát trước sửa theo §7.1 mục 6 vẫn xanh (`go-lut`, `du-lieu-giay`), `ApplicationContextTest` xanh
- [x] Smoke `api` + `chromium` xanh; `@a11y` và `@visual` xanh ở `chromium` + `mobile-chrome`
- [x] Có `docs/chuc-nang/dashboard-giay.md`

## 11. Rủi ro / câu hỏi mở

1. **Revenue chỉ tính đơn đã giao**, theo ngày giao, gồm cả phí giao hàng. Đúng với COD (giao xong mới thu tiền), nhưng đơn vừa đặt chưa làm số này tăng. Bạn đồng ý, hay muốn tính mọi đơn chưa huỷ theo ngày đặt?
2. **Chỉ hai kỳ 7 và 30 ngày**, không chọn khoảng tuỳ ý, không so với kỳ trước. Đủ chưa?
3. **Low stock gộp theo sản phẩm** (số size hết, số size còn ≤ 3 đôi), bấm vào thì sang trang sửa để xem từng size. Liệt kê từng size thì dữ liệu mẫu có 58 size hết hàng, bảng sẽ toàn số 0. Đồng ý không?
4. **Thêm `POST /test-support/order-time`** (chỉ profile `local` / `test`) để lùi ngày đơn. Không có nó thì không kiểm được biên ngày qua API (TC-07), chỉ còn unit test. Đồng ý không?
5. **Dashboard nằm ngay ở `/admin`** (mục "Home"), không thêm mục sidebar mới. Người không có quyền vẫn thấy trang chào. Đồng ý không?
6. Lát này **sửa 5 chỗ ở spec cũ và 1 unit test** vì chúng khẳng định dashboard đã bị gỡ (§7.1 mục 6, §7.2 mục 10). Lý do là yêu cầu đổi, không phải sửa cho test xanh.
7. Chạy test đúng lúc qua nửa đêm có thể lệch ngày giữa hai lần gọi; chấp nhận, không xử lý riêng.
8. Cây làm việc đang có 15 file jOOQ sinh tự động bị đánh dấu sửa nhưng chỉ khác ký tự xuống dòng. Không thuộc lát này; lúc commit ở phiên C sẽ không đưa vào.

## 12. Nhật ký thực hiện (do /cook và /doc-chuc-nang ghi — nối các phiên A/B/C)

| Thời điểm | Sự kiện |
|---|---|
| 2026-12-12 | Lập plan (draft). Phân công như `quan-ly-don-hang`: Claude plan + test, agy `gemini-4-neon-high` code BE + FE qua Orca |
| 2026-12-12 | Người dùng duyệt → approved. §11 câu 1 → 5 theo đề xuất mặc định của plan (doanh thu = đơn đã giao gồm phí giao, kỳ 7 / 30 ngày, tồn thấp gộp theo sản phẩm ≤ 3 đôi, thêm `test-support/order-time`, dashboard ở "Home") |
| 2026-12-13 | /cook phiên A: status → in-progress. Preflight: `nike-mysql` / `nike-minio` đang tắt → `docker compose up -d`, `backend-restart.sh` (200, schema up to date V4); Orca 1.4.232 sẵn sàng. File bẩn sẵn có: 15 file jOOQ generated (chỉ khác xuống dòng, §11 câu 8), `plan/README.md` (dòng lát), `plan/dashboard-giay.md` (chưa track) |
| 2026-12-13 | Spec nghiệm thu xong (Claude): `api/DashboardApi.js` (+`api/index.js` `dashboard`), `TestSupportApi.setOrderTime(Ok)`, `data/dashboard.js` (chuỗi §6, `DASHBOARD_7/30/EMPTY`, `expectedLowStock`, `addDays`, `DASHBOARD_SIZES`), `pages/AdminDashboardPage.js` + fixture `adminDashboardPage`; `tests/api/dashboard-giay.api.spec.js` (TC-01 → TC-04 pha thường, TC-05 → TC-10 describe `@reset` tự reset đầu mỗi test), `tests/admin/dashboard-giay.spec.js` (TC-11 → TC-14, TC-15a/b pha thường; TC-16 `@stock`); TC-17 nối vào luồng TC-18 `e2e-flows`, TC-18 = TC-42 ở `a11y`, TC-19 sửa TC-13 `visual` (mock `DASHBOARD_7`). Sửa spec lát trước theo §7.1 mục 6: `go-lut.api` TC-05 / TC-10, `system/go-lut` TC-17 / TC-19, `du-lieu-giay.api` TC-09. `eslint.config.js` thêm `expectInvariants` vào `assertFunctionNames`. Lint 0 lỗi, `check:tags` 0 lỗi, `--list` nạp được cả 3 pha. Chạy thử trước backend: 4 test dashboard đỏ (404 đúng kỳ vọng), `go-lut.api` + `du-lieu-giay.api` 20/20 xanh |
| 2026-12-13 | Lệch plan (spec): (1) size `@reset` cụ thể: TC-06 Revolution 8 `1301`, TC-07 `1302`, TC-08 A AF1 `101`+`102` / B Marina `301` / C Dunk Low `202` / D Offcourt `601` / E Pegasus 42 `1601` / F Victori One `1002` (+`1003` đơn 9 đôi không giao), TC-09 AF1 `101`→`104`, ẩn `3101`; UI TC-16 Vomero 18 `1501`→`1504` theo làn (grep không spec nào khác dùng); (2) TC-04 kiểm thêm `description` của resource; (3) TC-16 so cả R2 với giao diện sau khi bấm "Home"; khi R1 chưa có doanh thu (đầu pha `@stock`) thì khẳng định khung rỗng thay cho bảng ẩn (§6.2); (4) `hoverDay` đặt chuột theo khung `.recharts-cartesian-grid` (lưới ngang bắt buộc theo §6.2) |
| 2026-12-13 | Task backend cho agy: `plan/tasks/dashboard-giay-be.md` |
| 2026-12-13 | Backend xong (agy): V5 resource `DASHBOARD`, `DashboardSummary`, `ShopOrderRepository` / `ShopOrderItemRepository` / `ShopOrderService` (`deliveredByDay`, `countPlacedBetween`, `topDelivered`, `setTimes`), `ProductSizeRepository` / `ProductStockService` (`lowStock`), `DashboardService` / `DashboardController`, `TestSupportController.orderTime`, `ApplicationContextTest`, unit test TC-20 → TC-23. Nghiệm thu xanh: Maven `BUILD SUCCESS` (business 81, app 3 — gồm `DashboardServiceTest` 3, `ShopOrderServiceTest` 16, `ApplicationContextTest` 1), Flyway v5, API pha thường 24/24, `@reset` 6/6, `@stock` 56/56. Không lệch plan |
| 2026-12-13 | Orca: terminal điều phối cũ (`quan-ly-don-hang`) đã bị agy dùng lại nên tạo terminal mới `term_f42ec0bb-ca38-493e-ab19-79d7ca3bd3de` ("COORD claude dashboard-giay") làm `--from` / `check --terminal`; run `run_33b80ae9dd9a`. Backend giao agy `gemini-4-neon-high` (dispatch `ctx_5ace97741ca0`, terminal worker `term_ff130450-…`), `worker_done` succeeded sau ~8 phút, đã ack + release. Phiên B dùng lại run + terminal điều phối này (mất thì tạo terminal mới rồi `run-create` lại) |
| 2026-12-13 | Claude review backend theo `backend/AGENTS.md`: V5 idempotent đúng §4; `DashboardService` không kế thừa `BaseService`, kiểm `days` trước mọi truy vấn, khoảng `[from 00:00, to+1 00:00)` theo `Clock` giờ VN, lấp ngày trống, tổng = Σ `daily`; controller `checkPermission` dòng đầu; `topDelivered` / `lowStock` đúng điều kiện + thứ tự §5.1 (ảnh `sort_order = 1` bằng subquery, chỉ `PUBLISHED`, `HAVING`); `updateTimes` chỉ SET cột khác null (bảng không có `ON UPDATE` nên `updated_time` giữ nguyên); `setTimes` 404 → 400 → ghi → trả kèm items. Không lệch hợp đồng |
| 2026-12-13 | Claude tự chạy lại: `mvn -pl business,app -am test` base 3 + authenticate 10 + business 81 (DashboardServiceTest 3 = TC-20 → TC-22, ShopOrderServiceTest 16 gồm TC-23) + app 3 (ApplicationContextTest), 0 lỗi; `backend-restart.sh` 200 (V5 đã áp từ lượt agy). `pnpm test:api`: pha thường 151 passed, `@stock` 68 passed, `@reset` 10 passed (gồm TC-01 → TC-10 của lát, `go-lut.api` / `du-lieu-giay.api` đã sửa). **phiên A xong** |
| 2026-12-13 | /cook phiên B: preflight `nike-mysql` / `nike-minio` chạy, backend 200, Orca sẵn sàng; không có file bẩn mới ngoài lát. Task frontend cho agy: `plan/tasks/dashboard-giay-fe.md`; dispatch `ctx_877fd747f3a1` (run `run_33b80ae9dd9a`, `--from` terminal điều phối `term_f42ec0bb-…`, worker terminal `term_b9d29d18-…`), `gemini-4-neon-high` |
| 2026-12-13 | Frontend xong (agy): `api:types`, `lib/types/dashboard.ts`, `lib/axios/dashboard.ts`, `lib/tanstack/options/dashboard.ts`, `lib/dashboard.ts`, `components/admin/dashboard/*` (9 file), `routes/admin/index.tsx`. Skill: dùng sẵn shadcn `card`, `badge`, `button`, `chart`, `table`, `empty`, `skeleton`, `alert` (qua `AdminListError`), không `shadcn add`; áp quy tắc UX (compound Card/Empty, semantic tokens `--chart-1`/muted, `flex gap-*`, `size-*`, bảng `sr-only` + `aria-hidden` biểu đồ + skeleton khớp bố cục). Nghiệm thu: `pnpm build` xanh (`built in 14.29s`), `pnpm lint` 0 error (1 warning cũ), `dashboard-giay.spec.js` pha thường 10 passed (6/6 TC-11→TC-15b + 4 setup), `@stock` 5 passed (TC-16 + 4 setup), a11y TC-42 6 passed (`chromium` + `mobile-chrome`). Không lệch plan |
| 2026-12-13 | Orca: agy `worker_done` succeeded sau ~6 phút (`delivery_0d68bf8a30dd` đã ack, dispatch `ctx_877fd747f3a1` đã release) |
| 2026-12-13 | Claude review frontend theo `frontend/AGENTS.md`: chuỗi / testid đúng §6; `useCanView().isPending` → H1 + skeleton, không có VIEW → `AdminWelcome` và không gọi `summary`; `days` chỉ nhận 30 (`.catch(undefined)`), chọn 7 bỏ khoá `days`, mỗi lần đổi một mục lịch sử; `keepPreviousData` + `retry: 1` + `staleTime` 0; vùng nội dung `aria-busy` chỉ khi `isFetching`, lỗi không có dữ liệu → `AdminListError` "Couldn't load the dashboard", không toast; recharts tắt animation / `accessibilityLayer`, lưới ngang, `--chart-1`, bọc `aria-hidden` + bảng `sr-only`; ngày đọc thẳng chuỗi; type tay khớp `api.gen.ts`. Không cần vòng sửa. `pnpm build` xanh, `pnpm lint` 0 error (1 warning cũ `data-table-advanced.tsx`) |
| 2026-12-13 | Nghiệm thu Claude (headless): `admin/dashboard-giay` + `system/go-lut` pha thường 19/19 (gồm setup); a11y TC-42 + TC-30 `chromium` + `mobile-chrome` 8/8 (lượt đầu setup `noaccess` trễ chuyển hướng login, chạy lại xanh); `@stock` `admin/dashboard-giay` TC-16 + `e2e-flows/kiem-thu-hoi-quy` (gồm luồng TC-18 = TC-17 plan) 13/13. TC-19: `pnpm test:visual:update -g "TC-13 "` chỉ ghi lại 2 ảnh `admin-dashboard.png` (`chromium`, `mobile-chrome`), xem bằng mắt: desktop 4 thẻ 1 hàng, điện thoại 1 cột, nhãn trục không đè; `pnpm test:visual` 29 passed / 3 failed — TC-13 dashboard xanh; 3 đỏ **có sẵn, ngoài lát**: TC-14 `admin-roles.png` (ảnh chuẩn còn sidebar trước lát `quan-ly-don-hang`, thiếu nhóm "Sales / Orders") và TC-07 `cart.png` `chromium` + `mobile-chrome` (viền nút tim); không cập nhật ảnh ngoài lát. Smoke `api` + `chromium`: thường 51 passed / 5 skipped, `@stock` 19, `@reset` 1, 0 đỏ |
| 2026-12-13 | Chạy có giao diện (`E2E_SLOWMO=400`, `--headed`): pha thường 10/10, `@stock` 5/5 (gồm setup); 8 ảnh tài liệu ở `docs/chuc-nang/img/dashboard-giay/` (01 → 08). Ghi chú nhỏ cho tài liệu: ở 1280px tiêu đề "Sizes to restock" xuống 2 dòng nên số lớn thẻ này thấp hơn 3 thẻ kia (không lệch §6). **phiên B xong** |
| 2026-12-13 | /doc-chuc-nang phiên C: viết `docs/chuc-nang/dashboard-giay.md` (23 TC pass: 10 API + 9 giao diện + 4 unit; JUnit business 81 / app 3; 8 ảnh), thêm dòng vào `docs/chuc-nang/README.md` + `plan/README.md`, §10 đã đánh dấu, status → done; commit + push `feature/dashboard-giay` + mở PR vào `main`. Không có vòng sửa BE / FE. Ngoài lát: 3 ảnh visual đỏ có sẵn (`admin-roles`, `cart` × 2) |
