// Start-up (council reliability 4; Y1, simplicity 1): the app draws at once, with the bundled decks
// in memory, and watches for database trouble before anything opens the database.
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseDeck } from '../format';
import * as store from '../store';
import { builtinDecks } from './library/builtin';
import { notify } from './notices';
import { startApp } from './start';

vi.mock('../store', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../store')>();
  return { ...actual, onDbTrouble: vi.fn(actual.onDbTrouble), listDecks: vi.fn(actual.listDecks), getSettings: vi.fn(actual.getSettings) };
});

let stop: () => void = () => {};
beforeEach(async () => {
  notify(null);
  await store.resetDb();
  window.location.hash = '#/library';
});
afterEach(() => {
  act(() => stop());
  document.body.replaceChildren();
  // Back to the real store for the next test (restoreMocks leaves a vi.fn's own return values).
  for (const mocked of [store.listDecks, store.getSettings]) vi.mocked(mocked).mockReset();
});

function start() {
  const root = document.body.appendChild(document.createElement('div'));
  act(() => {
    stop = startApp(root);
  });
}

/** A promise the test settles when it chooses: a store that answers late. */
function late<T>() {
  let settle: (value: T) => void = () => {};
  const promise = new Promise<T>((resolve) => {
    settle = resolve;
  });
  return { promise, settle };
}

describe('startApp', () => {
  it('R4: watches for database trouble before the first open', async () => {
    const open = vi.spyOn(indexedDB, 'open');
    start();
    await waitFor(() => expect(open).toHaveBeenCalled());
    expect(vi.mocked(store.onDbTrouble).mock.invocationCallOrder[0]).toBeLessThan(open.mock.invocationCallOrder[0]);
  });

  it('R4: draws at once while the store has not answered; the bundled decks list and study, and the stored ones join when it answers', async () => {
    const decks = late<store.LoadedDeck[]>();
    const settings = late<store.Settings>();
    vi.mocked(store.listDecks).mockReturnValue(decks.promise); // StrictMode reads twice
    vi.mocked(store.getSettings).mockReturnValue(settings.promise);
    start();
    const builtin = await screen.findByRole('article', { name: 'chendaniely/flashcards decks' });
    expect(within(builtin).getAllByRole('link')).toHaveLength(4);
    await userEvent.click(within(builtin).getByRole('link', { name: 'HSK 1 · first words' }));
    expect(await screen.findByRole('article', { name: 'Card from HSK 1 · first words' })).toBeTruthy();
    const read = parseDeck('#columns:English|Hanzi\ntea|茶\n', 'mine.txt');
    if (!read.ok) throw new Error('fixture does not read');
    await act(async () => {
      settings.settle(store.DEFAULT_SETTINGS);
      decks.settle([{ id: 'local:mine.txt', repo: null, path: 'mine.txt', url: 'https://local.invalid/mine.txt', sha: null, deck: read.deck, flagged: read.flagged, fetchedAt: '2026-12-01T00:00:00.000Z' }]);
    });
    await act(async () => {
      window.location.hash = '#/library';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(await screen.findByRole('article', { name: 'On this device' })).toBeTruthy();
  });

  it('Y1: never writes the bundled decks to the store', async () => {
    start();
    await screen.findByRole('article', { name: 'chendaniely/flashcards decks' });
    await waitFor(() => expect(store.listDecks).toHaveBeenCalled());
    expect(await store.listDecks()).toEqual([]);
  });
});

describe('the bundled decks', () => {
  it('Y1: are parsed once, and every call gives the same decks', () => {
    expect(builtinDecks()).toBe(builtinDecks());
  });
});
