import { createAjv } from '@jsonforms/core';
import { expect, it } from 'vite-plus/test';
import { objectControlTester } from '../../src/objects/ObjectDetail';
import { conditionalLayoutRendererEntry } from '../../src/objects/ConditionalLayout';
import { projectConditionalFields } from '../../src/objects/conditionalFields';
it('uses the scoped object and original document root when ranking conditional Controls', () => {
  const schema = JSON.parse(
    '{"type":"object","definitions":{"Branch":{"if":true,"then":{"required":["name"]}}},"properties":{"child":{"type":"object","properties":{"name":{"type":"string"}},"allOf":[{"$ref":"#/definitions/Branch"}]}}}',
  );
  const context = { rootSchema: schema, config: {} };
  expect(
    objectControlTester(
      {
        type: 'Control',
        scope: '#/properties/child',
        options: { conditionalFields: true },
      },
      schema,
      context,
    ),
  ).toBe(25);
  expect(
    conditionalLayoutRendererEntry.tester(
      { type: 'VerticalLayout' },
      schema.properties.child,
      context,
    ),
  ).toBeGreaterThan(0);
  expect(
    objectControlTester(
      {
        type: 'Control',
        scope: '#/properties/child',
        options: { conditionalFields: false },
      },
      schema,
      context,
    ),
  ).toBe(2);
});
it('reports a missing referenced conditional resource while preserving base fields', () => {
  const schema: any = {
    type: 'object',
    properties: { name: { type: 'string' } },
    allOf: [{ $ref: '#/definitions/missing' }],
  };
  const result = projectConditionalFields(schema, schema, {}, createAjv());
  expect(result.diagnostics).toHaveLength(1);
  expect(result.schema.properties).toHaveProperty('name');
});
