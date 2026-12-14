import { sliderState } from '@chobantonov/jsonforms-react-renderer-common';
import { guardedControlChange } from '@chobantonov/jsonforms-react-renderer-common/controls/mutation';
import { mergeRendererOptions } from '@chobantonov/jsonforms-react-renderer-common/core/rendererOptions';
import React from 'react';
import { CellProps, WithClassname } from '@jsonforms/core';
import { Slider, type SliderSingleProps } from 'antd';
import { useI18n } from '@chobantonov/jsonforms-react-renderer-common/locale/translate';

/**
 * A slider position for a value, or the fallback when there is nothing usable.
 *
 * Type-checked rather than truthy: `0` is a real value and must survive.
 * `Number(data || schema.default)` turned a committed `0` into the default -
 * the data said 0 while the knob sat at 10 - which section 18 forbids:
 * "Zero is a real current value and must not be replaced by a default through
 * a truthiness fallback."
 *
 * Strings are tolerated so incoming `"25"` still positions the thumb, but an
 * empty or unparseable one falls back rather than becoming `Number('')` = 0.
 */
export const resolveSliderValue = (
  value: unknown,
  fallback: number,
): number => {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return fallback;
};

/** Whether the control holds a value at all, as opposed to showing a fallback. */
export const hasSliderValue = (value: unknown): boolean =>
  (typeof value === 'number' && Number.isFinite(value)) ||
  (typeof value === 'string' &&
    value.trim() !== '' &&
    Number.isFinite(Number(value)));

export const AntdSlider = React.memo(function AntdSlider(
  props: CellProps & WithClassname & { inputProps?: SliderSingleProps },
) {
  const { data, id, enabled, uischema, path, config, schema, inputProps } =
    props;
  const handleChange = guardedControlChange(props);
  const t = useI18n();
  const appliedUiSchemaOptions = mergeRendererOptions(config, uischema.options);

  const hasPreviewValue = hasSliderValue(data);
  const current = hasPreviewValue ? resolveSliderValue(data, NaN) : undefined;
  const slider = sliderState(schema, current);
  // rc-slider counts digits after the decimal point in the number's string.
  // Scientific notation can leave it unable to round an otherwise valid grid.
  const trackValues = [slider.minimum, slider.maximum, slider.step];
  const widgetDigits = Math.max(
    ...trackValues.map((value) => (String(value).split('.')[1] ?? '').length),
  );
  const precisionLimited =
    slider.precisionLimited ||
    (slider.usable &&
      !slider.singleValue &&
      trackValues.some(
        (value) => Number(value.toFixed(widgetDigits)) !== value,
      ));
  const unavailable = !slider.usable || precisionLimited;
  const disabled = !enabled || props.readonly || unavailable;
  const diagnostic = unavailable
    ? t(precisionLimited ? 'slider.precisionLimit' : 'slider.unavailable')
    : undefined;
  const commit = (value: number) => {
    if (!disabled && value !== data && slider.accepts(value))
      handleChange(path, value);
  };
  // rc-slider divides by the track width. Give a singleton a drawing range
  // whose coordinates never reach form data.
  const trackMaximum = slider.singleValue
    ? slider.minimum + Math.max(1, Math.abs(slider.minimum) * Number.EPSILON)
    : slider.maximum;
  const marks = Object.fromEntries(
    (unavailable
      ? []
      : slider.singleValue
        ? [slider.minimum]
        : [slider.minimum, slider.maximum]
    ).map((bound) => [
      bound,
      {
        label: bound,
        style: { whiteSpace: 'nowrap' as const },
      },
    ]),
  );

  return (
    <div
      onKeyDownCapture={(event) => {
        if (
          slider.singleValue &&
          !disabled &&
          inputProps?.keyboard !== false &&
          event.target instanceof Element &&
          event.target.getAttribute('role') === 'slider' &&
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
          event.stopPropagation();
          commit(slider.position);
        }
      }}
    >
      <Slider
        id={id}
        style={{ marginTop: '7px' }}
        {...inputProps}
        min={slider.minimum}
        max={trackMaximum}
        marks={marks}
        value={slider.position}
        /*
        Missing data may borrow the default's position, but the spec requires
        it to be "visibly and accessibly identified as Not set until edited",
        so it must not be announced as a committed number.

        Through antd's own prop, not `aria-valuetext`: the announcement
        belongs on the **handle**, which is what carries `aria-valuenow`, and
        antd does not forward the bare attribute to it. Set as an attribute on
        the control it never reached the DOM at all, so the number was
        announced unqualified.
      */
        ariaValueTextFormatterForHandle={
          diagnostic
            ? () => diagnostic
            : !hasPreviewValue
              ? () => t('control.notSet')
              : slider.singleValue
                ? () => String(slider.minimum)
                : undefined
        }
        onChange={(value) => {
          if (!slider.singleValue) commit(value);
        }}
        onChangeComplete={(value) => {
          if (slider.singleValue) commit(slider.position);
          else if (value === slider.position && !slider.accepts(data))
            commit(value);
        }}
        disabled={disabled}
        step={slider.singleValue ? null : slider.step}
        autoFocus={inputProps?.autoFocus ?? !!appliedUiSchemaOptions.focus}
      />
      {diagnostic && <div role='status'>{diagnostic}</div>}
    </div>
  );
});
