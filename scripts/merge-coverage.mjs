import assert from 'node:assert/strict';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import {
  mergeIntegrationLineHits,
  mergePackageCoverage,
} from './coverage-merge.mjs';

const reports = readdirSync('packages').flatMap((name) => {
  const sourceRoot = path.resolve('packages', name);
  const manifest = JSON.parse(
    readFileSync(path.join(sourceRoot, 'package.json'), 'utf8'),
  );
  const filename = path.join(sourceRoot, 'coverage/lcov.info');
  return !manifest.private && existsSync(filename)
    ? [{ report: readFileSync(filename, 'utf8'), sourceRoot }]
    : [];
});
assert.ok(
  reports.length,
  'No package LCOV reports found; run pnpm test-cov first',
);
const packages = mergePackageCoverage(reports);
const integration = 'scripts/coverage/lcov.info';
const supplemental = existsSync(integration)
  ? [
      {
        report: readFileSync(integration, 'utf8'),
        sourceRoot: path.resolve(path.dirname(integration), '..'),
      },
    ]
  : [];
const merged = mergeIntegrationLineHits(packages.report, supplemental);
assert.match(merged.report, /^SF:/m, 'Merged coverage has no source records');
mkdirSync('coverage', { recursive: true });
writeFileSync('coverage/lcov.info', merged.report);
console.log(
  `Supplemented ${merged.matched} canonical integration line records; ${merged.unmapped} integration-only line records retained in separate artifacts. ${packages.incompatibleBranches} consumer branch maps and ${packages.incompatibleFunctions} consumer function maps differ from their owner and contribute line hits only.`,
);
