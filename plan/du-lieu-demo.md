---
title: Dữ liệu demo giống thật (khách hàng, đơn hàng, yêu thích) tự nạp trên mọi máy chạy local
slug: du-lieu-demo
status: done    # draft → approved → in-progress → done | blocked
dot: yêu cầu người dùng 13/12/2026 ("tạo thêm ít dữ liệu ảo thật 1 chút, máy khác chạy cũng có dữ liệu ảo")
module_be: business (demo — mới, shoporder, favorite, product), authenticate (UserService), app (application-local.yml)
resource_code: —
created: 2026-12-13
approved: 2026-12-13
---

# Dữ liệu demo giống thật

## 1. Mục tiêu và phạm vi

Hiện máy mới chạy local chỉ có 32 đôi giày (`products.json`) và 5 tài khoản seed. Dashboard, danh sách đơn, danh sách người dùng đều trống nên khó trình diễn đồ án. Lát này thêm **dữ liệu demo** gồm khách hàng tên Việt, đơn hàng trải 120 ngày với đủ trạng thái, và danh sách yêu thích. Dữ liệu được sinh **tất định** (cùng hạt giống ngẫu nhiên → cùng dữ liệu trên mọi máy) và **tự nạp khi backend khởi động** ở profile `local` nếu chưa có đơn nào. Máy khác clone repo, chạy Docker + backend là có ngay.

| Có làm | Không làm |
|---|---|
| 36 khách hàng demo (2 bị khoá), 180 đơn, ~120 lượt yêu thích, sinh tất định từ `new Random(20261213L)`; mốc thời gian tính lùi từ lúc nạp nên dashboard 7 / 30 ngày luôn có số | Thêm giày mới / sửa `products.json` |
| Tự nạp lúc khởi động khi `app.demo-data.enabled=true` (bật ở `application-local.yml`) và bảng `shop_order` trống | Nạp ở profile khác ngoài `local` |
| `POST /test-support/demo-data`: nạp lại dữ liệu mẫu + dữ liệu demo theo yêu cầu (sau khi chạy test) | Đơn `PENDING_PAYMENT` (job hết hạn sẽ tự huỷ) |
| `pnpm demo:data` ở `automation/` gọi endpoint trên, in tóm tắt | Trừ tồn kho theo đơn demo (tồn kho trong `products.json` coi là tồn **sau** các đơn này) |
| Đơn demo đi qua đúng mốc trạng thái như đơn thật (đặt → xác nhận → giao vận chuyển → đã giao / huỷ), tiền và phí ship tính như `ShippingPolicy` | Đơn cho các tài khoản seed (`khach1`, `khach2`, `free`…) — test đang dựa vào việc chúng không có đơn |

`POST /test-support/reset` **giữ nguyên hành vi**: xoá mọi đơn + yêu thích (kể cả demo), giữ tài khoản. Test chạy sau reset vẫn thấy cửa hàng không có đơn như trước.

## 2. Tác nhân và phân quyền

| Tác nhân | Việc |
|---|---|
| Người chạy dự án (máy mới) | Khởi động backend profile `local` → dữ liệu demo tự có |
| Người trình diễn sau khi chạy test | `cd automation && pnpm demo:data` |
| Automation (operator) | `POST /test-support/demo-data` (`/test-support/` UPDATE; không có dòng `resource` nên chỉ operator) |
| Khách hàng demo | Đăng nhập được bằng email demo + `Admin@123`, thấy đơn và yêu thích của mình |

Không quyền / migration mới.

## 3. Luồng

1. **Khởi động** (`DemoDataRunner`, chạy **sau** `ShoeSeedRunner`): `enabled` = false → bỏ qua. `shop_order` có ≥ 1 dòng → log `INFO` "Demo data: skipped (orders exist)" rồi bỏ qua. Ngược lại nạp demo (§5.2), log `INFO` `Demo data: 36 customers, 180 orders, <n> favorites`. Lỗi khi nạp: log `ERROR` kèm stack trace, **không** làm app dừng.
2. **Theo yêu cầu**: `POST /test-support/demo-data` → `ShoeSeedService.reset()` (như `/test-support/reset`) → nạp demo → trả tóm tắt.
3. **Nạp lặp lại**: khách demo đã có (theo email) thì dùng lại `id`, cập nhật `name`, `phone`, `gender`, `city_name`, `subdistrict_name`, `active`, `regis_date` về giá trị sinh ra; không tạo trùng.

