// A Review session without a token: the queue built at once from what the device holds; each grade
// kept on the device before the card moves on (so closing the tab loses nothing, and a grade that
// can't be kept says so); the repo logs refreshed in the background, rebuilding the queue only while
// nothing has been graded; and a count of the reviews kept on this device only (start council goal 1).
// Committing to GitHub, Save and auto save come with sign-in, in Phase 7.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Issue } from '../../format';
import { directionId, loadReviewLogs, MAX_LOG_PROBLEMS, progressOf, refreshLogs, replay, stateKey, type LogEvent, type ScheduleState } from '../../progress';
import { addUnsaved, askPersistentStorage, type LoadedDeck, type Settings } from '../../store';
import { afterGrade, buildReview, reviewEvent, type Grade, type StudyItem } from '../../study';
import type { ShownCard } from './SessionShell';

export interface ReviewState {
  loading: boolean;
  queue: StudyItem[];
  index: number;
  /** How many of the item's reveal sides are showing. */
  revealed: number;
  /** Reviews graded this session. */
  graded: number;
  /** Why the last grade couldn't be kept on the device; the card stays until it can. */
  problem: string | null;
  /** A key was pressed while the last grade was still being kept: said until it is kept or refused (Task 13's review, standards M1). */
  waiting: boolean;
  /** Why the device's progress couldn't be read; nothing is shown to grade. */
  failed: string | null;
}

/** Where the session's decks' progress is (start council goal 1): never "saved" when it isn't. */
export interface KeptState {
  /** Graded reviews kept on this device only, across the session's decks. */
  kept: number;
  /** Some belong to decks whose repo is ticked as the learner's: exporting saves them to the repo. */
  mine: boolean;
  /** Some belong to other decks: exporting keeps a copy. */
  others: boolean;
  /** Nothing is kept here, and a deck's history is in its repo's log. */
  inRepo: boolean;
  /** One sentence per deck whose repo log has lines the app can't read, which Review leaves out (reliability 3). */
  unreadable: string[];
}

const NOTHING_KEPT: KeptState = { kept: 0, mine: false, others: false, inRepo: false, unreadable: [] };

/**
 * "line 3", "lines 3, 7", or past the first MAX_LOG_PROBLEMS named, "lines 2, …, 101, and more from
 * line 102": readLog's last issue counts the rest from there, as Task 9a's LogFormatError says it
 * (Task 9's re-review, N5).
 */
function lines(problems: Issue[]): string {
  const named = problems.slice(0, MAX_LOG_PROBLEMS).map((problem) => problem.line);
  const rest = problems[MAX_LOG_PROBLEMS];
  return `${named.length === 1 ? 'line' : 'lines'} ${named.join(', ')}${rest ? `, and more from line ${rest.line}` : ''}`;
}

/**
 * A sentence for a deck whose repo log the app can't read all of (start council reliability 3). A log
 * over 10 MB is one problem on line 0, said in its own words, never as "line 0" (R17; N5).
 */
function unreadableNote(name: string, problems: Issue[]): string {
  const tooLarge = problems.find((problem) => problem.line === 0);
  if (tooLarge) return `${name}: ${tooLarge.message} Make it smaller there, then refresh the repo in the Library.`;
  return `${name}: Review leaves out ${lines(problems)} of the repo's review log, which the app can't read. Fix ${problems.length === 1 ? 'it' : 'them'} there, then refresh the repo in the Library.`;
}

async function countKept(decks: LoadedDeck[]): Promise<KeptState> {
  const state: KeptState = { ...NOTHING_KEPT, unreadable: [] };
  let history = false;
  for (const deck of decks) {
    const progress = await progressOf(deck);
    state.kept += progress.kept;
    if (progress.kept > 0 && progress.mine) state.mine = true;
    if (progress.kept > 0 && !progress.mine) state.others = true;
    if (progress.mine && progress.inRepo > 0) history = true;
    if (progress.problems.length > 0) state.unreadable.push(unreadableNote(deck.deck.settings.deck, progress.problems));
  }
  state.inRepo = history && state.kept === 0;
  return state;
}

/**
 * The words for a refusal: the browser's (a DOMException: storage full or evicted), or the store's
 * when a newer version took the database (SupersededError). An upgrade an older tab holds never
 * refuses: every store call waits until that tab closes.
 */
function reasonOf(error: unknown): string {
  return typeof error === 'object' && error !== null && 'message' in error ? String(error.message) : String(error);
}

/**
 * `takeLogs`, when given, hands over the device's logs read a moment ago (Study's, as Review opened),
 * at most once: the first queue is built from them, so they aren't read twice (Task 13's review,
 * standards M4). Without them, or without one of the session's decks, the session reads its own.
 */
