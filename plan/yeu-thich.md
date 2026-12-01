---
title: Yêu thích — nút "Favourite" ở trang chi tiết và giỏ, trang /favorites, khối "Favourites" ở giỏ
slug: yeu-thich
status: done   # draft → approved → in-progress → done | blocked
dot: plan/thiet-ke-giay.md §1 (Yêu thích), §4 bảng `favorite`, §5 "Yêu thích", §9 lát 2.1; plan/ui-nike/README.md "Trang chi tiết" mục 7 + "Giỏ hàng" (nút ♡ ở dòng, khối Favourites); plan/gio-hang.md §11 câu 9 (phần để lát này)
module_be: business       # package mới business.favorite (FavoriteController / Service / Repository)
resource_code: —          # API của khách đã đăng nhập, chỉ thấy yêu thích của mình; không thêm resource
created: 2026-12-01
approved: 2026-12-01
---

# Yêu thích

## 1. Mục tiêu và phạm vi

Khách đã đăng nhập bấm **"Favourite ♡"** ở trang chi tiết giày (hoặc ♡ ở dòng giỏ hàng) để lưu giày vào danh sách yêu thích. Bấm lại thì bỏ lưu. Danh sách nằm ở **`/favorites`** (icon ♡ trên header) và ở khối "Favourites" cuối trang giỏ. Khách chưa đăng nhập bấm ♡ thì sang `/signin`; đăng nhập xong quay lại đúng trang và giày vừa bấm **tự được thêm**.
Chữ giao diện dùng chính tả Anh-Anh **"Favourite(s)"** như nike.com/vn và như header / menu mobile đang có ("Favourites"). URL và API giữ `favorites` / `favorite`.

| Có làm | Không làm (để plan khác) |
|---|---|
| Migration `V<n>`: bảng `favorite` (unique `user_id + product_id`) | Nút ♡ trên thẻ sản phẩm ở `/w`, trang chủ, "You Might Also Like" (nike.com không có; §11 câu 1) |
| `GET /favorite/my-list`, `POST /favorite/add`, `POST /favorite/remove` (thêm / bỏ đều không lỗi khi gọi lặp) | Yêu thích cho khách chưa đăng nhập lưu ở trình duyệt (bắt đăng nhập như nike.com) |
| Nút "Favourite" / "Favourited" ở `/t/$slug`; nút ♡ ở mỗi dòng `/cart`; trang `/favorites` (lưới thẻ, bỏ yêu thích, rỗng); khối "Favourites" cuối `/cart` | Chọn size + "Add to Bag" ngay trên trang yêu thích (bấm thẻ sang trang chi tiết; §11 câu 3) |
| Chưa đăng nhập: bấm ♡ → `/signin?redirect=…`, quay lại thì tự thêm; `/favorites` bắt đăng nhập | Chia sẻ danh sách, giới hạn số lượng |
| Giày bị ẩn / chuyển nháp thì không hiện trong danh sách (dòng vẫn giữ, xuất bản lại thì hiện lại) | |
| `automation/`: `FavoriteApi`, `FavoritesPage`, cập nhật `ProductDetailPage` / `CartPage`; test mạng lỗi (`@mock`); quét a11y `/favorites` | |

## 2. Tác nhân và phân quyền

| Tác nhân | Quyền | Ghi chú |
|---|---|---|
| Người đã đăng nhập (mọi chức vụ) | `my-list`, `add`, `remove` trên yêu thích của mình | Chỉ cần token, không `checkPermission`. `user_id` luôn lấy từ token, không bao giờ lấy từ body |
| Chưa đăng nhập | — | API 401 "Please sign in". Giao diện: nút ♡ dẫn sang `/signin`; `/favorites` → `/signin?redirect=/favorites` |

## 3. Luồng nghiệp vụ

**Luồng chính**
1. Khách đã đăng nhập mở `/t/nike-air-force-1-07`. Dưới "Add to Bag" là nút viền **"Favourite ♡"** (`aria-pressed="false"`).
2. Bấm → nút đổi ngay thành **"Favourited ♥"** (tim tô đen, `aria-pressed="true"`, cập nhật lạc quan). Đồng thời gửi `POST /favorite/add {productId: 1}`.
3. Bấm icon ♡ trên header → `/favorites`: H1 "Favourites", lưới thẻ, mục mới thêm đứng đầu. Thẻ giống thẻ ở `/w` (ảnh, tên, phụ đề, giá), góc ảnh có nút tim đen "Remove from Favourites".
4. Bấm tim trên thẻ → thẻ biến mất, gửi `POST /favorite/remove {productId: 1}`.

**Luồng thay thế**
- A1 (chưa đăng nhập): bấm "Favourite" → FE ghi `sessionStorage["nike.pendingFavorite"] = productId` → `/signin?redirect=/t/nike-air-force-1-07` → đăng nhập → quay lại trang. Lúc này FE đọc khoá, gọi `add`, xoá khoá. Nút hiện "Favourited".
- A2 (giỏ hàng): mỗi dòng có nút tròn ♡ (aria-label "Add <tên> to Favourites" / "Remove <tên> from Favourites"), bật / tắt như A1 và luồng chính. Dòng vẫn ở trong giỏ.
- A3 (khối "Favourites" cuối `/cart`): chưa đăng nhập thì hiện "Want to view your favourites? Join Us or Sign In" (link sang `/signin?redirect=/cart`). Đã đăng nhập thì hiện dải thẻ yêu thích (dùng lại `ProductRail`). Danh sách trống thì hiện "There are no items saved to your favourites.".
- A4 (giày bị ẩn sau khi đã thích): không có trong `my-list`. Quản trị xuất bản lại thì hiện lại, thời điểm thích giữ nguyên.

