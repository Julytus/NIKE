---
title: Quản lý giày (quản trị) — danh sách /admin/products, thêm / sửa thông tin + size + tồn kho, ảnh (tải lên, sắp xếp, xoá), xuất bản / ẩn
slug: quan-ly-giay
status: done   # draft → approved → in-progress → done | blocked
dot: plan/thiet-ke-giay.md §1 (Quản trị sản phẩm), §4 `product` / `product_image` / `product_size`, §5 "Quản trị sản phẩm", §9 lát 3.1; plan/dat-hang.md §11 câu 10 (giá trong đơn không đổi khi sửa giá)
module_be: business       # business.product: thêm ProductAdminController / ProductAdminService (dùng lại ProductRepository, ProductImageRepository, ProductSizeRepository)
resource_code: PRODUCT    # đã có trong V1__baseline (uri `/product/`, VIEW / ADD / UPDATE / DELETE, module CATALOG) — không cần migration
created: 2026-12-01
approved: 2026-12-01
---

# Quản lý giày (quản trị)

## 1. Mục tiêu và phạm vi

Quản trị viên có quyền `PRODUCT` vào **`/admin/products`** để xem, tìm và lọc toàn bộ giày (kể cả nháp và đang ẩn). Họ thêm giày mới hoặc sửa giày có sẵn trên **một trang form**: thông tin, giá, danh sách size kèm tồn kho, và ảnh (tải lên, sắp xếp, xoá, tối đa 5 ảnh). Sau đó họ **xuất bản** giày lên cửa hàng hoặc **ẩn** khỏi cửa hàng. Mọi thay đổi hiện ngay ở `/w`, `/t/$slug` và giỏ hàng vì backend không cache.

| Có làm | Không làm (để plan khác) |
|---|---|
| `GET /product/list` (tìm theo tên / mã, lọc danh mục + trạng thái, phân trang), `GET /product/get?id=` (kèm ảnh + size) | Quản lý danh mục (`product_category` cố định 5 dòng như seed) |
| `POST /product/update` (thêm / sửa thông tin + giá + **cả danh sách size và tồn kho**, size giữ nguyên `id` khi chỉ đổi tồn) | Xoá hẳn sản phẩm (dùng "Hide"; §11 câu 1) |
| `POST /product/image/upload` (multipart, jpg / png / webp ≤ 10MB, kiểm magic bytes, tối đa 5 ảnh), `POST /product/image/update` (sắp xếp lại + xoá trong một lần gửi) | Lịch sử thay đổi tồn kho, nhập / xuất Excel, cảnh báo tồn thấp (lát `dashboard-giay`) |
| `POST /product/change-status` (`PUBLISHED` / `HIDDEN`, chặn xuất bản khi thiếu ảnh hoặc thiếu size) | Sửa ảnh (cắt, xoay), kéo-thả sắp xếp (dùng nút ← →; §11 câu 3) |
| Trang `/admin/products` (bảng, ô tìm, lọc, phân trang, menu từng dòng), `/admin/products/new`, `/admin/products/$id` (form 4 khối), mục sidebar "Products" trong nhóm "Catalog" | Giao diện quản trị trên mobile (admin dùng shadcn responsive sẵn có, không viết test mobile riêng) |
| `automation/`: `ProductAdminApi`, page object danh sách + form, ảnh mẫu để tải lên, test đọc ở pha thường, test ghi ở pha `@stock`; thêm `/admin/products` vào quét a11y | Visual regression trang quản trị (lát 4.2 chỉ chụp cửa hàng) |

## 2. Tác nhân và phân quyền

| Tác nhân | Quyền (resource `PRODUCT`, uri `/product/`) | Ghi chú |
|---|---|---|
| `admin@nike.local` (Administrator, operator) | VIEW, ADD, UPDATE | Thấy mục "Products" ở sidebar |
| `noaccess@nike.local`, khách (`khach1@`, `free@`) | — | API 403 "You don't have permission to perform this action. Path: /product/, Action: <VIEW\|ADD\|UPDATE>"; giao diện: không có mục "Products"; vào thẳng URL thì thấy "You don't have permission to view this page." |
| Chưa đăng nhập | — | API 401 "Please sign in"; giao diện `/admin/**` chuyển `/login` như cũ |

Ánh xạ hành động: `list`, `get` → VIEW; `update` không có `id` → ADD, có `id` → UPDATE; `image/upload`, `image/update`, `change-status` → UPDATE. Resource có sẵn DELETE nhưng lát này không có endpoint xoá.
Nút trên giao diện ẩn theo quyền: thiếu ADD thì không có "Add Product"; thiếu UPDATE thì form ở chế độ chỉ đọc (không có "Save", "Publish", "Hide", nút ảnh).

## 3. Luồng nghiệp vụ

**Luồng chính: thêm giày mới rồi xuất bản**
1. Admin đăng nhập `/login` → sidebar nhóm "Catalog" → "Products" → `/admin/products`: bảng 10 dòng, "31 products".
2. Bấm **Add Product** → `/admin/products/new`. Nhập Name "QA Court Classic". Slug tự điền "qa-court-classic" (còn tự đổi theo Name cho tới khi admin sửa tay ô Slug). Nhập Style Code "QA0001-100", Subtitle "Men's Shoes", Category "Lifestyle", Gender "Men", Description, Price "2.500.000", Badge "Just In".
3. Khối "Sizes & Stock": bấm **Add Standard Sizes**, form thêm 13 size người lớn (EU 38.5 → 47) với tồn 0. Admin gõ tồn 10 cho EU 42 và EU 43. Bấm **Save**.
4. `POST /product/update` (không `id`) → server kiểm slug / mã trùng, tạo sản phẩm `DRAFT` + 13 size → toast "Product created" → chuyển (thay lịch sử) sang `/admin/products/<id>`. Badge trạng thái "Draft". Khối "Images" mở khoá.
5. Khối "Images": bấm **Upload Image**, chọn `1.webp` → ảnh 1 ("Cover"). Tải thêm 2 ảnh → "3/5 images".
6. Bấm **Publish** → `POST /product/change-status {id, "PUBLISHED"}` → toast "Product published", badge "Published", nút đổi thành "Hide". Liên kết "View in Store" mở `/t/qa-court-classic` ở tab mới: có giá "2.500.000 ₫", EU 42 / EU 43 bấm được, các size khác mờ.

**Luồng thay thế**
- A1 (sửa tồn kho): ở bảng, bấm tên "Nike Air Force 1 '07" → `/admin/products/1`. Đổi tồn EU 42 từ 20 → 0, bấm Save → toast "Product saved". Ở `/t/nike-air-force-1-07`, EU 42 mờ. Giỏ đang có size 106 thì `cart/public/check` trả `OUT_OF_STOCK`. `id` của size (106) giữ nguyên.
- A2 (sửa giá): đổi Sale Price → cửa hàng hiện giá mới + "% off". **Đơn đã đặt giữ nguyên giá cũ**, vì `shop_order_item` chụp lại giá lúc đặt.
- A3 (sắp xếp / xoá ảnh): bấm "Move left" / "Move right" hoặc "Delete image" (hộp xác nhận "Delete this image?"). Mỗi thao tác gửi ngay `image/update` với danh sách id theo thứ tự mới. Ảnh đứng đầu là ảnh thẻ (`imageUrl` ở `/w`). Ảnh thứ 2 hiện khi rê chuột.
- A4 (ẩn): bấm **Hide** → hộp xác nhận "Hide this product?" ("It will disappear from the store. Orders already placed are not affected.") → "Hide" → badge "Hidden". `/t/<slug>` thành "Product Not Found", giỏ trả `UNAVAILABLE`. Bấm "Publish" để hiện lại.
- A5 (lọc): ô tìm "air force" → 1 dòng. Status "Hidden" → 1 dòng ("Nike Air Max Plus Premium"). Category "Football" → 2 dòng. Bộ lọc nằm trên URL (`?keyword=&categoryId=&status=&page=`) nên F5 vẫn giữ.

