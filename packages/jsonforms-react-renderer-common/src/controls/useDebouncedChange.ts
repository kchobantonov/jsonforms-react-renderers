/*
  The MIT License
  
  Copyright (c) 2021 EclipseSource Munich
  https://github.com/eclipsesource/jsonforms
  
  Permission is hereby granted, free of charge, to any person obtaining a copy
  of this software and associated documentation files (the "Software"), to deal
  in the Software without restriction, including without limitation the rights
  to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
  copies of the Software, and to permit persons to whom the Software is
  furnished to do so, subject to the following conditions:
  
  The above copyright notice and this permission notice shall be included in
  all copies or substantial portions of the Software.
  
  THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
  IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
  FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
  AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
  LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
  OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
  THE SOFTWARE.
*/
import debounce from 'lodash/debounce';
import {
  useState,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useLayoutEffect,
} from 'react';
import { useRegisterPendingChange } from '../interaction/pendingChanges';

const eventToValue = (ev: any) => ev.target.value;

type PendingEdit = {
  data: unknown;
  draft: unknown;
  queued: boolean;
  notify?: () => void;
};

/** An unchanged model has no new snapshot to acknowledge this delivery. */
function settleNoOp(edit: PendingEdit, value: unknown) {
  if (!Object.is(value, edit.data)) return;
  edit.queued = !Object.is(edit.draft, value);
  edit.notify?.();
}

/**
 * An ordinary edit, committed after the user stops typing.
 *
 * ## Disposal
 *
 * §18 requires that "disposal must leave no stale write callback active", and
 * that queued work whose target "was removed, rebound, or superseded" is
 * cancelled — explicitly **not** flushed, because "flushing on unmount can
 * recreate deleted data or write into a different item".
 *
 * There are three ways a queued write can outlive its target, and only one of
 * them is an unmount:
 *
 * 1. **The control goes away.** A rule hides it, a tab closes, the form
 *    unmounts. The cleanup below cancels.
 * 2. **The control is rebound to another path.** The debounced function is
 *    keyed on `path`, so a rebind produces a new one and the cleanup cancels
 *    the old — which still holds the old path in its closure.
 * 3. **The path stays, and the thing it points at changes.** This is the
 *    specification's own worked example: type into item 0, delete item 0, and
 *    the former item 1 moves into its place. `ArrayLayout` keys rows by path,
 *    so the control at `items.0` is **not** unmounted and is not rebound — it
 *    re-renders with a different item's data. Neither of the first two cases
 *    fires. As the spec puts it, "the path alone is insufficient evidence
 *    that the original target still exists".
 *
 * The evidence for (3) is the value arriving from outside. The spec asks for
 * external replacement to be distinguished from "normal host feedback of the
 * just-committed data", which is what `lastWritten` is for: data equal to what
 * this control last wrote is its own commit coming back, and anything else is
 * a replacement that supersedes whatever is still queued.
 *
 * Without that distinction the guard eats ordinary typing. A commit lands
 * mid-word, its value returns as a prop, and the keystrokes queued in the
 * meantime would be cancelled along with it.
 */
export const useDebouncedChange = (
  handleChange: (path: string, value: any) => void,
  defaultValue: any,
  data: any,
  path: string,
  eventToValueFunction: (ev: any) => any = eventToValue,
  timeout = 300,
): [
  any,
  (event: any) => void,
  () => void,
  () => void,
  (reset?: boolean) => void,
] => {
  const [input, setInput] = useState(data ?? defaultValue);
  /** What this control last wrote, so its own echo is not read as a change. */
  const lastWritten = useRef<any>(data);
  const pending = useRef<PendingEdit>({ data, draft: data, queued: false });
  /*
    `useMemo`, not `useCallback`: the argument to `useCallback` is evaluated on
    every render, so a fresh debounced function was constructed and discarded
    each time. Only the identity mattered before; now the cleanup below hangs
    off it, so it should be created exactly once per (handleChange, path).
  */
  const commit = useCallback(
    (newValue: any) => {
      lastWritten.current = newValue;
      settleNoOp(pending.current, newValue);
      handleChange(path, newValue);
    },
    [handleChange, path],
  );
  const debouncedUpdate = useMemo(
    () =>
      // eslint-disable-next-line react/refs -- lodash only schedules commit; constructing a debouncer does not execute the ref-backed callback.
      debounce(commit, timeout),
    [commit, timeout],
  );
  useEffect(() => {
    if (data === lastWritten.current) {
      pending.current.queued = !Object.is(pending.current.draft, data);
      pending.current.notify?.();
      // Our own commit coming back. Nothing was replaced.
      return;
    }
    // Replaced from outside: the draft was for a value that is no longer here.
    debouncedUpdate.cancel();
    pending.current.queued = false;
    pending.current.draft = data;
    pending.current.notify?.();
    lastWritten.current = data;
    setInput(data ?? defaultValue);
  }, [data, debouncedUpdate, defaultValue]);
  /*
    Disposal, and rebinding. The returned cleanup runs both when this control
    unmounts and when `debouncedUpdate` is replaced, so the instance that is
    going away is the one cancelled — never the new one.
  */
  useEffect(() => () => debouncedUpdate.cancel(), [debouncedUpdate]);
  // A detail dialog applies on demand, so it has to be able to flush or drop
  // whatever this control has not written yet.
  const refreshPending = useRegisterPendingChange({
    flush: () => debouncedUpdate.flush(),
    cancel: () => {
      debouncedUpdate.cancel();
      pending.current.queued = false;
      pending.current.notify?.();
    },
    isPending: () => pending.current.queued,
  });
  useLayoutEffect(() => {
    pending.current.data = data;
    pending.current.notify = refreshPending;
  });
  const onChange = useCallback(
    (ev: any) => {
      const newValue = eventToValueFunction(ev);
      pending.current.draft = newValue;
      pending.current.queued = timeout > 0;
      setInput(newValue ?? defaultValue);
      if (timeout === 0) commit(newValue);
      else debouncedUpdate(newValue);
    },
    [debouncedUpdate, eventToValueFunction, defaultValue, timeout, commit],
  );
  const onClear = useCallback(() => {
    // Clearing supersedes whatever is still queued. Without this, a keystroke
    // made inside the debounce window fires after the clear and writes the old
    // text straight back - the value reappears on its own a fraction of a
    // second later.
    debouncedUpdate.cancel();
    lastWritten.current = undefined;
    pending.current.queued = false;
    pending.current.draft = undefined;
    pending.current.notify?.();
    setInput(defaultValue);
    handleChange(path, undefined);
  }, [debouncedUpdate, defaultValue, handleChange, path]);
  const pause = useCallback(
    (reset = false) => {
      debouncedUpdate.cancel();
      pending.current.queued = false;
      if (reset) {
        pending.current.draft = data;
        lastWritten.current = data;
        setInput(data ?? defaultValue);
      }
      pending.current.notify?.();
    },
    [debouncedUpdate, data, defaultValue],
  );
  return [input, onChange, onClear, () => debouncedUpdate.flush(), pause];
};
