# Quản lý người dùng: /admin/users, tạo tài khoản nhân viên, gán chức vụ, khoá / mở khoá có hiệu lực ngay

> Lát 3.4 · plan: [plan/quan-ly-nguoi-dung.md](../../plan/quan-ly-nguoi-dung.md) · module: `authenticate`, `base`, `entity`, `app` (migration); `frontend/` (khu quản trị), `automation/`

## 1. Mục tiêu

Quản trị viên vào **`/admin/users`** để xem mọi tài khoản (nhân viên và khách), tìm theo tên / email / số điện thoại, lọc theo chức vụ và trạng thái. Từ đây có thể tạo tài khoản nhân viên, đổi chức vụ (cách gán quyền cho một người) và khoá / mở khoá tài khoản. Tài khoản bị khoá bị chặn **ngay ở request kế tiếp**, kể cả khi access token còn hạn (token sống khoảng 20 ngày, nên chỉ chặn lúc đăng nhập thì việc khoá gần như vô tác dụng).

Trang chức vụ (`/admin/roles`) và ma trận quyền (`/admin/permissions`) đã có từ trước; lát này nối chúng với con người và chặn leo thang quyền.

| Có làm | Không làm (để lát sau) |
|---|---|
| Migration `V7__user_admin.sql`: resource `USER` (VIEW / ADD / UPDATE) | Xoá tài khoản (thay bằng khoá), đặt lại mật khẩu, email mời / kích hoạt |
| `GET /user/list`, `GET /user/role-options` | Sửa email, ảnh đại diện, nhật ký thao tác |
| `POST /user/create`, `/user/update/{id}`, `/user/status/{id}` | Nhiều chức vụ cho một tài khoản, ép đổi mật khẩu lần đầu |
| Chặn tài khoản khoá ở `JwtAuthenticationFilter`; thu hồi refresh token | Trang chi tiết từng người |
| Chặn leo thang quyền (không tự đổi chức vụ / tự khoá, chỉ operator đụng tới operator) | |
| `/admin/users`: bảng, bộ lọc trên URL, dialog "Add User" / "Edit User", hộp xác nhận khoá, mục "Users" ở sidebar | |

## 2. Tác nhân và phân quyền

| Tác nhân | Quyền (resource `USER`, uri `/user/`) | Ghi chú |
|---|---|---|
| Operator (`admin@nike.local`) | VIEW, ADD, UPDATE | Người duy nhất được tạo / sửa / khoá tài khoản có chức vụ operator hoặc gán chức vụ operator |
| Chức vụ được cấp `USER` | theo cấp | Không thấy chức vụ operator trong ô chọn; hàng operator không có menu; API 403 "Only administrators can manage administrator accounts." |
| Chỉ có VIEW | VIEW | Thấy bảng, không có "Add User" và nút `⋯` |
| `noaccess@nike.local`, khách | — | API 403 `Path: /user/, Action: VIEW`; `/admin/users` hiện "Access Denied" |
| Chưa đăng nhập | — | 401 "Please sign in" |

`/user/info`, `/user/update-password`, `/user/authenticate` có sẵn chỉ cần token / công khai, giữ nguyên.

## 3. Luồng hoạt động

**Luồng chính: tạo tài khoản nhân viên và cấp quyền**
1. Quản trị mở `/admin/users`: bảng 10 dòng mới nhất, có ô tìm, lọc "All roles" / "All statuses".
2. Bấm "Add User", nhập họ tên, email, SĐT (tuỳ chọn), chọn chức vụ, mật khẩu tạm, bấm "Create User".
3. Backend kiểm quyền ADD → dữ liệu → luật operator → trùng email / SĐT → lưu `user_app` (bcrypt, `active = 1`, `has_password = 1`, `first_time = 1`). Toast "User created".
4. Nhân viên đăng nhập bằng mật khẩu tạm, thấy đúng các mục sidebar theo quyền của chức vụ.

