import { isOmittedTemplateChild } from '@chobantonov/jsonforms-react-renderer-common/layout/layoutIdentity';
import {
  useDynamicElements,
  useDynamicExternal,
} from '@chobantonov/jsonforms-react-renderer-common/dynamic/DynamicUiProvider';
import {
  Actions,
  JsonSchema,
  LayoutProps,
  RankedTester,
  Translator,
  and,
  rankWith,
  uiTypeIs,
} from '@jsonforms/core';
import {
  JsonFormsDispatch,
  useJsonForms,
  withJsonFormsLayoutProps,
} from '@jsonforms/react';
import React, { useCallback, useEffect, useMemo } from 'react';
import type { ExtendedUISchemaElement } from '../core/uiSchema';
import { useNamedChildren } from '../util/childNames';
import { buildFormContext, type FormContext } from '../util/formContext';
import { useHandleAction } from '../util/actionContext';
import { UrlPolicy, resolveUrlPolicy } from '../util/urlPolicy';
import type { TemplateLayoutElement } from '../util/templateLang';

/**
 * A `TemplateLayout` whose template is a **function**, not a string.
 *
 * The same element, authored in TypeScript instead of serialized. Nothing is
 * compiled from a string, so there is no parser and - importantly - **no
 * `allowScriptEvaluation`**: the permission exists because string evaluation
 * needs CSP `unsafe-eval`, and a function the build already compiled needs
 * nothing of the sort. A TSX template is strictly the safer of the two forms.
 *
 * It is not portable, and that is the deal: a function cannot be serialized,
 * so a form carrying one cannot be sent over the wire. The portable
 * `TemplateLayoutElement.template` stays a `string`; only the React-specific
 * `ReactTemplateLayoutElement` widens it.
 */

/** What a `Slot` receives. `children` is the fallback, per section 13. */
export interface SlotProps {
  name: string;
  children?: React.ReactNode;
}

/**
 * Everything a TSX template is handed.
 *
 * Deliberately close to what the string engines expose, so the three forms
 * stay one idea - plus the pieces a function can actually use: the element
 * definitions for inspection, a guarded write, and the layout's own schema
 * and path.
 */
export interface TemplateRenderProps<T = unknown> {
  /** The whole form's data, as the string engines' `data` binding. */
  data: T;
  /** Where this layout sits, for addressing a write. */
  path: string;
  /** Core schema errors, unfiltered. */
  errors: unknown[];
  /** The schema at this layout's path. */
  schema: JsonSchema;
  /** This element, for its own `options`. */
  uischema: TemplateLayoutElement;
  /**
   * The child **elements**, by name - the definitions, not rendered output.
   * Read `.type`, `.scope`, `.options`, or reach a layout's own `.elements`.
   */
  elements: Record<string, ExtendedUISchemaElement>;
  /** Places a named child, with optional fallback content. */
  Slot: (props: SlotProps) => React.ReactElement | null;
  /** False when the form or this subtree is disabled or read-only. */
  enabled: boolean;
  /**
   * True when the form is read-only.
   *
   * Distinct from `enabled` on purpose. A read-only form sets `enabled` to
   * false as well, but the two mean different things to a widget: *disabled*
   * is "not available right now", *read-only* is "display this, do not edit
   * it" - and the second often wants text rather than a greyed-out input.
   */
  readonly: boolean;
  /**
   * Writes through the normal change dispatch.
   *
   * Section 13 requires that a template's two-way binding "must not bypass
   * readonly/restrict or normal form change dispatch", so this is a no-op
   * while `enabled` is false. It does **not** know about `restrict`, which is
   * per-renderer and has no shared guard a layout can consult - a template can
   * still write past an array's `maxItems`. Recorded rather than pretended
   * away.
   */
  handleChange: (path: string, value: unknown) => void;
  translate: Translator;
  /**
   * Section 12's URL policy, resolved from the form's config.
   *
   * **This profile has to apply it itself**, and that is not an oversight.
   * The string engines route every element through a `createElement` pragma
   * this package owns, so an `href` carrying `javascript:` is dropped before
   * the element exists. A TSX template is compiled by the *build*, with
   * React's own pragma, and there is nothing to intercept.
   *
   * The distinction is real: a string template is **data** and may arrive with
   * the form; a TSX template is **code** in this repository, which can already
   * do anything. What is still data either way is the *value* - so a template
   * writing `href={data.url}` should pass it through
   * `isAllowedUrl(url, urlPolicy)` first, which is why the policy is handed
   * over here rather than left to be imported and resolved again.
   */
  urlPolicy: UrlPolicy;
  /** Section 3's `FormContext`, in full. */
  context: FormContext;
}

