import {
  settleNativeInput,
  disposeNativeInput,
  setNativeValue,
  dispatchNativeInput,
} from './nativeInput';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JsonForms } from '@jsonforms/react';
import type {
  JsonFormsRendererRegistryEntry,
  JsonFormsCellRendererRegistryEntry,
} from '@jsonforms/core';
import { expect, it, vi } from 'vite-plus/test';

export function todoControlContracts(
  renderers: JsonFormsRendererRegistryEntry[],
  cells: JsonFormsCellRendererRegistryEntry[],
) {
  async function mount(
    type: string,
    options: Record<string, unknown> = {},
    constraints: Record<string, unknown> = {},
    initial: unknown = type === 'string' ? '' : 8,
  ) {
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    let value = initial;
    await act(async () =>
      root.render(
        <JsonForms
          schema={{
            type: 'object',
            properties: { value: { type, ...constraints } },
            required: ['value'],
          }}
          uischema={{ type: 'Control', scope: '#/properties/value', options }}
          data={{ value: initial }}
          renderers={renderers}
          onChange={({ data }) => {
            value = data.value;
          }}
        />,
      ),
    );
    const input = host.querySelector<HTMLInputElement | HTMLTextAreaElement>(
      'input,textarea',
    )!;
    expect(input).not.toBeNull();
    return {
      host,
      input,
      value: () => value,
      edit: async (text: string) => {
        await act(async () => {
          dispatchNativeInput(input, text);
          await new Promise((resolve) => setTimeout(resolve, 350));
        });
        await settleNativeInput(30);
      },
      close: () => disposeNativeInput(root, host),
    };
  }
  it.each(['1.9', '9007199254740993', '1e309'])(
    'never substitutes another integer for %s',
    async (text) => {
      const view = await mount('integer');
      try {
        await view.edit(text);
        expect(view.value()).toBe(8);
        expect(view.host.querySelector('[role="alert"]')).not.toBeNull();
      } finally {
        view.close();
      }
    },
  );
  it('parses a complete exponent and resolves schema stepping', async () => {
    const view = await mount('integer', {}, { multipleOf: 2 });
    try {
      expect(view.input.getAttribute('step')).toBe('2');
      await view.edit('1e3');
      expect(view.value()).toBe(1000);
    } finally {
      view.close();
    }
  });
  it.each([true, false])(
    'applies exclusive bounds only with restrict=%s',
    async (restrict) => {
      const view = await mount(
        'number',
        { restrict },
        { exclusiveMaximum: 10 },
      );
      try {
        await view.edit('10');
        expect(view.value()).toBe(restrict ? 8 : 10);
      } finally {
        view.close();
      }
    },
  );
  it.each([true, false])(
    'counts Unicode code points with restrict=%s',
    async (restrict) => {
      const view = await mount('string', { restrict }, { maxLength: 1 });
      try {
        expect(view.input.hasAttribute('maxlength')).toBe(false);
        await view.edit('😀');
        expect(view.value()).toBe('😀');
        await view.edit('😀x');
        expect(view.value()).toBe(restrict ? '😀' : '😀x');
      } finally {
        view.close();
      }
    },
  );
  it.each([true, false])(
    'exposes required state independently of hideRequiredAsterisk=%s',
    async (hideRequiredAsterisk) => {
      const view = await mount('string', { hideRequiredAsterisk });
      try {
        expect(view.input.getAttribute('aria-required')).toBe('true');
      } finally {
        view.close();
      }
    },
  );
  it.each([false, true])(
    'preserves IME drafts and Unicode length in multiline=%s',
    async (multi) => {
      const view = await mount(
        'string',
        { multi, restrict: true },
        { maxLength: 1 },
      );
      try {
        await act(async () =>
          view.input.dispatchEvent(
            new CompositionEvent('compositionstart', { bubbles: true }),
          ),
        );
        await view.edit('a');
        expect(view.value()).toBe('');
        await act(async () => {
          setNativeValue(view.input, '😀');
          view.input.dispatchEvent(
            new CompositionEvent('compositionend', {
              bubbles: true,
              data: '😀',
            }),
          );
          await new Promise((resolve) => setTimeout(resolve, 350));
        });
        await settleNativeInput(30);
        expect(view.value()).toBe('😀');
      } finally {
        view.close();
      }
    },
  );
  it('flushes a completed edit on blur before delayed feedback', async () => {
    const view = await mount('string');
    try {
      await act(async () => {
        dispatchNativeInput(view.input, 'latest');
        view.input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
      });
      await settleNativeInput(40);
      expect(view.value()).toBe('latest');
    } finally {
      view.close();
    }
  });
  it('diagnoses an invalid explicit step and uses a suitable fallback', async () => {
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const view = await mount('integer', { step: 0.5 }, { multipleOf: 2 });
    try {
      expect(view.input.getAttribute('step')).toBe('2');
      expect(
        warning.mock.calls.some((call) =>
          String(call[0]).includes('numeric.invalidStep'),
        ),
      ).toBe(true);
    } finally {
      view.close();
      warning.mockRestore();
    }
  });
  it('keeps requiredness, Unicode and numeric integrity in native table cells', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    let latest: any;
    await act(async () =>
      root.render(
        <JsonForms
          schema={{
            type: 'array',
            minItems: 1,
            maxItems: 1,
            items: {
              type: 'object',
              required: ['text', 'count'],
              properties: {
                text: { type: 'string', maxLength: 1 },
                count: { type: 'integer' },
              },
            },
          }}
          uischema={{
            type: 'Control',
            scope: '#',
            options: {
              detail: 'table',
              hideRequiredAsterisk: true,
              restrict: true,
            },
          }}
          data={[{ text: '', count: 8 }]}
          renderers={renderers}
          cells={cells}
          i18n={{
            translate: (key, fallback) =>
              key === 'text.label' ? 'Translated text' : (fallback ?? key),
          }}
          onChange={({ data }) => {
            latest = data;
          }}
        />,
      ),
    );
    try {
      const text = host.querySelector<HTMLInputElement>(
        'input:not([type="checkbox"]):not([type="number"])',
      )!;
      const number = host.querySelector<HTMLInputElement>(
        'input[type="number"],input[role="spinbutton"]',
      )!;
      expect(host.textContent).toContain('Translated text');
      const add = host.querySelector<HTMLButtonElement>(
        'button[aria-label="Add"]',
      );
      expect(add).not.toBeNull();
      expect(add!.disabled).toBe(true);
      expect(text).not.toBeNull();
      expect(number).not.toBeNull();
      expect(text.getAttribute('aria-required')).toBe('true');
      expect(number.getAttribute('aria-required')).toBe('true');
      await act(async () => {
        dispatchNativeInput(text, '😀');
        dispatchNativeInput(number, '1.9');
        await new Promise((resolve) => setTimeout(resolve, 350));
      });
      await settleNativeInput(40);
      expect(latest[0]).toEqual({ text: '😀', count: 8 });
    } finally {
      act(() => root.unmount());
      host.remove();
    }
  });
}
