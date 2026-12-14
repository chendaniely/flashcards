// CSV and TSV: the table format with a comma or a tab as the separator (spec, Deck files ›
// Spreadsheets), written by src/format's writer behind a UTF-8 byte-order mark for Excel. Reading
// is src/format's too: its table reader takes Excel's ";" and padded "#" lines (council Y1), and
// Import sends a .csv or .tsv to parseDeck unless its header lines are Anki's (isAnkiText, Task 6).
import type { Deck } from '../format';
import { convertDeck, type ConvertResult } from './convert';

export const BOM = '\uFEFF';

/** A deck as CSV or TSV text, starting with U+FEFF, after convertDeck's read-back check; `fileName` as convertDeck's. */
export function writeCsv(deck: Deck, separator: ',' | '\t', fileName?: string): ConvertResult {
  const layout = { separator, html: deck.table?.html ?? false, headerLines: deck.table?.headerLines ?? true };
  const converted = convertDeck(deck, 'table', fileName === undefined ? { layout } : { layout, fileName });
  return converted.ok ? { ...converted, text: BOM + converted.text } : converted;
}
