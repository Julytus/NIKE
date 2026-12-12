# Dashboard giày: /admin hiện doanh thu, số đơn, sản phẩm bán chạy, tồn kho thấp (7 / 30 ngày)

> Lát 3.3 · plan: [plan/dashboard-giay.md](../../plan/dashboard-giay.md) · module: `entity`, `business.dashboard`, `business.shoporder`, `business.product`; `frontend/` (khu quản trị), `automation/`

## 1. Mục tiêu

Nhân viên có quyền `DASHBOARD` vào **`/admin`** (mục "Home" ở sidebar) là thấy ngay tình hình cửa hàng trong 7 hoặc 30 ngày gần nhất: thu được bao nhiêu tiền, có bao nhiêu đơn, bao nhiêu đơn đang chờ xác nhận, giày nào bán chạy, giày nào sắp hết hàng. Từ mỗi số bấm được sang đúng trang để xử lý (danh sách đơn chờ, trang sửa sản phẩm). Người không có quyền vẫn thấy trang chào như trước.

| Có làm | Không làm (để lát sau) |
|---|---|
| Migration `V5__dashboard.sql`: chỉ thêm dòng resource `DASHBOARD` | Bảng tổng hợp sẵn, cache số liệu (dữ liệu đồ án nhỏ, truy vấn thẳng) |
| `GET /dashboard/summary?days=7\|30`: doanh thu, số đơn, doanh thu từng ngày, 5 giày bán chạy, tồn kho thấp | Chọn khoảng ngày tuỳ ý, so với kỳ trước, xuất Excel, doanh thu theo danh mục |
| `/admin`: nút chọn kỳ (lưu trên URL), 4 thẻ số, biểu đồ cột "Revenue by day", bảng "Top products", bảng "Low stock" | Tự làm mới theo thời gian thực, thông báo khi hết hàng |
| `POST /test-support/order-time` (chỉ profile `local` / `test`): lùi ngày đặt / ngày giao để kiểm biên ngày | Đơn payOS, hoàn tiền (lát `thanh-toan-payos`) |

## 2. Tác nhân và phân quyền

| Tác nhân | Quyền (resource `DASHBOARD`, uri `/dashboard/`) | Ghi chú |
|---|---|---|
| `admin@nike.local` (operator) | VIEW | Operator có toàn quyền nên không cần dòng `permission` |
| Chức vụ được cấp VIEW | VIEW | Thấy đủ số liệu. Link sang đơn hàng chỉ hiện khi có VIEW `SHOP_ORDER`, link sang sản phẩm chỉ hiện khi có VIEW `PRODUCT`; thiếu quyền thì hiện chữ thường |
| `noaccess@nike.local`, khách | — | API 403 "You don't have permission to perform this action. Path: /dashboard/, Action: VIEW"; `/admin` vẫn là trang chào + thẻ "Account", **không** gọi `dashboard/summary` |
| Chưa đăng nhập | — | API 401 "Please sign in"; `/admin` chuyển `/login` |

`POST /test-support/order-time` dùng quyền `/test-support/` UPDATE như các endpoint `test-support` khác (chỉ operator).

## 3. Luồng hoạt động

**Cách tính (một định nghĩa dùng cho mọi chỗ trên trang)**

| Số | Tính từ | Theo kỳ? |
|---|---|---|
| Revenue | Σ `shop_order.total` (gồm phí giao hàng) của đơn `DELIVERED` có `delivered_time` trong kỳ. Đơn COD chỉ thu được tiền khi giao xong, nên đơn chưa giao **không** tính | có |
| Revenue by day | Như trên, nhóm theo ngày của `delivered_time`; ngày không có đơn là 0 | có |
| Orders | Số đơn có `created_time` trong kỳ, mọi trạng thái; kèm số đơn hiện là `CANCELLED` | có |
| To confirm | Số đơn đang `PLACED`, không giới hạn ngày (trùng số badge cạnh "Orders" ở sidebar) | không |
| Top products | Dòng hàng của các đơn được tính vào Revenue, nhóm theo sản phẩm: số đôi, Σ `line_total` (không gồm phí giao). Xếp số đôi giảm dần, rồi tiền giảm dần, rồi `productId` tăng dần; lấy 5 | có |
| Low stock | Size của sản phẩm `PUBLISHED`: hết hàng (`stock = 0`) và sắp hết (`1 ≤ stock ≤ 3`, cùng ngưỡng "Just a few left" ở cửa hàng) | không |

