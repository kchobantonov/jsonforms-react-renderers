import { publicPackageTests } from '../../vite/workspace-coverage.mjs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite-plus';

export default defineConfig(
  publicPackageTests(import.meta.url, {
    resolve: {
      alias: {
        '@chobantonov/jsonforms-react-renderer-common': fileURLToPath(
          new URL('../jsonforms-react-renderer-common/src', import.meta.url),
        ),
      },
    },
    test: {
      maxWorkers: 2,
      sequence: { groupOrder: 4 },
      environment: 'jsdom',
      globals: true,
      setupFiles: ['./test/setup/matchMedia.ts'],
      include: ['test/**/*.test.{ts,tsx}'],
      coverage: {
        provider: 'v8',
        include: ['src/**/*.{ts,tsx}'],
        reporter: ['text-summary', 'lcov', 'html'],
      },
    },
  }),
);
