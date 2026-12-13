# Test plan — cửa hàng giày Nike (mô phỏng nike.com/vn)

Theo cấu trúc IEEE 829 (16 mục). Số liệu về plan, test case và test lấy từ sheet "Tổng hợp" của [test-cases.xlsx](test-cases.xlsx) và bảng [so-lieu/2026-12-13-local.md](so-lieu/2026-12-13-local.md), sinh từ cùng lần hồi quy 13/12/2026.

## 1. Định danh

| Mục | Nội dung |
|---|---|
| Mã tài liệu | TP-NIKE-01 |
| Phiên bản | 1.0, ngày 13/12/2026 |
| Dự án | Đồ án "Xây dựng automation test cho web thương mại điện tử bán giày dùng JavaScript với Playwright" |
| Hệ thống được kiểm thử (SUT) | Cửa hàng giày mô phỏng nike.com/vn: backend Spring Boot 3.2 (Java 21, jOOQ, MySQL 8.4, MinIO), frontend React 19 (Vite, TanStack Router / Query). Tên, logo, ảnh Nike chỉ dùng để học, chạy local |
| Bộ kiểm thử | `automation/` (Playwright 1.63 + JavaScript), JUnit 5 + Mockito ở `backend/*/src/test` |
| Người lập | Nhóm đồ án (Claude lập và thực hiện, người dùng duyệt) |

## 2. Giới thiệu và tài liệu tham chiếu

Tài liệu này mô tả phạm vi, cách tiếp cận, nguồn lực và lịch kiểm thử cho cửa hàng giày. Mục tiêu: chứng minh các chức năng cửa hàng (xem, lọc, giỏ, đặt hàng, thanh toán, đơn hàng) và quản trị (sản phẩm, đơn hàng, dashboard, phân quyền, người dùng) đúng đặc tả, trên 4 trình duyệt / thiết bị và qua API, bằng bộ test tự động có thể chạy lại bất cứ lúc nào.

Đồ án làm theo **lát chức năng**: mỗi lát có một plan (`plan/<slug>.md`) gồm hợp đồng API (§5), chuỗi giao diện (§6) và bảng test case (§9) được duyệt **trước khi code**; test nghiệm thu được viết trước, rồi mới code backend / frontend.

| Tài liệu | Nội dung |
|---|---|
| [plan/thiet-ke-giay.md](../../plan/thiet-ke-giay.md) | Kế hoạch tổng: phạm vi SUT §1, CSDL §4, API §5, bộ automation §8, lộ trình lát §9, ca kiểm thử trọng điểm §10 |
| [plan/README.md](../../plan/README.md) và `plan/<slug>.md` | Plan từng lát, bảng test case §9 (nguồn của [test-cases.xlsx](test-cases.xlsx)) |
| [plan/ui-nike/README.md](../../plan/ui-nike/README.md) | Đặc tả giao diện + ảnh tham chiếu |
| [docs/chuc-nang/](../chuc-nang/README.md) | Tài liệu chức năng + kết quả nghiệm thu từng lát |
| [test-cases.xlsx](test-cases.xlsx), [ma-tran-truy-vet.md](ma-tran-truy-vet.md) | Bộ test case, ma trận truy vết yêu cầu → TC → spec (sinh tự động bằng `pnpm docs:test-cases`) |
| [ca-thu-cong.md](ca-thu-cong.md), [yeu-cau.json](yeu-cau.json) | Ca kiểm tay; danh sách yêu cầu trọng điểm R-01 → R-11 |
| [bao-cao-loi.md](bao-cao-loi.md), [bao-cao-ket-qua.md](bao-cao-ket-qua.md) | Báo cáo lỗi; báo cáo kết quả lần hồi quy toàn bộ |
| [huong-dan-cai-dat-va-chay.md](huong-dan-cai-dat-va-chay.md), [automation/README.md](../../automation/README.md) | Cài đặt, lệnh chạy, quy ước viết test |
| IEEE 829-2008, ISTQB Foundation Syllabus | Cấu trúc tài liệu; thuật ngữ, kỹ thuật thiết kế ca |

