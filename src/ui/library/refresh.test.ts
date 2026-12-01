import { beforeEach, describe, expect, it, vi } from 'vitest';
import { validateDeck } from '../../format';
import { RateLimitError, RequestTimeoutError } from '../../github';
import { getDeck, hasMedia, listDecks, resetDb } from '../../store';
import { FakeGitHub, type FakeFile } from '../../test/fake-github';
import { builtinDecks, syncBuiltinDecks } from './builtin';
import { deckLocation } from './location';
import { errorMessage } from './messages';
import { forgetRepo, isDeckCandidate, MAX_DECK_BYTES, refreshRepo } from './refresh';

/** A public repo on a fake api.github.com, in place of the global fetch. */
function github(repo: string, files: FakeFile[]): FakeGitHub {
  const fake = new FakeGitHub({ repos: [{ owner: 'learner', repo, branch: 'main', files }] });
  vi.stubGlobal('fetch', vi.fn(fake.fetch));
  return fake;
}

const CHAPTER = '#deck:Chapter 1\n#columns:English|Hanzi|Picture\n#key:Hanzi\ncat|猫|![a cat](media/cat.svg)\ndog|狗|![a dog](https://example.org/dog.png)\n';
const SVG = '<svg xmlns="http://www.w3.org/2000/svg"/>';

beforeEach(async () => {
  await resetDb();
});

