import React from 'react';
import { Clock3, CalendarIcon, CalendarClock } from 'lucide-react';
import { Button } from '@jsonforms-react-shadcn-ui/button';
import { PopoverTrigger } from '@jsonforms-react-shadcn-ui/popover';
import { ClearValueButton } from './ClearValueButton';
import { useI18n } from '@chobantonov/jsonforms-react-renderer-common/locale/translate';
import type { ControlProps } from '@jsonforms/core';
import type { useTemporalControl } from '../util/useTemporalControl';

type Temporal = ReturnType<typeof useTemporalControl>;
export function TemporalTrigger({
  props,
  temporal,
  time,
}: {
  props: ControlProps;
  temporal: Temporal;
  time?: boolean;
}) {
  const Icon = time
    ? Clock3
    : props.schema.format === 'date-time'
      ? CalendarClock
      : CalendarIcon;
  const icon = <Icon className='h-4 w-4' />;
  return (
    <PopoverTrigger asChild>
      <Button
        id={`${'shadcn-jsonforms-' + (props.path || props.label || 'root')}-picker`}
        type='button'
        variant='ghost'
        className='absolute end-10 top-0 h-full px-2'
        disabled={!props.enabled || props.readonly}
        aria-label={props.label || temporal.placeholder}
      >
        {React.isValidElement(temporal.options.pickerIcon)
          ? temporal.options.pickerIcon
          : icon}
      </Button>
    </PopoverTrigger>
  );
}
export function TemporalClear({
  props,
  cancel,
}: {
  props: ControlProps;
  cancel: () => void;
}) {
  const text = useI18n();
  const key =
    props.schema.format === 'time'
      ? 'temporal.clearTime'
      : props.schema.format === 'date-time'
        ? 'temporal.clearDateTime'
        : 'temporal.clearDate';
  return (
    <ClearValueButton
      label={text(key)}
      trailingControlSpace={0}
      clearable={
        props.uischema.options?.clearable ?? props.config?.clearable ?? true
      }
      data={props.data}
      enabled={props.enabled}
      readonly={props.readonly}
      onClear={() => {
        cancel();
        props.handleChange(props.path, undefined);
      }}
    />
  );
}
export function TemporalDone({
  temporal,
  close,
}: {
  temporal: Temporal;
  close: () => void;
}) {
  const text = useI18n();
  return temporal.options.showActions ? null : (
    <div className='flex justify-end p-2'>
      <Button type='button' size='sm' onClick={close}>
        {text('control.done')}
      </Button>
    </div>
  );
}