## 3. Hạng mục kiểm thử

| Hạng mục | Phiên bản / vị trí |
|---|---|
| Backend REST API (`/api/...`, cổng 9500): 5 module Maven `base`, `entity`, `authenticate`, `business`, `app`; migration Flyway `V1` → `V7` | commit kiểm thử ghi ở [bao-cao-ket-qua.md](bao-cao-ket-qua.md) §1 |
| Frontend cửa hàng (`/`, `/w`, `/t/$slug`, `/cart`, `/checkout`, `/orders`, `/favorites`, `/signin`, `/payment/sandbox/$orderCode`) và quản trị (`/login`, `/admin/...`) | cùng commit |
| Dữ liệu mẫu: 5 danh mục, 31 sản phẩm (30 hiện + 1 ẩn) × 5 ảnh, tài khoản `admin@`, `noaccess@`, `free@`, `khach1@`, `khach2@` (`@nike.local`) | nạp lại bằng `POST /test-support/reset` |
| Cổng thanh toán payOS: thay bằng **sandbox** (test double trong backend) khi chạy tự động; payOS thật chỉ kiểm tay | `PAYOS_GATEWAY` |

Bộ test (`automation/`) và script báo cáo (`scripts/*.mjs`) cũng được kiểm: test của script có trong plan `ci-bao-cao`, `kiem-thu-hoi-quy`, `tai-lieu-kiem-thu`.

## 4. Rủi ro phần mềm

Những chỗ dễ sai và gây hại nhất, nên được kiểm sâu nhất (gắn với yêu cầu R-xx của ma trận):

| Rủi ro | Hậu quả | Cách kiểm | Yêu cầu |
|---|---|---|---|
| Hai khách cùng mua size chỉ còn 1 đôi | Bán âm kho | Request song song, kiểm tồn sau cùng; unit test trừ kho có điều kiện | R-03 |
| Khách sửa giá / số lượng trong localStorage | Đơn sai giá | API bỏ qua giá client, test sửa `nike.cart` | R-05, R-07 |
| Biên phí ship 4.999.999 / 5.000.000 ₫, số lượng 0 / 1 / 10 / 11 | Tính tiền sai | Giá trị biên ở unit + API + UI | R-04, R-06 |
| Webhook payOS giả / gửi lặp / đơn quá hạn | Ghi nhận tiền sai, kho bị giữ mãi | Chữ ký sai, 5 webhook đồng thời, job hết hạn | R-08 |
| Xem đơn của người khác, quản trị không quyền | Lộ dữ liệu | 401 / 403 qua API và UI | R-09, R-11 |
| Bộ lọc kết hợp + facets lệch nhau | Khách thấy sai số lượng | Data-driven 24 ca: UI = dữ liệu = API | R-01, R-02 |
| Sản phẩm ẩn lộ ra ngoài | Bán hàng chưa phát hành | Danh sách, chi tiết, tìm kiếm | R-10 |
| Đăng ký / ghi đồng thời | Lỗi ngẫu nhiên khó tái hiện | Test song song, chạy lặp | — (BUG-01, BUG-05) |
| Mất mạng, hết phiên giữa luồng mua | Đơn trùng, khách kẹt | Network mocking | — (BUG-02, BUG-03) |

## 5. Tính năng được kiểm thử

