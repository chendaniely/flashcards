import type { Issue } from '../format';
import { APP_REPO, deckPathOf, deckRepoOf, entryKey, fileKey, listTree, MAX_FILE_BYTES, NotFoundError, readText, sameRepo, type RepoRef } from '../github';
import { getLog, isMine, listUnsaved, progressDeckIds, putLog, type LoadedDeck } from '../store';
import { eventLine, logPath, mergeLogs, readLog } from './log';
import type { LogEvent } from './types';
import { clearChecked } from './unchecked';

/** Where a deck is, all these functions need of it: a whole deck, or just its id, repo and path. */
export type DeckPlace = Pick<LoadedDeck, 'id' | 'repo' | 'path'>;

/**
 * Whether a deck's committed log is the learner's own history (spec, "Whose log counts"): its repo
 * is one the learner ticked "This repo's progress is mine" for in the Library, and isn't this app's
 * own. The answer is no until the learner says so, so a student studying someone else's public repo
 * never replays its owner's log (S55; Phase 2 Q&A, decided without Dan). Phase 7 confirms the answer
 * with the token's write access. Reads the device only.
 */
export async function logIsMine(deck: DeckPlace): Promise<boolean> {
  const repo = deck.repo;
  if (repo === null || sameRepo(repo, APP_REPO)) return false;
  return isMine(repo);
}

/** Groups decks whose log is mine by repo and branch: one tree each. */
async function mineByBranch(decks: DeckPlace[]): Promise<{ repo: RepoRef; decks: DeckPlace[] }[]> {
  const groups = new Map<string, { repo: RepoRef; decks: DeckPlace[] }>();
  for (const deck of decks) {
    if (deck.repo === null || !(await logIsMine(deck))) continue;
    const repo = { owner: deck.repo.owner, repo: deck.repo.repo, branch: deck.repo.branch };
    const key = entryKey(repo);
    groups.set(key, { repo, decks: [...(groups.get(key)?.decks ?? []), deck] });
  }
  return [...groups.values()];
}

/**
 * Reads the committed log beside each deck whose log is mine into the device's cache, with no token
 * (public repos; start council goal 2): one tree per repo and branch, then only the logs whose blob
 * sha differs from the cached one. A log a full tree doesn't list is cached as read with nothing in
 * it, so a copy that was never read can be told from a repo with no log (Phase 2 Q&A R20). Lines this
 * app can't read are kept with the record, the readable events beside them (start council reliability
 * 3: never all or nothing), the first 100 named and the rest counted (readLog). A log over 10 MB is
 * never read: the record keeps the copy read before and names the log as too large (Phase 2 Q&A R17;
 * Task 9's review, standards I3). Each record keeps when it was read, and is marked stale when the tree
 * shows a newer log than the copy and the app couldn't read it (over 10 MB, or the read failed, a 404
 * included), until a read (R20). Once a read fails for any other reason (offline, refused, out of
 * requests), the repo's later logs aren't read: each one the tree shows changed is marked stale
 * instead, while the loop's other rules still settle the rest, a log a full tree no longer lists
 * included (Task 9a's re-review, P12 and P13; Task 14's review, standards M1 and M2). Best effort: the
 * tree unreachable (offline, a 403 or 429 limit, a 404, a 5xx), the cache stays as it was. Never reads a
 * log that isn't mine (S55).
 *
 * Returns the ids of the decks it couldn't check: those of a repo whose tree it couldn't list, or whose
 * cache the store refused partway (every deck given when the store refused the "mine" answers). Their
 * copies stay as last read, so a caller that exports one says the log wasn't checked, with when it was
 * last read (R20; Task 14's review, standards I1). Every other deck given was checked, and loses its
 * mark of an Export that couldn't check it (clearChecked; Task 14's re-review, N1). Never rejects.
 */
