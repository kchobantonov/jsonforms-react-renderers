import { parseTemporalText } from '@chobantonov/jsonforms-react-renderer-common/formats/temporalParsing';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type React from 'react';
import type dayjs from 'dayjs';
import { useRegisterPendingChange } from '@chobantonov/jsonforms-react-renderer-common/interaction/pendingChanges';
import { useI18n } from '@chobantonov/jsonforms-react-renderer-common/locale/translate';
import {
  guideTemporalInput,
  temporalInputMask,
} from '@chobantonov/jsonforms-react-renderer-common/formats/temporalPresentation';

type Options = {
  data: unknown;
  path: string;
  format: string;
  mask: boolean;
  enabled: boolean;
  allowed: (value: dayjs.Dayjs) => boolean;
  commit: (value: dayjs.Dayjs | null) => void;
};
/** Native picker masking must not normalize impossible dates or discard incomplete text. */
export function useTemporalDraft(options: Options) {
  const t = useI18n();
  const [issue, setIssue] = useState('');
  const draft = useRef<{
    text: string;
    composing: boolean;
    data: unknown;
    path: string;
  }>();
  const mask = useMemo(
    () => (options.mask ? temporalInputMask(options.format) : undefined),
    [options.mask, options.format],
  );
  useLayoutEffect(() => {
    if (
      draft.current &&
      (draft.current.path !== options.path ||
        !Object.is(draft.current.data, options.data))
    )
      draft.current = undefined;
  }, [options.data, options.path]);
  const read = () => {
    if (!draft.current) return undefined;
    if (draft.current.composing) return false;
    if (!draft.current.text) return null;
    const value = parseTemporalText(draft.current.text, options.format);
    return value && options.allowed(value) ? value : false;
  };
  const cancel = () => {
    draft.current = undefined;
    setIssue('');
  };
  const flush = () => {
    const value = read();
    if (!options.enabled || value === undefined || value === false) return;
    cancel();
    options.commit(value);
  };
  useRegisterPendingChange({
    flush,
    cancel,
    isBlocked: () => read() === false,
  });
  return {
    error: issue,
    cancel,
    flush,
    input(event: React.FormEvent<HTMLElement>) {
      if (!options.enabled || !(event.target instanceof HTMLInputElement))
        return;
      const composing = (event.nativeEvent as InputEvent).isComposing === true;
      const text = composing
        ? event.target.value
        : guideTemporalInput(event.target.value, mask, options.format);
      if (!composing) event.target.value = text;
      draft.current = {
        text,
        composing,
        data: options.data,
        path: options.path,
      };
      const parsed = parseTemporalText(text, options.format);
      setIssue(
        !text || composing
          ? ''
          : !parsed
            ? t('temporal.invalid')
            : !options.allowed(parsed)
              ? t('temporal.outOfRange')
              : '',
      );
    },
    accept(value: dayjs.Dayjs | null) {
      if (!options.enabled || (value && !options.allowed(value))) return;
      cancel();
      options.commit(value);
    },
  };
}