**Ngoại lệ**
- E1: slug / style code trùng → lỗi server hiện dưới ô tương ứng ("This slug is already in use." / "This style code is already in use."). Dữ liệu đã nhập giữ nguyên.
- E2: Publish khi chưa có ảnh → toast lỗi "Add at least one image before publishing.". Chưa có size thì "Add at least one size before publishing.".
- E3: đang Published mà xoá hết size rồi Save → "A published product needs at least one size.". Xoá ảnh cuối cùng → "A published product needs at least one image.".
- E4: tải ảnh sai loại / quá lớn / đủ 5 ảnh → toast lỗi nguyên văn §5.7. Client chặn trước được thì không gửi request (§6.4).
- E5: `/admin/products/999999` → trang "Product not found" + nút "Back to Products".
- E6: mất mạng khi tải danh sách → `AdminListError` có sẵn ("Try Again").

```mermaid
sequenceDiagram
  actor A as Quản trị viên
  participant FE as /admin/products
  participant BE as ProductAdminController
  participant DB as MySQL
  participant S3 as MinIO
  A->>FE: Add Product, nhập form, Save
  FE->>BE: POST /product/update (không id, sizes)
  BE->>DB: kiểm slug / style code, INSERT product (DRAFT) + product_size
  BE-->>FE: Product (images [], sizes)
  A->>FE: Upload Image
  FE->>BE: POST /product/image/upload (multipart)
  BE->>S3: putPublic products/<slug>/<uuid>.webp
  BE->>DB: INSERT product_image (sort_order = n + 1)
  A->>FE: Publish
  FE->>BE: POST /product/change-status {PUBLISHED}
  BE->>DB: kiểm ≥ 1 ảnh, ≥ 1 size, UPDATE status
```

## 4. Cơ sở dữ liệu

**Không có migration.** Bảng `product`, `product_image`, `product_size` và resource `PRODUCT` đã có ở `V1__baseline.sql`.

| Bảng | Ghi bởi lát này | Quy tắc |
|---|---|---|
| `product` | INSERT (thêm), UPDATE các cột `slug, style_code, name, subtitle, gender, category_id, description, price, sale_price, badge, updated_time` (sửa), UPDATE `status, updated_time` (đổi trạng thái) | Thêm: `status = DRAFT`, `created_time = updated_time = now`. Mọi thao tác ghi đều đặt `updated_time = now`, kể cả thao tác ảnh / size. Unique `slug`, `style_code` (collation `ai_ci` nên không phân biệt hoa thường). CHECK `sale_price < price` |
| `product_size` | INSERT / UPDATE `stock` / DELETE theo danh sách gửi lên | Khoá so khớp là `size_label` = `"EU " + sizeValue` bỏ ".0" (dùng lại hàm của `ShoeSeedData`). Label đã có thì chỉ đổi `stock` (giữ `id` để giỏ / đơn không gãy). Label chưa có thì INSERT. Label không còn trong danh sách thì DELETE (FK của `shop_order_item.size_id` là `ON DELETE SET NULL`) |
| `product_image` | INSERT (tải lên), UPDATE `sort_order` / DELETE (sắp xếp) | `sort_order` luôn liên tục 1..n. Đổi thứ tự trong transaction: đặt tạm `sort_order = -sort_order` rồi gán lại để không đụng unique `(product_id, sort_order)`. Xoá ảnh chỉ xoá dòng DB, **không** xoá object MinIO (ảnh seed được `test-support/reset` dùng lại; §11 câu 4) |

Key object ảnh mới: `products/<slug lúc tải>/<uuid>.<ext>` trong bucket public. URL đầy đủ lưu vào `product_image.url` giống ảnh seed.
`test-support/reset` đã xoá toàn bộ `product*` rồi nạp lại seed theo id, nên sản phẩm do test tạo tự mất ở lần reset sau. Không phải sửa `ShoeSeedService`.

## 5. Hợp đồng API (cố định — nguồn sự thật cho cả BE và FE)

Mọi response bọc `{ "code": …, "message": …, "result": … }`. Body / response dùng entity `Product`, `ProductImage`, `ProductSize`. Field mới trong POJO `Product` (cột JOIN / tính, không có trong bảng): `categoryName`, `imageCount`. `imageUrl` và `totalStock` đã có.

### 5.1 `GET /api/product/list` — VIEW

Query: `keyword` (tìm `name` hoặc `style_code`, LIKE không phân biệt hoa thường, trim), `categoryId`, `status` (`DRAFT` / `PUBLISHED` / `HIDDEN`, giá trị khác thì không có dòng nào), `page` (mặc định 1), `limit` (mặc định 10). Sắp xếp `updated_time DESC, id DESC`.

`GET /api/product/list?keyword=air%20force&page=1&limit=10` → `result`:
```json
{
  "total": 1,
  "page": 1,
  "items": [
    {
      "id": 1, "slug": "nike-air-force-1-07", "styleCode": "CW2288-111", "name": "Nike Air Force 1 '07",
      "subtitle": "Men's Shoes", "gender": "MEN", "categoryId": 1, "categoryName": "Lifestyle",
      "description": "Comfortable, durable and timeless…", "price": 2929000, "salePrice": null, "badge": "BESTSELLER",
      "status": "PUBLISHED", "createdTime": "2026-09-01T09:00:00", "updatedTime": "2026-09-01T09:00:00",
      "imageUrl": "http://localhost:9020/nike-public/products/nike-air-force-1-07/1.webp",
      "imageCount": 5, "totalStock": 240, "images": null, "sizes": null
    }
  ]
}
```
`imageUrl` = ảnh `sort_order = 1` (null nếu chưa có ảnh). `totalStock` = tổng `stock` các size (0 nếu chưa có size). `description` có trong item; FE không hiện.

### 5.2 `GET /api/product/get?id=1` — VIEW

Trả sản phẩm **mọi trạng thái** như 5.1, thêm `images` (theo `sortOrder` tăng) và `sizes` (theo `sizeValue` tăng):
```json
{
  "id": 1, "slug": "nike-air-force-1-07", "…": "…", "status": "PUBLISHED", "imageCount": 5, "totalStock": 240,
  "images": [
    { "id": 1, "productId": 1, "url": "http://localhost:9020/nike-public/products/nike-air-force-1-07/1.webp", "sortOrder": 1 }
  ],
  "sizes": [
    { "id": 101, "productId": 1, "sizeLabel": "EU 38.5", "sizeValue": 38.5, "stock": 20 },
    { "id": 113, "productId": 1, "sizeLabel": "EU 47", "sizeValue": 47, "stock": 0 }
  ]
}
```

### 5.3 `POST /api/product/update` — ADD (không `id` hoặc `id ≤ 0`) / UPDATE (có `id`)

Request (thêm mới):
```json
{
  "name": "QA Court Classic", "slug": "qa-court-classic", "styleCode": "QA0001-100", "subtitle": "Men's Shoes",
  "categoryId": 1, "gender": "MEN", "description": "Test product created by automation.",
  "price": 2500000, "salePrice": null, "badge": "JUST_IN",
  "sizes": [ { "sizeValue": 42, "stock": 10 }, { "sizeValue": 43, "stock": 10 }, { "sizeValue": 40.5, "stock": 0 } ]
}
```
- Field do server quản lý, client gửi thì bị bỏ qua: `status` (thêm → `DRAFT`, sửa → giữ nguyên), `createdTime`, `updatedTime`, `images`, `imageUrl`, `imageCount`, `totalStock`, `categoryName`. Ở `sizes`: `id`, `productId`, `sizeLabel` (server tự sinh từ `sizeValue`).
- Chuỗi được trim. `salePrice` 0 hoặc null → null. `badge` rỗng → null.
- `sizes` **null hoặc không gửi** → không đụng size (khi sửa). `sizes: []` → xoá hết size (bị chặn nếu đang `PUBLISHED`, xem 5.7).
- Sửa: ghi đè toàn bộ các cột sửa được ở §4 (form luôn gửi đủ).

Response `result` = như 5.2 (đọc lại từ DB):
```json
{ "id": 32, "slug": "qa-court-classic", "styleCode": "QA0001-100", "status": "DRAFT", "categoryName": "Lifestyle",
  "imageUrl": null, "imageCount": 0, "totalStock": 20, "images": [],
  "sizes": [ { "id": 3201, "productId": 32, "sizeLabel": "EU 40.5", "sizeValue": 40.5, "stock": 0 },
             { "id": 3202, "productId": 32, "sizeLabel": "EU 42", "sizeValue": 42, "stock": 10 },
             { "id": 3203, "productId": 32, "sizeLabel": "EU 43", "sizeValue": 43, "stock": 10 } ], "…": "…" }
```
(`id` là ví dụ.)

### 5.4 `POST /api/product/image/upload` — UPDATE (multipart)

