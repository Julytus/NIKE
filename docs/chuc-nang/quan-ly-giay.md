# Quản lý giày: trang quản trị /admin/products, form thêm / sửa, size + tồn kho, ảnh, xuất bản / ẩn

> Lát 3.1 · plan: [plan/quan-ly-giay.md](../../plan/quan-ly-giay.md) · module: `entity`, `business.product`; `frontend/` (khu quản trị), `automation/`

## 1. Mục tiêu

Sau các lát cửa hàng (danh sách, chi tiết, giỏ, đặt hàng) dữ liệu giày vẫn chỉ đến từ seed. Lát này cho quản trị viên có quyền `PRODUCT` tự quản lý danh mục giày ở **`/admin/products`**: xem và lọc toàn bộ giày (kể cả nháp và đang ẩn), thêm giày mới hoặc sửa giày có sẵn trên **một trang form** (thông tin, giá, danh sách size kèm tồn kho, tối đa 5 ảnh), rồi **xuất bản** lên cửa hàng hoặc **ẩn** đi. Backend không có cache nên mọi thay đổi hiện ngay ở `/w`, `/t/$slug` và giỏ hàng.

| Có làm | Không làm (để lát sau) |
|---|---|
| 6 API quản trị: `list`, `get`, `update` (thêm / sửa, gồm cả size + tồn kho), `image/upload`, `image/update`, `change-status` | Quản lý danh mục (`product_category` cố định 5 dòng) |
| Tìm theo tên / mã, lọc danh mục + trạng thái, phân trang, bộ lọc nằm trên URL | Xoá hẳn sản phẩm (chỉ "Hide", vì sản phẩm đã vào đơn) |
| Form 4 khối (General, Pricing, Sizes & Stock, Images), slug tự sinh, validate client | Lịch sử tồn kho, nhập / xuất Excel, cảnh báo tồn thấp |
| Tải ảnh jpg / png / webp ≤ 10MB (kiểm magic bytes), sắp xếp bằng nút ← →, xoá, tối đa 5 | Kéo-thả sắp xếp, sửa ảnh (cắt, xoay) |
| Xuất bản / ẩn, chặn xuất bản khi thiếu ảnh hoặc size | Giao diện quản trị riêng cho mobile |
| Mục "Products" trong nhóm "Catalog" ở sidebar, thêm `/admin/products` vào quét a11y | Visual regression trang quản trị |

## 2. Tác nhân và phân quyền

Dùng lại resource `PRODUCT` (uri `/product/`) đã có ở `V1__baseline.sql` nên **không có migration**.

| Tác nhân | Quyền | Ghi chú |
|---|---|---|
| `admin@nike.local` | VIEW, ADD, UPDATE | Thấy nhóm "Catalog" / "Products" ở sidebar |
| `noaccess@nike.local`, khách (`khach1@`, `free@`) | — | API 403 `You don't have permission to perform this action. Path: /product/, Action: <VIEW\|ADD\|UPDATE>`; giao diện không có mục "Products", vào thẳng URL thì thấy "You don't have permission to view this page." |
| Chưa đăng nhập | — | API 401 "Please sign in"; `/admin/**` chuyển về `/login` như cũ |

Ánh xạ hành động: `list`, `get` → VIEW; `update` không có `id` → ADD, có `id` → UPDATE; `image/upload`, `image/update`, `change-status` → UPDATE. Thiếu ADD thì ẩn "Add Product"; thiếu UPDATE thì form chỉ đọc (không có "Save", "Publish", "Hide", nút ảnh).

## 3. Luồng hoạt động

**Luồng chính: thêm giày mới rồi xuất bản**
1. Admin đăng nhập → sidebar "Catalog" → "Products" → `/admin/products`: bảng 10 dòng, "31 products".
2. Bấm **Add Product** → `/admin/products/new`. Nhập Name, slug tự điền theo Name (dừng tự điền khi admin sửa tay ô Slug), Style Code, Subtitle, Category, Gender, Description, Price, Badge.
3. Khối "Sizes & Stock": **Add Standard Sizes** thêm 13 size người lớn (EU 38.5 → 47) tồn 0; admin gõ tồn cho các size bán. **Save**.
4. `POST /product/update` (không `id`) tạo sản phẩm `DRAFT` cùng các size → toast "Product created" → chuyển (thay lịch sử) sang `/admin/products/<id>`, khối "Images" mở khoá.
5. **Upload Image** từng ảnh (ảnh đầu là "Cover" = ảnh thẻ ở `/w`).
6. **Publish** → toast "Product published", nút đổi thành "Hide". "View in Store" mở `/t/<slug>` ở tab mới với giá, size bấm được và size hết hàng bị mờ.

