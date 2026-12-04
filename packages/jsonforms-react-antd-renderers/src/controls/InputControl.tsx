import { getControlHelp } from '@chobantonov/jsonforms-react-renderer-common/controls/controlHelp';
import { ControlProps } from '@jsonforms/core';
import React, { useCallback } from 'react';
import { InputAdornments } from '@chobantonov/jsonforms-react-renderer-common/controls/inputAdornments';

import { AntdCheckbox } from '../antd-controls';
import { ControlFormItem, useCellMode } from '../util';
import { usePreTouchErrors } from '@chobantonov/jsonforms-react-renderer-common/validation/preTouchErrors';
import {
  clearedDynamicPropertyValue,
  useDynamicProperty,
} from '@chobantonov/jsonforms-react-renderer-common/objects/dynamicProperties';

export interface WithInput {
  input: any;
}

export const InputControl = (props: ControlProps & WithInput) => {
  const cell = useCellMode();
  const { id, label, visible, required, input, handleChange } = props;
  /*
    Replaces `useFocus`: the same focus state, plus the touch state pre-touch
    error filtering needs, and the filtered message. With filtering off this
    returns `props.errors` unchanged.
  */
  const { errors, focused, onFocus, onBlur } = usePreTouchErrors(props);
  const isValid = errors.length === 0;
  const preserveDynamicPropertyKey = useDynamicProperty(props.path);
  const handleInputChange = useCallback(
    (changedPath: string, value: unknown) => {
      handleChange(
        changedPath,
        preserveDynamicPropertyKey &&
          changedPath === props.path &&
          value === undefined
          ? clearedDynamicPropertyValue(props.schema, props.rootSchema)
          : value,
      );
    },
    [
      preserveDynamicPropertyKey,
      handleChange,
      props.path,
      props.rootSchema,
      props.schema,
    ],
  );

  const help = getControlHelp({ ...props, errors }, focused);

  const helpId = help ? `${id}-input-help` : undefined;

  const InnerComponent = input;
  const style = { width: '100%' };

  if (!visible) {
    return null;
  }

  return (
    <ControlFormItem
      hideRequiredAsterisk={props.uischema.options?.hideRequiredAsterisk}
      path={props.path}
      required={required}
      errors={isValid ? undefined : errors}
      label={
        input !== AntdCheckbox && props.uischema.label !== false ? label : ''
      }
      help={help ? <span id={helpId}>{help}</span> : null}
      style={style}
      htmlFor={id + '-input'}
      id={id}
    >
      <InputAdornments
        schema={props.schema}
        options={props.uischema.options as Record<string, unknown>}
      >
        <InnerComponent
          {...props}
          handleChange={handleInputChange}
          label={cell || props.uischema.label === false ? '' : label}
          inputProps={{
            onFocus,
            onBlur,
            'aria-describedby': helpId,
            'aria-required': required,
          }}
          id={id + '-input'}
          isValid={isValid}
          visible={visible}
        />
      </InputAdornments>
    </ControlFormItem>
  );
};
