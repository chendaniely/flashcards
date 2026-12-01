// The app's settings and the Library's list of deck repos, each one record in the meta store.
import type { RepoRef } from '../github';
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

/** The deck repos the Library lists, besides this app's own decks. */
export async function listRepos(): Promise<RepoRef[]> {
  return ((await (await openDb()).get('meta', 'repos')) as RepoRef[] | undefined) ?? [];
}

export async function saveRepos(repos: RepoRef[]): Promise<void> {
  await (await openDb()).put('meta', repos, 'repos');
}
