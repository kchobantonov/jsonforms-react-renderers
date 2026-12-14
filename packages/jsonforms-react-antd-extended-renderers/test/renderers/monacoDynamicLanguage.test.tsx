import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ConfigProvider } from 'antd';
import { JsonForms } from '@jsonforms/react';
import contentExampleSchema from '@chobantonov/jsonforms-extended-spec/examples/code-editor/schema.json';
import contentExampleData from '@chobantonov/jsonforms-extended-spec/examples/code-editor/data.json';
import { monacoControlTester } from '@chobantonov/jsonforms-react-extended-renderers';
import { AntdMonacoControlRenderer } from '../../src/renderers/AntdMonacoControlRenderer';
import { flushUntil } from '../../../jsonforms-react-extended-renderers/test/support/flush';

type SchemaRegistration = {
  uri: string;
  fileMatch?: string[];
  schema: unknown;
};
const hostSchema: SchemaRegistration = {
  uri: 'inmemory://host',
  schema: { type: 'number' },
};
const spy = vi.hoisted(() => ({
  language: undefined as string | undefined,
  path: undefined as string | undefined,
  onChange: undefined as undefined | ((value: string) => void),
  diagnosticsOptions: { schemas: [] as SchemaRegistration[] },
}));

vi.mock('@monaco-editor/react', () => {
  const monaco = {
    editor: { defineTheme: () => {}, setTheme: () => {} },
    languages: {
      json: {
        jsonDefaults: {
          get diagnosticsOptions() {
            return spy.diagnosticsOptions;
          },
          setDiagnosticsOptions: (options: typeof spy.diagnosticsOptions) => {
            spy.diagnosticsOptions = options;
          },
        },
      },
    },
  };
  const editor = { focus() {}, layout() {}, getAction: () => undefined };
  return {
    default: function MockMonaco(props: any) {
      const [onMount] = React.useState(() => props.onMount);
      spy.language = props.language;
      spy.path = props.path;
      spy.onChange = props.onChange;
      props.beforeMount?.(monaco);
      React.useEffect(() => {
        const timer = setTimeout(() => onMount?.(editor, monaco), 0);
        return () => clearTimeout(timer);
      }, [onMount]);
      return React.createElement('div');
    },
  };
});

const schema = {
  type: 'object',
  properties: {
    language: {
      type: 'string',
      oneOf: [
        { const: 'javascript', title: 'JavaScript' },
        { const: 'json', title: 'JSON' },
      ],
    },
    code: { type: 'string' },
  },
};

// ':language' points at the `language` property, so the dropdown drives the editor.
const uischema = {
  type: 'Control',
  scope: '#/properties/code',
  options: { format: 'code', ':language': 'language' },
};

const renderWith = async (data: Record<string, unknown>) => {
  spy.language = undefined;
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() =>
    root.render(
      <ConfigProvider>
        <JsonForms
          data={data}
          schema={schema as any}
          uischema={uischema as any}
          renderers={[
            {
              tester: monacoControlTester,
              renderer: AntdMonacoControlRenderer,
            },
          ]}
          onChange={() => undefined}
        />
      </ConfigProvider>,
    ),
  );
  await flushUntil(() => spy.language !== undefined);
  act(() => root.unmount());
};

describe('Monaco dynamic language', () => {
  it.each([
    ['json', 'json'],
    ['javascript', 'javascript'],
  ])(
    'resolves ":language" from the form data (%s)',
    async (value, expected) => {
      await renderWith({ language: value, code: 'x' });
      expect(spy.language).toBe(expected);
    },
  );

  it('falls back to plaintext when the bound property is unset', async () => {
    await renderWith({ code: 'x' });
    expect(spy.language).toBe('plaintext');
  });
});

it('uses referenced contentSchema only after code selection and saves invalid JSON as text', async () => {
  const control = { type: 'Control', scope: '#/properties/configuration' };
  const context = { rootSchema: contentExampleSchema, config: {} };
  expect(
    monacoControlTester(control, contentExampleSchema as any, context as any),
  ).toBe(-1);
  expect(
    monacoControlTester(
      { ...control, options: { format: 'file' } },
      contentExampleSchema as any,
      context as any,
    ),
  ).toBe(-1);

  spy.diagnosticsOptions = { schemas: [hostSchema] };
  spy.language = undefined;
  const container = document.createElement('div');
  const root = createRoot(container);
  const onChange = vi.fn();
  const data = { configuration: contentExampleData.configuration };
  const render = (options: Record<string, unknown>) =>
    act(() =>
      root.render(
        <JsonForms
          schema={contentExampleSchema as any}
          data={data}
          uischema={{ ...control, options } as any}
          renderers={[
            {
              tester: monacoControlTester,
              renderer: AntdMonacoControlRenderer,
            },
          ]}
          onChange={onChange}
        />,
      ),
    );
  try {
    render({ format: 'code' });
    await flushUntil(() => spy.diagnosticsOptions.schemas.length === 3);
    expect(spy.language).toBe('json');
    const modelPath = spy.path;
    const [host, rootEntry, contentEntry] = spy.diagnosticsOptions.schemas;
    expect(host).toBe(hostSchema);
    expect(contentEntry.fileMatch).toEqual([modelPath]);
    expect(contentEntry.schema).toEqual({
      $ref: rootEntry.uri + '#/properties/configuration/contentSchema',
    });
    expect(rootEntry.schema).toMatchObject({
      properties: {
        configuration: {
          contentSchema: {
            $ref: rootEntry.uri + '#/definitions/serverConfiguration',
          },
        },
      },
    });

    const malformed = '{"port":';
    act(() => spy.onChange!(malformed));
    await flushUntil(
      () => onChange.mock.lastCall?.[0].data.configuration === malformed,
    );
    expect(onChange.mock.lastCall?.[0].errors).toEqual([]);

    render({ format: 'code', language: 'plaintext' });
    expect(spy.language).toBe('plaintext');
    expect(spy.path).toBe(modelPath);
    expect(spy.diagnosticsOptions.schemas).toEqual([hostSchema]);
  } finally {
    act(() => root.unmount());
  }
});
