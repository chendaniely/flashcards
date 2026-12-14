import {
  DEFAULT_MAXIMUM_INTERVAL,
  Rating,
  dateChrono,
  defaultLearningSteps,
  defaultRelearningSteps,
  defineScheduler,
  schedulerDesiredRetentionMiddleware,
  schedulerFuzzingMiddleware,
  schedulerLearningStepsMiddleware,
  schedulerMaximumIntervalMiddleware,
  schedulerMonotonicIntervalMiddleware,
  schedulerScheduledDaysMiddleware,
  schedulerStatsMiddleware,
} from 'ts-fsrs';
import { FSRS7Model, migrateFSRS7Parameters } from 'ts-fsrs/models/fsrs-7';
import { cardKey, type Deck, type Direction } from '../format';
import type { Grade } from '../study/types';
import { eventLine, mergeLogs } from './log';
import type { LogEvent, ReviewEvent } from './types';

// ts-fsrs 6's DefaultScheduler preset (FSRS-7, no fuzz), built synchronously so replay() can stay
// synchronous: its middlewares in its order, and below, the config it passes. replay.test.ts holds
// both to DefaultScheduler() itself, config, middlewares and cards (Task 7's review, F2).
const definition = defineScheduler({ model: FSRS7Model, chrono: dateChrono }).use(
  schedulerDesiredRetentionMiddleware,
  schedulerFuzzingMiddleware,
  schedulerStatsMiddleware,
  schedulerScheduledDaysMiddleware,
  schedulerLearningStepsMiddleware,
  schedulerMaximumIntervalMiddleware,
  schedulerMonotonicIntervalMiddleware,
);

export type Scheduler = ReturnType<typeof definition.create>;
export type FsrsCard = ReturnType<Scheduler['newCard']>;

/**
 * The scheduler last made, kept with its retention. Settings holds one retention at a time (and the
 * Library's count uses 0.9), and a replay asks for one retention throughout, so one is enough; a
 * retention that changes often, such as a slider's, can't pile them up (Task 7's review, F5).
 */
let kept: { retention: number; scheduler: Scheduler } | undefined;

/** The FSRS scheduler for a target retention (0.9 = 90%), made again only when the retention changes. */
export function schedulerFor(retention: number): Scheduler {
  if (kept?.retention !== retention) {
    // DefaultScheduler({ desiredRetention })'s config, field for field: the two it leaves unset
    // (graduatingInterval, clearStatsOnForget) unset here too, so create() fills ts-fsrs's defaults.
    // It also passes numRelearningSteps, which only FSRS-6's weights read: FSRS-7's config type has
    // no such field, and create() drops it from DefaultScheduler's (the pin compares the two configs).
    const scheduler = definition.create({
      config: {
        fractionalDays: true,
        weights: migrateFSRS7Parameters(),
        enableShortTerm: true,
        desiredRetention: retention,
        learningSteps: [...defaultLearningSteps],
        relearningSteps: [...defaultRelearningSteps],
        graduatingInterval: undefined,
        allowModelOverride: true,
        enableFuzz: false,
        maximumInterval: DEFAULT_MAXIMUM_INTERVAL,
        clearStatsOnForget: undefined,
      },
    });
    kept = { retention, scheduler };
  }
  return kept.scheduler;
}

/** Where a direction's schedule stands after its history is replayed. */
export interface ScheduleState {
  cardKey: string;
  direction: string; // its directionId: "Hanzi>English"
  due: Date;
  card: FsrsCard;
  firstReview: string; // ISO time of the direction's first review: counts it against new cards a day
  lastReview: string; // ISO time the last review counted at (applyReview): the time Review logs it at
}

const SEP = '␟'; // ␟

/** The key of replay()'s map: `${cardKey}␟${directionId}`. */
export function stateKey(cardKey: string, direction: string): string {
  return `${cardKey}${SEP}${direction}`;
}

/**
 * A direction's identity in the log: its prompt side and its first revealed side, "English>Hanzi"
 * (council G9). Sides revealed after the first may change freely without starting it over.
 */
export function directionId(d: Direction): string {
  return `${d.prompt}>${d.reveal[0] ?? ''}`;
}

/** The identity of a direction as the log writes it: "Hanzi>English,Pinyin" → "Hanzi>English". Side names hold no ">" or ",". */
export function directionIdOf(direction: string): string {
  const arrow = direction.indexOf('>');
  if (arrow < 0) return `${direction}>`;
  return `${direction.slice(0, arrow)}>${direction.slice(arrow + 1).split(',')[0] ?? ''}`;
}

const RATING = { again: Rating.Again, hard: Rating.Hard, good: Rating.Good, easy: Rating.Easy } as const;

