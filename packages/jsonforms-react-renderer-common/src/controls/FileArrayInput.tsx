import {
  fileSizeMessage,
  useFileOperation,
  useFileCancel,
} from './fileOperations';
import React, { useRef, useState } from 'react';
import {
  CellProps,
  JsonSchema,
  RankedTester,
  Resolve,
  and,
  isStringControl,
  optionIs,
  rankWith,
  schemaMatches,
  uiTypeIs,
} from '@jsonforms/core';
import { useI18n } from '../locale/translate';

const explicitFileControlTester: RankedTester = rankWith(
  4,
  and(isStringControl, optionIs('format', 'file')),
);

export const isFileString = (schema: JsonSchema, options?: unknown) =>
  schema.type === 'string' &&
  ((schema as any).contentEncoding === 'base64' ||
    schema.format === 'binary' ||
    schema.format === 'byte' ||
    (options as { format?: unknown } | undefined)?.format === 'file');

export const fileItemSchema = (
  schema: JsonSchema,
  rootSchema: JsonSchema,
  options?: unknown,
): JsonSchema | undefined => {
  if (
    schema.type !== 'array' ||
    !schema.items ||
    typeof schema.items === 'boolean' ||
    Array.isArray(schema.items)
  )
    return undefined;
  const item = schema.items as JsonSchema;
  const resolved = item.$ref
    ? Resolve.schema(rootSchema, item.$ref, rootSchema)
    : item;
  return resolved && isFileString(resolved, options) ? resolved : undefined;
};
export const fileArrayTester: RankedTester = rankWith(
  7,
  and(uiTypeIs('Control'), (ui, schema, context) =>
    schemaMatches((resolved, root) =>
      Boolean(fileItemSchema(resolved, root, ui.options)),
    )(ui, schema, context),
  ),
);

const singleFileTester = rankWith(
  2,
  and(
    uiTypeIs('Control'),
    schemaMatches((schema) => isFileString(schema)),
  ),
);
export const fileControlTester: RankedTester = (ui, schema, context) =>
  Math.max(
    explicitFileControlTester(ui, schema, context),
    singleFileTester(ui, schema, context),
    fileArrayTester(ui, schema, context),
  );

export const encodeFile = (
  file: File,
  schema: JsonSchema,
  signal?: AbortSignal,
): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    const abort = () => {
      reader.abort?.();
      reject(new Error('File read aborted'));
    };
    if (signal?.aborted) {
      abort();
      return;
    }
    signal?.addEventListener('abort', abort, { once: true });
    const cleanup = () => signal?.removeEventListener('abort', abort);
    reader.onerror = () => {
      cleanup();
      reject(reader.error ?? new Error('File read failed'));
    };
    reader.onabort = () => {
      cleanup();
      reject(new Error('File read aborted'));
    };
    reader.onload = () => {
      cleanup();
      const url = String(reader.result ?? '');
      if (schema.format === 'uri') resolve(url);
      else if (schema.format === 'binary') {
        const marker = url.indexOf(';base64,');
        resolve(
          marker < 0
            ? url
            : url.slice(0, marker) +
                ';filename=' +
                encodeURIComponent(file.name) +
                url.slice(marker),
        );
      } else resolve(url.slice(url.indexOf(',') + 1));
    };
    reader.readAsDataURL(file);
  });

export const attachmentName = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const match = /^data:[^,]*;filename=([^;,]*)/.exec(value);
  if (!match) return undefined;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
};