**Kỳ** `days` = 7 hoặc 30 ngày, **gồm cả hôm nay**, theo giờ `Asia/Ho_Chi_Minh`: `to` = hôm nay, `from` = hôm nay − (days − 1); tính từ `from 00:00:00` đến trước `00:00:00` ngày mai. Ví dụ hôm nay 12/12/2026: 7 ngày = 06/12 → 12/12; 30 ngày = 13/11 → 12/12.

**Luồng chính: xem tình hình rồi xử lý**
1. Nhân viên đăng nhập → `/admin`: "Hi, Administrator", "Here's how your store is doing.", nút "Last 7 days" đang chọn.
2. Bốn thẻ số: Revenue (kèm "n orders delivered"), Orders (kèm "n cancelled"), To confirm, Sizes to restock (kèm "a sold out · b low").
3. Biểu đồ "Revenue by day" có một cột mỗi ngày; rê chuột lên cột thấy ngày, số tiền và số đơn đã giao.
4. Bấm **Last 30 days** → URL `/admin?days=30`, Revenue / Orders / biểu đồ / Top products đổi theo; To confirm và Low stock giữ nguyên (không theo kỳ).
5. Bấm "View orders" ở thẻ To confirm → `/admin/orders?status=PLACED`; duyệt và giao đơn xong bấm "Home" → số đã cập nhật, không cần F5.
6. Ở bảng "Low stock" bấm tên một sản phẩm → `/admin/products/<id>` để nhập thêm tồn.

**Luồng thay thế**
- A1 (kỳ chưa có đơn giao): Revenue "0 ₫", chỗ biểu đồ hiện "No revenue in this period yet.", Top products hiện "No products sold in this period yet."; các khối khác bình thường.
- A2 (mọi size đủ hàng): Sizes to restock "0", bảng Low stock hiện "All sizes are well stocked.".
- A3 (chỉ có quyền `DASHBOARD`): đủ số liệu, không có link "View orders" (thay bằng chữ "Waiting for confirmation") và tên sản phẩm không phải link.

**Ngoại lệ**
- E1 (không có quyền): trang chào như cũ (§2).
- E2 (API lỗi / mất mạng): vẫn có lời chào và nút chọn kỳ; nội dung thay bằng khung "Couldn't load the dashboard" + "Try Again". Bấm thử lại thành công thì hiện số liệu.
- E3 (`?days=` sai trên URL, vd `abc`, `8`): giao diện bỏ khoá sai, dùng 7 ngày. Gọi thẳng API với giá trị đó thì 400.
- E4 (đơn `DELIVERED` không có `delivered_time`, chỉ xảy ra khi đặt trạng thái bằng `test-support/order-status`): không tính vào Revenue / Top products.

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

Migration [`V5__dashboard.sql`](../../backend/app/src/main/resources/db/migration/V5__dashboard.sql), viết chạy lại không lỗi (`INSERT … WHERE NOT EXISTS`). Lát này **không thêm bảng, cột hay index**: lọc đơn `DELIVERED` / `PLACED` dùng được index `idx_shop_order_status_time` của lát `quan-ly-don-hang`; vì schema không đổi nên không phải sinh lại jOOQ.

| Bảng | Nội dung | Ghi chú |
|---|---|---|
| `resource` | 1 dòng: "Dashboard", code `DASHBOARD`, uri `/dashboard/`, actions `["VIEW"]`, module `CATALOG` | Operator có toàn quyền; chức vụ khác được cấp qua màn phân quyền |

Số liệu đọc từ `shop_order` (`total`, `status`, `created_time`, `delivered_time`), `shop_order_item` (`product_id`, `quantity`, `line_total`), `product`, `product_image` (ảnh `sort_order = 1`) và `product_size`. Chọn truy vấn thẳng vào bảng nghiệp vụ thay cho bảng tổng hợp: dữ liệu đồ án nhỏ, số luôn khớp với trang đơn hàng và không có chuyện lệch giữa hai nơi.

