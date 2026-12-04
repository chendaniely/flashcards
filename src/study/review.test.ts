import { describe, expect, it } from 'vitest';
import type { Deck } from '../format';
import { applyReview, replay, stateKey } from '../progress/replay';
import type { LogEvent } from '../progress/types';
import { DEFAULT_SETTINGS, type LoadedDeck } from '../store';
import { afterGrade, buildReview, reviewable, reviewChoicesFor, reviewDeckIds, reviewEvent, startOfDay, startOfNextDay } from './review';
import type { Grade, StudyItem } from './types';

const settings = { ...DEFAULT_SETTINGS, newPerDay: 20 };
const keys = Array.from({ length: 30 }, (_, i) => `w${String(i + 1).padStart(2, '0')}`);

function loaded(id: string, deck: Deck, path = `${id}.txt`, repo: LoadedDeck['repo'] = null): LoadedDeck {
  return { id, repo, path, url: `https://example.test/${path}`, sha: null, deck, flagged: [], fetchedAt: '2026-11-30T00:00:00.000Z' };
}
function vocab(id: string, words: string[]): LoadedDeck {
  return loaded(id, {
    format: 'table',
    settings: {
      deck: id, sides: ['Hanzi', 'English'], key: ['Hanzi'],
      directions: [{ prompt: 'Hanzi', reveal: ['English'] }, { prompt: 'English', reveal: ['Hanzi'] }],
    },
    cards: words.map((w) => ({ values: { Hanzi: w, English: `${w}-en` }, tags: [] })),
  });
}
const at = (day: number, hour = 9): string => new Date(2026, 11, day, hour).toISOString();
const review = (time: string, key: string, direction: string, grade: Grade = 'good'): LogEvent => ({ time, key, event: 'review', direction, grade });
const ids = (items: StudyItem[]): string[] => items.map((i) => `${i.key}/${i.prompt}`);

describe('Review\'s queue (S20)', () => {
  const deck = vocab('hsk', keys);

  it('a first session: new directions up to 20, direction by direction', () => {
    const queue = buildReview([deck], new Map(), new Date(2026, 11, 1, 9), settings);
    expect(queue).toHaveLength(20);
    expect(ids(queue)).toEqual(keys.slice(0, 20).map((k) => `${k}/Hanzi`));
    expect(queue[0]).toEqual({ deckId: 'hsk', key: 'w01', cardIndex: 0, prompt: 'Hanzi', reveal: ['English'] });
  });

  it('due directions first, soonest first, then new up to 20; each direction on its own', () => {
    const log = [review(at(1), 'w01', 'Hanzi>English', 'easy'), review(at(1), 'w02', 'Hanzi>English'), review(at(1), 'w03', 'Hanzi>English')];
    const now = new Date(2027, 2, 1, 9);
    const states = replay(log, now, settings.retention);
    const queue = buildReview([deck], new Map([['hsk', log]]), now, settings);
    expect(ids(queue.slice(0, 3)).sort()).toEqual(['w01/Hanzi', 'w02/Hanzi', 'w03/Hanzi']);
    const dues = queue.slice(0, 3).map((i) => states.get(stateKey(i.key, 'Hanzi>English'))?.due.getTime() ?? 0);
    expect(dues).toEqual([...dues].sort((a, b) => a - b));
    expect(ids(queue.slice(3))).toEqual(keys.slice(3, 23).map((k) => `${k}/Hanzi`));
  });

  it('leaves out directions not due until after today', () => {
    const queue = buildReview([deck], new Map([['hsk', [review(at(1), 'w01', 'Hanzi>English', 'easy')]]]), new Date(2026, 11, 2, 9), settings);
    expect(ids(queue)).toEqual(keys.slice(1, 21).map((k) => `${k}/Hanzi`));
  });

  it('counts new directions already started today against the 20', () => {
    const log = keys.slice(0, 7).map((k) => review(at(1, 8), k, 'Hanzi>English', 'easy'));
    const queue = buildReview([deck], new Map([['hsk', log]]), new Date(2026, 11, 1, 20), settings);
    expect(queue).toHaveLength(13);
    expect(ids(queue)[0]).toBe('w08/Hanzi');
  });

  it('after every card\'s first direction is started, brings in the second', () => {
    const log = keys.map((k) => review(at(1), k, 'Hanzi>English', 'easy'));
    expect(ids(buildReview([deck], new Map([['hsk', log]]), new Date(2026, 11, 2, 9), settings))).toEqual(keys.slice(0, 20).map((k) => `${k}/English`));
  });

  it('schedules two directions from one prompt side apart (council G9)', () => {
    const two = loaded('two', {
      format: 'table',
      settings: { deck: 'two', sides: ['Hanzi', 'Pinyin', 'English'], key: ['Hanzi'], directions: [{ prompt: 'Hanzi', reveal: ['Pinyin'] }, { prompt: 'Hanzi', reveal: ['English'] }] },
      cards: [{ values: { Hanzi: '茶', Pinyin: 'chá', English: 'tea' }, tags: [] }],
    });
    const queue = buildReview([two], new Map([['two', [review(at(1), '茶', 'Hanzi>Pinyin', 'easy')]]]), new Date(2026, 11, 2, 9), settings);
    expect(queue.map((i) => i.reveal[0])).toEqual(['English']);
  });
});

