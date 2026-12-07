import { describe, expect, it } from 'vitest';
import { count } from './words';

describe('count', () => {
  it('says a count with its noun, singular only for 1 (the Phase 3 start council, simplicity 4)', () => {
    expect([0, 1, 2].map((n) => count(n, 'card'))).toEqual(['0 cards', '1 card', '2 cards']);
    expect(count(3, 'Again tap')).toBe('3 Again taps');
  });
});
