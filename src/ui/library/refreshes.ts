// The Library's refreshes, one per entry, kept outside the page: a refresh goes on while the learner
// is on another page, and the Library they come back to shows it busy, starts no second one beside
// it, and its Remove stops it (council reliability 5; wave 4a's Standards review, I2). Keyed by the
// entry's repoKey.
import { useSyncExternalStore } from 'react';
import { errorMessage } from './messages';
import type { RefreshReport } from './refresh';

/** What an entry's refresh is doing, or what the last one said. */
export type RefreshStatus = { busy: true } | { busy: false; report?: RefreshReport; error?: string };

const running = new Map<string, { controller: AbortController; done: Promise<void> }>();
let statuses: Readonly<Record<string, RefreshStatus>> = {};
const listeners = new Set<() => void>();

function setStatus(key: string, status: RefreshStatus | null): void {
  const others = Object.fromEntries(Object.entries(statuses).filter(([known]) => known !== key));
  statuses = status ? { ...others, [key]: status } : others;
  for (const listener of listeners) listener();
}

/**
 * Runs an entry's refresh: `read` with a signal that Remove (stopRefresh) can abort, then `then`,
 * unless it was stopped. While one runs, another for the same entry joins it instead of starting.
 */
export function runRefresh(key: string, read: (signal: AbortSignal) => Promise<RefreshReport>, then: () => Promise<void>): Promise<void> {
  const under = running.get(key);
  if (under) return under.done;
  const controller = new AbortController();
  setStatus(key, { busy: true });
  const done = (async () => {
    try {
      setStatus(key, { busy: false, report: await read(controller.signal) });
    } catch (error) {
      if (controller.signal.aborted) return; // Removed: stopRefresh forgets the status
      setStatus(key, { busy: false, error: errorMessage(error) });
    }
    await then();
  })().finally(() => running.delete(key));
  running.set(key, { controller, done });
  return done;
}

/** Stops the entry's refresh, if one is under way, waits for it to settle, and forgets what it said. */
export async function stopRefresh(key: string): Promise<void> {
  const under = running.get(key);
  if (under) {
    under.controller.abort();
    await under.done.catch(() => undefined);
  }
  setStatus(key, null);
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
  statuses = {};
}
