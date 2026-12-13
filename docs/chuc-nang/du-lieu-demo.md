# Dữ liệu demo giống thật

Plan: [plan/du-lieu-demo.md](../../plan/du-lieu-demo.md)

## 1. Mục tiêu

Trước lát này, một máy mới chạy dự án chỉ có 32 đôi giày và 5 tài khoản seed. Dashboard, danh sách đơn và danh sách người dùng đều trống, nên khó trình diễn đồ án. Lát này thêm **dữ liệu demo** gồm khách hàng tên Việt, đơn hàng trải 120 ngày với đủ trạng thái, và danh sách yêu thích. Dữ liệu được sinh **tất định** và **tự nạp khi backend khởi động** ở profile `local`: clone repo, chạy Docker + backend là có ngay.

| Có làm | Không làm |
|---|---|
| 36 khách (2 bị khoá), 180 đơn, ~120 lượt yêu thích, sinh từ `new Random(20261213L)`; ngày tháng tính lùi từ lúc nạp | Thêm giày mới, sửa `products.json` |
| Tự nạp khi khởi động nếu `app.demo-data.enabled=true` (chỉ bật ở `application-local.yml`) và chưa có đơn nào | Đơn `PENDING_PAYMENT`, đơn cho tài khoản seed (`khach1`, `khach2`…) |
| `POST /api/test-support/demo-data` và `pnpm demo:data` để nạp lại sau khi chạy test | Trừ tồn kho theo đơn demo, đổi hành vi `test-support/reset` |

## 2. Tác nhân và phân quyền

| Tác nhân | Việc |
|---|---|
| Người chạy dự án trên máy mới | Khởi động backend → dữ liệu demo tự có |
| Người trình diễn sau khi chạy test | `cd automation && pnpm demo:data` |
| Automation (operator) | `POST /api/test-support/demo-data` (profile `local` / `test`, quyền `/test-support/` UPDATE) |
| Khách demo | Đăng nhập bằng email demo + `Admin@123`, xem đơn và yêu thích của mình |

Không thêm quyền, không migration.

## 3. Dữ liệu được sinh

**Khách hàng (36).** Họ tên tiếng Việt có dấu theo giới tính (18 nữ, 18 nam), ví dụ "Trần Ánh Tuyết", "Đoàn Tiến Dũng". Email có dạng `<tên>.<họ><năm sinh>@example.com`; miền `example.com` dành riêng cho ví dụ (RFC 2606) nên không trùng email người thật. Số điện thoại 10 chữ số theo đầu số di động Việt Nam, không trùng nhau và không trùng số đã có. Thành phố và phường/xã lấy từ hơn 10 tỉnh/thành. Ngày đăng ký rải trong một năm. Mật khẩu là `Admin@123`; 2 tài khoản bị khoá.

**Đơn hàng (180).**
- **Thời gian đặt:** trong 120 ngày gần nhất, càng gần hiện tại càng dày, cuối tuần nhiều hơn.
- **Dòng hàng:** 1–3 dòng, mỗi dòng số lượng 1–2. Sản phẩm chọn theo trọng số "độ hot" cố định, nên bảng "Top products" có thứ tự rõ ràng.
- **Tiền:** giá lấy giá khuyến mãi nếu có; phí ship tính theo `ShippingPolicy` (miễn phí từ 5.000.000 ₫, còn lại 30.000 ₫).
- **Thanh toán:** 70% COD, 30% payOS. Đơn payOS đã thanh toán, có `paid_time` và `payment_ref` = `DEMO-<mã đơn>`.
- **Người nhận:** 20% đơn có người nhận khác chủ tài khoản (mua tặng). Khoảng 25% đơn có ghi chú tiếng Việt.
- **Mã đơn:** sinh bằng đúng hàm của đơn thật (`DH` + ngày + 4 số cuối id).

Mỗi đơn được chọn trước một kết cục: giao thành công (85%) hoặc huỷ (15%). Sau đó dựng các mốc thời gian, và trạng thái là mốc cuối cùng đã qua. Mốc nào chưa tới thì để trống.

