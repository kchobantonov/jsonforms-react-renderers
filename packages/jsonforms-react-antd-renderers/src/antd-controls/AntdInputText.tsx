import { mergeRendererOptions } from '@chobantonov/jsonforms-react-renderer-common/core/rendererOptions';
import { useTextInput } from '@chobantonov/jsonforms-react-renderer-common/controls/useTextInput';
import { useMixedScalar } from '@chobantonov/jsonforms-react-renderer-common/mixed/mixedScalar';
import { CellProps, WithClassname } from '@jsonforms/core';
import { AutoComplete, AutoCompleteProps, Input } from 'antd';
import every from 'lodash/every';
import isArray from 'lodash/isArray';
import isString from 'lodash/isString';
import React, { CSSProperties } from 'react';
import { useFocus } from '@chobantonov/jsonforms-react-renderer-common/controls/useFocus';
import { AntdClearableInput } from './AntdClearableInput';

type ElementType<T> = T extends (infer U)[] ? U : never;
type AutoCompleteOption = ElementType<AutoCompleteProps['options']>;

export const AntdInputText = React.memo(function AntdInputText(
  props: CellProps &
    WithClassname & {
      inputProps?: React.ComponentProps<
        | typeof Input
        | typeof Input.TextArea
        | typeof Input.Password
        | typeof AutoComplete
      >;
    },
) {
  const [focused, onFocus, onBlur] = useFocus();

  const {
    data,
    config,
    className,
    id,
    enabled,
    uischema,
    path,
    handleChange: originalHandleChange,
    schema,
    inputProps,
  } = props;
  const keepEmptyString = useMixedScalar(path);
  const handleChange = React.useCallback(
    (target: string, value: any) =>
      originalHandleChange(
        target,
        keepEmptyString && value === undefined ? '' : value,
      ),
    [originalHandleChange, keepEmptyString],
  );
  const maxLength = schema.maxLength;
  const appliedUiSchemaOptions = mergeRendererOptions(config, uischema.options);

  const text = useTextInput({ ...props, handleChange }, 300);
  const onClear = text.clear;
  let InputComponent: React.ComponentType<any> = Input;

  const specificProps: Record<string, any> = {};

  const suggestions = appliedUiSchemaOptions?.suggestion;

  if (isArray(suggestions) && every(suggestions, isString)) {
    const options: AutoCompleteOption[] = (suggestions as string[]).map(
      (suggestion) => ({ value: suggestion }),
    );
    InputComponent = AutoComplete;
    specificProps.children = (
      <Input
        onCompositionStart={text.compositionStart}
        onCompositionEnd={(event) =>
          text.compositionEnd(event.currentTarget.value)
        }
      />
    );

    (specificProps as AutoCompleteProps).options = options;
    (specificProps as AutoCompleteProps).filterOption = true;
    (specificProps as AutoCompleteProps).popupMatchSelectWidth = true;
  }

  const inputStyle: CSSProperties = { width: '100%' };

  if (appliedUiSchemaOptions.multi) {
    inputStyle.resize = 'vertical';
    inputStyle.overflow = 'auto';
    InputComponent = Input.TextArea;

    specificProps.rows = 5;
    specificProps.autoSize = { minRows: 5, maxRows: 5 };
  }

  return (
    <AntdClearableInput
      clearable={appliedUiSchemaOptions.clearable !== false}
      data={data}
      enabled={enabled && !props.readonly}
      onClear={onClear}
    >
      <InputComponent
        value={text.value}
        onChange={(event: any) =>
          text.change(typeof event === 'string' ? event : event.target.value)
        }
        className={className}
        id={id}
        disabled={!enabled}
        autoFocus={appliedUiSchemaOptions.focus}
        style={inputStyle}
        onFocus={onFocus}
        placeholder={appliedUiSchemaOptions.placeholder}
        count={
          maxLength !== undefined
            ? {
                max: maxLength,
                show: focused,
                strategy: (value: string) => Array.from(value).length,
              }
            : undefined
        }
        {...specificProps}
        {...inputProps}
        readOnly={(props as CellProps & { readonly?: boolean }).readonly}
        onBlur={(event: React.FocusEvent<HTMLInputElement>) => {
          text.blur();
          onBlur();
          inputProps?.onBlur?.(event as never);
        }}
        onCompositionStart={text.compositionStart}
        onCompositionEnd={(event: React.CompositionEvent<HTMLInputElement>) =>
          text.compositionEnd(event.currentTarget.value)
        }
      />
    </AntdClearableInput>
  );
});
