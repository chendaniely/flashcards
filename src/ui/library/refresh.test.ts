import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseDeck, validateDeck } from '../../format';
import { RateLimitError, readBytes, readText, RequestTimeoutError } from '../../github';
import { writeLog } from '../../progress';
import { getDeck, getMedia, getSkipped, listDecks, mediaKey, putDeck, putMedia, resetDb } from '../../store';
import { FakeGitHub, type FakeFile } from '../../test/fake-github';
import { builtinDecks } from './builtin';
import { covers, deckLocation } from './location';
import { errorMessage } from './messages';
import { forgetRepo, isDeckCandidate, MAX_DECK_BYTES, refreshRepo, SPREADSHEET_SKIPPED, WORKBOOK_SKIPPED } from './refresh';

// The read helpers are watched, running as they are, so a test can say which paths a refresh asked for.
vi.mock('../../github', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../github')>();
  return { ...actual, readText: vi.fn(actual.readText), readBytes: vi.fn(actual.readBytes) };
});

vi.mock('../../format', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../format')>();
  return { ...actual, parseDeck: vi.fn(actual.parseDeck) };
});

afterEach(() => {
  vi.mocked(parseDeck).mockReset(); // back to the real parser (restoreMocks leaves a vi.fn's own implementations)
});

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
    expect((await listDecks()).map((loaded) => [loaded.id, loaded.deck.settings.deck])).toEqual([['learner/chinese@main:hsk1/chapter-1.txt', 'Chapter 1']]);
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
    expect(await getMedia(`learner/chinese@main:hsk1/media/cat.svg#${stored?.media?.['hsk1/media/cat.svg']}`)).toBeUndefined();
  });

  it("lists a repo's Excel workbook as skipped, saying what to do, and never reads it (Dan, phase 3 Q&A item 2)", async () => {
    const fake = github('sheets', [
      { path: 'hsk1/ch3.xlsx', bytes: Buffer.from('PK') },
      { path: 'hsk1/ch2.txt', text: '#columns:English|Hanzi\ntea|茶\n' },
      { path: 'other/ch9.xlsx', bytes: Buffer.from('PK') },
    ]);
    vi.mocked(readText).mockClear();
    vi.mocked(readBytes).mockClear();
    const report = await refreshRepo({ owner: 'learner', repo: 'sheets', folder: 'hsk1' });
    expect(report.skipped).toEqual([{ path: 'hsk1/ch3.xlsx', reason: WORKBOOK_SKIPPED }]);
    // Import's route first, which keeps the settings; CSV UTF-8 second (ruling R12). S70's words, both routes, still match.
    expect(WORKBOOK_SKIPPED).toMatch(/Import \/ Export page, download its deck file.*CSV UTF-8/);
    // Only the tree, and the one deck: no request, and no read helper, for a workbook's path.
    expect(fake.requests).toEqual(['/repos/learner/sheets', '/repos/learner/sheets/git/trees/main?recursive=1', '/repos/learner/sheets/contents/hsk1/ch2.txt?ref=main']);
    expect(vi.mocked(readText).mock.calls.map(([, path]) => path)).toEqual(['hsk1/ch2.txt']);
    expect(vi.mocked(readBytes)).not.toHaveBeenCalled();
    expect((await listDecks()).map((loaded) => loaded.path)).toEqual(['hsk1/ch2.txt']);
  });

  it('lists a workbook in capitals, and the other spreadsheet types, as skipped with a reason that fits them, and never reads them (Task 8a\'s review, S-M3)', async () => {
    const fake = github('sheets', [
      { path: 'hsk1/CH4.XLSX', bytes: Buffer.from('PK') },
      { path: 'hsk1/old.xls', bytes: Buffer.from('PK') },
      { path: 'hsk1/macro.xlsm', bytes: Buffer.from('PK') },
      { path: 'hsk1/sheet.ods', bytes: Buffer.from('PK') },
      { path: 'hsk1/notes.numbers', bytes: Buffer.from('PK') },
      { path: 'hsk1/ch2.txt', text: '#columns:English|Hanzi\ntea|茶\n' },
    ]);
    const report = await refreshRepo({ owner: 'learner', repo: 'sheets', folder: 'hsk1' });
    const byPath = (a: { path: string }, b: { path: string }) => a.path.localeCompare(b.path);
    expect([...report.skipped].sort(byPath)).toEqual(
      [
        { path: 'hsk1/CH4.XLSX', reason: WORKBOOK_SKIPPED },
        { path: 'hsk1/macro.xlsm', reason: SPREADSHEET_SKIPPED },
        { path: 'hsk1/notes.numbers', reason: SPREADSHEET_SKIPPED },
        { path: 'hsk1/old.xls', reason: SPREADSHEET_SKIPPED },
        { path: 'hsk1/sheet.ods', reason: SPREADSHEET_SKIPPED },
      ].sort(byPath),
    );
    expect(SPREADSHEET_SKIPPED).toMatch(/Save it as \.xlsx or CSV UTF-8, then open it on the Import \/ Export page/);
    expect(fake.requests.filter((request) => /xls|ods|numbers/i.test(request))).toEqual([]);
  });

  it("says what CSV loses: Excel saves only the active sheet, so the settings sheet's key, tts and name go, and the deck file from Import keeps them (Task 8a's review, S-I2)", () => {
    expect(WORKBOOK_SKIPPED).toMatch(/which keeps its settings \(its key, speech and name\).*only its cards sheet is saved, so the settings are lost/);
    expect(WORKBOOK_SKIPPED).toMatch(/download its deck file for your repo, and commit that, which keeps its settings/);
  });

  it('goal F1: a text file whose first row names one side, a LICENSE.txt say, is skipped with that reason', async () => {
    github('licensed', [
      { path: 'LICENSE.txt', text: 'MIT License\n\nPermission is hereby granted, free of charge, to any person\n' },
      { path: 'words.txt', text: '#columns:English|Hanzi\ntea|茶\n' },
    ]);
    const report = await refreshRepo({ owner: 'learner', repo: 'licensed' });
    expect((await listDecks()).map((loaded) => loaded.path)).toEqual(['words.txt']);
    expect(report.skipped).toEqual([
      { path: 'LICENSE.txt', reason: 'Line 1 names one side, and a deck needs at least two. If you pasted it, paste only the deck itself.', kept: false },
    ]);
  });

  it("the Phase 2 end council's goal fit 4: a review log saved under another name is skipped, saying what it is and the name to give it, and remembered", async () => {
    const log = writeLog([{ time: '2026-12-01T09:00:00.000Z', key: '茶', event: 'review', direction: 'English>Hanzi', grade: 'good' }]);
    const fake = github('renamed', [
      { path: 'hsk/words.txt', text: '#columns:English|Hanzi\ntea|茶\n' },
      { path: 'hsk/words.reviews.tsv', text: log },
      { path: 'hsk/words.reviews (1).tsv', text: log },
      { path: 'hsk/words.reviews-2.tsv', text: log },
      // Named like one, but not a log: its own reason stays.
      { path: 'hsk/notes.reviews-old.tsv', text: 'just a note\n' },
    ]);
    const report = await refreshRepo({ owner: 'learner', repo: 'renamed' });
    expect((await listDecks()).map((loaded) => loaded.path)).toEqual(['hsk/words.txt']);
    const reason = "This is a review log saved under another name, so it isn't read: name it hsk/words.reviews.tsv, beside its deck, for the app to read it as that deck's log.";
    const byPath = (files: { path: string }[]) => [...files].sort((a, b) => (a.path < b.path ? -1 : 1));
    expect(byPath(report.skipped)).toEqual([
      { path: 'hsk/notes.reviews-old.tsv', reason: 'Line 1 names one side, and a deck needs at least two. If you pasted it, paste only the deck itself.', kept: false },
      { path: 'hsk/words.reviews (1).tsv', reason, kept: false },
      { path: 'hsk/words.reviews-2.tsv', reason, kept: false },
    ]);
    // Remembered by its SHA, as any file that isn't a deck: the next refresh says so again without reading it.
    const before = fake.requests.length;
    expect(byPath((await refreshRepo({ owner: 'learner', repo: 'renamed' })).skipped)).toEqual(byPath(report.skipped));
    expect(fake.requests.slice(before).filter((request) => request.includes('/contents/'))).toEqual([]);
  });

  it('G12: lists a deck whose cards repeat a key, and the repeat is flagged', async () => {
    github('dupes', [{ path: 'hsk.txt', text: '#columns:English|Hanzi\n#key:Hanzi\nOK|行\nrow|行\n' }]);
    await refreshRepo({ owner: 'learner', repo: 'dupes' });
    const stored = await listDecks();
    expect(stored).toHaveLength(1);
    expect(validateDeck(stored[0].deck).map((issue) => issue.message)).toEqual(['Card 2 repeats the key "行" of card 1.']);
    // S05: the deck keeps the flag with its line in the file, for the Library to show.
    expect((await getDeck(stored[0].id))?.flagged.map((issue) => issue.message)).toEqual(['Line 4: Card 2 repeats the key "行" of card 1.']);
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
    expect((await listDecks()).map((loaded) => loaded.path)).toEqual(['a.txt']);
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
    expect((await refreshRepo({ owner: 'learner', repo: 'huge', folder: 'none' })).fetched).toBe(0);
  });

  it('S16: skips a deck file too large to read, with the reason', async () => {
    const fake = github('big', []);
    fake.answer('/repos/learner/big/git/trees/main', { status: 200, body: { truncated: false, tree: [{ path: 'huge.txt', type: 'blob', sha: 'h1', size: MAX_DECK_BYTES + 1 }] } });
    const report = await refreshRepo({ owner: 'learner', repo: 'big' });
    expect(report.skipped).toEqual([{ path: 'huge.txt', reason: 'It is 2.0 MB; decks can be up to 2 MB.', kept: false }]);
  });
});

