import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JsonForms, withJsonFormsLayoutProps } from '@jsonforms/react';
import { expect, it, vi } from 'vite-plus/test';
import Ractive from 'ractive';
import { TemplateLayoutRenderer } from '../../src/renderers/TemplateLayoutRenderer';
import { RactiveTemplateLayoutRenderer } from '../../src/renderers/RactiveTemplateLayoutRenderer';
import {
  TsxTemplateLayoutRendererComponent,
  type TemplateRenderProps,
} from '../../src/renderers/TsxTemplateLayoutRenderer';

const names = [
  '__proto__',
  'constructor',
  'toString',
  'hasOwnProperty',
  'ordinary',
  'slot"{{data.selected}}%',
  'a[[data.selected]]b',
  'a[[[data.selected]]]b',
  'p[0]',
];
const Probe = ({ uischema }: any) => (
  <input data-child={uischema.name} defaultValue={uischema.name} />
);
const schema = {
  type: 'object' as const,
  properties: { selected: { type: 'string' as const } },
};
const config = {
  jsonformsExtended: { security: { allowScriptEvaluation: true } },
};

function draw(lang: string, template: any, childNames = names) {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const Renderer =
    lang === 'tsx'
      ? TsxTemplateLayoutRendererComponent
      : lang === 'jsx'
        ? TemplateLayoutRenderer
        : RactiveTemplateLayoutRenderer;
  const renderers = [
    {
      tester: (ui: any) => (ui.type === 'TemplateLayout' ? 10 : -1),
      renderer: withJsonFormsLayoutProps(Renderer as any),
    },
    { tester: (ui: any) => (ui.type === 'Probe' ? 10 : -1), renderer: Probe },
  ];
  const uischema: any = {
    type: 'TemplateLayout',
    lang,
    template,
    elements: childNames.map((name) => ({ type: 'Probe', name })),
  };
  const update = async (selected: string) => {
    await act(async () =>
      root.render(
        <JsonForms
          schema={schema}
          uischema={uischema}
          data={{ selected }}
          renderers={renderers}
          config={config}
        />,
      ),
    );
  };
  const settle = async (expected: string[]) => {
    await vi.waitFor(async () => {
      await act(async () => {});
      expect(
        Array.from(host.querySelectorAll('input'), (input) =>
          input.getAttribute('data-child'),
        ),
      ).toEqual(expected);
    });
  };
  return {
    host,
    update,
    settle,
    destroy: async () => {
      await act(async () => root.unmount());
      host.remove();
    },
  };
}

for (const lang of ['tsx', 'jsx', 'ractive']) {
  it(`${lang}: keeps literal child names and retained inputs across data updates`, async () => {
    const template =
      lang === 'tsx'
        ? ({ elements, Slot }: TemplateRenderProps) => (
            <>
              {Object.keys(elements).map((name) => (
                <Slot key={name} name={name} />
              ))}
            </>
          )
        : lang === 'jsx'
          ? '<>{elements}</>'
          : '{{#each elements}}{{> (name)}}{{/each}}';
    const view = draw(lang, template);
    try {
      await view.update('__proto__');
      await view.settle(names);
      const inputs = Array.from(view.host.querySelectorAll('input'));
      inputs[0].focus();
      inputs[0].value = 'local draft';
      await view.update('ordinary');
      await view.settle(names);
      Array.from(view.host.querySelectorAll('input')).forEach((input, index) =>
        expect(input).toBe(inputs[index]),
      );
      expect(document.activeElement).toBe(inputs[0]);
      expect(inputs[0].value).toBe('local draft');
    } finally {
      await view.destroy();
    }
  });
}

for (const lang of ['jsx', 'ractive']) {
  it(`${lang}: resolves dynamic prototype-like names`, async () => {
    const view = draw(
      lang,
      lang === 'jsx'
        ? '<>{elements[data.selected]}</>'
        : '{{> (data.selected)}}',
    );
    try {
      for (const name of names) {
        await view.update(name);
        await view.settle([name]);
      }
    } finally {
      await view.destroy();
    }
  });
}

it('ractive: resolves a static __proto__ partial', async () => {
  const originalRegistry = Ractive.partials;
  const originalPrototype = Object.getPrototypeOf(originalRegistry);
  const view = draw('ractive', '{{> __proto__}}');
  try {
    await view.update('ordinary');
    await view.settle(['__proto__']);
    expect(Ractive.partials).toBe(originalRegistry);
    expect(Object.getPrototypeOf(Ractive.partials)).toBe(originalPrototype);
    expect(
      Object.prototype.hasOwnProperty.call(Ractive.partials, '__proto__'),
    ).toBe(false);
  } finally {
    await view.destroy();
  }
});

it('ractive: never interpolates form data from a child name into the DOM', async () => {
  const view = draw('ractive', '{{#each elements}}{{> (name)}}{{/each}}');
  try {
    await view.update('sensitive-form-value');
    await view.settle(names);
    expect(
      Array.from(view.host.querySelectorAll('[data-jsonforms-slot]'), (el) =>
        el.getAttribute('data-jsonforms-slot'),
      ),
    ).toEqual(names);
    expect(view.host.innerHTML).not.toContain('sensitive-form-value');
  } finally {
    await view.destroy();
  }
});

it('tsx: uses fallback and diagnostics for missing prototype-like slots', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const view = draw(
    'tsx',
    ({ Slot }: TemplateRenderProps) => (
      <>
        {names.map((name) => (
          <Slot key={name} name={name}>
            <b data-fallback={name}>{name}</b>
          </Slot>
        ))}
      </>
    ),
    [],
  );
  try {
    await view.update('ordinary');
    expect(
      Array.from(view.host.querySelectorAll('[data-fallback]'), (el) =>
        el.getAttribute('data-fallback'),
      ),
    ).toEqual(names);
    expect(
      warn.mock.calls.filter(([message]) =>
        String(message).includes('template.unknownSlot'),
      ).length,
    ).toBeGreaterThanOrEqual(names.length);
  } finally {
    await view.destroy();
    warn.mockRestore();
  }
});

it('jsx: absent child names retain ordinary array lookup', async () => {
  const view = draw(
    'jsx',
    '<p data-lookup>{String(elements.constructor === Array)}:{String(elements.toString === Array.prototype.toString)}</p>',
    [],
  );
  try {
    await view.update('ordinary');
    await vi.waitFor(async () => {
      await act(async () => {});
      expect(view.host.querySelector('[data-lookup]')?.textContent).toBe(
        'true:true',
      );
    });
  } finally {
    await view.destroy();
  }
});
