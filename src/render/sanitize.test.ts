// S07: a hostile deck. Nothing in it may run: no script, no event attribute, no javascript: link,
// and KaTeX's \href stays text.
import { describe, expect, it, vi } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RENDERER_CLASS, renderMarkdown } from './markdown';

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
        '<video poster="javascript:alert(2)"></video><blockquote cite="source.html">q</blockquote><table background="poster.png"><tr><td>x</td></tr></table>',
    );
    const html = box.innerHTML.toLowerCase();
    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('http://evil.example');
    expect(html).not.toMatch(/<(feimage|area|map|dialog)/);
    for (const link of box.querySelectorAll('a')) expect(link.getAttribute('href')).toBeNull();
    expect(box.querySelector('video')?.getAttribute('poster')).toBeNull();
    expect(box.querySelector('blockquote')?.getAttribute('cite')).toBe('https://raw.githubusercontent.com/someone/decks/main/source.html');
    // A background draws a control, so it goes whatever its URL (the Phase 2 end council's security F4).
    expect(box.querySelector('table')?.hasAttribute('background')).toBe(false);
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

  it('puts formulas in after the cleaning, inside an app-made span.math', () => {
    const box = render('$x^2$');
    expect(box.querySelector('span.math > .katex')).toBeTruthy();
    expect(box.querySelector('.katex [style]')).toBeTruthy();
  });

  it('a deck that writes the real placeholder text gets no markup from it', () => {
    const spy = vi.spyOn(crypto, 'getRandomValues').mockImplementation(<T extends ArrayBufferView | null>(array: T): T => {
      (array as unknown as Uint8Array).fill(0x11);
      return array;
    });
    try {
      const forged = 'MATHSLOT1111111111111111N0X';
      // No formula behind the slot: it vanishes, and nothing else appears.
      const none = render(`a ${forged} b <img alt="${forged}" src="x.png">`);
      expect(none.querySelector('.katex, .math')).toBeNull();
      expect(none.querySelector('img')?.getAttribute('alt')).toBe('');
      expect(none.textContent?.trim()).toBe('a  b');
      // With a real formula in slot 0, a forged slot can only repeat KaTeX's own output.
      const some = render(`$x$ ${forged} <b title="${forged}">t</b>`);
      expect(some.querySelector('b')?.getAttribute('title')).toBe('x');
      expect(some.querySelectorAll('.math > .katex')).toHaveLength(2);
      expect(some.querySelectorAll('b')).toHaveLength(1);
    } finally {
      spy.mockRestore();
    }
  });

  it('a formula in an image label becomes TeX text in alt and breaks no attribute', () => {
    const hold = (url: string) => ({ key: 'k', path: url.split('/').pop() ?? '' });
    for (const holdMedia of [undefined, hold]) {
      const box = document.createElement('div');
      box.innerHTML = renderMarkdown('![curve $y=x^2$](plot.png "the plot")', DECK, holdMedia);
      const img = box.querySelector('img');
      expect(img?.getAttribute('alt')).toBe('curve y=x^2');
      expect(img?.getAttribute('title')).toBe('the plot');
      expect(img?.getAttribute('referrerpolicy')).toBe('no-referrer');
      expect(box.textContent?.trim()).toBe('');
      for (const name of img?.getAttributeNames() ?? []) expect(img?.getAttribute(name)).not.toMatch(/[<>]/);
      if (holdMedia) {
        expect(img?.getAttribute('data-media-key')).toBe('k');
        expect(img?.getAttribute('data-media-path')).toBe('plot.png');
      }
    }
  });

  it('N1: a formula inside an inline <title> stays TeX text, so no markup sits in raw text', () => {
    const html = renderMarkdown('a <title>$x^2$</title> b', DECK);
    expect(html).not.toMatch(/<title>[^]*<span/);
    const box = document.createElement('div');
    box.innerHTML = html;
    expect(box.querySelector('title')?.textContent).toBe('x^2');
  });

  it('N1: a formula inside SVG text stays TeX text, so the next element stays inside the <svg> on a reparse', () => {
    const box = render('<svg><text>$x$</text><a href="https://example.org/a"><text>y</text></a></svg>');
    expect(box.querySelector('svg text')?.textContent).toBe('x');
    expect(box.querySelector('svg a')).toBeTruthy();
    expect(box.querySelector('.katex, .math')).toBeNull();
  });

  it('N1: a formula still renders inside MathML text and ordinary HTML elements', () => {
    const box = render('<math><mtext>$x$</mtext></math> <b>$y$</b>');
    expect(box.querySelector('mtext .math > .katex')).toBeTruthy();
    expect(box.querySelector('b > .math > .katex')).toBeTruthy();
  });

  it("N5: TeX put into an alt passes DOMPurify's value checks", () => {
    const box = render('![$a-->b$](p.png) ![$c$](q.png)');
    const [first, second] = [...box.querySelectorAll('img')];
    expect(first.hasAttribute('alt')).toBe(false);
    expect(second.getAttribute('alt')).toBe('c');
  });

  it('F2: links only on links: href and xlink:href are dropped from MathML and every other element', () => {
    const box = render(
      '<math href="https://evil.example/a"><mrow href="https://evil.example/b"><mi href="/c" xlink:href="/d">x</mi></mrow></math>' +
        '<svg><text href="https://evil.example/e">t</text><a href="https://example.org/ok"><text>ok</text></a></svg>' +
        '<a href="https://example.org/html">html</a>',
    );
    const withHref = [...box.querySelectorAll('[href], [*|href]')].map((element) => element.localName);
    expect(withHref).toEqual(['a', 'a']);
    expect(box.querySelector('svg a')?.getAttribute('href')).toBe('https://example.org/ok');
    expect(box.innerHTML).not.toContain('evil.example');
  });

  it('F6: drops autoplay and popover, so a deck can neither start a sound nor lay a popover over the app', () => {
    const box = render(
      '<audio autoplay src="https://example.org/a.mp3"></audio><video autoplay loop></video>' +
        '<div popover id="p">Session expired</div><a href="https://example.org/x" popovertarget="p" popovertargetaction="show">open</a>',
    );
    expect(box.querySelector('[autoplay], [popover], [popovertarget], [popovertargetaction]')).toBeNull();
    expect(box.querySelector('audio')?.getAttribute('src')).toBe('https://example.org/a.mp3');
    expect(box.textContent).toContain('Session expired');
  });

  it('T10: a #fragment link is not turned into a link to the deck file; its text stays', () => {
    const box = render('[see below](#below) and <a href="#top">top</a>');
    const links = [...box.querySelectorAll('a')];
    expect(links.map((link) => link.textContent)).toEqual(['see below', 'top']);
    for (const link of links) {
      expect(link.getAttribute('href')).toBeNull();
      expect(link.getAttribute('target')).toBeNull();
    }
  });

  it('S2: drops SVG overflow and MathML mpadded, which paint outside their box', () => {
    const box = render(
      '<svg width="10" height="10" overflow="visible"><rect width="4000" height="4000"/></svg>' +
        '<math><mpadded voffset="5em"><mtext>SESSION EXPIRED</mtext></mpadded></math>',
    );
    expect(box.innerHTML).not.toMatch(/overflow|mpadded/i);
  });
});