## 4. Cơ sở dữ liệu

Không migration. Ghi vào các bảng có sẵn: `user_app`, `shop_order`, `shop_order_item`, `favorite`.

## 5. Hợp đồng (cố định)

### 5.1 Cấu hình

| Khoá | `application.yml` | `application-local.yml` |
|---|---|---|
| `app.demo-data.enabled` | `false` | `true` |

### 5.2 Dữ liệu sinh ra

Mọi lựa chọn ngẫu nhiên dùng **một** `java.util.Random(20261213L)` theo thứ tự cố định: khách hàng → đơn (tăng dần theo `created_time`) → yêu thích. `now` = thời điểm nạp (giờ hệ thống, cắt đến giây). Danh sách tên / địa chỉ / ghi chú nằm ở `business/src/main/resources/seed/demo/vi-VN.json`.

**Khách hàng (36)**

| Cột | Quy tắc |
|---|---|
| `name` | Họ + tên đệm + tên tiếng Việt có dấu, theo giới tính (vd "Nguyễn Minh Anh", "Trần Quốc Bảo"); ≥ 16 họ, ≥ 30 tên mỗi giới |
| `gender` | 18 nữ (`0`), 18 nam (`1`) — theo quy ước cột `gender` đang dùng trong code (worker kiểm `User` / plan `ho-so-nguoi-dung`; nếu khác thì theo code) |
| `email` | `<tên không dấu>.<họ không dấu><2 chữ số năm sinh>@example.com`, chữ thường, vd `minhanh.nguyen98@example.com`; trùng thì thêm số thứ tự. Miền `example.com` là miền dành riêng cho ví dụ (RFC 2606), không trùng email người thật |
| `phone` | 10 số, đầu `090 091 093 094 096 097 098 032 033 035 038 070 077 079 081 085`, không trùng nhau và không trùng SĐT đã có trong DB |
| `password` | BCrypt của `Admin@123`; `has_password` 1; `role_id` = chức vụ khách mặc định (`RoleService.getDefaultCustomerRole()`); `first_time` 0 |
| `active` | 1, trừ đúng **2** khách có `active` 0 (không có đơn ở 7 ngày gần nhất) |
| `city_name` / `subdistrict_name` | lấy từ danh sách địa chỉ (Hà Nội, TP. Hồ Chí Minh, Đà Nẵng, Hải Phòng, Cần Thơ, Huế, Nha Trang, Biên Hoà, Vũng Tàu, Quy Nhơn…) |
| `regis_date`, `created_at` | rải đều trong 365 ngày trước `now`, luôn trước đơn đầu tiên của khách đó |

**Đơn hàng (180)**

