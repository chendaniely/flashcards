import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { openDB } from 'idb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseDeck } from '../format';
import { DB_NAME, DB_VERSION, DEFAULT_SETTINGS, getSettings, putDeck, resetDb, saveSettings, type LoadedDeck, type Settings } from '../store';
import { App } from './App';
import { AppDataProvider, useAppData } from './AppData';
import { builtinDecks, builtinId } from './library/builtin';
import { NOTICE_TEXT, notify, watchForTrouble } from './notices';

vi.mock('../store', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../store')>();
  return { ...actual, getSettings: vi.fn(actual.getSettings), saveSettings: vi.fn(actual.saveSettings) };
});

// startApp (start.tsx) watches for trouble before it renders App; these tests render App alone.
let stopWatching: () => void = () => {};
beforeEach(async () => {
  notify(null);
  await resetDb();
  window.location.hash = '';
  stopWatching = watchForTrouble();
});
afterEach(() => stopWatching());

describe('saving a setting', () => {
  it('R4: storage refusing the save shows the storage notice, and the page keeps the change', async () => {
    vi.mocked(saveSettings).mockRejectedValueOnce(new DOMException('refused', 'QuotaExceededError'));
    render(<App />);
    await act(async () => {
      window.location.hash = '#/settings';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    const box = (await screen.findByRole('checkbox', { name: /Allow online voices/ })) as HTMLInputElement;
    await userEvent.click(box);
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain(NOTICE_TEXT['storage-failed']);
    expect(box.checked).toBe(true);
  });
});

describe('storage refused', () => {
  it('I3: the bundled recipe decks still show and study, and the banner says what is kept', async () => {
    vi.stubGlobal('indexedDB', {
      open: () => {
        throw new DOMException('refused', 'SecurityError');
      },
    });
    window.location.hash = '#/library';
    render(<App />);
    const builtin = await screen.findByRole('article', { name: 'chendaniely/flashcards decks' });
    await waitFor(() => expect(within(builtin).getAllByRole('link')).toHaveLength(4));
    expect(within(builtin).queryByText('No decks yet.')).toBeNull();
    expect((await screen.findByRole('alert')).textContent).toContain(
      "This browser won't let the app keep anything on this device (private browsing can do this). The built-in decks still work; decks from repos or pasted ones, settings and progress can't be kept.",
    );
    await userEvent.click(within(builtin).getByRole('link', { name: 'HSK 1 · first words' }));
    expect(await screen.findByRole('article', { name: 'Card from HSK 1 · first words' })).toBeTruthy();
  });
});

describe('a newer version of the app in another tab', () => {
  it('R3: reloading the decks after it takes the database keeps the decks showing', async () => {
    const read = parseDeck('#columns:English|Hanzi\ntea|茶\n', 'mine.txt');
    if (!read.ok) throw new Error('fixture does not read');
    await putDeck({ id: 'local:mine.txt', repo: null, path: 'mine.txt', url: 'https://local.invalid/mine.txt', sha: null, deck: read.deck, flagged: read.flagged, fetchedAt: '2026-12-01T00:00:00.000Z' });
    function Decks() {
      const { decks, reloadDecks } = useAppData();
      return (
        <>
          <p>{decks.map((loaded) => loaded.id).join(' ')}</p>
          <button type="button" onClick={() => void reloadDecks()}>
            reload
          </button>
        </>
      );
    }
    render(
      <AppDataProvider>
        <Decks />
      </AppDataProvider>,
    );
    await screen.findByText(/local:mine\.txt/);
    const newer = await openDB(DB_NAME, DB_VERSION + 1);
    try {
      await userEvent.click(screen.getByRole('button', { name: 'reload' }));
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
      });
      expect(screen.getByText(/local:mine\.txt/)).toBeTruthy();
    } finally {
      newer.close();
    }
  });
});

describe("Play's online-voices answer (standards M1)", () => {
  it('is not asked, so not saved, before the stored settings are read; then it is saved over them', async () => {
    let answer: (settings: Settings) => void = () => {};
    vi.mocked(getSettings).mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    const synth = { getVoices: () => [{ lang: 'zh-CN', localService: false, name: 'Google 普通话' }], speak: vi.fn(), cancel: vi.fn() };
    vi.stubGlobal('speechSynthesis', synth);
    vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
    // The Guide's Study this on a bundled deck draws Practice before the store answers.
    window.location.hash = `#/study?deck=${encodeURIComponent(builtinId('decks/chinese/hsk1-first-words.txt'))}`;
    render(<App />);
    await screen.findByText('Study settings');
    await userEvent.click(screen.getByRole('radio', { name: 'Deck order' }));
    await userEvent.selectOptions(screen.getByLabelText('Start each card from'), 'Audio');
    const card = screen.getByRole('article', { name: 'Card from HSK 1 · first words' });
    await userEvent.click(within(card).getByRole('button', { name: 'Play' }));
    expect(screen.queryByRole('group', { name: 'Allow online voices?' })).toBeNull();
    expect(within(card).getByRole('status').textContent).toBe('No on-device voice speaks zh-CN.');

    await act(async () => answer({ ...DEFAULT_SETTINGS, theme: 'dark' }));
    await userEvent.click(within(card).getByRole('button', { name: 'Play' }));
    await userEvent.click(within(screen.getByRole('group', { name: 'Allow online voices?' })).getByRole('button', { name: 'Allow online voices' }));
    expect(vi.mocked(saveSettings).mock.calls).toEqual([[{ ...DEFAULT_SETTINGS, theme: 'dark', allowOnlineVoices: true }]]);
    expect(synth.speak).toHaveBeenCalledTimes(1);
  });
});

describe('the bundled decks', () => {
  it("Y1: a copy an earlier build put in the store is ignored: the Library lists the app's own", async () => {
    const hsk = builtinDecks().decks.find((loaded) => loaded.deck.settings.deck === 'HSK 1 · first words');
    if (!hsk) throw new Error('no bundled HSK deck');
    const stale = (path: string, name: string): LoadedDeck => ({ ...hsk, id: builtinId(path), path, deck: { ...hsk.deck, settings: { ...hsk.deck.settings, deck: name } } });
    await putDeck(stale(hsk.path, 'An older HSK copy'));
    await putDeck(stale('decks/gone.txt', 'A deck no longer bundled'));
    window.location.hash = '#/library';
    render(<App />);
    const builtin = await screen.findByRole('article', { name: 'chendaniely/flashcards decks' });
    await waitFor(() => expect(within(builtin).getAllByRole('link')).toHaveLength(4));
    expect(within(builtin).getByRole('link', { name: 'HSK 1 · first words' })).toBeTruthy();
    expect(screen.queryByText('An older HSK copy')).toBeNull();
    expect(screen.queryByText('A deck no longer bundled')).toBeNull();
  });
});
