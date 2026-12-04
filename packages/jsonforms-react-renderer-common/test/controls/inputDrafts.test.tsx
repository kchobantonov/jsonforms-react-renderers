import React, { act } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';
import { mountHook } from '../support/hooks';
import { useNumericInput } from '../../src/controls/useNumericInput';
import { useTextInput } from '../../src/controls/useTextInput';
import { useComposedInput } from '../../src/controls/useComposedInput';
import { RequiredState } from '../../src/controls/RequiredState';
import {
  PendingChangesProvider,
  flushPendingChanges,
  type PendingChange,
} from '../../src/interaction/pendingChanges';

type InputProps = Parameters<typeof useNumericInput>[0];
const disposals: Array<() => void> = [];
beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  disposals
    .splice(0)
    .reverse()
    .forEach((dispose) => dispose());
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function mountEditor<T>(
  hook: (props: InputProps) => T,
  initial: Partial<InputProps> = {},
) {
  const write = vi.fn();
  const changes = new Set<PendingChange>();
  let props: InputProps = {
    data: 'Original',
    path: 'field',
    schema: {},
    uischema: { type: 'Control', scope: '#' },
    config: {},
    enabled: true,
    handleChange: write,
    ...initial,
  };
  const view = mountHook(() => hook(props), {
    wrapper: ({ children }) => (
      <PendingChangesProvider changes={changes}>
        {children}
      </PendingChangesProvider>
    ),
  });
  disposals.push(view.unmount);
  return {
    view,
    write,
    changes,
    set(patch: Partial<InputProps>) {
      props = { ...props, ...patch };
      view.rerender();
    },
  };
}

it.each(['-', '1e', '1e400', '9007199254740992', '0.10000000000000001'])(
  'keeps invalid numeric draft %j out of committed data and blocks consumption',
  (text) => {
    const editor = mountEditor((props) => useNumericInput(props, false), {
      data: 2,
    });
    act(() => editor.view.current.change(text));
    expect(editor.view.current.value).toBe(text);
    expect(editor.view.current.error).not.toBe('');
    expect(editor.write).not.toHaveBeenCalled();
    expect(flushPendingChanges(editor.changes)).toBe(false);
    act(() => editor.changes.forEach((change) => change.cancel()));
    expect(editor.view.current.value).toBe('2');
    expect(flushPendingChanges(editor.changes)).toBe(true);
  },
);

it('keeps native badInput and fractional integer text local', () => {
  const editor = mountEditor((props) => useNumericInput(props, true), {
    data: 2,
  });
  act(() => editor.view.current.change('', true));
  expect(editor.view.current.error).not.toBe('');
  expect(editor.write).not.toHaveBeenCalled();
  act(() => editor.view.current.change('2.5'));
  expect(editor.view.current.error).not.toBe('');
  act(() => editor.view.current.change('3'));
  expect(editor.write).toHaveBeenLastCalledWith('field', 3);
  expect(editor.view.current.error).toBe('');
});

it('retains accepted numeric spelling until external replacement or rebinding', () => {
  const editor = mountEditor((props) => useNumericInput(props, false), {
    data: 2,
  });
  act(() => editor.view.current.change('4.50'));
  editor.set({ data: 4.5 });
  expect(editor.view.current.value).toBe('4.50');
  editor.set({ data: 8 });
  expect(editor.view.current.value).toBe('8');
  act(() => editor.view.current.change('-'));
  editor.set({ path: 'other', data: null });
  expect(editor.view.current.value).toBe('');
  expect(editor.view.current.error).toBe('');
  expect(flushPendingChanges(editor.changes)).toBe(true);
});

it.each([
  [{ minimum: 5 }, '4', '5'],
  [{ maximum: 5 }, '6', '5'],
  [{ exclusiveMinimum: 5 }, '5', '5'],
  [{ exclusiveMaximum: 5 }, '5', '5'],
] as const)(
  'keeps a bound-violating edit local for %j',
  (schema, text, limit) => {
    const editor = mountEditor((props) => useNumericInput(props, false), {
      data: 5,
      schema,
    });
    act(() => editor.view.current.change(text));
    expect(editor.view.current.error).toContain(limit);
    expect(editor.write).not.toHaveBeenCalled();
  },
);

it('allows improvement of imported invalid numbers and follows local restrict precedence', () => {
  const editor = mountEditor((props) => useNumericInput(props, false), {
    data: 1,
    schema: { minimum: 5 },
    config: { restrict: false },
  });
  act(() => editor.view.current.change('0'));
  expect(editor.write).toHaveBeenLastCalledWith('field', 0);
  editor.set({
    uischema: { type: 'Control', scope: '#', options: { restrict: true } },
  });
  editor.write.mockClear();
  act(() => editor.view.current.change('0'));
  expect(editor.write).not.toHaveBeenCalled();
  act(() => editor.view.current.change('2'));
  expect(editor.write).toHaveBeenLastCalledWith('field', 2);
});

it.each([undefined, null, 0])(
  'clears numeric data using the configured fallback %s',
  (fallback) => {
    const editor = mountEditor(
      (props) => useNumericInput(props, false, fallback),
      { data: 4 },
    );
    act(() => editor.view.current.clear());
    expect(editor.write).toHaveBeenCalledWith('field', fallback);
    expect(editor.view.current.value).toBe(fallback === 0 ? '0' : '');
  },
);

