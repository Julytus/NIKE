/**
 * Thư viện sinh bộ test case (`test-cases.xlsx`) và ma trận truy vết (`ma-tran-truy-vet.md`)
 * từ `plan/*.md`, danh sách test Playwright, JUnit + surefire, `docs/chuc-nang/*.md`,
 * `docs/kiem-thu/ca-thu-cong.md` và `docs/kiem-thu/yeu-cau.json` (plan tai-lieu-kiem-thu §3, §5).
 *
 * Hàm thuần — không gọi `process.exit`, không ghi `console.log`.
 */
import fs from 'node:fs';
import path from 'node:path';

import ExcelJS from 'exceljs';

const SKIP_PLAN_FILES = new Set(['_template.md', 'README.md', 'thiet-ke-giay.md']);
const VALID_STATUSES = new Set(['done', 'in-progress']);
const AUTO_TYPES = new Set(['api', 'e2e', 'unit']);
const LOW_PRIORITY_TYPES = new Set(['khung', 'ci', 'tai-lieu']);

const TC_ID_RE = /^(TC-[A-Z]?\d+[a-z]?)(?:\s|$)/;
const TC_REF_RE = /^(\S+)\s+(TC-[A-Z]?\d+[a-z]?)$/;
const TC_RANGE_RE = /\b(TC-)([A-Z]?)(\d+)\s*(?:→|–|-|->)\s*TC-\2(\d+)\b/g;
const TC_SINGLE_RE = /\b(TC-[A-Z]?\d+[a-z]?)\b/g;

const SUMMARY_HEADERS = [
  'Lát',
  'Slug',
  'Chức năng',
  'Số TC',
  'api',
  'e2e',
  'unit',
  'khác',
  'Tự động hoá (%)',
  'Pass',
  'Fail',
  'Flaky',
  'Skip',
  'Chưa chạy',
];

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

const MANUAL_HEADERS = [...TC_HEADERS, 'Người kiểm', 'Ngày kiểm'];

const TRACE_HEADERS = ['Yêu cầu', 'Nội dung', 'Mã TC', 'Spec / lớp test', 'Kết quả'];

const UNTRACED_HEADERS = ['Mục', 'Mã TC', 'Spec', 'Lý do'];

const HEADER_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9D9D9' } };

/** @type {Record<string, string>} */
const RESULT_FILLS = {
  Pass: 'FFC6EFCE',
  Fail: 'FFFFC7CE',
  Flaky: 'FFFFEB9C',
  Skip: 'FFE7E6E6',
  'Chưa chạy': 'FFE7E6E6',
  'Chưa kiểm': 'FFE7E6E6',
};

/** So sánh chuỗi ASCII tất định (không phụ thuộc locale hệ thống). @param {string} a @param {string} b */
const cmpStr = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * So sánh số lát tự nhiên: `0.1` < `1.3` < `1.3a` < `1.3b` < `2.3` < `2.3a` < `4.4` < `—` / `''`.
 * @param {string} a @param {string} b
 */
function cmpLat(a, b) {
  const emptyA = !a || a === '—';
  const emptyB = !b || b === '—';
  if (emptyA && emptyB) return 0;
  if (emptyA) return 1;
  if (emptyB) return -1;
  const pa = a.split('.');
  const pb = b.split('.');
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const sa = pa[i] ?? '';
    const sb = pb[i] ?? '';
    if (sa === sb) continue;
    const ma = sa.match(/^(\d+)(.*)$/);
    const mb = sb.match(/^(\d+)(.*)$/);
    if (ma && mb) {
      const na = Number(ma[1]);
      const nb = Number(mb[1]);
      if (na !== nb) return na - nb;
      return cmpStr(ma[2], mb[2]);
    }
    return cmpStr(sa, sb);
  }
  return 0;
}

/**
 * Tách một dòng bảng Markdown thành mảng ô; giữ `\|` trong ô thành ký tự `|`.
 * @param {string} line
 * @returns {string[]}
 */
function splitMdRow(line) {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  // Chỉ bỏ `|` cuối nếu nó không bị thoát bởi `\`
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  const trackQuotes = (s.match(/"/g) ?? []).length % 2 === 0;
  const trackTicks = (s.match(/`/g) ?? []).length % 2 === 0;
  const cells = [];
  let cur = '';
  let inQuote = false;
  let inTick = false;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\' && s[i + 1] === '|') {
      cur += '|';
      i++;
    } else if (trackTicks && s[i] === '`') {
      inTick = !inTick;
      cur += s[i];
    } else if (trackQuotes && !inTick && s[i] === '"' && s[i - 1] !== '\\') {
      inQuote = !inQuote;
      cur += s[i];
    } else if (s[i] === '|' && !inQuote && !inTick) {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += s[i];
    }
  }
  cells.push(cur.trim());
  return cells;
}

/**
 * Đọc frontmatter YAML đơn giản ở đầu file Markdown.
 * @param {string} text
 * @returns {Record<string, string>}
 */
function parseFrontmatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!m) return {};
  /** @type {Record<string, string>} */
  const data = {};
  for (const rawLine of m[1].split(/\r?\n/)) {
    const kv = rawLine.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!kv) continue;
    let val = kv[2].trim();
    // Bỏ comment `# ...` (chỉ khi đứng sau khoảng trắng)
    val = val.replace(/\s+#.*$/, '').trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    data[kv[1]] = val;
  }
  return data;
}

/**
 * Tra cột 3 (Lát) của bảng trong `plan/README.md` theo `<slug>`.
 * @param {string} planDir
 * @returns {Map<string, string>}
 */
function readLatMap(planDir) {
  /** @type {Map<string, string>} */
  const map = new Map();
  const readmePath = path.join(planDir, 'README.md');
  if (!fs.existsSync(readmePath)) return map;
  const lines = fs.readFileSync(readmePath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    if (!line.trim().startsWith('|')) continue;
    const cells = splitMdRow(line);
    if (cells.length < 3) continue;
    const linkMatch = cells[0].match(/^\[([^\]]+)\]\(([^)]+)\.md\)$/);
    if (!linkMatch) continue;
    const slug = linkMatch[2];
    map.set(slug, cells[2]);
  }
  return map;
}