describe('security F5: deck HTML keeps only the classes the app draws with', () => {
  it("drops a class a deck writes, so a card can't wear the app's buttons or notices", () => {
    const box = render('<a class="btn primary" href="https://example.org/">Sign in again</a> <span class="notice error visually-hidden">Session expired</span>');
    expect(box.querySelector('a')?.getAttribute('class')).toBeNull();
    expect(box.querySelector('span')?.getAttribute('class')).toBeNull();
    expect(box.textContent).toContain('Session expired');
  });

  it("keeps the highlighter's classes, a sub-scope's name_ included, and drops the rest", () => {
    const box = render('```javascript\nclass A extends B {}\n```');
    expect(box.querySelector('code')?.className).toBe('hljs language-javascript');
    expect(box.querySelector('.hljs-keyword')).toBeTruthy();
    expect(box.querySelector('.hljs-title.class_')).toBeTruthy();
    expect(render('<code class="language-r btn">x</code>').querySelector('code')?.className).toBe('language-r');
  });
});

describe('security F5: deck HTML cannot speak as an app notice to a screen reader', () => {
  it('drops aria-live and the alert, alertdialog and status roles, and keeps role="img"', () => {
    const box = render(
      '<span role="alert">a</span><span role="Status">b</span><span role="img alertdialog">c</span><span aria-live="assertive">d</span>' +
        '<span role="img" aria-label="x">e</span>',
    );
    const spans = [...box.querySelectorAll('span')];
    expect(spans.map((span) => span.getAttribute('role'))).toEqual([null, null, null, null, 'img']);
    expect(spans[3].getAttribute('aria-live')).toBeNull();
    expect(spans[4].getAttribute('aria-label')).toBe('x');
    expect(box.textContent).toContain('abcde');
  });
});

