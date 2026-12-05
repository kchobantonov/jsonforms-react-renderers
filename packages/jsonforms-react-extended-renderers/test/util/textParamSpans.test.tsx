import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vite-plus/test';
import vectors from '@chobantonov/jsonforms-extended-spec/conformance/behavior.json';
import { renderTemplate } from '../../src/util/celTemplate';
import { splitTemplate } from '../../src/util/interpolate';
import {
  escapeMarkdown,
  markdownParser,
  renderMarkdown,
} from '../../src/util/markdown';
import { renderTextParamSpans } from '../../src/util/textParamSpans';

const container = (nodes: React.ReactNode) => {
  const host = document.createElement('div');
  host.innerHTML = renderToStaticMarkup(<>{nodes}</>);
  return host;
};
const unmarked = (host: HTMLElement) => {
  for (const span of host.querySelectorAll('[data-text-param]'))
    span.replaceWith(...span.childNodes);
  host.normalize();
  return host.innerHTML;
};

it('marks only nonempty bare declared names, including zero and false', () => {
  const text =
    '{count}/{active}/{empty}/{missing}/{count + 1}/{locale}/{{count}}';
  const params = {
    count: 0,
    active: false,
    empty: '',
    missing: null,
    locale: 'en',
  };
  const off = renderTemplate(splitTemplate(text), params);
  const on = renderTemplate(
    splitTemplate(text),
    params,
    undefined,
    undefined,
    undefined,
    true,
  );
  expect(off).not.toHaveProperty('substitutions');
  expect(on.text).toBe(off.text);
  expect(on.failures).toEqual(off.failures);
  const host = container(renderTextParamSpans(on.text, on.substitutions));
  expect(
    [...host.querySelectorAll('[data-text-param]')].map((span) => [
      span.getAttribute('data-text-param'),
      span.textContent,
    ]),
  ).toEqual([
    ['count', '0'],
    ['active', 'false'],
  ]);
  expect(host.textContent).toBe(off.text);
});

const equivalence = vectors.find(
  (vector) => vector.id === 'styling-markdown-equivalence',
) as any;
it.each(['basic', 'extended'] as const)(
  'preserves the complete Markdown tree for the %s acceptance vector',
  (profile) => {
    for (const text of equivalence.input.templates) {
      const off = renderTemplate(
        splitTemplate(text),
        equivalence.input.params,
        escapeMarkdown,
      );
      const on = renderTemplate(
        splitTemplate(text),
        equivalence.input.params,
        escapeMarkdown,
        undefined,
        undefined,
        true,
      );
      const baseline = container(renderMarkdown(off.text, { profile }));
      const marked = container(
        renderMarkdown(on.text, { profile, substitutions: on.substitutions }),
      );
      expect(unmarked(marked), text).toBe(baseline.innerHTML);
      expect(marked.querySelector('a'), text).toBeNull();
    }
  },
);

it('places safe markers inside formatting and code, and uses the unmarked fallback at unsafe boundaries', () => {
  const render = (text: string) => {
    const result = renderTemplate(
      splitTemplate(text),
      { member: '(Morgan)' },
      escapeMarkdown,
      undefined,
      undefined,
      true,
    );
    return container(
      renderMarkdown(result.text, { substitutions: result.substitutions }),
    );
  };
  expect(
    render('**{member}**').querySelector('strong > [data-text-param="member"]')
      ?.textContent,
  ).toBe('(Morgan)');
  expect(
    render('`{member}`').querySelector('code > [data-text-param="member"]'),
  ).toBeTruthy();
  expect(
    render('word**{member}**word').querySelector('[data-text-param]'),
  ).toBeNull();
});

it.each(['https://example.com/membership_a?q=1', 'javascript:alert(1)'])(
  'keeps the original URL policy input for %s',
  (url) => {
    const text = '[{member}]({url})';
    const params = { member: 'Morgan', url };
    const off = renderTemplate(splitTemplate(text), params, escapeMarkdown);
    const on = renderTemplate(
      splitTemplate(text),
      params,
      escapeMarkdown,
      undefined,
      undefined,
      true,
    );
    const refusedOff = vi.fn();
    const refusedOn = vi.fn();
    const baseline = container(
      renderMarkdown(off.text, { onRefusedUrl: refusedOff }),
    );
    const marked = container(
      renderMarkdown(on.text, {
        substitutions: on.substitutions,
        onRefusedUrl: refusedOn,
      }),
    );
    expect(unmarked(marked)).toBe(baseline.innerHTML);
    expect(refusedOn.mock.calls).toEqual(refusedOff.mock.calls);
    expect(marked.querySelector('a')?.getAttribute('href')).toBe(
      baseline.querySelector('a')?.getAttribute('href'),
    );
    expect(
      [...marked.querySelectorAll('*')].some((node) =>
        [...node.attributes].some(
          (attr) =>
            attr.name !== 'data-text-param' && attr.value.includes('jsonforms'),
        ),
      ),
    ).toBe(false);
  },
);

it('does no tracking parse when disabled or when there are no named substitutions', () => {
  const parser = markdownParser('basic');
  const parse = vi.spyOn(parser, 'parse');
  try {
    renderMarkdown('**Morgan**');
    expect(parse).toHaveBeenCalledTimes(1);
    parse.mockClear();
    renderMarkdown('**Morgan**', { substitutions: [] });
    expect(parse).toHaveBeenCalledTimes(1);
    parse.mockClear();
    const on = renderTemplate(
      splitTemplate('**{member}**'),
      { member: 'Morgan' },
      escapeMarkdown,
      undefined,
      undefined,
      true,
    );
    renderMarkdown(on.text, { substitutions: on.substitutions });
    expect(parse).toHaveBeenCalledTimes(2);
  } finally {
    parse.mockRestore();
  }
});

it('does not remove original private-use or marker-like text', () => {
  const text = '\uE000jsonforms0s\uE001 & # `literal` {member}';
  const value = 'Member\uE000\uE100\uE001';
  const result = renderTemplate(
    splitTemplate(text),
    { member: value },
    escapeMarkdown,
    undefined,
    undefined,
    true,
  );
  const baseline = container(renderMarkdown(result.text));
  const marked = container(
    renderMarkdown(result.text, { substitutions: result.substitutions }),
  );
  expect(unmarked(marked)).toBe(baseline.innerHTML);
  expect(marked.textContent).toContain(value);
});
