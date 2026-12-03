import {
  composed as conditionalFields,
  translations as conditionalTranslations,
} from './nativeSpecExamples/conditional-fields';
import { examples as specExamples } from '@chobantonov/jsonforms-extended-spec/examples';
import { composed as buttonActions } from './nativeSpecExamples/button-actions';
import { composed as templateLayout } from './nativeSpecExamples/template-layout';
import { ExampleDescription } from '@jsonforms/examples';
import {
  ExampleWithTranslations,
  TranslationCatalogs,
  translatorFor,
} from '../locale/i18nCatalogs';
import { registerProjectExamples } from './registry';

export { translatorFor };

/** Prefix applied to a spec example's `name`, which is also its URL hash. */
export const SPEC_EXAMPLE_NAME_PREFIX = 'spec-';

/** Prefix applied to a spec example's visible label. */
export const SPEC_EXAMPLE_LABEL_PREFIX = 'Spec: ';

const specExampleNames = new Set<string>();

export const isSpecExample = (name: string): boolean =>
  specExampleNames.has(name);

type SpecExampleInput = Omit<
  ExampleDescription,
  'name' | 'label' | 'schema' | 'uischema' | 'data'
> & {
  schema?: ExampleDescription['schema'];
  uischema?: ExampleDescription['uischema'];
  data?: unknown;
  /** Folder name, without the prefix. */
  id: string;
  /** Human-readable name, without the prefix. */
  label: string;
  /** Contents of `translations.json`, if the example has one. */
  translations?: TranslationCatalogs;
  /** Locale to bind the translator to. Defaults to `en`. */
  locale?: string;
};

/**
 * Registers a fixture from @chobantonov/jsonforms-extended-spec.
 *
 * Prefixing name and label keeps spec examples identifiable in the demo's
 * example list, the same way official JSON Forms examples are prefixed.
 */
const registerSpecExamples = (examples: SpecExampleInput[]): void => {
  const described = examples.map(
    ({ id, label, translations, locale = 'en', ...rest }) => {
      const name = `${SPEC_EXAMPLE_NAME_PREFIX}${id}`;
      specExampleNames.add(name);
      return {
        ...rest,
        name,
        label: `${SPEC_EXAMPLE_LABEL_PREFIX}${label}`,
        ...(translations
          ? {
              i18n: {
                locale,
                translate: translatorFor(translations, locale),
              },
              // Kept beside `i18n` so the demo can show the catalogs in its
              // Internationalization editor and rebuild `translate` when the
              // locale changes. `i18n.translate` is a function, so it
              // serializes to nothing.
              translations,
            }
          : {}),
      } as ExampleWithTranslations;
    },
  );
  registerProjectExamples(described);
};

// Optional native demonstrations augment known fixtures; catalog discovery never
// depends on an enhancement being registered here.
const nativeUiSchemas: Record<string, ExampleDescription['uischema']> = {
  'button-actions': buttonActions,
  'conditional-fields': conditionalFields,
  'template-layout': templateLayout,
};
registerSpecExamples(
  specExamples.map(
    ({ id, title, hostRequirements: _hostRequirements, ...fixture }) => ({
      ...fixture,
      id,
      label: title,
      translations:
        id === 'conditional-fields'
          ? conditionalTranslations
          : fixture.translations,
      uischema:
        nativeUiSchemas[id] ??
        (fixture['dynamic-uischema'] as
          | ExampleDescription['uischema']
          | undefined) ??
        fixture.uischema,
    }),
  ),
);
