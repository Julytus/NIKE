# Task: quan-ly-don-hang — frontend (agy)

Plan: `plan/quan-ly-don-hang.md` (duyệt 2026-12-12). Đọc §2, §3, §5, §6 (nguồn sự thật cho mọi chuỗi giao diện), §8, §9 (TC-11 → TC-19).
Quy tắc: `AGENTS.md`, `frontend/AGENTS.md` (gồm mục "Skill UI/UX": skill `shadcn` + `ui-ux-pro-max` ở `.agents/skills/`).
Backend **đã xong và đang chạy** ở :9500 (Flyway V4, endpoint `/api/shop-order/list`, `status-count`, `detail`, `status/{id}`).

## Target
- Route mới `/admin/orders` (danh sách) và `/admin/orders/$code` (chi tiết), resource code `SHOP_ORDER` (actions VIEW / UPDATE).
- Mẫu nên đọc trước để làm giống: `src/routes/admin/products.index.tsx`, `src/routes/admin/products.$id.tsx`, `src/components/admin/product/**` (bảng `DataTableAdvanced`, `TableSearchFilter`, debounce, search params có validate, `AdminPermissionGuard`, `AdminLoadError`, quyền `canView` / `canUpdate`), `src/components/admin/sidebar/admin-sidebar.tsx`, trang khách `src/components/shop/order/**` + `src/lib/shop/order-status.ts` (nhãn, hộp huỷ `AlertDialog` luôn mount).

## Việc cần làm
1. `pnpm api:types`. `src/lib/types/shop-order.ts`: thêm `confirmedTime`, `shippedTime`, `deliveredTime` (`string | null`), `cancelledBy` (`CancelledBy | null`, `"CUSTOMER" | "STORE"`), `customerName?`, `customerEmail?`; kiểu `OrderStatusCount` (6 khoá `ALL`, `PLACED`, `CONFIRMED`, `SHIPPING`, `DELIVERED`, `CANCELLED` → number).
2. **Mới** `src/lib/axios/shop-order-admin.ts`: `getAdminOrders({keyword, status, page, size})` (`GET shop-order/list`), `getOrderStatusCount(keyword?)` (`GET shop-order/status-count`), `getAdminOrder(code)` (`GET shop-order/detail?code=`), `changeOrderStatus(id, status)` (`POST shop-order/status/{id}` body `{ status }`). Đúng §5 (path, field, kiểu phân trang như `product-admin.ts`).
3. **Mới** `src/lib/tanstack/options/shop-order-admin.ts`: key `["admin-orders", "list", …]`, `["admin-orders", "count", keyword]`, `["admin-orders", "detail", code]`. Mutation đổi trạng thái: `onSuccess` `setQueryData` chi tiết + toast §6.3 ("Order confirmed" / "Order marked as shipped" / "Order marked as delivered" / "Order cancelled"); `onError` toast **nguyên văn** message backend; `onSettled` invalidate `["admin-orders"]` (danh sách, số đếm tab, badge sidebar, chi tiết đều làm mới — chi tiết bị lỗi thì tải lại để hiện trạng thái thật).
4. `src/lib/shop/order-status.ts`: thêm `nextStatus(status)` (PLACED→CONFIRMED→SHIPPING→DELIVERED, còn lại null), `nextActionLabel(status)` ("Confirm Order" / "Mark as Shipped" / "Mark as Delivered"), `storeCanCancel(status)` (PLACED / CONFIRMED), `formatAdminDate(iso)` → `dd/MM/yyyy HH:mm`. Nhãn trạng thái dùng chung với cửa hàng (bảng §6.2).
5. Route **mới** `src/routes/admin/orders.index.tsx` (search params validate: `keyword?` string, `status?` một trong 5 trạng thái, `page?` số), `src/routes/admin/orders.$code.tsx`. Bọc `AdminPermissionGuard code="SHOP_ORDER"`. `<title>` đúng §6.2 / §6.3 ("Orders | Nike Admin", "Order <mã> | Nike Admin").
6. Component **mới** ở `src/components/admin/order/`: `order-list.tsx`, `columns.tsx`, `order-status-tabs.tsx`, `order-status-badge.tsx`, `order-detail.tsx`, `order-actions.tsx` (nút chính + huỷ + hộp xác nhận, dùng chung cho menu dòng), `order-timeline.tsx`, `order-not-found.tsx`. Bám đúng §6.2 / §6.3: H1, mô tả, tab "All (<n>)"…, placeholder ô tìm, đếm "<n> orders" / "1 order", tên cột, menu "⋯" (aria-label "Actions for order <mã>", mục "View Details" + bước tiếp + "Cancel Order"), trạng thái rỗng 2 kiểu + "Clear Filters", badge 5 màu, Breadcrumb "Orders / <mã>" (giữ bộ lọc cũ), "Placed on …", 4 `Card` + Timeline `<ol>`, dòng chỉ xem, "Updating…" / "Cancelling…" khoá nút, hộp huỷ, "Order not found" + "Back to Orders".
7. `src/components/admin/sidebar/admin-sidebar.tsx`: nhóm **"Sales"** giữa "Catalog" và "System", mục "Orders" (icon `ShoppingBag`, chỉ khi `canView("SHOP_ORDER")`), badge số đơn `PLACED` từ `status-count` không từ khoá (testid `admin-orders-pending`, aria-label "<n> orders to confirm", 0 thì không hiện). Dùng cùng query key `["admin-orders", "count", …]` để badge tự làm mới sau khi đổi trạng thái (không cần F5). Không gọi `status-count` khi thiếu quyền.
8. Trang khách (§6.4): nơi render `order-cancelled-note` hiện "Cancelled by Nike on <MMM d, yyyy>" khi `cancelledBy === "STORE"`, giữ "Cancelled on <MMM d, yyyy>" khi `CUSTOMER` / null. Không đổi gì khác ở cửa hàng.

