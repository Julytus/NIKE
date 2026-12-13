# Sửa lỗi CSDL bị che thành 400 không log (#23) và tìm kiếm quản trị không escape `%` `_` (#24)

> Lát sửa lỗi (ngoài lộ trình `thiet-ke-giay.md`) · plan: [plan/sua-loi-csdl-tim-kiem.md](../../plan/sua-loi-csdl-tim-kiem.md) · module: `base`, `authenticate`, `business` (backend); `automation/` · không migration, không đổi đường dẫn / tham số API, không có giao diện

## 1. Mục tiêu

Hai lỗi hệ thống còn mở trong [báo cáo lỗi](../kiem-thu/bao-cao-loi.md) được sửa chung một lát vì đều nằm ở tầng dùng chung của backend:

- **BUG-04 (issue #23)**: `GlobalExceptionHandler` bắt mọi `DataAccessException` của jOOQ và trả `400 "Invalid data"` mà không ghi log. Deadlock, lock timeout hay mất kết nối vì thế trông như "khách nhập sai dữ liệu" và không để lại dấu vết (đây là lý do BUG-01 và BUG-05 khó chẩn đoán).
- **BUG-17 (issue #24)**: ô tìm kiếm quản trị ghép `"%" + keyword + "%"` rồi `likeIgnoreCase`, nên từ khoá `%` hoặc `_` được hiểu là ký tự đại diện, từ khoá `%` trả mọi dòng.

| Có làm | Không làm |
|---|---|
| Phân loại lỗi CSDL theo SQLState / mã lỗi MySQL: tạm thời → 503, ràng buộc → 400 như cũ, còn lại → 500; mọi trường hợp đều có log | Thêm cơ chế thử lại (retry) ở backend |
| `ErrorCode.SERVICE_BUSY` (503) | Đổi response 400 "Invalid data" của lỗi ràng buộc, đổi handler `Exception` chung |
| `SearchConditions.containsAny` dùng chung cho 5 repository tìm kiếm quản trị | Đổi path, tham số, cột được tìm của các API tìm kiếm |
| `POST /api/test-support/db-error` gây lỗi CSDL thật để kiểm thử (chỉ profile `local` / `test`) | Migration, sửa frontend |

Lát chỉ có backend và test nên **không có ảnh giao diện**; bằng chứng là bảng kiểm thử ở mục 7.

## 2. Tác nhân và phân quyền

Không thêm resource hay quyền. API tìm kiếm giữ quyền cũ của từng màn hình. Endpoint `db-error` chỉ có ở profile `local` / `test` và yêu cầu quyền `UPDATE` trên `/test-support/` (chỉ `admin@nike.local`).

## 3. Nguyên nhân

### 3.1 BUG-04: handler bắt quá rộng

`handleDataAccessException` bắt chung `DataAccessException`, trả `400` cố định và không gọi logger. Mọi lỗi tầng CSDL, từ deadlock (InnoDB 1213) tới lỗi cú pháp SQL, đều trở thành "Invalid data". Client không biết nên gửi lại, còn người vận hành không có dòng log nào để điều tra.

### 3.2 BUG-17: ghép `%` bằng tay

Năm repository (`UserRepository`, `RoleRepository`, `ModuleRepository`, `ResourceRepository`, `ShopOrderRepository`) tự ghép `"%" + keyword.trim() + "%"` rồi gọi `likeIgnoreCase`. Chuỗi do người dùng nhập đi thẳng vào mẫu `LIKE` nên `%` khớp mọi thứ và `_` khớp một ký tự bất kỳ. `ProductRepository` đã dùng `containsIgnoreCase` (jOOQ tự escape) nên không bị.

## 4. Cách sửa

### 4.1 Phân loại lỗi CSDL

Handler tìm `SQLException` đầu tiên trong chuỗi `cause` rồi áp luật đầu tiên khớp:

| # | Điều kiện | HTTP | `errorCode` | Log |
|---|---|---|---|---|
| 1 | Mã MySQL `1213` (deadlock) / `1205` (lock timeout), hoặc SQLState bắt đầu `40` / `08` | 503 | `SERVICE_BUSY` ("The system is busy. Please try again in a moment") | `ERROR` kèm stack trace |
| 2 | SQLState bắt đầu `23` (ràng buộc) / `22` (dữ liệu sai), hoặc mã MySQL `1364` / `1366` | 400 | `BAD_REQUEST` ("Invalid request", `error` "Invalid data" — như cũ) | `WARN`, không stack trace |
| 3 | Còn lại, hoặc không có `SQLException` trong chuỗi `cause` | 500 | `INTERNAL_ERROR` ("Something went wrong. Please try again later"), không lộ SQL / tên bảng | `ERROR` kèm stack trace |

Dòng log nào cũng có method + URI, `sqlState`, `vendorCode`, ví dụ:
`Database error [POST /api/test-support/db-error] sqlState=40001 vendorCode=1213: Deadlock found when trying to get lock; try restarting transaction`.
Handler `Exception` chung chỉ thêm log `ERROR` kèm stack trace, response không đổi.

### 4.2 Tìm kiếm quản trị

`SearchConditions.containsAny(keyword, fields…)` (module `base`) trả `noCondition()` khi từ khoá null / trống; ngược lại là OR của `field.containsIgnoreCase(keyword.trim())`. jOOQ sinh `replace(…) escape '!'` nên `%`, `_`, `!` trong từ khoá là ký tự thường. Năm repository đổi sang hàm này (email trong `EXISTS` của đơn hàng cũng vậy); `grep '"%" *+' backend/*/src/main` không còn kết quả.

| Endpoint | Cột so khớp (không đổi) |
|---|---|
| `GET /api/user/list` | `name`, `email`, `phone` |
| `GET /api/role/list` | `name` |
| `GET /api/module/list` | `name`, `code` |
| `GET /api/resource/list` | `name`, `code`, `uri` |
| `GET /api/shop-order/list`, `status-count` | `code`, `receiver_name`, `phone`, email tài khoản đặt |

## 5. API

Chỉ có một endpoint mới, dành cho kiểm thử: `POST /api/test-support/db-error` với `{ "kind": "DEADLOCK" | "LOCK_TIMEOUT" | "CONSTRAINT" | "OTHER" }`. Mỗi `kind` chạy một câu SQL gây **lỗi thật từ MySQL** (`SIGNAL SQLSTATE '40001' … 1213`, `'HY000' … 1205`, `'23000' … 1062`, `SELECT` bảng không tồn tại → 1146) qua `DSLContext`, nên đi qua đúng đường xử lý lỗi như production. Endpoint không bao giờ trả 200.

| `kind` | Kết quả |
|---|---|
| `DEADLOCK`, `LOCK_TIMEOUT` | 503 `SERVICE_BUSY` |
| `CONSTRAINT` | 400 `BAD_REQUEST`, `error` "Invalid data" |
| `OTHER` | 500 `INTERNAL_ERROR`, body không chứa tên bảng |
| thiếu / không hợp lệ | 400 "Unknown kind: …" |
| không token / không đủ quyền | 401 "Please sign in" / 403 |

## 6. Điểm lệch plan

Khi chạy `pnpm test:api` pha `@stock`, test `quan-ly-giay` TC-07 ("name null") đỏ: 400 thành 500. Nguyên nhân: MySQL báo lỗi 1364 ("Field 'name' doesn't have a default value") với SQLState `HY000`, không thuộc `23` / `22` nên rơi vào luật 3. Plan thiếu mã này; đã sửa plan §5.1 (luật 2 thêm mã `1364` / `1366`) và TC-12 (thêm 2 ca), rồi sửa code. Đây là vòng sửa backend duy nhất.

## 7. Kiểm thử

| TC | Loại | Nội dung | Kết quả |
|---|---|---|---|
| TC-01 | API | Deadlock → 503 `SERVICE_BUSY`, không có `error` | Pass |
| TC-02 | API | Lock wait timeout → 503 | Pass |
| TC-03 | API | Vi phạm ràng buộc giữ nguyên 400 "Invalid data" | Pass |
| TC-04 | API | Lỗi khác → 500, body không lộ `test_support_missing_table` | Pass |
| TC-05 | API | `db-error` đầu vào sai (400), không token (401), không quyền (403) | Pass |
| TC-06 | API | Tìm người dùng: `100% …` đúng 1 người, `100_ …` 0 người, `%` / `_` chỉ ra dòng có đúng ký tự | Pass |
| TC-07 | API | Tìm chức vụ `50%_off-…`: khớp đúng 1, `50__off`, `50%%off` ra 0 | Pass |
| TC-08 | API | Tìm resource / module với `_` và `%` | Pass |
| TC-09 | API (`@stock`) | Tìm đơn: `DH` ≥ 1, `D_` 0, `status-count` `ALL` = 0 | Pass |
| TC-10 | API | Hồi quy: từ khoá thường (không phân biệt hoa thường) vẫn tìm đúng | Pass |
| TC-11 | API | 5 vòng × 8 đăng ký trùng email đồng thời: không còn "Invalid data" | Pass |
| TC-12 | JUnit | Phân loại 11 ca (503 / 400 / 500, cause cấp 2, không có cause) | Pass |
| TC-13 | JUnit | Log đúng mức: `ERROR` có throwable, `WARN` không throwable | Pass |
| TC-14 | JUnit | `containsAny`: `escape '!'`, `trim`, null / trống, nhiều field | Pass |
| TC-15 | Chạy | Hồi quy toàn bộ | Pass |
| **Tổng** | | **15 TC pass** (11 API + 3 JUnit + 1 hồi quy) | |

Số liệu chạy thật:

- JUnit toàn backend: **133 / 133** pass (mới: `GlobalExceptionHandlerTest` 6, `SearchConditionsTest` 4).
- Spec `sua-loi-csdl-tim-kiem.api.spec.js`: 11 / 11 (10 ở pha thường + TC-09 ở pha `@stock`). Trước khi code: 8 đỏ đúng lý do, 2 xanh (TC-10, TC-11).
- `pnpm test:api`: 191 + 84 + 14 = 289 pass. `pnpm test:smoke`: 109 + 50 + 1 pass, 0 đỏ. `pnpm lint`: 0 lỗi.
- Số vòng sửa: backend 1 (mục 6), automation 1 (thiếu tham số `keyword` ở `ResourceApi`).

## 8. Hạn chế đã biết

- TC-11 phụ thuộc thời điểm: deadlock có thể không xảy ra trong 5 vòng; test vẫn bảo đảm không bao giờ còn 400 "Invalid data". Việc 503 hoạt động được kiểm chắc ở TC-01 / TC-02.
- Lỗi SQLState `22` vẫn trả 400 như trước (thường do thiếu validate ở service); có log `WARN` để phát hiện.
- Chưa có retry: 503 chỉ báo client gửi lại, backend không tự thử lại.
