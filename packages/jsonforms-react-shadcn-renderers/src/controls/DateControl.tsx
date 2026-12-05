import { TemporalTrigger, TemporalClear } from '../components/TemporalButtons';
import { TemporalInput } from '../components/TemporalInput';
import { TemporalActions } from '../components/TemporalActions';
import { resolveIntlLocale } from '@chobantonov/jsonforms-react-renderer-common/locale/intl';
import { useI18n } from '@chobantonov/jsonforms-react-renderer-common/locale/translate';
import { useTemporalControl } from '../util/useTemporalControl';
import {
  ControlProps,
  isDateControl,
  RankedTester,
  rankWith,
} from '@jsonforms/core';
import React from 'react';
import { parse } from 'date-fns/parse';
import { isValid } from 'date-fns/isValid';
import { useJsonForms } from '@jsonforms/react';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@jsonforms-react-shadcn-ui/select';
import { Calendar } from '@jsonforms-react-shadcn-ui/calendar';
import { Popover, PopoverContent } from '@jsonforms-react-shadcn-ui/popover';
import { InputShell, makeId } from './InputControl';

export const ShadcnDateControl = (props: ControlProps) => {
  const text = useI18n();
  const {
    data,
    description,
    enabled,
    errors,
    handleChange,
    label,
    path,
    required,
    uischema,
    visible,
  } = props;
  const temporal = useTemporalControl(props, 'date');
  const ctx = useJsonForms();
  const options = { ...props.config, ...uischema.options };
  const datePattern = (value: string) =>
    value.replace(/\[([^\]]*)\]|YYYY|YY|DD|D/g, (token, literal) =>
      literal !== undefined
        ? "'" + literal + "'"
        : { YYYY: 'yyyy', YY: 'yy', DD: 'dd', D: 'd' }[token]!,
    );
  const saveFormat =
    typeof options.dateSaveFormat === 'string'
      ? datePattern(options.dateSaveFormat)
      : 'yyyy-MM-dd';
  const selectedDate =
    typeof data === 'string'
      ? parse(data, saveFormat, new Date(2000, 0, 1))
      : undefined;
  const selected =
    selectedDate && isValid(selectedDate) ? selectedDate : undefined;
  const monthYearOnly =
    Array.isArray(options.views) &&
    options.views.includes('month') &&
    options.views.includes('year') &&
    !options.views.includes('day') &&
    !options.views.includes('date');
  const [initialDate] = React.useState(() => new Date());
  const [draft, setDraft] = React.useState(selected ?? initialDate);
  const [open, setOpen] = React.useState(false);
  const [calendarYear] = React.useState(() => new Date().getFullYear());

  if (!visible) return null;

  const id = makeId(path, label);

  const chooseMonthYear = (value: Date) => {
    setDraft(value);
    temporal.stage(value);
  };
  const disabledDates = temporal.disabledDate;
  const { min, max } = temporal;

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
          onOpenChange={(value) => {
            if (!value) temporal.cancel();
            if (value) setDraft(selected ?? new Date());
            setOpen(value);
          }}
        >
          <TemporalInput props={props} temporal={temporal} id={id} />
          <TemporalTrigger props={props} temporal={temporal} time={false} />
          <PopoverContent align='start' className='w-auto p-0'>
            {monthYearOnly ? (
              <div className='space-y-4 p-3'>
                <div className='flex gap-2'>
                  <Select
                    value={String(draft.getMonth())}
                    onValueChange={(value) =>
                      chooseMonthYear(
                        new Date(draft.getFullYear(), Number(value), 1),
                      )
                    }
                  >
                    <SelectTrigger
                      aria-label={text('temporal.month')}
                      className='w-36'
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Array.from({ length: 12 }, (_, month) => (
                        <SelectItem key={month} value={String(month)}>
                          {new Intl.DateTimeFormat(
                            resolveIntlLocale(ctx.i18n?.locale),
                            {
                              month: 'long',
                            },
                          ).format(new Date(2000, month, 1))}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select
                    value={String(draft.getFullYear())}
                    onValueChange={(value) =>
                      chooseMonthYear(
                        new Date(Number(value), draft.getMonth(), 1),
                      )
                    }
                  >
                    <SelectTrigger
                      aria-label={text('temporal.year')}
                      className='w-24'
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Array.from(
                        {
                          length:
                            (max?.getFullYear() ?? calendarYear + 100) -
                            (min?.getFullYear() ?? calendarYear - 100) +
                            1,
                        },
                        (_, index) =>
                          (min?.getFullYear() ?? calendarYear - 100) + index,
                      ).map((year) => (
                        <SelectItem key={year} value={String(year)}>
                          {year}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <TemporalActions
                  temporal={temporal}
                  close={() => setOpen(false)}
                />
              </div>
            ) : (
              <Calendar
                mode='single'
                selected={temporal.staged ?? selected}
                defaultMonth={selected}
                onSelect={(date) => {
                  if (date) temporal.stage(date);
                  else if (enabled && !props.readonly)
                    handleChange(path, undefined);
                  if (!temporal.options.showActions) setOpen(false);
                }}
                disabled={disabledDates}
                captionLayout='dropdown'
                startMonth={min ?? new Date(calendarYear - 100, 0)}
                endMonth={max ?? new Date(calendarYear + 20, 11)}
              />
            )}
            {!monthYearOnly && (
              <TemporalActions
                temporal={temporal}
                close={() => setOpen(false)}
              />
            )}
          </PopoverContent>
        </Popover>
        <TemporalClear props={props} cancel={temporal.cancel} />
      </div>
    </InputShell>
  );
};

export const dateControlTester: RankedTester = rankWith(4, isDateControl);
