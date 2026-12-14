// The entry points every other module uses: readDeck and parseDeck read either format (parseDeck
// also checks it), writeDeck writes one in the standard layout, and readsBack proves a deck
// survives being written.
import { readBlocks, writeBlocks } from './blocks';
import { extensionOf, normalValue } from './settings';
import { readTable, writeTable } from './table';
import type { Deck, DeckFormat, Issue, ParseResult, ReadLimits, ReadResult, SettingName } from './types';
import { cardKey, validateDeck } from './validate';
import { count } from './words';

/** The file extensions that can hold a deck, and the format each one is read as. */
export const DECK_EXTENSIONS: Record<string, DeckFormat> = {
  '.txt': 'table',
  '.tsv': 'table',
  '.csv': 'table',
  '.md': 'blocks',
};

/** The format a file name's extension means, or null when it can't hold a deck. */
export function formatOf(fileName: string): DeckFormat | null {
  return DECK_EXTENSIONS[extensionOf(fileName)] ?? null;
}

/** Reads a deck file of either format, chosen by the extension, without the checks; `limits` (Import's) refuse before any card is built. */
export function readDeck(text: string, fileName: string, limits: ReadLimits = {}): ReadResult {
  const format = formatOf(fileName);
  if (!format) {
    return { ok: false, errors: [{ line: 0, message: `${fileName} isn't a deck file: decks end in .txt, .tsv, .csv or .md.` }] };
  }
  return format === 'table' ? readTable(text, fileName, limits) : readBlocks(text, fileName, limits);
}

/**
 * Runs validateDeck on a read deck and puts each problem on its line: an issue without `flag`
 * makes the result ok: false; an issue with `flag` (an empty or repeated key, two directions with
 * one start) is listed in `flagged`, and the deck is still read.
 */
export function checkRead(read: ReadResult): ParseResult {
  if (!read.ok) return read;
  const lineOf = (issue: Issue): number => {
    const line = issue.card !== undefined ? read.lines.cards[issue.card] : issue.setting && read.lines.settings[issue.setting];
    return line || 1;
  };
  const placed: Issue[] = validateDeck(read.deck).map((issue) => {
    const line = lineOf(issue);
    return { ...issue, line, message: `Line ${line}: ${issue.message}` };
  });
  const errors = placed.filter((issue) => !issue.flag).sort((a, b) => a.line - b.line);
  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, deck: read.deck, warnings: read.warnings, flagged: placed.filter((issue) => issue.flag) };
}

/** Reads a deck file of either format, then checks it (checkRead). */
export function parseDeck(text: string, fileName: string, limits: ReadLimits = {}): ParseResult {
  return checkRead(readDeck(text, fileName, limits));
}

/**
 * Writes a deck in its own format, or in `format` when given. Stable: writing a deck read from the
 * writer's own output gives the same text again; values are written trimmed.
 */
export function writeDeck(deck: Deck, format: DeckFormat = deck.format): string {
  return format === 'table' ? writeTable(deck) : writeBlocks(deck);
}

/**
 * Writes the deck, reads it back under `fileName`, and names what came back different: [] when it
 * reads back as the same deck (values compared trimmed). Every path that saves a deck calls this
 * first. `fileName` is the name the file will have, the deck's own by default: a table written
 * without header lines takes its deck's name from the file's (the Phase 3 start council's
 * reliability 8).
 */
export function readsBack(deck: Deck, format: DeckFormat = deck.format, fileName = `${deck.settings.deck || 'deck'}${format === 'table' ? '.txt' : '.md'}`): Issue[] {
  const read = readDeck(writeDeck(deck, format), fileName);
  if (!read.ok) return read.errors.map((error) => ({ line: 0, message: `The deck doesn't read back: ${error.message}` }));
  return differences(deck, read.deck);
}

/**
 * What `back`, a deck read from a file written from `deck`, holds differently: [] when it is the
 * same deck (values compared trimmed), else the first difference: a setting, a card's side, or the
 * number of cards. readsBack's check, and Phase 3's .xlsx and Anki-text writers'.
 */
export function differences(deck: Deck, back: Deck): Issue[] {
  const { settings } = deck;
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const differs: SettingName | undefined = (
    [
      ['deck', back.settings.deck === settings.deck.trim()],
      ['sides', same(back.settings.sides, settings.sides)],
      ['key', same(back.settings.key, settings.key)],
      ['tts', back.settings.tts === settings.tts],
      ['tags', back.settings.tags === settings.tags],
      ['directions', same(back.settings.directions, settings.directions)],
    ] as [SettingName, boolean][]
  ).find(([, ok]) => !ok)?.[0];
  if (differs) return [{ line: 0, setting: differs, message: `The deck's ${differs} setting doesn't read back the same.` }];
  for (const [index, card] of deck.cards.entries()) {
    const other = back.cards[index] ?? { values: {}, tags: [] };
    for (const side of settings.sides) {
      const want = side === settings.tags ? card.tags.join(' ') : normalValue(card.values[side] ?? '');
      const got = side === settings.tags ? other.tags.join(' ') : normalValue(other.values[side] ?? '');
      if (want !== got) {
        const key = cardKey(deck, card);
        return [{ line: 0, card: index, message: `Card ${index + 1}${key ? ` (${key})` : ''}: its ${side} side doesn't read back the same.` }];
      }
    }
  }
  if (back.cards.length !== deck.cards.length) {
    return [{ line: 0, message: `The deck reads back with ${count(back.cards.length, 'card')}, not ${deck.cards.length}.` }];
  }
  return [];
}