| Mục | Quy tắc |
|---|---|
| Khách | Chọn theo trọng số: ~20% khách đặt ≥ 8 đơn, phần lớn 2–5 đơn; mọi khách `active` 1 có ≥ 1 đơn |
| `created_time` | trong 120 ngày trước `now`; mật độ tăng dần về gần hiện tại, cuối tuần (thứ 7, CN) nhiều hơn; giờ đặt 8:00–23:00 |
| Dòng hàng | 1 dòng 65%, 2 dòng 28%, 3 dòng 7%; không trùng size trong một đơn; số lượng 1 (90%) hoặc 2; chỉ sản phẩm `PUBLISHED`; chọn sản phẩm theo trọng số "độ hot" cố định để bảng Top products có thứ tự rõ |
| Giá | `unit_price` = giá khuyến mãi nếu có, ngược lại giá gốc (như `CartService`); `line_total` = `unit_price × quantity`; ảnh chụp lại `product_slug`, `product_name`, `product_subtitle`, `size_label`, `image_url` (ảnh `sort_order` nhỏ nhất) như đơn thật |
| Tiền | `item_count` = Σ `quantity`; `subtotal` = Σ `line_total`; `shipping_fee` = `ShippingPolicy` (0 khi `subtotal` ≥ 5.000.000, ngược lại 30.000); `total` = `subtotal + shipping_fee` |
| Người nhận | 80% là chính khách (tên, SĐT của khách), 20% tên / SĐT khác (mua tặng); `address` = "<số nhà> <đường>, <phường/xã>, <quận/huyện>, <tỉnh/thành>" từ danh sách; `note` 25% có ghi chú tiếng Việt (vd "Gọi trước khi giao", "Giao giờ hành chính") |
| Thanh toán | `COD` 70%, `PAYOS` 30%. Đơn `PAYOS` có `paid_time` = `created_time` + 1–10 phút, `payment_ref` = `DEMO-<code>`; `payos_order_code`, `payment_url`, `payment_expires_at` = NULL |
| `code` | sinh như đơn thật: `"DH" + yyMMdd(created_time) + 4 số cuối id` (dùng chung hàm của `ShopOrderService`, không chép công thức) |

Trạng thái: mỗi đơn chọn **kết cục** (giao thành công 85%, huỷ 15%) rồi dựng mốc thời gian, trạng thái = mốc **cuối cùng ≤ `now`**:

| Kết cục | Mốc |
|---|---|
| Giao thành công | `confirmed_time` = đặt + 1–8 giờ → `shipped_time` = xác nhận + 6–30 giờ → `delivered_time` = giao vận chuyển + 1–4 ngày. Trạng thái `PLACED` / `CONFIRMED` / `SHIPPING` / `DELIVERED` tuỳ mốc nào đã qua |
| Huỷ bởi khách (60% số huỷ) | `cancelled_time` = đặt + 10 phút – 6 giờ, `cancelled_by` `CUSTOMER`, `confirmed_time` NULL |
| Huỷ bởi cửa hàng (40% số huỷ) | `confirmed_time` = đặt + 1–8 giờ, `cancelled_time` = xác nhận + 1–24 giờ, `cancelled_by` `STORE` |

Mốc chưa tới (> `now`) để NULL. Huỷ mà `cancelled_time` > `now` thì đơn còn ở trạng thái trước đó (`PLACED` / `CONFIRMED`). `updated_time` = mốc cuối cùng đã qua. Không có `PENDING_PAYMENT`.

**Yêu thích**: mỗi khách 0–8 sản phẩm `PUBLISHED` không trùng, `created_time` trong 90 ngày trước `now`; ưu tiên sản phẩm khách đã mua.

Tồn kho (`product_size.stock`) **không đổi**.

### 5.3 `POST /api/test-support/demo-data` — profile `local` / `test`, operator

Không có body. Chạy `ShoeSeedService.reset()` rồi nạp demo §5.2. Response 200:

```json
{
  "path": "/api/test-support/demo-data",
  "code": 200,
  "result": {
    "customers": 36,
    "lockedCustomers": 2,
    "orders": 180,
    "byStatus": { "PLACED": 4, "CONFIRMED": 3, "SHIPPING": 9, "DELIVERED": 137, "CANCELLED": 27 },
    "favorites": 121,
    "deliveredRevenue": 584670000,
    "seededAt": "2026-12-13T21:30:05"
  }
}
```

(số trong `byStatus`, `favorites`, `deliveredRevenue` là ví dụ; hai lần gọi liên tiếp phải ra **cùng** số, chỉ `seededAt` khác.) `byStatus` luôn có đủ 5 khoá trên (giá trị có thể 0), tổng = `orders`.

| Tình huống | HTTP | `message` |
|---|---|---|
| Không có token | 401 | `Please sign in` |
| `noaccess@nike.local` | 403 | `You don't have permission to perform this action. Path: /test-support/, Action: UPDATE` |
| Không có sản phẩm `PUBLISHED` (không xảy ra sau reset) | 400 | `No published products to build demo orders` |