Luồng thay thế:
- **Sửa tồn kho**: đổi tồn một size rồi Save. Size giữ nguyên `id` nên giỏ hàng và đơn cũ không gãy; tồn 0 thì cửa hàng làm mờ size, `cart/public/check` trả `OUT_OF_STOCK`.
- **Sửa giá**: cửa hàng hiện giá mới và "% off". Đơn đã đặt giữ giá cũ vì `shop_order_item` chụp lại giá lúc đặt.
- **Sắp xếp / xoá ảnh**: "Move left" / "Move right" hoặc "Delete image" (hộp xác nhận "Delete this image?"). Mỗi thao tác gửi ngay `image/update` với danh sách id theo thứ tự mới.
- **Ẩn**: "Hide" → hộp xác nhận "Hide this product?" → badge "Hidden"; `/t/<slug>` thành "Product Not Found", giỏ trả `UNAVAILABLE`. "Publish" để hiện lại.
- **Lọc**: ô tìm, "Category", "Status" và trang đều nằm trên URL (`?keyword=&categoryId=&status=&page=`) nên F5 vẫn giữ.

Ngoại lệ:
- Slug / style code trùng → lỗi hiện dưới đúng ô, dữ liệu đã nhập giữ nguyên.
- Publish khi chưa có ảnh → "Add at least one image before publishing."; chưa có size → "Add at least one size before publishing.".
- Đang Published mà xoá hết size hoặc ảnh cuối → "A published product needs at least one size." / "… one image.".
- Ảnh sai loại / quá 10MB / đủ 5 → toast lỗi; client chặn được thì không gửi request.
- `/admin/products/999999` → "Product not found" + "Back to Products". Rời form chưa lưu → hộp "Discard unsaved changes?".

```mermaid
sequenceDiagram
  actor A as Quản trị viên
  participant FE as /admin/products
  participant BE as ProductAdminController
  participant DB as MySQL
  participant S3 as MinIO
  A->>FE: Add Product, nhập form, Save
  FE->>BE: POST /product/update (không id, sizes)
  BE->>DB: kiểm category, slug, style code, giá giảm, size trùng
  BE->>DB: INSERT product (DRAFT) + product_size
  BE-->>FE: Product (images [], sizes)
  A->>FE: Upload Image
  FE->>BE: POST /product/image/upload (multipart)
  BE->>S3: putPublic products/<slug>/<uuid>.<ext>
  BE->>DB: INSERT product_image (sort_order = n + 1)
  A->>FE: Publish
  FE->>BE: POST /product/change-status {PUBLISHED}
  BE->>DB: kiểm có ảnh, có size, rồi UPDATE status
```

## 4. Cơ sở dữ liệu

**Không có migration.** Lát chỉ ghi vào ba bảng đã có:

| Bảng | Ghi bởi lát này | Quy tắc |
|---|---|---|
| `product` | INSERT (thêm); UPDATE các cột sửa được (`slug, style_code, name, subtitle, gender, category_id, description, price, sale_price, badge`) và `status` | Thêm: `status = DRAFT`, `created_time = updated_time = now`. Mọi thao tác ghi (kể cả ảnh, size) đặt `updated_time = now`. Unique `slug`, `style_code` (không phân biệt hoa thường). CHECK `sale_price < price` |
| `product_size` | INSERT / UPDATE `stock` / DELETE theo danh sách gửi lên | Khoá so khớp là `size_label` sinh từ `sizeValue` ("EU 42"). Label đã có thì chỉ đổi `stock` (giữ `id`), chưa có thì INSERT, không còn thì DELETE (`shop_order_item.size_id` là `ON DELETE SET NULL`) |
| `product_image` | INSERT (tải lên), UPDATE `sort_order` / DELETE (sắp xếp) | `sort_order` luôn liên tục 1..n. Đổi thứ tự trong một transaction: đặt tạm `sort_order = -sort_order` rồi gán lại để không đụng unique `(product_id, sort_order)`. Xoá ảnh chỉ xoá dòng DB, **không** xoá object MinIO |

