import { sliderState } from '@chobantonov/jsonforms-react-renderer-common';
import React from 'react';
import { useI18n } from '@chobantonov/jsonforms-react-renderer-common/locale/translate';
import { ControlProps, isRangeControl, rankWith } from '@jsonforms/core';
import { Slider } from '@jsonforms-react-shadcn-ui/slider';
import { InputShell, makeId } from './InputControl';

export const ShadcnSliderControl = (props: ControlProps) => {
  const t = useI18n();
  if (!props.visible) return null;
  const id = makeId(props.path, props.label);
  const slider = sliderState(props.schema, props.data);
  const { minimum: min, maximum: max } = slider;
  // Radix divides by the range when positioning the thumb. The synthetic
  // end is for drawing only; singleton actions always commit the real value.
  const trackMax = slider.singleValue
    ? min + Math.max(1, Math.abs(min) * Number.EPSILON)
    : max;
  const disabled = !props.enabled || props.readonly || !slider.usable;
  const diagnostic = !slider.usable
    ? t(
        slider.precisionLimited
          ? 'slider.precisionLimit'
          : 'slider.unavailable',
      )
    : undefined;
  const diagnosticId = diagnostic ? `${id}-slider-diagnostic` : undefined;
  const commit = (value: number) => {
    if (!disabled && value !== props.data && slider.accepts(value))
      props.handleChange(props.path, value);
  };
  const value = slider.missing ? undefined : props.data;
  const position =
    max > min ? ((slider.position - min) / (max - min)) * 100 : 0;

  return (
    <InputShell
      {...props}
      id={id}
      label={props.label}
      required={props.required}
      description={props.description}
      errors={props.errors}
    >
      <div className='flex items-end gap-3'>
        <span
          className='text-sm text-muted-foreground tabular-nums'
          data-slider-min
        >
          {slider.usable ? min : undefined}
        </span>
        <div className='relative min-w-0 flex-1 pt-9 pb-2'>
          {value !== undefined && (
            <output
              htmlFor={id}
              data-slider-value
              className='absolute top-0 -translate-x-1/2 rounded border bg-background px-2 py-0.5 text-xs tabular-nums shadow-sm'
              style={{ left: `${position}%` }}
            >
              {typeof value === 'number' ? value : t('control.notSet')}
            </output>
          )}
          <Slider
            id={id}
            aria-label={props.label}
            aria-describedby={diagnosticId}
            aria-valuetext={
              value === undefined ? t('control.notSet') : undefined
            }
            min={min}
            max={trackMax}
            step={slider.step}
            value={[slider.position]}
            disabled={disabled}
            onValueChange={([next]) => {
              if (!slider.singleValue) commit(next);
            }}
            onPointerUp={(event) => {
              if (
                (slider.singleValue || slider.missing || slider.invalid) &&
                event.button === 0
              )
                commit(slider.position);
            }}
            onKeyUp={(event) => {
              if (
                !slider.singleValue &&
                (slider.missing || slider.invalid) &&
                [
                  'ArrowLeft',
                  'ArrowRight',
                  'ArrowDown',
                  'ArrowUp',
                  'Home',
                  'End',
                  'PageUp',
                  'PageDown',
                ].includes(event.key)
              )
                commit(slider.position);
            }}
            onKeyDown={(event) => {
              if (
                slider.singleValue &&
                [
                  'ArrowLeft',
                  'ArrowRight',
                  'ArrowUp',
                  'ArrowDown',
                  'Home',
                  'End',
                  'PageUp',
                  'PageDown',
                  ' ',
                ].includes(event.key)
              ) {
                event.preventDefault();
                commit(slider.position);
              }
            }}
          />
        </div>
        <span
          className='text-sm text-muted-foreground tabular-nums'
          data-slider-max
        >
          {slider.usable ? max : undefined}
        </span>
      </div>
      {diagnostic && (
        <div id={diagnosticId} role='status'>
          {diagnostic}
        </div>
      )}
    </InputShell>
  );
};
export const sliderControlTester = rankWith(4, isRangeControl);
