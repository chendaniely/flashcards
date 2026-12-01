import katex from 'katex';
import { Tokenizer } from 'marked';
import { describe, expect, it, vi } from 'vitest';
import { blockMathAt, nextBlockMath, renderMarkdown } from './markdown';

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

/**
 * How many characters `run` reads through String.prototype.indexOf and RegExp.prototype.exec, the
 * two ways the formula tokenizers search: indexOf from where it starts to what it finds (or the end),
 * exec from where it starts to the end of its match (or the end, when nothing matches). A count of
 * the work, which a loaded machine doesn't change, where a time would.
 */
function charsRead(run: () => void): number {
  const { indexOf } = String.prototype;
  const { exec } = RegExp.prototype;
  let read = 0;
  String.prototype.indexOf = function (this: string, search: string, from?: number) {
    const start = Math.max(0, from ?? 0);
    const at = indexOf.call(this, search, start);
    read += (at < 0 ? this.length : at + search.length) - start;
    return at;
  };
  RegExp.prototype.exec = function (this: RegExp, input: string) {
    const start = this.global || this.sticky ? this.lastIndex : 0;
    const match = exec.call(this, input);
    read += (match ? match.index + match[0].length : String(input).length) - start;
    return match;
  };
  try {
    run();
  } finally {
    String.prototype.indexOf = indexOf;
    RegExp.prototype.exec = exec;
  }
  return read;
}