**Ngoại lệ**
- E1: `add` / `remove` lỗi (mạng, 5xx) → nút / thẻ trở về trạng thái cũ, toast "Couldn't update your favourites. Please try again.".
- E2: `add` trả 404 (giày vừa bị ẩn) → trở lại trạng thái cũ, toast "This product is no longer available.".
- E3: token hết hạn giữa chừng → interceptor refresh có sẵn lo. Refresh hỏng thì về `/signin` như các trang khác.
- E4: tải `/favorites` lỗi → "Couldn't load your favourites." + "Try Again".

```mermaid
sequenceDiagram
  actor K as Khách
  participant FE as /t/$slug
  participant BE as FavoriteService
  participant DB as MySQL
  K->>FE: Favourite ♡
  FE->>FE: đổi ngay sang "Favourited" (lạc quan)
  FE->>BE: POST /favorite/add {productId}
  BE->>DB: product PUBLISHED? không: 404
  BE->>DB: INSERT IGNORE favorite (user_id, product_id, now)
  BE-->>FE: { productId, createdTime }
  Note over FE: lỗi → trả nút về cũ + toast
```

## 4. Cơ sở dữ liệu

Migration: `V<n>__favorite.sql`, với `n` là số tiếp theo lúc cook (xem `don-cua-toi` §11 câu 5).

| Bảng | Cột | Kiểu | Ràng buộc / ghi chú |
|---|---|---|---|
| `favorite` | `id` | INT AUTO_INCREMENT PK | Có `id` để repository theo khuôn `AbsMysqlRepository` (thiết kế tổng ghi PK ghép; đổi sang `id` + unique, cùng ý nghĩa) |
| | `user_id` | INT NOT NULL | FK `user_app(id)` ON DELETE CASCADE |
| | `product_id` | INT NOT NULL | FK `product(id)` ON DELETE CASCADE |
| | `created_time` | DATETIME NOT NULL | |

Unique `uk_favorite_user_product (user_id, product_id)` · Index `idx_favorite_user_time (user_id, created_time)` · Xoá: cứng.
Thêm: `INSERT IGNORE` (hoặc `onDuplicateKeyIgnore` của jOOQ), nên gọi lặp hay gọi đồng thời vẫn chỉ ra một dòng và `created_time` giữ lần đầu.
`ShoeSeedService.reloadDatabase()` xoá `favorite` trước khi xoá `product` (quy tắc trong `backend/AGENTS.md`).

## 5. Hợp đồng API (cố định — nguồn sự thật cho cả BE và FE)

Entity mới `vn.aeoc.entity.data.mysql.favorite.Favorite` (`id`, `userId`, `productId`, `createdTime`). Response của `my-list` dùng `Product` (field thẻ có sẵn) + field mới `favoritedTime`.

### 5.1 `GET /api/favorite/my-list` — cần đăng nhập

Giày yêu thích của người gọi, **chỉ giày `PUBLISHED`**, sắp `favorite.created_time DESC, favorite.id DESC`. Không phân trang.
```json
[
  {
    "id": 24, "slug": "air-jordan-1-low-se-magic-ball", "name": "Air Jordan 1 Low SE Magic Ball", "subtitle": "Men's Shoes",
    "gender": "MEN", "categoryId": 4, "price": 3669000, "salePrice": null, "badge": "JUST_IN", "status": "PUBLISHED",
    "imageUrl": "http://localhost:9020/nike-public/products/air-jordan-1-low-se-magic-ball/1.webp",
    "favoritedTime": "2026-12-01T10:20:00"
  },
  {
    "id": 1, "slug": "nike-air-force-1-07", "name": "Nike Air Force 1 '07", "subtitle": "Men's Shoes",
    "gender": "MEN", "categoryId": 1, "price": 2929000, "salePrice": null, "badge": "BESTSELLER", "status": "PUBLISHED",
    "imageUrl": "http://localhost:9020/nike-public/products/nike-air-force-1-07/1.webp",
    "favoritedTime": "2026-12-01T10:15:00"
  }
]
```
Các field khác của `Product` (`description`, `images`, `sizes`, `totalStock`…) là `null`.

### 5.2 `POST /api/favorite/add` — cần đăng nhập

Request `{ "productId": 1 }`. Response `result` `{ "id": 7, "userId": 40, "productId": 1, "createdTime": "2026-12-01T10:15:00" }`. Đã có thì trả dòng cũ (200, `createdTime` cũ).

### 5.3 `POST /api/favorite/remove` — cần đăng nhập

Request `{ "productId": 1 }`. Response `result` `true`. Chưa có (hoặc `productId` không tồn tại) vẫn 200 `true`.

### 5.4 Lỗi

| Tình huống | Endpoint | HTTP | Message (nguyên văn) |
|---|---|---|---|
| Không token / token sai | cả 3 | 401 | Please sign in / Invalid or tampered token |
| `productId` không có, null, hoặc giày không `PUBLISHED` | add | 404 | Product not found |
| Body không phải JSON / `productId` sai kiểu | add, remove | 400 | Malformed request body |
| GET vào `add` / `remove` | add, remove | 405 | HTTP method not supported |

## 6. Giao diện (chuỗi cố định — test E2E chọn theo đúng các chuỗi này)

### 6.1 Trang chi tiết `/t/$slug`

