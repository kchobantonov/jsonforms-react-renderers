import { mergeRendererOptions } from '@chobantonov/jsonforms-react-renderer-common/core/rendererOptions';
import { getControlHelp } from '@chobantonov/jsonforms-react-renderer-common/controls/controlHelp';
import { ControlFormItem } from '../util';
import { useDebouncedChange } from '@chobantonov/jsonforms-react-renderer-common/controls/useDebouncedChange';
import { usePreTouchErrors } from '@chobantonov/jsonforms-react-renderer-common/validation/preTouchErrors';
import React from 'react';
import {
  ControlProps,
  isDateControl,
  isTimeControl,
  or,
  RankedTester,
  rankWith,
} from '@jsonforms/core';
import { withJsonFormsControlProps } from '@jsonforms/react';
import { Input } from 'antd';

export const NativeControl = (props: ControlProps) => {
  const {
    id,
    label,
    schema,
    enabled,
    visible,
    required,
    path,
    handleChange,
    data,
    config,
  } = props;
  // See `usePreTouchErrors`; with filtering off this is `props.errors`.
  const { errors, focused, onFocus, onBlur } = usePreTouchErrors(props);
  const isValid = errors.length === 0;
  const appliedUiSchemaOptions = mergeRendererOptions(
    config,
    props.uischema.options,
  );
  const [inputValue, onChange, , flush] = useDebouncedChange(
    handleChange,
    '',
    data,
    path,
  );
  const fieldType = appliedUiSchemaOptions.format ?? schema.format;
  const help = getControlHelp({ ...props, errors }, focused);

  const inputStyle = { width: '100%' };

  if (!visible) {
    return null;
  }

  return (
    <ControlFormItem
      hideRequiredAsterisk={props.uischema.options?.hideRequiredAsterisk}
      path={props.path}
      errors={!isValid ? errors : undefined}
      required={required}
      label={label}
      help={help}
      htmlFor={id + '-input'}
      id={id}
    >
      <Input
        id={id + '-input'}
        type={fieldType}
        disabled={!enabled}
        style={inputStyle}
        onFocus={onFocus}
        onBlur={() => {
          flush();
          onBlur();
        }}
        value={inputValue}
        onChange={onChange}
      />
    </ControlFormItem>
  );
};

export const nativeControlTester: RankedTester = rankWith(
  2,
  or(isDateControl, isTimeControl),
);

export default withJsonFormsControlProps(NativeControl);
