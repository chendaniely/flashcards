// The Library's refreshes, kept outside the page: one per entry, joined while it runs, stopped by
// Remove. A refresh being stopped is never joined, and its end can't touch a newer one's.
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RefreshReport } from './refresh';
import { forgetRefreshes, runRefresh, stopRefresh, useRefreshStatus } from './refreshes';

const REPORT: RefreshReport = { decks: [], skipped: [], fetched: 1, truncated: false };

/** A read that waits until finish(), then answers, or fails as an aborted refresh does. */
function heldRead() {
  let finish: () => void = () => {};
  const read = vi.fn(
    (signal: AbortSignal) =>
      new Promise<RefreshReport>((resolve, reject) => {
        finish = () => (signal.aborted ? reject(signal.reason) : resolve(REPORT));
      }),
  );
  return { read, finish: () => finish() };
}

beforeEach(() => {
  forgetRefreshes();
});

describe('runRefresh and stopRefresh', () => {
  it('rereview 4a New 1: a refresh started while a stopped one settles runs on its own, and keeps its status', async () => {
    const statuses = renderHook(() => useRefreshStatus());
    const old = heldRead();
    const thenOld = vi.fn(async () => undefined);
    void runRefresh('k', old.read, thenOld);
    const stopping = stopRefresh('k');

    // Remove waits for the old read; Add for the same entry starts a refresh of its own.
    const fresh = heldRead();
    const thenFresh = vi.fn(async () => undefined);
    const second = runRefresh('k', fresh.read, thenFresh);
    expect(fresh.read).toHaveBeenCalledTimes(1);

    await act(async () => {
      old.finish();
      await stopping;
    });
    expect(thenOld).not.toHaveBeenCalled();
    // The stopped refresh's end forgets neither the new one's status nor the new one itself.
    expect(statuses.result.current.k).toEqual({ busy: true });
    const joiner = vi.fn(async () => REPORT);
    void runRefresh('k', joiner, async () => undefined);
    expect(joiner).not.toHaveBeenCalled();

    await act(async () => {
      fresh.finish();
      await second;
    });
    expect(thenFresh).toHaveBeenCalledTimes(1);
    expect(statuses.result.current.k).toEqual({ busy: false, report: REPORT });
  });

  it('a refresh for an entry already refreshing joins it', async () => {
    const first = heldRead();
    const done = runRefresh('k', first.read, async () => undefined);
    const again = vi.fn(async () => REPORT);
    expect(runRefresh('k', again, async () => undefined)).toBe(done);
    expect(again).not.toHaveBeenCalled();
    first.finish();
    await done;
  });
});
