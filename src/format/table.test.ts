import { describe, expect, it } from 'vitest';
import { deckFromRows, isHeaderLine, newTableLayout, PADDING, readRows, readTable } from './table';
import { validateDeck } from './validate';

const HSK = [
  '#separator:Pipe',
  '#html:false',
  '#deck:HSK 1 · first words',
  '#key:Hanzi,Pinyin',
  '#tts:zh-CN',
  '#directions:Hanzi>English,Pinyin,Audio; English>Hanzi,Pinyin,Audio',
  '#columns:English|Hanzi|Pinyin|Audio|Example',
  'hello|你好|nǐ hǎo|tts:你好|你好！我叫小明。',
  '"to say ""hi"" | greet"|"打招呼"|dǎ zhāohu|tts:打招呼|"第一行',
  '第二行"',
  'tea|茶|chá|tts:茶|',
].join('\n');

function read(text: string, fileName: string) {
  const result = readTable(text, fileName);
  if (!result.ok) throw new Error(result.errors.map((error) => error.message).join('\n'));
  return result;
}

describe('readTable', () => {
  it('S01: reads Anki headers, the app headers and every side of every card', () => {
    const { deck, lines } = read(HSK, 'hsk1.txt');
    expect(deck.format).toBe('table');
    expect(deck.settings).toEqual({
      deck: 'HSK 1 · first words',
      sides: ['English', 'Hanzi', 'Pinyin', 'Audio', 'Example'],
      key: ['Hanzi', 'Pinyin'],
      tts: 'zh-CN',
      directions: [
        { prompt: 'Hanzi', reveal: ['English', 'Pinyin', 'Audio'] },
        { prompt: 'English', reveal: ['Hanzi', 'Pinyin', 'Audio'] },
      ],
    });
    expect(deck.table).toEqual({ separator: '|', html: false, headerLines: true });
    expect(deck.cards).toHaveLength(3);
    for (const card of deck.cards) {
      expect(Object.keys(card.values)).toEqual(['English', 'Hanzi', 'Pinyin', 'Audio', 'Example']);
    }
    expect(lines.cards).toEqual([8, 9, 11]);
  });

  it('S01: a quoted cell keeps the separator, a doubled quote and a line break', () => {
    const { deck } = read(HSK, 'hsk1.txt');
    expect(deck.cards[1].values.English).toBe('to say "hi" | greet');
    expect(deck.cards[1].values.Example).toBe('第一行\n第二行');
    expect(deck.cards[2].values.Example).toBe('');
  });

  it('S04: a CSV whose first row names the sides is a deck named after the file, keyed on the first side', () => {
    const { deck, lines } = read('\uFEFFTerm,Meaning\r\nmean,"the sum, divided by the count"\r\nmedian,the middle value\r\n', 'stats/week-1.csv');
    expect(deck.settings).toEqual({
      deck: 'week-1',
      sides: ['Term', 'Meaning'],
      key: ['Term'],
      directions: [{ prompt: 'Term', reveal: ['Meaning'] }],
    });
    expect(deck.table).toEqual({ separator: ',', html: false, headerLines: false });
    expect(deck.cards.map((card) => card.values)).toEqual([
      { Term: 'mean', Meaning: 'the sum, divided by the count' },
      { Term: 'median', Meaning: 'the middle value' },
    ]);
    expect(lines.cards).toEqual([2, 3]);
  });

  it('S04: a TSV uses tabs, and a .txt without #separator finds its separator in the first row', () => {
    expect(read('Front\tBack\ncat\tmāo\n', 'animals.tsv').deck.table?.separator).toBe('\t');
    expect(read('#columns:Front;Back\ncat;māo\n', 'animals.txt').deck.table?.separator).toBe(';');
  });

  it('S58: the tags column becomes each card\'s tags and is never a studied value', () => {
    const { deck } = read('#separator:Tab\n#columns:Front\tBack\tTags\n#tags column:3\ncat\tmāo\tanimals hsk1\n', 'animals.txt');
    expect(deck.settings.tags).toBe('Tags');
    expect(deck.settings.directions).toEqual([{ prompt: 'Front', reveal: ['Back'] }]);
    expect(deck.cards[0]).toEqual({ values: { Front: 'cat', Back: 'māo' }, tags: ['animals', 'hsk1'] });
  });

  it("Y1: reads a spreadsheet's CSV: semicolons where commas are decimals, padded # lines, empty rows", () => {
    const { deck } = read('#deck:Week 1;;;\r\n#columns:Term;Meaning;;\r\nmean;"sum; divided"\r\n;;\r\nmode;most common\r\n', 'stats.csv');
    expect(deck.settings.deck).toBe('Week 1');
    expect(deck.settings.sides).toEqual(['Term', 'Meaning']);
    expect(deck.table?.separator).toBe(';');
    expect(deck.cards.map((card) => card.values.Term)).toEqual(['mean', 'mode']);
    expect(deck.cards[0].values.Meaning).toBe('sum; divided');
  });

  it('Y1: a one-character #separator (comma, semicolon, tab) is the separator, not padding', () => {
    expect(read('#separator:;\n#columns:A;B\none;two\n', 'x.txt').deck.table?.separator).toBe(';');
    expect(read('#separator:,\n#columns:A,B\none,two\n', 'x.txt').deck.table?.separator).toBe(',');
    const tab = read('#separator:\t\n#columns:A\tB\none\ttwo\n', 'x.txt');
    expect(tab.deck.table?.separator).toBe('\t');
    expect(tab.deck.cards[0].values).toEqual({ A: 'one', B: 'two' });
  });

  it('Y1: trims a header line\'s padding in time linear in the line (Phase 3 Task 6 review, S-I4)', () => {
    // A match starts only where a run of separators starts, so no run is scanned twice: /[,;\t]+$/
    // retried a run from each of its characters, and an 80 KB #deck: line froze the tab for 13 s.
    expect(PADDING.source).toBe('(?<![,;\\t])[,;\\t]+$');
    expect(read(`#columns:a|b\n#deck:${','.repeat(80_000)}x\nfoo|bar\n`, 'x.txt').deck.settings.deck).toBe(`${','.repeat(80_000)}x`);
    expect(read(`#columns:a|b\n#deck:HSK${',;\t'.repeat(300_000)}\nfoo|bar\n`, 'x.txt').deck.settings.deck).toBe('HSK');
    expect(isHeaderLine(`#deck:${','.repeat(80_000)}x`)).toBe(true);
  });

  it('S64: a key of two sides keeps 行 xíng and 行 háng as two cards, with nothing flagged', () => {
    const { deck } = read('#key:Hanzi,Pinyin\n#columns:Hanzi|Pinyin|English\n行|xíng|to walk\n行|háng|a row\n', 'xing.txt');
    expect(deck.cards).toHaveLength(2);
    expect(validateDeck(deck)).toEqual([]);
  });

  it('a row with fewer cells than sides leaves the rest empty', () => {
    const { deck } = read('#columns:A|B|C\none|two\n', 'x.txt');
    expect(deck.cards[0].values).toEqual({ A: 'one', B: 'two', C: '' });
  });

  it('an explicit #separator wins over the .csv default', () => {
    const { deck } = read('#separator:Pipe\n#columns:A|B\none|two,three\n', 'x.csv');
    expect(deck.table?.separator).toBe('|');
    expect(deck.cards[0].values.B).toBe('two,three');
  });

  it("refuses a #separator that isn't one, with its line", () => {
    expect(readTable('#separator:Dash\n#columns:A|B\none|two\n', 'x.txt')).toEqual({
      ok: false,
      errors: [{ line: 1, message: 'Line 1: "Dash" isn\'t a separator; use Pipe, Tab, Comma, Semicolon, Colon, Space or one character.' }],
    });
  });

  it('reports a row with more cells than sides, with its line', () => {
    expect(readTable('#columns:A|B\none|two|three\n', 'x.txt')).toEqual({
      ok: false,
      errors: [{ line: 2, message: 'Line 2 has 3 cells, but there are 2 sides.' }],
    });
  });

  it('reports a quoted cell that never closes, and an unknown header as a warning', () => {
    expect(readTable('#columns:A|B\n"one|two\n', 'x.txt')).toEqual({
      ok: false,
      errors: [{ line: 2, message: 'Line 2 opens a quoted cell that never closes.' }],
    });
    const result = read('#notetype:Basic\n#columns:A|B\none|two\n', 'x.txt');
    expect(result.warnings).toEqual([
      { line: 1, message: "Line 1: #notetype isn't a header this app reads; it is left out when the deck is saved." },
    ]);
  });
});

