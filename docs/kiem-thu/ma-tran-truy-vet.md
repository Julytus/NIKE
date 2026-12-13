# Ma trận truy vết yêu cầu → test case → spec

> Sinh bởi `pnpm docs:test-cases` từ plan/*.md, danh sách test và kết quả chạy 13/12/2026 20:42 (giờ VN). Không sửa tay.

## 1. Yêu cầu trọng điểm (plan/thiet-ke-giay.md §10)

| Yêu cầu | Nội dung | Test case | Spec | Kết quả |
|---|---|---|---|---|
| R-01 | Lọc kết hợp (Nam + 1–2 triệu + size 42) ra đúng số lượng, khớp facets và khớp API; F5 / Back giữ bộ lọc | danh-sach-giay/TC-05<br>danh-sach-giay/TC-09<br>danh-sach-giay/TC-16<br>danh-sach-giay/TC-17<br>kiem-thu-hoi-quy/TC-08<br>kiem-thu-hoi-quy/TC-09 | tests/api/danh-sach-giay.api.spec.js:213<br>tests/api/danh-sach-giay.api.spec.js:296<br>tests/product-list/danh-sach-giay.spec.js:171<br>tests/product-list/danh-sach-giay.spec.js:227<br>tests/product-list/kiem-thu-hoi-quy.spec.js:114<br>tests/product-list/kiem-thu-hoi-quy.spec.js:120 | Pass |
| R-02 | Sắp xếp theo giá đúng thứ tự (tính theo giá đang bán, kể cả giá giảm) | danh-sach-giay/TC-03<br>danh-sach-giay/TC-18<br>kiem-thu-hoi-quy/TC-02 | tests/api/danh-sach-giay.api.spec.js:163<br>tests/e2e-flows/kiem-thu-hoi-quy.spec.js:228<br>tests/product-list/danh-sach-giay.spec.js:268 | Pass |
| R-03 | Size hết hàng không bấm được; hai khách cùng đặt size chỉ còn 1 đôi → một người nhận lỗi tồn kho, kho không âm | chi-tiet-giay/TC-15<br>dat-hang/TC-06<br>dat-hang/TC-07<br>dat-hang/TC-U4 | backend/business/src/test/java/vn/aeoc/business/shoporder/service/ShopOrderServiceTest.java:52 (ShopOrderServiceTest)<br>tests/api/dat-hang.api.spec.js:238<br>tests/api/dat-hang.api.spec.js:260<br>tests/product-detail/chi-tiet-giay.spec.js:313 | Pass |
| R-04 | Số lượng giỏ: 0 và 11 bị chặn, 1 và 10 được; thêm trùng size thì cộng dồn; giỏ còn nguyên sau F5, đóng / mở tab và sau khi đăng nhập | gio-hang/TC-04<br>gio-hang/TC-05<br>gio-hang/TC-10<br>gio-hang/TC-12<br>gio-hang/TC-16<br>gio-hang/TC-20<br>gio-hang/TC-21 | tests/api/gio-hang.api.spec.js:180<br>tests/api/gio-hang.api.spec.js:202<br>tests/cart/gio-hang.spec.js:106<br>tests/cart/gio-hang.spec.js:206<br>tests/cart/gio-hang.spec.js:405<br>tests/cart/gio-hang.spec.js:562<br>tests/cart/gio-hang.spec.js:596 | Pass |
| R-05 | Sửa tay localStorage (giá giả, sizeId không tồn tại, số lượng 999) → server bỏ qua giá client, báo lỗi đúng, không tạo đơn sai | gio-hang/TC-06<br>gio-hang/TC-09<br>gio-hang/TC-19<br>dat-hang/TC-03<br>dat-hang/TC-04<br>dat-hang/TC-05 | tests/api/dat-hang.api.spec.js:169<br>tests/api/dat-hang.api.spec.js:205<br>tests/api/dat-hang.api.spec.js:219<br>tests/api/gio-hang.api.spec.js:218<br>tests/api/gio-hang.api.spec.js:299<br>tests/cart/gio-hang.spec.js:539 | Pass |
| R-06 | Phí giao hàng: tạm tính 4.999.999 ₫ → 30.000 ₫, 5.000.000 ₫ → 0 ₫ | gio-hang/TC-03<br>gio-hang/TC-15<br>gio-hang/TC-U3<br>dat-hang/TC-02<br>dat-hang/TC-15 | backend/business/src/test/java/vn/aeoc/business/cart/ShippingPolicyTest.java:8 (ShippingPolicyTest)<br>tests/api/dat-hang.api.spec.js:152<br>tests/api/gio-hang.api.spec.js:167<br>tests/cart/gio-hang.spec.js:385<br>tests/checkout/dat-hang.spec.js:447 | Pass |
| R-07 | Giá trong đơn là giá lúc đặt, không đổi khi quản trị sửa giá sau đó | quan-ly-giay/TC-15<br>dat-hang/TC-01<br>dat-hang/TC-03 | tests/api/dat-hang.api.spec.js:106<br>tests/api/dat-hang.api.spec.js:169<br>tests/api/quan-ly-giay.api.spec.js:672 | Pass |
| R-08 | Webhook payOS sai chữ ký bị từ chối; gọi lặp không xử lý hai lần; đơn payOS quá 15 phút tự huỷ và hoàn kho | thanh-toan-payos/TC-04<br>thanh-toan-payos/TC-05<br>thanh-toan-payos/TC-10<br>thanh-toan-payos/TC-18<br>thanh-toan-payos/TC-20<br>thanh-toan-payos/TC-23<br>thanh-toan-payos/TC-24 | backend/business/src/test/java/vn/aeoc/business/payment/payos/PayosSignatureTest.java:64 (PayosSignatureTest)<br>backend/business/src/test/java/vn/aeoc/business/shoporder/service/ShopOrderPaymentTest.java:52 (ShopOrderPaymentTest)<br>tests/api/thanh-toan-payos.api.spec.js:205<br>tests/api/thanh-toan-payos.api.spec.js:228<br>tests/api/thanh-toan-payos.api.spec.js:371<br>tests/api/thanh-toan-payos.api.spec.js:525 | Pass |
| R-09 | Khách không xem được đơn của khách khác (403); tài khoản không quyền (noaccess) không vào được /admin/products | dat-hang/TC-10<br>dat-hang/TC-22<br>don-cua-toi/TC-04<br>quan-ly-giay/TC-04<br>quan-ly-giay/TC-17 | tests/admin/quan-ly-giay.spec.js:128<br>tests/api/dat-hang.api.spec.js:348<br>tests/api/don-cua-toi.api.spec.js:172<br>tests/api/quan-ly-giay.api.spec.js:161<br>tests/checkout/dat-hang.spec.js:403 | Pass |
| R-10 | Sản phẩm HIDDEN không hiện ở danh sách, mở link chi tiết → trang Product Not Found | danh-sach-giay/TC-01<br>chi-tiet-giay/TC-03<br>chi-tiet-giay/TC-22<br>quan-ly-giay/TC-09<br>quan-ly-giay/TC-19 | tests/admin/quan-ly-giay.spec.js:166<br>tests/api/chi-tiet-giay.api.spec.js:198<br>tests/api/danh-sach-giay.api.spec.js:104<br>tests/api/quan-ly-giay.api.spec.js:387<br>tests/product-detail/chi-tiet-giay.spec.js:569 | Pass |
| R-11 | Phân quyền quản trị: chức vụ, quyền truy cập và quản lý người dùng (tạo nhân viên, đổi chức vụ, khoá tài khoản có hiệu lực ngay) | khung-automation/TC-11<br>khung-automation/TC-18<br>quan-ly-nguoi-dung/TC-06<br>quan-ly-nguoi-dung/TC-08<br>quan-ly-nguoi-dung/TC-09<br>quan-ly-nguoi-dung/TC-10<br>quan-ly-nguoi-dung/TC-16<br>quan-ly-nguoi-dung/TC-20<br>quan-ly-nguoi-dung/TC-22 | backend/authenticate/src/test/java/vn/aeoc/authenticate/config/security/filter/JwtAuthenticationFilterTest.java:26 (JwtAuthenticationFilterTest)<br>tests/admin/quan-ly-nguoi-dung.spec.js:188<br>tests/admin/quan-ly-nguoi-dung.spec.js:263<br>tests/admin/quan-ly-nguoi-dung.spec.js:277<br>tests/admin/role.spec.js:142<br>tests/api/quan-ly-nguoi-dung.api.spec.js:241<br>tests/api/quan-ly-nguoi-dung.api.spec.js:316<br>tests/api/quan-ly-nguoi-dung.api.spec.js:372<br>tests/api/quan-ly-nguoi-dung.api.spec.js:406<br>tests/api/role.api.spec.js:21<br>tests/api/role.api.spec.js:5 | Fail |

## 2. Theo chức năng

| Lát | Chức năng | Số TC | Tự động | Pass | Không pass | Chưa truy vết |
|---|---|---|---|---|---|---|
| 0.1 | Khung bộ automation test (Playwright + JavaScript) | 18 | 16 | 16 | 0 | 0 |
| 1.1 | Gỡ toàn bộ phần LUT (kho, gói, tải, bộ sưu tập, gợi ý, dashboard cũ) | 22 | 22 | 22 | 0 | 0 |
| 1.2 | Dữ liệu giày — schema sản phẩm, 30 sản phẩm × 5 ảnh, seed MinIO, API hỗ trợ kiểm thử | 21 | 21 | 21 | 0 | 0 |
| 1.3 | Giao diện Nike — header, mega menu, tìm kiếm, footer, trang chủ | 32 | 32 | 32 | 0 | 0 |
| 1.3a | Chuyển ngữ sang tiếng Anh — cửa hàng + trang quản trị: chữ giao diện, URL, dữ liệu, thông báo API | 25 | 24 | 24 | 0 | 1 |
| 1.3b | Đăng nhập kiểu Nike — trang /signin nhập email trước | 23 | 23 | 23 | 0 | 0 |
| 1.4 | Danh sách giày — trang /w, /w/$category có bộ lọc, đếm theo bộ lọc, sắp xếp, tải thêm khi cuộn | 35 | 34 | 34 | 0 | 1 |
| 1.5 | Chi tiết giày — trang /t/$slug có gallery 5 ảnh kéo ngang, chọn size, bảng size, "You Might Also Like" | 30 | 29 | 29 | 0 | 1 |
| 2.1 | Yêu thích — nút "Favourite" ở trang chi tiết và giỏ, trang /favorites, khối "Favourites" ở giỏ | 16 | 16 | 16 | 0 | 0 |
| 2.2 | Giỏ hàng — "Add to Bag" thật, popup "Added to Bag", số trên icon túi, trang /cart (số lượng, đổi size, xoá, tạm tính, phí ship) | 30 | 29 | 29 | 0 | 1 |
| 2.3 | Đặt hàng COD — trang /checkout thật (thông tin giao hàng, tóm tắt, "Place Order"), tạo đơn + trừ kho trong một transaction, trang xác nhận /checkout/result/$code | 32 | 31 | 31 | 0 | 1 |
| 2.3a | Thanh toán payOS — chuyển khoản VietQR, trang thanh toán giả lập (sandbox) cho test, webhook kiểm chữ ký + chống xử lý lặp, tự huỷ đơn quá 15 phút (hoàn kho) | 35 | 35 | 35 | 0 | 0 |
| 2.4 | Đơn của tôi — danh sách /orders, chi tiết /orders/$code, khách tự huỷ đơn chưa xử lý (hoàn kho) | 20 | 20 | 19 | 1 | 0 |
| 3.1 | Quản lý giày (quản trị) — danh sách /admin/products, thêm / sửa thông tin + size + tồn kho, ảnh (tải lên, sắp xếp, xoá), xuất bản / ẩn | 28 | 28 | 28 | 0 | 0 |
| 3.2 | Quản lý đơn hàng (quản trị) — /admin/orders (lọc theo trạng thái, tìm), chi tiết đơn, xác nhận → giao → đã giao, cửa hàng huỷ đơn (hoàn kho) | 22 | 22 | 22 | 0 | 0 |
| 3.3 | Dashboard giày — /admin hiện doanh thu, số đơn, sản phẩm bán chạy, tồn kho thấp (7 / 30 ngày) | 24 | 24 | 24 | 0 | 0 |
| 3.4 | Quản lý người dùng — danh sách tài khoản, tạo tài khoản nhân viên, gán chức vụ (phân quyền), khoá / mở khoá có hiệu lực ngay | 24 | 24 | 23 | 1 | 0 |
| 4.1 | Kiểm thử hồi quy — luồng xuyên suốt e2e-flows, data-driven bộ lọc trên giao diện, network mocking nâng cao, rà tag smoke / regression, chạy đủ 4 trình duyệt | 20 | 16 | 16 | 0 | 0 |
| 4.2 | Kiểm thử giao diện — visual regression (toHaveScreenshot) và khả năng truy cập (axe, WCAG 2.1 AA), sửa lỗi a11y, gắn vào CI | 18 | 4 | 4 | 0 | 0 |
| 4.3 | CI và báo cáo kiểm thử — GitHub Actions smoke mỗi push + regression đêm theo ma trận trình duyệt, báo cáo gộp, Allure có lịch sử, bảng số liệu tự động | 15 | 0 | 0 | 0 | 0 |
| 4.4 | Tài liệu kiểm thử — test plan (IEEE 829), bộ test case test-cases.xlsx sinh tự động, ma trận truy vết, báo cáo lỗi, báo cáo kết quả | 14 | 8 | 4 | 0 | 0 |
| — | Dữ liệu demo giống thật (khách hàng, đơn hàng, yêu thích) tự nạp trên mọi máy chạy local | 14 | 11 | 4 | 0 | 0 |
| — | Ổn định 3 test chập chờn còn mở (#15, | 8 | 1 | 1 | 0 | 0 |
| — | Sửa deadlock khi đăng ký đồng thời — bỏ bước dọn token hết hạn khỏi transaction đăng ký | 8 | 7 | 7 | 0 | 1 |
| — | Sửa lỗi CSDL bị che thành 400 không log (#23, BUG-04) và tìm kiếm không escape % _ (#24, BUG-17) | 15 | 14 | 3 | 0 | 0 |
| — | Sửa deadlock khi đăng ký trùng email đồng thời (#13, BUG-05) — thử lại khi InnoDB chọn làm nạn nhân | 9 | 8 | 4 | 0 | 0 |
| **Tổng** | | **558** | **499** | **471** | **2** | **6** |

## 3. Chi tiết từng chức năng

### 0.1 khung-automation — Khung bộ automation test (Playwright + JavaScript)

| TC | Loại | Mô tả | Spec / lớp test | Kết quả |
|---|---|---|---|---|
| TC-01 | api | Đăng nhập đúng `@smoke` | tests/api/auth.api.spec.js:11 | Pass |
| TC-02 | api | Đăng nhập sai mật khẩu | tests/api/auth.api.spec.js:24 | Pass |
| TC-03 | api | Refresh và logout `@smoke` | tests/api/auth.api.spec.js:34 | Pass |
| TC-04 | api | Refresh token rác | tests/api/auth.api.spec.js:52 | Pass |
| TC-05 | api | Đăng ký thành công rồi `me` | tests/api/auth.api.spec.js:60 | Pass |
| TC-06 → TC-09 | api | Đăng ký dữ liệu sai (data-driven từ `register-invalid.json`) | tests/api/auth.api.spec.js:85 | Pass |
| TC-10 | api | `me` không token | tests/api/auth.api.spec.js:99 | Pass |
| TC-11 | api | Quyền chức vụ | tests/api/role.api.spec.js:21<br>tests/api/role.api.spec.js:5 | Pass |
| TC-12 | e2e | Đăng nhập trang quản trị `@smoke` | tests/admin/admin-login.spec.js:6 | Pass |
| TC-13 | e2e | Đăng nhập sai trên UI | tests/admin/admin-login.spec.js:32 | Pass |
| TC-14 | e2e | Tạo chức vụ `@smoke` | tests/admin/role.spec.js:25 | Pass |
| TC-15 | e2e | Sửa chức vụ | tests/admin/role.spec.js:54 | Pass |
| TC-16 | e2e | Xoá chức vụ | tests/admin/role.spec.js:79 | Pass |
| TC-17 | e2e | Validate tên chức vụ (giá trị biên) | tests/admin/role.spec.js:100 | Pass |
| TC-18 | e2e | `noaccess` không thấy Chức vụ | tests/admin/role.spec.js:142 | Pass |
| TC-19 | e2e | Chạy đa trình duyệt | tests/admin/admin-login.spec.js:6<br>tests/admin/role.spec.js:25 | Pass |
| TC-20 | khung | Báo cáo + CI |  | Chưa chạy |
| TC-21 | khung | Backend tắt |  | Chưa chạy |

### 1.1 go-lut — Gỡ toàn bộ phần LUT (kho, gói, tải, bộ sưu tập, gợi ý, dashboard cũ)

| TC | Loại | Mô tả | Spec / lớp test | Kết quả |
|---|---|---|---|---|
| TC-01 | api | API kho LUT công khai đã bị xoá | tests/api/go-lut.api.spec.js:31 | Pass |
| TC-02 | api | API quản trị LUT đã bị xoá | tests/api/go-lut.api.spec.js:39 | Pass |
| TC-03 | api | API gói / đơn gói đã bị xoá | tests/api/go-lut.api.spec.js:47 | Pass |
| TC-04 | api | API tải và bộ sưu tập đã bị xoá | tests/api/go-lut.api.spec.js:56 | Pass |
| TC-05 | api | API gợi ý, sở thích, dashboard đã bị xoá | tests/api/go-lut.api.spec.js:64 | Pass |
| TC-06 | api | `account/me` không còn trường gói | tests/api/go-lut.api.spec.js:73 | Pass |
| TC-07 | api | `account/me` không token | tests/api/go-lut.api.spec.js:84 | Pass |
| TC-08 | api | Đăng ký vẫn chạy | tests/api/go-lut.api.spec.js:88 | Pass |
| TC-09 | api | Đăng nhập / refresh / phân quyền vẫn chạy | tests/api/go-lut.api.spec.js:101 | Pass |
| TC-10 | api | Resource LUT / RECOMMEND / DASHBOARD đã biến mất | tests/api/go-lut.api.spec.js:111 | Pass |
| TC-11 | api | Module LUT đã biến mất | tests/api/go-lut.api.spec.js:121 | Pass |
| TC-12 | e2e | Trang tạm `/` cho khách | tests/system/go-lut.spec.js:18 | Pass |
| TC-13 | e2e | Đăng ký trên trang tạm không còn bước chọn phong cách | tests/system/go-lut.spec.js:28 | Pass |
| TC-14 | e2e | Menu tài khoản khách chỉ còn mục cơ bản | tests/system/go-lut.spec.js:48 | Pass |
| TC-15 | e2e | Đăng xuất | tests/system/go-lut.spec.js:77 | Pass |
| TC-16 | e2e | Route cửa hàng cũ là 404 | tests/system/go-lut.spec.js:88 | Pass |
| TC-17 | e2e | Admin: menu chỉ còn Hệ thống, trang chủ không có bảng số liệu | tests/system/go-lut.spec.js:111 | Pass |
| TC-18 | e2e | Route admin cũ là 404 | tests/system/go-lut.spec.js:127 | Pass |
| TC-19 | e2e | Trang phân quyền vẫn chạy sau khi xoá resource | tests/system/go-lut.spec.js:136 | Pass |
| TC-20 | e2e | `noaccess` vào admin | tests/system/go-lut.spec.js:158 | Pass |
| TC-U1 | unit | `PayosSignature` vẫn ký đúng sau khi chuyển package | backend/business/src/test/java/vn/aeoc/business/payment/payos/PayosSignatureTest.java:16 (PayosSignatureTest) | Pass |
| TC-U2 | unit | Context Spring khởi động sau khi xoá package | backend/app/src/test/java/vn/aeoc/app/ApplicationContextTest.java:13 (ApplicationContextTest) | Pass |

### 1.2 du-lieu-giay — Dữ liệu giày — schema sản phẩm, 30 sản phẩm × 5 ảnh, seed MinIO, API hỗ trợ kiểm thử

| TC | Loại | Mô tả | Spec / lớp test | Kết quả |
|---|---|---|---|---|
| TC-01 | api | Summary: số lượng tổng | tests/api/du-lieu-giay.api.spec.js:34 | Pass |
| TC-02 | api | Summary: phân bố theo kế hoạch | tests/api/du-lieu-giay.api.spec.js:48 | Pass |
| TC-03 | api | Summary khớp `products.json` | tests/api/du-lieu-giay.api.spec.js:63 | Pass |
| TC-04 | api | Sản phẩm mẫu: ảnh truy cập được, size đúng thứ tự | tests/api/du-lieu-giay.api.spec.js:74 | Pass |
| TC-05 | api | Reset trả về đúng dữ liệu ban đầu | tests/api/du-lieu-giay.api.spec.js:123 | Pass |
| TC-06 | api | Reset gọi lặp không lỗi, id ổn định | tests/api/du-lieu-giay.api.spec.js:136 | Pass |
| TC-07 | api | Không token / token sai | tests/api/du-lieu-giay.api.spec.js:168 | Pass |
| TC-08 | api | Không phải operator | tests/api/du-lieu-giay.api.spec.js:181 | Pass |
| TC-09 | api | Resource `PRODUCT` và module `CATALOG` | tests/api/du-lieu-giay.api.spec.js:201 | Pass |
| TC-10 | api | Tài khoản khách test | tests/api/du-lieu-giay.api.spec.js:230 | Pass |
| TC-11 | api | Không có endpoint thừa ngoài hợp đồng | tests/api/du-lieu-giay.api.spec.js:149 | Pass |
| TC-12 | api | global-setup đã reset trước khi chạy | tests/api/du-lieu-giay.api.spec.js:26 | Pass |
| TC-13 | e2e | Tài nguyên mới hiện ở trang quản trị | tests/admin/du-lieu-giay.spec.js:16 | Pass |
| TC-14 | e2e | Ma trận phân quyền có hàng sản phẩm | tests/admin/du-lieu-giay.spec.js:31 | Pass |
| TC-U1 | unit | `products.json` hợp lệ về cấu trúc | backend/business/src/test/java/vn/aeoc/business/product/seed/ShoeSeedDataTest.java:32 (ShoeSeedDataTest) | Pass |
| TC-U2 | unit | Phân bố danh mục / giới tính / nhãn / giảm giá | backend/business/src/test/java/vn/aeoc/business/product/seed/ShoeSeedDataTest.java:32 (ShoeSeedDataTest) | Pass |
| TC-U3 | unit | Khoảng giá và giá biên | backend/business/src/test/java/vn/aeoc/business/product/seed/ShoeSeedDataTest.java:32 (ShoeSeedDataTest) | Pass |
| TC-U4 | unit | Size và id | backend/business/src/test/java/vn/aeoc/business/product/seed/ShoeSeedDataTest.java:32 (ShoeSeedDataTest) | Pass |
| TC-U5 | unit | Quy tắc tồn kho | backend/business/src/test/java/vn/aeoc/business/product/seed/ShoeSeedDataTest.java:32 (ShoeSeedDataTest) | Pass |
| TC-U6 | unit | File ảnh có trong resources | backend/business/src/test/java/vn/aeoc/business/product/seed/ShoeSeedDataTest.java:32 (ShoeSeedDataTest) | Pass |
| TC-U7 | unit | Reset khôi phục sau khi dữ liệu bị đổi | backend/app/src/test/java/vn/aeoc/app/ShoeSeedResetTest.java:32 (ShoeSeedResetTest) | Pass |

### 1.3 giao-dien-nike — Giao diện Nike — header, mega menu, tìm kiếm, footer, trang chủ

| TC | Loại | Mô tả | Spec / lớp test | Kết quả |
|---|---|---|---|---|
| TC-01 | api | Danh mục công khai | tests/api/giao-dien-nike.api.spec.js:55 | Pass |
| TC-02 | api | Mới về | tests/api/giao-dien-nike.api.spec.js:102 | Pass |
| TC-03 | api | Gợi ý: tối đa 6 + tổng + thứ tự | tests/api/giao-dien-nike.api.spec.js:117 | Pass |
| TC-04 | api | Gợi ý không phân biệt hoa thường / dấu, tìm cả phụ đề | tests/api/giao-dien-nike.api.spec.js:126 | Pass |
| TC-05 | api | Gợi ý theo mã sản phẩm + giá giảm | tests/api/giao-dien-nike.api.spec.js:141 | Pass |
| TC-06 | api | Sản phẩm ẩn không xuất hiện | tests/api/giao-dien-nike.api.spec.js:158 | Pass |
| TC-07 | api | Từ khoá rỗng / ký tự đặc biệt | tests/api/giao-dien-nike.api.spec.js:170 | Pass |
| TC-08 | api | Công khai: token sai vẫn đọc được | tests/api/giao-dien-nike.api.spec.js:190 | Pass |
| TC-09 | api | Sai method / sai đường dẫn | tests/api/giao-dien-nike.api.spec.js:207 | Pass |
| TC-10 | e2e | Trang chủ đầy đủ (desktop) `@smoke` | tests/home/giao-dien-nike.spec.js:80 | Pass |
| TC-11 | e2e | Dải "Mới về" cuộn ngang | tests/home/giao-dien-nike.spec.js:121 | Pass |
| TC-12 | e2e | Trạng thái tải / lỗi (network mocking) | tests/home/giao-dien-nike.spec.js:149 | Pass |
| TC-13 | e2e | Header desktop + link | tests/home/giao-dien-nike.spec.js:191 | Pass |
| TC-14 | e2e | Mega menu 5 mục (data-driven) | tests/home/giao-dien-nike.spec.js:216 | Pass |
| TC-15 | e2e | Điều hướng từ menu, không ra 404 | tests/home/giao-dien-nike.spec.js:253 | Pass |
| TC-16 | e2e | Header ẩn / hiện khi cuộn | tests/home/giao-dien-nike.spec.js:282 | Pass |
| TC-17 | e2e | Mở / đóng khung tìm kiếm | tests/home/giao-dien-nike.spec.js:301 | Pass |
| TC-18 | e2e | Gợi ý khi gõ | tests/home/giao-dien-nike.spec.js:389 | Pass |
| TC-19 | e2e | Enter / pill điều hướng | tests/home/giao-dien-nike.spec.js:419 | Pass |
| TC-20 | e2e | Không có kết quả / sản phẩm ẩn / giá giảm | tests/home/giao-dien-nike.spec.js:447 | Pass |
| TC-21 | e2e | Gợi ý lỗi (network mocking) | tests/home/giao-dien-nike.spec.js:473 | Pass |
| TC-22 | e2e | Footer + 15 trang thông tin (data-driven) | tests/home/giao-dien-nike.spec.js:488<br>tests/home/giao-dien-nike.spec.js:521 | Pass |
| TC-23 | e2e | Tài khoản ở dải trên | tests/home/giao-dien-nike.spec.js:548<br>tests/home/giao-dien-nike.spec.js:579 | Pass |
| TC-24 | e2e | "Tham gia" / "Tham gia ngay" mở đăng ký | tests/home/giao-dien-nike.spec.js:331 | Pass |
| TC-25 | e2e | Trang tạm không 404 | tests/home/giao-dien-nike.spec.js:533 | Pass |
| TC-26 | e2e | Khả năng truy cập cơ bản | tests/home/giao-dien-nike.spec.js:350 | Pass |
| TC-27 | e2e | Header + trang chủ mobile `@smoke` | tests/home/giao-dien-nike.spec.js:594 | Pass |
| TC-28 | e2e | Menu trượt mobile | tests/home/giao-dien-nike.spec.js:618 | Pass |
| TC-29 | e2e | Footer accordion mobile | tests/home/giao-dien-nike.spec.js:653 | Pass |
| TC-30 | e2e | Tìm kiếm mobile | tests/home/giao-dien-nike.spec.js:671 | Pass |
| TC-U1 | unit | `suggest` từ khoá rỗng | backend/business/src/test/java/vn/aeoc/business/product/service/ProductCatalogServiceTest.java:41 (ProductCatalogServiceTest) | Pass |
| TC-U2 | unit | `suggest` trim + giới hạn | backend/business/src/test/java/vn/aeoc/business/product/service/ProductCatalogServiceTest.java:41 (ProductCatalogServiceTest) | Pass |

### 1.3a tieng-anh-cua-hang — Chuyển ngữ sang tiếng Anh — cửa hàng + trang quản trị: chữ giao diện, URL, dữ liệu, thông báo API

| TC | Loại | Mô tả | Spec / lớp test | Kết quả |
|---|---|---|---|---|
| TC-01 | api | Danh mục tiếng Anh | tests/api/tieng-anh-cua-hang.api.spec.js:28 | Pass |
| TC-02 | api | Phụ đề tiếng Anh | tests/api/tieng-anh-cua-hang.api.spec.js:45 | Pass |
| TC-03 | api | Tìm theo từ khoá tiếng Anh (data-driven) | tests/api/tieng-anh-cua-hang.api.spec.js:70 | Pass |
| TC-04 | api | Lỗi đăng ký tiếng Anh (data-driven `register-invalid.json`) | tests/api/tieng-anh-cua-hang.api.spec.js:141 | Pass |
| TC-05 | api | Lỗi xác thực / quyền / khung tiếng Anh (data-driven) | tests/api/tieng-anh-cua-hang.api.spec.js:207 | Pass |
| TC-06 | api | Không tìm thấy dữ liệu | tests/api/tieng-anh-cua-hang.api.spec.js:223 | Pass |
| TC-07 | api | Tên tài khoản test tiếng Anh | tests/api/tieng-anh-cua-hang.api.spec.js:89 | Pass |
| TC-08 | api | Tên chức vụ / module / tài nguyên tiếng Anh | tests/api/tieng-anh-cua-hang.api.spec.js:100 | Pass |
| TC-09 | api | Lỗi nghiệp vụ quản trị tiếng Anh (data-driven) | tests/api/tieng-anh-cua-hang.api.spec.js:228 | Pass |
| TC-10 | e2e | **Quét chữ tiếng Việt mọi trang cửa hàng** (data-driven `shop-routes.json`, PJ) | tests/system/tieng-anh-cua-hang.spec.js:74 | Pass |
| TC-11 | e2e | Quét chữ trong lớp phủ / hộp thoại (PJ) | tests/system/tieng-anh-cua-hang.spec.js:92 | Pass |
| TC-12 | e2e | Quét chữ khi đã đăng nhập | tests/system/tieng-anh-cua-hang.spec.js:170 | Pass |
| TC-13 | e2e | URL mới từ menu (data-driven `nav-links.json`) | tests/system/tieng-anh-cua-hang.spec.js:195 | Pass |
| TC-14 | e2e | URL tiếng Việt cũ không còn | tests/system/tieng-anh-cua-hang.spec.js:218 | Pass |
| TC-15 | e2e | Đăng nhập: lỗi client + lỗi server tiếng Anh | tests/system/tieng-anh-cua-hang.spec.js:238 | Pass |
| TC-16 | e2e | Đăng ký: validate + email trùng | tests/system/tieng-anh-cua-hang.spec.js:263 | Pass |
| TC-17 | e2e | Trang thông tin + footer tiếng Anh (data-driven, desktop) | tests/system/tieng-anh-cua-hang.spec.js:304 | Pass |
| TC-18 | e2e | Hồi quy toàn bộ |  | Chưa chạy |
| TC-19 | e2e | **Quét chữ tiếng Việt trang quản trị** (data-driven `admin-routes.json`, chromium + mobile-chrome) | tests/admin/tieng-anh-cua-hang.spec.js:66<br>tests/admin/tieng-anh-cua-hang.spec.js:90 | Pass |
| TC-20 | e2e | Trang `/login` quản trị tiếng Anh | tests/admin/tieng-anh-cua-hang.spec.js:168 | Pass |
| TC-21 | e2e | CRUD chức vụ bằng chữ tiếng Anh | tests/admin/tieng-anh-cua-hang.spec.js:219 | Pass |
| TC-22 | e2e | Không quyền + URL quản trị cũ | tests/admin/tieng-anh-cua-hang.spec.js:267<br>tests/admin/tieng-anh-cua-hang.spec.js:287 | Pass |
| TC-U1 | unit | `ErrorCode` không còn tiếng Việt | backend/base/src/test/java/vn/aeoc/base/constant/ErrorCodeTest.java:12 (ErrorCodeTest) | Pass |
| TC-U2 | unit | Dữ liệu mẫu tiếng Anh | backend/business/src/test/java/vn/aeoc/business/product/seed/ShoeSeedDataTest.java:80 (ShoeSeedDataTest) | Pass |
| TC-U3 | unit | Lỗi nghiệp vụ quản trị tiếng Anh | backend/authenticate/src/test/java/vn/aeoc/authenticate/service/auth/AdminServiceMessageTest.java:25 (AdminServiceMessageTest) | Pass |

### 1.3b dang-nhap-nike — Đăng nhập kiểu Nike — trang /signin nhập email trước

| TC | Loại | Mô tả | Spec / lớp test | Kết quả |
|---|---|---|---|---|
| TC-01 | api | check-email: email đã có | tests/api/dang-nhap-nike.api.spec.js:15 | Pass |
| TC-02 | api | check-email: email chưa có | tests/api/dang-nhap-nike.api.spec.js:21 | Pass |
| TC-03 | api | Chuẩn hoá trim + chữ thường | tests/api/dang-nhap-nike.api.spec.js:31 | Pass |
| TC-04 | api | Validate (data-driven `check-email-invalid.json`) | tests/api/dang-nhap-nike.api.spec.js:40 | Pass |
| TC-05 | api | Công khai: token sai vẫn dùng được | tests/api/dang-nhap-nike.api.spec.js:45 | Pass |
| TC-06 | api | Khớp với đăng ký / đăng nhập | tests/api/dang-nhap-nike.api.spec.js:53 | Pass |
| TC-07 | e2e | Bước email hiển thị đúng | tests/account/dang-nhap-nike.spec.js:85 | Pass |
| TC-08 | e2e | Validate email phía client | tests/account/dang-nhap-nike.spec.js:105 | Pass |
| TC-09 | e2e | Đăng nhập: sai rồi đúng mật khẩu | tests/account/dang-nhap-nike.spec.js:119 | Pass |
| TC-10 | e2e | Bước mật khẩu: trống + hiện / ẩn | tests/account/dang-nhap-nike.spec.js:149 | Pass |
| TC-11 | e2e | "Edit" quay về bước email | tests/account/dang-nhap-nike.spec.js:171 | Pass |
| TC-12 | e2e | Tạo tài khoản thành công | tests/account/dang-nhap-nike.spec.js:186 | Pass |
| TC-13 | e2e | Validate tạo tài khoản (data-driven `join-invalid.json`) | tests/account/dang-nhap-nike.spec.js:219 | Pass |
| TC-14 | e2e | Email vừa bị đăng ký ở nơi khác | tests/account/dang-nhap-nike.spec.js:240 | Pass |
| TC-15 | e2e | Chặn open redirect (data-driven `signin-redirect.json`) | tests/account/dang-nhap-nike.spec.js:268 | Pass |
| TC-16 | e2e | Quay lại trang trước sau khi đăng nhập | tests/account/dang-nhap-nike.spec.js:282 | Pass |
| TC-17 | e2e | Đã đăng nhập mà vào `/signin` | tests/account/dang-nhap-nike.spec.js:303 | Pass |
| TC-18 | e2e | Lối vào từ khung cửa hàng (desktop) | tests/account/dang-nhap-nike.spec.js:331 | Pass |
| TC-19 | e2e | Mobile: lối vào + bố cục | tests/account/dang-nhap-nike.spec.js:375 | Pass |
| TC-20 | e2e | Sai quá số lần | tests/account/dang-nhap-nike.spec.js:351 | Pass |
| TC-U1 | unit | Chuẩn hoá + tồn tại | backend/business/src/test/java/vn/aeoc/business/account/service/AccountServiceTest.java:21 (AccountServiceTest) | Pass |
| TC-U2 | unit | Không tồn tại | backend/business/src/test/java/vn/aeoc/business/account/service/AccountServiceTest.java:21 (AccountServiceTest) | Pass |
| TC-U3 | unit | Validate | backend/business/src/test/java/vn/aeoc/business/account/service/AccountServiceTest.java:21 (AccountServiceTest) | Pass |

### 1.4 danh-sach-giay — Danh sách giày — trang /w, /w/$category có bộ lọc, đếm theo bộ lọc, sắp xếp, tải thêm khi cuộn

| TC | Loại | Mô tả | Spec / lớp test | Kết quả |
|---|---|---|---|---|
| TC-01 | api | Danh sách mặc định `@smoke` | tests/api/danh-sach-giay.api.spec.js:104 | Pass |
| TC-02 | api | Phân trang | tests/api/danh-sach-giay.api.spec.js:113 | Pass |
| TC-03 | api | 4 kiểu sắp xếp (data-driven) | tests/api/danh-sach-giay.api.spec.js:163 | Pass |
| TC-04 | api | Lọc từng nhóm + giá trị biên (data-driven `catalog-filters.json`) | tests/api/danh-sach-giay.api.spec.js:176<br>tests/api/danh-sach-giay.api.spec.js:186 | Pass |
| TC-05 | api | Kết hợp nhiều nhóm (AND giữa nhóm, OR trong nhóm) | tests/api/danh-sach-giay.api.spec.js:213 | Pass |
| TC-06 | api | Lọc size = còn hàng ở size đó | tests/api/danh-sach-giay.api.spec.js:224 | Pass |
| TC-07 | api | Tham số lạ bị bỏ qua, không lỗi | tests/api/danh-sach-giay.api.spec.js:236 | Pass |
| TC-08 | api | Facets mặc định | tests/api/danh-sach-giay.api.spec.js:273 | Pass |
| TC-09 | api | Facets "bỏ nhóm của chính mình" + khớp `list` | tests/api/danh-sach-giay.api.spec.js:296 | Pass |
| TC-10 | api | Facets có danh mục / từ khoá | tests/api/danh-sach-giay.api.spec.js:357 | Pass |
| TC-11 | api | Danh mục không tồn tại | tests/api/danh-sach-giay.api.spec.js:381 | Pass |
| TC-12 | api | Biên `page` / `limit` | tests/api/danh-sach-giay.api.spec.js:398 | Pass |
| TC-13 | api | Công khai + sai method | tests/api/danh-sach-giay.api.spec.js:442 | Pass |
| TC-14 | e2e | Trang `/w` mặc định (desktop) `@smoke` | tests/product-list/danh-sach-giay.spec.js:99 | Pass |
| TC-15 | e2e | Tải thêm khi cuộn + skeleton | tests/product-list/danh-sach-giay.spec.js:141 | Pass |
| TC-16 | e2e | Lọc bằng checkbox, số đếm cập nhật | tests/product-list/danh-sach-giay.spec.js:171 | Pass |
| TC-17 | e2e | URL giữ trạng thái: mở thẳng, F5, Back / Forward | tests/product-list/danh-sach-giay.spec.js:227 | Pass |
| TC-18 | e2e | Sắp xếp (data-driven 4 kiểu) | tests/product-list/danh-sach-giay.spec.js:268 | Pass |
| TC-19 | e2e | Ẩn / hiện bộ lọc | tests/product-list/danh-sach-giay.spec.js:298 | Pass |
| TC-20 | e2e | Trạng thái rỗng + "Clear Filters" | tests/product-list/danh-sach-giay.spec.js:326 | Pass |
| TC-21 | e2e | Từ khung tìm kiếm sang kết quả | tests/product-list/danh-sach-giay.spec.js:352 | Pass |
| TC-22 | e2e | Vào từ menu / trang chủ ra đúng kết quả | tests/product-list/danh-sach-giay.spec.js:379 | Pass |
| TC-23 | e2e | Link danh mục + "Related Categories" | tests/product-list/danh-sach-giay.spec.js:424 | Pass |
| TC-24 | e2e | Danh mục lạ → 404; tham số lạ không vỡ trang | tests/product-list/danh-sach-giay.spec.js:452 | Pass |
| TC-25 | e2e | Lưới size | tests/product-list/danh-sach-giay.spec.js:472 | Pass |
| TC-26 | e2e | Thanh tiêu đề + sidebar dính khi cuộn | tests/product-list/danh-sach-giay.spec.js:505 | Pass |
| TC-27 | e2e | Lỗi mạng (network mocking) | tests/product-list/danh-sach-giay.spec.js:534 | Pass |
| TC-28 | e2e | Back từ trang sản phẩm dùng lại dữ liệu | tests/product-list/danh-sach-giay.spec.js:592 | Pass |
| TC-29 | e2e | Ngăn kéo lọc (mobile) | tests/product-list/danh-sach-giay.spec.js:624 | Pass |
| TC-30 | e2e | Bố cục mobile | tests/product-list/danh-sach-giay.spec.js:693 | Pass |
| TC-31 | e2e | Hồi quy |  | Chưa chạy |
| TC-U1 | unit | Chuẩn hoá bộ lọc | backend/business/src/test/java/vn/aeoc/business/product/service/ProductCatalogServiceTest.java:41 (ProductCatalogServiceTest) | Pass |
| TC-U2 | unit | Kẹp `page` / `limit` | backend/business/src/test/java/vn/aeoc/business/product/service/ProductCatalogServiceTest.java:41 (ProductCatalogServiceTest) | Pass |
| TC-U3 | unit | Danh mục không tồn tại | backend/business/src/test/java/vn/aeoc/business/product/service/ProductCatalogServiceTest.java:41 (ProductCatalogServiceTest) | Pass |
| TC-U4 | unit | Ghép facets: đủ khoá, thứ tự, nhãn size | backend/business/src/test/java/vn/aeoc/business/product/service/ProductCatalogServiceTest.java:41 (ProductCatalogServiceTest) | Pass |

### 1.5 chi-tiet-giay — Chi tiết giày — trang /t/$slug có gallery 5 ảnh kéo ngang, chọn size, bảng size, "You Might Also Like"

| TC | Loại | Mô tả | Spec / lớp test | Kết quả |
|---|---|---|---|---|
| TC-01 | api | Chi tiết một sản phẩm `@smoke` | tests/api/chi-tiet-giay.api.spec.js:128 | Pass |
| TC-02 | api | Chi tiết khớp `products.json` với mọi sản phẩm (data-driven 30 slug) | tests/api/chi-tiet-giay.api.spec.js:155 | Pass |
| TC-03 | api | Không tìm thấy | tests/api/chi-tiet-giay.api.spec.js:198 | Pass |
| TC-04 | api | Chuẩn hoá `slug` | tests/api/chi-tiet-giay.api.spec.js:215 | Pass |
| TC-05 | api | "You Might Also Like" — cùng danh mục trước `@smoke` | tests/api/chi-tiet-giay.api.spec.js:225 | Pass |
| TC-06 | api | Bù sản phẩm khác danh mục (data-driven 30 slug) | tests/api/chi-tiet-giay.api.spec.js:234 | Pass |
| TC-07 | api | `related` không tìm thấy | tests/api/chi-tiet-giay.api.spec.js:257 | Pass |
| TC-08 | api | Công khai + sai method | tests/api/chi-tiet-giay.api.spec.js:273 | Pass |
| TC-09 | api | Thẻ ở API khác không có khoá mới (hồi quy) | tests/api/chi-tiet-giay.api.spec.js:296 | Pass |
| TC-10 | e2e | Trang chi tiết mặc định (desktop) `@smoke` | tests/product-detail/chi-tiet-giay.spec.js:119 | Pass |
| TC-11 | e2e | Từ trang danh sách vào chi tiết, tải sẵn khi rê chuột | tests/product-detail/chi-tiet-giay.spec.js:182 | Pass |
| TC-12 | e2e | Giá giảm và "% off" (data-driven 6 sản phẩm giảm giá) | tests/product-detail/chi-tiet-giay.spec.js:216 | Pass |
| TC-13 | e2e | Chọn size + lỗi chưa chọn size | tests/product-detail/chi-tiet-giay.spec.js:231 | Pass |
| TC-14 | e2e | Cảnh báo sắp hết hàng | tests/product-detail/chi-tiet-giay.spec.js:276 | Pass |
| TC-15 | e2e | Hết hàng | tests/product-detail/chi-tiet-giay.spec.js:313 | Pass |
| TC-16 | e2e | Gallery: nút ‹ › và ảnh nhỏ | tests/product-detail/chi-tiet-giay.spec.js:338 | Pass |
| TC-17 | e2e | Kéo ảnh sang bên (thay "Xem ảnh lớn", đổi 19/11) | tests/product-detail/chi-tiet-giay.spec.js:386 | Pass |
| TC-18 | e2e | Bảng size theo giới tính (data-driven `size-guide.json`) | tests/product-detail/chi-tiet-giay.spec.js:487 | Pass |
| TC-19 | e2e | Bảng size đánh dấu size đang chọn | tests/product-detail/chi-tiet-giay.spec.js:523 | Pass |
| TC-20 | e2e | Accordion "Free Delivery and Returns" | tests/product-detail/chi-tiet-giay.spec.js:541 | Pass |
| TC-21 | e2e | "You Might Also Like" + sang sản phẩm khác | tests/product-detail/chi-tiet-giay.spec.js:435 | Pass |
| TC-22 | e2e | Product Not Found | tests/product-detail/chi-tiet-giay.spec.js:569 | Pass |
| TC-23 | e2e | Lỗi mạng (network mocking) | tests/product-detail/chi-tiet-giay.spec.js:602 | Pass |
| TC-24 | e2e | Back giữ vị trí cuộn trang danh sách | tests/product-detail/chi-tiet-giay.spec.js:644 | Pass |
| TC-25 | e2e | Từ gợi ý tìm kiếm vào chi tiết | tests/product-detail/chi-tiet-giay.spec.js:674 | Pass |
| TC-26 | e2e | Bố cục + thao tác mobile | tests/product-detail/chi-tiet-giay.spec.js:702 | Pass |
| TC-27 | e2e | Hồi quy |  | Chưa chạy |
| TC-U1 | unit | Chuẩn hoá `slug` + không tìm thấy | backend/business/src/test/java/vn/aeoc/business/product/service/ProductDetailServiceTest.java:31 (ProductDetailServiceTest) | Pass |
| TC-U2 | unit | Ghép ảnh + size | backend/business/src/test/java/vn/aeoc/business/product/service/ProductDetailServiceTest.java:31 (ProductDetailServiceTest) | Pass |
| TC-U3 | unit | `related` | backend/business/src/test/java/vn/aeoc/business/product/service/ProductDetailServiceTest.java:31 (ProductDetailServiceTest) | Pass |

### 2.1 yeu-thich — Yêu thích — nút "Favourite" ở trang chi tiết và giỏ, trang /favorites, khối "Favourites" ở giỏ

| TC | Loại | Mô tả | Spec / lớp test | Kết quả |
|---|---|---|---|---|
| TC-01 | api | Thêm + danh sách `@smoke` | tests/api/yeu-thich.api.spec.js:41 | Pass |
| TC-02 | api | Bỏ yêu thích | tests/api/yeu-thich.api.spec.js:84 | Pass |
| TC-03 | api | Lỗi thêm (data-driven) | tests/api/yeu-thich.api.spec.js:101 | Pass |
| TC-04 | api | Cô lập theo người dùng + đăng nhập | tests/api/yeu-thich.api.spec.js:126 | Pass |
| TC-05 | api | Thêm đồng thời | tests/api/yeu-thich.api.spec.js:152 | Pass |
| TC-06 | api | Giày bị ẩn rồi xuất bản lại `@stock` | tests/api/yeu-thich.api.spec.js:171 | Pass |
| TC-07 | e2e | Thích / bỏ thích ở trang chi tiết `@smoke` | tests/favorites/yeu-thich.spec.js:85 | Pass |
| TC-08 | e2e | Khách chưa đăng nhập bấm ♡ → đăng nhập → tự thêm | tests/favorites/yeu-thich.spec.js:156 | Pass |
| TC-09 | e2e | Trang Favourites: thứ tự, bỏ thích, rỗng | tests/favorites/yeu-thich.spec.js:186 | Pass |
| TC-10 | e2e | `/favorites` bắt đăng nhập | tests/favorites/yeu-thich.spec.js:240 | Pass |
| TC-11 | e2e | Giỏ hàng: ♡ ở dòng + khối Favourites | tests/favorites/yeu-thich.spec.js:259 | Pass |
| TC-12 | e2e | Mobile | tests/favorites/yeu-thich.spec.js:319 | Pass |
| TC-13 | e2e | Lỗi mạng khi thích → trả lại trạng thái `@mock` | tests/favorites/yeu-thich.spec.js:371 | Pass |
| TC-14 | e2e | a11y `/favorites` + nút ở trang chi tiết (bổ sung `kiem-thu-giao-dien`) | tests/a11y/kiem-thu-giao-dien.spec.js:225 | Pass |
| TC-15 | unit | `add` | backend/business/src/test/java/vn/aeoc/business/favorite/service/FavoriteServiceTest.java:26 (FavoriteServiceTest) | Pass |
| TC-16 | unit | `remove`, `myList` | backend/business/src/test/java/vn/aeoc/business/favorite/service/FavoriteServiceTest.java:26 (FavoriteServiceTest) | Pass |

### 2.2 gio-hang — Giỏ hàng — "Add to Bag" thật, popup "Added to Bag", số trên icon túi, trang /cart (số lượng, đổi size, xoá, tạm tính, phí ship)

| TC | Loại | Mô tả | Spec / lớp test | Kết quả |
|---|---|---|---|---|
| TC-01 | api | Kiểm tra giỏ nhiều trạng thái `@smoke` | tests/api/gio-hang.api.spec.js:76 | Pass |
| TC-02 | api | Mỗi sản phẩm đang bán (data-driven 30 sản phẩm) | tests/api/gio-hang.api.spec.js:137 | Pass |
| TC-03 | api | Phí giao hàng — giá trị biên (data-driven `cart-shipping.json`) | tests/api/gio-hang.api.spec.js:167 | Pass |
| TC-04 | api | Số lượng biên hợp lệ | tests/api/gio-hang.api.spec.js:180 | Pass |
| TC-05 | api | Validate (data-driven `cart-invalid.json`) | tests/api/gio-hang.api.spec.js:202 | Pass |
| TC-06 | api | Size không mua được | tests/api/gio-hang.api.spec.js:218 | Pass |
| TC-07 | api | Công khai + sai method | tests/api/gio-hang.api.spec.js:272 | Pass |
| TC-08 | api | `check` không giữ chỗ / không đổi kho | tests/api/gio-hang.api.spec.js:284 | Pass |
| TC-09 | api | Giá luôn theo DB | tests/api/gio-hang.api.spec.js:299 | Pass |
| TC-10 | e2e | Thêm vào giỏ từ trang chi tiết `@smoke` | tests/cart/gio-hang.spec.js:106 | Pass |
| TC-11 | e2e | Đóng popup | tests/cart/gio-hang.spec.js:151 | Pass |
| TC-12 | e2e | Giới hạn khi thêm | tests/cart/gio-hang.spec.js:206 | Pass |
| TC-13 | e2e | Trang giỏ có hàng `@smoke` | tests/cart/gio-hang.spec.js:248 | Pass |
| TC-14 | e2e | Số lượng, xoá, phí giao hàng biên | tests/cart/gio-hang.spec.js:332 | Pass |
| TC-15 | e2e | Ngưỡng miễn phí giao hàng (data-driven 2 ca) | tests/cart/gio-hang.spec.js:385 | Pass |
| TC-16 | e2e | Giới hạn số lượng trong giỏ | tests/cart/gio-hang.spec.js:405 | Pass |
| TC-17 | e2e | Dòng không mua được + tự giảm số lượng | tests/cart/gio-hang.spec.js:431 | Pass |
| TC-18 | e2e | Đổi size trong giỏ | tests/cart/gio-hang.spec.js:494 | Pass |
| TC-19 | e2e | localStorage hỏng (data-driven `cart-storage-dirty.json`) | tests/cart/gio-hang.spec.js:539 | Pass |
| TC-20 | e2e | Giữ giỏ qua F5, tab mới, đồng bộ hai tab | tests/cart/gio-hang.spec.js:562 | Pass |
| TC-21 | e2e | Checkout khi chưa đăng nhập | tests/cart/gio-hang.spec.js:596 | Pass |
| TC-22 | e2e | Checkout khi đã đăng nhập | tests/cart/gio-hang.spec.js:633 | Pass |
| TC-23 | e2e | Lỗi mạng (network mocking) | tests/cart/gio-hang.spec.js:660 | Pass |
| TC-24 | e2e | Số trên túi ở mọi trang + "You Might Also Like" | tests/cart/gio-hang.spec.js:306 | Pass |
| TC-25 | e2e | Bố cục + thao tác mobile | tests/cart/gio-hang.spec.js:717 | Pass |
| TC-26 | e2e | Giỏ trống ban đầu + điều hướng | tests/cart/gio-hang.spec.js:692 | Pass |
| TC-27 | e2e | Hồi quy |  | Chưa chạy |
| TC-U1 | unit | Validate | backend/business/src/test/java/vn/aeoc/business/cart/service/CartServiceTest.java:27 (CartServiceTest) | Pass |
| TC-U2 | unit | Dựng dòng + tổng | backend/business/src/test/java/vn/aeoc/business/cart/service/CartServiceTest.java:27 (CartServiceTest) | Pass |
| TC-U3 | unit | Phí giao hàng biên | backend/business/src/test/java/vn/aeoc/business/cart/ShippingPolicyTest.java:8 (ShippingPolicyTest) | Pass |

### 2.3 dat-hang — Đặt hàng COD — trang /checkout thật (thông tin giao hàng, tóm tắt, "Place Order"), tạo đơn + trừ kho trong một transaction, trang xác nhận /checkout/result/$code

| TC | Loại | Mô tả | Spec / lớp test | Kết quả |
|---|---|---|---|---|
| TC-01 | api | Đặt COD hai dòng `@smoke` | tests/api/dat-hang.api.spec.js:106 | Pass |
| TC-02 | api | Phí giao hàng biên (data-driven `order-shipping.json`) | tests/api/dat-hang.api.spec.js:152 | Pass |
| TC-03 | api | Field do server quản, giá theo DB | tests/api/dat-hang.api.spec.js:169 | Pass |
| TC-04 | api | Validate (data-driven `order-invalid.json`) | tests/api/dat-hang.api.spec.js:205 | Pass |
| TC-05 | api | Dòng không mua được (data-driven `order-unavailable.json`) | tests/api/dat-hang.api.spec.js:219 | Pass |
| TC-06 | api | Mua đúng hết tồn kho | tests/api/dat-hang.api.spec.js:238 | Pass |
| TC-07 | api | Tranh mua đôi cuối (đồng thời) | tests/api/dat-hang.api.spec.js:260 | Pass |
| TC-08 | api | Chuẩn hoá chuỗi | tests/api/dat-hang.api.spec.js:306 | Pass |
| TC-09 | api | Mã đơn | tests/api/dat-hang.api.spec.js:329 | Pass |
| TC-10 | api | Xem đơn: chỉ chủ đơn | tests/api/dat-hang.api.spec.js:348 | Pass |
| TC-11 | api | Đăng nhập + sai method | tests/api/dat-hang.api.spec.js:363 | Pass |
| TC-12 | api | `test-support/stock` | tests/api/dat-hang.api.spec.js:375 | Pass |
| TC-13 | api | Rollback khi ghi đơn lỗi | tests/api/dat-hang.api.spec.js:406 | Pass |
| TC-14 | e2e | Đặt COD từ trang chi tiết (chưa đăng nhập) `@smoke` | tests/checkout/dat-hang.spec.js:107 | Pass |
| TC-15 | e2e | Nhiều dòng, miễn phí giao hàng, Back sau khi đặt | tests/checkout/dat-hang.spec.js:447 | Pass |
| TC-16 | e2e | Bắt đăng nhập ở route | tests/checkout/dat-hang.spec.js:204 | Pass |
| TC-17 | e2e | Validate form (data-driven `checkout-form-invalid.json`) | tests/checkout/dat-hang.spec.js:489 | Pass |
| TC-18 | e2e | Tồn kho đổi trước khi bấm "Place Order" | tests/checkout/dat-hang.spec.js:237 | Pass |
| TC-19 | e2e | Giỏ có dòng không mua được | tests/checkout/dat-hang.spec.js:279 | Pass |
| TC-20 | e2e | Giỏ trống / không còn gì để đặt | tests/checkout/dat-hang.spec.js:317 | Pass |
| TC-21 | e2e | Lỗi mạng, chậm, bấm hai lần (network mocking) | tests/checkout/dat-hang.spec.js:351 | Pass |
| TC-22 | e2e | Trang xác nhận: không phải của mình / lỗi tải | tests/checkout/dat-hang.spec.js:403 | Pass |
| TC-23 | e2e | Bố cục mobile | tests/checkout/dat-hang.spec.js:562 | Pass |
| TC-24 | e2e | Hồi quy |  | Chưa chạy |
| TC-U1 | unit | Thứ tự validate | backend/business/src/test/java/vn/aeoc/business/shoporder/service/ShopOrderServiceTest.java:52 (ShopOrderServiceTest) | Pass |
| TC-U2 | unit | Dòng không mua được | backend/business/src/test/java/vn/aeoc/business/shoporder/service/ShopOrderServiceTest.java:52 (ShopOrderServiceTest) | Pass |
| TC-U3 | unit | Tạo đơn thành công | backend/business/src/test/java/vn/aeoc/business/shoporder/service/ShopOrderServiceTest.java:52 (ShopOrderServiceTest) | Pass |
| TC-U4 | unit | Trừ kho thất bại (bị mua trước) | backend/business/src/test/java/vn/aeoc/business/shoporder/service/ShopOrderServiceTest.java:52 (ShopOrderServiceTest) | Pass |
| TC-U5 | unit | Sinh mã | backend/business/src/test/java/vn/aeoc/business/shoporder/service/ShopOrderServiceTest.java:52 (ShopOrderServiceTest) | Pass |
| TC-U6 | unit | `get` | backend/business/src/test/java/vn/aeoc/business/shoporder/service/ShopOrderServiceTest.java:52 (ShopOrderServiceTest) | Pass |
| TC-U7 | unit | `ProductStockService.setStock` | backend/business/src/test/java/vn/aeoc/business/product/service/ProductStockServiceTest.java:18 (ProductStockServiceTest) | Pass |
| TC-U8 | unit | Reset xoá đơn (tích hợp, module app, cần DB local) | backend/app/src/test/java/vn/aeoc/app/ShoeSeedResetTest.java:100 (ShoeSeedResetTest) | Pass |

### 2.3a thanh-toan-payos — Thanh toán payOS — chuyển khoản VietQR, trang thanh toán giả lập (sandbox) cho test, webhook kiểm chữ ký + chống xử lý lặp, tự huỷ đơn quá 15 phút (hoàn kho)

| TC | Loại | Mô tả | Spec / lớp test | Kết quả |
|---|---|---|---|---|
| TC-01 | api | Tạo đơn PAYOS | tests/api/thanh-toan-payos.api.spec.js:95 | Pass |
| TC-02 | api | Thông tin link sandbox | tests/api/thanh-toan-payos.api.spec.js:136 | Pass |
| TC-03 | api | Sandbox PAY (webhook bật) | tests/api/thanh-toan-payos.api.spec.js:159 | Pass |
| TC-04 | api | Webhook đúng chữ ký + gọi lặp | tests/api/thanh-toan-payos.api.spec.js:205 | Pass |
| TC-05 | api | Webhook sai chữ ký (data-driven) | tests/api/thanh-toan-payos.api.spec.js:228 | Pass |
| TC-06 | api | Webhook bỏ qua | tests/api/thanh-toan-payos.api.spec.js:259 | Pass |
| TC-07 | api | Webhook sai số tiền | tests/api/thanh-toan-payos.api.spec.js:290 | Pass |
| TC-08 | api | Sandbox CANCEL → payment-check huỷ | tests/api/thanh-toan-payos.api.spec.js:310 | Pass |
| TC-09 | api | payment-check: chờ / COD / người khác / không có | tests/api/thanh-toan-payos.api.spec.js:345 | Pass |
| TC-10 | api | Quá hạn → job huỷ (SYSTEM) | tests/api/thanh-toan-payos.api.spec.js:371 | Pass |
| TC-11 | api | Không webhook: check + job ghi nhận đã trả | tests/api/thanh-toan-payos.api.spec.js:595 | Pass |
| TC-12 | api | Khách huỷ đơn chờ trả | tests/api/thanh-toan-payos.api.spec.js:406 | Pass |
| TC-13 | api | Cổng sập → rollback | tests/api/thanh-toan-payos.api.spec.js:638 | Pass |
| TC-14 | api | Validate phương thức + COD không đổi | tests/api/thanh-toan-payos.api.spec.js:429 | Pass |
| TC-15 | api | Quản trị với đơn chờ trả | tests/api/thanh-toan-payos.api.spec.js:469 | Pass |
| TC-16 | api | Dashboard bỏ đơn chưa trả (`@reset`) | tests/api/thanh-toan-payos.api.spec.js:662 | Pass |
| TC-17 | api | test-support + sandbox 404 (describe `serial`) | tests/api/thanh-toan-payos.api.spec.js:683 | Pass |
| TC-18 | api | Nhiều webhook cùng lúc | tests/api/thanh-toan-payos.api.spec.js:525 | Pass |
| TC-19 | api | Webhook đua job hết hạn | tests/api/thanh-toan-payos.api.spec.js:543 | Pass |
| TC-20 | unit | Chữ ký payOS | backend/business/src/test/java/vn/aeoc/business/payment/payos/PayosSignatureTest.java:64 (PayosSignatureTest) | Pass |
| TC-21 | unit | `payosOrderCodeOf` | backend/business/src/test/java/vn/aeoc/business/shoporder/service/ShopOrderPaymentTest.java:52 (ShopOrderPaymentTest) | Pass |
| TC-22 | unit | `create` PAYOS | backend/business/src/test/java/vn/aeoc/business/shoporder/service/ShopOrderPaymentTest.java:52 (ShopOrderPaymentTest) | Pass |
| TC-23 | unit | `handleWebhook` | backend/business/src/test/java/vn/aeoc/business/shoporder/service/ShopOrderPaymentTest.java:52 (ShopOrderPaymentTest) | Pass |
| TC-24 | unit | `expireOverdue` | backend/business/src/test/java/vn/aeoc/business/shoporder/service/ShopOrderPaymentTest.java:52 (ShopOrderPaymentTest) | Pass |
| TC-25 | e2e | Trả thành công trên giao diện `@smoke` | tests/checkout/thanh-toan-payos.spec.js:108 | Pass |
| TC-26 | e2e | Huỷ ở sandbox, giỏ còn | tests/checkout/thanh-toan-payos.spec.js:158 | Pass |
| TC-27 | e2e | Chờ trả → trang tự cập nhật | tests/checkout/thanh-toan-payos.spec.js:194 | Pass |
| TC-28 | e2e | Hết hạn → trang tự cập nhật | tests/checkout/thanh-toan-payos.spec.js:220 | Pass |
| TC-29 | e2e | Cổng sập ở `/checkout` | tests/checkout/thanh-toan-payos.spec.js:242 | Pass |
| TC-30 | e2e | `/orders/$code` của đơn chờ trả | tests/checkout/thanh-toan-payos.spec.js:283 | Pass |
| TC-31 | e2e | Chi tiết đơn đã trả | tests/checkout/thanh-toan-payos.spec.js:312 | Pass |
| TC-32 | e2e | Quản trị thấy đơn chờ trả | tests/checkout/thanh-toan-payos.spec.js:333 | Pass |
| TC-33 | e2e | Trang sandbox: link không dùng được | tests/checkout/thanh-toan-payos.spec.js:373 | Pass |
| TC-34 | e2e | A11y `@a11y` | tests/a11y/kiem-thu-giao-dien.spec.js:300 | Pass |
| TC-35 | e2e | Visual `@visual` | tests/visual/kiem-thu-giao-dien.spec.js:254 | Pass |

### 2.4 don-cua-toi — Đơn của tôi — danh sách /orders, chi tiết /orders/$code, khách tự huỷ đơn chưa xử lý (hoàn kho)

| TC | Loại | Mô tả | Spec / lớp test | Kết quả |
|---|---|---|---|---|
| TC-01 | api | Danh sách đơn của tôi `@smoke` | tests/api/don-cua-toi.api.spec.js:68 | Pass |
| TC-02 | api | Rỗng + chưa đăng nhập | tests/api/don-cua-toi.api.spec.js:117 | Pass |
| TC-03 | api | Huỷ đơn, hoàn kho `@smoke` | tests/api/don-cua-toi.api.spec.js:134 | Pass |
| TC-04 | api | Luật huỷ | tests/api/don-cua-toi.api.spec.js:172 | Pass |
| TC-05 | api | Huỷ đồng thời | tests/api/don-cua-toi.api.spec.js:240 | Pass |
| TC-06 | api | Huỷ không đụng đơn khác + đặt lại được | tests/api/don-cua-toi.api.spec.js:267 | Pass |
| TC-07 | api | `test-support/order-status` | tests/api/don-cua-toi.api.spec.js:294 | Pass |
| TC-08 | api | Phân trang nhiều đơn | tests/api/don-cua-toi.api.spec.js:359 | Pass |
| TC-09 | e2e | Vào Orders từ menu, xem thẻ đơn `@smoke` | tests/account/don-cua-toi.spec.js:96 | Pass |
| TC-10 | e2e | Chi tiết + huỷ đơn `@smoke` | tests/account/don-cua-toi.spec.js:154 | Pass |
| TC-11 | e2e | Đơn không huỷ được + lỗi huỷ do đổi trạng thái | tests/account/don-cua-toi.spec.js:242 | Pass |
| TC-12 | e2e | Rỗng + bắt đăng nhập | tests/account/don-cua-toi.spec.js:287 | Pass |
| TC-13 | e2e | Không thấy đơn | tests/account/don-cua-toi.spec.js:307 | Pass |
| TC-14 | e2e | Load More | tests/account/don-cua-toi.spec.js:339 | Pass |
| TC-15 | e2e | Từ trang xác nhận sang chi tiết | tests/account/don-cua-toi.spec.js:366 | Fail |
| TC-16 | e2e | Mobile | tests/account/don-cua-toi.spec.js:412 | Pass |
| TC-17 | e2e | Luồng xuyên suốt: đặt → xem → huỷ → kho trả lại (`e2e-flows`, `@flow`) | tests/e2e-flows/kiem-thu-hoi-quy.spec.js:509 | Pass |
| TC-18 | e2e | a11y `/orders` + `/orders/$code` (bổ sung `kiem-thu-giao-dien`) | tests/a11y/kiem-thu-giao-dien.spec.js:353 | Pass |
| TC-19 | unit | `cancel` | backend/business/src/test/java/vn/aeoc/business/shoporder/service/ShopOrderServiceTest.java:52 (ShopOrderServiceTest) | Pass |
| TC-20 | unit | `myList` gắn dòng theo lô | backend/business/src/test/java/vn/aeoc/business/shoporder/service/ShopOrderServiceTest.java:52 (ShopOrderServiceTest) | Pass |

### 3.1 quan-ly-giay — Quản lý giày (quản trị) — danh sách /admin/products, thêm / sửa thông tin + size + tồn kho, ảnh (tải lên, sắp xếp, xoá), xuất bản / ẩn

| TC | Loại | Mô tả | Spec / lớp test | Kết quả |
|---|---|---|---|---|
| TC-01 | api | Danh sách mặc định `@smoke` | tests/api/quan-ly-giay.api.spec.js:64 | Pass |
| TC-02 | api | Lọc + phân trang (data-driven) | tests/api/quan-ly-giay.api.spec.js:118 | Pass |
| TC-03 | api | Xem chi tiết | tests/api/quan-ly-giay.api.spec.js:133 | Pass |
| TC-04 | api | Quyền | tests/api/quan-ly-giay.api.spec.js:161 | Pass |
| TC-05 | api | Thêm sản phẩm + field server quản `@smoke` | tests/api/quan-ly-giay.api.spec.js:227 | Pass |
| TC-06 | api | Chuẩn hoá chuỗi + giá giảm 0 | tests/api/quan-ly-giay.api.spec.js:279 | Pass |
| TC-07 | api | Lỗi nghiệp vụ của `update` (data-driven `product-admin-invalid.json`) | tests/api/quan-ly-giay.api.spec.js:303 | Pass |
| TC-08 | api | Sửa thông tin + đồng bộ size giữ id | tests/api/quan-ly-giay.api.spec.js:331 | Pass |
| TC-09 | api | Xuất bản / ẩn và ảnh hưởng ra cửa hàng | tests/api/quan-ly-giay.api.spec.js:387 | Pass |
| TC-10 | api | Thiếu size khi xuất bản + chặn xoá hết khi đang bán | tests/api/quan-ly-giay.api.spec.js:462 | Pass |
| TC-11 | api | Tải ảnh thành công + giới hạn 5 | tests/api/quan-ly-giay.api.spec.js:499 | Pass |
| TC-12 | api | Lỗi tải ảnh (data-driven) | tests/api/quan-ly-giay.api.spec.js:538 | Pass |
| TC-13 | api | Sắp xếp + xoá ảnh | tests/api/quan-ly-giay.api.spec.js:598 | Pass |
| TC-14 | api | Sửa tồn kho sản phẩm seed → cửa hàng + giỏ | tests/api/quan-ly-giay.api.spec.js:630 | Pass |
| TC-15 | api | Sửa giá không đổi đơn đã đặt | tests/api/quan-ly-giay.api.spec.js:672 | Pass |
| TC-16 | e2e | Danh sách, tìm, lọc trên URL `@smoke` | tests/admin/quan-ly-giay.spec.js:30 | Pass |
| TC-17 | e2e | Quyền trên giao diện | tests/admin/quan-ly-giay.spec.js:128 | Pass |
| TC-18 | e2e | Xem form sản phẩm có sẵn | tests/admin/quan-ly-giay.spec.js:88 | Pass |
| TC-19 | e2e | Thêm → tải ảnh → xuất bản → xem ở cửa hàng → ẩn `@smoke` | tests/admin/quan-ly-giay.spec.js:166 | Pass |
| TC-20 | e2e | Validate form (client + server) | tests/admin/quan-ly-giay.spec.js:236 | Pass |
| TC-21 | e2e | Sửa tồn kho sản phẩm có sẵn | tests/admin/quan-ly-giay.spec.js:312 | Pass |
| TC-22 | e2e | Quản lý ảnh | tests/admin/quan-ly-giay.spec.js:343 | Pass |
| TC-23 | e2e | Rời trang khi chưa lưu + lỗi xuất bản | tests/admin/quan-ly-giay.spec.js:407 | Pass |
| TC-24 | e2e | a11y trang quản trị (bổ sung `kiem-thu-giao-dien`) | tests/a11y/kiem-thu-giao-dien.spec.js:506 | Pass |
| TC-25 | unit | `upsert` thêm: field server ghi đè + thứ tự kiểm | backend/business/src/test/java/vn/aeoc/business/product/service/ProductAdminServiceTest.java:43 (ProductAdminServiceTest) | Pass |
| TC-26 | unit | `syncSizes` | backend/business/src/test/java/vn/aeoc/business/product/service/ProductAdminServiceTest.java:43 (ProductAdminServiceTest) | Pass |
| TC-27 | unit | `changeStatus` | backend/business/src/test/java/vn/aeoc/business/product/service/ProductAdminServiceTest.java:43 (ProductAdminServiceTest) | Pass |
| TC-28 | unit | `uploadImage` / `updateImages` | backend/business/src/test/java/vn/aeoc/business/product/service/ProductAdminServiceTest.java:43 (ProductAdminServiceTest) | Pass |

### 3.2 quan-ly-don-hang — Quản lý đơn hàng (quản trị) — /admin/orders (lọc theo trạng thái, tìm), chi tiết đơn, xác nhận → giao → đã giao, cửa hàng huỷ đơn (hoàn kho)

| TC | Loại | Mô tả | Spec / lớp test | Kết quả |
|---|---|---|---|---|
| TC-01 | api | Danh sách + tìm + phân trang `@smoke` | tests/api/quan-ly-don-hang.api.spec.js:170 | Pass |
| TC-02 | api | Lọc theo trạng thái + đếm | tests/api/quan-ly-don-hang.api.spec.js:238 | Pass |
| TC-03 | api | Chi tiết đơn bất kỳ | tests/api/quan-ly-don-hang.api.spec.js:307 | Pass |
| TC-04 | api | Quyền (pha thường) | tests/api/quan-ly-don-hang.api.spec.js:118 | Pass |
| TC-05 | api | Vòng đời đầy đủ, không đổi kho `@smoke` | tests/api/quan-ly-don-hang.api.spec.js:333 | Pass |
| TC-06 | api | Cửa hàng huỷ → hoàn kho; khách huỷ ghi CUSTOMER `@smoke` | tests/api/quan-ly-don-hang.api.spec.js:408 | Pass |
| TC-07 | api | Bảng quyết định chuyển trạng thái (25 ca, data-driven) | tests/api/quan-ly-don-hang.api.spec.js:470 | Pass |
| TC-08 | api | Dữ liệu sai | tests/api/quan-ly-don-hang.api.spec.js:496 | Pass |
| TC-09 | api | Đồng thời: cửa hàng ↔ khách, hai nhân viên | tests/api/quan-ly-don-hang.api.spec.js:553 | Pass |
| TC-10 | api | Chức vụ chỉ có VIEW (`@reset`, §11 câu 3) | tests/api/quan-ly-don-hang.api.spec.js:629 | Pass |
| TC-11 | e2e | Sidebar, tab, tìm, bảng `@smoke` | tests/admin/quan-ly-don-hang.spec.js:178 | Pass |
| TC-12 | e2e | Chi tiết + duyệt → giao → đã giao `@smoke` | tests/admin/quan-ly-don-hang.spec.js:268 | Pass |
| TC-13 | e2e | Cửa hàng huỷ đơn, hoàn kho, khách thấy "Cancelled by Nike" | tests/admin/quan-ly-don-hang.spec.js:393 | Pass |
| TC-14 | e2e | Đơn vừa đổi ở nơi khác | tests/admin/quan-ly-don-hang.spec.js:460 | Pass |
| TC-15 | e2e | Thao tác nhanh từ menu dòng | tests/admin/quan-ly-don-hang.spec.js:483 | Pass |
| TC-16 | e2e | Quyền + không thấy + rỗng (pha thường) | tests/admin/quan-ly-don-hang.spec.js:122<br>tests/admin/quan-ly-don-hang.spec.js:151 | Pass |
| TC-17 | e2e | Số chờ xác nhận ở sidebar cập nhật | tests/admin/quan-ly-don-hang.spec.js:547 | Pass |
| TC-18 | e2e | Luồng xuyên suốt: đặt → quản trị duyệt → giao → khách thấy Delivered (`e2e-flows`, `@flow`) | tests/e2e-flows/kiem-thu-hoi-quy.spec.js:589 | Pass |
| TC-19 | e2e | a11y `/admin/orders` + `/admin/orders/$code` (bổ sung `kiem-thu-giao-dien`) | tests/a11y/kiem-thu-giao-dien.spec.js:390 | Pass |
| TC-20 | unit | `changeStatus` theo bảng quyết định | backend/business/src/test/java/vn/aeoc/business/shoporder/service/ShopOrderServiceTest.java:417 (ShopOrderServiceTest)<br>backend/business/src/test/java/vn/aeoc/business/shoporder/service/ShopOrderServiceTest.java:52 (ShopOrderServiceTest) | Pass |
| TC-21 | unit | Thua khi đổi đồng thời | backend/business/src/test/java/vn/aeoc/business/shoporder/service/ShopOrderServiceTest.java:417 (ShopOrderServiceTest)<br>backend/business/src/test/java/vn/aeoc/business/shoporder/service/ShopOrderServiceTest.java:52 (ShopOrderServiceTest) | Pass |
| TC-22 | unit | `statusCount` + `adminList` | backend/business/src/test/java/vn/aeoc/business/shoporder/service/ShopOrderServiceTest.java:417 (ShopOrderServiceTest)<br>backend/business/src/test/java/vn/aeoc/business/shoporder/service/ShopOrderServiceTest.java:52 (ShopOrderServiceTest) | Pass |

### 3.3 dashboard-giay — Dashboard giày — /admin hiện doanh thu, số đơn, sản phẩm bán chạy, tồn kho thấp (7 / 30 ngày)

| TC | Loại | Mô tả | Spec / lớp test | Kết quả |
|---|---|---|---|---|
| TC-01 | api | Hình dạng + bất biến của response `@smoke` | tests/api/dashboard-giay.api.spec.js:134 | Pass |
| TC-02 | api | Quyền `summary` | tests/api/dashboard-giay.api.spec.js:148 | Pass |
| TC-03 | api | `days` sai, sai method | tests/api/dashboard-giay.api.spec.js:169 | Pass |
| TC-04 | api | `test-support/order-time`: quyền + lỗi; dòng resource | tests/api/dashboard-giay.api.spec.js:192 | Pass |
| TC-05 | api | Cửa hàng chưa có đơn (`@reset`) | tests/api/dashboard-giay.api.spec.js:259 | Pass |
| TC-06 | api | Chỉ đơn đã giao mới là doanh thu (`@reset`) `@smoke` | tests/api/dashboard-giay.api.spec.js:285 | Pass |
| TC-07 | api | Biên ngày của kỳ 7 / 30 (`@reset`) | tests/api/dashboard-giay.api.spec.js:331 | Pass |
| TC-08 | api | Xếp hạng sản phẩm bán chạy (`@reset`) | tests/api/dashboard-giay.api.spec.js:418 | Pass |
| TC-09 | api | Ngưỡng tồn kho thấp 0 / 1 / 3 / 4, sản phẩm ẩn (`@reset`) | tests/api/dashboard-giay.api.spec.js:478 | Pass |
| TC-10 | api | Chức vụ được cấp VIEW (`@reset`) | tests/api/dashboard-giay.api.spec.js:511 | Pass |
| TC-11 | e2e | Nội dung dashboard (`@mock`) `@smoke` | tests/admin/dashboard-giay.spec.js:130 | Pass |
| TC-12 | e2e | Đổi kỳ, URL, F5, Back, `days` sai (`@mock`) | tests/admin/dashboard-giay.spec.js:229 | Pass |
| TC-13 | e2e | Kỳ chưa có doanh thu, đủ hàng (`@mock`) | tests/admin/dashboard-giay.spec.js:283 | Pass |
| TC-14 | e2e | API lỗi rồi thử lại; trạng thái tải (`@mock`) | tests/admin/dashboard-giay.spec.js:305 | Pass |
| TC-15a | e2e | Không có quyền | tests/admin/dashboard-giay.spec.js:341 | Pass |
| TC-15b | e2e | Chỉ có quyền `DASHBOARD` (`@mock`) | tests/admin/dashboard-giay.spec.js:363 | Pass |
| TC-16 | e2e | Số thật: giao diện = API, link, cập nhật khi quay lại (`@stock`) `@smoke` | tests/admin/dashboard-giay.spec.js:393 | Pass |
| TC-17 | e2e | Luồng xuyên suốt: nối vào luồng TC-18 của `e2e-flows` | tests/e2e-flows/kiem-thu-hoi-quy.spec.js:589 | Pass |
| TC-18 | e2e | a11y dashboard (TC-42 ở `a11y/kiem-thu-giao-dien`), `chromium` + `mobile-chrome` | tests/a11y/kiem-thu-giao-dien.spec.js:483 | Pass |
| TC-19 | e2e | Ảnh chuẩn dashboard (sửa TC-13 ở `visual/kiem-thu-giao-dien`), `chromium` + `mobile-chrome` | tests/visual/kiem-thu-giao-dien.spec.js:291 | Pass |
| TC-20 | unit | `summary` lấp ngày trống và cộng tổng | backend/business/src/test/java/vn/aeoc/business/dashboard/service/DashboardServiceTest.java:28 (DashboardServiceTest) | Pass |
| TC-21 | unit | `days` không hợp lệ | backend/business/src/test/java/vn/aeoc/business/dashboard/service/DashboardServiceTest.java:28 (DashboardServiceTest) | Pass |
| TC-22 | unit | "Hôm nay" theo giờ Việt Nam | backend/business/src/test/java/vn/aeoc/business/dashboard/service/DashboardServiceTest.java:28 (DashboardServiceTest) | Pass |
| TC-23 | unit | `setTimes` của `test-support` | backend/business/src/test/java/vn/aeoc/business/shoporder/service/ShopOrderServiceTest.java:52 (ShopOrderServiceTest)<br>backend/business/src/test/java/vn/aeoc/business/shoporder/service/ShopOrderServiceTest.java:584 (ShopOrderServiceTest) | Pass |

### 3.4 quan-ly-nguoi-dung — Quản lý người dùng — danh sách tài khoản, tạo tài khoản nhân viên, gán chức vụ (phân quyền), khoá / mở khoá có hiệu lực ngay

| TC | Loại | Mô tả | Spec / lớp test | Kết quả |
|---|---|---|---|---|
| TC-01 | api | Danh sách + tìm `@smoke` | tests/api/quan-ly-nguoi-dung.api.spec.js:55 | Pass |
| TC-02 | api | Lọc chức vụ / trạng thái / phân trang | tests/api/quan-ly-nguoi-dung.api.spec.js:98 | Pass |
| TC-03 | api | `role-options` | tests/api/quan-ly-nguoi-dung.api.spec.js:145 | Pass |
| TC-04 | api | Tạo tài khoản nhân viên `@smoke` | tests/api/quan-ly-nguoi-dung.api.spec.js:167 | Pass |
| TC-05 | api | Validate tạo (data-driven, `data/user-invalid.json`) | tests/api/quan-ly-nguoi-dung.api.spec.js:220 | Pass |
| TC-06 | api | Đổi chức vụ có hiệu lực ngay | tests/api/quan-ly-nguoi-dung.api.spec.js:241 | Pass |
| TC-07 | api | 404 + sửa SĐT trùng | tests/api/quan-ly-nguoi-dung.api.spec.js:283 | Pass |
| TC-08 | api | Khoá / mở khoá chặn ngay | tests/api/quan-ly-nguoi-dung.api.spec.js:316 | Pass |
| TC-09 | api | Tự bảo vệ | tests/api/quan-ly-nguoi-dung.api.spec.js:372 | Pass |
| TC-10 | api | Luật operator | tests/api/quan-ly-nguoi-dung.api.spec.js:406 | Pass |
| TC-11 | api | Quyền + chưa đăng nhập | tests/api/quan-ly-nguoi-dung.api.spec.js:473 | Pass |
| TC-12 | api | Resource `USER` + hồi quy `/user/*` có sẵn | tests/api/quan-ly-nguoi-dung.api.spec.js:502 | Pass |
| TC-13 | unit | `create` chuẩn hoá + băm | backend/authenticate/src/test/java/vn/aeoc/authenticate/service/auth/UserAdminServiceTest.java:31 (UserAdminServiceTest) | Pass |
| TC-14 | unit | `setStatus` | backend/authenticate/src/test/java/vn/aeoc/authenticate/service/auth/UserAdminServiceTest.java:31 (UserAdminServiceTest) | Pass |
| TC-15 | unit | Luật operator (bảng quyết định) | backend/authenticate/src/test/java/vn/aeoc/authenticate/service/auth/UserAdminServiceTest.java:31 (UserAdminServiceTest) | Pass |
| TC-16 | unit | Filter chặn tài khoản khoá | backend/authenticate/src/test/java/vn/aeoc/authenticate/config/security/filter/JwtAuthenticationFilterTest.java:26 (JwtAuthenticationFilterTest) | Pass |
| TC-17 | e2e | Trang danh sách + bộ lọc trên URL `@smoke` | tests/admin/quan-ly-nguoi-dung.spec.js:57 | Pass |
| TC-18 | e2e | Tạo tài khoản bằng dialog | tests/admin/quan-ly-nguoi-dung.spec.js:110 | Pass |
| TC-19 | e2e | Sửa tài khoản | tests/admin/quan-ly-nguoi-dung.spec.js:159 | Pass |
| TC-20 | e2e | Khoá → người dùng bị đăng xuất → mở khoá | tests/admin/quan-ly-nguoi-dung.spec.js:188 | Fail |
| TC-21 | e2e | Hàng của chính mình | tests/admin/quan-ly-nguoi-dung.spec.js:241 | Pass |
| TC-22 | e2e | Quyền trên giao diện | tests/admin/quan-ly-nguoi-dung.spec.js:263<br>tests/admin/quan-ly-nguoi-dung.spec.js:277 | Pass |
| TC-23 | e2e | Người quản lý không phải operator | tests/admin/quan-ly-nguoi-dung.spec.js:307 | Pass |
| TC-24 | e2e | A11y `@a11y` | tests/a11y/kiem-thu-giao-dien.spec.js:533 | Pass |

### 4.1 kiem-thu-hoi-quy — Kiểm thử hồi quy — luồng xuyên suốt e2e-flows, data-driven bộ lọc trên giao diện, network mocking nâng cao, rà tag smoke / regression, chạy đủ 4 trình duyệt

| TC | Loại | Mô tả | Spec / lớp test | Kết quả |
|---|---|---|---|---|
| TC-01 | e2e | F1 khách vãng lai: tìm → lọc → xem → thêm giỏ → đăng nhập → đặt COD `@smoke` | tests/e2e-flows/kiem-thu-hoi-quy.spec.js:112 | Pass |
| TC-02 | e2e | F2 khách đã đăng nhập: menu → danh mục → sắp xếp → 2 đôi, miễn phí giao hàng | tests/e2e-flows/kiem-thu-hoi-quy.spec.js:228 | Pass |
| TC-03 | e2e | F3 khách mới tạo tài khoản lúc thanh toán | tests/e2e-flows/kiem-thu-hoi-quy.spec.js:314 | Pass |
| TC-04 | e2e | F4 mất mạng khi đặt hàng rồi có mạng lại | tests/e2e-flows/kiem-thu-hoi-quy.spec.js:378 | Pass |
| TC-05a | e2e | F5a hết phiên: `create` 401 một lần → refresh → gửi lại | tests/e2e-flows/kiem-thu-hoi-quy.spec.js:442 | Pass |
| TC-05b | e2e | F5b hết phiên: refresh cũng 401 | tests/e2e-flows/kiem-thu-hoi-quy.spec.js:465 | Pass |
| TC-06 | e2e | Lọc một nhóm bằng sidebar: 12 ca `single` a → l (phân vùng tương đương giới tính / trẻ em / khoảng giá, biên giá 1.000.000 ₫ (id 6) và 2.000.000 ₫ giá giảm (id 19) rơi vào "1m-2m", 5.000.000 ₫ (id 17) rơi vào "5m-plus"; sale; nhãn) | tests/product-list/kiem-thu-hoi-quy.spec.js:102 | Pass |
| TC-07 | e2e | Tìm từ khoá qua header: ca `single` n, o, p | tests/product-list/kiem-thu-hoi-quy.spec.js:108 | Pass |
| TC-08 | e2e | Danh mục + kết hợp: ca `single` m và `combined` a → d | tests/product-list/kiem-thu-hoi-quy.spec.js:114 | Pass |
| TC-09 | e2e | Lọc size (biên tồn kho): ca `size` a → d | tests/product-list/kiem-thu-hoi-quy.spec.js:120 | Pass |
| TC-10 | e2e | Mobile: lọc qua ngăn kéo "Filter" — 4 ca: single a, single i, combined a, size d | tests/product-list/kiem-thu-hoi-quy.spec.js:137 | Pass |
| TC-11 | e2e | Helper `failOnce`: lỗi lần đầu, thử lại thành công | tests/network/kiem-thu-hoi-quy.spec.js:54 | Pass |
| TC-12 | e2e | Mất ảnh sản phẩm (MinIO lỗi): abort mọi request ảnh `*.webp` của sản phẩm | tests/network/kiem-thu-hoi-quy.spec.js:75 | Pass |
| TC-13 | e2e | Chậm toàn tuyến: mọi `/api/**` trễ 800 ms, đi trọn luồng mua (`@stock`) | tests/network/kiem-thu-hoi-quy.spec.js:223 | Pass |
| TC-14 | e2e | Mạng chậm thật (CDP throttle "Slow 3G") trên trang chủ + `/w` | tests/network/kiem-thu-hoi-quy.spec.js:123 | Pass |
| TC-15 | e2e | Phát lại HAR: trang `/w` chạy không cần backend | tests/network/kiem-thu-hoi-quy.spec.js:171 | Pass |
| TC-16 | khung | `pnpm check:tags` |  | Chưa chạy |
| TC-17 | khung | Smoke đủ 5 project |  | Chưa chạy |
| TC-18 | khung | Toàn bộ bộ test, hai lần liên tiếp |  | Chưa chạy |
| TC-19 | khung | Độ ổn định luồng |  | Chưa chạy |

### 4.2 kiem-thu-giao-dien — Kiểm thử giao diện — visual regression (toHaveScreenshot) và khả năng truy cập (axe, WCAG 2.1 AA), sửa lỗi a11y, gắn vào CI

| TC | Loại | Mô tả | Spec / lớp test | Kết quả |
|---|---|---|---|---|
| TC-01 → TC-14 | visual | Ảnh trang / trạng thái theo §6.1 | tests/visual/kiem-thu-giao-dien.spec.js:102<br>tests/visual/kiem-thu-giao-dien.spec.js:111<br>tests/visual/kiem-thu-giao-dien.spec.js:122<br>tests/visual/kiem-thu-giao-dien.spec.js:133<br>tests/visual/kiem-thu-giao-dien.spec.js:148<br>tests/visual/kiem-thu-giao-dien.spec.js:154<br>tests/visual/kiem-thu-giao-dien.spec.js:169<br>tests/visual/kiem-thu-giao-dien.spec.js:182<br>tests/visual/kiem-thu-giao-dien.spec.js:216<br>tests/visual/kiem-thu-giao-dien.spec.js:233<br>tests/visual/kiem-thu-giao-dien.spec.js:281<br>tests/visual/kiem-thu-giao-dien.spec.js:291<br>tests/visual/kiem-thu-giao-dien.spec.js:312<br>tests/visual/kiem-thu-giao-dien.spec.js:96 | Pass |
| TC-15 | visual | Test bắt được thay đổi giao diện | tests/visual/kiem-thu-giao-dien.spec.js:188 | Pass |
| TC-20 → TC-30 | a11y | Quét WCAG 2.1 AA theo §6.2 | tests/a11y/kiem-thu-giao-dien.spec.js:135<br>tests/a11y/kiem-thu-giao-dien.spec.js:152<br>tests/a11y/kiem-thu-giao-dien.spec.js:168<br>tests/a11y/kiem-thu-giao-dien.spec.js:186<br>tests/a11y/kiem-thu-giao-dien.spec.js:259<br>tests/a11y/kiem-thu-giao-dien.spec.js:277<br>tests/a11y/kiem-thu-giao-dien.spec.js:434<br>tests/a11y/kiem-thu-giao-dien.spec.js:450<br>tests/a11y/kiem-thu-giao-dien.spec.js:79<br>tests/a11y/kiem-thu-giao-dien.spec.js:86<br>tests/a11y/kiem-thu-giao-dien.spec.js:99 | Pass |
| TC-31 | a11y | axe bắt được nút không có tên | tests/a11y/kiem-thu-giao-dien.spec.js:199 | Pass |
| TC-16 | khung | Không có server thì bỏ qua visual |  | Chưa chạy |
| TC-17 | khung | Ảnh ổn định qua nhiều lần chạy |  | Chưa chạy |
| TC-18 | khung | Cập nhật ảnh chuẩn chỉ đụng `.png` |  | Chưa chạy |
| TC-19 | khung | `visual:server` bật / tắt / lỗi |  | Chưa chạy |
| TC-32 | khung | `report:a11y` đúng §6.3, có "trước" và "sau" |  | Chưa chạy |
| TC-33 | khung | `check:tags`, summary, Allure nhận tag mới |  | Chưa chạy |
| TC-34 | khung | Bản build cho ảnh giống bản dev |  | Chưa chạy |
| TC-35 | khung | Toàn bộ bộ test vẫn xanh |  | Chưa chạy |
| TC-40 | fe | Gallery focus được bằng bàn phím |  | Chưa chạy |
| TC-41 | fe | Không lỡ đụng E2E cũ |  | Chưa chạy |
| TC-42 | fe | build + lint |  | Chưa chạy |
| TC-36 | ci | Smoke xanh có visual + a11y |  | Chưa chạy |
| TC-37 | ci | Đỏ có chủ đích → có ảnh diff |  | Chưa chạy |
| TC-38 | ci | Regression có visual + a11y ở 2 shard |  | Chưa chạy |

### 4.3 ci-bao-cao — CI và báo cáo kiểm thử — GitHub Actions smoke mỗi push + regression đêm theo ma trận trình duyệt, báo cáo gộp, Allure có lịch sử, bảng số liệu tự động

| TC | Loại | Mô tả | Spec / lớp test | Kết quả |
|---|---|---|---|---|
| TC-01 | khung | `pnpm test*` dọn kết quả cũ, blob theo pha |  | Chưa chạy |
| TC-02 | khung | `report:all` gộp hai pha |  | Chưa chạy |
| TC-03 | khung | `report:summary` đúng định dạng §6.1 |  | Chưa chạy |
| TC-04 | khung | Allure đúng số + có Trend |  | Chưa chạy |
| TC-05 | khung | Environment + executor |  | Chưa chạy |
| TC-06 | khung | Nhãn Behaviors tự động |  | Chưa chạy |
| TC-07 | khung | Nhóm lỗi + bảng có test đỏ / chập chờn |  | Chưa chạy |
| TC-08 | khung | Smoke với frontend bản build (`preview`) |  | Chưa chạy |
| TC-09 | khung | Toàn bộ local, ba nguồn số khớp nhau |  | Chưa chạy |
| TC-10 | khung | Tĩnh: workflow, lint, tag; script chờ backend |  | Chưa chạy |
| TC-11 | ci | Smoke xanh khi push |  | Chưa chạy |
| TC-12 | ci | Bỏ qua commit chỉ sửa tài liệu |  | Chưa chạy |
| TC-13 | ci | Regression ma trận + gộp báo cáo |  | Chưa chạy |
| TC-14 | ci | Allure có lịch sử trên CI |  | Chưa chạy |
| TC-15 | ci | Đường đỏ có đủ dấu vết |  | Chưa chạy |

### 4.4 tai-lieu-kiem-thu — Tài liệu kiểm thử — test plan (IEEE 829), bộ test case test-cases.xlsx sinh tự động, ma trận truy vết, báo cáo lỗi, báo cáo kết quả

| TC | Loại | Mô tả | Spec / lớp test | Kết quả |
|---|---|---|---|---|
| TC-01 | khung | Đọc bảng §9 của plan | tests/api/tai-lieu-kiem-thu.api.spec.js:183 | Pass |
| TC-02 | khung | Ghép Playwright cùng tên + data-driven | tests/api/tai-lieu-kiem-thu.api.spec.js:216 | Pass |
| TC-03 | khung | Annotation khác file + test mồ côi | tests/api/tai-lieu-kiem-thu.api.spec.js:243 | Pass |
| TC-04 | khung | JUnit + `--check` | tests/api/tai-lieu-kiem-thu.api.spec.js:269 | Pass |
| TC-05 | khung | Tính kết quả hồi quy | tests/api/tai-lieu-kiem-thu.api.spec.js:311 | Chưa chạy |
| TC-06 | khung | Cấu trúc xlsx | tests/api/tai-lieu-kiem-thu.api.spec.js:330 | Chưa chạy |
| TC-07 | khung | Chạy lại cho cùng kết quả | tests/api/tai-lieu-kiem-thu.api.spec.js:355 | Chưa chạy |
| TC-08 | khung | Ca thủ công + yêu cầu | tests/api/tai-lieu-kiem-thu.api.spec.js:371 | Chưa chạy |
| TC-09 | khung | Trên repo thật sau khi gắn nhãn |  | Chưa chạy |
| TC-10 | chạy | Hồi quy toàn bộ |  | Chưa chạy |
| TC-11 | tai-lieu | Test plan đủ và khớp số |  | Chưa chạy |
| TC-12 | tai-lieu | Báo cáo lỗi đầy đủ |  | Chưa chạy |
| TC-13 | tai-lieu | Ba nguồn số khớp nhau |  | Chưa chạy |
| TC-14 | khung | Không làm lệch bộ test |  | Chưa chạy |

### — du-lieu-demo — Dữ liệu demo giống thật (khách hàng, đơn hàng, yêu thích) tự nạp trên mọi máy chạy local

| TC | Loại | Mô tả | Spec / lớp test | Kết quả |
|---|---|---|---|---|
| TC-01 | api | Nạp demo trả tóm tắt đúng và tất định | tests/api/du-lieu-demo.api.spec.js:107 | Chưa chạy |
| TC-02 | api | Khách demo giống thật, không tạo trùng khi nạp lại | tests/api/du-lieu-demo.api.spec.js:128 | Chưa chạy |
| TC-03 | api | Đơn demo nhất quán tiền và mốc thời gian | tests/api/du-lieu-demo.api.spec.js:153 | Chưa chạy |
| TC-04 | api | Dashboard có số sau khi nạp | tests/api/du-lieu-demo.api.spec.js:204 | Chưa chạy |
| TC-05 | api | Khách demo đăng nhập và thấy đơn / yêu thích của mình | tests/api/du-lieu-demo.api.spec.js:222 | Chưa chạy |
| TC-06 | api | Tồn kho và tài khoản seed không bị đụng | tests/api/du-lieu-demo.api.spec.js:261 | Chưa chạy |
| TC-07 | api | `reset` vẫn xoá đơn demo, giữ khách; quyền | tests/api/du-lieu-demo.api.spec.js:279 | Chưa chạy |
| TC-08 | unit | Generator tất định | backend/business/src/test/java/vn/aeoc/business/demo/DemoDataGeneratorTest.java:24 (DemoDataGeneratorTest) | Pass |
| TC-09 | unit | Quy tắc đơn | backend/business/src/test/java/vn/aeoc/business/demo/DemoDataGeneratorTest.java:24 (DemoDataGeneratorTest) | Pass |
| TC-10 | unit | Quy tắc khách và yêu thích | backend/business/src/test/java/vn/aeoc/business/demo/DemoDataGeneratorTest.java:24 (DemoDataGeneratorTest) | Pass |
| TC-11 | unit | Runner | backend/business/src/test/java/vn/aeoc/business/demo/DemoDataRunnerTest.java:18 (DemoDataRunnerTest) | Pass |
| TC-12 | chạy | Máy mới tự có dữ liệu |  | Chưa chạy |
| TC-13 | chạy | `pnpm demo:data` + xem giao diện, chụp ảnh tài liệu |  | Chưa chạy |
| TC-14 | chạy | Hồi quy |  | Chưa chạy |

### — on-dinh-test-chap-chon — Ổn định 3 test chập chờn còn mở (#15,

| TC | Loại | Mô tả | Spec / lớp test | Kết quả |
|---|---|---|---|---|
| TC-01 | chạy | BUG-19: `don-cua-toi` TC-15 trên Firefox / WebKit |  | Chưa chạy |
| TC-02 | chạy | BUG-20: a11y TC-18 mobile-chrome pha `@stock` |  | Chưa chạy |
| TC-03 | chạy | BUG-07: `sua-deadlock-dang-ky` TC-04 dưới tải |  | Chưa chạy |
| TC-04 | unit | Demo luôn có đơn chờ xác nhận | backend/business/src/test/java/vn/aeoc/business/demo/DemoDataGeneratorTest.java:26 (DemoDataGeneratorTest) | Pass |
| TC-05 | chạy | Spec `du-lieu-demo` không đổi kết quả |  | Chưa chạy |
| TC-06 | chạy | Ảnh chuẩn giỏ hàng |  | Chưa chạy |
| TC-08 | chạy | BUG-21: trang sandbox payOS với frontend bản build |  | Chưa chạy |
| TC-07 | chạy | Hồi quy |  | Chưa chạy |

### — sua-deadlock-dang-ky — Sửa deadlock khi đăng ký đồng thời — bỏ bước dọn token hết hạn khỏi transaction đăng ký

| TC | Loại | Mô tả | Spec / lớp test | Kết quả |
|---|---|---|---|---|
| TC-01 | api | Đăng ký nhiều tài khoản khác nhau đồng thời `@smoke` | tests/api/sua-deadlock-dang-ky.api.spec.js:79 | Pass |
| TC-02 | api | Token cấp lúc đăng ký đồng thời dùng được | tests/api/sua-deadlock-dang-ky.api.spec.js:100 | Pass |
| TC-03 | api | Đăng ký trùng email đồng thời | tests/api/sua-deadlock-dang-ky.api.spec.js:132 | Pass |
| TC-04 | api | Đăng nhập đồng thời cùng một tài khoản (đường `issue` có dọn token hết hạn không bị hỏng) | tests/api/sua-deadlock-dang-ky.api.spec.js:165 | Pass |
| TC-05 | unit | `RefreshTokenService.issue` vẫn dọn token hết hạn | backend/authenticate/src/test/java/vn/aeoc/authenticate/service/auth/RefreshTokenServiceTest.java:25 (RefreshTokenServiceTest) | Pass |
| TC-06 | unit | `RefreshTokenService.issueForNewUser` không dọn | backend/authenticate/src/test/java/vn/aeoc/authenticate/service/auth/RefreshTokenServiceTest.java:25 (RefreshTokenServiceTest) | Pass |
| TC-07 | unit | `UserService.register` dùng `issueForNewUser` | backend/authenticate/src/test/java/vn/aeoc/authenticate/service/auth/UserServiceRegisterTest.java:24 (UserServiceRegisterTest) | Pass |
| TC-08 | api | Hồi quy: bỏ retry mà lát cũ vẫn xanh |  | Chưa chạy |

### — sua-loi-csdl-tim-kiem — Sửa lỗi CSDL bị che thành 400 không log (#23, BUG-04) và tìm kiếm không escape % _ (#24, BUG-17)

| TC | Loại | Mô tả | Spec / lớp test | Kết quả |
|---|---|---|---|---|
| TC-01 | api | Deadlock trả 503, không còn 400 | tests/api/sua-loi-csdl-tim-kiem.api.spec.js:55 | Chưa chạy |
| TC-02 | api | Lock wait timeout trả 503 | tests/api/sua-loi-csdl-tim-kiem.api.spec.js:66 | Chưa chạy |
| TC-03 | api | Vi phạm ràng buộc giữ nguyên 400 | tests/api/sua-loi-csdl-tim-kiem.api.spec.js:81 | Chưa chạy |
| TC-04 | api | Lỗi CSDL khác trả 500, không lộ SQL | tests/api/sua-loi-csdl-tim-kiem.api.spec.js:95 | Chưa chạy |
| TC-05 | api | Đầu vào sai và phân quyền của `db-error` | tests/api/sua-loi-csdl-tim-kiem.api.spec.js:106 | Chưa chạy |
| TC-06 | api | Tìm người dùng: `%` `_` theo nghĩa đen | tests/api/sua-loi-csdl-tim-kiem.api.spec.js:174 | Chưa chạy |
| TC-07 | api | Tìm chức vụ: `%` `_` theo nghĩa đen | tests/api/sua-loi-csdl-tim-kiem.api.spec.js:207 | Chưa chạy |
| TC-08 | api | Tìm module / resource với `_` | tests/api/sua-loi-csdl-tim-kiem.api.spec.js:224 | Chưa chạy |
| TC-09 | api | Tìm đơn quản trị với `_` | tests/api/sua-loi-csdl-tim-kiem.api.spec.js:264 | Chưa chạy |
| TC-10 | api | Hồi quy: từ khoá thường vẫn tìm đúng | tests/api/sua-loi-csdl-tim-kiem.api.spec.js:248 | Chưa chạy |
| TC-11 | api | Đăng ký trùng email đồng thời không còn 400 "Invalid data" (#13) | tests/api/sua-loi-csdl-tim-kiem.api.spec.js:131 | Chưa chạy |
| TC-12 | unit | Phân loại `DataAccessException` | backend/base/src/test/java/vn/aeoc/base/exception/GlobalExceptionHandlerTest.java:22 (GlobalExceptionHandlerTest) | Pass |
| TC-13 | unit | Ghi log đúng mức | backend/base/src/test/java/vn/aeoc/base/exception/GlobalExceptionHandlerTest.java:22 (GlobalExceptionHandlerTest) | Pass |
| TC-14 | unit | `SearchConditions.containsAny` escape ký tự đại diện | backend/base/src/test/java/vn/aeoc/base/util/SearchConditionsTest.java:13 (SearchConditionsTest) | Pass |
| TC-15 | chạy | Hồi quy |  | Chưa chạy |

### — sua-loi-dang-ky-trung-email — Sửa deadlock khi đăng ký trùng email đồng thời (#13, BUG-05) — thử lại khi InnoDB chọn làm nạn nhân

| TC | Loại | Mô tả | Spec / lớp test | Kết quả |
|---|---|---|---|---|
| TC-01 | api | Bên giữ khoá rollback, 8 request cùng email: không còn deadlock lộ ra (#13) | tests/api/sua-loi-dang-ky-trung-email.api.spec.js:52 | Chưa chạy |
| TC-02 | api | Một request chờ bên giữ khoá rồi đăng ký được | tests/api/sua-loi-dang-ky-trung-email.api.spec.js:91 | Chưa chạy |
| TC-03 | api | `hold-email` không để lại dữ liệu | tests/api/sua-loi-dang-ky-trung-email.api.spec.js:116 | Chưa chạy |
| TC-04 | api | Đầu vào sai và phân quyền của `hold-email` | tests/api/sua-loi-dang-ky-trung-email.api.spec.js:133 | Chưa chạy |
| TC-05 | unit | Deadlock một lần → chạy lại và thành công | backend/business/src/test/java/vn/aeoc/business/account/service/AccountServiceRegisterRetryTest.java:26 (AccountServiceRegisterRetryTest) | Pass |
| TC-06 | unit | Deadlock 3 lần liên tiếp → ném lỗi cuối | backend/business/src/test/java/vn/aeoc/business/account/service/AccountServiceRegisterRetryTest.java:26 (AccountServiceRegisterRetryTest) | Pass |
| TC-07 | unit | Không thử lại với lỗi khác | backend/business/src/test/java/vn/aeoc/business/account/service/AccountServiceRegisterRetryTest.java:26 (AccountServiceRegisterRetryTest) | Pass |
| TC-08 | unit | `DbErrors` | backend/base/src/test/java/vn/aeoc/base/util/DbErrorsTest.java:11 (DbErrorsTest) | Pass |
| TC-09 | chạy | Hồi quy |  | Chưa chạy |
