# Fix 1: sua-loi-csdl-tim-kiem — backend

Vòng trước: dispatch `ctx_f07e446bdcbf`. Sửa đúng lỗi dưới, không làm thêm việc khác. Plan §5.1 luật 2 và §9 TC-12 đã được Claude cập nhật.

| # | Vị trí | Vi phạm | Bằng chứng | Mong đợi |
|---|---|---|---|---|
| 1 | `backend/base/src/main/java/vn/aeoc/base/exception/GlobalExceptionHandler.java` `classify` | plan §5.1 luật 2 (mới): mã lỗi MySQL `1364` / `1366` cũng là lỗi dữ liệu → 400; hiện rơi xuống luật 3 → 500. Hồi quy `automation/tests/api/quan-ly-giay.api.spec.js` TC-07 "name null (cột NOT NULL)" | log: `Database error [POST /api/product/update] sqlState=HY000 vendorCode=1364: Field 'name' doesn't have a default value`; response 500 `INTERNAL_ERROR` | 400 `BAD_REQUEST` / "Invalid request" / `error` "Invalid data", log `WARN` không stack trace. Thứ tự luật giữ nguyên (luật 1 trước luật 2) |
| 2 | `backend/base/src/test/java/vn/aeoc/base/exception/GlobalExceptionHandlerTest.java` | §9 TC-12 thêm 2 ca | — | `assertInvalid` cho `new SQLException("Field 'name' doesn't have a default value", "HY000", 1364)` và `("Incorrect integer value", "HY000", 1366)` |

Cập nhật javadoc của `classify` cho khớp luật 2 mới.

## Nghiệm thu (dán dòng tóm tắt)

1. `cd backend && mvn -q "-Djooq.codegen.skip=true" test` xanh — dòng `Tests run` của `GlobalExceptionHandlerTest` + tổng.
2. `sh scripts/ai/backend-restart.sh`.
3. `cd automation && E2E_STOCK=1 pnpm exec playwright test tests/api/quan-ly-giay.api.spec.js --project=api --reporter=line -g "TC-07"` xanh.
4. `cd automation && pnpm exec playwright test tests/api/sua-loi-csdl-tim-kiem.api.spec.js --project=api --reporter=line` → 10 passed.
