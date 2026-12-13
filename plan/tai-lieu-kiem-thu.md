---
title: Tài liệu kiểm thử — test plan (IEEE 829), bộ test case test-cases.xlsx sinh tự động, ma trận truy vết, báo cáo lỗi, báo cáo kết quả
slug: tai-lieu-kiem-thu
status: done    # draft → approved → in-progress → done | blocked
dot: plan/thiet-ke-giay.md §8.3 (tài liệu kiểm thử ở docs/kiem-thu/), §9 lát 4.4, §10 (ca kiểm thử trọng điểm xuyên lát); docs/chuc-nang/kiem-thu-hoi-quy.md §6 (lỗi ghi lại cho lát 4.4)
module_be: —              # không đổi SUT (backend / frontend); chỉ automation/scripts + docs/kiem-thu
resource_code: —
created: 2026-12-13
approved: 2026-12-13
---

# Tài liệu kiểm thử

## 1. Mục tiêu và phạm vi

Hoàn thiện bộ tài liệu kiểm thử cho quyển báo cáo đồ án ở `docs/kiem-thu/`, theo đủ 5 mục của `thiet-ke-giay.md` §8.3. Phần dữ liệu lớn (bộ test case, ma trận truy vết) **sinh bằng script** từ nguồn sự thật đã có: bảng §9 của từng plan, tiêu đề `TC-xx` trong spec Playwright, chú thích `plan <slug> … TC-xx` trong JUnit, và kết quả chạy. Thêm một lát mới chỉ cần chạy lại `pnpm docs:test-cases` là tài liệu tự cập nhật, không phải chép tay.

Lát này không đổi backend hay frontend. "Phiên A" là script + gắn nhãn truy vết; "phiên B" là chạy hồi quy toàn bộ rồi viết tài liệu (§7, §8).

