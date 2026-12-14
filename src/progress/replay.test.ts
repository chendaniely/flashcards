import { DefaultScheduler, Rating } from 'ts-fsrs';
import { FSRS7Model } from 'ts-fsrs/models/fsrs-7';
import { describe, expect, it } from 'vitest';
import type { Grade } from '../study/types';
import type { Deck } from '../format';
import { applyReview, detachedKeys, directionId, directionIdOf, keysWithHistory, replay, schedulerFor, stateKey, unmatchedCards, unmatchedHistory, type ScheduleState } from './replay';
import { mergeLogs } from './log';
import type { LogEvent } from './types';

const DAY = 86_400_000;
const t0 = new Date('2026-12-01T09:00:00.000Z');
const at = (days: number): string => new Date(t0.getTime() + days * DAY).toISOString();
const review = (time: string, key: string, direction: string, grade: Grade): LogEvent => ({
  time, key, event: 'review', direction, grade,
});
const later = new Date(t0.getTime() + 400 * DAY);

describe('the scheduler', () => {
  it('is ts-fsrs 6\'s DefaultScheduler, FSRS-7, built synchronously: its config and middlewares, card for card (Task 7\'s review, F2)', async () => {
    const sequences = [
      [Rating.Again, Rating.Good, Rating.Good, Rating.Hard, Rating.Easy, Rating.Again, Rating.Good],
      [Rating.Good, Rating.Good, Rating.Good, Rating.Good, Rating.Good, Rating.Good],
      [Rating.Easy, Rating.Again, Rating.Again, Rating.Hard, Rating.Good, Rating.Easy],
      [Rating.Hard, Rating.Hard, Rating.Again, Rating.Easy, Rating.Easy, Rating.Again, Rating.Again, Rating.Good],
    ];
    // Each next review comes this far through the interval: late, early, very late, on time.
    const through = [1.5, 0.5, 3, 1];
    for (const retention of [0.7, 0.8, 0.85, 0.9, 0.95, 0.97]) {
      const reference = await DefaultScheduler({ desiredRetention: retention });
      const ours = schedulerFor(retention);
      expect(reference.definition.model.name).toBe(FSRS7Model.name);
      expect(ours.definition).toEqual(reference.definition);
      expect(ours.config).toEqual(reference.config);
      for (const sequence of sequences) {
        let a = reference.newCard({ now: t0, cardId: 'k' });
        let b = ours.newCard({ now: t0, cardId: 'k' });
        expect(b).toEqual(a);
        let now = t0;
        sequence.forEach((grade, i) => {
          // Every hook the middlewares add: the four grades' preview, the review, its rollback, forget.
          expect([...ours.preview({ card: b, now })]).toEqual([...reference.preview({ card: a, now })]);
          const expected = reference.review({ card: a, grade, now });
          const got = ours.review({ card: b, grade, now });
          expect(got).toEqual(expected);
          expect(ours.rollback(got)).toEqual(reference.rollback(expected));
          expect(ours.forget({ card: got.card, now })).toEqual(reference.forget({ card: expected.card, now }));
          a = expected.card;
          b = got.card;
          now = new Date(now.getTime() + (a.dueAt.getTime() - now.getTime()) * (through[i % through.length] ?? 1));
        });
      }
    }
  });

  it('takes a review dated at or before the last one, from a clock set back, as made 1 ms after it (start council reliability 8)', () => {
    const first = applyReview(undefined, 'k', 'A>B', 'again', at(1), 0.9);
    const setBack = new Date(Date.parse(at(1)) - 5_000).toISOString();
    const justAfter = new Date(Date.parse(at(1)) + 1).toISOString();
    const graded = applyReview(first, 'k', 'A>B', 'good', setBack, 0.9);
    expect(graded).toEqual(applyReview(first, 'k', 'A>B', 'good', justAfter, 0.9));
    expect(graded.lastReview).toBe(justAfter);
    expect(applyReview(first, 'k', 'A>B', 'good', at(1), 0.9).lastReview).toBe(justAfter);
  });

  it('grades a review from a clock set back the same live as on replay, logged at the time it counted (Task 7\'s review, F3)', () => {
    // Made in this order on one device whose clock was set back after the first review. Each is
    // logged at the time applyReview counted it at (its state's lastReview), as Review logs it.
    const made: [string, Grade][] = [
      [at(1), 'good'],
      [new Date(Date.parse(at(1)) - 5_000).toISOString(), 'again'],
      [new Date(Date.parse(at(1)) - 4_000).toISOString(), 'hard'],
      [at(3), 'good'],
    ];
    const log: LogEvent[] = [];
    let live: ScheduleState | undefined;
    for (const [clock, grade] of made) {
      live = applyReview(live, 'k', 'A>B', grade, clock, 0.9);
      log.push(review(live.lastReview, 'k', 'A>B', grade));
    }
    expect(replay(log, later, 0.9).get(stateKey('k', 'A>B'))).toEqual(live);
    expect(replay([...log].reverse(), later, 0.9).get(stateKey('k', 'A>B'))).toEqual(live);
  });

  it('schedules further out at a lower target retention', () => {
    const at90 = applyReview(undefined, 'k', 'A>B', 'good', at(0), 0.9);
    const at80 = applyReview(undefined, 'k', 'A>B', 'good', at(0), 0.8);
    expect(at80.due.getTime()).toBeGreaterThan(at90.due.getTime());
  });

  it('keeps one scheduler, for the retention last asked for, so retentions can\'t pile them up (Task 7\'s review, F5)', () => {
    const at90 = schedulerFor(0.9);
    expect(schedulerFor(0.9)).toBe(at90);
    const at80 = schedulerFor(0.8);
    expect(schedulerFor(0.8)).toBe(at80);
    expect(schedulerFor(0.9)).not.toBe(at90);
    expect(schedulerFor(0.9).config).toEqual(at90.config);
  });
});

