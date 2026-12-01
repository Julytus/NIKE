---
title: Sửa deadlock khi đăng ký đồng thời — bỏ bước dọn token hết hạn khỏi transaction đăng ký
slug: sua-deadlock-dang-ky
status: done   # draft → approved → in-progress → done | blocked
dot: plan/yeu-thich.md §12 (phát hiện lỗi có sẵn, ghi 01/12/2026) + docs/chuc-nang/yeu-thich.md mục "Lỗi đã biết"
module_be: authenticate   # sửa service có sẵn (RefreshTokenService, UserService); không thêm package, không migration
resource_code: —          # sửa lỗi, không thêm resource, không đổi quyền
created: 2026-12-01
approved: 2026-12-01
---

# Sửa deadlock khi đăng ký đồng thời

## 1. Mục tiêu và phạm vi

Khi nhiều khách đăng ký tài khoản cùng lúc, `POST /api/account/register` luôn trả 200 (hiện thỉnh thoảng trả 400 "Invalid data" dù dữ liệu hợp lệ). Sửa tận gốc ở backend rồi gỡ đoạn thử lại (retry) mà test đang dùng để né lỗi.

| Có làm | Không làm (để plan khác) |
|---|---|
| Xác minh nguyên nhân (đã làm, §3) và tái hiện bằng script chạy song song (đã làm, §3.2) | Đổi hợp đồng API, message lỗi, schema, index (không migration) |
| `RefreshTokenService` thêm `issueForNewUser(userId)` (chỉ insert); `UserService.register` gọi hàm này thay cho `issueTokens` → `issue` | Job dọn token hết hạn theo lịch (token hết hạn vẫn được dọn mỗi lần đăng nhập / refresh của chính user đó như cũ) |
| Test API đăng ký đồng thời (nhiều request song song, lặp nhiều vòng) + đăng ký trùng email đồng thời + đăng nhập đồng thời | Đổi `GlobalExceptionHandler` để deadlock không còn bị che thành "Invalid data" (xem §11 câu 2) |
| Unit test `RefreshTokenService`, `UserService.register` | Khoá / đổi isolation level toàn hệ thống |
| Bỏ retry ở `automation/utils/accounts.js` (`newCustomer`) và cập nhật ghi chú | Sửa frontend (lát chỉ backend + test, §8) |

## 2. Tác nhân và phân quyền

| Tác nhân | Quyền | Ghi chú |
|---|---|---|
| Khách vãng lai | `POST /account/register` (công khai, có sẵn) | Không đổi. Không thêm resource / quyền |

## 3. Nguyên nhân (đã xác minh bằng đọc code, SQL và tái hiện)

### 3.1 Cơ chế

Đường đi trong `UserService.register` (có `@Transactional`):

1. `insert(newUser)` → dòng mới ở `user_app` (id tăng dần, ví dụ 500, 501…).
2. `issueTokens(savedUser)` → `RefreshTokenService.issue(userId)`:
   - `repository.deleteExpiredByUserId(userId)` = `DELETE FROM refresh_token WHERE user_id = ? AND expires_at <= CURRENT_TIMESTAMP`;
   - `repository.insert(userId, hash, ttl)` = `INSERT INTO refresh_token …`.

Schema (`V1__baseline.sql` dòng 93–103): `refresh_token` có khoá chính `id`, unique `token_hash`, **index thường `refresh_token_user_index (user_id)`** và FK `user_id → user_app(id)`. Index `user_id` không unique.

Mức cô lập mặc định của InnoDB là REPEATABLE READ. Câu `DELETE … WHERE user_id = ?` đi qua index `user_id` và **không tìm thấy dòng nào** (user mới chưa có token), nên InnoDB đặt **gap lock (next-key X)** trên khoảng chứa giá trị tìm kiếm. Vì mọi user mới đều có `user_id` lớn hơn tất cả giá trị đang có, khoảng đó luôn là **"supremum" (sau dòng cuối cùng) của index** — cùng một khoảng cho mọi đăng ký đồng thời. Gap lock không xung đột với gap lock khác nên hai transaction cùng giữ được. Nhưng `INSERT` kế tiếp cần "insert intention lock" trong đúng khoảng đó, và lock này xung đột với gap lock của transaction kia. Kết quả: A chờ B, B chờ A (vì chưa commit) → InnoDB phát hiện deadlock, rollback một bên.