- Dưới nút "Add to Bag", cách 12px: nút viền đầy chiều ngang, cao 60px, bo 30px (`ShopButton variant="outline"`), testid `pdp-favorite`, `aria-pressed`.
  - Chưa thích: **"Favourite"** + icon tim rỗng bên phải.
  - Đã thích: **"Favourited"** + icon tim tô đen.
  - Đang tải `my-list` (đã đăng nhập): nút hiện "Favourite" nhưng bị khoá, cho tới khi biết trạng thái.
- Có `<span role="status" class="sr-only">` đọc "Added to Favourites" / "Removed from Favourites" sau khi bấm.
- Sản phẩm "Sold Out" vẫn thích được.

### 6.2 Trang giỏ `/cart`

- Mỗi dòng (`cart-line`): cạnh pill số lượng có nút tròn 40px icon tim (testid `cart-line-favorite`, `aria-pressed`, aria-label như §3 A2). Dòng `UNAVAILABLE` không có nút này.
- Chưa đăng nhập: bấm ♡ ở dòng → như A1 (redirect `/cart`).
- Cuối trang, trên khối "You Might Also Like" (nếu có): h2 **"Favourites"** (testid `cart-favorites`).
  - Chưa đăng nhập: "Want to view your favourites? **Join Us** or **Sign In**" (hai link, `redirect=/cart`).
  - Đã đăng nhập, có mục: dải thẻ cuộn ngang (`ProductRail` + `ProductCard`).
  - Đã đăng nhập, trống: "There are no items saved to your favourites.".

### 6.3 `/favorites`

- Route `routes/_shop/favorites.tsx` (thay trang tạm). Bắt đăng nhập ở `beforeLoad` → `/signin?redirect=/favorites`. `<title>` **"Favourites | Nike"**.
- H1 **"Favourites"** (24px / 500), bên cạnh là số mục màu xám "(3)" (testid `favorites-count`).
- Lưới thẻ (testid `favorite-card`, `data-product-id`): desktop 3 cột, < 960px 2 cột. Thẻ dùng lại `ProductCard` (ảnh vuông, tên, phụ đề, giá / giá giảm + "% off"). Bấm thẻ → `/t/<slug>`.
- Góc phải trên ảnh: nút tròn trắng 40px, tim tô đen, aria-label **"Remove <tên> from Favourites"** (testid `favorite-remove`). Bấm → thẻ biến mất ngay (lạc quan), số đếm giảm. Lỗi thì thẻ hiện lại và có toast (E1).
- Trống (testid `favorites-empty`): "Items added to your Favourites will be saved here." + nút đen **"Shop All Shoes"** → `/w`.
- Đang tải: 6 khung xương thẻ (`favorites-skeleton`). Lỗi: `SectionError` "Couldn't load your favourites." + "Try Again".

### 6.4 Toast lỗi (dùng chung)

"Couldn't update your favourites. Please try again." (mạng / 5xx) · "This product is no longer available." (404).

### 6.5 Header / menu

Không đổi: icon ♡ header (aria-label "Favourites") và link "Favourites" ở menu mobile đã trỏ `/favorites`.

## 7. Việc backend + automation (Claude, phiên A)

### 7.1 Spec nghiệm thu (viết trước khi code)

1. **Mới** `api/FavoriteApi.js`: `myList()`, `add(productId | body)`, `remove(productId | body)` (truyền object để gửi body thô, `undefined` thì không gửi body), `addWithGet()`. `api/index.js` thêm `favorite`.
2. Dùng `newCustomer` của lát `don-cua-toi` (nếu lát đó chưa cook thì tạo ở đây, cùng đặc tả: `utils/accounts.js`), vì mỗi test cần danh sách yêu thích riêng.
3. Page object: **mới** `pages/FavoritesPage.js` (`goto()`, `heading`, `count`, `cards`, `card(name)` → `name`, `price`, `remove`; `empty`, `shopAllShoes`, `skeleton`, `error`, `tryAgain`). `ProductDetailPage` thêm `favorite`. `CartPage` thêm `lineFavorite(i)`, `favoritesSection`, `favoritesJoinUs`, `favoritesSignIn`, `favoritesCards`. `fixtures/index.js` thêm `favoritesPage`.
4. Spec:
   - `tests/api/yeu-thich.api.spec.js`: TC-01 → TC-05 ở pha thường (chỉ ghi bảng `favorite` của khách mới, không đổi tồn kho / danh mục). TC-06 nằm trong describe `@stock` vì phải ẩn / hiện giày.
   - `tests/favorites/yeu-thich.spec.js` (khu vực mới `favorites`): TC-07 → TC-12, TC-13 (`@mock`).
   - `tests/a11y/kiem-thu-giao-dien.spec.js`: TC-14.
   - Sửa `data/shop-routes.json`: bỏ `/favorites` khỏi danh sách trang công khai, vì giờ trang bắt đăng nhập (đổi có chủ đích, ghi §12). Kiểm spec cũ nào đang mong "Coming Soon" ở `/favorites` (vd `tieng-anh-cua-hang`, `giao-dien-nike`) và sửa theo plan này.

### 7.2 Backend (package mới `business.favorite`)

