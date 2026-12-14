import {
  and,
  isStringControl,
  optionIs,
  rankWith,
  schemaMatches,
} from '@jsonforms/core';
import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useExtendedTranslator } from '../util/useExtendedTranslator';
import { resolveUrlPolicy } from '../util/urlPolicy';
import {
  hasDefaultSignatureInk,
  isSignatureImage,
  mountSignatureCanvas,
  resolveSignaturePen,
  signatureHeight,
  signatureCanvasSize,
} from './signatureCanvas';

export const signatureControlTester = rankWith(
  4,
  and(
    isStringControl,
    optionIs('format', 'signature'),
    schemaMatches(
      (schema) =>
        (schema as { contentEncoding?: unknown }).contentEncoding ===
          undefined &&
        schema.format !== 'byte' &&
        schema.format !== 'binary',
    ),
  ),
);

type SignatureActionProps = React.ButtonHTMLAttributes<HTMLButtonElement> &
  React.RefAttributes<HTMLButtonElement> & { primary?: boolean };

interface SignatureFieldProps {
  id: string;
  path: string;
  value: unknown;
  editable: boolean;
  clearable: boolean;
  config: unknown;
  options: Record<string, unknown>;
  colors?: {
    surface: string;
    border: string;
    active: string;
    invalid: string;
    muted: string;
  };
  label?: string;
  invalid?: boolean;
  focus?: boolean;
  onChange(value: string | undefined): void;
  Action: React.ComponentType<SignatureActionProps>;
}

const defaultColors = {
  surface: 'Canvas',
  border: 'GrayText',
  active: 'Highlight',
  invalid: '#b91c1c',
  muted: 'GrayText',
};
const actionsStyle = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 8,
  marginBlockStart: 8,
} as const;
const trailingStyle = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 8,
  marginInlineStart: 'auto',
} as const;
const visuallyHidden = {
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  clipPath: 'inset(50%)',
  whiteSpace: 'nowrap',
} as const;

