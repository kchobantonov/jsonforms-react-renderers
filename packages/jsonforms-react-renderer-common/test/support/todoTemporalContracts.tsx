import {
  settleNativeInput,
  disposeNativeInput,
  setNativeValue,
} from './nativeInput';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JsonForms } from '@jsonforms/react';
import type { JsonFormsRendererRegistryEntry } from '@jsonforms/core';
import { expect, it } from 'vite-plus/test';

export function todoTemporalContracts(
  renderers: JsonFormsRendererRegistryEntry[],
) {
  async function mount(
    options: Record<string, unknown>,
    extra: Record<string, unknown> = {},
  ) {
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    let value = '2026-01-01';
    await act(async () =>
      root.render(
        <JsonForms
          schema={{
            type: 'object',
            properties: { value: { type: 'string', format: 'date', ...extra } },
            required: ['value'],
          }}
          uischema={{
            type: 'Control',
            scope: '#/properties/value',
            options: { dateFormat: 'YYYY-MM-DD', ...options },
          }}
          data={{ value }}
          renderers={renderers}
          onChange={({ data }) => {
            value = data.value;
          }}
        />,
      ),
    );
    const input = host.querySelector<HTMLInputElement>('input')!;
    return {
      host,
      input,
      value: () => value,
      edit: async (text: string) => {
        await act(async () => {
          input.focus();
          setNativeValue(input, text);
          input.dispatchEvent(new Event('input', { bubbles: true }));
        });
        await act(async () => {
          input.dispatchEvent(
            new KeyboardEvent('keydown', {
              key: 'Enter',
              code: 'Enter',
              keyCode: 13,
              bubbles: true,
            }),
          );
          input.blur();
          await new Promise((resolve) => setTimeout(resolve, 40));
        });
        await settleNativeInput(30);
      },
      close: () => disposeNativeInput(root, host),
    };
  }
  it.each([true, false])(
    'retains impossible calendar text without normalizing it with mask=%s',
    async (mask) => {
      const view = await mount({ mask });
      try {
        await view.edit('2026-02-31');
        expect(view.value()).toBe('2026-01-01');
        expect(view.input.value).toBe('2026-02-31');
      } finally {
        view.close();
      }
    },
  );
  it.each([true, false])(
    'commits complete text independently of picker showActions=%s',
    async (showActions) => {
      const view = await mount({ showActions, mask: false });
      try {
        await view.edit('2026-02-03');
        expect(view.value()).toBe('2026-02-03');
      } finally {
        view.close();
      }
    },
  );
  it.each([true, false])(
    'checks full completed temporal bounds with restrict=%s',
    async (restrict) => {
      const view = await mount(
        { restrict, mask: false },
        { formatExclusiveMaximum: '2026-02-03' },
      );
      try {
        await view.edit('2026-02-03');
        expect(view.value()).toBe(restrict ? '2026-01-01' : '2026-02-03');
      } finally {
        view.close();
      }
    },
  );
  it('preserves empty placeholder overrides and accessible required state while hiding the star', async () => {
    const view = await mount({
      placeholder: '',
      hideRequiredAsterisk: true,
      clearable: false,
    });
    try {
      expect(view.input.placeholder).toBe('');
      expect(view.input.getAttribute('aria-required')).toBe('true');
      expect(
        view.host.querySelector(
          '[aria-label="Clear value"], .ant-picker-clear',
        ),
      ).toBeNull();
    } finally {
      view.close();
    }
  });
}
