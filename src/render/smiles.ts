// smiles: values, drawn as SVG by smiles-drawer, then cleaned before they reach the page.
// smiles-drawer loads the first time a structure is drawn, so the first page loads faster.
import type SmilesDrawerType from 'smiles-drawer';
import { cleanSvg } from './markdown';

let drawer: InstanceType<typeof SmilesDrawerType.SmiDrawer> | null = null;

/**
 * Draws a SMILES string (a molecule, or with >> a reaction) as cleaned SVG markup. Only the first
 * word is drawn: smiles-drawer would read settings, as JSON, from text after a space.
 */
export async function drawSmiles(code: string, theme: 'light' | 'dark'): Promise<string> {
  const smiles = code.trim().split(/\s+/)[0] ?? '';
  if (!smiles) throw new Error('There is no SMILES to draw.');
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
