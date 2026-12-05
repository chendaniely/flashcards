import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addUnsaved, addUnsavedEvents, listUnsaved, openDb, progressDeckIds, putDeck, putLog, resetDb, setMine, type LoadedDeck } from '../store';
import { readLog, writeLog } from './log';
import { FakeGitHub } from '../test/fake-github';
import { loadReviewLogs, MAX_LEFT_BEHIND, orphanedProgress, progressOf, refreshLogs } from './mine';
import { exportAllProgress, exportLog, importAllProgress, importProgress, LogFormatError, readTime } from './transfer';
import type { LogEvent } from './types';

// The store as it is, its reads and writes of reviews spied on so a test can count the work an import does,
// and its cache's writes so a test can make the store refuse them.
vi.mock('../store', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../store')>();
  return { ...actual, addUnsavedEvents: vi.fn(actual.addUnsavedEvents), listUnsaved: vi.fn(actual.listUnsaved), putLog: vi.fn(actual.putLog) };
});

const review = (time: string, key: string): LogEvent => ({ time, key, event: 'review', direction: 'Hanzi>English', grade: 'good' });
const deck = (owner: string, path: string): LoadedDeck => ({
  id: `${owner}/decks@main:${path}`, repo: { owner, repo: 'decks', branch: 'main' }, path, url: `https://example.test/${path}`, sha: null, flagged: [], fetchedAt: '2026-11-30T00:00:00.000Z',
  deck: { format: 'table', settings: { deck: 'd', sides: ['Hanzi', 'English'], key: ['Hanzi'], directions: [{ prompt: 'Hanzi', reveal: ['English'] }] }, cards: [] },
});
const course = deck('a-course', 'hsk1/ch3.txt');
const own = deck('deck-owner', 'hsk1/ch3.txt');

beforeEach(async () => {
  vi.mocked(putLog).mockReset(); // back to the real putLog (restoreMocks leaves a vi.fn's own implementations)
  await resetDb();
});

