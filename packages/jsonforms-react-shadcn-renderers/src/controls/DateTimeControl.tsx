import { TemporalTrigger, TemporalClear } from '../components/TemporalButtons';
import { TemporalInput } from '../components/TemporalInput';
import { TemporalActions } from '../components/TemporalActions';
import { useTemporalControl } from '../util/useTemporalControl';
import {
  ControlProps,
  isDateTimeControl,
  RankedTester,
  rankWith,
} from '@jsonforms/core';
import React from 'react';
import { TimePicker } from '../components/TimePicker';
import { Calendar } from '@jsonforms-react-shadcn-ui/calendar';
import { Popover, PopoverContent } from '@jsonforms-react-shadcn-ui/popover';
import { TimeValue, formatTimeValue, parseTimeValue } from '../util/dateTime';
import { InputShell, makeId } from './InputControl';

export const ShadcnDateTimeControl = (props: ControlProps) => {
  const { data, description, enabled, errors, label, path, required, visible } =
    props;
  const temporal = useTemporalControl(props, 'dateTime');
  const [open, setOpen] = React.useState(false);
  const [calendarYear] = React.useState(() => new Date().getFullYear());
  const [draftDate, setDraftDate] = React.useState<Date>();
  const [draftTime, setDraftTime] = React.useState<TimeValue>();

  if (!visible) return null;

  const id = makeId(path, label);
  const selectedDate = temporal.selected?.toDate();
  const { selectedTime, ampm, useSeconds } = temporal;

  const updateValue = (date: Date | undefined, time: TimeValue | undefined) => {
    if (date && time) {
      const value = new Date(date);
      value.setHours(time.hours, time.minutes, time.seconds, 0);
      temporal.stage(value);
    }
  };

  return (
    <InputShell
      {...props}
      id={id}
      label={label}
      required={required}
      description={description}
      errors={[errors, temporal.error].filter(Boolean).join('\n')}
    >
      <div className='group relative w-full'>
        <Popover
          open={open}
          onOpenChange={(nextOpen) => {
            if (!nextOpen) temporal.cancel();
            setOpen(nextOpen);
            if (nextOpen) {
              setDraftDate(selectedDate);
              setDraftTime(selectedTime);
            }
          }}
        >
          <TemporalInput props={props} temporal={temporal} id={id} />
          <TemporalTrigger props={props} temporal={temporal} time={false} />
          <PopoverContent align='start' className='w-auto p-2'>
            <Calendar
              mode='single'
              disabled={temporal.disabledDate}
              selected={draftDate}
              defaultMonth={draftDate ?? selectedDate}
              captionLayout='dropdown'
              startMonth={new Date(calendarYear - 100, 0)}
              endMonth={new Date(calendarYear + 20, 11)}
              onSelect={(date) => {
                const nextTime =
                  draftTime ??
                  selectedTime ??
                  ({ hours: 0, minutes: 0, seconds: 0 } as TimeValue);
                setDraftDate(date);
                setDraftTime(nextTime);
                updateValue(date, nextTime);
              }}
            />
            <div className='border-t p-2 pt-3'>
              <TimePicker
                value={
                  draftTime
                    ? formatTimeValue(draftTime, true)
                    : typeof data === 'string'
                      ? data
                      : undefined
                }
                useSeconds={useSeconds}
                showHours={temporal.showHours}
                showMinutes={temporal.showMinutes}
                ampm={ampm}
                disabled={!enabled || props.readonly}
                isAllowed={(time) => {
                  const date = new Date(
                    draftDate ?? selectedDate ?? new Date(),
                  );
                  date.setHours(time.hours, time.minutes, time.seconds, 0);
                  return temporal.allowed(date);
                }}
                onChange={(value) => {
                  const nextTime = parseTimeValue(value);
                  setDraftTime(nextTime);
                  updateValue(draftDate ?? selectedDate, nextTime);
                }}
              />
            </div>
            <TemporalActions
              done
              temporal={temporal}
              close={() => setOpen(false)}
            />
          </PopoverContent>
        </Popover>
        <TemporalClear props={props} cancel={temporal.cancel} />
      </div>
    </InputShell>
  );
};

export const dateTimeControlTester: RankedTester = rankWith(
  4,
  isDateTimeControl,
);
