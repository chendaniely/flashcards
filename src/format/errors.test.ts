import { describe, expect, it } from 'vitest';
import type { Deck } from './types';
import { cardKey, studySides, validateDeck } from './validate';

function deck(overrides: Partial<Deck['settings']> = {}, cards: Deck['cards'] = []): Deck {
  return {
    format: 'table',
    settings: {
      deck: 'HSK 1',
      sides: ['English', 'Hanzi', 'Pinyin'],
      key: ['Hanzi'],
      directions: [{ prompt: 'English', reveal: ['Hanzi', 'Pinyin'] }],
      ...overrides,
    },
    cards,
    table: { separator: '|', html: false, headerLines: true },
  };
}

const card = (english: string, hanzi: string, pinyin: string) => ({
  values: { English: english, Hanzi: hanzi, Pinyin: pinyin },
  tags: [],
});

describe('validateDeck', () => {
  it('passes a deck with unique keys and known sides', () => {
    expect(validateDeck(deck({}, [card('hello', '你好', 'nǐ hǎo'), card('tea', '茶', 'chá')]))).toEqual([]);
  });

  it('flags an empty key, naming the card and the key side', () => {
    expect(validateDeck(deck({}, [card('hello', '你好', 'nǐ hǎo'), card('tea', '', 'chá')]))).toEqual([
      { line: 0, card: 1, flag: true, message: 'Card 2 has an empty key (Hanzi).' },
    ]);
  });

  it('flags a duplicate key, naming both cards', () => {
    expect(validateDeck(deck({}, [card('tea', '茶', 'chá'), card('hello', '你好', 'nǐ hǎo'), card('tea (drink)', '茶', 'chá')]))).toEqual([
      { line: 0, card: 2, flag: true, message: 'Card 3 repeats the key "茶" of card 1.' },
    ]);
  });

  it('G1: a key of two sides tells homographs apart, and joins its parts with a middle dot', () => {
    const homographs = deck({ key: ['Hanzi', 'Pinyin'] }, [card('OK', '行', 'xíng'), card('row', '行', 'háng')]);
    expect(validateDeck(homographs)).toEqual([]);
    expect(cardKey(homographs, homographs.cards[1])).toBe('行 · háng');
    const sameTwice = deck({ key: ['Hanzi', 'Pinyin'] }, [card('OK', '行', 'xíng'), card('all right', '行', 'xíng'), card('row', '行', '')]);
    expect(validateDeck(sameTwice).map((issue) => issue.message)).toEqual([
      'Card 2 repeats the key "行 · xíng" of card 1.',
      'Card 3 has an empty key (Hanzi, Pinyin).',
    ]);
  });

  it('S57: flags two directions with the same prompt and first revealed side', () => {
    const issues = validateDeck(
      deck({
        directions: [
          { prompt: 'Hanzi', reveal: ['English', 'Pinyin'] },
          { prompt: 'Hanzi', reveal: ['English'] },
        ],
      }),
    );
    expect(issues).toEqual([
      {
        line: 0,
        setting: 'directions',
        flag: true,
        message: 'Two directions start Hanzi>English; a prompt side and the first side it reveals may lead only one direction.',
      },
    ]);
  });

  it('G9: lets one prompt lead two directions that reveal different sides first', () => {
    expect(
      validateDeck(
        deck({
          directions: [
            { prompt: 'Hanzi', reveal: ['Pinyin'] },
            { prompt: 'Hanzi', reveal: ['English', 'Pinyin'] },
          ],
        }),
      ),
    ).toEqual([]);
  });

  it('flags a direction naming a missing side', () => {
    expect(validateDeck(deck({ directions: [{ prompt: 'English', reveal: ['Audio'] }] }))).toEqual([
      { line: 0, setting: 'directions', message: 'The direction English>Audio names Audio, which is not a side.' },
    ]);
  });

  it('flags a key or tags side that is not a side, and a key that is the tags side', () => {
    expect(validateDeck(deck({ key: ['Word'], tags: 'Labels' })).map((issue) => issue.message)).toEqual([
      'The tags side Labels is not a side.',
      'The key Word is not a side.',
    ]);
    expect(validateDeck(deck({ sides: ['English', 'Hanzi', 'Pinyin', 'Tags'], key: ['Tags'], tags: 'Tags' })).map((issue) => issue.message)).toEqual([
      'The key Tags is the tags side; a key must be a studied side.',
    ]);
  });

  it('Y3: one side-name rule, a blank deck name, and the separator', () => {
    const issues = validateDeck(deck({ deck: ' ', sides: ['English', 'Hanzi', 'Pinyin', 'English', 'Q:A', '#tag', 'Notes [1]', 'C#', ''] }));
    expect(issues.map((issue) => issue.message)).toEqual([
      'The deck has no name.',
      'The side English appears twice.',
      'The side name "Q:A" can\'t hold : > , ; | or a tab or line break, or start with #, " or \\.',
      'The side name "#tag" can\'t hold : > , ; | or a tab or line break, or start with #, " or \\.',
      'Side 9 has no name.',
    ]);
    const spaced = { ...deck({ sides: ['English word', 'Hanzi'], key: ['Hanzi'], directions: [{ prompt: 'Hanzi', reveal: ['English word'] }] }), table: { separator: ' ', html: false, headerLines: true } };
    expect(validateDeck(spaced).map((issue) => issue.message)).toEqual(['The side name "English word" holds the deck\'s separator.']);
  });
});

describe('flag', () => {
  it('marks only the issues that flag the deck, never one that refuses it', () => {
    const refusing = validateDeck(deck({ deck: ' ', sides: ['English', 'English'], key: ['Word'], tags: 'Labels', directions: [{ prompt: 'English', reveal: ['Audio'] }] }));
    expect(refusing.length).toBeGreaterThan(0);
    expect(refusing.every((issue) => issue.flag === undefined)).toBe(true);
    expect(validateDeck(deck({}, [card('a', '', 'x'), card('b', '茶', 'y'), card('c', '茶', 'z')])).every((issue) => issue.flag === true)).toBe(true);
  });

  it('refuses a deck that names no sides or no key side', () => {
    expect(validateDeck(deck({ sides: [], key: ['Hanzi'], directions: [] })).map((issue) => issue.message)).toContain('The deck names no sides.');
    expect(validateDeck(deck({ key: [] })).map((issue) => issue.message)).toEqual(['The deck names no key side.']);
  });
});

describe('studySides and cardKey', () => {
  it('leaves the tags side out of the studied sides', () => {
    const tagged = deck({ sides: ['English', 'Hanzi', 'Pinyin', 'Tags'], tags: 'Tags' });
    expect(studySides(tagged)).toEqual(['English', 'Hanzi', 'Pinyin']);
  });

  it('gives an empty key when any key side is empty', () => {
    const two = deck({ key: ['Hanzi', 'Pinyin'] });
    expect(cardKey(two, card('row', '行', ''))).toBe('');
  });

  it("reads a card's key from the key side", () => {
    expect(cardKey(deck(), card('tea', '茶', 'chá'))).toBe('茶');
  });
});
