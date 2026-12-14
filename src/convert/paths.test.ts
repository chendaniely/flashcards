// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { distinctPaths, fileBase, suggestedPath } from './paths';

describe('fileBase', () => {
  it('lower-cases a deck name and joins its words with -, in any script', () => {
    expect(fileBase('HSK 1 · first words')).toBe('hsk-1-first-words');
    expect(fileBase('汉语 1')).toBe('汉语-1');
    expect(fileBase('Chinese::HSK 1')).toBe('chinese-hsk-1');
    expect(fileBase('  ../  ')).toBe('');
    // A name typed on a Mac may come decomposed (NFD): it makes the same stem as the composed one.
    expect(fileBase('Pínyìn'.normalize('NFD'))).toBe(fileBase('Pínyìn'));
    // Combining marks (vowel signs, virama) belong to the word, not between words (S-M4).
    expect(fileBase('हिन्दी शब्द')).toBe('हिन्दी-शब्द');
  });

  it("drops a mark that follows no letter, such as an emoji's variation selector (the Task 5a re-review, N1)", () => {
    const heart = String.fromCodePoint(0x2764, 0xfe0f); // ❤ and U+FE0F, which shows nothing on its own
    expect(fileBase(heart)).toBe('');
    expect(suggestedPath(heart)).toBe('deck.txt');
    expect(fileBase(`I ${heart} 汉语`)).toBe('i-汉语');
    expect(fileBase(`${heart}${String.fromCodePoint(0xfe0e, 0x301)}`)).toBe(''); // marks after marks after no letter
    expect(fileBase(`é${String.fromCodePoint(0x301)}`.normalize('NFD'))).toBe(`é${String.fromCodePoint(0x301)}`.normalize('NFC'));
  });
});

describe('suggestedPath', () => {
  it('adds the native extension of the format, and names a deck with no letter or digit "deck"', () => {
    expect(suggestedPath('Named reactions')).toBe('named-reactions.txt');
    expect(suggestedPath('Named reactions', 'blocks')).toBe('named-reactions.md');
    expect(suggestedPath('  ../  ')).toBe('deck.txt');
  });
});

describe('distinctPaths', () => {
  it("numbers a path that repeats, as a pasted deck's name is numbered (the Phase 3 start council, reliability 4)", () => {
    expect(distinctPaths(['verbs.txt', 'nouns.txt', 'verbs.txt', 'verbs.txt'])).toEqual(['verbs.txt', 'nouns.txt', 'verbs-2.txt', 'verbs-3.txt']);
  });

  it("never gives a repeat another deck's own path (S-I3)", () => {
    expect(distinctPaths(['verbs.txt', 'verbs.txt', 'verbs-2.txt'])).toEqual(['verbs.txt', 'verbs-3.txt', 'verbs-2.txt']);
  });

  it('does work in proportion to the paths, not their repeats squared (S-I3)', () => {
    const has = vi.spyOn(Set.prototype, 'has');
    const paths = Array.from({ length: 10_000 }, () => 'a-b.txt');
    const result = distinctPaths(paths);
    const lookups = has.mock.calls.length;
    has.mockRestore();
    expect(new Set(result).size).toBe(10_000);
    expect(result[9_999]).toBe('a-b-10000.txt');
    expect(lookups).toBeLessThan(10 * paths.length);
  });
});
