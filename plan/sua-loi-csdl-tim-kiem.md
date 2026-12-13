---
title: Sửa lỗi CSDL bị che thành 400 không log (#23, BUG-04) và tìm kiếm không escape % _ (#24, BUG-17)
slug: sua-loi-csdl-tim-kiem
status: done    # draft → approved → in-progress → done | blocked
dot: docs/kiem-thu/bao-cao-loi.md BUG-04, BUG-17; issue #23, #24
module_be: base (GlobalExceptionHandler, ErrorCode, SearchConditions), authenticate + business (repository), business.testsupport
resource_code: —
created: 2026-12-13
approved: 2026-12-13
---

# Sửa lỗi CSDL bị che và tìm kiếm không escape ký tự đại diện

## 1. Mục tiêu và phạm vi

Sửa hai lỗi SUT còn mở trong `docs/kiem-thu/bao-cao-loi.md`:

- **#23 (BUG-04)**: `GlobalExceptionHandler.handleDataAccessException` bắt mọi `org.jooq.exception.DataAccessException` (deadlock, lock timeout, lỗi kết nối, sai SQL…) và trả 400 "Invalid data", **không ghi log**. Sau lát này lỗi được phân loại: lỗi tạm thời → 503, lỗi ràng buộc dữ liệu → 400 như cũ, lỗi khác → 500; mọi trường hợp đều có log.
- **#24 (BUG-17)**: ô tìm kiếm quản trị ghép `"%" + keyword + "%"` rồi `likeIgnoreCase`, không escape `%` và `_`, nên từ khoá `%` trả mọi dòng. Sau lát này `%` và `_` trong từ khoá được hiểu theo nghĩa đen ở cả 5 repository có mẫu này.

Chỉ sửa backend và test. Không đổi giao diện, không migration.

| Có làm | Không làm |
|---|---|
| Phân loại `DataAccessException` theo SQLState / mã lỗi MySQL; thêm `ErrorCode.SERVICE_BUSY` (503) | Retry tự động khi deadlock (client tự gửi lại) |
| Log `ERROR` kèm stack trace cho lỗi tạm thời / lỗi khác, `WARN` cho lỗi ràng buộc; handler `Exception` chung cũng ghi log | Sửa nguyên nhân deadlock `user_app` của #13 (chỉ đổi cách báo lỗi: 400 → 503) |
| Không lộ câu SQL / tên bảng trong response 500 của lỗi CSDL | Đổi response của handler `Exception` chung (vẫn trả `error` = `ex.getMessage()` như cũ) |
| Helper `SearchConditions` dùng `containsIgnoreCase` (jOOQ tự escape), áp cho `UserRepository`, `RoleRepository`, `ModuleRepository`, `ResourceRepository`, `ShopOrderRepository` | Tìm kiếm cửa hàng `product/public/list` (đã dùng `containsIgnoreCase`) |
| `POST /test-support/db-error` tạo lỗi CSDL thật qua JDBC (`SIGNAL SQLSTATE`) để test API | Hiển thị riêng lỗi 503 ở frontend (FE đã hiện nguyên văn `message`) |

## 2. Tác nhân và phân quyền

| Tác nhân | Việc |
|---|---|
| Quản trị có quyền VIEW `USER` / `ROLE` / `RESOURCE` / `SHOP_ORDER` | Tìm kiếm ở các trang quản trị: từ khoá có `%` `_` cho kết quả đúng nghĩa đen |
| Mọi client | Nhận 503 "The system is busy. Please try again in a moment" khi CSDL deadlock / hết thời gian chờ khoá, thay cho 400 "Invalid data" |
| Automation (operator) | `POST /test-support/db-error` (profile `local` / `test`, không có dòng `resource` nên chỉ operator qua được, như các API test-support khác) |

Không có quyền hay migration mới.

## 3. Nguyên nhân (đã xác minh bằng đọc code và tái hiện)

### 3.1 #23: lỗi CSDL bị che

- `JooqConfig` tự tạo `DSLContext` (không có `ExceptionTranslatorExecuteListener` của Spring), nên lỗi JDBC tới controller dưới dạng `org.jooq.exception.DataAccessException` (hoặc lớp con) bọc `java.sql.SQLException`.
- `GlobalExceptionHandler.handleDataAccessException` trả `buildResponse(request, BAD_REQUEST, "Invalid request", "Invalid data")` cho **mọi** trường hợp, không log. Handler `Exception` chung cũng không log.
- Hậu quả: deadlock `refresh_token` của lát `sua-deadlock-dang-ky` và #13 chỉ hiện ra là "dữ liệu không hợp lệ", log trống, mất nhiều thời gian chẩn đoán.
- Tái hiện chắc chắn không cần tải nặng: MySQL cho chạy `SIGNAL` ở mức câu lệnh (đã thử trên `nike-mysql` 13/12/2026):
  `SIGNAL SQLSTATE '40001' SET MYSQL_ERRNO = 1213, MESSAGE_TEXT = '…'` → `ERROR 1213 (40001)`;
  `SIGNAL SQLSTATE 'HY000' SET MYSQL_ERRNO = 1205, …` → `ERROR 1205 (HY000)`. Driver JDBC nhận như lỗi thật.

### 3.2 #24: từ khoá không escape

`UserRepository.getAdminCondition`, `RoleRepository`, `ModuleRepository`, `ResourceRepository` (module `authenticate`) và `ShopOrderRepository.adminCondition` (module `business`) đều dùng `"%" + keyword.trim() + "%"` với `likeIgnoreCase`. `GET /api/user/list?keyword=%25` trả mọi người dùng. `ProductRepository` dùng `containsIgnoreCase` nên không bị (jOOQ render `like lower(concat('%', replace(replace(replace(?, '!', '!!'), '%', '!%'), '_', '!_'), '%')) escape '!'`).

## 4. Cơ sở dữ liệu

Không migration.

## 5. Hợp đồng API (cố định)

Response lỗi giữ dạng `ApiErrorResponse` hiện có: `{ path, code, errorCode, message, error?, errors? }` (`error` / `errors` vắng mặt khi `null`).

### 5.1 Phân loại `DataAccessException` (mọi endpoint)

Tìm `SQLException` đầu tiên trong chuỗi `cause` của exception (kể cả chính nó). Áp theo thứ tự, luật đầu tiên khớp thắng:

| # | Điều kiện | HTTP | `errorCode` | `message` | `error` | Log |
|---|---|---|---|---|---|---|
| 1 | mã lỗi MySQL (`getErrorCode()`) `1213` (deadlock) hoặc `1205` (lock wait timeout), **hoặc** SQLState bắt đầu `40` (transaction rollback) hoặc `08` (lỗi kết nối) | 503 | `SERVICE_BUSY` | `The system is busy. Please try again in a moment` | không có | `ERROR` kèm stack trace |
| 2 | SQLState bắt đầu `23` (vi phạm ràng buộc: trùng unique, khoá ngoại, NOT NULL) hoặc `22` (dữ liệu sai: quá dài, sai kiểu), **hoặc** mã lỗi MySQL `1364` (cột NOT NULL không có giá trị mặc định khi INSERT) / `1366` (giá trị sai kiểu) — hai mã này MySQL gửi SQLState `HY000` | 400 | `BAD_REQUEST` | `Invalid request` | `Invalid data` | `WARN`, không stack trace |
| 3 | còn lại, hoặc không có `SQLException` trong chuỗi `cause` | 500 | `INTERNAL_ERROR` | `Something went wrong. Please try again later` | không có (không lộ SQL / tên bảng) | `ERROR` kèm stack trace |

- Luật 2 giữ **nguyên** response 400 hiện tại (frontend và test cũ không đổi).
- Dòng log (cả `ERROR` lẫn `WARN`) có đủ: method + URI request, `sqlState=<…>`, `vendorCode=<…>` (không có `SQLException` thì `sqlState=null vendorCode=null`). Ví dụ:
  `Database error [POST /api/test-support/db-error] sqlState=40001 vendorCode=1213: Deadlock found when trying to get lock; try restarting transaction`.
- `ErrorCode` mới: `SERVICE_BUSY(503, "The system is busy. Please try again in a moment")`.
- Handler `Exception` chung: thêm log `ERROR` kèm stack trace (method + URI), **response giữ nguyên**.

### 5.2 `POST /api/test-support/db-error` — chỉ profile `local` / `test`, operator (`checkPermission(principal, "/test-support/", "UPDATE")`)

Request:
```json
{ "kind": "DEADLOCK" }
```

| `kind` | Câu SQL chạy qua `DSLContext` (lỗi thật từ MySQL) | Response mong đợi (theo §5.1) |
|---|---|---|
| `DEADLOCK` | `SIGNAL SQLSTATE '40001' SET MYSQL_ERRNO = 1213, MESSAGE_TEXT = 'Deadlock found when trying to get lock; try restarting transaction'` | 503 `SERVICE_BUSY` |
| `LOCK_TIMEOUT` | `SIGNAL SQLSTATE 'HY000' SET MYSQL_ERRNO = 1205, MESSAGE_TEXT = 'Lock wait timeout exceeded; try restarting transaction'` | 503 `SERVICE_BUSY` |
| `CONSTRAINT` | `SIGNAL SQLSTATE '23000' SET MYSQL_ERRNO = 1062, MESSAGE_TEXT = 'Duplicate entry ''test'' for key ''uk_test_support'''` | 400 `BAD_REQUEST` / `Invalid request` / `error` `Invalid data` |
| `OTHER` | `SELECT * FROM test_support_missing_table` (lỗi thật 1146, SQLState `42S02`) | 500 `INTERNAL_ERROR`; body **không** chứa chuỗi `test_support_missing_table` |

Endpoint không bao giờ trả 200. Lỗi đầu vào:

| Tình huống | HTTP | `message` |
|---|---|---|
| `kind` thiếu, rỗng hoặc không thuộc 4 giá trị trên | 400 | `Unknown kind: <giá trị>` (thiếu / rỗng → `Unknown kind: null` / `Unknown kind: `) |
| Không có token | 401 | `Please sign in` |
| Tài khoản không phải operator (`noaccess@nike.local`) | 403 | `You don't have permission to perform this action. Path: /test-support/, Action: UPDATE` |

### 5.3 Tìm kiếm quản trị (không đổi path / tham số, chỉ đổi nghĩa của `keyword`)

`keyword` (đã `trim`, rỗng thì bỏ qua) khớp khi cột **chứa nguyên văn** chuỗi đó, không phân biệt hoa thường; `%`, `_` và `!` là ký tự thường.

| Endpoint | Cột so khớp (giữ nguyên như hiện tại) |
|---|---|
| `GET /api/user/list` | `name`, `email`, `phone` |
| `GET /api/role/list` | `name` |
| `GET /api/module/list` | `name`, `code` |
| `GET /api/resource/list` | `name`, `code`, `uri` |
| `GET /api/shop-order/list`, `GET /api/shop-order/status-count` | `code`, `receiver_name`, `phone`, email tài khoản đặt (qua `EXISTS`) |

## 6. Giao diện

Không đổi. Khi gặp 503, frontend hiện nguyên văn `message` "The system is busy. Please try again in a moment" như mọi lỗi khác.

## 7. Việc backend

1. `base/.../constant/ErrorCode.java`: thêm `SERVICE_BUSY(503, "The system is busy. Please try again in a moment")`.
2. `base/.../exception/GlobalExceptionHandler.java`:
   - thêm logger SLF4J (`@Slf4j` hoặc `LoggerFactory`);
   - `handleDataAccessException`: phân loại theo §5.1 (tách hàm `static` package-private để unit test, ví dụ `classify(Throwable)` trả enum `BUSY / INVALID / OTHER`, và `findSqlException(Throwable)` đi theo `getCause()` tới khi gặp `SQLException`, chống vòng lặp);
   - log đúng mức + định dạng §5.1; luật 3 truyền `error = null`;
   - `handleException`: thêm `log.error(…, ex)` với method + URI, response giữ nguyên.
3. `base/.../util/SearchConditions.java` (mới): `public static Condition containsAny(String keyword, Field<String>... fields)` → `noCondition()` khi `keyword` null / trống; ngược lại OR của `field.containsIgnoreCase(keyword.trim())`. Comment tiếng Việt giải thích vì sao không ghép `%` tay.
4. Thay mẫu `"%" + keyword.trim() + "%"` + `likeIgnoreCase` bằng `SearchConditions.containsAny(…)` ở: `UserRepository.getAdminCondition`, `RoleRepository`, `ModuleRepository`, `ResourceRepository` (module `authenticate`), `ShopOrderRepository.adminCondition` (module `business`; điều kiện email trong `DSL.exists` dùng `SearchConditions.containsAny(keyword, USER_APP.EMAIL)`). Sau khi sửa, `grep -rn '"%" *+' backend/*/src/main` không còn kết quả.
5. `business/.../testsupport/TestSupportController.java`: `POST /test-support/db-error` theo §5.2 (body `record DbErrorRequest(String kind)`; chạy SQL bằng `DSLContext.execute(…)` hoặc `fetch(…)`; có thể đặt logic ở một service nhỏ trong `testsupport`). `kind` không hợp lệ → `AppException(ErrorCode.BAD_REQUEST, "Unknown kind: " + kind)`.
6. Unit test JUnit (TC-12 → TC-14), mỗi lớp test có javadoc `Plan sua-loi-csdl-tim-kiem §9: TC-xx` để `pnpm docs:test-cases` truy vết:
   - `base/src/test/java/vn/aeoc/base/exception/GlobalExceptionHandlerTest.java` (TC-12, TC-13): gọi thẳng handler với `MockHttpServletRequest`, bắt log bằng `ListAppender` của Logback gắn vào logger của `GlobalExceptionHandler`;
   - `base/src/test/java/vn/aeoc/base/util/SearchConditionsTest.java` (TC-14): render bằng `DSL.using(SQLDialect.MYSQL).renderInlined(condition)`.
7. `cd backend && mvn -q "-Djooq.codegen.skip=true" test` (mọi module) xanh; `sh scripts/ai/backend-restart.sh`; chạy spec nghiệm thu `automation/tests/api/sua-loi-csdl-tim-kiem.api.spec.js`.

Ràng buộc: không sửa migration, không đổi path / tham số API, không thêm retry, không đổi response luật 2 và handler `Exception` chung.

## 8. Việc frontend

Không có.

## 9. Test case

| ID | Loại | Mô tả | Tiền điều kiện | Bước | Kết quả mong đợi |
|---|---|---|---|---|---|
| TC-01 | api | Deadlock trả 503, không còn 400 | đăng nhập `admin@nike.local` | `POST /test-support/db-error` `{"kind":"DEADLOCK"}` | 503; `code` 503, `errorCode` `SERVICE_BUSY`, `message` "The system is busy. Please try again in a moment"; không có khoá `error` |
| TC-02 | api | Lock wait timeout trả 503 | như TC-01 | `{"kind":"LOCK_TIMEOUT"}` | như TC-01 |
| TC-03 | api | Vi phạm ràng buộc giữ nguyên 400 | như TC-01 | `{"kind":"CONSTRAINT"}` | 400; `errorCode` `BAD_REQUEST`, `message` "Invalid request", `error` "Invalid data" |
| TC-04 | api | Lỗi CSDL khác trả 500, không lộ SQL | như TC-01 | `{"kind":"OTHER"}` | 500; `errorCode` `INTERNAL_ERROR`, `message` "Something went wrong. Please try again later"; không có khoá `error`; toàn bộ body không chứa `test_support_missing_table` |
| TC-05 | api | Đầu vào sai và phân quyền của `db-error` | — | `{"kind":"FOO"}`; `{}`; không token; token `noaccess@nike.local` | 400 "Unknown kind: FOO"; 400 "Unknown kind: null"; 401 "Please sign in"; 403 "You don't have permission to perform this action. Path: /test-support/, Action: UPDATE" |
| TC-06 | api | Tìm người dùng: `%` `_` theo nghĩa đen | admin tạo người dùng tên `AUTO-100% <stamp>` (`POST /user/create`) | `GET /user/list?keyword=100% <stamp>`; `keyword=100_ <stamp>`; `keyword=%`; `keyword=_` | lần 1: `total` 1, đúng người vừa tạo; lần 2: `total` 0 (trước khi sửa là 1); lần 3, 4: mọi dòng có ký tự `%` / `_` trong `name`, `email` hoặc `phone`, và `total` < `total` khi không có `keyword` |
| TC-07 | api | Tìm chức vụ: `%` `_` theo nghĩa đen | admin tạo chức vụ `AUTO-50%_off-<stamp>` | `GET /role/list?keyword=50%_off-<stamp>`; `keyword=50__off-<stamp>`; `keyword=50%%off-<stamp>` | 1 dòng đúng chức vụ đó; 0 dòng; 0 dòng (trước khi sửa lần 2, 3 đều ra 1); dọn chức vụ sau test |
| TC-08 | api | Tìm module / resource với `_` | dữ liệu mẫu (resource code như `SHOP_ORDER`) | `GET /resource/list?keyword=_&limit=200`; `GET /module/list?keyword=_&limit=200`; cùng hai lệnh với `keyword=%` | `_`: mọi dòng có `_` trong `name`, `code` hoặc `uri` (resource) / `name`, `code` (module); `%`: mọi dòng có `%` trong các cột đó (dữ liệu mẫu không có → `total` 0) |
| TC-09 | api | Tìm đơn quản trị với `_` | có ≥ 1 đơn (mã `DH…`), tạo trong test nếu cần | `GET /shop-order/list?keyword=DH`; `keyword=D_`; `GET /shop-order/status-count?keyword=D_` | `keyword=DH` `total` ≥ 1; `keyword=D_` `total` 0 (trước khi sửa: bằng lần 1); status-count: `ALL` = 0 |
| TC-10 | api | Hồi quy: từ khoá thường vẫn tìm đúng | dữ liệu mẫu | `GET /user/list?keyword=ADMIN@NIKE`; `GET /role/list?keyword=<tên chức vụ mẫu viết thường>`; `GET /shop-order/list?keyword=<mã đơn ở TC-09>` | có `admin@nike.local` (không phân biệt hoa thường); có chức vụ mẫu; đúng 1 đơn |
| TC-11 | api | Đăng ký trùng email đồng thời không còn 400 "Invalid data" (#13) | — | 5 vòng, mỗi vòng 8 request `POST /account/register` cùng email mới, gửi cùng lúc | mỗi vòng đúng 1 response 200; các response còn lại là 400 "This email is already registered." hoặc 503 `SERVICE_BUSY`; không response nào có `message` / `error` là "Invalid request" / "Invalid data" |
| TC-12 | unit | Phân loại `DataAccessException` | — | `GlobalExceptionHandlerTest`: gọi handler với `DataAccessException` bọc `SQLException` (`40001`, 1213), (`HY000`, 1205), (`40001`, 0), (`08S01`, 0), (`23000`, 1062), (`22001`, 1406), (`HY000`, 1364), (`HY000`, 1366), (`42S02`, 1146); `SQLException` nằm ở cause cấp 2; `DataAccessException` không có cause | 503 / 503 / 503 / 503 / 400 / 400 / 400 / 400 / 500 / tìm được cause cấp 2 / 500; body đúng §5.1 (`errorCode`, `message`, có / không `error`) |
| TC-13 | unit | Ghi log đúng mức | — | `GlobalExceptionHandlerTest` với `ListAppender`: lỗi 1213, 1062, 1146; handler `Exception` với `IllegalStateException` | 1213 và 1146: 1 sự kiện `ERROR` có throwable, chuỗi chứa method + URI, `sqlState=…`, `vendorCode=…`; 1062: 1 sự kiện `WARN` không có throwable; `Exception` chung: 1 sự kiện `ERROR` có throwable, response giữ nguyên (500, `error` = message của exception) |
| TC-14 | unit | `SearchConditions.containsAny` escape ký tự đại diện | — | `SearchConditionsTest`: render inline điều kiện với `"50%_x!"`, `"  abc  "`, `null`, `"   "`, nhiều field | SQL có `escape '!'` và chuỗi đã escape `50!%!_x!!`; `"  abc  "` được `trim`; `null` / trống → `noCondition` (render `1 = 1` hoặc `true`); nhiều field nối bằng `or` |
| TC-15 | chạy | Hồi quy | TC-01 → TC-14 xong | `mvn test` mọi module; `pnpm test:api`; `pnpm test:smoke`; `pnpm lint` | 0 lỗi; số test JUnit tăng đúng bằng số test mới |

Loại: `unit` = JUnit (agy viết) · `api` = `automation/tests/api/sua-loi-csdl-tim-kiem.api.spec.js` (Claude viết trước khi code) · `chạy` = Claude chạy khi nghiệm thu.

## 10. Tiêu chí hoàn thành

- [x] Mọi TC ở §9 pass
- [x] `mvn test` mọi module, `pnpm test:api`, `pnpm test:smoke`, `pnpm lint` xanh
- [x] Issue #23, #24 đóng bằng PR; `docs/kiem-thu/bao-cao-loi.md` BUG-04, BUG-17 → "Đã sửa"
- [x] Có `docs/chuc-nang/sua-loi-csdl-tim-kiem.md`

## 11. Rủi ro / câu hỏi mở

1. **503 cho deadlock** (thay vì 409): deadlock / lock timeout là lỗi tạm thời phía máy chủ, client gửi lại là được, nên 503 hợp hơn 409 (409 dành cho xung đột dữ liệu như `VERSION_CONFLICT`). Chốt theo đề xuất của issue #23.
2. **Lỗi `22` (dữ liệu sai) xếp vào 400**: các trường hợp này thường do thiếu validate ở service; giữ 400 như hiện tại để không đổi hành vi, có `WARN` để phát hiện.
3. **TC-11 phụ thuộc thời điểm**: deadlock có thể không xảy ra trong 5 vòng; test vẫn có giá trị hồi quy (không bao giờ còn 400 "Invalid data"). Kiểm chắc chắn 503 nằm ở TC-01 / TC-02.
4. **Phân công**: người dùng bảo "lập plan và giao cho orca neon 4 high làm luôn" (13/12/2026): Claude viết spec nghiệm thu + file task; agy `gemini-4-neon-high` qua Orca làm §7; Claude review, nghiệm thu, viết tài liệu.

## 12. Nhật ký thực hiện (do /cook và /doc-chuc-nang ghi — nối các phiên A/B/C)

| Thời điểm | Sự kiện |
|---|---|
| 2026-12-13 | Lập plan. Người dùng bảo "lập plan và giao cho orca neon 4 high làm luôn" → coi là duyệt, `status: approved`. Đã xác minh: `JooqConfig` không có translator của Spring; `SIGNAL SQLSTATE` chạy được ở mức câu lệnh trên `nike-mysql`; 5 repository có mẫu `"%" + keyword + "%"` |
| 2026-12-13 | Phiên A (agy qua Orca, run `run_a382e73e95d0`, dispatch `ctx_f07e446bdcbf`). Preflight: MySQL / MinIO chạy, backend :9500 → 200. Claude viết spec `tests/api/sua-loi-csdl-tim-kiem.api.spec.js` (TC-01 → TC-11) + `TestSupportApi.dbError`, `keyword` cho `ResourceApi.list/listModules`; chạy trước khi code: 8 đỏ đúng lý do (`db-error` 404, `_` / `%` còn là ký tự đại diện), 2 xanh (TC-10, TC-11). Sửa §5.2 / TC-05: message 403 thật là "You don't have permission … Path: /test-support/, Action: UPDATE". File bẩn có sẵn (không thuộc lát): `automation/pages/AdminProductFormPage.js`, ảnh visual `cart.png` / `cart-empty.png`, jOOQ generated ở `backend/entity`. Task: `plan/tasks/sua-loi-csdl-tim-kiem-be.md` |
| 2026-12-13 | agy `worker_done` (JUnit 133/133, spec 10 + 1 pass). Claude review: đúng §5.1–§5.3; TC-14 kiểm biểu thức `replace(…) escape '!'` jOOQ sinh thay cho chuỗi `50!%!_x!!` (jOOQ escape trong SQL, không ở Java) — chấp nhận. Claude tự chạy: JUnit 133/133, spec 10/10 + TC-09 1/1, `test:api` pha thường 191 / reset 14 xanh, **pha stock đỏ 1**: `quan-ly-giay` TC-07 "name null" 400 → 500. Nguyên nhân: MySQL 1364 "Field 'name' doesn't have a default value" có SQLState `HY000`, luật 2 chỉ xét `23` / `22` — **plan thiếu**. Sửa §5.1 luật 2 thêm mã 1364 / 1366, TC-12 thêm 2 ca; giao fix1 (`plan/tasks/sua-loi-csdl-tim-kiem-be-fix1.md`) |
| 2026-12-13 | agy fix1 `worker_done` (dispatch `ctx_80def48d91a7`): luật 2 thêm 1364 / 1366, TC-12 thêm 2 ca. Claude review diff + tự chạy: JUnit 133/133 (mới: `GlobalExceptionHandlerTest` 6, `SearchConditionsTest` 4); spec TC-01 → TC-11 11/11 (10 pha thường + TC-09 `@stock`); `test:api` 191 + 84 + 14 = 289 pass; `test:smoke` 109 + 50 + 1 pass, 0 đỏ; `pnpm lint` 0 error; `grep '"%" *+'` rỗng. Vòng sửa: backend 1 (do plan thiếu mã 1364), automation 1 (Claude quên ghi `ResourceApi` keyword — agy hỏi). Không có frontend → không có E2E giao diện / ảnh. **phiên A xong** · **phiên B xong** |
| 2026-12-13 | Phiên C: viết `docs/chuc-nang/sua-loi-csdl-tim-kiem.md`, BUG-04 / BUG-17 → "Đã sửa" ở `docs/kiem-thu/bao-cao-loi.md`, sinh lại test case + ma trận, `status: done`, commit + push + PR vào `main` |
