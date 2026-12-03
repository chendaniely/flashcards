import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseDeck } from '../../format';
import { addUnsaved, putDeck, resetDb, saveRepos, type LoadedDeck } from '../../store';
import { App } from '../App';
import { forgetRefreshes } from './refreshes';

const result = parseDeck('#deck:Words\n#columns:English|Hanzi\n#key:Hanzi\ntea|茶\n', 'words.txt');
if (!result.ok) throw new Error('fixture');
const repo = { owner: 'a-course', repo: 'decks', branch: 'main' };
const deck: LoadedDeck = { id: 'a-course/decks@main:words.txt', repo, path: 'words.txt', url: 'https://example.org/words.txt', sha: 'b1', deck: result.deck, flagged: [], fetchedAt: '2026-11-30T00:00:00Z' };

beforeEach(async () => {
  forgetRefreshes();
  await resetDb();
  await saveRepos([repo]);
  await putDeck(deck);
  await addUnsaved(deck.id, { time: '2026-12-01T09:00:00.000Z', key: '茶', event: 'review', direction: 'English>Hanzi', grade: 'good' });
  window.location.hash = '#/library';
});

describe('a deck leaving the device with reviews kept only here (council R8)', () => {
  it('Remove asks first, and does nothing when told no', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<App />);
    const article = await screen.findByRole('article', { name: 'a-course/decks @ main decks' });
    await userEvent.click(within(article).getByRole('button', { name: 'Remove' }));
    expect(confirm).toHaveBeenCalledWith('1 review of a-course/decks @ main is kept on this device only. Remove the repo anyway? It stays on this device, under "Progress for decks no longer here", to export.');
    expect(screen.getByRole('article', { name: 'a-course/decks @ main decks' })).toBeTruthy();
  });

  it('once removed, the Library lists the progress left behind, with Export', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<App />);
    const article = await screen.findByRole('article', { name: 'a-course/decks @ main decks' });
    await userEvent.click(within(article).getByRole('button', { name: 'Remove' }));
    const orphans = await screen.findByRole('article', { name: 'Progress for decks no longer here' });
    expect(within(orphans).getByText(deck.id)).toBeTruthy();
    expect(within(orphans).getByText('· 1 review', { exact: false })).toBeTruthy();
    expect(within(orphans).getByRole('button', { name: `Export progress for ${deck.id}` })).toBeTruthy();
  });
});
