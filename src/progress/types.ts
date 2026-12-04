import type { Grade } from '../study/types';

/** One line of a deck's review log, `<deck>.reviews.tsv` (spec, Studying and progress). */
export type LogEvent =
  | { time: string; key: string; event: 'review'; direction: string; grade: Grade; typed?: string }
  | { time: string; key: string; event: 'rename'; newKey: string }
  | { time: string; key: ''; event: 'rename-side'; from: string; to: string };

export type ReviewEvent = Extract<LogEvent, { event: 'review' }>;

/**
 * What a note about a log or an import is, so no reader tells notes apart by a line 0 or by their words
 * (the Phase 2 end council's simplicity 3):
 * - `unreadable`: a line this app can't read, at its line, or the count of the rest past the first 100;
 * - `too-large`: a file over the most the app reads (a log's 10 MB, a progress file's 50 MB), not read;
 * - `deck-too-large`: a deck whose reviews from an import would make its log over 10 MB, none kept;
 * - `not-a-deck-id`: a `#deck` line naming no deck id the app makes, its section skipped;
 * - `too-many-decks`: a progress file's decks past the most one import adds, their sections skipped;
 * - `other-decks`, `nothing-for-deck`: a deck's Import given a progress file, which takes its own sections only;
 * - `not-a-progress-file`: Settings' Import given a file with no `#deck` line.
 */
export type NoteKind = 'unreadable' | 'too-large' | 'deck-too-large' | 'not-a-deck-id' | 'too-many-decks' | 'other-decks' | 'nothing-for-deck' | 'not-a-progress-file';

/** A note about a log or an import: an Issue (its line, 0 when it isn't at one, and its sentence) with its kind. */
export interface LogNote {
  kind: NoteKind;
  line: number;
  message: string;
}