export function useReview(decks: LoadedDeck[], settings: Settings, takeLogs?: () => Map<string, LogEvent[]> | null) {
  // The decks and settings the session started with: a change starts a new session (a new key).
  const [session] = useState(() => ({ decks, settings, takeLogs }));
  const [review, setReview] = useState<ReviewState>({ loading: true, queue: [], index: 0, revealed: 0, graded: 0, problem: null, waiting: false, failed: null });
  // The latest state, read by handlers that run before React re-renders (a key pressed while the
  // last grade is still being stored): every change goes through update().
  const current = useRef(review);
  const update = (next: ReviewState) => {
    current.current = next;
    setReview(next);
  };
  const [kept, setKept] = useState<KeptState>(NOTHING_KEPT);
  const schedules = useRef(new Map<string, Map<string, ScheduleState>>());
  const busy = useRef(false);
  const live = useRef(true);

  /** Counts again what the device keeps; a store that can't answer (a newer tab has it) leaves the count as it was. */
  const recount = useCallback(async () => {
    try {
      const next = await countKept(session.decks);
      if (live.current) setKept(next);
    } catch {
      // The banner says why the store can't answer; the count shown stays.
    }
  }, [session]);

  useEffect(() => {
    live.current = true;
    /**
     * The queue from the device's logs. A rebuild is shown only while nothing has been graded, and
     * only when the queue changed, so a side already showing isn't hidden again for nothing.
     */
    const build = async (rebuild: boolean) => {
      const taken = rebuild ? null : (session.takeLogs?.() ?? null);
      const logs = taken !== null && session.decks.every((deck) => taken.has(deck.id)) ? taken : await loadReviewLogs(session.decks);
      const now = new Date();
      const states = new Map(session.decks.map((deck) => [deck.id, replay(logs.get(deck.id) ?? [], now, session.settings.retention)]));
      const queue = buildReview(session.decks, logs, now, session.settings);
      if (!live.current || (rebuild && (current.current.graded > 0 || busy.current))) return;
      schedules.current = states;
      if (rebuild && JSON.stringify(queue) === JSON.stringify(current.current.queue)) return;
      update({ ...current.current, loading: false, queue, index: 0, revealed: 0, failed: null });
    };
    void askPersistentStorage();
    void (async () => {
      try {
        // The first card comes from the device at once: studying needs no network (start council goal 6).
        await build(false);
      } catch (error) {
        if (live.current) update({ ...current.current, loading: false, failed: `Review can't read this device's progress: ${reasonOf(error)}` });
        return;
      }
      await recount();
      try {
        // Then each log ticked as the learner's is read again in the background, and the queue rebuilt
        // with it only while nothing has been graded (goal 2: logs cached on every Review start).
        await refreshLogs(session.decks);
        await build(true);
        await recount();
      } catch {
        // Offline or refused: the session goes on with what the device held.
      }
    })();
    return () => {
      live.current = false;
    };
  }, [session, recount]);

  const grade = async (g: Grade, typed?: Record<string, string>, shown?: ShownCard) => {
    const r = current.current;
    const item = r.queue[r.index];
    if (!item) return;
    // A grade for a card no longer showing is dropped: a key the card read after its grade was kept,
    // before the next card was drawn, never grades that card unseen, nor with this one's typed answers
    // (Task 13's review, standards I1). The index moves on each grade; the item, when a rebuild deals anew.
    if (shown !== undefined && (shown.index !== r.index || shown.item !== item)) return;
    // A key pressed while this card's grade is still being stored is let go, and said, not silent: the
    // card stays until its grade is kept (standards M1).
    if (busy.current) {
      if (!r.waiting) update({ ...r, waiting: true });
      return;
    }
    busy.current = true;
    try {
      const event = reviewEvent(item, g, new Date(), typed);
      const deckStates = schedules.current.get(item.deckId) ?? new Map<string, ScheduleState>();
      const id = stateKey(item.key, directionId(item));
      const { state, queue } = afterGrade(r.queue, r.index, deckStates.get(id), event, session.settings.retention);
      try {
        // Kept at the time the review counted: the clock's, or 1 ms after the direction's last review
        // when the clock was set back, so a reload replays it where this session graded it (Task 7).
        await addUnsaved(item.deckId, { ...event, time: state.lastReview });
      } catch (error) {
        update({ ...current.current, problem: `This review couldn't be kept on the device, so the card stays: ${reasonOf(error)}`, waiting: false });
        return;
      }
      deckStates.set(id, state);
      schedules.current.set(item.deckId, deckStates);
      update({ ...current.current, queue, index: r.index + 1, revealed: 0, graded: r.graded + 1, problem: null, waiting: false });
    } finally {
      // Whatever went wrong after the grade was kept, the next key is heard (start council reliability 8).
      busy.current = false;
    }
    await recount();
  };

  const reveal = (all: boolean) => {
    const r = current.current;
    const item = r.queue[r.index];
    if (!item) return;
    update({ ...r, revealed: all ? item.reveal.length : Math.min(r.revealed + 1, item.reveal.length) });
  };

  return {
    review,
    kept,
    item: review.queue[review.index] as StudyItem | undefined,
    grade: (g: Grade, typed?: Record<string, string>, shown?: ShownCard) => void grade(g, typed, shown),
    reveal,
  };
}
