import { openDB } from 'idb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { APP_REPO, deckId, localDeckId, type RepoRef } from '../github';
import { addUnsaved, getLog, putLog, setMine, type LoadedDeck } from '../store';
import { DB_NAME, DB_VERSION, resetDb, type FlashcardsDB } from '../store/db';
import { FakeGitHub } from '../test/fake-github';
import { writeLog } from './log';
import { loadReviewLog, loadReviewLogs, logCollisions, logIsMine, logRewrites, orphanedProgress, progressOf, refreshLogs } from './mine';
import type { LogEvent } from './types';

// The store as it is, its read of a cached log spied on so a test can let another tab write in between.
vi.mock('../store', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../store')>();
  return { ...actual, getLog: vi.fn(actual.getLog) };
});

const review = (time: string, key: string): LogEvent => ({ time, key, event: 'review', direction: 'Hanzi>English', grade: 'good' });
const committed = [review('2026-11-20T09:00:00.000Z', '你好')];

function loaded(repo: (RepoRef & { branch: string }) | null, path = 'hsk1/ch3.txt'): LoadedDeck {
  return {
    id: repo ? deckId(repo, repo.branch, path) : localDeckId(path), repo, path, url: `https://example.test/${path}`, sha: null, flagged: [], fetchedAt: '2026-11-30T00:00:00.000Z',
    deck: { format: 'table', settings: { deck: 'd', sides: ['Hanzi', 'English'], key: ['Hanzi'], directions: [{ prompt: 'Hanzi', reveal: ['English'] }] }, cards: [] },
  };
}
const ownRepo = { owner: 'deck-owner', repo: 'decks', branch: 'main' };
const own = loaded(ownRepo);
const course = loaded({ owner: 'a-course', repo: 'decks', branch: 'main' });
const recipe = loaded({ ...APP_REPO, branch: 'main' }, 'decks/chinese.txt');
const local = loaded(null, 'imported.csv');
const LOG = 'hsk1/ch3.reviews.tsv';
const NOW = '2026-12-02T08:00:00.000Z';
const LATER = '2026-12-02T09:00:00.000Z';

let gh: FakeGitHub;
beforeEach(async () => {
  vi.mocked(getLog).mockReset(); // back to the real getLog (restoreMocks leaves a vi.fn's own implementations)
  await resetDb();
  gh = new FakeGitHub({
    repos: [
      { owner: 'deck-owner', repo: 'decks', branch: 'main', files: [{ path: LOG, text: writeLog(committed) }] },
      { owner: 'a-course', repo: 'decks', branch: 'main', files: [{ path: LOG, text: writeLog(committed) }] },
      { owner: APP_REPO.owner, repo: APP_REPO.repo, branch: 'main', files: [{ path: 'decks/chinese.reviews.tsv', text: writeLog(committed) }] },
    ],
  });
  vi.stubGlobal('fetch', gh.fetch);
});