| Lát | Plan | Tính năng | Số TC | api | e2e | unit | khác |
|---|---|---|---|---|---|---|---|
| 0.1 | [`khung-automation`](../../plan/khung-automation.md) | Khung bộ automation test (Playwright + JavaScript) | 18 | 8 | 8 | 0 | 2 |
| 1.1 | [`go-lut`](../../plan/go-lut.md) | Gỡ toàn bộ phần LUT (kho, gói, tải, bộ sưu tập, gợi ý, dashboard cũ) | 22 | 11 | 9 | 2 | 0 |
| 1.2 | [`du-lieu-giay`](../../plan/du-lieu-giay.md) | Dữ liệu giày | 21 | 12 | 2 | 7 | 0 |
| 1.3 | [`giao-dien-nike`](../../plan/giao-dien-nike.md) | Giao diện Nike | 32 | 9 | 21 | 2 | 0 |
| 1.3a | [`tieng-anh-cua-hang`](../../plan/tieng-anh-cua-hang.md) | Chuyển ngữ sang tiếng Anh | 25 | 9 | 13 | 3 | 0 |
| 1.3b | [`dang-nhap-nike`](../../plan/dang-nhap-nike.md) | Đăng nhập kiểu Nike | 23 | 6 | 14 | 3 | 0 |
| 1.4 | [`danh-sach-giay`](../../plan/danh-sach-giay.md) | Danh sách giày | 35 | 13 | 18 | 4 | 0 |
| 1.5 | [`chi-tiet-giay`](../../plan/chi-tiet-giay.md) | Chi tiết giày | 30 | 9 | 18 | 3 | 0 |
| 2.1 | [`yeu-thich`](../../plan/yeu-thich.md) | Yêu thích | 16 | 6 | 8 | 2 | 0 |
| 2.2 | [`gio-hang`](../../plan/gio-hang.md) | Giỏ hàng | 30 | 9 | 18 | 3 | 0 |
| 2.3 | [`dat-hang`](../../plan/dat-hang.md) | Đặt hàng COD | 32 | 13 | 11 | 8 | 0 |
| 2.3a | [`thanh-toan-payos`](../../plan/thanh-toan-payos.md) | Thanh toán payOS | 35 | 19 | 11 | 5 | 0 |
| 2.4 | [`don-cua-toi`](../../plan/don-cua-toi.md) | Đơn của tôi | 20 | 8 | 10 | 2 | 0 |
| 3.1 | [`quan-ly-giay`](../../plan/quan-ly-giay.md) | Quản lý giày (quản trị) | 28 | 15 | 9 | 4 | 0 |
| 3.2 | [`quan-ly-don-hang`](../../plan/quan-ly-don-hang.md) | Quản lý đơn hàng (quản trị) | 22 | 10 | 9 | 3 | 0 |
| 3.3 | [`dashboard-giay`](../../plan/dashboard-giay.md) | Dashboard giày | 24 | 10 | 10 | 4 | 0 |
| 3.4 | [`quan-ly-nguoi-dung`](../../plan/quan-ly-nguoi-dung.md) | Quản lý người dùng | 24 | 12 | 8 | 4 | 0 |
| 4.1 | [`kiem-thu-hoi-quy`](../../plan/kiem-thu-hoi-quy.md) | Kiểm thử hồi quy | 20 | 0 | 16 | 0 | 4 |
| 4.2 | [`kiem-thu-giao-dien`](../../plan/kiem-thu-giao-dien.md) | Kiểm thử giao diện | 18 | 0 | 0 | 0 | 18 |
| 4.3 | [`ci-bao-cao`](../../plan/ci-bao-cao.md) | CI và báo cáo kiểm thử | 15 | 0 | 0 | 0 | 15 |
| 4.4 | [`tai-lieu-kiem-thu`](../../plan/tai-lieu-kiem-thu.md) | Tài liệu kiểm thử | 14 | 0 | 0 | 0 | 14 |
| — | [`sua-deadlock-dang-ky`](../../plan/sua-deadlock-dang-ky.md) | Sửa deadlock khi đăng ký đồng thời | 8 | 5 | 0 | 3 | 0 |
| **Tổng** | **22 plan** | | **512** | **184** | **213** | **62** | **53** |