/**
 * One graded review applied to a direction's state (undefined: its first review). A review dated at
 * or before the direction's last one (the device's clock was set back) counts as made 1 ms after it:
 * ts-fsrs refuses a review earlier than the card's last, and Review would stop on it (start council
 * reliability 8). The state's lastReview is the time it counted at, and Review logs the review at
 * that time: the log then sorts it after the last one, so a reload replays it where the session
 * graded it, never before (Task 7's review, F3). At the last one's own time, a tie in the log would
 * be broken by line text, not by the order the two were made in.
 */
export function applyReview(
  prev: ScheduleState | undefined,
  key: string,
  direction: string,
  grade: Grade,
  time: string,
  retention: number,
): ScheduleState {
  const scheduler = schedulerFor(retention);
  const last = prev === undefined ? undefined : Date.parse(prev.lastReview);
  const at = last !== undefined && Date.parse(time) <= last ? new Date(last + 1).toISOString() : time;
  const now = new Date(at);
  const card = prev?.card ?? scheduler.newCard({ now, cardId: stateKey(key, direction) });
  const next = scheduler.review({ card, grade: RATING[grade], now }).card;
  return { cardKey: key, direction, due: next.dueAt, card: next, firstReview: prev?.firstReview ?? at, lastReview: at };
}

interface Group {
  key: string;
  prompt: string;
  first: string;
  reviews: ReviewEvent[];
}

/** A card key or a side name as it stands now: a rename changes `name`; a rename onto a name in use merges it `into` that one. */
interface Name {
  name: string;
  into?: Name;
}

/** The Name a chain of merges ends at, each Name on the way pointed straight at it, so a later lookup is one step. */
function root(n: Name): Name {
  let r = n;
  while (r.into) r = r.into;
  let m = n;
  while (m !== r) {
    const next: Name = m.into ?? r;
    m.into = r;
    m = next;
  }
  return r;
}

/**
 * One namespace, the card keys or the side names. Each name the log writes points to the Name it means
 * now. After a rename the old name still points to the moved Name, an alias, so a review logged later
 * under the old name (by a device that hadn't seen the rename, or for a card added by hand under it)
 * joins the new one, until a rename gives the old name to another (council R9; start council
 * reliability 5). A rename looks up two names and changes one or two: it never walks the histories, so
 * a log's renames cost nothing per history (Task 6's review, F1).
 */
class Names {
  private readonly byName = new Map<string, Name>();

  /** The Name a written name means now; a new one when the name is new. */
  of(written: string): Name {
    const found = this.byName.get(written);
    if (found) return root(found);
    const made: Name = { name: written };
    this.byName.set(written, made);
    return made;
  }

  /** The Name called `written` now, if any, rather than one an alias sends it to. */
  private called(written: string): Name | undefined {
    const found = this.byName.get(written);
    const r = found === undefined ? undefined : root(found);
    return r?.name === written ? r : undefined;
  }

  rename(from: string, to: string): void {
    if (from === to) return;
    const source = this.called(from);
    const target = this.called(to);
    if (source && target) {
      source.into = target; // onto a name with history: the two merge, and neither is overwritten
    } else if (source) {
      source.name = to;
      this.byName.set(to, source); // `to` means this Name now, whatever it was an alias for before
    } else {
      const named = target ?? { name: to };
      this.byName.set(to, named);
      this.byName.set(from, named); // no history under `from`: an alias only
    }
  }

  /** The written names an alias still sends to another name. */
  aliased(): string[] {
    return [...this.byName].filter(([written, n]) => root(n).name !== written).map(([written]) => written);
  }
}

/**
 * A log's reviews sorted into histories, its events taken in time order (events dated after `until`
 * wait), with the key aliases still standing. Each review belongs to (card key, directionId). A
 * `rename` moves a key's history to the new key, and a `rename-side` moves every history whose
 * prompt or first revealed side is the old side; each also leaves an old→new alias, so a review
 * logged afterwards under the old name (by a device that hadn't seen the rename, or for a card added
 * by hand under it) joins the new one, until a rename gives the old name to another card (council
 * R9; start council reliability 5). Histories that end up under one identity merge: nothing is
 * overwritten. Each review is read once, renames go through `Names`, and the histories are gathered
 * in one pass at the end, so the work grows with the log (Task 6's review, F1).
 */
