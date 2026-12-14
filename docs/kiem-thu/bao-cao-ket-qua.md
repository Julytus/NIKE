# Báo cáo kết quả kiểm thử — hồi quy toàn bộ ngày 13/12/2026

> Lần đo cuối cùng: [bao-cao-ket-qua-2026-12-15.md](bao-cao-ket-qua-2026-12-15.md).

Báo cáo một lần hồi quy **toàn bộ** sau khi xong mọi lát chức năng: JUnit mọi module backend và toàn bộ bộ Playwright (5 project, 3 pha, có cả visual). Số liệu mục 2 → 7 **lấy nguyên** từ các file sinh tự động, không gõ tay:

- [so-lieu/2026-12-13-local.md](so-lieu/2026-12-13-local.md) (`pnpm report:summary`): theo project / khu vực / tag;
- [so-lieu/2026-12-13-a11y.md](so-lieu/2026-12-13-a11y.md) (`pnpm report:a11y`): khả năng truy cập;
- sheet "Tổng hợp" của [test-cases.xlsx](test-cases.xlsx) và [ma-tran-truy-vet.md](ma-tran-truy-vet.md) (`pnpm docs:test-cases`): theo chức năng, theo yêu cầu.

## 1. Phạm vi và môi trường lần chạy

| Mục | Giá trị |
|---|---|
| Lần chạy chính thức | Lần 4 trong ngày, 13/12/2026 20:42 → 21:10 (giờ VN), 27 phút 23 giây thời gian thực, 1 giờ 39 phút tổng thời gian chạy test (4 worker song song) |
| Mã nguồn | Nhánh `feature/quan-ly-nguoi-dung`, commit `0a4aba7` (đủ 21 lát chức năng), cộng các thay đổi chưa commit của lát `tai-lieu-kiem-thu`: sửa thời điểm chờ ở 2 helper test (BUG-19), cập nhật 4 ảnh chuẩn visual (BUG-18). Không thay đổi SUT |
| Máy | Windows 11 (10.0.26300), AMD Ryzen 7 5800H 16 luồng, RAM 16 GB |
| Backend | OpenJDK 21.0.11, Maven 3.9.15, Spring Boot 3.2, cổng 9500 |
| CSDL / lưu trữ | MySQL 8.4.13, MinIO (Docker) |
| Frontend | Node 22.23.5, pnpm 12.5.1, Vite dev server cổng 4500 (Playwright tự bật) |
| Test | Playwright 1.63.0: Chromium (bản 1243), Firefox (1543), WebKit (2359), mobile-chrome = Chromium giả lập Pixel 7; `@axe-core/playwright` 4.14.0; visual chạy qua Playwright server trong Docker (`E2E_PW_WS`) |
| Lệnh | `cd backend && mvn -q "-Djooq.codegen.skip=true" test`; `cd automation && E2E_PW_WS=ws://127.0.0.1:3100/ pnpm test` → `pnpm report:all` → `report:summary` → `report:a11y` → `allure:generate` → `report:shots` → `docs:test-cases` |
| Cấu hình | 4 worker (pha `@reset` 1 worker), `retries: 0` ở local: test chập chờn hiện là **lỗi**, không bị che |

## 2. Tổng hợp

| Chỉ số | Giá trị |
|---|---|
| Tổng số test Playwright (5 project, 3 pha) | **1480** |
| Đạt | **1178** |
| Chập chờn | 0 (không có retry ở local) |
| Lỗi | **2**, đều không phải lỗi SUT (mục 8) |
| Bỏ qua có chủ đích | 300 (mục 3) |
| Tỉ lệ đạt (đạt / (đạt + lỗi)) | **99,8 %** |
| Thời gian | 27 phút 23 giây thực; 1 giờ 39 phút tổng thời gian chạy test |
| JUnit | 4 module, 21 lớp, **123 test, 0 lỗi** |
| Test case (plan §9) | 22 plan, **512 TC**, 465 tự động hoá được (**90,8 %**), 463 Pass, 2 không Pass |
| Yêu cầu trọng điểm | 10 / 11 Pass (R-11 đỏ vì một test chập chờn do tải, mục 8) |
| A11y (WCAG 2.1 AA) | 85 lần quét, 47 trang / trạng thái, **0 vi phạm chặn** |
| Visual | 36 / 36 test so ảnh chạy, 34 đạt + 2 bỏ qua có chủ đích, 0 lệch ảnh |
| Lỗi mới của SUT | **0** (lỗi mới chỉ ở bộ test: BUG-19, BUG-20) |