Các TC này được tự động hoá bằng **1480 test Playwright** (5 project, 3 pha) và **123 test JUnit**. Chi tiết từng TC (mô tả, tiền điều kiện, bước, dữ liệu, kết quả mong đợi, spec) ở sheet "Test case" của [test-cases.xlsx](test-cases.xlsx).

Ngoài ra, các ca **xuyên lát** của `kiem-thu-hoi-quy` (5 luồng mua hàng đầu cuối, data-driven bộ lọc, network mocking) và `kiem-thu-giao-dien` (visual regression, WCAG 2.1 AA) chạy lại trên các trang của mọi lát.

## 6. Tính năng không kiểm thử

| Tính năng / loại kiểm thử | Lý do |
|---|---|
| Hiệu năng, tải, chịu tải | Ngoài phạm vi đồ án (chỉ kiểm đồng thời ở mức vài chục request để tìm lỗi khoá) |
| Bảo mật chuyên sâu (pentest, quét lỗ hổng) | Ngoài phạm vi; chỉ kiểm phân quyền, open redirect của `?redirect=`, chữ ký webhook |
| Thanh toán payOS thật | Cần tiền thật và người quét QR: làm tay theo M-01, M-02 ở [ca-thu-cong.md](ca-thu-cong.md) |
| Màu / colorway, đánh giá, bình luận, mã giảm giá, vận chuyển thật, nhiều kho, đăng nhập mạng xã hội | Không có trong SUT ([thiet-ke-giay.md](../../plan/thiet-ke-giay.md) §1) |
| Trình duyệt Edge / Safari thật, iOS thật | Playwright dùng bản Chromium / Firefox / WebKit của nó; mobile mô phỏng Pixel 7 |
| Các trang quản trị cũ của LUT | Đã gỡ ở lát `go-lut` (test kiểm rằng chúng **không còn**) |

## 7. Cách tiếp cận

### 7.1 Mức kiểm thử

| Mức | Công cụ | Phạm vi |
|---|---|---|
| Unit | JUnit 5 + Mockito (`mvn test`) | Logic service có nhánh: phí ship, trừ kho, chữ ký payOS, chuyển trạng thái đơn, dashboard, filter JWT |
| API (tích hợp) | Playwright `request` (project `api`) | Mọi endpoint §5 của mỗi plan: status, schema, message lỗi nguyên văn, quyền, đồng thời |
| UI / E2E | Playwright + Page Object (project `chromium`, `firefox`, `webkit`, `mobile-chrome`) | Mọi chuỗi giao diện §6, luồng đầu cuối `e2e-flows/` |
| Phi chức năng | `toHaveScreenshot` (visual), `@axe-core/playwright` (WCAG 2.1 AA) | Trang chính và trạng thái lỗi |
| Thủ công | Theo [ca-thu-cong.md](ca-thu-cong.md) | payOS thật, xem ảnh chuẩn bằng mắt, mở file xlsx |

### 7.2 Kỹ thuật thiết kế ca

| Kỹ thuật | Ví dụ trong bộ test |
|---|---|
| Phân vùng tương đương | Giới tính, khoảng giá, trạng thái sản phẩm (`PUBLISHED` / `HIDDEN`), phương thức thanh toán |
| Giá trị biên | Số lượng 0 / 1 / 10 / 11; tạm tính 4.999.999 / 5.000.000 ₫; ảnh ≤ 10 MB, tối đa 5 ảnh; dashboard biên ngày 7 / 30 |
| Bảng quyết định | Trạng thái đơn × thao tác (huỷ / xác nhận / giao) × vai trò (khách / quản trị) |
| Chuyển trạng thái | Vòng đời đơn `PENDING_PAYMENT → PLACED → CONFIRMED → SHIPPED → DELIVERED` và `CANCELLED`; khoá / mở khoá tài khoản |
| Đoán lỗi | Sửa localStorage, `sizeId` không tồn tại, chuỗi tiếng Việt sót, ID sai kiểu |
| Đồng thời | Đăng ký song song, hai khách mua size cuối, 5 webhook cùng lúc, webhook đua job hết hạn |
| Data-driven | `data/*.json` (24 ca bộ lọc, form không hợp lệ, route cửa hàng) |
| Network mocking | Mất mạng, 401 → refresh, mất ảnh, mạng chậm, cổng thanh toán sập |

