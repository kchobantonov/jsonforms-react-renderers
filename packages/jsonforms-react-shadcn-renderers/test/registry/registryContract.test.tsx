import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JsonForms } from '@jsonforms/react';
import { shadcnRenderers, ShadcnOneOfEnumControl } from '../../src';
import { renderMarkup } from '../support/render';

it('renders controls inside categories', () => {
  const markup = renderMarkup(
    <JsonForms
      schema={{ type: 'object', properties: { name: { type: 'string' } } }}
      data={{ name: 'Ada' }}
      renderers={shadcnRenderers}
      uischema={
        {
          type: 'Categorization',
          elements: [
            {
              type: 'Category',
              label: 'Details',
              elements: [{ type: 'Control', scope: '#/properties/name' }],
            },
          ],
        } as any
      }
    />,
  );
  expect(markup).toContain('value="Ada"');
  expect(markup).not.toContain('No applicable renderer');
});

it('prefers a select for oneOf const choices', () => {
  const schema = {
    type: 'number',
    oneOf: [
      { const: 1, title: 'One' },
      { const: 2, title: 'Two' },
    ],
  } as any;
  const uischema = { type: 'Control', scope: '#' };
  const ranked = shadcnRenderers
    .map((entry) => ({
      ...entry,
      rank: entry.tester(uischema, schema, { rootSchema: schema, config: {} }),
    }))
    .sort((a, b) => b.rank - a.rank);
  expect(ranked[0].renderer).toBe(ShadcnOneOfEnumControl);
});

it('keeps the slider mounted for single values and disabled precision-limited grids', () => {
  const uischema = { type: 'Control', scope: '#', options: { slider: true } };
  const renderSlider = (schema: object, data: number) =>
    renderMarkup(
      <JsonForms
        schema={{ type: 'number', ...schema }}
        data={data}
        uischema={uischema}
        renderers={shadcnRenderers}
      />,
    );

  const single = renderSlider(
    { minimum: 1, maximum: 2, multipleOf: 2, default: 2 },
    1,
  );
  expect(single).toContain('role="slider"');
  expect(single).toContain('aria-valuenow="2"');
  const fallback = renderSlider(
    { minimum: 0, maximum: 600000000000, multipleOf: 0.0003, default: 0 },
    567355943585.8864,
  );
  expect(fallback).toContain(
    'This range cannot be represented accurately by the slider',
  );
  expect(fallback).toContain('role="slider"');
});

it.each([
  { minimum: 1, maximum: 2, multipleOf: 2, current: 1 },
  { minimum: 2, maximum: 10, multipleOf: 2, current: undefined },
  { minimum: 2, maximum: 10, multipleOf: 2, current: 1 },
])(
  'commits the displayed value when Home leaves the mounted thumb in place (%o)',
  async ({ minimum, maximum, multipleOf, current }) => {
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    const onChange = vi.fn();
    try {
      await act(async () =>
        root.render(
          <JsonForms
            schema={{
              type: 'number',
              minimum,
              maximum,
              multipleOf,
              default: 2,
            }}
            uischema={{
              type: 'Control',
              scope: '#',
              options: { slider: true },
            }}
            data={current}
            onChange={onChange}
            renderers={shadcnRenderers}
          />,
        ),
      );
      await vi.waitFor(() =>
        expect(onChange).toHaveBeenLastCalledWith(
          expect.objectContaining({ data: current }),
        ),
      );
      const thumb = container.querySelector('[role="slider"]')!;
      for (const type of ['keydown', 'keyup']) {
        await act(async () => {
          thumb.dispatchEvent(
            new KeyboardEvent(type, {
              key: 'Home',
              bubbles: true,
              cancelable: true,
            }),
          );
        });
      }
      await vi.waitFor(() =>
        expect(onChange).toHaveBeenLastCalledWith(
          expect.objectContaining({ data: 2 }),
        ),
      );
    } finally {
      act(() => root.unmount());
      container.remove();
    }
  },
);
