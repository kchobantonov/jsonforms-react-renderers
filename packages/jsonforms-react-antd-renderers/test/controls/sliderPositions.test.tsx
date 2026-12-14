import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it } from 'vite-plus/test';
import { AntdSlider } from '../../src/antd-controls/AntdSlider';

describe('the mounted slider', () => {
  let root: Root | undefined;
  let host: HTMLElement | undefined;

  afterEach(() => {
    act(() => root?.unmount());
    host?.remove();
    root = host = undefined;
  });

  const KEY_CODES = { Home: 36, End: 35, ArrowRight: 39, ArrowLeft: 37 };

  const mount = async (
    schema: ComponentProps<typeof AntdSlider>['schema'],
    data: unknown,
    extra: Partial<ComponentProps<typeof AntdSlider>> = {},
  ): Promise<{ emitted: unknown[]; handle: () => HTMLElement }> => {
    const emitted: unknown[] = [];
    host = document.createElement('div');
    document.body.append(host);
    const mounted = createRoot(host);
    root = mounted;
    const props: ComponentProps<typeof AntdSlider> = {
      data,
      id: 'slider',
      enabled: true,
      visible: true,
      path: 'n',
      uischema: { type: 'Control', scope: '#/properties/n' },
      schema: { type: 'number', ...schema },
      rootSchema: {},
      config: {},
      isValid: true,
      errors: '',
      ...extra,
      handleChange: (_path: string, value: unknown) => {
        emitted.push(value);
        props.data = value;
        mounted.render(<AntdSlider {...props} />);
      },
    };
    await act(async () => mounted.render(<AntdSlider {...props} />));
    return {
      emitted,
      handle: () => host!.querySelector<HTMLElement>('[role="slider"]')!,
    };
  };

  const press = async (
    handle: HTMLElement,
    ...keys: (keyof typeof KEY_CODES)[]
  ) => {
    for (const key of keys) {
      for (const type of ['keydown', 'keyup']) {
        await act(async () => {
          handle.dispatchEvent(
            new KeyboardEvent(type, {
              key,
              keyCode: KEY_CODES[key],
              bubbles: true,
            } as KeyboardEventInit),
          );
        });
      }
    }
  };

  const reported = { minimum: 1, maximum: 10, multipleOf: 2, default: 2 };

  it('shows a stored value on the grid where it is', async () => {
    const { handle } = await mount(reported, 2);
    expect(handle().getAttribute('aria-valuenow')).toBe('2');
    expect(handle().getAttribute('aria-valuemin')).toBe('2');
    expect(handle().getAttribute('aria-valuemax')).toBe('10');
  });

  it('moves by keyboard only between multiples', async () => {
    // The issue's steps: Home, then ArrowRight twice. They emitted 3 and 5.
    const { emitted, handle } = await mount(reported, 2);
    await press(handle(), 'Home', 'ArrowRight', 'ArrowRight');
    expect(emitted).toEqual([4, 6]);
    await press(handle(), 'End', 'ArrowLeft');
    expect(emitted).toEqual([4, 6, 10, 8]);
  });

  it('snaps a click on the track to a multiple', async () => {
    const { emitted } = await mount(reported, 2);
    const slider = host!.querySelector<HTMLElement>('.ant-slider')!;
    slider.getBoundingClientRect = () =>
      ({
        left: 0,
        right: 90,
        top: 0,
        bottom: 10,
        width: 90,
        height: 10,
      }) as DOMRect;
    // 90px over the 2..10 range: x = 30 is 4.67, x = 50 is 6.44.
    for (const clientX of [30, 50]) {
      await act(async () => {
        slider.dispatchEvent(
          new MouseEvent('mousedown', { clientX, clientY: 5, bubbles: true }),
        );
      });
    }
    expect(emitted).toEqual([4, 6]);
    await act(async () => document.dispatchEvent(new MouseEvent('mouseup')));
  });

  it('labels and places its marks on the grid', async () => {
    await mount(reported, 2);
    const labels = Array.from(
      host!.querySelectorAll('.ant-slider-mark-text'),
      (mark) => mark.textContent,
    );
    expect(labels).toEqual(['2', '10']);
  });

  it('moves decimal multiples without floating-point noise', async () => {
    const { emitted, handle } = await mount(
      { minimum: 0.05, maximum: 1, multipleOf: 0.1, default: 0.1 },
      0.1,
    );
    await press(handle(), 'ArrowRight', 'ArrowRight', 'End');
    expect(emitted).toEqual([0.2, 0.3, 1]);
  });

  it('keeps stepping from the minimum without a multipleOf', async () => {
    const { emitted, handle } = await mount(
      { minimum: 0.1, maximum: 10, default: 0.1 },
      0.1,
    );
    await press(handle(), 'ArrowRight', 'ArrowRight');
    expect(emitted).toEqual([1.1, 2.1]);
  });

  it('steps an integer by the least multiple that is an integer', async () => {
    // multipleOf 1.5 under type integer: 1.5 itself fails, so 0, 3, 6, 9.
    const { emitted, handle } = await mount(
      { type: 'integer', minimum: 0, maximum: 10, multipleOf: 1.5, default: 0 },
      0,
    );
    expect(handle().getAttribute('aria-valuemax')).toBe('9');
    await press(handle(), 'ArrowRight', 'ArrowRight', 'End');
    expect(emitted).toEqual([3, 6, 9]);
  });

  it('stops short of excluded bounds', async () => {
    const { emitted, handle } = await mount(
      {
        minimum: 0,
        maximum: 10,
        exclusiveMinimum: 0,
        exclusiveMaximum: 10,
        multipleOf: 2,
        default: 4,
      },
      4,
    );
    await press(handle(), 'Home', 'End');
    expect(emitted).toEqual([2, 8]);
  });

  it('is disabled when the range holds no valid position', async () => {
    const { emitted, handle } = await mount(
      { minimum: 1, maximum: 1.5, multipleOf: 2, default: 1 },
      1,
    );
    expect(host!.querySelector('.ant-slider-disabled')).not.toBeNull();
    await press(handle(), 'ArrowRight', 'End');
    expect(emitted).toEqual([]);
  });

  it('keeps a single valid position committable', async () => {
    // 2 is the only multiple of 2 in 1..2: data of 1 must be correctable.
    const single = { minimum: 1, maximum: 2, multipleOf: 2, default: 2 };
    const { emitted, handle } = await mount(single, 1);
    expect(host!.querySelector('.ant-slider-disabled')).toBeNull();
    expect(handle().getAttribute('aria-valuenow')).toBe('2');
    await press(handle(), 'ArrowRight', 'End', 'Home');
    expect(emitted).toEqual([2]);
    const labels = Array.from(
      host!.querySelectorAll('.ant-slider-mark-text'),
      (mark) => mark.textContent,
    );
    expect(labels).toEqual(['2']);
  });

  it('commits the position shown for missing data when pressed', async () => {
    const { emitted, handle } = await mount(reported, undefined);
    expect(handle().getAttribute('aria-valuenow')).toBe('2');
    await press(handle(), 'Home');
    expect(emitted).toEqual([2]);
    // once committed, a press that does not move writes nothing more
    await press(handle(), 'Home');
    expect(emitted).toEqual([2]);
  });

  it('reaches both ends of an unconstrained range narrower than a step', async () => {
    const { emitted, handle } = await mount(
      { minimum: 0.1, maximum: 0.9, default: 0.1 },
      0.1,
    );
    expect(host!.querySelector('.ant-slider-disabled')).toBeNull();
    await press(handle(), 'End', 'Home');
    expect(emitted).toEqual([0.9, 0.1]);
  });

  it('commits a single value on pointer release without storing the track coordinate', async () => {
    const { emitted } = await mount(
      { minimum: 1, maximum: 2, multipleOf: 2, default: 2 },
      undefined,
    );
    const slider = host!.querySelector<HTMLElement>('.ant-slider')!;
    slider.getBoundingClientRect = () =>
      ({
        left: 0,
        right: 100,
        top: 0,
        bottom: 10,
        width: 100,
        height: 10,
      }) as DOMRect;
    await act(async () => {
      slider.dispatchEvent(
        new MouseEvent('mousedown', {
          clientX: 100,
          clientY: 5,
          bubbles: true,
        }),
      );
      document.dispatchEvent(
        new MouseEvent('mouseup', { clientX: 100, clientY: 5, bubbles: true }),
      );
    });
    expect(emitted).toEqual([2]);
  });

  it('reports a precision limitation when the native widget cannot round scientific notation', async () => {
    const { emitted, handle } = await mount(
      { minimum: 1e-7, maximum: 7e-7, multipleOf: 2e-7, default: 2e-7 },
      2e-7,
    );
    expect(host!.querySelector('.ant-slider-disabled')).not.toBeNull();
    expect(host!.textContent).toContain(
      'This range cannot be represented accurately by the slider',
    );
    await press(handle(), 'End');
    expect(emitted).toEqual([]);
  });

  it('confirms a displayed nearest grid position without moving the thumb', async () => {
    const { emitted, handle } = await mount(reported, 1);
    expect(handle().getAttribute('aria-valuenow')).toBe('2');
    await press(handle(), 'Home', 'Home');
    expect(emitted).toEqual([2]);
  });

  it('confirms a numeric string as a number without moving the thumb', async () => {
    const { emitted, handle } = await mount(reported, '2');
    expect(handle().getAttribute('aria-valuenow')).toBe('2');
    expect(emitted).toEqual([]);

    await press(handle(), 'Home', 'Home');

    expect(emitted).toEqual([2]);
  });

  it('keeps its range, step and handler over inputProps', async () => {
    const { emitted, handle } = await mount(reported, 2, {
      inputProps: { min: 1, max: 11, step: 1, onChange: () => undefined },
    });
    expect(handle().getAttribute('aria-valuemin')).toBe('2');
    await press(handle(), 'ArrowRight');
    expect(emitted).toEqual([4]);
  });
});
