# Task: dashboard-giay — frontend (agy)

Plan: `plan/dashboard-giay.md` (duyệt 2026-12-12). Đọc §1, §2, §5.1 (hình dạng response), §6 (nguồn sự thật cho mọi chuỗi giao diện), §8, §9 (TC-11 → TC-16).
Quy tắc: `AGENTS.md`, `frontend/AGENTS.md` (gồm mục "Skill UI/UX": skill `shadcn` + `ui-ux-pro-max` ở `.agents/skills/`).
Backend **đã xong và đang chạy** ở :9500 (Flyway V5, endpoint `GET /api/dashboard/summary?days=7|30`, resource `DASHBOARD` VIEW).

## Target
- Route có sẵn `/admin` (`src/routes/admin/index.tsx`, mục "Home" ở sidebar). Resource code `DASHBOARD` (action VIEW).
- Mẫu nên đọc trước: `src/routes/admin/orders.index.tsx` (search params có validate), `src/lib/axios/shop-order-admin.ts` + `src/lib/tanstack/options/shop-order-admin.ts`, `src/hooks/use-can-view.ts` (`canView`, `isPending`), `src/components/admin/admin-list-error.tsx`, `src/components/admin/order/order-detail.tsx` (ảnh sản phẩm + `ImageOff`), `src/components/ui/chart.tsx` (recharts 3.8 qua shadcn), `src/lib/shop/order-status.ts` (`formatOrderDate`), `src/lib/utils/money.ts` (`formatVnd`).

## Việc cần làm
1. `pnpm api:types`. **Mới** `src/lib/types/dashboard.ts`: `DashboardSummaryDTO` đúng §5.1 (gồm `DashboardDay`, `DashboardTopProduct`, `DashboardLowStock`, `DashboardLowStockProduct`; `imageUrl: string | null`), `DashboardDays = 7 | 30`.
2. **Mới** `src/lib/axios/dashboard.ts`: `getDashboardSummary(days)` → `GET dashboard/summary?days=<days>`.
   **Mới** `src/lib/tanstack/options/dashboard.ts`: `DASHBOARD_QUERY_KEY = ["dashboard"]`, `createDashboardSummaryQueryOptions(days)` key `["dashboard", "summary", days]`, `placeholderData: keepPreviousData`, `retry: 1`; **giữ `staleTime` mặc định 0** (bấm "Home" quay lại là tải lại — TC-16, TC-17).
3. **Mới** `src/lib/dashboard.ts`: `dashboardSearchSchema` (zod: `days` chỉ nhận `30`, giá trị khác — `abc`, `8`, `7` — bỏ bằng `.catch(undefined)`), `shortDay("2026-12-06")` → `"Dec 6"` (đọc thẳng chuỗi, không qua `Date`), `compactVnd(10000000)` → `"10M"` (0 → `"0"`, 500000 → `"500K"` hoặc `"0.5M"` tuỳ, miễn ngắn), `formatCount(n)` → dấu chấm ngăn nghìn như tiền (`1234` → `"1.234"`). Ngày đầy đủ dùng lại `formatOrderDate`, tiền dùng `formatVnd`.
4. `src/routes/admin/index.tsx`: `validateSearch: dashboardSearchSchema`; giữ `head` title "Dashboard | Nike Admin". `useCanView().isPending` → chỉ H1 + skeleton (không nháy trang chào); có `canView("DASHBOARD")` → `DashboardPage`; không → trang chào hiện có (chuyển nguyên văn sang `admin-welcome.tsx`, giữ "Pick a feature from the sidebar to get started." + thẻ "Account" + "Email: …"). **Không** bọc `AdminPermissionGuard`. **Không** gọi `dashboard/summary` khi không có quyền (`enabled` hoặc chỉ mount `DashboardPage` khi có quyền).
5. **Mới** `src/components/admin/dashboard/`:
   - `dashboard-page.tsx`: query, bố cục §6.2 (đầu trang → 4 thẻ → biểu đồ → hai bảng), trạng thái tải / lỗi.
   - `period-switch.tsx`: `role="group"` `aria-label="Period"`, hai `button` "Last 7 days" / "Last 30 days" với `aria-pressed`. Chọn 30 → `navigate({ search: { days: 30 } })`; chọn 7 → `search: {}` (bỏ khoá `days`). Mỗi lần đổi là **một mục lịch sử** (không `replace`).
   - `stat-card.tsx`: testid thẻ (`dashboard-revenue` / `dashboard-orders` / `dashboard-pending` / `dashboard-restock`), số lớn testid `dashboard-stat-value`, nhãn phạm vi, dòng phụ đúng bảng §6.2. Thẻ "To confirm": link "View orders" → `/admin/orders?status=PLACED` khi `canView("SHOP_ORDER")`, không thì chữ "Waiting for confirmation".
   - `revenue-chart.tsx`: `Card` testid `dashboard-chart`, tiêu đề "Revenue by day", mô tả `"<formatOrderDate(from)> – <formatOrderDate(to)>"` (dấu gạch "–" en dash, có khoảng trắng hai bên). Biểu đồ + bảng `sr-only` + trạng thái rỗng testid `dashboard-chart-empty` (khi `revenue === 0`: **không render biểu đồ**, tức không có `.recharts-surface`).
   - `top-products.tsx`, `low-stock.tsx`, `product-cell.tsx` (ảnh 40×40 + tên, link `/admin/products/<id>` khi `canView("PRODUCT")`, không thì chữ thường; `imageUrl` null → `ImageOff`), `dashboard-skeleton.tsx`, `admin-welcome.tsx`.
