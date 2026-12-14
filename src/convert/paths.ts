import type { DeckFormat } from '../format';

/** A deck name as a file name's stem: lower case, each run of characters other than letters, their
 * combining marks and digits (in any script) as "-". "HSK 1 · first words" → "hsk-1-first-words"; "汉语 1" → "汉语-1";
 * "" when nothing is left. The Library's paste names a deck with it too. */
export function fileBase(name: string): string {
  return name
    .normalize('NFC')
    .toLowerCase()
    .replace(/(?:[^\p{L}\p{M}\p{N}]|(?<![\p{L}\p{N}]\p{M}*)\p{M})+/gu, '-')
    .replace(/^-+|-+$/g, '');
}

/** The file a deck would be saved as: "hsk-1.txt", or "hsk-1.md" for blocks; "deck.txt" when its name has no letter or digit. */
export function suggestedPath(deckName: string, format: DeckFormat = 'table'): string {
  return `${fileBase(deckName) || 'deck'}.${format === 'blocks' ? 'md' : 'txt'}`;
}

/** The paths with each repeat numbered, as a pasted deck's are: "verbs.txt", "verbs-2.txt", … (the Phase 3
 * start council's reliability 4). */
export function distinctPaths(paths: string[], options: { extension?: string; ignoreCase?: boolean } = {}): string[] {
  // `extension` is the one the numbering goes before, for names such as "ch3.anki.txt" whose extension
  // isn't the last dot's; `ignoreCase` counts names differing only in case (or normalisation) as one,
  // as macOS and Windows do (the Task 8 standards review, I1).
  const key = (path: string) => (options.ignoreCase ? path.normalize('NFC').toLowerCase() : path);
  const suffix = options.extension === undefined ? undefined : `.${options.extension}`;
  // Every path as given is reserved first, so a repeat never takes another deck's own path; a counter
  // per path then makes the numbering linear overall (the Task 5a standards review, I3).
  const reserved = new Set(paths.map(key));
  const taken = new Set<string>();
  const next = new Map<string, number>();
  return paths.map((path) => {
    let candidate = path;
    if (taken.has(key(path))) {
      const dot = path.lastIndexOf('.');
      const [stem, ext] =
        suffix !== undefined && path.endsWith(suffix) ? [path.slice(0, -suffix.length), suffix] : dot > 0 ? [path.slice(0, dot), path.slice(dot)] : [path, ''];
      let n = next.get(key(path)) ?? 2;
      for (; ; n += 1) {
        candidate = `${stem}-${n}${ext}`;
        if (!reserved.has(key(candidate)) && !taken.has(key(candidate))) break;
      }
      next.set(key(path), n + 1);
    }
    taken.add(key(candidate));
    return candidate;
  });
}