Form-data: `productId` (int), `file`. Thêm ảnh vào cuối (`sortOrder = imageCount + 1`), cập nhật `updated_time`.
Response `result` = **danh sách ảnh** của sản phẩm sau khi thêm, theo `sortOrder`:
```json
[ { "id": 156, "productId": 32, "url": "http://localhost:9020/nike-public/products/qa-court-classic/5f0c…e1.webp", "sortOrder": 1 } ]
```
Thứ tự kiểm (gặp lỗi đầu tiên thì dừng, không ghi gì): sản phẩm tồn tại → đã đủ 5 ảnh → có file và file không rỗng → đuôi `jpg|jpeg|png|webp` → ≤ 10MB → magic bytes khớp đuôi → ghi MinIO → INSERT.

### 5.5 `POST /api/product/image/update` — UPDATE

Request: `{ "productId": 32, "imageIds": [158, 156] }`. Đây là **danh sách ảnh giữ lại, theo thứ tự mới**: id nằm trong danh sách được đánh `sortOrder` 1..n, ảnh không có trong danh sách bị xoá.
Response `result` = danh sách ảnh sau khi cập nhật (như 5.4).

### 5.6 `POST /api/product/change-status` — UPDATE

Request: `{ "id": 32, "status": "PUBLISHED" }` (hoặc `"HIDDEN"`). Response `result` = như 5.2.
Đổi sang đúng trạng thái đang có thì không ghi, trả 200.

### 5.7 Lỗi

| Tình huống | Endpoint | HTTP | Message (nguyên văn) |
|---|---|---|---|
| Không token / token sai | mọi | 401 | Please sign in / Invalid or tampered token |
| Thiếu quyền | mọi | 403 | You don't have permission to perform this action. Path: /product/, Action: VIEW (hoặc ADD / UPDATE theo §2) |
| `id` / `productId` không tồn tại | get, update (có id), image/upload, image/update, change-status | 404 | Not found |
| Thiếu tham số `id` | get | 400 | Missing required parameter: id |
| Body không phải JSON hợp lệ / sai kiểu | update, image/update, change-status | 400 | Malformed request body |
| `categoryId` không tồn tại | update | 400 | Category not found. |
| Slug đã dùng bởi sản phẩm khác | update | 400 | This slug is already in use. |
| Style code đã dùng bởi sản phẩm khác | update | 400 | This style code is already in use. |
| `salePrice` ≥ `price` | update | 400 | Sale price must be lower than the price. |
| Hai dòng `sizes` cùng `sizeValue` | update | 400 | Each size can only appear once. |
| Đang `PUBLISHED` mà `sizes: []` | update | 400 | A published product needs at least one size. |
| Đã có 5 ảnh | image/upload | 400 | A product can have up to 5 images. |
| Không có `file` / file 0 byte | image/upload | 400 | Please choose an image. |
| Đuôi không phải jpg / jpeg / png / webp | image/upload | 415 | Only JPG, PNG or WEBP images are allowed. |
| File > 10MB | image/upload | 413 | File exceeds the allowed size (10MB) |
| Nội dung không khớp đuôi (vd HTML đổi tên `.png`) | image/upload | 415 | File content doesn't match the .png format |
| `imageIds` có id không thuộc sản phẩm, hoặc trùng id | image/update | 400 | Image list doesn't match this product. |
| Đang `PUBLISHED` mà `imageIds: []` | image/update | 400 | A published product needs at least one image. |
| `status` khác `PUBLISHED` / `HIDDEN` (kể cả `DRAFT`, null) | change-status | 400 | Invalid status. |
| Xuất bản khi chưa có ảnh | change-status | 400 | Add at least one image before publishing. |
| Xuất bản khi có ảnh nhưng chưa có size | change-status | 400 | Add at least one size before publishing. |

Thứ tự kiểm của `update`: tồn tại (khi sửa) → category → slug → style code → giá giảm → size trùng → size rỗng khi published. Backend **không** kiểm trống / độ dài / định dạng (việc của FE, AGENTS.md). Riêng cột NOT NULL bị gửi null sẽ ra lỗi DB → 400 "Invalid request" (ca TC-07 ghi nhận, không phải hợp đồng cho FE).

## 6. Giao diện (chuỗi cố định — test E2E chọn theo đúng các chuỗi này)

### 6.1 Sidebar

Nhóm mới **"Catalog"** nằm giữa "Main" và "System", có mục **"Products"** (icon `Package`, `/admin/products`, chỉ hiện khi `canView("PRODUCT")`).

### 6.2 `/admin/products` — danh sách

- `<title>` "Products | Nike Admin". H1 "Products", mô tả "Manage shoes, images, sizes and stock.". Nút **"Add Product"** (góc phải, chỉ khi có ADD).
- Thanh lọc (`DataTableAdvanced` + `TableSearchFilter` có sẵn): ô tìm placeholder **"Search by name or style code..."**; select "Category" (mục đầu "All categories", rồi 5 danh mục từ `product-category/public/list`); select "Status" ("All statuses", "Draft", "Published", "Hidden"). Bộ lọc + trang nằm trên URL (`keyword`, `categoryId`, `status`, `page`).
- Đếm: **"<n> products"** (1 → "1 product").
- Cột: (ảnh 48×48 nền xám, không có ảnh thì icon) · **"Product"** (tên là link sang trang sửa + dòng dưới mờ là style code) · **"Category"** · **"Gender"** (Men / Women / Unisex / Boys / Girls) · **"Price"** (có giá giảm: giá giảm + giá gốc gạch ngang; định dạng `formatVnd`) · **"Stock"** (tổng; 0 → chữ đỏ "Out of stock") · **"Status"** (badge "Draft" xám / "Published" xanh / "Hidden" viền) · **"Updated"** (`dd/MM/yyyy HH:mm`) · menu "⋯" (aria-label "Actions for <tên>"): "Edit", "View in Store" (chỉ khi Published, mở tab mới), "Publish" / "Hide" (khi có UPDATE).
- testid: `admin-product-row` (mỗi dòng, `data-product-id`), `admin-product-count`.
- Rỗng sau lọc: "No products match your filters." + nút "Clear Filters". Đang tải: skeleton của bảng có sẵn.

### 6.3 `/admin/products/new` và `/admin/products/$id` — form

- `<title>` "New Product | Nike Admin" / "<tên> | Nike Admin". Breadcrumb "Products / New Product" (hoặc tên).
- Đầu trang: H1 "New Product" hoặc tên sản phẩm; badge trạng thái (chỉ khi sửa); nút **"View in Store"** (Published), **"Publish"** / **"Hide"**, **"Save"** (đen). Ngoài ra có **"Cancel"**, quay về `/admin/products` giữ bộ lọc cũ.
- Bố cục desktop 2 cột: trái "General", "Sizes & Stock", "Images"; phải "Pricing". Dưới 1024px thì thành 1 cột.

**Khối "General"** (`Card`):

| Label | Kiểu | Bắt buộc | Validate client (message) |
|---|---|---|---|
| Name | input | có | trống → "Please enter a product name."; > 200 → "Name must be 200 characters or fewer." |
| Slug | input, gợi ý "Used in the store URL: /t/<slug>" | có | trống → "Please enter a slug."; không khớp `^[a-z0-9]+(-[a-z0-9]+)*$` → "Use lowercase letters, numbers and hyphens only."; > 150 → "Slug must be 150 characters or fewer." |
| Style Code | input | có | trống → "Please enter a style code."; > 30 → "Style code must be 30 characters or fewer." |
| Subtitle | input, placeholder "Men's Shoes" | có | trống → "Please enter a subtitle."; > 100 → "Subtitle must be 100 characters or fewer." |
| Category | select | có | chưa chọn → "Please choose a category." |
| Gender | select: Men, Women, Unisex, Boys, Girls | có | chưa chọn → "Please choose a gender." |
| Description | textarea 6 dòng | có | trống → "Please enter a description." |

Slug tự sinh từ Name khi thêm mới: bỏ dấu, chữ thường, ký tự khác chữ / số thành "-", gộp "-" liên tiếp, cắt "-" đầu và cuối. Admin gõ vào ô Slug thì ngừng tự sinh. Khi sửa thì không tự sinh.

**Khối "Pricing"**:

