import { describe, expect, it } from 'vitest';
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