describe('whose log counts, without a token (S55; Phase 2 Q&A, decided without Dan)', () => {
  it('a repo is mine only once the learner says so, in any case, and never this app\'s own or a deck on this device', async () => {
    expect(await logIsMine(own)).toBe(false);
    await setMine({ owner: 'Deck-Owner', repo: 'Decks' }, true);
    expect(await logIsMine(own)).toBe(true);
    expect(await logIsMine(course)).toBe(false);
    await setMine(APP_REPO, true);
    expect(await logIsMine(recipe)).toBe(false);
    expect(await logIsMine(local)).toBe(false);
    await setMine(ownRepo, false);
    expect(await logIsMine(own)).toBe(false);
  });

  it("S55: a repo not ticked is never read, and a log cached while it was stops counting once it isn't", async () => {
    await refreshLogs([own, course, recipe, local]);
    expect(gh.requests).toEqual([]);
    await setMine(ownRepo, true);
    await refreshLogs([own]);
    await addUnsaved(own.id, review('2026-12-01T09:00:00.000Z', '谢谢'));
    expect((await loadReviewLogs([own])).get(own.id)?.map((e) => e.key)).toEqual(['你好', '谢谢']);
    await setMine(ownRepo, false);
    expect((await loadReviewLogs([own])).get(own.id)?.map((e) => e.key)).toEqual(['谢谢']);
  });

  it("S55: ticked, then unticked, leaves no committed history on the device and nothing to export as the learner's (Task 9's review, standards I1)", async () => {
    await setMine(ownRepo, true);
    await refreshLogs([own]);
    await addUnsaved(own.id, review('2026-12-01T09:00:00.000Z', '谢谢'));
    await setMine(ownRepo, false);
    expect(await getLog(own.id)).toBeUndefined();
    expect((await loadReviewLog(own.id)).map((e) => e.key)).toEqual(['谢谢']);
    expect(await orphanedProgress([])).toEqual([{ deckId: own.id, reviews: 1 }]);
  });

  it('a log cached for a repo not ticked is never counted as the learner\'s, whether its deck is here or not', async () => {
    await putLog(course.id, committed, 'sha-1');
    await addUnsaved(course.id, review('2026-12-01T09:05:00.000Z', '你好'));
    expect(await loadReviewLog(course.id)).toEqual([review('2026-12-01T09:05:00.000Z', '你好')]);
    await setMine(ownRepo, true);
    await putLog(own.id, committed, 'sha-1');
    expect((await loadReviewLog(own.id)).map((e) => e.key)).toEqual(['你好']);
    expect(await loadReviewLog(local.id)).toEqual([]);
  });
});

