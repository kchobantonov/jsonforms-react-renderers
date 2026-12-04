import { parseTemporalText } from '@chobantonov/jsonforms-react-renderer-common/formats/temporalParsing';
import {
  temporalDisplayFormat,
  temporalInputMask,
  guideTemporalInput,
} from '@chobantonov/jsonforms-react-renderer-common/formats/temporalPresentation';
import { useRegisterPendingChange } from '@chobantonov/jsonforms-react-renderer-common/interaction/pendingChanges';
import { useI18n } from '@chobantonov/jsonforms-react-renderer-common/locale/translate';
import type { TimeValue } from './dateTime';
import type { ControlProps } from '@jsonforms/core';
import { useJsonForms } from '@jsonforms/react';
import { useEffect, useMemo, useState } from 'react';
import dayjs from 'dayjs';
import { formatDate } from '@chobantonov/jsonforms-react-renderer-common/formats/dateValues';
import {
  effectiveRestrict,
  resolveDataBounds,
  temporalBounds,
} from '@chobantonov/jsonforms-react-renderer-common/formats/temporalBounds';
import {
  specDateSaveFormat,
  specTimeSaveFormat,
  specDateTimeSaveFormat,
  warnOnSaveFormat,
} from '@chobantonov/jsonforms-react-renderer-common/formats/temporalFormats';

const saveFormats = {
  date: specDateSaveFormat,
  time: specTimeSaveFormat,
  dateTime: specDateTimeSaveFormat,
};

const displayFormats = {
  date: 'YYYY-MM-DD',
  time: 'HH:mm',
  dateTime: 'YYYY-MM-DD HH:mm',
};
const placeholderKeys = {
  date: 'temporal.datePlaceholder',
  time: 'temporal.timePlaceholder',
  dateTime: 'temporal.dateTimePlaceholder',
} as const;

function resolveTimeViews(views: unknown, displayFormat: string) {
  const timeViews = Array.isArray(views)
    ? views.filter((view) => ['hours', 'minutes', 'seconds'].includes(view))
    : [];
  const hasTimeViews = timeViews.length > 0;
  return {
    showHours: !hasTimeViews || timeViews.includes('hours'),
    showMinutes: !hasTimeViews || timeViews.includes('minutes'),
    useSeconds: hasTimeViews
      ? timeViews.includes('seconds')
      : displayFormat.includes('s'),
  };
}

function resolvePresentation(
  options: NonNullable<ControlProps['config']>,
  kind: keyof typeof saveFormats,
  defaultPlaceholder: string,
) {
  const ampm = options.ampm === true;
  const displayFormat: string =
    options[`${kind}Format`] ??
    (kind === 'time' && ampm ? 'hh:mm a' : displayFormats[kind]);
  const saveFormat: string = options[`${kind}SaveFormat`] ?? saveFormats[kind];
  return {
    ampm,
    displayFormat,
    saveFormat,
    placeholder:
      typeof options.placeholder === 'string'
        ? options.placeholder
        : defaultPlaceholder,
    ...resolveTimeViews(options.views, displayFormat),
  };
}

