# Task: tai-lieu-kiem-thu — phiên A (agy): script sinh bộ test case + gắn nhãn truy vết

Plan: `plan/tai-lieu-kiem-thu.md` (duyệt 13/12/2026). Đọc kỹ §3, §5 (hợp đồng đầu ra, cố định), §7, §9.
Lát này **không đổi SUT**: không sửa `backend/src/main/**`, `frontend/**`. Chỉ sửa trong phạm vi dưới.

## Test nghiệm thu đã có sẵn (Claude viết, KHÔNG sửa)

- `automation/tests/api/tai-lieu-kiem-thu.api.spec.js` (TC-01 → TC-08) + dữ liệu mẫu `automation/data/catalog-fixture/` (đọc `README.md` trong đó).
- Spec đang đỏ vì chưa có `exceljs` và `scripts/lib/catalog.mjs`. Đọc spec để biết chính xác tên cột, nhãn, message.
- Thấy spec mâu thuẫn với plan → **hỏi** (question), không tự sửa spec.

## Giao diện hàm bắt buộc (`automation/scripts/lib/catalog.mjs`)

```js
export function parsePlans(planDir)
// → { plans: Plan[], errors: string[] }
// Plan = { slug, title, status, file, lat, tcs: Tc[] }, Tc = { id, type, desc, pre, steps, expected, line }
// Chỉ plan status ∈ {done, in-progress}; bỏ _template.md, README.md, thiet-ke-giay.md.
// Chỉ dòng `| TC-` nằm trong mục `## 9.` (dừng ở `## ` kế tiếp). `\|` trong ô → ký tự `|`, không tách ô.
// Sai số cột → errors: `plan/<slug>.md:<dòng> — cần 6 cột` (E2).
// `lat` tra bảng plan/README.md cùng thư mục (cột 3 của dòng `| [<slug>](<slug>.md) |`), không có thì ''.

