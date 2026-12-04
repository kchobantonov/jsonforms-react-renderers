import { createHash, randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { canonicalPublicSource } from '../vite/workspace-coverage.mjs';

const directory = fileURLToPath(
  new URL('./coverage/browser/', import.meta.url),
);
const sources = new Map();

async function saveSource(page, source, url, output) {
  const key = createHash('sha256')
    .update(output)
    .update(new URL(url).pathname)
    .update(source)
    .digest('hex');
  let saved = sources.get(key);
  if (!saved) {
    saved = (async () => {
      const reference = source.match(/\/\/# sourceMappingURL=(\S+)/)?.[1];
      if (!reference) return undefined;
      const response = await page.request.get(new URL(reference, url).href);
      if (!response.ok())
        throw new Error(`Missing integration coverage map: ${response.url()}`);
      const map = await response.json();
      map.sources = map.sources.map(
        (filename) => canonicalPublicSource(filename) ?? filename,
      );
      if (!map.sources.some((filename) => canonicalPublicSource(filename)))
        return undefined;
      const hash = createHash('sha256')
        .update(source)
        .update(JSON.stringify(map))
        .digest('hex');
      await mkdir(output, { recursive: true });
      await writeFile(
        path.join(output, `${hash}.source.json`),
        JSON.stringify({ source, map }),
      );
      return hash;
    })();
    sources.set(key, saved);
  }
  return saved;
}

export async function startIntegrationCoverage(page) {
  if (process.env.JSONFORMS_INTEGRATION_COVERAGE !== 'true') return;
  await page.coverage.startJSCoverage({ resetOnNavigation: false });
}

export async function stopIntegrationCoverage(page, output = directory) {
  if (process.env.JSONFORMS_INTEGRATION_COVERAGE !== 'true') return;
  const scripts = [];
  for (const entry of await page.coverage.stopJSCoverage()) {
    if (!entry.source || !entry.url.startsWith('http')) continue;
    const hash = await saveSource(page, entry.source, entry.url, output);
    if (hash) scripts.push({ hash, functions: entry.functions });
  }
  await mkdir(output, { recursive: true });
  await writeFile(
    path.join(output, `${randomUUID()}.coverage.json`),
    JSON.stringify(scripts),
  );
}