### 5.4 `automation/`: `pnpm demo:data`

`automation/scripts/demo-data.mjs`: đăng nhập `admin@nike.local` (`API_URL` như `utils/env.js`, mặc định `http://localhost:9500/api`), gọi §5.3, in một dòng: `Demo data: 36 customers (2 locked), 180 orders, <n> favorites, delivered revenue <số có dấu chấm> ₫`. Lỗi → in message, thoát mã 1.

## 6. Giao diện

Không đổi code giao diện. Sau khi nạp, các trang sau có dữ liệu: `/admin` (dashboard: Revenue, biểu đồ "Revenue by day", "Top products"), `/admin/orders` (tab trạng thái có đếm), `/admin/users`, và `/orders`, `/favorites` khi đăng nhập bằng khách demo.

## 7. Việc backend

1. `app/src/main/resources/application.yml`: `app.demo-data.enabled: false`; `application-local.yml`: `true`.
2. `business/src/main/resources/seed/demo/vi-VN.json` (mới): họ, tên đệm + tên theo giới, địa chỉ (đường, phường, quận, tỉnh — ≥ 30 địa chỉ ở ≥ 10 tỉnh/thành), ghi chú đơn. Tiếng Việt có dấu, UTF-8.
3. Package mới `vn.aeoc.business.demo`:
   - `DemoDataGenerator` (lớp thuần, **không** Spring, không DB): nhận `Random`, `LocalDateTime now`, danh sách sản phẩm (id, slug, name, subtitle, giá, giá KM, ảnh đầu, các size `{id, label}`), danh sách số điện thoại đã có; trả về kế hoạch khách / đơn (kèm dòng) / yêu thích theo §5.2. Mọi quy tắc §5.2 nằm ở đây để unit test được;
   - `DemoDataService`: lấy sản phẩm qua service của `product`, gọi generator, ghi qua service của package sở hữu bảng (không gọi repository của package khác): khách qua `UserService` (thêm hàm cần thiết ở `authenticate`, vd `upsertDemoCustomer(User)` tìm theo email), đơn qua `ShopOrderService` (thêm `importOrder(ShopOrder, List<ShopOrderItem>)`: chèn đơn với trạng thái / mốc có sẵn, sinh `code` bằng hàm `codeOf` hiện có, chèn dòng, **không** trừ kho, **không** gọi cổng thanh toán), yêu thích qua `FavoriteService` (thêm `importFavorite(userId, productId, createdTime)`). Mỗi lần nạp chạy trong **một** `@Transactional`; trả `DemoSummary` §5.3 (record ở `demo`, đếm lại từ DB sau khi ghi);
   - `DemoDataRunner implements ApplicationRunner`, `@Order` lớn hơn `ShoeSeedRunner` (gắn `@Order(1)` cho `ShoeSeedRunner`, `@Order(2)` cho runner mới), đọc `@Value("${app.demo-data.enabled:false}")`, theo §3 bước 1.
4. `TestSupportController`: `POST /test-support/demo-data` theo §5.3.
5. Unit test, javadoc `Plan du-lieu-demo §9: TC-xx`:
   - `business/src/test/.../demo/DemoDataGeneratorTest.java` (TC-08 → TC-10) với danh sách sản phẩm giả 6 sản phẩm;
   - `business/src/test/.../demo/DemoDataRunnerTest.java` (TC-11), mock `DemoDataService`.
6. `cd backend && mvn -q "-Djooq.codegen.skip=true" test` (mọi module) xanh; `sh scripts/ai/backend-restart.sh`; chạy `automation/tests/api/du-lieu-demo.api.spec.js` bằng `E2E_RESET=1 pnpm exec playwright test tests/api/du-lieu-demo.api.spec.js --project=api --workers=1`.

Ràng buộc: không migration, không sửa `products.json`, không đổi hành vi `/test-support/reset`, không thêm đơn cho tài khoản seed.

## 8. Việc automation (Claude)

