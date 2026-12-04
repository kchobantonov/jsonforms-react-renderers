import { useTextInput } from '@chobantonov/jsonforms-react-renderer-common/controls/useTextInput';
import {
  ControlProps,
  isStringControl,
  RankedTester,
  rankWith,
} from '@jsonforms/core';
import React from 'react';
import { ShadcnInputControl, InputShell, makeId } from './InputControl';
import { Textarea } from '@jsonforms-react-shadcn-ui/textarea';

export const ShadcnTextControl = (props: ControlProps) => {
  const text = useTextInput(props);
  if (!props.visible) return null;
  if (!props.uischema.options?.multi) {
    return <ShadcnInputControl {...props} type='text' />;
  }
  const id = makeId(props.path, props.label);
  return (
    <InputShell
      {...props}
      id={id}
      label={props.label}
      required={props.required}
      description={props.description}
      errors={props.errors}
    >
      <Textarea
        id={id}
        value={text.value}
        disabled={
          !props.enabled ||
          (props.readonly &&
            !(
              props.uischema.options?.separateReadonlyFromDisabled ??
              props.config?.separateReadonlyFromDisabled
            ))
        }
        readOnly={props.readonly}
        aria-required={props.required}
        aria-invalid={Boolean(props.errors)}
        aria-describedby={props.errors ? `${id}-errors` : undefined}
        onChange={(event) => text.change(event.currentTarget.value)}
        onCompositionStart={text.compositionStart}
        onCompositionEnd={(event) =>
          text.compositionEnd(event.currentTarget.value)
        }
      />
    </InputShell>
  );
};

export const textControlTester: RankedTester = rankWith(1, isStringControl);