| Label | Kiểu | Bắt buộc | Validate client |
|---|---|---|---|
| Price | input số, hậu tố "₫", hiển thị nhóm nghìn `2.500.000` | có | trống → "Please enter a price."; không phải số nguyên 1 → 100.000.000 → "Price must be between 1 ₫ and 100.000.000 ₫." |
| Sale Price | như trên, gợi ý "Leave empty if not on sale." | không | ≥ Price → "Sale price must be lower than the price." |
| Badge | select: None, Just In, Bestseller | không | — |

Có Sale Price hợp lệ thì dưới ô hiện "<n>% off" (cùng công thức làm tròn với cửa hàng).

**Khối "Sizes & Stock"**: bảng cột "Size (EU)" (input số bước 0.5) · "Stock" (input số nguyên) · nút xoá (aria-label "Remove size EU <x>"). Bảng sắp theo size tăng khi Save xong. Dưới bảng có nút **"Add Size"** (thêm dòng trống), **"Add Standard Sizes"** (thêm các size chuẩn theo Gender còn thiếu, tồn 0: Men / Unisex 13 size EU 38.5 → 47, Women 11 size EU 35.5 → 42, Boys / Girls 8 size EU 35.5 → 40; chưa chọn Gender thì nút bị khoá), và dòng tổng "Total stock: <n>".
Validate từng dòng: Size trống hoặc ngoài 16 → 50 hoặc không phải bội 0.5 → "Enter a size between 16 and 50 (steps of 0.5)."; Stock trống / âm / không nguyên / > 9999 → "Stock must be a whole number from 0 to 9999."; hai dòng trùng size → dòng sau báo "This size is already listed.". Không có size nào thì hiện dòng chữ "No sizes yet. Customers can't buy this product until you add sizes.".

**Khối "Images"** (chỉ mở khi đã lưu; trang new hiện "Save the product first to upload images."):
- Lưới thẻ ảnh vuông. Ảnh 1 có nhãn **"Cover"**. Mỗi thẻ có nút "Move left", "Move right" (khoá ở hai đầu) và "Delete image" (hộp `AlertDialog`: tiêu đề "Delete this image?", nút "Delete" / "Cancel").
- Nút **"Upload Image"** (input file ẩn, `accept="image/jpeg,image/png,image/webp"`), bên cạnh có đếm "<n>/5 images". Đủ 5 thì nút khoá và có chú thích "Maximum 5 images.". Đang tải thì nút đổi thành "Uploading…".
- Client chặn trước, không gửi request: sai loại → toast "Only JPG, PNG or WEBP images are allowed."; > 10MB → toast "File exceeds the allowed size (10MB)".
- Dòng gợi ý: "The first image is used on product cards. The second shows on hover.".

**Lưu và trạng thái**:
- Save: nút đổi "Saving…" và khoá. Thêm mới thành công → toast "Product created" → `/admin/products/<id>` (replace). Sửa → toast "Product saved". Lỗi slug / style code của server hiện dưới ô tương ứng. Lỗi khác thì toast hiện nguyên văn message.
- Publish → toast "Product published". Hide → hộp xác nhận (§3 A4) → toast "Product hidden". Lỗi (E2) thì toast hiện nguyên văn.
- Thao tác ảnh thành công: toast "Image uploaded" / "Images updated".
- Rời trang khi form có thay đổi chưa lưu: hộp "Discard unsaved changes?" ("Discard" / "Keep Editing"), dùng `useBlocker` của TanStack Router.
- `/admin/products/<id không có>`: "Product not found" + "Back to Products". Thiếu UPDATE: mọi input `readonly`, ẩn Save / Publish / Hide / nút ảnh, hiện dòng "You can view this product but not edit it.".

testid: `admin-product-form`, `admin-product-status`, `size-row` (mỗi dòng size), `product-image` (mỗi thẻ ảnh, `data-image-id`), `image-count`.

## 7. Việc backend + automation (Claude, phiên A)

### 7.1 Spec nghiệm thu (viết trước khi code)

1. **Mới** `api/ProductAdminApi.js`: `list(query)`, `get(id)` (`id === undefined` thì không gửi tham số), `update(body)`, `uploadImage(productId, { name, mimeType, buffer } | undefined)` (multipart qua `request.post(..., { multipart })`), `updateImages(productId, imageIds)`, `changeStatus(id, status)`. Thêm hàm tiện ích `createQaProduct(overrides)` (gọi update + 1 ảnh + publish tuỳ chọn). `api/index.js` thêm `productAdmin`.
2. **Mới** `data/product-admin.js`: `qaProduct(testInfo, overrides)` sinh body hợp lệ với slug / style code duy nhất (`qa-<tc>-<project>-<số ngẫu nhiên>`, `QA<4 số>-<3 số>`), tên bắt đầu bằng "QA ", category Football, gender Unisex. `ADULT_SIZES`, `WOMEN_SIZES`, `KIDS_SIZES` (khớp `ShoeSeedData`). `imageFile(kind)` trả buffer ảnh nhỏ thật (`png`, `jpg`, `webp` 1×1 viết sẵn bằng byte), `fakePng` (HTML đổi đuôi), `gif`, `svg`, `empty`, `big()` (webp hợp lệ đệm tới 10MB + 1 byte). **Mới** `data/product-admin-invalid.json` (TC-07).
3. Page object **mới**: `pages/AdminProductListPage.js` (`goto(query)`, `heading`, `addButton`, `search`, `categoryFilter`, `statusFilter`, `count`, `rows`, `row(name)` → `name`, `styleCode`, `price`, `stock`, `status`, `actions`; `clearFilters`, `emptyState`) và `pages/AdminProductFormPage.js` (`gotoNew()`, `goto(id)`, field theo nhãn §6.3, `fieldError(label)`, `sizeRows`, `sizeRow(label)`, `addSize`, `addStandardSizes`, `totalStock`, `images`, `uploadImage(file)`, `imageCount`, `moveLeft(i)`, `moveRight(i)`, `deleteImage(i)`, `save`, `publish`, `hide`, `confirmDialog`, `status`, `viewInStore`, `notFound`). `fixtures/index.js` thêm hai fixture `adminProductListPage`, `adminProductFormPage`. `AdminLayout` thêm `navItem("Products")`.
4. Spec:
   - `tests/api/quan-ly-giay.api.spec.js`: describe đọc (pha thường) TC-01 → TC-04; describe `quan-ly-giay ghi @stock` TC-05 → TC-15.
   - `tests/admin/quan-ly-giay.spec.js`: describe đọc TC-16 → TC-18; describe `@stock` TC-19 → TC-23. Chỉ chạy desktop (`test.skip(isMobile)`).
   - `tests/a11y/kiem-thu-giao-dien.spec.js`: thêm TC-24 (quét `/admin/products` và `/admin/products/1`).
   - Sản phẩm do test tạo luôn có tên "QA …", category Football, và **ẩn lại cuối test** (`finally`) để test `@stock` khác chạy song song không thấy chúng ở cửa hàng (§11 câu 5).
5. `check:tags`: mọi test có `@smoke` hoặc `@regression`.

### 7.2 Backend (module `business`, package `business.product`)

1. `entity/.../product/Product.java`: thêm `categoryName` (String), `imageCount` (Integer). Cả hai là cột JOIN / tính, không có trong bảng.
2. `ProductRepository`: `adminCondition(keyword, categoryId, status)` (chỉ tham chiếu `PRODUCT`), `adminList(…, pageable)` dùng `getListByCriteriaWithJoin` + `mergeFields(category.name as category_name, ảnh đầu as image_url, count ảnh as image_count, sum stock as total_stock)` (subquery tương quan theo kiểu hiện có của `ProductCatalogService`), `adminCount`, `adminGet(id)`, `existsSlug(slug, exceptId)`, `existsStyleCode(code, exceptId)`, `updateAdminFields(product)` (`updateByCondition` với đúng 10 cột + `UPDATED_TIME`), `updateStatus(id, status)`, `touch(id)`.
3. `ProductSizeRepository`: `listByProduct(productId)` (sắp theo `size_value`), `updateStock(id, stock)`, `deleteByIds(ids)`, insert theo lô. `ProductImageRepository`: `listByProduct`, `countByProduct`, `updateSortOrders(Map<id, order>)` (hai bước âm → dương), `deleteByIds`.
4. **Mới** `service/ProductAdminService extends BaseService<ProductRepository, Product, Integer>`: `list`, `get`, `upsert` (`@Transactional`, thứ tự kiểm §5.7, `syncSizes(productId, sizes, published)`), `uploadImage(productId, file)` (thứ tự §5.4, `FileStorageService.requireExtension / requireMaxSize(10MB) / verifySignature / putPublic`, key `products/<slug>/<UUID>.<ext>`, content-type theo đuôi), `updateImages` (`@Transactional`), `changeStatus` (`@Transactional`). Mọi thao tác ghi gọi `touch` hoặc đặt `updated_time`. `sizeLabelOf(BigDecimal)` dùng chung với `ShoeSeedData` (chuyển hàm thành `public static`).
5. **Mới** `controller/ProductAdminController extends BaseController`: `URI = "/product/"`, 6 endpoint §5, `checkPermission` đầu tiên theo bảng §2. Kiểm `JwtAuthenticationFilter` không coi `/product/list|get|update…` là công khai (chỉ `/product/public/**` công khai).
6. Unit test **mới** `ProductAdminServiceTest` (TC-25 → TC-28).

