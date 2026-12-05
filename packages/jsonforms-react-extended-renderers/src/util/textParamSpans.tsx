import React from 'react';

/** Offsets refer to the resolved (and, for Markdown, escaped) source text. */
export interface TextParamSubstitution {
  name: string;
  start: number;
  end: number;
}

export const textParamSpansEnabled = (
  options: Record<string, unknown> | undefined,
  config: any,
): boolean =>
  (options?.textParamSpans ??
    config?.jsonformsExtended?.markup?.textParamSpans) === true;

/** React sets the attribute safely; values never become HTML or Markdown. */
export function renderTextParamSpans(
  text: string,
  substitutions?: readonly TextParamSubstitution[],
): React.ReactNode {
  if (!substitutions?.length) return text;
  const children: React.ReactNode[] = [];
  let offset = 0;
  for (const { name, start, end } of substitutions) {
    if (start > offset) children.push(text.slice(offset, start));
    children.push(
      <span key={`${start}-${end}`} data-text-param={name}>
        {text.slice(start, end)}
      </span>,
    );
    offset = end;
  }
  if (offset < text.length) children.push(text.slice(offset));
  return children;
}
