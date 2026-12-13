---
title: Sửa deadlock khi đăng ký trùng email đồng thời (#13, BUG-05) — thử lại khi InnoDB chọn làm nạn nhân
slug: sua-loi-dang-ky-trung-email
status: done    # draft → approved → in-progress → done | blocked
dot: docs/kiem-thu/bao-cao-loi.md BUG-05; issue #13
module_be: base (DbErrors), business (account, testsupport)
resource_code: —
created: 2026-12-13
approved: 2026-12-13
---

# Sửa deadlock khi đăng ký trùng email đồng thời

## 1. Mục tiêu và phạm vi

Issue #13 (BUG-05): nhiều request `POST /api/account/register` **cùng một email** gửi đồng thời có thể deadlock InnoDB ở index unique `user_app_email_uindex`. Request thua trước đây nhận 400 "Invalid data", từ PR #28 nhận 503 `SERVICE_BUSY`; cả hai đều sai nghiệp vụ. Sau lát này: đúng 1 request thành công, mọi request còn lại nhận 400 "This email is already registered.".

Chỉ sửa backend và test. Không đổi giao diện, không migration, không đổi hợp đồng `/account/register`.

| Có làm | Không làm |
|---|---|
| `AccountService.register` thử lại tối đa 2 lần (3 lần chạy) khi lần chạy trước là nạn nhân deadlock (mã MySQL 1213 / SQLState `40001`); mỗi lần là một transaction mới | Thử lại khi lock wait timeout (1205): đã chờ 50 giây, chạy lại chỉ làm chậm thêm, giữ 503 |
| Tiện ích `DbErrors` ở `base` (tìm `SQLException` trong chuỗi `cause`, nhận biết deadlock), `GlobalExceptionHandler` dùng chung | Thử lại tự động cho các API khác |
| `POST /test-support/hold-email` (profile `local` / `test`): giữ khoá một email trong transaction rồi rollback, để tái hiện deadlock **chắc chắn** trong test API | Đổi isolation level, khoá bảng, `SELECT … FOR UPDATE` trước khi insert |

## 2. Tác nhân và phân quyền

| Tác nhân | Việc |
|---|---|
| Khách vãng lai | `POST /account/register` (công khai, không đổi) |
| Automation (operator) | `POST /test-support/hold-email` (`checkPermission(principal, "/test-support/", "UPDATE")`, không có dòng `resource` nên chỉ operator qua được, như các API test-support khác) |

Không có quyền hay migration mới.

## 3. Nguyên nhân (đã tái hiện 13/12/2026 trên `nike-mysql`)

`UserService.register` (`@Transactional`) đọc `getUserByEmail` (đọc nhất quán, không khoá) rồi `INSERT user_app`. Khi nhiều transaction chèn cùng email:

1. Transaction đầu (T1) chèn được, giữ khoá X trên bản ghi email ở `user_app_email_uindex`.
2. Các transaction sau (T2, T3…) kiểm trùng khoá unique, phải xin khoá **S** trên bản ghi đó, đứng chờ T1.
3. T1 **commit**: T2, T3 nhận khoá S, thấy trùng → lỗi 1062 → `UserService` đổi thành `EMAIL_EXISTS` (đúng).
4. T1 **rollback** (vì bất kỳ lỗi nào sau khi chèn, ví dụ trước đây là deadlock `refresh_token` của lát `sua-deadlock-dang-ky`): T2, T3 cùng nhận khoá S, cùng xin khoá X để chèn → chờ nhau → InnoDB chọn nạn nhân, lỗi **1213** (`40001`). Nạn nhân không phải lỗi trùng nên lọt qua `isUniqueViolation`, ra `GlobalExceptionHandler` → 503.

Thử bằng 3 phiên `mysql` (phiên 1 `BEGIN; INSERT …; SLEEP(3); ROLLBACK|COMMIT`, phiên 2–4 chèn cùng email khi phiên 1 đang giữ):

| Phiên 1 kết thúc bằng | Phiên 2 | Phiên 3 | Phiên 4 |
|---|---|---|---|
| `ROLLBACK` | ERROR 1213 (40001) Deadlock | ERROR 1213 (40001) Deadlock | chèn được |
| `COMMIT` | ERROR 1062 Duplicate | ERROR 1062 Duplicate | ERROR 1062 Duplicate |

Vì sao thử lại là đủ: nạn nhân bị rollback toàn bộ. Lần chạy lại là transaction mới. Nếu bên thắng đã commit, lần đọc `getUserByEmail` thấy email → `EMAIL_EXISTS`. Nếu bên thắng chưa commit, lần chèn lại chờ khoá S như bước 2 rồi nhận 1062 → `EMAIL_EXISTS`. Các lần chạy lại chỉ cùng chờ một bên thắng đang giữ khoá X nên không deadlock lẫn nhau. Giới hạn 3 lần chạy để không lặp vô hạn nếu có lỗi khác.

Thử lại phải nằm **ngoài** transaction đăng ký: sau deadlock, MySQL đã rollback transaction nên không chạy lại trong cùng `@Transactional` được. `AccountService` (module `business`) không có `@Transactional` và gọi `UserService.register` qua proxy Spring, nên mỗi lần gọi là một transaction mới.

## 4. Cơ sở dữ liệu

Không migration.

## 5. Hợp đồng API (cố định)

### 5.1 `POST /api/account/register` (không đổi request / response)

Thêm quy tắc: request nào cũng chỉ nhận một trong các kết quả đã có (200, hoặc 400 message theo plan `tai-khoan-khach`). Với N request cùng email hợp lệ gửi đồng thời (email chưa có), **đúng 1** request nhận 200; N − 1 request nhận:

```json
{ "path": "/api/account/register", "code": 400, "errorCode": "BAD_REQUEST", "message": "This email is already registered." }
```

(`errorCode` / `code` theo `ErrorCode.EMAIL_EXISTS` hiện có.) Không request nào nhận 503 `SERVICE_BUSY` hay 400 "Invalid data" vì deadlock. Chỉ khi một request bị deadlock **3 lần liên tiếp** thì lỗi cuối mới ra `GlobalExceptionHandler` (503 như PR #28).

Log: mỗi lần thử lại ghi `WARN` (không stack trace), ví dụ `Đăng ký gặp deadlock, thử lại lần 1/2: email=abc@nike.local`.

### 5.2 `POST /api/test-support/hold-email` — profile `local` / `test`, operator (`/test-support/` UPDATE)

Mở transaction, chèn một dòng `user_app` (`name` = `"hold"`, `email` = email đã `trim` + chữ thường), chờ `holdMs` mili giây rồi **rollback**. Không để lại dữ liệu. Response trả sau khi đã rollback.

Request:
```json
{ "email": "qa-hold-1@nike.local", "holdMs": 2000 }
```

Response 200:
```json
{ "path": "/api/test-support/hold-email", "code": 200, "result": { "email": "qa-hold-1@nike.local", "heldMs": 2000, "rolledBack": true } }
```
(theo `ApiResponse.okEntity`, `heldMs` là thời gian giữ thật đo được, ≥ `holdMs`.)

| Tình huống | HTTP | `message` |
|---|---|---|
| `email` thiếu / rỗng (sau `trim`) | 400 | `Email is required` |
| `holdMs` thiếu, < 100 hoặc > 5000 | 400 | `holdMs must be between 100 and 5000` |
| Email đã có tài khoản (đã commit) | 400 | `This email is already registered.` (kiểm bằng `getUserByEmail` trước khi chèn) |
| Không có token | 401 | `Please sign in` |
| `noaccess@nike.local` | 403 | `You don't have permission to perform this action. Path: /test-support/, Action: UPDATE` |

## 6. Giao diện

Không đổi. Trang `/register` vốn đã hiện nguyên văn "This email is already registered.".

## 7. Việc backend

1. `base/src/main/java/vn/aeoc/base/util/DbErrors.java` (mới, `final`, constructor private):
   - `public static SQLException findSqlException(Throwable ex)`: chuyển nguyên thân hàm `GlobalExceptionHandler.findSqlException` sang (chống vòng lặp bằng `IdentityHashMap`);
   - `public static boolean isDeadlock(Throwable ex)`: có `SQLException` và (`getErrorCode() == 1213` hoặc `"40001".equals(getSQLState())`).
2. `GlobalExceptionHandler`: `findSqlException` và `classify` gọi `DbErrors.findSqlException` (giữ hàm package-private `findSqlException` dạng uỷ quyền nếu `GlobalExceptionHandlerTest` đang gọi nó). Không đổi hành vi §5.1 của plan `sua-loi-csdl-tim-kiem`.
3. `business/.../account/service/AccountService.java`:
   - hằng `static final int MAX_REGISTER_ATTEMPTS = 3`;
   - `register`: vòng lặp gọi `userService.register(request)`; bắt `org.jooq.exception.DataAccessException` (và `org.springframework.dao.DataAccessException` nếu Spring dịch lỗi lúc commit) **chỉ khi** `DbErrors.isDeadlock(e)` và còn lượt → log `WARN` §5.1 rồi chạy lại; lỗi khác hoặc hết lượt → ném lại nguyên exception;
   - **không** đặt `@Transactional` ở `AccountService` (giải thích bằng comment tiếng Việt: thử lại phải nằm ngoài transaction đăng ký).
4. `business/.../testsupport/HoldEmailService.java` (mới, `@Profile({"local","test"})`): `hold(String email, Integer holdMs)` theo §5.2. Dùng `TransactionTemplate` (`setRollbackOnly()` sau khi ngủ) hoặc `@Transactional` + ném exception nội bộ để rollback, sao cho câu chèn và lúc ngủ nằm **cùng một transaction / connection** với `DSLContext`. Kiểm tra lại bằng tay: trong lúc giữ, `SELECT … FROM user_app WHERE email = ?` ở phiên khác **không** thấy dòng (chưa commit); sau khi trả về, vẫn không có dòng.
5. `TestSupportController`: `POST /test-support/hold-email` (body `record HoldEmailRequest(String email, Integer holdMs)`), `checkPermission(principal, URI, "UPDATE")` đầu tiên.
6. Unit test, mỗi lớp có javadoc `Plan sua-loi-dang-ky-trung-email §9: TC-xx`:
   - `business/src/test/.../account/service/AccountServiceRegisterRetryTest.java` (TC-05 → TC-07), mock `UserService`, dựng `DataAccessException` bọc `new SQLException("Deadlock found…", "40001", 1213)`;
   - `base/src/test/.../util/DbErrorsTest.java` (TC-08).
7. `cd backend && mvn -q "-Djooq.codegen.skip=true" test` (mọi module) xanh; `sh scripts/ai/backend-restart.sh`; chạy `automation/tests/api/sua-loi-dang-ky-trung-email.api.spec.js`.

Ràng buộc: không sửa migration; không đổi path / field / message của `/account/register`; không đặt retry trong `UserService.register` (đang `@Transactional`).

## 8. Việc frontend

Không có.

## 9. Test case

| ID | Loại | Mô tả | Tiền điều kiện | Bước | Kết quả mong đợi |
|---|---|---|---|---|---|
| TC-01 | api | Bên giữ khoá rollback, 8 request cùng email: không còn deadlock lộ ra (#13) | đăng nhập `admin@nike.local` | 3 vòng, mỗi vòng email mới: gọi `hold-email` `{email, holdMs: 2000}` (không chờ), sau 500 ms gửi đồng thời 8 `POST /account/register` cùng email đó; chờ tất cả | mỗi vòng: `hold-email` 200 `rolledBack` true; đúng 1 × 200 (có `token`, `refreshToken`, `userId`); 7 × 400 "This email is already registered."; không response nào 503 / "Invalid data"; `GET /user/list?keyword=<email>` `total` 1. Trước khi sửa: có ≥ 1 response 503 `SERVICE_BUSY` |
| TC-02 | api | Một request chờ bên giữ khoá rồi đăng ký được | như TC-01 | `hold-email` 1500 ms (không chờ), sau 300 ms gửi 1 `register` cùng email | `register` 200, thời gian phản hồi ≥ 1000 ms (đã phải chờ khoá); tài khoản đăng nhập được bằng mật khẩu vừa đặt |
| TC-03 | api | `hold-email` không để lại dữ liệu | như TC-01 | `hold-email` `{email mới, holdMs: 200}`; rồi `POST /account/public/check-email` `{email}` | 200 `heldMs` ≥ 200; check-email `exists` false |
| TC-04 | api | Đầu vào sai và phân quyền của `hold-email` | — | `{email:"", holdMs:500}`; `{email:"a@b.c"}`; `{email:"a@b.c", holdMs:50}`; `{…, holdMs:6000}`; email `admin@nike.local`; không token; token `noaccess@nike.local` | 400 "Email is required"; 400 / 400 / 400 "holdMs must be between 100 and 5000"; 400 "This email is already registered."; 401 "Please sign in"; 403 "You don't have permission to perform this action. Path: /test-support/, Action: UPDATE" |
| TC-05 | unit | Deadlock một lần → chạy lại và thành công | — | `AccountServiceRegisterRetryTest`: `userService.register` ném deadlock (1213) lần 1, trả `TokenResponse` lần 2 | trả đúng `TokenResponse` lần 2; `register` được gọi 2 lần |
| TC-06 | unit | Deadlock 3 lần liên tiếp → ném lỗi cuối | — | ném deadlock 3 lần (lần 3 là exception khác đối tượng) | ném đúng exception lần 3; `register` gọi đúng 3 lần |
| TC-07 | unit | Không thử lại với lỗi khác | — | lần lượt: `AppException(EMAIL_EXISTS)`; `DataAccessException` bọc (`HY000`, 1205); bọc (`23000`, 1062); `IllegalStateException` | mỗi ca: ném nguyên exception, `register` gọi đúng 1 lần |
| TC-08 | unit | `DbErrors` | — | `DbErrorsTest`: (`40001`, 1213), (`40001`, 0), (`HY000`, 1213), `SQLException` ở cause cấp 2, (`HY000`, 1205), (`23000`, 1062), không có `SQLException`, `null`, chuỗi cause vòng lặp | `isDeadlock`: true / true / true / true / false / false / false / false / false (không treo); `findSqlException` trả đúng đối tượng ở cause cấp 2 |
| TC-09 | chạy | Hồi quy | TC-01 → TC-08 xong | `mvn test` mọi module; `pnpm test:api`; `pnpm test:smoke`; `pnpm lint` | 0 lỗi; `sua-deadlock-dang-ky` TC-03 (8 request cùng email, không giữ khoá) vẫn xanh; `GlobalExceptionHandlerTest` vẫn 6/6 |

Loại: `unit` = JUnit (agy viết) · `api` = `automation/tests/api/sua-loi-dang-ky-trung-email.api.spec.js` (Claude viết trước khi code, pha thường, không `@stock`) · `chạy` = Claude chạy khi nghiệm thu.

## 10. Tiêu chí hoàn thành

- [x] Mọi TC ở §9 pass
- [x] `mvn test` mọi module, `pnpm test:api`, `pnpm test:smoke`, `pnpm lint` xanh
- [x] Issue #13 đóng bằng PR; `docs/kiem-thu/bao-cao-loi.md` BUG-05 → "Đã sửa"
- [x] Có `docs/chuc-nang/sua-loi-dang-ky-trung-email.md`

## 11. Rủi ro / câu hỏi mở

1. **Thử lại 2 lần là đủ?** Theo §3, các lần chạy lại chỉ chờ một bên thắng nên không deadlock lẫn nhau; giới hạn 3 lần chạy để chặn vòng lặp. Nếu TC-01 còn 503 thì tăng giới hạn trước khi đổi cách làm.
2. **`hold-email` giữ một connection 2 giây**: pool Hikari 30 connection, TC-01 dùng tối đa 9 → không cạn pool khi chạy song song với spec khác.
3. **Phân công**: người dùng bảo "làm việc tiếp theo đi, giao cho orca làm" (13/12/2026) → coi là duyệt; Claude viết spec nghiệm thu + file task; agy `gemini-4-neon-high` qua Orca làm §7; Claude review, nghiệm thu, viết tài liệu. Làm **trước** lát `du-lieu-demo` (cùng sửa `TestSupportController`, cùng restart backend nên không chạy song song).

## 12. Nhật ký thực hiện (do /cook và /doc-chuc-nang ghi — nối các phiên A/B/C)

| Thời điểm | Sự kiện |
|---|---|
| 2026-12-13 | Lập plan. Người dùng bảo "đã merge rồi làm việc tiếp theo đi, giao cho orca làm" → coi là duyệt, `status: approved`. Đã tái hiện cơ chế bằng 3 phiên `mysql` trên `nike-mysql` (§3) |
| 2026-12-13 | Phiên A (agy qua Orca). Preflight: MySQL / MinIO chạy, backend :9500 sẵn sàng. Claude viết spec `tests/api/sua-loi-dang-ky-trung-email.api.spec.js` (TC-01 → TC-04) + `TestSupportApi.holdEmail`; chạy trước khi code: 4 đỏ đúng lý do (`hold-email` 404). File bẩn có sẵn (không thuộc lát): `automation/pages/AdminProductFormPage.js`, ảnh visual `cart.png` / `cart-empty.png`, jOOQ generated ở `backend/entity`. Task: `plan/tasks/sua-loi-dang-ky-trung-email-be.md` |
| 2026-12-13 | agy `worker_done` (run `run_2597cacaf6f3`, dispatch `ctx_7f8ab40bcca7`). Claude review diff: đúng §5, §7 (retry ngoài `@Transactional`, chỉ 1213 / `40001`, `hold-email` dùng `TransactionTemplate` + `setRollbackOnly`). Claude tự chạy: JUnit 143/143 (mới: `DbErrorsTest` 4, `AccountServiceRegisterRetryTest` 6); spec 4/4; spec liên quan 28/28; log có `WARN … thử lại lần 1/2`. `test:api`: pha thường 194 + 1 đỏ `tai-lieu-kiem-thu` TC-04 — lỗi của test: fixture `plan/C.md` thành CRLF sau `git pull` (`core.autocrlf=true`), regex `\n` không khớp → sửa `\r?\n`, chạy lại 8/8; pha stock 84; pha reset 14 pass + 7 đỏ là spec `du-lieu-demo` (lát sau, chưa code). `test:smoke` 110 + 50 + 1, `lint` 0 error. Vòng sửa: backend 0, automation 1 (regex CRLF). **phiên A xong** · **phiên B xong** (không có frontend) |
| 2026-12-13 | Phiên C: `docs/chuc-nang/sua-loi-dang-ky-trung-email.md`, BUG-05 → "Đã sửa", sinh lại test case + ma trận, `status: done`, commit + push + PR vào `main` |
