import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseDeck } from '../../format';
import { DEFAULT_SETTINGS, getSettings, putDeck, resetDb, saveSettings, type LoadedDeck } from '../../store';
import { App } from '../App';

// These tests study their own decks: the bundled ones, always in the app's list, are left out (one
// of them shares the name Named reactions with REACTIONS below).
vi.mock('../library/builtin', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../library/builtin')>();
  return { ...actual, withBuiltinDecks: (stored: LoadedDeck[]) => stored };
});

function loaded(id: string, fileName: string, text: string): LoadedDeck {
  const result = parseDeck(text, fileName);
  if (!result.ok) throw new Error(result.errors[0].message);
  return { id, repo: null, path: fileName, url: `https://example.org/${fileName}`, sha: null, deck: result.deck, fetchedAt: '2026-11-30T00:00:00Z' };
}

const HSK = loaded('hsk', 'hsk.txt', '#deck:HSK 1\n#columns:English|Hanzi|Pinyin\n#key:Hanzi\ntea|茶|chá\nhello|你好|nǐ hǎo\n');
// A flagged deck (two cards share the key 行): Practice still studies it.
const FLAGGED = loaded('flagged', 'flagged.txt', '#deck:Homographs\n#columns:Hanzi|English\n#key:Hanzi\n行|OK\n行|row\n');
const SPOKEN = loaded('say', 'say.txt', '#deck:Spoken\n#columns:Front|Back\ntts:hello|hi\n');
const REACTIONS = loaded('rx', 'rx.md', '---\ndeck: Named reactions\nsides: [Name, Steps]\n---\nName: SN2\n\nSteps: 1. Backside attack.\n\n---\n');

beforeEach(async () => {
  await resetDb();
  await putDeck(HSK);
  await putDeck(REACTIONS);
  window.location.hash = '#/study';
});

async function openStudy() {
  render(<App />);
  await screen.findByText('Study settings');
  // Deck order and the Hanzi side first, so the test knows which card shows.
  await userEvent.click(screen.getByRole('radio', { name: 'Deck order' }));
  await userEvent.selectOptions(screen.getByLabelText('Start each card from'), 'Hanzi');
}

const card = () => screen.getByRole('article');

