// The deck model both formats read into and write from (docs/deck-format.md).

export type DeckFormat = 'table' | 'blocks';

/** One study direction: the side shown first, and the sides it reveals. */
export interface Direction {
  prompt: string;
  reveal: string[];
}

export interface DeckSettings {
  /** The display name; defaults to the file name without its extension. */
  deck: string;
  /** The side names, in order (table: #columns; blocks: sides). Includes the tags side. */
  sides: string[];
  /** The sides that identify a card, joined into one key; defaults to [the first studied side]. */
  key: string[];
  /** The BCP 47 language `tts:` values are spoken in, e.g. "zh-CN". */
  tts?: string;
  /** Defaults to [{ prompt: first studied side, reveal: the other studied sides }]. */
  directions: Direction[];
  /** The side holding each card's space-separated tags; never studied or shown. */
  tags?: string;
}

/** A card: its value for each studied side, and its tags (the tags side lives only here). */
export interface Card {
  values: Record<string, string>;
  tags: string[];
}

/** How a table deck was laid out, so writing it again keeps its separator and header style. */
export interface TableLayout {
  /** The separator character itself: '|', '\t', ',', ';', ':' or ' '. */
  separator: string;
  /** Anki's #html header. */
  html: boolean;
  /** False for a plain spreadsheet whose first row names the sides. */
  headerLines: boolean;
}

export interface Deck {
  format: DeckFormat;
  settings: DeckSettings;
  cards: Card[];
  table?: TableLayout;
}

/** The settings a deck-level issue is about, so a parser can point at the line that holds it. */
export type SettingName = 'deck' | 'sides' | 'key' | 'directions' | 'tags' | 'tts';

/**
 * A problem found in a deck. `line` is 1-based in the file, or 0 when the deck has no file
 * (validateDeck on a deck in memory); `card` is the 0-based index of the card it is about;
 * `setting` names the setting a deck-level issue is about; `flag` marks an issue that flags the deck
 * (an empty or repeated key, two directions with the same start) instead of refusing it.
 */
export interface Issue {
  line: number;
  message: string;
  card?: number;
  setting?: SettingName;
  /** True when the problem flags rather than refuses: the deck is still read and studied in Practice. */
  flag?: true;
}

/**
 * A deck that fails a deck-level check is not read (ok: false). A card whose key is empty or
 * repeated is `flagged` instead: the deck is still studied in Practice, and Review leaves those
 * cards out.
 */
export type ParseResult =
  | { ok: true; deck: Deck; warnings: Issue[]; flagged: Issue[] }
  | { ok: false; errors: Issue[] };

/** Where things sit in the file a reader read: each card's first line, and each setting's line. */
export interface SourceLines {
  cards: number[];
  settings: Partial<Record<SettingName, number>>;
}

/** What readTable and readBlocks return: the deck before validateDeck, with its source lines. */
export type ReadResult =
  | { ok: true; deck: Deck; warnings: Issue[]; lines: SourceLines }
  | { ok: false; errors: Issue[] };

/** What a reader refuses before it builds any card, when asked: Import's caps (src/convert/limits.ts). */
export interface ReadLimits {
  /** The most sides a deck may have. */
  maxSides?: number;
  /** The most characters the deck's name, when the file names it, and each side's name may have. */
  maxNameChars?: number;
}
