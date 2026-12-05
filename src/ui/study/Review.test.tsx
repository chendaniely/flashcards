import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseDeck } from '../../format';
import { refreshLogs, writeLog } from '../../progress';
import { addUnsaved, getLog, getPracticeChoices, getReviewChoices, getStudyMode, listUnsaved, putDeck, resetDb, savePracticeChoices, saveReviewChoices, setMine, type LoadedDeck } from '../../store';
import { FakeGitHub } from '../../test/fake-github';
import { App } from '../App';

// These tests review their own decks: the bundled ones, always in the app's list since Phase 1's
// wave 4a, are left out (as StudyPage.test.tsx leaves them out), unless a test bundles its own.
const bundled = vi.hoisted(() => ({ decks: [] as LoadedDeck[] }));
vi.mock('../library/builtin', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../library/builtin')>();
  return { ...actual, withBuiltinDecks: (stored: LoadedDeck[]) => [...bundled.decks, ...stored] };
});

// Counts the reads of the device's logs, passing each through: work is counted, never time.
const reads = vi.hoisted(() => ({ logs: 0 }));
vi.mock('../../progress', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../progress')>();
  return {
    ...actual,
    loadReviewLogs: (...args: Parameters<typeof actual.loadReviewLogs>) => {
      reads.logs += 1;
      return actual.loadReviewLogs(...args);
    },
  };
});

const TEXT = '#deck:Words\n#columns:English|Hanzi\n#key:Hanzi\ntea|茶\nhello|你好\n';
const REPO = { owner: 'deck-owner', repo: 'decks', branch: 'main' };
// 茶 reviewed Easy the day before: on GitHub, in the deck's log; due again days from now.
const COMMITTED = writeLog([{ time: new Date(2026, 10, 30, 9).toISOString(), key: '茶', event: 'review', direction: 'English>Hanzi', grade: 'easy' }]);

function loaded(id: string, repo: LoadedDeck['repo'], text = TEXT, path = 'words.txt'): LoadedDeck {
  const result = parseDeck(text, path);
  if (!result.ok) throw new Error(result.errors[0]?.message);
  return { id, repo, path, url: `https://example.org/${path}`, sha: null, deck: result.deck, flagged: result.flagged, fetchedAt: '2026-11-30T00:00:00Z' };
}
const local = loaded('local:words.txt', null);
const own = loaded('deck-owner/decks@main:words.txt', REPO);

/** A fake GitHub holding the deck and, unless `log` is null, its committed log. */
function github(log: string | null = COMMITTED): FakeGitHub {
  return new FakeGitHub({ repos: [{ ...REPO, files: [{ path: 'words.txt', text: TEXT }, ...(log === null ? [] : [{ path: 'words.reviews.tsv', text: log }])] }] });
}

beforeEach(async () => {
  // A fixed clock (council R16): "today" and the requeue can't move under the test at midnight.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 1, 9) });
  bundled.decks = [];
  await resetDb();
  window.location.hash = '#/study?mode=review';
});
afterEach(() => {
  vi.useRealTimers();
});

const press = async (key: string) => {
  await act(async () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key }));
  });
};
/** Grades the card with a key, then waits until the grade is kept and the next card (or the end) shows. */
const grade = async (key: string, next: string) => {
  await press(key);
  await screen.findByText(next);
};
const progress = () => screen.getByRole('region', { name: 'Progress' });

