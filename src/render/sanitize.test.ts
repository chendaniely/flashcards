// S07: a hostile deck. Nothing in it may run: no script, no event attribute, no javascript: link,
// and KaTeX's \href stays text.
import { describe, expect, it } from 'vitest';
import { renderMarkdown } from './markdown';

const DECK = 'https://raw.githubusercontent.com/someone/decks/main/evil.txt';

function render(md: string): HTMLElement {
  const box = document.createElement('div');
  box.innerHTML = renderMarkdown(md, DECK);
  return box;
}

describe('S07: renderMarkdown removes everything that could run', () => {
  it('drops a <script> element and its content', () => {
    const html = renderMarkdown('hello <script>window.pwned = 1</script> world', DECK);
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toContain('pwned');
  });

  it('drops an onerror attribute but keeps the image', () => {
    const box = render('<img src="cat.png" onerror="window.pwned = 1">');
    const img = box.querySelector('img');
    expect(img?.getAttribute('onerror')).toBeNull();
    expect(img?.getAttribute('src')).toBe('https://raw.githubusercontent.com/someone/decks/main/cat.png');
    expect(box.innerHTML).not.toContain('pwned');
  });

  it('drops a javascript: link target, in Markdown and in HTML, whatever its case', () => {
    const box = render('[click](javascript:alert(1)) <a href="JaVaScRiPt:alert(2)">two</a> <a href="data:text/html,<b>x</b>">three</a>');
    const links = [...box.querySelectorAll('a')];
    expect(links).toHaveLength(3);
    for (const link of links) expect(link.getAttribute('href')).toBeNull();
    expect(box.innerHTML.toLowerCase()).not.toContain('javascript:');
  });

  it("renders KaTeX's \\href as text, with no link", () => {
    const box = render('$\\href{javascript:alert(1)}{click}$ and $\\url{javascript:alert(2)}$');
    expect(box.querySelector('a')).toBeNull();
    expect(box.innerHTML.toLowerCase()).not.toContain('href="javascript');
  });

  it('drops iframes, forms, styles, SVG scripts and SVG event handlers', () => {
    const html = renderMarkdown(
      '<iframe src="https://evil.example"></iframe><form action="https://evil.example"><input name="token"></form>' +
        '<style>body{display:none}</style><svg><script>alert(1)</script><a onclick="alert(2)"><text>x</text></a></svg>' +
        '<div onmouseover="alert(3)">hover</div>',
      DECK,
    );
    expect(html).not.toMatch(/<(iframe|form|input|style|script)/i);
    expect(html).not.toMatch(/on(click|mouseover)=/i);
    expect(html).toContain('hover');
  });

  it('opens kept links in a new tab without a referrer, and drops http: media', () => {
    const box = render('[docs](https://example.org/docs) ![x](http://example.org/x.png)');
    const link = box.querySelector('a');
    expect(link?.getAttribute('target')).toBe('_blank');
    expect(link?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(box.querySelector('img')?.getAttribute('src')).toBeNull();
  });

  it('S2: drops style attributes, so a deck cannot lay a fake prompt over the app', () => {
    const box = render('<div style="position:fixed;inset:0;z-index:9;background:url(https://evil.example/x.png)">Session expired</div>');
    expect(box.innerHTML).not.toMatch(/style=/i);
    expect(box.textContent).toBe('Session expired');
  });

  it('S2: SVG links, image maps, dialogs and filter images go; other URL attributes are resolved or dropped', () => {
    const box = render(
      '<svg><a href="javascript:alert(1)"><text>one</text></a><a xlink:href="http://evil.example"><text>two</text></a>' +
        '<filter><feImage href="https://evil.example/x.png"/></filter></svg>' +
        '<map name="m"><area href="https://evil.example" shape="rect"></map><dialog open>fake</dialog>' +
        '<video poster="javascript:alert(2)"></video><table background="poster.png"><tr><td>x</td></tr></table>',
    );
    const html = box.innerHTML.toLowerCase();
    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('http://evil.example');
    expect(html).not.toMatch(/<(feimage|area|map|dialog)/);
    for (const link of box.querySelectorAll('a')) expect(link.getAttribute('href')).toBeNull();
    expect(box.querySelector('video')?.getAttribute('poster')).toBeNull();
    expect(box.querySelector('table')?.getAttribute('background')).toBe('https://raw.githubusercontent.com/someone/decks/main/poster.png');
  });

  it("S24: prefixes ids and names, so a deck's elements can't stand in for the app's", () => {
    const box = render('<div id="root">a</div><img name="root" src="x.png">');
    expect(box.querySelector('div')?.id).toBe('user-content-root');
    expect(box.querySelector('img')?.getAttribute('name')).toBe('user-content-root');
  });

  it('S12: caps the size of what a formula can draw', () => {
    const html = renderMarkdown('$\\rule{1000em}{1000em}$', DECK);
    const sizes = [...html.matchAll(/(?:width|height|border-right-width|border-top-width):\s*([\d.]+)em/g)].map((match) => Number(match[1]));
    expect(sizes.length).toBeGreaterThan(0);
    expect(Math.max(...sizes)).toBeLessThanOrEqual(10);
  });

  it('puts formulas in after the cleaning, and a deck cannot name a formula slot', () => {
    const box = render('$x^2$ and MATHSLOT00N0X');
    expect(box.querySelector('.katex')).toBeTruthy();
    expect(box.querySelector('.katex [style]')).toBeTruthy();
    expect(box.textContent).toContain('MATHSLOT00N0X');
  });
});
