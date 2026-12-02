import type { Issue } from '../format';
import type { Grade } from '../study/types';
import type { LogEvent } from './types';

const GRADES: readonly string[] = ['again', 'hard', 'good', 'easy'];
// UTC ISO 8601, seconds and fractions optional; parseLog writes every time back as toISOString().
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?Z$/;
const UNESCAPE: Record<string, string> = { '\\': '\\', t: '\t', n: '\n', r: '\r' };
// A cell a spreadsheet would read as a formula: its first character other than a space is one of these
// (start council security 13). A spreadsheet drops a leading "…" text qualifier before it looks, so " counts
// too (Task 6's review, standards I1).
const FORMULA_START = /^\s*[=+\-@"]/;

/** "hsk1/chapter-3.txt" → "hsk1/chapter-3.reviews.tsv": the log sits beside its deck. */
export function logPath(deckPath: string): string {
  const slash = deckPath.lastIndexOf('/');
  const dot = deckPath.lastIndexOf('.');
  const stem = dot > slash + 1 ? deckPath.slice(0, dot) : deckPath;
  return `${stem}.reviews.tsv`;
}

/** A field as the log writes it: \, a tab and line breaks escaped; a leading =, +, -, @ or " (after any spaces) behind a backslash. */
function escapeField(value: string): string {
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
 * (spec M2); then \\, \t, \n and \r undone. Any other backslash is kept as written.
 */
function unescapeField(value: string): string {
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

function readLine(line: string): LogEvent | string {
  const f = line.split('\t').map(unescapeField);
  const [rawTime = '', key = '', event = ''] = f;
  if (!ISO_UTC.test(rawTime) || Number.isNaN(Date.parse(rawTime))) {
    return `"${rawTime}" is not a UTC time like 2026-12-01T09:30:00.000Z.`;
  }
  const time = new Date(rawTime).toISOString();
  if (event === 'review') {
    const [, , , direction = '', grade = '', typed = ''] = f;
    if (f.length < 5 || f.length > 6) return 'A review line has 5 or 6 fields.';
    if (key === '') return 'A review line needs a key.';
    if (direction === '' || direction.startsWith('>')) return 'A review line needs a direction like Hanzi>English.';
    if (!GRADES.includes(grade)) return `"${grade}" is not a grade (again, hard, good or easy).`;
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
  return `"${event}" is not an event (review, rename or rename-side).`;
}

/**
 * A log's readable events, in file order, and every line it leaves out, with its 1-based line number
 * and why: one pass, line by line, so one bad line never hides the rest (start council reliability 3).
 */
export function readLog(text: string): { events: LogEvent[]; problems: Issue[] } {
  const events: LogEvent[] = [];
  const problems: Issue[] = [];
  // As src/format reads a deck (table.ts, blocks.ts): a leading byte-order mark dropped, and CRLF or a CR
  // alone read as a line break, so a spreadsheet's or an old Mac's line ends never make one bad line of
  // the whole log (standards I2).
  text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n').forEach((line, i) => {
    if (line.trim() === '') return;
    const read = readLine(line);
    if (typeof read === 'string') problems.push({ line: i + 1, message: read });
    else events.push(read);
  });
  return { events, problems };
}

/** The readable events of a log, in file order; unreadable lines are left out (see logProblems). */
export function parseLog(text: string): LogEvent[] {
  return readLog(text).events;
}

/** Every line parseLog leaves out, with its 1-based line number. The app never writes a log back without them. */
export function logProblems(text: string): Issue[] {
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
