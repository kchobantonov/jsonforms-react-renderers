import {
  startIntegrationCoverage,
  stopIntegrationCoverage,
} from '../browser-coverage.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  mkdtemp,
  mkdir,
  readdir,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import {
  canonicalPublicSource,
  publicPackageTests,
  publishedSourceMaps,
} from '../../vite/workspace-coverage.mjs';
test('integration browser reporting maps executed bundles to public source only', async () => {
  const output = await mkdtemp(
    path.join(tmpdir(), 'jsonforms-integration-coverage-'),
  );
  try {
    const directory = path.join(output, 'browser');
    await mkdir(directory);
    const source = 'export const shared = 42;\nexport const demo = 7;\n';
    const publicSource = fileURLToPath(
      new URL(
        '../../packages/jsonforms-react-renderer-common/src/lib/coverage-fixture.ts',
        import.meta.url,
      ),
    );
    const privateSource = fileURLToPath(
      new URL(
        '../../packages/jsonforms-react-demo-common/src/lib/coverage-fixture.ts',
        import.meta.url,
      ),
    );
    await writeFile(
      path.join(directory, 'fixture.source.json'),
      JSON.stringify({
        source,
        url: 'http://localhost/bundle.js',
        map: {
          version: 3,
          names: [],
          sources: [publicSource, privateSource],
          sourcesContent: [
            'export const shared = 42;\n',
            'export const demo = 7;\n',
          ],
          mappings: 'AAAA;ACAA',
        },
      }),
    );
    await writeFile(
      path.join(directory, 'fixture.coverage.json'),
      JSON.stringify([
        {
          hash: 'fixture',
          functions: [
            {
              functionName: '',
              isBlockCoverage: true,
              ranges: [{ startOffset: 0, endOffset: source.length, count: 1 }],
            },
          ],
        },
      ]),
    );
    execFileSync(process.execPath, [
      fileURLToPath(
        new URL('../report-integration-coverage.mjs', import.meta.url),
      ),
      output,
    ]);
    const coverage = JSON.parse(
      await readFile(path.join(output, 'coverage-final.json'), 'utf8'),
    );
    assert.deepEqual(Object.keys(coverage), [publicSource]);
    assert.ok(
      Object.values(coverage[publicSource].s).some((count) => count > 0),
    );
  } finally {
    await rm(output, { recursive: true, force: true });
  }
});