describe('new cards across the ticked decks (start council goal 5)', () => {
  it('deals two 30-card decks\' new cards in turn, each deck\'s cards in order', () => {
    const chinese = vocab('chinese', keys.map((k) => `c${k}`));
    const orgo = vocab('orgo', keys.map((k) => `o${k}`));
    const queue = buildReview([chinese, orgo], new Map(), new Date(2026, 11, 1, 9), settings);
    expect(ids(queue)).toEqual(keys.slice(0, 10).flatMap((k) => [`c${k}/Hanzi`, `o${k}/Hanzi`]));
  });

  it('a deck that runs out of first directions goes on with its second, while the others go on with their first', () => {
    const queue = buildReview([vocab('small', ['a']), vocab('other', ['x1', 'x2'])], new Map(), new Date(2026, 11, 1, 9), settings);
    // Dealt in turn: a, x1, a's second, x2, then the rest; a card's two directions are then kept apart.
    expect(ids(queue)).toEqual(['a/Hanzi', 'x1/Hanzi', 'x2/Hanzi', 'a/English', 'x1/English', 'x2/English']);
  });
});

describe('a card\'s directions kept apart (start council goal 12)', () => {
  it('puts three other cards between two directions of one card where the queue has them', () => {
    const five = keys.slice(0, 5);
    // w01's two directions fall due together, before the rest; w02–w05's Hanzi ones a day later.
    const log = [
      review(at(1), 'w01', 'Hanzi>English'),
      review(at(1), 'w01', 'English>Hanzi'),
      ...five.slice(1).map((k) => review(at(2), k, 'Hanzi>English')),
    ];
    const queue = buildReview([vocab('hsk', five)], new Map([['hsk', log]]), new Date(2027, 2, 1, 9), settings);
    expect(ids(queue)).toEqual([
      'w01/Hanzi', 'w02/Hanzi', 'w03/Hanzi', 'w04/Hanzi', 'w01/English', 'w05/Hanzi',
      'w02/English', 'w03/English', 'w04/English', 'w05/English',
    ]);
    queue.forEach((item, i) => {
      const sibling = queue.findIndex((other, j) => j !== i && other.key === item.key);
      expect(Math.abs(sibling - i)).toBeGreaterThan(3);
    });
  });

  it('a card alone in the queue still shows each direction', () => {
    const queue = buildReview([vocab('one', ['a'])], new Map(), new Date(2026, 11, 1, 9), settings);
    expect(ids(queue)).toEqual(['a/Hanzi', 'a/English']);
  });
});

