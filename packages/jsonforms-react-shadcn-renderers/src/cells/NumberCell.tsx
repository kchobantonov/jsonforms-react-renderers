import { ErrorIndicator } from '../complex/ErrorIndicator';
import { useNumericInput } from '@chobantonov/jsonforms-react-renderer-common/controls/useNumericInput';
import { useI18n } from '@chobantonov/jsonforms-react-renderer-common/locale/translate';
import { ClearValueButton } from '../components/ClearValueButton';
import React from 'react';
import { CellProps } from '@jsonforms/core';
import { Input } from '@jsonforms-react-shadcn-ui/input';

export const ShadcnNumberCell = (props: CellProps) => {
  const numeric = useNumericInput(props, props.schema.type === 'integer');
  const { config, uischema, data, enabled, visible, id, path, errors } = props;
  const t = useI18n();
  return visible === false ? null : (
    <div className='group relative w-full'>
      <Input
        className='pr-20'
        id={id}
        type='number'
        step={numeric.step}
        aria-label={path || t('control.value')}
        aria-invalid={Boolean(errors || numeric.error)}
        value={numeric.value}
        disabled={!enabled}
        readOnly={props.readonly}
        title={[errors, numeric.error].filter(Boolean).join('\n') || undefined}
        onChange={(event) =>
          numeric.change(
            event.currentTarget.value,
            event.currentTarget.validity.badInput,
          )
        }
      />
      {numeric.error && (
        <ErrorIndicator
          local
          errors={numeric.error}
          className='absolute end-10 top-1/2 -translate-y-1/2'
        />
      )}
      <ClearValueButton
        clearable={uischema.options?.clearable ?? config?.clearable ?? true}
        data={data}
        enabled={enabled}
        readonly={props.readonly}
        onClear={numeric.clear}
      />
    </div>
  );
};
