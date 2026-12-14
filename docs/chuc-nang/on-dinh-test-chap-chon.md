# Ổn định test chập chờn và dọn việc tồn trước khi đóng đồ án

> plan: [plan/on-dinh-test-chap-chon.md](../../plan/on-dinh-test-chap-chon.md) · module: `automation/` (utils, page object, spec), `backend/business` (demo) · issue #15, #25, #26

## 1. Mục tiêu

Sau lần hồi quy toàn bộ ngày 13/12/2026 còn 3 issue test chập chờn mở (BUG-07, BUG-19, BUG-20). Lát này đóng cả ba để lần hồi quy không còn đỏ vì thời điểm chạy, đồng thời dọn các việc nhỏ còn tồn: ô "To confirm" của dữ liệu demo luôn bằng 0, hai ảnh chuẩn giỏ hàng đã cũ. Trong lúc chạy lại smoke với frontend bản build, xuất hiện thêm một test đỏ (BUG-21): ban đầu tưởng là lỗi giao diện, hồi quy ngày 15/12 cho thấy là lỗi của hàm test và đã sửa lại.

Không dùng `retries` của Playwright, không tăng `timeout`.

## 2. Nguyên nhân và cách sửa

| Lỗi | Nguyên nhân | Cách sửa |
|---|---|---|
| BUG-19 (#25) | Sau khi đăng nhập / đặt hàng, router của trang trước còn hoàn tất điều hướng; Firefox (`NS_BINDING_ABORTED`) và WebKit ("Frame load interrupted") huỷ lệnh `page.goto` gọi ngay sau đó | `utils/navigation.js` → `gotoSettled`: chỉ gọi lại **lệnh `goto`** khi lỗi đúng là bị điều hướng khác cắt ngang (tối đa 3 lần, lỗi khác ném ngay). Dùng trong `BasePage.goto`, `OrderDetailPage.goto`, `setCart` |
| BUG-20 (#26) | Toast `sonner` đang hiện / mờ dần đúng lúc axe quét → đo màu chữ ở độ mờ trung gian | `scanA11y` chờ mọi hiệu ứng CSS hữu hạn (`document.getAnimations()`, bỏ hiệu ứng lặp vô hạn) chạy xong, tối đa 3 giây |
| BUG-07 (#15) | Không tái hiện được: 40 lần × 8 worker đều xanh; từ PR #29 mọi deadlock đường đăng ký được thử lại | Đóng (không sửa). TC-04 ghi kèm status + body request lỗi vào thông báo để lần đỏ sau có dữ liệu |
| BUG-21 (mới) | Hàm test `continueToPayment` gọi `page.unroute` đúng lúc trang sandbox đang tải, Chromium treo luôn vài chunk JS nên trang trắng. Ngày 14/12 bị chẩn đoán nhầm là lỗi FE | Bỏ `page.unroute` (15/12); gỡ đoạn nghe `vite:preloadError` ở `main.tsx` đã thêm nhầm |

Dọn thêm:

- **Dữ liệu demo**: `DemoDataGenerator.RECENT_PLACED_COUNT = 4` đơn đặt 2–9 phút trước lúc nạp, sớm hơn mốc khách huỷ (+10 phút) và xác nhận (+60 phút) nên luôn `PLACED`. Sau khi nạp: `PLACED 4, CONFIRMED 3, SHIPPING 6, DELIVERED 138, CANCELLED 29`, ô "To confirm" = 4.
- **Ảnh chuẩn visual** `cart.png`, `cart-empty.png`: bản trong HEAD lệch 151 pixel so với giao diện hiện tại (TC-07 visual đỏ), bản mới khớp.
- `AdminProductFormPage.imageIds` định dạng lại theo Prettier.

## 3. Điểm lệch plan

Không có, ngoài BUG-21 được thêm vào phạm vi khi phát hiện (ghi §12 của plan).

## 4. Kiểm thử

| TC | Nội dung | Kết quả |
|---|---|---|
| TC-01 | `don-cua-toi` TC-15, firefox + webkit, lặp 5 lần | 10/10 xanh (trước: đỏ ~2/3 trên firefox) |
| TC-02 | a11y TC-18 mobile-chrome pha `@stock` 4 worker, lặp 10 lần | 10/10 xanh; cả file a11y 33 pass |
| TC-03 | `sua-deadlock-dang-ky` TC-04, lặp 40 lần, 8 worker | 40/40 xanh |
| TC-04 | `DemoDataGeneratorTest.tc09` ≥ 4 đơn `PLACED` | Pass (JUnit module business 100/100) |
| TC-05 | Spec `du-lieu-demo` + `pnpm demo:data` | 7/7 xanh; MySQL `PLACED` = 4 |
| TC-06 | Visual TC-07 giỏ hàng | ảnh mới xanh; ảnh HEAD đỏ 151 pixel |
| TC-07 | Hồi quy | `test:api` 195 + 84 + 21 (1 đỏ do bảng §9 của plan này thiếu cột → sửa plan, chạy lại 8/8); smoke bản build 110 + 50 + 1 xanh; lint automation 0 lỗi, frontend build + lint 0 lỗi |
| TC-08 | `thanh-toan-payos` TC-25 / TC-26 bản build, chromium + mobile-chrome, lặp 10 lần | 40/40 xanh (trước khi bỏ `unroute`: đỏ 27/40) |

Smoke trên Vite dev lúc máy tải nặng có `quan-ly-nguoi-dung` TC-20 quá 30 giây trên firefox + webkit; chạy 1 worker thì xanh 10/10 và bỏ thay đổi `gotoSettled` vẫn đỏ, nên đây là BUG-15 (Vite dev chậm khi tải nặng), không phải lỗi của lát. Smoke với bản build (như CI) ngày 14/12: 110 + 50 + 1 xanh; kết quả sau khi sửa đúng BUG-21 xem [báo cáo hồi quy 15/12](../kiem-thu/bao-cao-ket-qua-2026-12-15.md).

## 5. Hạn chế đã biết

- `gotoSettled` có thể che một lỗi điều hướng thật của ứng dụng nếu lỗi đó trùng đúng thông báo; giới hạn 3 lần, lần cuối vẫn ném lỗi.
- BUG-07 đóng vì không tái hiện; nếu gặp lại, mở lại issue #15 với thông báo chi tiết của TC-04.
- Chạy toàn bộ trên Vite dev khi máy bận vẫn có thể quá thời gian (BUG-15); dùng `E2E_FRONTEND=preview` hoặc giảm worker.