describe('replay', () => {
  it('schedules each direction of a card on its own, two from one prompt side included (council G9)', () => {
    const states = replay([
      review(at(0), '你好', 'Hanzi>English', 'good'),
      review(at(0), '你好', 'Hanzi>Pinyin', 'again'),
      review(at(0), '你好', 'English>Hanzi', 'good'),
    ], later, 0.9);
    expect([...states.keys()].sort()).toEqual([stateKey('你好', 'English>Hanzi'), stateKey('你好', 'Hanzi>English'), stateKey('你好', 'Hanzi>Pinyin')].sort());
    const english = states.get(stateKey('你好', 'Hanzi>English'));
    const pinyin = states.get(stateKey('你好', 'Hanzi>Pinyin'));
    expect(english?.due.getTime()).toBeGreaterThan(pinyin?.due.getTime() ?? Infinity);
  });

  it('matches applying the same reviews one by one', () => {
    const one = applyReview(undefined, 'k', 'A>B', 'good', at(0), 0.9);
    const two = applyReview(one, 'k', 'A>B', 'hard', at(5), 0.9);
    const states = replay([review(at(5), 'k', 'A>B,C', 'hard'), review(at(0), 'k', 'A>B', 'good')], later, 0.9);
    expect(states.get(stateKey('k', 'A>B'))).toEqual(two);
    expect(two.firstReview).toBe(at(0));
    expect(two.lastReview).toBe(at(5));
  });

  it('waits on events dated after now', () => {
    const states = replay([review(at(0), 'k', 'A>B', 'good'), review(at(10), 'k', 'A>B', 'good')], new Date(at(1)), 0.9);
    expect(states.get(stateKey('k', 'A>B'))?.card.reps).toBe(1);
  });

  it('gives the same schedule from either device\'s merge, renames included (S22; Task 7\'s review, Spec M4)', () => {
    // The laptop renames a key and then a side; the phone, which hasn't seen either, goes on reviewing
    // under the old names, once at the very time of the rename.
    const laptop: LogEvent[] = [
      review(at(0), 'a', 'A>B', 'good'),
      { time: at(2), key: 'a', event: 'rename', newKey: 'c' },
      review(at(3), 'c', 'A>B', 'good'),
      { time: at(4), key: '', event: 'rename-side', from: 'B', to: 'Meaning' },
    ];
    const phone: LogEvent[] = [
      review(at(0), 'a', 'A>B', 'good'),
      review(at(1), 'b', 'A>B', 'again'),
      review(at(2), 'a', 'A>B', 'good'),
      review(at(2), 'b', 'A>B', 'good'),
      review(at(5), 'a', 'A>B,C', 'hard'),
    ];
    const merged = replay(mergeLogs(laptop, phone), later, 0.9);
    expect(replay(mergeLogs(phone, laptop), later, 0.9)).toEqual(merged);
    expect(replay([...laptop, ...phone], later, 0.9)).toEqual(merged);
    expect(replay([...phone, ...laptop].reverse(), later, 0.9)).toEqual(merged);
    expect([...merged.keys()].sort()).toEqual([stateKey('b', 'A>Meaning'), stateKey('c', 'A>Meaning')].sort());
    expect(merged.get(stateKey('c', 'A>Meaning'))?.card.reps).toBe(4);
    expect(merged.get(stateKey('b', 'A>Meaning'))?.card.reps).toBe(2);
  });
});

