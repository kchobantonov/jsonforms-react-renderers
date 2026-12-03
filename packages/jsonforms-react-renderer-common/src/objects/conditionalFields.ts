import { retainLayoutPositions } from '../layout/layoutIdentity';
import { retainDynamicPresentation } from '../dynamic/dynamicTree';
import { JsonSchema, Resolve, UISchemaElement } from '@jsonforms/core';
import type Ajv from 'ajv';
import cloneDeep from 'lodash/cloneDeep';
import { createContext, useContext, useMemo } from 'react';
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
/** An opted-in allOf may declare fields even without a condition. */
function hasAllOfFields(
  input: unknown,
  root: JsonSchema,
  seen = new Set<object>(),
): boolean {
  if (!input || typeof input !== 'object' || seen.has(input)) return false;
  seen.add(input);
  const schema = input as Schema;
  if (
    Object.keys(schema.properties ?? {}).length > 0 ||
    (schema.required?.length ?? 0) > 0
  )
    return true;
  if (schema.$ref) {
    try {
      const resolved = Resolve.schema(root, schema.$ref, root);
      if (resolved === undefined || hasAllOfFields(resolved, root, seen))
        return true;
    } catch {
      return true;
    }
  }
  return (schema.allOf ?? []).some((part) => hasAllOfFields(part, root, seen));
}

function scanConditionalFields(
  input: unknown,
  seen = new Set<object>(),
  root: JsonSchema = input as JsonSchema,
): boolean {
  if (!input || typeof input !== 'object' || seen.has(input)) return false;
  seen.add(input);
  const schema = input as Schema;
  if (schema.$ref) {
    try {
      const resolved = Resolve.schema(root, schema.$ref, root);
      if (resolved === undefined || scanConditionalFields(resolved, seen, root))
        return true;
    } catch {
      return true; // Let projection report the unresolved reference.
    }
  }
  return (
    (schema.if !== undefined &&
      (schema.then !== undefined || schema.else !== undefined)) ||
    Object.keys(schema.dependencies ?? {}).length > 0 ||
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
/** One bounded result per mounted boundary; condition evaluation still uses current data. */
export function createConditionalProjector() {
  let previous:
    | {
        schema: JsonSchema;
        root: JsonSchema;
        ajv: Ajv;
        visits: [any, boolean][];
        result: Projection;
      }
    | undefined;
  return (
    schema: JsonSchema,
    rootSchema: JsonSchema,
    data: unknown,
    ajv: Ajv,
  ): Projection => {
    const visits: [any, boolean][] = [];
    const diagnostics: string[] = [];
    const seen = new Set<object>();
    const visit = (input: any, active: boolean) => {
      if (!input || typeof input !== 'object' || seen.has(input)) return;
      seen.add(input);
      visits.push([input, active]);
      if (input.$ref) {
        try {
          const resolved = Resolve.schema(rootSchema, input.$ref, rootSchema);
          if (resolved === undefined)
            throw Error('Unresolved conditional reference');
          visit(resolved, active);
        } catch {
          diagnostics.push(
            'A conditional schema reference could not be resolved.',
          );
        }
      }
      for (const part of input.allOf ?? []) visit(part, active);
      if (input.if !== undefined) {
        let matches: boolean | undefined;
        if (active) {
          try {
            matches = evaluate(ajv, input.if, rootSchema, data);
          } catch {
            diagnostics.push(
              'A conditional field condition could not be evaluated.',
            );
          }
        }
        visit(input.then, active && matches === true);
        visit(input.else, active && matches === false);
      }
      for (const [key, dependency] of Object.entries(
        input.dependencies ?? {},
      )) {
        const present =
          active &&
          data !== null &&
          typeof data === 'object' &&
          Object.prototype.hasOwnProperty.call(data, key);
        if (Array.isArray(dependency)) visits.push([dependency, present]);
        else visit(dependency, present);
      }
      seen.delete(input);
    };
    visit(schema, true);
    if (
      previous &&
      previous.schema === schema &&
      previous.root === rootSchema &&
      previous.ajv === ajv &&
      previous.visits.length === visits.length &&
      visits.every(
        ([node, active], index) =>
          previous!.visits[index][0] === node &&
          previous!.visits[index][1] === active,
      ) &&
      previous.result.diagnostics.length === diagnostics.length &&
      diagnostics.every(
        (message, index) => previous!.result.diagnostics[index] === message,
      )
    )
      return previous.result;
    const properties: Record<string, any> = Object.create(null);
    const known = new Set<string>();
    const required = new Set<string>();
    for (const [input, active] of visits) {
      if (Array.isArray(input)) {
        if (active) for (const name of input) required.add(name);
        continue;
      }
      for (const [key, value] of Object.entries(input.properties ?? {})) {
        known.add(key);
        if (active) {
          const prior = properties[key];
          properties[key] =
            prior === undefined
              ? value
              : {
                  ...(typeof prior === 'object' ? prior : {}),
                  ...(typeof value === 'object' ? value : {}),
                  allOf: [prior, value],
                };
        }
      }
      if (active) for (const name of input.required ?? []) required.add(name);
    }
    const projected = { ...schema, properties, required: [...required] } as any;
    for (const key of ['$ref', 'if', 'then', 'else', 'dependencies', 'allOf'])
      delete projected[key];
    authoredSchemas.set(projected, authoredConditionalSchema(schema));
    const result = { schema: projected as JsonSchema, known, diagnostics };
    previous = { schema, root: rootSchema, ajv, visits, result };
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
      source: JsonSchema;
      projection: ReturnType<typeof projectConditionalFields>;
    }
  | undefined
>(undefined);

export const useConditionalFields = (
  schema: JsonSchema,
  root: JsonSchema,
  data: unknown,
  ui: any,
  config: any,
) => {
  const context = useJsonForms();
  const inherited = useContext(ConditionalFieldsContext);
  const parent =
    inherited?.form === context.dispatch &&
    (inherited?.projection.schema === schema || inherited?.source === schema)
      ? inherited
      : undefined;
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
        ? parent.projection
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
      ui.options?.conditionalFields,
      project,
      unprojected,
    ],
  );
};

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
  const visit = (element: any): any => {
    const key =
      element.type === 'Control' &&
      /^#\/properties\/([^/]*)(?:\/|$)/.exec(element.scope ?? '');
    const name = key?.[1]?.replace(/~1/g, '/').replace(/~0/g, '~');
    if (name !== undefined && omitted.has(name)) return undefined;
    if (element.type === 'Control') return element;
    let result = element;
    for (const region of ['elements', 'header', 'footer']) {
      const children = element[region];
      if (!Array.isArray(children)) continue;
      const indices: number[] = [];
      const next = children.flatMap((child, index) => {
        const filtered = visit(child);
        if (filtered === undefined) return [];
        indices.push(index);
        return [filtered];
      });
      if (
        next.length !== children.length ||
        next.some((child, index) => child !== children[index])
      ) {
        if (result === element) result = { ...element };
        result[region] = retainLayoutPositions(children, next, indices);
      }
    }
    if (element.cover) {
      const cover = visit(element.cover);
      if (cover !== element.cover) {
        if (result === element) result = { ...element };
        result.cover = cover;
      }
    }
    return result === element
      ? element
      : retainDynamicPresentation(element, result);
  };
  const result = visit(ui) ?? { type: 'VerticalLayout', elements: [] };
  filteredLayouts.set(ui, { inactive: signature, result });
  return result;
};