1. Migration `V<n>__favorite.sql` (§4) → restart → `mvn package` sinh jOOQ → POJO `Favorite`. `Product` thêm `favoritedTime`.
2. `FavoriteRepository extends AbsMysqlRepository<FavoriteRecord, Favorite, Integer>`: `getByUserAndProduct`, `insertIgnore(userId, productId, now)`, `deleteByUserAndProduct` (`delete(condition)`), `deleteAll`.
3. `FavoriteService extends BaseService<FavoriteRepository, Favorite, Integer>`: `add(userId, productId)` (kiểm giày qua `ProductCatalogService` / service của `product`, không gọi thẳng repository của package khác), `remove`, `myList(userId)`. `myList` gọi một hàm mới bên `business.product` (vd `ProductCatalogService.favoriteCards(userId)`): JOIN `favorite` + `product` + ảnh 1, lọc `PUBLISHED`.
4. `FavoriteController extends BaseController`: 3 endpoint §5, lấy user từ `principal`, không `checkPermission`.
5. `ShoeSeedService.reloadDatabase()` gọi `favoriteService.deleteAll()` trước khi xoá `product`.
6. Unit test `FavoriteServiceTest` (TC-15, TC-16).

## 8. Việc frontend (Claude, phiên B)

1. `pnpm api:types`. **Mới** `src/lib/types/favorite.ts`, `src/lib/axios/favorite.ts`, `src/lib/tanstack/options/favorite.ts`: query `["favorites"]` (chỉ bật khi đã đăng nhập), mutation add / remove cập nhật lạc quan (`onMutate` sửa cache, `onError` trả lại + toast, `onSettled` invalidate).
2. **Mới** `src/hooks/use-favorite.ts`: `{ isFavorite, toggle, pending }` theo `productId`. Chưa đăng nhập thì `toggle` ghi `nike.pendingFavorite` vào sessionStorage rồi điều hướng `/signin?redirect=<đường dẫn hiện tại>`. **Mới** `src/hooks/use-pending-favorite.ts` gắn ở layout `_shop`: sau khi có user, đọc khoá, gọi `add`, xoá khoá. Mọi truy cập sessionStorage bọc `try/catch`.
3. **Mới** `src/components/shop/favorite/`: `favorite-button.tsx` (nút trang chi tiết), `favorite-icon-button.tsx` (nút tròn cho dòng giỏ / thẻ), `favorites-page.tsx`, `favorites-skeleton.tsx`, `cart-favorites-section.tsx`.
4. Sửa `product-detail-page.tsx` (gắn nút), `cart-line.tsx` (nút ♡), `cart-page.tsx` (khối Favourites), `routes/_shop/favorites.tsx` (thay `ComingSoonSection`, thêm `beforeLoad`).
5. Chữ nguyên văn §6. testid §6.

Component shadcn dùng: có sẵn `skeleton`, `sonner`; nút dùng `ShopButton`; không cần thêm.

## 9. Test case

Tiền điều kiện chung: "khách mới" = tài khoản do `newCustomer` tạo (0 yêu thích). Giao diện: khách mới đăng nhập qua `/signin`. Giày dùng trong test (đang `PUBLISHED`): 1 "Nike Air Force 1 '07" (2.929.000 ₫), 14 "Nike Alphafly 4" (8.059.000 ₫), 24 "Air Jordan 1 Low SE Magic Ball" (3.669.000 ₫), 12 "Nike Calm 2.0" (815.000 ₫, giá gốc 1.019.000 ₫). Giày ẩn: 31.

