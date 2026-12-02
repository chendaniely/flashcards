import type { Issue } from '../format';
import { APP_REPO, deckPathOf, deckRepoOf, entryKey, fileKey, listTree, MAX_FILE_BYTES, NotFoundError, readText, sameRepo, type RepoRef } from '../github';
import { getLog, isMine, listUnsaved, progressDeckIds, putLog, type LoadedDeck } from '../store';
import { eventLine, logPath, mergeLogs, readLog } from './log';
import type { LogEvent } from './types';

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
 * sha differs from the cached one. A log the tree no longer lists empties the cached copy; a deck
 * with none never had one cached. Lines this app can't read are kept with the record, the readable
 * events beside them (start council reliability 3: never all or nothing), the first 100 named and the
 * rest counted (readLog). A log over 10 MB is never read: the record keeps the copy read before and
 * names the log as too large (Phase 2 Q&A R17; Task 9's review, standards I3). Best effort: offline,
 * refused or out of requests, the cache stays as it was. Never reads a log that isn't mine (S55).
 */
export async function refreshLogs(decks: DeckPlace[]): Promise<void> {
  let groups: Awaited<ReturnType<typeof mineByBranch>>;
  try {
    groups = await mineByBranch(decks);
  } catch {
    return; // The store refused the "mine" answers: nothing is read, and the caller goes on (Task 9's review, standards M1).
  }
  for (const { repo, decks: group } of groups) {
    try {
      const { files, truncated } = await listTree(repo);
      const listed = new Map(files.map((file) => [file.path, file]));
      for (const deck of group) {
        const path = logPath(deck.path);
        const file = listed.get(path);
        const cached = await getLog(deck.id);
        if (file === undefined) {
          // Gone from GitHub (a partial list proves nothing): the cache follows the repo, a log named too large included.
          if (!truncated && cached !== undefined && (cached.sha !== null || cached.problems.length > 0)) await putLog(deck.id, [], null);
          continue;
        }
        if (cached?.sha === file.sha) continue;
        if (file.size > MAX_FILE_BYTES) {
          // Not read, by the tree's size (Phase 2 Q&A R17): a real log is about 60 bytes a review, so
          // 10 MB is years of daily study. The copy read before stays, with the log named.
          await putLog(deck.id, cached?.events ?? [], cached?.sha ?? null, [{ line: 0, message: `${path} is over 10 MB, the most this app reads, so it isn't read.` }]);
          continue;
        }
        let read: { text: string; sha: string };
        try {
          read = await readText(repo, path);
        } catch (error) {
          if (error instanceof NotFoundError) continue; // gone between the tree and the read
          throw error;
        }
        const { events, problems } = readLog(read.text);
        await putLog(deck.id, events, read.sha, problems);
      }
    } catch {
      // Offline, refused or out of requests: Review goes on with the cached copy.
    }
  }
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
}

/** A deck's progress: whether its log is mine, what the repo's log holds, and what is kept on this device only. */
export async function progressOf(deck: DeckPlace): Promise<DeckProgressState> {
  const mine = await logIsMine(deck);
  const cached = mine ? await getLog(deck.id) : undefined;
  const committed = cached?.events ?? [];
  const inLog = new Set(committed.map(eventLine));
  const kept = (await listUnsaved(deck.id)).filter((e) => e.event === 'review' && !inLog.has(eventLine(e))).length;
  return { mine, inRepo: committed.filter((e) => e.event === 'review').length, kept, problems: cached?.problems ?? [] };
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
