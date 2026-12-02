// A Practice session's state. It lives in memory only: Practice never writes to the schedule or a
// review log (D4), whatever the grade; its kept choices are StudyPage's.
import { useState } from 'react';
import type { LoadedDeck } from '../../store';
import { buildPractice, requeueAgain, type Grade, type PracticeOptions, type StudyItem } from '../../study';

export interface PracticeState {
  queue: StudyItem[];
  /** The item being studied: queue[index]; past the end, the session is done. */
  index: number;
  /** How many of the item's reveal sides are showing. */
  revealed: number;
  /** Cards in the session when it started. */
  cards: number;
  /** Cards answered without an Again. */
  firstTry: number;
  agains: number;
  /** `${deckId}␟${cardIndex}` of every card that got an Again. */
  againIds: string[];
}

/** A card's place in a session, the same for the copy an Again adds (simplicity 11: StudyPage uses it too). */
export const itemId = (item: StudyItem) => `${item.deckId}␟${item.cardIndex}`;

export function startPractice(decks: LoadedDeck[], opts: PracticeOptions, rand: () => number): PracticeState {
  const queue = buildPractice(decks, opts, rand);
  return { queue, index: 0, revealed: 0, cards: queue.length, firstTry: 0, agains: 0, againIds: [] };
}

/** Shows the next reveal side, or all of them. */
export function revealSides(state: PracticeState, all: boolean): PracticeState {
  const item = state.queue[state.index];
  if (!item) return state;
  return { ...state, revealed: all ? item.reveal.length : Math.min(state.revealed + 1, item.reveal.length) };
}

/** Grades the item: Again brings it back three cards later; any other grade moves on. */
export function answerItem(state: PracticeState, grade: Grade): PracticeState {
  const item = state.queue[state.index];
  if (!item) return state;
  const id = itemId(item);
  const seenAgain = state.againIds.includes(id);
  if (grade === 'again') {
    return {
      ...state,
      queue: requeueAgain(state.queue, state.index),
      index: state.index + 1,
      revealed: 0,
      agains: state.agains + 1,
      againIds: seenAgain ? state.againIds : [...state.againIds, id],
    };
  }
  return { ...state, index: state.index + 1, revealed: 0, firstTry: state.firstTry + (seenAgain ? 0 : 1) };
}

/** The session for these decks and options; remount (a new React key) to start a new one. */
export function usePractice(decks: LoadedDeck[], opts: PracticeOptions, rand: () => number = Math.random) {
  const [state, setState] = useState(() => startPractice(decks, opts, rand));
  return {
    state,
    item: state.queue[state.index] as StudyItem | undefined,
    reveal: (all: boolean) => setState((current) => revealSides(current, all)),
    answer: (grade: Grade) => setState((current) => answerItem(current, grade)),
    restart: () => setState(startPractice(decks, opts, rand)),
  };
}
