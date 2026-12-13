#!/usr/bin/env node
/**
 * Sinh bộ test case (`docs/kiem-thu/test-cases.xlsx`) và ma trận truy vết
 * (`docs/kiem-thu/ma-tran-truy-vet.md`) — `pnpm docs:test-cases` (plan tai-lieu-kiem-thu §5.1).
 *
 * Dùng:
 *   node scripts/test-catalog.mjs [--results <json>] [--out-dir <dir>] [--check]
 */
import path from 'node:path';
import { parseArgs } from 'node:util';

import { generate } from './lib/catalog.mjs';
import { listAllPhases } from './lib/list-tests.mjs';

const { values: opts } = parseArgs({
  options: {
    results: { type: 'string', default: 'playwright-report-all/results.json' },
    'out-dir': { type: 'string', default: '../docs/kiem-thu' },
    check: { type: 'boolean', default: false },
  },
});

const root = path.resolve('..');
const resultsFile = path.resolve(opts.results);
const outDir = path.resolve(opts['out-dir']);

const { entries: tests } = listAllPhases();
const res = await generate({
  root,
  tests,
  resultsFile,
  outDir,
  check: opts.check,
});

for (const msg of res.messages) {
  console.log(msg);
}

if (res.catalog) {
  const { plans, totals, untracedA, untracedB } = res.catalog;
  console.log(
    `test-catalog: ${plans.length} plan, ${totals.total} TC, ${totals.autoCount} tự động (${totals.autoPct}%), chưa truy vết: ${untracedA.length} (mục a) + ${untracedB.length} cảnh báo (mục b)`
  );
  if (!opts.check && res.exitCode === 0) {
    console.log(`Đã ghi: ${path.relative(root, path.join(outDir, 'test-cases.xlsx'))}`);
    console.log(`Đã ghi: ${path.relative(root, path.join(outDir, 'ma-tran-truy-vet.md'))}`);
  }
}

process.exit(res.exitCode);