/**
 * @typedef {{ id: string, type: string, desc: string, pre: string, steps: string, expected: string, line: number }} Tc
 * @typedef {{ slug: string, title: string, status: string, file: string, lat: string, tcs: Tc[] }} Plan
 */

/**
 * Đọc bảng §9 của các plan `done` / `in-progress` trong `planDir`.
 * @param {string} planDir
 * @returns {{ plans: Plan[], errors: string[] }}
 */
export function parsePlans(planDir) {
  /** @type {Plan[]} */
  const plans = [];
  /** @type {string[]} */
  const errors = [];
  if (!fs.existsSync(planDir)) return { plans, errors };

  const latMap = readLatMap(planDir);
  const files = fs
    .readdirSync(planDir, { withFileTypes: true })
    .filter((d) => d.isFile() && d.name.endsWith('.md') && !SKIP_PLAN_FILES.has(d.name))
    .map((d) => d.name)
    .sort(cmpStr);

  for (const name of files) {
    const fullPath = path.join(planDir, name);
    const text = fs.readFileSync(fullPath, 'utf8');
    const fm = parseFrontmatter(text);
    const status = fm.status ?? '';
    if (!VALID_STATUSES.has(status)) continue;

    const slug = fm.slug || name.slice(0, -3);
    const title = fm.title || slug;
    const lat = latMap.get(slug) ?? '';

    /** @type {Tc[]} */
    const tcs = [];
    const lines = text.split(/\r?\n/);
    let inSec9 = false;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^##\s+/.test(line)) {
        if (/^##\s+9\./.test(line)) {
          inSec9 = true;
          continue;
        }
        if (inSec9) break;
      }
      if (!inSec9) continue;
      if (!/^\| TC-/.test(line)) continue;

      const lineNo = i + 1;
      const cells = splitMdRow(line);
      if (cells.length !== 6) {
        errors.push(`plan/${slug}.md:${lineNo} — cần 6 cột`);
        continue;
      }
      tcs.push({
        id: cells[0],
        type: cells[1],
        desc: cells[2],
        pre: cells[3],
        steps: cells[4],
        expected: cells[5],
        line: lineNo,
      });
    }

    plans.push({
      slug,
      title,
      status,
      file: `plan/${name}`,
      lat,
      tcs,
    });
  }

  plans.sort((a, b) => cmpLat(a.lat, b.lat) || cmpStr(a.slug, b.slug));
  return { plans, errors };
}

/**
 * Đệ quy tìm mọi file khớp bộ lọc, trả về đường dẫn tuyệt đối đã sắp xếp.
 * @param {string} dir @param {(fullPath: string) => boolean} predicate @returns {string[]}
 */
function walkFiles(dir, predicate) {
  /** @type {string[]} */
  const out = [];
  if (!fs.existsSync(dir)) return out;
  const stack = [dir];
  while (stack.length > 0) {
    const cur = /** @type {string} */ (stack.pop());
    const entries = fs
      .readdirSync(cur, { withFileTypes: true })
      .sort((a, b) => cmpStr(a.name, b.name));
    for (const ent of entries) {
      const full = path.join(cur, ent.name);
      if (ent.isDirectory()) stack.push(full);
      else if (ent.isFile() && predicate(full)) out.push(full);
    }
  }
  return out.sort(cmpStr);
}

/**
 * Đọc `results.json` của Playwright → map `${file}\0${line}\0${title}\0${project}` → status.
 * @param {string | undefined} resultsFile
 * @returns {{ map: Map<string, string>, startTime: string | null }}
 */
function readResultsJson(resultsFile) {
  /** @type {Map<string, string>} */
  const map = new Map();
  if (!resultsFile || !fs.existsSync(resultsFile)) {
    return { map, startTime: null };
  }
  const report = JSON.parse(fs.readFileSync(resultsFile, 'utf8'));
  const startTime = report.stats?.startTime ?? null;
  const severity = /** @type {Record<string, number>} */ ({
    unexpected: 4,
    flaky: 3,
    expected: 2,
    skipped: 1,
  });

  /** @param {any} suite */
  const walk = (suite) => {
    for (const spec of suite.specs ?? []) {
      const file = String(spec.file ?? '').replaceAll('\\', '/');
      for (const t of spec.tests ?? []) {
        const key = `${file}\0${spec.line}\0${spec.title}\0${t.projectName}`;
        const prev = map.get(key);
        if (!prev || (severity[t.status] ?? 0) > (severity[prev] ?? 0)) {
          map.set(key, t.status);
        }
      }
    }
    for (const child of suite.suites ?? []) walk(child);
  };
  for (const suite of report.suites ?? []) walk(suite);
  return { map, startTime };
}

/**
 * Đọc surefire XML (`backend/<mod>/target/surefire-reports/TEST-*.xml`) → map FQCN → 'Pass' | 'Fail'.
 * @param {string} root
 * @returns {Map<string, 'Pass' | 'Fail'>}
 */
function readSurefire(root) {
  /** @type {Map<string, 'Pass' | 'Fail'>} */
  const map = new Map();
  const backendDir = path.join(root, 'backend');
  if (!fs.existsSync(backendDir)) return map;

  const mods = fs
    .readdirSync(backendDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort(cmpStr);

  for (const mod of mods) {
    const reportDir = path.join(backendDir, mod, 'target', 'surefire-reports');
    if (!fs.existsSync(reportDir)) continue;
    const xmlFiles = fs
      .readdirSync(reportDir)
      .filter((f) => f.startsWith('TEST-') && f.endsWith('.xml'))
      .sort(cmpStr);
    for (const f of xmlFiles) {
      const xml = fs.readFileSync(path.join(reportDir, f), 'utf8');
      const m = xml.match(/<testsuite\b[^>]*>/);
      if (!m) continue;
      const tag = m[0];
      const name = tag.match(/\bname="([^"]+)"/)?.[1] ?? f.slice(5, -4);
      const failures = Number(tag.match(/\bfailures="(\d+)"/)?.[1] ?? '0');
      const errors = Number(tag.match(/\berrors="(\d+)"/)?.[1] ?? '0');
      const status = failures === 0 && errors === 0 ? 'Pass' : 'Fail';
      const prev = map.get(name);
      if (!prev || status === 'Fail') map.set(name, status);
    }
  }
  return map;
}

