# Task: quan-ly-don-hang — backend (agy)

Plan: `plan/quan-ly-don-hang.md` (duyệt 2026-12-12). Đọc §2, §3, §4, §5, §7.2, §9 (TC-20 → TC-22 là unit).
Quy tắc: `AGENTS.md`, `backend/AGENTS.md` (mục "Quy tắc bắt buộc" + "Thêm 1 CRUD").

## Target
- Module `business`, package `vn.aeoc.business.shoporder` (đã có: `ShopOrderController`, `ShopOrderService`, `ShopOrderRepository`, `ShopOrderItemRepository`, test `ShopOrderServiceTest`).
- Entity `entity/src/main/java/vn/aeoc/entity/data/mysql/shoporder/ShopOrder.java`.
- Migration **mới** `backend/app/src/main/resources/db/migration/V4__shop_order_admin.sql` (đang có V1 → V3; mẫu viết idempotent: `V3__shop_order_cancelled_time.sql`).

## Việc cần làm (đúng thứ tự)
1. **V4** (§4): thêm `confirmed_time`, `shipped_time`, `delivered_time` (DATETIME NULL), `cancelled_by` VARCHAR(10) NULL — đặt sau `cancelled_time`; index `idx_shop_order_status_time (status, created_time)`; mỗi cột / index kiểm `information_schema` rồi `PREPARE`/`EXECUTE` như V3. Dòng `resource`: name "Order Management", description "Customer orders: review, confirm, ship, cancel", code `SHOP_ORDER`, uri `/shop-order/`, actions `["VIEW", "UPDATE"]`, active 1, `module_id` = id module code `CATALOG`; `INSERT … SELECT … WHERE NOT EXISTS`.
   Sau đó: `sh scripts/ai/backend-restart.sh` (thấy Flyway áp V4) → `cd backend && mvn -q -DskipTests package` để jOOQ sinh `SHOP_ORDER.CONFIRMED_TIME`…
2. **`ShopOrder.java`**: 4 field cột (`confirmedTime`, `shippedTime`, `deliveredTime` kiểu `LocalDateTime`, `cancelledBy` `String`) — có trong mọi response đơn, `null` khi chưa có (KHÔNG `NON_NULL`). `customerName`, `customerEmail` (`@JsonInclude(JsonInclude.Include.NON_NULL)`, chỉ API quản trị điền). Hằng `CANCELLED_BY_CUSTOMER = "CUSTOMER"`, `CANCELLED_BY_STORE = "STORE"`, `TRANSITIONS` (`Map<String, Set<String>>` bất biến đúng bảng §3), `LABELS` (`PLACED` "Order Placed", `CONFIRMED` "Confirmed", `SHIPPING` "Shipped", `DELIVERED` "Delivered", `CANCELLED` "Cancelled").
3. **`ShopOrderRepository`**:
   - `adminCondition(keyword, status)`: chỉ tham chiếu `SHOP_ORDER`. `keyword` (đã trim, rỗng = bỏ qua) LIKE `%kw%` không phân biệt hoa thường trên `code`, `receiver_name`, `phone`, hoặc `DSL.exists(selectOne().from(USER_APP).where(USER_APP.ID.eq(SHOP_ORDER.USER_ID).and(USER_APP.EMAIL.likeIgnoreCase(...))))`. `status` khác null thì `SHOP_ORDER.STATUS.eq(status)` (giá trị lạ → 0 dòng, không báo lỗi).
   - `adminList(keyword, status, pageable)`: `getListByCriteriaWithJoin(mergeFields(USER_APP.NAME.as("customer_name"), USER_APP.EMAIL.as("customer_email")), SHOP_ORDER.join(USER_APP).on(USER_APP.ID.eq(SHOP_ORDER.USER_ID)), condition, [CREATED_TIME desc, ID desc], pageable)`. `adminCount(keyword, status)` = `getCountWithCriteria`. `countByStatus(keyword)` = một câu `SELECT status, COUNT(*) … GROUP BY status` → `Map<String, Long>`. `adminGetByCode(code)` (kèm 2 cột JOIN).
   - Thay `cancelIfStatus` bằng `changeStatusIf(Integer id, Collection<String> from, String to, LocalDateTime now, String cancelledBy)`: SET `status = to`, `updated_time = now`, cột mốc theo `to` (`CONFIRMED` → `confirmed_time`, `SHIPPING` → `shipped_time`, `DELIVERED` → `delivered_time`, `CANCELLED` → `cancelled_time` + `cancelled_by`) WHERE `id = ? AND status IN (from)`; trả số dòng đổi.
