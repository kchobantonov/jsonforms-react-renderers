import { DynamicJsonForms } from '../../src/dynamic/DynamicUiProvider';
import { loadDynamicUiExpressions } from '../../src/dynamic/dynamicRuntime';
/* eslint-disable unicorn/no-thenable -- JSON Schema uses the then keyword. */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JsonForms, withJsonFormsControlProps } from '@jsonforms/react';
import type { JsonFormsRendererRegistryEntry } from '@jsonforms/core';
import { expect, it, vi } from 'vite-plus/test';

const schema: any = {
  type: 'object',
  properties: {
    kind: { type: 'string' },
    name: { type: 'string' },
    always: { type: 'string' },
  },
  required: ['always'],
  if: { properties: { kind: { const: 'business' } }, required: ['kind'] },
  then: { properties: { vat: { type: 'string' } }, required: ['vat', 'name'] },
  else: { properties: { nickname: { type: 'string' } } },
};
const fields = ['kind', 'name', 'always', 'vat', 'nickname'].map((name) => ({
  type: 'Control',
  scope: `#/properties/${name}`,
}));
const data = {
  kind: 'business',
  name: 'Ada',
  always: 'Yes',
  vat: 'VAT123',
  nickname: 'Ace',
};
const layout = (type: string, options: any = {}) => ({
  type,
  options,
  ...(type === 'Group' ? { label: 'Customer' } : {}),
  elements:
    type === 'Categorization'
      ? [{ type: 'Category', label: 'Fields', elements: fields }]
      : fields,
});
const label = (host: HTMLElement, text: string) =>
  [...host.querySelectorAll('label')].find(
    (node) => node.textContent?.replace(/\s*\*$/, '') === text,
  );
const starred = (host: HTMLElement, text: string) => {
  const node = label(host, text);
  expect(node, `${text} label`).toBeTruthy();
  return (
    node!.textContent!.includes('*') ||
    node!.classList.contains('ant-form-item-required')
  );
};

const settle = async (milliseconds = 20) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, milliseconds));
  });