| ID | Loại | Mô tả | Tiền điều kiện | Bước | Kết quả mong đợi |
|---|---|---|---|---|---|
| TC-01 | api | Thêm + danh sách `@smoke` | khách mới | `add(1)`, `add(14)`, `add(24)` (cách nhau ≥ 1 giây hoặc kiểm theo `id`); `myList()`; `add(1)` lần nữa; `myList()` | mỗi `add`: 200, `productId` đúng, `userId` = id khách (`/account/me`); `myList`: 3 mục theo thứ tự 24, 14, 1; mục 24 có `slug`, `name`, `subtitle`, `price` 3669000, `imageUrl` kết thúc `/air-jordan-1-low-se-magic-ball/1.webp`, `favoritedTime` khác null; `description` / `sizes` null; `add(1)` lần 2: 200, `id` và `createdTime` = lần 1; `myList` vẫn 3 mục |
| TC-02 | api | Bỏ yêu thích | khách mới đã thích 1, 14 | `remove(14)`; `myList()`; `remove(14)`; `remove(999999)` | 200 `true` cả ba; `myList` còn 1 mục (id 1) |
| TC-03 | api | Lỗi thêm (data-driven) | khách mới | `add(999999)`; `add(31)` (ẩn); body `{}`; body `{"productId":null}`; body `{"productId":"abc"}`; body `"x"`; `addWithGet()` | 404 "Product not found" × 4; 400 "Malformed request body" × 2; 405 "HTTP method not supported"; `myList` rỗng |
| TC-04 | api | Cô lập theo người dùng + đăng nhập | khách mới A thích 1; khách mới B | B `myList()`; B `remove(1)`; A `myList()`; `myList` / `add(1)` / `remove(1)` không token; `add(1)` token `abc.def.ghi` | B: `[]`; A vẫn có 1 (B bỏ không ảnh hưởng A); không token: 401 "Please sign in" × 3; token sai: 401 "Invalid or tampered token" |
| TC-05 | api | Thêm đồng thời | khách mới | 5 request `add(24)` cùng lúc | 5 × 200 cùng `id`; `myList` đúng 1 mục |
| TC-06 | api | Giày bị ẩn rồi xuất bản lại `@stock` | khách mới thích QA `P` (tạo + xuất bản qua `ProductAdminApi` của lát `quan-ly-giay`) rồi thích 1 | admin `changeStatus(P, HIDDEN)`; `myList()`; `add(P)`; admin `changeStatus(P, PUBLISHED)`; `myList()` | khi ẩn: `myList` chỉ còn 1; `add(P)`: 404 "Product not found"; sau xuất bản: `myList` có `P` lại, `favoritedTime` = lúc thích ban đầu, thứ tự P, 1 như cũ. **Phụ thuộc lát `quan-ly-giay`**: cook lát này trước `quan-ly-giay` thì đánh dấu `test.fixme` và ghi §12 |
| TC-07 | e2e | Thích / bỏ thích ở trang chi tiết `@smoke` | khách mới đã đăng nhập | mở `/t/nike-air-force-1-07`; bấm `pdp-favorite`; F5; bấm icon ♡ header; quay lại trang chi tiết, bấm lần nữa | ban đầu "Favourite", `aria-pressed="false"`; sau bấm: "Favourited", `aria-pressed="true"`, đúng 1 request `POST …/favorite/add` body `{"productId":1}`, vùng `role=status` "Added to Favourites"; F5 vẫn "Favourited"; `/favorites`: `<title>` "Favourites \| Nike", H1 "Favourites", `favorites-count` "(1)", 1 `favorite-card` "Nike Air Force 1 '07" / "2.929.000 ₫"; bấm lần cuối: "Favourite", request `remove`, API `myList` rỗng; `findVietnamese(main)` rỗng |
| TC-08 | e2e | Khách chưa đăng nhập bấm ♡ → đăng nhập → tự thêm | khách mới (chưa đăng nhập) | `/t/nike-alphafly-4` bấm "Favourite"; đăng nhập ở `/signin` | URL `/signin?redirect=/t/nike-alphafly-4`; sau đăng nhập về `/t/nike-alphafly-4`, nút "Favourited"; API `myList` có 14; `sessionStorage["nike.pendingFavorite"]` đã bị xoá; F5 không gọi `add` lần nữa |
| TC-09 | e2e | Trang Favourites: thứ tự, bỏ thích, rỗng | khách mới thích (API) 1, 12, 24 theo thứ tự đó | mở `/favorites`; đọc thẻ; bấm `favorite-remove` của "Nike Calm 2.0"; F5; bỏ 2 thẻ còn lại; bấm "Shop All Shoes" | 3 thẻ theo thứ tự 24, 12, 1; thẻ Calm có "815.000 ₫", giá gốc gạch "1.019.000 ₫" và "% off"; sau bỏ: còn 2 thẻ, "(2)", F5 vẫn 2; bỏ hết: `favorites-empty` "Items added to your Favourites will be saved here."; "Shop All Shoes" → `/w`; bấm một thẻ (trước khi bỏ) → `/t/<slug>` |
| TC-10 | e2e | `/favorites` bắt đăng nhập | chưa đăng nhập | bấm icon ♡ header; đăng nhập khách mới | `/signin?redirect=/favorites` → sau đăng nhập `/favorites`, `favorites-empty` |
| TC-11 | e2e | Giỏ hàng: ♡ ở dòng + khối Favourites | giỏ 2 dòng (Air Force 1 EU 42, Alphafly EU 42) bằng `setCart` | (a) chưa đăng nhập: mở `/cart`, đọc `cart-favorites`; bấm ♡ dòng 1 → đăng nhập khách mới; (b) đã đăng nhập: bấm ♡ dòng 2; bỏ ♡ dòng 1 | (a) "Favourites" + "Want to view your favourites? Join Us or Sign In", link có `redirect=%2Fcart`; ♡ dòng 1 → `/signin?redirect=/cart` → về `/cart`, ♡ dòng 1 `aria-pressed="true"`, khối Favourites có 1 thẻ; (b) khối có 2 thẻ (Alphafly trước); bỏ dòng 1 → còn 1 thẻ; giỏ vẫn 2 dòng, số lượng không đổi |
| TC-12 | e2e | Mobile | mobile; khách mới thích 1, 24 | menu ☰ → "Favourites"; đọc lưới; bỏ 1 thẻ; mở `/t/nike-air-force-1-07` | lưới 2 cột (2 thẻ cùng hàng); bỏ: còn 1; trang chi tiết: nút "Favourite" rộng hết màn hình, bấm được |
| TC-13 | e2e | Lỗi mạng khi thích → trả lại trạng thái `@mock` | khách mới; `page.route('**/favorite/add', 500)` rồi `route.abort()` cho `remove` | bấm "Favourite" ở trang chi tiết; bỏ route add, thích thành công; chặn `remove`, mở `/favorites` bấm `favorite-remove` | 500: nút về "Favourite", toast "Couldn't update your favourites. Please try again."; abort remove: thẻ hiện lại, toast như trên, API `myList` vẫn có |
| TC-14 | e2e | a11y `/favorites` + nút ở trang chi tiết (bổ sung `kiem-thu-giao-dien`) | chromium + mobile; khách mới thích 1 | quét axe WCAG 2.1 AA `/favorites` (có thẻ + rỗng) và `/t/nike-air-force-1-07` sau khi bấm "Favourited" | không có vi phạm mới ngoài `a11y-known.json` |
| TC-15 | unit | `add` | mock | giày không có / không PUBLISHED; giày PUBLISHED chưa thích; đã thích | ném 404 "Product not found", không insert; gọi `insertIgnore` với `userId` từ tham số (không lấy từ body); đã thích: trả dòng cũ |
| TC-16 | unit | `remove`, `myList` | mock | remove khi không có dòng; `myList` gọi hàm của `product` | trả `true`, gọi `delete(condition)` đúng user + product; `myList` trả nguyên kết quả của hàm product theo user |

