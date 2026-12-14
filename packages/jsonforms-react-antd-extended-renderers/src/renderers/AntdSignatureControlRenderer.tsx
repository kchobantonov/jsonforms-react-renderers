import { SignatureField } from '@chobantonov/jsonforms-react-extended-renderers';
import { ControlFormItem } from '@chobantonov/jsonforms-react-antd-renderers';
import { usePreTouchErrors } from '@chobantonov/jsonforms-react-renderer-common/validation/preTouchErrors';
import { ControlProps } from '@jsonforms/core';
import { withJsonFormsControlProps } from '@jsonforms/react';
import { Button, theme } from 'antd';
import React from 'react';

const Action = React.forwardRef<
  HTMLButtonElement,
  React.ComponentPropsWithoutRef<'button'> & { primary?: boolean }
>(
  (
    {
      primary,
      children,
      id,
      disabled,
      autoFocus,
      title,
      onClick,
      'aria-label': ariaLabel,
    },
    ref,
  ) => (
    <Button
      ref={ref}
      id={id}
      aria-label={ariaLabel}
      disabled={disabled}
      autoFocus={autoFocus}
      onClick={onClick}
      title={title}
      htmlType='button'
      type={primary ? 'primary' : 'default'}
    >
      {children}
    </Button>
  ),
);

Action.displayName = 'SignatureAction';

const AntdSignatureControl = (props: ControlProps) => {
  const { errors, onFocus, onBlur } = usePreTouchErrors(props);
  const { token } = theme.useToken();
  const options = { ...props.config, ...props.uischema.options };
  if (!props.visible) return null;
  return (
    <ControlFormItem
      id={props.id}
      htmlFor={props.id}
      label={props.label}
      required={props.required}
      hideRequiredAsterisk={options.hideRequiredAsterisk}
      errors={errors}
      help={errors || props.description}
    >
      <div onFocus={onFocus} onBlur={onBlur}>
        <SignatureField
          id={props.id}
          label={props.label}
          path={props.path}
          value={props.data}
          invalid={!!errors}
          editable={props.enabled && !props.readonly}
          clearable={options.clearable !== false}
          config={props.config}
          options={options}
          colors={{
            surface: token.colorBgContainer,
            border: token.colorBorder,
            active: token.colorPrimary,
            invalid: token.colorError,
            muted: token.colorTextSecondary,
          }}
          focus={options.focus === true}
          Action={Action}
          onChange={(value) => props.handleChange(props.path, value)}
        />
      </div>
    </ControlFormItem>
  );
};
export const AntdSignatureControlRenderer =
  withJsonFormsControlProps(AntdSignatureControl);
