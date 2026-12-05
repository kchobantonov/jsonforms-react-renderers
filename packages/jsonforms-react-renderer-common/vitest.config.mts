import { publicPackageTests } from '../../vite/workspace-coverage.mjs';
import { defineConfig } from 'vite-plus';
export default defineConfig(
  publicPackageTests(import.meta.url, {
    test: {
      maxWorkers: 2,
      sequence: { groupOrder: 6 },
      globals: true,
      setupFiles: ['./test/setup.ts'],
      environment: 'jsdom',
      include: ['test/**/*.test.{ts,tsx}'],
      coverage: {
        provider: 'v8',
        // Preserve this package's existing gate while collecting sibling source too.
        thresholds: {
          'src/**/*.{ts,tsx}': {
            statements: 85,
            branches: 85,
            functions: 85,
            lines: 85,
          },
        },
        include: ['src/**/*.{ts,tsx}'],
        reporter: ['text-summary', 'lcov', 'html'],
      },
    },
  }),
);
