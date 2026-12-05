// The work a learner's history costs, counted, never timed (final review, standards M1, raised to
// Important: Dan studies on phones). With 10 decks × 30 cards × a year of history: a queue build
// replays each deck at most once; Review's start, when the background refresh finds nothing changed,
// replays each deck once in all (the Phase 2 end council's reliability 1); a Library load reads each
// deck's history once, shared by its rows, with no FSRS replay at all; and a grade reads only the
// graded deck's history again. The counts don't depend on the history's size, so it is smaller than
// before (the end council's simplicity 13), and the long waits are on the work counted, never a clock
// (reliability 6): until().
import { act, getConfig, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Deck } from '../../format';
import { logPath, schedulerFor, type LogEvent } from '../../progress';
import { DEFAULT_SETTINGS, putDeck, putLog, resetDb, saveRepos, setMine, type LoadedDeck } from '../../store';
import { FakeGitHub } from '../../test/fake-github';
import { App } from '../App';
import { forgetRefreshes } from '../library/refreshes';
import { useReview } from '../study/useReview';

// The work, by deck: replays and "no longer matches" counts by the deck their events are from, and
// the store's reads of a deck's unsaved events and cached log by deck id; and the reads of every
// deck's logs for a queue, and what each background refresh found. Each passes through.
const work = vi.hoisted(() => {
  const counts = { replays: new Map<string, number>(), unmatched: new Map<string, number>(), reads: [] as string[], loads: 0, refreshed: [] as unknown[] };
  /** The waits pending: each settles once its condition holds (until). */
  const waiting: { done: () => boolean; settle: () => void }[] = [];
  /** Settles each wait whose condition now holds: run after every piece of work the mocks count. */
  const tick = () => {
    for (const wait of [...waiting]) {
      if (!wait.done()) continue;
      waiting.splice(waiting.indexOf(wait), 1);
      wait.settle();
    }
  };
  /** The deck a history is from: its keys are "d<deck>c<card>". */
  const tally = (into: Map<string, number>, events: { key: string }[]) => {
    const deck = events[0]?.key.split('c')[0];
    if (deck !== undefined) into.set(deck, (into.get(deck) ?? 0) + 1);
    tick();
  };
  return Object.assign(counts, { tally, tick, waiting });
});

/**
 * Settles once `done` holds, looked at after each piece of work the mocks count: no wall clock bounds
 * the wait, only the test's own timeout, so a slow machine waits longer rather than failing (the Phase
 * 2 end council's reliability 6; the wave 4b spec review's M3).
 */
function until(done: () => boolean): Promise<void> {
  // Waited as waitFor waits (Testing Library's asyncWrapper), so React renders meanwhile with no act warning.
  return getConfig().asyncWrapper(() => (done() ? Promise.resolve() : new Promise<void>((settle) => work.waiting.push({ done, settle }))));
}
vi.mock('../../progress/mine', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../progress/mine')>();
  return {
    ...actual,
    loadReviewLogs: (...args: Parameters<typeof actual.loadReviewLogs>) => {
      work.loads += 1;
      return actual.loadReviewLogs(...args);
    },
    refreshLogs: async (...args: Parameters<typeof actual.refreshLogs>) => {
      const found = await actual.refreshLogs(...args);
      work.refreshed.push(found);
      work.tick();
      return found;
    },
  };
});
vi.mock('../../progress/replay', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../progress/replay')>();
  return {
    ...actual,
    replay: (...args: Parameters<typeof actual.replay>) => {
      work.tally(work.replays, args[0]);
      return actual.replay(...args);
    },
    unmatchedHistory: (...args: Parameters<typeof actual.unmatchedHistory>) => {
      work.tally(work.unmatched, args[1]);
      return actual.unmatchedHistory(...args);
    },
  };
});
vi.mock('../../store', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../store')>();
  return {
    ...actual,
    listUnsaved: (deckId: string) => {
      work.reads.push(`listUnsaved ${deckId}`);
      work.tick();
      return actual.listUnsaved(deckId);
    },
    getLog: (deckId: string) => {
      work.reads.push(`getLog ${deckId}`);
      work.tick();
      return actual.getLog(deckId);
    },
  };
});
// Only these decks: the bundled ones, always in the app's list, are left out.
vi.mock('../library/builtin', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../library/builtin')>();
  return { ...actual, withBuiltinDecks: (stored: LoadedDeck[]) => stored };
});

