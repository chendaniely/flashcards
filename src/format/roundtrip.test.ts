import { describe, expect, it } from 'vitest';
import { parseDeck, readsBack, writeDeck } from './deck';
import type { Deck } from './types';

function parse(text: string, fileName: string): Deck {
  const result = parseDeck(text, fileName);
  if (!result.ok) throw new Error(result.errors.map((error) => error.message).join('\n'));
  return result.deck;
}

/** S03's property: read(write(d)) is d, and writing it again changes nothing. */
function expectRoundTrip(deck: Deck, fileName: string): string {
  const written = writeDeck(deck);
  const reread = parse(written, fileName);
  expect(reread).toEqual(deck);
  expect(writeDeck(reread)).toBe(written);
  return written;
}

const HSK = [
  '#separator:Pipe',
  '#deck:HSK 1 · first words',
  '#key:Hanzi',
  '#tts:zh-CN',
  '#directions:Hanzi>English,Pinyin,Audio; English>Hanzi,Pinyin,Audio',
  '#columns:English|Hanzi|Pinyin|Audio|Example',
  'hello|你好|nǐ hǎo|tts:你好|你好！我叫小明。',
  '"to say ""hi"" | greet"|打招呼|dǎ zhāohu|tts:打招呼|"第一行',
  '第二行"',
  '"#1 fan"|粉丝|fěnsī||',
].join('\n');

const REACTIONS = [
  '---',
  'deck: Named reactions',
  'sides: [Name, Conditions, Steps, Reaction, Tags]',
  'tags: Tags',
  '---',
  'Name: Fischer esterification',
  '',
  'Steps:',
  '1. Protonate the carbonyl oxygen.',
  '2. The alcohol attacks the carbonyl carbon.',
  '',
  'Reaction: smiles:CC(=O)O.OCC>>CC(=O)OCC.O',
  '',
  'Tags: carbonyl esters',
  '',
  '---',
  'Name: Code side',
  '',
  'Steps:',
  '```python',
  'df.groupby("g").agg(n=("x", "size"))',
  '```',
  '',
  '---',
  'Name: Lines that look like structure',
  '',
  'Steps:',
  'A horizontal rule:',
  '\\---',
  '\\Conditions: a line that looks like a side',
  '\\\\Name: already escaped once',
  '',
  '---',
].join('\n');

