import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { addUnsaved, listUnsaved, progressDeckIds, putDeck, putLog, resetDb, setMine, type LoadedDeck } from '../store';
import { readLog, writeLog } from './log';
import { loadReviewLogs, orphanedProgress } from './mine';
import { exportAllProgress, exportLog, importAllProgress, importProgress, LogFormatError } from './transfer';
import type { LogEvent } from './types';

const review = (time: string, key: string): LogEvent => ({ time, key, event: 'review', direction: 'Hanzi>English', grade: 'good' });
const deck = (owner: string, path: string): LoadedDeck => ({
  id: `${owner}/decks@main:${path}`, repo: { owner, repo: 'decks', branch: 'main' }, path, url: `https://example.test/${path}`, sha: null, flagged: [], fetchedAt: '2026-11-30T00:00:00.000Z',
  deck: { format: 'table', settings: { deck: 'd', sides: ['Hanzi', 'English'], key: ['Hanzi'], directions: [{ prompt: 'Hanzi', reveal: ['English'] }] }, cards: [] },
});
const course = deck('a-course', 'hsk1/ch3.txt');
const own = deck('deck-owner', 'hsk1/ch3.txt');

beforeEach(async () => {
  await resetDb();
});

describe("a deck's progress as its log file (S25)", () => {
  it('exports it as .tsv, and importing one merges, naming the lines it skipped', async () => {
    const kept = [review('2026-12-01T09:00:00.000Z', '你好'), review('2026-12-02T09:00:00.000Z', '谢谢')];
    for (const e of kept) await addUnsaved(course.id, e);
    expect(await exportLog(course.id)).toBe(writeLog(kept));
    const fromOtherDevice = writeLog([kept[0] as LogEvent, review('2026-12-03T09:00:00.000Z', '再见')]) + 'garbage\n';
    expect(await importProgress(course, fromOtherDevice)).toEqual({ added: 1, problems: [{ line: 3, message: '"garbage" is not a UTC time like 2026-12-01T09:30:00.000Z.' }] });
    expect((await loadReviewLogs([course])).get(course.id)?.map((e) => e.key)).toEqual(['你好', '谢谢', '再见']);
  });

  it('security 13: a key starting with a formula sign exports with a backslash, and imports back as it was', async () => {
    const formula = review('2026-12-01T09:00:00.000Z', '=SUM(A1)');
    await addUnsaved(course.id, formula);
    const text = await exportLog(course.id);
    expect(text).toBe('2026-12-01T09:00:00.000Z\t\\=SUM(A1)\treview\tHanzi>English\tgood\n');
    await resetDb();
    await importProgress(course, text);
    expect(await listUnsaved(course.id)).toEqual([formula]);
  });

  it("for a repo that is mine, holds the repo's log and the reviews kept here: the file to commit in its place", async () => {
    await setMine(own.repo!, true);
    await putLog(own.id, [review('2026-11-20T09:00:00.000Z', '你好')], 'sha-1');
    await addUnsaved(own.id, review('2026-12-01T09:00:00.000Z', '谢谢'));
    expect(await exportLog(own.id)).toBe(writeLog([review('2026-11-20T09:00:00.000Z', '你好'), review('2026-12-01T09:00:00.000Z', '谢谢')]));
  });

  it("reliability 3: refuses when the repo's log has lines it can't read, naming them, so a commit can't drop them", async () => {
    await setMine(own.repo!, true);
    await putLog(own.id, [review('2026-11-20T09:00:00.000Z', '你好')], 'sha-1', [{ line: 2, message: 'x' }, { line: 5, message: 'y' }]);
    await expect(exportLog(own.id)).rejects.toThrow(LogFormatError);
    await expect(exportLog(own.id)).rejects.toThrow("hsk1/ch3.reviews.tsv has lines this app can't read (lines 2, 5). Fix them in the repo and refresh first, so the file you commit keeps them.");
  });

  it("refuses a repo's log over 10 MB in its own words, and names at most 100 lines, then where the rest start (Task 9's re-review, N5)", async () => {
    await setMine(own.repo!, true);
    await putLog(own.id, [], null, [{ line: 0, message: "hsk1/ch3.reviews.tsv is over 10 MB, the most this app reads, so it isn't read." }]);
    await expect(exportLog(own.id)).rejects.toThrow('hsk1/ch3.reviews.tsv is over 10 MB, the most this app reads, so it writes no file in its place. Make it smaller in the repo and refresh first.');
    await putLog(own.id, [], 'sha-2', readLog('x\n'.repeat(102)).problems);
    await expect(exportLog(own.id)).rejects.toThrow(`(lines ${Array.from({ length: 100 }, (_, i) => i + 1).join(', ')}, and more from line 101).`);
  });

  it("refuses nothing for a repo not ticked: a copy cached anyway isn't the learner's, and the export is the reviews kept here (Task 9's re-review, N5)", async () => {
    await putLog(own.id, [review('2026-11-20T09:00:00.000Z', '你好')], 'sha-1', [{ line: 2, message: 'x' }]);
    await addUnsaved(own.id, review('2026-12-01T09:00:00.000Z', '谢谢'));
    expect(await exportLog(own.id)).toBe(writeLog([review('2026-12-01T09:00:00.000Z', '谢谢')]));
  });
});