**Luồng thay thế**
- Đổi chức vụ: menu dòng → "Edit" → đổi "Role" → "Save Changes". Backend cập nhật `role_id` và **xoá cache user**, nên request kế tiếp của người đó dùng quyền mới, không cần đăng nhập lại.
- Khoá: "Lock Account" → hộp "Lock this account?" → "Lock Account". Đặt `active = 0`, xoá mọi refresh token, xoá cache user.
- Mở khoá: "Unlock Account" (không hỏi lại), `active = 1`.
- Lọc / tìm: từ khoá, chức vụ, trạng thái, trang nằm trên URL (`?keyword=&roleId=&status=&page=`), F5 và Back giữ đúng bộ lọc.

**Ngoại lệ**
- Người bị khoá đang dùng web: request có token kế tiếp (trừ đường `/…/public/…`) trả 403 "This account has been locked" (`errorCode` `LOCK_ACCOUNT`); giao diện đăng xuất phiên và hiện toast một lần.
- Người bị khoá đăng nhập lại: đúng mật khẩu → 403 "This account has been locked"; sai mật khẩu → 400 "Incorrect email or password." như cũ, để không lộ tài khoản nào đang bị khoá.
- Tự đổi chức vụ / tự khoá → 400; người không phải operator đụng tới operator → 403; id không có → 404; dữ liệu sai hoặc trùng → 400 (bảng ở mục 5).

```mermaid
sequenceDiagram
  actor A as Quản trị
  participant FE as /admin/users
  participant BE as UserAdminController / UserAdminService
  participant DB as MySQL
  participant C as authCache
  actor K as Người bị khoá
  A->>FE: Lock Account → xác nhận
  FE->>BE: POST /user/status/{id} {active:0}
  BE->>BE: checkPermission(UPDATE) → không phải chính mình → luật operator
  BE->>DB: UPDATE user_app SET active=0; DELETE refresh_token WHERE user_id
  BE->>C: invalidate(authUser(id))
  BE-->>FE: user (active 0) → toast "Account locked"
  K->>BE: request bất kỳ có token
  BE->>C: getUserById (miss → đọc DB: active 0)
  BE-->>K: 403 "This account has been locked" (errorCode LOCK_ACCOUNT)
  K->>K: giao diện đăng xuất + toast
```

## 4. Cơ sở dữ liệu

Migration `V7__user_admin.sql` chỉ thêm dữ liệu, chạy lại không lỗi (`INSERT … WHERE NOT EXISTS`).

| Bảng | Nội dung |
|---|---|
| `resource` | "User Management", code `USER`, uri `/user/`, actions `["VIEW","ADD","UPDATE"]`, module `SYSTEM` (không có DELETE) |

Không thêm cột: dùng `user_app.active` (1 hoạt động, 0 khoá), `role_id`, `regis_date` có sẵn. Hai ràng buộc unique có sẵn (`user_app_email_uindex`, `user_app_phone_uindex`) chống trùng khi hai request tạo cùng lúc; backend bắt lỗi trùng khoá và dịch thành message theo tên index.

## 5. API

Mọi response bọc `{ code, message, result }`. Một tài khoản (`UserAdminView`) gồm 9 trường: `id`, `name`, `email`, `phone`, `roleId`, `roleName`, `isOperator`, `active`, `regisDate`; **không bao giờ** trả mật khẩu hay token.

| Method | Path | Quyền | Mô tả |
|---|---|---|---|
| GET | `/api/user/list` | VIEW | `keyword` (tên / email / SĐT, không phân biệt hoa thường), `roleId`, `status` (`ACTIVE` / `LOCKED`), `page`, `limit` (mặc định 10, tối đa 100); `id` giảm dần |
| GET | `/api/user/role-options` | VIEW | Mọi chức vụ kèm `userCount`, cho ô lọc và ô chọn "Role" |
| POST | `/api/user/create` | ADD | Tạo tài khoản nhân viên: chuẩn hoá email (trim + chữ thường), SĐT (bỏ khoảng trắng / `.` / `-`), băm mật khẩu |
| POST | `/api/user/update/{id}` | UPDATE | Đổi tên, SĐT, chức vụ (email gửi kèm bị bỏ qua); xoá cache user |
| POST | `/api/user/status/{id}` | UPDATE | `{ "active": 0 \| 1 }`; khoá thì thu hồi refresh token; đặt lại đúng trạng thái đang có vẫn 200 |

