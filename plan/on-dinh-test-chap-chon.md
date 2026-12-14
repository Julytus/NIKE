---
title: Ổn định 3 test chập chờn còn mở (issue 15, 25, 26) và dọn việc tồn trước khi đóng đồ án
slug: on-dinh-test-chap-chon
status: done    # draft → approved → in-progress → done | blocked
dot: docs/kiem-thu/bao-cao-loi.md BUG-07, BUG-19, BUG-20, BUG-21; issue #15, #25, #26
module_be: business (demo)
resource_code: —
created: 2026-12-14
approved: 2026-12-14
---

# Ổn định test chập chờn và dọn việc tồn

## 1. Mục tiêu và phạm vi

Đóng 3 issue test chập chờn còn mở để lần hồi quy toàn bộ không còn đỏ vì thời điểm chạy, và dọn những việc nhỏ còn tồn trước khi đóng đồ án. Người dùng yêu cầu ngày 14/12/2026: "xử lý nốt các việc còn lại luôn đi, để đóng đồ án" (coi là duyệt).

| Có làm | Không làm |
|---|---|
| #25 (BUG-19): `gotoSettled` ở `utils/navigation.js`, dùng trong `BasePage.goto`, `OrderDetailPage.goto`, `setCart`; chỉ gọi lại `page.goto` khi lỗi là "bị điều hướng khác cắt ngang", tối đa 3 lần | `retries` của Playwright, tăng `timeout` |
| #26 (BUG-20): `scanA11y` chờ mọi hiệu ứng CSS hữu hạn chạy xong (tối đa 3 giây) trước khi axe quét | Loại `color-contrast` khỏi bộ luật, thêm toast vào `a11y-known.json` |
| #15 (BUG-07): chạy lặp để tái hiện; TC-04 ghi kèm status + body của request lỗi vào thông báo | Đổi backend đăng nhập khi chưa tái hiện được |
| Dữ liệu demo: 4 đơn đặt 2–9 phút trước lúc nạp, luôn ở `PLACED`, để ô "To confirm" của dashboard khác 0 (hạn chế ghi ở `du-lieu-demo` §12) | Đổi số khách / số đơn / hạt giống |
| BUG-21 (phát hiện trong lát): trang sandbox payOS trắng khi chạy bản build → bỏ `page.unroute` trong `continueToPayment` (sửa lại 15/12, xem §12) | Error boundary riêng cho từng route |
| Ảnh chuẩn visual `cart.png`, `cart-empty.png` (bản trong HEAD lệch 151 pixel so với giao diện hiện tại), định dạng lại `AdminProductFormPage.imageIds` theo Prettier | Sinh lại toàn bộ ảnh chuẩn |

## 2. Tác nhân và phân quyền

Không đổi. Chỉ bộ test và bộ sinh dữ liệu demo.

## 3. Nguyên nhân

- **BUG-19**: sau khi đăng nhập / đặt hàng, router TanStack còn hoàn tất điều hướng (`history.replaceState`). Firefox (`NS_BINDING_ABORTED`, `NS_ERROR_FAILURE`) và WebKit ("Frame load interrupted") coi đó là điều hướng mới và huỷ `page.goto` vừa gọi. Chờ tiêu đề trang đích không đủ cho `don-cua-toi` TC-15 (đã thử ở lát `tai-lieu-kiem-thu`). Khác `retries`: chỉ lệnh `goto` bị gọi lại, đúng một loại lỗi, các khẳng định của test không chạy lại.
- **BUG-20**: toast `sonner` đang hiện / mờ dần lúc axe quét → axe đo màu chữ ở độ mờ trung gian.
- **BUG-07**: chạy lặp 40 lần × 8 worker ngày 14/12/2026 không đỏ lần nào. Từ PR #29, mọi deadlock của đường đăng ký được thử lại, nên một nguồn nghi ngờ đã được loại.
- **Demo**: đơn demo được xác nhận sau 1–8 giờ, nên lúc nạp gần như không còn đơn `PLACED`.

## 4. Cơ sở dữ liệu

Không đổi.

## 5. Hợp đồng API

Không đổi. `POST /test-support/demo-data` vẫn trả `DemoSummary`; `byStatus.PLACED` ≥ 4.

## 6. Giao diện

Không đổi.

## 7. Việc backend

1. `DemoDataGenerator`: hằng `RECENT_PLACED_COUNT = 4`; trong `generateOrderTimes`, 4 đơn đầu lấy giờ `now − (2…9 phút)` (sớm hơn mốc khách huỷ +10 phút và xác nhận +60 phút).
2. `DemoDataGeneratorTest.tc09`: số đơn `PLACED` ≥ `RECENT_PLACED_COUNT`.

## 8. Việc frontend

Không có. Đoạn nghe `vite:preloadError` ở `src/main.tsx` thêm ngày 14/12 đã gỡ ngày 15/12 vì dựa trên chẩn đoán sai (§12).

## 9. Test case

