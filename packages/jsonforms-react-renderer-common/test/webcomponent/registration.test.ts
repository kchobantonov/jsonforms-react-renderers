import {
  FormElement,
  formAttributes,
  type FormElementState,
} from '../../src/webcomponent/element';
import { registerFormElement } from '../../src/webcomponent/registration';

class TestForm extends FormElement {
  static observedAttributes = formAttributes;
  protected state: FormElementState = { locale: 'en', readonly: false };
  protected setValue(name: string, value: unknown) {
    const key = name.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
    this.state = { ...this.state, [key]: this.resolveInputValue(key, value) };
  }
  get inputs() {
    return this.state;
  }
}

let sequence = 0;
const tag = () => `test-form-defaults-${++sequence}`;

describe('custom element registration defaults', () => {
  it('defines independent constructors and keeps the first registration of a tag', () => {
    const firstTag = tag();
    const first = registerFormElement(TestForm, firstTag, {
      defaults: { locale: 'bg' },
    });
    const second = registerFormElement(TestForm, tag(), {
      defaults: { locale: 'de' },
    });
    expect(first).not.toBe(second);
    expect(
      registerFormElement(TestForm, firstTag, { defaults: { locale: 'fr' } }),
    ).toBe(first);
    expect((new first() as TestForm).inputs.locale).toBe('bg');
    expect((new second() as TestForm).inputs.locale).toBe('de');
  });

  it('snapshots defaults and isolates mutable values while preserving opaque services', () => {
    class Service {}
    const service = new Service();
    const capability = Symbol('trusted');
    const callback = () => undefined;
    const defaults = {
      data: { nested: ['Ada'] },
      config: { service, callback, [capability]: true },
    };
    const Constructor = registerFormElement(TestForm, tag(), { defaults });
    defaults.data.nested.push('Changed after definition');
    const first = new Constructor() as TestForm;
    const second = new Constructor() as TestForm;
    (first.inputs.data as { nested: string[] }).nested.push(
      'Changed in first form',
    );
    expect(second.inputs.data).toEqual({ nested: ['Ada'] });
    expect(first.inputs.config).toMatchObject({
      service,
      callback,
      [capability]: true,
    });
    expect((first.inputs.config as typeof defaults.config).service).toBe(
      service,
    );
    expect((first.inputs.config as typeof defaults.config).callback).toBe(
      callback,
    );
  });

  it('restores defaults after removing attributes or assigning undefined, without replacing explicit null/false', () => {
    const Constructor = registerFormElement(TestForm, tag(), {
      defaults: { locale: 'bg', readonly: true, data: { name: 'Ada' } },
    });
    const form = new Constructor() as TestForm;
    form.setAttribute('locale', 'en');
    expect(form.inputs.locale).toBe('en');
    form.removeAttribute('locale');
    expect(form.inputs.locale).toBe('bg');
    form.locale = 'de';
    Reflect.set(form, 'locale', undefined);
    expect(form.inputs.locale).toBe('bg');
    form.readonly = false;
    form.data = null;
    expect(form.inputs.readonly).toBe(false);
    expect(form.inputs.data).toBeNull();
    form.data = undefined;
    expect(form.inputs.data).toEqual({ name: 'Ada' });
  });

  it('rejects unsupported defaults before registering the tag', () => {
    const name = tag();
    expect(() =>
      registerFormElement(TestForm, name, {
        defaults: { misspelledLocale: 'bg' } as FormElementState,
      }),
    ).toThrow('Unknown form property');
    expect(customElements.get(name)).toBeUndefined();
  });

  it('preserves properties assigned before the custom element is upgraded', () => {
    const name = tag();
    const form = document.createElement(name);
    Reflect.set(form, 'locale', 'de');
    Reflect.set(form, 'data', { name: 'Before upgrade' });
    registerFormElement(TestForm, name, {
      defaults: { locale: 'bg', data: { name: 'Default' } },
    });
    customElements.upgrade(form);
    expect((form as TestForm).inputs.locale).toBe('de');
    expect((form as TestForm).inputs.data).toEqual({ name: 'Before upgrade' });
    expect(Object.hasOwn(form, 'locale')).toBe(false);
  });
});
