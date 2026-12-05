import React, { act } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';
import { mountHook } from '../support/hooks';
import { useDebouncedChange } from '../../src/controls/useDebouncedChange';
import {
  PendingChangesProvider,
  usePendingSnapshot,
  type PendingChange,
} from '../../src/interaction/pendingChanges';

const disposals: (() => void)[] = [];
beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  disposals.splice(0).forEach((dispose) => dispose());
  vi.useRealTimers();
});
function mount() {
  let data = 'x';
  const write = vi.fn();
  const changes = new Set<PendingChange>();
  const view = mountHook(
    () => ({
      editor: useDebouncedChange(
        write,
        '',
        data,
        'value',
        (value: string) => value,
      ),
      snapshot: usePendingSnapshot(),
    }),
    {
      wrapper: ({ children }) => (
        <PendingChangesProvider changes={changes}>
          {children}
        </PendingChangesProvider>
      ),
    },
  );
  disposals.push(view.unmount);
  return {
    view,
    write,
    change: (value: string) => act(() => view.current.editor[1](value)),
    tick: () => act(() => vi.advanceTimersByTime(300)),
    echo(value: string) {
      data = value;
      view.rerender();
    },
  };
}
it.each(['timer', 'flush'] as const)(
  'settles a type-and-revert no-op through %s without model feedback',
  (mode) => {
    const editor = mount();
    editor.change('xy');
    editor.change('x');
    expect(editor.view.current.snapshot.pending).toBe(true);
    if (mode === 'timer') editor.tick();
    else act(() => editor.view.current.editor[3]());
    expect(editor.write).toHaveBeenCalledWith('value', 'x');
    expect(editor.view.current.snapshot).toEqual({
      pending: false,
      blocked: false,
    });
  },
);
it('waits for feedback when the delivered value differs from the current model', () => {
  const editor = mount();
  editor.change('y');
  editor.tick();
  expect(editor.view.current.snapshot.pending).toBe(true);
  editor.echo('y');
  expect(editor.view.current.snapshot.pending).toBe(false);
});
it('compares against the latest model rather than the initial value or last attempted write', () => {
  const editor = mount();
  editor.change('y');
  editor.tick();
  editor.echo('y');
  editor.change('yz');
  editor.change('y');
  editor.tick();
  expect(editor.view.current.snapshot.pending).toBe(false);
  editor.change('z');
  editor.tick();
  expect(editor.view.current.snapshot.pending).toBe(true);
  editor.change('y');
  editor.tick();
  expect(editor.view.current.snapshot.pending).toBe(false);
});
it('does not clear a newer draft when an earlier write is acknowledged', () => {
  const editor = mount();
  editor.change('y');
  editor.tick();
  editor.change('yz');
  editor.echo('y');
  expect(editor.view.current.editor[0]).toBe('yz');
  expect(editor.view.current.snapshot.pending).toBe(true);
  editor.tick();
  expect(editor.write).toHaveBeenLastCalledWith('value', 'yz');
  expect(editor.view.current.snapshot.pending).toBe(true);
  editor.echo('yz');
  expect(editor.view.current.snapshot.pending).toBe(false);
});
