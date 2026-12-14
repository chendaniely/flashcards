// Refresh: reads a repo's deck files into the store, fetching only files whose git SHA changed
// since last time ("Refresh fetches what changed"). Media is not fetched here: each deck records
// the SHAs of the media files it names, and a card fetches one the first time it shows it
// (council G8). The hourly limit stops a refresh partway, keeping what it read.
import { formatOf, mediaRefs, parseDeck, resolveUrl, type Deck } from '../../format';
import { deckId, deckPathOf, defaultBranch, FileTooLargeError, inRepo, listTree, mediaKey, NotFoundError, RateLimitError, readText, repoPathFromRawUrl, repoPrefix, sameRepo, StatusError, type RepoRef } from '../../github';
import { readLog } from '../../progress';
import { clearRemoval, forgetMedia, forgetSkipped, getDeck, getSkipped, listDeckIds, listRemovals, listRepos, pruneMedia, putDeck, removeDeck, saveSkipped, type LoadedDeck } from '../../store';
import { covers, deckLocation, inFolder } from './location';

export interface SkippedFile {
  path: string;
  reason: string;
  /** True when an earlier, readable copy of this deck stays on the device (council R8). */
  kept?: boolean;
}

/** What a refresh did, for the Library to say. The decks it read are in the store, which is what the Library shows (simplicity 5). */
export interface RefreshReport {
  skipped: SkippedFile[];
  /** Deck files read again because their SHA changed (or were new). */
  fetched: number;
  /** Set when GitHub's hourly limit stopped the refresh: when it resets, and how many deck files are left to read. */
  limited?: { resetAt: Date; unread: number };
  /** GitHub listed only part of a very large repo: no deck was removed (council R19). */
  truncated: boolean;
  /**
   * Set when a whole repo's refresh would newly read more than LARGE_REPO_BYTES of deck files (those
   * not stored yet, each MAX_DECK_BYTES or less, not remembered as no deck): `files` and `bytes` are
   * theirs. Nothing was read, and the Library suggests a folder, or Read them all (phase 1 end
   * council, reliability 7; standards I1).
   */
  large?: { files: number; bytes: number };
}

/** What a refresh may be told: `all` reads a large repo whole. */
export interface RefreshOptions {
  all?: boolean;
}

/** Deck files larger than this are skipped, with the reason (council S16). */
export const MAX_DECK_BYTES = 2_000_000;
/**
 * Past this many bytes of deck files still to read, a whole repo's refresh asks for a folder before
 * reading: a parsed deck can take tens of MB (reliability 7). Bytes only, not a file count, so a
 * vocab repo of many small chapters reads at once (start council simplicity 5).
 */
export const LARGE_REPO_BYTES = 10_000_000;

/** A file the Library tries to read as a deck: a deck extension, and not a review log. */
export function isDeckCandidate(path: string): boolean {
  return formatOf(path) !== null && !path.endsWith('.reviews.tsv');
}

/**
 * Why a refresh lists a repo's Excel workbook as skipped, unread: decks in repos stay plain text, and a
 * refresh never parses a spreadsheet (Dan, phase 3 Q&A item 2). It says the two ways to a deck file,
 * the one that keeps the deck's settings first (ruling R12).
 */
export const WORKBOOK_SKIPPED =
  "An Excel workbook isn't read from a repo. Open it on the Import / Export page, download its deck file for your repo, and commit that, which keeps its settings (its key, speech and name); or save it as CSV UTF-8 and commit that, though only its cards sheet is saved, so the settings are lost.";

/** The same, for a spreadsheet Import can't read (.xls, .xlsm, .ods, .numbers): to .xlsx or CSV first (Task 8a's review, S-M3). */
export const SPREADSHEET_SKIPPED =
  "A spreadsheet in this format isn't read from a repo, and Import reads only .xlsx and CSV. Save it as .xlsx or CSV UTF-8, then open it on the Import / Export page, download its deck file for your repo, and commit that.";

/** Why a repo file is listed as skipped without being read, when it is a spreadsheet; undefined for any other file. */
function spreadsheetReason(path: string): string | undefined {
  if (/\.xlsx$/i.test(path)) return WORKBOOK_SKIPPED;
  return /\.(xls|xlsm|ods|numbers)$/i.test(path) ? SPREADSHEET_SKIPPED : undefined;
}

/**
 * Why a file that didn't read as a deck was skipped, when it is a review log saved under another name:
 * `words.reviews (1).tsv`, as a browser names a second download, or `words.reviews-2.tsv`, is one
 * with a readable event, and the name it needs is `words.reviews.tsv` beside it (the Phase 2 end
 * council's goal fit 4). Null for any other file, whose parse error stays its reason.
 */