## 8. Việc frontend (Claude, phiên B)

1. `pnpm api:types` (sau khi backend chạy).
2. **Mới** `src/lib/types/product-admin.ts` (`AdminProduct`, `AdminProductImage`, `AdminProductSize`, `ProductStatus`, `ProductGender`, `ProductBadge`), `src/lib/axios/product-admin.ts` (6 hàm, upload dùng `FormData`), `src/lib/tanstack/options/product-admin.ts` (query key `["admin-products", …]`, invalidate list + detail sau mỗi mutation).
3. **Mới** `src/lib/slugify.ts` (§6.3) + `src/lib/product-sizes.ts` (size chuẩn theo gender, `sizeLabel(value)`).
4. Route **mới**: `src/routes/admin/products.index.tsx` (search params có validate: `keyword`, `categoryId`, `status`, `page`), `src/routes/admin/products.new.tsx`, `src/routes/admin/products.$id.tsx`. Bọc cả ba bằng `AdminPermissionGuard code="PRODUCT"`.
5. Component **mới** ở `src/components/admin/product/`: `columns.tsx`, `product-form.tsx` (react-hook-form + zod theo khuôn `components/form` hiện có), `size-stock-editor.tsx`, `image-manager.tsx`, `product-status-actions.tsx`, `product-status-badge.tsx`, `product-not-found.tsx`.
6. `admin-sidebar.tsx`: nhóm "Catalog" (§6.1).
7. Chữ giao diện đúng nguyên văn §6. Mọi phần tử tương tác có nhãn / aria-label như §6. testid §6.

Component shadcn dùng: có sẵn trong `components/ui/`: `button`, `input`, `textarea`, `select`, `card`, `badge`, `table`, `dropdown-menu`, `alert-dialog`, `field`, `label`, `skeleton`, `sonner`, `tooltip`, `empty`; cần `shadcn add`: `breadcrumb`.

## 9. Test case

API ở `automation/tests/api/quan-ly-giay.api.spec.js`, giao diện ở `automation/tests/admin/quan-ly-giay.spec.js`, JUnit ở `ProductAdminServiceTest.java`. "admin" / "noaccess" / "khach1" là token hoặc `storageState` có sẵn. Dữ liệu seed: Air Force 1 `id 1`, size EU 42 = `106`, EU 47 = `113` (tồn 0), 13 size, tổng tồn 240; sản phẩm ẩn `id 31` "Nike Air Max Plus Premium"; Football có 2 sản phẩm.
Pha: TC-01 → TC-04, TC-16 → TC-18 chạy ở **pha thường** (chỉ đọc). TC-05 → TC-15, TC-19 → TC-23 chạy ở **pha `@stock`**.

