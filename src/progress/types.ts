import type { Grade } from '../study/types';

/** One line of a deck's review log, `<deck>.reviews.tsv` (spec, Studying and progress). */
export type LogEvent =
  | { time: string; key: string; event: 'review'; direction: string; grade: Grade; typed?: string }
  | { time: string; key: string; event: 'rename'; newKey: string }
  | { time: string; key: ''; event: 'rename-side'; from: string; to: string };

export type ReviewEvent = Extract<LogEvent, { event: 'review' }>;
