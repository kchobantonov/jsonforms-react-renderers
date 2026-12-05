import { standaloneWebcomponentBuild } from '../../vite/standalone-webcomponent-build.mjs';
import { publishedSourceMaps } from '../../vite/workspace-coverage.mjs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite-plus';

const packageDir = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [publishedSourceMaps()],
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
  },
  build: standaloneWebcomponentBuild(packageDir),
});
