// Settings shared by both formats: defaults, the directions text, separator names.
import type { Deck, DeckSettings, Direction, Issue, ReadLimits } from './types';

/** The deck name a file gets when it names none: its base name without the extension. */
export function nameFromFile(fileName: string): string {
  const base = fileName.split('/').pop() ?? fileName;
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(0, dot) : base;
}

/** The file's extension, lower-cased, with its dot: ".txt", ".md"; "" when it has none. */
export function extensionOf(fileName: string): string {
  const base = fileName.split('/').pop() ?? fileName;
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(dot).toLowerCase() : '';
}

/** Import's side cap, as the readers apply it once they know the sides: an issue when `limits` allows fewer, else null. */
export function tooManySides(deckName: string, sides: number, limits: ReadLimits): Issue | null {
  if (limits.maxSides === undefined || sides <= limits.maxSides) return null;
  return { line: 0, message: `${deckName} has ${sides} sides; a deck from a file can have ${limits.maxSides}.` };
}

/**
 * Import's name cap, as the readers apply it once they know the names, before any card is built: an
 * issue for the first name longer than `max` characters ("Side 2's name has …"), else null. `what`
 * says which name it is.
 */
export function longName(names: readonly { what: string; name: string | undefined }[], max: number | undefined): Issue | null {
  if (max === undefined) return null;
  const long = names.find(({ name }) => (name?.length ?? 0) > max);
  if (!long) return null;
  return { line: 0, message: `${long.what} has ${(long.name?.length ?? 0).toLocaleString('en')} characters; a name in a deck from a file can have ${max}. Shorten it, then import it again.` };
}

/** The side names as longName checks them: "Side 1's name", "Side 2's name", … */
export const sideNames = (sides: readonly string[]) => sides.map((name, i) => ({ what: `Side ${i + 1}'s name`, name }));

/** The sides that are studied: every side but the tags side. Takes a deck, or anything with its settings. */
export function studySides(deck: { settings: Pick<DeckSettings, 'sides' | 'tags'> }): string[] {
  return deck.settings.sides.filter((side) => side !== deck.settings.tags);
}

/** A value as the readers give it back: trimmed, with line breaks as \n. */
export function normalValue(value: string): string {
  return value.replace(/\r\n?/g, '\n').trim();
}

/** The default direction: the first studied side reveals the rest. */
export function defaultDirections(settings: Pick<DeckSettings, 'sides' | 'tags'>): Direction[] {
  const [first, ...rest] = studySides({ settings });
  return first === undefined ? [] : [{ prompt: first, reveal: rest }];
}

/**
 * Reads a key setting: one side name, or several joined by commas ("Hanzi,Pinyin"), or a list. A key
 * that names no side more than twice reads as written, so a card keeps the key its progress is under
 * (Phase 3 Task 6's re-review, N1). Past that, each side counts once, and `repeated` names those sides:
 * a key that named one side 20,000 times made every card's key 20,000 parts long (its review, S-I5).
 */
export function parseKey(input: string | string[]): { key: string[]; repeated: string[] } {
  const named = (Array.isArray(input) ? input : input.split(',')).map((side) => side.trim()).filter(Boolean);
  const counts = new Map<string, number>();
  for (const side of named) counts.set(side, (counts.get(side) ?? 0) + 1);
  const repeated = [...counts].filter(([, n]) => n > 2).map(([side]) => side);
  return { key: repeated.length > 0 ? [...counts.keys()] : named, repeated };
}

/** The warning for a key that names a side more than twice, at its line (0: none known). */
export function repeatedKeyWarning(repeated: string[], line: number): Issue {
  const at = line > 0 ? `Line ${line}: ` : '';
  return { line, message: `${at}the key names ${repeated.join(', ')} more than twice; each side counts once in a card's key.` };
}

/** What joins the values of a key's sides into one key: "行 · xíng". */
export const KEY_JOINER = ' · ';

/** "Hanzi>English,Pinyin" for one direction. */
export function formatDirection(direction: Direction): string {
  return `${direction.prompt}>${direction.reveal.join(',')}`;
}

/** Reads one "Prompt>Side,Side" direction; null when it has no ">" or no prompt. */
export function parseDirection(text: string): Direction | null {
  const arrow = text.indexOf('>');
  if (arrow < 0) return null;
  const prompt = text.slice(0, arrow).trim();
  if (!prompt) return null;
  const reveal = text
    .slice(arrow + 1)
    .split(',')
    .map((side) => side.trim())
    .filter(Boolean);
  return { prompt, reveal };
}

/**
 * Reads directions written as "A>B,C; B>A" (one string) or as a list of "A>B,C" strings.
 * Returns the directions, or the first piece that isn't one.
 */
export function parseDirections(input: string | string[]): { directions: Direction[] } | { bad: string } {
  const pieces = (Array.isArray(input) ? input : input.split(';')).map((piece) => piece.trim()).filter(Boolean);
  const directions: Direction[] = [];
  for (const piece of pieces) {
    const direction = parseDirection(piece);
    if (!direction) return { bad: piece };
    directions.push(direction);
  }
  return { directions };
}

export function sameDirections(a: Direction[], b: Direction[]): boolean {
  return a.map(formatDirection).join(';') === b.map(formatDirection).join(';');
}

/** True when the deck's directions are the default ones, so a writer may leave them out. */
export function hasDefaultDirections(deck: Deck): boolean {
  return sameDirections(deck.settings.directions, defaultDirections(deck.settings));
}

/** Anki's separator names, as #separator writes them. */
const SEPARATOR_NAMES: Record<string, string> = {
  pipe: '|',
  tab: '\t',
  comma: ',',
  semicolon: ';',
  colon: ':',
  space: ' ',
};

/** The separator a #separator value means: an Anki name (any case) or one literal character. */
export function separatorFromHeader(value: string): string | null {
  const named = SEPARATOR_NAMES[value.trim().toLowerCase()];
  if (named) return named;
  if (value === '\t' || value.length === 1) return value;
  return null;
}

/** The Anki name the writer gives a separator character. */
export function separatorName(separator: string): string {
  const entry = Object.entries(SEPARATOR_NAMES).find(([, char]) => char === separator);
  return entry ? entry[0][0].toUpperCase() + entry[0].slice(1) : separator;
}

/** Characters a side name may not hold: they separate sides, keys, directions or columns. */
export const SIDE_NAME_FORBIDDEN = /[:>,;|\t\r\n]/;

/** Characters a side name may not start with: a header line, a quoted cell, an escaped line. */
export const SIDE_NAME_FORBIDDEN_START = /^[#"\\]/;