**Chặn ở filter**: `JwtAuthenticationFilter` đọc user qua cache; `active ≠ 1` ở đường cần đăng nhập thì ghi 403 `LOCK_ACCOUNT` (body có thêm `errorCode`); ở đường công khai thì bỏ principal, xử lý như khách vãng lai.

Lỗi nghiệp vụ (message tiếng Anh, giao diện hiện nguyên văn):

| Tình huống | HTTP | Message |
|---|---|---|
| Thiếu token / token sai | 401 | Please sign in / Invalid or tampered token |
| Thiếu quyền | 403 | You don't have permission to perform this action. Path: /user/, Action: VIEW (ADD / UPDATE) |
| Tài khoản bị khoá gọi API có token | 403 | This account has been locked |
| Không phải operator mà đụng tới operator | 403 | Only administrators can manage administrator accounts. |
| Tên rỗng / > 100 ký tự | 400 | Please enter a full name. / Name must be at most 100 characters. |
| Email sai định dạng; email đã có | 400 | Please enter a valid email address. / This email is already registered. |
| SĐT sai (`^0\d{9}$`); SĐT đã có | 400 | Enter a valid 10-digit phone number starting with 0. / This phone number is already registered. |
| Chức vụ thiếu / không có | 400 | Please choose a valid role. |
| Mật khẩu < 8 hoặc > 72 ký tự | 400 | Password must be 8 to 72 characters. |
| Tự đổi chức vụ; tự khoá | 400 | You can't change your own role. / You can't lock your own account. |
| `id` không có | 404 | Account not found. |
| `active` khác 0 / 1 | 400 | Invalid request |
| Body không phải JSON object (`[]`) | 400 | Malformed request body |

## 6. Giao diện

- Sidebar nhóm **"System"**, mục **"Users"** đứng trước "Roles" (chỉ khi có VIEW `USER`). Route `/admin/users`, title "Users | Nike Admin".
- Công cụ: ô tìm "Search by name, email or phone..." (debounce 300 ms), lọc "All roles" (kèm số tài khoản, vd "Customer (4)"), lọc "All statuses" / "Active" / "Locked", nút "Add User" (chỉ khi có ADD).
- Bảng 6 cột: **Name** (hàng của mình thêm "(You)"), **Email**, **Phone**, **Role** (chức vụ operator có badge "Full access"), **Status** (badge Active / Locked), **Joined**; cuối hàng là nút `⋯` với "Edit", "Lock Account" / "Unlock Account". Rỗng: "No users found."
- Dialog "Add User" / "Edit User" dùng chung: Full Name, Email (disabled ở Edit, gợi ý "Email can't be changed."), Phone Number (tuỳ chọn), Role, Password (chỉ ở Add). Lỗi server hiện nguyên văn trong dialog, dialog không đóng và giữ dữ liệu đã nhập.
- Khoá có hộp xác nhận "Lock this account?"; mở khoá gọi ngay. Toast: "User created", "User updated", "Account locked", "Account unlocked".
- Người bị khoá: interceptor axios thấy 403 `LOCK_ACCOUNT` thì đăng xuất phiên (giữ giỏ hàng) và toast "This account has been locked" một lần cho mỗi token; khu quản trị chuyển `/login`.

![Danh sách người dùng](img/quan-ly-nguoi-dung/01-danh-sach.png)

Danh sách tài khoản với bộ lọc, badge trạng thái và nút thao tác ở cuối mỗi hàng.

