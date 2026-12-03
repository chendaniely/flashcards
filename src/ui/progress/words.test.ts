import { describe, expect, it } from 'vitest';
import { importAllProgress } from '../../progress';
import { importNote, lineList } from './words';

const at = (line: number) => ({ line, message: 'x' });
/** readLog's problems past its cap: the first 100 named, then one counting the rest from line 102. */
const many = [...Array.from({ length: 100 }, (_, i) => at(i + 2)), { line: 102, message: "And 5 more lines this app can't read, from this one on." }];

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

  it('says a refusal on line 0 in its own words, never "line 0", after the lines it couldn\'t read', () => {
    const tooLarge = { line: 0, message: "This log is over 10 MB, the most this app reads, so it isn't read." };
    expect(importNote('Imported 0 events.', [tooLarge])).toBe("Imported 0 events. This log is over 10 MB, the most this app reads, so it isn't read.");
    expect(importNote('Imported 0 events.', [tooLarge, at(4)])).toBe("Imported 0 events. 1 line couldn't be read (line 4). This log is over 10 MB, the most this app reads, so it isn't read.");
  });

  it("says a file that isn't a progress file in its own words, not as a line it couldn't read", async () => {
    const { problems } = await importAllProgress('tea\t茶\n');
    expect(importNote('Imported 0 events for 0 decks.', problems)).toBe(
      "Imported 0 events for 0 decks. This isn't a progress file: it names no deck. A deck's own log is imported from that deck in the Library.",
    );
  });
});
