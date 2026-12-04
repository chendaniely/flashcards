import type { Issue } from '../format';
import { inRepo, repoKey, type RepoRef } from '../github';
import type { LogEvent, LogNote } from '../progress/types';
import { openDb, type LogStale } from './db';

// Reviews kept on the device, each deck's committed log as last read, and the repos the learner has
// said hold their own progress. Until sign-in (Phase 7) nothing here is committed: every review stays
// in `unsaved` for good, and a log is cached only for a repo answered "This repo's progress is mine",
// and forgotten when the answer goes back to no (S55: no other repo's log is ever read as the
// learner's; Task 9's review, standards I1).

/** Keeps one event for a deck on the device. */
export async function addUnsaved(deckId: string, e: LogEvent): Promise<void> {
  await (await openDb()).add('unsaved', { deckId, event: e });
}

/** Keeps a deck's events on the device in one write, in the order given: an import's, merged once a deck (Phase 2 Q&A R19). */
export async function addUnsavedEvents(deckId: string, events: LogEvent[]): Promise<void> {
  const tx = (await openDb()).transaction('unsaved', 'readwrite');
  // Every add is asked for at once, in order (ids rise as they are asked), and one that fails fails them all.
  await Promise.all([...events.map((e) => tx.store.add({ deckId, event: e })), tx.done]);
}

/** A deck's events kept on the device, in the order they were added. */
export async function listUnsaved(deckId: string): Promise<LogEvent[]> {
  const records = await (await openDb()).getAllFromIndex('unsaved', 'deckId', deckId);
  return records.sort((a, b) => (a.id ?? 0) - (b.id ?? 0)).map((r) => r.event);
}

/**
 * Every deck id the device holds progress for: events kept here, or a cached log. Both stores are read
 * in one transaction, begun before a newer version can close the connection, so its taking the
 * database midway fails nothing (Task 8's review, F2).
 */
export async function progressDeckIds(): Promise<string[]> {
  const tx = (await openDb()).transaction(['unsaved', 'logs']);
  const ids = new Set<string>();
  let cursor = await tx.objectStore('unsaved').index('deckId').openKeyCursor(null, 'nextunique');
  while (cursor) {
    ids.add(cursor.key);
    cursor = await cursor.continue();
  }
  for (const id of await tx.objectStore('logs').getAllKeys()) ids.add(id);
  await tx.done;
  return [...ids].sort();
}

/** A deck's cached committed log as getLog gives it: LogRecord, a record from before read as today's. */
export interface CachedLog {
  events: LogEvent[];
  sha: string | null;
  problems: LogNote[];
  readAt: string | null;
  checkedAt: string | null;
  stale: LogStale;
}

/**
 * Caches a deck's committed log: its readable events, its blob sha (null: no log committed yet) and
 * its notes, the lines it can't read or that it is too large (start council reliability 3). Only for
 * a log that is the learner's own, and only by refreshLogs. `read` says when it was read, now unless
 * given (null: never); when it was last found to be the repo's log, its read time unless given; and why
 * it may not be now, no reason unless given (Phase 2 Q&A R20; LogStale).
 */
export async function putLog(
  deckId: string,
  events: LogEvent[],
  sha: string | null,
  problems: LogNote[] = [],
  read: { readAt?: string | null; checkedAt?: string | null; stale?: LogStale } = {},
): Promise<void> {
  const readAt = read.readAt === undefined ? new Date().toISOString() : read.readAt;
  const checkedAt = read.checkedAt === undefined ? readAt : read.checkedAt;
  await (await openDb()).put('logs', { deckId, events, sha, problems, readAt, checkedAt, stale: read.stale ?? false });
}

/**
 * Writes a check of a deck's cached log: checked at `checkedAt`, no reason it may not be current. In
 * one transaction, and only while the record is the copy the caller read (`seen`: its sha and read
 * time) and no newer reason says the log changed, so a refresh that read the record before another
 * tab, or another refresh, kept a newer read never writes the older copy back as current (the wave 4a
 * standards review's M1). Leaves the events as stored. True when it wrote.
 */
export async function confirmLog(deckId: string, seen: { sha: string | null; readAt: string | null }, checkedAt: string): Promise<boolean> {
  const tx = (await openDb()).transaction('logs', 'readwrite');
  const record = await tx.store.get(deckId);
  const same = record !== undefined && record.sha === seen.sha && (record.readAt ?? null) === seen.readAt && record.stale !== 'changed' && record.stale !== true;
  if (same) await tx.store.put({ ...record, checkedAt, stale: false });
  await tx.done;
  return same;
}

/** A note as kept: a note from before the Phase 2 end has no kind, and its line 0 meant too large. */
function noteOf(problem: LogNote | Issue): LogNote {
  return 'kind' in problem ? problem : { kind: problem.line === 0 ? 'too-large' : 'unreadable', line: problem.line, message: problem.message };
}

/**
 * The committed log cached for a deck, if any: what putLog kept. A record from before R20 reads as never
 * read; one from before the Phase 2 end as last checked when it was read, a `true` stale as `changed`,
 * and its notes by noteOf.
 */
export async function getLog(deckId: string): Promise<CachedLog | undefined> {
  const record = await (await openDb()).get('logs', deckId);
  if (!record) return undefined;
  const readAt = record.readAt ?? null;
  return {
    events: record.events,
    sha: record.sha,
    problems: record.problems.map(noteOf),
    readAt,
    checkedAt: record.checkedAt === undefined ? readAt : record.checkedAt,
    stale: record.stale === true ? 'changed' : (record.stale ?? false),
  };
}

/** The repos answered "This repo's progress is mine", by repoKey; a record that isn't a list counts as none. */
async function mineKeys(): Promise<string[]> {
  const saved: unknown = await (await openDb()).get('meta', 'mine');
  return Array.isArray(saved) ? saved.filter((key): key is string => typeof key === 'string') : [];
}

/** Whether the learner has said this repo's progress is theirs, the repo named in any case (simplicity 2). No until asked. */
export async function isMine(ref: RepoRef): Promise<boolean> {
  return (await mineKeys()).includes(repoKey(ref));
}

/**
 * Keeps the learner's answer for a repo, by repoKey, so every spelling of it gets the same one. An
 * answer of no forgets the repo's cached logs, every branch and spelling, in the same transaction
 * (S55; Task 9's review, standards I1). A read already under way may cache a log again after it, but
 * none counts once the answer is no: every reader asks the answer (Task 9's re-review, N2). Reviews
 * kept on the device stay.
 */
export async function setMine(ref: RepoRef, mine: boolean): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(['meta', 'logs'], 'readwrite');
  const meta = tx.objectStore('meta');
  const saved: unknown = await meta.get('mine');
  const key = repoKey(ref);
  const others = Array.isArray(saved) ? saved.filter((k): k is string => typeof k === 'string' && k !== key) : [];
  await meta.put((mine ? [...others, key] : others).sort(), 'mine');
  if (!mine) {
    const logs = tx.objectStore('logs');
    for (const deckId of await logs.getAllKeys()) {
      if (inRepo(deckId, ref) !== null) await logs.delete(deckId);
    }
  }
  await tx.done;
}