describe("a deck's progress as its log file (S25)", () => {
  it('exports it as .tsv, and importing one merges, naming the lines it skipped', async () => {
    const kept = [review('2026-12-01T09:00:00.000Z', '你好'), review('2026-12-02T09:00:00.000Z', '谢谢')];
    for (const e of kept) await addUnsaved(course.id, e);
    expect(await exportLog(course.id)).toEqual({ text: writeLog(kept), readAt: null, warning: null });
    const fromOtherDevice = writeLog([kept[0] as LogEvent, review('2026-12-03T09:00:00.000Z', '再见')]) + 'garbage\n';
    expect(await importProgress(course, fromOtherDevice)).toEqual({ added: 1, problems: [{ kind: 'unreadable', line: 3, message: '"garbage" is not a UTC time like 2026-12-01T09:30:00.000Z.' }] });
    expect((await loadReviewLogs([course])).get(course.id)?.map((e) => e.key)).toEqual(['你好', '谢谢', '再见']);
  });

  it("keeps none of a deck's own log over 10 MB, or one that would make the deck's log so, and skips what a ticked repo's log already holds (Phase 2 Q&A R17, R19; Task 9a's review, spec M4)", async () => {
    expect(await importProgress(course, writeLog([review('2026-12-01T09:00:00.000Z', 'k'.repeat(10_000_000))]))).toEqual({
      added: 0,
      problems: [{ kind: 'too-large', line: 0, message: "This log is over 10 MB, the most this app reads, so it isn't read." }],
    });
    await addUnsaved(course.id, review('2026-12-01T09:00:00.000Z', 'k'.repeat(6_000_000)));
    expect(await importProgress(course, writeLog([review('2026-12-02T09:00:00.000Z', 'j'.repeat(5_000_000))]))).toEqual({
      added: 0,
      problems: [{ kind: 'deck-too-large', line: 0, message: "This deck's reviews here would make its log over 10 MB, the most this app reads, so none of them is imported." }],
    });
    await setMine(own.repo!, true);
    await putLog(own.id, [review('2026-11-20T09:00:00.000Z', '你好')], 'sha-1');
    expect(await importProgress(own, writeLog([review('2026-11-20T09:00:00.000Z', '你好')]))).toEqual({ added: 0, problems: [] });
    expect(await listUnsaved(own.id)).toEqual([]);
  });

  it("takes only this deck's lines from a progress file, in any case, and leaves the other decks' to Settings (Task 9a's review, standards I2)", async () => {
    const ch4 = deck('a-course', 'hsk1/ch4.txt');
    const file =
      `#deck\t${course.id}\n${writeLog([review('2026-12-01T09:00:00.000Z', '你好')])}` +
      `#deck\t${own.id}\n${writeLog([review('2026-12-02T09:00:00.000Z', '谢谢')])}` +
      `#deck\tA-Course/Decks@main:hsk1/ch3.txt\n${writeLog([review('2026-12-03T09:00:00.000Z', '再见')])}`;
    expect(await importProgress(ch4, file)).toEqual({
      added: 0,
      problems: [{ kind: 'nothing-for-deck', line: 1, message: 'This progress file has nothing for this deck. Import it in Settings, with Import progress, for the decks it holds.' }],
    });
    expect(await importProgress(course, file)).toEqual({
      added: 2,
      problems: [{ kind: 'other-decks', line: 3, message: "This progress file holds other decks' progress too: only this deck's was imported here. Import the whole file in Settings, with Import progress, for the rest." }],
    });
    expect((await listUnsaved(course.id)).map((e) => e.key)).toEqual(['你好', '再见']);
    expect(await progressDeckIds()).toEqual([course.id]);
  });

  it("writes a deck's log in time order, each line once, however its reviews were kept (Task 9a's review, standards M2)", async () => {
    const early = review('2026-12-01T09:00:00.000Z', '你好');
    const late = review('2026-12-02T09:00:00.000Z', '谢谢');
    for (const e of [late, early, late]) await addUnsaved(course.id, e);
    expect((await exportLog(course.id)).text).toBe(writeLog([early, late]));
    expect(await exportAllProgress()).toBe(`#deck\t${course.id}\n${writeLog([early, late])}`);
  });

  it('security 13: a key starting with a formula sign exports with a backslash, and imports back as it was', async () => {
    const formula = review('2026-12-01T09:00:00.000Z', '=SUM(A1)');
    await addUnsaved(course.id, formula);
    const { text } = await exportLog(course.id);
    expect(text).toBe('2026-12-01T09:00:00.000Z\t\\=SUM(A1)\treview\tHanzi>English\tgood\n');
    await resetDb();
    await importProgress(course, text);
    expect(await listUnsaved(course.id)).toEqual([formula]);
  });

  it("for a repo that is mine, holds the repo's log and the reviews kept here: the file to commit in its place", async () => {
    await setMine(own.repo!, true);
    await putLog(own.id, [review('2026-11-20T09:00:00.000Z', '你好')], 'sha-1', [], { readAt: '2026-12-02T08:00:00.000Z' });
    await addUnsaved(own.id, review('2026-12-01T09:00:00.000Z', '谢谢'));
    expect(await exportLog(own.id)).toEqual({
      text: writeLog([review('2026-11-20T09:00:00.000Z', '你好'), review('2026-12-01T09:00:00.000Z', '谢谢')]),
      readAt: '2026-12-02T08:00:00.000Z',
      warning: null,
    });
  });

  it("R20: a refresh that couldn't check the log still makes the Export warn when the store refused to keep the mark (the wave 4a standards review's I1, its probe A)", async () => {
    const READ = '2026-12-01T08:00:00.000Z';
    await setMine(own.repo!, true);
    await putLog(own.id, [review('2026-11-20T09:00:00.000Z', '你好')], 'sha-1', [], { readAt: READ });
    // GitHub holds a newer log than the copy, and the store is full: neither the read nor the mark is kept.
    const gh = new FakeGitHub({ repos: [{ owner: 'deck-owner', repo: 'decks', branch: 'main', files: [{ path: 'hsk1/ch3.reviews.tsv', text: writeLog([review('2026-12-02T09:00:00.000Z', '谢谢')]) }] }] });
    vi.stubGlobal('fetch', gh.fetch);
    vi.mocked(putLog).mockRejectedValue(new DOMException('The quota has been exceeded.', 'QuotaExceededError'));
    const { unchecked } = await refreshLogs([own]);
    expect(unchecked).toEqual([own.id]);
    expect(await progressOf(own)).toMatchObject({ current: true, stale: false });
    const { warning } = await exportLog(own.id, { unchecked: unchecked.includes(own.id) });
    expect(warning).toBe(
      `Couldn't reach GitHub to check hsk1/ch3.reviews.tsv (last checked ${readTime(READ)}), so this file may leave out reviews committed there since. Replace the repo's log with it only if none were; else refresh the repo, then export again.`,
    );
    // A refresh that checked it leaves the file the one to commit.
    expect((await exportLog(own.id, { unchecked: false })).warning).toBeNull();
  });

  it("R20: for a repo that is mine whose log was never read, changed on GitHub since it was, or couldn't be checked since, says so with the file, which isn't yet the one to commit in its place (Task 9a's review, standards I1, spec I2; the end council's simplicity 1)", async () => {
    await setMine(own.repo!, true);
    await addUnsaved(own.id, review('2026-12-01T09:00:00.000Z', '谢谢'));
    expect(await exportLog(own.id)).toEqual({
      text: writeLog([review('2026-12-01T09:00:00.000Z', '谢谢')]),
      readAt: null,
      warning: "hsk1/ch3.reviews.tsv hasn't been read from the repo yet, so this file may leave out reviews it holds. Refresh the repo, then export again before you commit this file in its place.",
    });
    expect(await progressOf(own)).toMatchObject({ mine: true, readAt: null, current: false });
    await putLog(own.id, [review('2026-11-20T09:00:00.000Z', '你好')], 'sha-1', [], { readAt: '2026-11-30T12:00:00.000Z', stale: 'changed' });
    expect(await exportLog(own.id)).toEqual({
      text: writeLog([review('2026-11-20T09:00:00.000Z', '你好'), review('2026-12-01T09:00:00.000Z', '谢谢')]),
      readAt: '2026-11-30T12:00:00.000Z',
      warning: `hsk1/ch3.reviews.tsv has changed in the repo since this device read it (${readTime('2026-11-30T12:00:00.000Z')}), so this file may leave out reviews it holds. Refresh the repo, then export again before you commit this file in its place.`,
    });
    expect(await progressOf(own)).toMatchObject({ mine: true, readAt: '2026-11-30T12:00:00.000Z', current: false });
    await putLog(own.id, [review('2026-11-20T09:00:00.000Z', '你好')], 'sha-1', [], { readAt: '2026-11-30T12:00:00.000Z', checkedAt: '2026-12-01T08:00:00.000Z', stale: 'unreached' });
    expect(await exportLog(own.id)).toEqual({
      text: writeLog([review('2026-11-20T09:00:00.000Z', '你好'), review('2026-12-01T09:00:00.000Z', '谢谢')]),
      readAt: '2026-11-30T12:00:00.000Z',
      warning: `Couldn't reach GitHub to check hsk1/ch3.reviews.tsv (last checked ${readTime('2026-12-01T08:00:00.000Z')}), so this file may leave out reviews committed there since. Replace the repo's log with it only if none were; else refresh the repo, then export again.`,
    });
    expect(await progressOf(own)).toMatchObject({ mine: true, checkedAt: '2026-12-01T08:00:00.000Z', stale: 'unreached', current: false });
    await putLog(own.id, [review('2026-11-20T09:00:00.000Z', '你好')], 'sha-2', [], { readAt: '2026-12-02T08:00:00.000Z' });
    expect(await exportLog(own.id)).toMatchObject({ readAt: '2026-12-02T08:00:00.000Z', warning: null });
    expect(await progressOf(own)).toMatchObject({ readAt: '2026-12-02T08:00:00.000Z', current: true });
  });

  it("reliability 3: refuses when the repo's log has lines it can't read, naming them, so a commit can't drop them", async () => {
    await setMine(own.repo!, true);
    await putLog(own.id, [review('2026-11-20T09:00:00.000Z', '你好')], 'sha-1', [{ kind: 'unreadable', line: 2, message: 'x' }, { kind: 'unreadable', line: 5, message: 'y' }]);
    await expect(exportLog(own.id)).rejects.toThrow(LogFormatError);
    await expect(exportLog(own.id)).rejects.toThrow("hsk1/ch3.reviews.tsv has lines this app can't read (lines 2, 5). Fix them in the repo and refresh first, so the file you commit keeps them.");
  });

  it("refuses a repo's log over 10 MB in its own words, and names at most 100 lines, then where the rest start (Task 9's re-review, N5)", async () => {
    await setMine(own.repo!, true);
    await putLog(own.id, [], null, [{ kind: 'too-large', line: 0, message: "hsk1/ch3.reviews.tsv is over 10 MB, the most this app reads, so it isn't read." }]);
    await expect(exportLog(own.id)).rejects.toThrow('hsk1/ch3.reviews.tsv is over 10 MB, the most this app reads, so it writes no file in its place. Make it smaller in the repo and refresh first.');
    await putLog(own.id, [], 'sha-2', readLog('x\n'.repeat(102)).problems);
    await expect(exportLog(own.id)).rejects.toThrow(`(lines ${Array.from({ length: 100 }, (_, i) => i + 1).join(', ')}, and more from line 101).`);
  });

  it("refuses nothing for a repo not ticked: a copy cached anyway isn't the learner's, and the export is the reviews kept here (Task 9's re-review, N5)", async () => {
    await putLog(own.id, [review('2026-11-20T09:00:00.000Z', '你好')], 'sha-1', [{ kind: 'unreadable', line: 2, message: 'x' }]);
    await addUnsaved(own.id, review('2026-12-01T09:00:00.000Z', '谢谢'));
    expect(await exportLog(own.id)).toEqual({ text: writeLog([review('2026-12-01T09:00:00.000Z', '谢谢')]), readAt: null, warning: null });
  });
});

