import { TemporalDone } from './TemporalButtons';
import React from 'react';
import { Button } from '@jsonforms-react-shadcn-ui/button';
import type { useTemporalControl } from '../util/useTemporalControl';

export function TemporalActions({
  temporal,
  close,
  done,
}: {
  temporal: ReturnType<typeof useTemporalControl>;
  close: () => void;
  done?: boolean;
}) {
  if (!temporal.options.showActions)
    return done ? <TemporalDone temporal={temporal} close={close} /> : null;
  return (
    <div className='flex justify-end gap-2 p-2'>
      <Button
        type='button'
        variant='outline'
        onClick={() => {
          temporal.cancel();
          close();
        }}
      >
        {temporal.cancelLabel}
      </Button>
      <Button
        type='button'
        onClick={() => {
          if (temporal.apply()) close();
        }}
      >
        {temporal.okLabel}
      </Button>
    </div>
  );
}
