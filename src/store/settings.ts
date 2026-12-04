// The app's settings, Practice's last choices and the Library's list of deck repos, each one record
// in the meta store.
import { APP_REPO, deckRepoOf, entryKey, sameRepo, type RepoRef } from '../github';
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
 * Review's own deck choices (start council goal 4), apart from Practice's: what the learner changed
 * from the decks Review deals unasked (Dan, phase 2 Q&A item 4). Review deals every other deck, so a
 * deck added later joins on its own; how much each tap shows and the typed sides stay Practice's.
 */
export interface ReviewChoices {
  /** Decks the learner unticked: Review leaves them out. */
  leftOut: string[];
  /** Decks Review doesn't deal unasked (this app's recipes, while another deck is on the device) that the learner ticked. */
  added: string[];
}

const isStrings = (value: unknown): value is string[] => Array.isArray(value) && value.every((item) => typeof item === 'string');

/** True for the id of one of this app's own recipe decks (APP_REPO, in any case). */
const isRecipe = (id: string): boolean => {
  const repo = deckRepoOf(id);
  return repo !== null && sameRepo(repo, APP_REPO);
};

/**
 * Review's deck choices, or null before any were made. A record kept in the shape before Phase 2's
 * end, the decks ticked and every other deck then on the device, reads as the learner last saw it:
 * those unticked left out, those ticked kept in; but this app's recipe decks aren't read as left out,
 * since that shape listed every deck not ticked, so they come back once no other deck is on the
 * device (the wave 4b standards review's M2; a recipe the learner did untick then can't be told
 * apart). Any other record (another version's, then a rollback) reads as none, as listRepos and
 * mineKeys read theirs, so Review never throws on it at every visit (fails closed; final review,
 * standards M9).
 */
export async function getReviewChoices(): Promise<ReviewChoices | null> {
  const record: unknown = await (await openDb()).get('meta', 'review');
  if (typeof record !== 'object' || record === null) return null;
  const { leftOut, added, ticked, unticked } = record as Record<string, unknown>;
  if (isStrings(leftOut) && isStrings(added)) return { leftOut, added };
  return isStrings(ticked) && isStrings(unticked) ? { leftOut: unticked.filter((id) => !isRecipe(id)), added: ticked } : null;
}

export async function saveReviewChoices(choices: ReviewChoices): Promise<void> {
  await (await openDb()).put('meta', choices, 'review');
}

/** Study's two modes; the last one chosen opens when the address names none (start council goal 9). */
export type StudyMode = 'review' | 'practice';

/** The mode chosen last on this device, or null before any was. */
export async function getStudyMode(): Promise<StudyMode | null> {
  return ((await (await openDb()).get('meta', 'mode')) as StudyMode | undefined) ?? null;
}

export async function saveStudyMode(mode: StudyMode): Promise<void> {
  await (await openDb()).put('meta', mode, 'mode');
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

/** True for an element of the repos record the app reads as an entry: an owner and a repo, each a string. */
function isRepo(element: unknown): element is SavedRepo {
  return typeof element === 'object' && element !== null && typeof (element as RepoRef).owner === 'string' && typeof (element as RepoRef).repo === 'string';
}

/**
 * The record's elements: each an entry the app reads, or one it can't (another version's, say), which
 * the Library skips and every write keeps as it is (standards M2). None when the record isn't a list
 * (never saved).
 */
function elementsOf(saved: unknown): unknown[] {
  return Array.isArray(saved) ? saved : [];
}

/** An entry without its mark. */
function unmarked(ref: SavedRepo): RepoRef {
  const { removing, ...entry } = ref;
  void removing;
  return entry;
}

/** The deck repos the Library lists, besides this app's own decks: an entry being removed isn't one, nor an element the app can't read. */
export async function listRepos(): Promise<RepoRef[]> {
  return elementsOf(await (await openDb()).get('meta', 'repos'))
    .filter(isRepo)
    .filter((ref) => !ref.removing);
}

/**
 * Saves the Library's list. An entry still being removed stays in the record, marked, until its Remove
 * finishes, and an element the app can't read stays as it is (standards M2).
 */
export async function saveRepos(repos: RepoRef[]): Promise<void> {
  const tx = (await openDb()).transaction('meta', 'readwrite');
  const kept = elementsOf(await tx.store.get('repos')).filter((element) => !isRepo(element) || element.removing);
  // The record may hold elements this version can't read; they are kept as they were.
  await tx.store.put([...repos, ...kept] as SavedRepo[], 'repos');
  await tx.done;
}

/**
 * The entries whose Remove began and hasn't finished. None unless every element of the record reads
 * as an entry: one the app can't read might cover a mark's decks, so a start finishes nothing until
 * it can read them all (deleting fails closed; standards M2).
 */
export async function listRemovals(): Promise<RepoRef[]> {
  const saved = elementsOf(await (await openDb()).get('meta', 'repos'));
  return saved.every(isRepo) ? saved.filter((ref) => ref.removing).map(unmarked) : [];
}

/** Remove's first write: the entry leaves the list and is marked, in one write (added marked when the record lacks it); an element the app can't read stays. */
export async function markRemoval(ref: RepoRef): Promise<void> {
  const tx = (await openDb()).transaction('meta', 'readwrite');
  const others = elementsOf(await tx.store.get('repos')).filter((element) => !isRepo(element) || entryKey(element) !== entryKey(ref));
  await tx.store.put([...others, { ...unmarked(ref), removing: true }] as SavedRepo[], 'repos');
  await tx.done;
}

/** Remove's last write, once the entry's decks, media and memos are gone: its mark goes, and every other element stays as it is. A record that isn't a list is left alone. */
export async function clearRemoval(ref: RepoRef): Promise<void> {
  const tx = (await openDb()).transaction('meta', 'readwrite');
  const saved: unknown = await tx.store.get('repos');
  if (Array.isArray(saved)) {
    const others = elementsOf(saved).filter((element) => !(isRepo(element) && element.removing && entryKey(element) === entryKey(ref)));
    await tx.store.put(others as SavedRepo[], 'repos');
  }
  await tx.done;
}