export type TemplateRender<T = unknown> = (
  props: TemplateRenderProps<T>,
) => React.ReactNode;

/** The React-only element: `template` may be a function here. */
export type ReactTemplateLayoutElement<T = unknown> = Omit<
  TemplateLayoutElement,
  'template'
> & { template: string | TemplateRender<T> };

/**
 * Selected by the **shape of `template`**, not by `lang`.
 *
 * A function is not written in a template language, so routing it through
 * `lang` would be the wrong axis - and it must win over the string engines,
 * which a shared `uiTypeIs('TemplateLayout')` alone would not guarantee.
 */
export const tsxTemplateLayoutTester: RankedTester = rankWith(
  5,
  and(
    uiTypeIs('TemplateLayout'),
    (uischema) =>
      typeof (uischema as { template?: unknown } | undefined)?.template ===
      'function',
  ),
);

type SlotContextValue = Pick<
  LayoutProps,
  'schema' | 'path' | 'enabled' | 'renderers' | 'cells'
> & {
  byName: Record<string, ExtendedUISchemaElement>;
};
const SlotContext = React.createContext<SlotContextValue | undefined>(
  undefined,
);
const Slot = ({ name, children: fallback }: SlotProps) => {
  const current = React.useContext(SlotContext);
  const element =
    current && Object.prototype.hasOwnProperty.call(current.byName, name)
      ? current.byName[name]
      : undefined;
  if (!current || !element) {
    // oxlint-disable-next-line no-console
    console.warn(
      `template.unknownSlot: no child is named ${JSON.stringify(name)}; known names are ${JSON.stringify(Object.keys(current?.byName ?? {}))}.`,
    );
    return <>{fallback ?? null}</>;
  }
  if (isOmittedTemplateChild(element)) return null;
  return (
    <JsonFormsDispatch
      uischema={element}
      schema={current.schema}
      path={current.path}
      enabled={current.enabled}
      renderers={current.renderers}
      cells={current.cells}
    />
  );
};

export const TsxTemplateLayoutRendererComponent = (
  props: LayoutProps & { uischema: ReactTemplateLayoutElement },
) => {
  const { uischema, schema, path, enabled, visible, renderers, cells } = props;
  const ctx = useJsonForms();
  const external = useDynamicExternal();
  const fireActionEvent = useHandleAction();

  const { children, names, diagnostics } = useNamedChildren(uischema.elements);

  useEffect(() => {
    for (const diagnostic of diagnostics) {
      // oxlint-disable-next-line no-console
      console.warn(diagnostic);
    }
  }, [diagnostics]);

  const effectiveChildren = useDynamicElements(children, path ?? '');
  const byName = useMemo(() => {
    const map: Record<string, ExtendedUISchemaElement> = Object.create(null);
    effectiveChildren.forEach((element, index) => {
      const name = names[index];
      if (name !== undefined) {
        map[name] = element;
      }
    });
    return map;
  }, [effectiveChildren, names]);

  const handleChange = useCallback(
    (target: string, value: unknown) => {
      if (enabled === false) {
        return;
      }
      ctx.dispatch?.(Actions.update(target, () => value));
    },
    [ctx, enabled],
  );

  if (visible === false) {
    return null;
  }

  const template = uischema.template;
  if (typeof template !== 'function') {
    // The tester guarantees otherwise; this keeps the type honest.
    return null;
  }

  return (
    <SlotContext.Provider
      value={{ byName, schema, path, enabled, renderers, cells }}
    >
      {template({
        data: ctx.core?.data,
        path: path ?? '',
        errors: ctx.core?.errors ?? [],
        schema,
        uischema: uischema as TemplateLayoutElement,
        elements: byName,
        Slot,
        enabled: enabled !== false,
        readonly: (ctx as { readonly?: boolean }).readonly === true,
        handleChange,
        translate: (ctx.i18n?.translate ??
          ((key: string) => key)) as Translator,
        urlPolicy: resolveUrlPolicy((ctx as { config?: unknown }).config),
        context: buildFormContext({
          ctx: ctx as any,
          schema,
          uischema,
          fireActionEvent,
          external,
        }),
      })}
    </SlotContext.Provider>
  );
};

export const TsxTemplateLayoutRenderer = withJsonFormsLayoutProps(
  TsxTemplateLayoutRendererComponent as any,
);
