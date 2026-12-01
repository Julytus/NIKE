# Sửa deadlock khi đăng ký đồng thời: bỏ bước dọn token hết hạn khỏi transaction đăng ký

> Lát sửa lỗi (ngoài lộ trình `thiet-ke-giay.md`) · plan: [plan/sua-deadlock-dang-ky.md](../../plan/sua-deadlock-dang-ky.md) · module: `authenticate` (backend); `automation/` · không migration, không đổi API, không có giao diện

## 1. Mục tiêu

Lát `yeu-thich` phát hiện một lỗi có sẵn: khi nhiều khách đăng ký cùng lúc, `POST /api/account/register` thỉnh thoảng trả `400 "Invalid data"` dù dữ liệu hợp lệ (khoảng 1 trong 3 lần chạy 4 worker). Test phải né bằng cách thử lại tối đa 4 lần ở `newCustomer`. Lát này sửa tận gốc ở backend rồi gỡ đoạn thử lại đó.

| Có làm | Không làm |
|---|---|
| Xác minh nguyên nhân bằng SQL và tái hiện bằng script chạy song song | Đổi hợp đồng API, message lỗi, schema, index (không migration) |
| `RefreshTokenService.issueForNewUser(userId)` (chỉ chèn); `UserService.register` dùng hàm này thay cho `issueTokens` | Job dọn token hết hạn theo lịch (token hết hạn vẫn được dọn mỗi lần đăng nhập / refresh của chính user đó) |
| Test API đăng ký / đăng nhập đồng thời; unit test hai service | Đổi `GlobalExceptionHandler` để lỗi deadlock không còn bị che thành "Invalid data" |
| Gỡ retry ở `automation/utils/accounts.js` | Sửa frontend |

Lát chỉ có backend và test nên **không có ảnh giao diện**; bằng chứng là bảng số đo trước / sau ở mục 5.

## 2. Tác nhân và phân quyền

Không đổi. Endpoint đăng ký là công khai có sẵn; không thêm resource hay quyền.

## 3. Nguyên nhân

### 3.1 Cơ chế

Trong `UserService.register` (có `@Transactional`):

1. `insert(newUser)` tạo dòng ở `user_app` (id tăng dần).
2. `issueTokens` → `RefreshTokenService.issue(userId)`:
   - `DELETE FROM refresh_token WHERE user_id = ? AND expires_at <= CURRENT_TIMESTAMP` (dọn token hết hạn);
   - `INSERT INTO refresh_token …`.

Bảng `refresh_token` có index thường `refresh_token_user_index (user_id)` (không unique vì một user có nhiều token). Ở mức cô lập mặc định REPEATABLE READ, câu `DELETE … WHERE user_id = ?` không tìm thấy dòng nào (user mới chưa có token) nên InnoDB đặt **gap lock** trên khoảng chứa giá trị tìm. Mọi user mới đều có `user_id` lớn hơn tất cả giá trị hiện có, nên khoảng đó luôn là "supremum" (sau dòng cuối của index) và là **cùng một khoảng cho mọi đăng ký đồng thời**.

Gap lock không xung đột với gap lock khác, nên hai transaction cùng giữ được. Nhưng câu `INSERT` kế tiếp cần "insert intention lock" đúng trong khoảng đó, và lock này xung đột với gap lock của transaction kia. A chờ B, B chờ A, vì cả hai chưa commit; InnoDB phát hiện deadlock và rollback một bên. `DataAccessException` của jOOQ bị `GlobalExceptionHandler.handleDataAccessException` che thành `400 BAD_REQUEST` / "Invalid data". Transaction đã rollback nên không để lại user và client gọi lại thì thường được.

```mermaid
sequenceDiagram
  participant A as Đăng ký A (user 500)
  participant B as Đăng ký B (user 501)
  participant I as index refresh_token_user_index
  A->>I: DELETE ... WHERE user_id = 500 (gap lock supremum)
  B->>I: DELETE ... WHERE user_id = 501 (gap lock supremum)
  A->>I: INSERT user_id = 500 (chờ vì gap lock của B)
  B->>I: INSERT user_id = 501 (chờ vì gap lock của A)
  Note over A,B: chờ vòng tròn → InnoDB rollback một bên → 400 "Invalid data"
```

`SHOW ENGINE INNODB STATUS` (mục `LATEST DETECTED DEADLOCK`) xác nhận: hai transaction cùng `insert into refresh_token`, mỗi bên giữ `lock_mode X` trên `refresh_token_user_index` ở bản ghi `supremum` và chờ `X insert intention waiting` ở đúng chỗ đó.

Các luồng khác đã thử và **không** lỗi: 8 request đăng ký cùng email (1 × 200, 7 × 400 "This email is already registered."), 12 request `POST /user/authenticate` song song (12 × 200, vì đường đăng nhập / refresh gọi `issue` ngoài transaction, gap lock được thả ngay khi câu `DELETE` xong).

### 3.2 Vì sao trước giờ ít lộ

