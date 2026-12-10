import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { parse } from 'yaml';
import { packageBuild } from '../../vite/package-build.mjs';

const root = new URL('../../', import.meta.url);
const readJson = (file) =>
  JSON.parse(readFileSync(new URL(file, root), 'utf8'));
const config = readJson('.changeset/config.json');
const workspace = readJson('package.json');
const packages = ['apps', 'packages'].flatMap((parent) =>
  readdirSync(new URL(`${parent}/`, root)).map((name) =>
    readJson(`${parent}/${name}/package.json`),
  ),
);
const names = new Set(packages.map((pkg) => pkg.name));

test('tracked package manifests are non-executable for release API commits', () => {
  const entries = execFileSync('git', ['ls-files', '--stage', '-z'], {
    cwd: root,
    encoding: 'utf8',
  });
  for (const entry of entries.split('\0').filter(Boolean)) {
    const [metadata, file] = entry.split('\t');
    if (file === 'package.json' || file.endsWith('/package.json')) {
      assert.equal(
        metadata.split(' ')[0],
        '100644',
        `${file} must be tracked as a non-executable file`,
      );
    }
  }
});

test('release workflow uses the Changesets CLI 3 action contract', () => {
  assert.match(workspace.devDependencies['@changesets/cli'], /^\^3\./);
  const workflow = parse(
    readFileSync(new URL('.github/workflows/release.yml', root), 'utf8'),
  );
  const step = workflow.jobs.release.steps.find(
    (entry) => entry.id === 'changesets',
  );
  assert.equal(step.uses, 'changesets/action@v2');
  assert.deepEqual(step.with, {
    'pr-title': 'task: release',
    'commit-message': 'chore: release packages',
    'version-script': 'pnpm run changeset:version',
    'publish-script': 'pnpm run changeset:publish',
    'create-github-releases': true,
  });
  // The action supplies this path; the publish command must inherit it so CLI 3
  // can report the packages whose tags and GitHub Releases need to be created.
  assert.equal(step.env.CHANGESETS_OUTPUT, undefined);
  assert.match(workspace.scripts['changeset:publish'], /&& changeset publish$/);
});

test('release configuration excludes every private host and includes every public package', () => {
  assert.equal(workspace.private, true);
  assert.deepEqual(
    [...config.ignore].sort(),
    packages
      .filter((pkg) => pkg.private)
      .map((pkg) => pkg.name)
      .sort(),
  );
  assert.equal(config.access, 'public');
  assert.equal(config.fixed.length, 1);
  assert.deepEqual(
    [...config.fixed[0]].sort(),
    packages
      .filter((pkg) => !pkg.private)
      .map((pkg) => pkg.name)
      .sort(),
  );
  assert.deepEqual(config.linked, []);
});
for (const pkg of packages.filter((pkg) => !pkg.private)) {
  test(`${pkg.name} is public and tracks workspace peers through version changes`, () => {
    assert.equal(pkg.publishConfig.access, 'public');
    for (const field of [
      'dependencies',
      'peerDependencies',
      'optionalDependencies',
    ]) {
      for (const [name, range] of Object.entries(pkg[field] ?? {})) {
        if (names.has(name)) {
          assert.ok(
            range.startsWith('workspace:'),
            `${field}.${name} must follow workspace versions`,
          );
          assert.equal(
            Boolean(
              packages.find((dependency) => dependency.name === name).private,
            ),
            false,
            `${pkg.name} cannot publish a dependency on a private package`,
          );
        }
      }
    }
  });
}

test('the Ant Design portal renderer shares the host React DOM runtime', () => {
  const name = '@chobantonov/jsonforms-react-antd-extended-renderers';
  const manifest = packages.find((pkg) => pkg.name === name);
  assert.equal(manifest.peerDependencies['react-dom'], 'catalog:peers');
  const { isExternal } = packageBuild(
    new URL(
      '../../packages/jsonforms-react-antd-extended-renderers/vite.config.mjs',
      import.meta.url,
    ).href,
  );
  assert.equal(isExternal('react-dom'), true);
  assert.equal(isExternal('react-dom/client'), true);
});