/** Shared serialization and bound policy for the three shadcn pickers. */
export function useTemporalControl(
  props: ControlProps,
  kind: keyof typeof saveFormats,
) {
  const context = useJsonForms();
  const options = { ...props.config, ...props.uischema.options };
  const t = useI18n();
  const presentation = resolvePresentation(
    options,
    kind,
    t(placeholderKeys[kind]),
  );
  presentation.displayFormat = temporalDisplayFormat(
    kind,
    options,
    context.i18n?.locale,
  );
  presentation.placeholder = options.placeholder ?? presentation.displayFormat;
  const { displayFormat, saveFormat, useSeconds } = presentation;
  const mask = useMemo(
    () =>
      options.mask === false ? undefined : temporalInputMask(displayFormat),
    [displayFormat, options.mask],
  );
  useEffect(() => {
    if (options.mask !== false && !mask)
      console.warn(
        'temporal.unsupportedMask: named calendar and custom token formats use unmasked text entry',
      );
  }, [mask, options.mask]);
  const guide = (text: string) => guideTemporalInput(text, mask, displayFormat);
  const [draft, setDraft] = useState<{
    path: string;
    source: unknown;
    text: string;
    error: string;
  }>();
  const [picker, setPicker] = useState<{
    path: string;
    source: unknown;
    value: Date;
  }>();
  const active = matchingDraft(draft, props);
  const staged = matchingDraft(picker, props)?.value;
  useRegisterPendingChange({
    flush: () => undefined,
    cancel: () => {
      setDraft(undefined);
      setPicker(undefined);
    },
    isBlocked: () => Boolean(active?.error || staged),
  });
  useEffect(() => {
    warnOnSaveFormat(props.schema.format, saveFormat);
  }, [props.schema.format, saveFormat]);
  const formats = [
    saveFormat,
    displayFormat,
    'YYYY-MM-DDTHH:mm:ssZ',
    'HH:mm:ssZ',
    'HH:mm:ss',
  ];
  const selected =
    typeof props.data === 'string'
      ? parseTemporalText(props.data, formats)
      : null;
  const selectedTime = timeOf(selected);
  const precision = useSeconds ? 'second' : 'minute';
  const schema = resolveDataBounds(
    props.schema as Record<string, unknown>,
    props.path,
    context.core?.data,
  );
  const bounds = temporalBounds(
    schema,
    formats,
    kind === 'date' ? 'day' : precision,
    kind === 'time',
  );
  const restrict = effectiveRestrict(props.uischema.options, props.config);
  const comparable = (value: Date) => {
    const date = dayjs(value);
    return kind === 'time' ? date.year(2000).month(0).date(1) : date;
  };
  const allowed = (value: Date) => {
    if (!restrict) return true;
    const date = comparable(value);
    return (
      !bounds.empty &&
      !(bounds.min && date.isBefore(bounds.min)) &&
      !(bounds.max && date.isAfter(bounds.max))
    );
  };
  const disabledDate = (value: Date) =>
    restrict &&
    (bounds.empty ||
      Boolean(bounds.min && dayjs(value).isBefore(bounds.min, 'day')) ||
      Boolean(bounds.max && dayjs(value).isAfter(bounds.max, 'day')));
  const commit = (value: Date) => {
    const date = dayjs(value)
      .second(useSeconds || kind === 'date' ? value.getSeconds() : 0)
      .millisecond(0);
    if (props.enabled && !props.readonly && allowed(date.toDate())) {
      props.handleChange(props.path, formatDate(date, saveFormat));
    }
  };
  const stage = (value: Date) => {
    if (!props.enabled || props.readonly) return;
    if (options.showActions === true)
      setPicker({ path: props.path, source: props.data, value });
    else commit(value);
  };
  const edit = (raw: string) => {
    const text = guide(raw);
    if (!props.enabled || props.readonly) return;
    if (!text) {
      setDraft(undefined);
      props.handleChange(props.path, undefined);
      return;
    }
    const date = parseTemporalText(text, displayFormat);
    const error = !date
      ? t('temporal.invalid')
      : !allowed(date!.toDate())
        ? t('temporal.outOfRange')
        : '';
    if (error) setDraft({ path: props.path, source: props.data, text, error });
    else {
      setDraft(undefined);
      commit(date!.toDate());
    }
  };
  return {
    options,
    mask,
    guide,
    text: temporalText(active, selected, props.data, displayFormat),
    error: temporalError(active, staged, allowed, t('temporal.outOfRange')),
    edit,
    staged,
    stage,
    apply: () => {
      if (!staged) return !active?.error;
      if (!allowed(staged)) return false;
      commit(staged);
      setPicker(undefined);
      setDraft(undefined);
      return true;
    },
    cancel: () => {
      setPicker(undefined);
      setDraft(undefined);
    },
    ...temporalActionLabels(options, context.i18n?.translate, t),
    selected,
    selectedTime,
    ...presentation,
    displayText: selected ? formatDate(selected, displayFormat) : undefined,
    allowed,
    disabledDate,
    commit,
    min: restrict ? bounds.min?.toDate() : undefined,
    max: restrict ? bounds.max?.toDate() : undefined,
  };
}

function temporalActionLabels(
  options: Record<string, any>,
  translate: ((key: string, fallback?: string) => string) | undefined,
  t: ReturnType<typeof useI18n>,
) {
  const label = (
    key: 'okLabel' | 'cancelLabel',
    fallback: 'control.apply' | 'control.cancel',
  ) =>
    translate?.(options[key] ?? fallback, options[key] ?? t(fallback)) ??
    options[key] ??
    t(fallback);
  return {
    okLabel: label('okLabel', 'control.apply'),
    cancelLabel: label('cancelLabel', 'control.cancel'),
  };
}

function matchingDraft<T extends { path: string; source: unknown }>(
  draft: T | undefined,
  props: ControlProps,
): T | undefined {
  return draft?.path === props.path && Object.is(draft.source, props.data)
    ? draft
    : undefined;
}
function timeOf(selected: dayjs.Dayjs | null): TimeValue | undefined {
  return selected
    ? {
        hours: selected.hour(),
        minutes: selected.minute(),
        seconds: selected.second(),
      }
    : undefined;
}
function temporalText(
  active: { text: string } | undefined,
  selected: dayjs.Dayjs | null,
  data: unknown,
  format: string,
) {
  if (active) return active.text;
  if (selected) return formatDate(selected, format);
  return typeof data === 'string' ? data : '';
}
function temporalError(
  active: { error: string } | undefined,
  staged: Date | undefined,
  allowed: (value: Date) => boolean,
  message: string,
) {
  if (active) return active.error;
  return staged && !allowed(staged) ? message : '';
}
