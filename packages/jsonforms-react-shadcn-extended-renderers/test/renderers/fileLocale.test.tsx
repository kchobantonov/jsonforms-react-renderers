import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JsonForms } from '@jsonforms/react';
import {
  shadcnCells,
  shadcnRenderers,
} from '@chobantonov/jsonforms-react-shadcn-renderers';
import { shadcnExtendedRenderers } from '../../src';

it.each([false, true])(
  'selects and translates native shadcn URI uploads with array mode %s',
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
                doc: multiple
                  ? { type: 'array', items: { type: 'string', format: 'uri' } }
                  : { type: 'string', format: 'uri' },
              },
            }}
            uischema={{
              type: 'Control',
              scope: '#/properties/doc',
              options: { format: 'file' },
            }}
            data={{}}
            i18n={{ locale: 'bg' }}
            renderers={[...shadcnExtendedRenderers, ...shadcnRenderers]}
            cells={shadcnCells}
          />,
        ),
      );
      const labels = Array.from(container.querySelectorAll('button'))
        .map(
          (button) =>
            `${button.textContent} ${button.getAttribute('aria-label')}`,
        )
        .join(' ');
      expect(
        container.querySelector<HTMLInputElement>('input[type="file"]')!
          .multiple,
      ).toBe(multiple);
      expect(labels).toContain('Изберете файл');
      expect(labels).not.toContain('Select File');
    } finally {
      act(() => root.unmount());
      container.remove();
    }
  },
);
