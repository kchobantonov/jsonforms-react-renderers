import { useEffect } from 'react';
import { useGuardedControlChange } from './mutation';
import type { CellProps } from '@jsonforms/core';
import { useDebouncedChange } from './useDebouncedChange';
import { useComposedInput } from './useComposedInput';
const textValue = (text: string) => text || undefined;
/** Restrictions apply to completed stored text, measured in Unicode code points. */
export function useTextInput(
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
  timeout = 0,
) {
  const handleChange = useGuardedControlChange(props);
  const [value, change, clear, flush, pause] = useDebouncedChange(
    handleChange,
    '',
    props.data,
    props.path,
    textValue,
    timeout,
  );
  const options = { ...props.config, ...props.uischema.options };
  const disabled = !props.enabled || props.readonly;
  useEffect(() => {
    if (disabled) pause(true);
  }, [disabled, pause]);
  const composed = useComposedInput(
    String(value),
    props.data,
    props.path,
    (text) => {
      if (disabled) return;
      const length = Array.from(text).length;
      const previous = Array.from(String(value)).length;
      if (
        options.restrict !== false &&
        props.schema.maxLength !== undefined &&
        length > props.schema.maxLength &&
        length >= previous
      )
        return;
      change(text);
    },
    pause,
  );
  return {
    ...composed,
    clear: () => {
      composed.cancel();
      if (!disabled) clear();
    },
    blur: flush,
  };
}