## 10. Tiêu chí hoàn thành

- [x] Mọi TC ở §9 pass (TC-06 có thể `fixme` nếu `quan-ly-giay` chưa cook, ghi §12)
- [x] `mvn test`, `pnpm build`, `pnpm lint` (frontend + automation), `pnpm check:tags` xanh
- [x] Smoke `api` + `chromium` xanh
- [x] Có `docs/chuc-nang/yeu-thich.md`

## 11. Rủi ro / câu hỏi mở

1. **Không gắn ♡ lên thẻ sản phẩm ở `/w` / trang chủ** (nike.com không có; ui-nike cũng không tả). Thiết kế tổng ghi "♡ ở thẻ / chi tiết". Đề xuất chỉ làm ở trang chi tiết + giỏ + trang Favourites. Bạn có muốn thêm ♡ lên thẻ ở `/w` không?
2. **Tự thêm sau khi đăng nhập** (A1, lưu tạm ở sessionStorage): tiện cho khách nhưng thêm một hook và 1 TC. Đồng ý giữ không?
3. Trang Favourites chỉ cho bỏ thích và bấm sang trang chi tiết, không chọn size / "Add to Bag" ngay trên thẻ. Đồng ý không?
4. Bảng có `id` + unique `(user_id, product_id)` thay cho PK ghép như thiết kế tổng, để theo khuôn repository (`backend/AGENTS.md`).
5. Thứ tự cook đề xuất: `quan-ly-giay` → `don-cua-toi` → `yeu-thich`. Khi đó TC-06 dùng được `ProductAdminApi`, `newCustomer` đã có sẵn, và migration lần lượt là `V2` (`don-cua-toi`), `V3` (`yeu-thich`).

## 12. Nhật ký thực hiện (do /cook và /doc-chuc-nang ghi — nối các phiên A/B/C)

