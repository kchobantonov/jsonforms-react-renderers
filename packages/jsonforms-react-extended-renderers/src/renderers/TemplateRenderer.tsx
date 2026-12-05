import { dynamicAuthoredElement } from '@chobantonov/jsonforms-react-renderer-common/dynamic/DynamicUiProvider';
import {
  LayoutProps,
  RankedTester,
  UISchemaElement,
  rankWith,
  uiTypeIs,
} from '@jsonforms/core';
import {
  JsonFormsDispatch,
  useJsonForms,
  withJsonFormsLayoutProps,
} from '@jsonforms/react';
import React from 'react';
import { useI18n } from '@chobantonov/jsonforms-react-renderer-common/locale/translate';
import type { ExtendedUISchemaElement } from '../core/uiSchema';

/**
 * Kept as an alias so existing imports still resolve; the type itself is the
 * project-wide one, since `name` belongs to every element rather than to
 * templates. See `core/uiSchema`.
 */
export type NamedElement = ExtendedUISchemaElement & {
  elements?: UISchemaElement[];
};
export type TemplateSlots = Record<string, UISchemaElement>;
export const TemplateSlotsContext = React.createContext<TemplateSlots>({});
const TemplateAncestry = React.createContext<
  | {
      form: ReturnType<typeof useJsonForms>['dispatch'];
      stack: ReadonlySet<string>;
    }
  | undefined
>(undefined);

export const hasTemplateName = (uischema: UISchemaElement): boolean =>
  typeof (uischema as NamedElement).name === 'string';

export const namedTemplateTester: RankedTester = rankWith(
  2,
  uiTypeIs('Template'),
);

export const TemplateRendererComponent = (props: LayoutProps) => {
  const context = useJsonForms();
  const t = useI18n();
  const ancestry = React.useContext(TemplateAncestry);
  const inherited = React.useContext(TemplateSlotsContext);
  const element = props.uischema as NamedElement;
  const resolved = React.useMemo(() => {
    const local = new Map<string, UISchemaElement>();
    const duplicates: string[] = [];
    for (const child of element.elements ?? []) {
      const name = (dynamicAuthoredElement(child) as NamedElement).name;
      if (typeof name !== 'string' || !name) continue;
      if (local.has(name)) duplicates.push(name);
      local.set(name, child);
    }
    return {
      slots: Object.fromEntries([...Object.entries(inherited), ...local]),
      duplicates,
    };
  }, [element.elements, inherited]);
  React.useEffect(() => {
    for (const name of resolved.duplicates)
      console.warn(
        `template.duplicateChildName: ${JSON.stringify(name)} at ${props.path || '<root>'}; the later child is used`,
      );
  }, [resolved.duplicates, props.path]);
  const matches = templateMatches(context.uischemas, element.name);
  const template = matches[0]?.uischema;
  const signature = JSON.stringify([props.path, element.name]);
  const cycle =
    ancestry &&
    ancestry.form === context.dispatch &&
    ancestry.stack.has(signature);
  const diagnostic = cycle
    ? 'template.cycle'
    : !template
      ? 'template.missing'
      : matches.length > 1
        ? 'template.duplicate'
        : undefined;
  const nextAncestry = React.useMemo(
    () => ({
      form: context.dispatch,
      stack: new Set([
        ...(ancestry && ancestry.form === context.dispatch
          ? ancestry.stack
          : []),
        signature,
      ]),
    }),
    [ancestry, context.dispatch, signature],
  );
  React.useEffect(() => {
    if (diagnostic)
      console.warn(
        `${diagnostic}: ${JSON.stringify(element.name)} at ${props.path || '<root>'}`,
      );
  }, [diagnostic, element.name, props.path]);
  if (!props.visible) return null;
  if (!template || cycle)
    return (
      <p role='status' data-template-diagnostic={diagnostic}>
        {t(cycle ? 'template.cycle' : 'template.missing')}
      </p>
    );
  return (
    <TemplateAncestry.Provider value={nextAncestry}>
      <TemplateSlotsContext.Provider value={resolved.slots}>
        <JsonFormsDispatch
          schema={props.schema}
          uischema={template}
          path={props.path}
          enabled={props.enabled}
          renderers={props.renderers}
          cells={props.cells}
        />
      </TemplateSlotsContext.Provider>
    </TemplateAncestry.Provider>
  );
};

export const TemplateRenderer = withJsonFormsLayoutProps(
  TemplateRendererComponent,
);

function templateMatches(
  entries: ReturnType<typeof useJsonForms>['uischemas'],
  name: unknown,
) {
  if (typeof name !== 'string' || !name) return [];
  return (
    entries?.filter(
      (entry) => (entry.uischema as NamedElement).name === name,
    ) ?? []
  );
}
