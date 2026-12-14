import { testInvalidInput } from '../support/invalidTesterInput';
import '../setup/MatchMediaMock';
import * as React from 'react';
import { ControlElement, JsonSchema, NOT_APPLICABLE } from '@jsonforms/core';
import SliderControl, {
  sliderControlTester,
} from '../../src/controls/SliderControl';
import { antdRenderers } from '../../src';
import { Slider } from 'antd';

import Enzyme, { mount, ReactWrapper } from 'enzyme';
import Adapter from '@cfaester/enzyme-adapter-react-18';
import { JsonForms, JsonFormsStateProvider } from '@jsonforms/react';
import { initCore } from '../support/util';

Enzyme.configure({ adapter: new Adapter() });

const data: any = { foo: 5 };
const schema = {
  type: 'object',
  properties: {
    foo: {
      type: 'number',
      maximum: 10,
      minimum: 2,
      default: 6,
    },
  },
};
const uischema: ControlElement = {
  type: 'Control',
  scope: '#/properties/foo',
  options: {
    slider: true,
  },
};

describe('Ant Design slider tester', () => {
  it('should fail', () => {
    expect(testInvalidInput(sliderControlTester, undefined)).toBe(
      NOT_APPLICABLE,
    );
    expect(testInvalidInput(sliderControlTester, null)).toBe(NOT_APPLICABLE);
    expect(testInvalidInput(sliderControlTester, { type: 'Foo' })).toBe(
      NOT_APPLICABLE,
    );
    expect(testInvalidInput(sliderControlTester, { type: 'Control' })).toBe(
      NOT_APPLICABLE,
    );
  });

  it('should fail with wrong schema type', () => {
    expect(
      sliderControlTester(
        uischema,
        {
          type: 'object',
          properties: {
            foo: { type: 'string' },
          },
        },
        { rootSchema: {}, config: {} },
      ),
    ).toBe(NOT_APPLICABLE);
  });

  it('should fail if only sibling has correct prop type', () => {
    expect(
      sliderControlTester(
        uischema,
        {
          type: 'object',
          properties: {
            foo: { type: 'string' },
            bar: { type: 'number' },
          },
        },
        { rootSchema: {}, config: {} },
      ),
    ).toBe(NOT_APPLICABLE);
  });

  it('should fail if maximum and minimum are missing', () => {
    expect(
      sliderControlTester(
        uischema,
        {
          type: 'object',
          properties: {
            foo: { type: 'number' },
          },
        },
        { rootSchema: {}, config: {} },
      ),
    ).toBe(NOT_APPLICABLE);
  });

  it('should fail if maximum is missing', () => {
    expect(
      sliderControlTester(
        uischema,
        {
          type: 'object',
          properties: {
            foo: {
              type: 'number',
              minimum: 2,
            },
          },
        },
        { rootSchema: {}, config: {} },
      ),
    ).toBe(NOT_APPLICABLE);
  });

  it('should fail if minimum is missing', () => {
    expect(
      sliderControlTester(
        uischema,
        {
          type: 'object',
          properties: {
            foo: {
              type: 'number',
              maximum: 10,
            },
          },
        },
        { rootSchema: {}, config: {} },
      ),
    ).toBe(NOT_APPLICABLE);
  });

  it('should fail is default is missing', () => {
    expect(
      sliderControlTester(
        uischema,
        {
          type: 'object',
          properties: {
            foo: {
              type: 'number',
              maximum: 10,
              minimum: 2,
            },
          },
        },
        { rootSchema: {}, config: {} },
      ),
    ).toBe(NOT_APPLICABLE);
  });

  it('should succeed with number type', () => {
    expect(
      sliderControlTester(
        uischema,
        {
          type: 'object',
          properties: {
            foo: {
              type: 'number',
              maximum: 10,
              minimum: 2,
              default: 6,
            },
          },
        },
        { rootSchema: {}, config: {} },
      ),
    ).toBe(4);
  });

  it('should succeed with integer type', () => {
    expect(
      sliderControlTester(
        uischema,
        {
          type: 'object',
          properties: {
            foo: {
              type: 'integer',
              maximum: 10,
              minimum: 2,
              default: 6,
            },
          },
        },
        { rootSchema: {}, config: {} },
      ),
    ).toBe(4);
  });
});