describe('refreshLogs (start council goal 2)', () => {
  beforeEach(async () => {
    // A cached log keeps when it was read (Phase 2 Q&A R20): the clock is pinned so a test can name it.
    vi.useFakeTimers({ now: new Date(NOW), toFake: ['Date'] });
    await setMine(ownRepo, true);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('reads the committed log of decks that are mine, with no token, and of no others', async () => {
    await refreshLogs([own, course, recipe, local]);
    expect(await getLog(own.id)).toEqual({ events: committed, sha: gh.sha('deck-owner', 'decks', LOG), problems: [], readAt: NOW, checkedAt: NOW, stale: false });
    expect(await getLog(course.id)).toBeUndefined();
    expect(await getLog(recipe.id)).toBeUndefined();
    expect(gh.requests.some((request) => !request.startsWith('/repos/deck-owner/decks/'))).toBe(false);
  });

  it('lists one tree for every deck of a repo and branch, then reads each changed log (spec review M6)', async () => {
    const ch4 = loaded(ownRepo, 'hsk1/ch4.txt');
    gh.setFile('deck-owner', 'decks', 'hsk1/ch4.reviews.tsv', writeLog([review('2026-12-01T09:00:00.000Z', '谢谢')]));
    await refreshLogs([own, ch4]);
    expect(gh.requests.filter((request) => request.includes('/git/trees/'))).toEqual(['/repos/deck-owner/decks/git/trees/main?recursive=1']);
    expect((await getLog(own.id))?.events.map((e) => e.key)).toEqual(['你好']);
    expect((await getLog(ch4.id))?.events.map((e) => e.key)).toEqual(['谢谢']);
  });

  it('reads a log again only when its sha changed: one tree a repo, then the changed logs', async () => {
    await refreshLogs([own]);
    gh.requests.length = 0;
    await refreshLogs([own]);
    expect(gh.requests).toEqual(['/repos/deck-owner/decks/git/trees/main?recursive=1']);
    gh.setFile('deck-owner', 'decks', LOG, writeLog([...committed, review('2026-12-01T09:00:00.000Z', '谢谢')]));
    await refreshLogs([own]);
    expect((await getLog(own.id))?.events.map((e) => e.key)).toEqual(['你好', '谢谢']);
  });

  it('reliability 3: a line it can\'t read keeps the readable events, with the line named, never all or nothing', async () => {
    gh.setFile('deck-owner', 'decks', LOG, `${writeLog(committed)}not a log line\n`);
    await refreshLogs([own]);
    expect(await getLog(own.id)).toEqual({
      events: committed,
      sha: gh.sha('deck-owner', 'decks', LOG),
      problems: [{ kind: 'unreadable', line: 2, message: '"not a log line" is not a UTC time like 2026-12-01T09:30:00.000Z.' }],
      readAt: NOW,
      checkedAt: NOW,
      stale: false,
    });
    expect((await progressOf(own)).problems.map((problem) => problem.line)).toEqual([2]);
  });

  it('a log GitHub no longer lists empties the cached copy; a deck with no log is cached as read with nothing in it (Phase 2 Q&A R20)', async () => {
    await refreshLogs([own]);
    gh.setFile('deck-owner', 'decks', LOG, null);
    await refreshLogs([own]);
    expect(await getLog(own.id)).toEqual({ events: [], sha: null, problems: [], readAt: NOW, checkedAt: NOW, stale: false });
    const other = loaded(ownRepo, 'hsk1/ch4.txt');
    await refreshLogs([other]);
    expect(await getLog(other.id)).toEqual({ events: [], sha: null, problems: [], readAt: NOW, checkedAt: NOW, stale: false });
    // A repo with no log, checked again later: checked then, read as before.
    vi.setSystemTime(new Date(LATER));
    await refreshLogs([other]);
    expect(await getLog(other.id)).toEqual({ events: [], sha: null, problems: [], readAt: NOW, checkedAt: LATER, stale: false });
  });

  it("standards I3: a 10 MB log of junk is read with at most 100 of its lines named and the rest counted, so what is kept stays small", async () => {
    const junk = `${`${'y'.repeat(39_999)}\n`.repeat(200)}${'x\n'.repeat(1_000_000)}`;
    expect(junk.length).toBe(10_000_000); // MAX_FILE_BYTES: the largest log read
    gh.setFile('deck-owner', 'decks', LOG, junk);
    await refreshLogs([own]);
    const cached = await getLog(own.id);
    expect(cached?.events).toEqual([]);
    expect(cached?.problems).toHaveLength(101);
    expect(cached?.problems[100]).toEqual({ kind: 'unreadable', line: 101, message: "And 1000100 more lines this app can't read, from this one on." });
    expect(JSON.stringify(cached).length).toBeLessThan(20_000);
  });

  it('standards I3 (Phase 2 Q&A R17): a log over 10 MB is not read but named as too large, and the copy read before stays', async () => {
    await refreshLogs([own]);
    const before = gh.sha('deck-owner', 'decks', LOG);
    gh.setFile('deck-owner', 'decks', LOG, 'x'.repeat(10_000_001));
    gh.setFile('deck-owner', 'decks', 'hsk1/ch4.reviews.tsv', 'x'.repeat(10_000_001));
    const other = loaded(ownRepo, 'hsk1/ch4.txt');
    gh.requests.length = 0;
    await refreshLogs([own, other]);
    expect(gh.requests).toEqual(['/repos/deck-owner/decks/git/trees/main?recursive=1']);
    const tooLarge = (path: string) => [{ kind: 'too-large', line: 0, message: `${path} is over 10 MB, the most this app reads, so it isn't read.` }];
    expect(await getLog(own.id)).toEqual({ events: committed, sha: before, problems: tooLarge(LOG), readAt: NOW, checkedAt: NOW, stale: 'changed' });
    expect(await getLog(other.id)).toEqual({ events: [], sha: null, problems: tooLarge('hsk1/ch4.reviews.tsv'), readAt: null, checkedAt: null, stale: 'changed' });
    gh.setFile('deck-owner', 'decks', 'hsk1/ch4.reviews.tsv', null);
    await refreshLogs([other]);
    expect(await getLog(other.id)).toEqual({ events: [], sha: null, problems: [], readAt: NOW, checkedAt: NOW, stale: false });
  });

  it("reports the decks whose cached events or notes it changed, so Review rebuilds only then; a stale mark or a check time alone is no change (the Phase 2 end council's reliability 1)", async () => {
    const ch4 = loaded(ownRepo, 'hsk1/ch4.txt');
    const LOG4 = 'hsk1/ch4.reviews.tsv';
    // own's log read with its review; ch4 has none, cached as a read with nothing, which Review had already.
    expect(await refreshLogs([own, ch4])).toEqual({ unchecked: [], changed: [own.id] });
    vi.setSystemTime(new Date(LATER));
    expect(await refreshLogs([own, ch4])).toEqual({ unchecked: [], changed: [] });
    gh.setFile('deck-owner', 'decks', LOG, writeLog([...committed, review('2026-12-02T08:30:00.000Z', '谢谢')]));
    gh.setFile('deck-owner', 'decks', LOG4, writeLog([review('2026-12-02T08:30:00.000Z', '茶')]));
    expect(await refreshLogs([own, ch4])).toEqual({ unchecked: [], changed: [own.id, ch4.id] });
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => { throw new TypeError('Failed to fetch'); }));
    expect(await refreshLogs([own, ch4])).toEqual({ unchecked: [own.id, ch4.id], changed: [] });
    // A log gone from the repo empties the copy, and one over 10 MB gets its note: each a change, once.
    vi.stubGlobal('fetch', gh.fetch);
    gh.setFile('deck-owner', 'decks', LOG, null);
    gh.setFile('deck-owner', 'decks', LOG4, 'x'.repeat(10_000_001));
    expect(await refreshLogs([own, ch4])).toEqual({ unchecked: [], changed: [own.id, ch4.id] });
    expect(await refreshLogs([own, ch4])).toEqual({ unchecked: [], changed: [] });
  });

  it("counts every change any refresh makes, so a reader can tell that another writer changed the cache since it read (the wave 4b standards review's I1)", async () => {
    const start = logRewrites();
    await refreshLogs([own]);
    expect(logRewrites()).toBe(start + 1);
    // Unchanged on GitHub, then GitHub out of reach: a check and a stale mark are no change.
    vi.setSystemTime(new Date(LATER));
    await refreshLogs([own]);
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => { throw new TypeError('Failed to fetch'); }));
    await refreshLogs([own]);
    expect(logRewrites()).toBe(start + 1);
  });

  it("writes a confirmed copy's check time only once it has moved by an hour or more, since the record holds the whole log (wave 4b's probe: 6 ms a deck, 23 ms at a phone's speed, at a year of history)", async () => {
    await refreshLogs([own]);
    vi.setSystemTime(new Date('2026-12-02T08:59:00.000Z'));
    await refreshLogs([own]);
    expect((await getLog(own.id))?.checkedAt).toBe(NOW);
    vi.setSystemTime(new Date(LATER));
    await refreshLogs([own]);
    expect((await getLog(own.id))?.checkedAt).toBe(LATER);
    // A check time ahead of the clock (the clock set back) is written again.
    vi.setSystemTime(new Date(NOW));
    await refreshLogs([own]);
    expect((await getLog(own.id))?.checkedAt).toBe(NOW);
  });

  it('keeps the cached copy offline, marked as not checked', async () => {
    await putLog(own.id, committed, 'old');
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => { throw new TypeError('Failed to fetch'); }));
    await expect(refreshLogs([own])).resolves.toEqual({ unchecked: [own.id], changed: [] });
    expect(await getLog(own.id)).toEqual({ events: committed, sha: 'old', problems: [], readAt: NOW, checkedAt: NOW, stale: 'unreached' });
  });

  it("R20: a refresh that can't reach GitHub marks the copy 'unreached' on the device, and a check that succeeds clears it, keeping the check's time apart from the read's (the end council's simplicity 1 with N1 after an app reload; Task 14's re-review, N3)", async () => {
    await refreshLogs([own]);
    const sha = gh.sha('deck-owner', 'decks', LOG);
    vi.setSystemTime(new Date(LATER));
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => { throw new TypeError('Failed to fetch'); }));
    expect(await refreshLogs([own])).toEqual({ unchecked: [own.id], changed: [] });
    expect(await getLog(own.id)).toEqual({ events: committed, sha, problems: [], readAt: NOW, checkedAt: NOW, stale: 'unreached' });
    expect(await progressOf(own)).toMatchObject({ readAt: NOW, checkedAt: NOW, stale: 'unreached', current: false });
    const LATEST = '2026-12-02T10:00:00.000Z';
    vi.setSystemTime(new Date(LATEST));
    vi.stubGlobal('fetch', gh.fetch);
    gh.requests.length = 0;
    expect(await refreshLogs([own])).toEqual({ unchecked: [], changed: [] });
    // The tree shows the same log, so it isn't read again: checked now, read as before.
    expect(gh.requests).toEqual(['/repos/deck-owner/decks/git/trees/main?recursive=1']);
    expect(await getLog(own.id)).toEqual({ events: committed, sha, problems: [], readAt: NOW, checkedAt: LATEST, stale: false });
    expect(await progressOf(own)).toMatchObject({ readAt: NOW, checkedAt: LATEST, stale: false, current: true });
  });

  it("a check writes its time only over the copy it read: another tab's newer read in between stays (the wave 4a standards review's M1)", async () => {
    await refreshLogs([own]);
    // An hour and more later, so this refresh's check would be written (CHECK_WRITE_GAP_MS).
    vi.setSystemTime(new Date('2026-12-02T10:00:00.000Z'));
    const newer = { deckId: own.id, events: [...committed, review('2026-12-02T08:30:00.000Z', '谢谢')], sha: 'b'.repeat(40), problems: [], readAt: LATER, checkedAt: LATER, stale: false as const };
    // Another tab, on its own connection, keeps a newer read between this refresh's read of the record and its check.
    const other = await openDB<FlashcardsDB>(DB_NAME, DB_VERSION);
    const { getLog: realGetLog } = await vi.importActual<typeof import('../store')>('../store');
    vi.mocked(getLog).mockImplementationOnce(async (deckId) => {
      const read = await realGetLog(deckId);
      await other.put('logs', newer);
      return read;
    });
    try {
      // This refresh's tree still shows the older log, the one its copy holds: the check would confirm it.
      await refreshLogs([own]);
    } finally {
      other.close();
    }
    expect(await getLog(own.id)).toEqual({ events: newer.events, sha: newer.sha, problems: [], readAt: LATER, checkedAt: LATER, stale: false });
  });

  it("R20: a copy the tree showed changed stays 'changed' through a refresh that can't reach GitHub, the stronger reason kept", async () => {
    await refreshLogs([own]);
    gh.setFile('deck-owner', 'decks', LOG, writeLog([...committed, review('2026-12-01T09:00:00.000Z', '谢谢')]));
    gh.answer(`/repos/deck-owner/decks/contents/${LOG}`, { status: 404, body: { message: 'Not Found' } });
    await refreshLogs([own]);
    expect(await getLog(own.id)).toMatchObject({ stale: 'changed' });
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => { throw new TypeError('Failed to fetch'); }));
    await refreshLogs([own]);
    expect(await getLog(own.id)).toMatchObject({ stale: 'changed' });
  });

  it("R20: a newer log the tree shows but the app couldn't read marks the copy changed, until a read (Task 9a's review, standards I1, spec I2)", async () => {
    await refreshLogs([own]);
    const before = gh.sha('deck-owner', 'decks', LOG);
    gh.setFile('deck-owner', 'decks', LOG, writeLog([...committed, review('2026-12-01T09:00:00.000Z', '谢谢')]));
    vi.setSystemTime(new Date(LATER));
    // The tree answers and the read of the changed log doesn't: offline just after the list, or out of requests.
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (input, init) => (String(input).includes('/git/trees/') ? gh.fetch(input, init) : Promise.reject(new TypeError('Failed to fetch')))));
    // Checked: the tree showed the log changed, and the copy is marked so, so nothing is left unknown.
    await expect(refreshLogs([own])).resolves.toEqual({ unchecked: [], changed: [] });
    expect(await getLog(own.id)).toEqual({ events: committed, sha: before, problems: [], readAt: NOW, checkedAt: NOW, stale: 'changed' });
    expect(await progressOf(own)).toMatchObject({ readAt: NOW, stale: 'changed', current: false });
    vi.stubGlobal('fetch', gh.fetch);
    await refreshLogs([own]);
    expect(await getLog(own.id)).toMatchObject({ sha: gh.sha('deck-owner', 'decks', LOG), readAt: LATER, checkedAt: LATER, stale: false });
    expect(await progressOf(own)).toMatchObject({ readAt: LATER, current: true });
  });

  it("R20: a failed read marks changed every later deck of the repo whose log the tree shows changed, not only its own (Task 9a's re-review, P12 and P13)", async () => {
    const ch4 = loaded(ownRepo, 'hsk1/ch4.txt');
    const LOG4 = 'hsk1/ch4.reviews.tsv';
    const change = (day: number) => {
      gh.setFile('deck-owner', 'decks', LOG, writeLog([...committed, review(`2026-12-0${day}T09:00:00.000Z`, '再见')]));
      gh.setFile('deck-owner', 'decks', LOG4, writeLog([review(`2026-12-0${day}T09:00:00.000Z`, '茶')]));
    };
    const current = async () => [(await progressOf(own)).current, (await progressOf(ch4)).current];
    change(1);
    await refreshLogs([own, ch4]);
    expect(await current()).toEqual([true, true]);
    change(2);
    // P12: offline just after the tree, so the first log's read fails and the second is never tried.
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (input, init) => (String(input).includes('/git/trees/') ? gh.fetch(input, init) : Promise.reject(new TypeError('Failed to fetch')))));
    await refreshLogs([own, ch4]);
    expect(await current()).toEqual([false, false]);
    vi.stubGlobal('fetch', gh.fetch);
    await refreshLogs([own, ch4]);
    expect(await current()).toEqual([true, true]);
    change(3);
    // P13: out of requests, a 403 on the first log's read.
    gh.answer(`/repos/deck-owner/decks/contents/${LOG}`, { status: 403, body: { message: 'API rate limit exceeded' }, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1764666000' } });
    await refreshLogs([own, ch4]);
    expect(await current()).toEqual([false, false]);
    expect((await getLog(ch4.id))?.events.map((e) => e.key)).toEqual(['茶']);
  });

  const TREE = '/repos/deck-owner/decks/git/trees/main';
  it.each<[string, () => void]>([
    ['offline before the tree', () => vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => { throw new TypeError('Failed to fetch'); }))],
    ['a 403 for the hourly limit', () => gh.answer(TREE, { status: 403, body: { message: 'API rate limit exceeded' }, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1764666000' } })],
    ['a 429 with retry-after', () => gh.answer(TREE, { status: 429, body: { message: 'You have exceeded a secondary rate limit.' }, headers: { 'retry-after': '60' } })],
    ['a 404: the repo renamed, deleted or made private', () => gh.answer(TREE, { status: 404, body: { message: 'Not Found' } })],
    ['a 500', () => gh.answer(TREE, { status: 500, body: { message: 'Server Error' } })],
  ])("R20: a tree it couldn't list (%s) leaves the copy as read, marked and named as not checked (Task 14's review, standards I1; the end council's simplicity 1)", async (_, fail) => {
    expect(await refreshLogs([own, course])).toEqual({ unchecked: [], changed: [own.id] });
    gh.setFile('deck-owner', 'decks', LOG, writeLog([...committed, review('2026-12-02T09:00:00.000Z', '再见')]));
    fail();
    expect(await refreshLogs([own, course])).toEqual({ unchecked: [own.id], changed: [] });
    expect(await getLog(own.id)).toEqual({ events: committed, sha: expect.any(String), problems: [], readAt: NOW, checkedAt: NOW, stale: 'unreached' });
    expect(await progressOf(own)).toMatchObject({ readAt: NOW, current: false });
    expect(await getLog(course.id)).toBeUndefined();
  });

  it("R20: after a failed read the repo's other logs are still settled: one the full tree no longer lists is emptied as a read finds it, an unchanged one stays current (Task 14's review, standards M1)", async () => {
    const ch4 = loaded(ownRepo, 'hsk1/ch4.txt');
    const ch5 = loaded(ownRepo, 'hsk1/ch5.txt');
    gh.setFile('deck-owner', 'decks', 'hsk1/ch4.reviews.tsv', writeLog([review('2026-12-01T09:00:00.000Z', '茶')]));
    gh.setFile('deck-owner', 'decks', 'hsk1/ch5.reviews.tsv', writeLog([review('2026-12-01T09:00:00.000Z', '谢谢')]));
    await refreshLogs([own, ch4, ch5]);
    gh.setFile('deck-owner', 'decks', LOG, writeLog([...committed, review('2026-12-02T09:00:00.000Z', '再见')]));
    gh.setFile('deck-owner', 'decks', 'hsk1/ch4.reviews.tsv', null);
    vi.setSystemTime(new Date(LATER));
    // Offline just after the tree: the first log's read fails.
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (input, init) => (String(input).includes('/git/trees/') ? gh.fetch(input, init) : Promise.reject(new TypeError('Failed to fetch')))));
    await refreshLogs([own, ch4, ch5]);
    expect(await progressOf(own)).toMatchObject({ current: false });
    expect(await getLog(ch4.id)).toEqual({ events: [], sha: null, problems: [], readAt: LATER, checkedAt: LATER, stale: false });
    expect(await getLog(ch5.id)).toMatchObject({ readAt: NOW, checkedAt: LATER, stale: false });
  });

  it("R20: a changed log whose read answers 404 is marked changed, and the repo's other changed logs are still read (Task 14's review, standards M2)", async () => {
    const ch4 = loaded(ownRepo, 'hsk1/ch4.txt');
    await refreshLogs([own, ch4]);
    gh.setFile('deck-owner', 'decks', LOG, writeLog([...committed, review('2026-12-02T09:00:00.000Z', '再见')]));
    gh.setFile('deck-owner', 'decks', 'hsk1/ch4.reviews.tsv', writeLog([review('2026-12-02T09:00:00.000Z', '茶')]));
    // Gone between the tree and the read, or a log the contents API won't give as a file (a symlink).
    gh.answer(`/repos/deck-owner/decks/contents/${LOG}`, { status: 404, body: { message: 'Not Found' } });
    await refreshLogs([own, ch4]);
    expect(await getLog(own.id)).toMatchObject({ events: committed, stale: 'changed' });
    expect(await progressOf(own)).toMatchObject({ current: false });
    expect((await getLog(ch4.id))?.events.map((e) => e.key)).toEqual(['茶']);
    expect(await progressOf(ch4)).toMatchObject({ current: true });
  });
});