### 7.3 Tổ chức bộ test

- **Page Object Model** + component object, **fixture** (`test.extend`) theo vai trò, **global setup** đăng nhập một lần và lưu `storageState`.
- **Tag**: `@smoke` (luồng chính, ≤ 3 mỗi file), `@regression`, `@stock` (đổi tồn kho), `@reset` (đặt lại dữ liệu), `@flow`, `@mock`, `@visual`, `@a11y`; `pnpm check:tags` bắt test thiếu tag / trùng ID.
- **Ba pha** (`scripts/run-phases.mjs`): pha thường (4 worker), pha `@stock` (tạo đơn, đổi kho), pha `@reset` (1 worker, chỉ API), mỗi pha reset dữ liệu trước, để test song song không giẫm dữ liệu của nhau.
- **Truy vết**: tiêu đề test bắt đầu bằng mã TC của plan; test nằm ở file khác thì gắn annotation `tc`; JUnit ghi `Plan <slug> §9: TC-xx` ở javadoc. `pnpm docs:test-cases` ghép tất cả thành [test-cases.xlsx](test-cases.xlsx) và [ma-tran-truy-vet.md](ma-tran-truy-vet.md).
- **Báo cáo**: Playwright HTML (gộp 3 pha: `pnpm report:all`), bảng số liệu (`report:summary`), Allure (Trend, Behaviors theo lát), bảng a11y (`report:a11y`).

### 7.4 Quy trình mỗi lát

`/plan-feature` (plan + test case, người dùng duyệt) → viết test nghiệm thu → code backend, chạy nhóm API → code frontend → E2E có giao diện, smoke chống vỡ lát trước → tài liệu chức năng → PR. Không sửa spec chỉ để test xanh; chỉ sửa khi spec sai so với plan và ghi lý do vào §12 của plan.

## 8. Tiêu chí đạt / không đạt

**Một test case đạt** khi mọi test tự động gắn với nó có kết quả `expected` (Pass) trên mọi project nó chạy; ca thủ công đạt khi người kiểm ghi "Pass".

**Một lát đạt** (tiêu chí ra của lát) khi: mọi TC §9 của plan đạt; nhóm API phủ mọi endpoint và mọi lỗi §5; `pnpm lint`, `prettier --check`, `check:tags`, `pnpm build` xanh; smoke `api` + `chromium` xanh.

**Lần hồi quy toàn bộ đạt** (tiêu chí ra của đồ án) khi:

1. JUnit mọi module 0 lỗi.
2. Playwright cả 3 pha, đủ 5 project: 0 test lỗi; test chập chờn (đỏ rồi xanh khi chạy lại) được ghi rõ tên và nguyên nhân.
3. ≥ 90 % test case loại `api` / `e2e` / `unit` có test tự động; phần còn lại có lý do.
4. 11/11 yêu cầu trọng điểm có TC và TC đó Pass.
5. Không còn lỗi mở mức Nghiêm trọng hoặc Cao.
6. A11y: 0 vi phạm "chặn" (critical / serious) ngoài danh sách chấp nhận.

## 9. Tiêu chí tạm dừng / tiếp tục

| Tạm dừng khi | Tiếp tục khi |
|---|---|
| Môi trường không lên (MySQL / MinIO / backend `:9500` không trả 200 ở `/api/v3/api-docs`) | Preflight xanh |
| Pha thường đỏ > 10 % ở lượt đầu (thường do môi trường hoặc dữ liệu hỏng) | Đã `reset` dữ liệu, khởi động lại dịch vụ, chạy lại |
| Phát hiện lỗi Nghiêm trọng (sai tiền, âm kho, lộ dữ liệu) | Lỗi được sửa và TC hồi quy Pass |
| Test chập chờn lặp lại ≥ 2 lần ở cùng chỗ | Có issue, đã tìm nguyên nhân (không che bằng `retries`) |

