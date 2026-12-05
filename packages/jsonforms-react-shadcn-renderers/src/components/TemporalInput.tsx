import { useComposedInput } from '@chobantonov/jsonforms-react-renderer-common/controls/useComposedInput';
import React, { useLayoutEffect, useRef } from 'react';
import { nextCaret } from '@chobantonov/jsonforms-react-renderer-common/formats/maskFormat';
import type { ControlProps } from '@jsonforms/core';
import { Input } from '@jsonforms-react-shadcn-ui/input';
import type { useTemporalControl } from '../util/useTemporalControl';

export function TemporalInput({
  props,
  temporal,
  id,
}: {
  props: ControlProps;
  temporal: ReturnType<typeof useTemporalControl>;
  id: string;
}) {
  const composed = useComposedInput(
    temporal.text,
    props.data,
    props.path,
    temporal.edit,
  );
  const input = useRef<HTMLInputElement>(null);
  const pendingCaret = useRef<number>();
  useLayoutEffect(() => {
    if (pendingCaret.current !== undefined && input.current?.matches(':focus'))
      input.current.setSelectionRange(
        pendingCaret.current,
        pendingCaret.current,
      );
    pendingCaret.current = undefined;
  }, [composed.value]);
  return (
    <Input
      ref={input}
      id={id}
      value={composed.value}
      placeholder={temporal.placeholder}
      aria-required={props.required}
      aria-invalid={Boolean(props.errors || temporal.error)}
      disabled={!props.enabled}
      readOnly={props.readonly}
      autoFocus={temporal.options.focus === true}
      className='w-full pr-20'
      onCompositionStart={composed.compositionStart}
      onCompositionEnd={(event) =>
        composed.compositionEnd(event.currentTarget.value)
      }
      onChange={(event) => {
        const raw = event.currentTarget.value;
        if (temporal.mask && !composed.composing)
          pendingCaret.current = nextCaret(
            temporal.mask,
            raw,
            event.currentTarget.selectionStart,
            temporal.guide(raw),
            (event.nativeEvent as InputEvent).inputType?.startsWith('delete') ??
              false,
          );
        composed.change(raw);
      }}
    />
  );
}
