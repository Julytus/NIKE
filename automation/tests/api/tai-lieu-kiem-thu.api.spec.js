import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { expect, test } from '@playwright/test';
import ExcelJS from 'exceljs';

import { generate, parsePlans } from '../../scripts/lib/catalog.mjs';

/**
 * Lát `tai-lieu-kiem-thu` (plan/tai-lieu-kiem-thu.md §5, §9 TC-01 → TC-08): script `pnpm docs:test-cases`
 * sinh `test-cases.xlsx` + `ma-tran-truy-vet.md`. Kiểm hàm thuần của `scripts/lib/catalog.mjs` trên dữ liệu
 * mẫu `data/catalog-fixture/` — không gọi backend, không mở trình duyệt.
 *
 * Giao diện hàm (hợp đồng giữa spec và script, ghi ở plan/tasks/tai-lieu-kiem-thu-a.md):
 * - `parsePlans(planDir)` → `{ plans: [{ slug, title, status, file, tcs: [{ id, type, desc, pre, steps, expected, line }] }], errors }`
 * - `generate({ root, tests, resultsFile, outDir, check })` → `Promise<{ exitCode, messages, catalog }>`;
 *   `tests` là danh sách như `--list` (file tương đối `tests/`, `tags` không có `@`, `annotations`).
 */

const here = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE = path.resolve(here, '../../data/catalog-fixture');
const STARTED = '2026-12-01T08:00:00.000Z';

const TC_HEADERS = [
  'Mã',
  'Lát',
  'Chức năng',
  'Loại',
  'Hình thức',
  'Ưu tiên',
  'Mô tả',
  'Tiền điều kiện',
  'Bước',
  'Dữ liệu kiểm thử',
  'Kết quả mong đợi',
  'Spec / lớp test',
  'Tag',
  'Project',
  'Số ca',
  'Kết quả nghiệm thu',
  'Kết quả hồi quy',
];
const SHEETS = ['Tổng hợp', 'Test case', 'Thủ công', 'Truy vết', 'Chưa truy vết'];
const FILL = { Pass: 'FFC6EFCE', Fail: 'FFFFC7CE' };

/**
 * @typedef {{ title: string, file: string, line: number, tags: string[], project: string, phase: string,
 *   annotations: { type: string, description: string }[], status?: string }} FakeTest
 */

/** @returns {FakeTest} */
const t = (file, line, title, project, status, extra = {}) => ({
  title,
  file,
  line,
  tags: ['regression'],
  project,
  phase: 'main',
  annotations: [],
  status,
  ...extra,
});

/** Danh sách test giả của repo mẫu (status = kết quả trong results.json; undefined = không có trong kết quả). */
function fakeTests() {
  const smoke = { tags: ['smoke'] };
  return [
    // A TC-01: data-driven 3 ca cùng dòng × 2 project → Pass
    ...['api', 'chromium'].flatMap((p) =>
      ['a', 'b', 'c'].map((c) =>
        t('api/A.api.spec.js', 10, `TC-01 lọc ca ${c}`, p, 'expected', smoke)
      )
    ),
    // A TC-02: api đạt, chromium lỗi → Fail
    t('api/A.api.spec.js', 20, 'TC-02 hai project', 'api', 'expected'),
    t('api/A.api.spec.js', 20, 'TC-02 hai project', 'chromium', 'unexpected'),
    // A TC-03: test khác file, gắn annotation → Flaky
    t('a11y/x.spec.js', 5, 'TC-42 trang A không vi phạm', 'chromium', 'flaky', {
      tags: ['regression', 'a11y'],
      annotations: [{ type: 'tc', description: 'A TC-03' }],
    }),
    // A TC-06: chỉ skipped → Skip
    t('api/A.api.spec.js', 30, 'TC-06 bị bỏ qua', 'api', 'skipped'),
    // A TC-07: không có trong results.json → Chưa chạy
    t('api/A.api.spec.js', 40, 'TC-07 chưa chạy', 'api', undefined),
    // Test mồ côi: file không phải slug, không annotation
    t('admin/zz.spec.js', 3, 'TC-01 mồ côi', 'chromium', 'expected'),
  ];
}

