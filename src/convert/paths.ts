import type { DeckFormat } from '../format';

/** A deck name as a file name's stem: lower case, each run of characters other than letters and
 * digits (in any script) as "-". "HSK 1 · first words" → "hsk-1-first-words"; "汉语 1" → "汉语-1";
 * "" when nothing is left. The Library's paste names a deck with it too. */
export function fileBase(name: string): string {
  return name
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
}

/** The file a deck would be saved as: "hsk-1.txt", or "hsk-1.md" for blocks; "deck.txt" when its name has no letter or digit. */
export function suggestedPath(deckName: string, format: DeckFormat = 'table'): string {
  return `${fileBase(deckName) || 'deck'}.${format === 'blocks' ? 'md' : 'txt'}`;
}

/** The paths with each repeat numbered, as a pasted deck's are: "verbs.txt", "verbs-2.txt", … (the Phase 3
 * start council's reliability 4). */
export function distinctPaths(paths: string[]): string[] {
  const taken = new Set<string>();
  return paths.map((path) => {
    const dot = path.lastIndexOf('.');
    const [stem, ext] = dot > 0 ? [path.slice(0, dot), path.slice(dot)] : [path, ''];
    let candidate = path;
    for (let n = 2; taken.has(candidate); n += 1) candidate = `${stem}-${n}${ext}`;
    taken.add(candidate);
    return candidate;
  });
}
