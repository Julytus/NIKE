# Sửa deadlock khi đăng ký trùng email đồng thời (#13, BUG-05)

Plan: [plan/sua-loi-dang-ky-trung-email.md](../../plan/sua-loi-dang-ky-trung-email.md) · Issue [#13](https://github.com/Julytus/NIKE/issues/13) · Báo cáo lỗi: [BUG-05](../kiem-thu/bao-cao-loi.md#bug-05-đăng-ký-trùng-email-đồng-thời-có-thể-deadlock-ở-user_app)

## 1. Mục tiêu

Khi nhiều request `POST /api/account/register` cùng một email gửi đồng thời, hệ thống phải tạo đúng một tài khoản. Các request còn lại phải nhận thông báo "This email is already registered.". Trước lát này, request thua đôi khi nhận 400 "Invalid data", và từ lát `sua-loi-csdl-tim-kiem` thì nhận 503 `SERVICE_BUSY`. Cả hai đều sai nghiệp vụ.

| Có làm | Không làm |
|---|---|
| `AccountService.register` chạy lại tối đa 2 lần khi lần trước bị InnoDB chọn làm nạn nhân deadlock (mã 1213 / SQLState `40001`) | Thử lại khi lock wait timeout (1205): đã chờ lâu, vẫn trả 503 |
| Tiện ích `DbErrors` ở `base`, dùng chung với `GlobalExceptionHandler` | Thử lại tự động cho các API khác |
| `POST /api/test-support/hold-email` để tái hiện deadlock chắc chắn trong test | Đổi isolation level, khoá bảng, đổi hợp đồng `/account/register`, sửa frontend |

## 2. Tác nhân và phân quyền

Khách vãng lai vẫn gọi `POST /account/register` công khai như cũ. Endpoint `hold-email` chỉ có ở profile `local` / `test` và chỉ tài khoản operator gọi được (`/test-support/` UPDATE). Không thêm quyền hay migration.

## 3. Nguyên nhân

`UserService.register` chạy trong một transaction gồm hai bước: đọc `getUserByEmail` (không khoá), rồi `INSERT user_app`. Khi nhiều transaction cùng chèn một email:

1. Transaction đầu chèn được và giữ khoá X trên bản ghi email ở index unique `user_app_email_uindex`.
2. Các transaction sau phải kiểm trùng khoá unique, nên xin khoá S trên bản ghi đó và đứng chờ.
3. Nếu transaction đầu **commit**, các bên chờ thấy trùng và nhận lỗi 1062. `UserService` đổi lỗi này thành `EMAIL_EXISTS`, đúng nghiệp vụ.
4. Nếu transaction đầu **rollback** (vì bất kỳ lỗi nào sau khi chèn, ví dụ deadlock `refresh_token` trước lát `sua-deadlock-dang-ky`), các bên chờ cùng nhận khoá S rồi cùng xin khoá X để chèn. Chúng chờ lẫn nhau, và InnoDB chọn nạn nhân với lỗi **1213**. Lỗi này không phải lỗi trùng, nên lọt ra `GlobalExceptionHandler`.

Kịch bản này đã được tái hiện trực tiếp bằng 3 phiên `mysql` trên MySQL local (13/12/2026):

| Phiên giữ khoá kết thúc bằng | 3 phiên chèn cùng email |
|---|---|
| `ROLLBACK` | 2 phiên ERROR 1213 Deadlock, 1 phiên chèn được |
| `COMMIT` | cả 3 ERROR 1062 Duplicate entry |

## 4. Cách sửa

Việc thử lại đặt ở `AccountService.register` (module `business`). Lớp này **không** có `@Transactional` và gọi `UserService.register` qua proxy Spring, nên mỗi lần gọi là một transaction mới. Sau deadlock, MySQL đã rollback cả transaction, nên không thể chạy lại bên trong `@Transactional` cũ.

```
lần 1 ─ deadlock (1213) ─► WARN "Đăng ký gặp deadlock, thử lại lần 1/2" ─► lần 2 ─ …
                                                                  tối đa 3 lần chạy, hết lượt thì ném lỗi cuối (503)
lỗi khác (EMAIL_EXISTS, 1205, 1062, …) ─► ném nguyên lỗi, không thử lại
```

Thử lại là đủ, vì ở lần chạy lại:

- nếu bên thắng đã commit, lần đọc email thấy tài khoản và trả `EMAIL_EXISTS`;
- nếu bên thắng chưa commit, lần chèn lại chờ khoá như bước 2 rồi nhận 1062, cũng thành `EMAIL_EXISTS`.

Các lần chạy lại chỉ cùng chờ một bên thắng nên không deadlock lẫn nhau.

`DbErrors` (`base/util`) có `findSqlException` (chuyển từ `GlobalExceptionHandler`, chống vòng lặp chuỗi `cause`) và `isDeadlock`. `GlobalExceptionHandler` gọi lại hàm này, hành vi không đổi.

## 5. API

`POST /api/account/register`: request và response không đổi. Với N request cùng email gửi đồng thời, đúng 1 request nhận 200; N − 1 request nhận 400 "This email is already registered.". Không request nào nhận 503 hay "Invalid data" vì deadlock.

`POST /api/test-support/hold-email` `{ "email": "...", "holdMs": 2000 }` (chỉ dùng cho kiểm thử): endpoint chèn tạm một dòng `user_app` trong transaction, giữ khoá `holdMs` mili giây rồi rollback. Kết quả trả về là `{ email, heldMs, rolledBack: true }`, không để lại dữ liệu.

| Tình huống | Kết quả |
|---|---|
| `email` trống | 400 "Email is required" |
| `holdMs` thiếu / ngoài 100–5000 | 400 "holdMs must be between 100 and 5000" |
| email đã có tài khoản | 400 "This email is already registered." |
| không token / không đủ quyền | 401 "Please sign in" / 403 |

## 6. Điểm lệch plan

Không lệch về hợp đồng hay cách sửa. Khi chạy hồi quy, test `tai-lieu-kiem-thu` TC-04 đỏ do lỗi của chính test: sau `git pull` với `core.autocrlf=true`, fixture `plan/C.md` có xuống dòng CRLF, nên regex `…\n` dùng để xoá một dòng TC không khớp. Đã sửa regex thành `\r?\n`; script `test-catalog.mjs` vốn đọc được cả CRLF nên không phải sửa.

## 7. Kiểm thử

| TC | Loại | Nội dung | Kết quả |
|---|---|---|---|
| TC-01 | API | 3 vòng: giữ khoá 2 s rồi rollback, trong lúc đó 8 đăng ký cùng email → 1 × 200, 7 × "This email is already registered.", không 503, đúng 1 tài khoản | Pass |
| TC-02 | API | Một đăng ký chờ bên giữ khoá rollback rồi thành công (phản hồi ≥ 1 s), đăng nhập được | Pass |
| TC-03 | API | `hold-email` rollback, email (đã trim / chữ thường) không có tài khoản | Pass |
| TC-04 | API | `hold-email`: 6 ca đầu vào sai / email đã có (400), không token (401), không quyền (403) | Pass |
| TC-05 | JUnit | Deadlock 1 lần → chạy lại, trả kết quả lần 2 | Pass |
| TC-06 | JUnit | Deadlock 3 lần → ném lỗi lần 3, gọi đúng 3 lần | Pass |
| TC-07 | JUnit | `EMAIL_EXISTS`, 1205, 1062, lỗi khác → không thử lại | Pass |
| TC-08 | JUnit | `DbErrors`: 1213 / `40001` / cause cấp 2 / chuỗi vòng lặp / 1205 / 1062 / null | Pass |
| TC-09 | Chạy | Hồi quy toàn bộ | Pass |
| **Tổng** | | **9 TC pass** (4 API + 4 JUnit + 1 hồi quy) | |

Số liệu chạy thật:

- JUnit toàn backend: **143 / 143** pass (mới: `DbErrorsTest` 4, `AccountServiceRegisterRetryTest` 6).
- Spec `sua-loi-dang-ky-trung-email.api.spec.js`: 4 / 4. Trước khi code: 4 đỏ đúng lý do (`hold-email` 404). Log backend khi chạy TC-01 có dòng `WARN … Đăng ký gặp deadlock, thử lại lần 1/2`, chứng tỏ deadlock thật sự xảy ra và đi qua nhánh thử lại.
- Spec liên quan (`sua-deadlock-dang-ky`, `sua-loi-csdl-tim-kiem`, đăng ký / đăng nhập): 28 / 28.
- `pnpm test:api`: pha thường 195 / 195 (sau khi sửa test `tai-lieu-kiem-thu` TC-04, xem mục 6), pha `@stock` 84 / 84, pha `@reset` 14 / 14 của các lát đã có (7 test của lát `du-lieu-demo` làm sau chưa tính). `pnpm test:smoke`: 110 + 50 + 1 pass, 0 đỏ. `pnpm lint`: 0 lỗi.
- Số vòng sửa: backend 0, automation 0.

## 8. Hạn chế đã biết

- Lock wait timeout (1205) vẫn trả 503 và không thử lại.
- Nếu một request gặp deadlock 3 lần liên tiếp, lỗi cuối vẫn ra 503. Theo cơ chế ở mục 4, điều này không xảy ra với kịch bản đăng ký trùng email.