function renamedLogReason(path: string, text: string): string | null {
  const named = /^(.*\/)?([^/]+)\.reviews[^/]+\.tsv$/i.exec(path);
  if (named === null || readLog(text).events.length === 0) return null;
  return `This is a review log saved under another name, so it isn't read: name it ${named[1] ?? ''}${named[2]}.reviews.tsv, beside its deck, for the app to read it as that deck's log.`;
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
 * write, so nothing it reads comes back after the repo is forgotten (council reliability 5). A
 * whole repo too large to read unasked reads nothing (`large`), unless `opts.all`; a full refresh
 * that changed a deck prunes the repo's media no deck names (pruneRepo).
 */
export async function refreshRepo(ref: RepoRef, signal?: AbortSignal, opts: RefreshOptions = {}): Promise<RefreshReport> {
  const stopIfAborted = () => signal?.throwIfAborted();
  const branch = ref.branch ?? (await defaultBranch(ref));
  const pinned = { ...ref, branch };
  // The whole branch, one request: a deck's media may sit beside its folder ("../shared/x.mp3").
  const { files, truncated } = await listTree({ ...pinned, folder: undefined });
  const shas = new Map(files.map((file) => [file.path, file.sha]));
  const prefix = repoPrefix(ref, branch);
  // The entry's decks by id, read one at a time as their files come up: never every deck on the
  // device, nor all of this repo's at once (start council reliability 6).
  const stored = new Set((await listDeckIds(prefix)).filter((id) => inFolder(ref, deckPathOf(id))));
  const report: RefreshReport = { skipped: [], fetched: 0, truncated };
  const candidates = files.filter((candidate) => isDeckCandidate(candidate.path) && inFolder(ref, candidate.path));
  const memos = await getSkipped(prefix);
  // A whole repo whose deck files not yet on the device come to many MB (a course repo's data, say)
  // asks for a folder before reading any (reliability 7). Only what this refresh would newly read
  // counts: not a deck stored already, by this entry or another, nor a file it would skip unread,
  // over MAX_DECK_BYTES or remembered at its SHA as no deck (standards I1).
  const fresh = candidates.filter((file) => file.size <= MAX_DECK_BYTES && !stored.has(deckId(ref, branch, file.path)) && memos[file.path]?.sha !== file.sha);
  const bytes = fresh.reduce((sum, file) => sum + file.size, 0);
  // A spreadsheet is listed, never read, so a learner sees why it isn't a deck here (Dan, phase 3 Q&A item 2),
  // in the refresh that asks for a folder first too.
  for (const file of files) {
    const reason = inFolder(ref, file.path) ? spreadsheetReason(file.path) : undefined;
    if (reason) report.skipped.push({ path: file.path, reason });
  }
  if (!opts.all && !ref.folder && bytes > LARGE_REPO_BYTES) {
    return { ...report, large: { files: fresh.length, bytes } };
  }
  // Whether this refresh wrote or deleted a deck: only then can media have lost its last deck.
  let changed = false;
  const before = JSON.stringify(memos);
  const remember = () => {
    stopIfAborted();
    return JSON.stringify(memos) === before ? Promise.resolve() : saveSkipped(prefix, memos);
  };

  for (const [index, file] of candidates.entries()) {
    stopIfAborted();
    const id = deckId(ref, branch, file.path);
    let loaded = stored.has(id) ? await getDeck(id) : undefined;
    let readNow = false;
    stored.delete(id);
    if (file.size > MAX_DECK_BYTES) {
      const reason = Number.isFinite(file.size) ? `It is ${(file.size / 1_000_000).toFixed(1)} MB; decks can be up to 2 MB.` : "GitHub didn't say how large it is, and decks can be up to 2 MB.";
      report.skipped.push({ path: file.path, reason, kept: !!loaded });
      continue;
    }
    if (!loaded || loaded.sha !== file.sha) {
      const memo = memos[file.path];
      if (memo?.sha === file.sha) {
        // Already read at this SHA and found not to be a deck: say so again without fetching.
        report.skipped.push({ path: file.path, reason: memo.reason, kept: !!loaded });
        continue;
      }
      let read: { text: string; sha: string };
      try {
        read = await readText(pinned, file.path);
      } catch (error) {
        if (error instanceof RateLimitError) {
          // Keep everything not yet read as it is, and say when the rest can be read.
          report.limited = { resetAt: error.resetAt, unread: candidates.length - index };
          await remember();
          return report;
        }
        // GitHub failing or refusing, the connection, or Remove: the refresh stops here, once, keeping
        // what it stored, rather than spending a request on every file left (wave 4a's review, M1).
        if (!fileOwnFailure(error) || signal?.aborted) throw error;
        // This file only: it is skipped with the reason, read again next time, and the rest carry on
        // (council reliability 13).
        report.skipped.push({ path: file.path, reason: `Couldn't read it: ${error instanceof Error ? error.message : String(error)}`, kept: !!loaded });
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
        continue;
      }
      if (!result.ok) {
        const reason = renamedLogReason(file.path, read.text) ?? result.errors[0].message;
        memos[file.path] = { sha: read.sha, reason };
        // A deck that no longer reads keeps its last good copy, flagged (council R8).
        report.skipped.push({ path: file.path, reason, kept: !!loaded });
        continue;
      }
      delete memos[file.path];
      const { id, url } = await deckLocation(pinned, file.path);
      loaded = { id, repo: pinned, path: file.path, url, sha: read.sha, deck: result.deck, flagged: result.flagged, fetchedAt: new Date().toISOString() };
    }
    const media = mediaShas(loaded.deck, loaded.url, pinned, shas);
    if (readNow || !same(media, loaded.media ?? {})) {
      stopIfAborted();
      await putDeck({ ...loaded, media });
      changed = true;
    }
  }
  // Decks deleted from the repo since the last refresh; with a partial list, none is removed.
  if (!truncated) {
    for (const gone of stored) {
      stopIfAborted();
      await removeDeck(gone);
      changed = true;
    }
    const listed = new Set(candidates.map((candidate) => candidate.path));
    for (const path of Object.keys(memos)) if (!listed.has(path) && inFolder(ref, path)) delete memos[path];
    if (changed) await pruneRepo(ref, stopIfAborted);
  }
  await remember();
  return report;
}

/**
 * After a full refresh that wrote or deleted a deck (reliability 6): the repo's media that no deck
 * the device keeps names goes, on every branch, so old copies of changed files stop piling up; a
 * file kept under no SHA stays. The repo's decks are read one at a time for the media they name.
 * The decks of a renamed default branch stay until the entry is removed (start council simplicity
 * 4: the spec's Later, S68).
 */
async function pruneRepo(ref: RepoRef, stopIfAborted: () => void): Promise<void> {
  const named = new Set<string>();
  for (const id of await listDeckIds()) {
    if (inRepo(id, ref) === null) continue;
    const loaded = await getDeck(id);
    if (!loaded?.repo) continue;
    for (const [path, sha] of Object.entries(loaded.media ?? {})) named.add(mediaKey(loaded.repo, path, sha));
  }
  stopIfAborted();
  await pruneMedia(ref, named);
}

/**
 * The stored decks an entry covers, each as its id, repo and path, read from the ids alone: no deck
 * is loaded (start council reliability 6). The repo is the entry's, in its spelling, with the deck's
 * branch.
 */
export async function placesOf(ref: RepoRef): Promise<Pick<LoadedDeck, 'id' | 'repo' | 'path'>[]> {
  const places: Pick<LoadedDeck, 'id' | 'repo' | 'path'>[] = [];
  for (const id of await listDeckIds()) {
    const place = inRepo(id, ref);
    if (place === null) continue;
    const found = { id, repo: { owner: ref.owner, repo: ref.repo, branch: place.branch }, path: place.path };
    if (covers(ref, found)) places.push(found);
  }
  return places;
}

/**
 * Removes a repo's decks from the device when the Library forgets the entry, except those one of the
 * `remaining` entries covers (the same repo with another folder, say). The repo's media (by key
 * range) and skipped-file memos go too, unless a remaining entry names the same repo, in any case
 * (council reliability 5, 6).
 */
export async function forgetRepo(ref: RepoRef, remaining: RepoRef[] = []): Promise<void> {
  for (const place of await placesOf(ref)) {
    if (!remaining.some((other) => covers(other, place))) await removeDeck(place.id);
  }
  if (remaining.some((other) => sameRepo(other, ref))) return;
  await forgetMedia(ref);
  await forgetSkipped(ref);
}

/**
 * Finishes each Remove the app closed during (rereview 4a, Minor 2): an entry marked in the saved list
 * when its Remove began loses the decks it covers that no listed entry covers, and its repo's media and
 * memos unless a listed entry names the repo (forgetRepo); then its mark goes. Removal-based: a repo
 * deck that no entry covers and no mark names stays (Phase 5's editor can save a new deck to a repo the
 * Library doesn't list). While the record holds an element the app can't read, which might cover a
 * mark's decks, listRemovals gives no mark, so it finishes nothing (standards M2). It
 * reads deck ids only, never a deck (start council reliability 6). Returns the Removes it finished.
 */
export async function finishRemovals(): Promise<number> {
  const marks = await listRemovals();
  if (marks.length === 0) return 0;
  const entries = await listRepos();
  for (const mark of marks) {
    await forgetRepo(mark, entries);
    await clearRemoval(mark);
  }
  return marks.length;
}