```
đặt ─1–8 giờ─► xác nhận ─6–30 giờ─► giao vận chuyển ─1–4 ngày─► đã giao
đặt ─10 phút–6 giờ─► khách huỷ (chưa xác nhận)
đặt ─1–8 giờ─► xác nhận ─1–24 giờ─► cửa hàng huỷ
```

**Yêu thích.** Mỗi khách có 0–8 sản phẩm, ưu tiên những sản phẩm đã mua.

Tồn kho không đổi: đơn demo coi như đã bán xong từ trước, và số tồn trong `products.json` là tồn hiện tại.

## 4. Cách hoạt động

Code nằm ở package `vn.aeoc.business.demo`:

- `DemoDataGenerator`: lớp thuần (không Spring, không DB), chứa mọi quy tắc ở mục 3. Cùng hạt giống, cùng `now` và cùng danh sách sản phẩm thì ra cùng dữ liệu; nhờ vậy unit test được.
- `DemoDataService`: lấy sản phẩm đang bán, gọi generator, rồi ghi qua service của từng package (`UserService.upsertDemoCustomer`, `ShopOrderService.importOrder`, `FavoriteService.importFavorite`). Tất cả chạy trong một transaction. Kết quả tóm tắt được đếm lại từ DB.
- `DemoDataRunner`: chạy sau `ShoeSeedRunner` (`@Order(2)`) khi backend khởi động. Nếu đã có đơn thì log `Demo data: skipped (orders exist)`. Nếu nạp lỗi thì chỉ ghi log, không làm app dừng.

Nạp lại không tạo khách trùng: khách đã có (theo email) được dùng lại `id` và cập nhật thông tin. `test-support/reset` vẫn xoá mọi đơn và yêu thích (kể cả demo) nhưng giữ khách, nên các test cũ không bị ảnh hưởng.

## 5. API và lệnh

`POST /api/test-support/demo-data` (không body) nạp lại dữ liệu mẫu giày rồi nạp dữ liệu demo. Response:

```json
{ "customers": 36, "lockedCustomers": 2, "orders": 180,
  "byStatus": { "PLACED": 4, "CONFIRMED": 3, "SHIPPING": 6, "DELIVERED": 138, "CANCELLED": 29 },
  "favorites": 111, "deliveredRevenue": 746024000, "seededAt": "2026-12-14T00:38:10" }
```

Không có token → 401 "Please sign in"; không phải operator → 403.

`cd automation && pnpm demo:data` in một dòng:

```
Demo data: 36 customers (2 locked), 180 orders, 111 favorites, delivered revenue 746.024.000 ₫
```

## 6. Giao diện sau khi nạp

Dashboard 7 ngày gần nhất có doanh thu, số đơn và biểu đồ doanh thu theo ngày:

![Dashboard có dữ liệu demo](img/du-lieu-demo/01-dashboard.png)

Danh sách đơn quản trị: 180 đơn với tên khách tiếng Việt, đủ các tab trạng thái:

![Danh sách đơn](img/du-lieu-demo/02-don-hang.png)

Danh sách người dùng lọc theo `example.com`:

![Khách demo](img/du-lieu-demo/03-nguoi-dung.png)

Một khách demo (19 đơn) xem đơn và danh sách yêu thích của mình:

![Đơn của khách](img/du-lieu-demo/04-don-cua-khach.png)

![Yêu thích của khách](img/du-lieu-demo/05-yeu-thich-cua-khach.png)

## 7. Điểm lệch plan

- §5.4: biến môi trường của script là `API_URL` (như `utils/env.js`), không phải `E2E_API_URL`. Đã sửa plan trước khi giao việc.
- agy thêm 3 trường `cityName`, `subdistrictName`, `createdAt` vào POJO `User` (cột có sẵn trong `user_app`) để ghi thông tin khách. Response trả về có thêm các khoá này; các test của `quan-ly-nguoi-dung` vẫn xanh.