describe('loadReviewLogs: the device only', () => {
  it('offline: a deck that is mine replays its cached log with its unsaved events; any other its unsaved events alone', async () => {
    await setMine(ownRepo, true);
    await putLog(own.id, committed, 'sha-1');
    await addUnsaved(own.id, review('2026-12-01T09:00:00.000Z', '谢谢'));
    await putLog(course.id, committed, 'sha-1');
    await addUnsaved(course.id, review('2026-12-01T09:05:00.000Z', '你好'));
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => { throw new TypeError('offline'); }));
    const logs = await loadReviewLogs([own, course, local]);
    expect(logs.get(own.id)?.map((e) => e.key)).toEqual(['你好', '谢谢']);
    expect(logs.get(course.id)).toEqual([review('2026-12-01T09:05:00.000Z', '你好')]);
    expect(logs.get(local.id)).toEqual([]);
  });
});

describe('progressOf (start council goal 1)', () => {
  it("counts what the repo's log holds and what is kept on this device only, for a repo that is mine", async () => {
    await setMine(ownRepo, true);
    await putLog(own.id, committed, 'sha-1', [], { readAt: '2026-11-30T12:00:00.000Z' });
    await addUnsaved(own.id, committed[0] as LogEvent); // already in the repo's log: committed by hand
    await addUnsaved(own.id, review('2026-12-01T09:00:00.000Z', '谢谢'));
    await addUnsaved(own.id, { time: '2026-12-01T09:01:00.000Z', key: '谢谢', event: 'rename', newKey: '谢' });
    expect(await progressOf(own)).toEqual({
      mine: true,
      inRepo: 1,
      kept: 1,
      problems: [],
      readAt: '2026-11-30T12:00:00.000Z',
      checkedAt: '2026-11-30T12:00:00.000Z',
      stale: false,
      current: true,
    });
  });

  it('for any other deck, every review is kept on this device only', async () => {
    await putLog(course.id, committed, 'sha-1');
    await addUnsaved(course.id, review('2026-12-01T09:05:00.000Z', '你好'));
    expect(await progressOf(course)).toEqual({ mine: false, inRepo: 0, kept: 1, problems: [], readAt: null, checkedAt: null, stale: false, current: false });
    expect(await progressOf(local)).toEqual({ mine: false, inRepo: 0, kept: 0, problems: [], readAt: null, checkedAt: null, stale: false, current: false });
  });
});