describe('today on a day the clocks change (start council reliability 11; make test-dst runs this in New York)', () => {
  // A first Good puts a direction this long ahead, whatever the date (fractional days, no fuzz).
  const first = applyReview(undefined, 'probe', 'Hanzi>English', 'good', '2026-06-01T00:00:00.000Z', settings.retention);
  const interval = first.due.getTime() - Date.parse('2026-06-01T00:00:00.000Z');
  /** A log line whose direction falls due exactly at `due`. */
  const dueAt = (key: string, due: Date): LogEvent => review(new Date(due.getTime() - interval).toISOString(), key, 'Hanzi>English');

  const days = [
    ['spring forward, a 23-hour day in New York', new Date(2027, 2, 14, 1, 30)],
    ['fall back, a 25-hour day in New York', new Date(2026, 10, 1, 1, 30)],
  ] as const;

  for (const [name, now] of days) {
    it(`${name}: due before the next local midnight is today; just after it is not`, () => {
      const midnight = startOfNextDay(now);
      expect([midnight.getHours(), midnight.getMinutes(), midnight.getDate()]).toEqual([0, 0, now.getDate() + 1]);
      expect([startOfDay(now).getHours(), startOfDay(now).getDate()]).toEqual([0, now.getDate()]);
      const log = [dueAt('w01', new Date(midnight.getTime() - 60_000)), dueAt('w02', new Date(midnight.getTime() + 60_000))];
      const queue = buildReview([vocab('hsk', ['w01', 'w02'])], new Map([['hsk', log]]), now, { ...settings, newPerDay: 0 });
      expect(ids(queue)).toEqual(['w01/Hanzi']);
    });

    it(`${name}: a direction first reviewed at 00:30 counts against today's new cards`, () => {
      const log = [review(new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 30).toISOString(), 'w01', 'Hanzi>English', 'easy')];
      expect(buildReview([vocab('hsk', keys)], new Map([['hsk', log]]), now, settings)).toHaveLength(19);
    });

    it(`${name}: Again comes back three cards later; Easy on a new card not today`, () => {
      const item: StudyItem = { deckId: 'hsk', key: 'a', cardIndex: 0, prompt: 'Hanzi', reveal: ['English'] };
      const queue: StudyItem[] = ['a', 'b', 'c', 'd', 'e'].map((key, cardIndex) => ({ ...item, key, cardIndex }));
      expect(afterGrade(queue, 0, undefined, reviewEvent(queue[0] as StudyItem, 'again', now), 0.9).queue.map((i) => i.key)).toEqual(['a', 'b', 'c', 'd', 'a', 'e']);
      expect(afterGrade(queue, 0, undefined, reviewEvent(queue[0] as StudyItem, 'easy', now), 0.9).queue).toBe(queue);
    });
  }
});

