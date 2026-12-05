// A Review session without a token: the queue built at once from what the device holds; each grade
// kept on the device before the card moves on (so closing the tab loses nothing, and a grade that
// can't be kept says so); the repo logs refreshed in the background, rebuilding the queue only while
// nothing has been graded; and a count of the reviews kept on this device only (start council goal 1).
// Committing to GitHub, Save and auto save come with sign-in, in Phase 7.
import { useCallback, useEffect, useRef, useState } from 'react';
import { directionId, loadReviewLogs, logRewrites, progressOf, refreshLogs, replay, stateKey, type DeckProgressState, type LogEvent, type ScheduleState } from '../../progress';
import { addUnsaved, askPersistentStorage, type LoadedDeck, type Settings } from '../../store';
import { afterGrade, buildReview, reviewEvent, type Grade, type StudyItem } from '../../study';
import { unreadableNote } from '../progress/words';
import { reasonOf } from '../reason';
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

/** The session's count from each deck's progress, in the session's deck order; a deck not read yet counts nothing. */
function countKept(decks: LoadedDeck[], progressById: Map<string, DeckProgressState>): KeptState {
  const state: KeptState = { ...NOTHING_KEPT, unreadable: [] };
  let history = false;
  for (const deck of decks) {
    const progress = progressById.get(deck.id);
    if (progress === undefined) continue;
    state.kept += progress.kept;
    if (progress.kept > 0 && progress.mine) state.mine = true;
    if (progress.kept > 0 && !progress.mine) state.others = true;
    if (progress.mine && progress.inRepo > 0) history = true;
    if (progress.problems.length > 0) state.unreadable.push(unreadableNote(deck.deck.settings.deck, progress.problems));
  }
  state.inRepo = history && state.kept === 0;
  return state;
}

// A refusal's words come from reasonOf: the browser's (a DOMException: storage full or evicted), or
// the store's when a newer version took the database (SupersededError). An upgrade an older tab holds
// never refuses: every store call waits until that tab closes.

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
  // Each session deck's progress as last read: a grade reads its own deck's again, and keeps the others' (final review, standards M1).
  const progress = useRef(new Map<string, DeckProgressState>());
  const busy = useRef(false);
  const live = useRef(true);

  /**
   * Counts again what the device keeps: every session deck, or with `only`, that deck alone (a grade's).
   * A store that can't answer (a newer tab has it) leaves the count as it was.
   */
  const recount = useCallback(
    async (only?: string) => {
      try {
        // Each read lands in the one map as it comes, so a grade's read of its deck, made after an earlier full count's, wins.
        for (const deck of session.decks) if (only === undefined || deck.id === only) progress.current.set(deck.id, await progressOf(deck));
        if (live.current) setKept(countKept(session.decks, progress.current));
      } catch {
        // The banner says why the store can't answer; the count shown stays.
      }
    },
    [session],
  );

  useEffect(() => {
    live.current = true;
    /**
     * The queue from the device's logs, each deck replayed once: its schedules, handed to buildReview
     * (final review, standards M1). A rebuild is made only while nothing has been graded, and shown
     * only when the queue changed, so a side already showing isn't hidden again for nothing.
     */
    const discarded = (rebuild: boolean) => !live.current || (rebuild && (current.current.graded > 0 || busy.current));
    const build = async (rebuild: boolean) => {
      if (discarded(rebuild)) return; // graded already: the rebuild would be thrown away, so it isn't made
      const taken = rebuild ? null : (session.takeLogs?.() ?? null);
      const logs = taken !== null && session.decks.every((deck) => taken.has(deck.id)) ? taken : await loadReviewLogs(session.decks);
      const now = new Date();
      const states = new Map(session.decks.map((deck) => [deck.id, replay(logs.get(deck.id) ?? [], now, session.settings.retention)]));
      const queue = buildReview(session.decks, logs, now, session.settings, states);
      if (discarded(rebuild)) return;
      schedules.current = states;
      if (rebuild && JSON.stringify(queue) === JSON.stringify(current.current.queue)) return;
      update({ ...current.current, loading: false, queue, index: 0, revealed: 0, failed: null });
    };
    void askPersistentStorage();
    void (async () => {
      // The cache's changes so far: the first build's logs are as of this count, or newer (a handed-over
      // read is offered only while the count hasn't moved since it was made).
      const seen = logRewrites();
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
        // with it only while nothing has been graded (goal 2: logs cached on every Review start), and
        // only when a deck's events or notes changed: otherwise the start replays each deck once (the
        // Phase 2 end council's reliability 1). A change any other writer made since the first build
        // read the cache (a Library refresh, an Export, an earlier session's refresh) counts too, though
        // this refresh then finds nothing new (the wave 4b standards review's I1).
        const { changed } = await refreshLogs(session.decks);
        if (changed.length === 0 && logRewrites() === seen) return;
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
    // Only the graded deck's progress changed: the others' counts stay as read (standards M1).
    await recount(item.deckId);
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