function histories(events: LogEvent[], until: string): { groups: Map<string, Group>; aliasedKeys: string[] } {
  const keys = new Names();
  const sides = new Names();
  const read: { e: ReviewEvent; key: Name; prompt: Name; first: Name }[] = [];
  for (const e of mergeLogs(events, [])) {
    if (e.time > until) break;
    if (e.event === 'review') {
      const [prompt = '', first = ''] = directionIdOf(e.direction).split('>');
      read.push({ e, key: keys.of(e.key), prompt: sides.of(prompt), first: sides.of(first) });
    } else if (e.event === 'rename') {
      keys.rename(e.key, e.newKey);
    } else {
      sides.rename(e.from, e.to);
    }
  }
  // Each review joins the history its names lead to after every rename: histories that came to share
  // an identity are one, in a single pass, one review at a time (never push(...a long array)).
  const groups = new Map<string, Group>();
  for (const { e, key, prompt, first } of read) {
    const g = { key: root(key).name, prompt: root(prompt).name, first: root(first).name };
    const id = stateKey(g.key, `${g.prompt}>${g.first}`);
    const same = groups.get(id);
    if (same) same.reviews.push(e);
    else groups.set(id, { ...g, reviews: [e] });
  }
  return { groups, aliasedKeys: keys.aliased() };
}

/** Every direction's schedule from a log (histories, above), each graded through FSRS in time order. */
export function replay(events: LogEvent[], now: Date, retention: number): Map<string, ScheduleState> {
  const states = new Map<string, ScheduleState>();
  for (const [id, g] of histories(events, now.toISOString()).groups) {
    const direction = `${g.prompt}>${g.first}`;
    const ordered = g.reviews
      .map((e) => ({ e, line: eventLine(e) }))
      .sort((a, b) => (a.e.time === b.e.time ? (a.line < b.line ? -1 : a.line > b.line ? 1 : 0) : a.e.time < b.e.time ? -1 : 1));
    let state: ScheduleState | undefined;
    for (const { e } of ordered) state = applyReview(state, g.key, direction, e.grade, e.time, retention);
    if (state) states.set(id, state);
  }
  return states;
}

/**
 * How many cards have history that matches nothing in the deck: their key, or a direction's prompt
 * or first revealed side, was changed outside the editor.
 */
export function unmatchedCards(states: Map<string, Pick<ScheduleState, 'cardKey' | 'direction'>>, keys: Set<string>, directions: Set<string>): number {
  const unmatched = new Set<string>();
  for (const s of states.values()) {
    if (!keys.has(s.cardKey) || !directions.has(s.direction)) unmatched.add(s.cardKey);
  }
  return unmatched.size;
}

const LAST_DAY = new Date('9999-12-31T23:59:59.999Z'); // every event, however far its clock ran ahead

/**
 * unmatchedCards for a deck and its log: the Library's "history no longer matches" count. It needs
 * each history's key and direction only, so it sorts the log into histories and never replays them
 * through FSRS: a replay's states are the same histories, scheduled (final review, standards M1).
 */
export function unmatchedHistory(deck: Deck, events: LogEvent[]): number {
  const keys = new Set(deck.cards.map((card) => cardKey(deck, card)));
  const directions = new Set(deck.settings.directions.map(directionId));
  const found = new Map([...histories(events, LAST_DAY.toISOString()).groups].map(([id, g]) => [id, { cardKey: g.key, direction: `${g.prompt}>${g.first}` }]));
  return unmatchedCards(found, keys, directions);
}

/** Whether a history, by its key and direction, has a card of the deck on a direction the deck has. */
function matcher(deck: Deck): (g: Pick<Group, 'key' | 'prompt' | 'first'>) => boolean {
  const keys = new Set(deck.cards.map((card) => cardKey(deck, card)));
  const directions = new Set(deck.settings.directions.map(directionId));
  return (g) => keys.has(g.key) && directions.has(`${g.prompt}>${g.first}`);
}

/**
 * The keys, in `from`'s card order, whose history matches a card and direction of `from` and none of
 * `to`: the cards whose progress a change from one to the other would detach (Replace's question;
 * Task 7a's review, I1). A history `from` had already left unmatched is never counted, so an orphan
 * that matches again hides no loss, as a difference of two unmatchedHistory counts would.
 */
export function detachedKeys(from: Deck, to: Deck, events: LogEvent[]): Set<string> {
  const before = matcher(from);
  const after = matcher(to);
  const detached = new Set<string>();
  for (const g of histories(events, LAST_DAY.toISOString()).groups.values()) if (before(g) && !after(g)) detached.add(g.key);
  return new Set(from.cards.map((card) => cardKey(from, card)).filter((key) => detached.has(key)));
}

/**
 * The keys a log holds history for, every rename applied, and the old keys a rename still sends to
 * another (a review or a card under one joins that history): the editor refuses a rename, or a new
 * card, onto any of them (start council reliability 5).
 */
export function keysWithHistory(events: LogEvent[]): Set<string> {
  const { groups, aliasedKeys } = histories(events, LAST_DAY.toISOString());
  return new Set([...[...groups.values()].map((g) => g.key), ...aliasedKeys]);
}