describe('what Review leaves out, and says so', () => {
  it('only the cards whose keys repeat; a composite key tells homographs apart (council G1)', () => {
    const words = loaded('hsk', {
      format: 'table',
      settings: { deck: 'HSK', sides: ['Hanzi', 'Pinyin', 'English'], key: ['Hanzi'], directions: [{ prompt: 'Hanzi', reveal: ['English'] }] },
      cards: [
        { values: { Hanzi: '行', Pinyin: 'xíng', English: 'to walk' }, tags: [] },
        { values: { Hanzi: '行', Pinyin: 'háng', English: 'row' }, tags: [] },
        { values: { Hanzi: '茶', Pinyin: 'chá', English: 'tea' }, tags: [] },
      ],
    });
    expect(ids(buildReview([words], new Map(), new Date(2026, 11, 1, 9), settings))).toEqual(['茶/Hanzi']);
    expect(buildReview([words], new Map(), new Date(2026, 11, 1, 9), settings)[0]?.cardIndex).toBe(2);
    expect(reviewable([words], [words]).notes).toEqual(['HSK: 2 cards are left out of Review because their keys repeat or are empty (行). Practice still has them.']);
    const composite = { ...words, deck: { ...words.deck, settings: { ...words.deck.settings, key: ['Hanzi', 'Pinyin'] } } };
    expect(ids(buildReview([composite], new Map(), new Date(2026, 11, 1, 9), settings))).toEqual(['行 · xíng/Hanzi', '行 · háng/Hanzi', '茶 · chá/Hanzi']);
    expect(reviewable([composite], [composite]).notes).toEqual([]);
  });

  it('an empty key leaves out only that card, and the note names it (S05)', () => {
    const blank = loaded('blank', {
      format: 'table',
      settings: { deck: 'Blank', sides: ['Hanzi', 'Pinyin', 'English'], key: ['Hanzi', 'Pinyin'], directions: [{ prompt: 'Hanzi', reveal: ['English'] }] },
      cards: [
        { values: { Hanzi: '茶', Pinyin: 'chá', English: 'tea' }, tags: [] },
        { values: { Hanzi: '水', Pinyin: '', English: 'water' }, tags: [] },
        { values: { Hanzi: '火', Pinyin: 'huǒ', English: 'fire' }, tags: [] },
      ],
    });
    const queue = buildReview([blank], new Map(), new Date(2026, 11, 1, 9), settings);
    expect(queue.map((i) => [i.key, i.cardIndex])).toEqual([['茶 · chá', 0], ['火 · huǒ', 2]]);
    expect(reviewable([blank], [blank])).toEqual({ decks: [blank], notes: ['Blank: 1 card is left out of Review because its key is empty (card 2). Practice still has it.'] });
  });

  it('empty and repeated keys together: every such card left out, the empty ones by number', () => {
    const mixed = loaded('mixed', {
      format: 'table',
      settings: { deck: 'Mixed', sides: ['Hanzi', 'English'], key: ['Hanzi'], directions: [{ prompt: 'Hanzi', reveal: ['English'] }] },
      cards: [
        { values: { Hanzi: '行', English: 'to walk' }, tags: [] },
        { values: { Hanzi: '', English: 'nothing' }, tags: [] },
        { values: { Hanzi: '行', English: 'row' }, tags: [] },
        { values: { Hanzi: ' ', English: 'blank' }, tags: [] },
        { values: { Hanzi: '茶', English: 'tea' }, tags: [] },
      ],
    });
    expect(ids(buildReview([mixed], new Map(), new Date(2026, 11, 1, 9), settings))).toEqual(['茶/Hanzi']);
    expect(reviewable([mixed], [mixed]).notes).toEqual(['Mixed: 4 cards are left out of Review because their keys repeat or are empty (行, empty keys in cards 2, 4). Practice still has them.']);
  });

  it('only the directions that share a prompt and first revealed side (S57)', () => {
    const twice = loaded('twice', {
      format: 'table',
      settings: { deck: 'Twice', sides: ['Hanzi', 'Pinyin', 'English'], key: ['Hanzi'], directions: [{ prompt: 'Hanzi', reveal: ['Pinyin'] }, { prompt: 'Hanzi', reveal: ['Pinyin', 'English'] }, { prompt: 'English', reveal: ['Hanzi'] }] },
      cards: [{ values: { Hanzi: '茶', Pinyin: 'chá', English: 'tea' }, tags: [] }],
    });
    expect(ids(buildReview([twice], new Map(), new Date(2026, 11, 1, 9), settings))).toEqual(['茶/English']);
    expect(reviewable([twice], [twice]).notes).toEqual(['Twice: the 2 directions that start Hanzi>Pinyin are left out of Review, because they share that prompt and first revealed side. Practice still has them.']);
  });

  it('three directions sharing a start, and another pair: a sentence for each, with its count (S57)', () => {
    const many = loaded('many', {
      format: 'table',
      settings: {
        deck: 'Many', sides: ['Hanzi', 'Pinyin', 'English'], key: ['Hanzi'],
        directions: [
          { prompt: 'Hanzi', reveal: ['Pinyin'] }, { prompt: 'Hanzi', reveal: ['Pinyin', 'English'] }, { prompt: 'English', reveal: ['Hanzi'] },
          { prompt: 'Hanzi', reveal: ['Pinyin', 'English'] }, { prompt: 'English', reveal: ['Hanzi', 'Pinyin'] }, { prompt: 'Pinyin', reveal: ['English'] },
        ],
      },
      cards: [{ values: { Hanzi: '茶', Pinyin: 'chá', English: 'tea' }, tags: [] }],
    });
    expect(ids(buildReview([many], new Map(), new Date(2026, 11, 1, 9), settings))).toEqual(['茶/Pinyin']);
    expect(reviewable([many], [many]).notes).toEqual([
      'Many: the 3 directions that start Hanzi>Pinyin are left out of Review, because they share that prompt and first revealed side. Practice still has them.',
      'Many: the 2 directions that start English>Hanzi are left out of Review, because they share that prompt and first revealed side. Practice still has them.',
    ]);
  });

  it('decks whose review logs would be one file, neither of them (council R7)', () => {
    const repo = { owner: 'deck-owner', repo: 'decks', branch: 'main' };
    const txt = loaded('t', vocab('t', ['a']).deck, 'hsk1/ch3.txt', repo);
    const md = loaded('m', vocab('m', ['b']).deck, 'hsk1/ch3.md', repo);
    const other = loaded('o', vocab('o', ['c']).deck, 'hsk1/ch4.txt', repo);
    const { decks, notes } = reviewable([txt, other], [txt, md, other]);
    expect(decks.map((d) => d.id)).toEqual(['o']);
    expect(notes).toEqual(['t is left out of Review: its review log would be shared with hsk1/ch3.md. Rename one of the files.']);
  });
});