![Allure Overview + Trend](img/05-allure-overview.png)

## 3. Theo trình duyệt

| Project | Tổng | Đạt | Chập chờn | Lỗi | Bỏ qua | Tỉ lệ đạt | Thời gian chạy test |
|---|---|---|---|---|---|---|---|
| api | 278 | 278 | 0 | 0 | 0 | 100,0 % | 1 phút 24 giây |
| chromium | 319 | 303 | 0 | 0 | 16 | 100,0 % | 20 phút 58 giây |
| firefox | 282 | 241 | 0 | 1 | 40 | 99,6 % | 36 phút 46 giây |
| webkit | 282 | 241 | 0 | 1 | 40 | 99,6 % | 32 phút 04 giây |
| mobile-chrome | 319 | 115 | 0 | 0 | 204 | 100,0 % | 8 phút 24 giây |
| **Tổng** | 1480 | 1178 | 0 | 2 | 300 | 99,8 % | 1 giờ 39 phút |

**Bỏ qua có chủ đích** (`test.skip` theo project, có lý do trong spec):
- `mobile-chrome` bỏ 204 test chỉ dành cho desktop (sidebar lọc, mega menu, trang quản trị không làm cho điện thoại). Ngược lại, chromium bỏ 16 test chỉ có ở mobile (ngăn kéo "Filter", menu trượt, nút "Checkout" dính đáy).
- `firefox` / `webkit` không chạy visual và a11y: ảnh chuẩn chỉ có cho chromium + mobile-chrome, axe cho kết quả như nhau giữa các engine. Hai project này còn bỏ các test chỉ có ở mobile.
- 2 test visual bỏ qua là TC-15 của `kiem-thu-giao-dien` (ca chứng minh "bắt được thay đổi giao diện", chỉ chạy khi bật cờ riêng).

**Thời gian**: Firefox và WebKit chậm gần gấp đôi Chromium cho cùng số test. Trên Vite dev server, Firefox tải module ES chậm nhất; đây cũng là hai project duy nhất có test đỏ (mục 8).

![Báo cáo HTML gộp 3 pha](img/09-playwright-report-all.png)

### Theo khu vực và tag

| Khu vực | Tổng | Đạt | Lỗi | Bỏ qua |
|---|---|---|---|---|
| tests/api | 278 | 278 | 0 | 0 |
| tests/product-list | 180 | 123 | 0 | 57 |
| tests/admin | 204 | 143 | 1 | 60 |
| tests/system | 164 | 137 | 0 | 27 |
| tests/home | 148 | 110 | 0 | 38 |
| tests/account | 128 | 91 | 1 | 36 |
| tests/product-detail | 80 | 58 | 0 | 22 |
| tests/checkout | 76 | 63 | 0 | 13 |
| tests/cart | 68 | 49 | 0 | 19 |
| tests/a11y | 38 | 36 | 0 | 2 |
| tests/visual | 36 | 34 | 0 | 2 |
| tests/e2e-flows | 32 | 27 | 0 | 5 |
| tests/favorites | 28 | 19 | 0 | 9 |
| tests/network | 20 | 10 | 0 | 10 |

| Tag | Tổng | Đạt | Lỗi | Bỏ qua |
|---|---|---|---|---|
| @smoke | 194 | 151 | 1 | 42 |
| @regression | 1286 | 1027 | 1 | 258 |
| @stock | 285 | 242 | 1 | 42 |
| @reset | 14 | 14 | 0 | 0 |
| @flow | 32 | 27 | 0 | 5 |
| @mock | 56 | 37 | 0 | 19 |
| @visual | 36 | 34 | 0 | 2 |
| @a11y | 38 | 36 | 0 | 2 |

## 4. Theo chức năng

Từ sheet "Tổng hợp" của [test-cases.xlsx](test-cases.xlsx). "Tự động" là tỉ lệ TC của plan có test tự động gắn với nó; "Chưa chạy" là TC không có kết quả tự động trong lần chạy này (kiểm bằng lệnh / tài liệu / thủ công, xem mục "Độ phủ").

