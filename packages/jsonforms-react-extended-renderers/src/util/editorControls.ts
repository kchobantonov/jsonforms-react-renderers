import {
  and,
  isStringControl,
  optionIs,
  or,
  rankWith,
  schemaTypeIs,
  uiTypeIs,
  type JsonSchema,
  Resolve,
} from '@jsonforms/core';
export const monacoControlTester = rankWith(
  25,
  and(
    uiTypeIs('Control'),
    optionIs('format', 'code'),
    or(
      isStringControl,
      and(optionIs('language', 'json'), optionIs('convertJson', true)),
    ),
  ),
);
export const extendedAgGridTester = rankWith(
  25,
  and(
    uiTypeIs('Control'),
    schemaTypeIs('array'),
    optionIs('variant', 'ag-grid'),
  ),
);
type ContentAnnotatedSchema = JsonSchema & {
  contentMediaType?: unknown;
  contentEncoding?: unknown;
  contentSchema?: unknown;
};

export function isJsonContentString(
  schema: ContentAnnotatedSchema | undefined,
): boolean {
  return (
    schema?.type === 'string' &&
    schema.contentMediaType === 'application/json' &&
    schema.contentEncoding === undefined
  );
}

export function getJsonContentSchema(
  schema: ContentAnnotatedSchema | undefined,
): JsonSchema | boolean | undefined {
  if (!isJsonContentString(schema)) return undefined;
  const content = schema?.contentSchema;
  return typeof content === 'boolean' ||
    (content !== null && typeof content === 'object' && !Array.isArray(content))
    ? (content as JsonSchema | boolean)
    : undefined;
}

export const resolveEditorLanguage = (
  options: Record<string, any>,
  data: unknown,
  schema?: JsonSchema,
): string => {
  const language =
    typeof options[':language'] === 'string'
      ? Resolve.data(data, options[':language'])
      : undefined;
  if (typeof language === 'string' && language) return language;
  if (typeof options.language === 'string' && options.language)
    return options.language;
  return options.format === 'code' &&
    options.language === undefined &&
    options[':language'] === undefined &&
    isJsonContentString(schema)
    ? 'json'
    : 'plaintext';
};
export const encodeEditorValue = (data: unknown, convert: boolean) =>
  data == null ? '' : convert ? JSON.stringify(data, null, 2) : String(data);
export const decodeEditorValue = (
  value: string,
  convert: boolean,
): { valid: boolean; value: unknown } => {
  if (!convert) return { valid: true, value: value || undefined };
  try {
    return { valid: true, value: JSON.parse(value) };
  } catch {
    return { valid: false, value };
  }
};
