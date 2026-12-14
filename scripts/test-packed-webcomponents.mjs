import { testWebComponentFonts } from './test-support/web-component-fonts.mjs';
import { publishedSourceMaps } from '../vite/workspace-coverage.mjs';
import {
  startIntegrationCoverage,
  stopIntegrationCoverage,
} from './browser-coverage.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { parse, stringify } from 'yaml';
import { build, preview } from 'vite-plus';

// Exercise the application-bundler entries and their npm peers in a fresh host
// so workspace links cannot hide missing files, unresolved dependencies, or
// invalid package entry points. The standalone browser entries have a separate
// static-server check.
const artifacts = path.resolve(
  process.argv[2] ?? path.join(tmpdir(), 'jsonforms-react-release-packs'),
);
const overrides = JSON.parse(
  readFileSync(path.join(artifacts, 'overrides.json'), 'utf8'),
);
const workspace = parse(
  readFileSync(new URL('../pnpm-workspace.yaml', import.meta.url), 'utf8'),
);
const workspaceOverrides = Object.fromEntries(
  Object.entries(workspace.overrides).map(([name, version]) => [
    name,
    version === 'catalog:'
      ? workspace.catalog[name.replace(/@\*$/, '')]
      : version,
  ]),
);
const styles = ['antd', 'shadcn'];
const dependencies = {
  ...overrides,
  react: '18.3.1',
  'react-dom': '18.3.1',
  '@jsonforms/core': workspace.catalog['@jsonforms/core'],
  '@jsonforms/react': workspace.catalog['@jsonforms/react'],
};
for (const style of styles) {
  const name = `@chobantonov/jsonforms-react-${style}-webcomponent`;
  assert.ok(
    overrides[name]?.startsWith('file:'),
    `Missing packed artifact for ${name}`,
  );
  dependencies[name] = overrides[name];
}
const staging = realpathSync(
  mkdtempSync(path.join(tmpdir(), 'jsonforms-react-packed-browser-')),
);
let browser;
let server;
try {
  writeFileSync(
    path.join(staging, 'package.json'),
    JSON.stringify(
      {
        name: 'jsonforms-react-packed-consumer',
        private: true,
        type: 'module',
        packageManager: JSON.parse(
          readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
        ).packageManager,
        dependencies,
      },
      null,
      2,
    ) + '\n',
  );
  writeFileSync(
    path.join(staging, 'pnpm-workspace.yaml'),
    stringify({
      packages: ['.'],
      overrides: { ...workspaceOverrides, ...overrides },
    }),
  );
  execFileSync(
    'pnpm',
    ['install', '--ignore-scripts', '--no-frozen-lockfile'],
    { cwd: staging, stdio: 'inherit' },
  );
  writeFileSync(
    path.join(staging, 'index.html'),
    '<!doctype html><html><body><script type="module" src="/main.js"></script></body></html>',
  );
  const loaders = styles
    .map(
      (style) =>
        `${JSON.stringify(
          style,
        )}: () => import('@chobantonov/jsonforms-react-${style}-webcomponent/dist/register.js')`,
    )
    .join(',\n');
  const manualLoaders = styles
    .map(
      (style) =>
        `${JSON.stringify(style)}: () => import('@chobantonov/jsonforms-react-${style}-webcomponent/define')`,
    )
    .join(',\n');
  writeFileSync(
    path.join(staging, 'main.js'),
    `
    import { buildEnvironment } from '@chobantonov/jsonforms-react-extended-renderers';
    if (buildEnvironment('en').evaluate('number(1234, 2)') !== '1,234.00') throw new Error('Packed CEL factory export failed');
    const style = new URLSearchParams(location.search).get('style');
    const manual = new URLSearchParams(location.search).get('manual') === 'true';
    const defaultTag = 'jsonforms-react-' + style;
    const tagName = manual ? 'json-forms-' + style : defaultTag;
    const module = await (manual ? ({ ${manualLoaders} }) : ({ ${loaders} }))[style]();
    if (manual) {
      if (customElements.get(defaultTag)) throw new Error('Manual entry registered the default tag');
      module[style === 'antd' ? 'registerJsonFormsAntd' : 'registerJsonFormsShadcn'](tagName, { defaults: { locale: 'bg' } });
    }
    const form = document.createElement(tagName);
    form.schema = { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] };
    form.uischema = { type: 'Control', scope: '#/properties/name' };
    form.data = { name: 'Ada' };
    form.mode = 'dark';
    form.addEventListener('change', (event) => {
      if (event instanceof CustomEvent) window.formChange = event.detail;
    });
    document.body.append(form);
  `,
  );
  await build({
    configFile: false,
    root: staging,
    plugins: [publishedSourceMaps()],
    resolve: { dedupe: ['react', 'react-dom'] },
    build: {
      target: 'esnext',
      minify: false,
      sourcemap: process.env.VITE_JSONFORMS_BUILD_COVERAGE === 'true',
    },
    logLevel: 'warn',
  });
  server = await preview({
    configFile: false,
    root: staging,
    preview: { host: '127.0.0.1', port: 0 },
  });
  const address = server.httpServer.address();
  browser = await chromium.launch();
  for (const { style, manual } of styles.flatMap((style) => [
    { style, manual: false },
    { style, manual: true },
  ])) {
    const tagName = manual ? `json-forms-${style}` : `jsonforms-react-${style}`;
    const page = await browser.newPage();
    page.setDefaultTimeout(30000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('response', (response) => {
      if (response.status() >= 400)
        errors.push(`${response.status()} ${response.url()}`);
    });
    try {
      await startIntegrationCoverage(page);
      await page.goto(
        `http://127.0.0.1:${address.port}/?style=${style}&manual=${manual}`,
      );
      const input = page.getByRole('textbox');
      await input.waitFor();
      assert.equal(await input.inputValue(), 'Ada', `${style}: initial data`);
      await input.fill('Grace');
      await page.waitForFunction(
        () => window.formChange?.data?.name === 'Grace',
      );
      await page.evaluate((tagName) => {
        document.querySelector(tagName).readonly = true;
      }, tagName);
      await page.waitForFunction(
        (tagName) =>
          document.querySelector(tagName).shadowRoot.querySelector('input')
            ?.disabled === true,
        tagName,
      );
      if (!manual) await testWebComponentFonts(page, tagName);
      assert.deepEqual(errors, [], `${style}: browser runtime errors`);
      console.log(
        `Packed ${style} (${manual ? 'manual' : 'automatic'}): render, edit, change event, readonly passed`,
      );
    } catch (error) {
      const host = await page
        .evaluate((tagName) => {
          const element = document.querySelector(tagName);
          return element
            ? {
                connected: element.isConnected,
                registered: Boolean(customElements.get(element.localName)),
                content: (
                  element.shadowRoot?.innerHTML ?? element.innerHTML
                ).slice(-4000),
              }
            : null;
        }, tagName)
        .catch(() => null);
      throw new Error(
        `Packed ${style} failed. Browser errors: ${JSON.stringify(errors)}. Host: ${JSON.stringify(host)}`,
        { cause: error },
      );
    } finally {
      try {
        await stopIntegrationCoverage(page);
      } finally {
        await page.close();
      }
    }
  }
} finally {
  await browser?.close();
  if (server) await new Promise((resolve) => server.httpServer.close(resolve));
  rmSync(staging, { recursive: true, force: true });
}
