import { publicPackageTests } from '../../vite/workspace-coverage.mjs';
import { defineConfig } from 'vite-plus';

export default defineConfig(
  publicPackageTests(import.meta.url, {
    test: {
      maxWorkers: 2,
      // Cold lazy-loaded editor/grid fixtures can exceed five seconds before assertions finish.
      // Keep this above flushUntil's own diagnostic deadline to avoid orphaned act scopes.
      testTimeout: 20000,
      sequence: { groupOrder: 0 },
      environment: 'jsdom',
      setupFiles: [
        '../jsonforms-react-extended-renderers/test/setup/matchMedia.ts',
        '../jsonforms-react-antd-renderers/test/setup/jsdomShims.ts',
      ],
      globals: true,
      include: ['test/**/*.test.{ts,tsx}'],
      coverage: {
        provider: 'v8',
        include: ['src/**/*.{ts,tsx}'],
        reporter: ['text-summary', 'lcov', 'html'],
      },
    },
  }),
);