Key object ảnh mới: `products/<slug lúc tải>/<uuid>.<ext>` trong bucket public, URL đầy đủ lưu ở `product_image.url`. `test-support/reset` xoá rồi nạp lại toàn bộ `product*` nên sản phẩm do test tạo tự mất.

## 5. API

Mọi response bọc `{ code, message, result }`, prefix `/api`, đều cần token. Controller: [`ProductAdminController`](../../backend/business/src/main/java/vn/aeoc/business/product/controller/ProductAdminController.java), nghiệp vụ ở [`ProductAdminService`](../../backend/business/src/main/java/vn/aeoc/business/product/service/ProductAdminService.java).

| Method | Đường dẫn | Quyền | Mô tả |
|---|---|---|---|
| GET | `/product/list` | VIEW | `keyword` (tên hoặc mã), `categoryId`, `status`, `page`, `limit` → `{ total, page, items }`; sắp `updated_time DESC, id DESC`; mỗi item có `categoryName`, `imageCount`, `imageUrl`, `totalStock` |
| GET | `/product/get?id=` | VIEW | Sản phẩm mọi trạng thái kèm `images` (theo `sortOrder`) và `sizes` (theo `sizeValue`) |
| POST | `/product/update` | ADD / UPDATE | Thêm (không `id`) hoặc sửa (có `id`), body gồm cả `sizes`; `sizes` null thì không đụng size, `[]` xoá hết |
| POST | `/product/image/upload` | UPDATE | Multipart `productId` + `file`, thêm vào cuối, trả danh sách ảnh |
| POST | `/product/image/update` | UPDATE | `{ productId, imageIds }`: danh sách ảnh **giữ lại theo thứ tự mới**, ảnh không có trong danh sách bị xoá |
| POST | `/product/change-status` | UPDATE | `{ id, status }` với `PUBLISHED` hoặc `HIDDEN`; cùng trạng thái thì không ghi, trả 200 |

Field do server quản lý (`status` khi thêm, `createdTime`, `updatedTime`, `images`, `imageCount`, `totalStock`, `categoryName`, `id` / `sizeLabel` của size) bị bỏ qua nếu client gửi. Chuỗi được `trim`; `salePrice` 0 hoặc null → null; `badge` rỗng → null.

| Tình huống | HTTP | Thông báo |
|---|---|---|
| `id` / `productId` không tồn tại | 404 | Not found |
| Thiếu tham số `id` (get) | 400 | Missing required parameter: id |
| Body không phải JSON hợp lệ | 400 | Malformed request body |
| `categoryId` không tồn tại | 400 | Category not found. |
| Slug / style code đã dùng bởi sản phẩm khác | 400 | This slug is already in use. / This style code is already in use. |
| `salePrice` ≥ `price` | 400 | Sale price must be lower than the price. |
| Hai dòng size cùng `sizeValue` | 400 | Each size can only appear once. |
| Đang `PUBLISHED` mà `sizes: []` / `imageIds: []` | 400 | A published product needs at least one size. / … one image. |
| Đã có 5 ảnh | 400 | A product can have up to 5 images. |
| Không có file / file 0 byte | 400 | Please choose an image. |
| Đuôi không phải jpg / jpeg / png / webp | 415 | Only JPG, PNG or WEBP images are allowed. |
| File > 10MB | 413 | File exceeds the allowed size (10MB) |
| Nội dung không khớp đuôi (HTML đổi tên `.png`) | 415 | File content doesn't match the .png format |
| `imageIds` có id lạ hoặc trùng | 400 | Image list doesn't match this product. |
| `status` khác `PUBLISHED` / `HIDDEN` | 400 | Invalid status. |
| Xuất bản khi chưa có ảnh / chưa có size | 400 | Add at least one image before publishing. / Add at least one size before publishing. |

