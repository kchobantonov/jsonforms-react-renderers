import { standaloneWebcomponentBuild } from '../../vite/standalone-webcomponent-build.mjs';
import { publishedSourceMaps } from '../../vite/workspace-coverage.mjs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite-plus';

const packageDir = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [publishedSourceMaps()],
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
  },
  oxc: { jsx: { runtime: 'automatic' } },
  resolve: {
    alias: {
      '@': resolve(packageDir, 'src'),
      '@jsonforms-react-shadcn-ui': resolve(packageDir, 'src/components/ui'),
    },
  },
  build: standaloneWebcomponentBuild(packageDir),
});
