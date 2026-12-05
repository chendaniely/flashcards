// Progress in and out of the device as files (S25): one deck's log, `<deck>.reviews.tsv`, to commit
// beside the deck by hand or keep; and the progress file, every deck's log in one, for a backup or
// another device (start council reliability 4). Logs are written as Task 6's writer writes them, so a
// field whose first character other than white space is =, +, -, @ or " carries a backslash and opens
// as text in a spreadsheet (security 13); so does a deck id in a progress file's #deck line.
import { deckKey, deckPathOf, deckRepoOf, isDeckId, MAX_FILE_BYTES } from '../github';
import { addUnsavedEvents, listDeckIds, progressDeckIds } from '../store';
import { escapeField, eventLine, logPath, MAX_LOG_PROBLEMS, mergeLogs, problemTally, readLog, readLogLine, unescapeField, writeLog } from './log';
import { loadReviewLog, progressOf, type DeckPlace } from './mine';
import type { LogEvent, LogNote } from './types';

/**
 * A committed log holds lines this app can't read, or is too large to read: any file the app writes in
 * its place would leave out what it holds, so it writes none until that's fixed (docs/deck-format.md,
 * Review logs; reliability 3). A log over 10 MB has a `too-large` note (Phase 2 Q&A R17) and gets its
 * own sentence; past the first 100 lines named, the sentence says where the rest start (Task 9's
 * re-review, N5).
 */
export class LogFormatError extends Error {
  readonly problems: LogNote[];
  constructor(path: string, problems: LogNote[]) {
    const named = problems.slice(0, MAX_LOG_PROBLEMS).map((problem) => problem.line);
    const rest = problems[MAX_LOG_PROBLEMS];
    super(
      problems.some((problem) => problem.kind === 'too-large')
        ? `${path} is over 10 MB, the most this app reads, so it writes no file in its place. Make it smaller in the repo and refresh first.`
        : `${path} has lines this app can't read (${named.length === 1 ? 'line' : 'lines'} ${named.join(', ')}${rest ? `, and more from line ${rest.line}` : ''}). Fix them in the repo and refresh first, so the file you commit keeps them.`,
    );
    this.name = 'LogFormatError';
    this.problems = problems;
  }
}