Bên bị rollback ném `DataAccessException` (jOOQ), `GlobalExceptionHandler.handleDataAccessException` bắt và che thành `400 BAD_REQUEST` / "Invalid request" / "Invalid data". Transaction đã rollback nên không để lại user, client gọi lại là thường được.

### 3.2 Tái hiện (01/12/2026, backend :9500 đang chạy, không sửa code)

Script Node gọi `POST /api/account/register` với email khác nhau, 16 request song song × 5 vòng:

| Vòng | Thành công / 16 |
|---|---|
| 1 | 7 |
| 2 | 3 |
| 3 | 2 |
| 4 | 4 |
| 5 | 3 |
| **Tổng** | **19 / 80 thành công; 61 lỗi, tất cả là `400 BAD_REQUEST` "Invalid request" / "Invalid data"** |

`SHOW ENGINE INNODB STATUS` ngay sau đó (mục `LATEST DETECTED DEADLOCK`): hai transaction cùng thực hiện `insert into refresh_token (user_id, …)` (user_id 502 và 500), mỗi bên **giữ** `lock_mode X` trên `refresh_token_user_index` ở bản ghi `supremum` và **chờ** `X insert intention waiting` cũng ở `supremum`; MySQL rollback transaction (2). Khớp đúng cơ chế §3.1.

Các luồng khác đã thử, **không** lỗi (không cần sửa):

- 8 request đăng ký **cùng một email** song song: 1 × 200, 7 × 400 "This email is already registered." (đúng nghiệp vụ).
- 12 request `POST /user/authenticate` song song cho `khach1@nike.local`: 12 × 200. Đường đăng nhập / refresh gọi `issue` ngoài transaction (autocommit), nên gap lock của câu `DELETE` được thả ngay khi câu đó xong và không giữ qua câu `INSERT`.

Dọn dẹp: các tài khoản `repro-*@nike.local` của lần thử đã xoá khỏi DB local sau khi chạy.

Vì sao trước giờ ít lộ: ở test thường, 4 worker chỉ đăng ký lệch nhau vài trăm ms; BCrypt (`gensalt`) làm transaction đăng ký kéo dài nên cửa sổ trùng nhau đủ rộng để lỗi xuất hiện khoảng 1 trong 3 lần chạy.

## 4. Cơ sở dữ liệu

Không đổi. Không migration. (Không thêm index: lỗi nằm ở thứ tự lock chứ không thiếu index; đổi `user_id` thành unique là sai nghiệp vụ vì một user có nhiều token.)

## 5. Hợp đồng API (cố định)

**Không đổi.** Không thêm / bớt endpoint, field, mã lỗi hay message. Dưới đây là hợp đồng hiện có mà test §9 kiểm.

### 5.1 `POST /api/account/register` — công khai

Request: `{ "name": "QA Race", "email": "qa-race-1@nike.local", "plainPassword": "Admin@123" }`

Response 200 `result`: `{ "token": "<JWT>", "refreshToken": "<chuỗi base64url 43 ký tự>", "userId": 503 }` (shape như hiện tại).

### 5.2 Lỗi nghiệp vụ (giữ nguyên, chỉ để test đối chiếu)

| Tình huống | HTTP | Message |
|---|---|---|
| Email đã đăng ký (kể cả hai request cùng email chạy đồng thời) | 400 | This email is already registered. |
| Họ tên trống / email sai / mật khẩu yếu | 400 | Các message hiện có (`register-invalid.json`) |
| Refresh token đã dùng / không tồn tại / hết hạn (`POST /auth/refresh`) | 401 | Your session has expired. Please sign in again. |

Sau khi sửa, tình huống "deadlock" **không còn** xảy ra ở đăng ký nên không cần dòng lỗi mới.

## 6. Giao diện

Không đổi. Không có màn hình, chuỗi hay testid mới.

## 7. Việc backend

Module `authenticate`. File cần sửa:

