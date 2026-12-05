import { resolve } from 'node:path';

/** Both entry points must share chunks, without leaking registration into define.js. */
export function standaloneWebcomponentBuild(packageDir) {
  return {
    lib: {
      entry: {
        index: resolve(packageDir, 'src/register.ts'),
        define: resolve(packageDir, 'src/index.tsx'),
      },
      formats: ['es'],
      fileName: (_format, name) => `${name}.js`,
    },
    outDir: 'dist/standalone',
    emptyOutDir: true,
    sourcemap: true,
    target: 'es2015',
  };
}