describe('what a direction\'s history is tied to (S56, the log part)', () => {
  it('keeps a card\'s history when sides are added, or revealed after the first', () => {
    const states = replay([
      review(at(0), '茶', 'Hanzi>English', 'good'),
      review(at(5), '茶', 'Hanzi>English,Pinyin', 'good'),
      review(at(30), '茶', 'Hanzi>English,Audio,Pinyin', 'good'),
    ], later, 0.9);
    expect(states.get(stateKey('茶', 'Hanzi>English'))?.card.reps).toBe(3);
    expect(states.size).toBe(1);
  });

  it('starts a direction over when its first revealed side changes', () => {
    const states = replay([review(at(0), '茶', 'Hanzi>English,Pinyin', 'good'), review(at(5), '茶', 'Hanzi>Pinyin,English', 'good')], later, 0.9);
    expect(states.size).toBe(2);
  });

  it('carries a key\'s history to its new key on rename', () => {
    const states = replay([
      review(at(0), '茶', 'Hanzi>English', 'good'),
      review(at(0), '茶', 'English>Hanzi', 'good'),
      { time: at(1), key: '茶', event: 'rename', newKey: '茶叶' },
      review(at(5), '茶叶', 'Hanzi>English', 'good'),
    ], later, 0.9);
    expect(states.get(stateKey('茶叶', 'Hanzi>English'))?.card.reps).toBe(2);
    expect(states.get(stateKey('茶叶', 'English>Hanzi'))?.card.reps).toBe(1);
    expect(states.has(stateKey('茶', 'Hanzi>English'))).toBe(false);
    expect(states.get(stateKey('茶叶', 'Hanzi>English'))?.firstReview).toBe(at(0));
  });

  it('carries history to a side\'s new name on rename-side, as prompt or as first revealed side', () => {
    const states = replay([
      review(at(0), 'a', 'English>Hanzi', 'good'),
      review(at(0), 'a', 'Hanzi>English', 'good'),
      { time: at(1), key: '', event: 'rename-side', from: 'English', to: 'Meaning' },
      review(at(5), 'a', 'Meaning>Hanzi', 'good'),
      review(at(5), 'a', 'Hanzi>Meaning,Pinyin', 'good'),
    ], later, 0.9);
    expect(states.get(stateKey('a', 'Meaning>Hanzi'))?.card.reps).toBe(2);
    expect(states.get(stateKey('a', 'Hanzi>Meaning'))?.card.reps).toBe(2);
    expect([...states.keys()].some((k) => k.includes('English'))).toBe(false);
  });

  it('applies renames in time order, whatever the order given', () => {
    const states = replay([
      review(at(5), 'c', 'A>B', 'good'),
      { time: at(2), key: 'b', event: 'rename', newKey: 'c' },
      { time: at(1), key: 'a', event: 'rename', newKey: 'b' },
      review(at(0), 'a', 'A>B', 'good'),
    ], later, 0.9);
    expect(states.get(stateKey('c', 'A>B'))?.card.reps).toBe(2);
    expect(states.size).toBe(1);
  });
});