- `automation/api/TestSupportApi.js`: `demoData()`.
- `automation/scripts/demo-data.mjs` + `"demo:data"` trong `package.json` (§5.4).
- `automation/README.md`: thêm đoạn "Dữ liệu demo" (tự nạp khi khởi động; sau khi chạy test thì `pnpm demo:data`).

## 9. Test case

Spec `automation/tests/api/du-lieu-demo.api.spec.js`, `test.describe('… @reset')` (gọi `reset` bên trong nên chạy ở pha reset, một worker).

| ID | Loại | Mô tả | Tiền điều kiện | Bước | Kết quả mong đợi |
|---|---|---|---|---|---|
| TC-01 | api | Nạp demo trả tóm tắt đúng và tất định | đăng nhập `admin@nike.local` | `POST /test-support/demo-data` 2 lần liên tiếp | cả hai 200; `customers` 36, `lockedCustomers` 2, `orders` 180; `byStatus` đủ 5 khoá, tổng 180, `DELIVERED` ≥ 100, `CANCELLED` ≥ 10; `favorites` 80–160; `deliveredRevenue` > 0; hai lần giống hệt nhau trừ `seededAt` |
| TC-02 | api | Khách demo giống thật, không tạo trùng khi nạp lại | sau TC-01 | `GET /user/list?keyword=@example.com&limit=100` | `total` 36 (không phải 72); ≥ 30 tên có chữ tiếng Việt có dấu (`/[À-ỹ]/`); mọi email khớp `/^[a-z]+\.[a-z]+\d{2}\d*@example\.com$/`; `phone` 10 số, đầu `0`, đôi một khác nhau; đúng 2 dòng `active` 0 |
| TC-03 | api | Đơn demo nhất quán tiền và mốc thời gian | sau TC-01 | `GET /shop-order/list?keyword=@example.com&limit=200`, rồi `detail` 12 đơn (2 mỗi trạng thái + 2 PAYOS) | `total` 180; mọi `code` khớp `/^DH\d{10}$/`, đôi một khác; mỗi đơn: `item_count` = Σ quantity, `subtotal` = Σ `lineTotal`, `lineTotal` = `unitPrice × quantity`, `shippingFee` = 0 khi `subtotal` ≥ 5.000.000 ngược lại 30.000, `total` = `subtotal + shippingFee`; mốc tăng dần `created ≤ confirmed ≤ shipped ≤ delivered ≤ bây giờ`; `DELIVERED` có đủ 3 mốc; `CANCELLED` có `cancelledTime` + `cancelledBy` ∈ {`CUSTOMER`, `STORE`}, `CUSTOMER` thì `confirmedTime` null; không đơn nào `PENDING_PAYMENT` |
| TC-04 | api | Dashboard có số sau khi nạp | sau TC-01 | `GET /dashboard/summary?days=30`, `days=7` | 30 ngày: `revenue` > 0, `deliveredOrders` ≥ 10, ≥ 15 phần tử `daily` có `revenue` > 0, `topProducts` 5 dòng giảm dần theo `quantity`; 7 ngày: `revenue` > 0 |
| TC-05 | api | Khách demo đăng nhập và thấy đơn / yêu thích của mình | sau TC-01 | lấy khách `active` 1 có nhiều đơn nhất (từ TC-03); đăng nhập email đó + `Admin@123`; `myList` đơn; danh sách yêu thích; đăng nhập khách bị khoá | 200; số đơn ở `myList` = số đơn của khách đó ở TC-03; yêu thích ≤ 8 sản phẩm; khách khoá → lỗi khoá tài khoản như plan `quan-ly-nguoi-dung` |
| TC-06 | api | Tồn kho và tài khoản seed không bị đụng | — | `GET /test-support/summary` trước và sau `demo-data`; `GET /shop-order/list?keyword=khach1@nike.local` | `totalStock`, `outOfStockSizes` bằng nhau trước / sau; `khach1` `total` 0 |
| TC-07 | api | `reset` vẫn xoá đơn demo, giữ khách; quyền | sau TC-01 | `POST /test-support/reset`; `GET /shop-order/list?keyword=@example.com`; `GET /user/list?keyword=@example.com`; `demo-data` không token / token `noaccess` | đơn `total` 0; khách `total` 36; 401 "Please sign in"; 403 "You don't have permission to perform this action. Path: /test-support/, Action: UPDATE". Cuối spec gọi lại `demo-data` để DB local còn dữ liệu demo |
| TC-08 | unit | Generator tất định | — | `DemoDataGeneratorTest`: hai generator cùng hạt giống + cùng `now` + cùng sản phẩm | danh sách khách / đơn / yêu thích bằng nhau từng trường; đổi hạt giống → khác |
| TC-09 | unit | Quy tắc đơn | — | sinh với `now` cố định | 180 đơn, 36 khách; không `PENDING_PAYMENT`; mọi mốc ≤ `now` và tăng dần; trạng thái khớp mốc cuối; `CUSTOMER` huỷ không có `confirmed_time`; tiền / phí ship đúng `ShippingPolicy`; không trùng size trong đơn; chỉ sản phẩm `PUBLISHED`; mọi khách active có ≥ 1 đơn; 2 khách khoá không có đơn trong 7 ngày cuối |
| TC-10 | unit | Quy tắc khách và yêu thích | — | như TC-09, truyền sẵn 1 SĐT đã có | email / SĐT không trùng (kể cả SĐT truyền vào); 18 nữ 18 nam; `regis_date` trước đơn đầu; yêu thích 0–8 mỗi khách, không trùng cặp (khách, sản phẩm) |
| TC-11 | unit | Runner | — | `DemoDataRunnerTest`: `enabled` false; `enabled` true + đã có đơn; `enabled` true + chưa có đơn; service ném lỗi | không gọi nạp / không gọi nạp / gọi nạp 1 lần / không ném ra ngoài (app vẫn chạy) |
| TC-12 | chạy | Máy mới tự có dữ liệu | — | xoá đơn (`reset`), `sh scripts/ai/backend-restart.sh` | log có `Demo data: 36 customers, 180 orders`; restart lần nữa → `Demo data: skipped (orders exist)` |
| TC-13 | chạy | `pnpm demo:data` + xem giao diện, chụp ảnh tài liệu | backend chạy | `cd automation && pnpm demo:data`; mở `/admin`, `/admin/orders`, `/admin/users`, đăng nhập khách demo mở `/orders` (headed) | in đúng dòng §5.4; các trang có dữ liệu; ảnh lưu ở `docs/chuc-nang/img/du-lieu-demo/` |
| TC-14 | chạy | Hồi quy | TC-01 → TC-13 xong | `mvn test`; `pnpm test:api`; `pnpm test:smoke`; `pnpm lint` | 0 lỗi (test cũ không phụ thuộc dữ liệu demo vì đều chạy sau `reset` hoặc lọc theo dữ liệu tự tạo) |