describe('Review (S20, S21)', () => {
  it('reviews new cards, keeps each grade on the device at once, and says the reviews are kept here (start council goal 1)', async () => {
    await putDeck(local);
    render(<App />);
    expect(await screen.findByText('Card 1 · 2 left')).toBeTruthy();
    expect(within(progress()).getByRole('status').textContent).toBe('Nothing from these decks is kept on this device yet.');
    await grade('3', 'Card 2 · 1 left');
    expect(await listUnsaved(local.id)).toEqual([{ time: new Date(2026, 11, 1, 9).toISOString(), key: '茶', event: 'review', direction: 'English>Hanzi', grade: 'good' }]);
    await grade('4', 'Review done');
    await waitFor(() => expect(within(progress()).getByRole('status').textContent).toBe('2 reviews kept on this device.'));
    expect(within(progress()).getByText(/to keep a copy\./).textContent).toBe('Export from the Library to keep a copy.');
    expect(within(progress()).queryByText(/saved/i)).toBeNull();
  });

  it("says nothing from these decks is kept, never nothing at all, while another deck holds reviews kept only here (Task 13's review, spec I2)", async () => {
    const other = loaded('local:other.txt', null, '#deck:Other\n#columns:English|Hanzi\n#key:Hanzi\nwater|水\n', 'other.txt');
    await putDeck(local);
    await putDeck(other);
    await addUnsaved(other.id, { time: new Date(2026, 10, 30, 9).toISOString(), key: '水', event: 'review', direction: 'English>Hanzi', grade: 'good' });
    await saveReviewChoices({ leftOut: [other.id], added: [] });
    render(<App />);
    expect(await screen.findByText('Card 1 · 2 left')).toBeTruthy();
    await waitFor(() => expect(within(progress()).getByRole('status').textContent).toBe('Nothing from these decks is kept on this device yet.'));
  });

  it('the next session has nothing due today', async () => {
    await putDeck(local);
    const first = render(<App />);
    await screen.findByText('Card 1 · 2 left');
    await grade('3', 'Card 2 · 1 left');
    await grade('4', 'Review done');
    first.unmount();
    render(<App />);
    expect(await screen.findByText('Nothing to review today')).toBeTruthy();
  });

  it("keys grade with the typed answers, as the buttons do (start council goal 10)", async () => {
    await putDeck(local);
    await savePracticeChoices({ deckIds: null, start: { kind: 'random' }, hidden: [], order: 'shuffle', reveal: 'one', typed: ['Hanzi'] });
    render(<App />);
    await screen.findByText('Card 1 · 2 left');
    await userEvent.type(screen.getByLabelText('Type the Hanzi'), '茶');
    await userEvent.click(screen.getByRole('button', { name: 'Check' }));
    await grade('3', 'Card 2 · 1 left');
    expect((await listUnsaved(local.id))[0]).toMatchObject({ key: '茶', grade: 'good', typed: 'Hanzi: 茶' });
  });

  it("a clock that steps back doesn't stop Review (start council reliability 8)", async () => {
    await putDeck(local);
    render(<App />);
    await screen.findByText('Card 1 · 2 left');
    await grade('1', 'Card 2 · 2 left');
    await grade('4', 'Card 3 · 1 left');
    // The phone's clock is corrected back ten seconds before the Again card returns: ts-fsrs would
    // throw on a review dated before the last (Task 7 counts it 1 ms after the last), and the key
    // still works.
    vi.setSystemTime(new Date(2026, 11, 1, 8, 59, 50));
    await grade('4', 'Review done');
    const kept = await listUnsaved(local.id);
    expect(kept).toHaveLength(3);
    // Logged at the time it counted, so a reload replays it after the Again (Task 7's review, F3).
    expect(kept[2]?.time).toBe(new Date(Date.parse(kept[0]?.time ?? '') + 1).toISOString());
  });

  it("two keys pressed at once grade one card: a key the first card reads after its grade is kept never grades the next, unseen (Task 13's review, standards I1)", async () => {
    await putDeck(local);
    render(<App />);
    await screen.findByText('Card 1 · 2 left');
    // Both keys in one act, so React draws nothing between them: the second reaches the first card's
    // handler after its grade was kept, before the next card is drawn.
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '3' }));
      await vi.waitFor(async () => expect(await listUnsaved(local.id)).toHaveLength(1));
      await new Promise((resolve) => setTimeout(resolve, 0));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '4' }));
    });
    expect(await listUnsaved(local.id)).toEqual([{ time: new Date(2026, 11, 1, 9).toISOString(), key: '茶', event: 'review', direction: 'English>Hanzi', grade: 'good' }]);
    expect(await screen.findByText('Card 2 · 1 left')).toBeTruthy();
  });
});

