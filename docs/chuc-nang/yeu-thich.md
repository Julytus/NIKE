# Yêu thích: nút "Favourite" ở trang chi tiết và giỏ, trang /favorites, khối "Favourites" ở giỏ

> Lát 2.1 · plan: [plan/yeu-thich.md](../../plan/yeu-thich.md) · module: `entity`, `business.favorite` (mới), `business.product`; `frontend/` (khu cửa hàng), `automation/`

## 1. Mục tiêu

Icon ♡ trên header và link "Favourites" ở menu mobile vốn dẫn tới trang tạm. Lát này làm chức năng thật: khách **đã đăng nhập** bấm "Favourite" ở trang chi tiết giày (hoặc ♡ ở dòng giỏ hàng) để lưu giày, bấm lại để bỏ lưu. Danh sách nằm ở **`/favorites`** và ở khối "Favourites" cuối trang giỏ. Khách chưa đăng nhập bấm ♡ thì sang `/signin`; đăng nhập xong quay lại đúng trang và giày vừa bấm **tự được thêm**.

Chữ giao diện dùng chính tả Anh-Anh "Favourite(s)" như nike.com/vn; URL và API giữ `favorites` / `favorite`.

| Có làm | Không làm (để lát sau) |
|---|---|
| Migration `V2__favorite.sql`: bảng `favorite` (unique `user_id + product_id`) | Nút ♡ trên thẻ ở `/w`, trang chủ, "You Might Also Like" (nike.com không có) |
| `GET /favorite/my-list`, `POST /favorite/add`, `POST /favorite/remove` (gọi lặp không lỗi) | Yêu thích cho khách chưa đăng nhập lưu ở trình duyệt (bắt đăng nhập như nike.com) |
| Nút "Favourite" / "Favourited" ở `/t/$slug`; ♡ ở mỗi dòng `/cart`; trang `/favorites`; khối "Favourites" cuối `/cart` | Chọn size + "Add to Bag" ngay trên trang yêu thích |
| Chưa đăng nhập: ♡ → `/signin?redirect=…` → quay lại tự thêm; `/favorites` bắt đăng nhập | Chia sẻ danh sách, giới hạn số lượng |
| Giày bị ẩn / chuyển nháp thì không hiện (dòng vẫn giữ, xuất bản lại thì hiện lại) | |

## 2. Tác nhân và phân quyền

| Tác nhân | Quyền | Ghi chú |
|---|---|---|
| Người đã đăng nhập (mọi chức vụ) | `my-list`, `add`, `remove` trên yêu thích của mình | Chỉ cần token, không `checkPermission`, không thêm resource. `user_id` luôn lấy từ token, `userId` trong body bị bỏ qua |
| Chưa đăng nhập | — | API 401 "Please sign in"; nút ♡ dẫn sang `/signin`; `/favorites` → `/signin?redirect=/favorites` |

## 3. Luồng hoạt động

1. Khách đã đăng nhập mở `/t/nike-air-force-1-07`: dưới "Add to Bag" là nút viền **"Favourite"** (`aria-pressed="false"`).
2. Bấm → nút đổi ngay thành **"Favourited"** (tim tô đen, `aria-pressed="true"`) rồi gửi `POST /favorite/add {productId: 1}`; vùng `role="status"` (ẩn bằng `sr-only`) đọc "Added to Favourites".
3. Bấm ♡ trên header → `/favorites`: H1 "Favourites (1)", lưới thẻ, mục mới thêm đứng đầu; tim đen ở góc ảnh để bỏ ("Remove <tên> from Favourites").
4. Bấm tim trên thẻ → thẻ biến mất ngay, gửi `POST /favorite/remove`.