| ID | Loại | Mô tả | Tiền điều kiện | Bước | Kết quả mong đợi |
|---|---|---|---|---|---|
| TC-01 | api | Danh sách mặc định `@smoke` | admin, dữ liệu seed | `list()` | 200; `total` 31, `page` 1, 10 `items`; mỗi item có `categoryName` khác null, `imageCount` 5, `imageUrl` kết thúc `/1.webp`, `totalStock` = tổng tồn theo `products.json`, `images` / `sizes` null; thứ tự `updatedTime` giảm dần (bằng nhau thì `id` giảm) |
| TC-02 | api | Lọc + phân trang (data-driven) | admin | 7 ca: `keyword "air force"`; `keyword "cw2288"`; `keyword "  AIR FORCE  "`; `status HIDDEN`; `categoryId 5`; `categoryId 1, status PUBLISHED, limit 5, page 3`; `keyword "zzz"` | lần lượt: 1 item `id 1`; 1 item `id 1`; 1 item `id 1`; 1 item `id 31` "Nike Air Max Plus Premium"; `total` 2 (2 sản phẩm Football); `total` 12 (Lifestyle có 13, trừ 1 ẩn), `page` 3, 2 item; `total` 0, `items` [] |
| TC-03 | api | Xem chi tiết | admin | `get(1)`; `get(31)`; `get(999999)`; `get()` | `get(1)`: 5 `images` theo `sortOrder` 1..5, 13 `sizes` theo `sizeValue` tăng, size `113` "EU 47" `stock` 0, `categoryName` "Lifestyle", `totalStock` 240; `get(31)` (ẩn): 200, `status` "HIDDEN"; 999999: 404 "Not found"; không tham số: 400 "Missing required parameter: id" |
| TC-04 | api | Quyền | — | Mỗi endpoint §5.1 → 5.6 gọi bằng noaccess, khach1, không token; `update` không id + `update` có id bằng noaccess | noaccess / khach1: 403 đúng message theo hành động (list / get → VIEW, update không id → ADD, có id → UPDATE, image/upload / image/update / change-status → UPDATE); không token: 401 "Please sign in"; dữ liệu `get(1)` không đổi |
| TC-05 | api | Thêm sản phẩm + field server quản `@smoke` | admin | `update(qaProduct)` có `sizes [{42,10},{43,10},{40.5,0}]` kèm `"id":0, "status":"PUBLISHED", "createdTime":"2020-01-01T00:00:00", "imageCount":9, "totalStock":999`, size `{"id":106,"sizeLabel":"XX"}`; `GET /product/public/get?slug=<slug>` | 200; `id` > 31; `status` "DRAFT"; `createdTime` = `updatedTime`, trong vòng 1 phút so với giờ hiện tại; `images` []; `imageCount` 0; `imageUrl` null; `totalStock` 20; `sizes` 3 dòng theo thứ tự EU 40.5, EU 42, EU 43, `sizeLabel` do server sinh, không có `id` 106; `get(id)` trả giống hệt; public get: 404 "Product not found" (nháp không lên cửa hàng) |
| TC-06 | api | Chuẩn hoá chuỗi + giá giảm 0 | admin | thêm với `name "  QA Trim  "`, `slug " qa-trim-<n> "`, `salePrice 0`, `badge ""` | `name` "QA Trim", slug đã trim, `salePrice` null, `badge` null |
| TC-07 | api | Lỗi nghiệp vụ của `update` (data-driven `product-admin-invalid.json`) | admin; sản phẩm QA `P` (draft) | 13 ca: thêm với slug "nike-air-force-1-07"; slug "NIKE-AIR-FORCE-1-07"; style code "CW2288-111"; style code "cw2288-111"; `categoryId 99`; `salePrice` = `price`; `salePrice` > `price`; `sizes [{42,1},{42,5}]`; sửa `P` với `id 999999`; body `"abc"`; `image/update` và `change-status` với body `"abc"`; cuối cùng thêm với `name null` | 400 lần lượt: "This slug is already in use." × 2; "This style code is already in use." × 2; "Category not found."; "Sale price must be lower than the price." × 2; "Each size can only appear once."; 404 "Not found"; 400 "Malformed request body" × 3; `name null`: 400 "Invalid request"; sau các ca `list({keyword:"QA"})` không có dòng mới nào ngoài `P` |
| TC-08 | api | Sửa thông tin + đồng bộ size giữ id | admin; QA `P` có size EU 40, 41, 42 (tồn 5) | `update` `P` với tên mới, slug của chính nó, `sizes [{41,7},{42,0},{44,3}]`; rồi `update` `P` không có khoá `sizes`; rồi `update` `P` với `slug` của QA khác | lần 1: 200; EU 40 bị xoá; EU 41 giữ **nguyên `id`**, `stock` 7; EU 42 giữ id, `stock` 0; EU 44 id mới; `totalStock` 10; `updatedTime` > lần trước; slug của chính nó không báo trùng; lần 2: size không đổi; lần 3: 400 "This slug is already in use." |
| TC-09 | api | Xuất bản / ẩn và ảnh hưởng ra cửa hàng | admin; QA `P` draft, chưa ảnh, chưa size | `change-status PUBLISHED`; thêm size EU 42 (tồn 2) → `PUBLISHED`; tải 1 ảnh → `PUBLISHED`; public `get` + `list?q=<tên>` + `cart/public/check [{sizeId EU42, 1}]`; `change-status HIDDEN`; lặp lại 3 lời gọi công khai; `change-status DRAFT`; `change-status "abc"`; `change-status` `id 999999`; `HIDDEN` lần hai | lần 1: 400 "Add at least one image before publishing."; lần 2: 400 "Add at least one image before publishing."; lần 3: 200 `PUBLISHED`; công khai: get 200 (giá, 1 size), list có `P`, cart `AVAILABLE`; sau Hide: get 404 "Product not found", list không có `P`, cart `UNAVAILABLE`; DRAFT và "abc": 400 "Invalid status."; 999999: 404 "Not found"; Hide lần hai: 200, `updatedTime` không đổi |
| TC-10 | api | Thiếu size khi xuất bản + chặn xoá hết khi đang bán | admin; QA `P` có 1 ảnh, chưa size | `PUBLISHED`; thêm size → `PUBLISHED`; `update` `sizes []`; `updateImages(P, [])`; `HIDDEN`; `update sizes []` | 400 "Add at least one size before publishing."; 200; 400 "A published product needs at least one size."; 400 "A published product needs at least one image."; 200; 200, `sizes` [] (đã ẩn thì cho xoá hết) |
| TC-11 | api | Tải ảnh thành công + giới hạn 5 | admin; QA `P` | tải lần lượt `png`, `jpg`, `webp`, `png`, `webp`; `GET` url ảnh 1; tải ảnh thứ 6 | mỗi lần 200, danh sách dài 1..5, ảnh mới ở cuối, `sortOrder` 1..n; url chứa `/products/<slug>/` và kết thúc `.png` / `.jpg` / `.webp`; GET ảnh: 200, `content-type` `image/png`; `get(P).imageUrl` = url ảnh 1, `imageCount` 5; ảnh thứ 6: 400 "A product can have up to 5 images." |
| TC-12 | api | Lỗi tải ảnh (data-driven) | admin; QA `P` (0 ảnh) | không có phần `file`; file 0 byte `.png`; `.gif` thật; `.svg`; HTML đổi tên `.png`; webp 10MB + 1 byte; `productId 999999` với png hợp lệ; khach1 tải png hợp lệ | 400 "Please choose an image." × 2; 415 "Only JPG, PNG or WEBP images are allowed." × 2; 415 "File content doesn't match the .png format"; 413 "File exceeds the allowed size (10MB)"; 404 "Not found"; 403 "… Action: UPDATE"; sau cùng `get(P).imageCount` 0 |
| TC-13 | api | Sắp xếp + xoá ảnh | admin; QA `P` có ảnh a, b, c | `updateImages(P, [c, a])`; `updateImages(P, [a, x])` (x là ảnh của sản phẩm 1); `updateImages(P, [a, a])`; `updateImages(999999, [a])` | lần 1: 200, 2 ảnh, thứ tự c (1), a (2), b không còn; `get(P).imageUrl` = url của c; lần 2, 3: 400 "Image list doesn't match this product."; ảnh của sản phẩm 1 vẫn đủ 5; 999999: 404 "Not found" |
| TC-14 | api | Sửa tồn kho sản phẩm seed → cửa hàng + giỏ | admin; `setStock(106, 20)` | `get(1)`; `update` sản phẩm 1 (giữ mọi field, size EU 42 `stock 0`); public get Air Force 1; `cart/public/check [{106,1}]`; khôi phục `stock 20` | size EU 42 vẫn `id 106`, `stock` 0; public: EU 42 `stock` 0; cart: `OUT_OF_STOCK`; sau khôi phục `totalStock` 240 |
| TC-15 | api | Sửa giá không đổi đơn đã đặt | khach1, admin; `setStock(2405, 20)` | khach1 `create` đơn `[{2405,1}]`; admin `update` sản phẩm 24 `salePrice 2999000`; khach1 `get(code)`; public get sản phẩm 24; admin khôi phục `salePrice null` | đơn: `unitPrice` 3669000, `total` 3699000 (không đổi); public: `salePrice` 2999000 |
| TC-16 | e2e | Danh sách, tìm, lọc trên URL `@smoke` | storageState admin | `/admin` → sidebar "Products"; gõ "air force"; F5; xoá ô tìm, chọn Status "Hidden"; chọn lại "All statuses", Category "Football"; trang 1 → bấm trang 2 khi chưa lọc | sidebar có nhóm "Catalog" / "Products"; URL `/admin/products`, `<title>` "Products \| Nike Admin", H1 "Products", `admin-product-count` "31 products", 10 `admin-product-row`; tìm: URL có `keyword=air+force` (hoặc `%20`), 1 dòng "Nike Air Force 1 '07" / "CW2288-111" / "Lifestyle" / "Men" / "2.929.000 ₫" / "Published"; sau F5 vẫn 1 dòng; Hidden: 1 dòng "Nike Air Max Plus Premium" badge "Hidden"; Football: "2 products"; trang 2: 10 dòng khác trang 1 |
| TC-17 | e2e | Quyền trên giao diện | storageState noaccess | mở `/admin`; mở thẳng `/admin/products` và `/admin/products/1` | sidebar không có "Products" lẫn "Catalog"; hai trang hiện "You don't have permission to view this page."; không có request `GET …/product/list` nào trả 200 |
| TC-18 | e2e | Xem form sản phẩm có sẵn | admin | bấm "Nike Air Force 1 '07" trong bảng; `/admin/products/999999` | `/admin/products/1`, H1 "Nike Air Force 1 '07", badge "Published"; Name / Slug / Style Code / Subtitle / Category "Lifestyle" / Gender "Men" / Price "2.929.000" / Badge "Bestseller" đúng seed; 13 `size-row`, dòng EU 47 Stock "0"; "Total stock: 240"; 5 `product-image`, ảnh 1 có "Cover"; `image-count` "5/5 images", "Upload Image" bị khoá; 999999: "Product not found" + "Back to Products" |
| TC-19 | e2e | Thêm → tải ảnh → xuất bản → xem ở cửa hàng → ẩn `@smoke` | admin | luồng chính §3 bước 2 → 6 (tên QA ngẫu nhiên, Gender "Unisex", Category "Football", 2 size có tồn 10, 2 ảnh `data/` png + webp); mở "View in Store"; về form bấm "Hide" → xác nhận; mở lại `/t/<slug>` | Slug tự sinh đúng `slugify(tên)`; "Add Standard Sizes" thêm 13 dòng; toast "Product created", URL `/admin/products/<id>`, badge "Draft"; "2/5 images"; toast "Product published", badge "Published"; tab mới `/t/<slug>`: tên, "2.500.000 ₫", 2 size bấm được, 11 size mờ; sau Hide: toast "Product hidden", badge "Hidden"; `/t/<slug>` "Product Not Found" |
| TC-20 | e2e | Validate form (client + server) | admin | `/admin/products/new`, bấm Save khi trống; nhập Slug "Bad Slug"; Sale Price ≥ Price; thêm 2 dòng size 42; size 42.3; stock -1; sửa hết cho hợp lệ nhưng Style Code "CW2288-111" rồi Save | 8 lỗi đúng nguyên văn §6.3 (Name, Slug, Style Code, Subtitle, Category, Gender, Description, Price) và không có request `update`; "Use lowercase letters, numbers and hyphens only."; "Sale price must be lower than the price."; "This size is already listed."; "Enter a size between 16 and 50 (steps of 0.5)."; "Stock must be a whole number from 0 to 9999."; server: dưới Style Code "This style code is already in use.", URL vẫn `/admin/products/new`, dữ liệu đã nhập còn nguyên |
| TC-21 | e2e | Sửa tồn kho sản phẩm có sẵn | admin; `setStock(106, 20)` | `/admin/products/1` đổi EU 42 Stock "0", Save; mở `/t/nike-air-force-1-07`; khôi phục 20 qua API | toast "Product saved"; "Total stock: 220"; ở trang chi tiết nút size "EU 42" bị khoá (`disabled`, radio hết hàng như plan chi-tiet-giay); request `update` có `sizes` 13 dòng |
| TC-22 | e2e | Quản lý ảnh | admin; QA `P` (API) có 3 ảnh a, b, c | "Move right" ảnh 1; "Delete image" ảnh 3 → "Cancel"; "Delete image" ảnh 3 → "Delete"; tải 3 ảnh để đủ 5; chọn file `.gif`; xoá hết ảnh khi `P` đang Published | sau move: thứ tự b, a, c, "Cover" ở b, toast "Images updated"; Cancel: vẫn 3; Delete: còn b, a, "2/5 images"; đủ 5: "5/5 images", "Upload Image" khoá, "Maximum 5 images."; `.gif`: toast "Only JPG, PNG or WEBP images are allowed." và không có request upload; xoá ảnh cuối khi Published: toast "A published product needs at least one image.", ảnh vẫn còn |
| TC-23 | e2e | Rời trang khi chưa lưu + lỗi xuất bản | admin; QA `P` draft chưa ảnh | đổi Name rồi bấm sidebar "Products" → "Keep Editing" → bấm lại → "Discard"; mở `P`, bấm "Publish" | hộp "Discard unsaved changes?"; Keep Editing: vẫn ở form, Name giữ giá trị đã sửa; Discard: về `/admin/products`; Publish: toast "Add at least one image before publishing.", badge vẫn "Draft" |
| TC-24 | e2e | a11y trang quản trị (bổ sung `kiem-thu-giao-dien`) | admin; chromium | quét axe WCAG 2.1 AA `/admin/products` và `/admin/products/1` | không có vi phạm mới ngoài `a11y-known.json` |
| TC-25 | unit | `upsert` thêm: field server ghi đè + thứ tự kiểm | mock repository | thêm với `status PUBLISHED`, `createdTime` cũ; các ca trùng slug / style code / category / giá giảm / size trùng | `status` DRAFT, thời gian = `now` của clock giả; mỗi ca lỗi ném đúng message §5.7 theo đúng thứ tự, không gọi insert |
| TC-26 | unit | `syncSizes` | mock | size cũ {40:a, 41:b, 42:c}, gửi {41:7, 42:0, 44:3}; gửi null; gửi [] khi published / hidden | update stock b, c; insert 44; delete a; null → không gọi gì; [] published → lỗi; [] hidden → delete cả 3 |
| TC-27 | unit | `changeStatus` | mock | thiếu ảnh; có ảnh thiếu size; đủ; cùng trạng thái; `DRAFT` | đúng message; đủ → updateStatus; cùng trạng thái → không ghi; DRAFT → "Invalid status." |
| TC-28 | unit | `uploadImage` / `updateImages` | mock `FileStorageService` | đủ 5 ảnh; file rỗng; đuôi sai; reorder [c, a]; id lạ; trùng id | lỗi theo thứ tự §5.4 và không gọi `putPublic`; reorder → sortOrder c 1, a 2, delete b; id lạ / trùng → "Image list doesn't match this product." |