describe('the progress file: every deck at once (start council reliability 4)', () => {
  it('exports each deck with progress after its #deck line, and imports on another device into the same decks', async () => {
    await addUnsaved(course.id, review('2026-12-01T09:00:00.000Z', '你好'));
    await addUnsaved('local:pasted\t1.txt', review('2026-12-02T09:00:00.000Z', 'cat'));
    await setMine(own.repo!, true); // its cached log is the learner's only while the repo is ticked (Task 9's re-review, N1)
    await putLog(own.id, [review('2026-11-20T09:00:00.000Z', '谢谢')], 'sha-1');
    const text = await exportAllProgress();
    expect(text).toBe(
      `#deck\t${course.id}\n${writeLog([review('2026-12-01T09:00:00.000Z', '你好')])}` +
        `#deck\t${own.id}\n${writeLog([review('2026-11-20T09:00:00.000Z', '谢谢')])}` +
        `#deck\tlocal:pasted\\t1.txt\n${writeLog([review('2026-12-02T09:00:00.000Z', 'cat')])}`,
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

  it("writes a deck id as a field, formula guard included, and reads a #deck line only when it names an id the app makes (Task 9a's review, standards I5)", async () => {
    const hostile = '=HYPERLINK("https://example.invalid/","open me")';
    const odd = 'local:a\\tb\nc.txt'; // a backslash before a t, and a line break (Task 9a's review, spec M5)
    await addUnsaved(hostile, review('2026-12-01T09:00:00.000Z', '你好'));
    await addUnsaved(odd, review('2026-12-02T09:00:00.000Z', '谢谢'));
    const text = await exportAllProgress();
    expect(text).toBe(
      `#deck\t\\${hostile}\n${writeLog([review('2026-12-01T09:00:00.000Z', '你好')])}` +
        `#deck\tlocal:a\\\\tb\\nc.txt\n${writeLog([review('2026-12-02T09:00:00.000Z', '谢谢')])}`,
    );
    await resetDb();
    const named = "This #deck line names no deck id this app makes (owner/repo@branch:path, or local: and a file name), so its lines aren't imported.";
    const others = `#deck\t${hostile}\n#deck\t\n#deck\tsomeone/decks@main:../x.txt\n${writeLog([review('2026-12-03T09:00:00.000Z', 'x')])}`;
    expect(await importAllProgress(text + others)).toEqual({
      added: 1,
      decks: 1,
      problems: [1, 5, 6, 7].map((line) => ({ line, message: named })),
    });
    expect(await listUnsaved(odd)).toEqual([review('2026-12-02T09:00:00.000Z', '谢谢')]);
    expect(await progressDeckIds()).toEqual([odd]);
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

  it("names a line it can't read by its line in the file, and refuses a deck's own log", async () => {
    const text = `#deck\t${course.id}\n${writeLog([review('2026-12-01T09:00:00.000Z', '你好')])}oops\n`;
    expect(await importAllProgress(text)).toEqual({ added: 1, decks: 1, problems: [{ line: 3, message: '"oops" is not a UTC time like 2026-12-01T09:30:00.000Z.' }] });
    expect((await importAllProgress(writeLog([review('2026-12-01T09:00:00.000Z', '你好')]))).problems[0]?.message).toBe(
      "This isn't a progress file: it names no deck. A deck's own log is imported from that deck in the Library.",
    );
  });

  it('names at most 100 lines across the whole file, those before the first #deck line too, and counts the rest (Task 9\'s re-review, N5)', async () => {
    const text = `${'junk\n'.repeat(60)}#deck\t${course.id}\n${'x\n'.repeat(30)}#deck\t${own.id}\n${'y\n'.repeat(30)}${writeLog([review('2026-12-01T09:00:00.000Z', '你好')])}`;
    const { added, decks, problems } = await importAllProgress(text);
    expect({ added, decks }).toEqual({ added: 1, decks: 2 });
    expect(problems).toHaveLength(101);
    expect(problems[0]).toEqual({ line: 1, message: 'A progress file starts with a #deck line naming the deck its lines belong to.' });
    expect(problems[60]).toEqual({ line: 62, message: '"x" is not a UTC time like 2026-12-01T09:30:00.000Z.' });
    expect(problems[100]).toEqual({ line: 103, message: "And 20 more lines this app can't read, from this one on." });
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
