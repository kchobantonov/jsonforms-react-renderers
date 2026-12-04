import { DynamicJsonForms } from '@chobantonov/jsonforms-react-renderer-common/dynamic/DynamicUiProvider';
import { loadDynamicUiExpressions } from '@chobantonov/jsonforms-react-renderer-common/dynamic/dynamicRuntime';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JsonForms } from '@jsonforms/react';
import type { JsonFormsRendererRegistryEntry } from '@jsonforms/core';
import { expect, it, vi } from 'vite-plus/test';

const schema: any = JSON.parse(
  '{"type":"object","properties":{"kind":{"type":"string"},"notes":{"type":"string"}},"if":{"properties":{"kind":{"const":"business"}},"required":["kind"]},"then":{"properties":{"vatNumber":{"type":"string"}},"required":["vatNumber","notes"]}}',
);
const children = (named: boolean) => [
  {
    type: 'Control',
    scope: '#/properties/vatNumber',
    label: 'VAT',
    ...(named ? { name: 'vatNumber' } : {}),
  },
  {
    type: 'Control',
    scope: '#/properties/notes',
    label: 'Notes',
    ...(named ? { name: 'notes' } : {}),
  },
];
const values = (kind: string) => ({
  kind,
  notes: 'Kept',
  vatNumber: 'Retained VAT',
});
const template = (lang: string, named: boolean) => {
  const [vat, notes] = named ? ['vatNumber', 'notes'] : ['0', '1'];
  if (lang === 'tsx')
    return ({ Slot }: any) => (
      <section data-template>
        <div data-vat>
          <Slot name={vat} />
        </div>
        <div data-notes>
          <Slot name={notes} />
        </div>
      </section>
    );
  if (lang === 'ractive')
    return `<section data-template><div data-vat>{{>${vat}}}</div><div data-notes>{{>${notes}}}</div></section>`;
  if (lang === 'component')
    return '<section data-template><div data-vat><elements.vatNumber /></div><div data-notes><elements.notes /></div></section>';
  return `<section data-template><div data-vat>{elements["${vat}"]}</div><div data-notes>{elements["${notes}"]}</div></section>`;
};
const warning = (calls: unknown[][]) =>
  calls.some((call) => String(call[0]).includes('template.unknownSlot'));
