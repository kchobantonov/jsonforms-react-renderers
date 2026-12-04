import dayjs from 'dayjs';
import { parseDateValue, formatDate } from './dateValues';

// Check the user's text before formatting it for storage. Offset-bearing values
// must be compared in their entered offset, not the browser's local timezone.
export const parseTemporalText = (
  data: string | null | undefined,
  formats: string | string[],
): dayjs.Dayjs | null => {
  if (typeof data !== 'string' || !data) return null;
  for (const rawFormat of Array.isArray(formats) ? formats : [formats]) {
    const parsed = parseDateValue(data, rawFormat);
    if (!parsed) continue;
    const roundtrip = offsetComparison(data, rawFormat, parsed);
    if (roundtrip && formatDate(roundtrip.value, roundtrip.format) === data)
      return parsed;
  }
  return null;
};

function offsetPattern(part: string) {
  if (/^ZZ?$/.test(part)) return '(Z|[+-]\\d{2}:?\\d{2})';
  if (part.startsWith('['))
    return part.slice(1, -1).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return part ? '.*?' : '';
}
function offsetComparison(data: string, format: string, parsed: dayjs.Dayjs) {
  const parts = format.split(/(\[[^\]]*\]|ZZ?)/g);
  const offsetTokens = parts.filter((part) => /^ZZ?$/.test(part));
  if (!offsetTokens.length) return { value: parsed, format };
  if (offsetTokens.length !== 1) return null;
  const match = data.match(
    new RegExp('^' + parts.map(offsetPattern).join('') + '$'),
  );
  if (!match) return null;
  const offset = match[1];
  const digits = offset.replace(':', '');
  const hours = offset === 'Z' ? 0 : Number(digits.slice(1, 3));
  const minutes = offset === 'Z' ? 0 : Number(digits.slice(3, 5));
  if (hours > 23 || minutes > 59) return null;
  const total = (hours * 60 + minutes) * (offset.startsWith('-') ? -1 : 1);
  return {
    value: parsed.utc().add(total, 'minute'),
    format: format.replace(/\[[^\]]*\]|ZZ?/g, (token) =>
      /^ZZ?$/.test(token) ? '[' + offset + ']' : token,
    ),
  };
}
