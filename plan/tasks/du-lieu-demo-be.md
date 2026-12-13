# Task: du-lieu-demo — backend (agy)

Plan: `plan/du-lieu-demo.md` (duyệt 13/12/2026). Đọc kỹ §1, §3, §5 (hợp đồng + quy tắc sinh dữ liệu, cố định), §7, §9.
Không có frontend, không migration. Phần `automation/` (script `pnpm demo:data`, `TestSupportApi.demoData`, README) Claude đã / sẽ làm.

## Test nghiệm thu đã có sẵn (Claude viết, KHÔNG sửa)

- `automation/tests/api/du-lieu-demo.api.spec.js` (TC-01 → TC-07, pha `@reset`). Hiện đỏ vì chưa có `POST /test-support/demo-data`.
  Đọc spec để biết đúng field / bất biến được kiểm.
- Thấy spec mâu thuẫn với plan → **hỏi** (question), không tự sửa spec.

## Việc cần làm (theo plan §7)

1. Cấu hình: `backend/app/src/main/resources/application.yml` thêm `app.demo-data.enabled: false`;
   `application-local.yml` thêm `app.demo-data.enabled: true`.
2. `backend/business/src/main/resources/seed/demo/vi-VN.json` (mới, UTF-8, tiếng Việt có dấu): `familyNames` (≥ 16),
   `femaleNames` / `maleNames` (≥ 30 mỗi loại, dạng "tên đệm + tên", vd "Minh Anh", "Quốc Bảo"),
   `addresses` (≥ 30, mỗi dòng `{ street, ward, district, city }`, ≥ 10 tỉnh/thành như plan §5.2), `notes` (≥ 8 ghi chú đơn),
   `phonePrefixes` (đúng danh sách plan §5.2).
3. Package mới `backend/business/src/main/java/vn/aeoc/business/demo/`:
   - `DemoDataGenerator` — lớp thuần (không Spring, không DB). Đầu vào: `Random`, `LocalDateTime now`, dữ liệu `vi-VN.json`,
     danh sách sản phẩm PUBLISHED (record riêng trong package: id, slug, name, subtitle, price, salePrice, imageUrl đầu tiên,
     sizes `{id, label}`), tập SĐT đã có trong DB. Đầu ra: khách (36), đơn (180, kèm dòng hàng), yêu thích — **mọi quy tắc
     §5.2 nằm ở đây** (số lượng, tỉ lệ, mốc thời gian, trạng thái = mốc cuối ≤ now, tiền, phí ship qua `ShippingPolicy`,
     email bỏ dấu: dùng `java.text.Normalizer` NFD + bỏ dấu + `đ→d`). Giá: `salePrice != null ? salePrice : price` như `CartService`.
   - `DemoDataService` (`@Service`): đọc sản phẩm qua service của package `product` (thêm hàm đọc nếu cần, không gọi repository
     của package khác); ghi khách qua `UserService` (thêm hàm ở `authenticate`, vd `upsertDemoCustomer(User)` tìm theo email,
     có thì cập nhật các cột plan §3 bước 3, chưa có thì chèn; mật khẩu BCrypt của `Admin@123` băm **một lần** rồi dùng lại;
     `role_id` = `RoleService.getDefaultCustomerRole()`); ghi đơn qua `ShopOrderService.importOrder(ShopOrder, List<ShopOrderItem>)`
     (mới: chèn đơn với trạng thái / mốc đã có, `code` bằng hàm `codeOf` hiện có sau khi có id, chèn dòng; **không** trừ kho,
     **không** gọi cổng thanh toán); yêu thích qua `FavoriteService.importFavorite(userId, productId, createdTime)` (mới).
     `seed()` chạy trong **một** `@Transactional`, trả record `DemoSummary(customers, lockedCustomers, orders, byStatus, favorites,
     deliveredRevenue, seededAt)` **đếm lại từ DB** (khách theo email `%@example.com` — dùng `SearchConditions`/`containsIgnoreCase`,
     `byStatus` đủ 5 khoá `PLACED CONFIRMED SHIPPING DELIVERED CANCELLED` theo thứ tự này (dùng `LinkedHashMap`), `deliveredRevenue`
     = Σ `total` đơn `DELIVERED` của khách demo, `seededAt` `yyyy-MM-dd'T'HH:mm:ss`). Không có sản phẩm PUBLISHED →
     `AppException(ErrorCode.BAD_REQUEST, "No published products to build demo orders")`.
     `Random` mới `new Random(20261213L)` **mỗi lần** `seed()` để hai lần nạp ra cùng dữ liệu.
   - `DemoDataRunner implements ApplicationRunner`, `@Order(2)`; gắn `@Order(1)` cho `ShoeSeedRunner`. Theo plan §3 bước 1
     (`@Value("${app.demo-data.enabled:false}")`; log `Demo data: 36 customers, 180 orders, <n> favorites` /
     `Demo data: skipped (orders exist)`; lỗi → `log.error(…, e)`, không ném ra).
4. `TestSupportController`: `POST /test-support/demo-data` (không body), `checkPermission(principal, URI, "UPDATE")` đầu tiên →
   `shoeSeedService.reset()` → `demoDataService.seed()` → `Mapper.map(summary, ApiResponse::okEntity)`. Cập nhật javadoc lớp.
5. Unit test (javadoc lớp có dòng `Plan du-lieu-demo §9: TC-xx`):
   - `backend/business/src/test/java/vn/aeoc/business/demo/DemoDataGeneratorTest.java` — TC-08, TC-09, TC-10 đúng bảng §9
     (6 sản phẩm giả, `now` cố định, đọc `vi-VN.json` thật từ classpath);
   - `backend/business/src/test/java/vn/aeoc/business/demo/DemoDataRunnerTest.java` — TC-11 (mock `DemoDataService`).

## Ràng buộc

- Không migration, không sửa `products.json`, không đổi hành vi `/test-support/reset`, không thêm đơn / yêu thích cho tài khoản seed
  (`*@nike.local`), không đổi `product_size.stock`.
- Không gọi repository của package khác (`backend/AGENTS.md`). Comment / javadoc tiếng Việt; message API tiếng Anh.

## Phạm vi được sửa

Chỉ `backend/**` (trừ `backend/entity/src/main/generated/**` — đang có thay đổi cũ chưa commit, KHÔNG đụng, không chạy jOOQ codegen).
Không sửa `automation/**`, `frontend/**`, `plan/**`.

## Nghiệm thu (tự chạy; worker_done chỉ dán dòng tóm tắt, không dán log đầy đủ)

1. `cd backend && mvn -q "-Djooq.codegen.skip=true" test` (mọi module) xanh — dán dòng `Tests run` của 2 lớp test mới + tổng.
2. `sh scripts/ai/backend-restart.sh` → "backend sẵn sàng"; dán dòng log `Demo data: …` (nếu DB đang có đơn thì là `skipped`).
3. `cd automation && E2E_RESET=1 pnpm exec playwright test tests/api/du-lieu-demo.api.spec.js --project=api --workers=1 --reporter=line` → 7 passed.
4. `cd automation && pnpm demo:data` → dán dòng `Demo data: 36 customers (2 locked), 180 orders, …`.
5. `cd automation && pnpm exec playwright test tests/api/dashboard-giay.api.spec.js tests/api/quan-ly-nguoi-dung.api.spec.js tests/api/quan-ly-don-hang.api.spec.js --project=api --reporter=line` → không test đỏ.