describe('refreshRepo: what a second refresh need not read', () => {
  it('I1: a file that did not read as a deck, and a kept deck, are not fetched again while their SHA is the same', async () => {
    const fake = github('quiet', [
      { path: 'README.md', text: '# Notes\n' },
      { path: 'a.txt', text: '#columns:A|B\nx|y\n' },
    ]);
    const ref = { owner: 'learner', repo: 'quiet' };
    await refreshRepo(ref);
    fake.setFile('learner', 'quiet', 'a.txt', '#columns:A|B\nx|y|z\n');
    expect((await refreshRepo(ref)).skipped.map((file) => [file.path, file.kept])).toEqual([['README.md', false], ['a.txt', true]]);
    const before = fake.requests.length;
    const report = await refreshRepo(ref);
    expect(fake.requests.length - before).toBe(1); // the tree only
    expect(report.fetched).toBe(0);
    expect(report.skipped.map((file) => [file.path, file.kept, file.reason.length > 0])).toEqual([['README.md', false, true], ['a.txt', true, true]]);
    expect((await listDecks()).map((loaded) => loaded.path)).toEqual(['a.txt']);
    // A fixed deck is read again, and no longer flagged.
    fake.setFile('learner', 'quiet', 'a.txt', '#columns:A|B\nx|new\n');
    const fixed = await refreshRepo(ref);
    expect(fixed.fetched).toBe(1);
    expect(fixed.skipped.map((file) => file.path)).toEqual(['README.md']);
  });

  it('I1: many non-deck files ahead of a deck do not stop a limited refresh reaching it', async () => {
    const fake = new FakeGitHub({
      repos: [{ owner: 'learner', repo: 'notes', branch: 'main', files: [...['a', 'b', 'c'].map((name) => ({ path: `${name}.md`, text: 'notes\n' })), { path: 'z.txt', text: '#columns:A|B\nx|y\n' }] }],
    });
    let reads = 0;
    const limit = { value: 3 };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        if (new Request(input).url.includes('/contents/') && (reads += 1) > limit.value) {
          return new Response('{}', { status: 403, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1764547200' } });
        }
        return fake.fetch(input, init);
      }),
    );
    const first = await refreshRepo({ owner: 'learner', repo: 'notes' });
    expect(first.limited?.unread).toBe(1);
    expect(await listDecks()).toEqual([]);
    reads = 0; // the hour passes
    const second = await refreshRepo({ owner: 'learner', repo: 'notes' });
    expect(second.limited).toBeUndefined();
    expect((await listDecks()).map((loaded) => loaded.path)).toEqual(['z.txt']);
    expect(second.fetched).toBe(1);
  });
});

