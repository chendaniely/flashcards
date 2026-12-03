import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseDeck } from '../../format';
import { writeLog } from '../../progress';
import { addUnsaved, putDeck, resetDb, saveRepos, type LoadedDeck } from '../../store';
import { FakeGitHub } from '../../test/fake-github';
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

describe("a deck's line in the Library follows the mine box (Task 14's review, standards I2, spec I2)", () => {
  it('ticked, it says to commit the file in place once the log is read; unticked, it no longer does', async () => {
    const gh = new FakeGitHub({
      repos: [{ ...repo, files: [{ path: 'words.txt', text: '#deck:Words\n#columns:English|Hanzi\n#key:Hanzi\ntea|茶\n' }, { path: 'words.reviews.tsv', text: writeLog([{ time: '2026-11-20T09:00:00.000Z', key: '茶', event: 'review', direction: 'English>Hanzi', grade: 'good' }]) }] }],
    });
    vi.stubGlobal('fetch', gh.fetch);
    render(<App />);
    const article = await screen.findByRole('article', { name: 'a-course/decks @ main decks' });
    const line = () => within(article).getByRole('group', { name: 'Progress: Words' });
    expect(within(await within(article).findByRole('group', { name: 'Progress: Words' })).getByText('1 review kept on this device only; export to keep a copy.')).toBeTruthy();
    const box = within(article).getByRole('checkbox', { name: /This repo's progress is mine/ });
    await userEvent.click(box);
    await waitFor(() => expect(line().textContent).toMatch(/Commit it as words\.reviews\.tsv in a-course\/decks \(branch main\), in place of the one there\./));
    expect(within(line()).getByText('1 review kept on this device; export to save them to the repo.')).toBeTruthy();
    await userEvent.click(box);
    await waitFor(() => expect(within(line()).getByText('1 review kept on this device only; export to keep a copy.')).toBeTruthy());
    expect(line().textContent).not.toMatch(/Commit it as|in place of the one there/);
  });
});
