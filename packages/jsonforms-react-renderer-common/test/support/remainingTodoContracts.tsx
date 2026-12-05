import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JsonForms, useJsonForms } from '@jsonforms/react';
import type {
  JsonFormsRendererRegistryEntry,
  JsonFormsCellRendererRegistryEntry,
} from '@jsonforms/core';
import { expect, it } from 'vite-plus/test';
import { dispatchNativeInput, settleNativeInput } from './nativeInput';

export function remainingTodoContracts(
  renderers: JsonFormsRendererRegistryEntry[],
  cells: JsonFormsCellRendererRegistryEntry[],
) {
  it.each([
    { config: { readOnly: true }, options: {}, locked: true },
    { config: {}, options: { readOnly: true }, locked: true },
    {
      config: { readOnly: true, separateReadonlyFromDisabled: true },
      options: {},
      locked: true,
    },
    { config: {}, options: { readonly: false, readOnly: true }, locked: false },
    { config: { readonly: false, readOnly: true }, options: {}, locked: false },
    { config: { readonly: true }, options: { readOnly: false }, locked: false },
  ])(
    'preserves core camelCase readOnly compatibility: %j',
    async ({ config, options, locked }) => {
      const host = document.createElement('div');
      const root = createRoot(host);
      try {
        await act(async () =>
          root.render(
            <JsonForms
              schema={{ type: 'string' }}
              data='Original'
              uischema={{ type: 'Control', scope: '#', options }}
              config={config}
              renderers={renderers}
              cells={cells}
            />,
          ),
        );
        const input = host.querySelector('input')!;
        expect(input).toBeTruthy();
        expect(input.readOnly || input.disabled).toBe(locked);
      } finally {
        act(() => root.unmount());
      }
    },
  );

  it.each(['a.b', '', 'constructor'])(
    'edits the selected literal mixed-tree key %j without changing a nested neighbor',
    async (key) => {
      const host = document.createElement('div');
      document.body.append(host);
      const root = createRoot(host);
      const initial = {
        value: { [key]: { note: 'literal' }, a: { b: { note: 'neighbor' } } },
      };
      let latest = initial;
      try {
        await act(async () =>
          root.render(
            <JsonForms
              schema={{
                type: 'object',
                properties: {
                  value: {
                    type: ['object', 'null'],
                    additionalProperties: {
                      type: 'object',
                      properties: {
                        note: {
                          type: 'string',
                          description: 'Literal detail help',
                        },
                      },
                    },
                  },
                },
              }}
              uischema={{
                type: 'Control',
                scope: '#/properties/value',
                label: 'Value',
                options: { structuredLayout: 'tree' },
              }}
              config={{ showUnfocusedDescription: true }}
              data={initial}
              renderers={renderers}
              cells={cells}
              onChange={({ data }) => {
                latest = data;
              }}
            />,
          ),
        );
        const expand = host.querySelector<HTMLButtonElement>(
          'button[aria-label="Expand Value"]',
        );
        if (expand) await act(async () => expand.click());
        const label = [
          ...host.querySelectorAll<HTMLElement>(
            '.jsonforms-mixed-tree-label, button[aria-pressed] .truncate',
          ),
        ].find((element) => element.textContent === key);
        expect(label).toBeTruthy();
        await act(async () => label!.click());
        const input = host.querySelector<HTMLInputElement>(
          '.jsonforms-mixed-renderer-detail-control input',
        );
        expect(input?.value).toBe('literal');
        expect(
          host.querySelector('.jsonforms-mixed-renderer-detail-control')
            ?.textContent,
        ).toContain('Literal detail help');
        await act(async () => dispatchNativeInput(input!, 'changed'));
        await settleNativeInput(380);
        await settleNativeInput(80);
        await settleNativeInput(80);
        expect(latest).toEqual({
          value: { [key]: { note: 'changed' }, a: { b: { note: 'neighbor' } } },
        });
        const rename = [
          ...host.querySelectorAll<HTMLButtonElement>('button'),
        ].find(
          (button) => button.getAttribute('aria-label') === `Rename ${key}`,
        );
        expect(rename).toBeTruthy();
        await act(async () => rename!.click());
        const renameInput = document.querySelector<HTMLInputElement>(
          'input[aria-label="Property Name"],input[aria-label="Property name"]',
        )!;
        expect(renameInput).not.toBeNull();
        await act(async () =>
          dispatchNativeInput(renameInput, ' renamed.key '),
        );
        await act(async () =>
          renameInput.dispatchEvent(
            new KeyboardEvent('keydown', {
              key: 'Enter',
              code: 'Enter',
              keyCode: 13,
              bubbles: true,
            }),
          ),
        );
        await settleNativeInput(80);
        await settleNativeInput(80);
        expect(latest).toEqual({
          value: {
            ' renamed.key ': { note: 'changed' },
            a: { b: { note: 'neighbor' } },
          },
        });
      } finally {
        act(() => root.unmount());
        host.remove();
      }
    },
  );
  it('prevents a separately readonly checkbox from changing data', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    let latest = false;
    try {
      await act(async () =>
        root.render(
          <JsonForms
            schema={{ type: 'boolean' }}
            uischema={{ type: 'Control', scope: '#' }}
            data={false}
            readonly
            config={{ separateReadonlyFromDisabled: true }}
            renderers={renderers}
            cells={cells}
            onChange={({ data }) => {
              latest = data;
            }}
          />,
        ),
      );
      const checkbox = host.querySelector<HTMLElement>(
        'input[type="checkbox"], [role="checkbox"]',
      )!;
      expect(checkbox).not.toBeNull();
      expect(
        (checkbox as HTMLInputElement).disabled ||
          checkbox.getAttribute('aria-readonly') === 'true',
      ).toBe(true);
      await act(async () => checkbox.click());
      await settleNativeInput();
      expect(latest).toBe(false);
    } finally {
      act(() => root.unmount());
      host.remove();
    }
  });
  it('diagnoses an unresolved local reference under NoValidation without editing it as unconstrained data', async () => {
    const host = document.createElement('div');
    const root = createRoot(host);
    let latest: unknown;
    try {
      await act(async () =>
        root.render(
          <JsonForms
            schema={{
              type: 'object',
              properties: { value: { $ref: '#/definitions/missing' } },
            }}
            uischema={{ type: 'Control', scope: '#/properties/value' }}
            data={{ value: 'kept' }}
            validationMode='NoValidation'
            renderers={renderers}
            cells={cells}
            onChange={({ data }) => {
              latest = data;
            }}
          />,
        ),
      );
      expect(host.querySelector('input')).toBeNull();
      expect(host.textContent).toMatch(/reference|resolve|applicable/i);
      await settleNativeInput(60);
      expect(latest).toEqual({ value: 'kept' });
    } finally {
      act(() => root.unmount());
    }
  });
  it('cancels a queued text edit when the form becomes separately readonly', async () => {
    const host = document.createElement('div');
    const root = createRoot(host);
    let latest: unknown = 'old';
    const schema = { type: 'string' };
    const ui = { type: 'Control', scope: '#' };
    let current: unknown;
    function Probe() {
      const context = useJsonForms();
      React.useLayoutEffect(() => {
        current = context.core?.data;
      });
      return null;
    }
    const observedRenderers = [
      {
        tester: (candidate: { type: string }) =>
          candidate.type === 'Probe' ? 100 : -1,
        renderer: Probe,
      },
      ...renderers,
    ];
    const layout = {
      type: 'VerticalLayout',
      elements: [ui, { type: 'Probe' }],
    };
    const render = (readonly: boolean) =>
      root.render(
        <JsonForms
          schema={schema}
          uischema={layout}
          data='old'
          readonly={readonly}
          config={{ separateReadonlyFromDisabled: true }}
          renderers={observedRenderers}
          onChange={({ data }) => {
            latest = data;
          }}
        />,
      );
    try {
      await act(async () => render(false));
      await act(async () =>
        dispatchNativeInput(host.querySelector('input')!, 'queued'),
      );
      const before = current;
      await act(async () => render(true));
      await settleNativeInput(380);
      await settleNativeInput(80);
      expect(latest).toBe(before);
      expect(host.querySelector('input')?.readOnly).toBe(true);
    } finally {
      act(() => root.unmount());
    }
  });
  it('shows a prototype-like recursive-tree label without inventing a rename schema', async () => {
    const host = document.createElement('div');
    const root = createRoot(host);
    try {
      await act(async () =>
        root.render(
          <JsonForms
            schema={{
              $id: 'https://example.test/remaining-todo-tree.json',
              type: 'object',
              properties: { children: { type: 'array', items: { $ref: '#' } } },
            }}
            data={{ constructor: 'Visible', children: [] }}
            uischema={{
              type: 'Control',
              scope: '#',
              options: {
                recursiveTree: {
                  childrenProperty: 'children',
                  labelProperty: 'constructor',
                },
              },
            }}
            renderers={renderers}
            cells={cells}
          />,
        ),
      );
      expect(
        host.querySelector('[data-recursive-tree]')?.textContent,
      ).toContain('Visible');
      expect(
        host.querySelector('button[aria-label="Rename Visible"]'),
      ).toBeNull();
    } finally {
      act(() => root.unmount());
    }
  });
}