![Dialog Add User báo lỗi](img/quan-ly-nguoi-dung/02-them-loi.png)

Bấm "Create User" khi để trống: mỗi ô hiện đúng message validate.

![Dialog Add User đã điền](img/quan-ly-nguoi-dung/03-them-tai-khoan.png)

Form tạo tài khoản nhân viên với chức vụ và mật khẩu tạm.

![Dialog Edit User](img/quan-ly-nguoi-dung/04-sua-tai-khoan.png)

Sửa tài khoản: email bị khoá không đổi được, đổi tên / SĐT / chức vụ.

![Hộp xác nhận khoá](img/quan-ly-nguoi-dung/05-xac-nhan-khoa.png)

Hộp "Lock this account?" nêu rõ hệ quả trước khi khoá.

![Tài khoản đã khoá](img/quan-ly-nguoi-dung/06-da-khoa.png)

Sau khi khoá: badge "Locked", toast "Account locked", menu đổi thành "Unlock Account".

![Người bị khoá ở cửa hàng](img/quan-ly-nguoi-dung/07-nguoi-bi-khoa.png)

Phía người bị khoá: request kế tiếp bị chặn, toast "This account has been locked" và header về trạng thái chưa đăng nhập.

## 7. Kiểm thử

Test nghiệm thu viết trước khi code: API ở [`quan-ly-nguoi-dung.api.spec.js`](../../automation/tests/api/quan-ly-nguoi-dung.api.spec.js) (TC-01 → TC-12), giao diện ở [`quan-ly-nguoi-dung.spec.js`](../../automation/tests/admin/quan-ly-nguoi-dung.spec.js) (TC-17 → TC-23), a11y trong `tests/a11y/kiem-thu-giao-dien.spec.js` (TC-24, đánh số **TC-45** trong file này), unit ở `UserAdminServiceTest` và `JwtAuthenticationFilterTest`. Mọi test khoá / đổi chức vụ chỉ dùng tài khoản do chính test tạo.

| ID | Loại | Nội dung | Kết quả |
|---|---|---|---|
| TC-01 | api | Danh sách + tìm (tên, hoa thường, SĐT), không lộ mật khẩu (`@smoke`) | Pass |
| TC-02 | api | Lọc chức vụ / trạng thái, giá trị lạ → 0 dòng, phân trang | Pass |
| TC-03 | api | `role-options` đủ 3 chức vụ seed, `userCount` | Pass |
| TC-04 | api | Tạo nhân viên: chuẩn hoá, đăng nhập được, `userCount` tăng (`@smoke`) | Pass |
| TC-05 | api | Validate tạo, 11 ca data-driven (`data/user-invalid.json`), không tạo dở | Pass |
| TC-06 | api | Đổi chức vụ có hiệu lực ngay với token cũ, email trong body bị bỏ qua | Pass |
| TC-07 | api | 404 khi id lạ; sửa SĐT trùng → 400 | Pass |
| TC-08 | api | Khoá chặn ngay (access, refresh, đăng nhập), đường public vẫn 200, mở khoá, `active` 2 → 400 | Pass |
| TC-09 | api | Không tự đổi chức vụ / tự khoá; đổi tên chính mình vẫn được | Pass |
| TC-10 | api | Luật operator với chức vụ tạm "QA User Manager" | Pass |
| TC-11 | api | Quyền: noaccess / khách 403, không token / token sai 401 | Pass |
| TC-12 | api | Resource `USER` đúng; `/user/info` của khách không bị chặn | Pass |
| TC-13 | unit | `create` chuẩn hoá + băm, trùng email, `DuplicateKeyException` | Pass |
| TC-14 | unit | `setStatus`: khoá / tự khoá / mở khoá | Pass |
| TC-15 | unit | Luật operator, bảng quyết định 6 ca | Pass |
| TC-16 | unit | Filter chặn khoá: 403 `LOCK_ACCOUNT`, đường public, user active | Pass |
| TC-17 | e2e | Danh sách + bộ lọc trên URL, F5 / Back (`@smoke`) | Pass |
| TC-18 | e2e | Tạo bằng dialog: lỗi để trống, email trùng, thành công | Pass |
| TC-19 | e2e | Sửa tên + chức vụ, email disabled | Pass |
| TC-20 | e2e | Khoá → người dùng bị đăng xuất → không đăng nhập được → mở khoá | Pass |
| TC-21 | e2e | Hàng của chính mình: "(You)", chỉ có "Edit", Role disabled | Pass |
| TC-22 | e2e | Quyền giao diện: noaccess "Access Denied"; chỉ VIEW không có "Add User" / `⋯` (tách 22a / 22b) | Pass |
| TC-23 | e2e | Người quản lý không phải operator: không thấy "Administrator", dòng admin không có `⋯` | Pass |
| TC-24 | e2e | a11y `/admin/users` và dialog "Add User" (axe WCAG 2.1 AA, chromium + mobile-chrome) | Pass |