/** results.json dạng reporter JSON của Playwright, dựng từ danh sách test giả. */
function resultsJson(tests) {
  const byFile = new Map();
  for (const x of tests.filter((x) => x.status)) {
    if (!byFile.has(x.file)) byFile.set(x.file, new Map());
    const specs = byFile.get(x.file);
    const key = `${x.line}|${x.title}`;
    if (!specs.has(key))
      specs.set(key, { title: x.title, file: x.file, line: x.line, tags: x.tags, tests: [] });
    specs.get(key).tests.push({
      projectName: x.project,
      annotations: x.annotations,
      status: x.status,
      results: [],
    });
  }
  return {
    config: { rootDir: 'tests' },
    stats: { startTime: STARTED, duration: 1000, expected: 0, unexpected: 0, flaky: 0, skipped: 0 },
    suites: [...byFile].map(([file, specs]) => ({
      title: file,
      file,
      specs: [...specs.values()],
      suites: [],
    })),
  };
}

/**
 * Chép đệ quy. Không dùng `fs.cpSync`: trên Windows (Node 22) nó mã hoá sai đường dẫn có dấu tiếng Việt
 * (thư mục `outputPath` lấy theo tiêu đề test) → file chép sang chỗ khác.
 */
function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const from = path.join(src, e.name);
    const to = path.join(dest, e.name);
    if (e.isDirectory()) copyDir(from, to);
    else fs.copyFileSync(from, to);
  }
}

/** Chép repo mẫu sang thư mục tạm của test, dựng results.json + surefire XML. */
function prepare(testInfo, name = 'repo') {
  const root = testInfo.outputPath(name);
  copyDir(path.join(FIXTURE, 'repo'), root);
  const reports = path.join(root, 'backend/mod/target/surefire-reports');
  fs.mkdirSync(reports, { recursive: true });
  fs.writeFileSync(
    path.join(reports, 'TEST-vn.x.AServiceTest.xml'),
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<testsuite name="vn.x.AServiceTest" tests="2" failures="0" errors="0" skipped="0">\n' +
      '  <testcase name="tong" classname="vn.x.AServiceTest"/>\n' +
      '  <testcase name="phanTram" classname="vn.x.AServiceTest"/>\n' +
      '</testsuite>\n'
  );
  const tests = fakeTests();
  const resultsFile = path.join(root, 'results.json');
  fs.writeFileSync(resultsFile, JSON.stringify(resultsJson(tests)));
  return { root, tests, resultsFile, outDir: path.join(root, 'out') };
}

/** Đọc một sheet thành mảng object theo hàng tiêu đề. */
function rowsOf(ws) {
  const head = /** @type {any[]} */ (ws.getRow(1).values).slice(1);
  const rows = [];
  ws.eachRow((row, n) => {
    if (n === 1) return;
    const values = /** @type {any[]} */ (row.values).slice(1);
    rows.push(Object.fromEntries(head.map((h, i) => [h, values[i] ?? ''])));
  });
  return rows;
}

async function readBook(file) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  return wb;
}

/** Mọi giá trị ô của mọi sheet (so hai lần sinh). */
function cellDump(wb) {
  return wb.worksheets.map((ws) => ({
    name: ws.name,
    rows: ws
      .getSheetValues()
      .map((r) => (Array.isArray(r) ? r.map((v) => JSON.stringify(v ?? null)) : null)),
  }));
}

