import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, rmSync } from 'node:fs';

const packages = readdirSync('packages')
  .map((directory) =>
    JSON.parse(readFileSync(`packages/${directory}/package.json`, 'utf8')),
  )
  .filter((manifest) => !manifest.private && manifest.scripts?.['test-cov']);
assert.ok(packages.length, 'No public packages with coverage tests found');

function run(command, args, env = process.env) {
  const result = spawnSync(command, args, { stdio: 'inherit', env });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
run('pnpm', [
  '--workspace-concurrency=2',
  '-r',
  ...packages.flatMap((manifest) => ['--filter', manifest.name]),
  'run',
  'test-cov',
]);
if (!process.argv.includes('--packages-only')) {
  rmSync('scripts/coverage', { recursive: true, force: true });
  const env = {
    ...process.env,
    JSONFORMS_INTEGRATION_COVERAGE: 'true',
    VITE_JSONFORMS_BUILD_COVERAGE: 'true',
  };
  run(process.execPath, ['scripts/test-packed-webcomponents.mjs'], env);
  run(process.execPath, ['scripts/test-standalone-webcomponents.mjs'], env);
  run(process.execPath, ['scripts/report-integration-coverage.mjs']);
}