const enterText = async (input: HTMLInputElement, value: string) => {
  Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    'value',
  )!.set!.call(input, value);
  await act(async () => {
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
};
const mountConditionalView = (
  renderers: JsonFormsRendererRegistryEntry[],
  ui: any,
) => {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  return {
    host,
    render: async (kind: string) =>
      act(async () =>
        root.render(
          <JsonForms
            schema={schema}
            data={{ ...data, kind }}
            uischema={ui}
            renderers={renderers}
          />,
        ),
      ),
    dispose: () => {
      act(() => root.unmount());
      host.remove();
    },
  };
};

/** The same acceptance operations execute through each native renderer registry. */
export function conditionalLayoutTests(
  renderers: JsonFormsRendererRegistryEntry[],
  revealItems?: (host: HTMLElement) => void,
) {
  it.each(['reference', 'allOf', 'nullable'])(
    'aligns conditional layout discovery and object eligibility: %s',
    async (shape) => {
      const branch = {
        if: { properties: { kind: { const: 'business' } }, required: ['kind'] },
        then: {
          properties: { vat: { type: 'string' } },
          required: ['name', 'vat'],
        },
        else: { properties: { nickname: { type: 'string' } } },
      };
      const source: any = {
        type: shape === 'nullable' ? ['object', 'null'] : 'object',
        properties: { kind: { type: 'string' }, name: { type: 'string' } },
        ...(shape === 'reference'
          ? {
              definitions: { Branch: branch },
              allOf: [{ $ref: '#/definitions/Branch' }],
            }
          : shape === 'allOf'
            ? {
                allOf: [
                  {
                    properties: { vat: { type: 'string' } },
                    required: ['name', 'vat'],
                  },
                ],
              }
            : branch),
      };
      const ui: any = {
        type: 'VerticalLayout',
        options: { conditionalFields: true },
        elements: ['name', 'vat', 'nickname'].map((name) => ({
          type: 'Control',
          scope: `#/properties/${name}`,
        })),
      };
      const host = document.createElement('div');
      document.body.append(host);
      const root = createRoot(host);
      let latest: unknown;
      const render = async (value: unknown, enabled = true) =>
        act(async () =>
          root.render(
            <JsonForms
              schema={source}
              uischema={{ ...ui, options: { conditionalFields: enabled } }}
              data={value}
              renderers={renderers}
              validationMode='NoValidation'
              onChange={(event) => {
                latest = event.data;
              }}
            />,
          ),
        );
      try {
        if (shape === 'nullable') {
          await render(null);
          await vi.waitFor(() => expect(latest).toBeNull());
        }
        await render({
          kind: 'business',
          name: 'Ada',
          vat: 'BG1',
          nickname: 'kept',
        });
        expect(starred(host, 'Name')).toBe(true);
        expect(label(host, 'Vat')).toBeTruthy();
        expect(label(host, 'Nickname')).toBeFalsy();
        await render({
          kind: 'personal',
          name: 'Ada',
          vat: 'BG1',
          nickname: 'kept',
        });
        expect(starred(host, 'Name')).toBe(shape === 'allOf');
        expect(Boolean(label(host, 'Vat'))).toBe(shape === 'allOf');
        if (shape !== 'allOf') {
          expect(label(host, 'Nickname')).toBeTruthy();
          await render({ kind: 'business', name: 'Ada' }, false);
          expect(starred(host, 'Name')).toBe(false);
        }
        if (shape === 'nullable') {
          await render(null);
          await vi.waitFor(() => expect(latest).toBeNull());
        }
      } finally {
        act(() => root.unmount());
        host.remove();
      }
    },
  );
  it.each([
    ['VerticalLayout', {}],
    ['HorizontalLayout', {}],
    ['Group', {}],
    ['Categorization', {}],
    ['Categorization', { variant: 'stepper' }],
    ['Categorization', { variant: 'accordion' }],
  ])('projects %s %j without an object Control', async (type, options) => {
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    const ui: any = layout(type as string, {
      ...options,
      conditionalFields: true,
    });
    let emitted: any;
    const render = async (kind: string, hide = false) => {
      await act(async () =>
        root.render(
          <JsonForms
            schema={schema}
            data={{ ...data, kind }}
            uischema={ui}
            config={{ hideRequiredAsterisk: hide }}
            renderers={renderers}
            onChange={(event) => {
              emitted = event;
            }}
          />,
        ),
      );
      await settle();
    };
    try {
      await render('business');
      expect(host.querySelector('input[value="VAT123"]')).toBeTruthy();
      expect(host.querySelector('input[value="Ace"]')).toBeNull();
      expect(starred(host, 'Name')).toBe(true);
      expect(starred(host, 'Always')).toBe(true);
      await render('personal');
      expect(host.querySelector('input[value="VAT123"]')).toBeNull();
      expect(host.querySelector('input[value="Ace"]')).toBeTruthy();
      expect(starred(host, 'Name')).toBe(false);
      expect(starred(host, 'Always')).toBe(true);
      expect(emitted.data).toEqual({ ...data, kind: 'personal' });
      await render('business', true);
      expect(host.querySelector('input[value="VAT123"]')).toBeTruthy();
      expect(starred(host, 'Name')).toBe(false);
      expect(schema.required).toEqual(['always']);
      expect(ui).toEqual(
        layout(type as string, { ...options, conditionalFields: true }),
      );
    } finally {
      act(() => root.unmount());
      host.remove();
    }
  });

  it('keeps a later field mounted, focused and pending while an earlier conditional field disappears', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    let current = { ...data };
    const ui: any = {
      type: 'VerticalLayout',
      options: { conditionalFields: true },
      elements: [fields[3], fields[1], fields[4]],
    };
    const render = async () => {
      await act(async () =>
        root.render(
          <JsonForms
            schema={schema}
            data={current}
            uischema={ui}
            renderers={renderers}
            onChange={(event) => {
              current = event.data;
            }}
          />,
        ),
      );
    };
    try {
      await render();
      const input = host.querySelector(
        'input[value="Ada"]',
      ) as HTMLInputElement;
      act(() => input.focus());
      await enterText(input, 'Pending Ada');
      await settle();
      current = { ...current, kind: 'personal' };
      await render();
      expect(host.querySelector('input[value="VAT123"]')).toBeNull();
      expect(document.activeElement).toBe(input);
      expect(host.contains(input)).toBe(true);
      expect(input.value).toBe('Pending Ada');
      await settle(350);
      await settle();
      expect(current.name).toBe('Pending Ada');
    } finally {
      act(() => root.unmount());
      host.remove();
    }
  });

  it('retains distinct authored occurrences of the same binding after filtering', async () => {
    const ui: any = {
      type: 'VerticalLayout',
      options: { conditionalFields: true },
      elements: [fields[3], fields[1], fields[1]],
    };
    const view = mountConditionalView(renderers, ui);
    try {
      await view.render('business');
      const original = [...view.host.querySelectorAll('input[value="Ada"]')];
      expect(original).toHaveLength(2);
      expect(original[0]).not.toBe(original[1]);
      act(() => (original[1] as HTMLInputElement).focus());
      await view.render('personal');
      expect([...view.host.querySelectorAll('input[value="Ada"]')]).toEqual(
        original,
      );
      expect(document.activeElement).toBe(original[1]);
    } finally {
      view.dispose();
    }
  });

  it('reacts to global toggles without replacing unaffected editors', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    const ui: any = { type: 'Group', elements: [fields[1]] };
    const render = async (enabled: boolean) => {
      await act(async () =>
        root.render(
          <JsonForms
            schema={schema}
            data={data}
            uischema={ui}
            renderers={renderers}
            config={{ jsonformsExtended: { conditionalFields: enabled } }}
          />,
        ),
      );
    };
    try {
      await render(false);
      const input = host.querySelector('input')!;
      expect(starred(host, 'Name')).toBe(false);
      await render(true);
      expect(starred(host, 'Name')).toBe(true);
      expect(host.querySelector('input')).toBe(input);
      await render(false);
      expect(starred(host, 'Name')).toBe(false);
      expect(host.querySelector('input')).toBe(input);
    } finally {
      act(() => root.unmount());
      host.remove();
    }
  });

  it('supplies the authored schema and preserves whole-object editors across global toggles', async () => {
    const host = document.createElement('div');
    const root = createRoot(host);
    let received: any;
    const Whole = withJsonFormsControlProps((props: any) => {
      received = props.schema;
      return <span data-whole-value>Whole</span>;
    });
    const registry = [
      ...renderers,
      {
        tester: (ui: any) =>
          ui.options?.format === 'whole-value-probe' ? 100 : -1,
        renderer: Whole,
      },
    ];
    const ui: any = {
      type: 'VerticalLayout',
      elements: [
        fields[3],
        fields[4],
        {
          type: 'Control',
          scope: '#',
          options: { format: 'whole-value-probe' },
        },
      ],
    };
    const render = async (enabled: boolean) => {
      await act(async () =>
        root.render(
          <JsonForms
            schema={schema}
            data={data}
            renderers={registry}
            config={{ jsonformsExtended: { conditionalFields: enabled } }}
            uischema={ui}
          />,
        ),
      );
    };
    try {
      await render(true);
      expect(received).toBe(schema);
      expect(received.if).toBe(schema.if);
      const editor = host.querySelector('[data-whole-value]');
      expect(editor).toBeTruthy();
      expect(host.querySelector('input[value="VAT123"]')).toBeTruthy();
      expect(host.querySelector('input[value="Ace"]')).toBeNull();
      await render(false);
      expect(received).toBe(schema);
      expect(host.querySelector('[data-whole-value]')).toBe(editor);
      await render(true);
      expect(received).toBe(schema);
      expect(host.querySelector('[data-whole-value]')).toBe(editor);
    } finally {
      act(() => root.unmount());
    }
  });

  it('filters effective dynamic scopes before native dispatch and preserves unaffected editors', async () => {
    await loadDynamicUiExpressions();
    const host = document.createElement('div');
    const root = createRoot(host);
    const ui: any = {
      type: 'VerticalLayout',
      options: { conditionalFields: true },
      elements: [
        fields[1],
        { ...fields[3], $dynamic: { scope: { bind: 'external.target' } } },
      ],
    };
    const render = async (kind: string, target: string) => {
      await act(async () =>
        root.render(
          <DynamicJsonForms
            schema={schema}
            data={{ ...data, kind }}
            uischema={ui}
            renderers={renderers}
            config={{ jsonformsExtended: { dynamic: { enabled: true } } }}
            external={{ target }}
          />,
        ),
      );
    };
    try {
      await render('business', '#/properties/vat');
      expect(host.querySelector('input[value="VAT123"]')).toBeTruthy();
      const input = host.querySelector('input[value="Ada"]');
      await render('business', '#/properties/nickname');
      expect(host.querySelector('input[value="Ace"]')).toBeNull();
      expect(host.textContent).not.toContain('No applicable');
      await render('personal', '#/properties/nickname');
      expect(host.querySelector('input[value="Ace"]')).toBeTruthy();
      expect(host.querySelector('input[value="Ada"]')).toBe(input);
    } finally {
      act(() => root.unmount());
    }
  });

  it('preserves later editor instances when Group region bindings are filtered', async () => {
    const ui: any = {
      type: 'Group',
      options: { conditionalFields: true },
      elements: [
        {
          type: 'VerticalLayout',
          slot: 'header',
          elements: [fields[3], fields[1]],
        },
        {
          type: 'HorizontalLayout',
          slot: 'footer',
          elements: [fields[3], fields[2]],
        },
      ],
    };
    const { host, render, dispose } = mountConditionalView(renderers, ui);
    try {
      await render('business');
      const heading = host.querySelector('input[value="Ada"]');
      const footer = host.querySelector('input[value="Yes"]');
      await render('personal');
      expect(host.querySelector('input[value="VAT123"]')).toBeNull();
      expect(host.querySelector('input[value="Ada"]')).toBe(heading);
      expect(host.querySelector('input[value="Yes"]')).toBe(footer);
    } finally {
      dispose();
    }
  });

  it('resolves entry-local opt-out for the entire layout subtree', async () => {
    const host = document.createElement('div');
    const root = createRoot(host);
    const render = async (local?: boolean, global = true) => {
      await act(async () =>
        root.render(
          <JsonForms
            schema={schema}
            data={data}
            renderers={renderers}
            config={{ jsonformsExtended: { conditionalFields: global } }}
            uischema={
              {
                type: 'Group',
                options: { conditionalFields: local },
                elements: [layout('VerticalLayout')],
              } as any
            }
          />,
        ),
      );
      await settle();
    };
    try {
      await render();
      expect(starred(host, 'Name')).toBe(true);
      await render(false);
      expect(starred(host, 'Name')).toBe(false);
      await render(true, false);
      expect(starred(host, 'Name')).toBe(true);
      await render(undefined, false);
      expect(starred(host, 'Name')).toBe(false);
    } finally {
      act(() => root.unmount());
    }
  });

  it('uses nested object and item data independently with validation disabled', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    try {
      await act(async () =>
        root.render(
          <JsonForms
            schema={{
              type: 'object',
              properties: {
                kind: { type: 'string' },
                customer: schema,
                rows: { type: 'array', items: schema },
              },
            }}
            data={{
              kind: 'personal',
              customer: data,
              rows: [data, { ...data, kind: 'personal' }],
            }}
            config={{ jsonformsExtended: { conditionalFields: true } }}
            validationMode='NoValidation'
            readonly
            renderers={renderers}
            uischema={
              {
                type: 'VerticalLayout',
                elements: [
                  {
                    type: 'Control',
                    scope: '#/properties/customer',
                    options: { detail: layout('Group') },
                  },
                  {
                    type: 'Control',
                    scope: '#/properties/rows',
                    options: { detail: layout('VerticalLayout') },
                  },
                ],
              } as any
            }
          />,
        ),
      );
      if (revealItems) await act(async () => revealItems(host));
      expect(host.querySelectorAll('input[value="VAT123"]')).toHaveLength(2);
      expect(host.querySelectorAll('input[value="Ace"]')).toHaveLength(1);
      const labels = [...host.querySelectorAll('label')].filter((node) =>
        (node.textContent ?? '').startsWith('Name'),
      );
      expect(labels).toHaveLength(3);
      expect(
        labels.filter(
          (node) =>
            node.textContent?.includes('*') ||
            node.classList.contains('ant-form-item-required'),
        ),
      ).toHaveLength(2);
      for (const input of host.querySelectorAll('input'))
        expect(input.disabled || input.readOnly).toBe(true);
    } finally {
      act(() => root.unmount());
      host.remove();
    }
  });

  it('keeps ownership independent in an embedded form with the same root path', async () => {
    const host = document.createElement('div');
    const root = createRoot(host);
    function EmbeddedForm() {
      return (
        <JsonForms
          schema={schema}
          data={{ ...data, kind: 'personal' }}
          renderers={renderers}
          uischema={
            layout('VerticalLayout', { conditionalFields: true }) as any
          }
        />
      );
    }
    const registry = [
      ...renderers,
      {
        tester: (ui: any) => (ui.type === 'EmbeddedForm' ? 5 : -1),
        renderer: EmbeddedForm,
      },
    ];
    try {
      await act(async () =>
        root.render(
          <JsonForms
            schema={schema}
            data={data}
            renderers={registry}
            uischema={
              {
                type: 'VerticalLayout',
                options: { conditionalFields: false },
                elements: [{ type: 'EmbeddedForm' }],
              } as any
            }
          />,
        ),
      );
      expect(host.querySelector('input[value="Ace"]')).toBeTruthy();
      expect(host.querySelector('input[value="VAT123"]')).toBeNull();
      expect(starred(host, 'Name')).toBe(false);
    } finally {
      act(() => root.unmount());
    }
  });

  it('updates conditional presentation after editing the discriminator', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    let committed: any;
    try {
      await act(async () =>
        root.render(
          <JsonForms
            schema={schema}
            data={data}
            renderers={renderers}
            uischema={
              layout('VerticalLayout', { conditionalFields: true }) as any
            }
            onChange={(event) => {
              committed = event.data;
            }}
          />,
        ),
      );
      const input = host.querySelector(
        'input[value="business"]',
      ) as HTMLInputElement;
      act(() => input.focus());
      await enterText(input, 'personal');
      await settle(350);
      await settle();
      expect(starred(host, 'Name')).toBe(false);
      expect(host.querySelector('input[value="VAT123"]')).toBeNull();
      expect(host.querySelector('input[value="Ace"]')).toBeTruthy();
      expect(committed).toEqual({ ...data, kind: 'personal' });
      expect(document.activeElement).toBe(input);
    } finally {
      act(() => root.unmount());
      host.remove();
    }
  });

  it.each([false, true])(
    'keeps object Control opt-out with a wrapping layout=%s',
    async (wrapped) => {
      const host = document.createElement('div');
      const root = createRoot(host);
      const render = async (local?: boolean) => {
        const control = {
          type: 'Control',
          scope: '#',
          options: {
            conditionalFields: local,
            detail: layout('Group'),
          },
        };
        await act(async () =>
          root.render(
            <JsonForms
              schema={schema}
              data={data}
              renderers={renderers}
              config={{ jsonformsExtended: { conditionalFields: true } }}
              uischema={
                {
                  ...(wrapped
                    ? { type: 'VerticalLayout', elements: [control] }
                    : control),
                } as any
              }
            />,
          ),
        );
      };
      try {
        await render();
        expect(starred(host, 'Name')).toBe(true);
        expect(host.querySelector('input[value="Ace"]')).toBeNull();
        await render(false);
        expect(starred(host, 'Name')).toBe(false);
      } finally {
        act(() => root.unmount());
      }
    },
  );

  it('preserves UI rules and validates the original schema', async () => {
    const host = document.createElement('div');
    const root = createRoot(host);
    let errors: any[] = [];
    try {
      await act(async () =>
        root.render(
          <JsonForms
            schema={{ ...schema, additionalProperties: false }}
            data={data}
            renderers={renderers}
            onChange={(event) => {
              errors = event.errors ?? [];
            }}
            uischema={
              {
                type: 'VerticalLayout',
                options: { conditionalFields: true },
                elements: [
                  {
                    ...fields[1],
                    rule: {
                      effect: 'HIDE',
                      condition: { scope: '#', schema: {} },
                    },
                  },
                  fields[3],
                ],
              } as any
            }
          />,
        ),
      );
      await settle();
      expect(label(host, 'Name')).toBeUndefined();
      expect(host.querySelector('input[value="VAT123"]')).toBeTruthy();
      expect(host.querySelector('input[value="Yes"]')).toBeNull();
      expect(
        errors.some(
          (error) =>
            error.keyword === 'additionalProperties' &&
            error.params.additionalProperty === 'vat',
        ),
      ).toBe(true);
    } finally {
      act(() => root.unmount());
    }
  });
  it.each(
    ['header', 'footer', 'cover'].flatMap((region) =>
      [false, true].map((collapsible) => ({ region, collapsible })),
    ),
  )(
    'keeps the Group body mounted when the last $region field disappears with collapsible=$collapsible',
    async ({ region, collapsible }) => {
      const ui: any = {
        type: 'Group',
        label: 'Customer',
        options: { conditionalFields: true, collapsible },
        elements: [{ ...fields[3], slot: region }, fields[1]],
      };
      const view = mountConditionalView(renderers, ui);
      try {
        await view.render('business');
        const input =
          view.host.querySelector<HTMLInputElement>('input[value="Ada"]')!;
        expect(input).toBeTruthy();
        act(() => {
          input.focus();
          input.dispatchEvent(
            new CompositionEvent('compositionstart', { bubbles: true }),
          );
        });
        await enterText(input, 'Draft Ada');
        act(() => input.setSelectionRange(1, 2));
        await view.render('personal');
        expect(view.host.querySelector('input[value="VAT123"]')).toBeNull();
        expect(view.host.contains(input)).toBe(true);
        expect(input.value).toBe('Draft Ada');
        expect(document.activeElement).toBe(input);
        expect([input.selectionStart, input.selectionEnd]).toEqual([1, 2]);
        await view.render('business');
        expect(view.host.contains(input)).toBe(true);
        expect(input.value).toBe('Draft Ada');
      } finally {
        view.dispose();
      }
    },
  );

  it.each(['layout', 'object'])(
    'renders conditional diagnostics once at the owning %s boundary',
    async (entry) => {
      const host = document.createElement('div');
      const root = createRoot(host);
      const inner: any = {
        type: 'Group',
        elements: [
          {
            type: 'Control',
            scope: '#',
            options: {
              detail: { type: 'VerticalLayout', elements: [fields[1]] },
            },
          },
        ],
      };
      const ui: any =
        entry === 'object'
          ? {
              type: 'Control',
              scope: '#',
              options: { conditionalFields: true, detail: inner },
            }
          : {
              type: 'VerticalLayout',
              options: { conditionalFields: true },
              elements: [inner],
            };
      try {
        await act(async () =>
          root.render(
            <JsonForms
              schema={{ ...schema, if: { type: 'invalid' } } as any}
              validationMode='NoValidation'
              data={data}
              uischema={ui}
              renderers={renderers}
            />,
          ),
        );
        expect(
          [...host.querySelectorAll('[role="alert"]')].filter(
            (node) =>
              node.textContent ===
              'A conditional field condition could not be evaluated.',
          ),
        ).toHaveLength(1);
      } finally {
        act(() => root.unmount());
      }
    },
  );
  it('keeps identical diagnostics for independent object paths', async () => {
    const host = document.createElement('div');
    const root = createRoot(host);
    const invalid: any = { ...schema, if: { type: 'invalid' } };
    const child = { type: 'VerticalLayout', elements: [fields[1]] };
    try {
      await act(async () =>
        root.render(
          <JsonForms
            schema={{
              type: 'object',
              properties: { left: invalid, right: invalid },
            }}
            data={{ left: data, right: data }}
            validationMode='NoValidation'
            uischema={
              {
                type: 'VerticalLayout',
                elements: ['left', 'right'].map((key) => ({
                  type: 'Control',
                  scope: `#/properties/${key}`,
                  options: { conditionalFields: true, detail: child },
                })),
              } as any
            }
            renderers={renderers}
          />,
        ),
      );
      expect(
        [...host.querySelectorAll('[role="alert"]')].filter(
          (node) =>
            node.textContent ===
            'A conditional field condition could not be evaluated.',
        ),
      ).toHaveLength(2);
    } finally {
      act(() => root.unmount());
    }
  });
}

