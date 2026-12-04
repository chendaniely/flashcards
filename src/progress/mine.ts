import { APP_REPO, deckPathOf, deckRepoOf, entryKey, fileKey, listTree, MAX_FILE_BYTES, NotFoundError, readText, sameRepo, type RepoRef } from '../github';
import { getLog, isMine, listUnsaved, progressDeckIds, putLog, type CachedLog, type LoadedDeck, type LogStale } from '../store';
import { eventLine, logPath, mergeLogs, readLog } from './log';
import type { LogEvent, LogNote } from './types';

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
 * never read: the record keeps the copy read before, with a `too-large` note (Phase 2 Q&A R17; Task 9's
 * review, standards I3). Never reads a log that isn't mine (S55).
 *
 * The one writer of why a copy may not be the repo's log (LogStale, kept on the device; the Phase 2
 * end council's simplicity 1):
 * - a copy the tree shows unchanged, or a log read now, is the repo's: no reason, checked now (a copy
 *   checked keeps its read time apart; Task 14's re-review, N3);
 * - `changed` when the tree shows a newer log than the copy and the app didn't read it: over 10 MB, or
 *   the read failed, a 404 included. Once a read fails for any other reason (offline, refused, out of
 *   requests), the repo's later changed logs aren't read but marked so too, while the loop's other
 *   rules still settle the rest, a log a full tree no longer lists included (Task 9a's re-review, P12
 *   and P13; Task 14's review, standards M1 and M2);
 * - `unreached` when the tree couldn't be listed (offline, a 403 or 429 limit, a 404, a 5xx) or the
 *   store refused partway: the decks not settled keep their copies, marked so unless already marked,
 *   since `changed` says more (R20; N1 after an app reload).
 * A deck with no copy has none to mark: never read already says so.
 *
 * Returns the ids of the decks it couldn't check: those marked `unreached`, or every deck given when the
 * store refused the "mine" answers (nothing is marked then). Never rejects.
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
      const now = new Date().toISOString();
      const listed = new Map(files.map((file) => [file.path, file]));
      // Set once a read fails other than by a 404: the rest are likely to fail too, and each try spends one
      // of 60 requests an hour, so each later changed log is marked changed rather than read.
      let failed = false;
      for (const [index, deck] of group.entries()) {
        next = index;
        const path = logPath(deck.path);
        const file = listed.get(path);
        const cached = await getLog(deck.id);
        if (file === undefined) {
          // A partial list proves nothing: the copy stays as it was.
          if (truncated) continue;
          // Gone from GitHub, or never there: the cache follows the repo, a log named too large included, as
          // a read that found no log (R20); a copy that already is one is checked now.
          const readNone = cached !== undefined && cached.sha === null && cached.problems.length === 0 && cached.stale !== 'changed' && cached.readAt !== null;
          if (readNone) await confirm(deck.id, cached, now);
          else await putLog(deck.id, [], null);
          continue;
        }
        if (cached !== undefined && cached.sha === file.sha && cached.stale !== 'changed' && cached.readAt !== null) {
          await confirm(deck.id, cached, now);
          continue;
        }
        if (file.size > MAX_FILE_BYTES) {
          // Not read, by the tree's size (Phase 2 Q&A R17): a real log is about 60 bytes a review, so
          // 10 MB is years of daily study. The copy read before stays, with the log named, and changed (R20).
          const tooLarge: LogNote[] = [{ kind: 'too-large', line: 0, message: `${path} is over 10 MB, the most this app reads, so it isn't read.` }];
          await putLog(deck.id, cached?.events ?? [], cached?.sha ?? null, tooLarge, { readAt: cached?.readAt ?? null, checkedAt: cached?.checkedAt ?? null, stale: 'changed' });
          continue;
        }
        // The tree shows a newer log than the copy. Not read after a failed read; else read, and if that
        // fails (a 404 too: gone since the tree, or not a file), the copy is marked changed, so its export
        // says so rather than offering itself as the file to commit in its place (R20).
        let read: { text: string; sha: string } | null = null;
        if (!failed) {
          try {
            read = await readText(repo, path);
          } catch (error) {
            if (!(error instanceof NotFoundError)) failed = true;
          }
        }
        if (read === null) {
          await mark(deck.id, cached, 'changed');
          continue;
        }
        const { events, problems } = readLog(read.text);
        await putLog(deck.id, events, read.sha, problems);
      }
      next = group.length;
    } catch {
      // The tree unreachable (offline, refused, out of requests, gone), or the store refusing: Review goes
      // on with the cached copy, and each deck not settled is marked as not checked, best effort, since the
      // store may be what failed.
      for (const deck of group.slice(next)) {
        unchecked.push(deck.id);
        await getLog(deck.id).then((cached) => mark(deck.id, cached, 'unreached')).catch(() => undefined);
      }
    }
  }
  return unchecked;
}

/** A copy the tree showed to be the repo's log: no reason, checked at `now`, read when it was. */
async function confirm(deckId: string, cached: CachedLog, now: string): Promise<void> {
  await putLog(deckId, cached.events, cached.sha, cached.problems, { readAt: cached.readAt, checkedAt: now, stale: false });
}

/**
 * Marks why a cached copy may not be the repo's log (R20), its events, read and check times kept. A deck
 * never read already warns, so it has no record to mark; `changed` is never weakened to `unreached`.
 */
async function mark(deckId: string, cached: CachedLog | undefined, stale: 'changed' | 'unreached'): Promise<void> {
  if (cached === undefined || cached.stale === stale || cached.stale === 'changed') return;
  await putLog(deckId, cached.events, cached.sha, cached.problems, { readAt: cached.readAt, checkedAt: cached.checkedAt, stale });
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
  /** The cached committed log's notes, the lines this app can't read or that it is too large (reliability 3): none unless mine. */
  problems: LogNote[];
  /** When the cached committed log was read from GitHub, an ISO time; null when it never was, or not mine (Phase 2 Q&A R20). */
  readAt: string | null;
  /** When a refresh last found the cached committed log to be the repo's, an ISO time; null when none has, or not mine (Task 14's re-review, N3). */
  checkedAt: string | null;
  /** Why the cached committed log may not be the repo's now, as refreshLogs kept it (LogStale): false unless mine. */
  stale: LogStale;
  /**
   * The cached committed log is the repo's as last checked: read, and no reason kept that it may not be.
   * Only then is the deck's export the file to commit in its log's place (R20). False unless mine.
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
  const stale = cached?.stale ?? false;
  const current = cached !== undefined && readAt !== null && stale === false;
  const progress = {
    mine,
    inRepo: committed.filter((e) => e.event === 'review').length,
    kept,
    problems: cached?.problems ?? [],
    readAt,
    checkedAt: cached?.checkedAt ?? null,
    stale,
    current,
  };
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
