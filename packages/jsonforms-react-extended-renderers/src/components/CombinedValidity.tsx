import { useEffect, useLayoutEffect, useRef } from 'react';
import { useJsonForms } from '@jsonforms/react';
import type { ErrorObject } from 'ajv';
import { usePendingSnapshot } from '@chobantonov/jsonforms-react-renderer-common/interaction/pendingChanges';

export interface JsonFormsValidityEvent {
  readonly current: boolean;
  readonly errors: readonly ErrorObject[];
  readonly additionalErrors: readonly ErrorObject[];
  readonly pending: boolean;
  readonly valid: boolean;
}
const empty: ErrorObject[] = [];

/** Errors and pending editors can change validity without changing committed data. */
export function CombinedValidity({
  onChange,
}: {
  onChange: (event: JsonFormsValidityEvent) => void;
}) {
  const { core } = useJsonForms();
  const status = usePendingSnapshot();
  const callback = useRef(onChange);
  useLayoutEffect(() => {
    callback.current = onChange;
  }, [onChange]);
  const errors = core?.errors ?? empty;
  const additionalErrors = core?.additionalErrors ?? empty;
  const current = Boolean(core && core.validationMode !== 'NoValidation');
  useEffect(() => {
    callback.current({
      current,
      errors,
      additionalErrors,
      pending: status.pending,
      valid:
        current &&
        !status.pending &&
        !errors.length &&
        !additionalErrors.length,
    });
  }, [
    core?.data,
    core?.schema,
    current,
    errors,
    additionalErrors,
    status.pending,
  ]);
  return null;
}