Ở test thường 4 worker đăng ký lệch nhau vài trăm mili giây; BCrypt làm transaction đăng ký kéo dài nên cửa sổ trùng nhau đủ rộng để lỗi xuất hiện khoảng 1 trong 3 lần chạy.

## 4. Cách sửa

Chọn phương án "đưa câu `DELETE` ra khỏi đường đăng ký": user vừa tạo không thể có token hết hạn nên câu đó thừa. Sau khi bỏ, hai transaction đồng thời chỉ còn `INSERT` vào cùng khoảng; insert intention lock không xung đột nhau nên không còn chờ vòng tròn. Giữ nguyên `@Transactional` của `register` để user và token cùng thành công hoặc cùng rollback.

| File | Thay đổi |
|---|---|
| [`RefreshTokenService`](../../backend/authenticate/src/main/java/vn/aeoc/authenticate/service/auth/RefreshTokenService.java) | Tách `create(userId)` (sinh token 32 byte base64url, băm SHA-256, chèn). `issue` giữ nguyên hành vi: `deleteExpiredByUserId` rồi `create` (đăng nhập, refresh). **Mới** `issueForNewUser`: chỉ `create`, Javadoc ghi lý do gap lock |
| [`UserService`](../../backend/authenticate/src/main/java/vn/aeoc/authenticate/service/auth/UserService.java) | Tách `buildTokens(user, refreshToken)`. `issueTokens` (công khai, chữ ký cũ, `AuthController` gọi) dùng `issue`; `register` dùng `issueForNewUser` |
| [`accounts.js`](../../automation/utils/accounts.js) | `newCustomer` đăng ký đúng một lần rồi `expectOk`; bỏ `REGISTER_ATTEMPTS`, vòng thử lại, `sleep` và import. Lỗi quay lại thì test đỏ ngay |

Không đổi repository, `GlobalExceptionHandler`, migration, entity, API. Các phương án khác đã cân nhắc và không chọn: xoá theo khoá chính (thêm một truy vấn, đổi repository), đưa cấp token ra ngoài transaction (user đã tạo mà client nhận lỗi), hạ isolation xuống READ COMMITTED (lan rộng hơn cần thiết), job dọn theo lịch (thêm cơ chế lịch).

## 5. Số đo trước / sau

Script Node gửi `POST /api/account/register` với email khác nhau, song song, nhiều vòng:

| Kịch bản | Trước khi sửa | Sau khi sửa |
|---|---|---|
| 16 request song song × 5 vòng | **19 / 80** thành công; 61 lỗi, đều là `400` "Invalid request" / "Invalid data" | **80 / 80** thành công |
| 32 request song song × 5 vòng | (không đo) | **160 / 160** thành công |
| `SHOW ENGINE INNODB STATUS` | Deadlock giữa hai `insert into refresh_token` | Không có deadlock `refresh_token` mới |
| Spec TC-01 (16 song song, vòng đầu) | Đỏ: 13 / 16 request lỗi | Xanh |
| Spec TC-02 (token cấp lúc đăng ký đồng thời) | Đỏ: 10 / 16 lỗi | Xanh |
| Spec TC-04 (đăng nhập + đăng ký chen nhau) | Đỏ: 6 / 6 request đăng ký lỗi | Xanh |

Tài khoản `repro-*` / `qa-race-*` của các lần thử đã xoá khỏi DB local sau khi đo.

## 6. API và giao diện

Không đổi. Hợp đồng hiện có mà test đối chiếu:

| Tình huống | HTTP | Thông báo |
|---|---|---|
| `POST /account/register` hợp lệ | 200 | `result` có `token` (JWT), `refreshToken` (43 ký tự), `userId` |
| Email đã đăng ký (kể cả hai request cùng email chạy đồng thời) | 400 | This email is already registered. |
| Refresh token đã dùng / không tồn tại / hết hạn | 401 | Your session has expired. Please sign in again. |

## 7. Kiểm thử

Test nghiệm thu viết trước khi code: API ở [`sua-deadlock-dang-ky.api.spec.js`](../../automation/tests/api/sua-deadlock-dang-ky.api.spec.js) (TC-01 → TC-04, pha thường, không `@stock`), JUnit ở [`RefreshTokenServiceTest`](../../backend/authenticate/src/test/java/vn/aeoc/authenticate/service/auth/RefreshTokenServiceTest.java) (TC-05, TC-06) và [`UserServiceRegisterTest`](../../backend/authenticate/src/test/java/vn/aeoc/authenticate/service/auth/UserServiceRegisterTest.java) (TC-07). TC-01 → TC-04 **đỏ trên bản chưa sửa** (trừ TC-03, xem mục 8).

