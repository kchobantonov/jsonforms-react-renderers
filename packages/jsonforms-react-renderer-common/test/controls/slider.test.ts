import { createAjv } from '@jsonforms/core';
import { expect, it } from 'vite-plus/test';
import { sliderState } from '../../src/controls/slider';

it('uses tighter bounds without rounding adjacent bounds onto a multiple', () => {
  const first = sliderState(
    { minimum: 0.30000000001, maximum: 1, multipleOf: 0.1 },
    undefined,
  );
  expect(first.minimum).toBe(0.4);
  const last = sliderState(
    { minimum: 0, maximum: 0.89999999999, multipleOf: 0.1 },
    undefined,
  );
  expect(last.maximum).toBe(0.8);
  const legacy = sliderState(
    {
      minimum: 0,
      maximum: 10,
      exclusiveMinimum: true,
      exclusiveMaximum: true,
      multipleOf: 2,
    } as Parameters<typeof sliderState>[0],
    undefined,
  );
  expect([legacy.minimum, legacy.maximum]).toEqual([2, 8]);
  const tighter = sliderState(
    { minimum: 0, exclusiveMinimum: 4, maximum: 10, multipleOf: 2 },
    undefined,
  );
  expect(tighter.minimum).toBe(6);
});

it('offers exactly the expected negative and fractional grid positions', () => {
  const state = sliderState(
    { minimum: -1.05, maximum: 1.05, multipleOf: 0.25 },
    -0.26,
  );
  const positions = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1];
  expect([state.minimum, state.maximum, state.step, state.position]).toEqual([
    -1, 1, 0.25, -0.25,
  ]);
  expect(positions.every(state.accepts)).toBe(true);
  expect([-1.25, 1.25, 0.2499999999, NaN, '0.5'].some(state.accepts)).toBe(
    false,
  );
  const exponent = sliderState(
    { minimum: 1e-7, maximum: 5e-7, multipleOf: 2e-7 },
    undefined,
  );
  expect([exponent.minimum, exponent.maximum, exponent.step]).toEqual([
    2e-7, 4e-7, 2e-7,
  ]);
});

it('keeps a short open interval operable and rejects its endpoints', () => {
  const state = sliderState(
    { type: 'number', exclusiveMinimum: 0.1, exclusiveMaximum: 0.9 },
    0.5,
  );
  expect(state).toMatchObject({ usable: true, position: 0.5 });
  expect([state.minimum, state.maximum, 0.5].every(state.accepts)).toBe(true);
  expect([0.1, 0.9].some(state.accepts)).toBe(false);
});

it('distinguishes subnormal precision loss and empty grids from usable grids', () => {
  const tiny = sliderState(
    { minimum: 0, maximum: 5e-323, multipleOf: 5e-324 },
    4.4e-323,
  );
  expect(tiny).toMatchObject({ usable: false, precisionLimited: true });
  expect(
    sliderState({ minimum: 1, maximum: 1.5, multipleOf: 2 }, 1),
  ).toMatchObject({ usable: false, precisionLimited: false });
  expect(
    sliderState({ minimum: 0, maximum: 1, multipleOf: 0.0003 }, undefined),
  ).toMatchObject({ usable: true, maximum: 0.9999 });
});

it('agrees with schema validation for the entire small decimal grid and its neighbors', () => {
  const schema = {
    type: 'number',
    minimum: -1.05,
    exclusiveMaximum: 1,
    multipleOf: 0.25,
  };
  const validate = createAjv({ multipleOfPrecision: 9 }).compile(schema);
  const state = sliderState(schema, undefined);
  const count = (state.maximum - state.minimum) / state.step + 1;
  expect(count).toBe(8);
  for (let index = -1; index <= count; index++) {
    const position = state.minimum + index * state.step;
    const inGrid = index >= 0 && index < count;
    expect(validate(position)).toBe(inGrid);
    expect(state.accepts(position)).toBe(inGrid);
  }
});

it('uses the intersection of integer values and a fractional step grid', () => {
  const schema = {
    type: 'integer',
    minimum: -6,
    maximum: 6,
    multipleOf: 1.5,
    default: 4,
  } as const;
  const state = sliderState(schema, undefined);
  expect(state).toMatchObject({ step: 3, position: 3, missing: true });
  expect([-6, -3, 0, 3, 6].every(state.accepts)).toBe(true);
  expect([1.5, 4].some(state.accepts)).toBe(false);
  expect(sliderState(schema, -10)).toMatchObject({
    position: -6,
    invalid: true,
  });
  expect(sliderState(schema, 10)).toMatchObject({ position: 6, invalid: true });
});

it('keeps a safe singleton available and disables an unsafe integer grid', () => {
  const single = sliderState({ type: 'integer', minimum: 5, maximum: 5 }, 5);
  expect(single).toMatchObject({
    usable: true,
    singleValue: true,
    position: 5,
  });
  expect(single.accepts(5)).toBe(true);
  expect(
    sliderState({ type: 'integer', minimum: 1e21, maximum: 1e21 }, undefined),
  ).toMatchObject({
    usable: false,
    singleValue: false,
    precisionLimited: true,
  });
});

it('uses default bounds for continuous sliders and keeps zero outside an open interval', () => {
  expect(sliderState({}, undefined)).toMatchObject({
    minimum: 0,
    maximum: 100,
    step: 1,
    position: 0,
  });
  const open = sliderState({ minimum: -1, exclusiveMaximum: 0 }, 0);
  expect(open).toMatchObject({
    maximum: -Number.MIN_VALUE,
    position: -Number.MIN_VALUE,
    invalid: true,
  });
  expect(open.accepts(-0.5)).toBe(true);
  expect(open.accepts(0)).toBe(false);
});
