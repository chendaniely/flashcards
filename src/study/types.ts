// The shapes Practice (Phase 1) and Review (Phase 2) share.

/**
 * One card to study: which deck, which card (its index in the deck, since a flagged deck can
 * repeat a key, and its key), the side shown first, and the rest in order.
 */
export interface StudyItem {
  deckId: string;
  cardIndex: number;
  key: string;
  prompt: string;
  reveal: string[];
}

export type StartSide = { kind: 'random' } | { kind: 'first' } | { kind: 'side'; side: string };

export interface PracticeOptions {
  start: StartSide;
  /** Sides left out of play, by name, across every deck. */
  hidden: string[];
  order: 'shuffle' | 'deck';
}

/** The grade a typed answer suggests. */
export type Suggestion = 'again' | 'hard' | 'good';

/** The four grades, on keys 1 to 4 in Review. Practice shows Again and Got it (Good). */
export type Grade = 'again' | 'hard' | 'good' | 'easy';