Luồng thay thế:
- **Chưa đăng nhập**: bấm "Favourite" → ghi `sessionStorage["nike.pendingFavorite"] = productId` → `/signin?redirect=/t/<slug>` → đăng nhập → về trang, `use-pending-favorite` (gắn ở layout cửa hàng) đọc khoá, gọi `add`, xoá khoá; nút hiện "Favourited". F5 không gọi `add` lần nữa.
- **Giỏ hàng**: mỗi dòng có nút tròn ♡ (aria-label "Add <tên> to Favourites" / "Remove <tên> from Favourites"), dòng vẫn ở trong giỏ; dòng `UNAVAILABLE` không có nút. Khối "Favourites" cuối `/cart`: chưa đăng nhập hiện "Want to view your favourites? Join Us or Sign In" (link `redirect=/cart`), đã đăng nhập hiện dải thẻ, danh sách trống hiện "There are no items saved to your favourites.".
- **Giày bị ẩn sau khi đã thích**: không có trong `my-list`; quản trị xuất bản lại thì hiện lại, thời điểm thích giữ nguyên.

Ngoại lệ:
- `add` / `remove` lỗi mạng hoặc 5xx → nút / thẻ trả về trạng thái cũ, toast "Couldn't update your favourites. Please try again.".
- `add` trả 404 (giày vừa bị ẩn) → trả trạng thái cũ, toast "This product is no longer available.".
- Tải `/favorites` lỗi → "Couldn't load your favourites." + "Try Again".

```mermaid
sequenceDiagram
  actor K as Khách
  participant FE as /t/$slug
  participant BE as FavoriteService
  participant DB as MySQL
  K->>FE: Favourite
  FE->>FE: đổi ngay sang "Favourited" (lạc quan)
  FE->>BE: POST /favorite/add {productId}
  BE->>DB: product PUBLISHED? không: 404
  BE->>DB: INSERT IGNORE favorite (user_id, product_id, now)
  BE-->>FE: { id, userId, productId, createdTime }
  Note over FE: lỗi → trả nút về cũ + toast
```

## 4. Cơ sở dữ liệu

Migration [`V2__favorite.sql`](../../backend/app/src/main/resources/db/migration/V2__favorite.sql) (`CREATE TABLE IF NOT EXISTS`, không thêm dòng `resource`).

| Bảng | Cột | Kiểu | Ràng buộc / ghi chú |
|---|---|---|---|
| `favorite` | `id` | INT AUTO_INCREMENT PK | Có `id` để repository theo khuôn `AbsMysqlRepository` |
| | `user_id` | INT NOT NULL | FK `user_app(id)` ON DELETE CASCADE |
| | `product_id` | INT NOT NULL | FK `product(id)` ON DELETE CASCADE |
| | `created_time` | DATETIME NOT NULL | |

Unique `uk_favorite_user_product (user_id, product_id)`, index `idx_favorite_user_time (user_id, created_time)`, xoá cứng. Thêm bằng `INSERT IGNORE` (`onDuplicateKeyIgnore` của jOOQ) nên gọi lặp hay gọi đồng thời vẫn chỉ ra một dòng và `created_time` giữ lần đầu. `ShoeSeedService.reloadDatabase()` xoá `favorite` trước khi xoá `product`. Entity mới `vn.aeoc.entity.data.mysql.favorite.Favorite`; `Product` thêm `favoritedTime` (`@JsonInclude(NON_NULL)` nên API công khai không đổi shape).

## 5. API

Mọi response bọc `{ code, message, result }`, prefix `/api`, đều cần token. Controller: [`FavoriteController`](../../backend/business/src/main/java/vn/aeoc/business/favorite/controller/FavoriteController.java), nghiệp vụ ở [`FavoriteService`](../../backend/business/src/main/java/vn/aeoc/business/favorite/service/FavoriteService.java).