describe('the progress file: every deck at once (start council reliability 4)', () => {
  it('exports each deck with progress after its #deck line, and imports on another device into the same decks', async () => {
    await addUnsaved(course.id, review('2026-12-01T09:00:00.000Z', '你好'));
    await addUnsaved('local:pasted 1.txt', review('2026-12-02T09:00:00.000Z', 'cat'));
    await setMine(own.repo!, true); // its cached log is the learner's only while the repo is ticked (Task 9's re-review, N1)
    await putLog(own.id, [review('2026-11-20T09:00:00.000Z', '谢谢')], 'sha-1');
    const text = await exportAllProgress();
    expect(text).toBe(
      `#deck\t${course.id}\n${writeLog([review('2026-12-01T09:00:00.000Z', '你好')])}` +
        `#deck\t${own.id}\n${writeLog([review('2026-11-20T09:00:00.000Z', '谢谢')])}` +
        `#deck\tlocal:pasted 1.txt\n${writeLog([review('2026-12-02T09:00:00.000Z', 'cat')])}`,
    );
    await resetDb();
    expect(await importAllProgress(text)).toEqual({ added: 3, decks: 3, problems: [] });
    expect(await importAllProgress(text)).toEqual({ added: 0, decks: 3, problems: [] });
    expect(await exportAllProgress()).toBe(text);
  });

  it("drops a byte-order mark at the start, as a log's reader does, in a file of one deck or several (Task 9a's review, standards I3, spec I1)", async () => {
    const one = `#deck\t${course.id}\n${writeLog([review('2026-12-01T09:00:00.000Z', '你好')])}`;
    expect(await importAllProgress(`\uFEFF${one}`)).toEqual({ added: 1, decks: 1, problems: [] });
    await resetDb();
    const two = `${one}#deck\t${own.id}\r\n${writeLog([review('2026-12-02T09:00:00.000Z', '谢谢')])}`;
    expect(await importAllProgress(`\uFEFF${two}`)).toEqual({ added: 2, decks: 2, problems: [] });
    expect(await listUnsaved(course.id)).toEqual([review('2026-12-01T09:00:00.000Z', '你好')]);
  });

  it("writes a deck id as a field, formula guard included, and reads a #deck line only when it names an id the app makes (Task 9a's review, standards I5; the end council's security F1)", async () => {
    const hostile = '=HYPERLINK("https://example.invalid/","open me")';
    const odd = 'local:a\\tb\nc.txt'; // a backslash before a t, and a line break (Task 9a's review, spec M5): kept by an older version, never a name the app makes
    await addUnsaved(hostile, review('2026-12-01T09:00:00.000Z', '你好'));
    await addUnsaved(odd, review('2026-12-02T09:00:00.000Z', '谢谢'));
    const text = await exportAllProgress();
    expect(text).toBe(
      `#deck\t\\${hostile}\n${writeLog([review('2026-12-01T09:00:00.000Z', '你好')])}` +
        `#deck\tlocal:a\\\\tb\\nc.txt\n${writeLog([review('2026-12-02T09:00:00.000Z', '谢谢')])}`,
    );
    await resetDb();
    const named = (line: number) =>
      `The #deck line at line ${line} names no deck id this app makes (owner/repo@branch:path, or local: and a file name), so that deck's section was skipped: none of its lines were imported.`;
    const others = `#deck\t${hostile}\n#deck\t\n#deck\tsomeone/decks@main:../x.txt\n${writeLog([review('2026-12-03T09:00:00.000Z', 'x')])}`;
    const ok = `#deck\tlocal:ok.txt\n${writeLog([review('2026-12-04T09:00:00.000Z', '茶')])}`;
    const { problems, ...counts } = await importAllProgress(text + others + ok);
    expect(counts).toEqual({ added: 1, decks: 1 });
    // Each a note of its own kind, shown as given, never as a line it couldn't read (Task 14's review, spec I3).
    expect(problems).toEqual([1, 3, 5, 6, 7].map((line) => ({ kind: 'not-a-deck-id', line, message: named(line) })));
    expect(await progressDeckIds()).toEqual(['local:ok.txt']);
  });

  it("refuses a local: id the app never makes, a 100,000-character one, a NUL or a .. folder, so a file can't keep progress under one (the end council's security F1)", async () => {
    const ids = [`local:${'x'.repeat(100_000)}.txt`, 'local:a\u0000b.txt', 'local:../up.txt', 'local:notes/'];
    const text = ids.map((id) => `#deck\t${id}\n${writeLog([review('2026-12-01T09:00:00.000Z', '你好')])}`).join('');
    const { added, decks, problems } = await importAllProgress(text);
    expect({ added, decks }).toEqual({ added: 0, decks: 0 });
    expect(problems.map((problem) => `${problem.kind}@${problem.line}`)).toEqual(['not-a-deck-id@1', 'not-a-deck-id@3', 'not-a-deck-id@5', 'not-a-deck-id@7']);
    expect(await progressDeckIds()).toEqual([]);
  });

  it("adds at most 1,000 decks this device doesn't know in one import, refusing the rest with a note: the work stops there (the end council's security F1)", async () => {
    await putDeck(course); // a deck this device has: never counted against the cap
    const section = (id: string) => `#deck\t${id}\n${writeLog([review('2026-12-01T09:00:00.000Z', '你好')])}`;
    const fresh = Array.from({ length: 1_200 }, (_, n) => section(`local:deck-${n}.txt`));
    // Two lines a section: 1,000 new decks (lines 1 to 2,000), the first again (2,001 and 2,002), so the
    // 1,001st new deck's #deck line is line 2,003; the deck this device has comes last.
    const text = [...fresh.slice(0, 1_000), section('local:deck-0.txt'), ...fresh.slice(1_000), section(course.id)].join('');
    vi.mocked(addUnsavedEvents).mockClear();
    const { added, decks, problems } = await importAllProgress(text);
    expect({ added, decks }).toEqual({ added: 1_001, decks: 1_001 });
    expect(problems).toEqual([
      {
        kind: 'too-many-decks',
        line: 2_003,
        message: "This progress file names 1,200 decks this device doesn't have, and one import adds at most 1,000: the other 200, from line 2003 on, were skipped, none of their lines imported. Import the file again to add up to 1,000 more.",
      },
    ]);
    expect(addUnsavedEvents).toHaveBeenCalledTimes(1_001);
    expect(await progressDeckIds()).toHaveLength(1_001);
    expect(await listUnsaved('local:deck-999.txt')).toHaveLength(1);
    expect(await listUnsaved('local:deck-1000.txt')).toEqual([]);
    expect(await listUnsaved(course.id)).toHaveLength(1);
  });

  it("lands a deck's progress on the deck this device has, its repo written in any case, the branch and path as written (Task 9a's review, standards I4)", async () => {
    await putDeck(course);
    await addUnsaved('Deck-Owner/Decks@main:hsk1/ch3.txt', review('2026-11-30T09:00:00.000Z', '再见')); // kept for a deck no longer here
    const section = (id: string, time: string, key: string) => `#deck\t${id}\n${writeLog([review(time, key)])}`;
    const text =
      section('A-Course/Decks@main:hsk1/ch3.txt', '2026-12-01T09:00:00.000Z', '你好') +
      section('a-COURSE/decks@main:hsk1/ch3.txt', '2026-12-02T09:00:00.000Z', '谢谢') +
      section(own.id, '2026-12-03T09:00:00.000Z', '茶') +
      section('Someone/Else@main:x.txt', '2026-12-04T09:00:00.000Z', 'a') +
      section('someone/else@main:x.txt', '2026-12-05T09:00:00.000Z', 'b') +
      section('a-course/decks@Main:hsk1/ch3.txt', '2026-12-06T09:00:00.000Z', 'c');
    expect(await importAllProgress(text)).toEqual({ added: 6, decks: 4, problems: [] });
    expect((await listUnsaved(course.id)).map((e) => e.key)).toEqual(['你好', '谢谢']);
    expect((await listUnsaved('Deck-Owner/Decks@main:hsk1/ch3.txt')).map((e) => e.key)).toEqual(['再见', '茶']);
    expect(await progressDeckIds()).toEqual(['Deck-Owner/Decks@main:hsk1/ch3.txt', 'Someone/Else@main:x.txt', 'a-course/decks@Main:hsk1/ch3.txt', course.id]);
    expect(await orphanedProgress([course])).toEqual([
      { deckId: 'Deck-Owner/Decks@main:hsk1/ch3.txt', reviews: 2 },
      { deckId: 'Someone/Else@main:x.txt', reviews: 2 },
      { deckId: 'a-course/decks@Main:hsk1/ch3.txt', reviews: 1 },
    ]);
  });

  it('gathers each deck once and merges it once, however many sections name it: work that grows with the file, never its square (Phase 2 Q&A R19)', async () => {
    const minute = (n: number) => new Date(Date.UTC(2026, 11, 1, 9, n)).toISOString();
    const text = Array.from({ length: 2_000 }, (_, n) => `#deck\t${course.id}\n${writeLog([review(minute(n), '你好')])}`).join('');
    expect(await importAllProgress(text)).toEqual({ added: 2_000, decks: 1, problems: [] });
    expect(listUnsaved).toHaveBeenCalledTimes(1);
    expect(addUnsavedEvents).toHaveBeenCalledTimes(1);
    expect(await listUnsaved(course.id)).toHaveLength(2_000);
  });

  it("reads no progress file over 50 MB, and takes none of a deck's reviews that would make its log over 10 MB (Phase 2 Q&A R17, R19)", async () => {
    expect(await importAllProgress(`#deck\t${course.id}\n${' '.repeat(50_000_000)}\n`)).toEqual({
      added: 0,
      decks: 0,
      problems: [{ kind: 'too-large', line: 0, message: "This progress file is over 50 MB, the most this app reads, so it isn't read." }],
    });
    await addUnsaved(course.id, review('2026-12-01T09:00:00.000Z', 'k'.repeat(6_000_000)));
    const text = `#deck\t${course.id}\n${writeLog([review('2026-12-02T09:00:00.000Z', 'j'.repeat(5_000_000))])}#deck\t${own.id}\n${writeLog([review('2026-12-02T09:00:00.000Z', '你好')])}`;
    expect(await importAllProgress(text)).toEqual({
      added: 1,
      decks: 2,
      problems: [{ kind: 'deck-too-large', line: 1, message: "This deck's reviews here would make its log over 10 MB, the most this app reads, so none of them is imported." }],
    });
    expect(await listUnsaved(course.id)).toHaveLength(1);
  });

  it("names a line it can't read by its line in the file, and refuses a deck's own log", async () => {
    const text = `#deck\t${course.id}\n${writeLog([review('2026-12-01T09:00:00.000Z', '你好')])}oops\n`;
    expect(await importAllProgress(text)).toEqual({ added: 1, decks: 1, problems: [{ kind: 'unreadable', line: 3, message: '"oops" is not a UTC time like 2026-12-01T09:30:00.000Z.' }] });
    expect((await importAllProgress(writeLog([review('2026-12-01T09:00:00.000Z', '你好')]))).problems).toEqual([
      { kind: 'not-a-progress-file', line: 1, message: "This isn't a progress file: it names no deck. A deck's own log is imported with Import progress on that deck's line in the Library, which every deck has." },
    ]);
  });

  it('names at most 100 lines across the whole file, those before the first #deck line too, and counts the rest (Task 9\'s re-review, N5)', async () => {
    const text = `${'junk\n'.repeat(60)}#deck\t${course.id}\n${'x\n'.repeat(30)}#deck\t${own.id}\n${'y\n'.repeat(30)}${writeLog([review('2026-12-01T09:00:00.000Z', '你好')])}`;
    const { added, decks, problems } = await importAllProgress(text);
    expect({ added, decks }).toEqual({ added: 1, decks: 2 });
    expect(problems).toHaveLength(101);
    expect(problems[0]).toEqual({ kind: 'unreadable', line: 1, message: 'A progress file starts with a #deck line naming the deck its lines belong to.' });
    expect(problems[60]).toEqual({ kind: 'unreadable', line: 62, message: '"x" is not a UTC time like 2026-12-01T09:30:00.000Z.' });
    expect(problems[100]).toEqual({ kind: 'unreadable', line: 103, message: "And 20 more lines this app can't read, from this one on." });
  });

  it('reads the example in docs/deck-format.md as it says', async () => {
    const doc = readFileSync('docs/deck-format.md', 'utf8');
    const example = /^```tsv progress-file decks=(\d+) events=(\d+)\n([\s\S]*?)^```$/m.exec(doc);
    expect(example).not.toBeNull();
    const [, decks, events, text] = example ?? [];
    expect(await importAllProgress(text ?? '')).toEqual({ added: Number(events), decks: Number(decks), problems: [] });
    expect((await listUnsaved('local:pasted-1.txt'))[0]).toMatchObject({ key: '=SUM(A1)' });
  });
});

describe('progress left behind (council R8)', () => {
  it("lists at most MAX_LEFT_BEHIND decks, reading no deck past the last it lists (the end council's security F1)", async () => {
    const ids = Array.from({ length: 1_001 }, (_, n) => `local:deck-${String(n).padStart(4, '0')}.txt`);
    const tx = (await openDb()).transaction('unsaved', 'readwrite');
    await Promise.all([...ids.map((deckId) => tx.store.add({ deckId, event: review('2026-12-01T09:00:00.000Z', '你好') })), tx.done]);
    vi.mocked(listUnsaved).mockClear();
    const orphans = await orphanedProgress([]);
    expect(MAX_LEFT_BEHIND).toBe(1_000);
    expect(orphans).toHaveLength(MAX_LEFT_BEHIND);
    expect(orphans.at(-1)).toEqual({ deckId: 'local:deck-0999.txt', reviews: 1 });
    expect(listUnsaved).toHaveBeenCalledTimes(MAX_LEFT_BEHIND);
  });
});
