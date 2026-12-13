---
title: Chức năng A — lọc và báo cáo
slug: A
status: done
---

## 9. Test case

| ID | Loại | Mô tả | Tiền điều kiện | Bước | Kết quả mong đợi |
|---|---|---|---|---|---|
| TC-01 | api | Lọc nhiều ca | file `data/catalog-filters.json` | gọi API từng ca | 200 |
| TC-02 | api | Hai project | — | gọi API | 200 |
| TC-03 | e2e | Kiểm a11y trang A | — | mở trang | 0 vi phạm |
| TC-04 | unit | Hàm tính tổng | — | gọi hàm | đúng |
| TC-05 | unit | Hàm tính phần trăm | — | gọi hàm | đúng |
| TC-06 | api | Bị bỏ qua | — | — | — |
| TC-07 | api | Chưa chạy | — | — | — |
