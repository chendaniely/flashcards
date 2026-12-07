import type { Grade } from '../study/types';
import type { LogEvent, LogNote } from './types';

const GRADES: readonly string[] = ['again', 'hard', 'good', 'easy'];
// UTC ISO 8601: the seconds optional, and up to three digits after them (more would be cut to the
// millisecond, and two moments read as one; standards I3). parseLog writes every time back as toISOString().
const ISO_UTC = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?Z$/;
const UNESCAPE: Record<string, string> = { '\\': '\\', t: '\t', n: '\n', r: '\r' };
// A cell a spreadsheet would read as a formula: its first character other than white space is one of these
// (start council security 13). A spreadsheet drops a leading "…" text qualifier before it looks, so " counts
// too (Task 6's review, standards I1).
export const FORMULA_START = /^\s*[=+\-@"]/;
/**
 * The most unreadable lines a log's reader names one by one (problemTally); one more issue counts the
 * rest, and LogFormatError's sentence stops naming them here. With quote's limit, a hostile log's
 * problems stay a few KB however large it is (Task 9's review, standards I3).
 */
export const MAX_LOG_PROBLEMS = 100;
/** The most characters of a field a problem quotes. */
const QUOTE_CHARS = 40;

/** A field as a problem quotes it: in "…", cut to QUOTE_CHARS characters, never mid-character. */
function quote(field: string): string {
  if (field.length <= QUOTE_CHARS) return `"${field}"`;
  return `"${field.slice(0, QUOTE_CHARS).replace(/[\uD800-\uDBFF]$/, '')}…"`;
}

/** "hsk1/chapter-3.txt" → "hsk1/chapter-3.reviews.tsv": the log sits beside its deck. */
export function logPath(deckPath: string): string {
  const slash = deckPath.lastIndexOf('/');
  const dot = deckPath.lastIndexOf('.');
  const stem = dot > slash + 1 ? deckPath.slice(0, dot) : deckPath;
  return `${stem}.reviews.tsv`;
}

/** A field as the log writes it: \, a tab and line breaks escaped; a leading =, +, -, @ or " (after any white space) behind a backslash. A progress file's deck id is written with it too. */
export function escapeField(value: string): string {
  const escaped = value
    .replace(/\\/g, '\\\\')
    .replace(/\t/g, '\\t')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r');
  // So a spreadsheet opening the file shows the cell as text, never runs it (security 13).
  return FORMULA_START.test(escaped) ? `\\${escaped}` : escaped;
}

/**
 * A field as read: the backslash the writer put before a formula sign dropped, at the field's start only
 * (spec M2); then \\, \t, \n and \r undone. Any other backslash is kept as written. A progress file's deck id is read with it too.
 */
export function unescapeField(value: string): string {
  // Unambiguous: an escape the writer makes starts \\, \t, \n or \r, and none of those match FORMULA_START.
  const field = value.startsWith('\\') && FORMULA_START.test(value.slice(1)) ? value.slice(1) : value;
  return field.replace(/\\([\\tnr])/g, (_match, c: string) => UNESCAPE[c] ?? c);
}

/** One event as its tab-separated line, without the line break. */
export function eventLine(e: LogEvent): string {
  let fields: string[];
  if (e.event === 'review') {
    fields = [e.time, e.key, 'review', e.direction, e.grade];
    if (e.typed !== undefined && e.typed !== '') fields.push(e.typed);
  } else if (e.event === 'rename') {
    fields = [e.time, e.key, 'rename', e.newKey];
  } else {
    fields = [e.time, '', 'rename-side', e.from, e.to];
  }
  return fields.map(escapeField).join('\t');
}

/**
 * A written time as toISOString() gives it, built part by part with Date.UTC; a problem's message when it
 * isn't one. Date.UTC rolls a part past its range over (Feb 30 to Mar 2, T24:00 to the next day, the
 * year 9999's last T24:00 to +010000, a year 0 to 99 to 1900 to 1999), so a time whose parts don't
 * come back as written is named, never moved to another moment (standards I3).
 */
function readTime(raw: string): { time: string } | string {
  const m = ISO_UTC.exec(raw);
  if (!m) return `${quote(raw)} is not a UTC time like 2026-12-01T09:30:00.000Z.`;
  const [, year = '', month = '', day = '', hour = '', minute = '', second = '00', fraction = ''] = m;
  const ms = Date.UTC(
    Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute), Number(second), Number(fraction.padEnd(3, '0')),
  );
  const time = new Date(ms).toISOString();
  if (!time.startsWith(`${year}-${month}-${day}T${hour}:${minute}:${second}.`)) {
    return `"${raw}" is not a date and time that exists.`;
  }
  return { time };
}

