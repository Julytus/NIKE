# Task: sua-loi-dang-ky-trung-email — backend (agy)

Plan: `plan/sua-loi-dang-ky-trung-email.md` (duyệt 13/12/2026). Đọc kỹ §3 (nguyên nhân đã tái hiện), §5 (hợp đồng, cố định), §7, §9.
Sửa issue #13 (BUG-05). Không có frontend, không migration.

## Test nghiệm thu đã có sẵn (Claude viết, KHÔNG sửa)

- `automation/tests/api/sua-loi-dang-ky-trung-email.api.spec.js` (TC-01 → TC-04). Hiện đỏ vì chưa có `POST /test-support/hold-email`.
  Đọc spec để biết đúng message / field.
- `automation/api/TestSupportApi.js` (`holdEmail`) Claude đã thêm.
- Thấy spec mâu thuẫn với plan → **hỏi** (question), không tự sửa spec.

## Việc cần làm (theo plan §7)

1. `backend/base/src/main/java/vn/aeoc/base/util/DbErrors.java` (mới, `final`, constructor private, javadoc tiếng Việt):
   - `public static SQLException findSqlException(Throwable ex)` — chuyển nguyên thân hàm từ `GlobalExceptionHandler.findSqlException`
     (đi theo `getCause()`, chống vòng lặp bằng `Collections.newSetFromMap(new IdentityHashMap<>())`);
   - `public static boolean isDeadlock(Throwable ex)` — có `SQLException` và (`getErrorCode() == 1213` hoặc SQLState `"40001"`).
2. `GlobalExceptionHandler`: `findSqlException` package-private giữ lại nhưng chỉ `return DbErrors.findSqlException(ex);`
   (`GlobalExceptionHandlerTest` đang gọi nó). Không đổi gì khác.
3. `backend/business/src/main/java/vn/aeoc/business/account/service/AccountService.java`:
   - thêm logger (`@Slf4j` như các service khác), hằng `static final int MAX_REGISTER_ATTEMPTS = 3`;
   - `register(User request)`: lặp `attempt = 1..3` gọi `userService.register(request)`; `catch (RuntimeException e)`:
     nếu `DbErrors.isDeadlock(e)` **và** `attempt < 3` → `log.warn("Đăng ký gặp deadlock, thử lại lần {}/{}: email={}", attempt, 2, email)`
     (email = `request.getEmail()` đã trim + chữ thường, null an toàn) rồi chạy lại; ngược lại ném lại **nguyên** `e`;
   - comment tiếng Việt: vì sao thử lại nằm ở đây (ngoài `@Transactional` của `UserService.register`; sau deadlock MySQL đã
     rollback transaction; mỗi lần gọi qua proxy là transaction mới). **Không** thêm `@Transactional` vào `AccountService`.
   - `UserService.register` **không** sửa.
4. `backend/business/src/main/java/vn/aeoc/business/testsupport/HoldEmailService.java` (mới, `@Service @Profile({"local","test"})`):
   `public HoldEmailResult hold(String email, Integer holdMs)` theo plan §5.2, thứ tự kiểm:
   1) `email` null / trống sau trim → `AppException(ErrorCode.BAD_REQUEST, "Email is required")`;
   2) `holdMs` null hoặc ngoài 100..5000 → `AppException(ErrorCode.BAD_REQUEST, "holdMs must be between 100 and 5000")`;
   3) chuẩn hoá `trim().toLowerCase(Locale.ROOT)`; đã có tài khoản (`UserService.getUserByEmail`) → `AppException(ErrorCode.EMAIL_EXISTS)`;
   4) `TransactionTemplate` (inject `PlatformTransactionManager`): trong callback chèn `user_app` (`name` "hold", `email`) bằng
      `DSLContext` (JooqConfig đã bọc `TransactionAwareDataSourceProxy` nên cùng transaction), `Thread.sleep(holdMs)`
      (bị ngắt → khôi phục cờ interrupt), rồi `status.setRollbackOnly()`; đo thời gian giữ bằng `System.nanoTime()`;
   5) trả `record HoldEmailResult(String email, long heldMs, boolean rolledBack)` (đặt trong `testsupport`), `rolledBack` = true.
5. `TestSupportController`: `POST /test-support/hold-email`, body `record HoldEmailRequest(String email, Integer holdMs)`,
   `checkPermission(principal, URI, "UPDATE")` **đầu tiên**, rồi `Mapper.map(holdEmailService.hold(…), ApiResponse::okEntity)`.
   Cập nhật javadoc lớp (liệt kê endpoint mới, dẫn plan §5.2).
6. Unit test (javadoc lớp có dòng `Plan sua-loi-dang-ky-trung-email §9: TC-xx`):
   - `backend/business/src/test/java/vn/aeoc/business/account/service/AccountServiceRegisterRetryTest.java` — TC-05, TC-06, TC-07
     đúng bảng §9 (mock `UserService`; deadlock = `new org.jooq.exception.DataAccessException("Deadlock", new SQLException("Deadlock found when trying to get lock", "40001", 1213))`;
     kiểm số lần gọi bằng `verify(userService, times(n)).register(any())`);
   - `backend/base/src/test/java/vn/aeoc/base/util/DbErrorsTest.java` — TC-08 đúng bảng §9 (chuỗi cause vòng lặp: dùng `initCause` tạo vòng, khẳng định không treo).
   - `GlobalExceptionHandlerTest`, `AccountServiceTest` hiện có phải vẫn xanh.

## Ràng buộc

- Hợp đồng §5 cố định: path, field, message nguyên văn.
- Không sửa migration; không đổi `/account/register`; không thử lại khi lock timeout 1205.
- Comment / javadoc tiếng Việt; message API tiếng Anh. Theo `AGENTS.md`, `backend/AGENTS.md`.

## Phạm vi được sửa

Chỉ `backend/**` (trừ `backend/entity/src/main/generated/**` — đang có thay đổi cũ chưa commit, KHÔNG đụng, không chạy jOOQ codegen).
Không sửa `automation/**`, `frontend/**`, `plan/**`.

## Nghiệm thu (tự chạy; worker_done chỉ dán dòng tóm tắt, không dán log đầy đủ)

1. `cd backend && mvn -q "-Djooq.codegen.skip=true" test` (mọi module) xanh — dán dòng `Tests run` của 2 lớp test mới + tổng.
2. `sh scripts/ai/backend-restart.sh` → "backend sẵn sàng".
3. `cd automation && pnpm exec playwright test tests/api/sua-loi-dang-ky-trung-email.api.spec.js --project=api --reporter=line` → 4 passed.
4. `cd automation && pnpm exec playwright test tests/api/sua-deadlock-dang-ky.api.spec.js tests/api/sua-loi-csdl-tim-kiem.api.spec.js --project=api --reporter=line` → không test đỏ.
5. Dán 1 dòng log `WARN` "Đăng ký gặp deadlock, thử lại lần 1/2" từ `backend/target/backend-run.log` sau bước 3 (chứng tỏ TC-01 thật sự đi qua nhánh thử lại).