describe('after a rename (council R9)', () => {
  it('a review logged later under the old key, by a device that hadn\'t seen the rename, joins the new key', () => {
    const states = replay([
      review(at(0), '茶', 'Hanzi>English', 'good'),
      { time: at(1), key: '茶', event: 'rename', newKey: '茶叶' },
      review(at(2), '茶', 'Hanzi>English', 'good'),
    ], later, 0.9);
    expect(states.get(stateKey('茶叶', 'Hanzi>English'))?.card.reps).toBe(2);
    expect(states.size).toBe(1);
  });

  it('a later review under the old side name joins the new side', () => {
    const states = replay([
      review(at(0), 'a', 'English>Hanzi', 'good'),
      { time: at(1), key: '', event: 'rename-side', from: 'English', to: 'Meaning' },
      review(at(2), 'a', 'English>Hanzi', 'good'),
    ], later, 0.9);
    expect(states.get(stateKey('a', 'Meaning>Hanzi'))?.card.reps).toBe(2);
  });

  it('a rename onto a key that has history merges the two in time order, overwriting neither', () => {
    const states = replay([
      review(at(0), 'a', 'A>B', 'good'),
      review(at(1), 'b', 'A>B', 'again'),
      { time: at(2), key: 'a', event: 'rename', newKey: 'b' },
    ], later, 0.9);
    const merged = states.get(stateKey('b', 'A>B'));
    expect(merged?.card.reps).toBe(2);
    expect(merged?.firstReview).toBe(at(0));
    expect(states.size).toBe(1);
  });

  it('a swap through a spare key keeps each card\'s own later reviews', () => {
    const states = replay([
      review(at(0), 'a', 'A>B', 'good'),
      review(at(0), 'b', 'A>B', 'again'),
      { time: '2026-12-02T09:00:00.000Z', key: 'a', event: 'rename', newKey: 'tmp' },
      { time: '2026-12-02T09:00:00.001Z', key: 'b', event: 'rename', newKey: 'a' },
      { time: '2026-12-02T09:00:00.002Z', key: 'tmp', event: 'rename', newKey: 'b' },
      review(at(3), 'a', 'A>B', 'easy'),
    ], later, 0.9);
    expect(states.get(stateKey('a', 'A>B'))?.card.reps).toBe(2);
    expect(states.get(stateKey('b', 'A>B'))?.card.reps).toBe(1);
  });

  it('an old key follows its card, not its name, when a later rename gives that name to another card (Task 6\'s review, F1)', () => {
    const states = replay([
      review(at(0), 'a', 'A>B', 'good'),
      { time: at(1), key: 'a', event: 'rename', newKey: 'b' },
      { time: at(2), key: 'b', event: 'rename', newKey: 'c' },
      { time: at(3), key: 'x', event: 'rename', newKey: 'b' },
      review(at(4), 'a', 'A>B', 'good'),
    ], later, 0.9);
    expect(states.get(stateKey('c', 'A>B'))?.card.reps).toBe(2);
    expect(states.has(stateKey('b', 'A>B'))).toBe(false);
  });

  it('names the keys a log holds history for, and the old keys a rename still sends to one', () => {
    expect(keysWithHistory([
      review(at(0), 'a', 'A>B', 'good'),
      review(at(0), 'b', 'A>B', 'good'),
      { time: at(1), key: 'a', event: 'rename', newKey: 'c' },
    ])).toEqual(new Set(['a', 'b', 'c']));
  });

  it('a card added by hand under a renamed-away key joins the new key, until a rename gives the old key to a card (start council reliability 5)', () => {
    const renamed: LogEvent[] = [
      review(at(0), '茶', 'Hanzi>English', 'good'),
      { time: at(1), key: '茶', event: 'rename', newKey: '茶叶' },
      review(at(5), '茶', 'Hanzi>English', 'again'),
    ];
    expect(replay(renamed, later, 0.9).get(stateKey('茶叶', 'Hanzi>English'))?.card.reps).toBe(2);
    expect(keysWithHistory(renamed)).toEqual(new Set(['茶', '茶叶']));
    const given: LogEvent[] = [
      ...renamed.slice(0, 2),
      { time: at(2), key: '绿茶', event: 'rename', newKey: '茶' },
      review(at(5), '茶', 'Hanzi>English', 'again'),
    ];
    const states = replay(given, later, 0.9);
    expect(states.get(stateKey('茶', 'Hanzi>English'))?.card.reps).toBe(1);
    expect(states.get(stateKey('茶叶', 'Hanzi>English'))?.card.reps).toBe(1);
  });
});