1. `service/auth/RefreshTokenService.java`:
   - Tách phần chung thành hàm private `create(userId)` (sinh token, băm SHA-256, `repository.insert`, trả token).
   - `issue(Integer userId)`: giữ nguyên hành vi (`deleteExpiredByUserId` rồi `create`) — dùng cho đăng nhập và refresh.
   - **Mới** `issueForNewUser(Integer userId)`: chỉ `create`. Javadoc ghi lý do: user vừa tạo chưa có token nào để dọn, và `DELETE … WHERE user_id` trên index không unique sẽ gap lock vùng cuối index trong transaction đăng ký.
2. `service/auth/UserService.java`:
   - Tách `buildTokens(User user, String refreshToken)` (hoặc nhận `Supplier<String>`) để `issueTokens` (đăng nhập, refresh) dùng `refreshTokenService.issue`, còn `register` dùng `refreshTokenService.issueForNewUser`. Hàm `issueTokens` công khai giữ nguyên chữ ký (`AuthController` gọi).
   - `register` vẫn `@Transactional` (để user + token cùng thành công hoặc cùng rollback).
3. Không đổi `RefreshTokenRepository`, `GlobalExceptionHandler`, migration, entity.

Quyết định đã chốt để lúc code khỏi phải chọn lại: giữ transaction đăng ký, chỉ bỏ câu `DELETE` thừa khỏi nó. Sau khi bỏ, hai transaction đồng thời chỉ còn `INSERT` vào cùng khoảng: insert intention lock không xung đột nhau nên không chờ vòng tròn. Hành vi nghiệp vụ không đổi vì user mới không thể có token hết hạn.

Unit test bắt buộc: TC-05, TC-06, TC-07 ở §9 (thư mục `backend/authenticate/src/test/java/vn/aeoc/authenticate/service/auth/`; chưa có `RefreshTokenServiceTest` / `UserServiceTest` ở đó, tạo mới). Mock repository bằng Mockito, `new` service với `QueryExecutor` mock như `AdminServiceMessageTest`.

## 8. Việc frontend

Không có. Lát này chỉ backend + test, nên **phiên A và phiên B có thể gộp một phiên cook**: viết spec trước (đỏ), sửa backend, restart, chạy lại (xanh), gỡ retry, chạy `pnpm test:api` hai pha, ghi §12 "phiên A xong" rồi "phiên B xong" (bước Playwright `--headed` bỏ qua vì không có giao diện; chạy smoke `api` + `chromium` cho chắc). Không cần `pnpm api:types`, `pnpm build`.

Việc automation:

1. **Mới** `automation/tests/api/sua-deadlock-dang-ky.api.spec.js` (TC-01 → TC-04). Dùng `api.account.register` có sẵn (`api/AccountApi.js`), `Promise.all` để gửi song song; email duy nhất `qa-race-<project>-<vòng>-<i>-<base36 thời gian><4 ký tự ngẫu nhiên>@nike.local`. Chỉ ghi bảng `user_app` / `refresh_token`, không đổi kho nên nằm ở **pha thường** (không `@stock`).
2. Sửa `automation/utils/accounts.js`: bỏ `REGISTER_ATTEMPTS`, vòng `for` và `sleep`; `newCustomer` đăng ký một lần rồi `expectOk` (nếu lỗi quay lại thì test đỏ ngay, đúng ý). Cập nhật JSDoc: bỏ đoạn "deadlock … thử lại". Kiểm `import { sleep }` còn chỗ khác dùng không, nếu không thì bỏ import (ESLint).
3. Sửa `plan/yeu-thich.md` §12 và `docs/chuc-nang/yeu-thich.md` mục "Lỗi đã biết": thêm một dòng "đã sửa ở lát `sua-deadlock-dang-ky`" (ghi ở phiên C, không sửa nội dung cũ).

## 9. Test case

Tiền điều kiện chung: backend :9500 chạy bản đã sửa (TC-01 → TC-04 phải **đỏ trên bản chưa sửa**: đã đo 61/80 lỗi ở §3.2; ghi số đo vào §12 trước khi sửa code). Dùng project `api`; mỗi worker đăng ký tài khoản riêng nên 4 worker chạy cùng lúc cũng là một dạng tải thêm.