describe('decks whose logs would be one file (council R7)', () => {
  it('names each with the others, in any case of the repo and the path; this app\'s decks and local ones never', () => {
    const md = loaded({ owner: 'Deck-Owner', repo: 'decks', branch: 'main' }, 'hsk1/CH3.md');
    const collisions = logCollisions([own, md, course, recipe, loaded({ ...APP_REPO, branch: 'main' }, 'decks/chinese.md'), local]);
    expect([...collisions.entries()]).toEqual([
      [own.id, ['hsk1/CH3.md']],
      [md.id, ['hsk1/ch3.txt']],
    ]);
  });
});

describe('progress for decks no longer on the device (council R8)', () => {
  it('lists each, with the reviews kept on this device only, and none of the decks still here', async () => {
    await addUnsaved(own.id, review('2026-12-01T09:00:00.000Z', '谢谢'));
    await putLog(course.id, committed, 'sha-1'); // a repo never ticked: its cached log is not the learner's (Task 9's review, standards I1)
    await addUnsaved(course.id, review('2026-12-01T09:01:00.000Z', '你好'));
    await addUnsaved(local.id, review('2026-12-01T09:02:00.000Z', '再见'));
    expect(await orphanedProgress([local])).toEqual([
      { deckId: course.id, reviews: 1 },
      { deckId: own.id, reviews: 1 },
    ]);
  });

  it("a repo still ticked counts only the reviews its cached log doesn't hold, and a deck with none kept isn't listed", async () => {
    await setMine(ownRepo, true);
    await putLog(own.id, committed, 'sha-1');
    await addUnsaved(own.id, committed[0] as LogEvent); // already in the repo's log
    await addUnsaved(own.id, review('2026-12-01T09:00:00.000Z', '谢谢'));
    const other = loaded(ownRepo, 'hsk1/ch4.txt');
    await putLog(other.id, committed, 'sha-2'); // safe in the repo's log: nothing is left behind
    expect(await orphanedProgress([])).toEqual([{ deckId: own.id, reviews: 1 }]);
  });
});
