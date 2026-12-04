import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { coverageConfigDefaults, mergeConfig } from 'vite-plus';

const packagesRoot = fileURLToPath(new URL('../packages/', import.meta.url));
const packages = new Map(
  readdirSync(packagesRoot).map((name) => {
    const directory = path.join(packagesRoot, name);
    const manifest = JSON.parse(
      readFileSync(path.join(directory, 'package.json'), 'utf8'),
    );
    return [manifest.name, { directory, manifest }];
  }),
);

export function canonicalPublicSource(filename) {
  const normalized = filename.replaceAll('\\', '/');
  const match = normalized.match(/\/(jsonforms-react[^/]+)\/src\/(.+)$/);
  if (
    !match ||
    /\/components\/ui\/|\.d\.ts$|\.(?:test|spec)\.[jt]sx?$/.test(normalized)
  )
    return undefined;
  if (!/\.[jt]sx?$/.test(normalized)) return undefined;
  const entry = packages.get(`@chobantonov/${match[1]}`);
  if (!entry || entry.manifest.private) return undefined;
  const filenameInWorkspace = path.resolve(entry.directory, 'src', match[2]);
  if (
    !filenameInWorkspace.startsWith(
      path.join(entry.directory, 'src') + path.sep,
    )
  )
    return undefined;
  return filenameInWorkspace;
}

function workspaceCoverage(metaUrl) {
  const manifest = JSON.parse(
    readFileSync(new URL('./package.json', metaUrl), 'utf8'),
  );
  if (manifest.private)
    throw new Error('Private packages cannot opt into public coverage');
  const entries = [...packages.values()].filter(
    ({ manifest }) => !manifest.private,
  );
  const aliases = entries.map(({ directory, manifest }) => ({
    find: new RegExp(`^${manifest.name}$`),
    replacement: path.join(
      directory,
      existsSync(path.join(directory, 'src/index.ts'))
        ? 'src/index.ts'
        : 'src/index.tsx',
    ),
  }));
  const common = packages.get('@chobantonov/jsonforms-react-renderer-common');
  if (common)
    aliases.push({
      find: /^@chobantonov\/jsonforms-react-renderer-common\/(.+)$/,
      replacement: path.join(common.directory, 'src/$1'),
    });
  const extended = packages.get(
    '@chobantonov/jsonforms-react-extended-renderers',
  );
  if (extended)
    aliases.unshift({
      find: /^@chobantonov\/jsonforms-react-extended-renderers\/ajv-localizers$/,
      replacement: path.join(
        extended.directory,
        'src/core/ajvI18n/localizers.ts',
      ),
    });
  return {
    include: entries.map(({ directory }) =>
      path.join(directory, 'src/**/*.{ts,tsx}').split(path.sep).join('/'),
    ),
    aliases,
  };
}

export function publicPackageTests(metaUrl, config) {
  const source = workspaceCoverage(metaUrl);
  const configuredAliases = config.resolve?.alias ?? {};
  const hasUiAlias = Array.isArray(configuredAliases)
    ? configuredAliases.some(
        ({ find }) => find === '@jsonforms-react-shadcn-ui',
      )
    : Object.hasOwn(configuredAliases, '@jsonforms-react-shadcn-ui');
  if (!hasUiAlias)
    source.aliases.push({
      find: '@jsonforms-react-shadcn-ui',
      replacement: path.join(
        packagesRoot,
        'jsonforms-react-shadcn-webcomponent/src/components/ui',
      ),
    });

  return mergeConfig(config, {
    resolve: { alias: source.aliases },
    test: {
      coverage: {
        allowExternal: true,
        include: source.include,
        exclude: [...coverageConfigDefaults.exclude, '**/components/ui/**'],
      },
    },
  });
}

// Preserve the installed artifact as the runtime input. Supplying its own map
// lets Vite compose generated library code back to the packaged original source.
export function publishedSourceMaps() {
  const enabled = process.env.VITE_JSONFORMS_BUILD_COVERAGE === 'true';
  return {
    name: 'published-source-coverage',
    apply: 'build',
    enforce: 'pre',
    config: () =>
      enabled
        ? {
            build: {
              sourcemap: true,
              rolldownOptions: {
                output: {
                  sourcemapPathTransform: (source, map) => {
                    const absolute = path.resolve(path.dirname(map), source);
                    return canonicalPublicSource(absolute) ?? absolute;
                  },
                },
              },
            },
          }
        : {},
    load(id) {
      if (!enabled || !isPublishedModule(id)) return null;
      return loadPublishedMap(id);
    },
  };
}

function isPublishedModule(id) {
  if (id.includes('?') || !/\.[cm]?js$/.test(id)) return false;
  const match = id
    .replaceAll('\\', '/')
    .match(/\/(jsonforms-react[^/]+)\/(?:lib|dist)\//);
  const entry = match && packages.get(`@chobantonov/${match[1]}`);
  return entry && !entry.manifest.private;
}

function loadPublishedMap(id) {
  const code = readFileSync(id, 'utf8');
  const reference = code.match(/\/\/# sourceMappingURL=(\S+)/)?.[1];
  if (!reference || reference.startsWith('data:')) return null;
  const mapFile = path.resolve(path.dirname(id), reference);
  const map = JSON.parse(readFileSync(mapFile, 'utf8'));
  map.sources = map.sources.map((source) =>
    path.resolve(path.dirname(mapFile), map.sourceRoot ?? '', source),
  );
  delete map.sourceRoot;
  return { code, map };
}
