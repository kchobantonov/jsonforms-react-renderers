import { guardedControlChange } from '@chobantonov/jsonforms-react-renderer-common/controls/mutation';
import { mergeRendererOptions } from '@chobantonov/jsonforms-react-renderer-common/core/rendererOptions';
import { CellProps, Formatted, WithClassname } from '@jsonforms/core';
import { Input } from 'antd';
import React from 'react';
import { AntdClearableInput } from './AntdClearableInput';

export const AntdInputNumberFormat = (
  props: CellProps &
    WithClassname &
    Formatted<number> & {
      inputProps?: React.ComponentProps<typeof Input | typeof Input.TextArea>;
    },
) => {
  const { className, id, enabled, uischema, path, config, inputProps } = props;
  const handleChange = guardedControlChange(props);
  const appliedUiSchemaOptions = mergeRendererOptions(config, uischema.options);
  const formattedNumber = props.toFormatted(props.data);

  const onChange = (ev: any) => {
    const validStringNumber = props.fromFormatted(ev.currentTarget.value);
    handleChange(path, validStringNumber);
  };

  let InputComponent: React.ComponentType<any> = Input;

  if (appliedUiSchemaOptions.multi === true) {
    InputComponent = Input.TextArea;
  }

  const inputStyle = { width: '100%' };

  return (
    <AntdClearableInput
      clearable={appliedUiSchemaOptions.clearable !== false}
      data={props.data}
      enabled={enabled && !props.readonly}
      onClear={() => handleChange(path, undefined)}
    >
      <InputComponent
        value={formattedNumber}
        onChange={onChange}
        className={className}
        id={id}
        disabled={!enabled || props.readonly}
        autoFocus={appliedUiSchemaOptions.focus}
        placeholder={appliedUiSchemaOptions.placeholder}
        style={inputStyle}
        {...inputProps}
      />
    </AntdClearableInput>
  );
};