| ID | Loại | Mô tả | Tiền điều kiện | Bước | Kết quả mong đợi |
|---|---|---|---|---|---|
| TC-01 | chạy | BUG-19: `don-cua-toi` TC-15 trên Firefox / WebKit | backend :9500, frontend Playwright tự bật | `E2E_STOCK=1 pnpm exec playwright test tests/account/don-cua-toi.spec.js -g TC-15 --project=firefox --project=webkit --repeat-each=5 --workers=4` | 10/10 xanh (trước khi sửa: đỏ ~2/3 trên firefox) |
| TC-02 | chạy | BUG-20: a11y TC-18 mobile-chrome pha `@stock` | như TC-01 | `E2E_STOCK=1 pnpm exec playwright test tests/a11y/kiem-thu-giao-dien.spec.js -g TC-18 --project=mobile-chrome --repeat-each=10 --workers=4` | 10/10 xanh; cả file a11y xanh |
| TC-03 | chạy | BUG-07: `sua-deadlock-dang-ky` TC-04 dưới tải | backend :9500 | `pnpm exec playwright test tests/api/sua-deadlock-dang-ky.api.spec.js -g TC-04 --project=api --repeat-each=40 --workers=8` | 40/40 xanh |
| TC-04 | unit | Demo luôn có đơn chờ xác nhận | — | `DemoDataGeneratorTest.tc09_quyTacDonHang` | ≥ `RECENT_PLACED_COUNT` (4) đơn `PLACED` |
| TC-05 | chạy | Spec `du-lieu-demo` không đổi kết quả | backend đã restart | `E2E_RESET=1 pnpm exec playwright test tests/api/du-lieu-demo.api.spec.js --workers=1`; `pnpm demo:data` | 7/7 xanh; MySQL `PLACED` = 4 |
| TC-06 | chạy | Ảnh chuẩn giỏ hàng | Playwright server Docker `nike-pw-server` | `pnpm test:visual -g TC-07 --project=chromium` với ảnh mới, rồi với ảnh trong HEAD | ảnh mới xanh; ảnh HEAD đỏ (151 pixel) |
| TC-08 | chạy | BUG-21: trang sandbox payOS với frontend bản build | `E2E_FRONTEND=preview` | `E2E_FRONTEND=preview E2E_STOCK=1 pnpm exec playwright test tests/checkout/thanh-toan-payos.spec.js -g "TC-25\|TC-26" --project=chromium --project=mobile-chrome --repeat-each=10` | 40/40 xanh (trước khi sửa: đỏ 27/40, trang trắng) |
| TC-07 | chạy | Hồi quy | TC-01 → TC-06 xong | `mvn test` module business; `pnpm test:smoke`; `pnpm test:api`; `pnpm lint` | 0 lỗi |

## 10. Tiêu chí hoàn thành

- [x] TC-01 → TC-08 xanh
- [x] `bao-cao-loi.md`: BUG-19, BUG-20 "Đã sửa", BUG-07 đóng (không tái hiện), bảng thống kê cập nhật
- [x] `du-lieu-demo` bỏ hạn chế "To confirm = 0"

## 11. Rủi ro / câu hỏi mở

- `gotoSettled` có thể che một lỗi điều hướng thật của SUT nếu lỗi đó trùng thông báo; giới hạn 3 lần và lần cuối vẫn ném lỗi.
- BUG-07 đóng vì không tái hiện; nếu đỏ lại, thông báo của TC-04 có status + body để mở lại.

## 12. Nhật ký thực hiện

- 14/12/2026 — Claude làm trọn trong một phiên (lát chỉ đổi test + bộ sinh demo, không có giao diện mới). Kết quả ở §9 và `docs/chuc-nang/on-dinh-test-chap-chon.md`.
- 14/12/2026 — Smoke trên Vite dev lúc máy tải nặng (có chương trình khác chạy): `quan-ly-nguoi-dung` TC-20 (test dài, 2 ngữ cảnh trình duyệt, 2 lần đăng nhập) quá 30 giây trên firefox + webkit; bỏ `gotoSettled` vẫn đỏ, chạy 1 worker xanh 10/10 → hiện tượng BUG-15, không sửa test. Chạy smoke với bản build (`E2E_FRONTEND=preview`, như CI) thì pha thường xanh 110/110, nhưng lộ BUG-21 ở `thanh-toan-payos` TC-25 / TC-26 → sửa ở `main.tsx`.
- 15/12/2026 — Hồi quy toàn bộ bản build lần 1 đỏ lại TC-25 / TC-26 trên chromium + mobile-chrome: chẩn đoán BUG-21 ngày 14/12 sai. Trace cho thấy `page.unroute` chạy lúc trang đang tải làm Chromium treo chunk. Bỏ `unroute` (lỗi của test, không đổi bước hay khẳng định), gỡ đoạn `vite:preloadError` ở `main.tsx`. Lặp 40 lần: đỏ 27 → xanh 40.