/** When a log was read, as the learner's device shows a date and time: "Nov 30, 2026, 12:00 PM" (Phase 2 Q&A R20). */
export function readTime(iso: string): string {
  return new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

/** A deck's export: its `.reviews.tsv` text, and for a repo ticked "mine", how current the repo's log in it is (Phase 2 Q&A R20). */
export interface LogExport {
  /** The `.reviews.tsv` file's text. */
  text: string;
  /** When the repo's committed log in it was read from GitHub, an ISO time; null when it never was, or the repo isn't ticked. */
  readAt: string | null;
  /**
   * For a repo ticked "mine" whose committed log was never read, has a newer version on GitHub the app
   * saw and couldn't read, or couldn't be checked since: why this file isn't yet the one to commit in
   * the log's place. Null otherwise, when it is (a repo ticked) or none is committed (any other deck).
   */
  warning: string | null;
}

/**
 * The learner's events for a deck id, on the device or not (loadReviewLog: the cached committed log
 * only while its repo is ticked "mine"), as its `.reviews.tsv` file's text. Refused with LogFormatError
 * when that committed log has lines this app can't read or is too large, since committing this file
 * would drop them. The problems are progressOf's, so a copy cached for a repo not ticked refuses
 * nothing (Task 9's re-review, N5). For a repo ticked, it says when the committed log was read, and
 * warns while that copy isn't current (progressOf's current and stale), since the file would leave out
 * what the repo's log holds: never read, changed since, or not checked since its last check (R20).
 * `check.unchecked`: the caller's refresh named the deck as not checked (refreshLogs' `unchecked`), so
 * it warns so even when the store couldn't keep that mark and the record still calls the copy current
 * (the wave 4a standards review's I1: a full store must not make the Export fail open).
 */
export async function exportLog(deckId: string, check: { unchecked?: boolean } = {}): Promise<LogExport> {
  const path = deckPathOf(deckId);
  const progress = await progressOf({ id: deckId, repo: deckRepoOf(deckId), path });
  const { mine, problems, readAt, checkedAt } = progress;
  const stale = check.unchecked === true && progress.stale === false ? 'unreached' : progress.stale;
  const current = progress.current && check.unchecked !== true;
  if (problems.length > 0) throw new LogFormatError(logPath(path), problems);
  const text = writeLog(mergeLogs(await loadReviewLog(deckId), [])); // in time order, each line once, as a merge writes a log (standards M2)
  if (!mine || current) return { text, readAt, warning: null };
  const log = logPath(path);
  if (readAt !== null && stale === 'unreached') {
    return {
      text,
      readAt,
      warning: `Couldn't reach GitHub to check ${log} (last checked ${readTime(checkedAt ?? readAt)}), so this file may leave out reviews committed there since. Replace the repo's log with it only if none were; else refresh the repo, then export again.`,
    };
  }
  const why = readAt === null ? "hasn't been read from the repo yet" : `has changed in the repo since this device read it (${readTime(readAt)})`;
  return {
    text,
    readAt,
    warning: `${log} ${why}, so this file may leave out reviews it holds. Refresh the repo, then export again before you commit this file in its place.`,
  };
}

/** The most a progress file holds that the app reads: five decks' logs at the most a log holds (Phase 2 Q&A R19). */
export const MAX_PROGRESS_FILE_BYTES = 50_000_000;
// An import's notes in their own words, each with its kind (NoteKind): the import messages show every
// note but an `unreadable` one as given, never as "line 0" (Task 9a's and Task 13's closes, for Task 14;
// Task 14's review, spec I3; the Phase 2 end council's simplicity 3).
const deckTooLarge = (line: number): LogNote => ({
  kind: 'deck-too-large',
  line,
  message: "This deck's reviews here would make its log over 10 MB, the most this app reads, so none of them is imported.",
});
const nothingForDeck = (line: number): LogNote => ({
  kind: 'nothing-for-deck',
  line,
  message: 'This progress file has nothing for this deck. Import it in Settings, with Import progress, for the decks it holds.',
});
const otherDecks = (line: number): LogNote => ({
  kind: 'other-decks',
  line,
  message: "This progress file holds other decks' progress too: only this deck's was imported here. Import the whole file in Settings, with Import progress, for the rest.",
});
const notAProgressFile: LogNote = {
  kind: 'not-a-progress-file',
  line: 1,
  // Every deck's line has Import, history or not (the Phase 2 end council's goal fit 3).
  message: "This isn't a progress file: it names no deck. A deck's own log is imported with Import progress on that deck's line in the Library, which every deck has.",
};

/** A text's size as UTF-8, in bytes, counted without encoding it: one byte a unit below U+0080, two below U+0800 or a surrogate pair's half, three otherwise. */
function utf8Bytes(text: string): number {
  let bytes = text.length;
  for (let i = 0; i < text.length; i += 1) {
    const unit = text.charCodeAt(i);
    if (unit >= 0x800 && (unit < 0xd800 || unit > 0xdfff)) bytes += 2;
    else if (unit >= 0x80) bytes += 1;
  }
  return bytes;
}

/** True when a text is over max bytes as UTF-8, counted only when its length leaves it in doubt. */
function isOver(text: string, max: number): boolean {
  return text.length > max || (text.length * 3 > max && utf8Bytes(text) > max);
}

/**
 * Merges a `.reviews.tsv` into a deck's progress: each event this device doesn't have yet is kept
 * with its reviews. Unreadable lines are skipped and returned. A log over 10 MB isn't read, and none
 * of a log's events is kept when they would make the deck's log so (Phase 2 Q&A R17, R19). Given a
 * progress file, it takes only this deck's sections, its repo in any case (deckKey), and names the
 * other decks' as left for Settings' Import progress, so no deck takes another's reviews (Task 9a's
 * review, standards I2).
 */
export async function importProgress(deck: DeckPlace, text: string): Promise<{ added: number; problems: LogNote[] }> {
  if (isOver(text, MAX_FILE_BYTES)) return { added: 0, problems: [{ kind: 'too-large', line: 0, message: "This log is over 10 MB, the most this app reads, so it isn't read." }] };
  const lines = progressLines(text);
  if (lines !== null) return importDeckSections(deck, lines);
  const { events, problems } = readLog(text);
  const added = await addNew(deck.id, events);
  return added === 'too large' ? { added: 0, problems: [deckTooLarge(0), ...problems] } : { added, problems };
}

/**
 * Keeps the events a deck doesn't have yet (by eventLine, against loadReviewLog), in one write, and
 * returns how many: one read and one write a deck, however many events (Phase 2 Q&A R19). None is kept
 * when they would make the deck's log, each distinct line once, over 10 MB (R17's limit).
 */
async function addNew(deckId: string, events: LogEvent[]): Promise<number | 'too large'> {
  if (events.length === 0) return 0;
  const known = new Set((await loadReviewLog(deckId)).map(eventLine));
  const fresh: LogEvent[] = [];
  for (const e of events) {
    const line = eventLine(e);
    if (known.has(line)) continue;
    known.add(line);
    fresh.push(e);
  }
  if (fresh.length === 0) return 0;
  let bytes = 0;
  for (const line of known) bytes += utf8Bytes(line) + 1;
  if (bytes > MAX_FILE_BYTES) return 'too large';
  await addUnsavedEvents(deckId, fresh);
  return fresh.length;
}

const DECK_LINE = '#deck\t';
/** A #deck line naming no deck id the app makes: its whole section is skipped, so the note says so at its line, as given (Task 14's review, spec I3). */
const notADeckId = (line: number): LogNote => ({
  kind: 'not-a-deck-id',
  line,
  message: `The #deck line at line ${line} names no deck id this app makes (owner/repo@branch:path, or local: and a file name), so that deck's section was skipped: none of its lines were imported.`,
});

/**
 * The progress file: every deck the device holds progress for, by id, each deck's log after a
 * `#deck<TAB><deck id>` line, the id written as a log's field is, its formula guard included
 * (docs/deck-format.md; Task 9a's review, standards I5). A backup, not a file to commit: a deck whose
 * committed log has lines this app can't read gives its readable lines, and the rest stay in the repo.
 */
export async function exportAllProgress(): Promise<string> {
  let text = '';
  for (const deckId of await progressDeckIds()) {
    const events = await loadReviewLog(deckId);
    if (events.length > 0) text += `${DECK_LINE}${escapeField(deckId)}\n${writeLog(mergeLogs(events, []))}`;
  }
  return text;
}

/**
 * The id each deck has on this device, by deckKey: a stored deck's own, else the one its progress is
 * kept under for a deck no longer here (Task 9a's review, standards I4).
 */
async function idsOnDevice(): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  for (const id of [...(await listDeckIds()), ...(await progressDeckIds())]) {
    const key = deckKey(id);
    if (!ids.has(key)) ids.set(key, id);
  }
  return ids;
}