export function SignatureField({
  id,
  path,
  value,
  editable,
  clearable,
  config,
  options,
  colors = defaultColors,
  label,
  invalid,
  focus,
  onChange,
  Action,
}: SignatureFieldProps) {
  const t = useExtendedTranslator();
  const [session, setSession] = useState<{
    path: string;
    value: unknown;
    pen: ReturnType<typeof resolveSignaturePen>;
    size: ReturnType<typeof signatureCanvasSize>;
  }>();
  const [hasInk, setHasInk] = useState(false);
  const [feedback, setFeedback] = useState<
    'signature.drawingError' | 'signature.exportError'
  >();
  const [themeableImage, setThemeableImage] = useState<string>();
  const [failedImage, setFailedImage] = useState<string>();
  const root = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const startButton = useRef<HTMLButtonElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const drawing = useRef<ReturnType<typeof mountSignatureCanvas>>(undefined);
  const restoreFocus = useRef(false);
  const active =
    session &&
    editable &&
    session.path === path &&
    Object.is(session.value, value)
      ? session
      : undefined;
  const hasValue = value !== undefined && value !== null && value !== '';
  const startLabel = t(hasValue ? 'signature.replace' : 'signature.sign');
  const preview = useMemo(
    () =>
      isSignatureImage(value) && resolveUrlPolicy(config).allowImageDataUrls
        ? value
        : undefined,
    [value, config],
  );

  if (session && !active) {
    setSession(undefined);
    setFeedback(undefined);
  }

  function close() {
    const container = root.current;
    if (container) {
      const owner = container.getRootNode() as Document | ShadowRoot;
      restoreFocus.current = container.contains(owner.activeElement);
    }
    setSession(undefined);
    setFeedback(undefined);
  }

  useLayoutEffect(() => {
    if (!active && restoreFocus.current) {
      restoreFocus.current = false;
      (startButton.current ?? root.current)?.focus();
    }
  }, [active, hasValue]);

  useLayoutEffect(() => {
    if (!active || !canvas.current) return;
    drawing.current = mountSignatureCanvas(
      canvas.current,
      () => true,
      setHasInk,
      active.pen,
    );
    if (!drawing.current) setFeedback('signature.drawingError');
    cancelButton.current?.focus();
    return () => {
      drawing.current?.dispose();
      drawing.current = undefined;
    };
  }, [active]);

  function accept() {
    if (!active || !hasInk || !drawing.current) return;
    let image: string;
    try {
      image = drawing.current.exportImage();
      if (!isSignatureImage(image)) throw new Error('Invalid PNG export');
    } catch {
      setFeedback('signature.exportError');
      return;
    }
    close();
    onChange(image);
  }

  const startAction = editable && !active && (
    <Action
      id={id}
      ref={startButton}
      aria-label={startLabel}
      autoFocus={focus}
      onClick={() => {
        setHasInk(false);
        setFeedback(undefined);
        setSession({
          path,
          value,
          pen: resolveSignaturePen(options),
          size: signatureCanvasSize(frame.current?.clientWidth ?? 0),
        });
      }}
    >
      {startLabel}
    </Action>
  );

  return (
    <div
      ref={root}
      tabIndex={-1}
      role='group'
      aria-label={label}
      data-invalid={invalid || undefined}
      data-signature-control
      onKeyDown={(event) => {
        if (active && event.key === 'Escape' && !event.defaultPrevented) {
          event.preventDefault();
          event.stopPropagation();
          close();
        }
      }}
    >
      <div
        ref={frame}
        data-signature-frame
        data-active={!!active || undefined}
        style={{
          position: 'relative',
          display: 'grid',
          placeItems: 'center',
          height: signatureHeight,
          boxSizing: 'content-box',
          border: `1px ${active ? 'solid' : 'dashed'} ${invalid ? colors.invalid : active ? colors.active : colors.border}`,
          borderRadius: 8,
          overflow: 'hidden',
          // Isolate the default draft ink blend to this theme surface.
          isolation: 'isolate',
          background: colors.surface,
          boxShadow: active
            ? `0 0 0 1px ${invalid ? colors.invalid : colors.active}`
            : undefined,
        }}
      >
        {active ? (
          <canvas
            ref={canvas}
            width={active.size.width}
            height={active.size.height}
            data-signature-surface
            aria-label={t('signature.surface')}
            aria-describedby={`${id}-status`}
            style={{
              position: 'absolute',
              inset: 0,
              margin: 'auto',
              width: (active.size.width * signatureHeight) / active.size.height,
              maxWidth: '100%',
              height: 'auto',
              background: active.pen.background,
              touchAction: 'none',
              cursor: 'crosshair',
              filter: active.pen.themedInk
                ? 'brightness(0) invert(1)'
                : undefined,
              mixBlendMode: active.pen.themedInk ? 'difference' : undefined,
            }}
          />
        ) : preview && failedImage !== preview ? (
          <img
            key={preview}
            src={preview}
            alt={t('signature.preview')}
            style={{
              display: 'block',
              width: '100%',
              height: '100%',
              filter:
                themeableImage === preview
                  ? 'brightness(0) invert(1)'
                  : undefined,
              mixBlendMode:
                themeableImage === preview ? 'difference' : undefined,
              position: 'absolute',
              inset: 0,
              margin: 'auto',
              objectFit: 'contain',
            }}
            onLoad={(event) => {
              setThemeableImage(
                hasDefaultSignatureInk(event.currentTarget)
                  ? preview
                  : undefined,
              );
            }}
            onError={() => setFailedImage(preview)}
          />
        ) : hasValue || !editable ? (
          <div
            role='status'
            style={{ color: colors.muted, padding: 8, textAlign: 'center' }}
          >
            {t(hasValue ? 'signature.previewError' : 'signature.empty')}
          </div>
        ) : (
          startAction
        )}
      </div>
      {active && (
        <>
          <div id={`${id}-status`} role='status' style={visuallyHidden}>
            {t(hasInk ? 'signature.draftReady' : 'signature.draftEmpty')}
          </div>
          {feedback && <div role='alert'>{t(feedback)}</div>}
          <div style={actionsStyle}>
            <Action
              disabled={!hasInk}
              onClick={() => {
                drawing.current?.clear();
                setFeedback(undefined);
              }}
            >
              {t('signature.clearDrawing')}
            </Action>
            <div style={trailingStyle}>
              <Action ref={cancelButton} onClick={close}>
                {t('signature.cancel')}
              </Action>
              <Action primary disabled={!hasInk} onClick={accept}>
                {t('signature.accept')}
              </Action>
            </div>
          </div>
        </>
      )}
      {!active && editable && hasValue && (
        <div style={{ ...actionsStyle, justifyContent: 'flex-end' }}>
          {clearable && (
            <Action
              aria-label={t('signature.remove')}
              title={t('signature.remove')}
              onClick={() => {
                restoreFocus.current = true;
                onChange(undefined);
              }}
            >
              <span aria-hidden='true'>×</span>
            </Action>
          )}
          {startAction}
        </div>
      )}
    </div>
  );
}
