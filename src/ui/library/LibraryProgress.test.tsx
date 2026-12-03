import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseDeck } from '../../format';
import { forgetUnchecked, writeLog } from '../../progress';
import { addUnsaved, listDecks, putDeck, resetDb, saveRepos, type LoadedDeck } from '../../store';
import { FakeGitHub } from '../../test/fake-github';
import { App } from '../App';
import { forgetRefreshes } from './refreshes';

// The store as it is, listDecks spied on so a test can wait for the decks to reload.
vi.mock('../../store', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../store')>();
  return { ...actual, listDecks: vi.fn(actual.listDecks) };
});

const result = parseDeck('#deck:Words\n#columns:English|Hanzi\n#key:Hanzi\ntea|茶\n', 'words.txt');
if (!result.ok) throw new Error('fixture');
const repo = { owner: 'a-course', repo: 'decks', branch: 'main' };
const deck: LoadedDeck = { id: 'a-course/decks@main:words.txt', repo, path: 'words.txt', url: 'https://example.org/words.txt', sha: 'b1', deck: result.deck, flagged: [], fetchedAt: '2026-11-30T00:00:00Z' };

beforeEach(async () => {
  forgetRefreshes();
  forgetUnchecked();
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

  it("an Export that couldn't reach GitHub is still said after an offline Refresh reloads the decks, until a refresh checks the log (Task 14's re-review, N1)", async () => {
    const gh = new FakeGitHub({
      repos: [{ ...repo, files: [{ path: 'words.txt', text: '#deck:Words\n#columns:English|Hanzi\n#key:Hanzi\ntea|茶\n' }, { path: 'words.reviews.tsv', text: writeLog([{ time: '2026-11-20T09:00:00.000Z', key: '茶', event: 'review', direction: 'English>Hanzi', grade: 'good' }]) }] }],
    });
    vi.stubGlobal('fetch', gh.fetch);
    URL.createObjectURL = vi.fn(() => 'blob:progress');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    render(<App />);
    const article = await screen.findByRole('article', { name: 'a-course/decks @ main decks' });
    const line = () => within(article).getByRole('group', { name: 'Progress: Words' });
    const COMMIT = /Commit it as words\.reviews\.tsv in a-course\/decks \(branch main\), in place of the one there\./;
    const UNCHECKED = /Export couldn't reach GitHub to check it since/;
    await within(article).findByRole('group', { name: 'Progress: Words' });
    await userEvent.click(within(article).getByRole('checkbox', { name: /This repo's progress is mine/ }));
    await waitFor(() => expect(line().textContent).toMatch(COMMIT));

    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => { throw new TypeError('Failed to fetch'); }));
    await userEvent.click(within(line()).getByRole('button', { name: 'Export progress' }));
    expect((await within(line()).findByRole('status')).textContent).toMatch(/^Couldn't reach GitHub to check words\.reviews\.tsv/);
    await waitFor(() => expect(line().textContent).toMatch(UNCHECKED));

    // An offline Refresh fails, then reloads the decks (new deck objects): the line still warns.
    const reloads = vi.mocked(listDecks).mock.calls.length;
    await userEvent.click(within(article).getByRole('button', { name: 'Refresh' }));
    await waitFor(() => expect(vi.mocked(listDecks).mock.calls.length).toBeGreaterThan(reloads));
    await act(async () => {
      await vi.mocked(listDecks).mock.results[reloads]?.value;
    });
    expect(within(article).getByRole('alert').textContent).toMatch(/Couldn't reach GitHub/);
    expect(line().textContent).toMatch(UNCHECKED);
    expect(line().textContent).not.toMatch(/Commit it as|in place of the one there/);

    // A Refresh that reaches GitHub checks the log: the file is named as the one to commit again.
    vi.stubGlobal('fetch', gh.fetch);
    await userEvent.click(await within(article).findByRole('button', { name: 'Refresh' }));
    await waitFor(() => expect(line().textContent).toMatch(COMMIT));
    expect(line().textContent).not.toMatch(UNCHECKED);
  });
});