## 10. Sản phẩm bàn giao

| Sản phẩm | Vị trí |
|---|---|
| Test plan (tài liệu này) | `docs/kiem-thu/test-plan.md` |
| Bộ test case (5 sheet) | `docs/kiem-thu/test-cases.xlsx` |
| Ma trận truy vết | `docs/kiem-thu/ma-tran-truy-vet.md` |
| Ca thủ công, danh sách yêu cầu | `docs/kiem-thu/ca-thu-cong.md`, `yeu-cau.json` |
| Báo cáo lỗi | `docs/kiem-thu/bao-cao-loi.md` |
| Báo cáo kết quả + số liệu + ảnh báo cáo | `docs/kiem-thu/bao-cao-ket-qua.md`, `so-lieu/`, `img/` |
| Mã nguồn bộ test, dữ liệu test, script báo cáo | `automation/` |
| Unit test | `backend/*/src/test/` |
| Tài liệu từng chức năng | `docs/chuc-nang/` |
| Hướng dẫn cài đặt, tài liệu học, kịch bản demo | `docs/kiem-thu/huong-dan-cai-dat-va-chay.md`, `tai-lieu-hoc-playwright.md`, `kich-ban-demo.md` |

## 11. Nhiệm vụ

1. Lập plan + test case cho từng lát, người dùng duyệt.
2. Dựng khung automation (POM, fixture, API client, project trình duyệt, báo cáo, CI).
3. Viết test nghiệm thu trước khi code từng lát; chạy, phân loại lỗi (SUT / spec / plan / môi trường).
4. Kiểm thử hồi quy xuyên lát, network mocking, visual, a11y.
5. Ghi lỗi (issue GitHub, mục lỗi trong tài liệu lát), kiểm lại sau sửa.
6. Chạy hồi quy toàn bộ, sinh bộ test case / ma trận, viết báo cáo.

## 12. Môi trường

| Thành phần | Cấu hình |
|---|---|
| Máy | Windows 11, AMD Ryzen 7 5800H (16 luồng), RAM 16 GB |
| Backend | Java 21 (OpenJDK 21.0.11), Maven 3.9, Spring Boot 3.2, cổng 9500 |
| CSDL / lưu trữ | MySQL 8.4, MinIO (Docker Compose `docker-compose.local.yml`) |
| Frontend | Node 22, pnpm 12, Vite dev server cổng 4500 (Playwright tự bật); CI dùng bản build |
| Test | Playwright 1.63 (Chromium, Firefox, WebKit; mobile-chrome = Pixel 7), `@axe-core/playwright` 4.14, ExcelJS, Allure |
| Visual | Playwright server trong Docker (`pnpm visual:server`) để ảnh chuẩn giống nhau giữa Windows và CI Linux |
| CI | GitHub Actions: smoke mỗi push, regression đêm (đang tắt từ 01/12/2026, bật lại bằng `gh workflow enable`) |
| Dữ liệu | Reset đầu mỗi pha; cổng thanh toán chuyển sang `SANDBOX` ở global setup |

## 13. Trách nhiệm

| Vai trò | Người | Việc |
|---|---|---|
| Chủ đồ án / duyệt | Người dùng (sinh viên) | Duyệt plan, quyết định câu hỏi mở, kiểm tay ca thủ công, merge PR |
| Lập plan, viết test, code SUT, chạy test, viết tài liệu | Claude (trợ lý AI) | Theo quy trình §7.4; tự review theo checklist `AGENTS.md` |
| Code một số lát | agy (Gemini) qua Orca | `quan-ly-don-hang`, `dashboard-giay`, script của `tai-lieu-kiem-thu` (Claude viết spec trước và review) |

