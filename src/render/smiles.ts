// smiles: values, drawn as SVG by smiles-drawer, then cleaned before they reach the page.
// smiles-drawer loads the first time a structure is drawn, so the first page loads faster.
import type SmilesDrawerType from 'smiles-drawer';
import { cleanSvg } from './markdown';

// smiles-drawer lays out on the main thread, and nothing can interrupt it: time grows with roughly the
// cube of the ring count (50 rings took 1 s, 100 rings 9.6 s, 150 rings 44 s in Chromium). Refuse a
// value past these limits before drawing, so a hostile or huge value shows as text instead of freezing the tab.
const MAX_SMILES_LENGTH = 400;
/**
 * Ring-closure digits in one molecule (about 10 rings). A reaction's molecules (split at > and .)
 * are parsed and laid out one by one, so a reaction has the limit per molecule, and
 * MAX_RING_DIGITS_IN_ALL for the whole: in Chromium a 12-ring Wittig drew in 4 ms, and 40 rings in
 * four molecules in 30 ms, against 63 ms for 20 rings in one (phase 1 end council).
 */
const MAX_RING_DIGITS = 20;
const MAX_RING_DIGITS_IN_ALL = 60;

/** Ring-closure digits: digits and %nn outside [bracket atoms], where digits are isotopes, H counts, charges. */
function ringDigits(smiles: string): number {
  return smiles.replace(/\[[^\]]*\]/g, '').match(/%\d{2}|\d/g)?.length ?? 0;
}

let drawer: InstanceType<typeof SmilesDrawerType.SmiDrawer> | null = null;

/**
 * Draws a SMILES string (a molecule, or with >> a reaction) as cleaned SVG markup. Only the first
 * word is drawn: smiles-drawer parses text after a space as JSON settings, outside its own error
 * handling. Refuses (so the caller shows the text) a value over the length or ring limits: in a
 * reaction, the ring limit is per molecule, with a bound for the whole.
 */
export async function drawSmiles(code: string, theme: 'light' | 'dark'): Promise<string> {
  const smiles = code.trim().split(/\s+/)[0] ?? '';
  if (!smiles) throw new Error('There is no SMILES to draw.');
  if (smiles.length > MAX_SMILES_LENGTH) {
    throw new Error(`This SMILES is too long to draw (over ${MAX_SMILES_LENGTH} characters).`);
  }
  // A reaction is drawn molecule by molecule; anything else, dots and all, is one drawing. Each part
  // is counted on its own, so a [bracket] can't hide digits across a > or a dot.
  const molecules = smiles.includes('>') ? smiles.split(/[>.]/) : [smiles];
  const counts = molecules.map(ringDigits);
  if (counts.some((count) => count > MAX_RING_DIGITS)) {
    const which = molecules.length > 1 ? 'a molecule with ' : '';
    throw new Error(`This SMILES has ${which}too many rings to draw (over ${MAX_RING_DIGITS} ring-closure digits, about ${MAX_RING_DIGITS / 2} rings).`);
  }
  if (counts.reduce((sum, count) => sum + count, 0) > MAX_RING_DIGITS_IN_ALL) {
    throw new Error(`This reaction has too many rings to draw (over ${MAX_RING_DIGITS_IN_ALL} ring-closure digits in all).`);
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
