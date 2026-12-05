import { useRef, useState } from 'react';
import { useRegisterPendingChange } from '../interaction/pendingChanges';

/** Keep IME ownership separate from complete-edit parsing and delayed writes. */
export function useComposedInput(
  value: string,
  data: unknown,
  path: string,
  commit: (text: string) => void,
  pause: () => void = () => undefined,
) {
  const [draft, setDraft] = useState<{
    data: unknown;
    path: string;
    text: string;
  }>();
  const session = useRef<{ data: unknown; path: string }>();
  const active = draft?.path === path && Object.is(draft.data, data);
  const currentSession = () =>
    session.current?.path === path && Object.is(session.current.data, data);
  const cancel = () => {
    session.current = undefined;
    setDraft(undefined);
  };
  useRegisterPendingChange({
    flush: () => undefined,
    cancel,
    isBlocked: () => Boolean(session.current && currentSession()),
  });
  return {
    value: active ? draft.text : value,
    composing: Boolean(active),
    change(text: string) {
      if (!session.current) commit(text);
      else if (currentSession()) setDraft({ data, path, text });
    },
    compositionStart() {
      pause();
      session.current = { data, path };
      setDraft({ data, path, text: value });
    },
    compositionEnd(text: string) {
      const valid = currentSession();
      cancel();
      if (valid) commit(text);
    },
    cancel,
  };
}
