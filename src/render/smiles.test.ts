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

  it("keeps the drawing's own label classes (the deck-class filter must not touch them)", async () => {
    const svg = parse(await drawSmiles('CC(=O)O', 'light'));
    expect(svg.querySelector('.element')).toBeTruthy();
  });

  it('draws only the first word, so text after a space is never read as settings', async () => {
    const markup = await drawSmiles('CCO>>CC=O __{"textAboveArrow":"INJECTED <img src=x onerror=alert(1)>"}__', 'dark');
    expect(markup).not.toContain('INJECTED');
    expect(markup).not.toContain('onerror');
    // Without the first-word split, smiles-drawer would JSON.parse this and reject.
    await expect(drawSmiles('CCO __{not json}__', 'light')).resolves.toContain('<svg');
  });

  it('refuses text that is not SMILES', async () => {
    await expect(drawSmiles('<img src=x onerror=alert(1)>', 'light')).rejects.toThrow(/./);
    await expect(drawSmiles('   ', 'light')).rejects.toThrow('There is no SMILES to draw.');
  });

  it('refuses a value over 400 characters, before drawing', async () => {
    await expect(drawSmiles('C1CCCCC1'.repeat(200), 'light')).rejects.toThrow('too long');
    await expect(drawSmiles('C'.repeat(401), 'light')).rejects.toThrow('too long');
  }, 2000);

  it('refuses a molecule with more than 20 ring-closure digits, before drawing', async () => {
    await expect(drawSmiles('C1CCCCC1'.repeat(11), 'light')).rejects.toThrow('This SMILES has too many rings to draw (over 20 ring-closure digits, about 10 rings).');
    await expect(drawSmiles('C1CCCCC1'.repeat(10), 'light')).resolves.toContain('<svg');
    // Digits inside [brackets] are isotopes and charges, not rings.
    await expect(drawSmiles('[13CH3]'.repeat(10), 'light')).resolves.toContain('<svg');
  }, 20000);

  // The phase 1 end council's Wittig, with Ph3P on both sides: 20 ring-closure digits as written, 24
  // with naphthaldehyde. A reaction's molecules are laid out one by one (12 rings drew in 4 ms in
  // Chromium), so the limit is per molecule, with a bound for the whole.
  const ph = 'c1ccccc1';
  const ylide = `C(=P(${ph})(${ph})${ph})${ph}`;
  const oxide = `O=P(${ph})(${ph})${ph}`;

  it('T12: a Wittig with Ph3P on both sides draws, with benzaldehyde or naphthaldehyde', async () => {
    await expect(drawSmiles(`${ylide}.O=C${ph}>>${ph}/C=C/${ph}.${oxide}`, 'light')).resolves.toContain('<svg');
    await expect(drawSmiles(`${ylide}.O=Cc1ccc2ccccc2c1>>c1ccc2ccccc2c1/C=C/${ph}.${oxide}`, 'light')).resolves.toContain('<svg');
  }, 20000);

  it("T12: a reaction's limit is 20 ring-closure digits in each molecule and 60 in all", async () => {
    const rings = (count: number) => 'C1CCCCC1'.repeat(count);
    await expect(drawSmiles(`${rings(10)}.${rings(10)}>>${rings(10)}`, 'light')).resolves.toContain('<svg');
    await expect(drawSmiles(`${rings(11)}>>C`, 'light')).rejects.toThrow('This SMILES has a molecule with too many rings to draw (over 20 ring-closure digits, about 10 rings).');
    await expect(drawSmiles(`${rings(10)}.${rings(10)}>>${rings(10)}.C1CC1`, 'light')).rejects.toThrow('This reaction has too many rings to draw (over 60 ring-closure digits in all).');
    // Without a >, dots join one drawing: the 20 digits are for all of it.
    await expect(drawSmiles(`${rings(6)}.${rings(6)}`, 'light')).rejects.toThrow('over 20 ring-closure digits');
  }, 20000);
});
