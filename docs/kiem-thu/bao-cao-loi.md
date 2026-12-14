# Báo cáo lỗi (bug report)

Tập hợp mọi lỗi tìm được trong quá trình làm đồ án (18/11 → 15/12/2026): lỗi của hệ thống được kiểm thử (SUT, gồm backend BE và frontend FE), lỗi của chính bộ test, lỗi khả năng truy cập (A11y) và vấn đề môi trường chạy. Nguồn: mục "Lỗi tìm được" / "Lỗi đã biết" của tài liệu từng chức năng ở [docs/chuc-nang/](../chuc-nang/README.md), nhật ký §12 của các plan, issue GitHub và lần hồi quy toàn bộ ngày 13/12/2026 ([bao-cao-ket-qua.md](bao-cao-ket-qua.md)).

Mã TC hồi quy viết theo dạng `<slug>/TC-xx` (plan `kiem-thu-giao-dien` ghi TC theo khoảng nên dùng mã dòng của ma trận, ví dụ `kiem-thu-giao-dien/TC-20 → TC-30`), tra được trong [ma-tran-truy-vet.md](ma-tran-truy-vet.md) và sheet "Test case" của [test-cases.xlsx](test-cases.xlsx).

**Cách xếp mức độ** (ảnh hưởng tới người dùng): Nghiêm trọng = mất dữ liệu / sai tiền / không dùng được chức năng chính; Cao = chức năng chính sai trong tình huống thường gặp hoặc chặn hẳn một nhóm người dùng; Trung bình = sai trong tình huống ít gặp, có cách đi vòng; Thấp = khó gặp, chỉ ảnh hưởng chẩn đoán / bộ test / môi trường. **Ưu tiên** là thứ tự nên sửa.

**Bằng chứng**: lỗi đã sửa từ trước không còn tái hiện được trên mã hiện tại, nên bằng chứng là commit / PR / issue, bảng a11y "trước khi sửa", log và response trích từ tài liệu lát lúc phát hiện (plan `tai-lieu-kiem-thu` §11 câu 3).

## 1. Tổng hợp

