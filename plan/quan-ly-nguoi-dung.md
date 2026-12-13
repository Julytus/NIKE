---
title: Quản lý người dùng — danh sách tài khoản, tạo tài khoản nhân viên, gán chức vụ (phân quyền), khoá / mở khoá có hiệu lực ngay
slug: quan-ly-nguoi-dung
status: done # draft → approved → in-progress → done | blocked
dot: plan/thiet-ke-giay.md §2 (quản trị phân quyền bằng role + permission + resource), §9 nhóm 3 "Quản trị" (lát mới 3.4, người dùng yêu cầu 13/12/2026); CLAUDE.md "Phân quyền quản trị bằng role + permission + resource (cấp qua migration)"
module_be: authenticate   # authenticate.service.auth.UserAdminService + controller.auth.UserAdminController (cùng chỗ Role / Permission); sửa JwtAuthenticationFilter
resource_code: USER
created: 2026-12-13
approved: 2026-12-13
---

# Quản lý người dùng

## 1. Mục tiêu và phạm vi

Quản trị viên vào `/admin/users` để xem mọi tài khoản (nhân viên và khách), tìm theo tên / email / số điện thoại, lọc theo chức vụ và trạng thái. Từ đây có thể tạo tài khoản nhân viên, đổi chức vụ (cách gán quyền cho một người) và khoá / mở khoá tài khoản. Tài khoản bị khoá bị chặn **ngay ở request kế tiếp**, kể cả khi access token còn hạn. Hiện access token sống khoảng 20 ngày (`jwt.expired-in`), nên nếu chỉ chặn ở lúc đăng nhập thì khoá gần như không có tác dụng.

Phần "phân quyền" đã có sẵn: trang chức vụ (`/admin/roles`) và ma trận quyền (`/admin/permissions`). Lát này nối nó với con người: chọn chức vụ cho từng tài khoản, đồng thời chặn leo thang quyền.

| Có làm | Không làm (để plan khác) |
|---|---|
| V7: resource `USER` (uri `/user/`, VIEW / ADD / UPDATE, module `SYSTEM`) | Xoá tài khoản (tài khoản gắn với đơn hàng, yêu thích; thay bằng khoá) |
| `GET /user/list` (tìm, lọc chức vụ / trạng thái, phân trang), `GET /user/role-options` | Admin đặt lại mật khẩu, gửi email mời / kích hoạt |
| `POST /user/create` (tài khoản nhân viên, có mật khẩu), `POST /user/update/{id}` (tên, SĐT, chức vụ) | Sửa email, ảnh đại diện, nhật ký thao tác (audit log) |
| `POST /user/status/{id}` (khoá / mở khoá): thu hồi refresh token, xoá cache, chặn ngay ở filter | Nhiều chức vụ cho một tài khoản (giữ 1 `role_id` như hiện tại) |
| Chặn leo thang quyền: không tự đổi chức vụ / tự khoá; chỉ operator mới quản lý tài khoản operator | Trang chi tiết từng người (xem đơn của họ ở `/admin/orders?keyword=<email>`) |
| `/admin/users`: bảng, bộ lọc trên URL, dialog "Add User" / "Edit User", khoá có xác nhận; mục "Users" ở sidebar | Đổi ma trận quyền / trang chức vụ có sẵn |
| Khách / nhân viên bị khoá: tự đăng xuất ở request kế tiếp, toast lỗi; đăng nhập báo "This account has been locked" | |

## 2. Tác nhân và phân quyền

| Tác nhân | Quyền (resource `USER`, uri `/user/`) | Ghi chú |
|---|---|---|
| Operator (`admin@nike.local`, chức vụ `is_operator = 1`) | VIEW, ADD, UPDATE (toàn quyền) | Là người duy nhất được tạo / sửa / khoá tài khoản **có chức vụ operator** và gán chức vụ operator |
| Chức vụ được cấp `USER` | theo cấp | Không thấy chức vụ operator trong ô chọn; hàng của tài khoản operator không có menu thao tác; API trả 403 "Only administrators can manage administrator accounts." |
| Chỉ có VIEW | VIEW | Thấy bảng, không có nút "Add User" và menu dòng |
| `noaccess@nike.local`, khách | — | API 403 "You don't have permission to perform this action. Path: /user/, Action: VIEW"; `/admin/users` hiện "Access Denied" như các trang quản trị khác |
| Chưa đăng nhập | — | 401 "Please sign in" |

`/user/info`, `/user/update-password`, `/user/authenticate` có sẵn chỉ cần token / công khai, không kiểm `USER`, giữ nguyên.

## 3. Luồng nghiệp vụ

**Luồng chính: tạo tài khoản nhân viên và cấp quyền**
1. Quản trị mở `/admin/users`: bảng 10 dòng mới nhất (id giảm dần), có ô tìm, lọc "All roles" / "All statuses".
2. Bấm "Add User", nhập họ tên, email, SĐT (tuỳ chọn), chọn chức vụ, mật khẩu tạm, rồi bấm "Create User".
3. BE kiểm quyền ADD → kiểm dữ liệu → kiểm luật operator → lưu `user_app` (bcrypt, `active = 1`, `has_password = 1`, `first_time = 1`) → trả tài khoản. Toast "User created", bảng tải lại.
4. Nhân viên đăng nhập `/login` bằng mật khẩu tạm, thấy đúng các mục sidebar theo quyền của chức vụ.

**Luồng thay thế**
- A1 (đổi chức vụ): menu dòng → "Edit" → đổi "Role" → "Save Changes". BE cập nhật `role_id`, **xoá cache user** → request kế tiếp của người đó dùng quyền mới, không cần đăng nhập lại. Toast "User updated".
- A2 (khoá): menu dòng → "Lock Account" → hộp xác nhận "Lock this account?" → "Lock Account". BE đặt `active = 0`, xoá mọi refresh token, xoá cache user. Badge đổi sang "Locked", toast "Account locked".
- A3 (mở khoá): menu dòng → "Unlock Account" (không hỏi lại). `active = 1`, toast "Account unlocked". Người đó đăng nhập lại được.
- A4 (lọc / tìm): đổi ô tìm, chức vụ, trạng thái, trang → URL `?keyword=&roleId=&status=&page=` đổi; F5 hay Back giữ đúng bộ lọc.

