// A deck's progress as the Library's line shows it, read once per Library load and shared by every
// row that shows the deck (an entry and its folder's entry can both list it): one read of the device
// and one pass over the history, never an FSRS replay (final review, standards M1, raised to
// Important: Dan studies on phones).
import { createContext } from 'react';
import { progressWithEvents, unmatchedHistory, type DeckProgressState } from '../../progress';
import type { LoadedDeck } from '../../store';

export interface Info extends DeckProgressState {
  /** Cards whose history no longer matches the deck (unmatchedHistory). */
  unmatched: number;
}

/** One deck's line: its progress and its events from one read (progressWithEvents), and the "no longer matches" count from those events. */
export async function readInfo(deck: LoadedDeck): Promise<Info> {
  const { progress, events } = await progressWithEvents(deck);
  return { ...progress, unmatched: unmatchedHistory(deck.deck, events) };
}

/**
 * The Library's reads, by deck object: a reload of the decks makes new objects, so each load reads
 * afresh, and the rows of one load, which share the deck's object, share its read. LibraryPage makes
 * one each time it opens.
 */
export type ProgressReads = WeakMap<LoadedDeck, Promise<Info>>;

/** The Library's reads for its rows; none outside the Library, where each line reads its own. */
export const ProgressReadsContext = createContext<ProgressReads | null>(null);

/** The load's read of a deck: the first row that asks makes it, and the deck's other rows share it. */
export function sharedRead(reads: ProgressReads, deck: LoadedDeck): Promise<Info> {
  const known = reads.get(deck);
  if (known !== undefined) return known;
  const read = readInfo(deck);
  reads.set(deck, read);
  return read;
}