Thứ tự kiểm của `update`: tồn tại (khi sửa) → category → slug → style code → giá giảm → size trùng → size rỗng khi đang published. Backend không kiểm trống / độ dài / định dạng (việc của frontend). Điểm đáng chú ý ở cài đặt:
- `ProductAdminService` nhận `Clock` qua constructor để unit test cố định thời gian; `createdTime` / `updatedTime` cắt tới giây. `touch(id, now)` và `updateStatus(id, status, now)` nhận thời gian từ service.
- `ProductImageRepository.reorder` viết tay một câu `UPDATE … SET sort_order = -sort_order` rồi gán lại thứ tự mới, nằm trong transaction.
- `Product` thêm `categoryName`, `imageCount` (`@JsonInclude(NON_NULL)` để các API công khai không đổi shape); `ProductImage` thêm `imageIds` làm body của `image/update` (không tạo DTO riêng).

## 6. Giao diện

**Sidebar** có nhóm mới "Catalog" nằm giữa "Main" và "System", mục "Products" (`/admin/products`) chỉ hiện khi có quyền xem `PRODUCT`. Route: `routes/admin/products.index.tsx`, `products.new.tsx`, `products.$id.tsx`, bọc `AdminPermissionGuard code="PRODUCT"` (`/new` kiểm thêm quyền ADD). Thành phần ở `components/admin/product/` (`product-list`, `columns`, `product-form`, `product-schema`, `size-stock-editor`, `image-manager`, `product-status-actions`, `product-status-badge`, `product-not-found`); logic thuần ở `lib/slugify.ts`, `lib/product-sizes.ts`, `lib/admin-product-search.ts`.

![Danh sách sản phẩm](img/quan-ly-giay/01-danh-sach-san-pham.png)
Trang `/admin/products` với tiêu đề "Products", nút "Add Product", ô tìm, hai select lọc, dòng "31 products" và 10 dòng đầu (ảnh, tên + mã, danh mục, giới tính, giá, tồn, trạng thái, thời điểm cập nhật) (TC-16).

![Tìm kiếm](img/quan-ly-giay/02-tim-kiem.png)
Gõ "air force" thu bảng còn một dòng "Nike Air Force 1 '07"; từ khoá nằm trên URL nên F5 vẫn giữ (TC-16).

![Lọc theo danh mục](img/quan-ly-giay/03-loc-danh-muc.png)
Chọn Category "Football" cho "2 products" (TC-16).

![Form sản phẩm có sẵn](img/quan-ly-giay/04-form-san-pham.png)
Form của "Nike Air Force 1 '07": badge "Published", các ô General và Pricing đúng seed, bảng 13 size (EU 47 tồn 0), dòng "Total stock: 240", 5 ảnh với "Cover" ở ảnh đầu (TC-18).

![Thêm sản phẩm](img/quan-ly-giay/05-them-san-pham.png)
Trang `/admin/products/new` sau khi nhập thông tin, giá "2.500.000" (hiển thị nhóm nghìn) và bấm "Add Standard Sizes": 13 dòng size, hai dòng EU 42 / EU 43 có tồn 10, "Total stock: 20" (TC-19).

![Tải ảnh](img/quan-ly-giay/06-tai-anh.png)
Sản phẩm vừa tạo ở trạng thái "Draft" sau khi tải hai ảnh png và webp, bộ đếm "2/5 images" (TC-19).

![Lỗi validate](img/quan-ly-giay/07-loi-validate.png)
Bấm Save khi form còn trống: 8 lỗi nguyên văn dưới từng ô, không có request `update` nào được gửi (TC-20).

![Quản lý ảnh](img/quan-ly-giay/08-quan-ly-anh.png)
Hai khối "Sizes & Stock" và "Images" sau khi đổi thứ tự và xoá một ảnh: còn hai ảnh, "Cover" ở ảnh đầu, nút ← → khoá ở hai đầu, bộ đếm "2/5 images", toast "Images updated" (TC-22).