## Ràng buộc
- Chuỗi giao diện **nguyên văn §6** (kể cả dấu "…" một ký tự trong "Updating…", "Cancelling…"). testid đúng §6: `admin-orders-pending`, `admin-order-count`, `admin-order-row` (+ `data-order-code`), `admin-order-status`, `admin-order-next`, `admin-order-cancel`, `admin-order-readonly`, `admin-order-item`, `admin-order-timeline`.
- Spec nghiệm thu Claude viết sẵn, đọc để biết selector, **KHÔNG sửa**: `automation/tests/admin/quan-ly-don-hang.spec.js`, page object `automation/pages/AdminOrderListPage.js`, `automation/pages/AdminOrderDetailPage.js`, `automation/pages/AdminLayout.js`. Lưu ý selector: hộp huỷ là `role="alertdialog"` có tên "Cancel order <mã>?"; `Card` nhận ra qua `[data-slot="card"]` + `[data-slot="card-title"]` (component shadcn có sẵn); breadcrumb `navigation` tên "breadcrumb"; tab `role="tab"` tên "Confirmed (1)"; ô của bảng tìm theo `<thead> th`.
- Component shadcn có sẵn trong `components/ui/` (không cần `shadcn add`): `tabs`, `table`, `badge`, `button`, `card`, `dropdown-menu`, `alert-dialog`, `breadcrumb`, `separator`, `skeleton`, `sonner`, `tooltip`, `empty`.
- Theo `frontend/AGENTS.md`: không fetch trong `useEffect`, dùng TanStack Query options; phần tử tương tác có nhãn / aria-label; tiền dùng `formatVnd`.
- Quản trị chỉ desktop, nhưng chi tiết đơn dưới 1024px thành 1 cột.

## Phạm vi được sửa
Chỉ `frontend/**` và `plan/quan-ly-don-hang.md` §12 (một dòng kết quả). Không sửa `automation/**`, `backend/**`. Không restart backend. Không commit, không đổi branch, không `git stash/reset/checkout/clean`.

## Nghiệm thu (tự chạy; `worker_done` chỉ dán dòng tóm tắt — dòng cuối build, số error lint, `N passed / M failed` — không dán log đầy đủ)
1. `cd frontend && pnpm build` xanh.
2. `pnpm lint` 0 error.
3. Từ `automation/` (frontend dev server do Playwright tự bật theo cấu hình; nếu cổng 5173 đã có server thì dùng lại):
   - `pnpm exec playwright test tests/admin/quan-ly-don-hang.spec.js --project=chromium --reporter=line` (pha thường: TC-16a / TC-16b)
   - `E2E_STOCK=1 pnpm exec playwright test tests/admin/quan-ly-don-hang.spec.js --project=chromium --workers=1 --reporter=line` (TC-11 → TC-15, TC-17)
   Test đỏ: đọc `automation/test-results*/<test>/error-context.md`, sửa frontend; nếu tin spec sai plan thì hỏi coordinator (không tự sửa spec).
4. Báo cáo có dòng "Skill: …" (component shadcn đã dùng, quy tắc UX đã áp).