4. **`ShopOrderService`**:
   - Tách `restock(List<ShopOrderItem>)`: `increase` từng dòng có `sizeId`, theo `sizeId` tăng dần, bỏ dòng size null. Khách `cancel` dùng `changeStatusIf(id, CANCELLABLE, CANCELLED, now, CANCELLED_BY_CUSTOMER)` + `restock` (hành vi / message cũ giữ nguyên).
   - `adminList(keyword, status, pageable)` dùng `pageQuery`; **không** gắn items (`items` null).
   - `statusCount(keyword)`: luôn đủ 6 khoá `ALL`, `PLACED`, `CONFIRMED`, `SHIPPING`, `DELIVERED`, `CANCELLED` (thiếu = 0, `ALL` = tổng), giữ thứ tự đó (`LinkedHashMap`).
   - `adminGet(code)`: trim; rỗng / không có → 404 "Order not found."; kèm items theo thứ tự đặt.
   - `changeStatus(Integer id, String status)` `@Transactional`, đúng thứ tự §5.4: đơn không có → 404 "Order not found." → `status` null / không thuộc `STATUSES` → 400 "Invalid status." → bằng trạng thái hiện tại → 400 `ALREADY_IN` → không có trong `TRANSITIONS[hiện tại]` → 400 `CANNOT_CHANGE` → `changeStatusIf(id, Set.of(hiện tại), status, now, STORE nếu huỷ)`; 0 dòng → `lockStatus(id)` rồi báo lỗi bước "already / can't change" **theo trạng thái vừa khoá** → sang `CANCELLED` thì `restock` → trả `adminGet` (kèm items, khách).
   - Hằng `ALREADY_IN = "This order is already %s."`, `CANNOT_CHANGE = "Can't change this order from %s to %s."` (nhãn từ `ShopOrder.LABELS`). `now` = `LocalDateTime.now(clock).truncatedTo(SECONDS)` như code cũ.
   - `setStatus` (test-support) giữ nguyên hành vi: không ghi mốc nào, không đổi kho.
5. **Mới** `controller/ShopOrderAdminController extends BaseController`, `URI = "/shop-order/"`, `checkPermission(principal, URI, …)` là dòng đầu tiên:
   - `GET list` (`@RequestParam(required=false) keyword, status` + `@ParameterObject Pageable`) → VIEW
   - `GET status-count` (`keyword` không bắt buộc) → VIEW
   - `GET detail` (`@RequestParam String code` — thiếu → handler chung trả 400 "Missing required parameter: code") → VIEW
   - `POST status/{id}` (`@PathVariable Integer id`, `@RequestBody ShopOrder body` — chỉ đọc `body.getStatus()`) → UPDATE
   Quyền kiểm **trước** 404 (noaccess gọi `status/999999` → 403). Các endpoint của khách trong `ShopOrderController` không đổi, không `checkPermission`.
6. **Unit test** `ShopOrderServiceTest` (JUnit 5 + Mockito, Clock cố định): TC-20 (25 ca từ × sang; `getById` null → 404; `status` null / "LOST" → "Invalid status." trước bước so trạng thái; ca hợp lệ gọi `changeStatusIf(id, {từ}, sang, now, STORE nếu huỷ)` đúng 1 lần, huỷ thì `increase` đúng từng dòng theo sizeId tăng dần bỏ size null; ca lỗi không gọi `changeStatusIf` / `increase`), TC-21 (`changeStatusIf` trả 0, `lockStatus` trả CANCELLED → "Can't change this order from Cancelled to Confirmed."; trả CONFIRMED → "This order is already Confirmed."; không gọi `increase`), TC-22 (`countByStatus` trả `{PLACED: 2, DELIVERED: 1}` → đủ 6 khoá, ALL 3; `adminList` dùng `pageQuery`, không gọi `listByOrders`). Sửa test cũ của `cancel` theo `changeStatusIf`.

## Ràng buộc
- Hợp đồng §5 cố định: path, field JSON, kiểu, mã HTTP, message nguyên văn (§5.6). Cần đổi → hỏi coordinator, không tự đổi.
- Không sửa V1 → V3. Không sửa `automation/**` (spec nghiệm thu đã viết sẵn), không sửa `frontend/**`.
- Theo `backend/AGENTS.md`: dùng hàm có sẵn của `AbsMysqlRepository`, không DTO, không `@Idempotent`, `DSL.exists` (không import static `exists`).

## Phạm vi được sửa
Chỉ `backend/**` và `plan/quan-ly-don-hang.md` §12 (một dòng kết quả). Không commit, không đổi branch, không `git stash/reset/checkout/clean`.

## Nghiệm thu (tự chạy; `worker_done` chỉ dán dòng tóm tắt — `Tests run`, `BUILD`, `N passed / M failed` — không dán log đầy đủ)
1. `cd backend && mvn -q "-Djooq.codegen.skip=true" -pl business -am test` xanh, có TC-20 → TC-22.
2. `sh scripts/ai/backend-restart.sh` → "backend sẵn sàng", Flyway áp V4.
3. Spec API (Claude viết sẵn, **không sửa**), chạy từ `automation/`:
   - `pnpm exec playwright test --project=api tests/api/quan-ly-don-hang.api.spec.js --reporter=line` (pha thường: TC-04)
   - `E2E_STOCK=1 pnpm exec playwright test --project=api tests/api/quan-ly-don-hang.api.spec.js tests/api/dat-hang.api.spec.js tests/api/don-cua-toi.api.spec.js --reporter=line` (TC-01 → TC-09 + 2 spec lát trước đã sửa cho 4 field mới)
   - `E2E_RESET=1 pnpm exec playwright test --project=api tests/api/quan-ly-don-hang.api.spec.js --reporter=line` (TC-10)
   Test đỏ: đọc `test-results*/<test>/error-context.md`, sửa code backend; nếu tin spec sai plan thì hỏi coordinator.
