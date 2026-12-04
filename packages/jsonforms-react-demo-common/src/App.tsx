import { useDemoNavigation, routeFromLocation } from './app/useDemoNavigation';
import { useDemoPreferences } from './app/useDemoPreferences';
import type { JsonFormsInitStateProps } from '@jsonforms/react';
import { isSpecExample, isPrefixedOfficialExample } from './examples';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  createFormsAjv,
  createAjvErrorTranslator,
  ActionEvent,
} from '@chobantonov/jsonforms-react-extended-renderers';
import {
  createAdditionalErrorStore,
  type AdditionalErrorStore,
} from '@chobantonov/jsonforms-react-renderer-common/validation/additionalErrors';
import { ajvLocalizers } from '@chobantonov/jsonforms-react-extended-renderers/ajv-localizers';
import {
  type JsonFormsI18nState,
  JsonFormsCellRendererRegistryEntry,
  JsonFormsRendererRegistryEntry,
  ValidationMode,
} from '@jsonforms/core';
import { ExampleDescription } from '@jsonforms/examples';
import {
  TranslationCatalogs,
  exampleTranslations,
  i18nEditorValue,
  translatorFor,
} from './locale/i18nCatalogs';

import { applyDemoHostAction } from './app/demoHostActions';
import { DemoFormPanel } from './app/DemoFormPanel';
import { DemoHome } from './app/DemoHome';
import { useMonacoSchema } from './app/useMonacoSchema';
import { useDocumentChrome } from './app/useDemoChrome';
import { DemoWorkspace } from './app/DemoWorkspace';
import { DemoSettingsPanel } from './app/DemoSettings';
import { ExternalEditor } from './app/ExternalEditor';
import { EditorModels, stringifyEditorValue } from './app/editorModels';
import { DemoLayout, DemoSettingsStorage } from './app/demoPreferences';
import './App.css';

export * from './app/types';
import type { DemoShell, DemoUi, ProviderSettingsProps } from './app/types';

type AppProps = {
  brand: string;
  rendererName: string;
  logoSrc?: string;
  examples: ExampleDescription[];
  cells: JsonFormsCellRendererRegistryEntry[];
  renderers: JsonFormsRendererRegistryEntry[];
  webComponentTag?: string;
  Wrapper?: React.JSXElementConstructor<any>;
  Shell?: DemoShell;
  Ui?: DemoUi;
  ProviderSettings?: React.ComponentType<ProviderSettingsProps>;
  initialProviderSettings?: Record<string, any>;
  initialLayout?: DemoLayout;
  settingsStorage?: DemoSettingsStorage | null;
  settingsStorageKey?: string;
};

type Action = {
  label: string;
  apply: any;
};

const getProps = (
  example: ExampleDescription,
  cells: JsonFormsCellRendererRegistryEntry[],
  renderers: JsonFormsRendererRegistryEntry[],
) => ({
  schema: example.schema,
  uischema: example.uischema,
  data: example.data,
  config: example.config,
  uischemas: example.uischemas,
  cells,
  renderers,
  i18n: example.i18n,
});

function editorModelsFor(example: ExampleDescription): EditorModels {
  return {
    data: stringifyEditorValue(example.data),
    schema: stringifyEditorValue(example.schema),
    uischema: stringifyEditorValue(example.uischema),
    uischemas: stringifyEditorValue(example.uischemas),
    i18n: stringifyEditorValue(i18nEditorValue(example)),
    config: stringifyEditorValue(example.config),
  };
}

const useSystemDark = () => {
  const [systemDark, setSystemDark] = useState(false);

  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const update = (event: MediaQueryList | MediaQueryListEvent) =>
      setSystemDark(event.matches);
    update(query);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  return systemDark;
};

export { WebComponentHost } from './app/WebComponentHost';
export { defaultDemoUi } from './app/defaultUi';
export { DefaultDemoShell } from './app/DefaultDemoShell';
import { defaultDemoUi } from './app/defaultUi';
import { DefaultDemoShell } from './app/DefaultDemoShell';

/**
 * The validator the spec examples are written against.
 *
 * One instance for the whole demo: Ajv caches compiled schemas, and a fresh
 * one per render would recompile on every keystroke.
 *
 * The `temporal-controls` fixture needs it specifically. Its `$data` bound is
 * rejected by JSON Forms' plain `createAjv()` at **compile** time - "formatMinimum
 * value must be [\"string\"]" - which is thrown inside `coreReducer` while the
 * store initialises, so the whole demo fails to mount rather than the one
 * example misbehaving.
 */
