/**
 * Liệt kê danh sách test Playwright theo pha (`main` / `stock` / `reset`) từ
 * `playwright test --list --reporter=json` (không mở trình duyệt, không gọi backend).
 * Dùng chung cho `check-tags.mjs` và `test-catalog.mjs`.
 */
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const cli = require.resolve('@playwright/test/cli');

/**
 * @typedef {{
 *   title: string,
 *   file: string,
 *   line: number,
 *   tags: string[],
 *   project: string,
 *   phase: string,
 *   annotations: { type: string, description?: string }[]
 * }} TestEntry
 */

/**
 * Danh sách test của một pha.
 * @param {'main' | 'stock' | 'reset'} phase
 * @returns {{ entries: TestEntry[], rootDir: string }}
 */
export function listPhase(phase) {
  const res = spawnSync(process.execPath, [cli, 'test', '--list', '--reporter=json'], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    env: {
      ...process.env,
      E2E_STOCK: phase === 'stock' ? '1' : '',
      E2E_RESET: phase === 'reset' ? '1' : '',
      E2E_SKIP_WEBSERVER: '1',
    },
  });
  if (res.status !== 0 && !res.stdout) {
    console.error(res.stderr);
    process.exit(2);
  }
  const report = JSON.parse(res.stdout);
  if (report.errors?.length) {
    for (const e of report.errors) console.error(e.message ?? e);
    process.exit(2);
  }
  /** @type {TestEntry[]} */
  const entries = [];
  /** @param {any} suite */
  const walk = (suite) => {
    for (const spec of suite.specs ?? []) {
      const file = String(spec.file ?? '').replaceAll('\\', '/');
      for (const t of spec.tests ?? []) {
        entries.push({
          title: spec.title,
          file,
          line: spec.line,
          tags: (spec.tags ?? []).map((/** @type {string} */ tag) =>
            tag.startsWith('@') ? tag.slice(1) : tag
          ),
          project: t.projectName,
          phase,
          annotations: t.annotations ?? [],
        });
      }
    }
    for (const child of suite.suites ?? []) walk(child);
  };
  (report.suites ?? []).forEach(walk);
  return { entries, rootDir: report.config.rootDir };
}

/**
 * Danh sách test của cả 3 pha (`main`, `stock`, `reset`).
 * @returns {{ entries: TestEntry[], rootDir: string }}
 */
export function listAllPhases() {
  const main = listPhase('main');
  const stock = listPhase('stock');
  const reset = listPhase('reset');
  return {
    entries: [...main.entries, ...stock.entries, ...reset.entries],
    rootDir: main.rootDir,
  };
}
