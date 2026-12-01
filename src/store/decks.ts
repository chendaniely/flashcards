import { openDb } from './db';
import type { LoadedDeck } from './types';

export async function putDeck(deck: LoadedDeck): Promise<void> {
  await (await openDb()).put('decks', deck);
}

export async function getDeck(id: string): Promise<LoadedDeck | undefined> {
  return (await openDb()).get('decks', id);
}

/** Every deck on the device, ordered by id. */
export async function listDecks(): Promise<LoadedDeck[]> {
  return (await openDb()).getAll('decks');
}

export async function removeDeck(id: string): Promise<void> {
  await (await openDb()).delete('decks', id);
}
