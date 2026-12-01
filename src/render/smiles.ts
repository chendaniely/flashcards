// smiles: values, drawn as SVG by smiles-drawer, then cleaned before they reach the page.
// smiles-drawer loads the first time a structure is drawn, so the first page loads faster.
import type SmilesDrawerType from 'smiles-drawer';
import { cleanSvg } from './markdown';

// smiles-drawer lays out on the main thread, and nothing can interrupt it: time grows with roughly the
// cube of the ring count (50 rings took 1 s, 100 rings 9.6 s, 150 rings 44 s in Chromium). Refuse a
// value past these limits before drawing, so a hostile or huge value shows as text instead of freezing the tab.
const MAX_SMILES_LENGTH = 400;
const MAX_RING_DIGITS = 20;

let drawer: InstanceType<typeof SmilesDrawerType.SmiDrawer> | null = null;

/**
 * Draws a SMILES string (a molecule, or with >> a reaction) as cleaned SVG markup. Only the first
 * word is drawn: smiles-drawer parses text after a space as JSON settings, outside its own error
 * handling. Refuses (so the caller shows the text) a value over the length or ring limits.
 */
export async function drawSmiles(code: string, theme: 'light' | 'dark'): Promise<string> {
  const smiles = code.trim().split(/\s+/)[0] ?? '';
  if (!smiles) throw new Error('There is no SMILES to draw.');
  if (smiles.length > MAX_SMILES_LENGTH) {
    throw new Error(`This SMILES is too long to draw (over ${MAX_SMILES_LENGTH} characters).`);
  }
  // Ring-closure digits: digits and %nn outside [bracket atoms], where digits are isotopes, H counts, charges.
  const ringDigits = smiles.replace(/\[[^\]]*\]/g, '').match(/%\d{2}|\d/g)?.length ?? 0;
  if (ringDigits > MAX_RING_DIGITS) {
    throw new Error(`This SMILES has too many rings to draw (over ${MAX_RING_DIGITS} ring closures).`);
  }
  const { default: SmilesDrawer } = await import('smiles-drawer');
  const smilesDrawer = (drawer ??= new SmilesDrawer.SmiDrawer({}, {}));
  return new Promise((resolve, reject) => {
    try {
      smilesDrawer.draw(
        smiles,
        'svg',
        theme,
        (svg: SVGElement) => {
          // Scale with the card: the drawn width becomes a maximum, not a fixed size.
          const width = Math.round(Number.parseFloat(svg.getAttribute('width') ?? '')) || 400;
          svg.removeAttribute('width');
          svg.removeAttribute('height');
          svg.setAttribute('style', `max-width:${width}px`);
          resolve(cleanSvg(svg));
        },
        (error: unknown) => reject(error instanceof Error ? error : new Error(String(error))),
      );
    } catch (error) {
      reject(error instanceof Error ? error : new Error(String(error)));
    }
  });
}