## 10. Tiêu chí hoàn thành

- [x] Mọi TC ở §9 pass
- [x] `mvn test` mọi module, `pnpm test:api`, `pnpm test:smoke`, `pnpm lint` xanh
- [x] Máy mới (DB trống) khởi động là có dữ liệu demo; `pnpm demo:data` nạp lại được
- [x] Có `docs/chuc-nang/du-lieu-demo.md`

## 11. Rủi ro / câu hỏi mở

1. **Sau khi chạy test, dữ liệu demo mất** (vì test gọi `reset`). Chọn: chạy `pnpm demo:data` thủ công. Có thể cho `run-phases.mjs` tự gọi ở cuối nếu người dùng muốn; chưa làm để không đổi hành vi bộ test.
2. **Tồn kho không trừ theo đơn demo**: đơn demo coi như đã bán xong từ trước, tồn kho trong `products.json` là tồn hiện tại. Đơn `PLACED` / `CONFIRMED` demo nếu bị cửa hàng huỷ trên giao diện sẽ **hoàn kho** (theo `quan-ly-don-hang`) → tồn tăng nhẹ; chấp nhận vì chỉ là dữ liệu trình diễn, `reset` đưa về như cũ.
3. **Số liệu theo ngày nạp**: mốc tính lùi từ `now` nên hai máy nạp khác ngày có ngày tháng khác nhau, nhưng cấu trúc (số khách, số đơn, phân bố) giống nhau.
4. **Phân công**: người dùng bảo "giao nốt phần này cho orca" (13/12/2026) → coi là duyệt; Claude viết spec nghiệm thu + file task, agy `gemini-4-neon-high` qua Orca làm §7, Claude làm §8, review, nghiệm thu, tài liệu. Làm **sau** lát `sua-loi-dang-ky-trung-email`.

