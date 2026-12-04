import cloneDeepWith from 'lodash/cloneDeepWith';
import isPlainObject from 'lodash/isPlainObject';
import type { FormElement, FormElementState } from './element';

/** Copy mutable inputs while preserving opaque services and capability identities. */
export function cloneElementDefaults<T>(value: T): T {
  return cloneDeepWith(value, (item) =>
    item !== null &&
    typeof item === 'object' &&
    !Array.isArray(item) &&
    !isPlainObject(item)
      ? item
      : undefined,
  );
}

export interface FormElementDefinitionOptions<T = FormElementState> {
  defaults?: Partial<T>;
}

/** Every tag needs its own constructor, even when it uses the same renderer. */
export function registerFormElement(
  Element: { new (): FormElement; observedAttributes?: readonly string[] },
  tagName: string,
  options: FormElementDefinitionOptions = {},
): CustomElementConstructor {
  const existing = customElements.get(tagName);
  if (existing) return existing;
  const defaults = cloneElementDefaults(options.defaults ?? {});
  const properties = new Set(
    (Element.observedAttributes ?? []).map((name) =>
      name.replace(/-([a-z])/g, (_, char) => char.toUpperCase()),
    ),
  );
  for (const name of Object.keys(defaults)) {
    if (!properties.has(name))
      throw new TypeError(`Unknown form property in defaults: ${name}`);
  }
  abstract class RegisteredFormElement extends Element {
    constructor() {
      super();
      this.initializeDefaults(defaults);
      for (const attribute of Element.observedAttributes ?? []) {
        const key = attribute.replace(/-([a-z])/g, (_, char) =>
          char.toUpperCase(),
        );
        if (!Object.prototype.hasOwnProperty.call(this, key)) continue;
        const value = (this as unknown as Record<string, unknown>)[key];
        delete (this as unknown as Record<string, unknown>)[key];
        this.setValue(key, value);
      }
    }
  }
  // The supplied constructor is concrete; FormElement's protected members are
  // abstract only in the shared type, so TypeScript cannot infer that here.
  const Constructor =
    RegisteredFormElement as unknown as CustomElementConstructor;
  customElements.define(tagName, Constructor);
  return Constructor;
}