## 10. Tiêu chí hoàn thành

- [x] Mọi TC ở §9 pass (api + e2e trên chromium, firefox, webkit ở hai pha; unit)
- [x] `mvn test`, `pnpm build`, `pnpm lint` (frontend + automation), `pnpm check:tags` xanh
- [x] Smoke `api` + `chromium` xanh (bước 7 của /cook)
- [x] Có `docs/chuc-nang/quan-ly-giay.md`

## 11. Rủi ro / câu hỏi mở

1. **Không có xoá sản phẩm**: đề xuất chỉ "Hide", vì sản phẩm đã có trong đơn thì xoá sẽ mất liên kết (đơn vẫn còn bản chụp). Bạn có muốn thêm "Delete" chỉ cho sản phẩm **Draft** không? Nếu thêm thì cần endpoint thứ 7 `POST /product/delete/{id}` (DELETE).
2. **Tồn kho ghi tuyệt đối**: form gửi số tồn admin thấy lúc mở trang. Nếu có khách đặt hàng giữa lúc mở và lúc Save, số khách vừa trừ sẽ bị ghi đè. Đồ án chấp nhận cách này và ghi vào tài liệu. Muốn chặt hơn thì đổi sang gửi "chênh lệch", nhưng sẽ phức tạp hơn.
3. Sắp xếp ảnh bằng nút ← → (dễ test, dùng được bằng bàn phím) thay cho kéo-thả. Bạn đồng ý không?
4. Xoá ảnh không xoá object trên MinIO, nên bucket có thể còn ảnh rác. Chấp nhận được với đồ án chạy local.
5. **Test song song ở pha `@stock`**: lúc TC-09 / TC-19 đang xuất bản, sản phẩm QA tạm thời có ở `/w`. Spec `@stock` khác đếm tổng sản phẩm trên `/w` cùng lúc thì có thể lệch. Cách xử lý: QA luôn thuộc Football / Unisex và ẩn lại trong `finally`. Khi cook sẽ rà các spec `@stock` hiện có (`e2e-flows`, `dat-hang`) xem có đếm tổng hay không; có thì ghi §12 và cô lập.
6. Badge "Bestseller" / "Just In" vẫn đặt tay, không tự tính theo số bán. Bạn đồng ý không?

## 12. Nhật ký thực hiện (do /cook và /doc-chuc-nang ghi — nối các phiên A/B/C)

