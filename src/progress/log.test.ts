import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { logPath, logProblems, parseLog, readLog, writeLog } from './log';
import type { LogEvent } from './types';

describe('the review log layout (S21)', () => {
  it('sits beside its deck', () => {
    expect(logPath('hsk1/chapter-3.txt')).toBe('hsk1/chapter-3.reviews.tsv');
    expect(logPath('reactions.md')).toBe('reactions.reviews.tsv');
    expect(logPath('a.b/deck')).toBe('a.b/deck.reviews.tsv');
  });

  it('writes one tab-separated line per event, in the documented columns', () => {
    const events: LogEvent[] = [
      { time: '2026-12-01T09:30:00.000Z', key: '你好', event: 'review', direction: 'Hanzi>English,Pinyin,Audio', grade: 'good' },
      { time: '2026-12-01T09:31:00.000Z', key: '茶', event: 'review', direction: 'English>Hanzi', grade: 'hard', typed: 'Pinyin: cha4' },
      { time: '2026-12-02T10:00:00.000Z', key: '茶', event: 'rename', newKey: '茶叶' },
      { time: '2026-12-02T10:01:00.000Z', key: '', event: 'rename-side', from: 'English', to: 'Meaning' },
    ];
    expect(writeLog(events)).toBe(
      '2026-12-01T09:30:00.000Z\t你好\treview\tHanzi>English,Pinyin,Audio\tgood\n' +
        '2026-12-01T09:31:00.000Z\t茶\treview\tEnglish>Hanzi\thard\tPinyin: cha4\n' +
        '2026-12-02T10:00:00.000Z\t茶\trename\t茶叶\n' +
        '2026-12-02T10:01:00.000Z\t\trename-side\tEnglish\tMeaning\n',
    );
    expect(parseLog(writeLog(events))).toEqual(events);
  });

  it('appending a graded review adds exactly one line', () => {
    const before: LogEvent[] = [
      { time: '2026-12-01T09:30:00.000Z', key: 'a', event: 'review', direction: 'A>B', grade: 'again' },
    ];
    const graded: LogEvent = { time: '2026-12-01T09:32:00.000Z', key: 'b', event: 'review', direction: 'A>B', grade: 'easy' };
    const text = writeLog([...before, graded]);
    expect(text.split('\n').filter((l) => l !== '')).toHaveLength(2);
    expect(text.endsWith('2026-12-01T09:32:00.000Z\tb\treview\tA>B\teasy\n')).toBe(true);
  });

  it('escapes tabs, line breaks and backslashes inside a field, and reads them back', () => {
    const e: LogEvent = { time: '2026-12-01T09:30:00.000Z', key: 'a\tb\nc\\d\re', event: 'review', direction: 'A>B', grade: 'good', typed: 'x\ty' };
    const text = writeLog([e]);
    expect(text).toBe('2026-12-01T09:30:00.000Z\ta\\tb\\nc\\\\d\\re\treview\tA>B\tgood\tx\\ty\n');
    expect(parseLog(text)).toEqual([e]);
  });

  it('reads CRLF line ends and blank lines, and writes times in one form', () => {
    const text = '2026-12-01T09:30:00Z\tk\treview\tA>B\tgood\r\n\r\n';
    expect(parseLog(text)).toEqual([
      { time: '2026-12-01T09:30:00.000Z', key: 'k', event: 'review', direction: 'A>B', grade: 'good' },
    ]);
    expect(logProblems(text)).toEqual([]);
  });

  it('puts a backslash before a field a spreadsheet would read as a formula, and reads it back (start council security 13)', () => {
    const events: LogEvent[] = [
      { time: '2026-12-01T09:30:00.000Z', key: '=SUM(A1:A3)', event: 'review', direction: 'Formula>Meaning', grade: 'good', typed: '@home' },
      { time: '2026-12-01T09:31:00.000Z', key: '-ing', event: 'rename', newKey: '+ing' },
      { time: '2026-12-01T09:32:00.000Z', key: 'a=b', event: 'review', direction: 'A>B', grade: 'easy' },
    ];
    const text = writeLog(events);
    expect(text).toBe(
      '2026-12-01T09:30:00.000Z\t\\=SUM(A1:A3)\treview\tFormula>Meaning\tgood\t\\@home\n' +
        '2026-12-01T09:31:00.000Z\t\\-ing\trename\t\\+ing\n' +
        '2026-12-01T09:32:00.000Z\ta=b\treview\tA>B\teasy\n',
    );
    expect(text.split(/[\t\n]/).some((cell) => /^[=+\-@]/.test(cell))).toBe(false);
    expect(parseLog(text)).toEqual(events);
  });

  it('names a review whose direction has no >, as the layout asks Prompt>Shown (spec M5)', () => {
    const text = '2026-12-01T09:30:00.000Z\tk\treview\tHanzi\tgood\n2026-12-01T09:31:00.000Z\tk\treview\t>Hanzi\tgood\n';
    expect(readLog(text)).toEqual({
      events: [],
      problems: [
        { kind: 'unreadable', line: 1, message: 'A review line needs a direction like Hanzi>English.' },
        { kind: 'unreadable', line: 2, message: 'A review line needs a direction like Hanzi>English.' },
      ],
    });
    expect(logProblems('2026-12-01T09:30:00.000Z\tk\treview\t >B\tgood\n')).toEqual([{ kind: 'unreadable', line: 1, message: 'A review line needs a direction like Hanzi>English.' }]);
  });

  it('names a date or time that does not exist, never moving it to another moment (standards I3)', () => {
    const line = (time: string): string => `${time}\tk\treview\tA>B\tgood`;
    const text = [
      line('2026-02-30T00:00:00.000Z'),
      line('2026-12-01T24:00Z'),
      line('2026-13-01T00:00Z'),
      line('9999-12-31T24:00Z'),
      line('2027-02-29T09:00Z'),
      line('2026-12-01T09:60Z'),
      line('2026-12-01T09:30:60Z'),
      line('2028-02-29T23:59:59.9Z'),
    ].join('\n');
    const { events, problems } = readLog(text);
    expect(events).toEqual([
      { time: '2028-02-29T23:59:59.900Z', key: 'k', event: 'review', direction: 'A>B', grade: 'good' },
    ]);
    expect(problems.map((p) => p.line)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(problems[0]?.message).toBe('"2026-02-30T00:00:00.000Z" is not a date and time that exists.');
    expect(problems[3]?.message).toBe('"9999-12-31T24:00Z" is not a date and time that exists.');
  });

  it('reads at most three digits after the seconds, so two moments are never read as one (standards I3)', () => {
    const text = '2026-12-01T09:30:00.1231Z\tk\treview\tA>B\tgood\n2026-12-01T09:30:00.1239Z\tk\treview\tA>B\tgood\n';
    expect(readLog(text)).toEqual({
      events: [],
      problems: [
        { kind: 'unreadable', line: 1, message: '"2026-12-01T09:30:00.1231Z" is not a UTC time like 2026-12-01T09:30:00.000Z.' },
        { kind: 'unreadable', line: 2, message: '"2026-12-01T09:30:00.1239Z" is not a UTC time like 2026-12-01T09:30:00.000Z.' },
      ],
    });
    expect(parseLog('2026-12-01T09:30:00.5Z\tk\treview\tA>B\tgood\n')[0]?.time).toBe('2026-12-01T09:30:00.500Z');
    expect(parseLog('2026-12-01T09:30:00.05Z\tk\treview\tA>B\tgood\n')[0]?.time).toBe('2026-12-01T09:30:00.050Z');
  });

  it('reads past a byte-order mark, and reads CR-only and CR CR LF line ends line by line, as src/format reads decks (standards I2)', () => {
    const good = '2026-12-01T09:30:00.000Z\tk\treview\tA>B\tgood';
    const again = '2026-12-01T09:31:00.000Z\tk\treview\tA>B\tagain';
    const both: LogEvent[] = [
      { time: '2026-12-01T09:30:00.000Z', key: 'k', event: 'review', direction: 'A>B', grade: 'good' },
      { time: '2026-12-01T09:31:00.000Z', key: 'k', event: 'review', direction: 'A>B', grade: 'again' },
    ];
    expect(readLog(`\uFEFF${good}\n${again}\n`)).toEqual({ events: both, problems: [] });
    expect(readLog(`${good}\r${again}\r`)).toEqual({ events: both, problems: [] });
    expect(readLog(`${good}\r\r\n${again}\r\r\n`)).toEqual({ events: both, problems: [] });
    expect(readLog(`${good}\rnot a log line\r${again}`)).toEqual({
      events: both,
      problems: [{ kind: 'unreadable', line: 2, message: '"not a log line" is not a UTC time like 2026-12-01T09:30:00.000Z.' }],
    });
  });

  it('puts a backslash before a field whose first character other than white space is =, +, -, @ or ", so no spreadsheet runs it (standards I1)', () => {
    const hostile = ['"=1+1"', ' "=1+3"', ' =1+1', '\u00a0@SUM(A1)', '"-2'];
    const events: LogEvent[] = hostile.map((key, i) => ({
      time: `2026-12-01T09:3${String(i)}:00.000Z`, key, event: 'review', direction: 'A>B', grade: 'good', typed: key,
    }));
    const text = writeLog(events);
    expect(text.split('\n')[0]).toBe('2026-12-01T09:30:00.000Z\t\\"=1+1"\treview\tA>B\tgood\t\\"=1+1"');
    expect(text.split('\n')[1]).toBe('2026-12-01T09:31:00.000Z\t\\ "=1+3"\treview\tA>B\tgood\t\\ "=1+3"');
    expect(text.split(/[\t\n]/).some((cell) => /^\s*[=+\-@"]/.test(cell))).toBe(false);
    expect(parseLog(text)).toEqual(events);
  });

  it('drops the formula-sign backslash only at the start of a field: elsewhere it is kept as written (spec M2)', () => {
    const text = '2026-12-01T09:30:00.000Z\ta\\=b\\"c\\@d\treview\tA>B\tgood\tx\\-y\n';
    const e: LogEvent = { time: '2026-12-01T09:30:00.000Z', key: 'a\\=b\\"c\\@d', event: 'review', direction: 'A>B', grade: 'good', typed: 'x\\-y' };
    expect(parseLog(text)).toEqual([e]);
    expect(parseLog(writeLog([e]))).toEqual([e]);
  });

  it('reads every readable line and names the rest, in one pass (start council reliability 3)', () => {
    const text = '2026-12-01T09:30:00.000Z\tk\treview\tA>B\tgood\nnot a log line\n2026-12-01T09:31:00.000Z\tk\treview\tA>B\tagain\n';
    expect(readLog(text)).toEqual({
      events: [
        { time: '2026-12-01T09:30:00.000Z', key: 'k', event: 'review', direction: 'A>B', grade: 'good' },
        { time: '2026-12-01T09:31:00.000Z', key: 'k', event: 'review', direction: 'A>B', grade: 'again' },
      ],
      problems: [{ kind: 'unreadable', line: 2, message: '"not a log line" is not a UTC time like 2026-12-01T09:30:00.000Z.' }],
    });
  });

  it('reads the example in docs/deck-format.md with no problems', () => {
    // Vitest runs from the repo's root folder (make test).
    const example = /^```tsv\n([\s\S]*?)^```$/m.exec(readFileSync('docs/deck-format.md', 'utf8'))?.[1];
    expect(example).toBeDefined();
    const { events, problems } = readLog(example ?? '');
    expect(problems).toEqual([]);
    expect(events.map((e) => (e.event === 'review' ? e.key : e.event))).toEqual(['你好', '茶', '=SUM(A1:A3)', 'rename', 'rename-side']);
  });

  it('writes the example in docs/deck-format.md back as the same text (spec M7)', () => {
    const example = /^```tsv\n([\s\S]*?)^```$/m.exec(readFileSync('docs/deck-format.md', 'utf8'))?.[1] ?? '';
    expect(example).not.toBe('');
    expect(writeLog(parseLog(example))).toBe(example);
  });

  it('names a line with the wrong number of fields for its event, an empty key or new name, or a rename-side with a key (spec M7)', () => {
    const t = '2026-12-01T09:30:00.000Z';
    const lines = [
      `${t}\tk\treview\tA>B`,
      `${t}\tk\treview\tA>B\tgood\tB: x\textra`,
      `${t}\t\treview\tA>B\tgood`,
      `${t}\tk\trename`,
      `${t}\tk\trename\tk2\textra`,
      `${t}\tk\trename\t`,
      `${t}\t\trename\tk2`,
      `${t}\tk\trename-side\tA\tB`,
      `${t}\t\trename-side\tA`,
      `${t}\t\trename-side\tA\tB\tC`,
      `${t}\t\trename-side\t\tB`,
    ];
    const review = 'A review line has 5 or 6 fields.';
    const rename = 'A rename line is: time, old key, rename, new key.';
    const side = 'A rename-side line is: time, an empty key, rename-side, old side, new side.';
    expect(readLog(lines.join('\n'))).toEqual({
      events: [],
      problems: [review, review, 'A review line needs a key.', rename, rename, rename, rename, side, side, side, side].map(
        (message, i) => ({ kind: 'unreadable', line: i + 1, message }),
      ),
    });
  });

  it('leaves out lines it cannot read, and names each one', () => {
    const text = [
      '2026-12-01T09:30:00.000Z\tk\treview\tA>B\tgood',
      'time\tkey\tevent',
      '2026-12-01T09:31:00.000Z\tk\treview\tA>B\tgreat',
      '2026-12-01 09:32\tk\treview\tA>B\tgood',
      '2026-12-01T09:33:00.000Z\tk\tdelete\tA>B',
      '',
    ].join('\n');
    expect(parseLog(text)).toHaveLength(1);
    expect(logProblems(text).map((p) => p.line)).toEqual([2, 3, 4, 5]);
    expect(logProblems(text)[1]?.message).toBe('"great" is not a grade (again, hard, good or easy).');
  });

  it('an empty log is an empty file', () => {
    expect(writeLog([])).toBe('');
    expect(parseLog('')).toEqual([]);
  });

  it("names at most 100 lines it can't read, then counts the rest, and quotes at most 40 characters of a field (Task 9's review, standards I3)", () => {
    const text = `${'y'.repeat(1000)}\n2026-12-01T09:30:00.000Z\tk\treview\tA>B\t${'g'.repeat(41)}\n${'x\n'.repeat(150)}2026-12-01T09:31:00.000Z\tk\treview\tA>B\tgood\n`;
    const { events, problems } = readLog(text);
    expect(events).toHaveLength(1);
    expect(problems).toHaveLength(101);
    expect(problems[0]).toEqual({ kind: 'unreadable', line: 1, message: `"${'y'.repeat(40)}…" is not a UTC time like 2026-12-01T09:30:00.000Z.` });
    expect(problems[1]?.message).toBe(`"${'g'.repeat(40)}…" is not a grade (again, hard, good or easy).`);
    expect(problems[99]?.line).toBe(100);
    expect(problems[100]).toEqual({ kind: 'unreadable', line: 101, message: "And 52 more lines this app can't read, from this one on." });
  });
});
