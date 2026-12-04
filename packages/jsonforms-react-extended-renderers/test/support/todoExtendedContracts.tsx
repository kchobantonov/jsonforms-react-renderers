import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { JsonFormsRendererRegistryEntry } from '@jsonforms/core';
import { expect, it, vi } from 'vite-plus/test';
import type { ButtonUiSchema } from '../../src/renderers/ButtonRenderer';
import { ExtendedJsonForms } from '../../src/components/ExtendedJsonForms';
import { createAdditionalErrorStore } from '@chobantonov/jsonforms-react-renderer-common/validation/additionalErrors';

const settle = async () => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 40));
  });
};
export function todoExtendedContracts(
  renderers: JsonFormsRendererRegistryEntry[],
) {
  async function mount(
    property: Record<string, unknown>,
    initial: unknown,
    options: Record<string, unknown> = {},
  ) {
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    const store = createAdditionalErrorStore();
    const onAction = vi.fn();
    const onValidityChange = vi.fn();
    let value = initial;
    await act(async () =>
      root.render(
        <ExtendedJsonForms
          store={store}
          schema={{ type: 'object', properties: { value: property } }}
          uischema={{
            type: 'VerticalLayout',
            elements: [
              { type: 'Control', scope: '#/properties/value', options },
              {
                type: 'Button',
                label: 'Consume',
                action: 'consume',
              } as ButtonUiSchema,
            ],
          }}
          data={{ value: initial }}
          renderers={renderers}
          onAction={onAction}
          onValidityChange={onValidityChange}
          onChange={({ data }) => {
            value = data.value;
          }}
        />,
      ),
    );
    const command = () =>
      Array.from(host.querySelectorAll('button')).find(
        (button) => button.textContent === 'Consume',
      )!;
    return {
      host,
      store,
      onAction,
      onValidityChange,
      value: () => value,
      consume: async () => {
        await act(async () => command().click());
        await settle();
      },
      edit: async (text: string) => {
        const input = host.querySelector<HTMLInputElement>(
          'input:not([type="file"])',
        )!;
        await act(async () => {
          Object.getOwnPropertyDescriptor(
            HTMLInputElement.prototype,
            'value',
          )!.set!.call(input, text);
          input.dispatchEvent(new Event('input', { bubbles: true }));
        });
        await settle();
      },
      select: async (file: File) => {
        const input =
          host.querySelector<HTMLInputElement>('input[type="file"]')!;
        Object.defineProperty(input, 'files', {
          configurable: true,
          value: [file],
        });
        await act(async () =>
          input.dispatchEvent(new Event('change', { bubbles: true })),
        );
        await settle();
      },
      close: () => {
        act(() => root.unmount());
        host.remove();
      },
    };
  }
  it('keeps invalid duration drafts local and blocks keyboard-style consuming commands', async () => {
    const view = await mount({ type: 'string', format: 'duration' }, 'P1D');
    try {
      await view.edit('P1DT');
      expect(view.value()).toBe('P1D');
      expectPending(view.onValidityChange);
      await view.consume();
      expect(view.onAction).not.toHaveBeenCalled();
      expect(view.store.all()).toEqual([]);
      await view.edit('P001DT90M');
      expect(view.value()).toBe('P001DT90M');
      await view.consume();
      expect(view.onAction).toHaveBeenCalledOnce();
      expect(view.onValidityChange.mock.lastCall?.[0].pending).toBe(false);
    } finally {
      view.close();
    }
  });
  it('flushes a committable text edit before a consuming command without requiring blur', async () => {
    const view = await mount({ type: 'string' }, 'old');
    try {
      await view.edit('new');
      await view.consume();
      expect(view.onAction.mock.lastCall?.[0].context.core.data.value).toBe(
        'new',
      );
    } finally {
      view.close();
    }
  });
  it.each([true, false])(
    'preserves host errors and applies file-size ownership with restrict=%s',
    async (restrict) => {
      const view = await mount(
        {
          type: 'string',
          contentEncoding: 'base64',
          contentMediaType: 'application/pdf',
        },
        'old',
        { accept: '', restrict, formatMaximum: 0 },
      );
      try {
        await act(async () =>
          view.store.publish('server', [
            {
              instancePath: '/other',
              keyword: 'server',
              schemaPath: '',
              params: {},
              message: 'Host error',
            },
          ]),
        );
        await settle();
        expect(
          view.onValidityChange.mock.lastCall?.[0].additionalErrors,
        ).toHaveLength(1);
        expect(
          view.host.querySelector('input[type="file"]')?.getAttribute('accept'),
        ).toBe('');
        await view.select(new File(['a'], 'a.txt', { type: 'text/plain' }));
        if (restrict) {
          expect(view.value()).toBe('old');
          expect(view.store.all()).toHaveLength(1);
        } else {
          await vi.waitFor(() => expect(view.value()).toBe('YQ=='));
          expect(view.store.all()).toHaveLength(2);
          expect(
            view.store.all().find((error) => error.keyword === 'formatMaximum')
              ?.params.size,
          ).toBe(1);
        }
        const input = view.host.querySelector('input[type="file"]')!;
        await act(async () =>
          input.dispatchEvent(new Event('cancel', { bubbles: true })),
        );
        await settle();
        expect(view.value()).toBeUndefined();
        expect(view.store.all().map((error) => error.keyword)).toEqual([
          'server',
        ]);
      } finally {
        view.close();
      }
    },
  );
  it('invalidates a pending file read on chooser cancellation and never restores stale bytes', async () => {
    const readers: Array<{ result: string; onload?: () => void }> = [];
    vi.stubGlobal(
      'FileReader',
      class {
        result = 'data:text/plain;base64,YQ==';
        onload?: () => void;
        readAsDataURL() {
          readers.push(this);
        }
      },
    );
    const view = await mount(
      { type: 'string', contentEncoding: 'base64' },
      'old',
    );
    try {
      await view.select(new File(['a'], 'a.txt'));
      expect(readers).toHaveLength(1);
      expectPending(view.onValidityChange);
      await view.consume();
      expect(view.onAction).not.toHaveBeenCalled();
      await act(async () =>
        view.host
          .querySelector('input[type="file"]')!
          .dispatchEvent(new Event('cancel', { bubbles: true })),
      );
      await act(async () => readers[0].onload?.());
      await settle();
      expect(view.value()).toBeUndefined();
      await view.consume();
      expect(view.onAction).toHaveBeenCalledOnce();
    } finally {
      view.close();
      vi.unstubAllGlobals();
    }
  });
}

function expectPending(callback: ReturnType<typeof vi.fn>) {
  expect(callback.mock.lastCall?.[0]).toMatchObject({
    pending: true,
    valid: false,
  });
}