test('coverage runner selects public packages with coverage tests only', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'jsonforms-coverage-runner-'));
  try {
    const fixtures = [
      { name: '@test/public', scripts: { 'test-cov': 'test' } },
      { name: '@test/private', private: true, scripts: { 'test-cov': 'test' } },
      { name: '@test/without-coverage', scripts: { test: 'test' } },
    ];
    for (const [index, manifest] of fixtures.entries()) {
      const directory = path.join(root, 'packages', String(index));
      await mkdir(directory, { recursive: true });
      await writeFile(
        path.join(directory, 'package.json'),
        JSON.stringify(manifest),
      );
    }
    const bin = path.join(root, 'bin');
    await mkdir(bin);
    await writeFile(
      path.join(bin, 'pnpm'),
      '#!/usr/bin/env node\nrequire("node:fs").writeFileSync(process.env.COVERAGE_ARGS, JSON.stringify(process.argv.slice(2)));\n',
      { mode: 0o755 },
    );
    const argsFile = path.join(root, 'args.json');
    execFileSync(
      process.execPath,
      [
        fileURLToPath(new URL('../test-coverage.mjs', import.meta.url)),
        '--packages-only',
      ],
      {
        cwd: root,
        env: {
          ...process.env,
          PATH: `${bin}${path.delimiter}${process.env.PATH}`,
          COVERAGE_ARGS: argsFile,
        },
      },
    );
    assert.deepEqual(JSON.parse(await readFile(argsFile, 'utf8')), [
      '--workspace-concurrency=2',
      '-r',
      '--filter',
      '@test/public',
      'run',
      'test-cov',
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('merges consumer hits into the shared source record and excludes private reports', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'jsonforms-coverage-'));
  try {
    const fixtures = [
      {
        name: 'shared',
        private: false,
        report: 'SF:src/lib/controller.ts\nDA:1,0\nDA:2,2\nend_of_record\n',
      },
      {
        name: 'consumer',
        private: false,
        report:
          'SF:../shared/src/lib/controller.ts\nDA:1,3\nDA:2,0\nend_of_record\n',
      },
      {
        name: 'demo-common',
        private: true,
        report: 'SF:src/lib/demo.ts\nDA:1,10\nend_of_record\n',
      },
    ];
    for (const fixture of fixtures) {
      const directory = path.join(root, 'packages', fixture.name);
      await mkdir(path.join(directory, 'coverage'), { recursive: true });
      await writeFile(
        path.join(directory, 'package.json'),
        JSON.stringify(fixture),
      );
      await writeFile(
        path.join(directory, 'coverage/lcov.info'),
        fixture.report,
      );
    }
    const integration = path.join(root, 'scripts/coverage');
    await mkdir(integration, { recursive: true });
    await writeFile(
      path.join(integration, 'lcov.info'),
      'SF:../packages/shared/src/lib/controller.ts\nDA:1,5\nDA:2,0\nend_of_record\n',
    );
    execFileSync(
      process.execPath,
      [fileURLToPath(new URL('../merge-coverage.mjs', import.meta.url))],
      {
        cwd: root,
      },
    );
    const merged = await readFile(
      path.join(root, 'coverage/lcov.info'),
      'utf8',
    );
    assert.deepEqual(merged.match(/^SF:.*$/gm), [
      'SF:./packages/shared/src/lib/controller.ts',
    ]);
    assert.match(merged, /^DA:1,8$/m);
    assert.match(merged, /^DA:2,2$/m);
    assert.match(merged, /^LF:2$/m);
    assert.match(merged, /^LH:2$/m);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('consumer configuration credits public dependency source and excludes private and copied UI source', () => {
  const config = publicPackageTests(
    new URL(
      '../../packages/jsonforms-react-shadcn-renderers/vitest.config.mts',
      import.meta.url,
    ),
    {
      test: { coverage: { provider: 'v8' } },
    },
  );
  assert.equal(config.test.coverage.allowExternal, true);
  assert.ok(
    config.test.coverage.include.some((pattern) =>
      pattern.includes('/jsonforms-react-antd-extended-renderers/src/'),
    ),
  );
  assert.ok(
    config.resolve.alias.some((entry) =>
      entry.find.test('@chobantonov/jsonforms-react-extended-renderers'),
    ),
  );
  assert.throws(
    () =>
      publicPackageTests(
        new URL(
          '../../packages/jsonforms-react-demo-common/vitest.config.mts',
          import.meta.url,
        ),
        {},
      ),
    /Private packages/,
  );
  assert.ok(
    config.test.coverage.include.some((pattern) =>
      pattern.includes('/jsonforms-react-renderer-common/src/'),
    ),
  );
  assert.ok(
    config.test.coverage.include.every((pattern) => !pattern.includes('demo')),
  );
  const common = config.resolve.alias.find((entry) =>
    entry.find.test('@chobantonov/jsonforms-react-renderer-common'),
  );
  assert.ok(
    common.replacement.endsWith(
      '/jsonforms-react-renderer-common/src/index.ts',
    ),
  );
  assert.equal(
    canonicalPublicSource(
      '/host/node_modules/@chobantonov/jsonforms-react-demo-common/src/index.ts',
    ),
    undefined,
  );
  assert.equal(
    canonicalPublicSource(
      '/host/node_modules/@chobantonov/jsonforms-react-shadcn-webcomponent/src/components/ui/button.tsx',
    ),
    undefined,
  );
  assert.equal(
    canonicalPublicSource(
      '/host/node_modules/@chobantonov/jsonforms-react-renderer-common/lib/index.esm.js',
    ),
    undefined,
  );
});

test('coverage builds compose published maps while retaining the artifact code as input', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'react-published-maps-'));
  const previous = process.env.VITE_JSONFORMS_BUILD_COVERAGE;
  try {
    const directory = path.join(
      root,
      'node_modules/@chobantonov/jsonforms-react-renderer-common/lib',
    );
    await mkdir(directory, { recursive: true });
    const filename = path.join(directory, 'example.esm.js');
    const code =
      'export const value = 1;\n//# sourceMappingURL=example.esm.js.map\n';
    await writeFile(filename, code);
    await writeFile(
      filename + '.map',
      JSON.stringify({
        version: 3,
        names: [],
        sources: ['../src/example.ts'],
        sourcesContent: ['export const value: number = 1;'],
        mappings: 'AAAA',
      }),
    );
    process.env.VITE_JSONFORMS_BUILD_COVERAGE = 'true';
    const plugin = publishedSourceMaps();
    const loaded = plugin.load(filename);
    assert.equal(loaded.code, code);
    assert.equal(
      loaded.map.sources[0],
      path.join(directory, '../src/example.ts'),
    );
    const canonical = plugin
      .config()
      .build.rolldownOptions.output.sourcemapPathTransform(
        loaded.map.sources[0],
        filename + '.map',
      );
    assert.equal(
      canonical,
      fileURLToPath(
        new URL(
          '../../packages/jsonforms-react-renderer-common/src/example.ts',
          import.meta.url,
        ),
      ),
    );
    delete process.env.VITE_JSONFORMS_BUILD_COVERAGE;
    assert.equal(publishedSourceMaps().load(filename), null);
  } finally {
    if (previous === undefined)
      delete process.env.VITE_JSONFORMS_BUILD_COVERAGE;
    else process.env.VITE_JSONFORMS_BUILD_COVERAGE = previous;
    await rm(root, { recursive: true, force: true });
  }
});

