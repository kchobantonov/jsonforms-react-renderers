import {
  retainLayoutPositions,
  omitTemplateChild,
  retainLayoutAuthor,
} from '../layout/layoutIdentity';
import { retainDynamicPresentation } from '../dynamic/dynamicTree';
import { JsonSchema, Resolve, UISchemaElement } from '@jsonforms/core';
import type Ajv from 'ajv';
import cloneDeep from 'lodash/cloneDeep';
import { createContext, useContext, useMemo, type ContextType } from 'react';
import { useJsonForms } from '@jsonforms/react';
import { literalPropertySchema } from './literalPropertySchema';

export const conditionalFieldsEnabled = (ui: any, config: any): boolean =>
  (ui.options?.conditionalFields ??
    config?.jsonformsExtended?.conditionalFields) === true;

type Schema = {
  $ref?: string;
  properties?: Record<string, JsonSchema | boolean>;
  required?: string[];
  allOf?: Schema[];
  if?: JsonSchema | boolean;
  then?: Schema;
  else?: Schema;
  dependencies?: Record<string, Schema | string[]>;
};
function isUnseenSchema(input: unknown, seen: Set<object>): input is Schema {
  return Boolean(input && typeof input === 'object' && !seen.has(input));
}
function referenceHasFields(
  schema: Schema,
  root: JsonSchema,
  scan: (input: unknown) => boolean,
): boolean {
  if (!schema.$ref) return false;
  try {
    const resolved = Resolve.schema(root, schema.$ref, root);
    return resolved === undefined || scan(resolved);
  } catch {
    return true;
  } // Projection owns diagnostics for missing references.
}
const declaresConditions = (schema: Schema): boolean =>
  (schema.if !== undefined &&
    (schema.then !== undefined || schema.else !== undefined)) ||
  Object.keys(schema.dependencies ?? {}).length > 0;
/** An opted-in allOf may declare fields even without a condition. */
function hasAllOfFields(
  input: unknown,
  root: JsonSchema,
  seen = new Set<object>(),
): boolean {
  if (!isUnseenSchema(input, seen)) return false;
  seen.add(input);
  const schema = input as Schema;
  if (
    Object.keys(schema.properties ?? {}).length > 0 ||
    (schema.required?.length ?? 0) > 0
  )
    return true;
  if (
    referenceHasFields(schema, root, (resolved) =>
      hasAllOfFields(resolved, root, seen),
    )
  )
    return true;
  return (schema.allOf ?? []).some((part) => hasAllOfFields(part, root, seen));
}

function scanConditionalFields(
  input: unknown,
  seen = new Set<object>(),
  root: JsonSchema = input as JsonSchema,
): boolean {
  if (!isUnseenSchema(input, seen)) return false;
  seen.add(input);
  const schema = input as Schema;
  if (
    referenceHasFields(schema, root, (resolved) =>
      scanConditionalFields(resolved, seen, root),
    )
  )
    return true;
  return (
    declaresConditions(schema) ||
    (schema.allOf ?? []).some(
      (part) =>
        scanConditionalFields(part, seen, root) || hasAllOfFields(part, root),
    )
  );
}

const searches = new WeakMap<object, WeakMap<object, boolean>>();
/** Cache completed searches by immutable schema and original reference context. */
export function hasConditionalFields(
  input: unknown,
  seen?: Set<object>,
  root: JsonSchema = input as JsonSchema,
): boolean {
  if (!input || typeof input !== 'object') return false;
  if (seen) return scanConditionalFields(input, seen, root);
  let entries = searches.get(root);
  if (!entries) searches.set(root, (entries = new WeakMap()));
  const cached = entries.get(input);
  if (cached !== undefined) return cached;
  const found = scanConditionalFields(input, new Set(), root);
  entries.set(input, found);
  return found;
}

// Schema metadata is internal: authored documents and form data are never mutated.
const authoredSchemas = new WeakMap<JsonSchema, JsonSchema>();
export const authoredConditionalSchema = (schema: JsonSchema): JsonSchema =>
  authoredSchemas.get(schema) ?? schema;

