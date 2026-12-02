import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseDeck } from '../../format';
import { inRepo } from '../../github';
import { clearRemoval, getMedia, listDecks, listRemovals, listRepos, markRemoval, mediaKey, openDb, putDeck, putMedia, resetDb, saveRepos, type LoadedDeck } from '../../store';
import { AppDataProvider, useAppData } from '../AppData';
import { finishRemovals, forgetRepo } from './refresh';

const read = parseDeck('#columns:A|B\nx|y\n', 'a.txt');
if (!read.ok) throw new Error('fixture does not read');
const stored = (id: string, repo: LoadedDeck['repo'], path: string): LoadedDeck => ({
  id, repo, path, url: `https://example.org/${path}`, sha: null, deck: read.deck, flagged: [], fetchedAt: '2026-12-01T00:00:00.000Z',
});
const kept = stored('learner/kept@main:a.txt', { owner: 'learner', repo: 'kept', branch: 'main' }, 'a.txt');
const gone = stored('learner/gone@main:hsk1/a.txt', { owner: 'learner', repo: 'gone', branch: 'main' }, 'hsk1/a.txt');
// A new deck Phase 5's editor saved to a repo the Library doesn't list (S43).
const unlisted = stored('learner/new-decks@main:words.txt', { owner: 'learner', repo: 'new-decks', branch: 'main' }, 'words.txt');
const pasted = stored('local:pasted-1.txt', null, 'pasted-1.txt');
const goneMedia = mediaKey({ owner: 'learner', repo: 'gone', branch: 'main' }, 'hsk1/m.svg', 's1');
const ids = async () => (await listDecks()).map((loaded) => loaded.id).sort();

/** The ids of the decks the app lists, less the bundled ones, once the store has answered. */
function ListedIds() {
  const { decks, ready } = useAppData();
  return ready ? <p>{decks.filter((loaded) => !loaded.id.startsWith('chendaniely/')).map((loaded) => loaded.id).join(' ')}</p> : null;
}

/** The decks store's getAll calls since the spy began: none means no deck was read whole. */
function deckReads() {
  const getAll = vi.spyOn(IDBObjectStore.prototype, 'getAll');
  const get = vi.spyOn(IDBObjectStore.prototype, 'get');
  return () => [...getAll.mock.contexts, ...get.mock.contexts].filter((store) => (store as IDBObjectStore).name === 'decks').length;
}

beforeEach(async () => {
  await resetDb();
  for (const deck of [kept, gone, unlisted, pasted]) await putDeck(deck);
  await putMedia(goneMedia, new Blob(['<svg xmlns="http://www.w3.org/2000/svg"/>']));
  await saveRepos([{ owner: 'learner', repo: 'kept' }, { owner: 'learner', repo: 'gone', folder: 'hsk1' }]);
});

