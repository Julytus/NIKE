# Báo cáo kết quả kiểm thử — hồi quy cuối ngày 15/12/2026

Lần hồi quy toàn bộ cuối cùng trước khi đóng đồ án, sau khi sửa BUG-19, BUG-20, BUG-21. Cách đọc, phạm vi và tiêu chí ra giữ như [báo cáo 13/12/2026](bao-cao-ket-qua.md). Số liệu lấy từ file sinh tự động: [so-lieu/2026-12-15-local.md](so-lieu/2026-12-15-local.md), [so-lieu/2026-12-15-a11y.md](so-lieu/2026-12-15-a11y.md), [ma-tran-truy-vet.md](ma-tran-truy-vet.md).

## 1. Cấu hình

Cùng máy với lần 13/12. Khác một điểm: frontend là **bản build** (`vite preview`) như trên CI, thay cho Vite dev server. 4 worker, `retries: 0`, có visual qua Playwright server Docker. Mã nguồn: commit `cfa792d` cộng hai thay đổi chưa commit lúc chạy (bỏ `page.unroute` trong `continueToPayment`; gỡ đoạn nghe `vite:preloadError` ở `main.tsx`).

```bash
cd backend && mvn -q "-Djooq.codegen.skip=true" test
cd frontend && pnpm build
cd automation && node scripts/visual-server.mjs start
E2E_FRONTEND=preview E2E_PW_WS=ws://127.0.0.1:3100/ pnpm test
```

## 2. Kết quả

| Chỉ số | 13/12/2026 (Vite dev) | **15/12/2026 (bản build)** |
|---|---|---|
| Test Playwright | 1480 | **1502** |
| Đạt | 1178 | **1201** |
| Lỗi | 2 | **1** (mục 3) |
| Bỏ qua có chủ đích | 300 | 300 |
| Tỉ lệ đạt | 99,8 % | **99,9 %** |
| Thời gian thực | 27 phút 23 giây | **16 phút 14 giây** |
| JUnit | 123 đạt | **150 đạt**, 0 lỗi (27 lớp, 4 module) |
| Test case tự động | 465 / 512 | **499 / 558**: 498 Pass, 1 Fail |
| Yêu cầu trọng điểm | 10 / 11 | **11 / 11** |
| A11y | 85 lần quét, 0 chặn | 81 lần quét, 47 trang / trạng thái, **0 chặn** |
| Visual | 34 đạt, 0 lệch | 34 đạt, 0 lệch |

![Allure Overview](img/11-allure-overview-2026-12-15.png)

## 3. Các lần chạy và test đỏ

| Lần | Giờ | Đạt | Lỗi | Bỏ qua | Ghi chú |
|---|---|---|---|---|---|
| 1 | 00:22 | 1198 | 4 | 300 | `thanh-toan-payos` TC-25, TC-26 trên chromium + mobile-chrome: BUG-21, lỗi của hàm test. Sửa rồi lặp 40 lần: đỏ 27 → xanh 40 |
| **2 (chính thức)** | 00:48 | **1201** | **1** | 300 | `thanh-toan-payos` TC-34 (a11y), chromium: `ERR_CONNECTION_REFUSED` |

**TC-34**: lệnh mở trang chủ đầu tiên của test bị `localhost:4500` từ chối kết nối, trong khi các test khác chạy song song cùng lúc vẫn đạt. Chạy riêng lặp lại 20/20 xanh (chromium + mobile-chrome). Phân loại: sự cố môi trường nhất thời, không phải lỗi SUT; chưa xác định vì sao máy chủ xem trước từ chối kết nối. Kết quả đỏ được giữ nguyên, không chạy lại cả bộ cho xanh. Vì test dừng sớm nên số lần quét a11y là 81 thay vì 85 như lần 1.

`quan-ly-nguoi-dung` TC-20 (webkit) và `don-cua-toi` TC-15 (firefox), hai test đỏ ngày 13/12, đều xanh ở cả hai lần.

## 4. Còn lại

- 4 ca thủ công M-01 → M-04 ([ca-thu-cong.md](ca-thu-cong.md)) chưa kiểm, trong đó có thanh toán và huỷ trên cổng payOS thật.
- TC-37 của `kiem-thu-giao-dien` (ảnh lệch trên CI) chưa thực hiện được vì CI đang tắt.
