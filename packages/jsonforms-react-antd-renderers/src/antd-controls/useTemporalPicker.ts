import { useTemporalStage } from './useTemporalStage';
import { parseTemporalText } from '@chobantonov/jsonforms-react-renderer-common/formats/temporalParsing';
import { useI18n } from '@chobantonov/jsonforms-react-renderer-common/locale/translate';
import { useTemporalDraft } from './useTemporalDraft';
import React, { useState, useContext, useEffect, useMemo } from 'react';
import { Button, ConfigProvider } from 'antd';
import enUS from 'antd/locale/en_US';
import { temporalDisplayFormat } from '@chobantonov/jsonforms-react-renderer-common/formats/temporalPresentation';
import type { CellProps, WithClassname } from '@jsonforms/core';
import { useJsonForms } from '@jsonforms/react';
import { mergeRendererOptions } from '@chobantonov/jsonforms-react-renderer-common/core/rendererOptions';
import { createOnChangeHandler } from '../util';
import {
  specDateSaveFormat,
  specDateTimeSaveFormat,
  specTimeSaveFormat,
  warnOnSaveFormat,
} from '../util/temporalFormats';
import {
  disabledDateFor,
  disabledTimeFor,
  effectiveRestrict,
  resolveDataBounds,
  temporalBounds,
} from '../util/temporalBounds';
const JSON_SCHEMA_DATE_FORMATS = ['YYYY-MM-DD'];
const JSON_SCHEMA_DATE_TIME_FORMATS = [
  'YYYY-MM-DDTHH:mm:ss.SSSZ',
  'YYYY-MM-DDTHH:mm:ss.SSS',
  'YYYY-MM-DDTHH:mm:ssZ',
  'YYYY-MM-DDTHH:mm:ss',
];
const JSON_SCHEMA_TIME_FORMATS = [
  'HH:mm:ss.SSSZ',
  'HH:mm:ss.SSS',
  'HH:mm:ssZ',
  'HH:mm:ss',
];
const defaults = {
  date: { formats: JSON_SCHEMA_DATE_FORMATS, saveFormat: specDateSaveFormat },
  dateTime: {
    formats: JSON_SCHEMA_DATE_TIME_FORMATS,
    saveFormat: specDateTimeSaveFormat,
  },
  time: { formats: JSON_SCHEMA_TIME_FORMATS, saveFormat: specTimeSaveFormat },
};
const style = { width: '100%' };

export function useTemporalPicker(
  props: CellProps &
    WithClassname & {
      inputProps?: {
        onBlur?: (...args: any[]) => void;
        'aria-describedby'?: string;
      };
    },
  kind: keyof typeof defaults,
) {
  const {
    config,
    uischema,
    schema,
    path,
    data,
    handleChange,
    enabled,
    isValid,
    id,
    className,
  } = props;
  const options = useMemo(
    () => mergeRendererOptions(config, uischema.options),
    [config, uischema.options],
  );
  const context = useJsonForms();
  const t = useI18n();
  const nativeLocale = useNativePickerLocale();
  const [open, setOpen] = useState(false);
  const readonly = (props as CellProps & { readonly?: boolean }).readonly;
  const rootData = context.core?.data;
  const boundsSchema = useMemo(
    () => resolveDataBounds(schema as Record<string, unknown>, path, rootData),
    [schema, path, rootData],
  );
  const format = temporalDisplayFormat(kind, options, context.i18n?.locale);
  const saveFormat = options[`${kind}SaveFormat`] ?? defaults[kind].saveFormat;
  const formats = useMemo(
    () => [saveFormat, format, ...defaults[kind].formats],
    [saveFormat, format, kind],
  );
  useEffect(() => {
    warnOnSaveFormat(schema?.format, saveFormat);
  }, [schema?.format, saveFormat]);
  const value = useMemo(
    () => parseTemporalText(data, formats),
    [data, formats],
  );
  const onChange = useMemo(
    () => createOnChangeHandler(path, handleChange, saveFormat),
    [path, handleChange, saveFormat],
  );
  const restrict = effectiveRestrict(uischema.options, config);
  const precision = temporalPrecision(format);
  const bounds = useMemo(
    () =>
      temporalBounds(
        boundsSchema,
        formats,
        boundPrecision(kind, precision),
        kind === 'time',
      ),
    [boundsSchema, formats, kind, precision],
  );
  const { disabledDate, disabledTime, allowed } = pickerConstraints(
    bounds,
    kind,
    restrict,
    precision,
  );
  const staged = useTemporalStage(
    path,
    data,
    value,
    options.showActions === true,
  );
  const draft = useTemporalDraft({
    data,
    path,
    format,
    mask: options.mask !== false,
    enabled: enabled && !readonly,
    allowed,
    commit: (value) => {
      staged.clear();
      onChange(value);
    },
  });
  return {
    options,
    draftProps: draftInputProps(draft, props),
    draft,
    feedback: temporalFeedback(draft.error, data, value, t('temporal.invalid')),
    disabledDate,
    disabledTime,
    saveFormat,
    pickerProps: {
      value,
      onChange: draft.accept,
      onCalendarChange: staged.select,
      onInput: draft.input,
      format,
      ...pickerInteraction(options, enabled, readonly, open, (next) =>
        staged.open(next, setOpen),
      ),
      ...pickerActions(options, context.i18n?.translate, nativeLocale, () => {
        staged.clear();
        setOpen(false);
      }),
      ...pickerInputPresentation(
        options,
        { enabled, className, id, isValid },
        format,
        draft.error,
      ),
    },
  };
}

