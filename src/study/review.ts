import { cardKey, formatDirection, validateDeck, type Deck, type Direction } from '../format';
import { APP_REPO, sameRepo } from '../github';
import { logCollisions, type DeckPlace } from '../progress/mine';
import { applyReview, directionId, directionIdOf, replay, stateKey, type ScheduleState } from '../progress/replay';
import type { LogEvent, ReviewEvent } from '../progress/types';
import type { LoadedDeck, ReviewChoices, Settings } from '../store';
import { requeueAgain } from './practice';
import type { Grade, StudyItem } from './types';

/** Local midnight at the start of `now`'s day, and of the next. Review's "today" is the local day. */
export function startOfDay(now: Date): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}
export function startOfNextDay(now: Date): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
}

/**
 * The keys Review can't tell apart in a deck: empty, or held by more than one card (a flagged
 * deck, council G1). Every card with such a key is left out of Review, all of them, so no two
 * cards ever share a history; Practice still studies them.
 */
export function clashingKeys(deck: Deck): Set<string> {
  const count = new Map<string, number>();
  for (const card of deck.cards) {
    const key = cardKey(deck, card);
    count.set(key, (count.get(key) ?? 0) + 1);
  }
  return new Set([...count].filter(([key, n]) => key.trim() === '' || n > 1).map(([key]) => key));
}

/** The directions Review can't tell apart: two or more sharing a prompt side and a first revealed side (S57). */
export function clashingDirections(deck: Deck): Set<string> {
  const count = new Map<string, number>();
  for (const d of deck.settings.directions) count.set(directionId(d), (count.get(directionId(d)) ?? 0) + 1);
  return new Set([...count].filter(([, n]) => n > 1).map(([id]) => id));
}

/** What Review studies of a deck: its cards and directions less the clashing ones, or nothing if a problem remains. */
function studiable(deck: Deck): { cards: number[]; directions: Direction[] } | { problem: string } {
  const keys = clashingKeys(deck);
  const ids = clashingDirections(deck);
  const cards = deck.cards.flatMap((card, i) => (keys.has(cardKey(deck, card)) ? [] : [i]));
  const directions = deck.settings.directions.filter((d) => !ids.has(directionId(d)));
  const rest: Deck = { ...deck, cards: cards.map((i) => deck.cards[i] as Deck['cards'][number]), settings: { ...deck.settings, directions } };
  const problem = validateDeck(rest)[0]?.message;
  return problem === undefined ? { cards, directions } : { problem };
}

/** How many other cards stand between two directions of one card, where the queue has them (goal 12). */
const SIBLING_GAP = 3;

/** Each list's first item in turn, then each one's second, and so on; a list that runs out drops out. */
function inTurn<T>(lists: T[][]): T[] {
  const dealt: T[] = [];
  const longest = Math.max(0, ...lists.map((list) => list.length));
  for (let i = 0; i < longest; i += 1) for (const list of lists) if (i < list.length) dealt.push(list[i] as T);
  return dealt;
}

/**
 * The queue with a card's directions kept apart (start council goal 12): a direction whose card
 * showed in the last SIBLING_GAP items waits, and goes in as soon as it fits, before the next item
 * in line. What can't be spread (a card alone at the end) goes in as it comes.
 */
function spreadSiblings(items: StudyItem[]): StudyItem[] {
  const card = (item: StudyItem): string => `${item.deckId}␟${item.key}`;
  const out: StudyItem[] = [];
  const waiting: StudyItem[] = [];
  const fits = (item: StudyItem): boolean => !out.slice(-SIBLING_GAP).some((shown) => card(shown) === card(item));
  const placeWaiting = (): void => {
    for (let i = 0; i < waiting.length; ) {
      if (fits(waiting[i] as StudyItem)) {
        out.push(...waiting.splice(i, 1));
        i = 0;
      } else i += 1;
    }
  };
  for (const item of items) {
    placeWaiting();
    if (fits(item)) out.push(item);
    else waiting.push(item);
  }
  while (waiting.length > 0) {
    const before = waiting.length;
    placeWaiting();
    if (waiting.length === before) out.push(...waiting.splice(0, 1));
  }
  return out;
}