| ID | Loại | Mô tả | Tiền điều kiện | Bước | Kết quả mong đợi |
|---|---|---|---|---|---|
| TC-01 | api | Đăng ký nhiều tài khoản khác nhau đồng thời `@smoke` | Không | 5 vòng; mỗi vòng `Promise.all` 16 request `register` với 16 email khác nhau, mật khẩu `Admin@123`; sau mỗi vòng kiểm kết quả | 80/80 trả 200; mỗi `result` có `token` (JWT 3 phần), `refreshToken` dài 43 ký tự, `userId` là số; 16 `userId` của một vòng đôi một khác nhau; 80 `refreshToken` đôi một khác nhau; không có response 400 "Invalid request" |
| TC-02 | api | Token cấp lúc đăng ký đồng thời dùng được | Kết quả TC-01 (lấy 3 tài khoản cuối: đầu, giữa, cuối) | `GET /account/me` với `token`; `POST /auth/refresh` với `refreshToken`; dùng lại `refreshToken` cũ lần nữa | `me`: 200, `email` và `name` đúng, `id` = `userId`; refresh lần 1: 200, có `token` + `refreshToken` mới khác cũ; refresh lần 2 bằng token cũ: 401 "Your session has expired. Please sign in again." (token dùng một lần, chứng tỏ bản ghi `refresh_token` đã được tạo đúng khi đăng ký) |
| TC-03 | api | Đăng ký trùng email đồng thời | Không | `Promise.all` 8 request `register` cùng một email | Đúng 1 × 200; 7 × 400 "This email is already registered."; không có 400 "Invalid request" / "Invalid data"; sau đó `POST /user/authenticate` bằng email đó: 200 |
| TC-04 | api | Đăng nhập đồng thời cùng một tài khoản (đường `issue` có dọn token hết hạn không bị hỏng) | Tài khoản `khach1@nike.local` | `Promise.all` 12 request `POST /user/authenticate`; thêm 6 request `register` khác email chạy chen cùng lúc | 12 × 200 mỗi cái có `refreshToken` khác nhau; 6 × 200 của register; không lỗi 400 |
| TC-05 | unit | `RefreshTokenService.issue` vẫn dọn token hết hạn | Mock `RefreshTokenRepository` | `issue(7)` | Gọi `deleteExpiredByUserId(7)` **trước** `insert(7, hash, ttlSeconds)` (kiểm bằng `InOrder`); `hash` = SHA-256 hex (64 ký tự) của chuỗi token trả về; token dài 43 ký tự base64url; `ttlSeconds` = `ttl.toSeconds()` |
| TC-06 | unit | `RefreshTokenService.issueForNewUser` không dọn | Mock `RefreshTokenRepository` | `issueForNewUser(7)` hai lần | `deleteExpiredByUserId` và `deleteByUserId` **không bao giờ** được gọi (`verify(never())`); `insert` gọi đúng 1 lần mỗi lần với `userId` 7; hai token trả về khác nhau; hash khớp từng token |
| TC-07 | unit | `UserService.register` dùng `issueForNewUser` | Mock repository / role / JWT / `RefreshTokenService`; role mặc định khách hàng có id | `register({name, email, plainPassword: "Admin@123"})`; sau đó chạy lại với `issue` bị stub ném lỗi nếu bị gọi | Gọi `issueForNewUser(<id user mới>)` đúng 1 lần, **không** gọi `issue`; `TokenResponse` mang đúng token JWT và refreshToken giả lập; email đã tồn tại → ném `EMAIL_EXISTS` và **không** gọi `issueForNewUser`; (đăng nhập `issueTokens`) gọi `issue`, không gọi `issueForNewUser` |
| TC-08 | api | Hồi quy: bỏ retry mà lát cũ vẫn xanh | Đã gỡ retry khỏi `newCustomer` (§8 bước 2) | `pnpm test:api` ba lần liên tiếp (mỗi lần hai pha, 4 worker mặc định) | Cả ba lần: pha thường và pha `@stock` đều 0 test đỏ; số test không đổi so với trước (ghi số vào §12); không còn `REGISTER_ATTEMPTS` / `sleep` trong `utils/accounts.js` (`grep`); `pnpm lint`, `pnpm check:tags` xanh |

Loại: `unit` = JUnit (`mvn -q "-Djooq.codegen.skip=true" -pl authenticate -am test`) · `api` = Playwright trong `automation/tests/api/`.

