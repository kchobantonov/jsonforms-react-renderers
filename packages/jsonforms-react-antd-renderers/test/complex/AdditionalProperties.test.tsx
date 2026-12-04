import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import {
  ControlElement,
  ControlProps,
  createAjv,
  rankWith,
  schemaMatches,
} from '@jsonforms/core';
import {
  JsonForms,
  useJsonForms,
  withJsonFormsControlProps,
} from '@jsonforms/react';
import { AdditionalProperties } from '../../src/complex/AdditionalProperties';
import { InputControl } from '../../src/controls/InputControl';
import { DynamicPropertyProvider } from '@chobantonov/jsonforms-react-renderer-common/objects/dynamicProperties';
import { antdRenderers } from '../../src';

const additionalPropertiesRenderer = withJsonFormsControlProps(
  (props: ControlProps) => (
    <AdditionalProperties
      cells={props.cells}
      config={props.config}
      data={props.data}
      enabled={props.enabled}
      handleChange={props.handleChange}
      label={props.label}
      path={props.path}
      readonly={props.readonly}
      renderers={props.renderers}
      rootSchema={props.rootSchema}
      schema={props.schema}
      uischema={props.uischema as ControlElement}
    />
  ),
);

describe('AdditionalProperties', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (
      globalThis as typeof globalThis & {
        IS_REACT_ACT_ENVIRONMENT: boolean;
      }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('refreshes properties whose delimiter-joined keys collide', () => {
    const schema = { type: 'object', additionalProperties: { type: 'string' } };
    const uischema: ControlElement = {
      type: 'Control',
      scope: '#',
      options: { additionalProperties: { pagination: false } },
    };
    const render = (data: Record<string, string>) =>
      act(() =>
        root.render(
          <AdditionalProperties
            data={data}
            enabled
            handleChange={vi.fn()}
            label='Map'
            path=''
            schema={schema}
            rootSchema={schema}
            uischema={uischema}
            renderers={[{ tester: () => 100, renderer: () => null }]}
          />,
        ),
      );
    render({ a: '', ['b\u0000c']: '' });
    expect(container.querySelector('[aria-label="Delete c"]')).toBeNull();
    render({ a: '', b: '', c: '' });
    expect(container.querySelector('[aria-label="Delete b"]')).not.toBeNull();
    expect(container.querySelector('[aria-label="Delete c"]')).not.toBeNull();
  });

  it('resolves a propertyNames $ref against the root schema', () => {
    const rootSchema = {
      type: 'object',
      $defs: {
        propertyName: {
          type: 'string',
          pattern: '^[A-Za-z_][A-Za-z0-9_]*$',
        },
      },
      properties: {
        additionalPropertiesMap: {
          type: 'object',
          additionalProperties: { type: 'string' },
          propertyNames: { $ref: '#/$defs/propertyName' },
        },
      },
    };
    const mapSchema = rootSchema.properties.additionalPropertiesMap;

    act(() => {
      root.render(
        <AdditionalProperties
          data={{}}
          enabled
          handleChange={vi.fn()}
          label='Map'
          path='additionalPropertiesMap'
          rootSchema={rootSchema}
          schema={mapSchema}
          uischema={{
            type: 'Control',
            scope: '#/properties/additionalPropertiesMap',
          }}
        />,
      );
    });

    const input = container.querySelector(
      'input[placeholder="Property name"]',
    ) as HTMLInputElement;
    const setInputValue = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )?.set;

    act(() => {
      setInputValue?.call(input, 'invalid-name');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });

    /*
      The `$ref`'d propertyNames schema is resolved and applied - that is what
      this test is for. The message names the rejected value and goes through
      the translator, rather than printing the raw regular expression at the
      reader as it used to.
    */
    expect(
      container.querySelector('.jsonforms-additional-properties-error')
        ?.textContent,
    ).toContain('^[A-Za-z_][A-Za-z0-9_]*$');
    expect(
      (container.querySelector('button') as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('reuses the parent AJV for dispatched additional-property controls', () => {
    const ajv = createAjv({ unicodeRegExp: false });
    let nestedAjv: unknown;
    const AjvProbe = () => {
      const committedNestedAjv = useJsonForms().core?.ajv;
      React.useLayoutEffect(() => {
        nestedAjv = committedNestedAjv;
      });
      return null;
    };
    const schema = {
      type: 'object',
      properties: {
        secretFiles: {
          type: 'object',
          additionalProperties: { type: 'string' },
          propertyNames: {
            pattern: '^"([^"$\\\\]|\\$(?!{)|\\\\.)*"$',
          },
        },
      },
    };

    act(() => {
      root.render(
        <JsonForms
          ajv={ajv}
          data={{ secretFiles: { '"secret"': 'value' } }}
          schema={schema}
          uischema={{
            type: 'Control',
            scope: '#/properties/secretFiles',
          }}
          renderers={[
            {
              tester: rankWith(
                10,
                schemaMatches((candidate) => candidate.type === 'object'),
              ),
              renderer: additionalPropertiesRenderer,
            },
            {
              tester: rankWith(
                100,
                schemaMatches((candidate) => candidate.type === 'string'),
              ),
              renderer: AjvProbe,
            },
          ]}
        />,
      );
    });

    expect(nestedAjv).toBe(ajv);
  });

  it('renders a dynamic primitive property label only once', () => {
    act(() => {
      root.render(
        <JsonForms
          data={{ string12: 'value' }}
          schema={{
            type: 'object',
            additionalProperties: { type: 'string' },
          }}
          uischema={{ type: 'Control', scope: '#' }}
          renderers={antdRenderers}
        />,
      );
    });

    expect(container.textContent?.match(/string12/g)).toHaveLength(1);
    expect(
      container.querySelector('[aria-label="Rename string12"]'),
    ).not.toBeNull();
    expect(
      container.querySelector('[aria-label="Delete string12"]'),
    ).not.toBeNull();
  });

  it('uses the shared rename dialog copy', async () => {
    act(() => {
      root.render(
        <JsonForms
          data={{ string12: 'value' }}
          schema={{
            type: 'object',
            additionalProperties: { type: 'string' },
          }}
          uischema={{ type: 'Control', scope: '#' }}
          renderers={antdRenderers}
        />,
      );
    });

    act(() => {
      container
        .querySelector<HTMLButtonElement>('[aria-label="Rename string12"]')
        ?.click();
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    const dialog = document.body.querySelector<HTMLElement>('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.textContent).toContain('Rename property');
    expect(dialog?.textContent).toContain(
      'Change the property name without changing its value.',
    );
    expect(dialog?.querySelector('label')?.textContent).toContain(
      'Property Name',
    );
  });

  it('aligns an unrestricted dynamic primitive type and control without a repeated input label', () => {
    act(() => {
      root.render(
        <JsonForms
          data={{ dynamicString: 'value' }}
          schema={{
            type: 'object',
            additionalProperties: true,
          }}
          uischema={{ type: 'Control', scope: '#' }}
          renderers={antdRenderers}
        />,
      );
    });

    const mixedRow = container.querySelector(
      '.jsonforms-additional-property .jsonforms-mixed-renderer-primitive',
    );
    expect(
      mixedRow?.querySelector('.jsonforms-mixed-renderer-type'),
    ).not.toBeNull();
    expect(
      mixedRow?.querySelector('.jsonforms-mixed-renderer-value .ant-input'),
    ).not.toBeNull();
    expect(
      mixedRow?.querySelector(
        '.jsonforms-mixed-renderer-value .ant-form-item-label',
      ),
    ).toBeNull();
    expect(container.textContent?.match(/dynamicString/g)).toHaveLength(1);
  });

  it.each([
    ['string', 'value', '', undefined, 'dynamic'],
    ['string', 'value', undefined, undefined, 'dynamic', 'dynamic.child'],
    ['number', 12.5, 0],
    ['integer', 12, 0],
    ['string', 'value', '', 'schema default'],
  ] as const)(
    'preserves a cleared %s key only at the dynamic property path',
    async (
      type,
      initialValue,
      expectedValue,
      defaultValue?,
      // Widen the literal types inferred from the it.each tuple cases.
      // oxlint-disable-next-line @typescript-eslint/no-inferrable-types
      providerPath: string = 'dynamic',
      // oxlint-disable-next-line @typescript-eslint/no-inferrable-types
      controlPath: string = 'dynamic',
    ) => {
      const handleChange = vi.fn();
      const schema = {
        type,
        ...(defaultValue === undefined ? {} : { default: defaultValue }),
      };

      await act(async () => {
        root.render(
          <DynamicPropertyProvider path={providerPath}>
            <InputControl
              data={initialValue}
              enabled
              errors=''
              handleChange={handleChange}
              id='dynamic'
              label='Dynamic'
              path={controlPath}
              rootSchema={schema}
              schema={schema}
              uischema={{
                type: 'Control',
                scope: '#',
                options: {
                  preserveDynamicPropertyKey: providerPath !== controlPath,
                },
              }}
              visible
              input={({ handleChange: clearValue, path }) => (
                <button
                  aria-label='Clear dynamic value'
                  onClick={() => clearValue(path, undefined)}
                  type='button'
                />
              )}
            />
          </DynamicPropertyProvider>,
        );
      });

      const clear = container.querySelector<HTMLButtonElement>(
        'button[aria-label="Clear dynamic value"]',
      );
      expect(clear).not.toBeNull();

      await act(async () => {
        clear?.dispatchEvent(
          new MouseEvent('click', { bubbles: true, cancelable: true }),
        );
      });

      expect(handleChange).toHaveBeenCalledWith(controlPath, expectedValue);
    },
  );
});
