import { publicPackageTests } from '../../vite/workspace-coverage.mjs';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite-plus';

const fromPackage = (path: string) =>
  fileURLToPath(new URL(path, import.meta.url));

export default defineConfig(
  publicPackageTests(import.meta.url, {
    resolve: {
      alias: [
        {
          find: /^@rc-component\/pagination\/(.*)$/,
          replacement: fromPackage(
            './node_modules/@rc-component/pagination/lib/$1',
          ),
        },
        {
          find: /^@rc-component\/picker\/(.*)$/,
          replacement: fromPackage(
            './node_modules/@rc-component/picker/lib/$1',
          ),
        },
      ],
    },
    test: {
      maxWorkers: 2,
      // Full native-dialog fixtures can exceed five seconds under workspace load.
      testTimeout: 20000,
      sequence: { groupOrder: 1 },
      globals: true,
      environment: 'jsdom',
      setupFiles: [
        './test/setup/MatchMediaMock.ts',
        './test/setup/jsdomShims.ts',
      ],
      include: ['test/**/*.test.{ts,tsx}'],
      coverage: {
        provider: 'v8',
        include: ['src/**/*.{ts,tsx}'],
        reporter: ['text-summary', 'lcov', 'html'],
      },
    },
  }),
);