**Ngoại lệ**
- E1 (người bị khoá đang dùng web): request có token kế tiếp (trừ đường `/…/public/…`) trả 403 "This account has been locked" (`errorCode` "LOCK_ACCOUNT"). FE đăng xuất phiên, toast nguyên văn message. Ở khu quản trị thì chuyển `/login`, ở cửa hàng thì ở lại trang với trạng thái chưa đăng nhập. Refresh token trả 401 "Your session has expired. Please sign in again." (có sẵn).
- E2 (người bị khoá đăng nhập lại): đúng mật khẩu → 403 "This account has been locked"; sai mật khẩu → 400 "Incorrect email or password." như cũ, để không lộ tài khoản nào đang bị khoá.
- E3 (tự đổi chức vụ / tự khoá): 400 "You can't change your own role." / "You can't lock your own account."; giao diện ẩn sẵn các thao tác này ở hàng của mình.
- E4 (người không phải operator đụng tới operator): gán chức vụ operator, sửa hoặc khoá tài khoản operator → 403 "Only administrators can manage administrator accounts."
- E5 (dữ liệu sai, email / SĐT trùng, chức vụ không có): 400 đúng message §5.6, dialog giữ nguyên dữ liệu đã nhập.
- E6 (id không có): 404 "Account not found."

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
  K->>BE: request bất kỳ có token (vd GET /shop-order/my-list)
  BE->>C: getUserById (miss → đọc DB: active 0)
  BE-->>K: 403 "This account has been locked" (errorCode LOCK_ACCOUNT)
  K->>K: FE đăng xuất + toast
```

## 4. Cơ sở dữ liệu

Migration: `V7__user_admin.sql`, chỉ thêm dữ liệu, chạy lại không lỗi (`INSERT … WHERE NOT EXISTS` như V5).

| Bảng | Nội dung | Ghi chú |
|---|---|---|
| `resource` | "User Management", code `USER`, uri `/user/`, actions `["VIEW", "ADD", "UPDATE"]`, description "Staff and customer accounts, roles and lock status", module `SYSTEM` | Không có DELETE (không xoá tài khoản) |

Không thêm cột: dùng `user_app.active` (1 = hoạt động, 0 = khoá), `role_id`, `regis_date` có sẵn. Unique có sẵn: `user_app_email_uindex`, `user_app_phone_uindex` (bắt `DuplicateKeyException` khi hai request tạo cùng lúc). Không cần index mới: bảng nhỏ, `LIKE '%…%'` quét toàn bảng chấp nhận được.

## 5. Hợp đồng API (cố định — nguồn sự thật cho cả BE và FE)

Mọi response bọc `{ "code", "message", "result" }`. Dạng một tài khoản (`UserAdminView`, dùng chung cho list / create / update / status):

```json
{
  "id": 42, "name": "Linh Tran", "email": "linh.tran@nike.local", "phone": "0901234567",
  "roleId": 2, "roleName": "No Access", "isOperator": 0, "active": 1,
  "regisDate": "2026-12-13T09:15:00"
}
```

Không bao giờ trả `password`, `plainPassword`, `token`.

### 5.1 `GET /api/user/list` — VIEW

Query: `keyword` (trim; LIKE không phân biệt hoa thường trên `name`, `email`, `phone`), `roleId` (số; không có chức vụ đó → 0 dòng), `status` (`ACTIVE` | `LOCKED`; giá trị khác → 0 dòng), `page` (mặc định 1), `limit` (mặc định 10, tối đa 100). Sắp `id` giảm dần.

`GET /api/user/list?keyword=khach1&page=1&limit=10` → `result`:
```json
{ "total": 1, "page": 1, "items": [ { "id": 4, "name": "Customer One", "email": "khach1@nike.local", "phone": null,
  "roleId": 3, "roleName": "Customer", "isOperator": 0, "active": 1, "regisDate": "2026-11-20T08:00:00" } ] }
```

### 5.2 `GET /api/user/role-options` — VIEW

Mọi chức vụ, sắp theo `name`, kèm số tài khoản (dùng cho ô lọc và ô chọn "Role"; người chỉ có `USER` mà không có `ROLE` vẫn gọi được):
```json
[ { "id": 1, "name": "Administrator", "isOperator": 1, "isDefault": 0, "userCount": 1 },
  { "id": 3, "name": "Customer", "isOperator": 0, "isDefault": 1, "userCount": 4 },
  { "id": 2, "name": "No Access", "isOperator": 0, "isDefault": 0, "userCount": 1 } ]