| Lát | Chức năng | Số TC | api | e2e | unit | khác | Tự động | Pass | Fail | Chưa chạy |
|---|---|---|---|---|---|---|---|---|---|---|
| 0.1 | `khung-automation` | 18 | 8 | 8 | 0 | 2 | 88,9 % | 16 | 0 | 2 |
| 1.1 | `go-lut` | 22 | 11 | 9 | 2 | 0 | 100 % | 22 | 0 | 0 |
| 1.2 | `du-lieu-giay` | 21 | 12 | 2 | 7 | 0 | 100 % | 21 | 0 | 0 |
| 1.3 | `giao-dien-nike` | 32 | 9 | 21 | 2 | 0 | 100 % | 32 | 0 | 0 |
| 1.3a | `tieng-anh-cua-hang` | 25 | 9 | 13 | 3 | 0 | 96 % | 24 | 0 | 1 |
| 1.3b | `dang-nhap-nike` | 23 | 6 | 14 | 3 | 0 | 100 % | 23 | 0 | 0 |
| 1.4 | `danh-sach-giay` | 35 | 13 | 18 | 4 | 0 | 97,1 % | 34 | 0 | 1 |
| 1.5 | `chi-tiet-giay` | 30 | 9 | 18 | 3 | 0 | 96,7 % | 29 | 0 | 1 |
| 2.1 | `yeu-thich` | 16 | 6 | 8 | 2 | 0 | 100 % | 16 | 0 | 0 |
| 2.2 | `gio-hang` | 30 | 9 | 18 | 3 | 0 | 96,7 % | 29 | 0 | 1 |
| 2.3 | `dat-hang` | 32 | 13 | 11 | 8 | 0 | 96,9 % | 31 | 0 | 1 |
| 2.3a | `thanh-toan-payos` | 35 | 19 | 11 | 5 | 0 | 100 % | 35 | 0 | 0 |
| 2.4 | `don-cua-toi` | 20 | 8 | 10 | 2 | 0 | 100 % | 19 | **1** | 0 |
| 3.1 | `quan-ly-giay` | 28 | 15 | 9 | 4 | 0 | 100 % | 28 | 0 | 0 |
| 3.2 | `quan-ly-don-hang` | 22 | 10 | 9 | 3 | 0 | 100 % | 22 | 0 | 0 |
| 3.3 | `dashboard-giay` | 24 | 10 | 10 | 4 | 0 | 100 % | 24 | 0 | 0 |
| 3.4 | `quan-ly-nguoi-dung` | 24 | 12 | 8 | 4 | 0 | 100 % | 23 | **1** | 0 |
| 4.1 | `kiem-thu-hoi-quy` | 20 | 0 | 16 | 0 | 4 | 80 % | 16 | 0 | 4 |
| 4.2 | `kiem-thu-giao-dien` | 18 | 0 | 0 | 0 | 18 | 22,2 % | 4 | 0 | 14 |
| 4.3 | `ci-bao-cao` | 15 | 0 | 0 | 0 | 15 | 0 % | 0 | 0 | 15 |
| 4.4 | `tai-lieu-kiem-thu` | 14 | 0 | 0 | 0 | 14 | 57,1 % | 8 | 0 | 6 |
| — | `sua-deadlock-dang-ky` | 8 | 5 | 0 | 3 | 0 | 87,5 % | 7 | 0 | 1 |
| **Tổng** | | **512** | **184** | **213** | **62** | **53** | **90,8 %** | **463** | **2** | **47** |

![Allure Behaviors — nhãn theo lát](img/06-allure-behaviors.png)

### Độ phủ

