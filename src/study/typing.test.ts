import { describe, expect, it } from 'vitest';
import { pinyinFromNumbers } from './pinyin';
import { checkTyped, typeable } from './typing';

describe('pinyinFromNumbers', () => {
  it.each([
    ['cha2', 'chá'],
    ['ni3 hao3', 'nǐ hǎo'],
    ['ni3hao3', 'nǐhǎo'],
    ['Zhong1guo2', 'Zhōngguó'],
    ['xie4xie5', 'xièxie'],
    ['xie4xie', 'xièxie'],
    ['gui4', 'guì'],
    ['liu2', 'liú'],
    ['dou1', 'dōu'],
    ['lv4', 'lǜ'],
    ['nu:3', 'nǚ'],
    ['xue2sheng', 'xuésheng'],
    ['er4', 'èr'],
    ['LAO3SHI1', 'LǍOSHĪ'],
    ['H2O', 'H2O'],
    ['tea', 'tea'],
    ['ma0', 'ma'],
    ['LV4', 'LǛ'],
    ['Lu:4', 'Lǜ'],
    ['word:cha2', 'word:chá'],
    ['hao3', 'hǎo'],
    ['xie4', 'xiè'],
  ])('%s → %s', (input, output) => {
    expect(pinyinFromNumbers(input)).toBe(output);
  });
});

describe('S10: typing the Pinyin for 茶 (chá)', () => {
  it('cha2 shows chá and suggests Good', () => {
    expect(checkTyped('cha2', 'chá')).toEqual({ suggestion: 'good', shown: 'chá' });
  });

  it('cha4, a wrong tone, shows chà and suggests Hard', () => {
    expect(checkTyped('cha4', 'chá')).toEqual({ suggestion: 'hard', shown: 'chà' });
  });

  it('tea suggests Again', () => {
    expect(checkTyped('tea', 'chá')).toEqual({ suggestion: 'again', shown: 'tea' });
  });
});

describe('checkTyped', () => {
  it('ignores case, spaces and punctuation', () => {
    expect(checkTyped('Thank you!', 'thank you').suggestion).toBe('good');
    expect(checkTyped('ni3hao3', 'nǐ hǎo').suggestion).toBe('good');
  });

  it('calls a one-letter slip Hard, but not in a two-letter answer', () => {
    expect(checkTyped('teacher', 'teachar').suggestion).toBe('hard');
    expect(checkTyped('goodby', 'goodbye').suggestion).toBe('hard');
    expect(checkTyped('ox', 'on').suggestion).toBe('again');
  });

  it('calls missing tone marks Hard', () => {
    expect(checkTyped('xiexie', 'xièxie').suggestion).toBe('hard');
  });

  it('keeps an answer with digits as typed when that matches better', () => {
    expect(checkTyped('Python3', 'Python3')).toEqual({ suggestion: 'good', shown: 'Python3' });
  });

  it('calls an empty answer Again', () => {
    expect(checkTyped('  ', 'chá').suggestion).toBe('again');
  });
});

describe('typeable', () => {
  it.each([
    ['nǐ hǎo', true],
    ['tea', true],
    ['茶', true],
    ['tts:茶', false],
    ['[sound:a.mp3]', false],
    ['smiles:CCO', false],
    ['1. one\n2. two', false],
    ['$\\sigma(z)$', false],
    ['`df.head()`', false],
    ['![cat](cat.png)', false],
    ['x'.repeat(61), false],
    ['', false],
  ])('%s → %s', (value, expected) => {
    expect(typeable(value)).toBe(expected);
  });
});

describe('goal F6: a gloss with alternatives, words in parentheses, or "to"', () => {
  it.each([
    ['eat', 'to eat'],
    ['ok', 'OK; all right'],
    ['all right', 'OK; all right'],
    ['row', 'row; line (of text)'],
    ['line', 'row; line (of text)'],
    ['Chinese', 'Chinese (language)'],
    ['to eat', 'eat'],
  ])('"%s" matches "%s" exactly', (typed, expected) => {
    expect(checkTyped(typed, expected).suggestion).toBe('good');
  });

  it('still asks for the words: another word is Again, a slip in one alternative Hard', () => {
    expect(checkTyped('drink', 'to eat').suggestion).toBe('again');
    expect(checkTyped('lin', 'row; line (of text)').suggestion).toBe('hard');
    expect(checkTyped('thanks', 'thank you').suggestion).toBe('again');
  });

  it('applies the one-letter slip to the form without "to": "cat" for "to eat" is Hard', () => {
    expect(checkTyped('cat', 'to eat').suggestion).toBe('hard');
  });
});