## 5. API

Prefix `/api`, response bọc `{ code, message, result }`. Controller mới [`DashboardController`](../../backend/business/src/main/java/vn/aeoc/business/dashboard/controller/DashboardController.java) chỉ kiểm quyền rồi gọi [`DashboardService`](../../backend/business/src/main/java/vn/aeoc/business/dashboard/service/DashboardService.java). Service không có repository riêng: nó gọi `ShopOrderService` (doanh thu theo ngày, đếm đơn, top sản phẩm) và `ProductStockService` (tồn kho thấp), nên mỗi package vẫn chỉ đọc bảng của mình.

| Method | Path | Quyền | Mô tả |
|---|---|---|---|
| GET | `/dashboard/summary?days=7\|30` | VIEW `DASHBOARD` | Toàn bộ số liệu của trang; `days` mặc định 7 |
| POST | `/test-support/order-time` | `/test-support/` UPDATE (chỉ `local` / `test`) | Đặt thẳng `createdTime` / `deliveredTime` của một đơn theo `code` (không đổi trạng thái, kho, `updated_time`) |

`result` của `summary`: `days`, `from`, `to` (chuỗi `yyyy-MM-dd`, giờ Việt Nam), `revenue`, `deliveredOrders`, `placedOrders`, `cancelledOrders`, `pendingOrders`, `daily[]` (`date`, `revenue`, `deliveredOrders`), `topProducts[]` (`productId`, `name`, `imageUrl`, `quantity`, `revenue`) và `lowStock` (`soldOutSizes`, `lowSizes`, `products[]` gồm `productId`, `name`, `imageUrl`, `soldOutSizes`, `lowSizes`, `totalStock`). Các bất biến: `daily` luôn đủ `days` phần tử liên tục từ `from` đến `to`; `revenue` và `deliveredOrders` bằng tổng của `daily`; `cancelledOrders` là phần đã huỷ **trong** `placedOrders`; `topProducts` và `lowStock.products` tối đa 5 phần tử.

Quyền được kiểm **trước** `days`: tài khoản không quyền gọi `days=8` vẫn nhận 403. Backend chặn `days` lạ vì số phần tử `daily` phụ thuộc vào nó.

| Tình huống | HTTP | Message |
|---|---|---|
| Không token / token sai | 401 | Please sign in / Invalid or tampered token |
| Thiếu VIEW `DASHBOARD` | 403 | You don't have permission to perform this action. Path: /dashboard/, Action: VIEW |
| `days` là số khác 7 / 30 (0, −7, 8, 31, 365) | 400 | Invalid period. |
| `days` không phải số | 400 | Invalid parameter: days |
| POST vào `summary` | 405 | HTTP method not supported |
| `order-time`: không phải operator | 403 | … Path: /test-support/, Action: UPDATE |
| `order-time`: `code` không có đơn | 404 | Order not found. |
| `order-time`: không gửi cả hai thời gian | 400 | Invalid request |
| `order-time`: thời gian sai định dạng | 400 | Malformed request body |

## 6. Giao diện

Route `/admin` (`routes/admin/index.tsx`, `<title>` "Dashboard | Nike Admin", search param `days` chỉ nhận 30). Không bọc `AdminPermissionGuard` vì người không quyền vẫn vào được trang này: khi chưa biết quyền chỉ hiện H1 và skeleton, có VIEW `DASHBOARD` thì hiện dashboard, không thì hiện `AdminWelcome` (trang chào cũ). Thành phần ở `components/admin/dashboard/`: `dashboard-page`, `period-switch`, `stat-card`, `revenue-chart`, `top-products`, `low-stock`, `product-cell`, `dashboard-skeleton`, `admin-welcome`.