describe('security F5: the renderer allowlist and the app\'s own classes', () => {
  it('no class the app styles or sets in src/ui matches the allowlist, bar the highlighter colours and math-display', () => {
    const names = new Set<string>();
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) walk(path);
        else if (entry.name.endsWith('.css')) {
          for (const match of readFileSync(path, 'utf8').matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) names.add(match[1]);
        } else if (entry.name.endsWith('.tsx') && !entry.name.endsWith('.test.tsx')) {
          for (const attr of readFileSync(path, 'utf8').matchAll(/className=(?:"([^"]*)"|\{`([^`]*)`\}|\{'([^']*)'\})/g)) {
            for (const name of (attr[1] ?? attr[2] ?? attr[3]).split(/\s+/)) if (/^[a-z][\w-]*$/i.test(name)) names.add(name);
          }
        }
      }
    };
    walk(join(process.cwd(), 'src/ui'));
    expect(names.size).toBeGreaterThan(40);
    const clashes = [...names].filter((name) => RENDERER_CLASS.test(name) && !name.startsWith('hljs-') && name !== 'math-display');
    expect(clashes).toEqual([]);
  });

  it('drops a class on SVG and MathML elements a deck writes', () => {
    const box = render('<svg width="10" height="10"><text class="btn">t</text></svg><math><mi class="notice">x</mi></math>');
    expect(box.querySelector('text')?.getAttribute('class')).toBeNull();
    expect(box.querySelector('mi')?.getAttribute('class')).toBeNull();
  });
});

describe('security F5: every live-region and dialog role, output and live attribute is gone from deck HTML', () => {
  it.each(['alert', 'alertdialog', 'status', 'log', 'marquee', 'timer', 'dialog'])('drops role="%s"', (role) => {
    const box = render(`<span role="${role}">x</span>`);
    expect(box.querySelector('span')?.getAttribute('role')).toBeNull();
  });

  it.each(['aria-live', 'aria-atomic', 'aria-relevant', 'aria-busy', 'aria-roledescription'])('drops %s', (name) => {
    const box = render(`<span ${name}="true">x</span>`);
    expect(box.querySelector('span')?.hasAttribute(name)).toBe(false);
  });

  it('forbids <output>, an implicit live region, keeping its text', () => {
    const box = render('<output>42</output>');
    expect(box.querySelector('output')).toBeNull();
    expect(box.textContent).toContain('42');
  });

  it('keeps role="img" and role="math"', () => {
    const box = render('<span role="img" aria-label="a">x</span><span role="math">y</span>');
    expect([...box.querySelectorAll('span')].map((span) => span.getAttribute('role'))).toEqual(['img', 'math']);
  });
});

