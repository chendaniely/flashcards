// Refresh: reads a repo's deck files into the store, fetching only files whose git SHA changed
// since last time ("Refresh fetches what changed"). Media is not fetched here: each deck records
// the SHAs of the media files it names, and a card fetches one the first time it shows it
// (council G8). The hourly limit stops a refresh partway, keeping what it read.
import { formatOf, parseDeck, type Deck } from '../../format';
import { listTree, RateLimitError, readText, repoPathFromRawUrl, type RepoRef } from '../../github';
import { mediaRefs, resolveUrl } from '../../render/classify';
import { listDecks, putDeck, removeDeck, type LoadedDeck } from '../../store';
import { deckLocation, inFolder, repoPrefix } from './location';

export interface SkippedFile {
  path: string;
  reason: string;
  /** True when an earlier, readable copy of this deck stays on the device (council R8). */
  kept?: boolean;
}

export interface RefreshReport {
  decks: LoadedDeck[];
  skipped: SkippedFile[];
  /** Deck files read again because their SHA changed (or were new). */
  fetched: number;
  /** Set when GitHub's hourly limit stopped the refresh: when it resets, and how many deck files are left to read. */
  limited?: { resetAt: Date; unread: number };
  /** GitHub listed only part of a very large repo: no deck was removed (council R19). */
  truncated: boolean;
}

/** Deck files larger than this are skipped, with the reason (council S16). */
export const MAX_DECK_BYTES = 2_000_000;

/** A file the Library tries to read as a deck: a deck extension, and not a review log. */
export function isDeckCandidate(path: string): boolean {
  return formatOf(path) !== null && !path.endsWith('.reviews.tsv');
}

const isAbsolute = (url: string) => /^[a-z][a-z\d+.-]*:/i.test(url) || url.startsWith('//');

/** The blob SHA of each relative media file the deck names that the repo holds, by repo path. */
export function mediaShas(deck: Deck, deckUrl: string, ref: RepoRef & { branch: string }, shas: Map<string, string>): Record<string, string> {
  const found: Record<string, string> = {};
  for (const raw of new Set(deck.cards.flatMap((card) => Object.values(card.values).flatMap(mediaRefs)))) {
    if (isAbsolute(raw)) continue; // a full address: the browser loads it (and caches images)
    const path = repoPathFromRawUrl(resolveUrl(raw, deckUrl), ref);
    const sha = path ? shas.get(path) : undefined;
    if (path && sha) found[path] = sha;
  }
  return found;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Reads the repo's decks into the store; drops decks deleted from the repo (unless the list was partial). */
export async function refreshRepo(ref: RepoRef): Promise<RefreshReport> {
  const { branch } = await deckLocation(ref, '');
  const pinned = { ...ref, branch };
  const { files, truncated } = await listTree(pinned);
  const shas = new Map(files.map((file) => [file.path, file.sha]));
  const prefix = repoPrefix(ref, branch);
  const stored = new Map(
    (await listDecks()).filter((loaded) => loaded.id.startsWith(prefix) && inFolder(ref, loaded.path)).map((loaded) => [loaded.path, loaded]),
  );
  const report: RefreshReport = { decks: [], skipped: [], fetched: 0, truncated };
  const candidates = files.filter((candidate) => isDeckCandidate(candidate.path));

  for (const [index, file] of candidates.entries()) {
    let loaded = stored.get(file.path);
    let readNow = false;
    stored.delete(file.path);
    if (file.size > MAX_DECK_BYTES) {
      report.skipped.push({ path: file.path, reason: `It is ${(file.size / 1_000_000).toFixed(1)} MB; decks can be up to 2 MB.`, kept: !!loaded });
      if (loaded) report.decks.push(loaded);
      continue;
    }
    if (!loaded || loaded.sha !== file.sha) {
      let read: { text: string; sha: string };
      try {
        read = await readText(pinned, file.path);
      } catch (error) {
        if (!(error instanceof RateLimitError)) throw error;
        // Keep everything not yet read as it is, and say when the rest can be read.
        report.limited = { resetAt: error.resetAt, unread: candidates.length - index };
        for (const rest of [loaded, ...stored.values()]) if (rest) report.decks.push(rest);
        return report;
      }
      report.fetched += 1;
      readNow = true;
      const result = parseDeck(read.text, file.path);
      if (!result.ok) {
        // A deck that no longer reads keeps its last good copy, flagged (council R8).
        report.skipped.push({ path: file.path, reason: result.errors[0].message, kept: !!loaded });
        if (loaded) report.decks.push(loaded);
        continue;
      }
      const { id, url } = await deckLocation(pinned, file.path);
      loaded = { id, repo: pinned, path: file.path, url, sha: read.sha, deck: result.deck, fetchedAt: new Date().toISOString() };
    }
    const media = mediaShas(loaded.deck, loaded.url, pinned, shas);
    if (readNow || !same(media, loaded.media ?? {})) {
      loaded = { ...loaded, media };
      await putDeck(loaded);
    }
    report.decks.push(loaded);
  }
  // Decks deleted from the repo since the last refresh; with a partial list, none is removed.
  if (!truncated) for (const gone of stored.values()) await removeDeck(gone.id);
  return report;
}

/** Removes a repo's decks from the device, when the Library forgets the repo. */
export async function forgetRepo(ref: RepoRef): Promise<void> {
  for (const loaded of await listDecks()) {
    const sameRepo = loaded.repo?.owner === ref.owner && loaded.repo.repo === ref.repo && (!ref.branch || loaded.repo.branch === ref.branch);
    if (sameRepo && inFolder(ref, loaded.path)) await removeDeck(loaded.id);
  }
}
