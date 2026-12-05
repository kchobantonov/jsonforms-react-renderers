import type { useI18n } from '../locale/translate';
import type { CellProps, JsonSchema } from '@jsonforms/core';
import type { ErrorObject } from 'ajv';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import isEqual from 'lodash/isEqual';
import { dataPathToPointer } from '../core/dataPointer';
import { useOwnedAdditionalErrors } from '../validation/additionalErrors';
import { useRegisterPendingChange } from '../interaction/pendingChanges';

export const resolveFileAccept = (
  accept: unknown,
  mediaType: unknown,
): string | undefined =>
  typeof accept === 'string'
    ? accept
    : typeof mediaType === 'string'
      ? mediaType
      : undefined;

export function fileSizeIssues(
  file: { size: number; name?: string },
  schema: JsonSchema,
  options: Record<string, unknown>,
) {
  return (
    [
      'formatMinimum',
      'formatExclusiveMinimum',
      'formatMaximum',
      'formatExclusiveMaximum',
    ] as const
  ).flatMap((keyword) => {
    const raw =
      options[keyword] ?? (schema as Record<string, unknown>)[keyword];
    if (raw === undefined || raw === null || raw === '') return [];
    const limit = Number(raw);
    if (!Number.isFinite(limit) || limit < 0) return [];
    const below = keyword.includes('Minimum');
    const exclusive = keyword.includes('Exclusive');
    const fails = below
      ? exclusive
        ? file.size <= limit
        : file.size < limit
      : exclusive
        ? file.size >= limit
        : file.size > limit;
    return fails
      ? [
          {
            keyword,
            params: { limit, size: file.size, name: file.name, exclusive },
          },
        ]
      : [];
  });
}

/** One read owner per mounted editor; cancellation invalidates every old continuation. */
export function useFileOperation(
  props: Pick<
    CellProps,
    | 'data'
    | 'path'
    | 'schema'
    | 'uischema'
    | 'config'
    | 'enabled'
    | 'handleChange'
  > & { readonly?: boolean },
) {
  const owner = useId();
  const latest = useRef(props);
  const generation = useRef(0);
  const pending = useRef(false);
  const read = useRef<AbortController>();
  const validity = useRef<() => boolean>();
  const [source, setSource] = useState<{ path: string; data: unknown }>();
  const [busy, setBusy] = useState(false);
  const [validation, setValidation] = useFileValidation(props.path, props.data);
  useLayoutEffect(() => {
    latest.current = props;
    if (pending.current && validity.current && !validity.current()) {
      generation.current++;
      pending.current = false;
      read.current?.abort();
    }
  }, [props]);
  const errors =
    validation?.path === props.path && isEqual(validation.value, props.data)
      ? validation.errors
      : [];
  useOwnedAdditionalErrors(`file:${owner}`, errors, { clearOnChange: false });
  const invalidate = () => {
    generation.current++;
    read.current?.abort();
    pending.current = false;
    setBusy(false);
    setValidation(undefined);
  };
  useRegisterPendingChange({
    flush: () => undefined,
    cancel: invalidate,
    isBlocked: () => pending.current && Boolean(validity.current?.()),
  });
  useEffect(
    () => () => {
      generation.current++;
      read.current?.abort();
      pending.current = false;
    },
    [],
  );
  return {
    busy: isActiveFileRead(busy, source, props),
    errors,
    invalidate,
    begin() {
      const token = ++generation.current;
      read.current?.abort();
      const controller = new AbortController();
      read.current = controller;
      setSource({ path: props.path, data: props.data });
      const source = props.data;
      const path = props.path;
      pending.current = true;
      setBusy(true);
      const valid = () =>
        generation.current === token &&
        latest.current.path === path &&
        isEqual(latest.current.data, source) &&
        latest.current.enabled &&
        !latest.current.readonly;
      validity.current = valid;
      return Object.assign(valid, {
        signal: controller.signal,
        finish() {
          if (generation.current === token) {
            pending.current = false;
            setBusy(false);
          }
        },
      });
    },
    publish(value: unknown, next: ErrorObject[]) {
      setValidation({ path: props.path, value, errors: next });
    },
    issue(
      file: { size: number; name?: string },
      schema: JsonSchema,
      options: Record<string, unknown>,
      message: (issue: ReturnType<typeof fileSizeIssues>[number]) => string,
      index?: number,
    ): ErrorObject[] {
      return fileSizeIssues(file, schema, options).map((issue) => ({
        ...issue,
        instancePath:
          dataPathToPointer(props.path) +
          (index === undefined ? '' : `/${index}`),
        schemaPath: '',
        message: message(issue),
      }));
    },
  };
}

/** Native file inputs emit cancel on browsers that expose chooser cancellation. */
export function useFileCancel(clear: () => void) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = root.current;
    node?.addEventListener('cancel', clear, true);
    return () => node?.removeEventListener('cancel', clear, true);
  }, [clear]);
  return root;
}

function isActiveFileRead(
  busy: boolean,
  source: { path: string; data: unknown } | undefined,
  props: { path: string; data: unknown; enabled: boolean; readonly?: boolean },
) {
  return (
    busy &&
    source?.path === props.path &&
    isEqual(source.data, props.data) &&
    props.enabled &&
    !props.readonly
  );
}

export function fileSizeMessage(
  file: { name?: string },
  issue: ReturnType<typeof fileSizeIssues>[number],
  t: ReturnType<typeof useI18n>,
) {
  const lower = issue.keyword.includes('Minimum');
  const key = lower
    ? issue.params.exclusive
      ? 'file.moreThan'
      : 'file.atLeast'
    : issue.params.exclusive
      ? 'file.lessThan'
      : 'file.atMost';
  return t('file.sizeBound', {
    name: file.name ?? '',
    limit: issue.params.limit,
    bound: t(key),
  });
}

type FileValidation = { path: string; value: unknown; errors: ErrorObject[] };
function useFileValidation(path: string, data: unknown) {
  const [validation, setValidation] = useState<FileValidation>();
  const previous = useRef({ path, data });
  useEffect(() => {
    const changed =
      previous.current.path !== path || !isEqual(previous.current.data, data);
    previous.current = { path, data };
    if (
      changed &&
      validation &&
      (validation.path !== path || !isEqual(validation.value, data))
    )
      setValidation(undefined);
  }, [path, data, validation]);
  return [validation, setValidation] as const;
}