| Thời điểm | Sự kiện |
|---|---|
| 2026-12-01 | Lập plan (draft) |
| 2026-12-01 | Người dùng duyệt → approved. §11 theo đề xuất mặc định của plan |
| 2026-12-01 | Phiên A bước 0–1: status `in-progress`, `plan/README.md` cập nhật. File bẩn có sẵn trước phiên: `M CLAUDE.md`, `M plan/README.md`, `?? plan/don-cua-toi.md`, `?? plan/quan-ly-giay.md`, `?? plan/yeu-thich.md`. Docker mysql / minio chạy, backend :9500 sống |
| 2026-12-01 | Bước 2 viết spec trước khi code: `api/ProductAdminApi.js` (+ `productAdmin` ở `api/index.js`), `data/product-admin.js`, `data/product-admin-invalid.json`, `pages/AdminProductListPage.js`, `pages/AdminProductFormPage.js`, fixture `adminProductListPage` / `adminProductFormPage`, `AdminLayout.navItem` + `navGroup`, `tests/api/quan-ly-giay.api.spec.js` (TC-01 → TC-15: 21 test sau khi TC-02 tách 7 ca), `tests/admin/quan-ly-giay.spec.js` (TC-16 → TC-23), TC-24 ở `tests/a11y/kiem-thu-giao-dien.spec.js`. `pnpm check:tags` 0 lỗi, `pnpm lint` 0 error, `--list` nạp được. Page object + spec UI chưa chạy được (frontend ở phiên B): locator viết theo §6, có thể chỉnh khi code FE |
| 2026-12-01 | Lệch plan (spec, không đổi §5 / §6): (1) TC-24 a11y đặt ID **TC-41** vì `TC-24` đã dùng cho giỏ hàng trong cùng file (check-tags cấm trùng ID); chỉ chạy chromium (`test.skip` mobile). (2) TC-14 dùng sản phẩm 27 `air-jordan-mule` (size EU 42), TC-15 dùng sản phẩm 26 `air-jordan-1-low-se-lola-bunny` (EU 42) thay vì sản phẩm 1 / 24: sản phẩm 1 và 24 đang được `dat-hang` (api + UI, pha `@stock`) đặt tồn kho / đặt đơn song song, ghi đè size hoặc đổi giá sẽ làm chúng chập chờn (vd dat-hang TC-03 khẳng định giá 3.669.000 của sản phẩm 24). 26 / 27 không test `@stock` nào khác dùng. (3) TC-21 (UI) dùng sản phẩm theo làn (chromium `caitlin-1-midnight-fever`, firefox `nike-st-dynamite-werewolf`, webkit `nike-v5-rnr`), size EU 38, thay vì sản phẩm 1 / size 106, vì ba trình duyệt cùng sửa một sản phẩm thì tồn "ghi tuyệt đối" (§11 câu 2) giẫm lên nhau. (4) TC-22: thử file `.gif` khi còn 2 ảnh (trước khi đủ 5) vì lúc đủ 5 ảnh nút tải bị khoá; phần "xoá ảnh cuối khi Published" dùng thêm một sản phẩm QA đã Published có 1 ảnh |
| 2026-12-01 | §11 câu 5 đã rà: các spec `@stock` hiện có (`dat-hang`, `e2e-flows`, `network` TC-13, a11y TC-27, visual TC-10) không đếm tổng sản phẩm ở `/w` hay danh sách "Just In"; chỉ tìm theo `q` hoặc vào `/t/<slug>`. Các spec đếm `/w` (`network` TC-xx, `product-list`) nằm ở pha thường. Sản phẩm QA vẫn thuộc Football, tên "QA …" và được ẩn lại trong `afterEach` → không cần cô lập thêm |
| 2026-12-01 | Bước 3 backend (không migration): `Product` thêm `categoryName`, `imageCount` (`@JsonInclude NON_NULL` để các API công khai không đổi shape); `ProductImage` thêm `imageIds` (NON_NULL) làm body của `image/update` (không tạo DTO); `ProductRepository` (`adminCondition`, `adminList`, `adminCount`, `adminGet`, `existsSlug`, `existsStyleCode`, `updateAdminFields`, `updateStatus`, `touch`; tách `firstImageUrl()` dùng chung với `cardFields`), `ProductSizeRepository.deleteByIds`, `ProductImageRepository` (`countByProduct`, `deleteByIds`, `reorder` đảo dấu rồi gán lại, viết tay một câu UPDATE `sort_order = -sort_order`), `ProductAdminService` (có constructor nhận `Clock` cho unit test; `createdTime`/`updatedTime` cắt tới giây), `ProductAdminController` (6 endpoint, `checkPermission` đầu tiên). Lệch nhỏ so §7.2: `touch(id, now)` và `updateStatus(id, status, now)` nhận thời gian từ service (clock giả được), `reorder(productId, orderedIds)` thay `updateSortOrders(Map)` |
| 2026-12-01 | Bước 4: `ProductAdminServiceTest` (TC-25 → TC-28, 9 test) xanh; `mvn -q "-Djooq.codegen.skip=true" -pl business -am test` xanh (62 test, 0 lỗi). Restart backend: "backend sẵn sàng". API `quan-ly-giay.api.spec.js`: pha thường 10/10, pha `@stock` (`E2E_STOCK=1`) 11/11 (không phải sửa code sau lần chạy đầu). Chạy lại cả nhóm `pnpm test:api` (hai pha): pha thường 140/140, pha stock 27/27 → các lát cũ không vỡ |
| 2026-12-01 | **phiên A xong** — phiên B: `pnpm api:types`, code FE §8 (3 route, `components/admin/product/*`, sidebar nhóm "Catalog"), rồi chạy UI TC-16 → TC-23 + TC-41 (a11y). Lưu ý cho FE: (a) page object `AdminProductListPage` / `AdminProductFormPage` giả định Radix Select = `combobox` có tên là label, lỗi field = `[data-slot="field-error"]` trong `[data-slot="field"]`, dòng size nhận ra bằng nút "Remove size EU <x>", input file ẩn `input[type=file]`, cột bảng theo thứ tự §6.2; (b) TC-16 → TC-23 tự `test.skip` trên mobile |
| 2026-12-01 | Phiên B bước 5–6 (frontend): `pnpm api:types` khớp §5 (Product có `categoryName`, `imageCount`; ProductImage có `imageIds`). Mới: `lib/types/product-admin.ts`, `lib/axios/product-admin.ts`, `lib/tanstack/options/product-admin.ts` (invalidate `["admin-products"]` + `["products"]` của cửa hàng; `silentError` cho 2 lỗi slug / style code vì đã hiện dưới ô), `lib/slugify.ts`, `lib/product-sizes.ts`, `lib/admin-product-search.ts` (zod `validateSearch` + nhớ bộ lọc cho Cancel / breadcrumb), 3 route `admin/products.{index,new,$id}.tsx` (bọc `AdminPermissionGuard code="PRODUCT"`; `/new` thêm kiểm ADD), `components/admin/product/*` (`columns`, `product-list`, `product-form`, `product-schema`, `size-stock-editor`, `image-manager`, `product-status-actions` kèm `HideProductDialog`, `product-status-badge`, `product-not-found`), sidebar nhóm "Catalog". `shadcn add breadcrumb` (lệnh cài nhầm package npm `cn` và import `"cn"`: đã gỡ package bằng `pnpm remove cn`, sửa import về `@/lib/utils`). `pnpm build` xanh, `pnpm lint` 0 error (1 warning cũ ở `data-table-advanced.tsx`) |
| 2026-12-01 | Lệch cách làm so §8 (không đổi §5 / §6): (1) form dùng `useState` + zod `safeParse` (khuôn `FormDialog` của AGENTS.md) thay cho "react-hook-form" vì dự án không cài thư viện đó; lỗi hiện sau lần Save đầu rồi cập nhật theo từng lần gõ, ô đầu tiên lỗi được focus. (2) Bảng danh sách không dùng `DataTableAdvanced` (nó không có nút trang theo số, ô lọc ẩn mặc định, không gắn testid dòng) mà tự ghép `useReactTable` + `Table` + `TableSearchFilter`; `TableSearchFilter` thêm prop tuỳ chọn `hideClear` để trạng thái rỗng chỉ có một nút "Clear Filters". (3) Chặn file sai loại / quá lớn ở client dùng `toast.error` ngay trong `image-manager` (không phải mutation nên không có `meta`). (4) Badge "Published" dùng `bg-emerald-700` (emerald-600 trượt axe color-contrast 3.8:1) |
| 2026-12-01 | Sửa spec (spec sai so với plan / lát khác, không phải để xanh): (1) TC-18 mở `/admin/products?keyword=air force` trước khi bấm tên "Nike Air Force 1 '07": bảng sắp `updated_time DESC, id DESC` (§5.1) nên sản phẩm id 1 nằm ở trang 4, không có ở trang 1. (2) TC-19 và TC-21: ô size hết hàng ở trang chi tiết là radio `disabled` (plan chi-tiet-giay §6.4 mục 7, TC-10 / TC-13 của lát đó), không có `aria-disabled` như câu chữ của TC-21 trong §9 → đổi `[aria-disabled="true"]` / `toHaveAttribute('aria-disabled')` thành `[disabled]` / `toBeDisabled()` |
| 2026-12-01 | Bước 7 E2E chromium: `tests/admin/quan-ly-giay.spec.js` pha thường 3/3 (TC-16, 17, 18) + pha `@stock` 5/5 (TC-19 → 23) xanh; TC-41 a11y (`/admin/products` + `/admin/products/1`) xanh sau khi đổi màu badge. Chạy lại toàn bộ lát một lần: xanh. Smoke `api` + `chromium`: pha thường 47/48 + 5 skipped, pha stock 9/9; **1 đỏ không thuộc lát này**: `tests/favorites/yeu-thich.spec.js` TC-07 (frontend lát `yeu-thich` chưa làm, phiên B của lát đó chưa chạy). Chạy `--headed` `E2E_SLOWMO=400` (pha thường 3 + `@stock` 5): xanh, ảnh tài liệu ở `docs/chuc-nang/img/quan-ly-giay/01…08`. `pnpm lint` + `pnpm check:tags` của automation: 0 lỗi |
| 2026-12-01 | **phiên B xong** — `/clear` rồi `/doc-chuc-nang quan-ly-giay`. Còn mở: `plan/quan-ly-giay.md` §9 TC-21 còn chữ "`aria-disabled`" (thực tế `disabled`, xem dòng sửa spec); `frontend/src/lib/types/api.gen.ts` + `routeTree.gen.ts` đã sinh lại, có lẫn phần của lát `yeu-thich` |
| 2026-12-01 | Sửa chữ §9 TC-21: `aria-disabled` → `disabled` cho khớp ô size hết hàng (radio `disabled`, plan chi-tiet-giay) và spec đã sửa ở phiên B |
| 2026-12-01 | **phiên C xong**: `docs/chuc-nang/quan-ly-giay.md` (8 ảnh), plan `status: done`, `plan/README.md` → done. Gộp một PR với lát `yeu-thich` theo yêu cầu người dùng (branch `feature/quan-ly-giay-yeu-thich`, hai commit mỗi lát một commit). `pnpm check:tags` 1187 test 0 lỗi, `pnpm lint` (automation) 0 lỗi. Ghi chú: phiên B chỉ chạy chromium + smoke (api + chromium); firefox / webkit / mobile do `pnpm test` định kỳ của người dùng |