/**
 * Review's queue across the ticked decks (spec, Studying and progress): every direction due before
 * tomorrow (the next local midnight), soonest first; then new directions, up to `newPerDay` less
 * those first reviewed today. A direction is (card key, directionId), scheduled on its own. New ones
 * are dealt in turn across the decks (start council goal 5: Chinese, orgo and data science each get
 * new cards every day), each deck's in its own order: every card's first direction, in deck order,
 * then every second one, so a card's two directions aren't both new while its deck has other cards
 * new. A card's directions are then kept apart in the queue (goal 12). A flagged deck loses only
 * what clashes: every card whose key is empty or repeated, and every pair of directions sharing a
 * prompt and first revealed side (council G1, S57); any other problem leaves it out.
 *
 * `states`, when given, are each deck's schedules as the caller replayed them from the same logs at
 * the same `now` and retention: a deck found there isn't replayed again, so a queue build replays
 * each deck at most once (final review, standards M1).
 */
export function buildReview(decks: LoadedDeck[], logs: Map<string, LogEvent[]>, now: Date, s: Settings, states?: Map<string, Map<string, ScheduleState>>): StudyItem[] {
  const tomorrow = startOfNextDay(now).getTime();
  const today = startOfDay(now).toISOString();
  const due: { item: StudyItem; at: number; order: number }[] = [];
  const fresh: StudyItem[][] = [];
  let newToday = 0;
  for (const loaded of decks) {
    const plan = studiable(loaded.deck);
    if ('problem' in plan) continue;
    const deckStates = states?.get(loaded.id) ?? replay(logs.get(loaded.id) ?? [], now, s.retention);
    for (const state of deckStates.values()) if (state.firstReview >= today) newToday += 1;
    const deckFresh: StudyItem[] = [];
    for (const direction of plan.directions) {
      for (const cardIndex of plan.cards) {
        const key = cardKey(loaded.deck, loaded.deck.cards[cardIndex] as Deck['cards'][number]);
        const item: StudyItem = { deckId: loaded.id, key, cardIndex, prompt: direction.prompt, reveal: direction.reveal };
        const state = deckStates.get(stateKey(key, directionId(direction)));
        if (state === undefined) deckFresh.push(item);
        else if (state.due.getTime() < tomorrow) due.push({ item, at: state.due.getTime(), order: due.length });
      }
    }
    fresh.push(deckFresh);
  }
  due.sort((a, b) => a.at - b.at || a.order - b.order);
  const dealt = inTurn(fresh).slice(0, Math.max(0, s.newPerDay - newToday));
  return spreadSiblings([...due.map((x) => x.item), ...dealt]);
}

/**
 * The ticked decks Review studies, and a sentence for each deck, card or direction it leaves out
 * and why: a review log another deck would share (council R7: both left out until one is renamed),
 * repeated or empty keys (council G1), directions sharing a prompt and first revealed side (S57),
 * or any other problem. `all` is every deck on the device: its place is enough (a summary will do).
 */
