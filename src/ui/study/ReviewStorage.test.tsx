import { act, render, screen } from '@testing-library/react';
import { openDB } from 'idb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseDeck } from '../../format';
import { listUnsaved, putDeck, resetDb, type LoadedDeck } from '../../store';
import { App } from '../App';
import { NOTICE_TEXT, notify, watchForTrouble } from '../notices';

// Only this test's deck: the bundled ones would join a Review of every deck.
vi.mock('../library/builtin', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../library/builtin')>();
  return { ...actual, withBuiltinDecks: (stored: LoadedDeck[]) => stored };
});

// The device refuses to store a grade (storage full, evicted, or a newer version took the database):
// addUnsaved fails once. An upgrade an older tab holds is no refusal: it waits (the last test). A slow
// store: addUnsaved waits for `hold` once, then keeps the grade.
const failing = vi.hoisted(() => ({ next: false, hold: null as Promise<void> | null }));
vi.mock('../../store', async (importOriginal) => {
  const store = await importOriginal<typeof import('../../store')>();
  return {
    ...store,
    addUnsaved: async (...args: Parameters<typeof store.addUnsaved>) => {
      if (failing.next) {
        failing.next = false;
        throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      }
      const hold = failing.hold;
      failing.hold = null;
      if (hold) await hold;
      return store.addUnsaved(...args);
    },
  };
});

const result = parseDeck('#deck:Words\n#columns:English|Hanzi\n#key:Hanzi\ntea|茶\nhello|你好\n', 'words.txt');
if (!result.ok) throw new Error('fixture');
const deck: LoadedDeck = { id: 'local:words.txt', repo: null, path: 'words.txt', url: 'https://example.org/words.txt', sha: null, deck: result.deck, flagged: result.flagged, fetchedAt: '2026-11-30T00:00:00Z' };

beforeEach(async () => {
  await resetDb();
  await putDeck(deck);
  window.location.hash = '#/study?mode=review';
});

describe('a grade the device can\'t keep (council R5)', () => {
  it('says so, and the card stays', async () => {
    render(<App />);
    await screen.findByText('Card 1 · 2 left');
    failing.next = true;
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '3' }));
    });
    expect((await screen.findByRole('alert')).textContent).toBe("This review couldn't be kept on the device, so the card stays: The quota has been exceeded.");
    expect(screen.getByText('Card 1 · 2 left')).toBeTruthy();
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '3' }));
    });
    expect(await screen.findByText('Card 2 · 1 left')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('a key pressed while the last grade is still being kept (Task 13\'s review, standards M1)', () => {
  it('says so, the card stays until the grade is kept, and the grade is kept once', async () => {
    render(<App />);
    await screen.findByText('Card 1 · 2 left');
    let release: () => void = () => undefined;
    failing.hold = new Promise<void>((resolve) => {
      release = resolve;
    });
    for (let i = 0; i < 2; i += 1) {
      await act(async () => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: '3' }));
      });
    }
    expect(screen.getByText("Still keeping your grade on this device. The next card shows once it's kept.")).toBeTruthy();
    expect(screen.getByText('Card 1 · 2 left')).toBeTruthy();
    release();
    expect(await screen.findByText('Card 2 · 1 left')).toBeTruthy();
    expect(screen.queryByText(/^Still keeping/)).toBeNull();
    expect(await listUnsaved(deck.id)).toHaveLength(1);
  });
});

describe('an upgrade an older tab holds (Task 8\'s review, Standards F1)', () => {
  it('deals no card while it waits, keeps nothing, and starts once that tab closes', async () => {
    // A Phase 1 tab still open, with no blocking handler: it never gives way, and every store call
    // waits for it (none rejects), so nothing can be graded and nothing is shown as kept.
    await resetDb();
    const v1 = await openDB('flashcards', 1, {
      upgrade(db) {
        db.createObjectStore('decks', { keyPath: 'id' });
        db.createObjectStore('media', { keyPath: 'url' });
        db.createObjectStore('meta');
      },
    });
    await v1.put('decks', deck);
    notify(null);
    const stopWatching = watchForTrouble();
    try {
      render(<App />);
      expect((await screen.findByRole('alert')).textContent).toContain(NOTICE_TEXT['close-other-tabs']);
      expect(screen.getByText('Loading decks…')).toBeTruthy();
      await act(async () => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: '3' }));
      });
      expect(screen.queryByText(/^Card \d/)).toBeNull();
      v1.close();
      expect(await screen.findByText('Card 1 · 2 left')).toBeTruthy();
      expect(screen.getByText('Nothing from these decks is kept on this device yet.')).toBeTruthy();
      expect(await listUnsaved(deck.id)).toEqual([]);
    } finally {
      v1.close();
      stopWatching();
      notify(null);
    }
  });
});
