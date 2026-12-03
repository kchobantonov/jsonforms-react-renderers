import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JsonForms } from '@jsonforms/react';
import {
  createTranslator,
  type JsonFormsRendererRegistryEntry,
} from '@jsonforms/core';
import { expect, it, vi } from 'vite-plus/test';
import vectors from '@chobantonov/jsonforms-extended-spec/conformance/behavior.json';

const names = (host: HTMLElement) =>
  [...host.querySelectorAll('[data-text-param]')].map((span) =>
    span.getAttribute('data-text-param'),
  );
const settle = async (check: () => void) => {
  await vi.waitFor(async () => {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    check();
  });
};
const hostConfig = (enabled?: boolean) => ({
  jsonformsExtended: { markup: { textParamSpans: enabled } },
});

/** Execute the published Label contract through each native renderer registry. */
export function textParamSpanTests(
  renderers: JsonFormsRendererRegistryEntry[],
) {
  it('applies every published local/host precedence case and live removal of overrides', async () => {
    const vector = vectors.find(
      (vector) => vector.id === 'styling-label-override-precedence',
    ) as any;
    const host = document.createElement('div');
    const root = createRoot(host);
    const render = async (options: any, config: any) => {
      await act(async () =>
        root.render(
          <JsonForms
            schema={{ type: 'object' }}
            data={{}}
            renderers={renderers}
            config={config}
            uischema={
              {
                type: 'Label',
                text: 'Membership: {plan}',
                options: {
                  interpolate: true,
                  textParams: { plan: 'Studio' },
                  ...options,
                },
              } as any
            }
          />,
        ),
      );
      await settle(() => expect(host.textContent).toBe('Membership: Studio'));
    };
    try {
      for (const test of vector.input.cases) {
        await render(test.options, test.config);
        expect(names(host)).toEqual(
          test.expectedEffectiveValue ? ['plan'] : [],
        );
      }
      await render({ textParamSpans: false }, hostConfig(true));
      expect(names(host)).toEqual([]);
      await render({}, hostConfig(true));
      expect(names(host)).toEqual(['plan']);
      await render({}, hostConfig(false));
      expect(names(host)).toEqual([]);
      await render({ textParamSpans: true }, hostConfig(false));
      expect(names(host)).toEqual(['plan']);
      await render({}, hostConfig(false));
      expect(names(host)).toEqual([]);
    } finally {
      act(() => root.unmount());
    }
  });

  it('keeps declared names through translation, repeated substitutions and live data updates', async () => {
    const host = document.createElement('div');
    const root = createRoot(host);
    let stored: unknown;
    const render = async (locale: string, person: string, markdown = false) => {
      const message =
        locale === 'en'
          ? '{member} selected {plan}; {member} confirmed.'
          : '{plan}: {member}.';
      const expected =
        locale === 'en'
          ? `${person} selected Studio; ${person} confirmed.`
          : `Studio: ${person}.`;
      await act(async () =>
        root.render(
          <JsonForms
            schema={{
              type: 'object',
              properties: { person: { type: 'string' } },
            }}
            data={{ person }}
            renderers={renderers}
            config={{
              jsonformsExtended: {
                markup: { textParamSpans: true },
                dynamicValues: { enabled: true },
              },
            }}
            i18n={{
              locale,
              translate: createTranslator((key, fallback) =>
                key === 'summary.text' ? message : fallback,
              ),
            }}
            onChange={(event) => {
              stored = event.data;
            }}
            uischema={
              {
                type: 'Label',
                text: 'Fallback',
                i18n: 'summary',
                options: {
                  interpolate: true,
                  markup: markdown ? 'markdown' : 'plain',
                  textParams: { member: '{data.person}', plan: 'Studio' },
                },
              } as any
            }
          />,
        ),
      );
      await settle(() => expect(host.textContent).toBe(expected));
      if (markdown)
        await settle(() => expect(host.querySelector('p')).toBeTruthy());
    };
    try {
      await render('en', 'Morgan');
      expect(names(host)).toEqual(['member', 'plan', 'member']);
      await render('bg', 'Morgan');
      expect(names(host)).toEqual(['plan', 'member']);
      await render('bg', 'Dana', true);
      expect(names(host)).toEqual(['plan', 'member']);
      for (const span of host.querySelectorAll('[data-text-param]'))
        expect(span.getAttributeNames()).toEqual(['data-text-param']);
      await settle(() => expect(stored).toEqual({ person: 'Dana' }));
    } finally {
      act(() => root.unmount());
    }
  });

  it('marks zero and false but leaves computed, empty, absent and reserved substitutions unmarked', async () => {
    const host = document.createElement('div');
    const root = createRoot(host);
    try {
      await act(async () =>
        root.render(
          <JsonForms
            schema={{ type: 'object' }}
            data={{}}
            renderers={renderers}
            uischema={
              {
                type: 'Label',
                text: '{count}|{active}|{empty}|{missing}|{count + 1.0}|{locale}|{{count}}',
                options: {
                  interpolate: true,
                  textParamSpans: true,
                  textParams: {
                    count: 0,
                    active: false,
                    empty: '',
                    missing: null,
                    locale: 'en',
                  },
                },
              } as any
            }
          />,
        ),
      );
      await settle(() =>
        expect(host.textContent).toBe('0|false|||1|en|{count}'),
      );
      expect(names(host)).toEqual(['count', 'active']);
      expect(
        [...host.querySelectorAll('[data-text-param]')].map(
          (span) => span.textContent,
        ),
      ).toEqual(['0', 'false']);
    } finally {
      act(() => root.unmount());
    }
  });

  it('does not enable interpolation or namespace access, or inherit the option from a layout', async () => {
    const host = document.createElement('div');
    const root = createRoot(host);
    const render = async (ui: any) => {
      await act(async () =>
        root.render(
          <JsonForms
            schema={{ type: 'object' }}
            data={{ person: 'Morgan' }}
            uischema={ui}
            renderers={renderers}
          />,
        ),
      );
    };
    try {
      await render({
        type: 'Label',
        text: '{member}',
        options: { textParamSpans: true, textParams: { member: 'Morgan' } },
      });
      expect(host.textContent).toBe('{member}');
      expect(names(host)).toEqual([]);
      await render({
        type: 'Label',
        text: '{member}',
        options: {
          interpolate: true,
          textParamSpans: true,
          textParams: { member: '{data.person}' },
        },
      });
      await settle(() =>
        expect(
          host.querySelector('[data-markup-diagnostic="interpolationFailed"]'),
        ).toBeTruthy(),
      );
      expect(names(host)).toEqual([]);
      await render({
        type: 'VerticalLayout',
        options: { textParamSpans: true },
        elements: [
          {
            type: 'Label',
            text: '{member}',
            options: { interpolate: true, textParams: { member: 'Morgan' } },
          },
        ],
      });
      await settle(() => expect(host.textContent).toBe('Morgan'));
      expect(names(host)).toEqual([]);
    } finally {
      act(() => root.unmount());
    }
  });
}
