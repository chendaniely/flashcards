// The work a learner's history costs, counted, never timed (final review, standards M1, raised to
// Important: Dan studies on phones). With 10 decks × 300 cards × 90 days of history: a queue build
// replays each deck at most once; a Library load reads each deck's history once, shared by its rows,
// with no FSRS replay at all; and a grade reads only the graded deck's history again.
import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Deck } from '../../format';
import { schedulerFor, type LogEvent } from '../../progress';
import { DEFAULT_SETTINGS, putDeck, putLog, resetDb, saveRepos, setMine, type LoadedDeck } from '../../store';
import { App } from '../App';
import { forgetRefreshes } from '../library/refreshes';
import { useReview } from '../study/useReview';

// The work, by deck: replays and "no longer matches" counts by the deck their events are from, and
// the store's reads of a deck's unsaved events and cached log by deck id. Each passes through.
const work = vi.hoisted(() => {
  const counts = { replays: new Map<string, number>(), unmatched: new Map<string, number>(), reads: [] as string[] };
  /** The deck a history is from: its keys are "d<deck>c<card>". */
  const tally = (into: Map<string, number>, events: { key: string }[]) => {
    const deck = events[0]?.key.split('c')[0];
    if (deck !== undefined) into.set(deck, (into.get(deck) ?? 0) + 1);
  };
  return { ...counts, tally };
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
      return actual.listUnsaved(deckId);
    },
    getLog: (deckId: string) => {
      work.reads.push(`getLog ${deckId}`);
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
const CARDS = 300;
const DAYS = 90;
const REPO = { owner: 'learner', repo: 'decks', branch: 'main' };

/** About a fifth of the cards each day, both directions: 10,800 reviews a deck over 90 days (the review's probe). */
function history(n: number): LogEvent[] {
  const events: LogEvent[] = [];
  const start = Date.UTC(2026, 8, 1);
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
});
afterEach(() => {
  vi.useRealTimers();
});

describe("the work a learner's history costs, 10 decks × 300 cards × 90 days (final review, standards M1)", () => {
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
    await waitFor(() => expect(result.current.review.loading).toBe(false), { timeout: 15_000 });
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
    await waitFor(() => expect(screen.getAllByRole('group', { name: /^Progress: Deck \d$/ })).toHaveLength(2 * DECKS), { timeout: 15_000 });
    expect(fsrs.mock.calls.length).toBe(0);
    expect(work.replays.size).toBe(0);
    expect(Object.fromEntries(work.unmatched)).toEqual(Object.fromEntries(decks.map((_, n) => [`d${n}`, 1])));
    for (const deck of decks) expect(reads(deck.id).sort()).toEqual([`getLog ${deck.id}`, `listUnsaved ${deck.id}`]);
  }, 60_000);
});
