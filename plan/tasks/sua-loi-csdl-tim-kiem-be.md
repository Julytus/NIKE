# Task: sua-loi-csdl-tim-kiem — backend (agy)

Plan: `plan/sua-loi-csdl-tim-kiem.md` (duyệt 13/12/2026). Đọc kỹ §3, §5 (hợp đồng, cố định), §7, §9.
Sửa issue #23 (BUG-04) và #24 (BUG-17). Không có frontend, không migration.

## Test nghiệm thu đã có sẵn (Claude viết, KHÔNG sửa)

- `automation/tests/api/sua-loi-csdl-tim-kiem.api.spec.js` (TC-01 → TC-11). Đang đỏ 8 test vì chưa có `POST /test-support/db-error`
  và tìm kiếm còn coi `%` `_` là ký tự đại diện. Đọc spec để biết đúng message / field.
- `automation/api/TestSupportApi.js` (`dbError`), `automation/api/ResourceApi.js` (`keyword` cho list) Claude đã thêm.
- Thấy spec mâu thuẫn với plan → **hỏi** (question), không tự sửa spec.

## Việc cần làm (theo plan §7)

1. `backend/base/src/main/java/vn/aeoc/base/constant/ErrorCode.java`: thêm
   `SERVICE_BUSY(503, "The system is busy. Please try again in a moment")`.
2. `backend/base/src/main/java/vn/aeoc/base/exception/GlobalExceptionHandler.java`:
   - logger SLF4J;
   - `handleDataAccessException` phân loại đúng bảng §5.1 (thứ tự luật 1 → 2 → 3). Tách hàm `static` package-private
     để test: `findSqlException(Throwable)` (đi theo `getCause()`, dừng khi gặp vòng lặp / `null`) và `classify(Throwable)`
     trả enum `BUSY` / `INVALID` / `OTHER`;
   - luật 1: `buildResponse(request, ErrorCode.SERVICE_BUSY, ErrorCode.SERVICE_BUSY.message, null)` + `log.error(…, ex)`;
   - luật 2: response **giữ nguyên như hiện tại** (`BAD_REQUEST`, "Invalid request", error "Invalid data") + `log.warn(…)` **không** truyền exception;
   - luật 3: `buildResponse(request, ErrorCode.INTERNAL_ERROR, ErrorCode.INTERNAL_ERROR.message, null)` + `log.error(…, ex)`;
   - nội dung log: `Database error [<METHOD> <URI>] sqlState=<…> vendorCode=<…>: <message của SQLException hoặc ex>`
     (không có `SQLException` → `sqlState=null vendorCode=null`; `request == null` → `[unknown]`);
   - `handleException`: thêm `log.error("Unhandled error [<METHOD> <URI>]", ex)`, response giữ nguyên.
3. `backend/base/src/main/java/vn/aeoc/base/util/SearchConditions.java` (mới, `final`, constructor private):
   `public static Condition containsAny(String keyword, Field<String>... fields)` — `keyword` null / blank → `DSL.noCondition()`;
   ngược lại `DSL.or(field.containsIgnoreCase(keyword.trim()) …)`. Javadoc tiếng Việt: jOOQ tự escape `%` `_` `!`.
4. Thay `"%" + keyword.trim() + "%"` + `likeIgnoreCase` bằng `SearchConditions.containsAny(…)` (giữ nguyên các cột) ở:
   `authenticate/.../repository/auth/UserRepository.java` (`getAdminCondition`), `RoleRepository.java`, `ModuleRepository.java`,
   `ResourceRepository.java`, `business/.../shoporder/repository/ShopOrderRepository.java` (`adminCondition`; email trong `DSL.exists`
   dùng `SearchConditions.containsAny(keyword, USER_APP.EMAIL)`). Sau khi sửa: `grep -rn '"%" *+' backend/*/src/main` rỗng.
5. `backend/business/src/main/java/vn/aeoc/business/testsupport/TestSupportController.java`: `POST /test-support/db-error`
   theo §5.2. `checkPermission(principal, URI, "UPDATE")` **trước** khi đọc `kind`. Body `record DbErrorRequest(String kind)`.
   Chạy SQL bằng `DSLContext` (`execute` cho `SIGNAL`, `fetch` cho `SELECT`); câu SQL nguyên văn trong bảng §5.2.
   `kind` khác 4 giá trị (kể cả null / rỗng) → `throw new AppException(ErrorCode.BAD_REQUEST, "Unknown kind: " + kind)`.
   Có thể đặt logic ở `testsupport/DbErrorService.java` (`@Profile({"local","test"})`). Không bắt exception — để `GlobalExceptionHandler` xử lý.
6. Unit test (javadoc lớp có dòng `Plan sua-loi-csdl-tim-kiem §9: TC-xx` để `pnpm docs:test-cases` truy vết):
   - `backend/base/src/test/java/vn/aeoc/base/exception/GlobalExceptionHandlerTest.java` — TC-12, TC-13 đúng bảng §9
     (`new org.jooq.exception.DataAccessException("…", new SQLException("…", "40001", 1213))`, `MockHttpServletRequest("POST", "/api/x")`;
     log bắt bằng `ch.qos.logback.core.read.ListAppender<ILoggingEvent>` gắn vào logger của `GlobalExceptionHandler`, gỡ ở `@AfterEach`);
   - `backend/base/src/test/java/vn/aeoc/base/util/SearchConditionsTest.java` — TC-14 (`DSL.using(SQLDialect.MYSQL).renderInlined(…)`).
   - `ErrorCodeTest` hiện có phải vẫn xanh.

## Ràng buộc

- Hợp đồng §5 cố định: status, `errorCode`, message nguyên văn, có / không có khoá `error`.
- Không sửa migration, không đổi path / tham số API, không retry, không đổi `ApiErrorResponse`.
- Comment / javadoc tiếng Việt; message API tiếng Anh. Theo `AGENTS.md`, `backend/AGENTS.md`.

## Phạm vi được sửa

Chỉ `backend/**` (trừ `backend/entity/src/main/generated/**` — đang có thay đổi cũ chưa commit, KHÔNG đụng, không chạy jOOQ codegen).
Không sửa `automation/**`, `frontend/**`, `plan/**`.

## Nghiệm thu (tự chạy; worker_done chỉ dán dòng tóm tắt, không dán log đầy đủ)

1. `cd backend && mvn -q "-Djooq.codegen.skip=true" test` (mọi module) xanh — dán dòng `Tests run` của 2 lớp test mới + tổng.
2. `sh scripts/ai/backend-restart.sh` → "backend sẵn sàng".
3. `cd automation && pnpm exec playwright test tests/api/sua-loi-csdl-tim-kiem.api.spec.js --project=api --reporter=line`
   → 10 passed (TC-09 là `@stock`, bị bỏ ở pha thường);
   `E2E_STOCK=1 pnpm exec playwright test tests/api/sua-loi-csdl-tim-kiem.api.spec.js --project=api --reporter=line -g "TC-09"` → 1 passed.
4. `grep -rn '"%" *+' backend/*/src/main` rỗng.
5. Dán 1 dòng log backend (`backend/target/backend-run.log`) sau TC-01 cho thấy `Database error [POST /api/test-support/db-error] sqlState=40001 vendorCode=1213`.