/**
 * What the validator is told about the form's language.
 *
 * A module-level cell rather than a prop, because `demoAjv` is created once
 * (Ajv caches compiled schemas, and a fresh instance per render would
 * recompile on every keystroke) while the locale changes many times. The
 * factory reads it through a getter at validation time, so a locale switch
 * needs no new validator - and JSON Forms revalidates on an i18n change, so
 * the messages follow immediately.
 */
let demoI18n: JsonFormsI18nState | undefined;

/**
 * Whether the example on screen has granted script evaluation.
 *
 * Same arrangement as `demoI18n`, and for the same reason: the permission is a
 * property of a *form's* config, and one validator serves every example. Read
 * when a schema compiles, which is after this is assigned below.
 */
let demoAllowScriptEvaluation = false;

const demoAjv = createFormsAjv({
  i18n: () => demoI18n,
  allowScriptEvaluation: () => demoAllowScriptEvaluation,
  /*
    Deliberately **not** `localizers`. Ajv's own messages are localized at
    render time instead, through `demoErrorTranslator` below: core does not
    revalidate when the locale changes, so translating during validation would
    leave the previous language on screen until the data happened to change.
  */
});

/**
 * Ajv's own wording, localized when an error is rendered.
 *
 * The demo carries every language `ajv-i18n` ships, being an application
 * rather than a distributable; a shipped bundle should pass only what it
 * ships. Reads the locale through the same cell as the validator.
 */
const demoErrorTranslator = createAjvErrorTranslator(
  ajvLocalizers,
  () => demoI18n?.locale,
);