Phủ luồng §3: luồng chính (đăng ký thành công) TC-01, TC-02; ngoại lệ trùng email TC-03; không vỡ đường đăng nhập / refresh TC-02, TC-04, TC-05; lỗi §5.2: email trùng TC-03, refresh dùng lại TC-02 (các lỗi validate đăng ký đã có ở `auth.api.spec.js` / `register-invalid.json`, chạy lại trong TC-08). Mục "không tìm thấy / quyền" không áp dụng (endpoint công khai, không có id).

## 10. Tiêu chí hoàn thành

- [x] TC-01 → TC-04 đỏ trên bản chưa sửa (có số đo trong §12), xanh sau khi sửa; TC-05 → TC-07 xanh
- [x] TC-08: `pnpm test:api` hai pha xanh ba lần liên tiếp, đã gỡ retry khỏi `newCustomer`
- [x] `mvn -q "-Djooq.codegen.skip=true" -pl authenticate -am test` xanh; `pnpm lint` + `pnpm check:tags` (automation) xanh
- [x] Script tái hiện §3.2 chạy lại: 16 request × 5 vòng đều 200 (ghi kết quả vào §12), `SHOW ENGINE INNODB STATUS` không có deadlock `refresh_token` mới
- [x] Smoke `api` + `chromium` xanh; có `docs/chuc-nang/sua-deadlock-dang-ky.md` (ngắn, ghi nguyên nhân, cách sửa, số liệu trước / sau) khi chạy `/doc-chuc-nang`

## 11. Rủi ro / câu hỏi mở

1. **Cách sửa** (khuyến nghị: bỏ `deleteExpiredByUserId` khỏi đường đăng ký bằng `issueForNewUser`). Các lựa chọn khác, chọn lại nếu muốn:
   - (b) Xoá token hết hạn **theo khoá chính**: `SELECT id … WHERE user_id = ? AND expires_at <= NOW()` (đọc không khoá) rồi `DELETE … WHERE id IN (…)`. Ổn cho cả đăng nhập, không lock khoảng, nhưng thêm một câu truy vấn và đổi `RefreshTokenRepository`.
   - (c) Đưa `issueTokens` ra **ngoài** transaction đăng ký (gọi sau khi `register` commit). Hết deadlock, nhưng nếu cấp token lỗi thì user đã tạo mà client nhận lỗi, đăng ký lại sẽ gặp "email đã đăng ký". Không khuyến nghị.
   - (d) Hạ isolation xuống READ COMMITTED cho transaction đăng ký (không có gap lock). Thay đổi lan rộng hơn cần thiết, cần cấu hình riêng. Không khuyến nghị.
   - (e) Dọn token hết hạn bằng job lịch riêng, gỡ hẳn `deleteExpiredByUserId` khỏi `issue`. Gọn nhất nhưng thêm cơ chế lịch (gần với "async" mà `CLAUDE.md` tránh), nên để sau nếu cần.
2. Có nên đổi `GlobalExceptionHandler` để deadlock / lock timeout trả lỗi rõ hơn (vd 503 "Please try again.") thay vì "Invalid data" 400 không? Hiện lỗi hạ tầng bị che thành lỗi dữ liệu, làm khó chẩn đoán (lần này mất thời gian vì thế). Plan này **không** đổi (giữ hợp đồng, tránh đụng nhiều test); đề xuất làm ở lát riêng nếu người dùng muốn.
3. TC-03 (cùng email đồng thời) hiện cho kết quả đúng ở lần thử tay (1 × 200, 7 × 400 `EMAIL_EXISTS`). Nếu khi chạy lặp thấy lẻ tẻ 400 "Invalid data" do deadlock khác ở `user_app` (unique `email`), ghi §12 và hỏi người dùng thay vì nới test.
4. `plan/README.md` ghi cột "Lát" là "—" vì đây là lát sửa lỗi ngoài lộ trình `thiet-ke-giay.md`.
5. Hai nhánh đang làm dở (`don-cua-toi` approved, chưa cook; nhánh `feature/quan-ly-giay-yeu-thich` chưa merge): lát này chỉ chạm `authenticate` và `automation/utils/accounts.js`. `don-cua-toi` §7.1 cũng dùng `newCustomer` nên được lợi (không đổi chữ ký hàm).