/**
 * Trích xuất các khối chú thích (`/** … *\/`, `/* … *\/`, hoặc các dòng `//` liền nhau)
 * cùng số dòng 1-based của file Java.
 * @param {string} text
 * @returns {{ text: string, startLine: number }[]}
 */
function extractJavaCommentBlocks(text) {
  /** @type {{ text: string, startLine: number }[]} */
  const blocks = [];
  const lines = text.split(/\r?\n/);
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const blockStart = line.indexOf('/*');
    const lineCommentIdx = line.indexOf('//');

    // Khối `/* ... */`
    if (blockStart !== -1 && (lineCommentIdx === -1 || blockStart < lineCommentIdx)) {
      const startLine = i + 1;
      let buf = line.slice(blockStart);
      let endIdx = buf.indexOf('*/', 2);
      while (endIdx === -1 && i + 1 < lines.length) {
        i++;
        buf += `\n${lines[i]}`;
        endIdx = buf.indexOf('*/', 2);
      }
      if (endIdx !== -1) buf = buf.slice(0, endIdx + 2);
      blocks.push({ text: buf, startLine });
      i++;
      continue;
    }

    // Các dòng `//` liền nhau
    if (/^\s*\/\//.test(line)) {
      const startLine = i + 1;
      const chunk = [line];
      while (i + 1 < lines.length && /^\s*\/\//.test(lines[i + 1])) {
        i++;
        chunk.push(lines[i]);
      }
      blocks.push({ text: chunk.join('\n'), startLine });
      i++;
      continue;
    }

    i++;
  }
  return blocks;
}

/**
 * Mở rộng các khoảng `TC-20 → TC-22` / `TC-20 - TC-22` / `TC-20 – TC-22` và lấy mọi `TC-xx`.
 * @param {string} segment
 * @returns {string[]}
 */
function extractTcIdsFromText(segment) {
  /** @type {Set<string>} */
  const ids = new Set();
  for (const m of segment.matchAll(TC_RANGE_RE)) {
    const prefix = `${m[1]}${m[2]}`;
    const start = Number(m[3]);
    const end = Number(m[4]);
    const width = m[3].length;
    if (end >= start && end - start <= 100) {
      for (let n = start; n <= end; n++) {
        ids.add(`${prefix}${String(n).padStart(width, '0')}`);
      }
    }
  }
  for (const m of segment.matchAll(TC_SINGLE_RE)) {
    ids.add(m[1]);
  }
  return [...ids].sort(cmpStr);
}

/**
 * Đọc mọi file Java trong `backend/<mod>/src/test/**\/*.java`, trích liên kết `plan <slug>` → `TC-xx`.
 * @param {string} root
 * @param {Map<string, Plan>} planBySlug
 * @param {Map<string, 'Pass' | 'Fail'>} surefire
 * @returns {Map<string, { spec: string, className: string, fqcn: string, status: 'Pass' | 'Fail' | 'Chưa chạy' }[]>}
 */