const starred = (host: Element) => {
  const label = host.querySelector('label');
  expect(label).not.toBeNull();
  return (
    label!.textContent!.includes('*') ||
    label!.classList.contains('ant-form-item-required')
  );
};
function mount(
  renderers: JsonFormsRendererRegistryEntry[],
  ui: any,
  uischemas: any[] = [],
  config: any = {},
  dynamic = false,
) {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const log = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const Form = dynamic ? DynamicJsonForms : JsonForms;
  return {
    log,
    host,
    render: async (kind: string, waitForNotes = true) => {
      await act(async () =>
        root.render(
          <Form
            schema={schema}
            uischema={ui}
            data={values(kind)}
            renderers={renderers}
            uischemas={uischemas}
            validationMode='NoValidation'
            config={{
              jsonformsExtended: { security: { allowScriptEvaluation: true } },
              ...config,
            }}
          />,
        ),
      );
      if (waitForNotes)
        await vi.waitFor(
          () => expect(host.querySelector('[data-notes] input')).not.toBeNull(),
          { timeout: 3000 },
        );
    },
    close: () => {
      act(() => root.unmount());
      host.remove();
      log.mockRestore();
    },
  };
}
export function conditionalTemplateTests(
  renderers: JsonFormsRendererRegistryEntry[],
) {
  it('keeps Template lookup names independent of Group slots without searching expansions for a heading', async () => {
    const ui = {
      type: 'Group',
      label: 'Partner',
      options: { conditionalFields: true },
      elements: [
        { type: 'Template', name: 'partner-summary', slot: 'header' },
        { type: 'Template', name: 'header' },
        { type: 'Control', scope: '#/properties/notes' },
      ],
    };
    const registry = [
      {
        tester: () => -1,
        uischema: {
          type: 'VerticalLayout',
          name: 'partner-summary',
          elements: [{ type: 'Label', text: 'Expanded header' }],
        },
      },
      {
        tester: () => -1,
        uischema: {
          type: 'VerticalLayout',
          name: 'header',
          elements: [{ type: 'Label', text: 'Named body' }],
        },
      },
    ];
    const view = mount(renderers, ui, registry);
    try {
      await view.render('personal', false);
      await vi.waitFor(() =>
        expect(view.host.textContent).toContain('Expanded header'),
      );
      expect(
        view.host.querySelector('[role="group"]')?.getAttribute('aria-label'),
      ).toBe('Partner');
      expect(
        view.host.querySelector('[data-group-header]')?.textContent,
      ).toContain('Expanded header');
      expect(
        view.host.querySelector('[data-group-header]')?.textContent,
      ).not.toContain('Named body');
      expect(view.host.textContent).toContain('Named body');
      expect(view.host.querySelectorAll('input')).toHaveLength(1);
    } finally {
      view.close();
    }
  });
  const cases = ['jsx', 'tsx', 'ractive', 'component'].flatMap((lang) =>
    (lang === 'component' ? [true] : [false, true]).flatMap((named) =>
      [false, true].map((detail) => ({ lang, named, detail })),
    ),
  );
  for (const { lang, named, detail } of cases) {
    it(`keeps ${lang} ${named ? 'named' : 'positional'} slots stable at ${detail ? 'object detail' : 'root'} conditional entry`, async () => {
      const layout = {
        type: 'TemplateLayout',
        lang: lang === 'component' ? 'jsx' : lang,
        template: template(lang, named),
        elements: children(named),
        options: { conditionalFields: !detail },
      };
      const ui = detail
        ? {
            type: 'Control',
            scope: '#',
            options: { conditionalFields: true, detail: layout },
          }
        : layout;
      const view = mount(renderers, ui);
      const { log } = view;
      try {
        await view.render('personal');
        expect(view.host.querySelector('[data-vat] input')).toBeNull();
        const note = view.host.querySelector(
          '[data-notes] input',
        ) as HTMLInputElement;
        expect(note.value).toBe('Kept');
        expect(starred(view.host.querySelector('[data-notes]')!)).toBe(false);
        note.focus();
        await view.render('business');
        await vi.waitFor(() =>
          expect(
            view.host.querySelector<HTMLInputElement>('[data-vat] input')
              ?.value,
          ).toBe('Retained VAT'),
        );
        expect(starred(view.host.querySelector('[data-notes]')!)).toBe(true);
        expect(view.host.querySelector('[data-notes] input')).toBe(note);
        expect(document.activeElement).toBe(note);
        await view.render('personal');
        await vi.waitFor(() =>
          expect(view.host.querySelector('[data-vat] input')).toBeNull(),
        );
        expect(view.host.querySelector('[data-notes] input')).toBe(note);
        expect(starred(view.host.querySelector('[data-notes]')!)).toBe(false);
        expect(warning(log.mock.calls)).toBe(false);
        expect(view.host.querySelector('[role="alert"]')).toBeNull();
      } finally {
        view.close();
      }
    });
  }
  it('retains authored names through dynamic overlays and conditional omission', async () => {
    await loadDynamicUiExpressions();
    const fields = children(true);
    const ui = {
      type: 'TemplateLayout',
      lang: 'jsx',
      template: template('component', true),
      options: { conditionalFields: true },
      elements: [
        {
          ...fields[0],
          $dynamic: {
            label: { literal: 'Dynamic VAT' },
            name: { literal: 'renamed' },
          },
        },
        fields[1],
      ],
    };
    const view = mount(
      renderers,
      ui,
      [],
      {
        jsonformsExtended: {
          security: { allowScriptEvaluation: true },
          dynamic: { enabled: true },
        },
      },
      true,
    );
    try {
      await view.render('personal');
      expect(view.host.querySelector('[data-vat] input')).toBeNull();
      await view.render('business');
      await vi.waitFor(() =>
        expect(
          view.host.querySelector('[data-vat] label')?.textContent,
        ).toContain('Dynamic VAT'),
      );
      expect(warning(view.log.mock.calls)).toBe(false);
    } finally {
      view.close();
    }
  });
  it('reserves explicit numeric names without aliasing array positions', async () => {
    const ui = {
      type: 'TemplateLayout',
      lang: 'jsx',
      template: template('jsx', false),
      options: { conditionalFields: true },
      elements: children(false).map((el, index) => ({
        ...el,
        name: String(index),
      })),
    };
    const view = mount(renderers, ui);
    try {
      await view.render('personal');
      expect(view.host.querySelector('[data-vat] input')).toBeNull();
      expect(view.host.querySelectorAll('[data-notes] input')).toHaveLength(1);
    } finally {
      view.close();
    }
  });
  it('keeps unknown TSX slot diagnostics and fallback separate from inactive slots', async () => {
    const ui = {
      type: 'TemplateLayout',
      lang: 'tsx',
      options: { conditionalFields: true },
      elements: children(true),
      template: ({ Slot }: any) => (
        <section>
          <div data-vat>
            <Slot name='vatNumber'>
              <b data-inactive-fallback>Wrong fallback</b>
            </Slot>
          </div>
          <div data-notes>
            <Slot name='notes' />
          </div>
          <Slot name='typo'>
            <b data-unknown-fallback>Author fallback</b>
          </Slot>
        </section>
      ),
    };
    const view = mount(renderers, ui);
    const { log } = view;
    try {
      await view.render('personal');
      expect(view.host.querySelector('[data-inactive-fallback]')).toBeNull();
      expect(view.host.querySelector('[data-unknown-fallback]')).not.toBeNull();
      expect(
        log.mock.calls
          .filter((call) => String(call[0]).includes('template.unknownSlot'))
          .every((call) => String(call[0]).includes('typo')),
      ).toBe(true);
      expect(warning(log.mock.calls)).toBe(true);
    } finally {
      view.close();
    }
  });
  it('keeps unknown JSX component references as authoring failures', async () => {
    const view = mount(renderers, {
      type: 'TemplateLayout',
      lang: 'jsx',
      options: { conditionalFields: true },
      elements: children(true),
      template: '<section><elements.typo /></section>',
    });
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await view.render('personal', false);
      await vi.waitFor(() =>
        expect(view.host.querySelector('[role="alert"]')).not.toBeNull(),
      );
      expect(view.host.textContent).toContain('invalid');
    } finally {
      view.close();
      errors.mockRestore();
    }
  });
  it('projects named templates and suppresses inactive overrides without using fallback', async () => {
    const ui = {
      type: 'Template',
      name: 'card',
      options: { conditionalFields: true },
      elements: children(true),
    };
    const registry = [
      {
        tester: () => -1,
        uischema: {
          type: 'VerticalLayout',
          elements: [
            {
              type: 'Slot',
              name: 'vatNumber',
              elements: [{ type: 'Label', text: 'Wrong fallback' }],
            },
            { type: 'Slot', name: 'notes' },
          ],
        },
      },
    ];
    registry[0].uischema = { ...registry[0].uischema, name: 'card' } as any;
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    try {
      await act(async () =>
        root.render(
          <JsonForms
            schema={schema}
            uischema={ui as any}
            data={values('personal')}
            renderers={renderers}
            uischemas={registry as any}
            validationMode='NoValidation'
          />,
        ),
      );
      await vi.waitFor(() =>
        expect(host.querySelectorAll('input')).toHaveLength(1),
      );
      expect(host.querySelector<HTMLInputElement>('input')?.value).toBe('Kept');
      expect(host.textContent).not.toContain('Wrong fallback');
    } finally {
      act(() => root.unmount());
      host.remove();
    }
  });
  it('projects a Slot outlet used directly at the root', async () => {
    const view = mount(renderers, {
      type: 'Slot',
      options: { conditionalFields: true },
      elements: [children(true)[0]],
    });
    try {
      await view.render('business', false);
      await vi.waitFor(() =>
        expect(view.host.querySelector<HTMLInputElement>('input')?.value).toBe(
          'Retained VAT',
        ),
      );
      await view.render('personal', false);
      expect(view.host.querySelector('input')).toBeNull();
      await view.render('business', false);
      await vi.waitFor(() =>
        expect(view.host.querySelector<HTMLInputElement>('input')?.value).toBe(
          'Retained VAT',
        ),
      );
    } finally {
      view.close();
    }
  });
  it.each([false, true])(
    'honors a disabled template owner (ancestor: %s)',
    async (ancestor) => {
      const layout = {
        type: 'TemplateLayout',
        lang: 'tsx',
        options: { conditionalFields: ancestor },
        template: template('tsx', true),
        elements: children(true),
      };
      const ui = ancestor
        ? {
            type: 'VerticalLayout',
            options: { conditionalFields: false },
            elements: [layout],
          }
        : layout;
      const view = mount(renderers, ui, [], {
        jsonformsExtended: { conditionalFields: true },
      });
      try {
        await view.render('personal');
        expect(view.host.querySelector('[data-vat] input')).not.toBeNull();
        expect(starred(view.host.querySelector('[data-notes]')!)).toBe(false);
      } finally {
        view.close();
      }
    },
  );
}