## 8. Kiểm thử

| TC | Loại | Nội dung | Kết quả |
|---|---|---|---|
| TC-01 | API | Nạp 2 lần: 36 khách, 2 khoá, 180 đơn, đủ 5 trạng thái, hai lần giống hệt | Pass |
| TC-02 | API | Khách: không nhân đôi, ≥ 30 tên có dấu, email / SĐT đúng dạng và không trùng, 2 khoá | Pass |
| TC-03 | API | 180 đơn: mã không trùng, tiền / phí ship / mốc thời gian nhất quán, không `PENDING_PAYMENT`; chi tiết ≥ 8 đơn | Pass |
| TC-04 | API | Dashboard 30 ngày có doanh thu, ≥ 10 đơn giao, ≥ 15 ngày có doanh thu, 5 top products; 7 ngày có doanh thu | Pass |
| TC-05 | API | Khách nhiều đơn nhất đăng nhập: số đơn khớp, ≤ 8 yêu thích; khách bị khoá → 403 | Pass |
| TC-06 | API | Tồn kho không đổi; `khach1` không có đơn | Pass |
| TC-07 | API | `reset` xoá đơn demo, giữ 36 khách; 401 / 403; nạp lại cuối test | Pass |
| TC-08 | JUnit | Generator tất định (cùng hạt giống ra cùng dữ liệu, khác hạt giống ra khác) | Pass |
| TC-09 | JUnit | Quy tắc đơn: số lượng, trạng thái theo mốc, tiền, không trùng size | Pass |
| TC-10 | JUnit | Quy tắc khách và yêu thích | Pass |
| TC-11 | JUnit | Runner: tắt / đã có đơn / chưa có đơn / lỗi không làm app dừng | Pass |
| TC-12 | Chạy | DB không có đơn → khởi động in `Demo data: 36 customers, 180 orders, 124 favorites`; khởi động lại → `skipped (orders exist)` | Pass |
| TC-13 | Chạy | `pnpm demo:data` + xem giao diện, chụp 5 ảnh ở mục 6 | Pass |
| TC-14 | Chạy | Hồi quy toàn bộ | Pass |
| **Tổng** | | **14 TC pass** (7 API + 4 JUnit + 3 chạy) | |

Số liệu chạy thật:

- JUnit toàn backend **150 / 150** (mới: `DemoDataGeneratorTest` 3, `DemoDataRunnerTest` 4).
- Spec `du-lieu-demo.api.spec.js` 7 / 7 ở pha `@reset`. Trước khi code: 7 đỏ đúng lý do (`demo-data` 404).
- `pnpm test:api`: 195 + 84 + 21 pass. `pnpm test:smoke`: 110 + 49 + 1 pass, 1 đỏ là `thanh-toan-payos` TC-26 (mobile-chrome); chạy lại riêng 3 / 3 xanh nên coi là chập chờn, không liên quan dữ liệu demo. `pnpm lint`: 0 lỗi.
- Số vòng sửa: backend 0, automation 0.

## 9. Hạn chế đã biết

- **Test xoá đơn demo.** Chạy test xong phải chạy `pnpm demo:data` (README `automation` mục 2).
- **Đơn chờ xác nhận.** Bản đầu, ô "To confirm" thường bằng 0 vì đơn demo được xác nhận sau 1–8 giờ. Từ lát `on-dinh-test-chap-chon` (14/12/2026), 4 đơn được đặt 2–9 phút trước lúc nạp nên luôn còn `PLACED` (ô "To confirm" = 4).
- **Hoàn kho khi huỷ.** Nếu cửa hàng huỷ một đơn demo đang `CONFIRMED` trên giao diện, kho được hoàn (theo `quan-ly-don-hang`) nên tồn tăng nhẹ. `reset` đưa tồn kho về như cũ.
- **Ngày tháng phụ thuộc lúc nạp.** Hai máy nạp vào hai ngày khác nhau thì ngày tháng khác nhau, nhưng cấu trúc dữ liệu giống nhau.
