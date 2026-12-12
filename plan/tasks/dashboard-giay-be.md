# Task: dashboard-giay — backend (agy)

Plan: `plan/dashboard-giay.md` (duyệt 2026-12-12). Đọc §2, §3 (bảng "Cách tính" + "Kỳ"), §4, §5, §7.2, §9 (TC-20 → TC-23 là unit).
Quy tắc: `AGENTS.md`, `backend/AGENTS.md` (mục "Quy tắc bắt buộc" + "Thêm 1 CRUD").

## Target
- Module `business`. Package **mới** `vn.aeoc.business.dashboard` (`controller/DashboardController`, `service/DashboardService`).
- Package có sẵn: `vn.aeoc.business.shoporder` (`ShopOrderService`, `ShopOrderRepository`, `ShopOrderItemRepository`, test `ShopOrderServiceTest`), `vn.aeoc.business.product` (`ProductStockService`, `repository/ProductSizeRepository`), `vn.aeoc.business.testsupport.TestSupportController`.
- POJO **mới** `entity/src/main/java/vn/aeoc/entity/data/mysql/dashboard/DashboardSummary.java` (không phải bảng; mẫu `entity/.../product/ProductFacets.java`).
- Migration **mới** `backend/app/src/main/resources/db/migration/V5__dashboard.sql` (đang có V1 → V4; mẫu dòng `resource` ở cuối `V4__shop_order_admin.sql`). Schema không đổi → **không** cần sinh lại jOOQ.

## Việc cần làm (đúng thứ tự)
1. **V5** (§4): chỉ 1 dòng `resource`: name "Dashboard", description "Store overview: revenue, orders, best sellers, low stock", code `DASHBOARD`, uri `/dashboard/`, actions `["VIEW"]`, active 1, `module_id` = id module code `CATALOG`; `INSERT … SELECT … WHERE NOT EXISTS` như V4.
2. **`DashboardSummary`** (`@Data @NoArgsConstructor @AllArgsConstructor`): đúng các field §5.1 (`days` Integer, `from` / `to` `LocalDate`, `revenue` Long, `deliveredOrders`, `placedOrders`, `cancelledOrders`, `pendingOrders` Long, `daily` `List<Day>`, `topProducts` `List<TopProduct>`, `lowStock` `LowStock`). Lớp con static: `Day(date LocalDate, revenue Long, deliveredOrders Long)`, `TopProduct(productId Integer, name, imageUrl, quantity Long, revenue Long)`, `LowStock(soldOutSizes Long, lowSizes Long, products List<LowStockProduct>)`, `LowStockProduct(productId, name, imageUrl, soldOutSizes, lowSizes, totalStock)`. JSON ra `yyyy-MM-dd` cho `LocalDate` (kiểm cấu hình Jackson hiện có; `imageUrl` null vẫn có khoá).
3. **`ShopOrderRepository`** (chỉ dùng hàm / `dslContext` sẵn có của `AbsMysqlRepository`):
   - `deliveredByDay(LocalDateTime from, LocalDateTime to)`: `SELECT DATE(delivered_time), SUM(total), COUNT(*) WHERE status = 'DELIVERED' AND delivered_time >= from AND delivered_time < to GROUP BY 1` → `Map<LocalDate, …>` hoặc list. Đơn `DELIVERED` có `delivered_time` NULL tự bị loại (E4).
   - `countPlacedBetween(from, to)` và `countPlacedBetween(from, to, status)` trên `created_time` (`>= from AND < to`).
   - `updateTimes(Integer id, LocalDateTime createdTime, LocalDateTime deliveredTime)`: chỉ SET cột khác null; **không** đụng `status`, `updated_time`, `code`.
4. **`ShopOrderItemRepository.topDelivered(from, to, int limit)`**: `shop_order_item ⨝ shop_order ⨝ product`, cùng điều kiện đơn như `deliveredByDay`, bỏ dòng `product_id` NULL, nhóm theo `product.id`: `SUM(quantity)`, `SUM(line_total)` (không gồm phí giao), `name` = tên **hiện tại** của `product`, ảnh `sort_order = 1` bằng subquery (mẫu `ProductSizeRepository.listCartRows`, có thể null). ORDER BY số đôi DESC, tiền DESC, `product.id` ASC; LIMIT `limit`.
5. **`ShopOrderService`**: hàm mỏng gọi các truy vấn trên (Dashboard không gọi repository của package khác). Số đơn chờ dùng lại `statusCount(null).get("PLACED")`. Thêm `setTimes(String code, LocalDateTime createdTime, LocalDateTime deliveredTime)` cho test-support, thứ tự: code null / trim rỗng / không có đơn → 404 "Order not found." (dùng lại hằng / cách báo 404 hiện có) → cả hai thời gian null → 400 `ErrorCode.BAD_REQUEST` ("Invalid request") → `updateTimes` → trả đơn sau khi đổi **kèm items** (như `setStatus`).
6. **`ProductSizeRepository` + `ProductStockService`**: hằng `LOW_STOCK_MAX = 3`; `lowStock(int limit)` trả `DashboardSummary.LowStock`: một câu đếm size hết (`stock = 0`) / sắp hết (`1 ≤ stock ≤ 3`) trên mọi sản phẩm `PUBLISHED`; một câu nhóm theo sản phẩm `PUBLISHED` có `HAVING (hết + sắp hết) > 0`: `soldOutSizes`, `lowSizes`, `totalStock` = tổng tồn mọi size, ảnh `sort_order = 1`; ORDER BY (hết + sắp hết) DESC, `totalStock` ASC, `product.id` ASC; LIMIT `limit`.
7. **Mới `DashboardService`**: không có repository → **không** kế thừa `BaseService`; constructor nhận `ShopOrderService`, `ProductStockService` + constructor thứ hai nhận thêm `Clock` cho unit test (cách làm y như `ShopOrderService`: `Clock.system(Asia/Ho_Chi_Minh)`). `summary(int days)` `@Transactional(readOnly = true)`:
   - `days` ∉ {7, 30} → `AppException` 400 message "Invalid period." **trước khi** gọi service nào.
   - `to = LocalDate.now(clock)`, `from = to.minusDays(days - 1)`; khoảng truy vấn `[from 00:00:00, to+1 00:00:00)`.
   - `daily` đủ `days` phần tử từ `from` → `to`, ngày trống = 0; `revenue` / `deliveredOrders` = Σ `daily`.
   - `placedOrders`, `cancelledOrders` (đơn **đặt** trong kỳ hiện là `CANCELLED`), `pendingOrders`, `topProducts` (limit 5), `lowStock` (limit 5).
