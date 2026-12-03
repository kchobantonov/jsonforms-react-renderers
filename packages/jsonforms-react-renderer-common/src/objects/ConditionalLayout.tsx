import React from 'react';
import {
  type LayoutProps,
  type JsonFormsRendererRegistryEntry,
} from '@jsonforms/core';
import {
  JsonFormsDispatch,
  useJsonForms,
  withJsonFormsLayoutProps,
} from '@jsonforms/react';
import {
  conditionalFieldsEnabled,
  conditionalLayout,
  hasConditionalFields,
  useConditionalFields,
  ConditionalFieldsContext,
  ConditionalLayoutOwner,
} from './conditionalFields';

const layoutTypes = new Set([
  'VerticalLayout',
  'HorizontalLayout',
  'Group',
  'Categorization',
]);

/** Project at an object-context entry, then delegate to the native layout.
 * Preserve UI identity when the owning object Control has already decided the
 * presentation; its error and additional-property regions use that identity. */
function ConditionalLayout(props: LayoutProps) {
  const context = useJsonForms();
  const owner = React.useContext(ConditionalLayoutOwner);
  const path = props.path ?? '';
  const enabled =
    !(owner?.path === path && owner.form === context.dispatch) &&
    conditionalFieldsEnabled(props.uischema, props.config);
  const conditional = useConditionalFields(
    props.schema,
    context.core?.schema ?? props.schema,
    props.data,
    { options: { conditionalFields: enabled } },
    props.config,
  );
  const uischema = React.useMemo(
    () =>
      conditionalLayout(props.uischema, conditional.schema, conditional.known),
    [props.uischema, conditional.schema, conditional.known],
  );
  const projection = React.useMemo(
    () =>
      enabled
        ? {
            form: context.dispatch,
            source: props.schema,
            projection: conditional,
          }
        : undefined,
    [enabled, context.dispatch, props.schema, conditional],
  );
  const layoutOwner = React.useMemo(
    () => ({ path, form: context.dispatch }),
    [path, context.dispatch],
  );
  const delegate = React.useMemo(() => {
    let rank = -1;
    let selected: JsonFormsRendererRegistryEntry | undefined;
    for (const entry of props.renderers ?? context.renderers ?? []) {
      if (entry.renderer === conditionalLayoutRendererEntry.renderer) continue;
      const candidate = entry.tester(uischema, conditional.schema, {
        rootSchema: context.core?.schema ?? props.schema,
        config: props.config,
      });
      if (candidate > rank) {
        rank = candidate;
        selected = entry;
      }
    }
    return selected;
  }, [
    props.renderers,
    context.renderers,
    context.core?.schema,
    props.schema,
    props.config,
    uischema,
    conditional.schema,
  ]);
  if (!props.visible) return null;
  return (
    <ConditionalLayoutOwner.Provider value={layoutOwner}>
      <ConditionalFieldsContext.Provider value={projection}>
        {conditional.diagnostics.map((message) => (
          <div key={message} role='alert'>
            {message}
          </div>
        ))}
        {delegate ? (
          <delegate.renderer
            {...props}
            schema={conditional.schema}
            uischema={uischema}
          />
        ) : (
          <JsonFormsDispatch
            {...props}
            schema={conditional.schema}
            uischema={uischema}
            renderers={(props.renderers ?? context.renderers ?? []).filter(
              (entry) =>
                entry.renderer !== conditionalLayoutRendererEntry.renderer,
            )}
          />
        )}
      </ConditionalFieldsContext.Provider>
    </ConditionalLayoutOwner.Provider>
  );
}

export const conditionalLayoutRendererEntry: JsonFormsRendererRegistryEntry = {
  tester: (ui, schema) =>
    layoutTypes.has(ui.type) &&
    (schema.type === undefined ||
      schema.type === 'object' ||
      (Array.isArray(schema.type) && schema.type.includes('object'))) &&
    hasConditionalFields(schema)
      ? Number.MAX_SAFE_INTEGER - 1
      : -1,
  renderer: withJsonFormsLayoutProps(ConditionalLayout),
};