describe('Ant Design slider control', () => {
  let wrapper: ReactWrapper;

  afterEach(() => wrapper.unmount());

  it('should render', () => {
    const jsonSchema: JsonSchema = {
      type: 'object',
      properties: {
        foo: {
          type: 'number',
          maximum: 10,
          minimum: 2,
          default: 6,
        },
      },
    };
    const core = initCore(jsonSchema, uischema, data);
    wrapper = mount(
      <JsonFormsStateProvider initState={{ renderers: antdRenderers, core }}>
        <SliderControl schema={jsonSchema} uischema={uischema} />
      </JsonFormsStateProvider>,
    );
    const input = wrapper.find(Slider).first();
    expect(input.props().value).toBe(5);
  });

  it('should update via action', () => {
    let data = {
      foo: 3,
    };
    wrapper = mount(
      <JsonForms
        data={data}
        schema={schema}
        uischema={uischema}
        renderers={antdRenderers}
      />,
    );
    expect(wrapper.find(SliderControl).length).toBeTruthy();
    let slider = wrapper.find(Slider).first();
    expect(slider.props().value).toBe(3);
    data = { ...data, foo: 4 };
    wrapper.setProps({ data: data });
    wrapper.update();
    slider = wrapper.find(Slider).first();
    expect(slider.props().value).toBe(4);
  });

  it('uses zero-based schema multiples when the minimum is off-grid', () => {
    const schemaWithMultipleOf = {
      type: 'object',
      properties: {
        foo: {
          type: 'number',
          maximum: 10,
          minimum: 1,
          default: 6,
          multipleOf: 2,
        },
      },
    };
    const data = {
      foo: 2,
    };
    wrapper = mount(
      <JsonForms
        data={data}
        schema={schemaWithMultipleOf}
        uischema={uischema}
        renderers={antdRenderers}
      />,
    );
    expect(wrapper.find(SliderControl).length).toBeTruthy();
    const input = wrapper.find(Slider).first();
    expect(input.props()).toMatchObject({ min: 2, max: 10, step: 2, value: 2 });
  });

  it('keeps a disabled slider when exact endpoints conceal interior rounding', () => {
    wrapper = mount(
      <JsonForms
        data={{ foo: 567355943585.8864 }}
        schema={{
          type: 'object',
          properties: {
            foo: {
              type: 'number',
              minimum: 0,
              maximum: 600000000000,
              multipleOf: 0.0003,
              default: 0,
            },
          },
        }}
        uischema={uischema}
        renderers={antdRenderers}
      />,
    );
    expect(wrapper.find(Slider).first().prop('disabled')).toBe(true);
    expect(wrapper.text()).toContain(
      'This range cannot be represented accurately by the slider',
    );
  });

  it('should not update with undefined value', () => {
    wrapper = mount(
      <JsonForms
        data={data}
        schema={schema}
        uischema={uischema}
        renderers={antdRenderers}
      />,
    );
    expect(wrapper.find(SliderControl).length).toBeTruthy();
    const newData = { ...data, foo: undefined };
    wrapper.setProps({ data: newData });
    wrapper.update();
    const input = wrapper.find(Slider);
    expect(input.props().value).toBe(schema.properties.foo.default);
  });

  it('should not update with null value', () => {
    wrapper = mount(
      <JsonForms
        data={data}
        schema={schema}
        uischema={uischema}
        renderers={antdRenderers}
      />,
    );
    expect(wrapper.find(SliderControl).length).toBeTruthy();
    const newData = { ...data, foo: null };
    wrapper.setProps({ data: newData });
    wrapper.update();
    const slider = wrapper.find(Slider).first();
    expect(slider.props().value).toBe(schema.properties.foo.default);
  });

  it('should not update with wrong ref', () => {
    wrapper = mount(
      <JsonForms
        data={data}
        schema={schema}
        uischema={uischema}
        renderers={antdRenderers}
      />,
    );
    expect(wrapper.find(SliderControl).length).toBeTruthy();
    const newData = { ...data, bar: 11 };
    wrapper.setProps({ data: newData });
    wrapper.update();
    const input = wrapper.find(Slider).first();
    expect(input.props().value).toBe(5);
  });

  it('should not update with null ref', () => {
    wrapper = mount(
      <JsonForms
        data={data}
        schema={schema}
        uischema={uischema}
        renderers={antdRenderers}
      />,
    );
    expect(wrapper.find(SliderControl).length).toBeTruthy();
    const newData = { ...data, null: 3 };
    wrapper.setProps({ data: newData });
    wrapper.update();
    const input = wrapper.find(Slider).first();
    expect(input.props().value).toBe(5);
  });

  it('should not update with undefined ref', () => {
    wrapper = mount(
      <JsonForms
        data={data}
        schema={schema}
        uischema={uischema}
        renderers={antdRenderers}
      />,
    );
    expect(wrapper.find(SliderControl).length).toBeTruthy();
    const newData = { ...data, undefined: 13 };
    wrapper.setProps({ data: newData });
    wrapper.update();
    const input = wrapper.find(Slider).first();
    expect(input.props().value).toBe(5);
  });

  it('can be disabled', () => {
    const core = initCore(schema, uischema, data);
    wrapper = mount(
      <JsonFormsStateProvider initState={{ renderers: antdRenderers, core }}>
        <SliderControl schema={schema} uischema={uischema} enabled={false} />
      </JsonFormsStateProvider>,
    );
    const input = wrapper.find(Slider).first();
    expect(input.props().disabled).toBeTruthy();
  });

  it('should be enabled by default', () => {
    wrapper = mount(
      <JsonForms
        data={data}
        schema={schema}
        uischema={uischema}
        renderers={antdRenderers}
      />,
    );
    expect(wrapper.find(SliderControl).length).toBeTruthy();
    const input = wrapper.find(Slider).first();
    expect(input.props().disabled).toBeFalsy();
  });

  it('should render id and input id', () => {
    const core = initCore(schema, uischema, data);
    wrapper = mount(
      <JsonFormsStateProvider initState={{ renderers: antdRenderers, core }}>
        <SliderControl
          schema={schema}
          uischema={uischema}
          id='#/properties/foo'
        />
      </JsonFormsStateProvider>,
    );
    const divs = wrapper.find('div');
    // id
    expect(divs.find((d: any) => d.id === '#/properties/foo')).toBeDefined();
    // input id
    expect(
      divs.find((d: any) => d.id === '#/properties/foo-input'),
    ).toBeDefined();
  });

  it('should be hideable', () => {
    const jsonSchema: JsonSchema = {
      type: 'object',
      properties: {
        foo: {
          type: 'number',
          maximum: 10,
          minimum: 2,
          default: 6,
        },
      },
    };
    const core = initCore(schema, uischema, { foo: 5 });
    wrapper = mount(
      <JsonFormsStateProvider initState={{ renderers: antdRenderers, core }}>
        <SliderControl
          schema={jsonSchema}
          uischema={uischema}
          visible={false}
        />
      </JsonFormsStateProvider>,
    );

    const inputs = wrapper.find(Slider);
    expect(inputs.length).toBe(0);
  });
});