/**
 * A progress file's lines, a leading byte-order mark dropped and CRLF or a CR alone read as a line
 * break, as readLog reads a log, so a file an editor or spreadsheet saved again still reads (Task 9a's
 * review, standards I3); null when no line is a #deck line, so the text isn't a progress file.
 */
function progressLines(text: string): string[] | null {
  const lines = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  return lines.some((line) => line.startsWith(DECK_LINE)) ? lines : null;
}

/** Each deck's events from every section naming it, in file order, and the line of its first #deck line. */
type Gathered = Map<string, { line: number; events: LogEvent[] }>;

/** The decks a progress file named past the most one import adds: how many, and the line of the first one's #deck line. */
interface Refused {
  decks: number;
  line: number;
}

/**
 * A progress file's lines read in one pass, in file order, each deck's sections gathered under the id
 * `ids` gives it by deckKey (the file's first spelling, when `ids` has none). One problemTally for the
 * whole file: a line before the first #deck line, a #deck line naming no deck id the app makes
 * (isDeckId: its lines are left out), and a log line this app can't read, are named by their line in
 * the file, the first 100 of them, and the rest counted (Task 9's re-review, N5; Task 9a's review,
 * standards I5). Past `maxNew` decks `ids` didn't hold, the sections of any other such deck are
 * skipped, and counted in `refused`, so what an import keeps is bounded however many decks a file
 * names (the Phase 2 end council's security F1).
 */
