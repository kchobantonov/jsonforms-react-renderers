import React, {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useSyncExternalStore,
} from 'react';

export type PendingChange = {
  /** Apply the outstanding value now. */
  flush: () => void;
  /** Drop the outstanding value. */
  cancel: () => void;
  isBlocked?: () => boolean;
  isPending?: () => boolean;
};

export type PendingSnapshot = { pending: boolean; blocked: boolean };
export type PendingChangesStore = {
  changes: Set<PendingChange>;
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => PendingSnapshot;
  refresh: (entry?: PendingChange) => void;
};
const stores = new WeakMap<ReadonlySet<PendingChange>, PendingChangesStore>();
const emptySnapshot: PendingSnapshot = { pending: false, blocked: false };

/** Cache per-editor flags so an unrelated field update never rescans the whole form. */
export function createPendingChangesStore(
  changes = new Set<PendingChange>(),
): PendingChangesStore {
  const cached = stores.get(changes);
  if (cached) return cached;
  const flags = new Map<PendingChange, PendingSnapshot>();
  const listeners = new Set<() => void>();
  let snapshot = emptySnapshot;
  let pendingCount = 0;
  let blockedCount = 0;
  const publish = () => {
    const next = { pending: pendingCount > 0, blocked: blockedCount > 0 };
    if (snapshot.pending === next.pending && snapshot.blocked === next.blocked)
      return;
    snapshot = next;
    listeners.forEach((listener) => listener());
  };
  const refreshEntry = (entry: PendingChange) => {
    const previous = flags.get(entry) ?? emptySnapshot;
    const blocked = entry.isBlocked?.() ?? false;
    const next = {
      blocked,
      pending: (entry.isPending?.() ?? false) || blocked,
    };
    pendingCount += Number(next.pending) - Number(previous.pending);
    blockedCount += Number(next.blocked) - Number(previous.blocked);
    flags.set(entry, next);
  };
  const refresh = (entry?: PendingChange) => {
    if (entry) {
      if (changes.has(entry)) refreshEntry(entry);
    } else changes.forEach(refreshEntry);
    publish();
  };
  changes.add = (entry) => {
    Set.prototype.add.call(changes, entry);
    refresh(entry);
    return changes;
  };
  changes.delete = (entry) => {
    const previous = flags.get(entry) ?? emptySnapshot;
    const deleted = Set.prototype.delete.call(changes, entry) as boolean;
    flags.delete(entry);
    if (deleted) {
      pendingCount -= Number(previous.pending);
      blockedCount -= Number(previous.blocked);
      publish();
    }
    return deleted;
  };
  changes.clear = () => {
    Set.prototype.clear.call(changes);
    flags.clear();
    pendingCount = 0;
    blockedCount = 0;
    publish();
  };
  const store = {
    changes,
    refresh,
    getSnapshot: () => snapshot,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
  stores.set(changes, store);
  refresh();
  return store;
}
const PendingChangesContext = createContext<PendingChangesStore | undefined>(
  undefined,
);

/**
 * Text controls debounce their writes, so a value the user has typed may not
 * have reached the form data yet when a dialog's Apply is pressed. Controls
 * register their pending write here; the dialog flushes them all before it
 * reads the draft, and cancels them when it is dismissed.
 *
 * Outside a provider this is inert, which is what an ordinary form wants.
 */
export const PendingChangesProvider = ({
  changes,
  independent = false,
  children,
}: React.PropsWithChildren<{
  changes: Set<PendingChange>;
  independent?: boolean;
}>) => {
  const parent = useContext(PendingChangesContext);
  const store = useMemo(() => createPendingChangesStore(changes), [changes]);
  useEffect(() => {
    if (independent || !parent || parent === store) return;
    const entry: PendingChange = {
      flush: () => {
        flushPendingChanges(changes);
      },
      cancel: () => changes.forEach((change) => change.cancel()),
      isPending: () => store.getSnapshot().pending,
      isBlocked: () => store.getSnapshot().blocked,
    };
    parent.changes.add(entry);
    const unsubscribe = store.subscribe(() => parent.refresh(entry));
    return () => {
      unsubscribe();
      parent.changes.delete(entry);
    };
  }, [parent, store, changes, independent]);
  return (
    <PendingChangesContext.Provider value={store}>
      {children}
    </PendingChangesContext.Provider>
  );
};

export const useRegisterPendingChange = (change: PendingChange) => {
  const pending = useContext(PendingChangesContext);
  // The registered entry has to stay stable, or every render would leave a
  // stale one behind in the set.
  const entry = useMemo<PendingChange>(
    () => ({
      flush: () => entry.current.flush(),
      cancel: () => entry.current.cancel(),
      isBlocked: () => entry.current.isBlocked?.() ?? false,
      isPending: () => entry.current.isPending?.() ?? false,
      current: change,
    }),
    // oxlint-disable-next-line react-hooks/exhaustive-deps
    [],
  ) as PendingChange & { current: PendingChange };
  useLayoutEffect(() => {
    entry.current = change;
    pending?.refresh(entry);
  });
  useEffect(() => {
    if (!pending) return undefined;
    pending.changes.add(entry);
    return () => {
      // Unmounting while a write is outstanding must not let it land after
      // the dialog that owned it has gone.
      entry.cancel();
      pending.changes.delete(entry);
    };
  }, [pending, entry]);
  return () => pending?.refresh(entry);
};

/** Flush current edits before consuming data; unresolved drafts keep the owner open. */
export function flushPendingChanges(
  changes: ReadonlySet<PendingChange>,
): boolean {
  changes.forEach((change) => change.flush());
  stores.get(changes)?.refresh();
  return ![...changes].some((change) => change.isBlocked?.());
}

/** A host or command can resolve edits without moving keyboard focus. */
export const usePendingChanges = () =>
  useContext(PendingChangesContext)?.changes;
const noSubscribe = () => () => undefined;
const getEmptySnapshot = () => emptySnapshot;
export function usePendingSnapshot() {
  const store = useContext(PendingChangesContext);
  return useSyncExternalStore(
    store?.subscribe ?? noSubscribe,
    store?.getSnapshot ?? getEmptySnapshot,
    getEmptySnapshot,
  );
}
