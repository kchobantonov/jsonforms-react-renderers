import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JsonFormsContext } from '@jsonforms/react';
import { createAjv } from '@jsonforms/core';
import { expect, it, vi } from 'vite-plus/test';
import {
  ConditionalFieldsContext,
  projectConditionalFields,
  useConditionalFields,
} from '../../src/objects/conditionalFields';

it.each(['', 'child'])(
  'inherits a registered template projection only at the same object path: %s',
  async (path) => {
    const schema = JSON.parse(
      '{"type":"object","properties":{"kind":{"type":"string"}},"if":{"properties":{"kind":{"const":"business"}},"required":["kind"]},"then":{"properties":{"vat":{"type":"string"}}}}',
    );
    const ajv = createAjv();
    const dispatch = vi.fn();
    const projection = projectConditionalFields(
      schema,
      schema,
      { kind: 'personal' },
      ajv,
    );
    const ctx = { core: { schema, data: { kind: 'personal' }, ajv }, dispatch };
    function Reader() {
      const result = useConditionalFields(
        schema,
        schema,
        { kind: 'business' },
        { type: 'Control', options: { conditionalFields: true } },
        {},
        path,
      );
      return (
        <output>
          {String(
            Object.prototype.hasOwnProperty.call(
              result.schema.properties,
              'vat',
            ),
          )}
        </output>
      );
    }
    const host = document.createElement('div');
    const root = createRoot(host);
    try {
      await act(async () =>
        root.render(
          <JsonFormsContext.Provider value={ctx as any}>
            <ConditionalFieldsContext.Provider
              value={{ form: dispatch, path: '', source: schema, projection }}
            >
              <Reader />
            </ConditionalFieldsContext.Provider>
          </JsonFormsContext.Provider>,
        ),
      );
      expect(host.textContent).toBe(String(path === 'child'));
    } finally {
      act(() => root.unmount());
    }
  },
);
