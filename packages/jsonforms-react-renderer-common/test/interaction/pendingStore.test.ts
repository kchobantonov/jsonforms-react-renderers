import { expect, it, vi } from 'vite-plus/test';
import {
  createPendingChangesStore,
  flushPendingChanges,
  type PendingChange,
} from '../../src/interaction/pendingChanges';

it('updates only the changed editor and publishes only aggregate transitions', () => {
  let blocked = false;
  const first = {
    flush: vi.fn(),
    cancel: vi.fn(),
    isBlocked: vi.fn(() => blocked),
  };
  const second = {
    flush: vi.fn(),
    cancel: vi.fn(),
    isBlocked: vi.fn(() => false),
  };
  const changes = new Set<PendingChange>([first, second]);
  const store = createPendingChangesStore(changes);
  const listener = vi.fn();
  store.subscribe(listener);
  first.isBlocked.mockClear();
  second.isBlocked.mockClear();
  blocked = true;
  store.refresh(first);
  expect(store.getSnapshot()).toEqual({ pending: true, blocked: true });
  expect(second.isBlocked).not.toHaveBeenCalled();
  expect(listener).toHaveBeenCalledOnce();
  store.refresh(first);
  expect(listener).toHaveBeenCalledOnce();
  expect(flushPendingChanges(changes)).toBe(false);
  expect(first.flush).toHaveBeenCalledOnce();
  changes.delete(first);
  expect(store.getSnapshot()).toEqual({ pending: false, blocked: false });
  changes.add(first);
  changes.clear();
  expect(store.getSnapshot()).toEqual({ pending: false, blocked: false });
});

it.each([false, true])(
  'aggregates detail scopes but isolates independent forms=%s',
  async (independent) => {
    const { act } = await import('react');
    const React = await import('react');
    const { createRoot } = await import('react-dom/client');
    const { PendingChangesProvider, useRegisterPendingChange } =
      await import('../../src/interaction/pendingChanges');
    const parent = new Set<PendingChange>();
    const child = new Set<PendingChange>();
    const host = document.createElement('div');
    const root = createRoot(host);
    function Editor() {
      useRegisterPendingChange({
        flush: () => undefined,
        cancel: () => undefined,
        isBlocked: () => true,
      });
      return null;
    }
    try {
      await act(async () =>
        root.render(
          React.createElement(
            PendingChangesProvider,
            { changes: parent },
            React.createElement(
              PendingChangesProvider,
              { changes: child, independent },
              React.createElement(Editor),
            ),
          ),
        ),
      );
      expect(flushPendingChanges(parent)).toBe(independent);
    } finally {
      act(() => root.unmount());
    }
    expect(parent.size).toBe(0);
    expect(child.size).toBe(0);
  },
);