Vì người viết code và người kiểm là một (rủi ro "tự chấm bài"), quy trình bắt buộc test nghiệm thu được viết **trước** khi code và không được sửa spec chỉ để test xanh.

## 14. Nhân sự và đào tạo

- Một người phụ trách toàn bộ, có trợ lý AI. Kiến thức cần: JavaScript (ES module, async), Playwright (locator, fixture, `request`, `route`), HTTP / REST, SQL cơ bản, Git.
- Tài liệu học dựng riêng cho đồ án: [tai-lieu-hoc-playwright.md](tai-lieu-hoc-playwright.md) (giải thích từng kỹ thuật bằng code thật của bộ test) và [huong-dan-cai-dat-va-chay.md](huong-dan-cai-dat-va-chay.md).

## 15. Lịch

Theo git log (mỗi lát một commit `feat(<slug>)` / `fix(<slug>)`, merge qua PR):

| Ngày | Mốc |
|---|---|
| 18/11/2026 | Chuyển hướng sang cửa hàng giày; lát 0.1 `khung-automation`, 1.1 `go-lut`, 1.2 `du-lieu-giay`, 1.3 `giao-dien-nike` |
| 19/11/2026 | 1.3b `dang-nhap-nike`, 1.4 `danh-sach-giay`, 1.5 `chi-tiet-giay`, 2.2 `gio-hang`, 2.3 `dat-hang`, 1.3a `tieng-anh-cua-hang` |
| 20/11/2026 | 4.1 `kiem-thu-hoi-quy` (tìm BUG-02, 03, 04); sửa BUG-16; hướng dẫn cài đặt, tài liệu học, kịch bản demo |
| 22–23/11/2026 | 4.3 `ci-bao-cao` (CI chạy thật trên GitHub Actions, số liệu 22/11); 4.2 `kiem-thu-giao-dien` (visual + a11y, sửa BUG-08 → 11) |
| 01/12/2026 | 3.1 `quan-ly-giay`, 2.1 `yeu-thich` (tìm BUG-01), `sua-deadlock-dang-ky` (sửa BUG-01, mở #13, #14, #15); tắt CI |
| 12/12/2026 | Tách pha `@reset` (sửa BUG-06); 2.4 `don-cua-toi`; 3.2 `quan-ly-don-hang` |
| 13/12/2026 | 3.3 `dashboard-giay`, 2.3a `thanh-toan-payos`, 3.4 `quan-ly-nguoi-dung`; 4.4 `tai-lieu-kiem-thu`: hồi quy toàn bộ, bộ tài liệu này |

## 16. Rủi ro dự án và phê duyệt

| Rủi ro | Ảnh hưởng | Giảm thiểu |
|---|---|---|
| Một người vừa code vừa kiểm | Test bị "chỉnh cho xanh" | Test viết trước, không sửa spec trừ khi sai plan, mọi lệch ghi §12 |
| Test chập chờn do chạy song song | Mất niềm tin vào kết quả | Pha `@stock` / `@reset`, dữ liệu riêng theo làn, issue cho mỗi ca chập chờn |
| Máy local yếu khi chạy 5 project | Timeout giả (BUG-15) | 4 worker, bản build, CI |
| CI đang tắt | Không có lần chạy định kỳ | Hồi quy local toàn bộ trước mỗi mốc; bật lại khi cần |
| Phụ thuộc dịch vụ ngoài (payOS) | Không kiểm tự động được tiền thật | Sandbox trong backend + ca thủ công |
| Dùng thương hiệu Nike | Vấn đề bản quyền | Chỉ học, chạy local, không triển khai công khai |

| Phê duyệt | Họ tên | Ngày | Ký |
|---|---|---|---|
| Người lập | | 13/12/2026 | |
| Giảng viên hướng dẫn | | | |