const validators = new WeakMap<
  Ajv,
  WeakMap<object, WeakMap<object, ReturnType<Ajv['compile']>>>
>();
const evaluate = (
  ajv: Ajv,
  condition: any,
  root: JsonSchema,
  data: unknown,
) => {
  if (typeof condition === 'boolean') return condition;
  let roots = validators.get(ajv);
  if (!roots) validators.set(ajv, (roots = new WeakMap()));
  let conditions = roots.get(root);
  if (!conditions) roots.set(root, (conditions = new WeakMap()));
  let validate = conditions.get(condition);
  if (!validate) {
    validate = ajv.compile(literalPropertySchema(condition, root));
    conditions.set(condition, validate);
  }
  return Boolean(validate(cloneDeep(data)));
};

type Projection = {
  schema: JsonSchema;
  known: Set<string>;
  diagnostics: string[];
};
type ConditionalVisit = readonly [Schema | string[], boolean];
interface ConditionalDecisions {
  visits: ConditionalVisit[];
  diagnostics: string[];
}
function conditionalMatch(
  ajv: Ajv,
  condition: JsonSchema | boolean,
  root: JsonSchema,
  data: unknown,
  diagnostics: string[],
) {
  try {
    return evaluate(ajv, condition, root, data);
  } catch {
    diagnostics.push('A conditional field condition could not be evaluated.');
    return undefined;
  }
}
function conditionalReference(
  current: Schema,
  root: JsonSchema,
  diagnostics: string[],
): unknown {
  if (!current.$ref) return undefined;
  try {
    const resolved = Resolve.schema(root, current.$ref, root);
    if (resolved !== undefined) return resolved;
  } catch {
    /* Report a missing or invalid resource through the same public diagnostic. */
  }
  diagnostics.push('A conditional schema reference could not be resolved.');
  return undefined;
}
/** Visit both active and inactive branches so authored inactive field names remain known. */
function collectDecisions(
  schema: JsonSchema,
  root: JsonSchema,
  data: unknown,
  ajv: Ajv,
): ConditionalDecisions {
  const visits: ConditionalVisit[] = [];
  const diagnostics = [] as string[];
  const activePath = new Set<object>();
  const present = (name: string) =>
    data !== null &&
    typeof data === 'object' &&
    Object.prototype.hasOwnProperty.call(data, name);
  const visitDependencies = (
    current: Schema,
    active: boolean,
    visit: (input: unknown, active: boolean) => void,
  ) => {
    for (const [name, dependency] of Object.entries(
      current.dependencies ?? {},
    )) {
      const enabled = active && present(name);
      if (Array.isArray(dependency)) visits.push([dependency, enabled]);
      else visit(dependency, enabled);
    }
  };
  const visitBranches = (
    current: Schema,
    active: boolean,
    visit: (input: unknown, active: boolean) => void,
  ) => {
    if (current.if !== undefined) {
      const matches = active
        ? conditionalMatch(ajv, current.if, root, data, diagnostics)
        : undefined;
      visit(current.then, active && matches === true);
      visit(current.else, active && matches === false);
    }
  };
  const visit = (input: unknown, active: boolean) => {
    if (!input || typeof input !== 'object' || activePath.has(input)) return;
    activePath.add(input);
    const current = input as Schema;
    visits.push([current, active]);
    visit(conditionalReference(current, root, diagnostics), active);
    for (const part of current.allOf ?? []) visit(part, active);
    visitBranches(current, active, visit);
    visitDependencies(current, active, visit);
    activePath.delete(input);
  };
  visit(schema, true);
  return { visits, diagnostics: [...diagnostics] };
}
function mergeProperty(
  prior: JsonSchema | boolean | undefined,
  value: JsonSchema | boolean,
): JsonSchema | boolean {
  if (prior === undefined) return value;
  return {
    ...(typeof prior === 'object' ? prior : {}),
    ...(typeof value === 'object' ? value : {}),
    allOf: [prior, value],
  } as JsonSchema;
}
function buildProjection(
  schema: JsonSchema,
  decisions: ConditionalDecisions,
): Projection {
  const properties: Record<string, JsonSchema | boolean> = Object.create(null);
  const known = new Set<string>();
  const required = new Set<string>();
  for (const [current, active] of decisions.visits) {
    if (Array.isArray(current)) {
      if (active) current.forEach((name) => required.add(name));
      continue;
    }
    for (const [name, value] of Object.entries(current.properties ?? {})) {
      known.add(name);
      if (active) properties[name] = mergeProperty(properties[name], value);
    }
    if (active) current.required?.forEach((name) => required.add(name));
  }
  const projected = {
    ...schema,
    properties,
    required: [...required],
  } as JsonSchema & Schema;
  for (const key of [
    '$ref',
    'if',
    'then',
    'else',
    'dependencies',
    'allOf',
  ] as const)
    delete projected[key];
  authoredSchemas.set(projected, authoredConditionalSchema(schema));
  return { schema: projected, known, diagnostics: decisions.diagnostics };
}
function sameDecisions(
  a: ConditionalDecisions,
  b: ConditionalDecisions,
): boolean {
  return (
    a.visits.length === b.visits.length &&
    a.visits.every(
      ([node, active], index) =>
        node === b.visits[index][0] && active === b.visits[index][1],
    ) &&
    a.diagnostics.length === b.diagnostics.length &&
    a.diagnostics.every((message, index) => message === b.diagnostics[index])
  );
}
/** One bounded result per mounted boundary; conditions use current data. */
export function createConditionalProjector() {
  let previous:
    | {
        schema: JsonSchema;
        root: JsonSchema;
        ajv: Ajv;
        decisions: ConditionalDecisions;
        result: Projection;
      }
    | undefined;
  return (
    schema: JsonSchema,
    root: JsonSchema,
    data: unknown,
    ajv: Ajv,
  ): Projection => {
    const decisions = collectDecisions(schema, root, data, ajv);
    const sameContext =
      previous?.schema === schema &&
      previous.root === root &&
      previous.ajv === ajv;
    if (sameContext && sameDecisions(decisions, previous!.decisions))
      return previous!.result;
    const result = buildProjection(schema, decisions);
    previous = { schema, root, ajv, decisions, result };
    return result;
  };
}