const DECKS = 10;
const CARDS = 30;
const DAYS = 365;
const REPO = { owner: 'learner', repo: 'decks', branch: 'main' };

/** About a fifth of the cards each day, both directions: 4,380 reviews a deck over a year, to the end of November 2026. */
function history(n: number): LogEvent[] {
  const events: LogEvent[] = [];
  const start = Date.UTC(2025, 11, 1);
  for (let d = 0; d < DAYS; d += 1) {
    for (let c = 0; c < CARDS; c += 1) {
      if ((c + d) % 5 !== 0) continue;
      const time = new Date(start + d * 86_400_000 + c * 1000).toISOString();
      events.push({ time, key: `d${n}c${c}`, event: 'review', direction: 'Hanzi>English,Pinyin', grade: 'good' });
      events.push({ time, key: `d${n}c${c}`, event: 'review', direction: 'English>Hanzi,Pinyin', grade: 'good' });
    }
  }
  return events;
}

function deckFor(n: number): LoadedDeck {
  const deck: Deck = {
    format: 'table',
    settings: { deck: `Deck ${n}`, sides: ['Hanzi', 'English', 'Pinyin'], key: ['Hanzi'], directions: [{ prompt: 'Hanzi', reveal: ['English', 'Pinyin'] }, { prompt: 'English', reveal: ['Hanzi', 'Pinyin'] }] },
    // One card more than the history holds: a new card for Review to deal, and grade.
    cards: Array.from({ length: CARDS + 1 }, (_, c) => ({ values: { Hanzi: `d${n}c${c}`, English: `e${c}`, Pinyin: `p${c}` }, tags: [] })),
  };
  const path = `hsk/d${n}.txt`;
  return { id: `learner/decks@main:${path}`, repo: REPO, path, url: `https://example.org/${path}`, sha: null, deck, flagged: [], fetchedAt: '2026-11-30T00:00:00Z' };
}

const decks = Array.from({ length: DECKS }, (_, n) => deckFor(n));
const reads = (deckId: string): string[] => work.reads.filter((read) => read.endsWith(` ${deckId}`));

beforeEach(async () => {
  forgetRefreshes();
  await resetDb();
  await setMine(REPO, true);
  for (const [n, deck] of decks.entries()) {
    await putDeck(deck);
    await putLog(deck.id, history(n), `sha-${n}`, [], { readAt: '2026-11-30T12:00:00.000Z' });
  }
  work.replays.clear();
  work.unmatched.clear();
  work.reads.length = 0;
  work.loads = 0;
  work.refreshed.length = 0;
});
afterEach(() => {
  vi.useRealTimers();
});

