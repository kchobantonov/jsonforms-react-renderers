import React, { useContext, useEffect, useMemo, useRef } from 'react';
import { useJsonForms } from '@jsonforms/react';
const RequiredBinding = React.createContext<
  | {
      path?: string;
      form: ReturnType<typeof useJsonForms>['dispatch'];
      required?: boolean;
    }
  | undefined
>(undefined);
/** Cell binding requiredness survives delegated control mapping and visual label suppression. */
export function RequiredState({
  required,
  path,
  children,
}: React.PropsWithChildren<{ required?: boolean; path?: string }>) {
  const root = useRef<HTMLDivElement>(null);
  const inherited = useContext(RequiredBinding);
  const form = useJsonForms().dispatch;
  const effective =
    typeof path === 'string' &&
    inherited &&
    inherited.form === form &&
    inherited.path === path
      ? inherited.required
      : required;
  const binding = useMemo(
    () => ({ form, path, required: effective }),
    [form, path, effective],
  );
  useEffect(() => {
    if (effective === undefined) return;
    root.current
      ?.querySelectorAll(
        'input:not([type="hidden"]), textarea, select, [role="combobox"], [role="checkbox"], [role="switch"], [role="slider"]',
      )
      .forEach((editor) =>
        editor.setAttribute('aria-required', String(effective)),
      );
  }, [effective, children]);
  return (
    <RequiredBinding.Provider value={binding}>
      <div ref={root} style={{ display: 'contents' }}>
        {children}
      </div>
    </RequiredBinding.Provider>
  );
}
