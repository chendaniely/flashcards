import { describe, expect, it } from 'vitest';
import { checkRead, parseDeck, readDeck } from './deck';
import type { Deck, ParseResult } from './types';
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

describe('the issues a file can produce grow with the file, never its square (Phase 3 Task 6 review, S-I5)', () => {
  const issues = (read: ParseResult) => (read.ok ? [...read.warnings, ...read.flagged] : read.errors);
  const length = (read: ParseResult) => issues(read).reduce((sum, issue) => sum + issue.message.length, 0);

  it.each([2_000, 20_000])('a key that names one side %i times counts it once, and says so once', (n) => {
    const read = parseDeck(`#columns:a|b\n#key:${'a,'.repeat(n)}\n${'x|y\n'.repeat(n)}`, 'repeat.txt');
    expect(read.ok && read.deck.settings.key).toEqual(['a']);
    expect(read.ok && read.warnings).toEqual([{ line: 2, message: "Line 2: the key names a more than twice; each side counts once in a card's key." }]);
    expect(read.ok && read.flagged).toHaveLength(n - 1);
    expect(length(read)).toBeLessThan(60 * n);
  });

  it('a key that names a side twice reads as written, so a card keeps the key its progress is under (the Task 6 re-review, N1)', () => {
    const read = parseDeck('#columns:Hanzi|English\n#key:Hanzi,Hanzi\n行|to walk\n', 'twice.txt');
    expect(read.ok && read.deck.settings.key).toEqual(['Hanzi', 'Hanzi']);
    expect(read.ok && read.warnings).toEqual([]);
    if (read.ok) expect(cardKey(read.deck, read.deck.cards[0]!)).toBe('行 · 行');
  });

  it("a block deck's key list that names a side three times counts it once too", () => {
    const read = parseDeck('---\nsides: [Name, Steps]\nkey: [Name, Name, Name]\n---\nName: ester\nSteps: mix\n---\n', 'r.md');
    expect(read.ok && read.deck.settings.key).toEqual(['Name']);
    expect(read.ok && read.warnings).toEqual([{ line: 3, message: "Line 3: the key names Name more than twice; each side counts once in a card's key." }]);
  });

  it("an empty key quotes at most 40 characters of the key's side names, card after card", () => {
    const long = 'L'.repeat(50_000);
    const read = parseDeck(`#columns:${long}|b\n#key:${long}\n${'|y\n'.repeat(1_000)}`, 'long.txt');
    expect(read.ok && read.flagged[0]?.message).toBe(`Line 3: Card 1 has an empty key (${'L'.repeat(40)}…).`);
    expect(length(read)).toBeLessThan(100 * 1_000);
  });

  it('a repeated key quotes at most 40 characters of the key, card after card (the end council, reliability 1)', () => {
    const long = 'K'.repeat(10_000);
    const read = parseDeck(`#columns:a|b\n#key:a\n${`${long}|y\n`.repeat(1_000)}`, 'repeat.txt');
    expect(read.ok && read.flagged[0]?.message).toBe(`Line 4: Card 2 repeats the key "${'K'.repeat(40)}…" of card 1.`);
    expect(length(read)).toBeLessThan(100 * 1_000);
  });

  it('a direction naming missing sides names each once, quoting at most 40 characters of the direction', () => {
    const missing = Array.from({ length: 2_000 }, (_, i) => `z${i % 1_000}`);
    const read = parseDeck(`#columns:a|b\n#directions:a>${missing.join(',')}\nx|y\n`, 'dir.txt');
    const label = `a>${missing.join(',')}`;
    expect(read.ok).toBe(false);
    expect(issues(read)).toHaveLength(1_000);
    expect(issues(read)[0]?.message).toBe(`Line 2: The direction ${label.slice(0, 40)}… names z0, which is not a side.`);
    expect(length(read)).toBeLessThan(100 * 1_000);
  });
});

