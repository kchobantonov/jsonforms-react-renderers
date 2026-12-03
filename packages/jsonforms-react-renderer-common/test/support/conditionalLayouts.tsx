/* eslint-disable unicorn/no-thenable -- JSON Schema uses the then keyword. */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JsonForms } from '@jsonforms/react';
import type { JsonFormsRendererRegistryEntry } from '@jsonforms/core';
import { expect, it } from 'vite-plus/test';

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

/** The same acceptance operations execute through each native renderer registry. */
export function conditionalLayoutTests(
  renderers: JsonFormsRendererRegistryEntry[],
  revealItems?: (host: HTMLElement) => void,
) {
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
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
      });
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
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
      });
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
      Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        'value',
      )!.set!.call(input, 'personal');
      await act(async () => {
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 350));
      });
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
      });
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
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
      });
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
}

export function conditionalSplitterTests(
  renderers: JsonFormsRendererRegistryEntry[],
  selector: string,
) {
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