| Thời điểm | Sự kiện |
|---|---|
| 2026-12-01 | Lập plan (draft) |
| 2026-12-01 | Người dùng duyệt → approved. §11 theo đề xuất mặc định của plan |
| 2026-12-01 | /cook phiên A bắt đầu. plan `approved` → `in-progress`, `plan/README.md` cập nhật. Preflight: Docker MySQL / MinIO chạy, backend :9500 chạy. File bẩn có sẵn trước phiên (không thuộc lát này): lát `quan-ly-giay` chưa commit (`ProductAdminApi.js`, `product-admin*.js`, `AdminProduct*Page.js`, 2 spec `quan-ly-giay`, `ProductAdminController/Service`, `ProductAdminServiceTest`, sửa `ProductRepository/ImageRepository/SizeRepository`, `Product/ProductImage`, `AdminLayout.js`, TC-41 ở a11y), `M CLAUDE.md`, `M plan/README.md`, `?? plan/don-cua-toi.md`, `?? plan/quan-ly-giay.md` |
| 2026-12-01 | Bước 2 — viết test nghiệm thu trước khi code. Mới: `api/FavoriteApi.js` (+ `favorite` trong `api/index.js`), `utils/accounts.js` (`newCustomer(api, testInfo, { prefix, name })`, mặc định `orders` / "QA Orders" đúng đặc tả `don-cua-toi` §7.1 bước 2 → lát kia dùng lại), `pages/FavoritesPage.js` (+ `FavoriteCard`), `FavoritesPage` fixture; `ProductDetailPage.favorite` / `favoriteStatus`; `CartPage.lineFavorite(i)`, `CartItem.favorite`, `favoritesSection/Heading/JoinUs/SignIn/Cards`. Spec: `tests/api/yeu-thich.api.spec.js` (TC-01 → TC-05 pha thường, TC-06 trong describe `@stock`, dùng `ProductAdminApi` thật, không `fixme`), `tests/favorites/yeu-thich.spec.js` (TC-07 → TC-13; TC-07 `@smoke`, TC-13 `@mock`; desktop bỏ qua mobile-chrome, TC-12 chỉ mobile-chrome; có `docShot` 01 → 06), TC-14 ở `tests/a11y/kiem-thu-giao-dien.spec.js` (ID TC-14 chưa dùng ở file đó nên giữ nguyên, không đổi số). `pnpm check:tags` 1187 test 0 lỗi, `pnpm lint` 0 lỗi, `--list` nạp được 37 test |
| 2026-12-01 | Sửa spec cũ theo plan §7.1 bước 4 (đổi có chủ đích): `data/shop-routes.json` bỏ `/favorites` (giờ bắt đăng nhập; quét chữ tiếng Việt của trang này nằm ở TC-07 yeu-thich); `tests/home/giao-dien-nike.spec.js` TC-25 "trang tạm không 404" bỏ `/favorites` khỏi danh sách đường dẫn. Không có spec nào khác mong "Coming Soon" ở `/favorites` (grep). `dang-nhap-nike` TC-17 vẫn đúng (khách đã đăng nhập vào `/favorites` ở lại `/favorites`) |
| 2026-12-01 | Lệch plan 1 — **số migration**: `V2__favorite.sql` (không phải `V3` như đề xuất §11 câu 5), vì cook `yeu-thich` trước `don-cua-toi` (`don-cua-toi` sẽ lấy `V3`). Migration idempotent (`CREATE TABLE IF NOT EXISTS`), không có dòng `resource` (plan: không thêm resource). Flyway đã áp `2 - favorite` |
| 2026-12-01 | Lệch plan 2 — **testid dòng giỏ**: plan §6.2 viết "mỗi dòng (`cart-line`)" nhưng trang giỏ hiện có dùng `data-testid="cart-item"` (lát `gio-hang`) → page object dùng `cart-item`; phiên B giữ `cart-item`, chỉ thêm nút `cart-line-favorite` trong dòng. Lệch plan 3 — **`my-list` chỉ chọn cột của thẻ** (id, slug, name, subtitle, gender, categoryId, price, salePrice, badge, status, imageUrl, favoritedTime), nên `styleCode`, `description`, `totalStock`, `createdTime`… là null đúng §5.1 (không dùng `cardFields()` của catalog vì nó kéo cả `description` + `totalStock`). `Product.favoritedTime` có `@JsonInclude(NON_NULL)` nên API công khai không đổi shape |
| 2026-12-01 | Bước 3 — backend. Mới: `entity/.../favorite/Favorite.java`; jOOQ `Favorite`, `FavoriteRecord` (sinh bằng `mvn -DskipTests -pl entity -am package` sau khi restart áp migration); `business.favorite.{repository.FavoriteRepository, service.FavoriteService, controller.FavoriteController}` (`getByUserAndProduct`, `insertIgnore` bằng `onDuplicateKeyIgnore`, `deleteByUserAndProduct`, `deleteAll`; `add` kiểm giày qua `ProductCatalogService.isPublished`, `myList` qua `ProductCatalogService.favoriteCards` → `ProductRepository.listFavoriteCards` JOIN favorite + product + ảnh 1; controller lấy user bằng `SecurityUtils.userId(principal)`, không `checkPermission`, `userId` trong body bị bỏ qua). Sửa: `Product.favoritedTime`, `ProductRepository` (`existsPublished`, `listFavoriteCards`), `ProductCatalogService` (`isPublished`, `favoriteCards`), `ShoeSeedService.reloadDatabase()` xoá `favorite` trước `product`. Unit test `FavoriteServiceTest` (TC-15, TC-16: 6 test). `/favorite/**` không nằm trong danh sách công khai nên `JwtAuthenticationFilter` tự trả 401 "Please sign in" / "Invalid or tampered token" (đã kiểm bằng TC-04) |
| 2026-12-01 | Phát hiện lỗi có sẵn (ngoài lát này, **chưa sửa**): đăng ký nhiều tài khoản mới **song song** thỉnh thoảng trả 400 "Invalid request / Invalid data" (≈ 1 trong 3 lần chạy 4 worker). Nguyên nhân: deadlock InnoDB ở `refresh_token` — `RefreshTokenService.issue` gọi `deleteExpiredByUserId` (gap lock trên index `user_id`) rồi `insert` trong cùng transaction của `UserService.register`; 2 đăng ký đồng thời giữ gap lock của nhau (`SHOW ENGINE INNODB STATUS` ghi deadlock giữa hai `insert into refresh_token`). `GlobalExceptionHandler.handleDataAccessException` che lỗi thành "Invalid data". Cách tránh ở test: `newCustomer` thử lại tối đa 4 lần khi đăng ký trả 400 (transaction đã rollback nên không để lại user). Đề xuất cho lát sau / người dùng quyết: bỏ `deleteExpiredByUserId` khỏi transaction đăng ký (hoặc xoá hạn bằng job riêng) |
| 2026-12-01 | Bước 4 — tự review diff backend theo checklist `backend/CLAUDE.md`: không `bsn_id` / branch / `@Idempotent`; body + response là entity (không DTO); `userId` / `id` / `createdTime` do server ghi, client chỉ gửi `productId`; không validate định dạng; repository dùng hàm của `AbsMysqlRepository` (chỉ `insertIgnore` + JOIN viết tay, có ghi chú); package `favorite` không gọi repository của package khác (qua `ProductCatalogService`); migration đúng số, idempotent. Không phát hiện vi phạm. Đã gọi curl thật 3 endpoint: shape khớp §5.1 → §5.3, `userId` trong body bị bỏ qua (dòng lưu theo user của token) |
| 2026-12-01 | Kết quả: `mvn -pl business,app -am test` **BUILD SUCCESS** (business 68 test, trong đó `FavoriteServiceTest` 6; app 3 gồm `ShoeSeedResetTest` + `ApplicationContextTest`). Restart backend OK. `tests/api/yeu-thich.api.spec.js`: pha thường **5/5** (TC-01 → TC-05), pha `@stock` **1/1** (TC-06), lặp 6 lần liên tiếp đều xanh sau khi thêm retry cho `newCustomer`. `pnpm test:api` đầy đủ hai pha: pha thường **145/145**, pha stock **28/28** (lát cũ không vỡ). `pnpm lint` 0 lỗi (31 cảnh báo có sẵn), `pnpm check:tags` 0 lỗi. Spec giao diện TC-07 → TC-14 mới chỉ nạp được (`--list`), chưa chạy (chờ phiên B) |
| 2026-12-01 | **phiên A xong** — việc cho phiên B: §8 (FE) theo §6; giữ `data-testid="cart-item"` của dòng giỏ, thêm `cart-line-favorite`, `cart-favorites`, `pdp-favorite`, `favorites-count`, `favorite-card` (+ `data-product-id`), `favorite-remove`, `favorites-empty`, `favorites-skeleton`; `role="status"` sr-only trong vùng nút ở trang chi tiết (`ProductDetailPage.favoriteStatus` lọc theo chữ kết thúc "Favourites"); chạy `pnpm api:types` trước |
| 2026-12-01 | Bước 5 — frontend. `pnpm api:types` (khớp §5, `Product.favoritedTime`). Mới: `lib/types/favorite.ts`, `lib/axios/favorite.ts`, `lib/tanstack/options/favorite.ts` (query `["favorites","list"]` chỉ bật khi có token; mutation add / remove cập nhật lạc quan trong `onMutate`, `onError` trả cache + toast §6.4, `onSettled` invalidate qua `meta`), `hooks/use-favorite.ts`, `hooks/use-pending-favorite.ts` (gắn ở `ShopLayout`, sessionStorage bọc try/catch, thêm không lạc quan để nút chỉ đổi khi server đã ghi), `components/shop/favorite/{favorite-button, favorite-icon-button, favorites-page, favorites-skeleton, cart-favorites-section}.tsx`. Sửa: `product-detail-page.tsx` (nút `pdp-favorite` dưới "Add to Bag", cách 12px), `cart-line.tsx` (♡ cạnh pill, không có ở dòng `UNAVAILABLE`), `cart-page.tsx` (khối Favourites trên "You Might Also Like", hiện cả khi giỏ trống), `routes/_shop/favorites.tsx` (`requireShopSignIn`, title "Favourites \| Nike"), `product-card.tsx` (prop `showDiscount` thêm dòng "% off"; kiểu prop nới để nhận thẻ yêu thích không có `totalStock` / `styleCode`), `shop-layout.tsx`, `account.ts` (xoá cache `["favorites"]` khi đổi / thoát tài khoản). Không thêm component shadcn, `package.json` không đổi |
| 2026-12-01 | Lệch quy ước FE (có chủ đích): toast lỗi yêu thích nằm ở `onError` của mutation options (`lib/tanstack/options/favorite.ts`) kèm `meta.silentError: true`, không ở `meta.errorMessage`, vì plan §6.4 cố định chuỗi ("Couldn't update…" / "This product is no longer available.") còn `MutationCache` luôn ưu tiên message của backend (500 mock có body riêng). Component không gọi `toast`. Cập nhật lạc quan khi thêm đặt một thẻ tạm `slug` rỗng vào cache (danh sách / khối giỏ lọc bỏ bằng `isPlaceholder`), `invalidate` rồi thay bằng thẻ thật |
| 2026-12-01 | Bước 6 — tự review diff theo checklist `frontend/CLAUDE.md`: chuỗi §6 nguyên văn; testid `pdp-favorite`, `cart-line-favorite`, `cart-favorites`, `favorites-count`, `favorite-card` (+ `data-product-id`), `favorite-remove`, `favorites-empty`, `favorites-skeleton`; nút chỉ có icon có `aria-label`; thẻ trong lưới `/favorites` dùng testid `favorite-card-link` cho link ProductCard (tránh trùng `product-card`); không `refetch` / `toast` trong component; không sửa `routeTree.gen.ts` tay. `pnpm build` xanh, `pnpm lint` 0 error (1 cảnh báo có sẵn ở `data-table-advanced.tsx`) |
| 2026-12-01 | Sửa spec (spec sai so với ý plan §9 TC-12): bước "bỏ 1 thẻ" của TC-12 bỏ `card(0)` (= Magic Ball, vì mới nhất đứng đầu) nên trang chi tiết Air Force 1 vẫn "Favourited", mâu thuẫn kết quả mong đợi "nút Favourite". Đổi thành bỏ thẻ "Nike Air Force 1 '07" bằng `cardByName`. Không đổi gì khác trong spec |
| 2026-12-01 | Bước 7 — nghiệm thu. Spec lát (`tests/favorites/yeu-thich.spec.js`): chromium **10/10 chạy + 1 skip** (TC-07 → TC-11, TC-13; TC-12 chỉ mobile), mobile-chrome **TC-12 + TC-13 bỏ qua theo thiết kế, 5 passed gồm setup**; TC-14 chromium + mobile-chrome **6/6** (kèm setup). Hồi quy lát cũ `tests/favorites tests/product-detail tests/cart tests/home` chromium **78 passed / 7 skipped**. Smoke `api + chromium + mobile-chrome`: pha thường **59 passed / 20 skipped**, pha `@stock` **10 passed / 2 skipped**. Chạy có giao diện (slowMo 400, chromium, 1 worker): **10 passed**, ảnh tài liệu `docs/chuc-nang/img/yeu-thich/01…05` (06 mobile chưa chụp vì chạy chromium; chụp lại bằng `--project=mobile-chrome` nếu cần). Không có `visual` spec chụp `/favorites` nên không ảnh chuẩn nào cần cập nhật |
| 2026-12-01 | **phiên B xong** |
| 2026-12-01 | **phiên C xong**: `docs/chuc-nang/yeu-thich.md` (6 ảnh, đã chụp thêm `06-favourites-mobile.png` bằng `--project=mobile-chrome`), plan `status: done`, `plan/README.md` → done; mục "Lỗi đã biết" ghi deadlock `refresh_token` khi đăng ký song song (sửa ở lát riêng). Gộp một PR với lát `quan-ly-giay` (branch `feature/quan-ly-giay-yeu-thich`, commit thứ hai) |
| 2026-12-01 | **Đã sửa ở lát `sua-deadlock-dang-ky`**: deadlock `refresh_token` khi đăng ký song song (`RefreshTokenService.issueForNewUser`), `newCustomer` đã gỡ retry. Deadlock `user_app` khi trùng email đồng thời còn lại ở issue #13 |
