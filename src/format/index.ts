// src/format: both deck formats, and what kind each value is. Pure: no DOM, no network. The barrel
// exports what other modules use, now or in a written plan (simplicity 7); the rest is imported
// from its own file.
export type { Card, Deck, DeckFormat, DeckSettings, Direction, Issue, ParseResult, ReadResult, SettingName, SourceLines, TableLayout } from './types';
export { checkRead, differences, formatOf, parseDeck, readDeck, readsBack, writeDeck } from './deck';
export { deckFromRows, isHeaderLine, newTableLayout, readRows } from './table';
export { cardKey, clip, studySides, validateDeck } from './validate';
export { formatDirection, longName, nameFromFile, separatorFromHeader } from './settings';
export { classifyValue, mediaRefs, resolveUrl, valueBody, type ValueKind } from './values';
export { count } from './words';