- **Chọn kỳ**: nhóm nút "Period" gồm "Last 7 days" / "Last 30 days"; mỗi lần đổi là một mục lịch sử (Back quay lại kỳ trước), F5 giữ kỳ.
- **Bốn thẻ số**: Revenue, Orders, To confirm, Sizes to restock; hai thẻ đầu có nhãn phạm vi theo kỳ, hai thẻ sau là "Right now".
- **Biểu đồ "Revenue by day"**: cột một chuỗi (recharts, màu `--chart-1`, không animation), tooltip ngày + tiền + số đơn; hình vẽ ẩn với trình đọc màn hình và có bảng `sr-only` cùng số liệu. Mọi ngày bằng 0 thì thay bằng "No revenue in this period yet.".
- **Hai bảng**: "Top products" (Product, Sold, Revenue) và "Low stock" (Product, Sold out, Low, In stock), tên sản phẩm là link khi có quyền.
- **Trạng thái**: tải lần đầu là skeleton đúng bố cục; đổi kỳ giữ số cũ và đánh dấu `aria-busy` cho tới khi có số mới (`keepPreviousData`); lỗi hiện "Couldn't load the dashboard" + "Try Again", không toast.

![Dashboard 7 ngày](img/dashboard-giay/01-dashboard-7-ngay.png)
Dashboard kỳ 7 ngày với bốn thẻ số, biểu đồ "Revenue by day" và hai bảng "Top products" / "Low stock" (TC-11).

![Tooltip biểu đồ](img/dashboard-giay/02-tooltip.png)
Rê chuột lên một cột hiện khung ngày, số tiền và số đơn đã giao (TC-11).

![Dashboard 30 ngày](img/dashboard-giay/03-dashboard-30-ngay.png)
Sau khi bấm "Last 30 days": URL có `?days=30`, nhãn phạm vi đổi, trục X thưa bớt nhãn (TC-12).

![Kỳ chưa có doanh thu](img/dashboard-giay/04-dashboard-rong.png)
Kỳ chưa có đơn giao và mọi size đủ hàng: các trạng thái rỗng của biểu đồ và hai bảng (TC-13).

![Lỗi tải](img/dashboard-giay/05-loi-tai.png)
API lỗi: vẫn có lời chào và nút chọn kỳ, nội dung thay bằng "Couldn't load the dashboard" và "Try Again" (TC-14).

![Không có quyền](img/dashboard-giay/06-khong-quyen.png)
Tài khoản `noaccess` vẫn thấy trang chào và thẻ "Account", không có dashboard (TC-15a).

![Chỉ có quyền DASHBOARD](img/dashboard-giay/07-chi-quyen-dashboard.png)
Chức vụ chỉ có `DASHBOARD`: đủ số liệu, "Waiting for confirmation" thay link "View orders", tên sản phẩm là chữ thường (TC-15b).

![Số liệu thật](img/dashboard-giay/08-so-lieu-that.png)
Dashboard với dữ liệu thật sau khi khách đặt đơn và quản trị giao đơn: giao diện khớp từng giá trị với response API (TC-16).

Ghi chú: ở độ rộng 1280px tiêu đề "Sizes to restock" xuống 2 dòng nên số lớn của thẻ này thấp hơn ba thẻ còn lại; không ảnh hưởng chức năng. Giao diện quản trị chỉ cần xếp một cột trên điện thoại (ảnh chuẩn `mobile-chrome` đã kiểm bằng mắt), chưa thiết kế riêng.

## 7. Kiểm thử

Test nghiệm thu viết trước khi code: API ở [`dashboard-giay.api.spec.js`](../../automation/tests/api/dashboard-giay.api.spec.js) (TC-01 → TC-04 pha thường, TC-05 → TC-10 pha `@reset`), giao diện ở [`dashboard-giay.spec.js`](../../automation/tests/admin/dashboard-giay.spec.js) (TC-11 → TC-16), luồng TC-17 trong `tests/e2e-flows/kiem-thu-hoi-quy.spec.js`, a11y TC-18 (TC-42) trong `tests/a11y/kiem-thu-giao-dien.spec.js`, ảnh chuẩn TC-19 (TC-13) trong `tests/visual/kiem-thu-giao-dien.spec.js`. Số chính xác (doanh thu, xếp hạng, biên ngày, ngưỡng tồn) kiểm ở pha `@reset` chạy một worker vì dashboard là số toàn cục; ở pha `@stock` chỉ so "giao diện = response" và "tăng ít nhất bằng đơn vừa giao".

