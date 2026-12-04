import { expect, it } from 'vite-plus/test';
import {
  guideTemporalInput,
  temporalDisplayFormat,
  temporalInputMask,
} from '../../src/formats/temporalPresentation';
import { parseTemporalText } from '../../src/formats/temporalParsing';

it.each([
  ['date', {}, 'en', 'MM/DD/YYYY'],
  ['date', {}, 'bg', 'D.MM.YYYY'],
  ['time', { ampm: true }, 'en', 'hh:mm A'],
  ['time', {}, 'en', 'h:mm A'],
  ['time', {}, 'bg', 'H:mm'],
  ['dateTime', {}, 'en', 'MM/DD/YYYY h:mm A'],
  ['date', { dateFormat: 'L [LT]' }, 'en', 'MM/DD/YYYY [LT]'],
  ['date', { dateFormat: 42 }, undefined, 'MM/DD/YYYY'],
] as const)(
  'expands locale-aware %s display hints',
  (kind, options, locale, expected) => {
    expect(temporalDisplayFormat(kind, options, locale)).toBe(expected);
  },
);

it.each([
  '',
  'MMMM D, YYYY',
  'YYYY-MM-DD z',
  '\ue000YYYY',
  '\ue001A',
  '\ue002a',
])('leaves unsupported mask %j available for unmasked entry', (format) => {
  expect(temporalInputMask(format)).toBeUndefined();
});

it.each([
  ['YYYY-MM-DD', '20261204', '2026-12-04'],
  ['M/D/YYYY', '2/9/2026', '2/9/2026'],
  ['M/D/YYYY', '12/24/2026', '12/24/2026'],
  ['hh:mm A', '0930pm', '09:30 PM'],
  ['hh:mm a', '0930PM', '09:30 pm'],
  ['[on] YYYY-MM-DD', 'on 20261204', 'on 2026-12-04'],
] as const)(
  'guides %j input %j without forcing variable-width padding',
  (format, text, expected) => {
    expect(temporalInputMask(format)!.masked(text)).toBe(expected);
  },
);

it('never silently discards invalid, excess or unsupported characters', () => {
  const mask = temporalInputMask('YYYY-MM-DD');
  expect(guideTemporalInput('2026-12-04', mask, 'YYYY-MM-DD')).toBe(
    '2026-12-04',
  );
  expect(guideTemporalInput('20261204', mask, 'YYYY-MM-DD')).toBe('2026-12-04');
  expect(guideTemporalInput('2026-02-31', mask, 'YYYY-MM-DD')).toBe(
    '2026-02-31',
  );
  expect(guideTemporalInput('2026x12x04', mask, 'YYYY-MM-DD')).toBe(
    '2026x12x04',
  );
  expect(guideTemporalInput('202612041', mask, 'YYYY-MM-DD')).toBe('202612041');
  expect(guideTemporalInput('free text', undefined, 'custom')).toBe(
    'free text',
  );
});

it.each([
  [
    '2026-12-04T06:30:00+05:30',
    'YYYY-MM-DDTHH:mm:ssZ',
    '2026-12-04T01:00:00.000Z',
  ],
  [
    '2026-12-04T06:30:00-0330',
    'YYYY-MM-DDTHH:mm:ssZZ',
    '2026-12-04T10:00:00.000Z',
  ],
  ['2026-12-04T06:30:00Z', 'YYYY-MM-DDTHH:mm:ssZ', '2026-12-04T06:30:00.000Z'],
  [
    'UTC 2026-12-04T06:30:00+00:00',
    '[UTC] YYYY-MM-DDTHH:mm:ssZ',
    '2026-12-04T06:30:00.000Z',
  ],
] as const)(
  'round-trips the entered offset for %s',
  (text, format, expected) => {
    expect(parseTemporalText(text, format)?.toISOString()).toBe(expected);
  },
);

it.each([
  [null, 'YYYY-MM-DD'],
  ['', 'YYYY-MM-DD'],
  ['bad', 'YYYY-MM-DD'],
  ['2026-02-31', 'YYYY-MM-DD'],
  ['2026-12-04T06:30:00+24:00', 'YYYY-MM-DDTHH:mm:ssZ'],
  ['2026-12-04T06:30:00+00:60', 'YYYY-MM-DDTHH:mm:ssZ'],
  ['2026-12-04 +00:00 +00:00', 'YYYY-MM-DD Z Z'],
] as const)(
  'retains an invalid temporal draft %j instead of normalizing it',
  (text, format) => {
    expect(parseTemporalText(text, format)).toBeNull();
  },
);

it('tries declared input alternatives and preserves calendar spelling', () => {
  expect(
    parseTemporalText('04/12/2026', ['YYYY-MM-DD', 'DD/MM/YYYY'])?.format(
      'YYYY-MM-DD',
    ),
  ).toBe('2026-12-04');
});