/** Presentation projection only. The host still validates the original schema. */
export const projectConditionalFields = (
  schema: JsonSchema,
  root: JsonSchema,
  data: unknown,
  ajv: Ajv,
) => createConditionalProjector()(schema, root, data, ajv);

type ConditionalOwner = {
  path: string;
  form: ReturnType<typeof useJsonForms>['dispatch'];
};
export const ConditionalLayoutOwner = createContext<
  ConditionalOwner | undefined
>(undefined);

export const ConditionalFieldsContext = createContext<
  | {
      form: ConditionalOwner['form'];
      path?: string;
      source: JsonSchema;
      projection: ReturnType<typeof projectConditionalFields>;
    }
  | undefined
>(undefined);

function inheritedProjectionAt(
  inherited: ContextType<typeof ConditionalFieldsContext>,
  form: ConditionalOwner['form'],
  schema: JsonSchema,
  path: string,
) {
  if (!inherited || inherited.form !== form || (inherited.path ?? '') !== path)
    return undefined;
  return inherited.projection.schema === schema || inherited.source === schema
    ? inherited
    : undefined;
}

export const useConditionalFields = (
  schema: JsonSchema,
  root: JsonSchema,
  data: unknown,
  ui: any,
  config: any,
  path = '',
) => {
  const context = useJsonForms();
  const inherited = useContext(ConditionalFieldsContext);
  const parent = inheritedProjectionAt(
    inherited,
    context.dispatch,
    schema,
    path,
  );
  const parentProjection = parent?.projection;
  // Reuse field decisions without republishing the owning boundary's failures.
  const inheritedValue = useMemo(
    () => parentProjection && { ...parentProjection, diagnostics: [] },
    [parentProjection],
  );
  const source = parent?.source ?? schema;
  const ajv = context.core?.ajv;
  const project = useMemo(() => createConditionalProjector(), []);
  const enabled =
    conditionalFieldsEnabled(ui, config) &&
    hasConditionalFields(source, undefined, root);
  const unprojected = useMemo(
    () => ({
      schema: source,
      known: new Set<string>(),
      diagnostics: [] as string[],
    }),
    [source],
  );
  return useMemo(
    () =>
      parent && ui.options?.conditionalFields !== false
        ? inheritedValue!
        : enabled && ajv
          ? project(source, root, data, ajv)
          : unprojected,
    [
      enabled,
      source,
      root,
      data,
      ajv,
      parent,
      inheritedValue,
      ui.options?.conditionalFields,
      project,
      unprojected,
    ],
  );
};