/** A batch is appended once, in chooser order; failed reads never erase committed files. */
export const FileArrayInput = (
  props: CellProps & {
    readonly?: boolean;
    cell?: boolean;
    FeedbackComponent?: React.ComponentType<{
      message: string;
      cell?: boolean;
      severity: 'warning' | 'error';
    }>;
    PillComponent?: React.ElementType;
    ButtonComponent?: React.ElementType;
  },
) => {
  const t = useI18n();
  const operation = useFileOperation(props);
  const cancelRef = useFileCancel(() => {
    if (props.enabled && !props.readonly) {
      operation.invalidate();
      props.handleChange(props.path, []);
    }
  });
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const busy = operation.busy;
  const [error, setError] = useState('');
  const [severity, setSeverity] = useState<'warning' | 'error'>('warning');

  const [previousData, setPreviousData] = React.useState(props.data);
  if (!Object.is(previousData, props.data)) {
    setPreviousData(() => props.data);
    setError('');
  }
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const item = fileItemSchema(
    props.schema,
    props.rootSchema,
    props.uischema.options,
  );
  if (!item || props.visible === false) return null;
  const values: unknown[] = Array.isArray(props.data) ? props.data : [];
  const options = { ...props.config, ...props.uischema.options };
  const disabled = !props.enabled || props.readonly || busy;
  const restrict = options.restrict !== false;
  const Pill = props.PillComponent ?? 'span';
  const Button = props.ButtonComponent ?? 'button';
  const canRemove =
    !disabled && (!restrict || values.length > (props.schema.minItems ?? 0));
  const select = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    if (disabled) return;
    if (!files.length) {
      operation.invalidate();
      props.handleChange(props.path, []);
      return;
    }
    setError('');
    setSeverity('warning');
    if (
      restrict &&
      props.schema.maxItems !== undefined &&
      !props.schema.uniqueItems &&
      values.length + files.length > props.schema.maxItems
    ) {
      setError(t('file.maxItems', { limit: props.schema.maxItems }));
      return;
    }
    const issues = files.flatMap((file, index) =>
      operation.issue(
        file,
        item,
        options,
        (issue) => fileSizeMessage(file, issue, t),
        values.length + index,
      ),
    );
    if (issues.length && restrict) {
      setError(
        t('file.rejected', { name: files[0].name, reason: issues[0].message }),
      );
      return;
    }
    const valid = operation.begin();
    try {
      const encoded = await Promise.all(
        files.map((file) => encodeFile(file, item, valid.signal)),
      );
      if (!valid()) return;
      const next = [...values];
      encoded.forEach((value) => {
        if (!props.schema.uniqueItems || !next.includes(value))
          next.push(value);
      });
      if (
        restrict &&
        props.schema.maxItems !== undefined &&
        next.length > props.schema.maxItems
      ) {
        setError(t('file.maxItems', { limit: props.schema.maxItems }));
        return;
      }
      setNames((previous) => {
        const result = new Map(previous);
        encoded.forEach((value, index) => result.set(value, files[index].name));
        return result;
      });
      const addedIssues = issues
        .filter((issue) => {
          const original =
            Number(issue.instancePath.split('/').slice(-1)[0]) - values.length;
          return next.indexOf(encoded[original]) >= values.length;
        })
        .map((issue) => {
          const original =
            Number(issue.instancePath.split('/').slice(-1)[0]) - values.length;
          return {
            ...issue,
            instancePath: issue.instancePath.replace(
              /\/\d+$/,
              '/' + next.indexOf(encoded[original]),
            ),
          };
        });
      operation.publish(next, [...operation.errors, ...addedIssues]);
      props.handleChange(props.path, next);
    } catch {
      if (valid()) {
        setSeverity('error');
        setError(t('file.readFailed'));
      }
    } finally {
      valid.finish();
    }
  };
  return (
    <div
      ref={cancelRef}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node))
          setFocused(false);
      }}
      style={{ minWidth: 0, width: '100%' }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 4,
          border: props.cell
            ? 'none'
            : '1px solid var(--file-input-border, #8886)',
          borderRadius: 6,
          padding: props.cell ? 0 : '2px 4px',
          minWidth: 0,
          height: props.cell ? 28 : undefined,
          boxSizing: 'border-box',
        }}
      >
        <input
          ref={inputRef}
          id={props.id}
          type='file'
          multiple
          disabled={disabled}
          aria-label={t('file.select')}
          aria-invalid={Boolean(props.errors)}
          accept={
            typeof options.accept === 'string'
              ? options.accept
              : (item as any).contentMediaType
          }
          onChange={select}
          style={{ display: 'none' }}
        />
        <Button
          style={{ flex: '0 0 24px', width: 24, height: 24, padding: 0 }}
          type='button'
          aria-label={t('file.select')}
          title={t('file.select')}
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
        >
          <svg
            width='16'
            height='16'
            viewBox='0 0 24 24'
            fill='none'
            stroke='currentColor'
            strokeWidth='2'
            aria-hidden='true'
          >
            <path d='M14 2H6v20h12V6z M14 2v6h4' />
          </svg>
        </Button>
        {busy && <span role='status'>{t('file.reading')}</span>}
        <div
          data-file-pills
          tabIndex={0}
          style={{
            display: 'flex',
            alignItems: 'center',
            flex: '1 1 0%',
            minWidth: 0,
            flexWrap: props.cell ? 'nowrap' : 'wrap',
            gap: 4,
            maxHeight: props.cell ? 28 : '8rem',
            overflowX: 'auto',
            overflowY: props.cell ? 'hidden' : 'auto',
            scrollbarWidth: 'thin',
          }}
        >
          {values.map((value, index) => {
            const name =
              attachmentName(value) ??
              names.get(String(value)) ??
              t('file.numbered', { index: index + 1 });
            return (
              <Pill
                key={index}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  maxWidth: '12rem',
                  flexShrink: 0,
                  height: 22,
                  boxSizing: 'border-box',
                  borderRadius: 4,
                  padding: '0 4px',
                  minWidth: 0,
                }}
              >
                <span
                  title={name}
                  tabIndex={0}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {name}
                </span>
                {options.clearable !== false && (
                  <Button
                    type='button'
                    style={{
                      width: 16,
                      height: 16,
                      minWidth: 16,
                      padding: 0,
                      flexShrink: 0,
                      lineHeight: 1,
                    }}
                    disabled={!canRemove}
                    aria-label={t('composite.remove', { label: name })}
                    onClick={() => {
                      setError('');
                      const next = values.filter((_, i) => i !== index);
                      operation.publish(
                        next,
                        operation.errors.flatMap((error) => {
                          const position = Number(
                            error.instancePath.split('/').slice(-1)[0],
                          );
                          return position === index
                            ? []
                            : [
                                {
                                  ...error,
                                  instancePath: error.instancePath.replace(
                                    /\/\d+$/,
                                    '/' +
                                      (position > index
                                        ? position - 1
                                        : position),
                                  ),
                                },
                              ];
                        }),
                      );
                      props.handleChange(props.path, next);
                    }}
                  >
                    ×
                  </Button>
                )}
              </Pill>
            );
          })}
        </div>
        {error && props.cell && props.FeedbackComponent && (
          <props.FeedbackComponent message={error} cell severity={severity} />
        )}
        {options.clearable !== false &&
          values.length > 0 &&
          props.enabled &&
          !props.readonly && (
            <Button
              style={{
                marginLeft: 'auto',
                flex: '0 0 24px',
                width: 24,
                height: 24,
                padding: 0,
                opacity: hovered || focused ? 1 : 0,
              }}
              type='button'
              aria-label={t('file.clearAll')}
              title={t('file.clearAll')}
              disabled={
                disabled || (restrict && (props.schema.minItems ?? 0) > 0)
              }
              onClick={() => {
                setError('');
                operation.invalidate();
                props.handleChange(props.path, []);
              }}
            >
              ×
            </Button>
          )}
      </div>
      {error &&
        !props.cell &&
        (props.FeedbackComponent ? (
          <props.FeedbackComponent message={error} severity={severity} />
        ) : (
          <span role='alert'>{error}</span>
        ))}
    </div>
  );
};