| Method | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/favorite/my-list` | Giày yêu thích của người gọi, **chỉ `PUBLISHED`**, sắp `created_time DESC, id DESC`, không phân trang. Mỗi phần tử là thẻ sản phẩm (`id, slug, name, subtitle, gender, categoryId, price, salePrice, badge, status, imageUrl`) + `favoritedTime`; các field khác (`description`, `sizes`, `totalStock`…) là null |
| POST | `/favorite/add` | `{ productId }` → `{ id, userId, productId, createdTime }`. Đã có thì trả dòng cũ (200, `createdTime` cũ) |
| POST | `/favorite/remove` | `{ productId }` → `true`. Chưa có hoặc `productId` không tồn tại vẫn 200 `true` |

| Tình huống | HTTP | Thông báo |
|---|---|---|
| Không token / token sai | 401 | Please sign in / Invalid or tampered token |
| `add` với `productId` không có, null, hoặc giày không `PUBLISHED` | 404 | Product not found |
| Body không phải JSON / `productId` sai kiểu | 400 | Malformed request body |
| GET vào `add` / `remove` | 405 | HTTP method not supported |

Điểm đáng chú ý ở cài đặt:
- `/favorite/**` không nằm trong danh sách công khai nên `JwtAuthenticationFilter` tự trả 401.
- `FavoriteService` không gọi repository của package khác: kiểm giày qua `ProductCatalogService.isPublished`, lấy danh sách qua `ProductCatalogService.favoriteCards` → `ProductRepository.listFavoriteCards` (JOIN `favorite` + `product` + ảnh 1, chỉ chọn cột của thẻ nên không kéo `description`).
- 5 request `add` đồng thời cho một giày vẫn ra một dòng, nhờ unique + `INSERT IGNORE`.

## 6. Giao diện

**Route** `routes/_shop/favorites.tsx` thay trang tạm: `beforeLoad` bắt đăng nhập, `<title>` "Favourites | Nike". Thành phần ở `components/shop/favorite/` (`favorite-button`, `favorite-icon-button`, `favorites-page`, `favorites-skeleton`, `cart-favorites-section`); hook `use-favorite` (`isFavorite`, `toggle`, `pending`) và `use-pending-favorite`; query `["favorites", "list"]` chỉ bật khi có token, add / remove cập nhật lạc quan trong `onMutate`, `onError` trả cache + toast, `onSettled` invalidate. Cập nhật lạc quan khi thêm đặt một thẻ tạm vào cache (danh sách và khối giỏ lọc bỏ), `invalidate` rồi thay bằng thẻ thật. Việc thêm sau khi đăng nhập đi qua server (không lạc quan) để nút chỉ đổi khi đã ghi.

![Trang chi tiết sau khi thích](img/yeu-thich/02-pdp-favourited.png)
Trang chi tiết Air Force 1 sau khi bấm: nút viền dưới "Add to Bag" đổi thành "Favourited" với tim tô đen (TC-07).

![Trang Favourites có một mục](img/yeu-thich/01-favourites-co-the.png)
`/favorites` với H1 "Favourites" và số mục "(1)", một thẻ "Nike Air Force 1 '07" giá 2.929.000 ₫, tim đen ở góc ảnh để bỏ (TC-07).

![Danh sách nhiều mục](img/yeu-thich/03-favourites-danh-sach.png)
Ba mục xếp theo thứ tự mới thích trước (Magic Ball, Nike Calm 2.0, Air Force 1); Nike Calm 2.0 hiện giá giảm 815.000 ₫, giá gốc gạch ngang và "% off" (TC-09).

![Danh sách trống](img/yeu-thich/04-favourites-rong.png)
Bỏ hết các mục: "Items added to your Favourites will be saved here." và nút đen "Shop All Shoes" dẫn về `/w` (TC-09).

![Khối Favourites ở giỏ hàng](img/yeu-thich/05-gio-hang-favourites.png)
Trang `/cart` có nút ♡ tròn cạnh bộ chọn số lượng ở mỗi dòng; hai dòng đã thích nên tim tô đen. Khối "Favourites" nằm cuối trang (TC-11).

![Favourites trên mobile](img/yeu-thich/06-favourites-mobile.png)
Trên điện thoại lưới thẻ có 2 cột cùng hàng, số mục "(2)" cạnh tiêu đề; toast "Welcome back" là của lần đăng nhập vừa xong (TC-12).

Một số chi tiết:
- Nút ở trang chi tiết (`pdp-favorite`) cao 60px bo 30px như "Add to Bag", cách 12px. Trong lúc tải `my-list` nút hiện "Favourite" nhưng bị khoá. Giày "Sold Out" vẫn thích được.
- Thẻ trong `/favorites` dùng lại `ProductCard` (thêm prop `showDiscount` để hiện "% off"), lưới 3 cột desktop / 2 cột dưới 960px, trống thì hiện `favorites-empty`, đang tải thì 6 khung xương.
- Toast lỗi nằm ở `onError` của mutation options cùng `meta.silentError: true` thay cho `meta.errorMessage`, vì chuỗi do plan cố định còn `MutationCache` luôn ưu tiên message của backend.
- Đổi hoặc thoát tài khoản thì cache `["favorites"]` bị xoá (`account.ts`).

## 7. Kiểm thử

Test nghiệm thu viết trước khi code: API ở [`yeu-thich.api.spec.js`](../../automation/tests/api/yeu-thich.api.spec.js) (TC-01 → TC-06), giao diện ở [`yeu-thich.spec.js`](../../automation/tests/favorites/yeu-thich.spec.js) (TC-07 → TC-13), a11y ở `tests/a11y/kiem-thu-giao-dien.spec.js` (TC-14), JUnit ở [`FavoriteServiceTest.java`](../../backend/business/src/test/java/vn/aeoc/business/favorite/service/FavoriteServiceTest.java). Mỗi test dùng một khách mới do `newCustomer` (`automation/utils/accounts.js`) tạo để danh sách yêu thích riêng.

| ID | Loại | Nội dung | Kết quả |
|---|---|---|---|
| TC-01 | api | Thêm + danh sách (thứ tự, thẻ, gọi lặp) | Pass |
| TC-02 | api | Bỏ yêu thích (gồm `productId` không tồn tại) | Pass |
| TC-03 | api | Lỗi thêm: 404 × 4, 400 × 2, 405 | Pass |
| TC-04 | api | Cô lập theo người dùng; không token / token sai → 401 | Pass |
| TC-05 | api | 5 lần `add` đồng thời → một dòng | Pass |
| TC-06 | api | Giày bị ẩn rồi xuất bản lại (`@stock`, dùng `ProductAdminApi` của `quan-ly-giay`) | Pass |
| TC-07 | e2e | Thích / bỏ thích ở trang chi tiết, qua F5 và `/favorites` | Pass |
| TC-08 | e2e | Chưa đăng nhập bấm ♡ → đăng nhập → tự thêm | Pass |
| TC-09 | e2e | Trang Favourites: thứ tự, giá giảm, bỏ thích, rỗng | Pass |
| TC-10 | e2e | `/favorites` bắt đăng nhập | Pass |
| TC-11 | e2e | Giỏ hàng: ♡ ở dòng + khối Favourites | Pass |
| TC-12 | e2e | Mobile (mobile-chrome) | Pass |
| TC-13 | e2e | Lỗi mạng khi thích / bỏ thích (`@mock`) | Pass |
| TC-14 | e2e | a11y `/favorites` (có thẻ + rỗng) và nút ở trang chi tiết | Pass |
| TC-15 | unit | `add` (404, `insertIgnore` với `userId` từ tham số, đã thích) | Pass |
| TC-16 | unit | `remove`, `myList` | Pass |

| Tổng hợp | Kết quả |
|---|---|
| JUnit `FavoriteServiceTest` | 6/6 pass; `mvn -pl business,app -am test` BUILD SUCCESS (business 68 test, app 3) |
| Playwright API `yeu-thich.api.spec.js` | pha thường 5/5, pha `@stock` 1/1; lặp 6 lần liên tiếp đều xanh |
| Playwright API cả nhóm `pnpm test:api` | pha thường 145/145, pha `@stock` 28/28 |
| Playwright giao diện lát này, chromium | 10/10 chạy (TC-07 → 11, TC-13 cùng các test setup) + 1 bỏ qua theo thiết kế (TC-12 chỉ mobile); TC-12 ở mobile-chrome xanh |
| TC-14 a11y (chromium + mobile-chrome) | 6/6 (kèm setup) |
| Hồi quy `tests/favorites tests/product-detail tests/cart tests/home`, chromium | 78 pass, 7 bỏ qua |
| Smoke `api` + `chromium` + `mobile-chrome` | pha thường 59 pass / 20 bỏ qua, pha `@stock` 10 pass / 2 bỏ qua |
| Chạy `--headed` (slowMo 400, 1 worker) | 10 pass; chụp ảnh 01 → 05 |
| `pnpm build`, `pnpm lint`, `pnpm check:tags` | Xanh (frontend 1 cảnh báo cũ; automation 0 lỗi, 31 cảnh báo cũ; `check:tags` 1187 test 0 lỗi) |

Số vòng sửa: backend 0 (API xanh ngay sau khi thêm retry cho `newCustomer`, xem mục 8), frontend 0 vòng sửa code; sửa 1 chỗ spec (TC-12, xem mục 8).

## 8. Điểm lệch plan, lỗi đã biết và việc còn lại

Lệch plan:
- **Số migration** là `V2__favorite.sql` (không phải `V3` như §11 của plan) vì lát này cook trước `don-cua-toi`.
- **testid dòng giỏ**: trang giỏ hiện có dùng `cart-item` (lát `gio-hang`), plan viết `cart-line`; giữ `cart-item`, chỉ thêm `cart-line-favorite` bên trong.
- **`my-list` chỉ chọn cột của thẻ** nên `styleCode`, `description`, `totalStock`… là null đúng §5.1; thẻ trong `/favorites` có testid `favorite-card-link` cho link để không trùng `product-card`.
- **Spec cũ sửa có chủ đích**: `data/shop-routes.json` bỏ `/favorites` (giờ bắt đăng nhập, quét chữ tiếng Việt của trang này nằm ở TC-07) và `giao-dien-nike` TC-25 bỏ `/favorites` khỏi danh sách trang tạm.
- **TC-12** bỏ thẻ "Nike Air Force 1 '07" bằng tên thay vì `card(0)` (đó là Magic Ball vì mới nhất đứng đầu) để khớp kết quả mong đợi "nút Favourite" ở trang chi tiết Air Force 1.
- Nút ♡ không lên thẻ ở `/w` / trang chủ, trang Favourites không có chọn size / "Add to Bag" (đề xuất mặc định của plan).

**Lỗi đã biết (có sẵn từ trước, ngoài phạm vi lát; đã sửa ở lát [`sua-deadlock-dang-ky`](sua-deadlock-dang-ky.md)): deadlock `refresh_token` khi đăng ký song song.** Đăng ký nhiều tài khoản **cùng lúc** thỉnh thoảng trả 400 "Invalid request / Invalid data" (khoảng 1 trong 3 lần chạy 4 worker). Nguyên nhân: `RefreshTokenService.issue` gọi `deleteExpiredByUserId` (gap lock trên index `user_id`) rồi `insert` trong cùng transaction của `UserService.register`; hai đăng ký đồng thời giữ gap lock của nhau nên InnoDB báo deadlock (thấy ở `SHOW ENGINE INNODB STATUS`: hai câu `insert into refresh_token`). `GlobalExceptionHandler.handleDataAccessException` che lỗi thành "Invalid data". Test né bằng cách `newCustomer` thử lại tối đa 4 lần khi đăng ký trả 400 (transaction đã rollback nên không để lại user). Đề xuất sửa ở lát riêng: bỏ `deleteExpiredByUserId` khỏi transaction đăng ký, hoặc dọn token hết hạn bằng job riêng.

**Đã sửa** ở lát `sua-deadlock-dang-ky`: `register` dùng `RefreshTokenService.issueForNewUser` (không `deleteExpiredByUserId`), đăng ký song song 19/80 → 80/80 thành công, `newCustomer` không còn thử lại. Đoạn mô tả trên giữ nguyên làm ghi chép lúc phát hiện. Deadlock còn lại ở `user_app` khi đăng ký **trùng email** đồng thời (xác suất thấp) ghi ở issue [#13](https://github.com/Julytus/NIKE/issues/13).
