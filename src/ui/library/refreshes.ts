// The Library's refreshes, one per entry, kept outside the page: a refresh goes on while the learner
// is on another page, and the Library they come back to shows it busy, starts no second one beside
// it, and its Remove stops it (council reliability 5; wave 4a's Standards review, I2). Keyed by the
// entry's entryKey (src/github).
import { useSyncExternalStore } from 'react';
import { errorMessage } from './messages';
import type { RefreshReport } from './refresh';

/** What an entry's refresh is doing, or what the last one said. */
export type RefreshStatus = { busy: true } | { busy: false; report?: RefreshReport; error?: string };

interface Run {
  controller: AbortController;
  done: Promise<void>;
}

/** The refresh under way for each entry. */
const running = new Map<string, Run>();
/** The last refresh started for each entry, under way or not: a stopped one's end checks it. */
const latest = new Map<string, Run>();
let statuses: Readonly<Record<string, RefreshStatus>> = {};
const listeners = new Set<() => void>();

function setStatus(key: string, status: RefreshStatus | null): void {
  const others = Object.fromEntries(Object.entries(statuses).filter(([known]) => known !== key));
  statuses = status ? { ...others, [key]: status } : others;
  for (const listener of listeners) listener();
}

/**
 * Runs an entry's refresh: `read` with a signal that Remove (stopRefresh) can abort, then `then`,
 * unless it was stopped. While one runs, another for the same entry joins it instead of starting,
 * unless it is being stopped: an entry removed and added again gets a refresh of its own, whose
 * first step saves the list (rereview 4a, New 1).
 */
export function runRefresh(key: string, read: (signal: AbortSignal) => Promise<RefreshReport>, then: () => Promise<void>): Promise<void> {
  const under = running.get(key);
  if (under && !under.controller.signal.aborted) return under.done;
  const controller = new AbortController();
  setStatus(key, { busy: true });
  const run: Run = { controller, done: Promise.resolve() };
  run.done = (async () => {
    try {
      const report = await read(controller.signal);
      // Stopped as its read ended: it says nothing, so it can't cover a newer refresh's status.
      if (controller.signal.aborted) return;
      setStatus(key, { busy: false, report });
    } catch (error) {
      if (controller.signal.aborted) return; // Removed: stopRefresh forgets the status
      setStatus(key, { busy: false, error: errorMessage(error) });
    }
    await then();
  })().finally(() => {
    // A newer refresh of the entry may hold the key by now: only this one's own place is cleared.
    if (running.get(key) === run) running.delete(key);
  });
  running.set(key, run);
  latest.set(key, run);
  return run.done;
}

/**
 * Stops the entry's refresh, if one is under way, waits for it to settle, and forgets what it said,
 * unless the entry was added again meanwhile: the newer refresh's status stays.
 */
export async function stopRefresh(key: string): Promise<void> {
  const under = running.get(key);
  if (under) {
    under.controller.abort();
    await under.done.catch(() => undefined);
  }
  if (!under || latest.get(key) === under) setStatus(key, null);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Every entry's refresh status, kept across visits to the Library. */
export function useRefreshStatus(): Readonly<Record<string, RefreshStatus>> {
  return useSyncExternalStore(subscribe, () => statuses, () => statuses);
}

/** Tests: stops whatever is running and forgets every status. */
export function forgetRefreshes(): void {
  for (const under of running.values()) under.controller.abort();
  running.clear();
  latest.clear();
  statuses = {};
}
