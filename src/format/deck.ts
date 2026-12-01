// The entry points every other module uses: readDeck and parseDeck read either format, and
// parseDeck also checks it.
import { readBlocks } from './blocks';
import { extensionOf } from './settings';
import { readTable } from './table';
import type { DeckFormat, Issue, ParseResult, ReadResult } from './types';
import { validateDeck } from './validate';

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

/** Reads a deck file of either format, chosen by the extension, without the checks. */
export function readDeck(text: string, fileName: string): ReadResult {
  const format = formatOf(fileName);
  if (!format) {
    return { ok: false, errors: [{ line: 0, message: `${fileName} isn't a deck file: decks end in .txt, .tsv, .csv or .md.` }] };
  }
  return format === 'table' ? readTable(text, fileName) : readBlocks(text, fileName);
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
export function parseDeck(text: string, fileName: string): ParseResult {
  return checkRead(readDeck(text, fileName));
}