function pickerActions(
  options: Record<string, any>,
  translate: ((key: string, fallback?: string) => string) | undefined,
  nativeLocale: NonNullable<typeof enUS.DatePicker>,
  cancel: () => void,
) {
  const label = (
    key: 'okLabel' | 'cancelLabel',
    fallback: string,
    defaultKey: string,
  ) =>
    translate?.(options[key] ?? defaultKey, options[key] ?? fallback) ??
    options[key] ??
    fallback;
  return {
    locale: {
      ...nativeLocale,
      lang: { ...nativeLocale.lang, ok: label('okLabel', 'OK', 'control.ok') },
    },
    renderExtraFooter:
      options.showActions === true
        ? () =>
            React.createElement(
              Button,
              { type: 'text', onClick: cancel },
              label('cancelLabel', 'Cancel', 'control.cancel'),
            )
        : undefined,
  };
}

function draftInputProps(
  draft: ReturnType<typeof useTemporalDraft>,
  props: CellProps & {
    inputProps?: {
      onBlur?: (...args: any[]) => void;
      'aria-describedby'?: string;
    };
  },
) {
  return {
    onBlur: (...args: any[]) => {
      draft.flush();
      props.inputProps?.onBlur?.(...args);
    },
    panelRender: (panel: React.ReactNode) =>
      React.createElement(
        'div',
        { onPointerDownCapture: draft.cancel, onKeyDownCapture: draft.cancel },
        panel,
      ),
    'aria-describedby':
      [
        props.inputProps?.['aria-describedby'],
        draft.error ? `${props.id}-draft-error` : undefined,
      ]
        .filter(Boolean)
        .join(' ') || undefined,
  };
}

function pickerConstraints(
  bounds: ReturnType<typeof temporalBounds>,
  kind: keyof typeof defaults,
  restrict: boolean,
  precision: 'second' | 'minute',
) {
  const allowed = (candidate: import('dayjs').Dayjs) => {
    if (!restrict) return true;
    const comparable =
      kind === 'time' ? candidate.year(2000).month(0).date(1) : candidate;
    return (
      !bounds.empty &&
      !(bounds.min && comparable.isBefore(bounds.min)) &&
      !(bounds.max && comparable.isAfter(bounds.max))
    );
  };
  return {
    allowed,
    disabledDate:
      restrict && kind !== 'time' ? disabledDateFor(bounds) : undefined,
    disabledTime:
      restrict && kind !== 'date'
        ? disabledTimeFor(bounds, kind === 'time', precision)
        : undefined,
  };
}

function temporalFeedback(
  error: string,
  data: unknown,
  value: unknown,
  invalid: string,
) {
  if (error) return error;
  return typeof data === 'string' && data && !value
    ? `${invalid} (${data})`
    : '';
}

function pickerInteraction(
  options: Record<string, any>,
  enabled: boolean,
  readonly: boolean | undefined,
  open: boolean,
  setOpen: (next: boolean) => void,
) {
  const editable = enabled && !readonly;
  return {
    allowClear: editable && options.clearable !== false,
    inputReadOnly: Boolean(readonly),
    preserveInvalidOnBlur: true,
    needConfirm: options.showActions === true,
    open: editable && open,
    onOpenChange: (next: boolean) => {
      if (editable) setOpen(next);
    },
  };
}

function pickerInputPresentation(
  options: Record<string, any>,
  props: Pick<
    CellProps & WithClassname,
    'enabled' | 'className' | 'id' | 'isValid'
  >,
  format: string,
  error: string,
) {
  return {
    suffixIcon: options.pickerIcon as React.ReactNode,
    disabled: !props.enabled,
    className: props.className,
    id: props.id,
    autoFocus: options.focus,
    placeholder: options.placeholder ?? format,
    style,
    status: props.isValid && !error ? undefined : ('error' as const),
  };
}

function boundPrecision(
  kind: keyof typeof defaults,
  precision: 'second' | 'minute',
) {
  return kind === 'date' ? 'day' : precision;
}

function temporalPrecision(format: string) {
  return format.includes('s') ? ('second' as const) : ('minute' as const);
}

function useNativePickerLocale() {
  return (
    useContext(ConfigProvider.ConfigContext).locale?.DatePicker ??
    enUS.DatePicker!
  );
}
