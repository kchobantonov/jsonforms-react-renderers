import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JsonForms } from '@jsonforms/react';
import { ConfigProvider, theme } from 'antd';
import { antdRenderers } from '@chobantonov/jsonforms-react-antd-renderers';
import { antdExtendedRenderers } from '../../src';

const image =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jFZsAAAAASUVORK5CYII=';
const schema = {
  type: 'object',
  properties: { value: { $ref: '#/definitions/image' } },
  definitions: {
    image: { type: 'string', format: 'uri', contentMediaType: 'image/png' },
  },
};
const config = {
  jsonformsExtended: { security: { urlPolicy: { allowImageDataUrls: true } } },
};
const renderers = [...antdExtendedRenderers, ...antdRenderers];

it('selects capture explicitly, stages edits, and invalidates a draft when readonly changes', async () => {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  const onChange = vi.fn();
  const draw = {
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    moveTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    drawImage: vi.fn(),
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    draw as unknown as CanvasRenderingContext2D,
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(image);
  const render = (
    readonly = false,
    format?: string,
    data: { value?: string } = {},
    dark = false,
  ) =>
    act(() =>
      root.render(
        <ConfigProvider
          theme={{
            algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
          }}
        >
          <JsonForms
            schema={schema}
            uischema={{
              type: 'Control',
              scope: '#/properties/value',
              options: {
                format,
                signaturePenColor: '#1d4ed8',
                signatureStrokeWidth: 5,
                signatureBackgroundColor: '#fff8e1',
              },
            }}
            config={config}
            data={data}
            readonly={readonly}
            onChange={onChange}
            renderers={renderers}
          />
        </ConfigProvider>,
      ),
    );
  const button = (text: string) =>
    Array.from(container.querySelectorAll('button')).find(
      (node) => node.textContent === text,
    )!;
  function mark() {
    const canvas = container.querySelector('canvas')!;
    canvas.setPointerCapture = vi.fn();
    canvas.hasPointerCapture = () => false;
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 100,
      height: 50,
    } as DOMRect);
    act(() => {
      for (const [type, x, y] of [
        ['pointerdown', 30, 15],
        ['pointermove', 38, 18],
        ['pointermove', 47, 19],
        ['pointerup', 50, 20],
      ] as const) {
        canvas.dispatchEvent(
          Object.assign(
            new MouseEvent(type, {
              bubbles: true,
              button: 0,
              clientX: x,
              clientY: y,
            }),
            {
              pointerId: 1,
            },
          ),
        );
      }
    });
  }
  try {
    render();
    expect(container.querySelector('[data-signature-control]')).toBeNull();
    render(false, 'signature');
    expect(button('Tap to sign').getAttribute('aria-label')).toBe(
      'Tap to sign',
    );
    const frame = container.querySelector('[data-signature-frame]')!;
    expect(frame.contains(button('Tap to sign'))).toBe(true);
    expect(frame.hasAttribute('data-active')).toBe(false);
    const lightSurface = getComputedStyle(frame).backgroundColor;
    render(false, 'signature', {}, true);
    expect(getComputedStyle(frame).backgroundColor).not.toBe(lightSurface);
    act(() => button('Tap to sign').click());
    expect(frame.hasAttribute('data-active')).toBe(true);
    expect(
      getComputedStyle(container.querySelector('canvas')!).backgroundColor,
    ).toBe('rgb(255, 248, 225)');
    expect(button('Accept').disabled).toBe(true);
    mark();
    expect(draw).toMatchObject({
      fillStyle: '#1d4ed8',
      strokeStyle: '#1d4ed8',
      lineWidth: 5,
    });
    expect(draw.quadraticCurveTo).toHaveBeenCalled();
    expect(button('Accept').disabled).toBe(false);
    act(() => button('Cancel').click());
    expect(document.activeElement).toBe(button('Tap to sign'));
    expect(container.querySelector('img')).toBeNull();
    act(() => button('Tap to sign').click());
    mark();
    const activeCanvas = container.querySelector('canvas');
    render(false, 'signature');
    expect(container.querySelector('canvas')).toBe(activeCanvas);
    expect(button('Accept').disabled).toBe(false);
    act(() => button('Accept').click());
    expect(draw.fillRect).toHaveBeenCalledWith(0, 0, 640, 240);
    expect(draw.drawImage).toHaveBeenCalledWith(activeCanvas, 0, 0);
    await vi.waitFor(() =>
      expect(onChange).toHaveBeenLastCalledWith(
        expect.objectContaining({ data: { value: image } }),
      ),
    );
    expect(container.querySelector('img')?.getAttribute('src')).toBe(image);
    act(() => button('Sign again').click());
    mark();
    render(true, 'signature', { value: image });
    expect(container.querySelector('canvas')).toBeNull();
    expect(button('Accept')).toBeUndefined();
    expect(container.querySelector('img')?.getAttribute('src')).toBe(image);
    render(false, 'signature', { value: image });
    const remove = container.querySelector<HTMLButtonElement>(
      '[aria-label="Remove saved signature"]',
    )!;
    act(() => remove.click());
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(button('Tap to sign')),
    );
  } finally {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
  }
});