describe('history that no longer matches the deck', () => {
  it('counts a deck\'s cards whose key or direction changed outside the editor', () => {
    const deck: Deck = {
      format: 'table',
      settings: { deck: 'd', sides: ['Meaning', 'Hanzi'], key: ['Hanzi'], directions: [{ prompt: 'Meaning', reveal: ['Hanzi'] }] },
      cards: [{ values: { Meaning: 'tea', Hanzi: '茶' }, tags: [] }, { values: { Meaning: 'hello', Hanzi: '你好' }, tags: [] }],
    };
    const log = [review(at(0), '茶', 'English>Hanzi', 'good'), review(at(0), '你好', 'Meaning>Hanzi', 'good'), review(at(0), '再见', 'Meaning>Hanzi', 'good')];
    expect(unmatchedHistory(deck, log)).toBe(2);
    expect(unmatchedHistory(deck, [...log, { time: at(1), key: '', event: 'rename-side', from: 'English', to: 'Meaning' }])).toBe(1);
    const states = replay(log, later, 0.9);
    expect(unmatchedCards(states, new Set(['茶', '你好', '再见']), new Set(['English>Hanzi', 'Meaning>Hanzi']))).toBe(0);
  });

  it("names the keys whose history matches the old deck and no card or direction of the new one, never an orphan already unmatched (Task 7a's review, I1)", () => {
    const settings = { deck: 'd', sides: ['Meaning', 'Hanzi'], key: ['Hanzi'], directions: [{ prompt: 'Meaning', reveal: ['Hanzi'] }] };
    const old: Deck = { format: 'table', settings, cards: [{ values: { Meaning: 'hello', Hanzi: '你好' }, tags: [] }, { values: { Meaning: 'thanks', Hanzi: '谢谢' }, tags: [] }] };
    const next: Deck = { format: 'table', settings, cards: [{ values: { Meaning: 'thanks', Hanzi: '谢谢' }, tags: [] }, { values: { Meaning: 'tea', Hanzi: '茶' }, tags: [] }] };
    // 你好's history matches the old deck only; 茶's matched no card of the old deck, and matches one of the new.
    const log = [review(at(0), '你好', 'Meaning>Hanzi', 'good'), review(at(0), '茶', 'Meaning>Hanzi', 'good'), review(at(0), '谢谢', 'Meaning>Hanzi', 'good')];
    expect(unmatchedHistory(next, log) - unmatchedHistory(old, log)).toBe(0);
    expect(detachedKeys(old, next, log)).toEqual(new Set(['你好']));
    // A direction the new deck drops detaches the history on it, card by card.
    const turned: Deck = { ...old, settings: { ...settings, directions: [{ prompt: 'Hanzi', reveal: ['Meaning'] }] } };
    expect(detachedKeys(old, turned, log)).toEqual(new Set(['你好', '谢谢']));
    expect(detachedKeys(old, old, log)).toEqual(new Set());
  });

  it('names a direction by its prompt and first revealed side, as written or as logged', () => {
    expect(directionId({ prompt: 'English', reveal: ['Hanzi', 'Pinyin'] })).toBe('English>Hanzi');
    expect(directionIdOf('English>Hanzi,Pinyin')).toBe('English>Hanzi');
    expect(directionIdOf('English>Hanzi')).toBe('English>Hanzi');
  });
});

/**
 * How many times `run` reads a Map: the histories are Maps, so this counts the work of sorting a log
 * into them, which a loaded machine doesn't change, where a time would. Past `limit` it throws, so
 * work that grows as renames times histories fails at once instead of running for minutes.
 *
 * `run` must be synchronous. The counting `Map.prototype.get` is in place only while it runs, and the
 * `finally` puts the real one back however it ends, so no other test can see it, even with
 * `test.concurrent`: tests interleave only at an await, and there is none between the two (Task 7's
 * review, F4). The test below checks the real one is back.
 */
function mapReads(run: () => void, limit: number): number {
  const { get } = Map.prototype;
  let reads = 0;
  Map.prototype.get = function <K, V>(this: Map<K, V>, key: K): V | undefined {
    reads += 1;
    if (reads > limit) throw new Error(`more than ${String(limit)} Map reads`);
    return get.call(this, key) as V | undefined;
  };
  try {
    run();
  } finally {
    Map.prototype.get = get;
  }
  return reads;
}

describe('a long log (Task 6\'s review, F1)', () => {
  it('sorts 10,000 reviews and 10,000 renames with work that grows with the log, not renames times histories', () => {
    const log: LogEvent[] = [];
    for (let i = 0; i < 10_000; i += 1) log.push(review(at(0), `k${String(i)}`, 'A>B', 'good'));
    for (let i = 0; i < 10_000; i += 1) log.push({ time: at(1), key: `k${String(i)}`, event: 'rename', newKey: `n${String(i)}` });
    let keys = new Set<string>();
    const realGet = Map.prototype.get;
    const reads = mapReads(() => {
      keys = keysWithHistory(log);
    }, 200_000);
    expect(Map.prototype.get).toBe(realGet);
    expect(keys.size).toBe(20_000);
    expect(reads).toBeLessThan(200_000);
  });

  it('puts the real Map read back when the work runs over its limit (Task 7\'s review, F4)', () => {
    const realGet = Map.prototype.get;
    expect(() => mapReads(() => replay([review(at(0), 'k', 'A>B', 'good')], later, 0.9), 1)).toThrow('more than 1 Map reads');
    expect(Map.prototype.get).toBe(realGet);
  });
});