describe('parseDeck errors', () => {
  it('S05: a file with no side names gives a message with its line, in either format', () => {
    expect(parseDeck('#separator:Pipe\nhello|你好\n', 'hsk.txt')).toEqual({
      ok: false,
      errors: [{ line: 1, message: 'No side names: add a #columns: line naming the sides, or make the first row name them.' }],
    });
    expect(parseDeck('---\ndeck: Empty\n---\n', 'empty.md')).toEqual({
      ok: false,
      errors: [{ line: 1, message: 'No side names: add sides: [Side, Side] to the front matter.' }],
    });
  });

  it('goal F1: a table with no header lines whose first row names fewer than two sides is refused, saying to paste only the deck', () => {
    const one = 'Line 1 names one side, and a deck needs at least two. If you pasted it, paste only the deck itself.';
    expect(parseDeck('MIT License\n\nPermission is hereby granted, free of charge, to any person\n', 'LICENSE.txt')).toEqual({ ok: false, errors: [{ line: 1, message: one }] });
    expect(parseDeck('Here is the deck.\nhello|你好\n', 'pasted.txt')).toEqual({ ok: false, errors: [{ line: 1, message: one }] });
    expect(parseDeck('\n\nTerm\nmean\n', 'terms.csv')).toEqual({ ok: false, errors: [{ line: 3, message: one.replace('Line 1', 'Line 3') }] });
    // Two sides, or sides a #columns: line names, still read.
    expect(parseDeck('Term,Meaning\nmean,the average\n', 'terms.csv')).toMatchObject({ ok: true });
    expect(parseDeck('#columns:Term|Meaning\nmean|the average\n', 'terms.txt')).toMatchObject({ ok: true });
  });

  it('S05, G1: an empty or duplicate key flags the card on its line, and the deck is still read', () => {
    const text = '#columns:English|Hanzi\n#key:Hanzi\nhello|你好\ntea|\nthank you|谢谢\nhi|你好\n';
    const result = parseDeck(text, 'hsk.txt');
    expect(result).toMatchObject({ ok: true, warnings: [] });
    if (result.ok) {
      expect(result.deck.cards).toHaveLength(4);
      expect(result.flagged).toEqual([
        { line: 4, card: 1, flag: true, message: 'Line 4: Card 2 has an empty key (Hanzi).' },
        { line: 6, card: 3, flag: true, message: 'Line 6: Card 4 repeats the key "你好" of card 1.' },
      ]);
    }
  });

  it('S57: two directions with the same start flag the deck at the directions line, and it is still read', () => {
    const text = '---\nsides: [Hanzi, English, Pinyin]\ndirections:\n  - Hanzi>English\n  - Hanzi>English,Pinyin\n---\nHanzi: 茶\n\nEnglish: tea\n\nPinyin: chá\n';
    const result = parseDeck(text, 'hsk.md');
    expect(result).toMatchObject({ ok: true });
    if (result.ok) {
      expect(result.deck.cards).toHaveLength(1);
      expect(result.flagged).toEqual([
        {
          line: 3,
          setting: 'directions',
          flag: true,
          message: 'Line 3: Two directions start Hanzi>English; a prompt side and the first side it reveals may lead only one direction.',
        },
      ]);
    }
  });

  it('S57: the same clash in a table deck is flagged at the #directions line, and the deck is still read', () => {
    const text = '#columns:Hanzi|English|Pinyin\n#directions:Hanzi>English; Hanzi>English,Pinyin\n茶|tea|chá\n';
    const result = parseDeck(text, 'hsk.txt');
    expect(result).toMatchObject({ ok: true });
    if (result.ok) {
      expect(result.deck.cards).toHaveLength(1);
      expect(result.flagged).toEqual([
        {
          line: 2,
          setting: 'directions',
          flag: true,
          message: 'Line 2: Two directions start Hanzi>English; a prompt side and the first side it reveals may lead only one direction.',
        },
      ]);
    }
  });

  it('S05: a file whose extension holds no deck is refused by name', () => {
    expect(parseDeck('{}', 'decks/notes.json')).toEqual({
      ok: false,
      errors: [{ line: 0, message: "decks/notes.json isn't a deck file: decks end in .txt, .tsv, .csv or .md." }],
    });
  });

  it('passes a good deck through with its warnings, and readDeck plus checkRead is parseDeck', () => {
    const text = '#notetype:Basic\n#columns:Front|Back\ncat|māo\n';
    const result = parseDeck(text, 'animals.txt');
    expect(result).toMatchObject({ ok: true, flagged: [] });
    if (result.ok) {
      expect(result.deck.cards).toHaveLength(1);
      expect(result.warnings).toHaveLength(1);
    }
    expect(checkRead(readDeck(text, 'animals.txt'))).toEqual(result);
  });
});
