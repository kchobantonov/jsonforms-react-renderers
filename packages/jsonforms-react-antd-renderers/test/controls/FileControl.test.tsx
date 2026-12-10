import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JsonForms } from '@jsonforms/react';
import { antdRenderers, antdCells } from '../../src';
import { createAjv } from '@jsonforms/core';
import { expect, it } from 'vite-plus/test';
import { fileControlTester } from '../../src/controls/FileControl';
import { encodeFile } from '@chobantonov/jsonforms-react-renderer-common/controls/FileArrayInput';

it.each([
  [{ type: 'string', format: 'uri' }, { format: 'file' }, 4],
  [{ type: 'string', format: 'uri' }, {}, -1],
  [{ type: 'number' }, { format: 'file' }, -1],
  [
    { type: 'array', items: { type: 'string', format: 'uri' } },
    { format: 'file' },
    7,
  ],
])(
  'selects explicit scalar URI uploads without changing schema %j',
  (schema, options, rank) => {
    const before = structuredClone(schema);
    expect(
      fileControlTester(
        { type: 'Control', scope: '#', options },
        schema as any,
        {
          rootSchema: schema as any,
          config: {},
        },
      ),
    ).toBe(rank);
    expect(schema).toEqual(before);
  },
);

it('stores a complete data URI validated against the original URI schema', async () => {
  const schema = { type: 'string', format: 'uri' };
  const value = await encodeFile(
    new File(['logo'], 'logo.png', { type: 'image/png' }),
    schema,
  );
  expect(value).toBe('data:image/png;base64,bG9nbw==');
  expect(createAjv().compile(schema)(value)).toBe(true);
});

it.each([false, true])(
  'selects native Ant Design URI uploads with array mode %s',
  async (multiple) => {
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    try {
      await act(async () =>
        root.render(
          <JsonForms
            schema={{
              type: 'object',
              properties: {
                picture: multiple
                  ? { type: 'array', items: { type: 'string', format: 'uri' } }
                  : { type: 'string', format: 'uri' },
              },
            }}
            uischema={{
              type: 'Control',
              scope: '#/properties/picture',
              options: { format: 'file' },
            }}
            data={{}}
            renderers={antdRenderers}
            cells={antdCells}
          />,
        ),
      );
      expect(container.querySelector('input[type="file"]')).toBeTruthy();
      expect(
        container.querySelector<HTMLInputElement>('input[type="file"]')!
          .multiple,
      ).toBe(multiple);
    } finally {
      act(() => root.unmount());
      container.remove();
    }
  },
);
