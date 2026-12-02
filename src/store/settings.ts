// The app's settings, Practice's last choices and the Library's list of deck repos, each one record
// in the meta store.
import { entryKey, type RepoRef } from '../github';
import type { PracticeOptions } from '../study';
import { openDb } from './db';

export interface Settings {
  /** New cards a day in Review (Phase 2). */
  newPerDay: number;
  /** FSRS's target retention (Phase 2). */
  retention: number;
  /** Play audio when it appears. */
  autoplay: boolean;
  /**
   * Let tts: use voices that send the text to an online service (the browser's maker). null until
   * the learner answers: the first Play that finds only an online voice asks (phase Q&A item 1).
   */
  allowOnlineVoices: boolean | null;
  theme: 'system' | 'light' | 'dark';
  /** Commit progress automatically (Phase 2). */
  autoSave: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  newPerDay: 20,
  retention: 0.9,
  autoplay: true,
  allowOnlineVoices: null,
  theme: 'system',
  autoSave: true,
};

/** The saved settings, with any setting a newer version added filled from the defaults. */
export async function getSettings(): Promise<Settings> {
  const saved = (await (await openDb()).get('meta', 'settings')) as Partial<Settings> | undefined;
  return { ...DEFAULT_SETTINGS, ...saved };
}

export async function saveSettings(settings: Settings): Promise<void> {
  await (await openDb()).put('meta', settings, 'settings');
}

/** Practice's choices in Study settings, kept for the next visit whose address names no deck (goal F2). */
export interface PracticeChoices extends PracticeOptions {
  /** The ticked decks' ids; null for every deck, those added later included. */
  deckIds: string[] | null;
  /** Each tap shows the next side, or all of them. */
  reveal: 'one' | 'all';
  /** Sides answered by typing, where the card's value is short text. */
  typed: string[];
}

/** The last Practice choices, or null before any were made. */
export async function getPracticeChoices(): Promise<PracticeChoices | null> {
  return ((await (await openDb()).get('meta', 'practice')) as PracticeChoices | undefined) ?? null;
}

export async function savePracticeChoices(choices: PracticeChoices): Promise<void> {
  await (await openDb()).put('meta', choices, 'practice');
}

/**
 * A Library entry as the repos record keeps it. `removing` marks an entry whose Remove began and
 * hasn't finished: it is no longer listed, and if the app closed during Remove's wait, the next start
 * finishes it (rereview 4a, Minor 2). The mark lives in the list, so one write both hides the entry
 * and marks it (start council simplicity 7).
 */
export interface SavedRepo extends RepoRef {
  removing?: true;
}

/** The record as kept, or null when it isn't a list of repos (never saved, or not this app's shape). */
function asRepos(saved: unknown): SavedRepo[] | null {
  const isRef = (ref: unknown) => typeof ref === 'object' && ref !== null && typeof (ref as RepoRef).owner === 'string' && typeof (ref as RepoRef).repo === 'string';
  return Array.isArray(saved) && saved.every(isRef) ? (saved as SavedRepo[]) : null;
}

/** An entry without its mark. */
function unmarked(ref: SavedRepo): RepoRef {
  const { removing, ...entry } = ref;
  void removing;
  return entry;
}

/** The deck repos the Library lists, besides this app's own decks: an entry being removed isn't one. */
export async function listRepos(): Promise<RepoRef[]> {
  return (asRepos(await (await openDb()).get('meta', 'repos')) ?? []).filter((ref) => !ref.removing);
}

/** Saves the Library's list; an entry still being removed stays in the record, marked, until its Remove finishes. */
export async function saveRepos(repos: RepoRef[]): Promise<void> {
  const tx = (await openDb()).transaction('meta', 'readwrite');
  const marked = (asRepos(await tx.store.get('repos')) ?? []).filter((ref) => ref.removing);
  await tx.store.put([...repos, ...marked], 'repos');
  await tx.done;
}

/** The entries whose Remove began and hasn't finished; none when the record isn't a list of repos. */
export async function listRemovals(): Promise<RepoRef[]> {
  return (asRepos(await (await openDb()).get('meta', 'repos')) ?? []).filter((ref) => ref.removing).map(unmarked);
}

/** Remove's first write: the entry leaves the list and is marked, in one write (added marked when the record lacks it). */
export async function markRemoval(ref: RepoRef): Promise<void> {
  const tx = (await openDb()).transaction('meta', 'readwrite');
  const others = (asRepos(await tx.store.get('repos')) ?? []).filter((known) => entryKey(known) !== entryKey(ref));
  await tx.store.put([...others, { ...unmarked(ref), removing: true }], 'repos');
  await tx.done;
}

/** Remove's last write, once the entry's decks, media and memos are gone: its mark goes. A record that isn't a list of repos is left as it is. */
export async function clearRemoval(ref: RepoRef): Promise<void> {
  const tx = (await openDb()).transaction('meta', 'readwrite');
  const saved = asRepos(await tx.store.get('repos'));
  if (saved) await tx.store.put(saved.filter((known) => !(known.removing && entryKey(known) === entryKey(ref))), 'repos');
  await tx.done;
}