## 12. Nhật ký thực hiện (do /cook và /doc-chuc-nang ghi — nối các phiên A/B/C)

| Thời điểm | Sự kiện |
|---|---|
| 2026-12-13 | Lập plan. Người dùng bảo "tạo thêm ít dữ liệu ảo thật 1 chút, và tôi muốn khi máy khác chạy cũng sẽ có dữ liệu ảo, giao nốt phần này cho orca" → coi là duyệt, `status: approved` |
| 2026-12-13 | Chuẩn bị phiên A (chờ lát `sua-loi-dang-ky-trung-email` xong mới giao agy). Claude viết spec `tests/api/du-lieu-demo.api.spec.js` (TC-01 → TC-07, `@reset`), `TestSupportApi.demoData`, `scripts/demo-data.mjs` + `pnpm demo:data` (§8); chạy trước khi code: 7 đỏ đúng lý do (`demo-data` 404), script in `HTTP 404 API not found`, thoát mã 1. Sửa §5.4: biến môi trường là `API_URL` (theo `utils/env.js`). Task: `plan/tasks/du-lieu-demo-be.md` |
| 2026-12-13 | Phiên A (agy qua Orca) bắt đầu sau khi lát `sua-loi-dang-ky-trung-email` mở PR #29; branch `feature/du-lieu-demo` tách từ branch đó. Preflight: backend :9500 sẵn sàng. File bẩn có sẵn (không thuộc lát): `automation/pages/AdminProductFormPage.js`, ảnh visual `cart.png` / `cart-empty.png`, jOOQ generated ở `backend/entity`, `frontend/src/routeTree.gen.ts` |
| 2026-12-13 | agy `worker_done` (dispatch `ctx_96deb2867cc9`): package `demo` (generator thuần, service một transaction, runner `@Order(2)`), `vi-VN.json`, `importOrder` / `importFavorite` / `upsertDemoCustomer`, `POST /test-support/demo-data`; thêm `cityName`, `subdistrictName`, `createdAt` vào POJO `User`. agy kiểm khởi động với DB không có đơn → `Demo data: 36 customers, 180 orders, 124 favorites`. Claude review diff (không gọi repository khác package, không trừ kho, tóm tắt đếm lại từ DB) + tự chạy: JUnit 150/150; restart → `skipped (orders exist)`; `test:api` 195 + 84 + 21 (spec lát 7/7); `test:smoke` 110 + 49 + 1, 1 đỏ `thanh-toan-payos` TC-26 mobile-chrome → chạy lại 3/3 xanh (chập chờn); lint 0 error; `pnpm demo:data` đúng dòng §5.4. Chụp 5 ảnh `docs/chuc-nang/img/du-lieu-demo/`. Ghi nhận: `byStatus.PLACED` = 0 (xác nhận sau 1–8 giờ) → thẻ "To confirm" bằng 0, ghi vào hạn chế. Vòng sửa: backend 0, automation 0. **phiên A xong** · **phiên B xong** |
| 2026-12-13 | Phiên C: `docs/chuc-nang/du-lieu-demo.md`, sinh lại test case + ma trận, `status: done`, commit + push + PR vào `main` |
| 2026-12-14 | Lát `on-dinh-test-chap-chon`: `RECENT_PLACED_COUNT = 4` đơn đặt 2–9 phút trước lúc nạp → luôn `PLACED`, ô "To confirm" = 4 (bỏ hạn chế ghi ở phiên A). |
