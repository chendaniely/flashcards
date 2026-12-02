import { openDb } from './db';
import type { LoadedDeck } from './types';

export async function putDeck(deck: LoadedDeck): Promise<void> {
  await (await openDb()).put('decks', deck);
}

/** A record written before flags were stored reads as flagging nothing, so no reader meets an absent list. */
const withFlags = (deck: LoadedDeck): LoadedDeck => (deck.flagged ? deck : { ...deck, flagged: [] });

export async function getDeck(id: string): Promise<LoadedDeck | undefined> {
  const deck = await (await openDb()).get('decks', id);
  return deck && withFlags(deck);
}

/**
 * Every deck id on the device, or those starting with `prefix` (one repo's branch, say), read by key
 * without loading a deck (start council reliability 6).
 */
export async function listDeckIds(prefix?: string): Promise<string[]> {
  const db = await openDb();
  return prefix === undefined ? db.getAllKeys('decks') : db.getAllKeys('decks', IDBKeyRange.bound(prefix, `${prefix}￿`));
}

/** Every deck on the device, ordered by id. */
export async function listDecks(): Promise<LoadedDeck[]> {
  return (await (await openDb()).getAll('decks')).map(withFlags);
}

export async function removeDeck(id: string): Promise<void> {
  await (await openDb()).delete('decks', id);
}