function readJunitLinks(root, planBySlug, surefire) {
  /** @type {Map<string, { spec: string, className: string, fqcn: string, status: 'Pass' | 'Fail' | 'Chưa chạy' }[]>} */
  const links = new Map();
  const backendDir = path.join(root, 'backend');
  if (!fs.existsSync(backendDir)) return links;

  /** @type {Map<string, string>} map slug viết thường → slug chuẩn */
  const slugLower = new Map();
  for (const slug of planBySlug.keys()) slugLower.set(slug.toLowerCase(), slug);

  const mods = fs
    .readdirSync(backendDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort(cmpStr);

  for (const mod of mods) {
    const testDir = path.join(backendDir, mod, 'src', 'test');
    const javaFiles = walkFiles(testDir, (p) => p.endsWith('.java'));
    for (const full of javaFiles) {
      const text = fs.readFileSync(full, 'utf8');
      const pkg = text.match(/^\s*package\s+([\w.]+)\s*;/m)?.[1] ?? '';
      const className = path.basename(full, '.java');
      const fqcn = pkg ? `${pkg}.${className}` : className;
      const relPath = path.relative(root, full).replaceAll('\\', '/');
      const status = surefire.get(fqcn) ?? 'Chưa chạy';

      const blocks = extractJavaCommentBlocks(text);
      for (const block of blocks) {
        const planMatches = [...block.text.matchAll(/\bplan\s+([a-zA-Z0-9_-]+)/gi)];
        if (planMatches.length === 0) continue;

        for (let idx = 0; idx < planMatches.length; idx++) {
          const pm = planMatches[idx];
          const rawSlug = pm[1];
          const slug = planBySlug.has(rawSlug) ? rawSlug : slugLower.get(rawSlug.toLowerCase());
          if (!slug) continue;

          const matchOffset = pm.index ?? 0;
          // Một khối chỉ nhắc một plan → quét toàn bộ khối (kể cả dạng `TC-U1 (plan <slug> §9)`).
          const segStart = idx === 0 ? 0 : matchOffset;
          const segEnd =
            idx + 1 < planMatches.length
              ? (planMatches[idx + 1].index ?? block.text.length)
              : block.text.length;
          const segment = block.text.slice(segStart, segEnd);
          const beforeMatch = block.text.slice(0, matchOffset);
          const lineOffset = beforeMatch.split('\n').length - 1;
          const commentLine = block.startLine + lineOffset;

          const tcIds = extractTcIdsFromText(segment);
          const spec = `${relPath}:${commentLine} (${className})`;
          for (const tcId of tcIds) {
            const key = `${slug}/${tcId}`;
            if (!links.has(key)) links.set(key, []);
            /** @type {any[]} */ (links.get(key)).push({ spec, className, fqcn, status });
          }
        }
      }
    }
  }

  return links;
}

/**
 * Đọc kết quả nghiệm thu từ `docs/chuc-nang/<slug>.md`.
 * @param {string} root @param {string} slug
 * @returns {Map<string, string>}
 */
function readAcceptanceResults(root, slug) {
  /** @type {Map<string, string>} */
  const map = new Map();
  const docPath = path.join(root, 'docs', 'chuc-nang', `${slug}.md`);
  if (!fs.existsSync(docPath)) return map;

  const canonical = /** @type {Record<string, string>} */ ({
    pass: 'Pass',
    fail: 'Fail',
    skip: 'Skip',
    flaky: 'Flaky',
  });

  const lines = fs.readFileSync(docPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    if (!/^\| TC-/.test(line)) continue;
    const cells = splitMdRow(line);
    if (cells.length < 2) continue;
    const idMatch = cells[0].match(TC_ID_RE);
    if (!idMatch) continue;
    const tcId = idMatch[1];

    let found = '';
    // Ưu tiên khớp chính xác {Pass, Fail, Skip, Flaky} ở ô cuối cùng
    for (let i = cells.length - 1; i >= 1; i--) {
      const cleaned = cells[i].replace(/\*\*/g, '').trim();
      const exact = canonical[cleaned.toLowerCase()];
      if (exact) {
        found = exact;
        break;
      }
    }
    // Dự phòng: ô cuối bắt đầu bằng Pass/Fail/Skip/Flaky (vd "Pass: ...")
    if (!found) {
      const last = cells[cells.length - 1].replace(/\*\*/g, '').trim();
      const prefix = last.match(/^(Pass|Fail|Skip|Flaky)(?:[\s:(\-–—]|$)/i);
      if (prefix) found = canonical[prefix[1].toLowerCase()];
    }
    if (found) map.set(tcId, found);
  }
  return map;
}

/**
 * Đọc `docs/kiem-thu/ca-thu-cong.md`.
 * @param {string} root
 */
function readManualCases(root) {
  const filePath = path.join(root, 'docs', 'kiem-thu', 'ca-thu-cong.md');
  /** @type {{ id: string, related: string, priority: string, desc: string, pre: string, steps: string, expected: string, tester: string, date: string, result: string }[]} */
  const rows = [];
  if (!fs.existsSync(filePath)) return rows;

  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    if (!/^\| M-/.test(line)) continue;
    const cells = splitMdRow(line);
    if (cells.length < 10) continue;
    rows.push({
      id: cells[0],
      related: cells[1],
      priority: cells[2],
      desc: cells[3],
      pre: cells[4],
      steps: cells[5],
      expected: cells[6],
      tester: cells[7],
      date: cells[8],
      result: cells[9],
    });
  }
  return rows;
}

/**
 * Trích `data/<x>` từ text (Tiền điều kiện / Bước).
 * @param {string} text
 * @returns {string[]}
 */
function extractDataPathsFromText(text) {
  const found = [];
  for (const m of text.matchAll(/data\/[\w./-]+/g)) {
    found.push(m[0].replace(/\.$/, ''));
  }
  return found;
}

/**
 * Trích `data/<x>` mà file spec Playwright import (`from '../../data/<x>'`).
 * File không tồn tại → trả mảng rỗng, không lỗi.
 * @param {string} root @param {string} relTestFile @param {Map<string, string[]>} cache
 * @returns {string[]}
 */
function extractSpecDataImports(root, relTestFile, cache) {
  if (cache.has(relTestFile)) return /** @type {string[]} */ (cache.get(relTestFile));
  const fullPath = path.join(root, 'automation', 'tests', relTestFile);
  if (!fs.existsSync(fullPath)) {
    cache.set(relTestFile, []);
    return [];
  }
  const src = fs.readFileSync(fullPath, 'utf8');
  /** @type {string[]} */
  const found = [];
  for (const m of src.matchAll(/from\s+['"][^'"]*\/data\/([\w./-]+)['"]/g)) {
    found.push(`data/${m[1]}`);
  }
  cache.set(relTestFile, found);
  return found;
}

/**
 * Tổng hợp trạng thái hồi quy: Fail > Flaky > Pass > Skip > Chưa chạy.
 * @param {('Pass' | 'Fail' | 'Flaky' | 'Skip' | 'Chưa chạy')[]} statuses
 * @returns {'Pass' | 'Fail' | 'Flaky' | 'Skip' | 'Chưa chạy'}
 */
function combineStatus(statuses) {
  if (statuses.includes('Fail')) return 'Fail';
  if (statuses.includes('Flaky')) return 'Flaky';
  if (statuses.includes('Pass')) return 'Pass';
  if (statuses.includes('Skip')) return 'Skip';
  return 'Chưa chạy';
}

/**
 * Hình thức kiểm thử theo loại TC (§5.2).
 * @param {string} type
 */
function formOf(type) {
  if (type === 'api') return 'Tự động — Playwright API';
  if (type === 'e2e') return 'Tự động — Playwright UI';
  if (type === 'unit') return 'Tự động — JUnit';
  return 'Kiểm bằng lệnh / script (theo plan)';
}

/**
 * Ưu tiên của TC (§5.2).
 * @param {string} type @param {string[]} tags
 */
function priorityOf(type, tags) {
  if (tags.includes('smoke')) return 'Cao';
  if (LOW_PRIORITY_TYPES.has(type)) return 'Thấp';
  return 'Trung bình';
}

/**
 * Định dạng thời điểm `results.json` theo giờ VN (dd/MM/yyyy HH:mm) tất định.
 * @param {string | null} iso
 */
function formatTimestamp(iso) {
  if (!iso) return 'chưa có kết quả chạy';
  const d = new Date(iso);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(d)
      .map((p) => [p.type, p.value])
  );
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute} (giờ VN)`;
}

/** Thoát `|` và xuống dòng cho ô bảng Markdown. @param {string} s */
const mdCell = (s) =>
  String(s ?? '')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, '<br>');

/**
 * Sinh `test-cases.xlsx` và `ma-tran-truy-vet.md`, hoặc kiểm tra truy vết (`check = true`).
 *
 * @param {{
 *   root: string,
 *   tests: { title: string, file: string, line: number, tags: string[], project: string, phase: string, annotations?: { type: string, description?: string }[] }[],
 *   resultsFile?: string,
 *   outDir?: string,
 *   check?: boolean
 * }} opts
 * @returns {Promise<{ exitCode: 0 | 1, messages: string[], catalog: any }>}
 */
export async function generate({ root, tests = [], resultsFile, outDir, check = false }) {
  /** @type {string[]} */
  const messages = [];
  const planDir = path.join(root, 'plan');
  const { plans, errors: planErrors } = parsePlans(planDir);

  if (planErrors.length > 0) {
    return { exitCode: 1, messages: planErrors, catalog: null };
  }

  /** @type {Map<string, Plan>} */
  const planBySlug = new Map();
  /** @type {Map<string, { plan: Plan, tc: Tc }>} */
  const tcByKey = new Map();
  /** @type {Map<string, string>} map `${slug}/${singleId}` → canonical key `${slug}/${tc.id}` (hỗ trợ dòng khoảng `TC-01 → TC-14`) */
  const tcAliasToKey = new Map();
  for (const plan of plans) {
    planBySlug.set(plan.slug, plan);
    for (const tc of plan.tcs) {
      const key = `${plan.slug}/${tc.id}`;
      tcByKey.set(key, { plan, tc });
      tcAliasToKey.set(key, key);
      for (const expandedId of extractTcIdsFromText(tc.id)) {
        const alias = `${plan.slug}/${expandedId}`;
        if (!tcAliasToKey.has(alias)) tcAliasToKey.set(alias, key);
      }
    }
  }

  /**
   * Tìm khoá TC chuẩn `${slug}/${tc.id}` từ `(slug, tcId)`: khớp trực tiếp, khớp trong khoảng
   * (`TC-06 → TC-09`), hoặc tách hậu tố chữ thường (`TC-13a` → `TC-13`, `TC-19b` → `TC-19`).
   * @param {string} slug @param {string} tcId
   * @returns {string | null}
   */
  const resolveTcKey = (slug, tcId) => {
    const direct = tcAliasToKey.get(`${slug}/${tcId}`);
    if (direct) return direct;
    if (/[a-z]$/.test(tcId)) {
      const base = tcAliasToKey.get(`${slug}/${tcId.slice(0, -1)}`);
      if (base) return base;
    }
    return null;
  };

  const { map: resultMap, startTime } = readResultsJson(resultsFile);
  const surefire = readSurefire(root);
  const junitLinks = readJunitLinks(root, planBySlug, surefire);

  /** @type {Map<string, any[]>} key `${slug}/${tcId}` → matched Playwright test entries */
  const pwByTc = new Map();
  /** @type {Set<string>} lỗi E1 duy nhất */
  const fatalErrors = new Set();
  /** @type {Map<string, { section: 'b', code: string, spec: string, reason: string }>} */
  const untracedBMap = new Map();

  const normalizedTests = (tests ?? [])
    .filter((t) => t.project !== 'setup')
    .map((t) => ({
      title: t.title,
      file: String(t.file ?? '').replaceAll('\\', '/'),
      line: t.line,
      tags: (t.tags ?? []).map((tag) => (tag.startsWith('@') ? tag.slice(1) : tag)),
      project: t.project,
      phase: t.phase ?? 'main',
      annotations: t.annotations ?? [],
    }))
    .sort(
      (a, b) =>
        cmpStr(a.file, b.file) ||
        a.line - b.line ||
        cmpStr(a.title, b.title) ||
        cmpStr(a.project, b.project)
    );

  /** Map trạng thái Playwright sang nhãn tiếng Việt. @param {string | undefined} s */
  const pwStatusLabel = (s) => {
    if (s === 'unexpected') return 'Fail';
    if (s === 'flaky') return 'Flaky';
    if (s === 'expected') return 'Pass';
    if (s === 'skipped') return 'Skip';
    return 'Chưa chạy';
  };

  for (const t of normalizedTests) {
    const resStatus = resultMap.get(`${t.file}\0${t.line}\0${t.title}\0${t.project}`);
    const entry = { ...t, status: pwStatusLabel(resStatus) };
    let matchedAny = false;

    // 1. Annotation `{ type: 'tc', description: '<slug> TC-xx' }`
    const tcAnnotations = t.annotations.filter((a) => a.type === 'tc');
    for (const ann of tcAnnotations) {
      const desc = String(ann.description ?? '').trim();
      const m = desc.match(TC_REF_RE);
      if (!m) {
        fatalErrors.add(
          `tests/${t.file}:${t.line} — annotation tc '${desc}' sai cú pháp (<slug> TC-xx)`
        );
        continue;
      }
      const [, slug, tcId] = m;
      const key = resolveTcKey(slug, tcId);
      if (!key) {
        fatalErrors.add(
          `tests/${t.file}:${t.line} — annotation tc '${desc}' không có trong plan/${slug}.md`
        );
        continue;
      }
      if (!pwByTc.has(key)) pwByTc.set(key, []);
      /** @type {any[]} */ (pwByTc.get(key)).push(entry);
      matchedAny = true;
    }

    // 2. Cùng tên file với slug (chỉ khi test không gắn annotation `tc` tường minh)
    const baseSlug = path.posix.basename(t.file).replace(/(\.api)?\.spec\.js$/, '');
    const titleTc = t.title.match(TC_ID_RE)?.[1];
    if (tcAnnotations.length === 0 && titleTc && planBySlug.has(baseSlug)) {
      const resolvedKey = resolveTcKey(baseSlug, titleTc);
      if (resolvedKey) {
        if (!pwByTc.has(resolvedKey)) pwByTc.set(resolvedKey, []);
        /** @type {any[]} */ (pwByTc.get(resolvedKey)).push(entry);
        matchedAny = true;
      }
    }

    // 3. Test có tiêu đề TC-xx nhưng không khớp plan nào (và không có annotation tc)
    if (titleTc && !matchedAny && tcAnnotations.length === 0) {
      const bKey = `${t.file}\0${t.line}\0${titleTc}`;
      if (!untracedBMap.has(bKey)) {
        const reason = planBySlug.has(baseSlug)
          ? `plan/${baseSlug}.md không có ${titleTc} và chưa gắn annotation tc`
          : `File tests/${t.file} không phải slug của plan nào và chưa gắn annotation tc`;
        untracedBMap.set(bKey, {
          section: 'b',
          code: titleTc,
          spec: `tests/${t.file}:${t.line}`,
          reason,
        });
      }
    }
  }

  // Đọc `docs/kiem-thu/yeu-cau.json` và kiểm tham chiếu E1
  /** @type {{ id: string, text: string, tests: string[] }[]} */
  let requirements = [];
  const reqPath = path.join(root, 'docs', 'kiem-thu', 'yeu-cau.json');
  if (fs.existsSync(reqPath)) {
    const reqJson = JSON.parse(fs.readFileSync(reqPath, 'utf8'));
    requirements = reqJson.requirements ?? [];
    for (const req of requirements) {
      for (const rawRef of req.tests ?? []) {
        const ref = String(rawRef).trim();
        const m = ref.match(TC_REF_RE);
        if (!m) {
          fatalErrors.add(`yeu-cau.json ${req.id}: ${ref} sai cú pháp (<slug> TC-xx)`);
          continue;
        }
        const [, slug, tcId] = m;
        if (!resolveTcKey(slug, tcId)) {
          fatalErrors.add(`yeu-cau.json ${req.id}: ${ref} không có trong plan/${slug}.md`);
        }
      }
    }
  }

  if (fatalErrors.size > 0) {
    return { exitCode: 1, messages: [...fatalErrors].sort(cmpStr), catalog: null };
  }

  // Tổng hợp dòng cho từng TC
  /** @type {Map<string, string[]>} */
  const specDataCache = new Map();
  /** @type {Map<string, any>} */
  const tcRowsByKey = new Map();
  /** @type {any[]} */
  const tcRows = [];
  /** @type {{ section: 'a', code: string, spec: string, reason: string }[]} */
  const untracedA = [];
  /** @type {any[]} */
  const summaryRows = [];

  let totalTc = 0;
  let totalApi = 0;
  let totalE2e = 0;
  let totalUnit = 0;
  let totalOther = 0;
  let totalAuto = 0;
  let totalPass = 0;
  let totalFail = 0;
  let totalFlaky = 0;
  let totalSkip = 0;
  let totalNotRun = 0;

  for (const plan of plans) {
    const acceptanceMap = readAcceptanceResults(root, plan.slug);
    let planApi = 0;
    let planE2e = 0;
    let planUnit = 0;
    let planOther = 0;
    let planAuto = 0;
    let planPass = 0;
    let planFail = 0;
    let planFlaky = 0;
    let planSkip = 0;
    let planNotRun = 0;
    let planUntraced = 0;

    for (const tc of plan.tcs) {
      const key = `${plan.slug}/${tc.id}`;
      const pwList = pwByTc.get(key) ?? [];
      const junitList = junitLinks.get(key) ?? [];

      // Spec / lớp test
      const specSet = new Set();
      for (const p of pwList) specSet.add(`tests/${p.file}:${p.line}`);
      for (const j of junitList) specSet.add(j.spec);
      const specs = [...specSet].sort(cmpStr).join('\n');

      // Tag
      const tagSet = new Set();
      for (const p of pwList) {
        for (const tag of p.tags) tagSet.add(tag);
      }
      const sortedTags = [...tagSet].sort(cmpStr);
      const tagsStr = sortedTags.map((tag) => `@${tag}`).join(' ');

      // Project
      const projectSet = new Set();
      for (const p of pwList) projectSet.add(p.project);
      const projectsStr = [...projectSet].sort(cmpStr).join(', ');

      // Số ca = số (file, line, title) khác nhau (+ số lớp JUnit khác nhau)
      const uniqueCases = new Set(pwList.map((p) => `${p.file}\0${p.line}\0${p.title}`));
      const uniqueJunit = new Set(junitList.map((j) => j.fqcn));
      const caseCount = uniqueCases.size + uniqueJunit.size;

      // Dữ liệu kiểm thử
      const dataSet = new Set([
        ...extractDataPathsFromText(tc.pre),
        ...extractDataPathsFromText(tc.steps),
      ]);
      const uniqueSpecFiles = new Set(pwList.map((p) => p.file));
      for (const f of uniqueSpecFiles) {
        for (const d of extractSpecDataImports(root, f, specDataCache)) dataSet.add(d);
      }
      const testData = [...dataSet].sort(cmpStr).join('\n');

      // Kết quả hồi quy
      /** @type {('Pass' | 'Fail' | 'Flaky' | 'Skip' | 'Chưa chạy')[]} */
      const statuses = [...pwList.map((p) => p.status), ...junitList.map((j) => j.status)];
      const regressionResult = statuses.length > 0 ? combineStatus(statuses) : 'Chưa chạy';
      const acceptanceResult = acceptanceMap.get(tc.id) ?? '';

      const hasAuto = pwList.length > 0 || junitList.length > 0;
      if (hasAuto) planAuto++;
      if (!hasAuto && AUTO_TYPES.has(tc.type)) {
        planUntraced++;
        untracedA.push({
          section: 'a',
          code: key,
          spec: '',
          reason: `TC loại ${tc.type} chưa có test tự động`,
        });
      }

      if (tc.type === 'api') planApi++;
      else if (tc.type === 'e2e') planE2e++;
      else if (tc.type === 'unit') planUnit++;
      else planOther++;

      if (regressionResult === 'Pass') planPass++;
      else if (regressionResult === 'Fail') planFail++;
      else if (regressionResult === 'Flaky') planFlaky++;
      else if (regressionResult === 'Skip') planSkip++;
      else planNotRun++;

      const row = {
        key,
        slug: plan.slug,
        tcId: tc.id,
        lat: plan.lat,
        title: plan.title,
        type: tc.type,
        form: formOf(tc.type),
        priority: priorityOf(tc.type, sortedTags),
        desc: tc.desc,
        pre: tc.pre,
        steps: tc.steps,
        testData,
        expected: tc.expected,
        specs,
        tags: tagsStr,
        projects: projectsStr,
        caseCount,
        acceptanceResult,
        regressionResult,
      };
      tcRows.push(row);
      tcRowsByKey.set(key, row);
    }

    const planCount = plan.tcs.length;
    const autoPct = planCount === 0 ? 0 : Math.round((planAuto / planCount) * 1000) / 10;
    summaryRows.push({
      lat: plan.lat,
      slug: plan.slug,
      title: plan.title,
      total: planCount,
      api: planApi,
      e2e: planE2e,
      unit: planUnit,
      other: planOther,
      autoCount: planAuto,
      autoPct,
      pass: planPass,
      fail: planFail,
      flaky: planFlaky,
      skip: planSkip,
      notRun: planNotRun,
      untraced: planUntraced,
    });

    totalTc += planCount;
    totalApi += planApi;
    totalE2e += planE2e;
    totalUnit += planUnit;
    totalOther += planOther;
    totalAuto += planAuto;
    totalPass += planPass;
    totalFail += planFail;
    totalFlaky += planFlaky;
    totalSkip += planSkip;
    totalNotRun += planNotRun;
  }

  const totalAutoPct = totalTc === 0 ? 0 : Math.round((totalAuto / totalTc) * 1000) / 10;
  const totals = {
    lat: 'Tổng',
    slug: '',
    title: '',
    total: totalTc,
    api: totalApi,
    e2e: totalE2e,
    unit: totalUnit,
    other: totalOther,
    autoCount: totalAuto,
    autoPct: totalAutoPct,
    pass: totalPass,
    fail: totalFail,
    flaky: totalFlaky,
    skip: totalSkip,
    notRun: totalNotRun,
    untraced: untracedA.length,
  };

  untracedA.sort((a, b) => cmpStr(a.code, b.code));
  const untracedB = [...untracedBMap.values()].sort(
    (a, b) => cmpStr(a.spec, b.spec) || cmpStr(a.code, b.code)
  );
  const untracedAll = [...untracedA, ...untracedB];

  // Ca thủ công
  const manualRaw = readManualCases(root);
  const manualRows = manualRaw.map((m) => {
    const refs = m.related
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    /** @type {Set<string>} */
    const lats = new Set();
    /** @type {Set<string>} */
    const titles = new Set();
    for (const ref of refs) {
      const slug = ref.split(/\s+/)[0];
      const plan = planBySlug.get(slug);
      if (plan) {
        if (plan.lat) lats.add(plan.lat);
        titles.add(plan.title);
      }
    }
    const testData = [
      ...new Set([...extractDataPathsFromText(m.pre), ...extractDataPathsFromText(m.steps)]),
    ]
      .sort(cmpStr)
      .join('\n');
    return {
      id: m.id,
      lat: [...lats].sort(cmpLat).join(', '),
      title: [...titles].sort(cmpStr).join(', '),
      type: 'thu-cong',
      form: 'Thủ công',
      priority: m.priority,
      desc: m.desc,
      pre: m.pre,
      steps: m.steps,
      testData,
      expected: m.expected,
      specs: m.related,
      tags: '',
      projects: '',
      caseCount: 1,
      acceptanceResult: '',
      regressionResult: m.result,
      tester: m.tester,
      date: m.date,
    };
  });

  // Truy vết: R-xx trước, rồi F-<lát> cho mỗi lát
  /** @type {{ reqId: string, text: string, code: string, specs: string, result: string }[]} */
  const traceRows = [];
  for (const req of requirements) {
    for (const rawRef of req.tests ?? []) {
      const ref = String(rawRef).trim();
      const m = ref.match(TC_REF_RE);
      if (!m) continue;
      const key = resolveTcKey(m[1], m[2]);
      const row = key ? tcRowsByKey.get(key) : null;
      if (!row) continue;
      traceRows.push({
        reqId: req.id,
        text: req.text,
        code: key,
        specs: row.specs,
        result: row.regressionResult,
      });
    }
  }
  for (const plan of plans) {
    const reqId = `F-${plan.lat && plan.lat !== '—' ? plan.lat : plan.slug}`;
    for (const tc of plan.tcs) {
      const key = `${plan.slug}/${tc.id}`;
      const row = tcRowsByKey.get(key);
      traceRows.push({
        reqId,
        text: plan.title,
        code: key,
        specs: row.specs,
        result: row.regressionResult,
      });
    }
  }

  const catalog = {
    plans,
    summaryRows,
    totals,
    tcRows,
    manualRows,
    requirements,
    traceRows,
    untracedA,
    untracedB,
    startTime,
  };

  if (check) {
    for (const u of untracedA) {
      messages.push(`Chưa truy vết (a): ${u.code} — ${u.reason}`);
    }
    for (const u of untracedB) {
      messages.push(`Cảnh báo chưa truy vết (b): ${u.spec} ${u.code} — ${u.reason}`);
    }
    return {
      exitCode: untracedA.length > 0 ? 1 : 0,
      messages,
      catalog,
    };
  }

  // Ghi file đầu ra
  if (!outDir) {
    return { exitCode: 1, messages: ['Thiếu tham số outDir'], catalog: null };
  }
  fs.mkdirSync(outDir, { recursive: true });

  // 1. Workbook Excel (5 sheet theo §5.3)
  const wb = new ExcelJS.Workbook();
  const ts = startTime ? new Date(startTime) : new Date(0);
  wb.created = ts;
  wb.modified = ts;
  wb.creator = 'test-catalog';
  wb.lastModifiedBy = 'test-catalog';

  // Sheet 1: Tổng hợp
  const wsSummary = wb.addWorksheet('Tổng hợp');
  wsSummary.addRow(SUMMARY_HEADERS);
  for (const s of [...summaryRows, totals]) {
    wsSummary.addRow([
      s.lat,
      s.slug,
      s.title,
      s.total,
      s.api,
      s.e2e,
      s.unit,
      s.other,
      s.autoPct,
      s.pass,
      s.fail,
      s.flaky,
      s.skip,
      s.notRun,
    ]);
  }
  applyStandardStyle(
    wsSummary,
    SUMMARY_HEADERS.length,
    [10, 24, 44, 10, 8, 8, 8, 8, 16, 8, 8, 8, 8, 12],
    new Set([3]),
    []
  );
  const lastSummaryRow = wsSummary.getRow(wsSummary.rowCount);
  lastSummaryRow.font = { bold: true };

  // Sheet 2: Test case
  const wsTc = wb.addWorksheet('Test case');
  wsTc.addRow(TC_HEADERS);
  for (const r of tcRows) {
    wsTc.addRow([
      r.key,
      r.lat,
      r.title,
      r.type,
      r.form,
      r.priority,
      r.desc,
      r.pre,
      r.steps,
      r.testData,
      r.expected,
      r.specs,
      r.tags,
      r.projects,
      r.caseCount,
      r.acceptanceResult,
      r.regressionResult,
    ]);
  }
  applyStandardStyle(
    wsTc,
    TC_HEADERS.length,
    [26, 8, 34, 10, 26, 12, 36, 30, 36, 26, 36, 34, 22, 22, 8, 18, 18],
    new Set([3, 7, 8, 9, 10, 11, 12]),
    [16, 17]
  );

  // Sheet 3: Thủ công
  const wsManual = wb.addWorksheet('Thủ công');
  wsManual.addRow(MANUAL_HEADERS);
  for (const m of manualRows) {
    wsManual.addRow([
      m.id,
      m.lat,
      m.title,
      m.type,
      m.form,
      m.priority,
      m.desc,
      m.pre,
      m.steps,
      m.testData,
      m.expected,
      m.specs,
      m.tags,
      m.projects,
      m.caseCount,
      m.acceptanceResult,
      m.regressionResult,
      m.tester,
      m.date,
    ]);
  }
  applyStandardStyle(
    wsManual,
    MANUAL_HEADERS.length,
    [12, 10, 34, 12, 14, 12, 36, 30, 36, 26, 36, 24, 12, 12, 8, 18, 18, 16, 14],
    new Set([3, 7, 8, 9, 10, 11, 12]),
    [16, 17]
  );

  // Sheet 4: Truy vết
  const wsTrace = wb.addWorksheet('Truy vết');
  wsTrace.addRow(TRACE_HEADERS);
  for (const tr of traceRows) {
    wsTrace.addRow([tr.reqId, tr.text, tr.code, tr.specs, tr.result]);
  }
  applyStandardStyle(wsTrace, TRACE_HEADERS.length, [12, 46, 26, 36, 14], new Set([2, 4]), [5]);

  // Sheet 5: Chưa truy vết
  const wsUntraced = wb.addWorksheet('Chưa truy vết');
  wsUntraced.addRow(UNTRACED_HEADERS);
  for (const u of untracedAll) {
    wsUntraced.addRow([u.section, u.code, u.spec, u.reason]);
  }
  applyStandardStyle(wsUntraced, UNTRACED_HEADERS.length, [8, 26, 36, 48], new Set([3, 4]), []);

  await wb.xlsx.writeFile(path.join(outDir, 'test-cases.xlsx'));

  // 2. Ma trận truy vết Markdown (§5.4)
  const mdLines = [];
  mdLines.push('# Ma trận truy vết yêu cầu → test case → spec', '');
  mdLines.push(
    `> Sinh bởi \`pnpm docs:test-cases\` từ plan/*.md, danh sách test và kết quả chạy ${formatTimestamp(startTime)}. Không sửa tay.`,
    ''
  );

  mdLines.push('## 1. Yêu cầu trọng điểm (plan/thiet-ke-giay.md §10)', '');
  mdLines.push('| Yêu cầu | Nội dung | Test case | Spec | Kết quả |');
  mdLines.push('|---|---|---|---|---|');
  for (const req of requirements) {
    const matched = (req.tests ?? [])
      .map((raw) => {
        const m = String(raw).trim().match(TC_REF_RE);
        const key = m ? resolveTcKey(m[1], m[2]) : null;
        return key ? tcRowsByKey.get(key) : null;
      })
      .filter(Boolean);
    const codes = matched.map((r) => r.key).join('<br>');
    const specs = [...new Set(matched.flatMap((r) => String(r.specs).split('\n').filter(Boolean)))]
      .sort(cmpStr)
      .join('<br>');
    const res =
      matched.length > 0 ? combineStatus(matched.map((r) => r.regressionResult)) : 'Chưa chạy';
    mdLines.push(
      `| ${mdCell(req.id)} | ${mdCell(req.text)} | ${mdCell(codes)} | ${mdCell(specs)} | ${mdCell(res)} |`
    );
  }
  mdLines.push('');

  mdLines.push('## 2. Theo chức năng', '');
  mdLines.push('| Lát | Chức năng | Số TC | Tự động | Pass | Không pass | Chưa truy vết |');
  mdLines.push('|---|---|---|---|---|---|---|');
  for (const s of summaryRows) {
    const notPass = s.fail + s.flaky;
    mdLines.push(
      `| ${mdCell(s.lat || '—')} | ${mdCell(s.title)} | ${s.total} | ${s.autoCount} | ${s.pass} | ${notPass} | ${s.untraced} |`
    );
  }
  const totalNotPass = totals.fail + totals.flaky;
  mdLines.push(
    `| **Tổng** | | **${totals.total}** | **${totals.autoCount}** | **${totals.pass}** | **${totalNotPass}** | **${totals.untraced}** |`
  );
  mdLines.push('');

  mdLines.push('## 3. Chi tiết từng chức năng', '');
  for (const plan of plans) {
    const latPrefix = plan.lat ? `${plan.lat} ` : '';
    mdLines.push(`### ${latPrefix}${plan.slug} — ${plan.title}`, '');
    mdLines.push('| TC | Loại | Mô tả | Spec / lớp test | Kết quả |');
    mdLines.push('|---|---|---|---|---|');
    for (const tc of plan.tcs) {
      const r = tcRowsByKey.get(`${plan.slug}/${tc.id}`);
      mdLines.push(
        `| ${mdCell(tc.id)} | ${mdCell(tc.type)} | ${mdCell(tc.desc)} | ${mdCell(r.specs)} | ${mdCell(r.regressionResult)} |`
      );
    }
    mdLines.push('');
  }

  fs.writeFileSync(path.join(outDir, 'ma-tran-truy-vet.md'), `${mdLines.join('\n')}`, 'utf8');

  return { exitCode: 0, messages, catalog };
}

/** Áp dụng định dạng chuẩn sau khi đã điền đủ các dòng dữ liệu. */
function applyStandardStyle(ws, colCount, widths, wrapCols, resultCols) {
  const headerRow = ws.getRow(1);
  headerRow.font = { bold: true };
  headerRow.alignment = { vertical: 'middle', wrapText: true };
  headerRow.eachCell((cell) => {
    cell.fill = HEADER_FILL;
  });

  ws.views = [{ state: 'frozen', xSplit: 1, ySplit: 1 }];
  ws.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: colCount },
  };

  widths.forEach((w, idx) => {
    const col = ws.getColumn(idx + 1);
    col.width = w;
    if (wrapCols.has(idx + 1)) {
      col.alignment = { vertical: 'top', wrapText: true };
    }
  });

  ws.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    for (const colIdx of resultCols) {
      const cell = row.getCell(colIdx);
      const val = String(cell.value ?? '');
      const argb = RESULT_FILLS[val];
      if (argb) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb } };
      }
    }
  });
}
