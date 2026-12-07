// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { distinctPaths, fileBase, suggestedPath } from './paths';

describe('fileBase', () => {
  it('lower-cases a deck name and joins its words with -, in any script', () => {
    expect(fileBase('HSK 1 · first words')).toBe('hsk-1-first-words');
    expect(fileBase('汉语 1')).toBe('汉语-1');
    expect(fileBase('Chinese::HSK 1')).toBe('chinese-hsk-1');
    expect(fileBase('  ../  ')).toBe('');
    // A name typed on a Mac may come decomposed (NFD): it makes the same stem as the composed one.
    expect(fileBase('Pínyìn'.normalize('NFD'))).toBe(fileBase('Pínyìn'));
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
});
