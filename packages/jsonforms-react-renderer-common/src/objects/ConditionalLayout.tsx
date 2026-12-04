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
  authoredConditionalSchema,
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
  'TemplateLayout',
  'Template',
  'Slot',
]);

function selectDelegate(
  props: LayoutProps,
  context: ReturnType<typeof useJsonForms>,
  schema: LayoutProps['schema'],
  uischema: LayoutProps['uischema'],
) {
  let rank = -1;
  let selected: JsonFormsRendererRegistryEntry | undefined;
  for (const entry of props.renderers ?? context.renderers ?? []) {
    if (entry.renderer === conditionalLayoutRendererEntry.renderer) continue;
    const candidate = entry.tester(uischema, schema, {
      rootSchema: context.core?.schema ?? props.schema,
      config: props.config,
    });
    if (candidate > rank) {
      rank = candidate;
      selected = entry;
    }
  }
  return selected;
}

function renderDelegate(
  props: LayoutProps,
  delegate: JsonFormsRendererRegistryEntry | undefined,
  schema: LayoutProps['schema'],
  uischema: LayoutProps['uischema'],
  fallback: JsonFormsRendererRegistryEntry[],
) {
  return delegate ? (
    <delegate.renderer {...props} schema={schema} uischema={uischema} />
  ) : (
    <JsonFormsDispatch
      {...props}
      schema={schema}
      uischema={uischema}
      renderers={fallback.filter(
        (entry) => entry.renderer !== conditionalLayoutRendererEntry.renderer,
      )}
    />
  );
}
function ownsLayout(
  owner: React.ContextType<typeof ConditionalLayoutOwner>,
  path: string,
  form: ReturnType<typeof useJsonForms>['dispatch'],
): boolean {
  return owner?.path === path && owner.form === form;
}
function layoutProjectionEnabled(
  owned: boolean,
  inherited: React.ContextType<typeof ConditionalFieldsContext>,
  enabled: boolean,
): boolean {
  return owned ? Boolean(inherited) : enabled;
}
/** Project at an object-context entry, then delegate to the native layout.
 * Preserve UI identity when the owning object Control has already decided the
 * presentation; its error and additional-property regions use that identity. */
function ConditionalLayout(props: LayoutProps) {
  const context = useJsonForms();
  const owner = React.useContext(ConditionalLayoutOwner);
  const inherited = React.useContext(ConditionalFieldsContext);
  const path = props.path ?? '';
  const owned = ownsLayout(owner, path, context.dispatch);
  const enabled =
    !owned && conditionalFieldsEnabled(props.uischema, props.config);
  const conditional = useConditionalFields(
    props.schema,
    context.core?.schema ?? props.schema,
    props.data,
    {
      options: {
        conditionalFields: layoutProjectionEnabled(owned, inherited, enabled),
      },
    },
    props.config,
    path,
  );
  const uischema = React.useMemo(
    () =>
      conditionalLayout(props.uischema, conditional.schema, conditional.known),
    [props.uischema, conditional.schema, conditional.known],
  );
  const projection = React.useMemo(
    () =>
      owned
        ? inherited
        : enabled
          ? {
              form: context.dispatch,
              path,
              source: props.schema,
              projection: conditional,
            }
          : undefined,
    [
      owned,
      inherited,
      enabled,
      context.dispatch,
      path,
      props.schema,
      conditional,
    ],
  );
  const layoutOwner = React.useMemo(
    () => ({ path, form: context.dispatch }),
    [path, context.dispatch],
  );
  const delegate = React.useMemo(
    () => selectDelegate(props, context, conditional.schema, uischema),
    [
      props.renderers,
      context.renderers,
      context.core?.schema,
      props.schema,
      props.config,
      uischema,
      conditional.schema,
    ],
  );
  if (!props.visible) return null;
  return (
    <ConditionalLayoutOwner.Provider value={layoutOwner}>
      <ConditionalFieldsContext.Provider value={projection}>
        {conditional.diagnostics.map((message) => (
          <div key={message} role='alert'>
            {message}
          </div>
        ))}
        {renderDelegate(
          props,
          delegate,
          conditional.schema,
          uischema,
          props.renderers ?? context.renderers ?? [],
        )}
      </ConditionalFieldsContext.Provider>
    </ConditionalLayoutOwner.Provider>
  );
}

// Restore the schema before renderer selection for same-object Controls. Object
// field renderers can reuse the inherited presentation; code/custom editors see
// the authored schema without needing to know about conditional projection.
function ConditionalBoundary(props: LayoutProps) {
  const context = useJsonForms();
  const control = props.uischema.type === 'Control';
  const schema = authoredConditionalSchema(props.schema);
  const delegate = React.useMemo(
    () =>
      control
        ? selectDelegate(props, context, schema, props.uischema)
        : undefined,
    [
      control,
      props.renderers,
      context.renderers,
      context.core?.schema,
      props.schema,
      props.config,
      props.uischema,
      schema,
    ],
  );
  if (!control) return <ConditionalLayout {...props} />;
  return renderDelegate(
    props,
    delegate,
    schema,
    props.uischema,
    props.renderers ?? context.renderers ?? [],
  );
}

function objectLayoutSchema(schema: LayoutProps['schema']): boolean {
  return (
    schema.type === undefined ||
    schema.type === 'object' ||
    (Array.isArray(schema.type) && schema.type.includes('object'))
  );
}
function sameObjectControl(ui: LayoutProps['uischema']): boolean {
  return (
    ui.type === 'Control' &&
    ['#', ''].includes((ui as { scope?: string }).scope ?? 'missing')
  );
}
export const conditionalLayoutRendererEntry: JsonFormsRendererRegistryEntry = {
  tester: (ui, schema, context) => {
    const root = context?.rootSchema ?? schema;
    const rank = Number.MAX_SAFE_INTEGER - 1;
    if (sameObjectControl(ui) && authoredConditionalSchema(schema) !== schema)
      return rank;
    if (
      !sameObjectControl(ui) &&
      !(layoutTypes.has(ui.type) && objectLayoutSchema(schema))
    )
      return -1;
    return hasConditionalFields(schema, undefined, root) ? rank : -1;
  },
  renderer: withJsonFormsLayoutProps(ConditionalBoundary),
};