| ID | Loại | Nội dung | Kết quả |
|---|---|---|---|
| TC-01 | api | Hình dạng + bất biến của response (`days` 7 / 30, `daily` liên tục, tổng khớp, ≤ 5 phần tử) (`@smoke`) | Pass |
| TC-02 | api | Quyền `summary`: noaccess / khách 403 kể cả khi `days` sai, không token / token sai 401 | Pass |
| TC-03 | api | `days` sai → "Invalid period." × 5, `abc` → "Invalid parameter: days", POST → 405 | Pass |
| TC-04 | api | `test-support/order-time`: quyền, 404, 400; dòng resource `DASHBOARD` cùng module `PRODUCT` | Pass |
| TC-05 | api | Cửa hàng chưa có đơn: mọi số 0, `topProducts` rỗng, `lowStock` đúng dữ liệu mẫu (`@reset`) | Pass |
| TC-06 | api | Chỉ đơn đã giao là doanh thu; `topProducts.revenue` không gồm phí giao (`@reset`, `@smoke`) | Pass |
| TC-07 | api | Biên ngày của kỳ 7 / 30 bằng `order-time`; `placedOrders` theo `createdTime` (`@reset`) | Pass |
| TC-08 | api | Xếp hạng bán chạy theo số đôi → tiền, đơn chưa giao không tính (`@reset`) | Pass |
| TC-09 | api | Ngưỡng tồn kho thấp 0 / 1 / 3 / 4, sản phẩm ẩn không tính (`@reset`) | Pass |
| TC-10 | api | Chức vụ được cấp VIEW xem được, thu hồi thì 403 ngay (`@reset`) | Pass |
| TC-11 | e2e | Nội dung dashboard với số mẫu, tooltip, bảng ẩn, không còn thẻ "Account" (`@mock`, `@smoke`) | Pass |
| TC-12 | e2e | Đổi kỳ, URL, F5, Back, `days` sai trên URL (`@mock`) | Pass |
| TC-13 | e2e | Kỳ chưa có doanh thu, đủ hàng (`@mock`) | Pass |
| TC-14 | e2e | API lỗi rồi thử lại; trạng thái `aria-busy` (`@mock`) | Pass |
| TC-15a | e2e | Không quyền: trang chào, 0 request `summary` | Pass |
| TC-15b | e2e | Chỉ có quyền `DASHBOARD`: không link sang đơn / sản phẩm (`@mock`) | Pass |
| TC-16 | e2e | Số thật: giao diện = API, "View orders", cập nhật khi quay lại "Home" (`@stock`, `@smoke`) | Pass |
| TC-17 | e2e | Luồng xuyên suốt: sau "Mark as Delivered", "Home" hiện đúng Revenue mới (`e2e-flows`) | Pass |
| TC-18 | e2e | a11y dashboard hai trạng thái, `chromium` + `mobile-chrome` (axe WCAG 2.1 AA) | Pass |
| TC-19 | e2e | Ảnh chuẩn `admin-dashboard.png` `chromium` + `mobile-chrome` | Pass |
| TC-20 | unit | `summary` lấp ngày trống, cộng tổng, khoảng truy vấn đúng | Pass |
| TC-21 | unit | `days` không hợp lệ → "Invalid period.", không gọi service nào | Pass |
| TC-22 | unit | "Hôm nay" theo giờ Việt Nam (`Clock` ở 17:30Z → ngày hôm sau) | Pass |
| TC-23 | unit | `setTimes`: 404 / 400 / chỉ ghi cột có giá trị | Pass |

