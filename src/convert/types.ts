import type { Deck, Issue } from '../format';

/** One deck an import found, ready to preview, study on this device, or download as a deck file. */
export interface ImportedDeck {
  deck: Deck;
  /** Files the deck's sides name, by path relative to the deck file ("media/hello.mp3"). */
  media: Map<string, Uint8Array>;
  /** Where the deck file would go: a file name in the deck format, e.g. "hsk-1.txt". */
  suggestedPath: string;
  warnings: Issue[];
}

export type ImportResult = { ok: true; decks: ImportedDeck[] } | { ok: false; errors: Issue[] };
