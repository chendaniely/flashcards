// This repo's decks/ folder, bundled into the app when it is built: always in the Library, studied
// offline from the first visit, and never a reason to spend GitHub's hourly requests. They are
// parsed once, in memory, and merged into the deck list: never written to the device's store, so
// they show and study whatever the store does (council simplicity 1, reliability 4).
import { parseDeck } from '../../format';
import { APP_REPO, deckId, repoPrefix } from '../../github';
import type { LoadedDeck } from '../../store';
import type { SkippedFile } from './refresh';

const FILES = import.meta.glob('/decks/**/*.{txt,tsv,csv,md}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

const BRANCH = APP_REPO.branch ?? 'main';
const PREFIX = repoPrefix(APP_REPO, BRANCH);

/** A bundled file's text, by its path from the repo's root ("decks/chinese/…"). */
export function builtinFile(path: string): string | undefined {
  return FILES[`/${path}`];
}

/** The id of a bundled deck. */
export function builtinId(path: string): string {
  return deckId(APP_REPO, BRANCH, path);
}

let parsed: { decks: LoadedDeck[]; skipped: SkippedFile[] } | null = null;

/** The bundled decks, and the bundled files that aren't decks: parsed on the first call, the same objects after. */
export function builtinDecks(): { decks: LoadedDeck[]; skipped: SkippedFile[] } {
  parsed ??= parseBuiltins();
  return parsed;
}

function parseBuiltins(): { decks: LoadedDeck[]; skipped: SkippedFile[] } {
  const decks: LoadedDeck[] = [];
  const skipped: SkippedFile[] = [];
  for (const [file, text] of Object.entries(FILES).sort(([a], [b]) => a.localeCompare(b))) {
    const path = file.replace(/^\//, '');
    const result = parseDeck(text, path);
    if (!result.ok) {
      skipped.push({ path, reason: result.errors[0].message });
      continue;
    }
    decks.push({
      id: builtinId(path),
      repo: APP_REPO,
      path,
      url: new URL(`${import.meta.env.BASE_URL}${path}`, window.location.origin).href,
      sha: null,
      deck: result.deck,
      flagged: result.flagged,
      fetchedAt: new Date().toISOString(),
    });
  }
  return { decks, skipped };
}

/** True for a deck that came bundled with the app. */
export function isBuiltin(loaded: Pick<LoadedDeck, 'id'>): boolean {
  return loaded.id.startsWith(PREFIX);
}

/**
 * Every deck the pages list: the bundled ones and those the device keeps, ordered by id as the store
 * orders them. A copy of a bundled deck that an earlier build put in the store is ignored, not
 * deleted: the one in memory is the deck.
 */
export function withBuiltinDecks(stored: LoadedDeck[]): LoadedDeck[] {
  return [...builtinDecks().decks, ...stored.filter((loaded) => !isBuiltin(loaded))].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