describe('refreshRepo: the memo follows the bytes read', () => {
  it("N1: a file that changed between the tree and its read is remembered by the SHA that was read", async () => {
    const fake = github('race', [{ path: 'README.md', text: '# Notes\n' }]);
    fake.answer('/repos/learner/race/git/trees/main', { status: 200, body: { truncated: false, tree: [{ path: 'README.md', type: 'blob', sha: 'stale-sha', size: 8 }] } });
    await refreshRepo({ owner: 'learner', repo: 'race' });
    const before = fake.requests.length;
    const report = await refreshRepo({ owner: 'learner', repo: 'race' });
    expect(report.fetched).toBe(0);
    expect(fake.requests.length - before).toBe(1); // the tree only
  });
});

describe('refreshRepo: media SHAs', () => {
  const RAW = 'https://raw.githubusercontent.com/learner/media';

  it("I2, S3: a full raw link into the deck's own repo and branch is keyed; any other is not", async () => {
    const deck = [
      '#columns:A|B',
      `one|![a](${RAW}/main/media/own.svg)`,
      `two|![b](${RAW}/dev/media/other-branch.svg)`,
      '![c](https://raw.githubusercontent.com/someone/else/main/media/other-repo.svg)|x',
      `![d](${RAW}/main/media/%2E%2E/%2E%2E/escape.svg)|x`,
      '![e](media/rel.svg)|x',
      '',
    ].join('\n');
    const fake = github('media', [
      { path: 'a.txt', text: deck },
      { path: 'media/own.svg', text: SVG },
      { path: 'media/rel.svg', text: SVG },
      { path: 'media/other-branch.svg', text: SVG },
      { path: 'escape.svg', text: SVG },
    ]);
    await refreshRepo({ owner: 'learner', repo: 'media' });
    expect((await getDeck('learner/media@main:a.txt'))?.media).toEqual({
      'media/own.svg': fake.sha('learner', 'media', 'media/own.svg'),
      'media/rel.svg': fake.sha('learner', 'media', 'media/rel.svg'),
    });
  });

  it("I3: media beside the folder, in the deck's own branch, is keyed", async () => {
    const fake = github('shared', [
      { path: 'hsk1/a.txt', text: '#columns:A|B\nx|![bell](../shared/x.svg)\n' },
      { path: 'shared/x.svg', text: SVG },
    ]);
    await refreshRepo({ owner: 'learner', repo: 'shared', folder: 'hsk1' });
    const stored = await listDecks();
    expect(stored.map((loaded) => loaded.path)).toEqual(['hsk1/a.txt']);
    expect(stored[0].media).toEqual({ 'shared/x.svg': fake.sha('learner', 'shared', 'shared/x.svg') });
  });

  it('S61: a repo with 100 media files costs the refresh only the decks', async () => {
    const media = Array.from({ length: 100 }, (_, i) => ({ path: `media/m${i}.svg`, text: SVG }));
    const cards = Array.from({ length: 100 }, (_, i) => `c${i}|![m](media/m${i}.svg)`).join('\n');
    const fake = github('lots', [{ path: 'a.txt', text: `#columns:A|B\n${cards}\n` }, ...media]);
    await refreshRepo({ owner: 'learner', repo: 'lots' });
    expect(fake.requests).toEqual(['/repos/learner/lots', '/repos/learner/lots/git/trees/main?recursive=1', '/repos/learner/lots/contents/a.txt?ref=main']);
    expect(Object.keys((await listDecks())[0].media ?? {})).toHaveLength(100);
  });

  it('M1: a tree entry that does not say its size is not read as a deck', async () => {
    const fake = github('nosize', []);
    fake.answer('/repos/learner/nosize/git/trees/main', { status: 200, body: { truncated: false, tree: [{ path: 'a.txt', type: 'blob', sha: 'h1' }] } });
    const report = await refreshRepo({ owner: 'learner', repo: 'nosize' });
    expect(await listDecks()).toEqual([]);
    expect(report.skipped.map((file) => file.path)).toEqual(['a.txt']);
    expect(fake.requests.some((request) => request.includes('/contents/'))).toBe(false);
  });
});