describe('a Remove the app closed during (rereview 4a, Minor 2)', () => {
  it("one write takes the entry off the Library's list and marks it", async () => {
    await markRemoval({ owner: 'learner', repo: 'gone', folder: 'hsk1' });
    expect(await listRepos()).toEqual([{ owner: 'learner', repo: 'kept' }]);
    expect(await listRemovals()).toEqual([{ owner: 'learner', repo: 'gone', folder: 'hsk1' }]);
    // The Library saving its list meanwhile keeps the mark.
    await saveRepos([{ owner: 'learner', repo: 'kept' }, { owner: 'learner', repo: 'more' }]);
    expect(await listRemovals()).toEqual([{ owner: 'learner', repo: 'gone', folder: 'hsk1' }]);
  });

  it('is finished at the next start: its decks and media go, and so does its mark', async () => {
    await markRemoval({ owner: 'learner', repo: 'gone', folder: 'hsk1' });
    expect(await finishRemovals()).toBe(1);
    expect(await ids()).toEqual([kept.id, unlisted.id, pasted.id].sort());
    expect(await getMedia(goneMedia)).toBeUndefined();
    expect(await listRemovals()).toEqual([]);
    expect(await listRepos()).toEqual([{ owner: 'learner', repo: 'kept' }]);
  });

  it('leaves a deck saved for a repo the Library does not list, at every start (S43)', async () => {
    expect(await finishRemovals()).toBe(0);
    expect(await ids()).toEqual([kept.id, gone.id, unlisted.id, pasted.id].sort());
  });

  it('keeps the decks and media of a marked entry another listed entry still covers, and clears the mark', async () => {
    // Spec I1: the mark, in another spelling and on main, covers kept's deck, which the listed learner/kept covers too.
    const keptMedia = mediaKey({ owner: 'learner', repo: 'kept', branch: 'main' }, 'm.svg', 'k1');
    await putDeck({ ...kept, media: { 'm.svg': 'k1' } });
    await putMedia(keptMedia, new Blob(['<svg xmlns="http://www.w3.org/2000/svg"/>']));
    await markRemoval({ owner: 'Learner', repo: 'Kept', branch: 'main' });
    expect(await listRepos()).toEqual([{ owner: 'learner', repo: 'kept' }, { owner: 'learner', repo: 'gone', folder: 'hsk1' }]);
    expect(await finishRemovals()).toBe(1);
    expect(await ids()).toEqual([kept.id, gone.id, unlisted.id, pasted.id].sort());
    expect(await getMedia(keptMedia)).toBeDefined();
    expect(await listRemovals()).toEqual([]);
  });

  it("never runs on a record that isn't a list of repos: nothing goes, and the record stays as it was", async () => {
    await (await openDb()).put('meta', [{ owner: 'learner' }, { owner: 'learner', repo: 'gone', removing: true }] as never, 'repos');
    expect(await finishRemovals()).toBe(0);
    expect(await ids()).toHaveLength(4);
    expect(await (await openDb()).get('meta', 'repos')).toEqual([{ owner: 'learner' }, { owner: 'learner', repo: 'gone', removing: true }]);
  });

  it('start council reliability 6: finishing a Remove reads deck ids, never a deck', async () => {
    await markRemoval({ owner: 'learner', repo: 'gone', folder: 'hsk1' });
    const reads = deckReads();
    await finishRemovals();
    await forgetRepo({ owner: 'learner', repo: 'kept' });
    expect(reads()).toBe(0);
    expect(await ids()).toEqual([unlisted.id, pasted.id].sort());
  });

  it('runs as the app starts, before it lists the decks', async () => {
    await markRemoval({ owner: 'learner', repo: 'gone', folder: 'hsk1' });
    render(
      <AppDataProvider>
        <ListedIds />
      </AppDataProvider>,
    );
    expect((await screen.findByText(/local:pasted-1\.txt/)).textContent).toBe([kept.id, unlisted.id, pasted.id].sort().join(' '));
  });
});

describe("standards M2: an entry in the repos list the app can't read", () => {
  // A later version's entry, say, or one Phase 6's restore brought back from an older shape.
  const odd = { owner: 'learner', name: 'from-another-version' };

  it('is skipped by the list and kept by every write, and while it is there a start finishes nothing', async () => {
    await (await openDb()).put('meta', [{ owner: 'learner', repo: 'kept' }, odd, { owner: 'learner', repo: 'gone', folder: 'hsk1' }] as never, 'repos');
    expect(await listRepos()).toEqual([{ owner: 'learner', repo: 'kept' }, { owner: 'learner', repo: 'gone', folder: 'hsk1' }]);
    await saveRepos([{ owner: 'learner', repo: 'kept' }, { owner: 'learner', repo: 'gone', folder: 'hsk1' }, { owner: 'learner', repo: 'more' }]);
    await markRemoval({ owner: 'learner', repo: 'gone', folder: 'hsk1' });
    expect(await listRepos()).toEqual([{ owner: 'learner', repo: 'kept' }, { owner: 'learner', repo: 'more' }]);
    // The entry it can't read might cover the mark's decks: finishing the Remove waits, deleting nothing.
    expect(await finishRemovals()).toBe(0);
    expect(await ids()).toHaveLength(4);
    // Remove's own last write still clears its mark, and keeps the entry it can't read.
    await clearRemoval({ owner: 'learner', repo: 'gone', folder: 'hsk1' });
    expect(await (await openDb()).get('meta', 'repos')).toEqual([{ owner: 'learner', repo: 'kept' }, { owner: 'learner', repo: 'more' }, odd]);
  });
});

describe("a store id's repo, branch and path (inRepo)", () => {
  it('reads them from the id, the repo in any case', () => {
    expect(inRepo('Learner/Chinese@feature/x:hsk1/ch3.txt', { owner: 'learner', repo: 'chinese' })).toEqual({ branch: 'feature/x', path: 'hsk1/ch3.txt' });
    expect(inRepo('learner/chinese-2@main:a.txt', { owner: 'learner', repo: 'chinese' })).toBeNull();
    expect(inRepo('local:pasted-1.txt', { owner: 'learner', repo: 'chinese' })).toBeNull();
  });
});
