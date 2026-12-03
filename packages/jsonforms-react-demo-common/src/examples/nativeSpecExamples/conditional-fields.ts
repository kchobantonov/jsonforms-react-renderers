import uischema from '@chobantonov/jsonforms-extended-spec/examples/conditional-fields/uischema.json';
import catalogs from '@chobantonov/jsonforms-extended-spec/examples/conditional-fields/translations.json';

// Preview the spec's pending direct-layout example while the consumed package
// remains 0.2.0. Reuse its authored detail rather than copying field definitions.
const authored = uischema.elements[1].elements[0].options.detail;
export const composed = {
  ...uischema,
  options: { conditionalFields: true },
  elements: [
    ...uischema.elements,
    { type: 'Category', label: 'Direct layout', elements: [authored] },
  ],
};

export const translations = {
  en: { ...catalogs.en, 'Direct layout.label': 'Direct layout' },
  bg: { ...catalogs.bg, 'Direct layout.label': 'Директно оформление' },
};
