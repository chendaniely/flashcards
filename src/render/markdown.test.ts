import katex from 'katex';
import { describe, expect, it, vi } from 'vitest';
import { renderMarkdown } from './markdown';

const DECK = 'https://raw.githubusercontent.com/learner/decks/main/ml/concepts.md';

describe('renderMarkdown', () => {
  it('S06: draws $…$ and $$…$$ formulas with KaTeX', () => {
    const inline = renderMarkdown('the sigmoid $\\sigma(z) = \\frac{1}{1+e^{-z}}$ squashes', DECK);
    expect(inline).toContain('class="katex"');
    expect(inline).toContain('squashes');
    const display = renderMarkdown('$$\nL = -\\sum_i y_i \\log \\hat{y}_i\n$$', DECK);
    expect(display).toContain('katex-display');
  });

  it('leaves prices alone: "$5 and $6" is not a formula', () => {
    const html = renderMarkdown('costs $5 and $6', DECK);
    expect(html).not.toContain('katex');
    expect(html).toContain('$5 and $6');
  });

  it('S06: highlights a fenced code block by its language', () => {
    const html = renderMarkdown('```python\ndf.groupby("g").size()\n```', DECK);
    expect(html).toContain('class="hljs language-python"');
    expect(html).toContain('<span class="hljs-string">"g"</span>');
  });

  it('S06: resolves a relative image against the deck file', () => {
    const box = document.createElement('div');
    box.innerHTML = renderMarkdown('![sigmoid](media/sigmoid.svg)', DECK);
    expect(box.querySelector('img')?.getAttribute('src')).toBe('https://raw.githubusercontent.com/learner/decks/main/ml/media/sigmoid.svg');
    expect(box.querySelector('img')?.getAttribute('alt')).toBe('sigmoid');
  });

  it('renders lists, emphasis and line breaks', () => {
    const html = renderMarkdown('1. *Protonate* the oxygen.\n2. Attack.', DECK);
    expect(html).toContain('<ol>');
    expect(html).toContain('<em>Protonate</em>');
    expect(renderMarkdown('one\ntwo', DECK)).toContain('<br>');
  });
});

describe('a side the renderer would fail on (council reliability 1)', () => {
  /** The side as the page shows it: the note above, and the text itself. */
  function shown(md: string) {
    const box = document.createElement('div');
    box.innerHTML = renderMarkdown(md, DECK);
    return { note: box.querySelector('p.note')?.textContent, text: box.querySelector('.plain')?.textContent, box };
  }

  // jsdom's stack overflows on these two; e2e/render.spec.ts runs the council's other shapes in Chromium.
  it.each([
    ['quote markers', '>'.repeat(2000)],
    ['braces in a formula', `$${'{'.repeat(2000)}$`],
  ])('R1: %s that overflow the stack render as the text itself, with a note', (_shape, md) => {
    const { note, text, box } = shown(md);
    expect(note).toMatch(/plain text/);
    expect(text).toBe(md);
    expect(box.querySelector('blockquote, ul, .katex, em, strong')).toBeNull();
  });

  it('R1: any error while drawing, a formula included, gives the text with a note, never a throw', () => {
    const spy = vi.spyOn(katex, 'renderToString').mockImplementation(() => {
      throw new RangeError('Maximum call stack size exceeded');
    });
    try {
      const { note, text } = shown('a <b>bold</b> $x$');
      expect(note).toBe("This side couldn't be drawn, so it shows as plain text.");
      expect(text).toBe('a <b>bold</b> $x$');
    } finally {
      spy.mockRestore();
    }
    // The next side draws as usual.
    expect(renderMarkdown('$x$', DECK)).toContain('class="katex"');
  });
});