| Tổng hợp | Kết quả |
|---|---|
| Tổng TC | 23/23 pass (10 API + 9 giao diện + 4 unit) |
| JUnit | `DashboardServiceTest` 3/3 (TC-20 → TC-22), `ShopOrderServiceTest` 16/16 (gồm TC-23); module `business` 81 test, `app` 3 test (gồm `ApplicationContextTest`), 0 lỗi |
| Playwright API (`pnpm test:api`, gồm `go-lut.api` / `du-lieu-giay.api` đã sửa) | pha thường 151/151, `@stock` 68/68, `@reset` 10/10 |
| Playwright giao diện, chromium | `admin/dashboard-giay` pha thường 10/10 (gồm 4 setup), `@stock` 5/5 (TC-16, gồm 4 setup); a11y TC-42 + TC-30 `chromium` + `mobile-chrome` 8/8; `e2e-flows` (gồm TC-17) + TC-16 `@stock` 13/13 |
| Ảnh chuẩn | TC-19 xanh ở `chromium` + `mobile-chrome`; `pnpm test:visual` 29/32 pass, 3 đỏ có sẵn ngoài lát (xem §8) |
| Smoke `api` + `chromium` | pha thường 51 pass (5 bỏ qua), `@stock` 19 pass, `@reset` 1 pass, 0 đỏ |
| Chạy `--headed` (slowMo 400) | pha thường 10/10 + `@stock` 5/5; chụp 8 ảnh tài liệu |
| `pnpm build`, `pnpm lint` | Xanh (frontend 0 lỗi, 1 cảnh báo cũ ở `data-table-advanced.tsx`; automation 0 lỗi, `check:tags` 0 lỗi) |

## 8. Điểm lệch plan, lỗi đã biết và việc còn lại

Phân công riêng cho lát này (như `quan-ly-don-hang`): Claude lập plan, viết spec, review, chạy E2E và viết tài liệu; agy (`gemini-4-neon-high`, qua Orca) code backend và frontend, mỗi bên một lượt (~8 phút và ~6 phút), Claude review theo `backend/AGENTS.md` / `frontend/AGENTS.md` và chạy lại toàn bộ nghiệm thu. **Không có vòng sửa nào** ở cả hai bên; hợp đồng API §5 và chuỗi giao diện §6 của plan được giữ nguyên.

Lệch plan (chỉ ở phần spec, không đổi hợp đồng):
- **Size dữ liệu test**: TC-06 dùng Nike Revolution 8 (`1301`), TC-07 `1302`, TC-08 sáu sản phẩm A → F (AF1 `101` + `102`, Marina `301`, Dunk Low `202`, Offcourt `601`, Pegasus 42 `1601`, Victori One `1002` / `1003`), TC-09 AF1 `101` → `104` và size ẩn `3101`; UI TC-16 dùng Nike Vomero 18 `1501` → `1504` theo làn.
- TC-04 kiểm thêm `description` của resource; TC-16 so cả response sau khi bấm "Home" với giao diện, và khi doanh thu ban đầu bằng 0 (đầu pha `@stock`) thì khẳng định khung rỗng thay cho bảng ẩn; `hoverDay` của page object đặt chuột theo khung lưới ngang của biểu đồ.
- **Spec lát trước sửa có chủ đích** vì dashboard được thêm lại: `go-lut.api` TC-05 / TC-10, `system/go-lut` TC-17 / TC-19, `du-lieu-giay.api` TC-09 (bỏ `DASHBOARD` / "Revenue" khỏi danh sách phải vắng), và `ApplicationContextTest` bỏ `vn.aeoc.business.dashboard` khỏi `REMOVED_PACKAGES`. `eslint.config.js` thêm `expectInvariants` vào `assertFunctionNames`.

Lỗi đã biết (có sẵn, ngoài lát, không sửa ở đây):
- `pnpm test:visual` còn 3 ảnh đỏ: `admin-roles.png` (ảnh chuẩn còn sidebar trước lát `quan-ly-don-hang`, thiếu nhóm "Sales / Orders") và `cart.png` ở `chromium` + `mobile-chrome` (viền nút tim). Chỉ cập nhật ảnh `admin-dashboard.png` thuộc lát này.
- Chạy test đúng lúc qua nửa đêm có thể lệch ngày giữa hai lần gọi; chấp nhận, không xử lý riêng.

Việc còn lại: chọn khoảng ngày tuỳ ý / so với kỳ trước, doanh thu theo danh mục, xuất Excel, doanh thu đơn payOS (lát `thanh-toan-payos`), thiết kế riêng cho điện thoại.
