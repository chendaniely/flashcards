// src/format: both deck formats. Pure: no DOM, no network.
export type { Card, Deck, DeckFormat, DeckSettings, Direction, Issue, ParseResult, ReadResult, SettingName, SourceLines, TableLayout } from './types';
export { checkRead, DECK_EXTENSIONS, formatOf, parseDeck, readDeck } from './deck';
export { readBlocks } from './blocks';
export { deckFromRows, readRows, readTable } from './table';
export { cardKey, studySides, validateDeck } from './validate';
export { defaultDirections, formatDirection, KEY_JOINER, nameFromFile, normalValue, parseDirections, parseKey } from './settings';