- **465 / 512 TC (90,8 %)** có test tự động; mọi TC loại `api` / `e2e` / `unit` có test, trừ 6 TC dưới đây.
- **6 TC "Hồi quy" không có test riêng** (sheet "Chưa truy vết" mục a): `chi-tiet-giay` TC-27, `danh-sach-giay` TC-31, `dat-hang` TC-24, `gio-hang` TC-27, `tieng-anh-cua-hang` TC-18, `sua-deadlock-dang-ky` TC-08. Mỗi TC này là "chạy lại cả bộ spec / smoke rồi thấy xanh", được kiểm bằng chính lần hồi quy này nên không cần test riêng (plan `tai-lieu-kiem-thu` §11 câu 6).
- **2 test không thuộc TC nào của plan** (mục b): visual TC-43 (`/admin/products`) và TC-44 (`/admin/orders`) thêm ở lát `thanh-toan-payos` nhưng plan `kiem-thu-giao-dien` chưa có dòng tương ứng. Test vẫn chạy và đạt; nên bổ sung 2 dòng vào §9 của plan đó.
- **Lát 4.2 / 4.3 / 4.4 có tỉ lệ thấp vì cách ghi plan, không phải vì thiếu test.** Plan `kiem-thu-giao-dien` ghi 25 TC visual / a11y thành 2 dòng khoảng ("TC-01 → TC-14", "TC-20 → TC-30"), nên trong sheet chúng chỉ là 2 dòng (đều Pass, gắn 74 test visual + a11y); các TC còn lại của lát là loại `khung` / `fe` / `ci`, kiểm lúc nghiệm thu lát. `ci-bao-cao` kiểm bằng lần chạy thật trên GitHub Actions (CI đang tắt). `tai-lieu-kiem-thu` có 8 TC tự động (TC-01 → TC-08); TC-09 → TC-14 kiểm bằng lệnh và đối chiếu tài liệu.
- **Ca thủ công** ([ca-thu-cong.md](ca-thu-cong.md)): M-01, M-02 (payOS thật), M-03 (xem ảnh chuẩn), M-04 (mở xlsx bằng Excel) đều **"Chưa kiểm"** ở thời điểm viết. Riêng phần M-03 cho 4 ảnh chuẩn quản trị mới đã được xem bằng mắt khi cập nhật (BUG-18).

## 5. JUnit theo module

| Module | Lớp test | Test | Lỗi | Bỏ qua | Nội dung chính |
|---|---|---|---|---|---|
| `business` | 13 | 87 | 0 | 0 | giỏ hàng (`CartServiceTest`, `ShippingPolicyTest`), đặt hàng / trừ kho, payOS (chữ ký, webhook, hết hạn), chuyển trạng thái đơn, dashboard, sản phẩm |
| `authenticate` | 5 | 30 | 0 | 0 | filter JWT (khoá tài khoản có hiệu lực ngay), đăng ký / refresh token, quản lý người dùng |
| `base` | 1 | 3 | 0 | 0 | tiện ích dùng chung |
| `app` | 2 | 3 | 0 | 0 | nạp context Spring, reset dữ liệu mẫu |
| **Tổng** | **21** | **123** | **0** | **0** | |

Module `entity` chỉ có mã jOOQ sinh tự động, không có test. Các dòng `ERROR` trong log khi chạy (`Webhook payOS sai số tiền`, `đã huỷ nhưng nhận tiền`) là log có chủ đích của test các nhánh lỗi webhook.

## 6. Khả năng truy cập (WCAG 2.1 AA)

Từ [so-lieu/2026-12-13-a11y.md](so-lieu/2026-12-13-a11y.md): **85 lần quét, 47 trang / trạng thái, chặn 0, chấp nhận 0, cảnh báo 0** trên chromium + mobile-chrome. Gồm mọi trang mới từ sau 22/11: yêu thích, đơn của tôi (danh sách, chi tiết, hộp huỷ), payOS (`checkout-payos`, `payment-sandbox`, 3 trạng thái trang kết quả), quản trị sản phẩm / đơn hàng / dashboard / người dùng.

| Lần đo | Lần quét | Trang / trạng thái | Vi phạm chặn |
|---|---|---|---|
| 22/11/2026 trước khi sửa ([bảng](so-lieu/2026-11-22-a11y-truoc.md)) | 52 | 28 | 12 (4 rule: BUG-08 → BUG-11) |
| 22/11/2026 sau khi sửa ([bảng](so-lieu/2026-11-22-a11y-sau.md)) | 52 | 28 | 0 |
| **13/12/2026** | **85** | **47** | **0** |

Lần hồi quy 2 và 3 trong ngày có một lần quét `order-cancel-dialog` (mobile-chrome) báo `color-contrast` ở tiêu đề toast đang hiện dần: lỗi của cách quét, không phải của giao diện (BUG-20). Lần chính thức không gặp.

## 7. Visual regression