| Mã | Tiêu đề | Thành phần | Mức độ | Phát hiện ở | Trạng thái |
|---|---|---|---|---|---|
| [BUG-01](#bug-01-đăng-ký-đồng-thời-trả-400-invalid-data-do-deadlock-ở-refresh_token) | Đăng ký đồng thời trả 400 "Invalid data" do deadlock ở `refresh_token` | BE | Cao | `yeu-thich` (chạy 4 worker) | Đã sửa |
| [BUG-02](#bug-02-mất-mạng-lúc-place-order-nút-kẹt-có-mạng-lại-thì-đơn-tự-gửi) | Mất mạng lúc "Place Order": nút kẹt, có mạng lại thì đơn tự gửi | FE | Cao | `kiem-thu-hoi-quy` TC-04 | Đã sửa |
| [BUG-03](#bug-03-hết-phiên-ở-checkout-401-mãi-không-về-signin) | Hết phiên ở `/checkout`: 401 mãi, không về `/signin` | FE | Trung bình | `kiem-thu-hoi-quy` TC-05b | Đã sửa |
| [BUG-04](#bug-04-globalexceptionhandler-che-lỗi-cơ-sở-dữ-liệu-thành-400-invalid-data-không-ghi-log) | `GlobalExceptionHandler` che lỗi CSDL thành 400 "Invalid data", không ghi log | BE | Trung bình | `kiem-thu-hoi-quy` | Đã sửa |
| [BUG-05](#bug-05-đăng-ký-trùng-email-đồng-thời-có-thể-deadlock-ở-user_app) | Đăng ký trùng email đồng thời có thể deadlock ở `user_app` | BE | Thấp | `sua-deadlock-dang-ky` TC-03 | Đã sửa |
| [BUG-06](#bug-06-test-chập-chờn-yeu-thich-tc-01-khi-chạy-cùng-test-reset-dữ-liệu) | Test chập chờn `yeu-thich` TC-01 khi chạy cùng test reset dữ liệu | Test | Trung bình | `sua-deadlock-dang-ky` TC-08 | Đã sửa |
| [BUG-07](#bug-07-test-chập-chờn-sua-deadlock-dang-ky-tc-04-khi-tải-nặng) | Test chập chờn `sua-deadlock-dang-ky` TC-04 khi tải nặng | Test | Thấp | `sua-deadlock-dang-ky` | Không sửa |
| [BUG-08](#bug-08-a11y-v1-dải-ảnh-gallery-không-focus-được-bằng-bàn-phím) | A11y V1: dải ảnh gallery không focus được bằng bàn phím | A11y | Cao | `kiem-thu-giao-dien` TC-22 | Đã sửa |
| [BUG-09](#bug-09-a11y-v2-aria-label-đặt-trên-div-ở-trang-đăng-nhập-quản-trị) | A11y V2: `aria-label` đặt trên `div` ở trang đăng nhập quản trị | A11y | Thấp | `kiem-thu-giao-dien` TC-29 | Đã sửa |
| [BUG-10](#bug-10-a11y-v3-nút-thanh-công-cụ-bảng-quản-trị-không-có-tên-trên-mobile) | A11y V3: nút thanh công cụ bảng quản trị không có tên trên mobile | A11y | Cao | `kiem-thu-giao-dien` TC-30 | Đã sửa |
| [BUG-11](#bug-11-a11y-v4-menu-sort-by-gắn-aria-hidden-lên-phần-tử-còn-focus-được) | A11y V4: menu "Sort By" gắn `aria-hidden` lên phần tử còn focus được | A11y | Trung bình | `kiem-thu-giao-dien` TC-21 | Đã sửa |
| [BUG-12](#bug-12-kiểm-tra-giỏ-rỗng-vẫn-truy-vấn-cơ-sở-dữ-liệu) | Kiểm tra giỏ rỗng vẫn truy vấn CSDL (`listCartRows` với danh sách rỗng) | BE | Thấp | `gio-hang` TC-U2 | Đã sửa |
| [BUG-13](#bug-13-link-thanh-toán-và-returnurl-payos-sai-cổng-frontend) | Link thanh toán và `returnUrl` payOS sai cổng frontend | Môi trường | Cao | `thanh-toan-payos` TC-25 | Đã sửa |
| [BUG-14](#bug-14-badge-awaiting-payment-tương-phản-291-không-đạt-aa) | Badge "Awaiting Payment" tương phản 2,9:1, không đạt AA | A11y | Trung bình | `thanh-toan-payos` TC-34 | Đã sửa |
| [BUG-15](#bug-15-vite-dev-server-trả-module-chậm-khi-tải-nặng-làm-test-quá-thời-gian) | Vite dev server trả module chậm khi tải nặng, làm test quá thời gian | Môi trường | Thấp | `kiem-thu-hoi-quy`, `kiem-thu-giao-dien`, `thanh-toan-payos` | Không sửa |
| [BUG-16](#bug-16-back--forward-không-giữ-vị-trí-cuộn-trang-danh-sách) | Back / Forward không giữ vị trí cuộn trang danh sách | FE | Trung bình | `chi-tiet-giay` TC-24 | Đã sửa |
| [BUG-17](#bug-17-tìm-người-dùng-không-escape--và-_-trong-like) | Tìm người dùng không escape `%` và `_` trong `LIKE` | BE | Thấp | `quan-ly-nguoi-dung` (review code) | Đã sửa |
| [BUG-18](#bug-18-ảnh-chuẩn-visual-cũ-sau-khi-giao-diện-đổi-có-chủ-đích) | Ảnh chuẩn visual cũ sau khi giao diện đổi có chủ đích | Test | Thấp | `dashboard-giay`, `tai-lieu-kiem-thu` (`pnpm test:visual`) | Đã sửa |
| [BUG-19](#bug-19-firefox--webkit-huỷ-goto-khi-router-của-ứng-dụng-còn-điều-hướng-dở) | Firefox / WebKit huỷ `goto` khi router của ứng dụng còn điều hướng dở | Test | Trung bình | `tai-lieu-kiem-thu` TC-10 (hồi quy toàn bộ) | Đã sửa |
| [BUG-20](#bug-20-quét-a11y-gặp-toast-đang-hiện-dần-báo-sai-color-contrast) | Quét a11y gặp toast đang hiện dần, báo sai `color-contrast` | Test | Thấp | `tai-lieu-kiem-thu` TC-10 (hồi quy toàn bộ) | Đã sửa |
| [BUG-21](#bug-21-gỡ-chặn-mạng-lúc-trang-đang-tải-làm-chromium-treo-chunk-js) | Gỡ chặn mạng lúc trang đang tải làm Chromium treo chunk JS, trang thanh toán giả lập trắng | Test | Trung bình | `on-dinh-test-chap-chon` (smoke bản build), hồi quy 15/12 | Đã sửa |

### Thống kê

| Thành phần | Nghiêm trọng | Cao | Trung bình | Thấp | Tổng | Đã sửa | Mở | Không sửa |
|---|---|---|---|---|---|---|---|---|
| BE | 0 | 1 | 1 | 3 | 5 | 5 | 0 | 0 |
| FE | 0 | 1 | 2 | 0 | 3 | 3 | 0 | 0 |
| A11y | 0 | 2 | 2 | 1 | 5 | 5 | 0 | 0 |
| Test | 0 | 0 | 3 | 3 | 6 | 5 | 0 | 1 |
| Môi trường | 0 | 1 | 0 | 1 | 2 | 1 | 0 | 1 |
| **Tổng** | **0** | **5** | **8** | **8** | **21** | **19** | **0** | **2** |

Không có lỗi mức "Nghiêm trọng": không lỗi nào làm sai tiền, âm kho hay lộ dữ liệu của khách khác (các yêu cầu R-03, R-05, R-07, R-08, R-09 của ma trận đều Pass). Lỗi do **bộ test** tìm ra trong SUT (BE / FE / A11y / Môi trường): 15 / 21; 6 lỗi còn lại là lỗi của chính bộ test (test chập chờn, ảnh chuẩn cũ, gỡ chặn mạng sai lúc).

**Lần hồi quy toàn bộ ngày 13/12/2026** ([bao-cao-ket-qua.md](bao-cao-ket-qua.md)) không tìm thấy lỗi mới trong SUT. Nó tìm ra 2 lỗi mới của bộ test (BUG-19, BUG-20), làm lộ lại BUG-15 (timeout khi tải nặng) và BUG-18 (4 ảnh chuẩn quản trị cũ sau khi sidebar thêm mục "Users").

## 2. Chi tiết

Môi trường chung (gọi tắt "local" ở dưới): Windows 11, AMD Ryzen 7 5800H 16 luồng, RAM 16 GB; Node 22, Playwright 1.63 (Chromium, Firefox, WebKit, Pixel 7); backend Spring Boot 3.2 / Java 21 ở `:9500`; MySQL 8.4 và MinIO trong Docker; frontend Vite dev server ở `:4500`; 4 worker.

### BUG-01 Đăng ký đồng thời trả 400 "Invalid data" do deadlock ở `refresh_token`

| Trường | Nội dung |
|---|---|
| Mức độ | Cao — khách mới đăng ký thất bại ngẫu nhiên khi nhiều người đăng ký cùng lúc |
| Ưu tiên | Cao |
| Thành phần | BE (`UserService.register`, `RefreshTokenService`) |
| Phát hiện ở | Lát `yeu-thich` (01/12/2026), khi chạy spec API 4 worker; tái hiện có chủ đích ở `sua-deadlock-dang-ky` TC-01 |
| Ngày phát hiện | 01/12/2026 |
| Môi trường | local, project `api` |
| Bước tái hiện | 1. Gửi đồng thời 16 request `POST /api/auth/public/register` với 16 email khác nhau (`Promise.all`). 2. Lặp 5 vòng (80 request). |
| Kết quả mong đợi | 80/80 trả 200, mỗi tài khoản có token dùng được |
| Kết quả thực tế | Chỉ 19/80 thành công trên mã cũ (lần đo khác 61/80 lỗi); số còn lại 400 "Invalid request / Invalid data" |
| Bằng chứng | `SHOW ENGINE INNODB STATUS` có hai câu `insert into refresh_token` chờ nhau (trích ở [docs/chuc-nang/yeu-thich.md](../chuc-nang/yeu-thich.md) §8 và [sua-deadlock-dang-ky.md](../chuc-nang/sua-deadlock-dang-ky.md)); plan `yeu-thich` §12 ngày 01/12 |
| Nguyên nhân | Trong transaction đăng ký, `RefreshTokenService.issue` chạy `DELETE … WHERE user_id = ?` (dọn token hết hạn) rồi `INSERT`. Với user vừa tạo, câu `DELETE` lấy gap lock ở cuối index `user_id`; hai đăng ký đồng thời giữ gap lock của nhau rồi cùng `INSERT` vào khoảng đó, InnoDB báo deadlock; `GlobalExceptionHandler` đổi lỗi thành 400 (BUG-04) |
| Cách sửa | `register` gọi `issueForNewUser` (không có bước dọn token hết hạn); bỏ cơ chế thử lại trong `newCustomer` của bộ test — commit [3497cb9](https://github.com/Julytus/NIKE/commit/3497cb9), PR [#16](https://github.com/Julytus/NIKE/pull/16) |
| TC hồi quy | `sua-deadlock-dang-ky/TC-01`, `sua-deadlock-dang-ky/TC-02` |
| Trạng thái | Đã sửa (80/80 thành công, 300 lần chạy sau sửa không lặp lại) |

### BUG-02 Mất mạng lúc "Place Order": nút kẹt, có mạng lại thì đơn tự gửi

| Trường | Nội dung |
|---|---|
| Mức độ | Cao — khách không biết đơn đã gửi hay chưa, đơn có thể được tạo khi khách không bấm |
| Ưu tiên | Cao |
| Thành phần | FE (`/checkout`, `createShopOrderMutationOptions`) |
| Phát hiện ở | `kiem-thu-hoi-quy` TC-04 (luồng F4, network mocking `context.setOffline(true)`) |
| Ngày phát hiện | 20/11/2026 |
| Môi trường | local, chromium / firefox / webkit |
| Bước tái hiện | 1. Đăng nhập, giỏ có 1 đôi, mở `/checkout`, điền đủ thông tin. 2. Tắt mạng (`setOffline(true)`). 3. Bấm "Place Order". 4. Bật mạng lại. |
| Kết quả mong đợi | Bước 3 hiện lỗi mạng ngay, nút bấm lại được; bước 4 không tự tạo đơn |
| Kết quả thực tế | Nút kẹt "Placing Order…" vô hạn; khi có mạng lại, request tự gửi và tạo đơn dù khách không bấm lại |
| Bằng chứng | [docs/chuc-nang/kiem-thu-hoi-quy.md](../chuc-nang/kiem-thu-hoi-quy.md) §6 lỗi #1; test đỏ ở lần chạy đầu của TC-04 (plan `kiem-thu-hoi-quy` §12) |
| Nguyên nhân | TanStack Query mặc định `networkMode: "online"`: khi trình duyệt offline, mutation bị tạm dừng (không lỗi) và tự chạy tiếp khi có mạng |
| Cách sửa | `networkMode: "always"` cho mutation tạo đơn, lỗi mạng hiện ngay — commit [7be7715](https://github.com/Julytus/NIKE/commit/7be7715), PR [#8](https://github.com/Julytus/NIKE/pull/8) |
| TC hồi quy | `kiem-thu-hoi-quy/TC-04` |
| Trạng thái | Đã sửa |

### BUG-03 Hết phiên ở `/checkout`: 401 mãi, không về `/signin`

| Trường | Nội dung |
|---|---|
| Mức độ | Trung bình — chỉ gặp khi cả access token lẫn refresh token hết hạn đúng lúc đặt hàng |
| Ưu tiên | Cao |
| Thành phần | FE (interceptor axios, trang `/checkout`) |
| Phát hiện ở | `kiem-thu-hoi-quy` TC-05b (mock `create` và `refresh` cùng trả 401) |
| Ngày phát hiện | 20/11/2026 |
| Môi trường | local, chromium / firefox / webkit |
| Bước tái hiện | 1. Đăng nhập, giỏ 1 đôi, mở `/checkout`. 2. Chặn `POST /shop-order/create` và `POST /auth/refresh` trả 401. 3. Bấm "Place Order", bấm lại. |
| Kết quả mong đợi | Chuyển về `/signin?redirect=/checkout`, giỏ giữ nguyên; đăng nhập lại thì đặt được |
| Kết quả thực tế | Ở lại `/checkout`, mỗi lần bấm lại nhận 401, không có hướng dẫn |
| Bằng chứng | [docs/chuc-nang/kiem-thu-hoi-quy.md](../chuc-nang/kiem-thu-hoi-quy.md) §6 lỗi #2 |
| Nguyên nhân | Interceptor chỉ thử refresh; khi refresh cũng 401 thì không xoá phiên và không chuyển trang |
| Cách sửa | Hết token → xoá phiên, chuyển `/signin?redirect=/checkout`, giữ giỏ — commit [7be7715](https://github.com/Julytus/NIKE/commit/7be7715), PR [#8](https://github.com/Julytus/NIKE/pull/8) |
| TC hồi quy | `kiem-thu-hoi-quy/TC-05b` |
| Trạng thái | Đã sửa |

### BUG-04 `GlobalExceptionHandler` che lỗi cơ sở dữ liệu thành 400 "Invalid data", không ghi log

| Trường | Nội dung |
|---|---|
| Mức độ | Trung bình — không tự gây sai dữ liệu nhưng biến lỗi hạ tầng (deadlock, lock timeout) thành lỗi "dữ liệu không hợp lệ" của khách và không để lại dấu vết |
| Ưu tiên | Trung bình |
| Thành phần | BE (`GlobalExceptionHandler.handleDataAccessException`) |
| Phát hiện ở | `kiem-thu-hoi-quy` (khi điều tra 400 vô cớ lúc chạy song song); làm chậm chẩn đoán BUG-01 và BUG-05 |
| Ngày phát hiện | 20/11/2026 |
| Môi trường | local |
| Bước tái hiện | 1. Gây một `DataAccessException` bất kỳ, ví dụ tái hiện BUG-05 (8 request đăng ký cùng email đồng thời, lặp tới khi gặp deadlock). 2. Xem response và log backend. |
| Kết quả mong đợi | Lỗi hạ tầng trả 5xx (hoặc 409 khi xung đột có thể thử lại), log có stack trace |
| Kết quả thực tế | 400 `{"message":"Invalid data"}`; log backend không có dòng nào |
| Bằng chứng | [docs/chuc-nang/kiem-thu-hoi-quy.md](../chuc-nang/kiem-thu-hoi-quy.md) §6 lỗi #3; [sua-deadlock-dang-ky.md](../chuc-nang/sua-deadlock-dang-ky.md) §8 |
| Nguyên nhân | Handler bắt chung `DataAccessException`, trả 400 cố định, không gọi logger |
| Cách sửa | Lát `sua-loi-csdl-tim-kiem`: phân loại theo SQLState / mã MySQL — deadlock, lock timeout, lỗi kết nối → 503 `SERVICE_BUSY`; ràng buộc / dữ liệu sai → 400 như cũ; còn lại → 500 không lộ SQL; mọi trường hợp có log (xem [sua-loi-csdl-tim-kiem.md](../chuc-nang/sua-loi-csdl-tim-kiem.md)) |
| TC hồi quy | `sua-loi-csdl-tim-kiem/TC-01` → `TC-05`, `TC-12`, `TC-13` |
| Trạng thái | Đã sửa — issue [#23](https://github.com/Julytus/NIKE/issues/23) |

### BUG-05 Đăng ký trùng email đồng thời có thể deadlock ở `user_app`

| Trường | Nội dung |
|---|---|
| Mức độ | Thấp — chỉ khi cùng một email gửi đăng ký song song; dữ liệu không sai (chỉ một tài khoản được tạo) nhưng thông báo sai |
| Ưu tiên | Thấp |
| Thành phần | BE (`UserService.register`, index `user_app_email_uindex`) |
| Phát hiện ở | `sua-deadlock-dang-ky` TC-03 (đỏ 1/41 lần lặp trên mã chưa sửa BUG-01) |
| Ngày phát hiện | 01/12/2026 |
| Môi trường | local, project `api` |
| Bước tái hiện | 1. Gửi đồng thời 8 request `register` cùng một email. 2. Lặp nhiều lần (xác suất thấp). |
| Kết quả mong đợi | 1 × 200; 7 × 400 "This email is already registered." |
| Kết quả thực tế | Có lần một request nhận 400 "Invalid data" thay cho thông báo trùng email |
| Bằng chứng | Issue [#13](https://github.com/Julytus/NIKE/issues/13); `SHOW ENGINE INNODB STATUS` ghi gap lock S/X trên `user_app_email_uindex` |
| Nguyên nhân | Hai `INSERT` cùng email: bên chờ khoá duplicate-key giữ khoá S, rồi cùng xin khoá X → deadlock; lỗi bị che thành 400 (BUG-04) |
| Cách sửa | Lát `sua-loi-dang-ky-trung-email`: đã tái hiện chắc chắn (bên chèn trước **rollback** thì các bên đang chờ khoá S cùng xin khoá X → 1213). `AccountService.register` chạy lại tối đa 2 lần khi deadlock, ngoài transaction đăng ký; lần chạy lại thấy email đã có → "This email is already registered." (xem [sua-loi-dang-ky-trung-email.md](../chuc-nang/sua-loi-dang-ky-trung-email.md)) |
| TC hồi quy | `sua-loi-dang-ky-trung-email/TC-01` → `TC-07` (TC-01 dùng `test-support/hold-email` giữ khoá rồi rollback để tái hiện chắc chắn), `sua-deadlock-dang-ky/TC-03` |
| Trạng thái | Đã sửa — issue [#13](https://github.com/Julytus/NIKE/issues/13) |

### BUG-06 Test chập chờn `yeu-thich` TC-01 khi chạy cùng test reset dữ liệu

| Trường | Nội dung |
|---|---|
| Mức độ | Trung bình — làm đỏ cả lần chạy hồi quy dù SUT đúng |
| Ưu tiên | Cao (mất niềm tin vào kết quả) |
| Thành phần | Test (tổ chức pha chạy của `automation/`) |
| Phát hiện ở | `sua-deadlock-dang-ky` TC-08 (chạy `test:api` lặp 6 lần, đỏ 1 lần) |
| Ngày phát hiện | 01/12/2026 |
| Môi trường | local, project `api`, 4 worker |
| Bước tái hiện | Chạy `pnpm test:api` nhiều lần: `du-lieu-giay` TC-05 / TC-06 / TC-11 (gọi `POST /test-support/reset`, xoá bảng `favorite`, nạp lại sản phẩm) chạy song song với `yeu-thich` TC-01 ở worker khác |
| Kết quả mong đợi | Test độc lập với thứ tự / worker, luôn xanh |
| Kết quả thực tế | `yeu-thich` TC-01 thỉnh thoảng đỏ vì mục yêu thích vừa thêm bị reset xoá |
| Bằng chứng | Issue [#14](https://github.com/Julytus/NIKE/issues/14) (đã đóng) |
| Nguyên nhân | Test đổi dữ liệu toàn cục (reset) chạy chung pha với test đọc dữ liệu |
| Cách sửa | Tách pha thứ ba `@reset` (1 worker, chỉ project `api`, chạy sau pha `@stock`) — commit [90db7ce](https://github.com/Julytus/NIKE/commit/90db7ce), PR [#17](https://github.com/Julytus/NIKE/pull/17) |
| TC hồi quy | `yeu-thich/TC-01`, `du-lieu-giay/TC-05` |
| Trạng thái | Đã sửa (issue #14 đóng) |

### BUG-07 Test chập chờn `sua-deadlock-dang-ky` TC-04 khi tải nặng

| Trường | Nội dung |
|---|---|
| Mức độ | Thấp |
| Ưu tiên | Thấp |
| Thành phần | Test (có thể SUT; chưa xác định) |
| Phát hiện ở | `sua-deadlock-dang-ky` (chạy lặp 200 test với 8 worker) |
| Ngày phát hiện | 01/12/2026 |
| Môi trường | local, project `api`, 8 worker |
| Bước tái hiện | `pnpm exec playwright test tests/api/sua-deadlock-dang-ky.api.spec.js --repeat-each=50 --workers=8` |
| Kết quả mong đợi | 12 request đăng nhập song song cùng tài khoản đều 200 |
| Kết quả thực tế | Đỏ một lần, không bắt được thông báo lỗi; InnoDB không có deadlock mới, log backend sạch |
| Bằng chứng | Issue [#15](https://github.com/Julytus/NIKE/issues/15) |
| Nguyên nhân | Chưa rõ (nghi quá thời gian kết nối khi 8 worker cùng chạy test song song mức request) |
| Cách sửa | Không sửa vì không tái hiện được: ngày 14/12/2026 chạy lặp 40 lần × 8 worker đều xanh; từ PR #29 mọi deadlock của đường đăng ký được thử lại nên một nguồn nghi ngờ đã bị loại. TC-04 giờ ghi kèm status + body của request lỗi vào thông báo để lần đỏ sau (nếu có) đủ dữ liệu phân loại (lát `on-dinh-test-chap-chon`) |
| TC hồi quy | `sua-deadlock-dang-ky/TC-04` |
| Trạng thái | Không sửa — đóng vì không tái hiện (issue [#15](https://github.com/Julytus/NIKE/issues/15)) |

### BUG-08 A11y V1: dải ảnh gallery không focus được bằng bàn phím

| Trường | Nội dung |
|---|---|
| Mức độ | Cao — người dùng bàn phím không xem được ảnh 2 → 5 của sản phẩm (axe: `scrollable-region-focusable`, serious) |
| Ưu tiên | Cao |
| Thành phần | A11y / FE (gallery trang `/t/$slug`) |
| Phát hiện ở | `kiem-thu-giao-dien` TC-22 (trạng thái `pdp`, `pdp-size-error`, desktop + mobile) |
| Ngày phát hiện | 22/11/2026 |
| Môi trường | local, chromium + mobile-chrome, @axe-core/playwright 4.14, WCAG 2.1 AA |
| Bước tái hiện | Mở `/t/nike-dunk-low-retro`, chạy `scanA11y` (hoặc `pnpm test:a11y`) |
| Kết quả mong đợi | 0 vi phạm "chặn" |
| Kết quả thực tế | `scrollable-region-focusable` ở dải ảnh cuộn ngang |
| Bằng chứng | Bảng "trước": [so-lieu/2026-11-22-a11y-truoc.md](so-lieu/2026-11-22-a11y-truoc.md); [docs/chuc-nang/kiem-thu-giao-dien.md](../chuc-nang/kiem-thu-giao-dien.md) §3 |
| Nguyên nhân | Vùng cuộn không có `tabIndex`, không có tên |
| Cách sửa | Track `tabIndex=0`, `role="region"`, `aria-label="Product images"`, viền focus; ArrowRight cuộn ngang — commit [102332b](https://github.com/Julytus/NIKE/commit/102332b), PR [#11](https://github.com/Julytus/NIKE/pull/11) |
| TC hồi quy | `kiem-thu-giao-dien/TC-20 → TC-30` (dòng TC-22 của §6.2: `pdp`, `pdp-size-error`); `kiem-thu-giao-dien/TC-40` (focus bàn phím, kiểm bằng E2E lúc nghiệm thu lát) |
| Trạng thái | Đã sửa |

### BUG-09 A11y V2: `aria-label` đặt trên `div` ở trang đăng nhập quản trị

| Trường | Nội dung |
|---|---|
| Mức độ | Thấp — trình đọc màn hình bỏ qua nhãn, logo không có tên (axe: `aria-prohibited-attr`, serious) |
| Ưu tiên | Trung bình |
| Thành phần | A11y / FE (`/login`, logo `NikeSwoosh`) |
| Phát hiện ở | `kiem-thu-giao-dien` TC-29 (`admin-login`, `admin-login-errors`, desktop + mobile) |
| Ngày phát hiện | 22/11/2026 |
| Môi trường | local, chromium + mobile-chrome |
| Bước tái hiện | Mở `/login`, quét axe; bấm đăng nhập khi form trống, quét lại |
| Kết quả mong đợi | 0 vi phạm "chặn" |
| Kết quả thực tế | `aria-prohibited-attr` ở `<div aria-label="Nike">` |
| Bằng chứng | [so-lieu/2026-11-22-a11y-truoc.md](so-lieu/2026-11-22-a11y-truoc.md) |
| Nguyên nhân | `aria-label` không được phép trên `div` không có role |
| Cách sửa | Bỏ `aria-label` ở `div`; `NikeSwoosh` nhận prop `label` thì thêm `role="img"` + `aria-label` — commit [102332b](https://github.com/Julytus/NIKE/commit/102332b), PR [#11](https://github.com/Julytus/NIKE/pull/11) |
| TC hồi quy | `kiem-thu-giao-dien/TC-20 → TC-30` (dòng TC-29 của §6.2: `admin-login`, `admin-login-errors`) |
| Trạng thái | Đã sửa |

### BUG-10 A11y V3: nút thanh công cụ bảng quản trị không có tên trên mobile

| Trường | Nội dung |
|---|---|
| Mức độ | Cao — 3 nút mỗi trang không đọc được tên (axe: `button-name`, **critical**) |
| Ưu tiên | Cao |
| Thành phần | A11y / FE (`data-table-advanced.tsx`, trang `/admin/roles`, `/admin/resources`, `/admin/modules`) |
| Phát hiện ở | `kiem-thu-giao-dien` TC-30 (mobile-chrome) |
| Ngày phát hiện | 22/11/2026 |
| Môi trường | local, mobile-chrome (Pixel 7) |
| Bước tái hiện | Đăng nhập admin trên màn hình hẹp, mở `/admin/roles`, quét axe |
| Kết quả mong đợi | Mọi nút có tên truy cập được |
| Kết quả thực tế | 3 nút ("Refresh", "Customize Columns", xoá / thêm) chỉ còn icon, không tên |
| Bằng chứng | [so-lieu/2026-11-22-a11y-truoc.md](so-lieu/2026-11-22-a11y-truoc.md) (9 trong 12 vi phạm "chặn" là lỗi này) |
| Nguyên nhân | Chữ trên nút dùng `hidden lg:inline`, dưới breakpoint `lg` nút mất tên |
| Cách sửa | Thêm `aria-label` đúng chữ đang hiện cho 4 nút, sửa một chỗ trong `data-table-advanced.tsx` — commit [102332b](https://github.com/Julytus/NIKE/commit/102332b), PR [#11](https://github.com/Julytus/NIKE/pull/11) |
| TC hồi quy | `kiem-thu-giao-dien/TC-20 → TC-30` (dòng TC-30 của §6.2: `admin-roles`, `admin-resources`, `admin-modules`) |
| Trạng thái | Đã sửa |

### BUG-11 A11y V4: menu "Sort By" gắn `aria-hidden` lên phần tử còn focus được

| Trường | Nội dung |
|---|---|
| Mức độ | Trung bình — trình đọc màn hình "mất" phần còn lại của trang khi menu mở (axe: `aria-hidden-focus`, serious) |
| Ưu tiên | Trung bình |
| Thành phần | A11y / FE (`/w`, `DropdownMenu` của Radix) |
| Phát hiện ở | `kiem-thu-giao-dien` TC-21 (`catalog-sort`, desktop) |
| Ngày phát hiện | 22/11/2026 |
| Môi trường | local, chromium |
| Bước tái hiện | Mở `/w`, bấm "Sort By", quét axe |
| Kết quả mong đợi | 0 vi phạm "chặn" |
| Kết quả thực tế | `aria-hidden-focus` |
| Bằng chứng | [so-lieu/2026-11-22-a11y-truoc.md](so-lieu/2026-11-22-a11y-truoc.md) |
| Nguyên nhân | `DropdownMenu` chế độ modal gắn `aria-hidden` lên phần còn lại của trang trong khi vẫn còn phần tử focus được |
| Cách sửa | `<DropdownMenu modal={false}>` — commit [102332b](https://github.com/Julytus/NIKE/commit/102332b), PR [#11](https://github.com/Julytus/NIKE/pull/11) |
| TC hồi quy | `kiem-thu-giao-dien/TC-20 → TC-30` (dòng TC-21 của §6.2: `catalog-sort`) |
| Trạng thái | Đã sửa |

### BUG-12 Kiểm tra giỏ rỗng vẫn truy vấn cơ sở dữ liệu

| Trường | Nội dung |
|---|---|
| Mức độ | Thấp — `POST /cart/public/check` với giỏ rỗng chạy truy vấn `IN ()` thừa |
| Ưu tiên | Thấp |
| Thành phần | BE (`CartService.check`, `ProductSizeRepository.listCartRows`) |
| Phát hiện ở | `gio-hang` TC-U2 (unit test JUnit + Mockito, lần chạy đầu tiên) |
| Ngày phát hiện | 19/11/2026 |
| Môi trường | `mvn test` module `business` |
| Bước tái hiện | Gọi `service.check(List.of())`, kiểm `verifyNoInteractions(repository)` |
| Kết quả mong đợi | Trả giỏ rỗng, tạm tính 0, không gọi repository |
| Kết quả thực tế | `listCartRows` vẫn được gọi với danh sách rỗng |
| Bằng chứng | [docs/chuc-nang/gio-hang.md](../chuc-nang/gio-hang.md) (mục backend và "Số vòng sửa"); plan `gio-hang` §12 |
| Nguyên nhân | Thiếu điều kiện thoát sớm khi danh sách rỗng |
| Cách sửa | Giỏ rỗng trả kết quả ngay, bỏ qua truy vấn — commit [aee7e67](https://github.com/Julytus/NIKE/commit/aee7e67), PR [#5](https://github.com/Julytus/NIKE/pull/5) |
| TC hồi quy | `gio-hang/TC-U2` |
| Trạng thái | Đã sửa (trước khi phát hành lát) |

### BUG-13 Link thanh toán và `returnUrl` payOS sai cổng frontend

| Trường | Nội dung |
|---|---|
| Mức độ | Cao — khách bấm "Continue to Payment" bị đưa tới cổng 4200 không có gì; sau khi trả tiền không quay về được trang kết quả |
| Ưu tiên | Cao |
| Thành phần | Môi trường (cấu hình `backend/.env`) |
| Phát hiện ở | `thanh-toan-payos` TC-25 (E2E trả thành công qua trang sandbox) |
| Ngày phát hiện | 13/12/2026 |
| Môi trường | local, chromium |
| Bước tái hiện | Đặt hàng bằng "Bank Transfer (payOS)", bấm "Continue to Payment" |
| Kết quả mong đợi | Mở `http://localhost:4500/payment/sandbox/<orderCode>` |
| Kết quả thực tế | Mở `http://localhost:4200/…` (cổng của frontend LUT cũ) |
| Bằng chứng | Plan `thanh-toan-payos` §12; [docs/chuc-nang/thanh-toan-payos.md](../chuc-nang/thanh-toan-payos.md) §8 |
| Nguyên nhân | `backend/.env` còn `FRONTEND_URL=http://localhost:4200` từ thời LUT (biến chưa dùng tới trước lát payOS) |
| Cách sửa | Đổi thành `http://localhost:4500`; `.env.example` và giá trị mặc định ở `application.yml` đã đúng 4500 (file `.env` cục bộ, không nằm trong git) |
| TC hồi quy | `thanh-toan-payos/TC-25` |
| Trạng thái | Đã sửa (cấu hình) |

### BUG-14 Badge "Awaiting Payment" tương phản 2,9:1, không đạt AA

| Trường | Nội dung |
|---|---|
| Mức độ | Trung bình — chữ trạng thái khó đọc với người thị lực kém (axe: `color-contrast`, serious) |
| Ưu tiên | Trung bình |
| Thành phần | A11y / FE (badge trạng thái ở `/orders`, `/admin/orders`) |
| Phát hiện ở | `thanh-toan-payos` TC-34 (quét axe trang có đơn chờ trả) |
| Ngày phát hiện | 13/12/2026 |
| Môi trường | local, chromium + mobile-chrome |
| Bước tái hiện | Tạo đơn payOS chưa trả, mở `/orders`, quét axe |
| Kết quả mong đợi | Tương phản chữ ≥ 4,5:1 |
| Kết quả thực tế | 2,9:1 (chữ vàng trên nền vàng nhạt) |
| Bằng chứng | Plan `thanh-toan-payos` §12; [docs/chuc-nang/thanh-toan-payos.md](../chuc-nang/thanh-toan-payos.md) mục 6 (ghi chú màu chữ badge) |
| Nguyên nhân | Chọn màu chữ theo bảng màu mà không đo tương phản |
| Cách sửa | Đổi màu chữ badge cho đạt AA trước khi phát hành lát — commit [a23352a](https://github.com/Julytus/NIKE/commit/a23352a), PR [#21](https://github.com/Julytus/NIKE/pull/21) |
| TC hồi quy | `thanh-toan-payos/TC-34` |
| Trạng thái | Đã sửa (trước khi phát hành) |

### BUG-15 Vite dev server trả module chậm khi tải nặng, làm test quá thời gian

| Trường | Nội dung |
|---|---|
| Mức độ | Thấp — chỉ ảnh hưởng môi trường chạy test local, người dùng thật dùng bản build |
| Ưu tiên | Thấp |
| Thành phần | Môi trường (Vite dev server làm frontend cho test) |
| Phát hiện ở | `kiem-thu-hoi-quy` (20/11: 8 worker, `goto` trên firefox / webkit > 30 giây); `kiem-thu-giao-dien` TC-35 (22/11: 3 timeout webkit khi chạy cả bộ); `thanh-toan-payos` (13/12: TC-25 / TC-26 chờ trang sandbox, Vite không trả `src/lib/axios/account.ts` trong hơn 10 giây) |
| Ngày phát hiện | 20/11/2026 (gặp lại 22/11, 13/12) |
| Môi trường | local, firefox / webkit / chromium, 4–8 worker |
| Bước tái hiện | Chạy cả bộ test với 8 worker (hoặc nhóm `@stock` 4 worker) trên Vite dev server đã chạy lâu |
| Kết quả mong đợi | Mọi trang tải trong thời gian chờ mặc định |
| Kết quả thực tế | Một vài test timeout ở bước `goto` / chờ trang; chạy riêng thì xanh |
| Bằng chứng | [docs/chuc-nang/kiem-thu-hoi-quy.md](../chuc-nang/kiem-thu-hoi-quy.md) §7; [kiem-thu-giao-dien.md](../chuc-nang/kiem-thu-giao-dien.md) TC-35; [thanh-toan-payos.md](../chuc-nang/thanh-toan-payos.md) §8 |
| Nguyên nhân | Vite dev phục vụ hàng trăm module ES riêng lẻ, một tiến trình; nhiều trình duyệt tải lại trang đầy đủ cùng lúc thì hàng đợi module dài |
| Cách sửa | Không sửa SUT. Cách tránh: worker mặc định 4 (`E2E_WORKERS`), khởi động lại `pnpm dev` trước lần chạy dài, hoặc chạy với bản build `E2E_FRONTEND=preview` (CI dùng cách này). Không tăng `timeout` / `retries` để che |
| TC hồi quy | `kiem-thu-hoi-quy/TC-18`, `tai-lieu-kiem-thu/TC-10` (hồi quy toàn bộ) |
| Trạng thái | Không sửa (môi trường, có cách tránh) |

### BUG-16 Back / Forward không giữ vị trí cuộn trang danh sách

| Trường | Nội dung |
|---|---|
| Mức độ | Trung bình — khách đã cuộn tới thẻ thứ 20, xem chi tiết rồi Back thì bị đưa về đầu trang |
| Ưu tiên | Trung bình |
| Thành phần | FE (`__root.tsx`, `main.tsx`, khôi phục cuộn của TanStack Router) |
| Phát hiện ở | `chi-tiet-giay` TC-24 (chập chờn, đỏ khi chạy lặp) |
| Ngày phát hiện | 20/11/2026 |
| Môi trường | local, chromium / firefox / webkit |
| Bước tái hiện | `/w` → cuộn tới khi có 24 thẻ → bấm thẻ 20 → Back của trình duyệt |
| Kết quả mong đợi | Trở lại đúng vị trí, thẻ 20 trong khung nhìn |
| Kết quả thực tế | Có lần về đầu trang |
| Bằng chứng | Commit [284835c](https://github.com/Julytus/NIKE/commit/284835c) (thông điệp commit mô tả nguyên nhân) |
| Nguyên nhân | `__root.tsx` cuộn `#app-scroll` về đầu ở **mọi** lần điều hướng (kể cả Back / Forward); khoá khôi phục theo `pathname` làm nhiều mục lịch sử dùng chung một vị trí |
| Cách sửa | Chỉ cuộn về đầu khi điều hướng mới (PUSH / REPLACE); mỗi mục lịch sử một khoá — commit [284835c](https://github.com/Julytus/NIKE/commit/284835c), PR [#9](https://github.com/Julytus/NIKE/pull/9) |
| TC hồi quy | `chi-tiet-giay/TC-24` |
| Trạng thái | Đã sửa |

### BUG-17 Tìm người dùng không escape `%` và `_` trong `LIKE`

| Trường | Nội dung |
|---|---|
| Mức độ | Thấp — từ khoá chứa `%` hoặc `_` cho kết quả rộng hơn mong đợi; không lộ dữ liệu (chỉ quản trị có quyền `USER` gọi được) |
| Ưu tiên | Thấp |
| Thành phần | BE (`UserRepository` dòng 118: `"%" + keyword.trim() + "%"`) |
| Phát hiện ở | `quan-ly-nguoi-dung` (tự review code); cùng mẫu ở một số repository khác của module `authenticate` |
| Ngày phát hiện | 13/12/2026 |
| Môi trường | local |
| Bước tái hiện | Đăng nhập admin, `GET /api/user/list?keyword=%25` (hoặc `keyword=_`) |
| Kết quả mong đợi | Chỉ người dùng có tên / email / SĐT chứa đúng ký tự `%` (thường là 0) |
| Kết quả thực tế | Trả mọi người dùng |
| Bằng chứng | [docs/chuc-nang/quan-ly-nguoi-dung.md](../chuc-nang/quan-ly-nguoi-dung.md) §8; so với `ProductRepository` dùng `containsIgnoreCase` (jOOQ tự escape) |
| Nguyên nhân | Tự ghép chuỗi `LIKE` thay vì dùng `containsIgnoreCase` |
| Cách sửa | Lát `sua-loi-csdl-tim-kiem`: `SearchConditions.containsAny` (dùng `containsIgnoreCase`) thay cho ghép `%` ở cả 5 repository (user, role, module, resource, shop-order) |
| TC hồi quy | `sua-loi-csdl-tim-kiem/TC-06` → `TC-10`, `TC-14` |
| Trạng thái | Đã sửa — issue [#24](https://github.com/Julytus/NIKE/issues/24) |

### BUG-18 Ảnh chuẩn visual cũ sau khi giao diện đổi có chủ đích

| Trường | Nội dung |
|---|---|
| Mức độ | Thấp — `pnpm test:visual` báo đỏ dù giao diện đúng |
| Ưu tiên | Trung bình (đỏ giả làm mất tác dụng của visual test) |
| Thành phần | Test (ảnh chuẩn `tests/visual/__screenshots__/`) |
| Phát hiện ở | `dashboard-giay` khi chạy `pnpm test:visual` |
| Ngày phát hiện | 13/12/2026 |
| Môi trường | Playwright server trong Docker (`pnpm visual:server`), chromium + mobile-chrome |
| Bước tái hiện | `pnpm test:visual` |
| Kết quả mong đợi | Mọi ảnh khớp ảnh chuẩn |
| Kết quả thực tế | Lần 1 (lát `dashboard-giay`): 3 ảnh đỏ: `admin-roles.png` (sidebar thiếu nhóm "Sales / Orders" thêm ở lát `quan-ly-don-hang`), `cart.png` ở `chromium` + `mobile-chrome` (viền nút tim thêm ở lát `yeu-thich`). Lần 2 (13/12): 4 ảnh quản trị chromium đỏ, 1580–1592 pixel khác, chỉ ở nhóm "System" của sidebar |
| Bằng chứng | [docs/chuc-nang/dashboard-giay.md](../chuc-nang/dashboard-giay.md) §8 |
| Nguyên nhân | Lát `quan-ly-don-hang` và `yeu-thich` đổi giao diện có chủ đích nhưng không chạy `test:visual:update` cho các trang bị ảnh hưởng gián tiếp |
| Cách sửa | Chạy `pnpm test:visual:update` cho đúng các test bị ảnh hưởng, mở từng ảnh mới xem bằng mắt (M-03) rồi mới nhận: `admin-roles.png`, `cart.png`, `cart-empty.png` (chromium) cập nhật trước lát `tai-lieu-kiem-thu`; ngày 13/12 lỗi lặp lại ở 4 ảnh quản trị chromium (`admin-dashboard`, `admin-roles`, `admin-products`, `admin-orders`) vì lát `quan-ly-nguoi-dung` thêm mục "Users" vào sidebar, cập nhật cùng cách (ảnh diff chỉ lệch ở nhóm "System"). Quy tắc rút ra: lát nào đổi khung dùng chung (sidebar, header) phải chạy `pnpm test:visual` trước khi đóng lát |
| TC hồi quy | `kiem-thu-giao-dien/TC-01 → TC-14` (dòng TC-07 `cart`, TC-13 `admin-dashboard`, TC-14 `admin-roles` của §6.1) |
| Trạng thái | Đã sửa (`pnpm test:visual` 38/38 đạt) |

### BUG-19 Firefox / WebKit huỷ `goto` khi router của ứng dụng còn điều hướng dở

| Trường | Nội dung |
|---|---|
| Mức độ | Trung bình — làm đỏ lần hồi quy dù SUT đúng (người dùng thật không gõ URL mới trong vài chục mili giây sau khi trang chuyển) |
| Ưu tiên | Cao (là nguồn đỏ chính còn lại của bộ test) |
| Thành phần | Test (thời điểm điều hướng trong spec) |
| Phát hiện ở | `tai-lieu-kiem-thu` TC-10: lần 1 có 5 test đỏ cùng kiểu (`quan-ly-nguoi-dung` TC-23, `don-cua-toi` TC-15, `kiem-thu-hoi-quy` TC-05b / TC-17 / TC-18) |
| Ngày phát hiện | 13/12/2026 |
| Môi trường | local, firefox (`NS_BINDING_ABORTED`, `NS_ERROR_FAILURE`), webkit ("Frame load interrupted"), 4 worker |
| Bước tái hiện | `E2E_STOCK=1 pnpm exec playwright test tests/account/don-cua-toi.spec.js:366 --project=firefox --repeat-each=3` (đỏ 2/3 lần); trước khi sửa: `tests/admin/quan-ly-nguoi-dung.spec.js` TC-23 trên firefox (đỏ 3/3) |
| Kết quả mong đợi | `page.goto` mở trang mới |
| Kết quả thực tế | `page.goto: NS_BINDING_ABORTED` ngay sau khi đăng nhập / đặt hàng xong |
| Bằng chứng | Trace của TC-23: `goto /admin/users` bắt đầu lúc 14 029 ms, 40 ms sau trình duyệt nhận thêm một lượt tải `/admin` của trang trước, `goto` bị huỷ lúc 14 094 ms; log lần 1, 2, 3 ở [bao-cao-ket-qua.md](bao-cao-ket-qua.md) §8 |
| Nguyên nhân | Spec chỉ chờ URL đổi (`toHaveURL`, `expect.poll(pathOf)`) rồi `goto` ngay; lúc đó router (TanStack Router) của trang trước vẫn đang hoàn tất điều hướng / cập nhật lịch sử. Chromium bỏ qua, Firefox và WebKit huỷ lượt `goto` mới. Cùng hiện tượng WebKit đã gặp ở lát `dat-hang` (`utils/cart-storage.js`) |
| Cách sửa | Không dùng `retries` của Playwright. Lát `tai-lieu-kiem-thu`: chờ trang đích hiện nội dung rồi mới `goto`: `adminSignIn` của `quan-ly-nguoi-dung` chờ tiêu đề trang chào (TC-23 đỏ 3/3 → xanh 9/9 trên 3 trình duyệt); `waitForResult` của `e2e-flows` chờ nút "View Order" (19/19 xanh trên firefox). `don-cua-toi` TC-15: chờ tiêu đề trang đích **chưa đủ** (vẫn đỏ 2/3). Lát `on-dinh-test-chap-chon` thêm `gotoSettled` (`utils/navigation.js`), dùng trong `BasePage.goto`, `OrderDetailPage.goto`, `setCart`: chỉ gọi lại **lệnh `goto`** khi lỗi đúng là bị điều hướng khác cắt ngang (tối đa 3 lần, lỗi khác ném ngay); khác `retries` vì không chạy lại test hay khẳng định nào. TC-15 trên firefox + webkit: đỏ ~2/3 → xanh 10/10 |
| TC hồi quy | `quan-ly-nguoi-dung/TC-23`, `don-cua-toi/TC-17`, `quan-ly-don-hang/TC-18`, `don-cua-toi/TC-15` |
| Trạng thái | Đã sửa — issue [#25](https://github.com/Julytus/NIKE/issues/25) |

### BUG-20 Quét a11y gặp toast đang hiện dần, báo sai `color-contrast`

| Trường | Nội dung |
|---|---|
| Mức độ | Thấp |
| Ưu tiên | Trung bình |
| Thành phần | Test (`tests/a11y/kiem-thu-giao-dien.spec.js` TC-18, hàm `scanA11y`) |
| Phát hiện ở | `tai-lieu-kiem-thu` TC-10: lần 2 và lần 3, project `mobile-chrome`, trạng thái `order-cancel-dialog` |
| Ngày phát hiện | 13/12/2026 |
| Môi trường | local, mobile-chrome (Pixel 7), pha `@stock` 4 worker |
| Bước tái hiện | `E2E_STOCK=1 pnpm exec playwright test tests/a11y/kiem-thu-giao-dien.spec.js:353 --project=mobile-chrome --repeat-each=10` (đỏ khoảng 2/3 lần khi chạy cả pha, chạy riêng 6/6 xanh) |
| Kết quả mong đợi | 0 vi phạm "chặn" |
| Kết quả thực tế | `[serious] color-contrast × 1 — div[data-title=""]` |
| Bằng chứng | `a11y-results/mobile-chrome/order-cancel-dialog.json`; ảnh lúc test đỏ không còn toast nào trên màn hình |
| Nguyên nhân | `div[data-title]` là phần tiêu đề của toast `sonner`. Toast hiện ra từ thao tác trước và đang chạy hiệu ứng mờ dần / hiện dần đúng lúc axe quét, nên axe đo màu chữ ở độ mờ trung gian. Toast đã hiện xong đạt tương phản (các trang có toast khác đều sạch) |
| Cách sửa | `scanA11y` chờ mọi hiệu ứng CSS hữu hạn (`document.getAnimations()`, bỏ hiệu ứng lặp vô hạn) chạy xong, tối đa 3 giây, rồi mới quét (lát `on-dinh-test-chap-chon`). TC-18 mobile-chrome pha `@stock` 4 worker: xanh 10/10; cả file a11y 33/33 |
| TC hồi quy | `don-cua-toi/TC-18` |
| Trạng thái | Đã sửa — issue [#26](https://github.com/Julytus/NIKE/issues/26) |

### BUG-21 Gỡ chặn mạng lúc trang đang tải làm Chromium treo chunk JS

| Trường | Nội dung |
|---|---|
| Mức độ | Trung bình — làm đỏ 2 test smoke của luồng thanh toán, trông giống lỗi của ứng dụng |
| Ưu tiên | Trung bình |
| Thành phần | Test (`automation/tests/checkout/thanh-toan-payos.spec.js`, hàm `continueToPayment`) |
| Phát hiện ở | `on-dinh-test-chap-chon`: smoke với frontend bản build (14/12); gặp lại ở hồi quy toàn bộ 15/12 lần 1 (4 test đỏ) |
| Ngày phát hiện | 14/12/2026, xác định đúng nguyên nhân 15/12/2026 |
| Môi trường | local, chromium + mobile-chrome, `vite preview`, 4 worker |
| Bước tái hiện | Trên commit `cfa792d`: `E2E_FRONTEND=preview E2E_STOCK=1 pnpm exec playwright test tests/checkout/thanh-toan-payos.spec.js -g "TC-25\|TC-26" --project=chromium --project=mobile-chrome --repeat-each=10` (đỏ 27/40) |
| Kết quả mong đợi | Trang `/payment/sandbox/<mã>` hiện banner "Test payment — no real money is charged." |
| Kết quả thực tế | Trang trắng; 1–2 chunk JS / CSS không bao giờ có phản hồi (trace ghi status -1) |
| Bằng chứng | Cả 4 trace của hồi quy 15/12 lần 1: lệnh gỡ chặn (`setNetworkInterceptionPatterns` rỗng) đứng ngay trước loạt request chunk 3–5 mili giây. Firefox và WebKit không bị |
| Nguyên nhân | Hàm test chặn `POST /shop-order/create` để đọc body, rồi gọi `page.unroute` ngay khi URL đổi sang trang sandbox. Lúc đó trang mới đang tải chunk; tắt chặn mạng giữa chừng làm Chromium bỏ rơi các request đang dở |
| Cách sửa | Bỏ `page.unroute` trong `continueToPayment`: bộ chặn chỉ khớp `create` nên giữ tới hết test là vô hại. TC-25 / TC-26: đỏ 27/40 → xanh 40/40 |
| Chẩn đoán sai trước đó | Ngày 14/12 lỗi này được ghi là lỗi FE và "sửa" bằng cách nghe `vite:preloadError` ở `main.tsx`. Cách đó không có tác dụng (chunk treo chứ không lỗi nên sự kiện không phát), 12/12 xanh lúc ấy là do may. Đoạn mã đã được gỡ: thử cho một chunk hỏng một lần, TanStack Router tự tải lại trang và hiện đúng mà không cần nó |
| TC hồi quy | `thanh-toan-payos/TC-25`, `thanh-toan-payos/TC-26` |
| Trạng thái | Đã sửa |

## 3. Bài học

- **Network mocking và chạy song song tìm ra nhiều lỗi nhất**: BUG-01, 02, 03, 05 chỉ lộ ra khi test cố ý tạo tình huống khó (mất mạng, hết phiên, nhiều request cùng lúc). Test luồng "đường đẹp" không bắt được lỗi nào trong số này.
- **Lỗi che lỗi**: BUG-04 làm BUG-01 và BUG-05 trông như lỗi dữ liệu đầu vào. Ghi log đầy đủ ở backend là điều kiện để kiểm thử tìm được nguyên nhân.
- **Test chập chờn được coi là lỗi** và có issue riêng (BUG-06, BUG-07), sửa bằng cách tổ chức lại dữ liệu / pha chạy, không bằng `retries` hay tăng `timeout`.
- **A11y tự động** (axe) tìm 5 lỗi mà kiểm tay bằng mắt không thấy (BUG-08 → BUG-11, BUG-14).
- **Xác nhận nguyên nhân trước khi sửa** (BUG-21): chạy lặp vài lần thấy xanh chưa đủ để kết luận với test chập chờn; cần trace chỉ ra nguyên nhân và chạy lặp cả trước lẫn sau khi sửa.
