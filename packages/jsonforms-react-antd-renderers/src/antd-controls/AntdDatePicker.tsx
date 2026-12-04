import { TemporalDraftFeedback } from './TemporalDraftFeedback';
import type { Dayjs } from 'dayjs';
import { CellProps, WithClassname } from '@jsonforms/core';
import { DatePicker } from 'antd';
import React from 'react';
import { datePickerMode } from '../util/temporalFormats';
import { useTemporalPicker } from './useTemporalPicker';

export const AntdDatePicker = React.memo(function AntdDatePicker(
  props: CellProps &
    WithClassname & {
      inputProps?: React.ComponentProps<typeof DatePicker<Dayjs>>;
    },
) {
  const {
    pickerProps,
    options,
    disabledDate,
    saveFormat,
    draftProps,
    feedback,
  } = useTemporalPicker(props, 'date');
  return (
    <>
      <DatePicker<Dayjs>
        {...pickerProps}
        picker={datePickerMode(options.views, saveFormat)}
        disabledDate={disabledDate}
        {...props.inputProps}
        {...draftProps}
      />
      <TemporalDraftFeedback
        message={feedback}
        id={`${props.id}-draft-error`}
      />
    </>
  );
});
