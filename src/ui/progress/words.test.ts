import { describe, expect, it } from 'vitest';
import { importAllProgress, writeLog, type LogEvent, type LogNote } from '../../progress';
import { resetDb } from '../../store';
import { importNote, lineList, repoLogNote, unreadableNote } from './words';

const at = (line: number): LogNote => ({ kind: 'unreadable', line, message: 'x' });
/** readLog's problems past its cap: the first 100 named, then one counting the rest from line 102. */
const many: LogNote[] = [...Array.from({ length: 100 }, (_, i) => at(i + 2)), { kind: 'unreadable', line: 102, message: "And 5 more lines this app can't read, from this one on." }];

describe("lineList: the lines named, by Task 9's re-review's rule (N5; Task 13's close)", () => {
  it('names one line or several, and past the first 100, where the rest start', () => {
    expect(lineList([at(3)])).toBe('line 3');
    expect(lineList([at(3), at(7)])).toBe('lines 3, 7');
    expect(lineList(many)).toBe(`lines ${Array.from({ length: 100 }, (_, i) => i + 2).join(', ')}, and more from line 102`);
  });
});

describe("importNote: what an import says it left out (Task 9a's and Task 13's closes)", () => {
  it('nothing more when nothing was left out', () => {
    expect(importNote('Imported 2 events.', [])).toBe('Imported 2 events.');
  });

  it("counts and names the lines it couldn't read; past 100, more than 100", () => {
    expect(importNote('Imported 1 event.', [at(3), at(7)])).toBe("Imported 1 event. 2 lines couldn't be read (lines 3, 7).");
    expect(importNote('Imported 0 events.', many)).toBe(`Imported 0 events. More than 100 lines couldn't be read (${lineList(many)}).`);
  });

  it('says a refusal in its own words, never "line 0", after the lines it couldn\'t read', () => {
    const tooLarge: LogNote = { kind: 'too-large', line: 0, message: "This log is over 10 MB, the most this app reads, so it isn't read." };
    expect(importNote('Imported 0 events.', [tooLarge])).toBe("Imported 0 events. This log is over 10 MB, the most this app reads, so it isn't read.");
    expect(importNote('Imported 0 events.', [tooLarge, at(4)])).toBe("Imported 0 events. 1 line couldn't be read (line 4). This log is over 10 MB, the most this app reads, so it isn't read.");
  });

  it("tells notes apart by kind, never by line 0: a line it couldn't read on line 0 is still one, and a too-large note is never a line (the end council's simplicity 3)", () => {
    const onLineZero: LogNote = { kind: 'unreadable', line: 0, message: 'x' };
    expect(importNote('Imported 0 events.', [onLineZero])).toBe("Imported 0 events. 1 line couldn't be read (line 0).");
    const tooLarge: LogNote = { kind: 'too-large', line: 3, message: 'hsk1/ch3.reviews.tsv is over 10 MB.' };
    expect(repoLogNote([tooLarge])).toBe('hsk1/ch3.reviews.tsv is over 10 MB. Review uses the copy read before; make the log smaller there before exporting.');
    expect(unreadableNote('Words', [tooLarge])).toBe('Words: hsk1/ch3.reviews.tsv is over 10 MB. Make it smaller there, then refresh the repo in the Library.');
  });

  it("says a #deck line naming no deck id in its own words, its section skipped, not as a line it couldn't read (Task 14's review, spec I3)", async () => {
    await resetDb();
    const review = (time: string, key: string): LogEvent => ({ time, key, event: 'review', direction: 'English>Hanzi', grade: 'good' });
    const text = `#deck\tlocal:words.txt\n${writeLog([review('2026-12-01T09:00:00.000Z', '茶')])}#deck\tnot a deck id\n${writeLog([review('2026-12-01T09:00:00.000Z', '你好')])}`;
    const { added, decks, problems } = await importAllProgress(text);
    expect(importNote(`Imported ${added} event for ${decks} deck.`, problems)).toBe(
      "Imported 1 event for 1 deck. The #deck line at line 3 names no deck id this app makes (owner/repo@branch:path, or local: and a file name), so that deck's section was skipped: none of its lines were imported.",
    );
  });

  it("says a file that isn't a progress file in its own words, not as a line it couldn't read", async () => {
    const { problems } = await importAllProgress('tea\t茶\n');
    expect(importNote('Imported 0 events for 0 decks.', problems)).toBe(
      "Imported 0 events for 0 decks. This isn't a progress file: it names no deck. A deck's own log is imported with Import progress on that deck's line in the Library, which every deck has.",
    );
  });
});
