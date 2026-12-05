import { expect, it } from 'vite-plus/test';
import { mergeRendererOptions } from '../../src/core/rendererOptions';

it('replaces local arrays and native bags while keeping independent defaults immutable', () => {
  const defaults = {
    preTouchErrors: ['required', 'minLength'],
    monaco: { minimap: { enabled: false }, readOnly: true },
    agGridOptions: { pagination: true, rowSelection: { mode: 'multiRow' } },
    unrelated: { help: true },
  };
  const local = {
    preTouchErrors: ['pattern'],
    monaco: { readOnly: false },
    agGridOptions: { pagination: false },
  };
  const merged = mergeRendererOptions(defaults, local);
  expect(merged).toEqual({ ...local, unrelated: { help: true } });
  merged.unrelated.help = false;
  expect(defaults.unrelated.help).toBe(true);
  expect(defaults.monaco.minimap.enabled).toBe(false);
});