6. recharts: `BarChart` một chuỗi `dataKey="revenue"`, `isAnimationActive={false}`, `accessibilityLayer={false}`, `radius={[4, 4, 0, 0]}`, màu `var(--chart-1)` (qua `ChartConfig` của `chart.tsx`), `CartesianGrid vertical={false}` (lưới ngang — **bắt buộc**, page object rê chuột theo `.recharts-cartesian-grid`), không `Legend`, không `LabelList`, cao 280px, rộng hết thẻ. Trục X `tickFormatter={shortDay}` (kỳ 30 để recharts tự thưa nhãn, nhãn không đè nhau), trục Y `tickFormatter={compactVnd}`. Chữ trục dùng màu chữ (`fill-muted-foreground` / `currentColor`), không dùng màu cột. Phần tử vẽ (`ChartContainer` hoặc wrapper) `aria-hidden="true"`.
   Tooltip tuỳ biến (`content`), phần tử gốc testid `dashboard-chart-tooltip`, ba dòng: `formatOrderDate(date)` ("Dec 11, 2026"), `formatVnd(revenue)`, `"<n> order delivered"` / `"<n> orders delivered"` (1 → "order").
7. Bảng ẩn (`sr-only`) ngay trong thẻ biểu đồ: `<table>` caption "Revenue by day", `<th>` "Date", "Revenue", "Orders delivered"; mỗi ngày một `<tr data-testid="dashboard-day">` đủ `days` dòng, **ô thứ nhất chứa nhãn ngày có chữ "Dec 11"** (vd "Dec 11" hoặc "Dec 11, 2026"), ô 2 `formatVnd(revenue)`, ô 3 `formatCount(deliveredOrders)`.
8. Bảng "Top products" (`Card` testid `dashboard-top-products`) / "Low stock" (`Card` testid `dashboard-low-stock`): tiêu đề, mô tả, tên cột, chuỗi rỗng đúng §6.2; dòng `<tr data-testid="dashboard-top-row">` / `dashboard-low-row`. **Mỗi dòng có đúng 3 / 4 ô `td`/`th`**, ô đầu chứa ảnh + tên (ảnh không có chữ, `alt=""`), các ô sau là số (`formatCount`) / tiền (`formatVnd`), căn phải. Hai bảng cạnh nhau từ 1024px (`lg:grid-cols-2`), dưới thì một cột. Bốn thẻ: `grid-cols-1 sm:grid-cols-2 xl:grid-cols-4`.
9. Trạng thái (§6.2 "Trạng thái"):
   - Tải lần đầu (chưa có dữ liệu, không lỗi): `dashboard-skeleton.tsx` testid `dashboard-skeleton`, `aria-busy="true"`, đúng bố cục.
   - Đổi kỳ / tải lại / bấm "Try Again": giữ số cũ (`keepPreviousData`), vùng nội dung `aria-busy="true"` + mờ nhẹ (`opacity-60`) **khi `isFetching`**; xong thì **không còn phần tử nào có `aria-busy="true"`** trên trang (TC-14 khẳng định `[aria-busy="true"]` đếm 0).
   - Lỗi (`isError` và không có dữ liệu): `AdminListError title="Couldn't load the dashboard" onRetry={refetch}`; H1 + nhóm nút "Period" **vẫn hiện**. Không toast (query không bật toast). Khi bấm "Try Again", trong lúc chờ phải có `aria-busy="true"` (vd bọc vùng nội dung có `aria-busy={isFetching}` hoặc hiện skeleton khi `isFetching`), xong thì khung lỗi biến mất.