describe('refreshRepo', () => {
  it('S11, G8: reads the decks in the folder, skips other files with the reason, and fetches no media', async () => {
    const fake = github('chinese', [
      { path: 'hsk1/chapter-1.txt', text: CHAPTER },
      { path: 'hsk1/README.md', text: '# HSK 1\n\nNotes.\n' },
      { path: 'hsk1/media/cat.svg', text: SVG },
      { path: 'hsk1/chapter-1.reviews.tsv', text: 'time\tkey\n' },
      { path: 'other/deck.txt', text: '#columns:A|B\nx|y\n' },
    ]);
    const report = await refreshRepo({ owner: 'learner', repo: 'chinese', folder: 'hsk1' });
    expect(report.decks.map((loaded) => [loaded.id, loaded.deck.settings.deck])).toEqual([['learner/chinese@main:hsk1/chapter-1.txt', 'Chapter 1']]);
    expect(report.skipped).toEqual([{ path: 'hsk1/README.md', reason: 'No front matter: a block deck starts with a line of ---, its settings, then another ---.', kept: false }]);
    expect(fake.requests).toEqual([
      '/repos/learner/chinese',
      '/repos/learner/chinese/git/trees/main?recursive=1',
      '/repos/learner/chinese/contents/hsk1/README.md?ref=main',
      '/repos/learner/chinese/contents/hsk1/chapter-1.txt?ref=main',
    ]);
    // The deck records the SHA of the media file it names, for a card to fetch on first show.
    const stored = await getDeck('learner/chinese@main:hsk1/chapter-1.txt');
    expect(stored?.url).toBe('https://raw.githubusercontent.com/learner/chinese/main/hsk1/chapter-1.txt');
    expect(stored?.media).toEqual({ 'hsk1/media/cat.svg': fake.sha('learner', 'chinese', 'hsk1/media/cat.svg') });
    expect(await hasMedia(`learner/chinese@main:hsk1/media/cat.svg#${stored?.media?.['hsk1/media/cat.svg']}`)).toBe(false);
  });

  it('G12: lists a deck whose cards repeat a key, and the repeat is flagged', async () => {
    github('dupes', [{ path: 'hsk.txt', text: '#columns:English|Hanzi\n#key:Hanzi\nOK|行\nrow|行\n' }]);
    const report = await refreshRepo({ owner: 'learner', repo: 'dupes' });
    expect(report.decks).toHaveLength(1);
    expect(validateDeck(report.decks[0].deck).map((issue) => issue.message)).toEqual(['Card 2 repeats the key "行" of card 1.']);
  });

  it('fetches only what changed, and drops a deck deleted from the repo', async () => {
    const fake = github('small', [
      { path: 'a.txt', text: '#columns:A|B\nx|y\n' },
      { path: 'b.txt', text: '#columns:A|B\nz|w\n' },
    ]);
    expect((await refreshRepo({ owner: 'learner', repo: 'small' })).fetched).toBe(2);
    const before = fake.requests.length;
    expect((await refreshRepo({ owner: 'learner', repo: 'small' })).fetched).toBe(0);
    expect(fake.requests.length - before).toBe(1); // the tree only: the default branch is remembered
    fake.setFile('learner', 'small', 'b.txt', null);
    await refreshRepo({ owner: 'learner', repo: 'small' });
    expect((await listDecks()).map((loaded) => loaded.path)).toEqual(['a.txt']);
    await forgetRepo({ owner: 'learner', repo: 'small' });
    expect(await listDecks()).toEqual([]);
  });

  it('R8: a deck that no longer reads keeps its last good copy, flagged as kept', async () => {
    const fake = github('broken', [{ path: 'a.txt', text: '#columns:A|B\nx|y\n' }]);
    await refreshRepo({ owner: 'learner', repo: 'broken' });
    fake.setFile('learner', 'broken', 'a.txt', '#columns:A|B\nx|y|z\n');
    const report = await refreshRepo({ owner: 'learner', repo: 'broken' });
    expect(report.skipped).toEqual([{ path: 'a.txt', reason: 'Line 2 has 3 cells, but there are 2 sides.', kept: true }]);
    expect(report.decks.map((loaded) => loaded.path)).toEqual(['a.txt']);
    expect((await listDecks()).map((loaded) => loaded.deck.cards[0].values.B)).toEqual(['y']);
  });

  it("G8: GitHub's hourly limit stops a refresh partway, keeping what it read and saying when it can go on", async () => {
    const fake = github('busy', [
      { path: 'a.txt', text: '#columns:A|B\nx|y\n' },
      { path: 'b.txt', text: '#columns:A|B\nz|w\n' },
      { path: 'c.txt', text: '#columns:A|B\nu|v\n' },
    ]);
    fake.answer('/repos/learner/busy/contents/b.txt', { status: 403, body: {}, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1764547200' } });
    const report = await refreshRepo({ owner: 'learner', repo: 'busy' });
    expect(report.limited).toEqual({ resetAt: new Date(1764547200 * 1000), unread: 2 });
    expect((await listDecks()).map((loaded) => loaded.path)).toEqual(['a.txt']);
    // The next refresh reads the rest.
    expect((await refreshRepo({ owner: 'learner', repo: 'busy' })).fetched).toBe(2);
  });

  it('R19: a tree GitHub truncated removes nothing; an empty repo has no decks', async () => {
    const fake = github('huge', [{ path: 'a.txt', text: '#columns:A|B\nx|y\n' }]);
    await refreshRepo({ owner: 'learner', repo: 'huge' });
    fake.answer('/repos/learner/huge/git/trees/main', { status: 200, body: { truncated: true, tree: [] } });
    expect((await refreshRepo({ owner: 'learner', repo: 'huge' })).truncated).toBe(true);
    expect((await listDecks()).map((loaded) => loaded.path)).toEqual(['a.txt']);
    fake.answer('/repos/learner/huge/git/trees/main', { status: 409, body: { message: 'Git Repository is empty.' } });
    expect((await refreshRepo({ owner: 'learner', repo: 'huge', folder: 'none' })).decks).toEqual([]);
  });

  it('S16: skips a deck file too large to read, with the reason', async () => {
    const fake = github('big', []);
    fake.answer('/repos/learner/big/git/trees/main', { status: 200, body: { truncated: false, tree: [{ path: 'huge.txt', type: 'blob', sha: 'h1', size: MAX_DECK_BYTES + 1 }] } });
    const report = await refreshRepo({ owner: 'learner', repo: 'big' });
    expect(report.skipped).toEqual([{ path: 'huge.txt', reason: 'It is 2.0 MB; decks can be up to 2 MB.', kept: false }]);
  });
});

describe('refreshRepo without a network', () => {
  it('fails with the fetch error and leaves the decks already on the device alone', async () => {
    github('kept', [{ path: 'a.txt', text: '#columns:A|B\nx|y\n' }]);
    await refreshRepo({ owner: 'learner', repo: 'kept' });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );
    const error = await refreshRepo({ owner: 'learner', repo: 'kept', branch: 'main' }).catch((e: unknown) => e);
    expect(errorMessage(error)).toBe("Couldn't reach GitHub. Decks already on this device still work offline.");
    expect((await listDecks()).map((loaded) => loaded.path)).toEqual(['a.txt']);
  });
});

describe('helpers', () => {
  it('finds deck candidates', () => {
    expect(['a.txt', 'b.md', 'c.csv', 'd.tsv', 'd.reviews.tsv', 'e.png', 'README'].filter(isDeckCandidate)).toEqual(['a.txt', 'b.md', 'c.csv', 'd.tsv']);
  });

  it("gives one id and URL for a repo deck however it's opened", async () => {
    expect(await deckLocation({ owner: 'learner', repo: 'decks', branch: 'feature/new' }, 'hsk 1/a.txt')).toEqual({
      id: 'learner/decks@feature/new:hsk 1/a.txt',
      url: 'https://raw.githubusercontent.com/learner/decks/feature/new/hsk%201/a.txt',
      branch: 'feature/new',
    });
  });

  it('says what went wrong in a sentence', () => {
    const message = errorMessage(new RateLimitError(new Date('2026-11-30T18:30:00Z')));
    expect(message).toMatch(/^GitHub's hourly limit for this device \(60 requests without sign-in\) is used up\. It resets at /);
    expect(errorMessage(new TypeError('Failed to fetch'))).toBe("Couldn't reach GitHub. Decks already on this device still work offline.");
    expect(errorMessage(new RequestTimeoutError())).toBe("GitHub didn't answer within 30 seconds. Check the connection, then try again.");
    expect(errorMessage(new Error('GitHub answered 500 for /x.'))).toBe('GitHub answered 500 for /x.');
  });
});

describe('the built-in decks', () => {
  it("are this repo's decks/ folder, keyed to the app's repo and served beside the app", () => {
    const { decks, skipped } = builtinDecks();
    expect(decks.map((loaded) => loaded.deck.settings.deck).sort()).toEqual(['Data wrangling Rosetta', 'HSK 1 · first words', 'Machine learning concepts', 'Named reactions']);
    expect(skipped.map((file) => file.path)).toEqual(['decks/LICENSE.md', 'decks/README.md']);
    for (const loaded of decks) {
      expect(loaded.id).toBe(`chendaniely/flashcards@main:${loaded.path}`);
      expect(loaded.url).toBe(new URL(`${import.meta.env.BASE_URL}${loaded.path}`, window.location.origin).href);
    }
  });

  it('go into the store once, and are left alone when unchanged', async () => {
    await syncBuiltinDecks();
    const first = await listDecks();
    await syncBuiltinDecks();
    expect(await listDecks()).toEqual(first);
  });
});
