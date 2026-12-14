// Table ⇄ blocks (S30): writeDeck in the target format, after src/format's readsBack check, which
// every writer path runs before saving (council R6). Phase 1's block writer escapes a `---` line
// or a line that looks like a side name, so a refusal here is a bug, reported as such.
import { nameFromFile, newTableLayout, readsBack, writeDeck, type Deck, type DeckFormat, type Issue, type TableLayout } from '../format';

export type ConvertResult = { ok: true; deck: Deck; text: string } | { ok: false; errors: Issue[] };

export interface ConvertOptions {
  /** A table's layout; else the deck's own, else Phase 1's new one. */
  layout?: TableLayout;
  /** The file the text goes into. A table written without header lines takes its deck's name from
   * the file's, so it gets them when the file's name wouldn't give the deck's own back (the Phase 3
   * start council's reliability 8). */
  fileName?: string;
}

/** The deck in `to`'s format and its text, checked to read back as the same deck from `fileName`. */
export function convertDeck(deck: Deck, to: DeckFormat, options: ConvertOptions = {}): ConvertResult {
  const layout = options.layout ?? deck.table ?? newTableLayout('deck.txt');
  const named = options.fileName === undefined || nameFromFile(options.fileName) === deck.settings.deck.trim();
  const target: Deck =
    to === 'table'
      ? { format: 'table', settings: deck.settings, cards: deck.cards, table: named ? layout : { ...layout, headerLines: true } }
      : { format: 'blocks', settings: deck.settings, cards: deck.cards };
  const problems = readsBack(target, to, options.fileName);
  return problems.length > 0 ? { ok: false, errors: problems } : { ok: true, deck: target, text: writeDeck(target, to) };
}
