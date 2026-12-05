import { RequiredState } from '@chobantonov/jsonforms-react-renderer-common/controls/RequiredState';
import { useNumericInput } from '@chobantonov/jsonforms-react-renderer-common/controls/useNumericInput';
import { useTextInput } from '@chobantonov/jsonforms-react-renderer-common/controls/useTextInput';
import { useMixedScalar } from '@chobantonov/jsonforms-react-renderer-common/mixed/mixedScalar';
import { usePreTouchErrors } from '@chobantonov/jsonforms-react-renderer-common/validation/preTouchErrors';
import { useJsonForms } from '@jsonforms/react';
import {
  getControlHelp,
  ControlHelpProps,
} from '@chobantonov/jsonforms-react-renderer-common/controls/controlHelp';
import { ControlProps } from '@jsonforms/core';
import React, { useContext } from 'react';
import { InputAdornments } from '@chobantonov/jsonforms-react-renderer-common/controls/inputAdornments';
import { ShadcnCellMode } from '../cells/asCell';
import { ClearValueButton } from '../components/ClearValueButton';
import { Input } from '@jsonforms-react-shadcn-ui/input';

export const toStringValue = (value: unknown) =>
  value === undefined ? '' : String(value);

export const makeId = (path: string, label?: string) =>
  `shadcn-jsonforms-${path || label || 'root'}`.replace(/[^a-zA-Z0-9_-]/g, '-');

export const InputShell = ({
  id,
  label,
  required,
  description,
  errors: rawErrors,
  path = '',
  schema,
  children,
  config,
  uischema,
}: React.PropsWithChildren<
  ControlHelpProps & {
    config?: ControlHelpProps['config'] & { hideRequiredAsterisk?: boolean };
    uischema?: ControlHelpProps['uischema'] & {
      label?: ControlProps['uischema']['label'];
      options?: { hideRequiredAsterisk?: boolean };
    };
    id: string;
    path?: string;
    schema?: ControlProps['schema'];
    label?: string;
    required?: boolean;
    description?: string;
    errors?: string;
  }
>) => {
  const ctx = useJsonForms();
  const { errors, focused, onFocus, onBlur } = usePreTouchErrors({
    errors: rawErrors,
    path,
    schema,
    config: config ?? ctx.config,
    uischema: uischema as ControlProps['uischema'],
  });
  const help = getControlHelp(
    { description, errors, config: config ?? ctx.config, uischema },
    focused,
  );
  const cell = useContext(ShadcnCellMode);
  const adornmentOptions = uischema?.options as
    | Record<string, unknown>
    | undefined;
  const adorned = (
    <InputAdornments schema={schema} options={adornmentOptions}>
      {children}
    </InputAdornments>
  );
  if (cell)
    return (
      <div
        className='shadcn-jsonforms-cell'
        title={errors || undefined}
        onFocusCapture={onFocus}
        onBlurCapture={onBlur}
      >
        <RequiredState required={required} path={path}>
          {adorned}
        </RequiredState>
      </div>
    );
  return (
    <div
      className='shadcn-jsonforms-field'
      onFocusCapture={onFocus}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node))
          onBlur();
      }}
    >
      {label && uischema?.label !== false ? (
        <label className='shadcn-jsonforms-label' htmlFor={id}>
          {label}
          {required &&
          !(
            uischema?.options?.hideRequiredAsterisk ??
            (config ?? ctx.config)?.hideRequiredAsterisk
          ) ? (
            <span aria-hidden='true'> *</span>
          ) : null}
        </label>
      ) : null}
      <RequiredState required={required} path={path}>
        {adorned}
      </RequiredState>
      {help && !errors ? (
        <div className='shadcn-jsonforms-description'>{help}</div>
      ) : null}
      {errors ? (
        <div
          id={`${id}-errors`}
          role='alert'
          className='shadcn-jsonforms-error'
        >
          {errors}
        </div>
      ) : null}
    </div>
  );
};

export const ShadcnInputControl = ({
  data,
  schema,
  config,
  description,
  enabled,
  errors,
  handleChange: originalHandleChange,
  label,
  path,
  required,
  readonly,
  uischema,
  visible,
  type = 'text',
  suggestions,
}: ControlProps & { type?: string; suggestions?: string[] }) => {
  const keepEmptyString = useMixedScalar(path);
  const handleChange = (target: string, value: any) =>
    originalHandleChange(
      target,
      keepEmptyString && value === undefined ? '' : value,
    );
  const text = useTextInput({
    data,
    schema,
    config,
    enabled,
    readonly,
    uischema,
    path,
    handleChange,
  } as ControlProps);
  if (!visible) return null;
  const id = makeId(path, label);
  const inputType = uischema.options?.format ?? type;

  return (
    <InputShell
      path={path}
      schema={schema}
      config={config}
      uischema={uischema}
      id={id}
      label={label}
      required={required}
      description={description}
      errors={errors}
    >
      <div className='group relative w-full'>
        <Input
          id={id}
          className='shadcn-jsonforms-input pr-10'
          type={inputType}
          disabled={
            !enabled ||
            (readonly &&
              !(
                uischema.options?.separateReadonlyFromDisabled ??
                config?.separateReadonlyFromDisabled
              ))
          }
          readOnly={readonly}
          aria-required={required}
          aria-invalid={Boolean(errors)}
          aria-describedby={errors ? `${id}-errors` : undefined}
          list={suggestions ? `${id}-suggestions` : undefined}
          value={text.value}
          onChange={(event) => text.change(event.currentTarget.value)}
          onCompositionStart={text.compositionStart}
          onCompositionEnd={(event) =>
            text.compositionEnd(event.currentTarget.value)
          }
        />
        {suggestions && (
          <datalist id={`${id}-suggestions`}>
            {suggestions.map((value) => (
              <option key={value} value={value} />
            ))}
          </datalist>
        )}
        <ClearValueButton
          clearable={uischema.options?.clearable ?? config?.clearable ?? true}
          data={data}
          enabled={enabled}
          readonly={readonly}
          onClear={text.clear}
        />
      </div>
    </InputShell>
  );
};

export const ShadcnNumberControl = (
  props: ControlProps & { integer?: boolean },
) => {
  const { config, data, enabled, path, readonly, uischema, visible } = props;
  const keepSelectedType = useMixedScalar(path);
  const numeric = useNumericInput(
    props,
    Boolean(props.integer),
    keepSelectedType ? 0 : undefined,
  );
  if (!visible) return null;
  const id = makeId(path, props.label);

  return (
    <InputShell
      {...props}
      id={id}
      label={props.label}
      required={props.required}
      description={props.description}
      errors={[props.errors, numeric.error].filter(Boolean).join('\n')}
    >
      <div className='group relative w-full'>
        <Input
          id={id}
          className='shadcn-jsonforms-input'
          style={{ paddingInlineEnd: 64 }}
          type='number'
          step={numeric.step}
          disabled={
            !enabled ||
            (readonly &&
              !(
                uischema.options?.separateReadonlyFromDisabled ??
                config?.separateReadonlyFromDisabled
              ))
          }
          readOnly={readonly}
          aria-required={props.required}
          value={numeric.value}
          onChange={(event) =>
            numeric.change(
              event.currentTarget.value,
              event.currentTarget.validity.badInput,
            )
          }
        />
        <ClearValueButton
          trailingControlSpace={24}
          clearable={uischema.options?.clearable ?? config?.clearable ?? true}
          data={data}
          enabled={enabled}
          readonly={readonly}
          onClear={numeric.clear}
        />
      </div>
    </InputShell>
  );
};