export async function refreshLogs(decks: DeckPlace[]): Promise<string[]> {
  let groups: Awaited<ReturnType<typeof mineByBranch>>;
  try {
    groups = await mineByBranch(decks);
  } catch {
    // The store refused the "mine" answers: nothing is read, and the caller goes on (Task 9's review, standards M1).
    return decks.map((deck) => deck.id);
  }
  const unchecked: string[] = [];
  for (const { repo, decks: group } of groups) {
    let next = 0; // the first of the group's decks not yet settled
    try {
      const { files, truncated } = await listTree(repo);
      const listed = new Map(files.map((file) => [file.path, file]));
      // Set once a read fails other than by a 404: the rest are likely to fail too, and each try spends one
      // of 60 requests an hour, so each later changed log is marked stale rather than read.
      let failed = false;
      for (const [index, deck] of group.entries()) {
        next = index;
        const path = logPath(deck.path);
        const file = listed.get(path);
        const cached = await getLog(deck.id);
        if (file === undefined) {
          // Gone from GitHub, or never there (a partial list proves nothing): the cache follows the repo,
          // a log named too large included, as a read that found no log (R20).
          const readNone = cached !== undefined && cached.sha === null && cached.problems.length === 0 && !cached.stale && cached.readAt !== null;
          if (!truncated && !readNone) await putLog(deck.id, [], null);
          continue;
        }
        if (cached !== undefined && cached.sha === file.sha && !cached.stale && cached.readAt !== null) continue;
        if (file.size > MAX_FILE_BYTES) {
          // Not read, by the tree's size (Phase 2 Q&A R17): a real log is about 60 bytes a review, so
          // 10 MB is years of daily study. The copy read before stays, with the log named, and stale (R20).
          const tooLarge = [{ line: 0, message: `${path} is over 10 MB, the most this app reads, so it isn't read.` }];
          await putLog(deck.id, cached?.events ?? [], cached?.sha ?? null, tooLarge, { readAt: cached?.readAt ?? null, stale: true });
          continue;
        }
        // The tree shows a newer log than the copy. Not read after a failed read; else read, and if that
        // fails (a 404 too: gone since the tree, or not a file), the copy is stale, so its export says so
        // rather than offering itself as the file to commit in its place (R20).
        let read: { text: string; sha: string } | null = null;
        if (!failed) {
          try {
            read = await readText(repo, path);
          } catch (error) {
            if (!(error instanceof NotFoundError)) failed = true;
          }
        }
        if (read === null) {
          await markStale(deck.id, cached);
          continue;
        }
        const { events, problems } = readLog(read.text);
        await putLog(deck.id, events, read.sha, problems);
      }
      next = group.length;
    } catch {
      // The tree unreachable (offline, refused, out of requests, gone), or the store refusing: Review goes
      // on with the cached copy, and the decks not settled are named as not checked.
      unchecked.push(...group.slice(next).map((deck) => deck.id));
    }
  }
  clearChecked(decks.map((deck) => deck.id), unchecked);
  return unchecked;
}

/** Marks a cached copy stale: the tree shows a newer log the app didn't read (R20). A deck never read already warns, and a copy marked stays so. */
async function markStale(deckId: string, cached: Awaited<ReturnType<typeof getLog>>): Promise<void> {
  if (cached === undefined || cached.stale) return;
  await putLog(deckId, cached.events, cached.sha, cached.problems, { readAt: cached.readAt, stale: true });
}

/** A deck's place read from its store id alone: progress whose deck is no longer on the device has nothing else. */
function placeOf(deckId: string): DeckPlace {
  return { id: deckId, repo: deckRepoOf(deckId), path: deckPathOf(deckId) };
}

/**
 * The learner's events for a deck, the one rule every reader here follows: while its repo is ticked
 * "mine", its cached committed log merged with its unsaved events; otherwise its unsaved events
 * alone, so a log cached while the learner said "mine" never counts once they say it isn't (S55;
 * Task 9's review, standards I1).
 */
async function learnerEvents(deck: DeckPlace): Promise<LogEvent[]> {
  const unsaved = await listUnsaved(deck.id);
  if (!(await logIsMine(deck))) return unsaved;
  return mergeLogs((await getLog(deck.id))?.events ?? [], unsaved);
}

/** A deck id's events as the learner's, its deck on the device or not (export, and progress left behind): learnerEvents, the repo read from the id. */
export async function loadReviewLog(deckId: string): Promise<LogEvent[]> {
  return learnerEvents(placeOf(deckId));
}

/**
 * Each deck's events for Review (and Phase 6's reminders), by learnerEvents: for a deck whose log is
 * mine, its cached committed log merged with its unsaved events; for any other, its unsaved events
 * alone. Reads the device only, so it works offline.
 */
export async function loadReviewLogs(decks: DeckPlace[]): Promise<Map<string, LogEvent[]>> {
  const logs = new Map<string, LogEvent[]>();
  for (const deck of decks) logs.set(deck.id, await learnerEvents(deck));
  return logs;
}