describe('readRows and deckFromRows: the one table reader for spreadsheets and Anki text', () => {
  it('readRows splits quoted cells over lines, trims them, and skips blank and all-empty rows', () => {
    expect(readRows('a|"b\nc"\n\n | \n# not special|x\n', '|')).toEqual({
      cells: [
        ['a', 'b\nc'],
        ['# not special', 'x'],
      ],
      lines: [1, 5],
    });
  });

  it('deckFromRows builds a deck from header values and cells, with rows as lines', () => {
    const result = deckFromRows({ deck: 'Animals', key: 'Hanzi,Pinyin', columns: 'English|Hanzi|Pinyin' }, [['cat', '猫', 'māo'], ['', '', ''], ['dog ', ' 狗', 'gǒu']], 'animals.xlsx');
    expect(result).toMatchObject({ ok: true, lines: { cards: [1, 3] } });
    if (result.ok) {
      expect(result.deck.settings).toMatchObject({ deck: 'Animals', sides: ['English', 'Hanzi', 'Pinyin'], key: ['Hanzi', 'Pinyin'] });
      expect(result.deck.cards[1].values).toEqual({ English: 'dog', Hanzi: '狗', Pinyin: 'gǒu' });
    }
  });

  it('deckFromRows reads the first row as the side names when no columns are given, other settings or not', () => {
    const result = deckFromRows({}, [['Front', 'Back'], ['cat', 'māo']], 'sheet.xlsx');
    expect(result).toMatchObject({ ok: true, deck: { settings: { deck: 'sheet', sides: ['Front', 'Back'], key: ['Front'] } } });
    const named = deckFromRows({ deck: 'X' }, [['Hanzi', 'English'], [], ['你好', 'hello']], 'x.xlsx');
    expect(named).toMatchObject({ ok: true, deck: { settings: { deck: 'X', sides: ['Hanzi', 'English'] } }, lines: { cards: [3] } });
  });

  it('isHeaderLine: a #name:value line with a name this format reads, in any case; not a Markdown heading', () => {
    for (const line of ['#columns:A|B', '#Deck: HSK 1', '#tags column:3', '#separator:Comma,,']) expect(isHeaderLine(line)).toBe(true);
    for (const line of ['## Note: your deck', '### Sheet 1: vocabulary', '#notetype:Basic', 'columns:A|B', '---']) expect(isHeaderLine(line)).toBe(false);
  });

  it('newTableLayout picks the separator from the file name', () => {
    expect(newTableLayout('a.tsv').separator).toBe('\t');
    expect(newTableLayout('a.csv').separator).toBe(',');
    expect(newTableLayout('a.txt')).toEqual({ separator: '|', html: false, headerLines: true });
  });
});