export async function generate({ root, tests, resultsFile, outDir, check = false })
// → { exitCode: 0 | 1, messages: string[], catalog }
// root: thư mục gốc repo (có plan/, backend/, docs/). tests: danh sách test như `--list`
//   ({ title, file /* tương đối automation/tests, '/' */, line, tags /* không có '@' */, project, phase, annotations }).
// resultsFile: results.json của Playwright (có thể không tồn tại → A1 "Chưa chạy").
// Đọc thêm: root/backend/*/src/test/**/*.java, root/backend/*/target/surefire-reports/TEST-*.xml,
//   root/docs/chuc-nang/<slug>.md (kết quả nghiệm thu), root/docs/kiem-thu/ca-thu-cong.md, root/docs/kiem-thu/yeu-cau.json.
// Ghi outDir/test-cases.xlsx + outDir/ma-tran-truy-vet.md (tạo outDir nếu thiếu).
// KHÔNG gọi process.exit, KHÔNG console.log trong lib (trả messages). Có lỗi E1/E2 → exitCode 1, KHÔNG tạo outDir / file nào.
// check = true → không ghi gì; exitCode 1 nếu còn mục "Chưa truy vết" (a); mục (b) chỉ là cảnh báo trong messages.
```

CLI `automation/scripts/test-catalog.mjs` (`pnpm docs:test-cases`): lấy `tests` bằng `scripts/lib/list-tests.mjs` (3 pha main / stock / reset), `root` = `..`, mặc định `--results playwright-report-all/results.json`, `--out-dir ../docs/kiem-thu`, `--check`; in `messages` + tóm tắt, `process.exit(exitCode)`.

## Chi tiết luật (bổ sung §5.2, khớp spec)

- ID TC: `TC-[A-Z]?\d+[a-z]?` (repo thật có `TC-U2`, `TC-05b`). Mã trong xlsx: `<slug>/TC-xx`.
- Khớp kết quả test ↔ results.json theo `file + line + title + projectName`. results.json: `suites` lồng nhau → `specs[]` (`file`, `line`, `title`) → `tests[]` (`projectName`, `status` ∈ expected / unexpected / flaky / skipped). Thời điểm = `stats.startTime`.
- Kết quả một TC: Fail > Flaky > Pass > Skip > Chưa chạy (§5.2). TC không có test nào: "Chưa chạy".
- "Số ca" = số (file, line, title) khác nhau; "Project" = các project, sắp xếp, nối `", "`; "Spec / lớp test" = các `tests/<file>:<line>` khác nhau (JUnit: `<đường dẫn từ root>:<dòng chú thích> (<TênLớp>)`), sắp xếp, nối `\n`; "Tag" = tag gộp, sắp xếp, có `@`, nối ` `.
- JUnit: mỗi khối chú thích (`/** … */`, `/* … */` hoặc các dòng `//` liền nhau) chứa `plan <slug>` (không phân biệt hoa thường) → mọi `TC-xx` trong khối; khoảng `TC-20 → TC-22` / `TC-20 - TC-22` / `TC-20 – TC-22` mở rộng. Kết quả lớp: có `TEST-<pkg>.<Lớp>.xml` với 0 failures + 0 errors → "Pass", có lỗi → "Fail", không có file → "Chưa chạy".
- Kết quả nghiệm thu: dòng bảng `| TC-xx | … |` trong `docs/chuc-nang/<slug>.md`; lấy ô cuối cùng có giá trị ∈ {Pass, Fail, Skip, Flaky}; không có → ''.
- Annotation `{ type: 'tc', description: '<slug> TC-xx' }` (nhiều cái được) → ghép vào TC đó; không khớp plan → E1 `annotation tc '<slug> TC-xx' không có trong plan/<slug>.md`.
- Test có tiêu đề `TC-xx` mà tên file gốc (bỏ `.api.spec.js` / `.spec.js`) không phải slug của plan nào và không có annotation `tc` → "Chưa truy vết" mục b. Test project `setup` bỏ qua.
- "Chưa truy vết" mục a: TC loại `api` / `e2e` / `unit` không có test / lớp JUnit nào.
- `yeu-cau.json` tham chiếu sai → E1 `yeu-cau.json R-xx: <slug> TC-xx không có trong plan/<slug>.md`. `ca-thu-cong.md` cột "TC liên quan" dạng `<slug> TC-xx` (nhiều cái cách bằng `, `).
- Dữ liệu kiểm thử: chuỗi `data/[\w./-]+` trong Tiền điều kiện / Bước, cộng `data/<x>` mà file spec thật import (`from '../../data/<x>'`; file không tồn tại → bỏ qua, không lỗi), duy nhất, sắp xếp, nối `\n`.

## Sheet và cột (chuỗi cố định)

| Sheet | Cột |
|---|---|
| Tổng hợp | Lát, Slug, Chức năng, Số TC, api, e2e, unit, khác, Tự động hoá (%), Pass, Fail, Flaky, Skip, Chưa chạy — dòng cuối Lát = `Tổng` |
| Test case | Mã, Lát, Chức năng, Loại, Hình thức, Ưu tiên, Mô tả, Tiền điều kiện, Bước, Dữ liệu kiểm thử, Kết quả mong đợi, Spec / lớp test, Tag, Project, Số ca, Kết quả nghiệm thu, Kết quả hồi quy |
| Thủ công | như "Test case" (Mã = `M-xx`, Hình thức `Thủ công`) + Người kiểm, Ngày kiểm |
| Truy vết | Yêu cầu, Nội dung, Mã TC, Spec / lớp test, Kết quả — `R-xx` trước, rồi `F-<lát>` mỗi lát (mọi TC của lát) |
| Chưa truy vết | Mục (`a` / `b`), Mã TC (`<slug>/TC-xx` cho a, `TC-xx` cho b), Spec, Lý do |