it.each([{ enabled: false }, { readonly: true }])(
  'guards numeric writes under permissions %j',
  (permissions) => {
    const editor = mountEditor((props) => useNumericInput(props, false), {
      data: 4,
      ...permissions,
    });
    act(() => {
      editor.view.current.change('5');
      editor.view.current.clear();
    });
    expect(editor.write).not.toHaveBeenCalled();
    expect(editor.view.current.value).toBe('4');
  },
);

it.each([false, true])(
  'reports invalid explicit steps with integer=%s and retains a usable step',
  (integer) => {
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const editor = mountEditor((props) => useNumericInput(props, integer), {
      data: 4,
      uischema: { type: 'Control', scope: '#', options: { step: 0 } },
    });
    expect(editor.view.current.step).toBe(integer ? 1 : 0.1);
    expect(warning).toHaveBeenCalledOnce();
  },
);

it('counts completed text in Unicode code points and allows repair of imported overlength text', () => {
  const editor = mountEditor((props) => useTextInput(props), {
    data: '',
    schema: { maxLength: 2 },
  });
  act(() => {
    editor.view.current.change('😀😀');
    editor.view.current.blur();
  });
  expect(editor.write).toHaveBeenLastCalledWith('field', '😀😀');
  editor.write.mockClear();
  act(() => {
    editor.view.current.change('😀😀x');
    editor.view.current.blur();
  });
  expect(editor.write).not.toHaveBeenCalled();
  editor.set({ data: 'abcde' });
  act(() => {
    editor.view.current.change('abcd');
    editor.view.current.blur();
  });
  expect(editor.write).toHaveBeenLastCalledWith('field', 'abcd');
  editor.set({
    uischema: { type: 'Control', scope: '#', options: { restrict: false } },
  });
  act(() => {
    editor.view.current.change('unrestricted');
    editor.view.current.blur();
  });
  expect(editor.write).toHaveBeenLastCalledWith('field', 'unrestricted');
});

it.each([{ readonly: true }, { enabled: false }])(
  'cancels delayed text when permissions change to %j',
  (permissions) => {
    const editor = mountEditor((props) => useTextInput(props, 250));
    act(() => editor.view.current.change('Queued'));
    editor.set(permissions);
    act(() => {
      vi.advanceTimersByTime(300);
      editor.view.current.change('Forbidden');
      editor.view.current.clear();
      editor.view.current.blur();
    });
    expect(editor.write).not.toHaveBeenCalled();
    expect(editor.view.current.value).toBe('Original');
    expect(flushPendingChanges(editor.changes)).toBe(true);
  },
);

it('keeps IME text local until completion, then commits once; clear cancels the session', () => {
  const editor = mountEditor((props) => useTextInput(props, 250));
  act(() => {
    editor.view.current.compositionStart();
    editor.view.current.change('入力');
  });
  expect(editor.view.current.value).toBe('入力');
  expect(flushPendingChanges(editor.changes)).toBe(false);
  act(() => editor.view.current.compositionEnd('入力'));
  act(() => vi.advanceTimersByTime(300));
  expect(editor.write).toHaveBeenCalledExactlyOnceWith('field', '入力');
  act(() => {
    editor.view.current.compositionStart();
    editor.view.current.change('unfinished');
    editor.view.current.clear();
    editor.view.current.compositionEnd('stale');
  });
  expect(editor.write).toHaveBeenLastCalledWith('field', undefined);
  expect(editor.write).toHaveBeenCalledTimes(2);
  expect(flushPendingChanges(editor.changes)).toBe(true);
});

it('discards composition completion after path rebinding or external data replacement', () => {
  const commit = vi.fn();
  let binding = { path: 'first', data: 'Original' };
  const view = mountHook(() =>
    useComposedInput(String(binding.data), binding.data, binding.path, commit),
  );
  disposals.push(view.unmount);
  act(() => {
    view.current.compositionStart();
    view.current.change('Draft');
  });
  binding = { path: 'second', data: 'Replacement' };
  view.rerender();
  act(() => {
    view.current.change('stale');
    view.current.compositionEnd('stale');
  });
  expect(commit).not.toHaveBeenCalled();
  expect(view.current.value).toBe('Replacement');
  act(() => {
    view.current.compositionStart();
    view.current.change('Another');
  });
  binding = { ...binding, data: 'External' };
  view.rerender();
  act(() => view.current.compositionEnd('Another'));
  expect(commit).not.toHaveBeenCalled();
  act(() => view.current.change('Complete'));
  expect(commit).toHaveBeenCalledExactlyOnceWith('Complete');
});

it.each([undefined, false, true])(
  'binds accessible requiredness=%s to visible native editors',
  (required) => {
    const view = mountHook(() => undefined, {
      render: () => (
        <RequiredState path='field' required={required}>
          <input />
          <textarea />
          <select />
          <span role='combobox' />
          <input type='hidden' />
        </RequiredState>
      ),
    });
    disposals.push(view.unmount);
    for (const node of view.container.querySelectorAll(
      'input:not([type="hidden"]),textarea,select,[role="combobox"]',
    )) {
      expect(node.getAttribute('aria-required')).toBe(
        required === undefined ? null : String(required),
      );
    }
    expect(
      view.container
        .querySelector('input[type="hidden"]')!
        .hasAttribute('aria-required'),
    ).toBe(false);
  },
);

it('retains delegated requiredness through same-binding label suppression', () => {
  const view = mountHook(() => undefined, {
    render: () => (
      <RequiredState path='field' required>
        <RequiredState path='field' required={false}>
          <input />
        </RequiredState>
      </RequiredState>
    ),
  });
  disposals.push(view.unmount);
  expect(
    view.container.querySelector('input')!.getAttribute('aria-required'),
  ).toBe('true');
});
