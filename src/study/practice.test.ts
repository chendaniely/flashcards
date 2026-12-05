import { describe, expect, it } from 'vitest';
import type { Deck } from '../format';
import type { LoadedDeck } from '../store';
import { buildPractice, decksMissingSide, requeueAgain } from './practice';
import type { StudyItem } from './types';

function loaded(id: string, sides: string[], rows: string[][], tags?: string): LoadedDeck {
  const deck: Deck = {
    format: 'table',
    settings: { deck: id, sides, key: [sides[0]], directions: [{ prompt: sides[0], reveal: sides.slice(1) }], ...(tags ? { tags } : {}) },
    cards: rows.map((row) => ({ values: Object.fromEntries(sides.filter((side) => side !== tags).map((side, i) => [side, row[i] ?? ''])), tags: [] })),
  };
  return { id, repo: null, path: `${id}.txt`, url: `https://example.org/${id}.txt`, sha: null, deck, flagged: [], fetchedAt: '2026-11-30T00:00:00Z' };
}

const hsk = loaded('hsk', ['English', 'Hanzi', 'Pinyin', 'Audio'], [
  ['hello', '你好', 'nǐ hǎo', 'tts:你好'],
  ['tea', '茶', 'chá', 'tts:茶'],
  ['thank you', '谢谢', 'xièxie', ''],
]);
const reactions = loaded('reactions', ['Name', 'Steps'], [
  ['Fischer esterification', '1. Protonate.'],
  ['SN2', '1. Attack.'],
]);

/** A seeded generator, so random starts and shuffles repeat exactly. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

describe('S08: Practice across two decks, starting from a side only one deck has', () => {
  it("starts that deck's cards from the named side and the other's from its first side", () => {
    const items = buildPractice([hsk, reactions], { start: { kind: 'side', side: 'Hanzi' }, hidden: [], order: 'deck' }, seeded(1));
    expect(items.map((item) => [item.deckId, item.prompt])).toEqual([
      ['hsk', 'Hanzi'],
      ['hsk', 'Hanzi'],
      ['hsk', 'Hanzi'],
      ['reactions', 'Name'],
      ['reactions', 'Name'],
    ]);
    expect(items[0]).toEqual({ deckId: 'hsk', cardIndex: 0, key: 'hello', prompt: 'Hanzi', reveal: ['English', 'Pinyin', 'Audio'] });
  });

  it('names the decks without that side, for the settings to say so', () => {
    expect(decksMissingSide([hsk, reactions], 'Hanzi').map((deck) => deck.id)).toEqual(['reactions']);
    expect(decksMissingSide([hsk, reactions], 'English').map((deck) => deck.id)).toEqual(['reactions']);
  });
});

describe('S09: random start side, Pinyin out of play, an Again', () => {
  const items = buildPractice([hsk], { start: { kind: 'random' }, hidden: ['Pinyin'], order: 'shuffle' }, seeded(7));

  it('draws prompts and reveals only from the sides in play that have a value', () => {
    expect(items).toHaveLength(3);
    for (const item of items) {
      expect(item.prompt).not.toBe('Pinyin');
      expect(item.reveal).not.toContain('Pinyin');
      expect([item.prompt, ...item.reveal].sort()).toEqual(item.key === 'thank you' ? ['English', 'Hanzi'] : ['Audio', 'English', 'Hanzi']);
    }
  });

  it('uses more than one start side over many cards', () => {
    const many = loaded('many', ['A', 'B', 'C'], Array.from({ length: 30 }, (_, i) => [`a${i}`, `b${i}`, `c${i}`]));
    const prompts = new Set(buildPractice([many], { start: { kind: 'random' }, hidden: [], order: 'deck' }, seeded(3)).map((item) => item.prompt));
    expect(prompts).toEqual(new Set(['A', 'B', 'C']));
  });

  it('brings an Again card back three cards later', () => {
    const queue: StudyItem[] = ['a', 'b', 'c', 'd', 'e', 'f'].map((key, cardIndex) => ({ deckId: 'x', cardIndex, key, prompt: 'A', reveal: [] }));
    expect(requeueAgain(queue, 1).map((item) => item.key)).toEqual(['a', 'b', 'c', 'd', 'e', 'b', 'f']);
  });

  it('puts an Again card at the end when fewer than three cards are left', () => {
    const queue: StudyItem[] = ['a', 'b', 'c'].map((key, cardIndex) => ({ deckId: 'x', cardIndex, key, prompt: 'A', reveal: [] }));
    expect(requeueAgain(queue, 1).map((item) => item.key)).toEqual(['a', 'b', 'c', 'b']);
  });
});

describe('buildPractice', () => {
  it('G1: studies a flagged deck whose cards repeat a key, telling the cards apart by index', () => {
    const repeated = loaded('repeated', ['Hanzi', 'English'], [['行', 'OK'], ['行', 'row']]);
    expect(buildPractice([repeated], { start: { kind: 'first' }, hidden: [], order: 'deck' }, seeded(1)).map((item) => [item.cardIndex, item.key])).toEqual([
      [0, '行'],
      [1, '行'],
    ]);
  });

  it('keeps deck order, never studies the tags side, and drops cards with no side in play', () => {
    const tagged = loaded('tagged', ['Front', 'Back', 'Tags'], [['cat', 'māo'], ['', '']], 'Tags');
    expect(buildPractice([tagged], { start: { kind: 'first' }, hidden: [], order: 'deck' }, seeded(1))).toEqual([
      { deckId: 'tagged', cardIndex: 0, key: 'cat', prompt: 'Front', reveal: ['Back'] },
    ]);
  });
});
