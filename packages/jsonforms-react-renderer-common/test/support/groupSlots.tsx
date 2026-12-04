import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JsonForms } from '@jsonforms/react';
import {
  createTranslator,
  RuleEffect,
  type JsonFormsRendererRegistryEntry,
  type UISchemaElement,
} from '@jsonforms/core';
import { it, expect } from 'vite-plus/test';

function expectIndicators(frame: Element, hasData: boolean, hasError: boolean) {
  expect(Boolean(frame.querySelector('[data-group-indicator]'))).toBe(hasData);
  expect(
    Boolean(frame.querySelector('[data-container-validation-indicator]')),
  ).toBe(hasError);
}

export function groupSlotContracts(
  renderers: JsonFormsRendererRegistryEntry[],
) {
  it.each(['header', 'footer', 'cover', 'body', 'unknown', undefined])(
    'aggregates a bound field in slot %s independently of placement',
    async (slot) => {
      const host = document.createElement('div');
      document.body.append(host);
      const root = createRoot(host);
      const ui = {
        type: 'Group',
        label: 'All fields',
        options: {
          collapsible: true,
          collapsed: true,
          showDataIndicator: true,
          showValidationIndicator: true,
          showValidationIndicatorCount: true,
        },
        elements: [
          {
            type: 'Control',
            scope: '#/properties/value',
            ...(slot ? { slot } : {}),
          },
        ],
      } as UISchemaElement;
      const update = (value?: string) =>
        act(async () =>
          root.render(
            <JsonForms
              schema={{
                type: 'object',
                properties: { value: { type: 'string', minLength: 2 } },
              }}
              data={value === undefined ? {} : { value }}
              uischema={ui}
              renderers={renderers}
            />,
          ),
        );
      try {
        await update();
        const frame = host.querySelector('[role="group"]')!;
        const assertIndicators = (hasData: boolean, hasError: boolean) => {
          expectIndicators(frame, hasData, hasError);
          if (hasError)
            expect(
              frame
                .querySelector('[data-container-validation-indicator]')
                ?.getAttribute('data-error-count'),
            ).toBe('1');
        };
        assertIndicators(false, false);
        await update('x');
        assertIndicators(true, true);
        await update('valid');
        assertIndicators(true, false);
        await update('');
        assertIndicators(false, true);
        await update();
        assertIndicators(false, false);
      } finally {
        await act(async () => root.unmount());
        host.remove();
      }
    },
  );
  it('updates the first visible nested heading Label after a locale change', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    const ui = {
      type: 'Group',
      label: 'Fallback',
      elements: [
        {
          type: 'VerticalLayout',
          slot: 'header',
          elements: [
            {
              type: 'Label',
              text: 'Hidden',
              rule: {
                effect: RuleEffect.HIDE,
                condition: { scope: '#', schema: {} },
              },
            },
            { type: 'Label', text: 'Heading', i18n: 'heading' },
          ],
        },
        { type: 'Control', scope: '#/properties/notes' },
      ],
    } as UISchemaElement;
    const update = (locale: string) =>
      act(async () =>
        root.render(
          <JsonForms
            schema={{
              type: 'object',
              properties: { notes: { type: 'string' } },
            }}
            data={{ notes: 'Kept' }}
            uischema={ui}
            renderers={renderers}
            i18n={{
              locale,
              translate: createTranslator((key, fallback) =>
                key === 'heading.text'
                  ? locale === 'bg'
                    ? 'Заглавие'
                    : 'Heading'
                  : fallback,
              ),
            }}
          />,
        ),
      );
    try {
      await update('en');
      const frame = host.querySelector('[role="group"]')!;
      const input = host.querySelector('input');
      expect(frame.getAttribute('aria-label')).toBe('Heading');
      await update('bg');
      expect(frame.getAttribute('aria-label')).toBe('Заглавие');
      expect(host.querySelector('input')).toBe(input);
    } finally {
      await act(async () => root.unmount());
      host.remove();
    }
  });
  it('keeps first-slot ownership, all-region indicators and editor identity through header visibility changes', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    const uischema = {
      type: 'Group',
      label: 'Fallback',
      options: {
        collapsible: true,
        showDataIndicator: true,
        showValidationIndicator: true,
      },
      elements: [
        {
          type: 'VerticalLayout',
          slot: 'header',
          rule: {
            effect: RuleEffect.SHOW,
            condition: {
              scope: '#/properties/showHeader',
              schema: { const: true },
            },
          },
          elements: [
            { type: 'Label', text: 'Heading' },
            { type: 'Label', text: 'Supporting text' },
          ],
        },
        {
          type: 'Control',
          scope: '#/properties/duplicate',
          slot: 'header',
          label: 'Duplicate',
        },
        { type: 'Control', scope: '#/properties/notes', label: 'Notes' },
        {
          type: 'Control',
          scope: '#/properties/footer',
          slot: 'footer',
          label: 'Footer',
          rule: {
            effect: RuleEffect.SHOW,
            condition: {
              scope: '#/properties/showHeader',
              schema: { const: true },
            },
          },
        },
        {
          type: 'Control',
          scope: '#/properties/cover',
          slot: 'cover',
          label: 'Cover',
          rule: {
            effect: RuleEffect.SHOW,
            condition: {
              scope: '#/properties/showHeader',
              schema: { const: true },
            },
          },
        },
        {
          type: 'Control',
          scope: '#/properties/unknown',
          slot: 'unknown',
          label: 'Unknown',
        },
      ],
    } as UISchemaElement;
    const schema = {
      type: 'object',
      required: ['footer', 'cover'],
      properties: {
        showHeader: { type: 'boolean' },
        duplicate: { type: 'string' },
        notes: { type: 'string' },
        footer: { type: 'string', minLength: 2 },
        cover: { type: 'string', minLength: 2 },
        unknown: { type: 'string', minLength: 2 },
      },
    };
    const entries = [
      ...renderers,
      {
        tester: (ui: UISchemaElement) => (ui.type === 'Label' ? 100 : -1),
        renderer: ({ uischema }: any) => <span>{uischema.text}</span>,
      },
    ];
    const update = (showHeader: boolean, unknown?: string) =>
      act(async () =>
        root.render(
          <JsonForms
            schema={schema}
            data={{
              footer: 'x',
              cover: 'x',
              showHeader,
              notes: '',
              duplicate: '',
              unknown,
            }}
            uischema={uischema}
            renderers={entries}
          />,
        ),
      );
    try {
      await update(true);
      const frame = host.querySelector('[role="group"]')!;
      expect(frame.getAttribute('aria-label')).toBe('Heading');
      expectIndicators(frame, true, true);
      expect(frame.querySelector('[data-group-header] input')).toBeNull();
      const notes = host.querySelector<HTMLInputElement>('input[id*="notes"]')!;
      expect(notes).toBeTruthy();
      notes.focus();
      notes.setSelectionRange(0, 0);
      await update(false);
      expect(frame.getAttribute('aria-label')).toBe('Fallback');
      expectIndicators(frame, true, true);
      expect(frame.querySelector('[data-group-cover]')).toBeNull();
      expect(frame.querySelector('[data-group-footer]')).toBeNull();
      expect(host.querySelector('input[id*="notes"]')).toBe(notes);
      expect(document.activeElement).toBe(notes);
      expect(host.querySelector('[data-group-header] input')).toBeNull();
      expect(host.querySelectorAll('input[id*="duplicate"]')).toHaveLength(1);
      await update(true, 'x');
      expect(frame.getAttribute('aria-label')).toBe('Heading');
      expectIndicators(frame, true, true);
    } finally {
      await act(async () => root.unmount());
      host.remove();
    }
  });
}