Một số chi tiết:
- **Form** dùng `useState` + zod `safeParse` (khuôn `FormDialog` của dự án): lỗi hiện sau lần Save đầu rồi cập nhật theo từng lần gõ, ô lỗi đầu tiên được focus. Slug tự sinh từ Name bằng `slugify` (bỏ dấu, chữ thường, ký tự khác chữ / số thành "-").
- **Bảng** tự ghép `useReactTable` + `Table` + `TableSearchFilter` (không dùng `DataTableAdvanced` vì nó thiếu nút trang theo số và testid dòng); `TableSearchFilter` thêm prop `hideClear`.
- **Size**: "Add Standard Sizes" thêm các size còn thiếu theo Gender (Men / Unisex 13 size, Women 11, Boys / Girls 8); validate từng dòng (size 16 → 50 bước 0,5, tồn 0 → 9999, không trùng).
- **Ảnh**: chọn file sai loại hoặc quá 10MB bị chặn ngay ở client bằng toast, không gửi request; đủ 5 ảnh thì "Upload Image" khoá kèm chú thích "Maximum 5 images.".
- **Rời trang** khi form có thay đổi chưa lưu: `useBlocker` của TanStack Router mở hộp "Discard unsaved changes?" ("Discard" / "Keep Editing").
- Badge "Published" dùng `bg-emerald-700` để qua kiểm tra tương phản của axe.

## 7. Kiểm thử

Test nghiệm thu viết trước khi code: API ở [`quan-ly-giay.api.spec.js`](../../automation/tests/api/quan-ly-giay.api.spec.js) (TC-01 → TC-15, đọc ở pha thường, ghi ở pha `@stock`), giao diện ở [`quan-ly-giay.spec.js`](../../automation/tests/admin/quan-ly-giay.spec.js) (TC-16 → TC-23), a11y ở `tests/a11y/kiem-thu-giao-dien.spec.js`, JUnit ở [`ProductAdminServiceTest.java`](../../backend/business/src/test/java/vn/aeoc/business/product/service/ProductAdminServiceTest.java). Sản phẩm do test tạo luôn tên "QA …", danh mục Football và được ẩn lại trong `afterEach` để các spec `@stock` khác không thấy ở cửa hàng.

| ID | Loại | Nội dung | Kết quả |
|---|---|---|---|
| TC-01 | api | Danh sách mặc định (31 sản phẩm, 10 dòng, thứ tự cập nhật) | Pass |
| TC-02 | api | Lọc + phân trang, 7 ca data-driven | Pass |
| TC-03 | api | Xem chi tiết (seed, sản phẩm ẩn, 404, thiếu `id`) | Pass |
| TC-04 | api | Quyền: noaccess, khach1 → 403 đúng hành động; không token → 401 | Pass |
| TC-05 | api | Thêm sản phẩm, field server quản lý bị ghi đè, nháp không lên cửa hàng | Pass |
| TC-06 | api | Chuẩn hoá chuỗi, `salePrice` 0 → null | Pass |
| TC-07 | api | 13 ca lỗi nghiệp vụ của `update` (`product-admin-invalid.json`) | Pass |
| TC-08 | api | Sửa thông tin, đồng bộ size giữ `id` | Pass |
| TC-09 | api | Xuất bản / ẩn và ảnh hưởng ra cửa hàng + giỏ | Pass |
| TC-10 | api | Thiếu size khi xuất bản, chặn xoá hết khi đang bán | Pass |
| TC-11 | api | Tải ảnh thành công và giới hạn 5 | Pass |
| TC-12 | api | 8 ca lỗi tải ảnh (413, 415, magic bytes, 403…) | Pass |
| TC-13 | api | Sắp xếp + xoá ảnh | Pass |
| TC-14 | api | Sửa tồn kho → cửa hàng + giỏ `OUT_OF_STOCK` | Pass (xem mục 8) |
| TC-15 | api | Sửa giá không đổi đơn đã đặt | Pass (xem mục 8) |
| TC-16 | e2e | Danh sách, tìm, lọc trên URL, phân trang | Pass |
| TC-17 | e2e | Quyền trên giao diện (noaccess) | Pass |
| TC-18 | e2e | Xem form sản phẩm có sẵn, 999999 → "Product not found" | Pass |
| TC-19 | e2e | Thêm → tải ảnh → xuất bản → xem ở cửa hàng → ẩn | Pass |
| TC-20 | e2e | Validate form (client + server) | Pass |
| TC-21 | e2e | Sửa tồn kho sản phẩm có sẵn | Pass (xem mục 8) |
| TC-22 | e2e | Quản lý ảnh (đổi thứ tự, xoá, đủ 5, `.gif`) | Pass |
| TC-23 | e2e | Rời trang khi chưa lưu + lỗi xuất bản | Pass |
| TC-41 (plan: TC-24) | e2e | a11y `/admin/products` và `/admin/products/1` | Pass (xem mục 8) |
| TC-25 → TC-28 | unit | `upsert`, `syncSizes`, `changeStatus`, `uploadImage` / `updateImages` | Pass (9 test) |

