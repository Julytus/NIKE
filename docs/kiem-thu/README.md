# Tài liệu kiểm thử

| Tài liệu | Dùng khi |
|---|---|
| [test-plan.md](test-plan.md) | test plan theo IEEE 829 (16 mục): phạm vi, cách tiếp cận, tiêu chí đạt / ra, môi trường, lịch |
| [test-cases.xlsx](test-cases.xlsx) | bộ test case (5 sheet: Tổng hợp, Test case, Thủ công, Truy vết, Chưa truy vết), **sinh tự động** bằng `cd automation && pnpm docs:test-cases` |
| [ma-tran-truy-vet.md](ma-tran-truy-vet.md) | ma trận yêu cầu → test case → spec / lớp test → kết quả (sinh cùng lệnh trên, không sửa tay) |
| [yeu-cau.json](yeu-cau.json), [ca-thu-cong.md](ca-thu-cong.md) | 11 yêu cầu trọng điểm R-01 → R-11 (nguồn của ma trận); các ca kiểm tay M-01 → M-04 |
| [bao-cao-loi.md](bao-cao-loi.md) | báo cáo lỗi: 21 lỗi tìm được trong dự án, đủ trường, thống kê theo thành phần / mức độ |
| [bao-cao-ket-qua-2026-12-15.md](bao-cao-ket-qua-2026-12-15.md) | **kết quả cuối**: hồi quy toàn bộ 15/12/2026 với bản build (1502 test, 1201 đạt, 1 lỗi môi trường), so với 13/12 |
| [bao-cao-ket-qua.md](bao-cao-ket-qua.md) | báo cáo kết quả lần hồi quy toàn bộ 13/12/2026 (5 project, 3 pha, JUnit, a11y, visual), so với 22/11 |
| [so-lieu/](so-lieu/) | bảng số liệu sinh tự động (`report:summary`, `report:a11y`) của từng lần đo |
| [img/](img/) | ảnh Allure (Overview + Trend, Behaviors, Categories) và báo cáo HTML (`pnpm report:shots`) |
| [huong-dan-cai-dat-va-chay.md](huong-dan-cai-dat-va-chay.md) | cài từ máy trống, chạy test, xem báo cáo, xử lý lỗi thường gặp (phụ lục quyển báo cáo) |
| [tai-lieu-hoc-playwright.md](tai-lieu-hoc-playwright.md) | học các khái niệm Playwright qua code thật của bộ test: locator, POM, fixture, test API, storageState, tag / hai pha, kỹ thuật thiết kế test case, network mocking, gỡ lỗi, số liệu |
| [kich-ban-demo.md](kich-ban-demo.md) | buổi bảo vệ: chuẩn bị, 6 phần demo có lệnh + lời nói, dự phòng sự cố, câu hỏi hay gặp |

Liên quan: [automation/README.md](../../automation/README.md) (tra cứu nhanh cho người viết test), [docs/chuc-nang/](../chuc-nang/README.md) (tài liệu từng chức năng + kết quả kiểm thử từng lát).