type LayoutNode = UISchemaElement & {
  scope?: string;
  elements?: UISchemaElement[];
  header?: UISchemaElement[];
  footer?: UISchemaElement[];
  cover?: UISchemaElement;
};
function filterLayoutRegion(
  children: UISchemaElement[],
  visit: (element: LayoutNode) => LayoutNode | undefined,
  preserveSlots: boolean,
): UISchemaElement[] {
  const indices: number[] = [];
  const next = children.flatMap((child, index) => {
    const filtered =
      visit(child) ??
      (preserveSlots
        ? retainDynamicPresentation(child, omitTemplateChild(child))
        : undefined);
    if (!filtered) return [];
    indices.push(index);
    return [filtered];
  });
  return next.length === children.length &&
    next.every((child, index) => child === children[index])
    ? children
    : retainLayoutPositions(children, next, indices);
}
function conditionalFieldName(element: LayoutNode): string | undefined {
  if (element.type !== 'Control') return undefined;
  const match = /^#\/properties\/([^/]*)(?:\/|$)/.exec(element.scope ?? '');
  return match
    ? match[1].replaceAll('~1', '/').replaceAll('~0', '~')
    : undefined;
}
function mapLayoutRegions(
  element: LayoutNode,
  visit: (element: LayoutNode) => LayoutNode | undefined,
): LayoutNode {
  const patch: Partial<LayoutNode> = {};
  for (const region of ['elements', 'header', 'footer'] as const) {
    const children = element[region];
    if (!Array.isArray(children)) continue;
    const next = filterLayoutRegion(
      children,
      visit,
      region === 'elements' &&
        ['TemplateLayout', 'Template', 'Slot'].includes(element.type),
    );
    if (next !== children) patch[region] = next;
  }
  if (element.cover) {
    const cover = visit(element.cover);
    if (cover !== element.cover) patch.cover = cover;
  }
  return Object.keys(patch).length
    ? retainLayoutAuthor(
        element,
        retainDynamicPresentation(element, { ...element, ...patch }),
      )
    : element;
}
const filteredLayouts = new WeakMap<
  UISchemaElement,
  { inactive: string; result: UISchemaElement }
>();
/** Keep unaffected nodes and reuse the last view when field membership is unchanged. */
export const conditionalLayout = (
  ui: UISchemaElement,
  schema: JsonSchema,
  known: Set<string>,
): UISchemaElement => {
  if (known.size === 0) return ui;
  const inactive = [...known].filter(
    (name) =>
      !Object.prototype.hasOwnProperty.call(schema.properties ?? {}, name),
  );
  if (!inactive.length) return ui;
  const signature = JSON.stringify(inactive.sort());
  const cached = filteredLayouts.get(ui);
  if (cached?.inactive === signature) return cached.result;
  const omitted = new Set(inactive);
  const visit = (element: LayoutNode): LayoutNode | undefined => {
    const name = conditionalFieldName(element);
    if (name !== undefined && omitted.has(name)) return undefined;
    if (element.type === 'Control') return element;
    return mapLayoutRegions(element, visit);
  };
  const result = visit(ui) ?? { type: 'VerticalLayout', elements: [] };
  filteredLayouts.set(ui, { inactive: signature, result });
  return result;
};