describe('a repo whose progress is mine (S55, start council goals 2 and 6)', () => {
  it('shows the first card from the device at once, though GitHub never answers', async () => {
    await putDeck(own);
    await setMine(REPO, true);
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(() => new Promise<Response>(() => undefined)));
    render(<App />);
    expect(await screen.findByText('Card 1 · 2 left')).toBeTruthy();
  });

  it("reads the device's logs once before the first card shows: for Review's decks and its first queue alike (Task 13's review, standards M4)", async () => {
    await putDeck(own);
    await setMine(REPO, true);
    // GitHub never answers, so the background refresh, and the rebuild after it, wait: only the opening reads count.
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(() => new Promise<Response>(() => undefined)));
    reads.logs = 0;
    render(<App />);
    expect(await screen.findByText('Card 1 · 2 left')).toBeTruthy();
    expect(reads.logs).toBe(1);
  });

  it('a later session reads its own logs, with the grades kept since (Task 13\'s review, standards M4)', async () => {
    await putDeck(own);
    await setMine(REPO, true);
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(() => new Promise<Response>(() => undefined)));
    render(<App />);
    await screen.findByText('Card 1 · 2 left');
    await grade('3', 'Card 2 · 1 left');
    await userEvent.click(screen.getByRole('button', { name: 'Start a new session' }));
    // 茶 was graded Good: it isn't new again, so only 你好 is.
    expect(await screen.findByText('Card 1 · 1 left')).toBeTruthy();
  });

  it('reads its committed log in the background, and rebuilds the queue while nothing is graded', async () => {
    await putDeck(own);
    await setMine(REPO, true);
    const gh = github();
    let answer: () => void = () => undefined;
    const answered = new Promise<void>((resolve) => {
      answer = resolve;
    });
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (...args) => {
      await answered;
      return gh.fetch(...args);
    }));
    render(<App />);
    expect(await screen.findByText('Card 1 · 2 left')).toBeTruthy();
    answer();
    // 茶 is due in days by the committed log: today, only 你好 is new.
    expect(await screen.findByText('Card 1 · 1 left')).toBeTruthy();
    await grade('3', 'Review done');
    await waitFor(() => expect(within(progress()).getByRole('status').textContent).toBe('1 review kept on this device.'));
    expect(within(progress()).getByText(/to save them to the repo\./).textContent).toBe('Export them from the Library to save them to the repo.');
  });

  it("rebuilds when another writer changed the cached log after the first build, though its own refresh finds nothing new (the wave 4b standards review's I1)", async () => {
    await putDeck(own);
    await setMine(REPO, true);
    const gh = github();
    // Review's own tree request waits until the test lets it go; every other request is answered at once.
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    let waiting = false;
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (...args) => {
      if (!waiting && String(args[0]).includes('/git/trees/')) {
        waiting = true;
        await held;
      }
      return gh.fetch(...args);
    }));
    render(<App />);
    expect(await screen.findByText('Card 1 · 2 left')).toBeTruthy();
    await waitFor(() => expect(waiting).toBe(true));
    // Another writer meanwhile (a Library refresh, a deck's Export): it reads the committed log into the cache.
    expect((await refreshLogs([own])).changed).toEqual([own.id]);
    release();
    // Review's refresh then finds the cache already current, yet the queue is rebuilt: 茶 is due in days, so only 你好 is new.
    expect(await screen.findByText('Card 1 · 1 left')).toBeTruthy();
  });

  it('keeps the queue once a card is graded, and the log waits for the next session', async () => {
    await putDeck(own);
    await setMine(REPO, true);
    const gh = github();
    let answer: () => void = () => undefined;
    const answered = new Promise<void>((resolve) => {
      answer = resolve;
    });
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (...args) => {
      await answered;
      return gh.fetch(...args);
    }));
    render(<App />);
    await screen.findByText('Card 1 · 2 left');
    await grade('3', 'Card 2 · 1 left');
    answer();
    await waitFor(async () => expect((await getLog(own.id))?.events).toHaveLength(1));
    expect(screen.getByText('Card 2 · 1 left')).toBeTruthy();
  });

  it("says when every review is in the repo's log", async () => {
    await putDeck(own);
    await setMine(REPO, true);
    const both = writeLog(['茶', '你好'].map((key) => ({ time: new Date(2026, 10, 30, 9).toISOString(), key, event: 'review' as const, direction: 'English>Hanzi', grade: 'easy' as const })));
    vi.stubGlobal('fetch', github(both).fetch);
    render(<App />);
    expect(await screen.findByText('Nothing to review today')).toBeTruthy();
    await waitFor(() => expect(within(progress()).getByRole('status').textContent).toBe("In the repo's log."));
  });

  it("names the lines of the repo's log it can't read, and reviews by the rest (start council reliability 3)", async () => {
    await putDeck(own);
    await setMine(REPO, true);
    vi.stubGlobal('fetch', github(`${COMMITTED}not a log line\n`).fetch);
    render(<App />);
    expect(await screen.findByText('Card 1 · 1 left')).toBeTruthy();
    const left = await screen.findByRole('list', { name: 'Left out of Review' });
    expect(within(left).getByText("Words: Review leaves out line 2 of the repo's review log, which the app can't read. Fix it there, then refresh the repo in the Library.")).toBeTruthy();
  });

  it("names a repo log over 10 MB in its own words, never as line 0 (Task 9's re-review, N5)", async () => {
    await putDeck(own);
    await setMine(REPO, true);
    vi.stubGlobal('fetch', github('x'.repeat(10_000_001)).fetch);
    render(<App />);
    const left = await screen.findByRole('list', { name: 'Left out of Review' });
    expect(within(left).getByText("Words: words.reviews.tsv is over 10 MB, the most this app reads, so it isn't read. Make it smaller there, then refresh the repo in the Library.")).toBeTruthy();
    expect(within(left).queryByText(/line 0/)).toBeNull();
  });

  it("past 100 unreadable lines, names the first 100 and where the rest start (Task 9's re-review, N5)", async () => {
    await putDeck(own);
    await setMine(REPO, true);
    vi.stubGlobal('fetch', github(`${COMMITTED}${'not a log line\n'.repeat(150)}`).fetch);
    render(<App />);
    const left = await screen.findByRole('list', { name: 'Left out of Review' });
    const named = Array.from({ length: 100 }, (_, i) => i + 2).join(', ');
    expect(within(left).getByText(`Words: Review leaves out lines ${named}, and more from line 102 of the repo's review log, which the app can't read. Fix them there, then refresh the repo in the Library.`)).toBeTruthy();
  });

  it('a repo not ticked as mine: its committed log is never read, and its progress stays on the device (S55)', async () => {
    await putDeck(own);
    const gh = github();
    vi.stubGlobal('fetch', gh.fetch);
    render(<App />);
    expect(await screen.findByText('Card 1 · 2 left')).toBeTruthy();
    await grade('3', 'Card 2 · 1 left');
    await waitFor(() => expect(within(progress()).getByRole('status').textContent).toBe('1 review kept on this device.'));
    expect(gh.requests).toEqual([]);
    expect(await getLog(own.id)).toBeUndefined();
  });
});