| ID | Loại | Nội dung | Kết quả |
|---|---|---|---|
| TC-01 | api | 5 vòng × 16 đăng ký song song: 80/80 trả 200, JWT 3 phần, `refreshToken` 43 ký tự, `userId` và `refreshToken` đôi một khác nhau (`@smoke`) | Pass |
| TC-02 | api | Token cấp lúc đăng ký đồng thời dùng được: `account/me`, `auth/refresh`, dùng lại token cũ → 401 | Pass |
| TC-03 | api | 8 đăng ký cùng một email song song: 1 × 200, 7 × 400 "already registered", rồi đăng nhập được | Pass |
| TC-04 | api | 12 đăng nhập `khach1@` song song cùng 6 đăng ký chen vào: tất cả 200, `refreshToken` khác nhau | Pass |
| TC-05 | unit | `issue` vẫn dọn token hết hạn trước khi chèn (kiểm `InOrder`), hash SHA-256, TTL đúng | Pass |
| TC-06 | unit | `issueForNewUser` không bao giờ gọi `deleteExpiredByUserId` / `deleteByUserId`, chèn đúng 1 lần mỗi lần, hai token khác nhau | Pass |
| TC-07 | unit | `register` gọi `issueForNewUser` một lần, không gọi `issue`; email trùng ném `EMAIL_EXISTS`; `issueTokens` gọi `issue` | Pass |
| TC-08 | api | Hồi quy: `pnpm test:api` hai pha sau khi gỡ retry; `grep REGISTER_ATTEMPTS\|sleep` rỗng; lint, `check:tags` xanh | Pass (xem ghi chú) |

| Tổng hợp | Kết quả |
|---|---|
| JUnit | `mvn -q "-Djooq.codegen.skip=true" -pl authenticate,business,app -am test`: 84 test, 0 lỗi (gồm 5 test của lát: 2 + 3) |
| Playwright spec của lát | 4/4 xanh trên bản đã sửa; lặp `--repeat-each=8` × 4 lần (128 test) và TC-03 + TC-04 `--repeat-each=100 --workers=8` (200 test): chỉ 1 lần đỏ (xem mục 8) |
| `pnpm test:api` (TC-08), 6 lần | Lần 1 đỏ 1 test của `yeu-thich` (không liên quan đăng ký); từ lần 2 đến lần 6 xanh cả hai pha (pha thường 149/149, pha `@stock` 28/28; trước lát này pha thường 145 test, lát thêm 4) |
| Smoke `api` + `chromium` | Pha thường 49 pass (5 bỏ qua có sẵn), pha `@stock` 9 pass, 0 đỏ |
| `pnpm lint`, `pnpm check:tags` | Xanh (0 lỗi; 31 cảnh báo có sẵn, file mới không thêm; `check:tags` 1191 test, 0 lỗi) |

Số vòng sửa: backend 0 (xanh ngay sau khi áp dụng cách sửa đã chốt). Bước chạy `--headed` và chụp ảnh được bỏ vì lát không có giao diện.

## 8. Điểm lệch plan, vấn đề còn mở

Lệch plan:
- **TC-03 không đỏ ổn định trên bản chưa sửa** như plan §9 dự kiến: xanh ở lần chạy đầu và chỉ đỏ 1/41 lần lặp. Lỗi nằm ở một deadlock khác (xem "Vấn đề còn mở", #13), không phải deadlock `refresh_token` của lát này.
- **TC-02 độc lập với TC-01**: tự đăng ký 16 tài khoản rồi lấy đầu / giữa / cuối, thay vì dùng kết quả TC-01, vì hai test chạy ở worker khác nhau.
- **Dòng ghi chú ở TC-08**: một lần đỏ trong 6 lần chạy là `yeu-thich` TC-01 (xem #14), không liên quan đăng ký; từ lần 2 đến lần 6 xanh nên vẫn đạt điều kiện "ba lần liên tiếp xanh" của plan.

### Vấn đề còn mở

Ba vấn đề phát hiện khi làm lát này, **không do lát này gây ra và chưa sửa**; đã ghi thành issue:

| Issue | Nội dung |
|---|---|
| [#13](https://github.com/Julytus/NIKE/issues/13) | Đăng ký trùng email đồng thời có thể deadlock ở `user_app` (gap lock S/X trên `user_app_email_uindex` khi hai `INSERT` cùng email chạy song song), trả `400 "Invalid data"` thay vì "This email is already registered." Xác suất thấp: chưa lặp lại trong 300 lần chạy sau sửa. Đây chính là "deadlock còn lại" khác với deadlock `refresh_token` đã sửa ở lát này |
| [#14](https://github.com/Julytus/NIKE/issues/14) | Test chập chờn: `yeu-thich` TC-01 (API) đỏ khi chạy cùng `du-lieu-giay` TC-05 (gọi `test-support/reset` ở pha thường làm xoá và nạp lại bảng sản phẩm) |
| [#15](https://github.com/Julytus/NIKE/issues/15) | Test chập chờn: TC-04 của lát này đỏ một lần khi chạy lặp 200 test với 8 worker (không bắt được thông báo lỗi, không có deadlock mới ở InnoDB, log backend sạch) |

Ngoài ra `GlobalExceptionHandler` vẫn che lỗi hạ tầng (deadlock, lock timeout) thành `400 "Invalid data"`, làm khó chẩn đoán; đề xuất xử lý ở lát riêng nếu cần.