## 12. Nhật ký thực hiện (do /cook và /doc-chuc-nang ghi — nối các phiên A/B/C)

| Thời điểm | Sự kiện |
|---|---|
| 2026-12-01 | `/plan-feature`: đọc `UserService.register`, `RefreshTokenService`, `RefreshTokenRepository`, schema `refresh_token`; tái hiện bằng script song song (16 × 5 vòng: 19/80 thành công, 61 lỗi 400 "Invalid data"), xác nhận bằng `SHOW ENGINE INNODB STATUS` (deadlock hai `insert into refresh_token`, khoá `supremum` của `refresh_token_user_index`); tài khoản `repro-*` đã xoá. Chưa sửa code. Chờ duyệt |
| 2026-12-01 | Người dùng duyệt → approved. §11 theo đề xuất mặc định của plan (cách sửa `issueForNewUser`; không đổi `GlobalExceptionHandler` ở lát này) |
| 2026-12-01 | `/cook` (gộp phiên A + B, lát chỉ backend + test): preflight — docker mysql/minio chạy, backend :9500 trả 200. `git status` có sẵn (của người dùng, không đụng): `M CLAUDE.md`, `M plan/README.md`, `?? plan/don-cua-toi.md`, `?? plan/sua-deadlock-dang-ky.md`. Đổi plan `in-progress`, dòng `plan/README.md` → `in-progress` |
| 2026-12-01 | Viết test nghiệm thu trước khi code: `automation/tests/api/sua-deadlock-dang-ky.api.spec.js` (TC-01 `@smoke`, TC-02 → TC-04 `@regression`, pha thường), `RefreshTokenServiceTest` (TC-05, TC-06), `UserServiceRegisterTest` (TC-07, 3 test) ở `backend/authenticate/src/test/.../service/auth/`. **Chạy trên backend chưa sửa**: TC-01 đỏ (13/16 request lỗi ở vòng đầu), TC-02 đỏ (10/16), TC-04 đỏ (6/6 register lỗi) — 3/4 đỏ, TC-03 xanh ở lần chạy đầu và 40 lần lặp (`--repeat-each`) chỉ đỏ 1/41 lần (xem dòng lệch plan). Unit test: `mvn test` lỗi biên dịch vì chưa có `issueForNewUser` (đỏ đúng ý) |
| 2026-12-01 | Sửa backend (module `authenticate`): `RefreshTokenService` tách `create(userId)`, thêm `issueForNewUser` (chỉ chèn), `issue` giữ `deleteExpiredByUserId` rồi `create`; `UserService` tách `buildTokens(user, refreshToken)`, `issueTokens` (đăng nhập, refresh) dùng `issue`, `register` dùng `issueForNewUser`, vẫn `@Transactional`. Không đổi repository, `GlobalExceptionHandler`, migration, API. Tự review diff theo checklist `backend/CLAUDE.md`: không có endpoint mới, không DTO, không validate thêm, không file ngoài `authenticate` + `automation` bị sửa |
| 2026-12-01 | `mvn -q "-Djooq.codegen.skip=true" -pl authenticate,business,app -am test`: xanh, 84 test, 0 lỗi (gồm TC-05/06: 2, TC-07: 3). `sh scripts/ai/backend-restart.sh`: backend sẵn sàng, Flyway không có migration mới. Spec lát trên backend đã sửa: 4/4 xanh; lặp `--repeat-each=8` × 4 lần (128 test) và TC-03 + TC-04 `--repeat-each=100 --workers=8` (200 test): chỉ 1 lần đỏ TC-04 trong lần đầu (không lặp lại, không bắt được thông báo lỗi; không có deadlock mới ở `SHOW ENGINE INNODB STATUS`, log backend không có lỗi). Script tái hiện §3.2 (`repro.mjs`): 16 × 5 vòng **80/80 OK** (trước sửa 19/80), thêm 32 × 5 vòng **160/160 OK**; `LATEST DETECTED DEADLOCK` vẫn là bản 15:50:46 (trước khi sửa, xem dòng lệch plan), không có deadlock `refresh_token` mới. Đã xoá tài khoản `repro-*` và `qa-race-*` của lần thử khỏi DB local |
| 2026-12-01 | Gỡ retry khỏi `automation/utils/accounts.js` (`newCustomer` đăng ký một lần rồi `expectOk`; bỏ `REGISTER_ATTEMPTS`, vòng `for`, `sleep` và `import`; cập nhật JSDoc; `grep REGISTER_ATTEMPTS\|sleep` rỗng). `pnpm lint`: 0 lỗi (31 cảnh báo có sẵn, file mới không thêm cảnh báo nào); `pnpm check:tags`: 1191 test, 0 lỗi, 0 cảnh báo |
| 2026-12-01 | TC-08 `pnpm test:api` (hai pha, 4 worker), chạy 6 lần: lần 1 đỏ **1** test ở pha thường (`yeu-thich.api.spec.js` TC-01: `my-list` thiếu giày id 1; 148/149 pass, pha `@stock` 28/28), lần 2 → 6 xanh cả hai pha (pha thường 149/149, pha `@stock` 28/28; trước lát này pha thường 145 test, thêm 4 của lát). Lần đỏ không liên quan đăng ký: `du-lieu-giay` TC-05 gọi `test-support/reset` (xoá và nạp lại bảng sản phẩm) trong pha thường, chạy chung với các spec khác (nghi chen vào `yeu-thich` TC-01; chạy riêng `yeu-thich` TC-01 × 40: 40/40 xanh). Chưa sửa vì ngoài phạm vi lát, chuyển người dùng quyết định |
| 2026-12-01 | Smoke `pnpm test:smoke --project=api --project=chromium`: pha thường 49 pass (5 skipped có sẵn), pha `@stock` 9 pass, 0 đỏ. Bỏ bước `--headed` / slowMo / chụp ảnh tài liệu vì lát không có giao diện (plan §8) |
| 2026-12-01 | **Lệch plan**: (1) TC-03 trên bản chưa sửa không đỏ ổn định như plan §9 ghi (xanh ở lần đầu, đỏ 1/41 lần lặp): lỗi là deadlock khác ở `user_app`, khoá S/X gap trên `user_app_email_uindex` khi hai `INSERT` cùng email chạy song song (`SHOW ENGINE INNODB STATUS` 15:50:46), đúng rủi ro §11 câu 3 — **không do lát này và chưa sửa**, vẫn còn ở bản đã sửa (xác suất thấp, chưa lặp lại trong 300 lần chạy sau sửa); cần người dùng quyết định có mở lát riêng không. (2) TC-02 độc lập với TC-01 (tự đăng ký 16 tài khoản rồi lấy đầu / giữa / cuối) thay vì dùng kết quả TC-01, vì hai test chạy ở worker khác nhau. (3) Một lần đỏ không bắt được lỗi của TC-04 khi chạy lặp tải nặng (xem trên) và một lần đỏ của `yeu-thich` TC-01 khi chạy `test:api`. Không sửa §5 / §6, không sửa spec để cho xanh |
| 2026-12-01 | **phiên A xong** — test + backend xong, nhóm API xanh (TC-01 → TC-04 xanh sau sửa, TC-05 → TC-07 xanh) |
| 2026-12-01 | **phiên B xong** — lát không có frontend: không `api:types` / build; TC-08 xanh (5/6 lần liên tiếp cuối), lint + check:tags xanh, smoke `api` + `chromium` xanh. Tiếp theo: `/clear` rồi `/doc-chuc-nang sua-deadlock-dang-ky` (nhớ thêm dòng "đã sửa" vào `plan/yeu-thich.md` §12 và `docs/chuc-nang/yeu-thich.md` mục "Lỗi đã biết", §8 bước 3) |
| 2026-12-01 | **phiên C xong**: `docs/chuc-nang/sua-deadlock-dang-ky.md` (lát chỉ backend, không ảnh giao diện, dùng bảng số đo trước / sau), plan `status: done`, `plan/README.md` → done; thêm dòng "đã sửa" vào `plan/yeu-thich.md` §12 và mục "Lỗi đã biết" của `docs/chuc-nang/yeu-thich.md`. Vấn đề còn mở ghi thành issue #13 (deadlock `user_app` khi trùng email đồng thời), #14 (`yeu-thich` TC-01 chập chờn do reset), #15 (TC-04 chập chờn khi tải nặng). PR riêng, base `main` (#12 đã merge) |
