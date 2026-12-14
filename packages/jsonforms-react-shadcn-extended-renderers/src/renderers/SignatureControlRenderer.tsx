import { SignatureField } from '@chobantonov/jsonforms-react-extended-renderers';
import { InputShell } from '@chobantonov/jsonforms-react-shadcn-renderers';
import { Button } from '@jsonforms-react-shadcn-ui/button';
import { ControlProps } from '@jsonforms/core';
import { withJsonFormsControlProps } from '@jsonforms/react';
import React from 'react';

const Action = React.forwardRef<
  HTMLButtonElement,
  React.ComponentPropsWithoutRef<'button'> & { primary?: boolean }
>(({ primary, ...props }, ref) => (
  <Button
    {...props}
    ref={ref}
    type='button'
    variant={primary ? 'default' : 'outline'}
  />
));

Action.displayName = 'SignatureAction';

const SignatureControl = (props: ControlProps) => {
  const options = { ...props.config, ...props.uischema.options };
  if (!props.visible) return null;
  return (
    <InputShell {...props} id={props.id}>
      <SignatureField
        id={props.id}
        label={props.label}
        path={props.path}
        value={props.data}
        editable={props.enabled && !props.readonly}
        clearable={options.clearable !== false}
        invalid={!!props.errors}
        config={props.config}
        options={options}
        colors={{
          surface: 'hsl(var(--background, 0 0% 100%))',
          border: 'hsl(var(--border, 215 16% 65%))',
          active: 'hsl(var(--ring, 217 91% 60%))',
          invalid: 'hsl(var(--destructive, 0 72% 51%))',
          muted: 'hsl(var(--muted-foreground, 215 16% 47%))',
        }}
        focus={options.focus === true}
        Action={Action}
        onChange={(value) => props.handleChange(props.path, value)}
      />
    </InputShell>
  );
};
export const SignatureControlRenderer =
  withJsonFormsControlProps(SignatureControl);
