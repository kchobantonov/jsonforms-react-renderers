import { useState } from 'react';
import type { Dayjs } from 'dayjs';
import { useRegisterPendingChange } from '@chobantonov/jsonforms-react-renderer-common/interaction/pendingChanges';

/** Native popup selections remain explicit drafts until OK or cancellation. */
export function useTemporalStage(
  path: string,
  data: unknown,
  value: Dayjs | null,
  showActions: boolean,
) {
  const [draft, setDraft] = useState<{ path: string; source: unknown }>();
  const active = draft?.path === path && Object.is(draft.source, data);
  const clear = () => setDraft(undefined);
  useRegisterPendingChange({
    flush: () => undefined,
    cancel: clear,
    isBlocked: () => Boolean(showActions && active),
  });
  return {
    clear,
    open: (next: boolean, setOpen: (value: boolean) => void) => {
      if (!next) clear();
      setOpen(next);
    },
    select: (next: Dayjs | Dayjs[] | null) => {
      if (!showActions || Array.isArray(next)) return;
      if (next?.valueOf() !== value?.valueOf())
        setDraft({ path, source: data });
    },
  };
}