describe('grading in Review', () => {
  const item: StudyItem = { deckId: 'hsk', key: '茶', cardIndex: 0, prompt: 'English', reveal: ['Hanzi', 'Pinyin'] };

  it('writes the direction in full, and the typed answers if any', () => {
    const now = new Date('2026-12-01T09:30:00.000Z');
    expect(reviewEvent(item, 'good', now)).toEqual({ time: '2026-12-01T09:30:00.000Z', key: '茶', event: 'review', direction: 'English>Hanzi,Pinyin', grade: 'good' });
    expect(reviewEvent(item, 'hard', now, { Pinyin: ' chà ', Hanzi: '' }).typed).toBe('Pinyin: chà');
  });

  it('shows a card graded Again three cards later, and a card graded Easy not again today', () => {
    const queue: StudyItem[] = ['a', 'b', 'c', 'd', 'e'].map((key, cardIndex) => ({ ...item, key, cardIndex }));
    const again = afterGrade(queue, 0, undefined, reviewEvent(queue[0] as StudyItem, 'again', new Date(2026, 11, 1, 9)), 0.9);
    expect(again.queue.map((i) => i.key)).toEqual(['a', 'b', 'c', 'd', 'a', 'e']);
    expect(again.state.direction).toBe('English>Hanzi');
    const easy = afterGrade(queue, 0, undefined, reviewEvent(queue[0] as StudyItem, 'easy', new Date(2026, 11, 1, 9)), 0.9);
    expect(easy.queue).toBe(queue);
  });
});

describe("Review's decks (Dan, phase 2 Q&A item 4)", () => {
  const recipe = loaded('chendaniely/flashcards@main:decks/chinese.txt', vocab('r', ['a']).deck, 'decks/chinese.txt', { owner: 'chendaniely', repo: 'flashcards', branch: 'main', folder: 'decks' });
  const repoDeck = loaded('learner/decks@main:ch1.txt', vocab('c', ['b']).deck, 'ch1.txt', { owner: 'learner', repo: 'decks', branch: 'main' });
  const pasted = loaded('local:pasted-1', vocab('p', ['c']).deck);
  const later = loaded('learner/decks@main:ch2.txt', vocab('c2', ['d']).deck, 'ch2.txt', { owner: 'learner', repo: 'decks', branch: 'main' });

  it('every deck from a repo or a paste, never the recipes while another deck is on the device', () => {
    expect(reviewDeckIds([recipe, repoDeck, pasted], null)).toEqual([repoDeck.id, pasted.id]);
  });

  it('the recipes when no other deck is on the device', () => {
    expect(reviewDeckIds([recipe], null)).toEqual([recipe.id]);
  });

  it("the end council's scenario: the recipes studied first, then a repo added: the repo's decks are dealt, and the recipes left out", () => {
    expect(reviewDeckIds([recipe], null)).toEqual([recipe.id]);
    expect(reviewDeckIds([recipe, repoDeck], null)).toEqual([repoDeck.id]);
  });

  it('an untick is kept as a deck left out, and stays; a deck added later joins on its own', () => {
    const kept = reviewChoicesFor([pasted.id], [recipe, repoDeck, pasted]);
    expect(kept).toEqual({ leftOut: [repoDeck.id], added: [] });
    expect(reviewDeckIds([recipe, repoDeck, pasted, later], kept)).toEqual([pasted.id, later.id]);
  });

  it('a recipe ticked joins and stays; unticking every deck leaves none', () => {
    const kept = reviewChoicesFor([recipe.id, repoDeck.id], [recipe, repoDeck, pasted]);
    expect(kept).toEqual({ leftOut: [pasted.id], added: [recipe.id] });
    expect(reviewDeckIds([recipe, repoDeck, pasted], kept)).toEqual([recipe.id, repoDeck.id]);
    const none = reviewChoicesFor([], [recipe, repoDeck, pasted]);
    expect(none).toEqual({ leftOut: [repoDeck.id, pasted.id], added: [] });
    expect(reviewDeckIds([recipe, repoDeck, pasted], none)).toEqual([]);
  });
});
