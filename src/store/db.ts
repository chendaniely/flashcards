// The IndexedDB database every store function opens. Each version's stores are created under
// `if (oldVersion < N)`, so a later phase adds its version below without touching this one. A
// newer version opened in another tab, a blocked open and a failed one are reported to listeners
// (the app shows a banner), and this tab lets the newer version through (council R4).
import { deleteDB, openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Issue } from '../format';
import type { LogEvent, LogNote } from '../progress/types';
import type { PracticeChoices, ReviewChoices, SavedRepo, Settings, StudyMode } from './settings';
import type { LoadedDeck } from './types';

export const DB_NAME = 'flashcards';
export const DB_VERSION = 2;

export interface MediaRecord {
  /** The media key (mediaKey); the store's key path keeps its first name. */
  url: string;
  type: string;
  bytes: Uint8Array;
}

/** A review or rename kept on the device (Phase 2); `id` keeps them in the order they were added. */
export interface UnsavedRecord {
  id?: number;
  deckId: string;
  event: LogEvent;
}

/**
 * Why a cached log may not be the repo's log now (Phase 2 Q&A R20), written by refreshLogs alone and
 * kept on the device, so it outlives a reload of the app (the Phase 2 end council's simplicity 1, with
 * the final fix-wave re-review's N1): false, it was the repo's log at its last check; `changed`,
 * GitHub's tree showed a newer log the app didn't read (over 10 MB, or the read failed); `unreached`, a
 * refresh couldn't reach GitHub, or the device's store, to check it since.
 */
export type LogStale = false | 'changed' | 'unreached';

/**
 * A deck's committed log as last read from GitHub: its readable events, its blob SHA (null: none
 * committed yet), and its notes: the lines it holds that the app can't read (start council reliability
 * 3), or that it is too large to read. Also when it was read (null, or missing in a record from before
 * Task 9a's fix round: never); when a refresh last found it to be the repo's log (missing in a record
 * from before the Phase 2 end: its read time; Task 14's re-review, N3); and why it may not be now
 * (LogStale; `true` in a record from before the Phase 2 end: `changed`). A note with no kind, from
 * before the Phase 2 end, is `too-large` on line 0 and `unreadable` on any other.
 */
export interface LogRecord {
  deckId: string;
  events: LogEvent[];
  sha: string | null;
  problems: (LogNote | Issue)[];
  readAt?: string | null;
  checkedAt?: string | null;
  stale?: LogStale | true;
}

export interface FlashcardsDB extends DBSchema {
  decks: { key: string; value: LoadedDeck };
  media: { key: string; value: MediaRecord };
  meta: {
    key: 'settings' | 'practice' | 'review' | 'mode' | 'repos' | 'mine' | `skipped:${string}`;
    value: Settings | PracticeChoices | ReviewChoices | StudyMode | SavedRepo[] | Record<string, { sha: string; reason: string }> | string[];
  };
  unsaved: { key: number; value: UnsavedRecord; indexes: { deckId: string } };
  logs: { key: string; value: LogRecord };
}

/**
 * What can go wrong opening the database: `blocking`, a newer version of the app wants it (this
 * tab closes its connection and should reload); `blocked`, an older tab holds it open; `failed`,
 * the browser refused (private browsing, storage full, a newer database after a rollback).
 */
export type DbTrouble = 'blocking' | 'blocked' | 'failed';

/**
 * A newer version of the app, open in another tab, has the database: this tab can't use it until
 * it reloads. Every open after `blocking` rejects with this, so a caller can tell it from storage
 * being refused (council reliability 3).
 */
export class SupersededError extends Error {
  constructor() {
    super('A newer version of the app has the database. Reload this tab to keep going.');
    this.name = 'SupersededError';
  }
}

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
/** Set by `blocking`: a newer version has the database, and opening it at this version would fail. */
let superseded = false;

export function openDb(): Promise<IDBPDatabase<FlashcardsDB>> {
  if (superseded) {
    // Opening again at this version is a VersionError, which would read as storage refused: the
    // trouble stays `blocking`, whose notice asks for the reload that fixes it.
    report('blocking');
    return Promise.reject(new SupersededError());
  }
  if (!opening) {
    // indexedDB.open itself may throw (a browser with storage turned off): that's a failed open too.
    const open = () => openDB<FlashcardsDB>(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion) {
        if (oldVersion < 1) {
          db.createObjectStore('decks', { keyPath: 'id' });
          db.createObjectStore('media', { keyPath: 'url' });
          db.createObjectStore('meta');
        }
        if (oldVersion < 2) {
          db.createObjectStore('unsaved', { keyPath: 'id', autoIncrement: true }).createIndex('deckId', 'deckId');
          db.createObjectStore('logs', { keyPath: 'deckId' });
        }
      },
      blocked() {
        report('blocked');
      },
      blocking() {
        // A newer version is waiting: let it in. This tab can't open the database again until it reloads.
        void attempt.then((db) => db.close());
        superseded = true;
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
  superseded = false;
  if (current) (await current.catch(() => null))?.close();
  await deleteDB(DB_NAME);
}
