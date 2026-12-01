import { describe, expect, it } from 'vitest';
import type { StudyItem } from '../../study';
import { answerItem, revealSides, type PracticeState } from './usePractice';

const item = (key: string): StudyItem => ({ deckId: 'hsk', cardIndex: key.charCodeAt(0) - 97, key, prompt: 'Hanzi', reveal: ['English', 'Pinyin'] });
const start = (keys: string[]): PracticeState => ({ queue: keys.map(item), index: 0, revealed: 0, cards: keys.length, firstTry: 0, agains: 0, againIds: [] });

describe('a Practice session', () => {
  it('reveals one side at a time, or all at once', () => {
    const one = revealSides(start(['a']), false);
    expect(one.revealed).toBe(1);
    expect(revealSides(revealSides(one, false), false).revealed).toBe(2);
    expect(revealSides(start(['a']), true).revealed).toBe(2);
  });

  it('S09: an Again brings the card back three cards later, and it no longer counts as first try', () => {
    let state = answerItem(start(['a', 'b', 'c', 'd', 'e']), 'again');
    expect(state.queue.map((x) => x.key)).toEqual(['a', 'b', 'c', 'd', 'a', 'e']);
    expect(state).toMatchObject({ index: 1, revealed: 0, agains: 1, againIds: ['hsk␟0'] });
    for (let i = 0; i < 3; i += 1) state = answerItem(state, 'good');
    expect(state.queue[state.index].key).toBe('a');
    state = answerItem(state, 'good');
    expect(state.firstTry).toBe(3);
    expect(state.queue[state.index].key).toBe('e');
  });

  it('ends when the queue is used up, and ignores grades after that', () => {
    const done = answerItem(start(['a']), 'good');
    expect(done.queue[done.index]).toBeUndefined();
    expect(answerItem(done, 'again')).toBe(done);
  });
});
