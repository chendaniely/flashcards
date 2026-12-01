// This repo's decks/ folder, bundled into the app when it is built: always in the Library, studied
// offline from the first visit, and never a reason to spend GitHub's hourly requests.
import { parseDeck } from '../../format';
import { APP_REPO } from '../../github';
import { getDeck, listDecks, putDeck, removeDeck, type LoadedDeck } from '../../store';
import type { SkippedFile } from './refresh';

const FILES = import.meta.glob('/decks/**/*.{txt,tsv,csv,md}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

const PREFIX = `${APP_REPO.owner}/${APP_REPO.repo}@${APP_REPO.branch}:`;

/** A bundled file's text, by its path from the repo's root ("decks/chinese/…"). */
export function builtinFile(path: string): string | undefined {
  return FILES[`/${path}`];
}

/** The store id of a bundled deck. */
export function builtinId(path: string): string {
  return `${PREFIX}${path}`;
}

/** The bundled decks as the store keeps them, and the bundled files that aren't decks. */
export function builtinDecks(): { decks: LoadedDeck[]; skipped: SkippedFile[] } {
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
export function isBuiltin(loaded: LoadedDeck): boolean {
  return loaded.id.startsWith(PREFIX);
}

/** Puts the bundled decks into the store (only those that changed), and drops ones no longer bundled. */
export async function syncBuiltinDecks(): Promise<void> {
  const { decks } = builtinDecks();
  for (const loaded of decks) {
    const old = await getDeck(loaded.id);
    const same = old && old.url === loaded.url && JSON.stringify([old.deck, old.flagged]) === JSON.stringify([loaded.deck, loaded.flagged]);
    if (!same) await putDeck(loaded);
  }
  const ids = new Set(decks.map((loaded) => loaded.id));
  for (const old of await listDecks()) if (isBuiltin(old) && !ids.has(old.id)) await removeDeck(old.id);
}