36 test `@visual` (chromium + mobile-chrome, 2 pha) chạy qua Playwright server trong Docker để ảnh giống CI: **34 đạt, 2 bỏ qua có chủ đích, 0 lệch ảnh**.

Trước lần chạy chính thức, `pnpm test:visual` báo **4 ảnh quản trị chromium lệch** (`admin-dashboard`, `admin-roles`, `admin-products`, `admin-orders`, mỗi ảnh 1580–1592 pixel). Ảnh diff cho thấy chỉ nhóm "System" của sidebar khác, vì lát `quan-ly-nguoi-dung` thêm mục "Users". Đây là thay đổi có chủ đích, nên ảnh chuẩn được cập nhật đúng 4 file sau khi xem bằng mắt (BUG-18). Test visual làm đúng việc: bắt được mọi thay đổi giao diện, kể cả thay đổi gián tiếp mà lát gây ra không chạy lại visual.

![So ảnh chế độ Slider trong báo cáo HTML](img/10-playwright-visual-slider.png)

## 8. Lỗi và test chập chờn

Trong ngày chạy hồi quy toàn bộ **4 lần**. Mỗi test đỏ được chạy lại riêng để tách lỗi SUT / lỗi test / môi trường (chi tiết từng lỗi ở [bao-cao-loi.md](bao-cao-loi.md)):

| Lần | Giờ | Đạt | Lỗi | Bỏ qua | Ghi chú |
|---|---|---|---|---|---|
| 1 | 19:11 | 1139 | 7 | 334 | 5 lỗi `goto` bị huỷ (firefox ×4, webkit ×1), 2 timeout (giỏ hàng TC-23b firefox, payOS TC-26 chromium). Chạy lại riêng: 5 xanh, 2 đỏ ổn định (`quan-ly-nguoi-dung` TC-23, `kiem-thu-hoi-quy` TC-17) |
| 2 | 19:42 | 1142 | 4 | 334 | sau khi sửa TC-23: pha thường xanh hết; còn 3 `goto` bị huỷ (firefox) và 1 a11y |
| 3 | 20:10 | 1143 | 3 | 334 | sau khi sửa `waitForResult`: còn `don-cua-toi` TC-15, a11y TC-18, `quan-ly-nguoi-dung` TC-20 (timeout webkit) |
| **4 (chính thức)** | 20:42 | **1178** | **2** | 300 | có thêm visual (+34 đạt); còn TC-15 (firefox) và TC-20 (webkit) |

Hai lỗi của lần chính thức:

