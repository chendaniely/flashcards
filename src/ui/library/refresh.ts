// Refresh: reads a repo's deck files into the store, fetching only files whose git SHA changed
// since last time ("Refresh fetches what changed"). Media is not fetched here: each deck records
// the SHAs of the media files it names, and a card fetches one the first time it shows it
// (council G8). The hourly limit stops a refresh partway, keeping what it read.
import { formatOf, parseDeck, type Deck } from '../../format';
import { FileTooLargeError, listTree, NotFoundError, RateLimitError, readText, repoPathFromRawUrl, StatusError, type RepoRef } from '../../github';
import { mediaRefs, resolveUrl } from '../../render/classify';
import { forgetMedia, forgetSkipped, getSkipped, listDecks, putDeck, removeDeck, saveSkipped, type LoadedDeck } from '../../store';
import { covers, deckLocation, inFolder, repoPrefix } from './location';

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

/** The blob SHA of each media file the deck names inside its own repo and branch, relative or a full raw link, by repo path. */
export function mediaShas(deck: Deck, deckUrl: string, ref: RepoRef & { branch: string }, shas: Map<string, string>): Record<string, string> {
  const found: Record<string, string> = {};
  for (const raw of new Set(deck.cards.flatMap((card) => Object.values(card.values).flatMap(mediaRefs)))) {
    const path = repoPathFromRawUrl(resolveUrl(raw, deckUrl), ref);
    const sha = path ? shas.get(path) : undefined;
    if (path && sha) found[path] = sha;
  }
  return found;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * True for a read failure that is the file's own: GitHub has nothing there, or it isn't a file
 * (a link, a submodule), it is too large, GitHub refused it with another 4xx, or its answer won't
 * decode (not JSON, or base64 that isn't). Anything else, GitHub failing (5xx) or refusing (401,
 * 403, 429), the network or a timeout, isn't about this file, and every file after it would fail
 * the same way.
 */
function fileOwnFailure(error: unknown): boolean {
  if (error instanceof NotFoundError || error instanceof FileTooLargeError) return true;
  if (error instanceof StatusError) return error.status >= 400 && error.status < 500 && ![401, 403, 429].includes(error.status);
  // atob's DOMException is checked by name: a test environment and the browser have their own class.
  if ((error as { name?: unknown } | null)?.name === 'InvalidCharacterError') return true;
  return error instanceof Error && error.cause instanceof SyntaxError;
}

/**
 * Reads the repo's decks into the store; drops decks deleted from the repo (unless the list was
 * partial). Once `signal` aborts (the Library removed the repo), it rejects before its next read or
 * write, so nothing it reads comes back after the repo is forgotten (council reliability 5).
 */
export async function refreshRepo(ref: RepoRef, signal?: AbortSignal): Promise<RefreshReport> {
  const stopIfAborted = () => signal?.throwIfAborted();
  const { branch } = await deckLocation(ref, '');
  const pinned = { ...ref, branch };
  // The whole branch, one request: a deck's media may sit beside its folder ("../shared/x.mp3").
  const { files, truncated } = await listTree({ ...pinned, folder: undefined });
  const shas = new Map(files.map((file) => [file.path, file.sha]));
  const prefix = repoPrefix(ref, branch);
  const stored = new Map(
    (await listDecks()).filter((loaded) => loaded.id.startsWith(prefix) && inFolder(ref, loaded.path)).map((loaded) => [loaded.path, loaded]),
  );
  const report: RefreshReport = { decks: [], skipped: [], fetched: 0, truncated };
  const candidates = files.filter((candidate) => isDeckCandidate(candidate.path) && inFolder(ref, candidate.path));
  const memos = await getSkipped(prefix);
  const before = JSON.stringify(memos);
  const remember = () => {
    stopIfAborted();
    return JSON.stringify(memos) === before ? Promise.resolve() : saveSkipped(prefix, memos);
  };

  for (const [index, file] of candidates.entries()) {
    stopIfAborted();
    let loaded = stored.get(file.path);
    let readNow = false;
    stored.delete(file.path);
    if (file.size > MAX_DECK_BYTES) {
      const reason = Number.isFinite(file.size) ? `It is ${(file.size / 1_000_000).toFixed(1)} MB; decks can be up to 2 MB.` : "GitHub didn't say how large it is, and decks can be up to 2 MB.";
      report.skipped.push({ path: file.path, reason, kept: !!loaded });
      if (loaded) report.decks.push(loaded);
      continue;
    }
    if (!loaded || loaded.sha !== file.sha) {
      const memo = memos[file.path];
      if (memo?.sha === file.sha) {
        // Already read at this SHA and found not to be a deck: say so again without fetching.
        report.skipped.push({ path: file.path, reason: memo.reason, kept: !!loaded });
        if (loaded) report.decks.push(loaded);
        continue;
      }
      let read: { text: string; sha: string };
      try {
        read = await readText(pinned, file.path);
      } catch (error) {
        if (error instanceof RateLimitError) {
          // Keep everything not yet read as it is, and say when the rest can be read.
          report.limited = { resetAt: error.resetAt, unread: candidates.length - index };
          for (const rest of [loaded, ...stored.values()]) if (rest) report.decks.push(rest);
          await remember();
          return report;
        }
        // GitHub failing or refusing, the connection, or Remove: the refresh stops here, once, keeping
        // what it stored, rather than spending a request on every file left (wave 4a's review, M1).
        if (!fileOwnFailure(error) || signal?.aborted) throw error;
        // This file only: it is skipped with the reason, read again next time, and the rest carry on
        // (council reliability 13).
        report.skipped.push({ path: file.path, reason: `Couldn't read it: ${error instanceof Error ? error.message : String(error)}`, kept: !!loaded });
        if (loaded) report.decks.push(loaded);
        continue;
      }
      report.fetched += 1;
      readNow = true;
      let result: ReturnType<typeof parseDeck>;
      try {
        result = parseDeck(read.text, file.path);
      } catch (error) {
        // A reader that throws is a bug: the file is skipped, not remembered, so a fixed app reads it again.
        report.skipped.push({ path: file.path, reason: `Couldn't read it as a deck: ${error instanceof Error ? error.message : String(error)}`, kept: !!loaded });
        if (loaded) report.decks.push(loaded);
        continue;
      }
      if (!result.ok) {
        memos[file.path] = { sha: read.sha, reason: result.errors[0].message };
        // A deck that no longer reads keeps its last good copy, flagged (council R8).
        report.skipped.push({ path: file.path, reason: result.errors[0].message, kept: !!loaded });
        if (loaded) report.decks.push(loaded);
        continue;
      }
      delete memos[file.path];
      const { id, url } = await deckLocation(pinned, file.path);
      loaded = { id, repo: pinned, path: file.path, url, sha: read.sha, deck: result.deck, flagged: result.flagged, fetchedAt: new Date().toISOString() };
    }
    const media = mediaShas(loaded.deck, loaded.url, pinned, shas);
    if (readNow || !same(media, loaded.media ?? {})) {
      loaded = { ...loaded, media };
      stopIfAborted();
      await putDeck(loaded);
    }
    report.decks.push(loaded);
  }
  // Decks deleted from the repo since the last refresh; with a partial list, none is removed.
  if (!truncated) {
    for (const gone of stored.values()) {
      stopIfAborted();
      await removeDeck(gone.id);
    }
    const listed = new Set(candidates.map((candidate) => candidate.path));
    for (const path of Object.keys(memos)) if (!listed.has(path) && inFolder(ref, path)) delete memos[path];
  }
  await remember();
  return report;
}

/**
 * Removes a repo's decks from the device when the Library forgets the entry, except those one of the
 * `remaining` entries covers (the same repo with another folder, say). The repo's media (by key
 * range) and skipped-file memos go too, unless a remaining entry names the same repo (council
 * reliability 5, 6).
 */
export async function forgetRepo(ref: RepoRef, remaining: RepoRef[] = []): Promise<void> {
  for (const loaded of await listDecks()) {
    if (covers(ref, loaded) && !remaining.some((other) => covers(other, loaded))) await removeDeck(loaded.id);
  }
  if (remaining.some((other) => other.owner === ref.owner && other.repo === ref.repo)) return;
  await forgetMedia(ref);
  await forgetSkipped(ref.owner, ref.repo);
}