| Có làm | Không làm |
|---|---|
| `automation/scripts/test-catalog.mjs` (`pnpm docs:test-cases`): đọc plan + danh sách test + kết quả → `docs/kiem-thu/test-cases.xlsx` + `docs/kiem-thu/ma-tran-truy-vet.md` | Công cụ quản lý test (TestRail, Xray), import ngược từ Excel vào plan |
| Gắn nhãn cho test nằm ngoài file cùng tên slug (annotation `tc`), bổ sung chú thích TC ở JUnit còn thiếu | Viết thêm test nghiệp vụ mới (chỉ gắn nhãn, trừ khi TC của plan chưa được tự động hoá: ghi vào "Chưa truy vết") |
| `docs/kiem-thu/ca-thu-cong.md` (ca kiểm tay, ví dụ thanh toán payOS thật), `docs/kiem-thu/yeu-cau.json` (10 yêu cầu trọng điểm §10 → TC) | Kiểm thử hiệu năng / tải, bảo mật chuyên sâu (pentest) |
| `docs/kiem-thu/test-plan.md` theo IEEE 829 | Bản Word / PDF của quyển (người dùng dàn trang; tài liệu này là nguồn) |
| `docs/kiem-thu/bao-cao-loi.md`: mọi lỗi đã tìm được trong dự án, mẫu bug report đầy đủ | Sửa các lỗi còn mở (#13, #15, `GlobalExceptionHandler`): chỉ ghi nhận |
| `docs/kiem-thu/bao-cao-ket-qua.md`: một lần hồi quy toàn bộ (5 project, 3 pha) + JUnit mọi module, số liệu theo trình duyệt / khu vực / chức năng, so với 22/11 | Chạy CI (2 workflow đang tắt từ 01/12, §11 câu 2) |

## 2. Tác nhân và phân quyền

| Tác nhân | Việc |
|---|---|
| Người viết test / người làm lát mới | Chạy `pnpm docs:test-cases` sau khi lát xong (thêm vào checklist `/doc-chuc-nang`, §7 mục 8) |
| Người đọc quyển báo cáo / hội đồng | Đọc `test-plan.md`, mở `test-cases.xlsx`, tra ma trận, đọc báo cáo lỗi / kết quả |

Không có API hay quyền mới.

## 3. Luồng hoạt động

**Luồng chính: sinh bộ test case + ma trận**
1. (Tuỳ chọn) chạy hồi quy để có kết quả mới: `pnpm test` → `pnpm report:all` (ra `playwright-report-all/results.json`); `mvn test` ở `backend/` (ra `target/surefire-reports/TEST-*.xml`).
2. `cd automation && pnpm docs:test-cases`.
3. Script đọc:
   - `plan/*.md` có `status` ∈ {`in-progress`, `done`} (bỏ `_template.md`, `README.md`, `thiet-ke-giay.md`): mọi dòng bảng bắt đầu `| TC-` trong mục `## 9.`, 6 cột ID / Loại / Mô tả / Tiền điều kiện / Bước / Kết quả mong đợi; lấy thêm `title`, lát (tra bảng `plan/README.md`);
   - danh sách test Playwright: `playwright test --list --reporter=json` của 3 pha (thường / `@stock` / `@reset`, như `check-tags.mjs`, không cần backend), mỗi test có file, dòng, tiêu đề, tag, project, annotation;
   - JUnit: file `backend/*/src/test/**/*.java` có chú thích chứa `plan <slug>` và các `TC-xx` cùng câu → lớp test; kết quả từ `backend/*/target/surefire-reports/TEST-<lớp>.xml` (nếu có);
   - kết quả lúc nghiệm thu: bảng kiểm thử trong `docs/chuc-nang/<slug>.md` (dòng `| TC-xx | … | Pass |`);
   - `docs/kiem-thu/ca-thu-cong.md`, `docs/kiem-thu/yeu-cau.json`.
4. Ghép: TC của plan ↔ test tự động theo luật §5.2 → ghi xlsx (5 sheet, §5.3) và `ma-tran-truy-vet.md` (§5.4). In tóm tắt ra stdout, thoát 0.

**Luồng thay thế**
- A1: chưa có `results.json` hoặc surefire → cột "Kết quả hồi quy" là "Chưa chạy", vẫn sinh đủ tài liệu.
- A2: `--results <file>` dùng file kết quả khác (ví dụ báo cáo tải từ CI).
- A3: `--check`: không ghi file, chỉ in "Chưa truy vết" và thoát 1 nếu còn TC tự động hoá được mà chưa thấy test (dùng ở TC-04, có thể gắn CI sau).

**Ngoại lệ**
- E1: `yeu-cau.json` hoặc annotation trỏ tới `<slug> TC-xx` không có trong plan → in `file — lý do`, thoát 1, không ghi file nửa vời.
- E2: bảng §9 của một plan sai số cột → in `plan/<slug>.md:<dòng> — cần 6 cột`, thoát 1.

## 4. Cơ sở dữ liệu

Không đổi.

## 5. Hợp đồng đầu ra (cố định — nguồn sự thật cho script và tài liệu)

### 5.1 Lệnh

`automation/package.json`: `"docs:test-cases": "node scripts/test-catalog.mjs"`. Tham số: `--results <json>` (mặc định `playwright-report-all/results.json`), `--out-dir <dir>` (mặc định `../docs/kiem-thu`), `--check`. Thư viện ghi Excel: `exceljs` (devDependency, MIT).

Hàm `listPhase` của `check-tags.mjs` tách ra `scripts/lib/list-tests.mjs` dùng chung (check-tags giữ nguyên hành vi).

### 5.2 Luật ghép TC ↔ test

| Nguồn | Luật | Ví dụ |
|---|---|---|
| Playwright, cùng tên | test có tiêu đề bắt đầu `TC-xx` trong file có tên gốc (bỏ `.api.spec.js` / `.spec.js`) **bằng** slug | `tests/api/thanh-toan-payos.api.spec.js` "TC-04 …" → `thanh-toan-payos` TC-04 |
| Playwright, khác file | annotation tĩnh `{ type: 'tc', description: '<slug> TC-xx' }` (một test có thể có nhiều annotation) | TC-42 trong `tests/a11y/kiem-thu-giao-dien.spec.js` thêm `dashboard-giay TC-18` |
| JUnit | file test có chú thích chứa `plan <slug>` + `TC-xx` (hoặc khoảng `TC-20 → TC-22`) | `DashboardServiceTest` "Plan dashboard-giay §9: TC-20 → TC-22" |
| Thủ công | dòng `M-xx` trong `ca-thu-cong.md`, cột "TC liên quan" | `M-01` → `thanh-toan-payos` (§10 kiểm tay) |

- Một TC nhiều test (data-driven, nhiều project): gộp 1 dòng, cột "Số ca" = số test khác nhau (theo file + dòng + tiêu đề), cột "Project" liệt kê project chạy.
- **Kết quả hồi quy** của một TC: "Fail" nếu có test `unexpected`; ngược lại "Flaky" nếu có `flaky`; "Pass" nếu ≥ 1 test `expected`; "Skip" nếu mọi test `skipped`; "Chưa chạy" nếu không có trong kết quả. JUnit: "Pass" khi lớp có 0 failure / error.
- **Hình thức**: `api` → "Tự động — Playwright API"; `e2e` → "Tự động — Playwright UI"; `unit` → "Tự động — JUnit"; loại khác (`khung`, `ci`, `tai-lieu`, …) → "Kiểm bằng lệnh / script (theo plan)"; `M-xx` → "Thủ công".
- **Ưu tiên**: có `@smoke` → "Cao"; `M-xx` lấy theo file; còn lại → "Trung bình"; loại `khung` / `ci` / `tai-lieu` → "Thấp".
- **Dữ liệu kiểm thử**: các đường dẫn `data/…` xuất hiện trong cột Tiền điều kiện / Bước của plan, cộng với `automation/data/*` mà file spec import (đọc dòng `import … from '../../data/…'`).

### 5.3 `docs/kiem-thu/test-cases.xlsx`

| Sheet | Nội dung |
|---|---|
| **Tổng hợp** | 1 dòng / lát: Lát, Slug, Chức năng, Số TC, theo loại (api / e2e / unit / khác), Tự động hoá (%), Pass, Fail, Flaky, Skip, Chưa chạy; dòng **Tổng** cuối |
| **Test case** | 1 dòng / TC, cột: Mã (`<slug>/TC-xx`), Lát, Chức năng, Loại, Hình thức, Ưu tiên, Mô tả, Tiền điều kiện, Bước, Dữ liệu kiểm thử, Kết quả mong đợi, Spec / lớp test (`file:dòng`), Tag, Project, Số ca, Kết quả nghiệm thu, Kết quả hồi quy |
| **Thủ công** | các ca `M-xx` (cùng cột "Test case" + Người kiểm, Ngày kiểm) |
| **Truy vết** | Yêu cầu (`R-xx` từ `yeu-cau.json` + mỗi lát là một yêu cầu `F-<lát>`) → Mã TC → Spec / lớp test → Kết quả |
| **Chưa truy vết** | (a) TC loại `api` / `e2e` / `unit` không tìm thấy test; (b) test Playwright có `TC-xx` không khớp plan nào (file không phải slug, không annotation) |

Định dạng: hàng tiêu đề in đậm, nền xám nhạt, cố định (freeze) hàng 1 và cột 1, bật AutoFilter, cột chữ dài wrap text, rộng cột cố định. Màu ô "Kết quả": Pass xanh, Fail đỏ, Flaky vàng, Skip / Chưa chạy xám. Thuộc tính file `created` / `modified` = thời điểm của `results.json` (không dùng giờ hiện tại) để chạy lại cùng dữ liệu cho ra cùng nội dung.

### 5.4 `docs/kiem-thu/ma-tran-truy-vet.md` (sinh tự động, không sửa tay)

```markdown
# Ma trận truy vết yêu cầu → test case → spec

> Sinh bởi `pnpm docs:test-cases` từ plan/*.md, danh sách test và kết quả chạy <ngày giờ của results.json>. Không sửa tay.

## 1. Yêu cầu trọng điểm (plan/thiet-ke-giay.md §10)
| Yêu cầu | Nội dung | Test case | Spec | Kết quả |
## 2. Theo chức năng
| Lát | Chức năng | Số TC | Tự động | Pass | Không pass | Chưa truy vết |
## 3. Chi tiết từng chức năng
### 2.3a thanh-toan-payos — Thanh toán payOS
| TC | Loại | Mô tả | Spec / lớp test | Kết quả |
```

### 5.5 `docs/kiem-thu/yeu-cau.json` (viết tay)

```json
{ "requirements": [
  { "id": "R-01", "text": "Lọc kết hợp ra đúng số lượng, khớp facets và API; F5 / Back giữ bộ lọc",
    "tests": ["danh-sach-giay TC-05", "kiem-thu-hoi-quy TC-08"] }
] }
```
10 yêu cầu `R-01` → `R-10` đúng thứ tự §10 của `thiet-ke-giay.md`, cộng `R-11` cho phân quyền quản trị (role / permission / khoá tài khoản, lát `quan-ly-nguoi-dung`). Mỗi yêu cầu ≥ 1 TC; TC chọn ở phiên A bằng cách đọc §9 các plan.

### 5.6 `docs/kiem-thu/ca-thu-cong.md`

Bảng `| ID | TC liên quan | Ưu tiên | Mô tả | Tiền điều kiện | Bước | Kết quả mong đợi | Người kiểm | Ngày | Kết quả |`. Ít nhất: M-01 thanh toán payOS thật trả thành công, M-02 huỷ trên trang payOS thật (thanh-toan-payos §10), M-03 xem bằng mắt ảnh chuẩn visual sau khi cập nhật, M-04 mở `test-cases.xlsx` bằng Excel / LibreOffice. Ca chưa kiểm ghi "Chưa kiểm", không bịa kết quả.

### 5.7 `docs/kiem-thu/bao-cao-loi.md`

Mỗi lỗi một mục `### BUG-xx <tiêu đề>` với bảng: Mức độ (Nghiêm trọng / Cao / Trung bình / Thấp), Ưu tiên, Thành phần (BE / FE / Test / Môi trường / A11y), Phát hiện ở (lát + TC), Môi trường, Bước tái hiện, Kết quả mong đợi, Kết quả thực tế, Bằng chứng (ảnh / trace / log / issue), Nguyên nhân, Cách sửa (commit / PR), TC hồi quy, Trạng thái (Đã sửa / Mở / Không sửa). Đầu file có bảng tổng hợp + thống kê theo thành phần và mức độ.

Danh sách lỗi đã biết (phiên A đối chiếu `docs/chuc-nang/*.md`, plan §12, issue GitHub để bổ sung, không bỏ sót):

| Dự kiến | Lỗi | Nguồn | Trạng thái |
|---|---|---|---|
| BUG-01 | Đăng ký đồng thời trả 400 "Invalid data": deadlock InnoDB ở `refresh_token` (19/80 thành công) | `yeu-thich` → `sua-deadlock-dang-ky` | Đã sửa |
| BUG-02 | Mất mạng lúc "Place Order": nút kẹt, có mạng lại đơn tự gửi | `kiem-thu-hoi-quy` §6 #1 | Đã sửa |
| BUG-03 | Hết phiên ở `/checkout`: 401 mãi, không về `/signin` | `kiem-thu-hoi-quy` §6 #2 | Đã sửa |
| BUG-04 | `GlobalExceptionHandler` che lỗi DB thành 400 "Invalid data", không ghi log | `kiem-thu-hoi-quy` §6 #3 | Mở |
| BUG-05 | Đăng ký trùng email đồng thời deadlock ở `user_app` | issue #13 | Mở |
| BUG-06 | Test chập chờn `yeu-thich` TC-01 khi chạy cùng `reset` | issue #14 | Đã sửa |
| BUG-07 | Test chập chờn `sua-deadlock-dang-ky` TC-04 khi tải nặng | issue #15 | Mở |
| BUG-08 → BUG-11 | 4 lỗi a11y V1 → V4 (12 vi phạm "chặn") | `kiem-thu-giao-dien` §3, `so-lieu/2026-11-22-a11y-truoc.md` | Đã sửa |
| BUG-12 | `listCartRows` với giỏ rỗng (unit test bắt được) | `gio-hang` §5 | Đã sửa |
| BUG-13 | `FRONTEND_URL` cũ (4200) làm link thanh toán / `returnUrl` sai cổng | `thanh-toan-payos` §12 | Đã sửa (cấu hình) |
| BUG-14 | Badge "Awaiting Payment" tương phản 2,9:1 (không đạt AA) | `thanh-toan-payos` §12 | Đã sửa trước khi phát hành |
| BUG-15 | Vite dev server treo module > 10 giây khi chạy nhóm `@stock` 4 worker | `thanh-toan-payos` §12 | Môi trường, có cách tránh |

Lỗi mới tìm được khi chạy hồi quy ở phiên B cũng ghi vào đây.

### 5.8 `docs/kiem-thu/bao-cao-ket-qua.md`

Mục: 1. Phạm vi và môi trường lần chạy (commit, máy, phiên bản Node / Playwright / trình duyệt / Java / MySQL); 2. Tổng hợp (số test, đạt, chập chờn, lỗi, bỏ qua, tỉ lệ đạt, thời gian), **lấy nguyên từ** `so-lieu/<ngày>-local.md`; 3. Theo trình duyệt (thời gian, số bỏ qua có chủ đích, ví dụ test chỉ chạy desktop); 4. Theo chức năng (từ sheet "Tổng hợp"); 5. JUnit theo module; 6. A11y (`report:a11y`); 7. Visual; 8. Lỗi và test chập chờn (trỏ `bao-cao-loi.md`); 9. So với lần đo 22/11/2026; 10. Đánh giá tiêu chí ra của `test-plan.md` và kết luận. Kèm ảnh Allure Overview + Trend và báo cáo HTML ở `docs/kiem-thu/img/`.

### 5.9 `docs/kiem-thu/test-plan.md` (IEEE 829)

Đủ 16 mục, đánh số đúng thứ tự: 1. Định danh, 2. Giới thiệu và tài liệu tham chiếu, 3. Hạng mục kiểm thử, 4. Rủi ro phần mềm, 5. Tính năng được kiểm thử, 6. Tính năng không kiểm thử, 7. Cách tiếp cận (mức kiểm thử, kỹ thuật thiết kế ca: phân vùng tương đương, giá trị biên, bảng quyết định, chuyển trạng thái, đoán lỗi, đồng thời; công cụ), 8. Tiêu chí đạt / không đạt, 9. Tiêu chí tạm dừng / tiếp tục, 10. Sản phẩm bàn giao, 11. Nhiệm vụ, 12. Môi trường, 13. Trách nhiệm, 14. Nhân sự và đào tạo, 15. Lịch (mốc từng lát theo git log, 18/11 → 13/12/2026), 16. Rủi ro dự án và phê duyệt. Số liệu (số plan, số TC, số test) lấy từ sheet "Tổng hợp", không gõ tay số khác.

## 6. Giao diện

Không có giao diện mới. Tiêu đề sheet, tên cột, nhãn kết quả ở §5.3 là chuỗi cố định (tiếng Việt, vì là tài liệu báo cáo).

## 7. Việc phiên A (Claude): script + gắn nhãn truy vết

1. `pnpm add -D exceljs` trong `automation/`.
2. `scripts/lib/list-tests.mjs` (tách `listPhase` từ `check-tags.mjs`, đọc thêm `annotations`); `check-tags.mjs` import lại, kết quả `pnpm check:tags` không đổi.
3. `scripts/test-catalog.mjs` theo §3 / §5, các hàm thuần (đọc bảng plan, ghép, tính kết quả) tách ra `scripts/lib/catalog.mjs` để test.
4. Chạy `pnpm docs:test-cases --check` → xử lý từng dòng "Chưa truy vết":
   - test khác file → thêm annotation `tc` (chỉ thêm option, không đổi tiêu đề / thân test);
   - JUnit thiếu chú thích → thêm dòng javadoc `Plan <slug> §9: TC-xx` ở lớp test (không đổi code test);
   - test không thuộc plan nào (ví dụ `auth.api.spec.js`, `role.spec.js`, `admin-login.spec.js` từ thời `khung-automation`) → annotation trỏ đúng TC của `khung-automation` hoặc lát tương ứng; không khớp TC nào thì ghi vào §12 kèm lý do và để trong sheet "Chưa truy vết";
   - TC loại `api` / `e2e` / `unit` của plan thật sự **không có** test → **không** viết test mới ở lát này, liệt kê ở §12 + báo cáo kết quả mục "Độ phủ".
5. `docs/kiem-thu/yeu-cau.json`, `docs/kiem-thu/ca-thu-cong.md` (§5.5, §5.6).
6. Test cho script: `automation/tests/api/tai-lieu-kiem-thu.api.spec.js`. Đặt ở `tests/api/` vì project `api` chỉ nhận thư mục này, nên chạy một lần, không mở trình duyệt, không gọi backend. Gồm TC-01 → TC-08 với dữ liệu mẫu nhỏ trong `automation/data/catalog-fixture/` (2 plan giả, 1 results.json giả, 1 surefire XML giả, 1 file Java giả). Tag `@regression`, tiêu đề `TC-xx`; tên file trùng slug nên tự ghép vào ma trận.
7. Nghiệm thu phiên A: TC-01 → TC-09, TC-14 xanh; `pnpm lint`, `pnpm exec prettier --check .`, `pnpm check:tags` xanh. Ghi §12 "phiên A xong".
8. Skill `.claude/skills/doc-chuc-nang/SKILL.md` bước 1: thêm dòng chạy `pnpm docs:test-cases` sau khi lát xong và add `docs/kiem-thu/test-cases.xlsx` + `ma-tran-truy-vet.md` vào commit của lát.

## 8. Việc phiên B (Claude): hồi quy toàn bộ + tài liệu

1. Preflight như `/cook`: Docker MySQL / MinIO, backend :9500, frontend. `quan-ly-nguoi-dung` đã xong (§11 câu 1).
2. JUnit mọi module: `cd backend && mvn -q "-Djooq.codegen.skip=true" test`.
3. Hồi quy đủ 5 project, 3 pha: `cd automation && pnpm test` → `pnpm report:all` → `pnpm report:summary --out ../docs/kiem-thu/so-lieu/<ngày>-local.md` → `pnpm report:a11y` → `pnpm allure:generate`; chụp Allure Overview / Trend / Behaviors và trang HTML report vào `docs/kiem-thu/img/`. Test đỏ: chạy lại riêng để phân biệt lỗi SUT / test chập chờn / môi trường; lỗi SUT ghi BUG mới (không sửa SUT ở lát này, trừ khi người dùng bảo).
4. `pnpm docs:test-cases` với kết quả vừa chạy → xlsx + ma trận.
5. Viết `test-plan.md`, `bao-cao-loi.md`, `bao-cao-ket-qua.md` (§5.7 → §5.9); cập nhật `docs/kiem-thu/README.md` (bảng tài liệu) và mục "tài liệu kiểm thử" ở `README.md` gốc nếu có.
6. Kiểm TC-10 → TC-13; ghi §12 "phiên B xong".

## 9. Test case

Loại: `khung` = kiểm script (tự động ở `tests/api/tai-lieu-kiem-thu.api.spec.js` hoặc bằng lệnh) · `chạy` = lần hồi quy thật · `tai-lieu` = kiểm tài liệu bằng đối chiếu.

| ID | Loại | Mô tả | Tiền điều kiện | Bước | Kết quả mong đợi |
|---|---|---|---|---|---|
| TC-01 | khung | Đọc bảng §9 của plan | fixture 2 plan: A `done` 3 TC (1 dòng có `\|` thoát trong ô), B `draft` 2 TC; `_template.md` | gọi hàm đọc plan | chỉ lấy A, đúng 3 TC, 6 trường mỗi TC, ô có `\|` giữ nguyên ký tự `\|`; B và `_template` bị bỏ. Trên repo thật: tổng TC = tổng `grep -cE "^\| TC-"` trong §9 các plan `done` / `in-progress` |
| TC-02 | khung | Ghép Playwright cùng tên + data-driven | danh sách test giả: `tests/api/a.api.spec.js` "TC-01" × 3 ca (cùng dòng) × 2 project, "TC-02" 1 ca | ghép | A/TC-01: "Số ca" 3, "Project" "api, chromium", Spec `tests/api/a.api.spec.js:<dòng>`; A/TC-02: 1 ca |
| TC-03 | khung | Annotation khác file + test mồ côi | test `tests/a11y/x.spec.js` "TC-42" có annotation `A TC-03`; test `tests/admin/zz.spec.js` "TC-01" không annotation | ghép | A/TC-03 trỏ `tests/a11y/x.spec.js`; `zz.spec.js` TC-01 nằm ở "Chưa truy vết" mục (b); annotation trỏ `A TC-99` → thoát 1, in "annotation tc 'A TC-99' không có trong plan/A.md" |
| TC-04 | khung | JUnit + `--check` | file Java giả có javadoc "Plan A §9: TC-04 → TC-05", surefire XML giả lớp đó 2 test 0 lỗi; 1 TC `unit` của A không có lớp nào | ghép; chạy `--check` | TC-04, TC-05 "Tự động — JUnit", Pass; TC thiếu lớp ở "Chưa truy vết" (a); `--check` thoát 1 và in đúng mã TC đó; bỏ TC đó khỏi fixture → `--check` thoát 0 |
| TC-05 | khung | Tính kết quả hồi quy | results.json giả: một TC có 1 `expected` + 1 `unexpected`; một TC `flaky`; một TC chỉ `skipped`; một TC không có trong kết quả | ghép | lần lượt "Fail", "Flaky", "Skip", "Chưa chạy"; sheet "Tổng hợp" của A: Fail 1, Flaky 1, Skip 1, Chưa chạy 1 |
| TC-06 | khung | Cấu trúc xlsx | sau khi sinh từ fixture | đọc lại bằng `exceljs` | đúng 5 sheet theo thứ tự §5.3; hàng 1 sheet "Test case" đúng 17 tiêu đề; có freeze (`ySplit` 1, `xSplit` 1), AutoFilter; ô "Pass" nền xanh, "Fail" đỏ; chữ tiếng Việt có dấu đọc lại nguyên vẹn |
| TC-07 | khung | Chạy lại cho cùng kết quả | sau TC-06 | sinh lần 2 cùng dữ liệu | `ma-tran-truy-vet.md` giống hệt (so byte); mọi giá trị ô của mọi sheet giống hệt; `created` của workbook = thời điểm trong results.json |
| TC-08 | khung | Ca thủ công + yêu cầu | `ca-thu-cong.md` giả 2 ca; `yeu-cau.json` giả: R-01 → `A TC-01`; R-02 → `A TC-77` | sinh | 2 ca ở sheet "Thủ công" với "Hình thức" "Thủ công"; R-02 tham chiếu sai → thoát 1, in "yeu-cau.json R-02: A TC-77 không có trong plan/A.md", không ghi file nào |
| TC-09 | khung | Trên repo thật sau khi gắn nhãn | §7 mục 4 xong | `pnpm docs:test-cases --check` | thoát 0, hoặc chỉ còn các mục đã ghi lý do ở §12; mọi `R-01` → `R-11` có ≥ 1 TC; mỗi lát `done` có dòng ở "Tổng hợp" |
| TC-10 | chạy | Hồi quy toàn bộ | phiên B §8 bước 1–3 | `mvn test`; `pnpm test`; `report:all`; `report:summary --out` | JUnit 0 lỗi; Playwright 0 lỗi ở cả 3 pha, đủ 5 project (chập chờn nếu có thì ghi rõ test + lý do trong báo cáo); có `so-lieu/<ngày>-local.md` |
| TC-11 | tai-lieu | Test plan đủ và khớp số | sau TC-10 | đối chiếu `test-plan.md` với §5.9 và sheet "Tổng hợp" | đủ 16 mục đúng thứ tự; số plan / TC / test trong tài liệu bằng số của sheet "Tổng hợp" và `so-lieu` |
| TC-12 | tai-lieu | Báo cáo lỗi đầy đủ | sau TC-10 | đối chiếu `bao-cao-loi.md` với §5.7 | ≥ 15 BUG; mỗi BUG đủ 14 trường; mỗi BUG "Đã sửa" có TC hồi quy tồn tại trong ma trận với kết quả Pass; mỗi BUG "Mở" có link issue GitHub; bảng thống kê đầu file khớp số mục |
| TC-13 | tai-lieu | Ba nguồn số khớp nhau | sau TC-10 | so `bao-cao-ket-qua.md` mục 2 với `so-lieu/<ngày>-local.md` và sheet "Tổng hợp" | tổng test, đạt, lỗi, bỏ qua bằng nhau; số TC theo chức năng bằng sheet "Tổng hợp"; có ảnh Allure Overview + Trend |
| TC-14 | khung | Không làm lệch bộ test | trước / sau §7 mục 4 | `playwright test --list` 3 pha (đếm test); `pnpm check:tags`; `pnpm lint`; `prettier --check` | số test mỗi pha không đổi (trừ test mới của TC-01 → TC-08); check-tags 0 lỗi; lint / prettier xanh |

## 10. Tiêu chí hoàn thành

- [x] Mọi TC ở §9 pass
- [x] Có đủ ở `docs/kiem-thu/`: `test-plan.md`, `test-cases.xlsx`, `ma-tran-truy-vet.md`, `bao-cao-loi.md`, `bao-cao-ket-qua.md`, `ca-thu-cong.md`, `yeu-cau.json`, `so-lieu/<ngày>-local.md`, ảnh ở `img/`
- [x] `pnpm lint`, `prettier --check`, `check:tags` xanh; `pnpm docs:test-cases` ghi trong `automation/README.md`
- [x] Có `docs/chuc-nang/tai-lieu-kiem-thu.md`

## 11. Rủi ro / câu hỏi mở

1. **Thứ tự**: cook `quan-ly-nguoi-dung` trước để báo cáo kết quả và ma trận có luôn lát đó. Đồng ý?
2. **CI đang tắt** (từ 01/12): báo cáo kết quả chỉ dùng số chạy local. Có muốn bật lại để có thêm một lần regression trên GitHub Actions (đa trình duyệt, có Trend) cho quyển không?
3. **Bằng chứng cho lỗi đã sửa**: lỗi đã sửa từ trước không tái hiện lại được để chụp ảnh. Đề xuất: bằng chứng là link commit / PR / issue, bảng "trước" của a11y, log / response trích từ tài liệu lát. Chỉ chụp ảnh mới cho lỗi còn mở tái hiện được (BUG-04 / BUG-05). Được không?
4. **Ca thủ công M-01 / M-02** (payOS thật) cần bạn làm tay; nếu chưa làm thì để "Chưa kiểm" trong báo cáo.
5. **Branch**: `feature/tai-lieu-kiem-thu` đã tồn tại (PR #9 đã merge, chứa hướng dẫn cài đặt / tài liệu học / kịch bản demo). Ở phiên C sẽ tạo `feature/tai-lieu-kiem-thu-2` thay vì dùng lại branch cũ.
6. **TC chưa tự động hoá** (nếu `--check` tìm thấy): đề xuất chỉ liệt kê trong "Độ phủ" của báo cáo, không viết test bù ở lát này. Hay bạn muốn viết bù luôn?
7. `test-cases.xlsx` là file nhị phân, mỗi lát sau commit lại cả file (vài trăm KB). Chấp nhận, hay chỉ commit ở lát này và lát cuối?

## 12. Nhật ký thực hiện (do /cook và /doc-chuc-nang ghi — nối các phiên A/B/C)

| Thời điểm | Sự kiện |
|---|---|
| 2026-12-13 | Lập plan (draft). Đã có: 20 plan `done` với bảng §9 cùng 6 cột (439 TC), tiêu đề test bắt đầu `TC-xx` (`check:tags` bắt buộc), `report:all` / `report:summary` / `report:a11y` / Allure, số liệu 22/11 ở `docs/kiem-thu/so-lieu/`, hướng dẫn cài đặt / tài liệu học / kịch bản demo (PR #9). TC khác file đã thấy: a11y / visual của `kiem-thu-giao-dien` chứa TC của `yeu-thich`, `don-cua-toi`, `dashboard-giay`, `thanh-toan-payos`. JUnit ghi TC bằng chú thích chưa đồng nhất |
| 2026-12-13 | Người dùng duyệt plan (§11 theo đề xuất) và giao việc cho agy `gemini-4-neon-high` qua Orca (memory `agy-code-tai-lieu-kiem-thu`). Preflight: MySQL / MinIO healthy, backend :9500 → 200. File bẩn có sẵn (không thuộc lát): `automation/pages/AdminProductFormPage.js`, 3 ảnh visual chromium, jOOQ generated ở `backend/entity`. Claude viết spec nghiệm thu `tests/api/tai-lieu-kiem-thu.api.spec.js` (TC-01 → TC-08, đỏ vì chưa có `exceljs` / `catalog.mjs`) + `data/catalog-fixture/`; chốt giao diện hàm `parsePlans` / `generate` và luật bổ sung (ID `TC-U2`, khớp kết quả theo file + dòng + tiêu đề + project, `--check` chỉ chặn mục a) ở `plan/tasks/tai-lieu-kiem-thu-a.md` |
| 2026-12-13 | agy hỏi: `fs.cpSync` (Node 22, Windows) mã hoá sai đường dẫn có dấu (`outputPath` theo tiêu đề test) → 6/8 test không thấy `plan/A.md`. Lỗi ở phần chuẩn bị dữ liệu của spec, không phải hợp đồng: Claude thay bằng `copyDir` (mkdir + copyFile), khẳng định giữ nguyên |
| 2026-12-13 | agy `worker_done`: `exceljs` (devDep), `scripts/lib/list-tests.mjs` (tách `listPhase`, thêm `annotations`; `check-tags.mjs` import lại), `scripts/lib/catalog.mjs` + `scripts/test-catalog.mjs` (`pnpm docs:test-cases`), README automation + skill `/doc-chuc-nang` (bước chạy `docs:test-cases`), `docs/kiem-thu/yeu-cau.json` (R-01 → R-11), `ca-thu-cong.md` (M-01 → M-04, "Chưa kiểm"), sinh `test-cases.xlsx` + `ma-tran-truy-vet.md` (từ results.json 22/11 — phiên B sinh lại). Gắn annotation `tc` ở 7 spec (auth.api, role.api, admin-login, role, a11y / visual `kiem-thu-giao-dien`, e2e-flows `kiem-thu-hoi-quy`); 17 TC JUnit đã có chú thích sẵn, không sửa Java |
| 2026-12-13 | Claude review: diff test (`git diff -w`) chỉ thêm option `annotation`, phần còn lại là prettier ngắt dòng (printWidth 100). Thêm `data/catalog-fixture/` vào `.prettierignore` (mô phỏng plan, plan/ không qua prettier); format 5 file cũ lệch prettier từ trước (`data/product-admin-invalid.json`, `data/user-invalid.json`, `tests/admin/quan-ly-giay.spec.js`, `tests/api/quan-ly-giay.api.spec.js`, `tests/api/sua-deadlock-dang-ky.api.spec.js`) — chỉ khoảng trắng |
| 2026-12-13 | Nghiệm thu phiên A (Claude tự chạy): TC-01 → TC-08 8/8 pass (project api); TC-14: `check:tags` 1480 test (main 1181 / stock 285 / reset 14), 0 lỗi, 1 cảnh báo cũ; `pnpm lint` 0 error (31 warning cũ, file mới sạch); `prettier --check .` xanh. TC-09: `docs:test-cases --check` → 22 plan, 512 TC, 465 tự động (90,8 %); còn **6 mục (a)** đều là dòng "Hồi quy" (chạy lại cả bộ spec, không có test riêng): chi-tiet-giay TC-27, danh-sach-giay TC-31, dat-hang TC-24, gio-hang TC-27, sua-deadlock-dang-ky TC-08 (chạy `test:api` 3 lần), tieng-anh-cua-hang TC-18 → không viết test (§11 câu 6), liệt kê ở mục "Độ phủ" của báo cáo kết quả; **2 cảnh báo (b)**: visual TC-43 / TC-44 (`/admin/products`, `/admin/orders`, thêm ở commit payOS) không có dòng trong plan nào → ghi ở báo cáo. `--check` thoát 1 vì 6 mục (a) này (đã ghi lý do — đạt TC-09 theo §9). **phiên A xong** |
| 2026-12-13 | **Phiên B** (Claude tự làm, không qua Orca). Preflight: MySQL / MinIO healthy, backend :9500 → 200. JUnit mọi module: 4 module, 21 lớp, 123 test, 0 lỗi. Hồi quy toàn bộ chạy **4 lần**: lần 1 1139 đạt / 7 lỗi (5 `goto` bị huỷ firefox / webkit, 2 timeout; chạy lại riêng 5 xanh, 2 đỏ ổn định); lần 2 1142 / 4; lần 3 1143 / 3; **lần 4 chính thức** (có visual qua `E2E_PW_WS`) 1480 test, **1178 đạt, 2 lỗi, 300 bỏ qua, 99,8 %**, 27 phút 23 giây → `so-lieu/2026-12-13-local.md`, `so-lieu/2026-12-13-a11y.md` (85 lần quét, 47 trang, chặn 0), Allure có Trend, `img/05` → `10` (`report:shots`) |
| 2026-12-13 | **Sửa ở spec (chỉ thời điểm chờ, không đổi kiểm tra, không retry)** vì Firefox / WebKit huỷ `goto` khi router trang trước còn điều hướng dở (BUG-19, trace TC-23: lượt tải `/admin` đến 40 ms sau khi `goto` bắt đầu): `quan-ly-nguoi-dung.spec.js` `adminSignIn` chờ heading trang chào (TC-23 đỏ 3/3 → xanh 9/9 trên 3 trình duyệt); `kiem-thu-hoi-quy.spec.js` `waitForResult` chờ `order-view-link` (19/19 firefox). `don-cua-toi` TC-15: thử chờ heading trang đích, vẫn đỏ 2/3 → **gỡ**, để mở (#25). Lint cấm `networkidle` nên không dùng. **Ảnh chuẩn visual**: `test:visual` đỏ 4 ảnh quản trị chromium (`admin-dashboard`, `admin-roles`, `admin-products`, `admin-orders`, 1580–1592 px, diff chỉ ở nhóm "System" do lát `quan-ly-nguoi-dung` thêm "Users") → `test:visual:update -g "TC-13\|TC-14\|TC-43\|TC-44" --project=chromium`, xem bằng mắt, `test:visual` 38/38 (BUG-18). Lưu ý: chạy `test:visual` riêng xoá `allure-results/` + `a11y-results/` của lần trước (`run-phases` dọn đầu lần chạy) → lần chính thức chạy cả bộ kèm visual |
| 2026-12-13 | 2 lỗi lần chính thức, đều không phải SUT: `don-cua-toi` TC-15 firefox (BUG-19, #25); `quan-ly-nguoi-dung` TC-20 webkit timeout do tải (trace: đi tới gần bước cuối, ~1 s / thao tác; chạy riêng 3/3 xanh → BUG-15). BUG-20 (a11y `order-cancel-dialog` mobile báo `color-contrast` ở toast `sonner` đang hiện dần, lần 2 và 3; chạy riêng 6/6 xanh, lần 4 xanh). Người dùng đồng ý tạo issue: #23 (BUG-04), #24 (BUG-17), #25 (BUG-19), #26 (BUG-20) |
| 2026-12-13 | `pnpm docs:test-cases` từ kết quả lần 4: 22 plan, 512 TC (api 184, e2e 213, unit 62, khác 53), 465 tự động (90,8 %), 463 Pass, 2 Fail, 47 chưa chạy; R-01 → R-10 Pass, R-11 Fail (TC-20 webkit); "Chưa truy vết" 6 (a) + 2 (b) như phiên A. Viết `test-plan.md` (16 mục, bảng tính năng sinh từ sheet "Tổng hợp"), `bao-cao-loi.md` (20 BUG: 13 đã sửa, 6 mở, 1 không sửa; 0 Nghiêm trọng), `bao-cao-ket-qua.md` (10 mục, so 22/11), cập nhật `docs/kiem-thu/README.md`, `README.md` gốc |
| 2026-12-13 | **Nghiệm thu phiên B**: TC-10 **đạt có ghi chú** (JUnit 0 lỗi; Playwright 2 lỗi đã phân loại, không lỗi SUT, có `so-lieu/2026-12-13-local.md`); TC-11 đạt (16 mục đúng thứ tự; 22 plan / 512 TC / 1480 test khớp sheet + so-lieu); TC-12 đạt (20 BUG ≥ 15, mỗi BUG 14 trường — kiểm bằng script; mọi BUG "Đã sửa" có TC hồi quy Pass trong ma trận, BUG a11y / visual trỏ dòng khoảng `kiem-thu-giao-dien/TC-20 → TC-30`, `TC-01 → TC-14`; mọi BUG "Mở" có issue); TC-13 đạt (1480 / 1178 / 2 / 300 khớp so-lieu, theo chức năng khớp sheet, có ảnh Allure Overview + Trend); TC-14 đạt (`check:tags` 1480 test 0 lỗi 1 cảnh báo cũ, `lint` 0 error, `prettier --check` xanh, TC-01 → TC-08 8/8). Ca thủ công M-01 → M-04 vẫn "Chưa kiểm" (người dùng làm). **phiên B xong** |
| 2026-12-13 | **Phiên C**: viết `docs/chuc-nang/tai-lieu-kiem-thu.md` (14/14 TC, TC-09 / TC-10 đạt có ghi chú), chạy lại `pnpm docs:test-cases` (22 plan, 512 TC, 465 tự động), plan → `done`. Branch `feature/tai-lieu-kiem-thu-2` (§11 câu 5) tách từ `feature/quan-ly-nguoi-dung` vì PR #22 chưa merge; commit + push + mở PR vào `main` |