describe('refreshRepo: one file it cannot read (council reliability 13)', () => {
  it("R13: a file's own failure (gone, not a file, too large, won't decode, or its reading throws) is skipped with its reason, and the rest carry on", async () => {
    const fake = github('odd', [
      { path: 'a.txt', text: '#columns:A|B\nx|y\n' },
      { path: 'big.txt', text: '#columns:A|B\nx|y\n' },
      { path: 'garbled.txt', text: '#columns:A|B\nx|y\n' },
      { path: 'gone.txt', text: '#columns:A|B\nx|y\n' },
      { path: 'link.txt', text: 'a.txt' },
      { path: 'quote.txt', text: '#columns:A|B\n"x|y\n' },
      { path: 'throws.txt', text: '#columns:A|B\nx|y\n' },
      { path: 'z.txt', text: '#columns:A|B\nz|w\n' },
    ]);
    fake.answer('/repos/learner/odd/contents/big.txt', { status: 200, body: { type: 'file', sha: 'b1', size: 20_000_000 } });
    fake.answer('/repos/learner/odd/contents/garbled.txt', { status: 200, body: { type: 'file', sha: 'g1', size: 3, encoding: 'base64', content: '!!!' } });
    fake.answer('/repos/learner/odd/contents/gone.txt', { status: 404, body: { message: 'Not Found' } });
    fake.answer('/repos/learner/odd/contents/link.txt', { status: 200, body: { type: 'symlink', target: 'a.txt', sha: 'l1', size: 5 } });
    const { parseDeck: realParse } = await vi.importActual<typeof import('../../format')>('../../format');
    vi.mocked(parseDeck).mockImplementation((text, fileName) => {
      if (fileName === 'throws.txt') throw new RangeError('Maximum call stack size exceeded');
      return realParse(text, fileName);
    });
    const report = await refreshRepo({ owner: 'learner', repo: 'odd' });
    expect((await listDecks()).map((loaded) => loaded.path)).toEqual(['a.txt', 'z.txt']);
    expect(report.skipped.map((file) => [file.path, file.kept])).toEqual(['big.txt', 'garbled.txt', 'gone.txt', 'link.txt', 'quote.txt', 'throws.txt'].map((path) => [path, false]));
    expect(Object.fromEntries(report.skipped.map((file) => [file.path, file.reason]))).toMatchObject({
      'big.txt': "Couldn't read it: big.txt is 20.0 MB; the app reads files up to 10 MB.",
      'gone.txt': "Couldn't read it: GitHub has nothing at /repos/learner/odd/contents/gone.txt.",
      'link.txt': "Couldn't read it: link.txt isn't a file.",
      'quote.txt': 'Line 2 opens a quoted cell that never closes.',
      'throws.txt': "Couldn't read it as a deck: Maximum call stack size exceeded",
    });
    // A file that couldn't be read, or whose reading failed, is read again next time; one that read
    // and isn't a deck is remembered by its SHA.
    const before = fake.requests.length;
    await refreshRepo({ owner: 'learner', repo: 'odd' });
    expect(fake.requests.slice(before).filter((request) => request.includes('/contents/')).sort()).toEqual(
      ['big.txt', 'garbled.txt', 'gone.txt', 'link.txt', 'throws.txt'].map((path) => `/repos/learner/odd/contents/${path}?ref=main`),
    );
  });

  it.each([500, 503, 401, 403, 429])(
    "M1: GitHub answering %i stops the refresh at that file, once: what it stored stays, and nothing after it is read",
    async (status) => {
      const repo = `failing-${status}`;
      const fake = github(repo, ['a', 'b', 'c'].map((name) => ({ path: `${name}.txt`, text: `#columns:A|B\n${name}|old\n` })));
      await refreshRepo({ owner: 'learner', repo });
      for (const name of ['a', 'b', 'c']) fake.setFile('learner', repo, `${name}.txt`, `#columns:A|B\n${name}|new\n`);
      fake.answer(`/repos/learner/${repo}/contents/b.txt`, { status, body: {} });
      const before = fake.requests.length;
      const error = await refreshRepo({ owner: 'learner', repo }).catch((caught: unknown) => caught);
      expect(errorMessage(error)).toBe(`GitHub answered ${status} for /repos/learner/${repo}/contents/b.txt.`);
      expect(fake.requests.slice(before).filter((request) => request.includes('/contents/'))).toEqual(['a.txt', 'b.txt'].map((path) => `/repos/learner/${repo}/contents/${path}?ref=main`));
      expect((await listDecks()).map((loaded) => [loaded.path, loaded.deck.cards[0].values.B])).toEqual([
        ['a.txt', 'new'],
        ['b.txt', 'old'],
        ['c.txt', 'old'],
      ]);
    },
  );

  it('R13: losing the connection partway still stops the refresh, keeping what it read', async () => {
    const fake = new FakeGitHub({ repos: [{ owner: 'learner', repo: 'cut', branch: 'main', files: [{ path: 'a.txt', text: '#columns:A|B\nx|y\n' }, { path: 'b.txt', text: '#columns:A|B\nz|w\n' }] }] });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        if (new Request(input).url.includes('/contents/b.txt')) throw new TypeError('Failed to fetch');
        return fake.fetch(input, init);
      }),
    );
    const error = await refreshRepo({ owner: 'learner', repo: 'cut' }).catch((caught: unknown) => caught);
    expect(errorMessage(error)).toBe("Couldn't reach GitHub. Decks already on this device still work offline.");
    expect((await listDecks()).map((loaded) => loaded.path)).toEqual(['a.txt']);
  });

  it('R13: a stored deck GitHub won\'t give this time stays on the device, kept', async () => {
    const fake = github('flaky', [{ path: 'a.txt', text: '#columns:A|B\nx|y\n' }]);
    await refreshRepo({ owner: 'learner', repo: 'flaky' });
    fake.setFile('learner', 'flaky', 'a.txt', '#columns:A|B\nx|new\n');
    fake.answer('/repos/learner/flaky/contents/a.txt', { status: 404, body: { message: 'Not Found' } }); // gone between the list and the read
    const report = await refreshRepo({ owner: 'learner', repo: 'flaky' });
    expect(report.skipped.map((file) => [file.path, file.kept])).toEqual([['a.txt', true]]);
    expect((await listDecks()).map((loaded) => loaded.deck.cards[0].values.B)).toEqual(['y']);
    expect((await listDecks()).map((loaded) => loaded.deck.cards[0].values.B)).toEqual(['y']);
  });
});

