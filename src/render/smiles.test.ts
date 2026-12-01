import { beforeEach, describe, expect, it, vi } from 'vitest';
import { drawSmiles } from './smiles';

beforeEach(() => {
  // jsdom has no canvas; smiles-drawer only uses it to measure text, and copes without it.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});

function parse(markup: string): SVGElement {
  const box = document.createElement('div');
  box.innerHTML = markup;
  const svg = box.querySelector('svg');
  if (!svg) throw new Error('no svg drawn');
  return svg;
}

describe('drawSmiles', () => {
  it('S06: draws a reaction as one scalable SVG', async () => {
    const svg = parse(await drawSmiles('CC(=O)O.OCC>>CC(=O)OCC.O', 'light'));
    expect(svg.getAttribute('width')).toBeNull();
    expect(svg.getAttribute('style')).toMatch(/^max-width:\d+px$/);
    expect(svg.querySelectorAll('svg').length).toBeGreaterThan(1);
    // The Content Security Policy allows no <style> element from deck text: the fonts are in the app's CSS.
    expect(svg.querySelector('style')).toBeNull();
  });

  it('draws only the first word, so text after a space is never read as settings', async () => {
    const markup = await drawSmiles('CCO>>CC=O __{"textAboveArrow":"INJECTED <img src=x onerror=alert(1)>"}__', 'dark');
    expect(markup).not.toContain('INJECTED');
    expect(markup).not.toContain('onerror');
  });

  it('refuses text that is not SMILES', async () => {
    await expect(drawSmiles('<img src=x onerror=alert(1)>', 'light')).rejects.toThrow();
    await expect(drawSmiles('   ', 'light')).rejects.toThrow('There is no SMILES to draw.');
  });
});
