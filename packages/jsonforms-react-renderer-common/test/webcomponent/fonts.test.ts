import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';
import { createWebComponentFonts } from '../../src/webcomponent/fonts';

let owner: Document;

function frameDocument() {
  const frame = document.createElement('iframe');
  document.body.append(frame);
  if (!frame.contentDocument) throw new Error('Missing iframe document');
  return frame.contentDocument;
}

beforeEach(() => {
  owner = frameDocument();
  const parser = frameDocument();
  // jsdom does not attach CSSOM sheets to styles in detached documents.
  vi.spyOn(owner.implementation, 'createHTMLDocument').mockReturnValue(parser);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

function face(family: string, source = './font.woff2') {
  return `@font-face { font-family: ${family}; src: url("${source}"); }`;
}

function stylesheet(id = 'form-fonts-custom') {
  return owner.getElementById(id)?.textContent;
}

it('shares and deduplicates document font rules until their last owner disconnects', () => {
  const first = createWebComponentFonts('form');
  const second = createWebComponentFonts('form');
  const bundled = face('Bundled');
  const shared = face('Shared');
  first.update(owner, bundled, `${shared} ${face('First')}`);
  second.update(owner, bundled, `${shared} ${face('Second')}`);

  expect([...owner.head.children].map((style) => style.id)).toEqual([
    'form-fonts',
    'form-fonts-custom',
  ]);
  expect(stylesheet()?.match(/font-family: Shared/g)).toHaveLength(1);
  expect(stylesheet()).toContain('font-family: First');
  expect(stylesheet()).toContain('font-family: Second');

  first.dispose();
  expect(stylesheet()).toContain('font-family: Shared');
  expect(stylesheet()).not.toContain('font-family: First');
  second.dispose();
  expect(stylesheet()).toBeUndefined();
  expect(stylesheet('form-fonts')).toContain('font-family: Bundled');
});

it('registers fetched faces in cascade order and resolves nested URLs from the redirected sheet', async () => {
  const redirected = new URL('/cdn/css/main.css', owner.baseURI).href;
  const fetchCss = vi.fn(async (url: string) => {
    switch (new URL(url).pathname) {
      case '/base.css':
        return {
          ok: true,
          url: redirected,
          text: async () =>
            `@import url("./nested.css") print; ${face('Base')}`,
        };
      case '/cdn/css/nested.css':
        return new Response(`@supports (display: grid) {
          ${face('Nested', '../nested.woff2')}
          body { color: red; }
        }
        @media screen { body { color: blue; } }`);
      default:
        throw new Error(`Unexpected stylesheet request ${url}`);
    }
  });
  vi.stubGlobal('fetch', fetchCss);
  const fonts = createWebComponentFonts('form');
  fonts.update(owner, '@import url("/base.css");', face('Custom'));

  await vi.waitFor(() => {
    expect(stylesheet('form-fonts')).toContain('font-family: Base');
  });
  const bundled = stylesheet('form-fonts');
  expect(bundled).toContain('@media print');
  expect(bundled).toContain('@supports (display: grid)');
  expect(bundled).toContain(new URL('../nested.woff2', redirected).href);
  expect(bundled?.indexOf('font-family: Nested')).toBeLessThan(
    bundled?.indexOf('font-family: Base') ?? -1,
  );
  expect(bundled).not.toContain('body');
  expect([...owner.head.children].map((style) => style.id)).toEqual([
    'form-fonts',
    'form-fonts-custom',
  ]);
  expect(fetchCss.mock.calls.map(([url]) => new URL(url).pathname)).toEqual([
    '/base.css',
    '/cdn/css/nested.css',
  ]);
});

it('retries failed sheet reads and ignores results from a superseded style', async () => {
  const fetchCss = vi
    .fn<(url: string) => Promise<Response>>()
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockRejectedValueOnce(new Error('Network unavailable'))
    .mockResolvedValue(new Response(face('Recovered')));
  vi.stubGlobal('fetch', fetchCss);
  const css = `@import url("/retry.css"); ${face('Direct')}`;
  const fonts = createWebComponentFonts('form');
  fonts.update(owner, '', css);
  expect(stylesheet()).toContain('font-family: Direct');
  await new Promise((resolve) => setTimeout(resolve, 0));

  fonts.update(owner, '', '');
  fonts.update(owner, '', css);
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(stylesheet()).toContain('font-family: Direct');

  fonts.update(owner, '', '');
  fonts.update(owner, '', css);
  fonts.update(owner, '', face('Replacement'));
  const other = createWebComponentFonts('other');
  other.update(owner, '', css);
  await vi.waitFor(() => {
    expect(stylesheet('other-fonts-custom')).toContain(
      'font-family: Recovered',
    );
  });
  expect(stylesheet()).toContain('font-family: Replacement');
  expect(stylesheet()).not.toContain('font-family: Recovered');
  expect(fetchCss).toHaveBeenCalledTimes(3);
});