describe('refreshRepo stopped, and forgetRepo (council reliability 5, 6)', () => {
  it('R5: a refresh aborted partway writes nothing more: no later deck, no memo', async () => {
    const controller = new AbortController();
    const fake = new FakeGitHub({
      repos: [{ owner: 'learner', repo: 'stop', branch: 'main', files: [{ path: 'README.md', text: '# Notes\n' }, { path: 'a.txt', text: '#columns:A|B\nx|y\n' }, { path: 'b.txt', text: '#columns:A|B\nz|w\n' }] }],
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        if (new Request(input).url.includes('/contents/b.txt')) controller.abort(); // Remove, while b.txt is on the way
        return fake.fetch(input, init);
      }),
    );
    const error = await refreshRepo({ owner: 'learner', repo: 'stop' }, controller.signal).catch((caught: unknown) => caught);
    expect((error as Error).name).toBe('AbortError');
    expect((await listDecks()).map((loaded) => loaded.path)).toEqual(['a.txt']);
    expect(await getSkipped('learner/stop@main:')).toEqual({});
  });

  it('R5: forgetting an entry keeps the decks another entry for the repo covers', async () => {
    github('shared', [
      { path: 'hsk1/a.txt', text: '#columns:A|B\nx|y\n' },
      { path: 'hsk2/b.txt', text: '#columns:A|B\nz|w\n' },
    ]);
    await refreshRepo({ owner: 'learner', repo: 'shared' });
    await forgetRepo({ owner: 'learner', repo: 'shared' }, [{ owner: 'learner', repo: 'shared', folder: 'hsk1' }]);
    expect((await listDecks()).map((loaded) => loaded.path)).toEqual(['hsk1/a.txt']);
  });

  it("R6: forgetting a repo deletes its media, on the entry's branch or on every branch, unless another entry names the repo", async () => {
    const key = (repo: string, branch: string, path: string) => mediaKey({ owner: 'learner', repo, branch }, path, 'sha');
    const keys = [key('gone', 'main', 'm/a.svg'), key('gone', 'dev', 'm/b.svg'), key('gone-too', 'main', 'm/c.svg'), key('kept', 'main', 'm/d.svg'), key('kept', 'dev', 'm/e.svg')];
    for (const media of keys) await putMedia(media, new Blob([SVG]));
    const kept = async () => (await Promise.all(keys.map(async (media) => (await getMedia(media)) !== undefined))).map((has, index) => (has ? keys[index] : null)).filter(Boolean);
    await forgetRepo({ owner: 'learner', repo: 'kept', folder: 'x' }, [{ owner: 'learner', repo: 'kept' }]);
    expect(await kept()).toEqual(keys);
    await forgetRepo({ owner: 'learner', repo: 'kept', branch: 'dev' });
    expect(await kept()).toEqual(keys.slice(0, 4));
    await forgetRepo({ owner: 'learner', repo: 'gone' });
    expect(await kept()).toEqual([key('gone-too', 'main', 'm/c.svg'), key('kept', 'main', 'm/d.svg')]);
  });

  it('Task 0a standards I2: Remove of an entry added in mixed case clears its decks, media and memos', async () => {
    github('chinese', [
      { path: 'hsk1/a.txt', text: '#columns:A|B\nx|y\n' },
      { path: 'hsk1/README.md', text: '# notes\n' },
    ]);
    const ref = { owner: 'Learner', repo: 'Chinese' };
    await refreshRepo(ref);
    const media = mediaKey({ ...ref, branch: 'main' }, 'hsk1/m.svg', 'sha');
    await putMedia(media, new Blob([SVG]));
    expect((await listDecks()).map((loaded) => loaded.id)).toEqual(['Learner/Chinese@main:hsk1/a.txt']);
    expect(Object.keys(await getSkipped('Learner/Chinese@main:'))).toEqual(['hsk1/README.md']);
    await forgetRepo(ref);
    expect(await listDecks()).toEqual([]);
    expect(await getMedia(media)).toBeUndefined();
    expect(await getSkipped('Learner/Chinese@main:')).toEqual({});
  });

  it('Task 0a standards I2: one repo spelled two ways (a list kept from Phase 1) keeps everything while one spelling remains, and its last Remove clears both', async () => {
    github('chinese', [
      { path: 'hsk1/a.txt', text: '#columns:A|B\nx|y\n' },
      { path: 'hsk1/README.md', text: '# notes\n' },
    ]);
    const lower = { owner: 'learner', repo: 'chinese' };
    const mixed = { owner: 'Learner', repo: 'Chinese', folder: 'hsk1' };
    await refreshRepo(lower);
    await refreshRepo(mixed);
    const media = [mediaKey({ ...lower, branch: 'main' }, 'hsk1/m.svg', 'sha'), mediaKey({ ...mixed, branch: 'main' }, 'hsk1/m.svg', 'sha')];
    for (const key of media) await putMedia(key, new Blob([SVG]));
    const memos = async () => [...Object.keys(await getSkipped('learner/chinese@main:')), ...Object.keys(await getSkipped('Learner/Chinese@main:'))];
    const ids = async () => (await listDecks()).map((loaded) => loaded.id);
    expect(await memos()).toEqual(['hsk1/README.md', 'hsk1/README.md']);
    await forgetRepo(lower, [mixed]);
    expect(await ids()).toEqual(['Learner/Chinese@main:hsk1/a.txt', 'learner/chinese@main:hsk1/a.txt']);
    expect((await Promise.all(media.map(getMedia))).map((blob) => blob !== undefined)).toEqual([true, true]);
    expect(await memos()).toHaveLength(2);
    await forgetRepo(mixed);
    expect(await ids()).toEqual([]);
    expect(await Promise.all(media.map(getMedia))).toEqual([undefined, undefined]);
    expect(await memos()).toEqual([]);
  });
});

