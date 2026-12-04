import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vite-plus/test';
import vectors from '../fixtures/spec-conformance/cel-helpers.json';
import { evaluateWith } from '../../src/util/celEnvironment';
import { renderTemplate } from '../../src/util/celTemplate';
import { buildTextScope, splitTemplate } from '../../src/util/interpolate';
import { escapeMarkdown, renderMarkdown } from '../../src/util/markdown';
// Snapshot of the spec's conformance/cel-helpers.json, pending its next release.
// These tests execute the proposed inputs against this renderer's evaluator.

describe('portable CEL component encoding', () => {
  it.each(vectors.cases)('$id', (vector) => {
    const scope = vector.utf16CodeUnits
      ? {
          ...vector.scope,
          value: String.fromCharCode(...vector.utf16CodeUnits),
        }
      : vector.scope;
    for (const locale of ['en', 'bg']) {
      if (vector.expectError) {
        expect(() => evaluateWith(vector.expression, scope, locale)).toThrow();
      } else {
        expect(evaluateWith(vector.expression, scope, locale)).toBe(
          vector.expected,
        );
      }
    }
  });
});

describe('portable CEL date-time formatting', () => {
  it.each(['UTC', 'America/New_York'])(
    'uses the active locale in viewer zone %s',
    (timeZone) => {
      const previous = process.env.TZ;
      process.env.TZ = timeZone;
      try {
        for (const locale of ['en', 'bg']) {
          const expected = new Intl.DateTimeFormat(locale, {
            dateStyle: 'medium',
            timeStyle: 'short',
            timeZone,
          }).format(new Date('2026-10-01T12:30:00Z'));
          for (const value of [
            '2026-10-01T14:30:00+02:00',
            '2026-10-01T12:30:00Z',
          ]) {
            expect(evaluateWith('dateTime(value)', { value }, locale)).toBe(
              expected,
            );
          }
        }
      } finally {
        if (previous === undefined) delete process.env.TZ;
        else process.env.TZ = previous;
      }
    },
  );

  it.each([
    { expression: 'encodeUriComponent(value)', value: '\ud800' },
    { expression: 'dateTime(value)', value: 'not-a-date' },
  ])(
    'contains failures from $expression without losing surrounding text',
    ({ expression, value }) => {
      const result = renderTemplate(
        splitTemplate(`before {${expression}} after`),
        buildTextScope({ value }),
        undefined,
        'en',
      );
      expect(result.text).toBe('before  after');
      expect(result.failures).toHaveLength(1);
    },
  );
});

it.each(
  vectors.cases.filter(
    (vector) => !vector.expectError && typeof vector.scope.value === 'string',
  ),
)('keeps $id in one Markdown link component', (vector) => {
  const name = 'A **literal** [link](javascript:alert(1))';
  const { text, failures } = renderTemplate(
    splitTemplate('[{name}](#/users/{encodeUriComponent(id)})'),
    buildTextScope({ name, id: vector.scope.value }),
    escapeMarkdown,
    'en',
  );
  expect(failures).toEqual([]);
  for (const profile of ['basic', 'extended'] as const) {
    const container = document.createElement('div');
    container.innerHTML = renderToStaticMarkup(
      <>{renderMarkdown(text, { profile })}</>,
    );
    const links = container.querySelectorAll('a');
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute('href')).toBe(`#/users/${vector.expected}`);
    expect(links[0].textContent).toBe(name);
    expect(links[0].querySelector('strong')).toBeNull();
  }
});

it.each(['basic', 'extended'] as const)(
  'retains URL policy after component encoding in %s',
  (profile) => {
    const { text, failures } = renderTemplate(
      splitTemplate('[Go](javascript:{encodeUriComponent(id)})'),
      buildTextScope({ id: 'alert(1)' }),
      escapeMarkdown,
      'en',
    );
    expect(failures).toEqual([]);
    const container = document.createElement('div');
    container.innerHTML = renderToStaticMarkup(
      <>{renderMarkdown(text, { profile })}</>,
    );
    expect(container.querySelector('a')).toBeNull();
    expect(container.textContent).toContain('Go');
  },
);