test('browser collection preserves navigation coverage and ignores private-only scripts', async () => {
  const output = await mkdtemp(path.join(tmpdir(), 'react-browser-coverage-'));
  const previous = process.env.JSONFORMS_INTEGRATION_COVERAGE;
  let starts = 0;
  let stops = 0;
  const page = {
    coverage: {
      async startJSCoverage(options) {
        starts++;
        assert.equal(options.resetOnNavigation, false);
      },
      async stopJSCoverage() {
        stops++;
        return [
          {
            url: 'http://localhost/public.js',
            source: 'let publicValue=1;\n//# sourceMappingURL=public.js.map',
            functions: [],
          },
          {
            url: 'http://localhost/private.js',
            source: 'let privateValue=1;\n//# sourceMappingURL=private.js.map',
            functions: [],
          },
          { url: '', source: 'let evaluated=1;', functions: [] },
        ];
      },
    },
    request: {
      async get(url) {
        const name = url.includes('/public.')
          ? 'jsonforms-react-renderer-common'
          : 'jsonforms-react-demo-common';
        return {
          ok: () => true,
          json: async () => ({
            sources: [
              `/consumer/node_modules/@chobantonov/${name}/src/fixture.ts`,
            ],
          }),
        };
      },
    },
  };
  try {
    process.env.JSONFORMS_INTEGRATION_COVERAGE = 'true';
    await startIntegrationCoverage(page);
    await stopIntegrationCoverage(page, output);
    const names = await readdir(output);
    const raw = JSON.parse(
      await readFile(
        path.join(
          output,
          names.find((name) => name.endsWith('.coverage.json')),
        ),
        'utf8',
      ),
    );
    assert.equal(raw.length, 1);
    const saved = JSON.parse(
      await readFile(path.join(output, `${raw[0].hash}.source.json`), 'utf8'),
    );
    assert.ok(
      saved.map.sources[0].endsWith(
        '/packages/jsonforms-react-renderer-common/src/fixture.ts',
      ),
    );
    delete process.env.JSONFORMS_INTEGRATION_COVERAGE;
    await startIntegrationCoverage(page);
    await stopIntegrationCoverage(page, output);
    assert.equal(starts, 1);
    assert.equal(stops, 1);
  } finally {
    if (previous === undefined)
      delete process.env.JSONFORMS_INTEGRATION_COVERAGE;
    else process.env.JSONFORMS_INTEGRATION_COVERAGE = previous;
    await rm(output, { recursive: true, force: true });
  }
});

test('public coverage supplies a cross-family UI resolver and preserves explicit UI bindings', () => {
  const meta = new URL(
    '../../packages/jsonforms-react-antd-renderers/vitest.config.mts',
    import.meta.url,
  );
  const fallback = publicPackageTests(meta, {});
  assert.ok(
    fallback.resolve.alias.some(
      (entry) => entry.find === '@jsonforms-react-shadcn-ui',
    ),
  );
  const explicit = publicPackageTests(meta, {
    resolve: { alias: { '@jsonforms-react-shadcn-ui': '/custom/ui' } },
  });
  assert.equal(
    explicit.resolve.alias.find(
      (entry) => entry.find === '@jsonforms-react-shadcn-ui',
    ).replacement,
    '/custom/ui',
  );
});

test('renderer-common retains its own 85 percent gate with repository-wide collection', async () => {
  const { default: config } =
    await import('../../packages/jsonforms-react-renderer-common/vitest.config.mts');
  assert.deepEqual(config.test.coverage.thresholds['src/**/*.{ts,tsx}'], {
    statements: 85,
    branches: 85,
    functions: 85,
    lines: 85,
  });
  assert.equal(config.test.coverage.thresholds.lines, undefined);
});
