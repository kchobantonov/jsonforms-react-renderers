import dayjs from 'dayjs';
import { Mask } from 'maska';
import './dateValues';
import localizedFormat from 'dayjs/plugin/localizedFormat';
dayjs.extend(localizedFormat);
import 'dayjs/locale/bg';

/** Expand localized Day.js tokens before using them as parsing/mask hints. */
export function temporalDisplayFormat(
  kind: 'date' | 'time' | 'dateTime',
  options: Record<string, unknown>,
  locale?: string,
) {
  const local = dayjs()
    .locale('en')
    .locale(locale?.toLowerCase() ?? 'en')
    .localeData();
  const date = local.longDateFormat('L') || 'YYYY-MM-DD';
  const time = local.longDateFormat('LT') || 'H:mm';
  const fallback =
    kind === 'date'
      ? date
      : kind === 'time'
        ? options.ampm === true
          ? 'hh:mm A'
          : time
        : `${date} ${time}`;
  const selected = options[`${kind}Format`];
  return (typeof selected === 'string' ? selected : fallback).replace(
    /\[[^\]]*\]|LTS|LT|L{1,4}/g,
    (token) =>
      token.startsWith('[')
        ? token
        : local.longDateFormat(token as 'L') || token,
  );
}

const numericTokens = new Set([
  'YYYY',
  'YY',
  'M',
  'MM',
  'D',
  'DD',
  'H',
  'HH',
  'h',
  'hh',
  'm',
  'mm',
  's',
  'ss',
]);
const digit = String.fromCodePoint(0xe000);
const upper = String.fromCodePoint(0xe001);
const lower = String.fromCodePoint(0xe002);

function temporalMaskParts(format: string): string[] | undefined {
  const parts =
    format.match(
      /\[[^\]]*\]|YYYY|YY|MM|M|DD|D|HH|H|hh|h|mm|m|ss|s|A|a|[^A-Za-z[]+|./g,
    ) ?? [];
  if (
    !parts.length ||
    parts.some(
      (part) =>
        !numericTokens.has(part) &&
        !['A', 'a'].includes(part) &&
        !part.startsWith('[') &&
        /[A-Za-z]/.test(part),
    )
  )
    return undefined;
  return parts;
}
function temporalMaskPattern(parts: string[], raw: string): string {
  let cursor = 0;
  return parts
    .map((part) => {
      if (numericTokens.has(part)) {
        const width =
          part.length === 1
            ? /^\d{2}/.test(raw.slice(cursor))
              ? 2
              : 1
            : part.length;
        cursor += width;
        return digit.repeat(width);
      }
      if (part === 'A' || part === 'a') {
        cursor += 2;
        return (part === 'A' ? upper : lower).repeat(2);
      }
      const literal = part.startsWith('[') ? part.slice(1, -1) : part;
      if (raw.slice(cursor).startsWith(literal)) cursor += literal.length;
      return literal;
    })
    .join('');
}
/** Variable-width numeric fields follow the entered separators instead of forcing padding. */
export function temporalInputMask(format: string): Mask | undefined {
  const parts = temporalMaskParts(format);
  if (!parts || [digit, upper, lower].some((key) => format.includes(key)))
    return undefined;
  return new Mask({
    mask: (value) => temporalMaskPattern(parts, value),
    tokensReplace: true,
    tokens: {
      [digit]: { pattern: /[0-9]/ },
      [upper]: {
        pattern: /[aApPmM]/,
        transform: (value) => value.toUpperCase(),
      },
      [lower]: {
        pattern: /[aApPmM]/,
        transform: (value) => value.toLowerCase(),
      },
    },
  });
}

/** Never make an invalid entry valid by silently dropping supplied characters. */
export function guideTemporalInput(
  text: string,
  mask: Mask | undefined,
  format: string,
): string {
  if (!mask || dayjs(text, format, true).isValid()) return text;
  const literals = new Set(
    (temporalMaskParts(format) ?? [])
      .filter((part) => !numericTokens.has(part) && !['A', 'a'].includes(part))
      .join('')
      .replace(/[\][]/g, ''),
  );
  if (
    Array.from(text).some(
      (character) => !/[\dAPMapm]/.test(character) && !literals.has(character),
    )
  )
    return text;
  const guided = mask.masked(text);
  const raw = text.replace(/[^\dAPMapm]/g, '').toUpperCase();
  return mask.unmasked(guided).toUpperCase() === raw ? guided : text;
}
