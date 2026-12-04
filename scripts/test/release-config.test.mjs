import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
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
