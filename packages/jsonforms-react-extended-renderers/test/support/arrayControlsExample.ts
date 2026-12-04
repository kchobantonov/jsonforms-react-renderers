import type { UISchemaElement } from '@jsonforms/core';
import uischema from '@chobantonov/jsonforms-extended-spec/examples/array-controls/uischema.json';

/** Mount only the presentation under test, without retaining a previously visited panel. */
export const arrayControlsUiSchema = (initial?: string) =>
  initial === undefined
    ? uischema
    : {
        ...uischema,
        elements: uischema.elements.map((element: UISchemaElement) =>
          element.type === 'Categorization'
            ? { ...element, options: { ...element.options, initial } }
            : element,
        ),
      };
