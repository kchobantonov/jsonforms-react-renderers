import { mergeRendererOptions } from '@chobantonov/jsonforms-react-renderer-common/core/rendererOptions';
import { useNumericInput } from '@chobantonov/jsonforms-react-renderer-common/controls/useNumericInput';
import React from 'react';
import { useMixedScalar } from '@chobantonov/jsonforms-react-renderer-common/mixed/mixedScalar';
import { CellProps, WithClassname } from '@jsonforms/core';
import { InputNumber } from 'antd';
import { AntdClearableInput } from './AntdClearableInput';
import { CLEAR_OFFSET_WITH_HANDLES } from './AntdClearValueButton';

export type AntdNumericInputProps = CellProps &
  WithClassname & {
    inputProps?: React.ComponentProps<typeof InputNumber>;
  };

export const AntdNumericInput = React.memo(function AntdNumericInput(
  props: AntdNumericInputProps & { integerOnly?: boolean },
) {
  const {
    data,
    className,
    id,
    enabled,
    uischema,
    path,
    handleChange: originalHandleChange,
    config,
    inputProps,
  } = props;
  const keepSelectedType = useMixedScalar(path);
  const handleChange = React.useCallback(
    (target: string, value: any) =>
      originalHandleChange(
        target,
        keepSelectedType && value === undefined ? 0 : value,
      ),
    [originalHandleChange, keepSelectedType],
  );
  const appliedUiSchemaOptions = mergeRendererOptions(config, uischema.options);
  const inputStyle = { width: '100%' };

  const numeric = useNumericInput(
    { ...props, handleChange },
    Boolean(props.integerOnly),
    keepSelectedType ? 0 : undefined,
  );
  const onClear = numeric.clear;
  return (
    // The clear button sits over the control rather than in antd's suffix,
    // because `Form.Item` feedback replaces that slot instead of composing with
    // it - so an errored field would lose its clear button. The wider offset
    // keeps it clear of the stepper handles antd reveals on hover.
    <AntdClearableInput
      clearable={appliedUiSchemaOptions.clearable !== false}
      data={data}
      enabled={enabled && !props.readonly}
      offset={CLEAR_OFFSET_WITH_HANDLES}
      onClear={onClear}
    >
      <InputNumber
        stringMode
        value={numeric.value}
        parser={(text) => text ?? ''}
        onStep={(value) => numeric.change(String(value))}
        onInput={(text) => numeric.change(text)}
        className={className}
        id={id}
        disabled={!enabled}
        autoFocus={appliedUiSchemaOptions.focus}
        step={numeric.step}
        style={inputStyle}
        placeholder={appliedUiSchemaOptions.placeholder}
        {...inputProps}
        aria-required={(props as CellProps & { required?: boolean }).required}
        readOnly={(props as CellProps & { readonly?: boolean }).readonly}
        status={numeric.error ? 'error' : inputProps?.status}
      />
      {numeric.error && <span role='alert'>{numeric.error}</span>}
    </AntdClearableInput>
  );
});