describe('S03: any deck written, then read back', () => {
  it('a table deck with headers, quotes, a line break and a # first cell', () => {
    const written = expectRoundTrip(parse(HSK, 'hsk1.txt'), 'hsk1.txt');
    expect(written.split('\n').slice(0, 7)).toEqual([
      '#separator:Pipe',
      '#html:false',
      '#deck:HSK 1 · first words',
      '#columns:English|Hanzi|Pinyin|Audio|Example',
      '#key:Hanzi',
      '#tts:zh-CN',
      '#directions:Hanzi>English,Pinyin,Audio; English>Hanzi,Pinyin,Audio',
    ]);
    expect(written).toContain('"#1 fan"|粉丝|fěnsī||\n');
  });

  it('a plain CSV stays a plain CSV', () => {
    const written = expectRoundTrip(parse('Term,Meaning\nmean,"sum, divided by count"\n', 'stats.csv'), 'stats.csv');
    expect(written).toBe('Term,Meaning\nmean,"sum, divided by count"\n');
  });

  it('a block deck with tags, a multi-line side and a code block', () => {
    const written = expectRoundTrip(parse(REACTIONS, 'reactions.md'), 'reactions.md');
    expect(written.startsWith('---\ndeck: Named reactions\nsides: [Name, Conditions, Steps, Reaction, Tags]\nkey: Name\ntags: Tags\n---\nName: Fischer esterification\n\nSteps:\n1. Protonate')).toBe(true);
  });

  it('R6: a block value holding --- or a side-like line is escaped on write and comes back the same', () => {
    const deck = parse(REACTIONS, 'reactions.md');
    expect(deck.cards[2].values.Steps).toBe('A horizontal rule:\n---\nConditions: a line that looks like a side\n\\Name: already escaped once');
    const written = expectRoundTrip(deck, 'reactions.md');
    expect(written).toContain('A horizontal rule:\n\\---\n\\Conditions: a line that looks like a side\n\\\\Name: already escaped once\n');
    expect(readsBack(deck)).toEqual([]);
  });

  it('S58: a table deck with a tags side writes #tags column:N and reads the tags back', () => {
    const deck = parse('#columns:Front|Tags|Back\n#tags column:2\ncat|animals hsk1|māo\n', 'animals.txt');
    const written = expectRoundTrip(deck, 'animals.txt');
    expect(written).toContain('#tags column:2\n');
    expect(written).toContain('cat|animals hsk1|māo\n');
  });

  it('a deck written in the other format keeps its settings and cards', () => {
    const table = parse(HSK, 'hsk1.txt');
    const asBlocks = parse(writeDeck(table, 'blocks'), 'hsk1.md');
    expect(asBlocks.settings).toEqual(table.settings);
    expect(asBlocks.cards).toEqual(table.cards);
    const blocks = parse(REACTIONS, 'reactions.md');
    const asTable = parse(writeDeck(blocks, 'table'), 'reactions.txt');
    expect(asTable.settings).toEqual(blocks.settings);
    expect(asTable.cards).toEqual(blocks.cards);
  });

  it('tricky table values survive: separators, quotes, line breaks and a leading #', () => {
    const tricky = ['a|b', 'say "hi"', 'one\ntwo', '#tag', '""', 'tab\there', 'plain'];
    const deck: Deck = {
      format: 'table',
      settings: { deck: 'Tricky', sides: ['A', 'B'], key: ['A'], directions: [{ prompt: 'A', reveal: ['B'] }] },
      cards: tricky.map((value, index) => ({ values: { A: `${value} ${index}`.trim(), B: value }, tags: [] })),
      table: { separator: '|', html: false, headerLines: true },
    };
    expectRoundTrip(deck, 'tricky.txt');
    expectRoundTrip({ ...deck, table: { separator: '\t', html: false, headerLines: true } }, 'tricky.tsv');
  });

  it('G1: a key of several sides is written as #key:Hanzi,Pinyin and as a YAML list', () => {
    const table = parse('#columns:English|Hanzi|Pinyin\n#key:Hanzi,Pinyin\nOK|行|xíng\nrow|行|háng\n', 'hsk.txt');
    expect(expectRoundTrip(table, 'hsk.txt')).toContain('#key:Hanzi,Pinyin\n');
    const blocks = parse(writeDeck(table, 'blocks'), 'hsk.md');
    expect(writeDeck(blocks)).toContain('key: [Hanzi, Pinyin]\n');
    expectRoundTrip(blocks, 'hsk.md');
  });

  it('readsBack names a card and side that would not read back, and passes a good deck', () => {
    const deck = parse(HSK, 'hsk1.txt');
    expect(readsBack(deck)).toEqual([]);
    expect(readsBack(deck, 'blocks')).toEqual([]);
    const unclosed = parse(REACTIONS, 'reactions.md');
    unclosed.cards[0].values.Steps = '```python\nprint(1)';
    expect(readsBack(unclosed)).toEqual([
      { line: 0, message: expect.stringMatching(/^The deck doesn't read back: A code fence opened on line \d+ never closes\.$/) },
    ]);
  });

  it('readsBack names the setting that differs, the card and side that differ, and a changed card count', () => {
    const table = '#columns:A|B\none|two\n';
    const badTts = parse(table, 'a.txt');
    badTts.settings.tts = 'zh\nCN';
    expect(readsBack(badTts)).toEqual([{ line: 0, setting: 'tts', message: "The deck's tts setting doesn't read back the same." }]);
    const badTags = parse('#columns:A|B|T\n#tags column:3\none|two|x y\n', 'a.txt');
    badTags.cards[0].tags = ['a', 'b ', 'c'];
    expect(readsBack(badTags)).toEqual([{ line: 0, card: 0, message: "Card 1 (one): its T side doesn't read back the same." }]);
    const withEmpty = parse(table, 'a.txt');
    withEmpty.cards.push({ values: { A: '', B: '' }, tags: [] });
    expect(readsBack(withEmpty)).toEqual([{ line: 0, message: 'The deck reads back with 1 cards, not 2.' }]);
    expect(readsBack(withEmpty, 'blocks')).toEqual([{ line: 0, message: 'The deck reads back with 1 cards, not 2.' }]);
  });

  it("a hand-written deck may be tidied once; the writer's own output never changes", () => {
    const messy = '#columns:A|B\n\n\n  one  |  two  \n#deck:not a header here|x\n';
    const first = writeDeck(parse(messy, 'messy.txt'));
    expect(first).toBe('#separator:Pipe\n#html:false\n#deck:messy\n#columns:A|B\n#key:A\none|two\n"#deck:not a header here"|x\n');
    expect(writeDeck(parse(first, 'messy.txt'))).toBe(first);
  });
});