```

### 5.3 `POST /api/user/create` — ADD

```json
{ "name": "Linh Tran", "email": "Linh.Tran@nike.local ", "phone": "090 123 4567", "roleId": 2, "plainPassword": "Staff@2026" }
```
Chuẩn hoá: `name` trim; `email` trim + chữ thường; `phone` bỏ khoảng trắng / `.` / `-`, rỗng → `null`. Lưu `password` bcrypt, `has_password = 1`, `active = 1`, `first_time = 1`. Trả `UserAdminView` (ví dụ đầu mục 5).

Thứ tự kiểm: quyền ADD → `name` → `email` → `phone` → `roleId` → `plainPassword` → luật operator (§5.5) → trùng email → trùng SĐT.

### 5.4 `POST /api/user/update/{id}` — UPDATE

```json
{ "name": "Linh Tran", "phone": null, "roleId": 4 }
```
Ba field đều bắt buộc gửi (FE gửi đủ từ dialog); `email` nếu gửi thì **bỏ qua** (không đổi email). Kiểm: quyền UPDATE → có tài khoản (404) → validate như 5.3 → đổi `roleId` của chính mình (400) → luật operator → trùng SĐT. Đổi xong xoá cache user. Trả `UserAdminView`.

### 5.5 `POST /api/user/status/{id}` — UPDATE

```json
{ "active": 0 }
```
`active` chỉ nhận 0 / 1, khác → 400 "Invalid request". Kiểm: có tài khoản (404) → chính mình (400, chỉ khi `active = 0`) → luật operator. Khoá: `active = 0`, `refreshTokenRepository.deleteByUserId`, xoá cache. Mở: `active = 1`, xoá cache. Đặt lại đúng trạng thái đang có vẫn 200 (idempotent). Trả `UserAdminView`.

**Luật operator** (người gọi không phải operator): 403 nếu chức vụ đích (`roleId` gửi lên) là operator, **hoặc** tài khoản đang sửa / khoá có chức vụ operator. Người gọi là operator thì bỏ qua luật này. Luật "không tự đổi chức vụ / tự khoá" áp dụng cho mọi người, kể cả operator, nên luôn còn ít nhất một operator hoạt động.

**Chặn tài khoản bị khoá ở filter** (sửa `JwtAuthenticationFilter`): sau khi lấy được principal từ token ở đường **không công khai**, gọi `userService.getUserById(id)` (có cache). `active ≠ 1` → `HttpResponseUtils.writeError(…, ErrorCode.LOCK_ACCOUNT)`. `writeError(ErrorCode)` thêm field `errorCode` = tên enum (body hiện chỉ có `path`, `message`, `code`). Đường công khai có token của người bị khoá: coi như không đăng nhập (bỏ principal), không báo lỗi. API key giữ nguyên.

### 5.6 Lỗi nghiệp vụ

| Tình huống | HTTP | Message (tiếng Anh, FE hiện nguyên văn) |
|---|---|---|
| Thiếu token | 401 | Please sign in |
| Thiếu quyền | 403 | You don't have permission to perform this action. Path: /user/, Action: VIEW (ADD / UPDATE) |
| Tài khoản bị khoá gọi API có token | 403 | This account has been locked |
| `name` rỗng | 400 | Please enter a full name. |
| `name` > 100 ký tự | 400 | Name must be at most 100 characters. |
| `email` rỗng / sai định dạng / > 255 | 400 | Please enter a valid email address. |
| `email` đã có | 400 | This email is already registered. |
| `phone` không khớp `^0\d{9}$` (khi có) | 400 | Enter a valid 10-digit phone number starting with 0. |
| `phone` đã có ở tài khoản khác | 400 | This phone number is already registered. |
| `roleId` thiếu / không có | 400 | Please choose a valid role. |
| `plainPassword` < 8 hoặc > 72 ký tự | 400 | Password must be 8 to 72 characters. |
| Đổi chức vụ của chính mình | 400 | You can't change your own role. |
| Tự khoá | 400 | You can't lock your own account. |
| Không phải operator mà đụng tới operator | 403 | Only administrators can manage administrator accounts. |
| `id` không có | 404 | Account not found. |
| `active` khác 0 / 1, body sai | 400 | Invalid request |

`ErrorCode.DUPLICATED_USER` hiện là "This phone number is already registered" (thiếu dấu chấm) → sửa thành có dấu chấm. Grep cho thấy chưa test nào khẳng định chuỗi cũ; phiên A grep lại `automation/` và `frontend/` trước khi đổi.

## 6. Giao diện (chuỗi cố định — test E2E chọn theo đúng các chuỗi này)

### 6.1 Sidebar và trang

- Sidebar nhóm **"System"**, mục đầu **"Users"** (icon `Users`, url `/admin/users`, code `USER`), đứng trước "Roles". Chỉ hiện khi có VIEW `USER`.
- Route `/admin/users`, `<title>` **"Users | Nike Admin"**, bọc `AdminPermissionGuard code="USER"`.
- H1 **"Users"**, dòng phụ **"Manage staff and customer accounts, their roles and access."**
- Hàng công cụ: ô tìm placeholder **"Search by name, email or phone..."** (debounce 300 ms); Select lọc chức vụ **"All roles"** + tên các chức vụ (kèm số tài khoản, vd "Customer (4)"); Select trạng thái **"All statuses"** / **"Active"** / **"Locked"**; nút đen **"Add User"** (chỉ khi có ADD).
- URL: `?keyword=&roleId=&status=ACTIVE|LOCKED&page=` (zod `.catch` bỏ khoá sai, như `admin-order-search.ts`); đổi bộ lọc đưa `page` về 1.

### 6.2 Bảng

| Cột | Nội dung |
|---|---|
| **Name** | tên; hàng của chính mình thêm chữ xám **"(You)"** |
| **Email** | email |
| **Phone** | SĐT hoặc "—" |
| **Role** | tên chức vụ; chức vụ operator thêm badge **"Full access"** |
| **Status** | badge **"Active"** (xanh) / **"Locked"** (xám đậm), testid `user-status-<id>` |
| **Joined** | `regisDate` dạng `Dec 13, 2026` |
| (cuối) | nút `⋯` `aria-label="Actions for <email>"`: **"Edit"**, **"Lock Account"** hoặc **"Unlock Account"** |

- Menu dòng ẩn hẳn khi: không có UPDATE; hoặc người xem không phải operator mà hàng là tài khoản operator. Hàng của chính mình: menu chỉ có "Edit".
- Rỗng: **"No users found."**; lỗi tải: `AdminListError` có sẵn; đang tải: skeleton của `DataTableAdvanced`. Phân trang dưới bảng như `/admin/orders`.

### 6.3 Dialog "Add User" / "Edit User"

| Label | Kiểu | Bắt buộc | Validate client (cùng message §5.6) |
|---|---|---|---|
| **Full Name** | text | có | trim; rỗng / > 100 |
| **Email** | email | có | định dạng; ở "Edit User" là ô **disabled** kèm gợi ý **"Email can't be changed."** |
| **Phone Number** | tel | không | gợi ý **"Optional"**; `^0\d{9}$` sau khi bỏ khoảng trắng |
| **Role** | Select, placeholder **"Select a role"** | có | rỗng → "Please choose a valid role."; người xem không phải operator thì **không có** chức vụ operator trong danh sách. Hàng của chính mình: disabled + gợi ý **"You can't change your own role."** |
| **Password** | password (chỉ "Add User") | có | 8–72 ký tự; gợi ý **"8 to 72 characters. Share it with the user so they can sign in."** |

- Nút: **"Create User"** / **"Save Changes"** (đang gửi: **"Saving…"**), **"Cancel"**.
- Lỗi server (400 / 403): hiện nguyên văn trong dialog (vùng lỗi phía trên nút), dialog không đóng, dữ liệu giữ nguyên.
- Toast: **"User created"**, **"User updated"**.

### 6.4 Khoá / mở khoá

- "Lock Account" → `AlertDialog` tiêu đề **"Lock this account?"**, nội dung **"<name> will be signed out and won't be able to sign in until you unlock the account."**, nút đỏ **"Lock Account"** + **"Cancel"**. Xong: toast **"Account locked"**.
- "Unlock Account": gọi ngay, toast **"Account unlocked"**.
- Lỗi: toast error với message server.

### 6.5 Người bị khoá

- Interceptor `axiosInstance`: response 403 có `errorCode === "LOCK_ACCOUNT"` → `logout()` (xoá token, giữ giỏ hàng localStorage) + `toast.error("This account has been locked")` (mỗi phiên chỉ một lần, tránh nhiều request cùng lúc bắn nhiều toast). Khu quản trị chuyển `/login` như khi hết phiên.
- `/signin` và `/login`: lỗi đăng nhập hiện message server, nên "This account has been locked" hiện ở đúng chỗ lỗi hiện có (không đổi code nếu đã hiện nguyên văn; phiên B kiểm).

### 6.6 Mobile

Bảng cuộn ngang như các trang quản trị khác; dialog rộng hết màn trừ lề.

## 7. Việc spec nghiệm thu + backend (Claude, phiên A)

### 7.1 Spec nghiệm thu (viết trước khi code)

1. `automation/api/UserAdminApi.js` (`list`, `roleOptions`, `create(Ok)`, `update(Ok)`, `setStatus(Ok)`), thêm vào `api/index.js` khoá `userAdmin`; `data/user-admin.js` (chuỗi §5.6 / §6, mật khẩu mẫu); `data/user-invalid.json` (TC-05).
2. `utils/accounts.js`: `newStaff(api, testInfo, { roleId })` (tạo bằng `userAdmin.create` qua admin, trả `{ id, email, password, …login }`). Mọi test khoá / đổi chức vụ **chỉ dùng tài khoản do test tạo**, không đụng `khach1`, `noaccess`, `admin`.
3. Chức vụ tạm cho TC-10 / TC-22 / TC-23: `RoleApi.create` (tiền tố tự dọn có sẵn) + `PermissionApi.updateOk`; `afterAll` chuyển tài khoản của test về "No Access" (id 2) trước khi `deleteAuto`, vì chức vụ còn người dùng thì không xoá được.
4. Page object `AdminUserListPage.js` (bộ lọc, hàng theo email, menu dòng, dialog, AlertDialog), fixture `adminUserListPage`; `data/admin-routes.json` thêm `{ "path": "/admin/users", "heading": "Users", "title": "Users | Nike Admin" }` (tieng-anh-cua-hang TC-19 quét chữ có dấu).
5. Spec: `tests/api/quan-ly-nguoi-dung.api.spec.js` (TC-01 → TC-12, pha thường), `tests/admin/quan-ly-nguoi-dung.spec.js` (TC-17 → TC-23), a11y TC-24 trong `tests/a11y/kiem-thu-giao-dien.spec.js`.

### 7.2 Backend (module `authenticate`)

1. `V7__user_admin.sql` (§4) → `sh scripts/ai/backend-restart.sh` (Flyway v7). Không đổi schema nên không sinh lại jOOQ.
2. `base/.../ErrorCode.java`: `DUPLICATED_USER` thêm dấu chấm (§5.6). `HttpResponseUtils.writeError(response, request, ErrorCode)` thêm `errorCode` vào body.
3. `entity/.../auth/UserAdminView.java` (record / `@Data` chỉ gồm field §5, không có mật khẩu) và `RoleOption` (`id`, `name`, `isOperator`, `isDefault`, `userCount`). Đây là hình dạng response trả cho client, không phải DTO request: request dùng `User` có sẵn (`name`, `email`, `phone`, `roleId`, `plainPassword`, `active`).
4. `UserRepository`: `listAdmin(keyword, roleId, status, offset, limit)` + `countAdmin(...)` (join `role`), `existsEmail(email)`, `existsPhone(phone, excludeId)`, `insertStaff(User)`, `updateProfile(id, name, phone, roleId)`, `setActive(id, active)`. `RoleRepository.listOptions()` (LEFT JOIN đếm user, GROUP BY).
5. `UserAdminService`: `list`, `roleOptions`, `create`, `update`, `setStatus`. Validate theo thứ tự §5.3 / §5.4; luật operator (`actor.isOperator` lấy từ `checkPermission` trả về) gom vào hàm `checkOperatorRule(actor, targetRoleId, currentTargetRoleIsOperator)`; bắt `DuplicateKeyException` → message trùng email / SĐT. Sau update / status: `authCache.invalidate(CacheKeyFactory.authUser(id))` (đổi `evictAuthUser` của `UserService` thành public hoặc gọi qua `UserService`).
6. `UserAdminController` (`URI = "/user/"`, `extends BaseController`): 5 endpoint §5, `checkPermission` đầu mỗi hàm, rồi gọi service.
7. `JwtAuthenticationFilter`: chặn tài khoản bị khoá (§5.5). Filter đã có `UserService` qua DI hay chưa thì phiên A xem; nếu chưa thì inject (bean có sẵn).
8. Unit test: `UserAdminServiceTest` (TC-13 → TC-15), `JwtAuthenticationFilterTest` (TC-16).
9. Nghiệm thu phiên A: `mvn -q -Djooq.codegen.skip=true -pl authenticate,business,app -am test`, restart, spec API của lát xanh, `pnpm test:api` 3 pha xanh (lát này đổi filter dùng chung, nên phải chạy cả bộ).

## 8. Việc frontend (Claude, phiên B)

1. `lib/types/user-admin.ts` (`UserAdminDTO`, `RoleOptionDTO`, request), `lib/axios/user-admin.ts`, `lib/tanstack/options/user-admin.ts` (query list / role-options, mutation create / update / status; xong thì invalidate cả list lẫn role-options vì `userCount` đổi).
2. `lib/admin-user-search.ts` (zod như `admin-order-search.ts`).
3. `routes/admin/users.tsx` + `components/admin/user/`: `columns.tsx`, `user-filters.tsx`, `user-dialog.tsx` (Add / Edit dùng chung, theo khuôn `role-dialog.tsx` + `form-dialog`), `user-row-actions.tsx`, `user-lock-dialog.tsx` (dùng `alert-dialog`), `user-status-badge.tsx`.
4. Sidebar: `SYSTEM_ITEMS` thêm `{ code: "USER", title: "Users", url: "/admin/users", icon: Users }` đứng đầu.
5. `lib/axios/instance.ts`: nhánh 403 `LOCK_ACCOUNT` (§6.5); khoá cờ "đã báo" để chỉ toast một lần.
6. `pnpm api:types` nếu script sinh type từ OpenAPI có sẵn; đối chiếu với type tay.
7. Nghiệm thu phiên B: `pnpm build`, `pnpm lint`; spec UI có giao diện (`--headed`, slowMo 400) + chụp ảnh tài liệu; a11y TC-24; smoke `api` + `chromium` + `mobile-chrome`.

Component shadcn dùng: có sẵn trong `components/ui/`: `dialog`, `form-dialog`, `alert-dialog`, `select`, `input`, `field`, `label`, `badge`, `dropdown-menu`, `table`, `button`, `skeleton`, `sonner`. Không cần `shadcn add`.

## 9. Test case

"Tài khoản mới" = tài khoản do chính test tạo (`newCustomer` có sẵn hoặc `newStaff` mới); không khoá / đổi chức vụ tài khoản dùng chung. Mọi TC ở pha thường (không đổi tồn kho).

| ID | Loại | Mô tả | Tiền điều kiện | Bước | Kết quả mong đợi |
|---|---|---|---|---|---|
| TC-01 | api | Danh sách + tìm `@smoke` | dữ liệu seed | admin `list`; `list?keyword=khach1`; `list?keyword=KHACH1`; `list?keyword=0900000000` | lần 1: `total` ≥ 5, `items` sắp `id` giảm dần, mỗi item đủ 9 khoá §5 và **không** có `password` / `plainPassword`; `khach1`: 1 dòng, email "khach1@nike.local", `roleName` "Customer"; chữ hoa ra cùng kết quả; theo SĐT ra `admin@nike.local` |
| TC-02 | api | Lọc chức vụ / trạng thái / phân trang | 1 tài khoản mới bị khoá (qua `setStatus`) | `list?roleId=1`; `list?roleId=999`; `list?status=LOCKED&keyword=<email>`; `list?status=ACTIVE&keyword=<email>`; `list?status=FOO`; `list?limit=2&page=2` | `roleId=1`: mọi dòng `roleName` "Administrator", có id 1; 999 → 0 dòng; LOCKED → 1 dòng `active` 0; ACTIVE → 0 dòng; FOO → 0 dòng; `limit=2`: 2 dòng, `page` 2, `total` bằng `total` không phân trang |
| TC-03 | api | `role-options` | seed | gọi | đủ 3 chức vụ seed, sắp theo `name`; Administrator `isOperator` 1; Customer `isDefault` 1, `userCount` ≥ 3; `userCount` của No Access ≥ 1 |
| TC-04 | api | Tạo tài khoản nhân viên `@smoke` | — | `create` với email có chữ hoa + khoảng trắng, SĐT "090 xxx xxxx" (ngẫu nhiên, không trùng), `roleId` 2; đăng nhập bằng email chữ thường + mật khẩu | 200; `email` chữ thường đã trim, `phone` 10 số liền, `roleName` "No Access", `active` 1; `/user/authenticate` 200; `/account/me` của người mới đúng tên; `role-options` No Access `userCount` tăng 1 |
| TC-05 | api | Validate tạo (data-driven, `data/user-invalid.json`) | — | 11 ca: `name` rỗng; `name` 101 ký tự; email "abc"; email `admin@nike.local`; SĐT "12345"; SĐT "0900000000"; `roleId` thiếu; `roleId` 999; mật khẩu 7 ký tự; mật khẩu 73 ký tự; body `[]` | đúng HTTP + message §5.6 từng ca (ca cuối 400 "Invalid request" hoặc "Malformed request body" — ghi đúng chuỗi thật ở phiên A, §12); `list?keyword=` với email của các ca hợp lệ khác → 0 dòng (không tạo dở) |
| TC-06 | api | Đổi chức vụ có hiệu lực ngay | tài khoản mới chức vụ No Access, giữ token T | T gọi `GET /product/list` (VIEW `PRODUCT`); admin `update` sang chức vụ tạm có VIEW `PRODUCT`; T gọi lại; admin đổi về No Access; T gọi lần 3 | lần 1: 403; lần 2: 200 (không đăng nhập lại); lần 3: 403. `update` trả `roleName` mới; gửi kèm `email` khác trong body → email không đổi |
| TC-07 | api | 404 + sửa SĐT trùng | tài khoản mới | `update/999999`; `status/999999`; `update` tài khoản mới với SĐT "0900000000" | 404 "Account not found." × 2; 400 "This phone number is already registered." |
| TC-08 | api | Khoá / mở khoá chặn ngay | tài khoản khách mới (đăng nhập: access A, refresh R) | admin `status {active:0}`; A gọi `/account/me` và `/shop-order/my-list`; A gọi `GET /product/public/list`; đổi R; đăng nhập đúng mật khẩu; đăng nhập sai mật khẩu; khoá lần 2; `status {active:1}`; đăng nhập lại; `status {active:2}` | `/account/me`, `my-list`: 403 "This account has been locked", body `errorCode` "LOCK_ACCOUNT"; đường public: 200 (như khách vãng lai); refresh: 401 "Your session has expired. Please sign in again."; đúng mật khẩu: 403 "This account has been locked"; sai: 400 "Incorrect email or password."; khoá lần 2: 200 `active` 0; mở khoá → đăng nhập 200; `active` 2 → 400 "Invalid request" |
| TC-09 | api | Tự bảo vệ | admin (id 1) | `update/1` `roleId` 2; `status/1 {active:0}`; `update/1` đổi tên "Administrator QA" + giữ `roleId` 1, rồi đổi lại "Administrator" | 400 "You can't change your own role."; 400 "You can't lock your own account."; đổi tên 200 (trả lại tên cũ ở cuối test) |
| TC-10 | api | Luật operator | chức vụ tạm "QA User Manager" có `USER` VIEW / ADD / UPDATE; nhân viên M thuộc chức vụ đó | M: `list`; `role-options`; `create` `roleId` 1; `create` `roleId` 2; `update/1` đổi tên; `status/1 {active:0}`; `update/<tài khoản mới>` `roleId` 1 | `list`, `role-options` 200; `create` `roleId` 1 → 403 "Only administrators can manage administrator accounts."; `roleId` 2 → 200; sửa / khoá id 1 → 403 cùng message; nâng tài khoản mới lên `roleId` 1 → 403 |
| TC-11 | api | Quyền + chưa đăng nhập | — | `noaccess`: `list`, `create`, `update/4`, `status/4`; `khach1`: `list`; không token: `list`; token sai: `list` | lần lượt 403 với `Action: VIEW`, `ADD`, `UPDATE`, `UPDATE` (Path `/user/`); khach1 403 VIEW; 401 "Please sign in"; 401 "Invalid or tampered token" |
| TC-12 | api | Resource `USER` + hồi quy `/user/*` có sẵn | — | admin `GET /resource/list?keyword=USER`; `khach1` `GET /user/info` | 1 dòng code `USER`, uri `/user/`, actions `["VIEW","ADD","UPDATE"]`, module "System"; `/user/info` của khách vẫn 200 (không bị resource mới chặn) |
| TC-13 | unit | `create` chuẩn hoá + băm | mock repository | `create` với email hoa / khoảng trắng, SĐT có dấu chấm | `insertStaff` nhận email thường, SĐT 10 số, `password` khớp `BCrypt.checkpw`, `active` 1; `existsEmail` true → `EMAIL_EXISTS`, không gọi insert; insert ném `DuplicateKeyException` trên index email → cùng message |
| TC-14 | unit | `setStatus` | mock | khoá id 7; khoá chính mình; mở khoá id 7 | khoá: `setActive(7,0)`, `deleteByUserId(7)`, `invalidate(authUser(7))` đúng 1 lần; chính mình: 400 "You can't lock your own account.", không gọi repository; mở khoá: không xoá refresh token |
| TC-15 | unit | Luật operator (bảng quyết định) | mock | 6 ca: actor operator × đích operator / không; actor thường × (gán operator, sửa tài khoản operator, sửa tài khoản thường) | chỉ 3 ca actor thường đụng operator ném 403; 3 ca còn lại đi tiếp |
| TC-16 | unit | Filter chặn tài khoản khoá | `JwtAuthenticationFilter`, mock `JWTService` / `UserService` | token hợp lệ của user `active` 0 tới `/account/me`; cùng token tới `/product/public/list`; user `active` 1 | 403, body có `errorCode` "LOCK_ACCOUNT", không gọi `filterChain`; public: gọi `filterChain` **không** có principal; active: gọi `filterChain` có principal |
| TC-17 | e2e | Trang danh sách + bộ lọc trên URL `@smoke` | admin đăng nhập | mở `/admin/users`; gõ "khach1"; F5; chọn "Administrator" ở lọc chức vụ; chọn "Locked"; Back | sidebar nhóm "System" có "Users" đứng trước "Roles"; H1 "Users", 6 cột §6.2; sau khi gõ: 1 dòng `khach1@nike.local`, URL có `keyword=khach1`, F5 giữ; lọc chức vụ: mọi dòng cột Role "Administrator", có badge "Full access"; Locked + khach1: "No users found."; Back bỏ `status` khỏi URL |
| TC-18 | e2e | Tạo tài khoản bằng dialog | admin | "Add User" → bấm "Create User" khi để trống → điền đủ với email `admin@nike.local` → sửa email mới hợp lệ, chọn "No Access" → "Create User" | trống: hiện "Please enter a full name.", "Please enter a valid email address.", "Please choose a valid role.", "Password must be 8 to 72 characters."; email trùng: "This email is already registered." trong dialog, dữ liệu giữ nguyên; thành công: toast "User created", tìm email thấy 1 dòng Role "No Access", Status "Active" |
| TC-19 | e2e | Sửa tài khoản | tài khoản mới (API) | menu dòng → "Edit" → đổi tên + chọn chức vụ "Customer" → "Save Changes" | ô Email disabled + "Email can't be changed."; toast "User updated"; dòng đổi tên + Role "Customer"; lọc "Customer (n)" số tăng |
| TC-20 | e2e | Khoá → người dùng bị đăng xuất → mở khoá | khách mới đăng nhập ở context B (cửa hàng, trang `/`) | admin (context A): tìm email → "Lock Account" → kiểm hộp xác nhận → "Lock Account"; B mở `/orders`; B đăng nhập lại ở `/signin`; A: "Unlock Account"; B đăng nhập lại | hộp: "Lock this account?" + "<tên> will be signed out and won't be able to sign in until you unlock the account."; toast "Account locked", badge "Locked"; B: toast "This account has been locked", header về trạng thái chưa đăng nhập; đăng nhập: "This account has been locked"; mở khoá: toast "Account unlocked", badge "Active"; B đăng nhập được |
| TC-21 | e2e | Hàng của chính mình | admin | tìm "admin@nike.local"; mở menu dòng; "Edit" | tên có "(You)"; menu chỉ có "Edit" (không có "Lock Account"); ô Role disabled + "You can't change your own role." |
| TC-22 | e2e | Quyền trên giao diện | `noaccess`; chức vụ tạm chỉ có `USER` VIEW + nhân viên V | `noaccess` mở `/admin/users`; V mở `/admin/users` | `noaccess`: "Access Denied", sidebar không có "Users"; V: thấy bảng, không có "Add User", không có nút `⋯` ở mọi dòng |
| TC-23 | e2e | Người quản lý không phải operator | nhân viên M (chức vụ tạm như TC-10) | M mở `/admin/users` → "Add User" → mở ô Role; tìm "admin@nike.local" | danh sách Role không có "Administrator"; dòng admin không có nút `⋯`; tạo tài khoản "No Access" thành công |
| TC-24 | e2e | A11y `@a11y` | `chromium` + `mobile-chrome` | quét axe `/admin/users` (bảng có dữ liệu) và khi dialog "Add User" mở | 0 vi phạm WCAG 2.1 AA mới |

Ánh xạ: §5.1 → TC-01, 02, 17; §5.2 → TC-03, 23; §5.3 → TC-04, 05, 10, 13, 18; §5.4 → TC-06, 07, 09, 10, 19; §5.5 → TC-08, 09, 10, 14, 16, 20; luật operator → TC-10, 15, 23; quyền → TC-11, 22; E1/E2 → TC-08, 16, 20; E3 → TC-09, 21.

## 10. Tiêu chí hoàn thành

- [x] Mọi TC ở §9 pass; `pnpm test:api` 3 pha xanh (filter dùng chung đã đổi); smoke `api` + `chromium` + `mobile-chrome` xanh; `@a11y` xanh
- [x] `mvn test` (authenticate, business, app), `pnpm build`, `pnpm lint`, `pnpm check:tags` xanh
- [x] Có `docs/chuc-nang/quan-ly-nguoi-dung.md`

## 11. Rủi ro / câu hỏi mở

1. **Chặn ở filter mỗi request**: thêm một lần đọc cache user mỗi request có token (Caffeine, cache miss mới đọc DB). Chấp nhận? Không chặn ở filter thì người bị khoá vẫn mua hàng được tới ~20 ngày (hạn access token).
2. **Liệt kê cả khách hàng** trong `/admin/users` (khoá được khách gian lận) hay chỉ nhân viên? Đề xuất: cả hai, lọc "Customer" khi cần.
3. **Mật khẩu tạm do quản trị đặt** và đưa tay cho nhân viên. Chưa ép đổi mật khẩu ở lần đăng nhập đầu (`first_time = 1` đã lưu, chưa dùng). Cần ép đổi không? Đề xuất: không, để lát khác.
4. **Không thêm visual test** (`admin-users.png`) để làm nhanh; chỉ a11y. Cần visual thì thêm TC-25 theo khuôn TC-44.
5. Lát này chưa có trong `plan/thiet-ke-giay.md` §9: thêm dòng **3.4 `quan-ly-nguoi-dung`** khi cook (phiên A ghi §12).
6. **Thứ tự với `tai-lieu-kiem-thu` (4.4)**: cook lát này trước để ma trận truy vết và báo cáo kết quả có luôn số liệu của nó.

## 12. Nhật ký thực hiện (do /cook và /doc-chuc-nang ghi — nối các phiên A/B/C)

| Thời điểm | Sự kiện |
|---|---|
| 2026-12-13 | Lập plan (draft). Đã có sẵn: role / permission / resource / module + trang quản trị; `user_app.active`, `ErrorCode.LOCK_ACCOUNT`, đăng nhập báo khoá khi đúng mật khẩu, refresh từ chối user khoá, `checkPermission` chặn user khoá. Thiếu: API + trang quản lý tài khoản, chặn user khoá ở API khách (filter chỉ kiểm token). Migration tiếp theo V7 |
| 2026-12-13 | Duyệt plan. Phiên A bắt đầu: status in-progress. Preflight: MySQL / MinIO healthy, backend :9500 200. File bẩn có sẵn (không thuộc lát): `automation/pages/AdminProductFormPage.js`, 3 ảnh visual chromium (admin-roles, cart-empty, cart), jOOQ generated (entity/…/tables/*), `plan/tai-lieu-kiem-thu.md` (untracked) |
| 2026-12-13 | Bước 2 — spec nghiệm thu (viết trước code): `api/UserAdminApi.js` (+ `api/index.js` khoá `userAdmin`), `data/user-admin.js`, `data/user-invalid.json` (11 ca), `utils/accounts.js` `newStaff`, `utils/roles.js` (`tempRole` / `resourceOf`: chức vụ tạm `AUTO-…` tự dọn, chỉ xoá đúng chức vụ của mình — không dùng `deleteAuto` vì xoá cả chức vụ của test song song), `pages/AdminUserListPage.js` + fixture `adminUserListPage`, `data/admin-routes.json` thêm `/admin/users`. Spec: `tests/api/quan-ly-nguoi-dung.api.spec.js` (22 test: TC-01 → TC-12, TC-05 tách 11 ca), `tests/admin/quan-ly-nguoi-dung.spec.js` (TC-17 → TC-23, TC-22 tách a/b), a11y ở `kiem-thu-giao-dien.spec.js` đánh số **TC-45** (TC-24 đã có trong file đó, theo lệ dashboard TC-18 → TC-42). Lệch nhỏ so với §9: TC-02 phân trang tạo 4 tài khoản cùng tên duy nhất rồi `limit=2&page=2` theo tên đó (total toàn bảng đổi khi test khác tạo tài khoản song song); TC-04 `userCount` No Access ≥ trước + 1 (không đúng +1 vì song song); TC-05 ca body `[]` khẳng định "Malformed request body" (lệ các lát trước, phiên A xác nhận khi chạy). Testid FE phải có: `admin-user-row` + `data-user-email`, `user-status-<id>`, `user-dialog-error`; Select lọc `aria-label` "Filter by role" / "Filter by status" |
| 2026-12-13 | Bước 3 — backend: `V7__user_admin.sql` (resource `USER`, Flyway v7 OK); `ErrorCode.DUPLICATED_USER` thêm dấu chấm (grep FE / automation không test nào dùng chuỗi cũ); `HttpResponseUtils.writeError(ErrorCode)` thêm `errorCode`; entity `UserAdminView` (9 field, `regisDate` LocalDateTime, không bỏ null) + `RoleOption`; `UserRepository` (`listAdmin` / `countAdmin` / `existsEmail` / `existsPhone` / `updateProfile` / `setActive`), `RoleRepository.listOptions` + `RoleService.listOptions`; `UserAdminService` (validate §5.6, luật operator `checkOperatorRule`, dịch `Duplicate entry` theo tên index → trùng email / SĐT, xoá cache `authUser` sau update / status, khoá thì `revokeAll`); `UserAdminController` (`URI = "/user/"`); `JwtAuthenticationFilter` inject `UserService`, `isLocked` (cache user) → 403 LOCK_ACCOUNT ở đường cần đăng nhập, bỏ principal ở đường công khai. Lệch quy tắc `backend/AGENTS.md` có chủ đích (theo plan §5 / §7.2): (1) response class `UserAdminView` / `RoleOption` thay vì entity `User` (`User` bỏ field null + có field không được lộ); (2) backend tự validate định dạng (plan §5.6 / TC-05 yêu cầu); (3) `list` đổi `Page<User>` → `new Page<>(total, page, views)`. `limit` > 100 → 100 |
| 2026-12-13 | Bước 4 — tự review diff backend theo checklist: không lỗi cần sửa (ghi chú: `LIKE` không escape `%` / `_` trong từ khoá, giống các repository khác). Unit test: `UserAdminServiceTest` 17 (TC-13 → TC-15 + tự đổi chức vụ, 404, active 2), `JwtAuthenticationFilterTest` 3 (TC-16); `mvn test` authenticate + business + app: **123 / 123 xanh**. Restart OK. Spec API lát: **22 / 22 xanh** lần đầu (TC-05 body `[]` đúng "Malformed request body"). `pnpm test:api` 3 pha: thường **173**, stock **83**, reset **14** — xanh hết (filter đổi không làm vỡ lát cũ). Thêm dòng **3.4** vào `plan/thiet-ke-giay.md` §9 (câu hỏi mở 5). Spec UI (TC-17 → TC-23) + a11y TC-45 đã viết, chờ FE. **phiên A xong** |
| 2026-12-13 | Phiên B — frontend: `pnpm api:types` khớp type tay (`UserAdminView`, `RoleOption`, `PageUserAdminView`). File mới: `lib/types/user-admin.ts`, `lib/axios/user-admin.ts`, `lib/tanstack/options/user-admin.ts` (create / update `silentError` vì lỗi server hiện trong dialog; invalidate `admin-users` + `roles`), `lib/admin-user-search.ts`, `routes/admin/users.tsx`, `components/admin/user/` (`columns.tsx`, `user-filters.tsx`, `user-dialog.tsx`, `user-lock-dialog.tsx`, `user-status-badge.tsx`, `user-list.tsx` — bảng tự dựng như `/admin/orders`, không dùng `DataTableAdvanced` vì bộ lọc nằm trên URL). Sửa: sidebar `SYSTEM_ITEMS` thêm "Users" đầu nhóm; `lib/axios/instance.ts` nhánh 403 `LOCK_ACCOUNT` → toast nguyên văn + `endSession()`, chỉ báo một lần cho mỗi token (ngoại lệ có chủ đích của quy tắc "axios không toast", theo §6.5); `order-list.tsx` export `pageWindow` để dùng lại. Cột thao tác để `<th>` không chữ + `aria-label="Actions"` (page object lấy 6 tên cột). `/signin` đã hiện nguyên văn message server nên không đổi. Không thêm component shadcn. Sửa layout: cụm bộ lọc `flex-1` để ba ô nằm một dòng ở 1280px |
| 2026-12-13 | Sửa spec (spec sai, không phải FE sai): TC-17 lọc `td` theo chữ "Administrator" khớp cả ô Name của admin (tên tài khoản cũng là "Administrator") → đổi sang đọc đúng cột Role (`td:nth-child`), khẳng định mọi ô Role là "Administrator" và ô đầu có "Full access", đúng ý §9 |
| 2026-12-13 | Bước 6–7 — `pnpm build` xanh, `pnpm lint` 0 error (1 warning cũ `data-table-advanced`); automation `pnpm lint` 0 error. Spec UI lát **12 / 12** (headless, rồi `--headed` slowMo 400 xanh lần đầu), a11y TC-45 **2 / 2** (chromium + mobile-chrome), `tieng-anh-cua-hang` 15 / 15, visual quản trị 4 / 4. Smoke `api` + `chromium` + `mobile-chrome`: pha thường **67 pass** (23 skip), pha stock **30 pass** (7 skip), reset 1 — xanh hết. Ảnh tài liệu: `docs/chuc-nang/img/quan-ly-nguoi-dung/01…07`. **phiên B xong** |
| 2026-12-13 | Phiên C — `pnpm check:tags` 1472 test, 0 lỗi (1 cảnh báo cũ ở `thanh-toan-payos.api`). Viết `docs/chuc-nang/quan-ly-nguoi-dung.md` (7 ảnh), plan → **done**. 24/24 TC pass (12 API + 4 unit + 8 giao diện); JUnit 123 test; 1 vòng sửa spec, 0 vòng sửa backend / frontend |
