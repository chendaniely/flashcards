// What the app says about progress, the same everywhere (start council goal 1): reviews are in the
// repo's log only once a log read from the repo holds them; until sign-in comes (Phase 7), the app
// keeps the rest on the device, and export is how they get to a repo. Also the one home of how the
// app names a log's or a file's lines it can't read (Task 9's re-review, N5; Task 13's close).
import type { Issue } from '../../format';
import { MAX_LOG_PROBLEMS, type DeckProgressState, type LogNote } from '../../progress';

export const reviews = (n: number): string => `${n} ${n === 1 ? 'review' : 'reviews'}`;

/** A deck's progress in a sentence: "In the repo's log.", or how many reviews are kept on this device. */
export function progressWords(progress: DeckProgressState): string {
  if (!progress.mine) return `${reviews(progress.kept)} kept on this device only; export to keep a copy.`;
  if (progress.kept === 0) return "In the repo's log.";
  return `${reviews(progress.kept)} kept on this device; export to save them to the repo.`;
}

/** Said beside every export (start council security 13). */
export const SPREADSHEET_NOTE = 'A cell whose first character other than white space is =, +, -, @ or " is written with a backslash before it, so a spreadsheet shows it as text; importing takes the backslash off.';

/**
 * "line 3", "lines 3, 7", or past the first MAX_LOG_PROBLEMS named, "lines 2, …, 101, and more from
 * line 102": readLog's last issue counts the rest from there, as Task 9a's LogFormatError says it
 * (Task 9's re-review, N5).
 */
export function lineList(problems: Issue[]): string {
  const named = problems.slice(0, MAX_LOG_PROBLEMS).map((problem) => problem.line);
  const rest = problems[MAX_LOG_PROBLEMS];
  return `${named.length === 1 ? 'line' : 'lines'} ${named.join(', ')}${rest ? `, and more from line ${rest.line}` : ''}`;
}

/** A log over 10 MB: its `too-large` note, said in its own words, never as "line 0" (Phase 2 Q&A R17; N5). */
const tooLarge = (problems: LogNote[]): LogNote | undefined => problems.find((problem) => problem.kind === 'too-large');

/** Review's sentence for a deck whose repo log the app can't read all of (start council reliability 3; Task 13). */
export function unreadableNote(name: string, problems: LogNote[]): string {
  const large = tooLarge(problems);
  if (large) return `${name}: ${large.message} Make it smaller there, then refresh the repo in the Library.`;
  return `${name}: Review leaves out ${lineList(problems)} of the repo's review log, which the app can't read. Fix ${problems.length === 1 ? 'it' : 'them'} there, then refresh the repo in the Library.`;
}

/** The Library's sentence for the same (reliability 3): Review uses the rest, and the deck's export waits for the fix. */
export function repoLogNote(problems: LogNote[]): string {
  const large = tooLarge(problems);
  if (large) return `${large.message} Review uses the copy read before; make the log smaller there before exporting.`;
  return `The repo's log has ${lineList(problems)} this app can't read: Review uses the rest. Fix them there before exporting.`;
}

/**
 * What an import says: what it imported, then how many lines it couldn't read (its `unreadable` notes),
 * named by lineList (past 100, "more than 100"), then each other note in its own words, by its kind: a
 * file or deck over its limit, never "line 0"; another deck's sections, left for Settings; not a
 * progress file; a #deck line naming no deck id.
 */
export function importNote(imported: string, problems: LogNote[]): string {
  const unread = problems.filter((problem) => problem.kind === 'unreadable');
  const parts = [imported];
  if (unread.length > 0) {
    const count = unread.length > MAX_LOG_PROBLEMS ? `More than ${MAX_LOG_PROBLEMS} lines` : `${unread.length} ${unread.length === 1 ? 'line' : 'lines'}`;
    parts.push(`${count} couldn't be read (${lineList(unread)}).`);
  }
  for (const note of problems.filter((problem) => problem.kind !== 'unreadable')) parts.push(note.message);
  return parts.join(' ');
}