describe('a refresh bounded, and pruned (end council reliability 6, 7; start council reliability 6, simplicity 5)', () => {
  /** The next tree GitHub gives says each of these files is `size` bytes: a large repo, without large fixtures. */
  const sized = (fake: FakeGitHub, repo: string, paths: string[], size: number) =>
    fake.answer(`/repos/learner/${repo}/git/trees/main`, {
      status: 200,
      body: { truncated: false, tree: paths.map((path) => ({ path, type: 'blob', sha: fake.sha('learner', repo, path), size })) },
    });

  it("lists a workbook as skipped in the refresh that asks for a folder first, though it reads no deck (Task 8a's review, P-M1)", async () => {
    const files = [...Array.from({ length: 7 }, (_, i) => ({ path: `data/f${i}.csv`, text: 'a,b\n1,2\n' })), { path: 'data/ch9.xlsx', bytes: Buffer.from('PK') }];
    const fake = github('course', files);
    sized(fake, 'course', files.map((file) => file.path), 1_500_000);
    const report = await refreshRepo({ owner: 'learner', repo: 'course' });
    expect(report.large).toEqual({ files: 7, bytes: 10_500_000 });
    expect(report.skipped).toEqual([{ path: 'data/ch9.xlsx', reason: WORKBOOK_SKIPPED }]);
    expect(fake.requests.some((request) => request.includes('/contents/'))).toBe(false);
  });

  it('reliability 7: a whole repo with more than 10 MB of deck files asks for a folder before reading any; many small ones do not', async () => {
    const files = Array.from({ length: 7 }, (_, i) => ({ path: `data/f${i}.csv`, text: 'a,b\n1,2\n' }));
    const fake = github('course', files);
    const big = () => sized(fake, 'course', files.map((file) => file.path), 1_500_000);
    big();
    const report = await refreshRepo({ owner: 'learner', repo: 'course' });
    expect(report.large).toEqual({ files: 7, bytes: 10_500_000 });
    expect(report.fetched).toBe(0);
    expect(fake.requests.some((request) => request.includes('/contents/'))).toBe(false);
    expect(await listDecks()).toEqual([]);
    // Read them all reads every file; with decks stored, a refresh asks nothing; a folder never asks.
    big();
    expect((await refreshRepo({ owner: 'learner', repo: 'course' }, undefined, { all: true })).fetched).toBe(7);
    big();
    expect((await refreshRepo({ owner: 'learner', repo: 'course' })).large).toBeUndefined();
    big();
    expect((await refreshRepo({ owner: 'learner', repo: 'course', folder: 'data' })).large).toBeUndefined();
    // Simplicity 5: 45 small chapters are read at once, however many files.
    github('vocab', Array.from({ length: 45 }, (_, i) => ({ path: `hsk${i}.txt`, text: '#columns:A|B\nx|y\n' })));
    expect((await refreshRepo({ owner: 'learner', repo: 'vocab' })).fetched).toBe(45);
  });

  it("standards I1: a whole repo asks whatever of it is stored already; only the files it would newly read count", async () => {
    const files = [{ path: 'week1/a.txt', text: '#columns:A|B\nx|y\n' }, ...Array.from({ length: 7 }, (_, i) => ({ path: `data/f${i}.csv`, text: 'a,b\n1,2\n' }))];
    const fake = github('course', files);
    // A folder entry's deck is stored first (a folder never asks), and the whole repo is added after.
    expect((await refreshRepo({ owner: 'learner', repo: 'course', folder: 'week1' })).fetched).toBe(1);
    sized(fake, 'course', files.map((file) => file.path), 1_500_000);
    const report = await refreshRepo({ owner: 'learner', repo: 'course' });
    // The stored deck doesn't count: the 7 files it would read are 10.5 MB.
    expect(report.large).toEqual({ files: 7, bytes: 10_500_000 });
    expect(report.fetched).toBe(0);
    expect((await listDecks()).map((loaded) => loaded.path)).toEqual(['week1/a.txt']);
  });

  it('standards I1: a file a refresh would skip unread counts nothing: over 2 MB, or remembered as no deck', async () => {
    const fake = github('data', [{ path: 'big.csv', text: 'a,b\n1,2\n' }, { path: 'a.txt', text: '#columns:A|B\nx|y\n' }]);
    const tree = (sizes: Record<string, number>) =>
      fake.answer('/repos/learner/data/git/trees/main', {
        status: 200,
        body: { truncated: false, tree: Object.entries(sizes).map(([path, size]) => ({ path, type: 'blob', sha: fake.sha('learner', 'data', path), size })) },
      });
    tree({ 'big.csv': 30_000_000, 'a.txt': 20 });
    const report = await refreshRepo({ owner: 'learner', repo: 'data' });
    expect(report.large).toBeUndefined();
    expect(report.fetched).toBe(1);
    expect(report.skipped.map((file) => file.path)).toEqual(['big.csv']);
    // Seven data files that each name one side: Read them all reads them, finds no deck, and remembers
    // that; the next refresh reads none of them again, so it doesn't ask again.
    const notes = Array.from({ length: 7 }, (_, i) => `notes/n${i}.csv`);
    for (const path of notes) fake.setFile('learner', 'data', path, 'value\n1\n');
    const big = Object.fromEntries(notes.map((path) => [path, 1_500_000]));
    tree(big);
    expect((await refreshRepo({ owner: 'learner', repo: 'data' })).large).toEqual({ files: 7, bytes: 10_500_000 });
    tree(big);
    expect((await refreshRepo({ owner: 'learner', repo: 'data' }, undefined, { all: true })).skipped).toHaveLength(7);
    tree(big);
    expect((await refreshRepo({ owner: 'learner', repo: 'data' })).large).toBeUndefined();
  });

  it("reliability 6: a full refresh that changed a deck deletes the repo's media no stored deck names, on any branch", async () => {
    const fake = github('moved', [{ path: 'a.txt', text: '#columns:A|B\nx|![pic](m/new.svg)\n' }, { path: 'm/new.svg', text: SVG }]);
    const ref = { owner: 'learner', repo: 'moved' };
    const old = parseDeck('#columns:A|B\nx|y\n', 'a.txt');
    if (!old.ok) throw new Error('fixture does not read');
    const copy = (branch: string, sha: string, media: Record<string, string>) => ({
      id: `learner/moved@${branch}:a.txt`, repo: { ...ref, branch }, path: 'a.txt', url: `https://raw.githubusercontent.com/learner/moved/${branch}/a.txt`,
      sha, media, deck: old.deck, flagged: [], fetchedAt: '2026-11-01T00:00:00.000Z',
    });
    // An old copy on main, which the refresh rewrites, and a deck kept from another branch.
    await putDeck(copy('main', 'old', { 'm/old.svg': 'o1' }));
    await putDeck(copy('dev', 'd', { 'm/dev.svg': 'd1' }));
    const keys = {
      oldCopy: mediaKey({ ...ref, branch: 'main' }, 'm/old.svg', 'o1'),
      stale: mediaKey({ ...ref, branch: 'main' }, 'm/new.svg', 'stale'),
      current: mediaKey({ ...ref, branch: 'main' }, 'm/new.svg', fake.sha('learner', 'moved', 'm/new.svg') ?? ''),
      noSha: mediaKey({ ...ref, branch: 'main' }, 'm/typed.svg', null),
      otherBranch: mediaKey({ ...ref, branch: 'dev' }, 'm/dev.svg', 'd1'),
      otherRepo: mediaKey({ owner: 'learner', repo: 'other', branch: 'main' }, 'm/x.svg', 's'),
    };
    for (const key of Object.values(keys)) await putMedia(key, new Blob([SVG]));
    await refreshRepo(ref);
    expect((await listDecks()).map((loaded) => loaded.id)).toEqual(['learner/moved@dev:a.txt', 'learner/moved@main:a.txt']);
    const kept: string[] = [];
    for (const [name, key] of Object.entries(keys)) if (await getMedia(key)) kept.push(name);
    expect(kept).toEqual(['current', 'noSha', 'otherBranch', 'otherRepo']);
  });

  it('a partial refresh, or one that changed nothing, deletes no media', async () => {
    const fake = github('still', [{ path: 'a.txt', text: '#columns:A|B\nx|y\n' }]);
    const ref = { owner: 'learner', repo: 'still' };
    await refreshRepo(ref);
    const stale = mediaKey({ ...ref, branch: 'main' }, 'm/old.svg', 'o1');
    await putMedia(stale, new Blob([SVG]));
    await refreshRepo(ref);
    expect(await getMedia(stale)).toBeDefined();
    // Standards I2: a partial list that names a.txt at its new SHA, so the deck is rewritten, and still nothing is pruned.
    fake.setFile('learner', 'still', 'a.txt', '#columns:A|B\nx|z\n');
    const sha = fake.sha('learner', 'still', 'a.txt');
    fake.answer('/repos/learner/still/git/trees/main', { status: 200, body: { truncated: true, tree: [{ path: 'a.txt', type: 'blob', sha, size: 20 }] } });
    expect((await refreshRepo(ref)).truncated).toBe(true);
    expect((await getDeck('learner/still@main:a.txt'))?.sha).toBe(sha);
    expect(await getMedia(stale)).toBeDefined();
  });

  it('standards I2: a refresh the hourly limit stopped after it rewrote a deck deletes no media', async () => {
    const fake = github('busy', [{ path: 'a.txt', text: '#columns:A|B\nx|y\n' }, { path: 'b.txt', text: '#columns:A|B\nz|w\n' }]);
    const ref = { owner: 'learner', repo: 'busy' };
    await refreshRepo(ref);
    const stale = mediaKey({ ...ref, branch: 'main' }, 'm/old.svg', 'o1');
    await putMedia(stale, new Blob([SVG]));
    fake.setFile('learner', 'busy', 'a.txt', '#columns:A|B\nx|z\n');
    fake.setFile('learner', 'busy', 'b.txt', '#columns:A|B\nz|v\n');
    fake.answer('/repos/learner/busy/contents/b.txt', { status: 403, body: {}, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1764547200' } });
    expect((await refreshRepo(ref)).limited?.unread).toBe(1);
    expect((await getDeck('learner/busy@main:a.txt'))?.sha).toBe(fake.sha('learner', 'busy', 'a.txt'));
    expect(await getMedia(stale)).toBeDefined();
  });

  it('standards I2: a refresh stopped as it wrote its last deck deletes no media', async () => {
    const fake = github('stop', [{ path: 'a.txt', text: '#columns:A|B\nx|y\n' }]);
    const ref = { owner: 'learner', repo: 'stop' };
    await refreshRepo(ref);
    const stale = mediaKey({ ...ref, branch: 'main' }, 'm/old.svg', 'o1');
    await putMedia(stale, new Blob([SVG]));
    fake.setFile('learner', 'stop', 'a.txt', '#columns:A|B\nx|z\n');
    // Remove, while the rewritten deck goes into the store: nothing is left to read, so only the
    // prune's own check stands between the abort and a delete.
    const controller = new AbortController();
    const put = IDBObjectStore.prototype.put;
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args: Parameters<IDBObjectStore['put']>) {
      if (this.name === 'decks') controller.abort();
      return Reflect.apply(put, this, args) as IDBRequest<IDBValidKey>;
    });
    const error = await refreshRepo(ref, controller.signal).catch((caught: unknown) => caught);
    expect((error as Error).name).toBe('AbortError');
    expect((await getDeck('learner/stop@main:a.txt'))?.sha).toBe(fake.sha('learner', 'stop', 'a.txt'));
    expect(await getMedia(stale)).toBeDefined();
  });

  it("start council reliability 6: a refresh reads only its own repo's decks, by id", async () => {
    github('mine', [{ path: 'a.txt', text: '#columns:A|B\nx|y\n' }]);
    const other = parseDeck('#columns:A|B\nx|y\n', 'b.txt');
    if (!other.ok) throw new Error('fixture does not read');
    await putDeck({ id: 'learner/other@main:b.txt', repo: { owner: 'learner', repo: 'other', branch: 'main' }, path: 'b.txt', url: 'https://example.org/b.txt', sha: 'b', deck: other.deck, flagged: [], fetchedAt: '2026-11-01T00:00:00.000Z' });
    await refreshRepo({ owner: 'learner', repo: 'mine' });
    const getAll = vi.spyOn(IDBObjectStore.prototype, 'getAll');
    const get = vi.spyOn(IDBObjectStore.prototype, 'get');
    await refreshRepo({ owner: 'learner', repo: 'mine' });
    expect(getAll.mock.contexts.filter((store) => (store as IDBObjectStore).name === 'decks')).toEqual([]);
    expect(get.mock.calls.filter((_call, i) => (get.mock.contexts[i] as IDBObjectStore).name === 'decks').map(([key]) => key)).toEqual(['learner/mine@main:a.txt']);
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

  it("Task 0a standards M1: a stored deck with no repo field is no entry's, and reading it doesn't throw", () => {
    // IndexedDB records aren't type-checked when read; the Library calls covers while it draws.
    expect(covers({ owner: 'learner', repo: 'decks' }, { path: 'a.txt' } as never)).toBe(false);
    expect(covers({ owner: 'learner', repo: 'decks' }, { repo: null, path: 'a.txt' })).toBe(false);
  });

  it('says what went wrong in a sentence', () => {
    const resetAt = new Date('2026-11-30T18:30:00Z');
    const local = resetAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); // T13: local time
    expect(errorMessage(new RateLimitError(resetAt))).toBe(`GitHub's hourly limit for this device (60 requests without sign-in) is used up. It resets at ${local}.`);
    expect(errorMessage(new TypeError('Failed to fetch'))).toBe("Couldn't reach GitHub. Decks already on this device still work offline.");
    expect(errorMessage(new RequestTimeoutError())).toBe('GitHub sent nothing for 30 seconds. Check the connection, then try again.');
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
});
