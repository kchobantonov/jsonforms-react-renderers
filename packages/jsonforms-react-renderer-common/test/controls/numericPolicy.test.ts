import { expect, it } from 'vite-plus/test';
import {
  numericBounds,
  numericBoundViolation,
  numericStep,
  parseNumericInput,
} from '../../src/controls/numericPolicy';

it.each([
  [' ', false, { kind: 'empty' }],
  ['1e', false, { kind: 'invalid', reason: 'incomplete' }],
  ['1e400', false, { kind: 'invalid', reason: 'finite' }],
  ['9007199254740992', false, { kind: 'invalid', reason: 'precision' }],
  ['0.10000000000000001', false, { kind: 'invalid', reason: 'precision' }],
  ['1e-400', false, { kind: 'invalid', reason: 'precision' }],
  ['1.5', true, { kind: 'invalid', reason: 'integer' }],
  ['-0', true, { kind: 'value', value: -0 }],
  ['+000.1000', false, { kind: 'value', value: 0.1 }],
  ['-1200e-2', true, { kind: 'value', value: -12 }],
  ['.5', false, { kind: 'value', value: 0.5 }],
  ['1.', true, { kind: 'value', value: 1 }],
] as const)(
  'parses complete numeric spelling %s without rounding lost digits',
  (text, integer, expected) => {
    expect(parseNumericInput(text, integer)).toEqual(expected);
  },
);

it.each([
  [{}, undefined, false, 0.1, false],
  [{}, undefined, true, 1, false],
  [{ multipleOf: 0.25 }, undefined, false, 0.25, false],
  [{ multipleOf: 2 }, 3, true, 3, false],
  [{ multipleOf: 2 }, 0, true, 2, true],
  [{ multipleOf: 0.5 }, 0.5, true, 1, true],
  [{ multipleOf: -1 }, NaN, false, 0.1, true],
  [{}, Infinity, false, 0.1, true],
  [{}, '2', false, 0.1, true],
] as const)(
  'chooses a usable step from schema=%j explicit=%s',
  (schema, explicit, integer, value, invalid) => {
    expect(numericStep(schema, explicit, integer)).toEqual({ value, invalid });
  },
);

it('combines inclusive, exclusive and legacy boolean bounds using the tightest constraint', () => {
  expect(
    numericBounds({
      minimum: 2,
      exclusiveMinimum: 3,
      maximum: 10,
      exclusiveMaximum: 9,
    }),
  ).toEqual({
    minimum: { value: 3, exclusive: true },
    maximum: { value: 9, exclusive: true },
  });
  expect(
    numericBounds({
      minimum: 3,
      exclusiveMinimum: 3,
      maximum: 9,
      exclusiveMaximum: 9,
    }),
  ).toEqual({
    minimum: { value: 3, exclusive: true },
    maximum: { value: 9, exclusive: true },
  });
  expect(
    numericBounds({
      minimum: 3,
      exclusiveMinimum: true,
      maximum: 9,
      exclusiveMaximum: true,
    }),
  ).toEqual({
    minimum: { value: 3, exclusive: true },
    maximum: { value: 9, exclusive: true },
  });
  expect(numericBounds({ minimum: Infinity, exclusiveMaximum: NaN })).toEqual({
    minimum: undefined,
    maximum: undefined,
  });
});

it.each([
  [1, undefined, 'minimum'],
  [1, NaN, 'minimum'],
  [1, 0, undefined],
  [0, 1, 'minimum'],
  [2, 2, undefined],
  [5, 3, undefined],
  [10, 11, undefined],
  [11, 10, 'maximum'],
  [9, undefined, 'maximum'],
  [8, 8, undefined],
] as const)(
  'allows valid or improving bounded edit %s from %s',
  (next, current, expected) => {
    expect(
      numericBoundViolation({ minimum: 2, maximum: 8 }, next, current),
    ).toBe(expected);
  },
);

it('keeps exclusive endpoints unavailable while allowing progress toward them', () => {
  const schema = { exclusiveMinimum: 2, exclusiveMaximum: 8 };
  expect(numericBoundViolation(schema, 2, undefined)).toBe('minimum');
  expect(numericBoundViolation(schema, 8, undefined)).toBe('maximum');
  expect(numericBoundViolation(schema, 2, 1)).toBeUndefined();
  expect(numericBoundViolation(schema, 8, 9)).toBeUndefined();
  expect(
    numericBoundViolation({}, -100, 'invalid imported value'),
  ).toBeUndefined();
});
