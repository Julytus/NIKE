# Dữ liệu mẫu cho `tests/api/tai-lieu-kiem-thu.api.spec.js`

Plan `tai-lieu-kiem-thu` §7 mục 6. Không phải plan thật: script `pnpm docs:test-cases` chỉ đọc `plan/` của repo, không đọc thư mục này.

- `read/plan/`: TC-01 (đọc bảng §9): `A.md` `done` 3 TC (một ô có `\|`), `B.md` `draft`, `_template.md`.
- `repo/`: một "repo" thu nhỏ (plan/, backend/, docs/) cho TC-02 → TC-08. Danh sách test, `results.json` và surefire XML do spec tự dựng (thư mục `target/` bị gitignore).