export function reviewable(ticked: LoadedDeck[], all: DeckPlace[]): { decks: LoadedDeck[]; notes: string[] } {
  const collisions = logCollisions(all);
  const decks: LoadedDeck[] = [];
  const notes: string[] = [];
  for (const loaded of ticked) {
    const name = loaded.deck.settings.deck;
    const others = collisions.get(loaded.id);
    if (others) {
      notes.push(`${name} is left out of Review: its review log would be shared with ${others.join(', ')}. Rename one of the files.`);
      continue;
    }
    const plan = studiable(loaded.deck);
    if ('problem' in plan) {
      notes.push(`${name} is left out of Review: ${plan.problem}`);
      continue;
    }
    decks.push(loaded);
    const clashing = clashingKeys(loaded.deck);
    if (clashing.size > 0) {
      const cards = loaded.deck.cards.length - plan.cards.length;
      // The cards with an empty key, numbered from 1 as the Library's flags number them: an empty key has no name to give.
      const empty = loaded.deck.cards.flatMap((card, i) => (cardKey(loaded.deck, card).trim() === '' ? [i + 1] : []));
      const named = (key: string): string => {
        if (key.trim() !== '') return key;
        return empty.length === 1 ? `an empty key in card ${empty[0]}` : `empty keys in cards ${empty.join(', ')}`;
      };
      // One card alone can only be left out for an empty key: a repeated key always takes two.
      notes.push(
        cards === 1
          ? `${name}: 1 card is left out of Review because its key is empty (card ${empty[0]}). Practice still has it.`
          : `${name}: ${cards} cards are left out of Review because their keys repeat or are empty (${[...clashing].map(named).join(', ')}). Practice still has them.`,
      );
    }
    // A sentence for each shared start, with how many directions share it (S57).
    for (const start of clashingDirections(loaded.deck)) {
      const n = loaded.deck.settings.directions.filter((d) => directionId(d) === start).length;
      notes.push(`${name}: the ${n} directions that start ${start} are left out of Review, because they share that prompt and first revealed side. Practice still has them.`);
    }
  }
  return { decks, notes };
}

/** The log line for a graded review: the direction in full, the typed answers if any. */
export function reviewEvent(item: StudyItem, grade: Grade, now: Date, typed?: Record<string, string>): ReviewEvent {
  const answers = Object.entries(typed ?? {})
    .filter(([, value]) => value.trim() !== '')
    .map(([side, value]) => `${side}: ${value.trim()}`)
    .join('; ');
  const event: ReviewEvent = {
    time: now.toISOString(), key: item.key, event: 'review',
    direction: formatDirection({ prompt: item.prompt, reveal: item.reveal }), grade,
  };
  return answers === '' ? event : { ...event, typed: answers };
}

/**
 * A graded review's effect on the session: the direction's new schedule, and the queue with the
 * item shown again three cards later when it is due again today (Again, or a learning step).
 */
export function afterGrade(
  queue: StudyItem[],
  index: number,
  prev: ScheduleState | undefined,
  e: ReviewEvent,
  retention: number,
): { state: ScheduleState; queue: StudyItem[] } {
  const state = applyReview(prev, e.key, directionIdOf(e.direction), e.grade, e.time, retention);
  const again = state.due.getTime() < startOfNextDay(new Date(e.time)).getTime();
  return { state, queue: again ? requeueAgain(queue, index) : queue };
}

/**
 * The decks Review deals unasked (Dan, phase 2 Q&A item 4): every deck from a repo or a paste; this
 * app's own recipe decks only when no other deck is on the device, history or not (they would take the
 * day's new cards from the learner's own).
 */
function dealtUnasked(decks: DeckPlace[]): Set<string> {
  const own = decks.filter((deck) => deck.repo === null || !sameRepo(deck.repo, APP_REPO));
  return new Set((own.length > 0 ? own : decks).map((deck) => deck.id));
}

/**
 * The decks Review studies when the address names none (Dan, phase 2 Q&A item 4): those it deals
 * unasked and those the learner ticked in, less those the learner left out. A deck added later joins
 * on its own; once every deck is unticked, none is dealt.
 */
export function reviewDeckIds(decks: DeckPlace[], choices: ReviewChoices | null): string[] {
  const unasked = dealtUnasked(decks);
  return decks.filter((deck) => (unasked.has(deck.id) || choices?.added.includes(deck.id)) && !choices?.leftOut.includes(deck.id)).map((deck) => deck.id);
}

/**
 * What to keep when the Review panel's ticks change: each deck Review deals unasked and the learner
 * unticked, left out; each other deck the learner ticked, added. Nothing is kept of a deck the ticks
 * leave as dealt unasked, so one added later joins.
 */
export function reviewChoicesFor(ids: string[], present: DeckPlace[]): ReviewChoices {
  const unasked = dealtUnasked(present);
  return {
    leftOut: present.filter((deck) => unasked.has(deck.id) && !ids.includes(deck.id)).map((deck) => deck.id),
    added: present.filter((deck) => !unasked.has(deck.id) && ids.includes(deck.id)).map((deck) => deck.id),
  };
}