test.describe('tai-lieu-kiem-thu — script sinh bộ test case', () => {
  test('TC-01 đọc bảng §9 của plan @regression', async () => {
    const { plans, errors } = parsePlans(path.join(FIXTURE, 'read/plan'));
    expect(errors).toEqual([]);
    expect(plans.map((p) => p.slug)).toEqual(['A']);
    const [a] = plans;
    expect(a.title).toBe('Chức năng A — đọc bảng');
    expect(a.tcs.map((x) => x.id)).toEqual(['TC-01', 'TC-02', 'TC-03']);
    expect(a.tcs[0]).toMatchObject({
      id: 'TC-01',
      type: 'api',
      desc: 'Lọc `days=7|30`',
      pre: 'có dữ liệu `data/a.json`',
      steps: 'gọi API',
      expected: '200',
    });
    expect(a.tcs.map((x) => x.type)).toEqual(['api', 'e2e', 'unit']);

    // Trên repo thật: số TC đọc được = số dòng `| TC-` trong mục §9 của các plan done / in-progress
    const planDir = path.resolve(here, '../../../plan');
    const real = parsePlans(planDir);
    expect(real.errors).toEqual([]);
    let expected = 0;
    for (const name of fs.readdirSync(planDir)) {
      if (!name.endsWith('.md') || ['_template.md', 'README.md', 'thiet-ke-giay.md'].includes(name))
        continue;
      const text = fs.readFileSync(path.join(planDir, name), 'utf8');
      if (!/^status:\s*(done|in-progress)\b/m.test(text)) continue;
      const sec = text.split(/^## /m).find((s) => s.startsWith('9.'));
      expected += (sec?.match(/^\| TC-/gm) ?? []).length;
    }
    expect(real.plans.reduce((n, p) => n + p.tcs.length, 0)).toBe(expected);
  });

  test('TC-02 ghép Playwright cùng tên + data-driven @regression', async () => {
    const testInfo = test.info();
    const ctx = prepare(testInfo);
    const res = await generate(ctx);
    expect(res.exitCode, res.messages.join('\n')).toBe(0);

    const rows = rowsOf(
      (await readBook(path.join(ctx.outDir, 'test-cases.xlsx'))).getWorksheet('Test case')
    );
    const tc1 = rows.find((r) => r['Mã'] === 'A/TC-01');
    expect(tc1).toMatchObject({
      Lát: '9.1',
      'Chức năng': 'Chức năng A — lọc và báo cáo',
      'Hình thức': 'Tự động — Playwright API',
      'Ưu tiên': 'Cao',
      'Số ca': 3,
      Project: 'api, chromium',
      'Spec / lớp test': 'tests/api/A.api.spec.js:10',
      'Kết quả nghiệm thu': 'Pass',
    });
    expect(String(tc1['Dữ liệu kiểm thử'])).toContain('data/catalog-filters.json');
    const tc2 = rows.find((r) => r['Mã'] === 'A/TC-02');
    expect(tc2).toMatchObject({ 'Số ca': 1, 'Ưu tiên': 'Trung bình' });
    // Plan draft (B) không vào bộ test case
    expect(rows.some((r) => String(r['Mã']).startsWith('B/'))).toBe(false);
  });

  test('TC-03 annotation khác file + test mồ côi @regression', async () => {
    const testInfo = test.info();
    const ctx = prepare(testInfo);
    const res = await generate(ctx);
    expect(res.exitCode, res.messages.join('\n')).toBe(0);
    const wb = await readBook(path.join(ctx.outDir, 'test-cases.xlsx'));
    const tc3 = rowsOf(wb.getWorksheet('Test case')).find((r) => r['Mã'] === 'A/TC-03');
    expect(String(tc3['Spec / lớp test'])).toContain('tests/a11y/x.spec.js:5');
    const untraced = rowsOf(wb.getWorksheet('Chưa truy vết'));
    expect(untraced).toContainEqual(
      expect.objectContaining({ Mục: 'b', 'Mã TC': 'TC-01', Spec: 'tests/admin/zz.spec.js:3' })
    );

    // Annotation trỏ TC không có trong plan → thoát 1, không ghi file
    const bad = prepare(testInfo, 'bad');
    bad.tests.push(
      t('a11y/y.spec.js', 7, 'TC-43 sai', 'chromium', 'expected', {
        annotations: [{ type: 'tc', description: 'A TC-99' }],
      })
    );
    const err = await generate(bad);
    expect(err.exitCode).toBe(1);
    expect(err.messages.join('\n')).toContain("annotation tc 'A TC-99' không có trong plan/A.md");
    expect(fs.existsSync(path.join(bad.outDir, 'test-cases.xlsx'))).toBe(false);
  });

  test('TC-04 JUnit + --check @regression', async () => {
    const testInfo = test.info();
    const ctx = prepare(testInfo);
    const res = await generate(ctx);
    const wb = await readBook(path.join(ctx.outDir, 'test-cases.xlsx'));
    const rows = rowsOf(wb.getWorksheet('Test case'));
    for (const id of ['A/TC-04', 'A/TC-05']) {
      const r = rows.find((x) => x['Mã'] === id);
      expect(r, id).toMatchObject({ 'Hình thức': 'Tự động — JUnit', 'Kết quả hồi quy': 'Pass' });
      expect(String(r['Spec / lớp test'])).toContain('AServiceTest');
    }
    expect(res.exitCode).toBe(0);
    expect(rowsOf(wb.getWorksheet('Chưa truy vết'))).toContainEqual(
      expect.objectContaining({ Mục: 'a', 'Mã TC': 'C/TC-01' })
    );
    // TC loại khác (tai-lieu) không bị coi là thiếu test
    expect(rowsOf(wb.getWorksheet('Chưa truy vết')).some((r) => r['Mã TC'] === 'C/TC-02')).toBe(
      false
    );
    expect(rows.find((r) => r['Mã'] === 'C/TC-02')).toMatchObject({
      'Hình thức': 'Kiểm bằng lệnh / script (theo plan)',
      'Ưu tiên': 'Thấp',
    });

    // --check: không ghi file, thoát 1, in đúng mã TC thiếu
    const chk = prepare(testInfo, 'check');
    const out = await generate({ ...chk, check: true });
    expect(out.exitCode).toBe(1);
    expect(out.messages.join('\n')).toContain('C/TC-01');
    expect(fs.existsSync(chk.outDir)).toBe(false);

    // Bỏ TC thiếu khỏi plan C → --check thoát 0 (test mồ côi chỉ là cảnh báo).
    // `\r?`: máy Windows có `core.autocrlf=true` checkout fixture với CRLF.
    const planC = path.join(chk.root, 'plan/C.md');
    fs.writeFileSync(
      planC,
      fs.readFileSync(planC, 'utf8').replace(/^\| TC-01 \| unit .*\r?\n/m, '')
    );
    const ok = await generate({ ...chk, check: true });
    expect(ok.exitCode, ok.messages.join('\n')).toBe(0);
  });

  test('TC-05 tính kết quả hồi quy @regression', async () => {
    const testInfo = test.info();
    const ctx = prepare(testInfo);
    await generate(ctx);
    const wb = await readBook(path.join(ctx.outDir, 'test-cases.xlsx'));
    const rows = rowsOf(wb.getWorksheet('Test case'));
    const result = (id) => rows.find((r) => r['Mã'] === id)?.['Kết quả hồi quy'];
    expect(['A/TC-01', 'A/TC-02', 'A/TC-03', 'A/TC-06', 'A/TC-07'].map(result)).toEqual([
      'Pass',
      'Fail',
      'Flaky',
      'Skip',
      'Chưa chạy',
    ]);
    const sumA = rowsOf(wb.getWorksheet('Tổng hợp')).find((r) => r.Slug === 'A');
    expect(sumA).toMatchObject({ 'Số TC': 7, Pass: 3, Fail: 1, Flaky: 1, Skip: 1, 'Chưa chạy': 1 });
    expect(rowsOf(wb.getWorksheet('Tổng hợp')).at(-1)['Lát']).toBe('Tổng');
  });

  test('TC-06 cấu trúc xlsx @regression', async () => {
    const testInfo = test.info();
    const ctx = prepare(testInfo);
    await generate(ctx);
    const wb = await readBook(path.join(ctx.outDir, 'test-cases.xlsx'));
    expect(wb.worksheets.map((ws) => ws.name)).toEqual(SHEETS);
    const ws = wb.getWorksheet('Test case');
    expect(/** @type {any[]} */ (ws.getRow(1).values).slice(1)).toEqual(TC_HEADERS);
    expect(ws.getRow(1).getCell(1).font?.bold).toBe(true);
    expect(ws.views[0]).toMatchObject({ state: 'frozen', xSplit: 1, ySplit: 1 });
    expect(ws.autoFilter).toBeTruthy();

    const col = TC_HEADERS.indexOf('Kết quả hồi quy') + 1;
    const fillOf = (text) => {
      let argb;
      ws.eachRow((row, n) => {
        if (n > 1 && row.getCell(col).value === text) argb ??= row.getCell(col).fill?.fgColor?.argb;
      });
      return argb;
    };
    expect(fillOf('Pass')).toBe(FILL.Pass);
    expect(fillOf('Fail')).toBe(FILL.Fail);
    expect(rowsOf(ws).find((r) => r['Mã'] === 'A/TC-05')['Mô tả']).toBe('Hàm tính phần trăm');
  });

  test('TC-07 chạy lại cho cùng kết quả @regression', async () => {
    const testInfo = test.info();
    const ctx = prepare(testInfo);
    await generate(ctx);
    const out2 = path.join(ctx.root, 'out2');
    await generate({ ...ctx, outDir: out2 });
    const md1 = fs.readFileSync(path.join(ctx.outDir, 'ma-tran-truy-vet.md'));
    const md2 = fs.readFileSync(path.join(out2, 'ma-tran-truy-vet.md'));
    expect(md1.equals(md2)).toBe(true);
    const wb1 = await readBook(path.join(ctx.outDir, 'test-cases.xlsx'));
    const wb2 = await readBook(path.join(out2, 'test-cases.xlsx'));
    expect(cellDump(wb2)).toEqual(cellDump(wb1));
    expect(new Date(wb1.created).toISOString()).toBe(STARTED);
    expect(md1.toString('utf8')).toContain('# Ma trận truy vết yêu cầu → test case → spec');
  });

  test('TC-08 ca thủ công + yêu cầu @regression', async () => {
    const testInfo = test.info();
    const ctx = prepare(testInfo);
    const res = await generate(ctx);
    expect(res.exitCode, res.messages.join('\n')).toBe(0);
    const wb = await readBook(path.join(ctx.outDir, 'test-cases.xlsx'));
    const manual = rowsOf(wb.getWorksheet('Thủ công'));
    expect(manual.map((r) => r['Mã'])).toEqual(['M-01', 'M-02']);
    expect(manual.every((r) => r['Hình thức'] === 'Thủ công')).toBe(true);
    const trace = rowsOf(wb.getWorksheet('Truy vết'));
    expect(trace).toContainEqual(
      expect.objectContaining({ 'Yêu cầu': 'R-01', 'Mã TC': 'A/TC-01' })
    );
    expect(trace.some((r) => r['Yêu cầu'] === 'F-9.1')).toBe(true);

    // Yêu cầu trỏ TC không có → thoát 1, không ghi file nào
    const bad = prepare(testInfo, 'bad');
    const req = path.join(bad.root, 'docs/kiem-thu/yeu-cau.json');
    const json = JSON.parse(fs.readFileSync(req, 'utf8'));
    json.requirements.push({ id: 'R-02', text: 'sai', tests: ['A TC-77'] });
    fs.writeFileSync(req, JSON.stringify(json));
    const err = await generate(bad);
    expect(err.exitCode).toBe(1);
    expect(err.messages.join('\n')).toContain(
      'yeu-cau.json R-02: A TC-77 không có trong plan/A.md'
    );
    expect(fs.existsSync(bad.outDir)).toBe(false);
  });
});