describe("Review's decks (start council goals 4 and 9; Dan, phase 2 Q&A item 4)", () => {
  const other = loaded('local:other.txt', null, '#deck:Other\n#columns:English|Hanzi\n#key:Hanzi\nwater|水\nfire|火\n', 'other.txt');
  // A bundled recipe deck: this app's own repo, as builtin.ts makes them.
  const recipe = loaded('chendaniely/flashcards@main:decks/recipe.txt', { owner: 'chendaniely', repo: 'flashcards', branch: 'main', folder: 'decks' }, '#deck:Recipe\n#columns:English|Hanzi\n#key:Hanzi\nmountain|山\n', 'decks/recipe.txt');

  it("are its own: Practice's ticks don't change them, and its ticks don't change Practice's", async () => {
    await putDeck(local);
    await putDeck(other);
    const practice = { deckIds: [local.id], start: { kind: 'first' }, hidden: [], order: 'deck', reveal: 'one', typed: [] } as const;
    await savePracticeChoices({ ...practice, deckIds: [...practice.deckIds], hidden: [], typed: [] });
    render(<App />);
    expect(await screen.findByText('Card 1 · 4 left')).toBeTruthy();
    await userEvent.click(screen.getByRole('checkbox', { name: /^Other/ }));
    expect(await screen.findByText('Card 1 · 2 left')).toBeTruthy();
    await waitFor(async () => expect(await getReviewChoices()).toEqual({ leftOut: [other.id], added: [] }));
    expect(await getPracticeChoices()).toEqual({ ...practice, deckIds: [local.id], hidden: [], typed: [] });
  });

  it("the end council's scenario: a recipe graded first, then a repo added: the repo's deck is dealt, and the recipe left out", async () => {
    bundled.decks = [recipe];
    const first = render(<App />);
    expect(await screen.findByText('Card 1 · 1 left')).toBeTruthy();
    await grade('3', 'Review done');
    first.unmount();
    // The Library's refresh stores the repo's deck.
    await putDeck(own);
    render(<App />);
    expect(await screen.findByText('Card 1 · 2 left')).toBeTruthy();
    expect((screen.getByRole('checkbox', { name: /^Recipe/ }) as HTMLInputElement).checked).toBe(false);
    expect((screen.getByRole('checkbox', { name: /^Words/ }) as HTMLInputElement).checked).toBe(true);
  });

  it('an untick stays at the next visit, and a deck added later joins on its own', async () => {
    await putDeck(local);
    await putDeck(other);
    const first = render(<App />);
    expect(await screen.findByText('Card 1 · 4 left')).toBeTruthy();
    await userEvent.click(screen.getByRole('checkbox', { name: /^Other/ }));
    expect(await screen.findByText('Card 1 · 2 left')).toBeTruthy();
    await waitFor(async () => expect(await getReviewChoices()).toEqual({ leftOut: [other.id], added: [] }));
    first.unmount();
    // A chapter added later, with one card: it joins, and Other stays out.
    await putDeck(loaded('local:later.txt', null, '#deck:Later\n#columns:English|Hanzi\n#key:Hanzi\nsun|日\n', 'later.txt'));
    render(<App />);
    expect(await screen.findByText('Card 1 · 3 left')).toBeTruthy();
    expect((screen.getByRole('checkbox', { name: /^Other/ }) as HTMLInputElement).checked).toBe(false);
    expect((screen.getByRole('checkbox', { name: /^Later/ }) as HTMLInputElement).checked).toBe(true);
  });

  it('Study opens on the mode used last; an address naming a deck opens Practice and keeps nothing', async () => {
    await putDeck(local);
    const first = render(<App />);
    await screen.findByText('Card 1 · 2 left');
    await waitFor(async () => expect(await getStudyMode()).toBe('review'));
    first.unmount();
    window.location.hash = '#/study';
    const second = render(<App />);
    expect(await screen.findByRole('region', { name: 'Progress' })).toBeTruthy();
    second.unmount();
    window.location.hash = `#/study?deck=${encodeURIComponent(local.id)}`;
    render(<App />);
    expect(await screen.findByText('Study settings')).toBeTruthy();
    expect(within(screen.getByRole('navigation', { name: 'Study mode' })).getByRole('link', { name: 'Practice' }).getAttribute('aria-current')).toBe('page');
    expect(await getStudyMode()).toBe('review');
  });
});

