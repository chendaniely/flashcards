// Progress in and out of the device as files (S25): one deck's log, `<deck>.reviews.tsv`, to commit
// beside the deck by hand or keep; and the progress file, every deck's log in one, for a backup or
// another device (start council reliability 4). Logs are written as Task 6's writer writes them, so a
// field whose first character other than white space is =, +, -, @ or " carries a backslash and opens
// as text in a spreadsheet (security 13).
import { deckPathOf, deckRepoOf } from '../github';
import type { Issue } from '../format';
import { addUnsaved, progressDeckIds } from '../store';
import { eventLine, logPath, MAX_LOG_PROBLEMS, problemTally, readLog, readLogLine, writeLog } from './log';
import { loadReviewLog, progressOf, type DeckPlace } from './mine';
import type { LogEvent } from './types';

/**
 * A committed log holds lines this app can't read, or is too large to read: any file the app writes in
 * its place would leave out what it holds, so it writes none until that's fixed (docs/deck-format.md,
 * Review logs; reliability 3). A log over 10 MB is named on line 0 (Phase 2 Q&A R17) and gets its own
 * sentence; past the first 100 lines named, the sentence says where the rest start (Task 9's
 * re-review, N5).
 */
export class LogFormatError extends Error {
  readonly problems: Issue[];
  constructor(path: string, problems: Issue[]) {
    const named = problems.slice(0, MAX_LOG_PROBLEMS).map((problem) => problem.line);
    const rest = problems[MAX_LOG_PROBLEMS];
    super(
      problems.some((problem) => problem.line === 0)
        ? `${path} is over 10 MB, the most this app reads, so it writes no file in its place. Make it smaller in the repo and refresh first.`
        : `${path} has lines this app can't read (${named.length === 1 ? 'line' : 'lines'} ${named.join(', ')}${rest ? `, and more from line ${rest.line}` : ''}). Fix them in the repo and refresh first, so the file you commit keeps them.`,
    );
    this.name = 'LogFormatError';
    this.problems = problems;
  }
}

/**
 * The learner's events for a deck id, on the device or not (loadReviewLog: the cached committed log
 * only while its repo is ticked "mine"), as its `.reviews.tsv` file's text. Refused with LogFormatError
 * when that committed log has lines this app can't read or is too large, since committing this file
 * would drop them. The problems are progressOf's, so a copy cached for a repo not ticked refuses
 * nothing (Task 9's re-review, N5).
 */
export async function exportLog(deckId: string): Promise<string> {
  const path = deckPathOf(deckId);
  const { problems } = await progressOf({ id: deckId, repo: deckRepoOf(deckId), path });
  if (problems.length > 0) throw new LogFormatError(logPath(path), problems);
  return writeLog(await loadReviewLog(deckId));
}

/**
 * Merges a `.reviews.tsv` into a deck's progress: each event this device doesn't have yet is kept
 * with its reviews. Unreadable lines are skipped and returned.
 */
export async function importProgress(deck: DeckPlace, text: string): Promise<{ added: number; problems: Issue[] }> {
  const { events, problems } = readLog(text);
  return { added: await addNew(deck.id, events), problems };
}

/** Keeps the events a deck doesn't have yet; returns how many. */
async function addNew(deckId: string, events: LogEvent[]): Promise<number> {
  const known = new Set((await loadReviewLog(deckId)).map(eventLine));
  let added = 0;
  for (const e of events) {
    const line = eventLine(e);
    if (known.has(line)) continue;
    known.add(line);
    await addUnsaved(deckId, e);
    added += 1;
  }
  return added;
}

const DECK_LINE = '#deck\t';
// A deck id in its #deck line, escaped as a log field is: a backslash, tab or line break inside it.
const escapeId = (id: string) => id.replace(/\\/g, '\\\\').replace(/\t/g, '\\t').replace(/\n/g, '\\n').replace(/\r/g, '\\r');
const unescapeId = (text: string) => text.replace(/\\([\\tnr])/g, (_match, c: string) => ({ t: '\t', n: '\n', r: '\r' })[c] ?? c);

/**
 * The progress file: every deck the device holds progress for, by id, each deck's log after a
 * `#deck<TAB><deck id>` line (docs/deck-format.md). A backup, not a file to commit: a deck whose
 * committed log has lines this app can't read gives its readable lines, and the rest stay in the repo.
 */
export async function exportAllProgress(): Promise<string> {
  let text = '';
  for (const deckId of await progressDeckIds()) {
    const events = await loadReviewLog(deckId);
    if (events.length > 0) text += `${DECK_LINE}${escapeId(deckId)}\n${writeLog(events)}`;
  }
  return text;
}

/**
 * Merges a progress file into the device: each deck's events join that deck's, by id, whether or not
 * the deck is here yet (the Library lists progress for a deck it doesn't have). One pass in file order,
 * with one problemTally for the whole file: a line before the first #deck line, and a log line this app
 * can't read, are named by their line in the file, the first 100 of them, and the rest counted (Task 9's
 * re-review, N5).
 */
export async function importAllProgress(text: string): Promise<{ added: number; decks: number; problems: Issue[] }> {
  // As readLog reads a log: a leading byte-order mark dropped, and CRLF or a CR alone read as a line
  // break, so a file an editor or spreadsheet saved again still reads (Task 9a's review, standards I3).
  const lines = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  if (!lines.some((line) => line.startsWith(DECK_LINE))) {
    return { added: 0, decks: 0, problems: [{ line: 1, message: "This isn't a progress file: it names no deck. A deck's own log is imported from that deck in the Library." }] };
  }
  const sections: { deckId: string; events: LogEvent[] }[] = [];
  const problems = problemTally();
  lines.forEach((line, index) => {
    const section = sections[sections.length - 1];
    if (line.startsWith(DECK_LINE)) {
      sections.push({ deckId: unescapeId(line.slice(DECK_LINE.length)), events: [] });
    } else if (line.trim() === '') {
      // A blank line belongs to no event.
    } else if (section === undefined) {
      problems.add({ line: index + 1, message: 'A progress file starts with a #deck line naming the deck its lines belong to.' });
    } else {
      const read = readLogLine(line);
      if (typeof read === 'string') problems.add({ line: index + 1, message: read });
      else section.events.push(read);
    }
  });
  let added = 0;
  for (const section of sections) added += await addNew(section.deckId, section.events);
  return { added, decks: new Set(sections.map((section) => section.deckId)).size, problems: problems.issues() };
}
