import { APP_REPO, deckPathOf, deckRepoOf, entryKey, fileKey, listTree, MAX_FILE_BYTES, NotFoundError, readText, sameRepo, type RepoRef } from '../github';
import { confirmLog, getLog, isMine, listUnsaved, progressDeckIds, putLog, type CachedLog, type LoadedDeck, type LogStale } from '../store';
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

/** How many deck copies any refreshLogs on this page has changed so far (logRewrites). */
let rewritten = 0;

/**
 * How many times any refreshLogs on this page (Review's, the Library's, an Export's, a tick's) has
 * changed a deck's cached events or notes. A reader that keeps it beside a read of the logs knows,
 * when it has moved, that the read may be behind the cache, though its own refresh found nothing new
 * (the wave 4b standards review's I1). Other tabs' writes aren't counted.
 */
export function logRewrites(): number {
  return rewritten;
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
 * A deck with no copy has none to mark: never read already says so. A confirmed copy's check time is
 * written only once it has moved by an hour or more (CHECK_WRITE_GAP_MS).
 *
 * Returns `unchecked`, the ids of the decks it couldn't check, every one named whether or not its mark
 * was written: a deck with no copy, one already `changed`, and one whose mark the store refused are
 * named too, and every deck given when the store refused the "mine" answers (nothing is marked then).
 * A caller that exports one warns from this answer, not the record alone (the wave 4a standards
 * review's I1). And `changed`, the ids of
 * the decks whose cached events or notes it rewrote, what Review replays and names, so Review rebuilds
 * only for those (the Phase 2 end council's reliability 1). A stale mark or a check time alone isn't a
 * change. Each change is counted in logRewrites too. Never rejects.
 */
export async function refreshLogs(decks: DeckPlace[]): Promise<{ unchecked: string[]; changed: string[] }> {
  let groups: Awaited<ReturnType<typeof mineByBranch>>;
  try {
    groups = await mineByBranch(decks);
  } catch {
    // The store refused the "mine" answers: nothing is read, and the caller goes on (Task 9's review, standards M1).
    return { unchecked: decks.map((deck) => deck.id), changed: [] };
  }
  const unchecked: string[] = [];
  const changed: string[] = [];
  /** Writes a deck's copy (putLog), and notes the deck as changed when its events or notes are new to Review. */
  const write = async (deckId: string, cached: CachedLog | undefined, events: LogEvent[], sha: string | null, problems: LogNote[] = [], read?: Parameters<typeof putLog>[4]): Promise<void> => {
    await putLog(deckId, events, sha, problems, read);
    if (!rewrites(cached, sha, events, problems)) return;
    changed.push(deckId);
    rewritten += 1;
  };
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
          else await write(deck.id, cached, [], null);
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
          await write(deck.id, cached, cached?.events ?? [], cached?.sha ?? null, tooLarge, { readAt: cached?.readAt ?? null, checkedAt: cached?.checkedAt ?? null, stale: 'changed' });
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
        await write(deck.id, cached, events, read.sha, problems);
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
  return { unchecked, changed };
}

/**
 * True when writing `events`, `sha` and `problems` over `cached` changes what Review replays or names:
 * the notes differ, or the events may (a blob sha names its text, so the same sha is the same events).
 */
function rewrites(cached: CachedLog | undefined, sha: string | null, events: LogEvent[], problems: LogNote[]): boolean {
  const before = cached ?? neverRead();
  if (JSON.stringify(before.problems) !== JSON.stringify(problems)) return true;
  if (before.sha !== null && before.sha === sha) return false;
  return before.events.length > 0 || events.length > 0;
}

/**
 * How far a confirmed copy's check time must move before it is written again. The record holds the
 * whole log, and writing it back costs about 6 ms a deck on a desktop, 23 ms at a phone's speed, at a
 * year of history (phase end step 4's wave 4b probe, measuring wave 4a's concern 3). So "last checked"
 * is at most this much older than the last check, which fails safe (Phase 2 Q&A R32).
 */
const CHECK_WRITE_GAP_MS = 60 * 60 * 1000;

/**
 * A copy the tree showed to be the repo's log: no reason, checked at `now`, read when it was. Not
 * written when nothing would change but a check time less than CHECK_WRITE_GAP_MS on from the one kept
 * (a kept one ahead of the clock is written again). Written by confirmLog, only while the record is
 * still the copy read here, so a newer read another tab or refresh kept in between stays (the wave 4a
 * standards review's M1).
 */
async function confirm(deckId: string, cached: CachedLog, now: string): Promise<void> {
  const since = cached.checkedAt === null ? Number.NaN : Date.parse(now) - Date.parse(cached.checkedAt);
  if (cached.stale === false && since >= 0 && since < CHECK_WRITE_GAP_MS) return;
  await confirmLog(deckId, { sha: cached.sha, readAt: cached.readAt }, now);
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

/** What counts as the learner's for a deck (counted): the committed log that counts, null when none can, and its unsaved events. */
interface Counted {
  committed: CachedLog | null;
  unsaved: LogEvent[];
}

/** A cached log as never read, made afresh each time: what counts for a deck whose repo is ticked "mine" before any log of it is cached. */
const neverRead = (): CachedLog => ({ events: [], sha: null, problems: [], readAt: null, checkedAt: null, stale: false });

/**
 * What counts as the learner's for a deck, the one rule every reader here follows (S55; Task 9's review,
 * standards I1), decided once, as a pure function of one read of the device (the Phase 2 end council's
 * simplicity 2): while its repo is ticked "mine", its cached committed log (never read, when none is
 * cached) counts beside its unsaved events; otherwise no committed log counts, only its unsaved events,
 * so a log cached while the learner said "mine" never counts once they say it isn't.
 */
function counted(read: { mine: boolean; cached: CachedLog | undefined; unsaved: LogEvent[] }): Counted {
  return { committed: read.mine ? (read.cached ?? neverRead()) : null, unsaved: read.unsaved };
}

/**
 * One read of a deck on the device, as counted: the only place a reader here asks the "mine" answer and
 * the cache, which it reads only when it can count. Reads the device only, so it works offline.
 */
async function readCounted(deck: DeckPlace): Promise<Counted> {
  const mine = await logIsMine(deck);
  return counted({ mine, cached: mine ? await getLog(deck.id) : undefined, unsaved: await listUnsaved(deck.id) });
}

/** The learner's events: the committed log that counts merged with the unsaved events, or the unsaved events alone. */
function eventsOf({ committed, unsaved }: Counted): LogEvent[] {
  return committed === null ? unsaved : mergeLogs(committed.events, unsaved);
}

/** A deck id's events as the learner's, its deck on the device or not (export, and progress left behind): counted's rule, the repo read from the id. */
export async function loadReviewLog(deckId: string): Promise<LogEvent[]> {
  return eventsOf(await readCounted(placeOf(deckId)));
}

/**
 * Each deck's events for Review (and Phase 6's reminders), by counted's rule: for a deck whose log is
 * mine, its cached committed log merged with its unsaved events; for any other, its unsaved events
 * alone. Reads the device only, so it works offline.
 */
export async function loadReviewLogs(decks: DeckPlace[]): Promise<Map<string, LogEvent[]>> {
  const logs = new Map<string, LogEvent[]>();
  for (const deck of decks) logs.set(deck.id, eventsOf(await readCounted(deck)));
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

/** A deck's progress from what counts as the learner's: no merge of its events, so a grade's count stays cheap. */
function progressFrom({ committed, unsaved }: Counted): DeckProgressState {
  const log = committed ?? neverRead();
  const inLog = new Set(log.events.map(eventLine));
  return {
    mine: committed !== null,
    inRepo: log.events.filter((e) => e.event === 'review').length,
    kept: unsaved.filter((e) => e.event === 'review' && !inLog.has(eventLine(e))).length,
    problems: log.problems,
    readAt: log.readAt,
    checkedAt: log.checkedAt,
    stale: log.stale,
    current: committed !== null && log.readAt !== null && log.stale === false,
  };
}

/** A deck's progress: whether its log is mine, what the repo's log holds, what is kept on this device only, and whether the cached log is current. */
export async function progressOf(deck: DeckPlace): Promise<DeckProgressState> {
  return progressFrom(await readCounted(deck));
}

/**
 * progressOf and the learner's events (counted's rule) from one read of the device: the Library's line
 * needs both, and reads each deck's unsaved events and cached log once (final review, standards M1).
 */
export async function progressWithEvents(deck: DeckPlace): Promise<{ progress: DeckProgressState; events: LogEvent[] }> {
  const read = await readCounted(deck);
  return { progress: progressFrom(read), events: eventsOf(read) };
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

/** The most decks the Library lists under progress left behind; Settings' Export progress saves every deck's (the Phase 2 end council's security F1). */
export const MAX_LEFT_BEHIND = 1_000;

/**
 * Progress left behind: the reviews kept on this device only (progressOf's `kept`) for decks it no
 * longer has (removed, or gone from GitHub at a refresh), so the Library can offer to export them
 * (council R8). A committed log isn't left behind: it is in its repo, and one cached for a repo not
 * ticked was never the learner's (Task 9's review, standards I1). A deck with no review kept here
 * isn't listed. The first MAX_LEFT_BEHIND by id, and no deck's history is read past the last of them,
 * so a Library load's work is bounded however many decks a progress file named (the Phase 2 end
 * council's security F1).
 */
export async function orphanedProgress(decks: DeckPlace[]): Promise<{ deckId: string; reviews: number }[]> {
  const present = new Set(decks.map((deck) => deck.id));
  const orphans: { deckId: string; reviews: number }[] = [];
  for (const deckId of await progressDeckIds()) {
    if (orphans.length === MAX_LEFT_BEHIND) break;
    if (present.has(deckId)) continue;
    const { kept } = await progressOf(placeOf(deckId));
    if (kept > 0) orphans.push({ deckId, reviews: kept });
  }
  return orphans;
}