describe('what Review leaves out (council G1)', () => {
  it('only the cards whose keys repeat, and says which', async () => {
    await putDeck(loaded('local:homographs.txt', null, '#deck:Homographs\n#columns:English|Hanzi\n#key:Hanzi\nto walk|行\nrow|行\ntea|茶\n', 'homographs.txt'));
    render(<App />);
    expect(await screen.findByText('Card 1 · 1 left')).toBeTruthy();
    expect(within(screen.getByRole('list', { name: 'Left out of Review' })).getByText('Homographs: 2 cards are left out of Review because their keys repeat or are empty (行). Practice still has them.')).toBeTruthy();
  });

  it('S57: only the directions sharing a prompt and first revealed side, and says which, on the page', async () => {
    await putDeck(loaded('local:clash.txt', null, '#deck:Clash\n#columns:English|Hanzi|Pinyin\n#key:Hanzi\n#directions:Hanzi>English; Hanzi>English,Pinyin; English>Hanzi\ntea|茶|chá\nhello|你好|nǐ hǎo\n', 'clash.txt'));
    render(<App />);
    // English>Hanzi alone is dealt: one direction of each of the two cards.
    expect(await screen.findByText('Card 1 · 2 left')).toBeTruthy();
    expect(within(screen.getByRole('list', { name: 'Left out of Review' })).getByText('Clash: the 2 directions that start Hanzi>English are left out of Review, because they share that prompt and first revealed side. Practice still has them.')).toBeTruthy();
    expect(screen.getByText('tea')).toBeTruthy();
  });

  it('council R7: two decks whose logs would be one file are both left out, and the page says so', async () => {
    const words = (path: string) => loaded(`deck-owner/decks@main:${path}`, REPO, '#separator:Pipe\n#deck:Chapter 3\n#columns:English|Hanzi\n#key:Hanzi\ntea|茶\n', path);
    await putDeck(words('ch3.txt'));
    await putDeck(words('ch3.tsv'));
    await putDeck(local);
    render(<App />);
    // Only the other deck's two cards are dealt.
    expect(await screen.findByText('Card 1 · 2 left')).toBeTruthy();
    const left = screen.getByRole('list', { name: 'Left out of Review' });
    expect(within(left).getByText('Chapter 3 is left out of Review: its review log would be shared with ch3.tsv. Rename one of the files.')).toBeTruthy();
    expect(within(left).getByText('Chapter 3 is left out of Review: its review log would be shared with ch3.txt. Rename one of the files.')).toBeTruthy();
  });
});

describe('Practice writes nothing (S26)', () => {
  it('grades every card, and nothing reaches the log, the device or the network', async () => {
    await putDeck(local);
    const network = vi.fn<typeof fetch>(async () => {
      throw new Error('Practice made a request');
    });
    vi.stubGlobal('fetch', network);
    window.location.hash = '#/study?mode=practice';
    render(<App />);
    await screen.findByText('Study settings');
    for (const key of ['1', '2', '1', '2', '2', '2']) await press(key);
    expect(await listUnsaved(local.id)).toEqual([]);
    expect(network).not.toHaveBeenCalled();
  });
});
