import type { ValidationMode } from '@jsonforms/core';
import { parseJson, type JsonInput } from './input';
import { cloneElementDefaults } from './registration';
import { createWebComponentFonts } from './fonts';

export type FormElementState = {
  external?: JsonInput;
  data?: JsonInput;
  schema?: JsonInput;
  uischema?: JsonInput;
  uischemas?: JsonInput;
  config?: JsonInput;
  readonly?: JsonInput;
  validationMode?: ValidationMode;
  locale?: string;
  translations?: JsonInput;
  additionalErrors?: JsonInput;
  dark?: JsonInput;
  mode?: JsonInput;
  rtl?: JsonInput;
  customStyle?: string;
  rendererSettings?: JsonInput;
};

export const formAttributes = [
  'data',
  'schema',
  'uischema',
  'uischemas',
  'config',
  'external',
  'readonly',
  'validation-mode',
  'locale',
  'translations',
  'additional-errors',
  'dark',
  'mode',
  'rtl',
  'custom-style',
  'renderer-settings',
];

export abstract class FormElement extends HTMLElement {
  protected abstract state: FormElementState;
  private registrationDefaults: FormElementState = {};
  private fonts?: ReturnType<typeof createWebComponentFonts>;

  protected syncFonts(namespace: string, baseCss = '') {
    if (!this.isConnected) return;
    this.fonts ??= createWebComponentFonts(namespace);
    this.fonts.update(
      this.ownerDocument,
      baseCss,
      this.state.customStyle ?? '',
    );
  }

  protected releaseFonts() {
    this.fonts?.dispose();
  }

  protected initializeDefaults(defaults: FormElementState) {
    this.registrationDefaults = cloneElementDefaults({
      ...this.state,
      ...defaults,
    });
    this.state = cloneElementDefaults(this.registrationDefaults);
  }

  protected resolveInputValue(name: string, value: JsonInput) {
    return value === undefined
      ? cloneElementDefaults(
          this.registrationDefaults[name as keyof FormElementState],
        )
      : value;
  }

  protected abstract setValue(name: string, value: JsonInput): void;
  protected readFormInput() {
    const schema = parseJson(this.state.schema);
    const data = parseJson(this.state.data);
    if (schema === undefined && data == null) return undefined;
    return { schema, data };
  }
  attributeChangedCallback(
    name: string,
    _oldValue: string,
    newValue: string | null,
  ) {
    this.setValue(name, newValue === null ? undefined : newValue);
  }

  set data(value: JsonInput) {
    this.setValue('data', value);
  }
  set schema(value: JsonInput) {
    this.setValue('schema', value);
  }
  set uischema(value: JsonInput) {
    this.setValue('uischema', value);
  }
  set uischemas(value: JsonInput) {
    this.setValue('uischemas', value);
  }
  /** Host-owned external values; JSON attributes and object properties are supported. */
  set external(value: JsonInput) {
    this.setValue('external', value);
  }
  get external() {
    return this.state.external;
  }
  set config(value: JsonInput) {
    this.setValue('config', value);
  }
  set readonly(value: JsonInput) {
    this.setValue('readonly', value);
  }
  set validationMode(value: ValidationMode) {
    this.setValue('validationMode', value);
  }
  set locale(value: string) {
    this.setValue('locale', value);
  }
  set translations(value: JsonInput) {
    this.setValue('translations', value);
  }
  set additionalErrors(value: JsonInput) {
    this.setValue('additionalErrors', value);
  }
  set dark(value: JsonInput) {
    this.setValue('dark', value);
  }
  set mode(value: JsonInput) {
    this.setValue('mode', value);
  }
  set rtl(value: JsonInput) {
    this.setValue('rtl', value);
  }
  set customStyle(value: string) {
    this.setValue('customStyle', value);
  }
  set rendererSettings(value: JsonInput) {
    this.setValue('rendererSettings', value);
  }
}
