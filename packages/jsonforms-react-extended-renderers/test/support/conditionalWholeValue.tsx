import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vite-plus/test';
import type {
  JsonFormsRendererRegistryEntry,
  JsonFormsCellRendererRegistryEntry,
} from '@jsonforms/core';
import { ExtendedJsonForms } from '../../src/components/ExtendedJsonForms';

/** The native suites stub Monaco's widget, while selection and draft handling are real. */
export function conditionalWholeValueEditorTest(
  renderers: JsonFormsRendererRegistryEntry[],
  cells: JsonFormsCellRendererRegistryEntry[],
  harness: { change?: (text: string) => void },
) {
  it('selects a whole-object code editor and preserves its invalid draft across global toggles', async () => {
    const host = document.createElement('div');
    const root = createRoot(host);
    const schema: any = {
      type: 'object',
      properties: { kind: { type: 'string' } },
      if: { required: ['kind'] },
      then: { properties: { vat: { type: 'string' } } },
    };
    const data = { kind: 'business' };
    const uischema: any = {
      type: 'VerticalLayout',
      elements: [
        {
          type: 'Control',
          scope: '#',
          options: {
            format: 'code',
            language: 'json',
            convertJson: true,
            validateJsonSchema: true,
          },
        },
      ],
    };
    const render = async (enabled: boolean) => {
      await act(async () =>
        root.render(
          <ExtendedJsonForms
            schema={schema}
            data={data}
            uischema={uischema}
            config={{ jsonformsExtended: { conditionalFields: enabled } }}
            renderers={renderers}
            cells={cells}
          />,
        ),
      );
    };
    try {
      await render(true);
      await vi.waitFor(async () => {
        await act(async () => {
          await new Promise((resolve) => setTimeout(resolve, 10));
        });
        expect(host.querySelector('[data-monaco]')).not.toBeNull();
      });
      const editor = host.querySelector('[data-monaco]') as HTMLTextAreaElement;
      await act(async () => harness.change?.('{'));
      expect(editor.value).toBe('{');
      await render(false);
      expect(host.querySelector('[data-monaco]')).toBe(editor);
      expect(editor.value).toBe('{');
      await render(true);
      expect(host.querySelector('[data-monaco]')).toBe(editor);
      expect(editor.value).toBe('{');
    } finally {
      act(() => root.unmount());
    }
  });
}
