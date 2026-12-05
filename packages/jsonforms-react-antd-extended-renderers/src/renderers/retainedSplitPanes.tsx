import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { JsonFormsDispatch } from '@jsonforms/react';
import type { LayoutProps, UISchemaElement } from '@jsonforms/core';
import { layoutChildKey } from '@chobantonov/jsonforms-react-renderer-common/layout/layoutIdentity';

type UpdateTarget = (
  key: number,
  node: HTMLDivElement | null,
  previous: HTMLDivElement | null,
) => void;
function PaneSlot({
  position,
  update,
}: {
  position: number;
  update: UpdateTarget;
}) {
  const previous = useRef<HTMLDivElement | null>(null);
  const ref = useCallback(
    (node: HTMLDivElement | null) => {
      const old = previous.current;
      previous.current = node;
      update(position, node, old);
    },
    [position, update],
  );
  return <div ref={ref} style={{ height: '100%', minWidth: 0 }} />;
}

function RetainedPane({
  target,
  restore,
  position,
  children,
  release,
}: React.PropsWithChildren<{
  target?: HTMLDivElement;
  restore: (key: number) => void;
  position: number;
  release: (key: number) => void;
}>) {
  const [container] = useState(() =>
    typeof document === 'undefined' ? undefined : document.createElement('div'),
  );
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    if (!target || !container) return;
    Object.assign(container.style, {
      boxSizing: 'border-box',
      height: '100%',
      minWidth: '0',
      overflow: 'auto',
      padding: '8px',
    });
    target.appendChild(container);
    setReady(true);
    restore(position);
    return () => {
      container.remove();
    };
  }, [container, target, position, restore]);
  React.useEffect(() => () => release(position), [release, position]);
  return ready && container ? createPortal(children, container) : null;
}

/** Ant Design currently keys its internal panels by index, ignoring child keys.
 * Keep editor portals under authored occurrence keys and move only their hosts. */
export function useRetainedSplitPanes(
  elements: UISchemaElement[],
  props: LayoutProps,
) {
  const [targets, setTargets] = useState<Map<number, HTMLDivElement>>(
    () => new Map(),
  );
  const focus = useRef(
    new Map<
      number,
      { element: HTMLElement; start?: number | null; end?: number | null }
    >(),
  );
  const update = useCallback<UpdateTarget>((key, node, previous) => {
    const active = previous?.ownerDocument
      .activeElement as HTMLInputElement | null;
    if (!node && active && previous?.contains(active))
      focus.current.set(key, {
        element: active,
        start: active.selectionStart,
        end: active.selectionEnd,
      });
    setTargets((current) => {
      if (node ? current.get(key) === node : current.get(key) !== previous)
        return current;
      const next = new Map(current);
      if (node) next.set(key, node);
      else next.delete(key);
      return next;
    });
  }, []);
  const release = useCallback((key: number) => {
    focus.current.delete(key);
  }, []);
  const restore = useCallback((key: number) => {
    const saved = focus.current.get(key);
    if (!saved?.element.isConnected) return;
    saved.element.focus({ preventScroll: true });
    if (
      saved.element instanceof HTMLInputElement &&
      saved.start !== undefined &&
      saved.end !== undefined &&
      saved.start !== null &&
      saved.end !== null
    )
      saved.element.setSelectionRange(saved.start, saved.end);
    focus.current.delete(key);
  }, []);
  return {
    slots: elements.map((_, index) => (
      <PaneSlot
        key={layoutChildKey(elements, index)}
        position={layoutChildKey(elements, index)}
        update={update}
      />
    )),
    content: elements.map((element, index) => {
      const position = layoutChildKey(elements, index);
      return (
        <RetainedPane
          key={position}
          position={position}
          target={targets.get(position)}
          restore={restore}
          release={release}
        >
          <JsonFormsDispatch
            schema={props.schema}
            uischema={element}
            path={props.path}
            enabled={props.enabled}
            renderers={props.renderers}
            cells={props.cells}
          />
        </RetainedPane>
      );
    }),
  };
}
