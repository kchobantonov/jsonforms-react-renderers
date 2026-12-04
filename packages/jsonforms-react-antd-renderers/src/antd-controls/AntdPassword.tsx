import { mergeRendererOptions } from '@chobantonov/jsonforms-react-renderer-common/core/rendererOptions';
import { CellProps, WithClassname } from '@jsonforms/core';
import { Input } from 'antd';
import React, { useState } from 'react';
import { useTextInput } from '@chobantonov/jsonforms-react-renderer-common/controls/useTextInput';
import { AntdClearableInput } from './AntdClearableInput';
import { AntdRevealButton } from './AntdRevealButton';

export const AntdPassword = React.memo(function AntdPassword(
  props: CellProps &
    WithClassname & {
      inputProps?: React.ComponentProps<typeof Input>;
    },
) {
  const { data, config, className, id, enabled, uischema, inputProps } = props;
  const appliedUiSchemaOptions = mergeRendererOptions(config, uischema.options);
  const text = useTextInput(props, 300);
  /*
    Reveal state is local runtime state. The specification is explicit that
    toggling "must not write form data, trigger a value-change event, alter
    validation, or mark the value dirty", and that it is "never serialized into
    data or UI schema".
  */
  const [revealed, setRevealed] = useState(false);

  return (
    <AntdClearableInput
      clearable={appliedUiSchemaOptions.clearable !== false}
      data={data}
      enabled={enabled && !props.readonly}
      onClear={text.clear}
    >
      {/*
        The clear and reveal controls both go in antd's `suffix` slot. An
        overlaid clear button landed on top of the reveal icon, and the
        `Form.Item` error icon on top of both - three icons in one corner.
        `Input` *composes* `suffix` with the feedback icon
        (`<>{suffix}{hasFeedback && feedbackIcon}</>`) rather than replacing it,
        as `InputNumber` does, so the slot yields clear / reveal / error laid
        out by antd and correct whether or not the value is currently invalid.
        Clear comes first so its conditional appearance does not move the
        persistent reveal control or leave a gap when hidden.
      */}
      {(clear) => (
        <Input
          /*
            A plain `Input` with our own toggle, not `Input.Password`.

            antd 6's `Input.Password` wraps whatever `iconRender` returns in a
            `span` that is itself `role="button"`, focusable, and labelled from
            antd's own locale - so putting a real button inside it, which is
            what the accessible name has to live on, nested one interactive
            element inside another: two tab stops for one action, and two
            different names for it ("Show" from antd, "Show password" from the
            form's translator).

            Owning the toggle keeps one control, one name, and that name coming
            from the JSON Forms translator like every other rendered string.
            All `Input.Password` does beyond this is swap the input type, which
            is one line.
          */
          type={revealed ? 'text' : 'password'}
          suffix={
            <>
              {clear}
              <AntdRevealButton
                revealed={revealed}
                onToggle={() => setRevealed((shown) => !shown)}
                disabled={!enabled}
              />
            </>
          }
          value={text.value}
          onChange={(event) => text.change(event.currentTarget.value)}
          className={className}
          id={id}
          disabled={!enabled}
          readOnly={props.readonly}
          autoFocus={appliedUiSchemaOptions.focus}
          placeholder={appliedUiSchemaOptions.placeholder}
          {...inputProps}
          onBlur={(event) => {
            text.blur();
            inputProps?.onBlur?.(event);
          }}
          onCompositionStart={text.compositionStart}
          onCompositionEnd={(event) =>
            text.compositionEnd(event.currentTarget.value)
          }
        />
      )}
    </AntdClearableInput>
  );
});