/** One line of a log: its event, or why this app can't read it. readLog reads each line with it, and so does the progress file's import. */
export function readLogLine(line: string): LogEvent | string {
  const f = line.split('\t').map(unescapeField);
  const [rawTime = '', key = '', event = ''] = f;
  const read = readTime(rawTime);
  if (typeof read === 'string') return read;
  const { time } = read;
  if (event === 'review') {
    const [, , , direction = '', grade = '', typed = ''] = f;
    if (f.length < 5 || f.length > 6) return 'A review line has 5 or 6 fields.';
    if (key === '') return 'A review line needs a key.';
    // Prompt>Shown,Shown: a prompt that isn't only white space, then ">" (spec M5; re-review N2).
    if (!direction.includes('>') || direction.slice(0, direction.indexOf('>')).trim() === '') return 'A review line needs a direction like Hanzi>English.';
    if (!GRADES.includes(grade)) return `${quote(grade)} is not a grade (again, hard, good or easy).`;
    return typed === ''
      ? { time, key, event: 'review', direction, grade: grade as Grade }
      : { time, key, event: 'review', direction, grade: grade as Grade, typed };
  }
  if (event === 'rename') {
    const [, , , newKey = ''] = f;
    if (f.length !== 4 || key === '' || newKey === '') return 'A rename line is: time, old key, rename, new key.';
    return { time, key, event: 'rename', newKey };
  }
  if (event === 'rename-side') {
    const [, , , from = '', to = ''] = f;
    if (f.length !== 5 || key !== '' || from === '' || to === '') {
      return 'A rename-side line is: time, an empty key, rename-side, old side, new side.';
    }
    return { time, key: '', event: 'rename-side', from, to };
  }
  return `${quote(event)} is not an event (review, rename or rename-side).`;
}

/**
 * Problems added in line order, as every reader of logs reports them: the first MAX_LOG_PROBLEMS
 * named, then one `unreadable` note, at the first line not named, counting the rest (Task 9's review,
 * standards I3). The progress file's import keeps one for the whole file (Task 9's re-review, N5).
 */
export function problemTally(): { add(problem: LogNote): void; issues(): LogNote[] } {
  const named: LogNote[] = [];
  let unnamed = 0;
  let firstUnnamed = 0;
  return {
    add(problem) {
      if (named.length < MAX_LOG_PROBLEMS) named.push(problem);
      else {
        if (unnamed === 0) firstUnnamed = problem.line;
        unnamed += 1;
      }
    },
    issues: () =>
      unnamed > 0 ? [...named, { kind: 'unreadable', line: firstUnnamed, message: `And ${unnamed} more lines this app can't read, from this one on.` }] : [...named],
  };
}

/**
 * A log's readable events, in file order, and the lines it leaves out, each an `unreadable` note with
 * its 1-based line number and why, as problemTally keeps them: one pass, line by line, so one bad line
 * never hides the rest (start council reliability 3).
 */
export function readLog(text: string): { events: LogEvent[]; problems: LogNote[] } {
  const events: LogEvent[] = [];
  const problems = problemTally();
  // As src/format reads a deck (table.ts, blocks.ts): a leading byte-order mark dropped, and CRLF or a CR
  // alone read as a line break, so a spreadsheet's or an old Mac's line ends never make one bad line of
  // the whole log (standards I2).
  text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n').forEach((line, i) => {
    if (line.trim() === '') return;
    const read = readLogLine(line);
    if (typeof read === 'string') problems.add({ kind: 'unreadable', line: i + 1, message: read });
    else events.push(read);
  });
  return { events, problems: problems.issues() };
}

/** The readable events of a log, in file order; unreadable lines are left out (see logProblems). */
export function parseLog(text: string): LogEvent[] {
  return readLog(text).events;
}

/** The lines parseLog leaves out, with their 1-based line numbers, as readLog names and counts them. The app never writes a log back without them. */
export function logProblems(text: string): LogNote[] {
  return readLog(text).problems;
}

/** The events as the file's text, one line each, in the order given, ending with a line break. */
export function writeLog(events: LogEvent[]): string {
  return events.map((e) => `${eventLine(e)}\n`).join('');
}

/** The union of two logs, exact duplicates dropped, sorted by time (ties by line text). */
export function mergeLogs(a: LogEvent[], b: LogEvent[]): LogEvent[] {
  const byLine = new Map<string, LogEvent>();
  for (const e of [...a, ...b]) {
    const line = eventLine(e);
    if (!byLine.has(line)) byLine.set(line, e);
  }
  return [...byLine.entries()]
    .sort(([lineA, ea], [lineB, eb]) => {
      if (ea.time !== eb.time) return ea.time < eb.time ? -1 : 1;
      if (lineA === lineB) return 0;
      return lineA < lineB ? -1 : 1;
    })
    .map(([, e]) => e);
}