describe('Study: Practice', () => {
  it('S08: starts each card from the named side, and says which deck lacks it', async () => {
    await openStudy();
    expect(screen.getByText('Named reactions has no Hanzi side, so its cards start from the first side.')).toBeTruthy();
    expect(within(card()).getByText('Hanzi')).toBeTruthy();
    expect([...card().querySelectorAll('.tzg')].map((cell) => cell.textContent).join('')).toBe('茶');
  });

  it('S09: reveals one side per tap, and an Again brings the card back three cards later', async () => {
    await openStudy();
    await userEvent.click(screen.getByRole('button', { name: /Show next/ }));
    expect(within(card()).getByText('English')).toBeTruthy();
    expect(within(card()).queryByText('Pinyin')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /Show next/ }));
    expect(within(card()).getByText('chá')).toBeTruthy();
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '1' }));
    });
    expect(screen.getByText('Card 2 · 3 left')).toBeTruthy();
    expect(screen.getByText('0 first try · 1 again')).toBeTruthy();
  });

  it('S10: typing cha2 for the Pinyin shows chá and suggests Got it; Again still counts', async () => {
    await openStudy();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Type Pinyin' }));
    await userEvent.type(screen.getByLabelText('Type the Pinyin'), 'cha2');
    await userEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(screen.getByText('Right: you typed chá')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Got it/ }).className).toContain('suggested');
    await userEvent.click(screen.getByRole('button', { name: /Again/ }));
    expect(screen.getByText('0 first try · 1 again')).toBeTruthy();
  });

  it('G15: Practice answers with Again and Got it only', async () => {
    await openStudy();
    const grades = screen.getByRole('group', { name: 'Grade this card' });
    expect([...grades.querySelectorAll('button')].map((button) => button.firstChild?.textContent)).toEqual(['Again', 'Got it']);
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '2' }));
    });
    expect(screen.getByText('1 first try · 0 again')).toBeTruthy();
  });

  it('G1: studies a flagged deck, telling apart cards that share a key', async () => {
    await putDeck(FLAGGED);
    window.location.hash = '#/study?deck=flagged';
    render(<App />);
    await screen.findByText('Study settings');
    await userEvent.click(screen.getByRole('radio', { name: 'Deck order' }));
    await userEvent.selectOptions(screen.getByLabelText('Start each card from'), 'English');
    expect(within(card()).getByText('OK')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /Got it/ }));
    expect(within(card()).getByText('row')).toBeTruthy();
  });

  it("opens with only the deck the address names, as the Guide's Study this does", async () => {
    window.location.hash = '#/study?deck=rx';
    render(<App />);
    await screen.findByText('Study settings');
    await waitFor(() => expect((screen.getByRole('checkbox', { name: /HSK 1/ }) as HTMLInputElement).checked).toBe(false));
    expect((screen.getByRole('checkbox', { name: /Named reactions/ }) as HTMLInputElement).checked).toBe(true);
  });

  it('a new address starts afresh with only the deck it names, after settings were changed', async () => {
    await openStudy();
    await act(async () => {
      window.location.hash = '#/study?deck=rx';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    await waitFor(() => expect((screen.getByRole('checkbox', { name: /Named reactions/ }) as HTMLInputElement).checked).toBe(true));
    expect((screen.getByRole('checkbox', { name: /HSK 1/ }) as HTMLInputElement).checked).toBe(false);
  });

  it('M4: a held key does not repeat a grade', async () => {
    await openStudy();
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '2', repeat: true }));
    });
    expect(screen.getByText('Card 1 · 3 left')).toBeTruthy();
    expect(screen.getByText('0 first try · 0 again')).toBeTruthy();
  });

  it('S10: cha4 is Close and suggests Got it; tea is Not this time and suggests Again', async () => {
    await openStudy();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Type Pinyin' }));
    await userEvent.type(screen.getByLabelText('Type the Pinyin'), 'cha4');
    await userEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(screen.getByText('Close: you typed chà')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Got it/ }).className).toContain('suggested');
    await userEvent.click(screen.getByRole('button', { name: /Got it/ }));
    await userEvent.type(screen.getByLabelText('Type the Pinyin'), 'tea');
    await userEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(screen.getByText('Not this time: you typed tea')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Again/ }).className).toContain('suggested');
  });

  it('M3: the typed result is coloured by a rule that matches the markup it renders', async () => {
    await openStudy();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Type Pinyin' }));
    await userEvent.type(screen.getByLabelText('Type the Pinyin'), 'cha2');
    await userEvent.click(screen.getByRole('button', { name: 'Check' }));
    const result = screen.getByText('Right: you typed chá');
    const css = readFileSync('src/ui/styles.css', 'utf8');
    const selector = /([^{}]*\.result\.good)\s*\{/.exec(css)?.[1].trim();
    expect(selector).toBeTruthy();
    expect(result.matches(selector!)).toBe(true);
  });

  describe('autoplay', () => {
    function stubSpeech(local = true) {
      const spoken: string[] = [];
      vi.stubGlobal('speechSynthesis', {
        getVoices: () => [{ lang: 'en', localService: local }],
        cancel: () => undefined,
        speak: (utterance: { text: string }) => spoken.push(utterance.text),
      });
      vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} lang = ''; voice = null; rate = 1; });
      return spoken;
    }
    async function openSpoken() {
      await putDeck(SPOKEN);
      window.location.hash = '#/study?deck=say';
      render(<App />);
      await screen.findByText('Study settings');
      await userEvent.click(screen.getByRole('radio', { name: 'Deck order' }));
      await userEvent.selectOptions(screen.getByLabelText('Start each card from'), 'Front');
    }

    it('waits for the first tap, then speaks', async () => {
      const spoken = stubSpeech();
      await openSpoken();
      expect(spoken).toEqual([]);
      await userEvent.click(screen.getByRole('button', { name: /Show next/ }));
      await waitFor(() => expect(spoken).toEqual(['hello']));
      vi.unstubAllGlobals();
    });

    it('stays silent when the setting is off', async () => {
      await saveSettings({ ...DEFAULT_SETTINGS, autoplay: false });
      const spoken = stubSpeech();
      await openSpoken();
      await userEvent.click(screen.getByRole('button', { name: /Show next/ }));
      expect(spoken).toEqual([]);
      vi.unstubAllGlobals();
    });

    it("phase Q&A 1: Play with only an online voice asks once, and the answer is kept in Settings", async () => {
      const spoken = stubSpeech(false);
      await openSpoken();
      await userEvent.click(within(card()).getByRole('button', { name: 'Play' }));
      const question = screen.getByRole('group', { name: 'Allow online voices?' });
      expect(spoken).toEqual([]);
      await userEvent.click(within(question).getByRole('button', { name: 'Allow online voices' }));
      expect(spoken).toEqual(['hello']);
      await waitFor(async () => expect((await getSettings()).allowOnlineVoices).toBe(true));
      // The session goes on: the same card, and Play speaks with no question.
      expect(screen.getByText('Card 1 · 1 left')).toBeTruthy();
      await userEvent.click(within(card()).getByRole('button', { name: 'Play' }));
      expect(spoken).toEqual(['hello', 'hello']);
      expect(screen.queryByRole('group', { name: 'Allow online voices?' })).toBeNull();
      vi.unstubAllGlobals();
    });
  });

  it('says there is nothing to study when no deck is ticked', async () => {
    await openStudy();
    await userEvent.click(screen.getByRole('checkbox', { name: /HSK 1/ }));
    await userEvent.click(screen.getByRole('checkbox', { name: /Named reactions/ }));
    expect(screen.getByRole('heading', { name: 'No cards to study' })).toBeTruthy();
  });
});