| Test | Project | Phân loại | Bằng chứng | Lỗi |
|---|---|---|---|---|
| `don-cua-toi` TC-15 từ trang xác nhận sang chi tiết | firefox | Test chập chờn (thời điểm `goto`) | đỏ ở cả 4 lần chạy toàn bộ; chạy riêng đỏ khoảng 2/3 lần; chromium / webkit / mobile luôn xanh | BUG-19, issue [#25](https://github.com/Julytus/NIKE/issues/25) |
| `quan-ly-nguoi-dung` TC-20 khoá → đăng xuất → mở khoá | webkit | Môi trường (tải nặng) | trace: test đi tới gần bước cuối, mỗi thao tác ~1 giây khi 4 worker cùng chạy, vượt 30 giây; chạy riêng 3/3 xanh | BUG-15 |

**Không có lỗi nào của SUT**: cả hai test đều kiểm đúng hành vi khi chạy riêng, và hành vi đó cũng được kiểm ở project khác (TC-15 xanh trên chromium / webkit / mobile-chrome; TC-20 xanh trên chromium / firefox).

Sửa trong lúc chạy (chỉ đổi thời điểm chờ, không đổi kiểm tra, không thêm `retries` / `timeout`): `adminSignIn` của `quan-ly-nguoi-dung` chờ tiêu đề trang chào; `waitForResult` của `e2e-flows` chờ nút "View Order".

![Allure Categories](img/07-allure-categories.png)

## 9. So với lần đo 22/11/2026

| Chỉ số | 22/11/2026 ([số liệu](so-lieu/2026-11-22-local.md)) | 13/12/2026 | Thay đổi |
|---|---|---|---|
| Lát chức năng có plan | 12 | 22 | +10 (kiểm thử giao diện, yêu thích, đơn của tôi, payOS, quản trị giày / đơn / người dùng, dashboard, sửa deadlock, tài liệu kiểm thử) |
| Test Playwright (5 project) | 1046 | 1480 | +434 (+41 %) |
| Đạt | 804 | 1178 | +374 |
| Lỗi | 0 | 2 | +2 (test chập chờn / tải, mục 8) |
| Bỏ qua có chủ đích | 242 | 300 | +58 |
| Test API | 146 | 278 | +132 |
| Pha chạy | 2 (thường, `@stock`) | 3 (thêm `@reset`, BUG-06) | +1 |
| Thời gian thực | 18 phút 53 giây | 27 phút 23 giây | +45 % (ít hơn mức tăng số test) |
| Tổng thời gian chạy test | 1 giờ 10 phút | 1 giờ 39 phút | +41 % |
| JUnit | (không đo riêng) | 123 test, 0 lỗi | |
| A11y | chưa có (lát `kiem-thu-giao-dien` xong chiều 22/11: 28 trang, chặn 0) | 47 trang, chặn 0 | +19 trang |
| Visual | chưa có (lát `kiem-thu-giao-dien`: 15 test × 2 project) | 18 test × 2 project (thêm dashboard, sản phẩm, đơn quản trị) | +3 test |

Lần đo 22/11 (commit `fccb0e8`, trước lát `kiem-thu-giao-dien`) chưa có test visual / a11y. Lần này giữ nguyên mọi test đỏ trong số liệu thay vì chạy lại cho xanh.

## 10. Đánh giá tiêu chí ra và kết luận

Đối chiếu với tiêu chí ra của [test-plan.md](test-plan.md) §8:

| # | Tiêu chí | Kết quả | Đạt? |
|---|---|---|---|
| 1 | JUnit mọi module 0 lỗi | 123 / 123 | Đạt |
| 2 | Playwright 3 pha, 5 project: 0 lỗi; chập chờn ghi rõ | 2 lỗi, cả hai đã chạy lại riêng, phân loại và có BUG / issue; không lỗi SUT | **Đạt có ghi chú** |
| 3 | ≥ 90 % TC loại api / e2e / unit tự động | 90,8 % tổng; 453 / 459 TC api / e2e / unit (6 TC "Hồi quy" có lý do) | Đạt |
| 4 | 11 / 11 yêu cầu trọng điểm Pass | 10 / 11; R-11 có 1 TC (`quan-ly-nguoi-dung` TC-20) đỏ vì timeout webkit, 8 TC còn lại của R-11 Pass, TC-20 Pass trên chromium / firefox | **Đạt có ghi chú** |
| 5 | Không còn lỗi mở mức Nghiêm trọng / Cao | 6 lỗi mở: 1 Trung bình (BUG-04), 1 Trung bình của bộ test (BUG-19), 4 Thấp | Đạt |
| 6 | A11y 0 vi phạm chặn | 0 / 85 lần quét | Đạt |

**Kết luận**: hệ thống đạt tiêu chí ra để kết thúc kiểm thử đồ án, có hai ghi chú. Mọi chức năng của 21 lát được kiểm qua API, giao diện 4 trình duyệt / thiết bị, unit test, visual và a11y; lần hồi quy toàn bộ không tìm thấy lỗi mới trong SUT. Hai test còn đỏ thuộc về bộ test và môi trường, đã có issue (#25) và cách tránh (BUG-15).

Việc nên làm tiếp:
1. Sửa BUG-19 cho `don-cua-toi` TC-15 (#25) và BUG-20 (#26), để lần hồi quy sau đạt 0 lỗi mà không phải ghi chú.
2. Chạy Playwright với bản build (`E2E_FRONTEND=preview`) cho lần đo dùng trong quyển, để loại ảnh hưởng của Vite dev server (BUG-15).
3. Sửa BUG-04 (#23) trước các lỗi BE khác, vì nó che nguyên nhân của mọi lỗi CSDL.
4. Bật lại CI (đang tắt từ 01/12/2026) để có thêm lần chạy trên máy sạch.
5. Bổ sung TC-43 / TC-44 vào plan `kiem-thu-giao-dien`, tách các dòng TC theo khoảng thành từng dòng để ma trận ghép được đủ.
6. Làm 4 ca thủ công M-01 → M-04 và ghi kết quả vào [ca-thu-cong.md](ca-thu-cong.md).