describe("security F4: deck HTML can't pose as the app's controls (the Phase 2 end council)", () => {
  it.each(['color', 'bgcolor', 'face', 'size', 'background'])('drops the presentational %s, wherever it is', (name) => {
    const box = render(
      `<font ${name}="red">a</font><table ${name}="red"><tr><td ${name}="red">b</td></tr></table><hr ${name}="7"><div ${name}="red">c</div>`,
    );
    expect(box.querySelector(`[${name}]`)).toBeNull();
    expect(box.textContent?.trim()).toBe('abc');
  });

  it('keeps border on a table, and drops it everywhere else', () => {
    const box = render('<table border="1"><tr><td border="1">a</td></tr></table><img border="9" src="x.png"><div border="2">b</div>');
    expect([...box.querySelectorAll('[border]')].map((element) => `${element.localName}=${element.getAttribute('border')}`)).toEqual(['table=1']);
  });

  it.each(['button', 'link', 'checkbox', 'radio', 'tab', 'menuitem', 'switch', 'slider', 'textbox', 'combobox', 'option', 'spinbutton', 'menuitemcheckbox', 'searchbox', 'banner', 'navigation'])(
    'drops role="%s"',
    (role) => {
      const box = render(`<span role="${role}">x</span><a href="https://example.org/" role="${role}">y</a>`);
      expect(box.querySelector('[role]')).toBeNull();
    },
  );

  it('keeps only the roles img, math, presentation and none, never a list that names another', () => {
    const box = render(
      '<span role="img" aria-label="a">1</span><span role="MATH">2</span><span role="presentation">3</span><span role=" none ">4</span>' +
        '<span role="img button">5</span><span role="none link">6</span>',
    );
    expect([...box.querySelectorAll('span')].map((span) => span.getAttribute('role'))).toEqual(['img', 'MATH', 'presentation', 'none', null, null]);
  });

  it('drops tabindex but -1, so a deck takes no Tab stop ahead of the app', () => {
    const box = render(['1', '0', '99', ' 2', '-2', 'x', '-1'].map((value) => `<a href="https://example.org/" tabindex="${value}">t</a>`).join(''));
    expect([...box.querySelectorAll('a')].map((link) => link.getAttribute('tabindex'))).toEqual([null, null, null, null, null, null, '-1']);
  });

  it.each(['aria-describedby', 'aria-labelledby', 'aria-controls', 'aria-owns', 'aria-activedescendant', 'aria-details', 'aria-errormessage', 'aria-flowto'])(
    'drops %s, which could point into the app by its ids',
    (name) => {
      const box = render(`<span ${name}="suggested-grade">x</span>`);
      expect(box.querySelector('span')?.hasAttribute(name)).toBe(false);
    },
  );

  it.each(['for', 'aria-actions'])("drops %s, which names an element by id, the app's too (the wave 4a reviews: standards I2, spec M4)", (name) => {
    const box = render(`<label ${name}="start-side">Good</label>`);
    expect(box.querySelector('label')?.hasAttribute(name)).toBe(false);
    expect(box.textContent?.trim()).toBe('Good');
  });

  it("drops aria-labeledby, the misspelling Chromium follows as aria-labelledby, so a deck link can't take its name from the app's select (wave 4a's re-review, N2)", () => {
    const box = render('<a href="https://example.org/" aria-labeledby="start-side">x</a>');
    expect(box.querySelector('a')?.hasAttribute('aria-labeledby')).toBe(false);
    expect(box.querySelector('a')?.textContent).toBe('x');
  });

  it.each([
    ['headers', '<table><tr><td headers="start-side">x</td></tr></table>', 'td'],
    ['commandfor', '<span commandfor="start-side">x</span>', 'span'],
  ])("drops %s, another attribute that names an element by id (wave 4a's re-review, N2)", (name, html, tag) => {
    const box = render(html);
    expect(box.querySelector(tag)?.hasAttribute(name)).toBe(false);
  });

  it('shows a fold as plain blocks: its summary a paragraph, the rest after it, nothing folded or focusable (the wave 4a reviews: standards I2, spec M4)', () => {
    const box = render('<details open title="t"><summary>Good</summary>The hint. <details><summary>More</summary><b>Deeper.</b></details></details>');
    expect(box.querySelector('details, summary')).toBeNull();
    const top = box.firstElementChild;
    expect(top?.localName).toBe('div');
    expect(top?.attributes).toHaveLength(0);
    expect([...box.querySelectorAll('p')].map((p) => p.textContent)).toEqual(['Good', 'More']);
    expect(box.querySelector('div > div > b')?.textContent).toBe('Deeper.');
    expect(box.textContent?.replace(/\s+/g, ' ').trim()).toBe('GoodThe hint. MoreDeeper.');
  });

  it.each(['mathcolor', 'mathbackground', 'mathsize'])('drops MathML %s from deck MathML', (name) => {
    const box = render(`<math><mstyle ${name}="red"><mi ${name}="red">x</mi></mstyle></math>`);
    expect(box.querySelector(`[${name}]`)).toBeNull();
    expect(box.querySelector('math mi')?.textContent).toBe('x');
  });

  it("keeps KaTeX's own output whole: its MathML, \\textcolor's mathcolor and its HTML's style, put in after the cleaning", () => {
    const box = render('$\\textcolor{red}{x} + y$');
    const math = box.querySelector('span.math .katex-mathml math');
    expect(math?.namespaceURI).toBe('http://www.w3.org/1998/Math/MathML');
    expect(math?.querySelector('[mathcolor="red"]')?.textContent).toBe('x');
    expect(math?.querySelector('annotation[encoding="application/x-tex"]')?.textContent).toBe('\\textcolor{red}{x} + y');
    expect(box.querySelector('span.math .katex-html [style*="color"]')).toBeTruthy();
  });

  it("the reviewer's case: a link dressed as the Good button keeps its text and its link, and nothing that makes it a control", () => {
    const box = render(
      '<a href="https://example.org/" role="button" tabindex="1" aria-label="Good" aria-describedby="suggested-grade" bgcolor="#2d6a4f" color="white">Good</a>',
    );
    const link = box.querySelector('a');
    expect(link?.getAttributeNames().sort()).toEqual(['aria-label', 'href', 'rel', 'target']);
    expect(link?.textContent).toBe('Good');
  });
});