describe("the work a learner's history costs, 10 decks × 30 cards × a year (final review, standards M1)", () => {
  it("Review's start with nothing graded, every log unchanged on GitHub: no rebuild, so each deck is replayed once and its history read five times (the Phase 2 end council's reliability 1)", async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 3, 9) });
    // GitHub lists each deck's log at the cached copy's sha, last checked a day ago: nothing to read.
    const gh = new FakeGitHub({ repos: [{ ...REPO, files: decks.map((deck, n) => ({ path: logPath(deck.path), text: `log ${n}\n` })) }] });
    for (const [n, deck] of decks.entries()) {
      await putLog(deck.id, history(n), gh.sha(REPO.owner, REPO.repo, logPath(deck.path)) ?? null, [], { readAt: '2026-12-02T09:00:00.000Z', checkedAt: '2026-12-02T09:00:00.000Z' });
    }
    vi.stubGlobal('fetch', gh.fetch);
    work.reads.length = 0;
    const { result } = renderHook(() => useReview(decks, DEFAULT_SETTINGS));
    // The first build has replayed every deck, then the background refresh has answered.
    await until(() => work.replays.size === DECKS);
    await waitFor(() => expect(result.current.review.loading).toBe(false));
    await until(() => work.refreshed.length === 1);
    expect(work.refreshed[0]).toEqual({ unchecked: [], changed: [] });
    expect(gh.requests).toEqual(['/repos/learner/decks/git/trees/main?recursive=1']);
    // Read for the queue, counted, and checked against the tree: no second read for a rebuild, and no second replay.
    expect(work.loads).toBe(1);
    expect(Object.fromEntries(work.replays)).toEqual(Object.fromEntries(decks.map((_, n) => [`d${n}`, 1])));
    for (const deck of decks) expect(reads(deck.id).sort()).toEqual(['getLog', 'getLog', 'getLog', 'listUnsaved', 'listUnsaved'].map((read) => `${read} ${deck.id}`));
  }, 60_000);

  it("a queue build replays each deck once; a grade reads only the graded deck's history again", async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 3, 9) });
    // GitHub answers only when the test says: the background log read waits, so the first build is counted alone.
    let fail: (error: Error) => void = () => undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(
        () =>
          new Promise<Response>((_resolve, reject) => {
            fail = reject;
          }),
      ),
    );
    const { result } = renderHook(() => useReview(decks, DEFAULT_SETTINGS));
    await until(() => work.replays.size === DECKS);
    await waitFor(() => expect(result.current.review.loading).toBe(false));
    // Soft, so a failure here still shows what the grade reads below.
    expect.soft(Object.fromEntries(work.replays)).toEqual(Object.fromEntries(decks.map((_, n) => [`d${n}`, 1])));
    const firstBuild = Object.fromEntries(work.replays);

    // The first count of what is kept reads every deck; a grade then reads its own deck alone.
    await waitFor(() => expect(result.current.kept.inRepo).toBe(true));
    const item = result.current.item;
    if (!item) throw new Error('no card to grade');
    work.reads.length = 0;
    await act(async () => {
      result.current.grade('good');
    });
    await waitFor(() => expect(result.current.kept.kept).toBe(1));
    expect(work.reads.length).toBeGreaterThan(0);
    expect.soft(work.reads.filter((read) => !read.endsWith(` ${item.deckId}`)).length).toBe(0);

    // GitHub out of reach: the background rebuild, with a card already graded, replays nothing more.
    work.reads.length = 0;
    await act(async () => {
      fail(new TypeError('Failed to fetch'));
    });
    await waitFor(() => expect(decks.every((deck) => reads(deck.id).length > 0)).toBe(true));
    expect(Object.fromEntries(work.replays)).toEqual(firstBuild);
  }, 60_000);

  it("a Library load reads each deck's history once, shared by its rows, and replays none through FSRS", async () => {
    // Two entries of the repo, the whole of it and its hsk folder: each deck is in two rows.
    await saveRepos([{ owner: 'learner', repo: 'decks', branch: 'main' }, { owner: 'learner', repo: 'decks', branch: 'main', folder: 'hsk' }]);
    const fsrs = vi.spyOn(schedulerFor(DEFAULT_SETTINGS.retention), 'review');
    window.location.hash = '#/library';
    render(<App />);
    // Every deck's history read and counted against its deck, then its two rows drawn.
    await until(() => work.unmatched.size === DECKS);
    await waitFor(() => expect(screen.getAllByRole('group', { name: /^Progress: Deck \d$/ })).toHaveLength(2 * DECKS));
    expect(fsrs.mock.calls.length).toBe(0);
    expect(work.replays.size).toBe(0);
    expect(Object.fromEntries(work.unmatched)).toEqual(Object.fromEntries(decks.map((_, n) => [`d${n}`, 1])));
    for (const deck of decks) expect(reads(deck.id).sort()).toEqual([`getLog ${deck.id}`, `listUnsaved ${deck.id}`]);
  }, 60_000);
});