10. Sidebar, `AdminLayout`, các trang admin khác: **không sửa**.

## Ràng buộc
- Chuỗi giao diện **nguyên văn §6** (kể cả "·" trong "58 sold out · 3 low", "–" trong khoảng ngày). Mọi ngày giờ hiển thị lấy từ response, **không** dùng đồng hồ trình duyệt.
- testid đúng §6: `dashboard-revenue`, `dashboard-orders`, `dashboard-pending`, `dashboard-restock`, `dashboard-stat-value`, `dashboard-chart`, `dashboard-chart-tooltip`, `dashboard-chart-empty`, `dashboard-day`, `dashboard-top-products`, `dashboard-top-row`, `dashboard-low-stock`, `dashboard-low-row`, `dashboard-skeleton`.
- Spec nghiệm thu Claude viết sẵn, đọc để biết selector, **KHÔNG sửa**: `automation/tests/admin/dashboard-giay.spec.js`, page object `automation/pages/AdminDashboardPage.js`, dữ liệu `automation/data/dashboard.js` (`DASHBOARD_TEXT`, `DASHBOARD_7/30/EMPTY`). Lưu ý selector:
  - H1 tên theo `/^Hi[, ]/`, toàn văn "Hi, Administrator".
  - Số lớn so **khớp toàn văn** (`toHaveText`), nên phần tử `dashboard-stat-value` chỉ chứa con số.
  - Ô của bảng so bằng `locator('td, th')` + `toHaveText([...])` → số ô phải đúng 3 / 4, không thêm ô ẩn.
  - Tên sản phẩm có quyền là `link` tên đúng bằng tên sản phẩm (ảnh `alt=""` để không ghép vào tên link).
  - Thẻ "Account" kiểm bằng `getByText('Account', { exact: true })` → trang dashboard không được có chữ "Account" đứng riêng.
- Component shadcn có sẵn trong `components/ui/` (không cần `shadcn add`): `card`, `chart`, `table`, `button`, `skeleton`, `alert` (qua `AdminListError`), `toggle` (nếu muốn).
- Theo `frontend/AGENTS.md`: không fetch trong `useEffect`, dùng TanStack Query options; phần tử tương tác có nhãn; tiền dùng `formatVnd`.
- Quản trị chỉ kiểm desktop, nhưng bố cục phải gọn trên điện thoại (ảnh visual `mobile-chrome` ở TC-19 do Claude chụp sau).

## Phạm vi được sửa
Chỉ `frontend/**` và `plan/dashboard-giay.md` §12 (một dòng kết quả). Không sửa `automation/**`, `backend/**`. Không restart backend. Không commit, không đổi branch, không `git stash/reset/checkout/clean`.

## Nghiệm thu (tự chạy; `worker_done` chỉ dán dòng tóm tắt — dòng cuối build, số error lint, `N passed / M failed` — không dán log đầy đủ)
1. `cd frontend && pnpm build` xanh.
2. `pnpm lint` 0 error.
3. Từ `automation/` (frontend dev server do Playwright tự bật theo cấu hình; nếu cổng 5173 đã có server thì dùng lại):
   - `pnpm exec playwright test tests/admin/dashboard-giay.spec.js --project=chromium --reporter=line` (pha thường: TC-11 → TC-14, TC-15a, TC-15b)
   - `E2E_STOCK=1 pnpm exec playwright test tests/admin/dashboard-giay.spec.js --project=chromium --workers=1 --reporter=line` (TC-16)
   Test đỏ: đọc `automation/test-results*/<test>/error-context.md`, sửa frontend; nếu tin spec sai plan thì hỏi coordinator (không tự sửa spec).
4. Báo cáo có dòng "Skill: …" (component shadcn đã dùng, quy tắc UX đã áp).
