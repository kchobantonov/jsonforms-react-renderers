import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CellProps } from '@jsonforms/core';
import { useRegisterPendingChange } from '../interaction/pendingChanges';
import { useI18n } from '../locale/translate';
import type { I18nKey } from '../locale';
import {
  numericBoundViolation,
  numericBounds,
  numericStep,
  parseNumericInput,
} from './numericPolicy';

type Draft = {
  path: string;
  source: unknown;
  text: string;
  issue: string;
  written?: unknown;
  committed: boolean;
};
/** Preserve original entry text until complete parsing and representation checks succeed. */
export function useNumericInput(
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
  integer: boolean,
  clearValue?: unknown,
) {
  const t = useI18n();
  const [draft, setDraft] = useState<Draft>();
  const options = { ...props.config, ...props.uischema.options };
  const step = numericStep(props.schema, props.uischema.options?.step, integer);
  const disabled = !props.enabled || props.readonly;
  const active =
    draft?.path === props.path &&
    (Object.is(draft.source, props.data) ||
      (draft.committed && Object.is(draft.written, props.data)))
      ? draft
      : undefined;
  const current = useRef(active);
  useLayoutEffect(() => {
    current.current = active;
  }, [active]);
  useEffect(() => {
    if (step.invalid)
      console.warn(
        'numeric.invalidStep: step must be a finite positive ' +
          (integer ? 'integer' : 'number'),
      );
  }, [step.invalid, props.uischema.options?.step, integer]);
  useRegisterPendingChange({
    flush: () => undefined,
    cancel: () => setDraft(undefined),
    isBlocked: () => Boolean(current.current?.issue),
  });
  const change = (text: string, badInput = false) => {
    if (disabled) return;
    const parsed = badInput
      ? ({ kind: 'invalid', reason: 'incomplete' } as const)
      : parseNumericInput(text, integer);
    let issue = parsed.kind === 'invalid' ? t(`numeric.${parsed.reason}`) : '';
    if (parsed.kind === 'value' && options.restrict !== false)
      issue = numericIssue(props.schema, parsed.value, props.data, t);
    const written =
      parsed.kind === 'empty'
        ? clearValue
        : parsed.kind === 'value'
          ? parsed.value
          : undefined;
    const next = {
      path: props.path,
      source: props.data,
      text: text === '' && written != null ? String(written) : text,
      issue,
      written,
      committed: !issue,
    };
    current.current = next;
    setDraft(next);
    if (!issue) props.handleChange(props.path, written);
  };
  return {
    value: active?.text ?? (props.data == null ? '' : String(props.data)),
    error: active?.issue ?? '',
    step: step.value,
    change,
    clear: () => change(''),
  };
}

function numericIssue(
  schema: CellProps['schema'],
  value: number,
  previous: unknown,
  t: ReturnType<typeof useI18n>,
) {
  const violation = numericBoundViolation(schema, value, previous);
  if (!violation) return '';
  const bound = numericBounds(schema)[violation]!;
  const key = bound.exclusive
    ? `exclusive${violation === 'minimum' ? 'Minimum' : 'Maximum'}`
    : violation;
  return t(`numeric.${key}` as I18nKey, { limit: bound.value });
}
