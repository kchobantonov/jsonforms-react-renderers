import { useCallback, useLayoutEffect, useRef } from 'react';
import type { CellProps } from '@jsonforms/core';

/** Enabled state alone does not authorize writes under separate readonly state. */
export function guardedControlChange(
  props: Pick<CellProps, 'enabled' | 'handleChange'> & { readonly?: boolean },
) {
  return (path: string, value: unknown) => {
    if (props.enabled && !props.readonly) props.handleChange(path, value);
  };
}

/** Scheduled work checks the permissions at delivery, rather than at enqueue time. */
export function useGuardedControlChange(
  props: Parameters<typeof guardedControlChange>[0],
) {
  const current = useRef(props);
  useLayoutEffect(() => {
    current.current = props;
  });
  return useCallback(
    (path: string, value: unknown) =>
      guardedControlChange(current.current)(path, value),
    [],
  );
}
