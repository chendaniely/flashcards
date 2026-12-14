import { openDb } from './db';
import type { MediaType } from './media';
import type { LoadedDeck } from './types';

export async function putDeck(deck: LoadedDeck): Promise<void> {
  await (await openDb()).put('decks', deck);
}

/** A record written before flags were stored reads as flagging nothing, so no reader meets an absent list. */
const withFlags = (deck: LoadedDeck): LoadedDeck => (deck.flagged ? deck : { ...deck, flagged: [] });

/** A media file an import brings, under its key, already typed by its bytes (sniffMediaType; council S5). */
export interface ImportedMedia {
  key: string;
  type: MediaType;
  bytes: Uint8Array;
}

/**
 * Whether a stored deck is the one shown, by its content: the record as JSON, as getDeck gives it.
 * Both absent counts as the same.
 */
const sameRecord = (stored: LoadedDeck | undefined, shown: LoadedDeck | undefined) =>
  stored === undefined || shown === undefined ? stored === shown : JSON.stringify(withFlags(stored)) === JSON.stringify(shown);

/**
 * Keeps an import's decks and media in one transaction: every one, or none. Each deck's id must hold,
 * as this transaction reads it, the record `replacing` gives for that id (what the learner was shown
 * and agreed to replace), or nothing when it gives none; if any differs, nothing is written and it
 * resolves 'changed' (Task 7a's review, S-I2). When the device refuses a write (storage full, a
 * record it can't store), none is kept and the refusal rejects (the Phase 3 start council's
 * reliability 5, security F6).
 */
export async function putImport(decks: LoadedDeck[], media: ImportedMedia[], replacing: readonly LoadedDeck[] = []): Promise<'kept' | 'changed'> {
  const tx = (await openDb()).transaction(['decks', 'media'], 'readwrite');
  const shown = new Map(replacing.map((deck) => [deck.id, deck]));
  // Read in the transaction that writes, so no other write lands between the check and the puts.
  const held = await Promise.all(decks.map((deck) => tx.objectStore('decks').get(deck.id)));
  if (decks.some((deck, i) => !sameRecord(held[i], shown.get(deck.id)))) {
    tx.abort();
    await tx.done.catch(() => undefined);
    return 'changed';
  }
  const writes: Promise<unknown>[] = [];
  try {
    for (const file of media) writes.push(tx.objectStore('media').put({ url: file.key, type: file.type, bytes: file.bytes }));
    for (const deck of decks) writes.push(tx.objectStore('decks').put(deck));
  } catch (error) {
    // A record the store can't take throws before its request is made, which doesn't end the
    // transaction: abort it, so the writes before it go too.
    tx.abort();
    await Promise.allSettled([...writes, tx.done]);
    throw error;
  }
  await Promise.all([...writes, tx.done]);
  return 'kept';
}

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
