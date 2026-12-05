import { TemporalTrigger, TemporalClear } from '../components/TemporalButtons';
import { TemporalInput } from '../components/TemporalInput';
import { TemporalActions } from '../components/TemporalActions';
import { useTemporalControl } from '../util/useTemporalControl';
import {
  ControlProps,
  isTimeControl,
  RankedTester,
  rankWith,
} from '@jsonforms/core';
import React from 'react';
import { TimePicker } from '../components/TimePicker';
import { Popover, PopoverContent } from '@jsonforms-react-shadcn-ui/popover';
import { formatTimeValue, parseTimeValue } from '../util/dateTime';
import { InputShell, makeId } from './InputControl';

export const ShadcnTimeControl = (props: ControlProps) => {
  const { data, description, enabled, errors, label, required, visible } =
    props;
  const temporal = useTemporalControl(props, 'time');
  const [open, setOpen] = React.useState(false);

  if (!visible) return null;

  const id = makeId(props.path, label);
  const { selectedTime: committed, ampm, useSeconds } = temporal;
  const selected = temporal.staged
    ? {
        hours: temporal.staged.getHours(),
        minutes: temporal.staged.getMinutes(),
        seconds: temporal.staged.getSeconds(),
      }
    : committed;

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
          onOpenChange={(next) => {
            if (!next) temporal.cancel();
            setOpen(next);
          }}
        >
          <TemporalInput props={props} temporal={temporal} id={id} />
          <TemporalTrigger props={props} temporal={temporal} time={true} />
          <PopoverContent align='start' className='w-auto p-4'>
            <TimePicker
              value={
                selected
                  ? formatTimeValue(selected, true)
                  : typeof data === 'string'
                    ? data
                    : undefined
              }
              useSeconds={useSeconds}
              showHours={temporal.showHours}
              showMinutes={temporal.showMinutes}
              ampm={ampm}
              disabled={!enabled || props.readonly}
              isAllowed={(time) =>
                temporal.allowed(
                  new Date(2000, 0, 1, time.hours, time.minutes, time.seconds),
                )
              }
              onChange={(value) => {
                const time = parseTimeValue(value);
                if (time) {
                  const date = new Date(
                    2000,
                    0,
                    1,
                    time.hours,
                    time.minutes,
                    time.seconds,
                  );
                  temporal.stage(date);
                }
              }}
            />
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

export const timeControlTester: RankedTester = rankWith(4, isTimeControl);
