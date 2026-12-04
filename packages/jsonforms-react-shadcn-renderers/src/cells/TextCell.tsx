import { useTextInput } from '@chobantonov/jsonforms-react-renderer-common/controls/useTextInput';
import { useI18n } from '@chobantonov/jsonforms-react-renderer-common/locale/translate';
import { ClearValueButton } from '../components/ClearValueButton';
import React from 'react';
import { CellProps } from '@jsonforms/core';
import { Input } from '@jsonforms-react-shadcn-ui/input';

export const ShadcnTextCell = (props: CellProps) => {
  const text = useTextInput(props);
  const { config, uischema, data, enabled, visible, id, path, errors } = props;
  const t = useI18n();
  return visible === false ? null : (
    <div className='group relative w-full'>
      <Input
        className='pr-10'
        id={id}
        aria-label={path || t('control.value')}
        aria-invalid={Boolean(errors)}
        value={text.value}
        disabled={!enabled}
        readOnly={props.readonly}
        onChange={(event) => text.change(event.currentTarget.value)}
        onBlur={text.blur}
        onCompositionStart={text.compositionStart}
        onCompositionEnd={(event) =>
          text.compositionEnd(event.currentTarget.value)
        }
      />
      <ClearValueButton
        clearable={uischema.options?.clearable ?? config?.clearable ?? true}
        data={data}
        enabled={enabled}
        readonly={props.readonly}
        onClear={text.clear}
      />
    </div>
  );
};