| Tổng hợp | Kết quả |
|---|---|
| JUnit `ProductAdminServiceTest` | 9/9 pass; `mvn -pl business -am test` 62 test, 0 lỗi |
| Playwright API `quan-ly-giay.api.spec.js` | pha thường 10/10, pha `@stock` 11/11 (21 test) |
| Playwright giao diện, chromium | pha thường 3/3 (TC-16 → 18), pha `@stock` 5/5 (TC-19 → 23), a11y TC-41 xanh; chạy `--headed` (slowMo 400) cũng xanh |
| Playwright cả nhóm `pnpm test:api` sau khi thêm lát | pha thường 140/140, pha `@stock` 27/27 (lát cũ không vỡ) |
| Smoke `api` + `chromium` | pha thường 47/48 + 5 bỏ qua, pha `@stock` 9/9; một đỏ thuộc lát `yeu-thich` (frontend lúc đó chưa làm), đã xanh sau phiên B của lát đó |
| `pnpm build`, `pnpm lint`, `pnpm check:tags` | Xanh (frontend 1 cảnh báo cũ; automation 0 lỗi, `check:tags` 1187 test 0 lỗi) |

Số vòng sửa: backend 0 (API xanh ngay lần chạy đầu), frontend 1 (đổi màu badge cho axe); ngoài ra sửa hai chỗ spec cho đúng plan (mục 8).

## 8. Điểm lệch plan và việc còn lại

- **TC-14 / TC-15 (API)** dùng sản phẩm 27 `air-jordan-mule` và 26 `air-jordan-1-low-se-lola-bunny` (size EU 42) thay vì sản phẩm 1 / 24: hai sản phẩm đó đang được `dat-hang` đặt tồn / đặt đơn song song ở pha `@stock`, ghi đè size hoặc đổi giá sẽ làm các test chập chờn.
- **TC-21 (UI)** dùng sản phẩm theo làn (chromium `caitlin-1-midnight-fever`, firefox `nike-st-dynamite-werewolf`, webkit `nike-v5-rnr`), size EU 38, vì ba trình duyệt cùng sửa một sản phẩm thì tồn "ghi tuyệt đối" giẫm lên nhau (xem rủi ro bên dưới). Ô size hết hàng ở trang chi tiết là radio `disabled` (không phải `aria-disabled`); plan §9 TC-21 đã sửa chữ cho khớp.
- **TC-18** mở `/admin/products?keyword=air force` trước khi bấm tên: bảng sắp theo `updated_time DESC` nên sản phẩm id 1 nằm ở trang 4, không có ở trang 1.
- **TC-41** là số hiệu của TC-24 trong plan (trùng ID với giỏ hàng cùng file `check:tags` cấm) và chỉ chạy chromium.
- Form dùng `useState` + zod thay vì react-hook-form (dự án không cài thư viện đó); bảng tự ghép thay vì `DataTableAdvanced`.
- **Tồn kho ghi tuyệt đối**: form gửi số tồn lúc mở trang. Nếu có khách đặt hàng giữa lúc mở và lúc Save, số vừa trừ sẽ bị ghi đè. Đồ án chấp nhận cách này (đổi sang gửi "chênh lệch" sẽ phức tạp hơn).
- Xoá ảnh không xoá object trên MinIO nên bucket có thể còn ảnh rác; chấp nhận được với đồ án chạy local. Badge "Bestseller" / "Just In" đặt tay.
- Còn lại cho lát sau: dashboard / cảnh báo tồn thấp, quản lý danh mục, xoá sản phẩm nháp nếu cần.