/** A deck's progress as the device holds it (start council goal 1). */
export interface DeckProgressState {
  /** Its repo is ticked "This repo's progress is mine". */
  mine: boolean;
  /** Review events in the cached committed log: 0 unless mine. */
  inRepo: number;
  /** Review events kept on this device only: unsaved, and not already in the cached committed log. */
  kept: number;
  /** The cached committed log's lines this app can't read (reliability 3): none unless mine. */
  problems: Issue[];
  /** When the cached committed log was read from GitHub, an ISO time; null when it never was, or not mine (Phase 2 Q&A R20). */
  readAt: string | null;
  /**
   * The cached committed log is the repo's as last seen: read, and no newer log seen since that the app
   * couldn't read. Only then is the deck's export the file to commit in its log's place (R20). False
   * unless mine.
   */
  current: boolean;
}

/** One read of a deck's progress: its state, with the cached committed log (none unless mine) and the unsaved events it came from. */
async function readProgress(deck: DeckPlace): Promise<{ progress: DeckProgressState; committed: LogEvent[]; unsaved: LogEvent[] }> {
  const mine = await logIsMine(deck);
  const cached = mine ? await getLog(deck.id) : undefined;
  const committed = cached?.events ?? [];
  const inLog = new Set(committed.map(eventLine));
  const unsaved = await listUnsaved(deck.id);
  const kept = unsaved.filter((e) => e.event === 'review' && !inLog.has(eventLine(e))).length;
  const readAt = cached?.readAt ?? null;
  const current = cached !== undefined && readAt !== null && !cached.stale;
  const progress = { mine, inRepo: committed.filter((e) => e.event === 'review').length, kept, problems: cached?.problems ?? [], readAt, current };
  return { progress, committed, unsaved };
}

/** A deck's progress: whether its log is mine, what the repo's log holds, what is kept on this device only, and whether the cached log is current. */
export async function progressOf(deck: DeckPlace): Promise<DeckProgressState> {
  return (await readProgress(deck)).progress;
}

/**
 * progressOf and the learner's events (learnerEvents' rule) from one read of the device: the
 * Library's line needs both, and reads each deck's unsaved events and cached log once (final review,
 * standards M1).
 */
export async function progressWithEvents(deck: DeckPlace): Promise<{ progress: DeckProgressState; events: LogEvent[] }> {
  const { progress, committed, unsaved } = await readProgress(deck);
  return { progress, events: progress.mine ? mergeLogs(committed, unsaved) : unsaved };
}

/**
 * Decks whose logs would be one file (`ch3.txt` and `ch3.md` both log to `ch3.reviews.tsv`), by deck
 * id, with the other decks' paths (council R7). Review studies none of them until one is renamed.
 * This app's own decks and decks on this device only have no log beside them, so they never collide.
 */
export function logCollisions(decks: DeckPlace[]): Map<string, string[]> {
  const byLog = new Map<string, DeckPlace[]>();
  for (const deck of decks) {
    if (deck.repo === null || sameRepo(deck.repo, APP_REPO)) continue;
    const file = fileKey(deck.repo, deck.repo.branch ?? '', logPath(deck.path));
    byLog.set(file, [...(byLog.get(file) ?? []), deck]);
  }
  const collisions = new Map<string, string[]>();
  for (const sharing of byLog.values()) {
    if (sharing.length < 2) continue;
    for (const deck of sharing) collisions.set(deck.id, sharing.filter((other) => other !== deck).map((other) => other.path));
  }
  return collisions;
}

/**
 * Progress left behind: the reviews kept on this device only (progressOf's `kept`) for decks it no
 * longer has (removed, or gone from GitHub at a refresh), so the Library can offer to export them
 * (council R8). A committed log isn't left behind: it is in its repo, and one cached for a repo not
 * ticked was never the learner's (Task 9's review, standards I1). A deck with no review kept here
 * isn't listed.
 */
export async function orphanedProgress(decks: DeckPlace[]): Promise<{ deckId: string; reviews: number }[]> {
  const present = new Set(decks.map((deck) => deck.id));
  const orphans: { deckId: string; reviews: number }[] = [];
  for (const deckId of await progressDeckIds()) {
    if (present.has(deckId)) continue;
    const { kept } = await progressOf(placeOf(deckId));
    if (kept > 0) orphans.push({ deckId, reviews: kept });
  }
  return orphans;
}