function readProgressFile(lines: string[], ids: Map<string, string>, maxNew = Infinity): { decks: Gathered; problems: LogNote[]; refused: Refused | null } {
  const decks: Gathered = new Map();
  const problems = problemTally();
  let added = 0; // decks `ids` didn't hold, taken
  const skipped = new Set<string>(); // decks `ids` didn't hold, past maxNew, by deckKey
  let firstSkipped = 0;
  // Where the next log line's event goes: 'skipped' after a #deck line naming no deck id, or a deck past maxNew.
  let events: LogEvent[] | 'skipped' | undefined;
  lines.forEach((line, index) => {
    if (line.startsWith(DECK_LINE)) {
      const deckId = unescapeField(line.slice(DECK_LINE.length));
      if (isDeckId(deckId)) {
        const key = deckKey(deckId);
        if (!ids.has(key) && added >= maxNew) {
          if (skipped.size === 0) firstSkipped = index + 1;
          skipped.add(key);
          events = 'skipped';
          return;
        }
        if (!ids.has(key)) {
          ids.set(key, deckId);
          added += 1;
        }
        const id = ids.get(key) ?? deckId;
        const gathered = decks.get(id) ?? { line: index + 1, events: [] };
        decks.set(id, gathered);
        events = gathered.events;
      } else {
        events = 'skipped';
        problems.add(notADeckId(index + 1));
      }
    } else if (line.trim() === '' || events === 'skipped') {
      // A blank line belongs to no event, and the lines of a #deck line naming no deck are named with it.
    } else if (events === undefined) {
      problems.add({ kind: 'unreadable', line: index + 1, message: 'A progress file starts with a #deck line naming the deck its lines belong to.' });
    } else {
      const read = readLogLine(line);
      if (typeof read === 'string') problems.add({ kind: 'unreadable', line: index + 1, message: read });
      else events.push(read);
    }
  });
  return { decks, problems: problems.issues(), refused: skipped.size === 0 ? null : { decks: skipped.size, line: firstSkipped } };
}

/**
 * A deck's Import given a progress file: its own sections only, found by deckKey; the other decks'
 * are named, at the first #deck line naming one, as left for Settings' Import progress (Task 9a's
 * review, standards I2).
 */
async function importDeckSections(deck: DeckPlace, lines: string[]): Promise<{ added: number; problems: LogNote[] }> {
  const { decks, problems } = readProgressFile(lines, new Map([[deckKey(deck.id), deck.id]]));
  const own = decks.get(deck.id);
  const other = [...decks].find(([id]) => id !== deck.id);
  const added = own === undefined ? 0 : await addNew(deck.id, own.events);
  const notes: LogNote[] = [];
  if (other !== undefined) notes.push(own === undefined ? nothingForDeck(other[1].line) : otherDecks(other[1].line));
  if (added === 'too large') notes.push(deckTooLarge(own?.line ?? 0));
  return { added: added === 'too large' ? 0 : added, problems: [...problems, ...notes] };
}

/** The most decks one import of a progress file adds that this device doesn't have progress or a deck for (the Phase 2 end council's security F1). */
export const MAX_NEW_DECKS = 1_000;

/** The note for the decks a progress file named past MAX_NEW_DECKS, at the first one's #deck line. */
const tooManyDecks = ({ decks, line }: Refused): LogNote => ({
  kind: 'too-many-decks',
  line,
  message: `This progress file names ${(MAX_NEW_DECKS + decks).toLocaleString('en')} decks this device doesn't have, and one import adds at most ${MAX_NEW_DECKS.toLocaleString('en')}: the other ${decks.toLocaleString('en')}, from line ${line} on, were skipped, none of their lines imported. Import the file again to add up to ${MAX_NEW_DECKS.toLocaleString('en')} more.`,
});

/**
 * Merges a progress file into the device: each deck's events join that deck's, whether or not the
 * deck is here yet (the Library lists progress for a deck it doesn't have), the deck found by deckKey,
 * so a repo written in another case lands in the deck this device has, under its id (readProgressFile).
 * Each deck's events are gathered from every section naming it, then merged once (addNew); after the
 * file's problems, the decks past MAX_NEW_DECKS this device doesn't have are named at the first one's
 * #deck line, none of their lines kept (the Phase 2 end council's security F1), and each deck whose log
 * the events would take over 10 MB is named at its first #deck line, none of its events kept. A file
 * over 50 MB isn't read (Phase 2 Q&A R19).
 */
export async function importAllProgress(text: string): Promise<{ added: number; decks: number; problems: LogNote[] }> {
  if (isOver(text, MAX_PROGRESS_FILE_BYTES)) {
    return { added: 0, decks: 0, problems: [{ kind: 'too-large', line: 0, message: "This progress file is over 50 MB, the most this app reads, so it isn't read." }] };
  }
  const lines = progressLines(text);
  if (lines === null) {
    return { added: 0, decks: 0, problems: [notAProgressFile] };
  }
  const { decks, problems, refused } = readProgressFile(lines, await idsOnDevice(), MAX_NEW_DECKS);
  let added = 0;
  const tooLarge: LogNote[] = [];
  for (const [deckId, gathered] of decks) {
    const kept = await addNew(deckId, gathered.events);
    if (kept === 'too large') tooLarge.push(deckTooLarge(gathered.line));
    else added += kept;
  }
  return { added, decks: decks.size, problems: [...problems, ...(refused === null ? [] : [tooManyDecks(refused)]), ...tooLarge] };
}