8. **Mới `DashboardController extends BaseController`**: `URI = "/dashboard/"`, `@GetMapping(URI + "summary")` với `@RequestParam(defaultValue = "7") Integer days`, `checkPermission(principal, URI, "VIEW")` là **dòng đầu tiên** (noaccess gọi `days=8` nhận 403, không phải 400). `days=abc` → handler chung trả 400 "Invalid parameter: days"; `days=` rỗng → mặc định 7; POST → 405 "HTTP method not supported" (handler chung).
9. **`TestSupportController`**: `@PostMapping(URI + "order-time")`, body `ShopOrder` (chỉ đọc `code`, `createdTime`, `deliveredTime`), quyền như `order-status` (`/test-support/` UPDATE), gọi `ShopOrderService.setTimes`. Thời gian sai định dạng → Jackson → 400 "Malformed request body" (handler chung).
10. **`app/src/test/java/vn/aeoc/app/ApplicationContextTest.java`**: bỏ `"vn.aeoc.business.dashboard"` khỏi `REMOVED_PACKAGES` (package được tạo lại có chủ đích, plan §7.2 mục 10), sửa comment tương ứng.
11. **Unit test** (JUnit 5 + Mockito):
    - **Mới** `DashboardServiceTest`: TC-20 (`Clock` 2026-12-12T10:00 giờ VN; mock trả 2 ngày có đơn; `summary(7)` / `summary(30)` gọi truy vấn với `[2026-12-06T00:00, 2026-12-13T00:00)` / `[2026-11-13T00:00, 2026-12-13T00:00)`; `daily` đủ 7 / 30 ngày, đúng chỗ; tổng = Σ ngày), TC-21 (`days` 0, −7, 8, 31, 365 → `AppException` "Invalid period.", `verifyNoInteractions` hai service), TC-22 (`Clock` 2026-12-31T17:30:00Z → `to` 2027-01-01, `from` 2026-12-26).
    - `ShopOrderServiceTest` thêm TC-23 (`setTimes`: mã không có → 404 "Order not found."; cả hai null → 400, không gọi `updateTimes`; chỉ `createdTime` → `updateTimes(id, createdTime, null)` đúng 1 lần, không gọi hàm đổi trạng thái).

## Ràng buộc
- Hợp đồng §5 cố định: path, field JSON, kiểu, mã HTTP, message nguyên văn (§5.3). Cần đổi → hỏi coordinator, không tự đổi.
- Không sửa V1 → V4. Không sửa `automation/**` (spec nghiệm thu đã viết sẵn), không sửa `frontend/**`.
- Theo `backend/AGENTS.md`: dùng hàm có sẵn của `AbsMysqlRepository`, không DTO riêng ngoài `DashboardSummary` (POJO kết quả, như `ProductFacets`), không `@Idempotent`, không cache.
- Giờ Việt Nam ở mọi chỗ tính ngày (cột DATETIME đang lưu giờ VN như `created_time` hiện có).

## Phạm vi được sửa
Chỉ `backend/**` và `plan/dashboard-giay.md` §12 (một dòng kết quả). Không commit, không đổi branch, không `git stash/reset/checkout/clean`.

## Nghiệm thu (tự chạy; `worker_done` chỉ dán dòng tóm tắt — `Tests run`, `BUILD`, `N passed / M failed` — không dán log đầy đủ)
1. `cd backend && mvn -q "-Djooq.codegen.skip=true" -pl business,app -am test` xanh, có TC-20 → TC-23 và `ApplicationContextTest`.
2. `sh scripts/ai/backend-restart.sh` → "backend sẵn sàng", Flyway áp V5.
3. Spec API (Claude viết sẵn, **không sửa**), chạy từ `automation/`:
   - `pnpm exec playwright test --project=api tests/api/dashboard-giay.api.spec.js tests/api/go-lut.api.spec.js tests/api/du-lieu-giay.api.spec.js --reporter=line` (pha thường: TC-01 → TC-04 + 2 spec lát trước đã sửa)
   - `E2E_RESET=1 pnpm exec playwright test --project=api tests/api/dashboard-giay.api.spec.js --reporter=line` (TC-05 → TC-10, một worker, mỗi test tự reset)
   - `E2E_STOCK=1 pnpm exec playwright test --project=api tests/api/quan-ly-don-hang.api.spec.js tests/api/don-cua-toi.api.spec.js tests/api/dat-hang.api.spec.js --reporter=line` (chống vỡ lát trước vì sửa `ShopOrderService` / repository)
   Test đỏ: đọc `test-results*/<test>/error-context.md`, sửa code backend; nếu tin spec sai plan thì hỏi coordinator.
