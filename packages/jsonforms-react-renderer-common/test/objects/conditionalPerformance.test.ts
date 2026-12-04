import { collectBoundPaths, groupHasData } from '../../src/layout/groupState';
import { labelDetailErrorPaths } from '../../src/validation/errorSummary';
import { expect, it } from 'vite-plus/test';
import { createAjv } from '@jsonforms/core';
import {
  hasConditionalFields,
  conditionalLayout,
  createConditionalProjector,
} from '../../src/objects/conditionalFields';
import {
  isOmittedTemplateChild,
  layoutChildKey,
} from '../../src/layout/layoutIdentity';

it('caches completed schema searches and invalidates by immutable schema identity', () => {
  let reads = 0;
  const schema = {
    get allOf() {
      reads++;
      return [{ minProperties: 1 }];
    },
  };
  expect(hasConditionalFields(schema)).toBe(false);
  const initial = reads;
  for (let i = 0; i < 20; i++) expect(hasConditionalFields(schema)).toBe(false);
  expect(reads).toBe(initial);
  expect(hasConditionalFields({ ...schema, if: {}, then: {} })).toBe(true);
  const a: any = {};
  const b: any = { allOf: [a, { if: {}, then: {} }] };
  a.allOf = [b];
  expect(hasConditionalFields(a)).toBe(true);
  expect(hasConditionalFields(b)).toBe(true);
});

it('reuses projection identity until branch decisions or dependency presence change', () => {
  const project = createConditionalProjector();
  const schema: any = {
    type: 'object',
    properties: { name: { type: 'string' } },
    if: { properties: { kind: { const: 'business' } }, required: ['kind'] },
    then: { properties: { vat: { type: 'string' } } },
    dependencies: { card: ['name'] },
  };
  const ajv = createAjv();
  const first = project(schema, schema, { kind: 'business', name: 'A' }, ajv);
  expect(project(schema, schema, { kind: 'business', name: 'B' }, ajv)).toBe(
    first,
  );
  const personal = project(schema, schema, { kind: 'personal' }, ajv);
  expect(personal).not.toBe(first);
  expect(personal.schema.properties).not.toHaveProperty('vat');
  const required = project(
    schema,
    schema,
    { kind: 'personal', card: false },
    ajv,
  );
  expect(required.schema.required).toContain('name');
  expect(
    project(schema, schema, { kind: 'personal', card: null, name: 'C' }, ajv),
  ).toBe(required);
});

it('shares untouched UI subtrees and keeps duplicate binding occurrences distinct', () => {
  const repeated: any = { type: 'Control', scope: '#/properties/name' };
  const inactive: any = { type: 'Control', scope: '#/properties/vat' };
  const untouched: any = { type: 'Group', elements: [repeated] };
  const ui: any = {
    type: 'VerticalLayout',
    elements: [inactive, repeated, repeated, untouched],
  };
  const schema = { properties: { name: { type: 'string' } } };
  const known = new Set(['name', 'vat']);
  const first = conditionalLayout(ui, schema, known) as any;
  expect(first.elements).toEqual([repeated, repeated, untouched]);
  expect(first.elements[0]).toBe(repeated);
  expect(first.elements[2]).toBe(untouched);
  expect(
    first.elements.map((_: any, index: number) =>
      layoutChildKey(first.elements, index),
    ),
  ).toEqual([1, 2, 3]);
  expect(conditionalLayout(ui, { ...schema }, new Set(known))).toBe(first);
  expect(
    conditionalLayout(
      ui,
      { properties: { ...schema.properties, vat: {} } },
      known,
    ),
  ).toBe(ui);
  expect(ui.elements).toEqual([inactive, repeated, repeated, untouched]);
});

it('updates constraints when branches expose identical field names', () => {
  const project = createConditionalProjector();
  const schema: any = {
    type: 'object',
    if: { required: ['strict'] },
    then: {
      properties: { value: { type: 'string', minLength: 5 } },
      required: ['value'],
    },
    else: { properties: { value: { type: 'string', maxLength: 3 } } },
  };
  const ajv = createAjv();
  const loose = project(schema, schema, {}, ajv);
  const strict = project(schema, schema, { strict: false }, ajv);
  expect(Object.keys(loose.schema.properties!)).toEqual(
    Object.keys(strict.schema.properties!),
  );
  expect(strict).not.toBe(loose);
  expect(loose.schema.properties!.value).toHaveProperty('maxLength', 3);
  expect(strict.schema.properties!.value).toHaveProperty('minLength', 5);
  expect(strict.schema.required).toContain('value');
});

it('discovers referenced branches and allOf fields using the original reference context', () => {
  const ref = { $ref: '#/definitions/Branch' };
  const active = JSON.parse(
    '{"definitions":{"Branch":{"if":true,"then":{"required":["name"]}}}}',
  );
  const ordinary: any = { definitions: { Branch: { type: 'string' } } };
  expect(hasConditionalFields(ref, undefined, active)).toBe(true);
  expect(hasConditionalFields(ref, undefined, ordinary)).toBe(false);
  expect(hasConditionalFields({ allOf: [ref] }, undefined, active)).toBe(true);
  expect(
    hasConditionalFields({
      allOf: [{ properties: { vat: { type: 'string' } }, required: ['vat'] }],
    }),
  ).toBe(true);
  expect(hasConditionalFields({ allOf: [{ minProperties: 1 }] })).toBe(false);
  expect(
    hasConditionalFields({ $ref: '#/definitions/missing' }, undefined, active),
  ).toBe(true);
  const cycle: any = { allOf: [] };
  cycle.allOf.push(cycle);
  expect(hasConditionalFields(cycle)).toBe(false);
});

it('keeps authored template addresses while omitting field rendering without mutating input', () => {
  const vat: any = { type: 'Control', scope: '#/properties/vat', name: '1' };
  const notes: any = { type: 'Control', scope: '#/properties/notes' };
  const ui: any = { type: 'TemplateLayout', elements: [vat, notes] };
  const before = JSON.stringify(ui);
  const known = new Set(['vat', 'notes']);
  const inactive: any = conditionalLayout(
    ui,
    { properties: { notes: { type: 'string' } } } as any,
    known,
  );
  expect(collectBoundPaths(inactive).map((path) => path.relative)).toEqual([
    'notes',
  ]);
  expect(groupHasData(inactive, { vat: 'Retained', notes: '' })).toBe(false);
  expect(
    labelDetailErrorPaths('', { summary: { type: 'Label' }, detail: inactive }),
  ).toEqual(['notes']);
  expect(inactive.elements).toHaveLength(2);
  expect(isOmittedTemplateChild(inactive.elements[0])).toBe(true);
  expect(isOmittedTemplateChild(inactive.elements[1])).toBe(false);
  expect(inactive.elements[1]).toBe(notes);
  expect(layoutChildKey(inactive.elements, 1)).toBe(1);
  expect(JSON.stringify(ui)).toBe(before);
  const active: any = conditionalLayout(
    ui,
    {
      properties: { vat: { type: 'string' }, notes: { type: 'string' } },
    } as any,
    known,
  );
  expect(active).toBe(ui);
  expect(isOmittedTemplateChild(active.elements[0])).toBe(false);
  const again: any = conditionalLayout(
    ui,
    { properties: { notes: { type: 'string' } } } as any,
    known,
  );
  expect(again.elements[0]).toBe(inactive.elements[0]);
});