| Tổng hợp | Kết quả |
|---|---|
| Tổng TC | 24/24 pass (12 API + 4 unit + 8 giao diện) |
| JUnit | `UserAdminServiceTest` 17/17, `JwtAuthenticationFilterTest` 3/3 (gồm TC-13 → TC-16); `mvn test` authenticate + business + app: 123 test, 0 lỗi |
| Playwright API lát | 22/22 (TC-05 tách 11 ca); `pnpm test:api` 3 pha: 173 + 83 + 14 pass (filter dùng chung đã đổi, các lát cũ không vỡ) |
| Playwright giao diện lát, chromium | 12/12 (headless và `--headed` slowMo 400), a11y TC-45 2/2 |
| Hồi quy | `tieng-anh-cua-hang` 15/15, visual quản trị 4/4 |
| Smoke `api` + `chromium` + `mobile-chrome` | pha thường 67 pass, pha `@stock` 30 pass, `@reset` 1 |
| `pnpm build`, `pnpm lint` | Xanh (frontend 0 lỗi, 1 cảnh báo cũ ở `data-table-advanced.tsx`; automation 0 lỗi) |

## 8. Điểm lệch plan, lỗi đã biết và việc còn lại

Một vòng sửa duy nhất, ở spec (không phải code): TC-17 lọc ô theo chữ "Administrator" khớp cả cột Name của admin, đổi sang đọc đúng cột Role. Backend và frontend qua nghiệm thu ngay lần đầu.

Lệch plan (không đổi hợp đồng API):
- Response dùng class riêng `UserAdminView` / `RoleOption` thay vì entity `User` (`User` bỏ field null và có field không được lộ); backend tự validate định dạng; `list` trả `new Page<>(total, page, views)`.
- TC-24 đánh số TC-45 trong file a11y chung. TC-02 phân trang dùng 4 tài khoản cùng tên duy nhất vì tổng toàn bảng đổi khi test khác chạy song song; TC-04 kiểm `userCount` ≥ trước + 1 vì lý do tương tự.
- Danh sách tự dựng bảng như `/admin/orders` thay vì `DataTableAdvanced` (bộ lọc nằm trên URL). Cột thao tác để `<th>` không chữ, có `aria-label="Actions"`.
- Interceptor axios toast nguyên văn lỗi `LOCK_ACCOUNT`: ngoại lệ có chủ đích của quy tắc "axios không toast" (plan §6.5).
- `ErrorCode.DUPLICATED_USER` thêm dấu chấm cuối; không test nào dùng chuỗi cũ.

Lỗi đã biết: từ khoá tìm kiếm không escape `%` / `_` trong `LIKE` (giống các repository khác).

Việc còn lại: ép đổi mật khẩu ở lần đăng nhập đầu (`first_time = 1` đã lưu, chưa dùng), admin đặt lại mật khẩu, nhật ký thao tác, visual test cho `/admin/users`.