describe("a side's budget (council reliability 2, security F1)", () => {
  function shown(md: string) {
    const box = document.createElement('div');
    box.innerHTML = renderMarkdown(md, DECK);
    return { note: box.querySelector('p.note')?.textContent ?? null, text: box.querySelector('.plain')?.textContent ?? null, box };
  }

  describe('a side with more than 500 formulas', () => {
    const MANY = 'This side has more than 500 formulas, so those after the 500th show as their TeX.';

    it('draws the first 500 with KaTeX, and shows the rest as their TeX, with the reason', () => {
      const draw = vi.spyOn(katex, 'renderToString');
      const md = Array.from({ length: 600 }, (_, i) => `$x_{${i}}$`).join(' ');
      const { note, box } = shown(md);
      expect(draw).toHaveBeenCalledTimes(500);
      expect(note).toBe(MANY);
      expect(box.querySelectorAll('span.math')).toHaveLength(500);
      expect(box.textContent).toContain('x_{500} x_{501}');
      expect(box.textContent).toMatch(/x_\{599\}\s*$/);
    });

    it('a side of short $$ formulas up to the 20,000-character cap stops at 500 KaTeX calls', () => {
      const draw = vi.spyOn(katex, 'renderToString');
      const md = '$$a$$\n'.repeat(3_300);
      expect(md.length).toBeLessThanOrEqual(20_000);
      expect(shown(md).note).toBe(MANY);
      expect(draw).toHaveBeenCalledTimes(500);
    });

    it('500 formulas are all drawn, with no note', () => {
      const draw = vi.spyOn(katex, 'renderToString');
      const { note, box } = shown('$a$ '.repeat(500));
      expect(draw).toHaveBeenCalledTimes(500);
      expect(note).toBeNull();
      expect(box.querySelectorAll('span.math')).toHaveLength(500);
    });
  });
  const LONG = 'This side is over 20,000 characters, so it shows as plain text.';
  const DEEP = 'This side nests more than 50 levels deep, so it shows as plain text.';

  it('R2: a side over 20,000 characters shows as plain text with the reason; one of 20,000 is drawn', () => {
    const long = `*a* ${'x'.repeat(20_000)}`;
    expect(shown(long)).toMatchObject({ note: LONG, text: long });
    const atLimit = `*a* ${'x'.repeat(20_000 - 4)}`;
    expect(shown(atLimit).box.querySelector('em')?.textContent).toBe('a');
  });

  it.each([
    ['quote markers', '>'.repeat(51), '>'.repeat(50) + ' a'],
    ['list markers on one line', '- '.repeat(1100), '- '.repeat(50) + 'a'],
    ['list levels by indent', Array.from({ length: 52 }, (_, i) => `${'  '.repeat(i)}- a`).join('\n'), Array.from({ length: 25 }, (_, i) => `${'  '.repeat(i)}- a`).join('\n')],
    ['braces in a formula', `$${'{'.repeat(51)}x${'}'.repeat(51)}$`, `$${'{'.repeat(50)}x${'}'.repeat(50)}$`],
  ])('R2: %s nested more than 50 deep show as plain text with the reason; 50 are drawn', (_shape, deep, drawn) => {
    expect(shown(deep)).toMatchObject({ note: DEEP, text: deep });
    expect(shown(drawn).note).toBeNull();
  });

  it('R2: escaped braces are characters, not nesting', () => {
    const escaped = `$x = \\${'{'.repeat(1)}${'\\{'.repeat(60)}$`;
    expect(shown(escaped).note).not.toBe(DEEP);
  });

  // Before the budget, 64 KB of these took 7.5 s: marked read the side again after a cut at every
  // line, and drew a formula for each pair of lines. Now it isn't parsed at all.
  it('F1: 64 KB of $$a lines is shown as text, with no Markdown read and no formula drawn', () => {
    const lheading = vi.spyOn(Tokenizer.prototype, 'lheading');
    const draw = vi.spyOn(katex, 'renderToString');
    const { note } = shown('$$a\n'.repeat(16_384));
    expect(note).toBe(LONG);
    expect(lheading).not.toHaveBeenCalled();
    expect(draw).not.toHaveBeenCalled();
  });

  // Past the budget, but marked calls the tokenizer from each $$ line: 128 KB took 3.8 s with the old
  // regex, which read the rest of the side from each. Each call now reads its line and the next.
  it('F1: the display-formula tokenizer reads each $$ line once, not the rest of the side from each', () => {
    const side = '$$a\n'.repeat(32_768);
    const found: unknown[] = [];
    const read = charsRead(() => {
      for (let at = 0; at < side.length; at += 4) found.push(blockMathAt(side.slice(at)));
    });
    expect(found.every((formula) => formula === undefined)).toBe(true);
    expect(read).toBeLessThan(3 * side.length);
  });

  // marked starts its own tokenizers again after each cut, and some of them read to the end of the side.
  it('F1: a paragraph is cut only where a display formula opens, and the search stops at its end', () => {
    expect(nextBlockMath('a\n$$b$$\n')).toBe(2);
    expect(nextBlockMath('a\n$$\nb\n$$\n')).toBe(2);
    expect(nextBlockMath('a\n$$b\n$$c\n')).toBeUndefined();
    expect(nextBlockMath('a\n\n$$b$$\n')).toBeUndefined();
    expect(nextBlockMath('a\n   \n$$b$$\n')).toBeUndefined();
    expect(nextBlockMath(`a\n$$${'x'.repeat(2_000)}$$\n`)).toBeUndefined();
    // From each line: the next $$ line, then that line and the one after it; never the rest of the side.
    const side = '$$a\n'.repeat(32_768);
    const found: unknown[] = [];
    const read = charsRead(() => {
      for (let at = 1; at < side.length; at += 4) found.push(nextBlockMath(side.slice(at)));
    });
    expect(found.every((cut) => cut === undefined)).toBe(true);
    expect(read).toBeLessThan(5 * side.length);
  });

  it('F1: a display formula on the line after text still starts its own block', () => {
    const { box } = shown('The loss:\n$$\nL = x\n$$\nafter');
    expect(box.querySelector('p')?.textContent).toBe('The loss:');
    expect(box.querySelector('div.math-display .katex-display')).toBeTruthy();
  });

  // Under the cap, through renderMarkdown and the extension as wired (start: nextBlockMath). A $$
  // line that opens no formula must not cut the paragraph: after each cut marked runs its block
  // readers again, and its setext-heading reader (lheading) reads to the end of the side. With a cut
  // at every line, as before, this side took 243 ms against 42 ms in jsdom, and lheading ran once a
  // line. \$ is a dollar sign, so no formula is drawn and the time is the tokenizers'.
  it('F1: 19 KB of $$ lines that open no formula are one paragraph: marked reads it once, not once a line', () => {
    const lheading = vi.spyOn(Tokenizer.prototype, 'lheading');
    const side = '$$\\$\n'.repeat(3_800);
    const { box, note } = shown(side);
    expect(note).toBeNull();
    expect(box.querySelectorAll('p')).toHaveLength(1);
    expect(box.querySelector('.katex')).toBeNull();
    expect(lheading.mock.calls.length).toBeLessThan(5);
  });

  it('F1: display formulas still read: on one line, over several, and with spaces after the closing $$', () => {
    expect(blockMathAt('$$x^2$$\nnext')).toEqual({ raw: '$$x^2$$\n', text: 'x^2' });
    expect(blockMathAt('$$\na +\nb\n$$  \nnext')).toEqual({ raw: '$$\na +\nb\n$$  \n', text: 'a +\nb' });
    expect(blockMathAt('$$a$$ and $$b\nc$$')).toEqual({ raw: '$$a$$ and $$b\nc$$', text: 'a$$ and $$b\nc' });
    expect(blockMathAt('$$$$\n')).toBeUndefined();
    expect(blockMathAt('$$a\n$$b\n$$')).toBeUndefined();
    expect(blockMathAt('not math')).toBeUndefined();
    const box = shown('$$\nx\n$$').box;
    expect(box.querySelector('.math-display .katex-display')).toBeTruthy();
  });
});