const App = ({
  brand,
  rendererName,
  logoSrc,
  examples,
  cells,
  renderers,
  webComponentTag,
  ProviderSettings,
  initialProviderSettings = {},
  initialLayout = 'default',
  settingsStorage,
  settingsStorageKey,
  Wrapper,
  Shell = DefaultDemoShell,
  Ui = defaultDemoUi,
}: AppProps) => {
  const {
    mode,
    setMode,
    locale,
    setLocale,
    layout,
    setLayout,
    rendererSettings,
    setRendererSettings,
  } = useDemoPreferences({
    rendererName,
    initialLayout,
    initialProviderSettings,
    settingsStorage,
    settingsStorageKey,
  });
  const [initialRoute] = useState(() => routeFromLocation(examples));
  const [exampleProps, setExampleProps] = useState<JsonFormsInitStateProps>(
    () => getProps(examples[initialRoute.index], cells, renderers),
  );
  const [models, setModels] = useState(() =>
    editorModelsFor(examples[initialRoute.index]),
  );
  useMonacoSchema(models.schema);

  const [search, setSearch] = useState('');
  const [exampleSource, setExampleSource] = useState(() =>
    examples.some((e) => isSpecExample(e.name)) ? 'spec' : 'all',
  );
  const ExampleSourceSelect = Ui.Select;
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [formModeOverride, setFormModeOverride] = useState<'light' | 'dark'>();
  const [formLocaleOverride, setFormLocaleOverride] = useState<string>();
  const [rtl, setRtl] = useState(false);
  // Catalogs live outside `exampleProps.i18n` because `translate` is a function:
  // it cannot be serialized for the editor, and it cannot follow the locale
  // switcher. Holding the raw catalogs lets both work.
  const [translations, setTranslations] = useState<
    TranslationCatalogs | undefined
  >(() => exampleTranslations(examples[initialRoute.index]));
  const [validationMode, setValidationMode] =
    useState<ValidationMode>('ValidateAndShow');
  const [configOptions, setConfigOptions] = useState<Record<string, any>>({
    restrict: true,
  });
  const [errors, setErrors] = useState<any[]>([]);
  const systemDark = useSystemDark();

  const [external, setExternalState] = useState<Record<string, unknown>>(
    () => ({
      settings: structuredClone(
        (examples[initialRoute.index] as any).configuration?.data ?? {},
      ),
    }),
  );
  const [externalDraft, setExternalDraft] = useState(() =>
    JSON.stringify(external, null, 2),
  );
  const setExternal = (value: Record<string, unknown>) => {
    setExternalState(value);
    setExternalDraft(JSON.stringify(value, null, 2));
  };
  const dark = mode === 'dark' || (mode === 'system' && systemDark);
  const formDark = formModeOverride ? formModeOverride === 'dark' : dark;
  const formMode = formModeOverride ?? mode;
  const formLocale = formLocaleOverride ?? locale;
  useDocumentChrome(dark, mode, rtl);

  const loadExample = useCallback(
    (index: number) => {
      const example = examples[index];
      const nextExternal = {
        settings: structuredClone((example as any).configuration?.data ?? {}),
      };
      setExternalState(nextExternal);
      setExternalDraft(JSON.stringify(nextExternal, null, 2));
      setFormModeOverride(undefined);
      setFormLocaleOverride(undefined);
      setExampleProps(getProps(example, cells, renderers));
      setTranslations(exampleTranslations(example));
      setModels(editorModelsFor(example));
    },
    [cells, examples, renderers],
  );

  const {
    currentIndex,
    currentExample,
    isHome,
    activeTab,
    sidebarOpen,
    formOnly,
    useWebComponent,
    readonly,
    goHome,
    changeExample,
    changeActiveTab,
    changeReadonly,
    toggleSidebar,
    toggleFormOnly,
    toggleWebComponent,
  } = useDemoNavigation(examples, initialRoute, loadExample, layout);
  const actions: Action[] = currentExample.actions ?? [];
  const filteredExamples = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return examples
      .filter(
        (example) =>
          (exampleSource === 'all' ||
            (exampleSource === 'spec'
              ? isSpecExample(example.name)
              : isPrefixedOfficialExample(example.name))) &&
          example.label.toLowerCase().includes(needle),
      )
      .map(({ name, label }) => ({ name, label }));
  }, [examples, search, exampleSource]);

  const jsonFormsProps = useMemo(
    () => ({
      ...exampleProps,
      config: {
        ...exampleProps.config,
        ...configOptions,
      },
      readonly,
      validationMode,
      i18n: {
        ...(translations
          ? {
              locale: formLocale,
              translate: translatorFor(translations, formLocale),
            }
          : { ...exampleProps.i18n, locale: formLocale }),
        translateError: demoErrorTranslator,
      },
    }),
    [
      configOptions,
      exampleProps,
      formLocale,
      readonly,
      translations,
      validationMode,
    ],
  );

  /*
    Errors that are not the schema's: what a renderer publishes - the Monaco
    editor, when `propagateErrors` is on - and what the demo's `reportServer`
    action publishes to stand in for a rejected submit.

    One store per mounted demo, because it is delivered through middleware and
    a middleware belongs to one form.
  */
  const errorStore = useRef(createAdditionalErrorStore()).current;

  const setConfigOption = (key: string, value: unknown) =>
    setConfigOptions((current) => ({ ...current, [key]: value }));

  /**
   * What the form is actually using for an option.
   *
   * The example's own `config` is merged *under* these toggles, so an option
   * the example sets is in effect until the user touches the corresponding
   * switch. Reading only `configOptions` made a toggle sit at off while the
   * behaviour it names was on - and flipping it twice was the only way to make
   * the two agree.
   */
  /*
    The keyword list needs the same fallback for the same reason - an example
    that ships `filterErrorKeywordsBeforeTouch` would otherwise show an empty
    box while the form filtered on it.
  */
  const effectiveConfigOption = (key: string): boolean =>
    Boolean(
      configOptions[key] ??
      (exampleProps.config as Record<string, unknown> | undefined)?.[key],
    );

  const setData = useCallback((data: unknown) => {
    setExampleProps((oldProps) => ({ ...oldProps, data }));
    setModels((oldModels) => ({
      ...oldModels,
      data: stringifyEditorValue(data),
    }));
  }, []);

  /*
    The host's side of section 14's action path.

    A Button hands over an `ActionEvent` and awaits the result; what the
    command means is the application's business, not the renderer's. This
    host handles locale and theme commands within the form. `setLocale` uses
    `{ "locale": "bg" }`; the portable Job example uses `changeLang`
    with `{ "lang": "bg" }` and `toggleMode`.
  */
  const handleAction = useCallback(
    async (event: ActionEvent, store: AdditionalErrorStore) => {
      if (
        applyDemoHostAction(event.action, event.params, {
          setLocale: setFormLocaleOverride,
          toggleMode: () => setFormModeOverride(formDark ? 'light' : 'dark'),
        })
      ) {
        return;
      }
      /*
      A deliberately slow command, so the button-actions example can show what
      section 14 asks for: pending covers the whole promise, and a second
      press while it is outstanding is refused.
    */
      if (event.action === 'slowExample') {
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }
      /*
      Stands in for a submit the server rejected. A real host would publish
      whatever came back from it; the shape is the same, and so is everything
      after: the errors appear under the named fields, and each clears when
      that field is edited.
    */
      if (event.action === 'reportServer') {
        const reported = (event.params as { errors?: unknown } | undefined)
          ?.errors;
        store.publish(
          'server',
          Array.isArray(reported) ? (reported as never[]) : [],
        );
        return;
      }
      if (event.action === 'clearServer') {
        store.clear('server');
        return;
      }
      setErrors((oldErrors) => [
        ...oldErrors,
        { message: `Action handled: ${event.label}` },
      ]);
    },
    [formDark],
  );

  const renderForm = () => (
    <DemoFormPanel
      jsonFormsProps={jsonFormsProps}
      configuration={
        (
          currentExample as typeof currentExample & {
            configuration?: JsonFormsInitStateProps;
          }
        ).configuration
      }
      external={external}
      setExternal={setExternal}
      formKey={currentIndex}
      ajv={demoAjv}
      errorStore={errorStore}
      onAction={handleAction}
      setData={setData}
      setErrors={setErrors}
      Wrapper={Wrapper}
      webComponentTag={webComponentTag}
      useWebComponent={useWebComponent}
      dark={formDark}
      mode={formMode}
      formThemeOverride={formModeOverride !== undefined}
      rtl={rtl}
      locale={formLocale}
      validationMode={validationMode}
      rendererSettings={rendererSettings}
      onFormContext={(i18n, allowScriptEvaluation) => {
        demoI18n = i18n;
        demoAllowScriptEvaluation = allowScriptEvaluation;
      }}
    />
  );

  const settings = (
    <DemoSettingsPanel
      Ui={Ui}
      ProviderSettings={ProviderSettings}
      mode={mode}
      setMode={setMode}
      rtl={rtl}
      setRtl={setRtl}
      locale={locale}
      setLocale={setLocale}
      validationMode={validationMode}
      setValidationMode={setValidationMode}
      layout={layout}
      setLayout={setLayout}
      readonly={readonly}
      changeReadonly={changeReadonly}
      configOptions={configOptions}
      setConfigOption={setConfigOption}
      effectiveConfigOption={effectiveConfigOption}
      rendererSettings={rendererSettings}
      setRendererSettings={setRendererSettings}
      dark={dark}
      exampleConfig={exampleProps.config as Record<string, unknown> | undefined}
    />
  );

  const content = isHome ? (
    <DemoHome
      Ui={Ui}
      brand={brand}
      rendererName={rendererName}
      logoSrc={logoSrc}
      examples={examples}
      changeExample={changeExample}
    />
  ) : (
    <DemoWorkspace
      externalEditor={
        (currentExample as any).configuration ? (
          <ExternalEditor
            Ui={Ui}
            onReload={() =>
              setExternal({
                settings: structuredClone(
                  (currentExample as any).configuration.data,
                ),
              })
            }
            dark={dark}
            value={externalDraft}
            locale={formLocale}
            onChange={(text, parsed) => {
              setExternalDraft(text);
              if (parsed) setExternalState(parsed);
            }}
          />
        ) : undefined
      }
      Ui={Ui}
      currentExample={currentExample}
      actions={actions}
      setExampleProps={setExampleProps}
      activeTab={activeTab}
      changeActiveTab={changeActiveTab}
      layout={layout}
      formOnly={formOnly}
      errors={errors}
      models={models}
      setModels={setModels}
      setTranslations={setTranslations}
      dark={dark}
      formDark={formDark}
      formThemeOverride={formModeOverride !== undefined}
      setData={setData}
      renderForm={renderForm}
    />
  );

  return (
    <Shell
      brand={brand}
      rendererName={rendererName}
      logoSrc={logoSrc}
      dark={dark}
      rtl={rtl}
      isHome={isHome}
      formOnly={formOnly}
      sidebarOpen={sidebarOpen}
      settingsOpen={settingsOpen}
      useWebComponent={useWebComponent}
      webComponentAvailable={Boolean(webComponentTag)}
      exampleFilter={
        <ExampleSourceSelect
          label='Example source'
          value={exampleSource}
          options={[
            { value: 'spec', label: 'Spec examples' },
            { value: 'jsonforms', label: 'JSON Forms originals' },
            { value: 'all', label: 'All examples' },
          ]}
          onChange={setExampleSource}
        />
      }
      search={search}
      examples={filteredExamples}
      currentExampleName={isHome ? undefined : currentExample.name}
      settings={settings}
      onHome={goHome}
      onSelectExample={changeExample}
      onSearch={setSearch}
      onToggleSidebar={toggleSidebar}
      onToggleFormOnly={toggleFormOnly}
      onToggleWebComponent={toggleWebComponent}
      onOpenSettings={() => setSettingsOpen(true)}
      onCloseSettings={() => setSettingsOpen(false)}
    >
      {content}
    </Shell>
  );
};

export default App;