Số ô số ghi kiểu number. "Chức năng" = `title` của plan. Định dạng theo §5.3: header đậm nền `FFD9D9D9`, freeze `xSplit 1 ySplit 1`, AutoFilter, wrap text, rộng cột cố định; màu ô kết quả (cả nghiệm thu, hồi quy): Pass `FFC6EFCE`, Fail `FFFFC7CE`, Flaky `FFFFEB9C`, Skip / Chưa chạy `FFE7E6E6` (fill pattern solid, `fgColor.argb`). `workbook.created = modified = new Date(stats.startTime)` (không có results.json → `new Date(0)`). Không ghi gì phụ thuộc giờ hiện tại hay thứ tự đọc thư mục (sắp xếp mọi danh sách) → TC-07.
`ma-tran-truy-vet.md` đúng khung §5.4.

## Việc cần làm (theo plan §7)

1. `cd automation && pnpm add -D exceljs`.
2. `scripts/lib/list-tests.mjs`: tách `listPhase` từ `check-tags.mjs`, thêm `annotations` (của `spec.tests[i].annotations`); `check-tags.mjs` import lại — output `pnpm check:tags` không đổi.
3. `scripts/lib/catalog.mjs` + `scripts/test-catalog.mjs` + script `docs:test-cases` trong `package.json`; thêm dòng hướng dẫn vào `automation/README.md`.
4. Chạy `pnpm docs:test-cases --check` trên repo thật, xử lý "Chưa truy vết" đúng như plan §7 mục 4: chỉ **thêm** option `{ annotation: { type: 'tc', description: '<slug> TC-xx' } }` (hoặc mảng) vào test khác file, hoặc **thêm** dòng javadoc `Plan <slug> §9: TC-xx` vào lớp JUnit — không đổi tiêu đề / thân test / code Java. TC thật sự không có test: không viết test mới, liệt kê lại trong báo cáo cuối.
5. `docs/kiem-thu/yeu-cau.json` (R-01 → R-10 theo `plan/thiet-ke-giay.md` §10, R-11 phân quyền quản trị — đọc §9 các plan để chọn TC) và `docs/kiem-thu/ca-thu-cong.md` (M-01 → M-04 theo plan §5.6, cột Kết quả "Chưa kiểm").
6. `.claude/skills/doc-chuc-nang/SKILL.md` bước 1: thêm chạy `pnpm docs:test-cases` sau khi lát xong và add `docs/kiem-thu/test-cases.xlsx` + `ma-tran-truy-vet.md` vào commit của lát.

## Phạm vi được sửa

`automation/scripts/**`, `automation/package.json`, `pnpm-lock.yaml`, `automation/README.md`, thêm annotation trong `automation/tests/**` (trừ `tai-lieu-kiem-thu.api.spec.js`), thêm chú thích trong `backend/*/src/test/**`, `docs/kiem-thu/{yeu-cau.json,ca-thu-cong.md,test-cases.xlsx,ma-tran-truy-vet.md}`, `.claude/skills/doc-chuc-nang/SKILL.md`.
Không commit, không đổi branch, không `git stash/reset/checkout/clean`. Không chạy toàn bộ `pnpm test` (phiên B làm). Không sửa `plan/**`.

## Nghiệm thu (tự chạy; worker_done chỉ dán dòng tóm tắt)

1. `cd automation && pnpm exec playwright test tests/api/tai-lieu-kiem-thu.api.spec.js --project=api --reporter=line` → 8 passed.
2. TC-14: trước khi gắn nhãn ghi số test mỗi pha (`check:tags` in thống kê); sau khi gắn: số không đổi (trừ 8 test mới), `pnpm check:tags` 0 lỗi, `pnpm lint` 0 error, `pnpm exec prettier --check .` xanh.
3. TC-09: `pnpm docs:test-cases --check` thoát 0, hoặc dán danh sách mục còn lại kèm lý do từng mục. Chạy `pnpm docs:test-cases` (không `--check`) một lần, dán dòng tóm tắt (số plan, số TC, tự động, chưa truy vết).
4. Báo cáo cuối: file đã sửa (theo nhóm), các test đã gắn annotation, TC không có test, câu hỏi còn mở.
