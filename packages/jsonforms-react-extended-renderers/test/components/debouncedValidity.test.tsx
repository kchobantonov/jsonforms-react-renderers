import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { useJsonForms, withJsonFormsControlProps } from '@jsonforms/react';
import type { ControlProps } from '@jsonforms/core';
import { beforeEach, afterEach, expect, it, vi } from 'vite-plus/test';
import { useDebouncedChange } from '@chobantonov/jsonforms-react-renderer-common/controls/useDebouncedChange';
import { ExtendedJsonForms } from '../../src/components/ExtendedJsonForms';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());
it.each(['timer', 'flush'] as const)(
  'restores combined validity after a %s commit returns to the stored value',
  async (mode) => {
    const validity = vi.fn();
    let stored: unknown;
    let change!: (value: string) => void;
    let flush!: () => void;
    const Probe = withJsonFormsControlProps((props: ControlProps) => {
      const { core } = useJsonForms();
      const [value, edit, , deliver] = useDebouncedChange(
        props.handleChange,
        '',
        props.data,
        props.path,
        (value: string) => value,
      );
      React.useLayoutEffect(() => {
        stored = core?.data;
        change = edit;
        flush = deliver;
      });
      return <output>{value}</output>;
    });
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    try {
      await act(async () =>
        root.render(
          <ExtendedJsonForms
            schema={{
              type: 'object',
              properties: { value: { type: 'string' } },
            }}
            data={{ value: 'x' }}
            uischema={{ type: 'Control', scope: '#/properties/value' }}
            renderers={[{ tester: () => 100, renderer: Probe }]}
            onValidityChange={validity}
          />,
        ),
      );
      expect(validity.mock.lastCall?.[0]).toMatchObject({
        pending: false,
        valid: true,
      });
      act(() => change('xy'));
      act(() => change('x'));
      expect(validity.mock.lastCall?.[0]).toMatchObject({
        pending: true,
        valid: false,
      });
      await act(async () => {
        if (mode === 'timer') vi.advanceTimersByTime(300);
        else flush();
      });
      expect(host.textContent).toBe('x');
      expect(stored).toEqual({ value: 'x' });
      expect(validity.mock.lastCall?.[0]).toMatchObject({
        pending: false,
        valid: true,
        errors: [],
        additionalErrors: [],
      });
    } finally {
      await act(async () => root.unmount());
      host.remove();
    }
  },
);
