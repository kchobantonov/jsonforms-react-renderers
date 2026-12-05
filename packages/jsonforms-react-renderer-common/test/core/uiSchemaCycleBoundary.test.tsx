import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JsonFormsContext } from '@jsonforms/react';
import { expect, it, vi } from 'vite-plus/test';
import {
  UiSchemaCycleProvider,
  useUiSchemaCycleGuard,
} from '../../src/core/uiSchemaCycle';

it.each([true, false])(
  'detects cycles only inside the same form: %s',
  (sameForm) => {
    const outer = vi.fn();
    const inner = sameForm ? outer : vi.fn();
    const ui = { type: 'Control', scope: '#' } as const;
    const log = vi.spyOn(console, 'warn').mockImplementation(() => {});
    function Child() {
      const guard = useUiSchemaCycleGuard(ui, '', 'probe');
      return <output>{String(guard.cycle)}</output>;
    }
    function Parent() {
      const guard = useUiSchemaCycleGuard(ui, '', 'probe');
      return (
        <UiSchemaCycleProvider stack={guard.stack}>
          <JsonFormsContext.Provider value={{ dispatch: inner }}>
            <Child />
          </JsonFormsContext.Provider>
        </UiSchemaCycleProvider>
      );
    }
    const host = document.createElement('div');
    const root = createRoot(host);
    try {
      act(() =>
        root.render(
          <JsonFormsContext.Provider value={{ dispatch: outer }}>
            <Parent />
          </JsonFormsContext.Provider>,
        ),
      );
      expect(host.textContent).toBe(String(sameForm));
    } finally {
      act(() => root.unmount());
      log.mockRestore();
    }
  },
);
