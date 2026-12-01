// The IndexedDB database every store function opens. Each version's stores are created under
// `if (oldVersion < N)`, so a later phase adds its version below without touching this one. A
// newer version opened in another tab, a blocked open and a failed one are reported to listeners
// (the app shows a banner), and this tab lets the newer version through (council R4).
import { deleteDB, openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { RepoRef } from '../github';
import type { Settings } from './settings';
import type { LoadedDeck } from './types';

export const DB_NAME = 'flashcards';
export const DB_VERSION = 1;

export interface MediaRecord {
  /** The media key (mediaKey); the store's key path keeps its first name. */
  url: string;
  type: string;
  bytes: Uint8Array;
}

export interface FlashcardsDB extends DBSchema {
  decks: { key: string; value: LoadedDeck };
  media: { key: string; value: MediaRecord };
  meta: { key: 'settings' | 'repos' | `skipped:${string}`; value: Settings | RepoRef[] | Record<string, { sha: string; reason: string }> };
}

/**
 * What can go wrong opening the database: `blocking`, a newer version of the app wants it (this
 * tab closes its connection and should reload); `blocked`, an older tab holds it open; `failed`,
 * the browser refused (private browsing, storage full, a newer database after a rollback).
 */
export type DbTrouble = 'blocking' | 'blocked' | 'failed';

const listeners = new Set<(trouble: DbTrouble) => void>();

/** Calls the listener on each DbTrouble; returns the unsubscribe. */
export function onDbTrouble(listener: (trouble: DbTrouble) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function report(trouble: DbTrouble) {
  for (const listener of listeners) listener(trouble);
}

let opening: Promise<IDBPDatabase<FlashcardsDB>> | null = null;

export function openDb(): Promise<IDBPDatabase<FlashcardsDB>> {
  if (!opening) {
    // indexedDB.open itself may throw (a browser with storage turned off): that's a failed open too.
    const open = () => openDB<FlashcardsDB>(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion) {
        if (oldVersion < 1) {
          db.createObjectStore('decks', { keyPath: 'id' });
          db.createObjectStore('media', { keyPath: 'url' });
          db.createObjectStore('meta');
        }
      },
      blocked() {
        report('blocked');
      },
      blocking() {
        // A newer version is waiting: let it in, and open again (at this version) on the next call.
        void attempt.then((db) => db.close());
        opening = null;
        report('blocking');
      },
      terminated() {
        opening = null;
      },
    });
    let attempt: Promise<IDBPDatabase<FlashcardsDB>>;
    try {
      attempt = open();
    } catch (error) {
      attempt = Promise.reject(error);
    }
    opening = attempt;
    attempt.catch(() => {
      if (opening === attempt) opening = null;
      report('failed');
    });
  }
  return opening;
}

/** Closes and deletes the database: for tests, so each starts empty. */
export async function resetDb(): Promise<void> {
  const current = opening;
  opening = null;
  if (current) (await current.catch(() => null))?.close();
  await deleteDB(DB_NAME);
}