export function conditionalSplitterTests(
  renderers: JsonFormsRendererRegistryEntry[],
  selector: string,
) {
  it.each(['VerticalLayout', 'HorizontalLayout'])(
    'keeps surviving %s splitter editors mounted when pane count changes',
    async (type) => {
      const ui: any = {
        type,
        options: {
          variant: 'splitter',
          height: '26rem',
          conditionalFields: true,
        },
        elements: [fields[3], fields[1]],
      };
      const { host, render, dispose } = mountConditionalView(renderers, ui);
      try {
        await render('business');
        const input = host.querySelector('input[value="Ada"]');
        expect(input).toBeTruthy();
        act(() => {
          (input as HTMLInputElement).focus();
          (input as HTMLInputElement).setSelectionRange(1, 2);
        });
        await render('personal');
        expect(host.querySelector('input[value="VAT123"]')).toBeNull();
        expect(host.querySelector('input[value="Ada"]')).toBe(input);
        expect(document.activeElement).toBe(input);
        expect((input as HTMLInputElement).selectionStart).toBe(1);
        expect(host.querySelector(selector)).toBeTruthy();
      } finally {
        dispose();
      }
    },
  );
  it.each(['VerticalLayout', 'HorizontalLayout'])(
    'keeps the native splitter while projecting conditional %s children',
    async (type) => {
      const host = document.createElement('div');
      document.body.append(host);
      const root = createRoot(host);
      const ui: any = {
        type,
        options: {
          variant: 'splitter',
          height: '26rem',
          conditionalFields: true,
        },
        elements: [layout('VerticalLayout'), fields[2]],
      };
      const render = async (kind: string) => {
        await act(async () =>
          root.render(
            <JsonForms
              schema={schema}
              validationMode={
                kind === 'personal' ? 'NoValidation' : 'ValidateAndShow'
              }
              data={{ ...data, kind }}
              uischema={ui}
              renderers={renderers}
            />,
          ),
        );
      };
      try {
        await render('business');
        expect(host.querySelector(selector)).toBeTruthy();
        expect(starred(host, 'Name')).toBe(true);
        expect(host.querySelector('input[value="VAT123"]')).toBeTruthy();
        await render('personal');
        expect(host.querySelector(selector)).toBeTruthy();
        expect(starred(host, 'Name')).toBe(false);
        expect(host.querySelector('input[value="VAT123"]')).toBeNull();
      } finally {
        act(() => root.unmount());
        host.remove();
      }
    },
  );
}
