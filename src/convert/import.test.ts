// @vitest-environment node
import { strToU8, zipSync } from 'fflate';
import writeXlsxFile from 'write-excel-file/universal';
import { describe, expect, it, vi } from 'vitest';
import { parseDeck, writeDeck } from '../format';
import { readWork } from '../format/work';
import { writeAnkiText } from './anki-text';
import { BOM, writeCsv } from './csv';
import { readImport } from './import';
import { checkDeck, content, SAMPLE_NAME, SAMPLE_TABLE, sampleDeck } from './test-decks';
import { writeXlsx } from './xlsx';

const file = (body: BlobPart, name: string) => new File([body], name);
const csv = () => {
  const written = writeCsv(sampleDeck(), ',');
  if (!written.ok) throw new Error('the sample writes');
  return written.text;
};

describe('readImport', () => {
  it.each([
    ['a table .txt', () => file(SAMPLE_TABLE, 'vocab.txt'), 'vocab.txt'],
    ['a .csv', () => file(csv(), 'vocab.csv'), 'vocab.txt'],
    ['an .xlsx', async () => file((await writeXlsx(sampleDeck())).blob, `${SAMPLE_NAME}.xlsx`), 'hsk-1-first-words.txt'],
  ])('reads %s as one deck, its path from the file\'s own name', async (_, make, path) => {
    const read = await readImport(await make());
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.decks).toHaveLength(1);
    expect(read.decks[0]?.suggestedPath).toBe(path);
    expect(read.decks[0]?.media.size).toBe(0);
    if (read.decks[0]) expect(content(read.decks[0].deck)).toEqual(content(sampleDeck()));
  });

  it('reads a blocks .md and suggests a .md path', async () => {
    const md = '---\ndeck: Named reactions\nsides: [Name, Steps]\nkey: Name\n---\nName: Fischer esterification\n\nSteps: Protonate.\n\n---\n';
    const read = await readImport(file(md, 'reactions.md'));
    expect(read.ok && read.decks[0]?.suggestedPath).toBe('reactions.md');
  });

  it("sends Anki's text to the Anki reader, by its headers", async () => {
    const read = await readImport(file(writeAnkiText(checkDeck()).text, 'from-anki.txt'));
    expect(read.ok && read.decks[0]?.deck.cards[0]?.values).toEqual({ Front: '你好', Back: 'hello **friend**' });
  });

  describe("an Anki text file's paths (ruling R11)", () => {
    const hsk = () => ({ ...sampleDeck(), settings: { ...sampleDeck().settings, deck: 'HSK 1' } });

    it.each([
      ["this app's export", () => writeAnkiText(hsk()).text, 'chapter-3.anki.txt', 'HSK 1', 'chapter-3.txt'],
      ["Anki's own export", () => '#separator:tab\n#html:true\n#deck column:1\nChem\tester\t<b>R</b>COOR\n', 'From Anki.txt', 'Chem', 'from-anki.txt'],
    ])("keeps a file of one deck (%s) named after the file, without Export's .anki, its deck named as the file says", async (_, text, name, deck, path) => {
      const read = await readImport(file(text(), name));
      expect(read.ok && read.decks.map((d) => [d.deck.settings.deck, d.suggestedPath])).toEqual([[deck, path]]);
    });

    it('keeps each deck of a file of several decks named after its own Anki deck, as one file name names none of them', async () => {
      const read = await readImport(file('#separator:tab\n#html:false\n#deck column:1\nVerbs\t走\twalk\nNouns\t书\tbook\n', 'All Decks.txt'));
      expect(read.ok && read.decks.map((d) => [d.deck.settings.deck, d.suggestedPath])).toEqual([
        ['Verbs', 'verbs.txt'],
        ['Nouns', 'nouns.txt'],
      ]);
    });
  });

  describe("a deck file that says #html:true, or Anki's text (Task 5a's forward note)", () => {
    // docs/deck-format.md lets a table deck say #html:true: its values are Markdown either way.
    const CHEM = '#separator:Pipe\n#html:true\n#deck:Chem\n#columns:Term|Meaning\n#key:Term\nester|**R**COOR\n';
    const chem = () => {
      const read = parseDeck(CHEM, 'chem.txt');
      if (!read.ok) throw new Error(JSON.stringify(read.errors));
      return read.deck;
    };
    const asDeckFile =
      "chem.txt says #html:true, as Anki's text does, but was read as a deck file, its values as Markdown: only a file with Anki's own header lines, as Anki and this app write them (#separator:tab, #html:true), is read as HTML.";

    it('reads it as the deck file it is, and says so', async () => {
      const read = await readImport(file(CHEM, 'chem.txt'));
      expect(read.ok).toBe(true);
      if (!read.ok) return;
      expect(read.decks[0]?.deck.cards[0]?.values).toEqual({ Term: 'ester', Meaning: '**R**COOR' });
      expect(read.decks[0]?.warnings).toEqual([{ line: 0, message: asDeckFile }]);
    });

    it("tells the app's table writer (#separator:Tab) from its Anki writer (#separator:tab), each read back as the deck", async () => {
      const deck = chem();
      const table = writeDeck({ ...deck, table: { separator: '\t', html: true, headerLines: true } });
      const anki = writeAnkiText(deck).text;
      expect([table.split('\n').slice(0, 2), anki.split('\n').slice(0, 2)]).toEqual([
        ['#separator:Tab', '#html:true'],
        ['#separator:tab', '#html:true'],
      ]);
      const [fromTable, fromAnki] = await Promise.all([readImport(file(table, 'chem.txt')), readImport(file(anki, 'chem.txt'))]);
      expect(fromTable.ok && fromAnki.ok).toBe(true);
      if (!fromTable.ok || !fromAnki.ok || !fromTable.decks[0] || !fromAnki.decks[0]) return;
      expect(content(fromTable.decks[0].deck)).toEqual(content(deck));
      expect(content(fromAnki.decks[0].deck)).toEqual(content(deck));
      expect(fromTable.decks[0].warnings).toEqual([{ line: 0, message: asDeckFile }]);
      expect(fromAnki.decks[0].warnings).toEqual([]);
    });
  });

  describe("only Anki-shaped text reaches the Anki reader (Task 6's review, S-I6, P-3)", () => {
    it.each([
      ['a sheet whose first column is named #', '#,English,Hanzi\n1,hello,你好\n', 'rows.csv'],
      ['the same, tab-separated', '#\tEnglish\tHanzi\n1\thello\t你好\n', 'rows.tsv'],
      ['a #deck: line with no #columns', '#deck:HSK 1\nEnglish|Hanzi\nhello|你好\n', 'hsk.txt'],
      ["Anki's header lines with one this app and Anki don't know", '#separator:tab\n#html:true\n#colour:red\nester\tRCOOR\n', 'odd.txt'],
    ])("gives %s the table reader's result", async (_, text, name) => {
      expect(await readImport(file(text, name))).toEqual(parseDeck(text, name));
    });

    // The header lines Anki 26.9.4 writes for Notes in Plain Text (four of its 32 option sets, probed
    // with Anki's own exporter): #separator:tab, #html:, then the columns it was asked for.
    it.each([
      ['no options', '#separator:tab\n#html:false\nester\tRCOOR\n', 'anki', ['Field 1', 'Field 2'], 'RCOOR'],
      ['tags', '#separator:tab\n#html:false\n#tags column:3\nester\tRCOOR\tchem\n', 'anki', ['Field 1', 'Field 2', 'Tags'], 'RCOOR'],
      ['HTML and the deck', '#separator:tab\n#html:true\n#deck column:1\nChem\tester\t<b>R</b>COOR\n', 'Chem', ['Field 1', 'Field 2'], '**R**COOR'],
      [
        'every option',
        '#separator:tab\n#html:true\n#guid column:1\n#notetype column:2\n#deck column:3\n#tags column:6\nabc123\tBasic\tChem\tester\t<b>R</b>COOR\tchem\n',
        'Chem',
        ['Front', 'Back', 'Tags'],
        '**R**COOR',
      ],
    ])("sends Anki's own export (%s) to the Anki reader", async (_, text, deck, sides, second) => {
      const read = await readImport(file(text, 'anki.txt'));
      expect(read.ok).toBe(true);
      if (!read.ok || !read.decks[0]) return;
      const { settings, cards } = read.decks[0].deck;
      expect([settings.deck, settings.sides, cards[0]?.values[sides[1] ?? '']]).toEqual([deck, sides, second]);
    });

    it('sends a hand-written Anki file with a column header and no #columns to the Anki reader', async () => {
      const read = await readImport(file('#separator:Pipe\n#tags column:3\nester|RCOOR|chem\n', 'hand.txt'));
      expect(read.ok && read.decks[0]?.deck.settings.sides).toEqual(['Field 1', 'Field 2', 'Tags']);
    });
  });

  it('reads a headerless sheet as the same deck as the table reader does', async () => {
    const text = 'English,Hanzi\nhello,你好\nthanks,谢谢\n';
    const read = await readImport(file(text, 'Vocab.csv'));
    const table = parseDeck(text, 'Vocab.csv');
    expect(read.ok && table.ok).toBe(true);
    if (read.ok && table.ok && read.decks[0]) expect(content(read.decks[0].deck)).toEqual(content(table.deck));
  });

  it('reads what Excel saves: a mark, semicolons, CRLF and blank rows', async () => {
    const text = `${BOM}English;Hanzi;Pinyin\r\nhello;你好;nǐ hǎo\r\n;;\r\ntea;茶;"chá; a drink"\r\n;;\r\n`;
    const read = await readImport(file(text, 'Excel.csv'));
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.decks[0]?.deck.settings.sides).toEqual(['English', 'Hanzi', 'Pinyin']);
    expect(read.decks[0]?.deck.cards.map((c) => c.values)).toEqual([
      { English: 'hello', Hanzi: '你好', Pinyin: 'nǐ hǎo' },
      { English: 'tea', Hanzi: '茶', Pinyin: 'chá; a drink' },
    ]);
  });

  it("reads a deck CSV whose header lines Excel padded with commas", async () => {
    const padded = csv()
      .split('\n')
      .map((line) => (line.startsWith('#') ? `${line},,,,\r` : line))
      .join('\n');
    const read = await readImport(file(padded, `${SAMPLE_NAME}.csv`));
    expect(read.ok).toBe(true);
    if (read.ok && read.decks[0]) expect(content(read.decks[0].deck)).toEqual(content(sampleDeck()));
  });

  it('flags a duplicate key by its file line, counting a quoted line break', async () => {
    const read = await readImport(file('Hanzi,English\n你好,"hello\nthere"\n谢谢,thanks\n你好,hi\n', 'dup.csv'));
    expect(read.ok && read.decks[0]?.warnings).toEqual([{ line: 5, card: 2, flag: true, message: 'Line 5: Card 3 repeats the key "你好" of card 1.' }]);
  });

  it('refuses text that is not UTF-8, saying how to save it', async () => {
    const latin1 = new Uint8Array([0x45, 0x6e, 0x67, 0x6c, 0x69, 0x73, 0x68, 0x0a, 0x63, 0x61, 0x66, 0xe9, 0x0a]);
    expect(await readImport(file(latin1, 'old.csv'))).toEqual({
      ok: false,
      errors: [{ line: 0, message: 'old.csv isn\'t UTF-8 text. In Excel, save it as "CSV UTF-8 (Comma delimited)"; in other programs, choose the UTF-8 encoding.' }],
    });
  });

  it('refuses other files, listing what it reads', async () => {
    expect(await readImport(file('x', 'photo.jpg'))).toEqual({
      ok: false,
      errors: [{ line: 0, message: "photo.jpg isn't a file this app imports: choose a .txt, .md, .csv, .tsv, .xlsx file." }],
    });
  });

  it("refuses a review log, which is never a deck (docs/deck-format.md; the Phase 3 start council's goal fit 12)", async () => {
    expect(await readImport(file('2026-12-01T09:30:00.000Z\t你好\treview\tHanzi>English\tgood\n', 'ch3.reviews.tsv'))).toEqual({
      ok: false,
      errors: [{ line: 0, message: "ch3.reviews.tsv is a review log, not a deck: import it with its deck's Import in the Library, or as part of a progress file in Settings." }],
    });
  });

  it('refuses a file over 10 MB without reading it (the Phase 3 start council, reliability 1)', async () => {
    const arrayBuffer = vi.fn(() => Promise.resolve(new ArrayBuffer(0)));
    const big = { name: 'big.csv', size: 10_000_001, arrayBuffer } as unknown as File;
    expect(await readImport(big)).toEqual({ ok: false, errors: [{ line: 0, message: 'big.csv is 10.0 MB; Import reads files up to 10 MB. Split it into smaller decks.' }] });
    expect(arrayBuffer).not.toHaveBeenCalled();
  });

  it('reads 50,000 lines of text, and refuses one more before parsing it', async () => {
    const lines = (n: number) => ['Term,Meaning', ...Array.from({ length: n - 1 }, (_, i) => `word ${i},meaning ${i}`)].join('\n');
    const read = await readImport(file(lines(50_000), 'big.csv'));
    expect(read.ok && read.decks[0]?.deck.cards.length).toBe(49_999);
    expect(await readImport(file(lines(50_001), 'bigger.csv'))).toEqual({
      ok: false,
      errors: [{ line: 0, message: 'bigger.csv has 50001 lines; Import reads 50,000 at most. Split it into smaller decks.' }],
    });
  });

  it('counts lines as the readers split them, a lone \\r one break and \\r\\n one break (S-I3)', async () => {
    const rows = (n: number, end: string) => ['Term,Meaning', ...Array.from({ length: n - 1 }, (_, i) => `w${i},m`)].join(end) + end;
    readWork.cards = 0;
    expect(await readImport(file(rows(500_000, '\r'), 'mac.csv'))).toEqual({
      ok: false,
      errors: [{ line: 0, message: 'mac.csv has 500000 lines; Import reads 50,000 at most. Split it into smaller decks.' }],
    });
    expect(readWork.cards).toBe(0);
    const crlf = await readImport(file(rows(50_000, '\r\n'), 'windows.csv'));
    expect(crlf.ok && crlf.decks[0]?.deck.cards.length).toBe(49_999);
  });

  it('refuses a deck of more than 64 sides', async () => {
    const sides = Array.from({ length: 65 }, (_, i) => `S${i + 1}`);
    expect(await readImport(file(`${sides.join(',')}\n${sides.map((s) => s.toLowerCase()).join(',')}\n`, 'wide.csv'))).toEqual({
      ok: false,
      errors: [{ line: 0, message: 'wide has 65 sides; a deck from a file can have 64.' }],
    });
  });

  describe('the side cap, checked before any card is built (S-I1, P-4)', () => {
    const names = (n: number) => Array.from({ length: n }, (_, i) => `S${i + 1}`);
    const csvOf = (sides: number, rows: number) => `${[names(sides).join(','), ...Array.from({ length: rows }, (_, i) => `x${i}`)].join('\n')}\n`;
    const mdOf = (sides: number, cards: number) =>
      `---\nsides: [${names(sides).join(', ')}]\n---\n${Array.from({ length: cards }, (_, i) => `S1: x${i}\n---\n`).join('')}`;
    // The app's CSV saved as a workbook by a spreadsheet: its header lines are the first sheet's first rows.
    const xlsxOf = (sides: number, rows: number) => {
      const cell = (row: number, text: string) => `<row r="${row}"><c r="A${row}" t="inlineStr"><is><t>${text}</t></is></c></row>`;
      const sheet = [cell(1, '#separator:Pipe'), cell(2, `#columns:${names(sides).join('|')}`), ...Array.from({ length: rows }, (_, i) => cell(i + 3, `x${i}`))].join('');
      const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
      const rels = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
      return zipSync({
        'xl/workbook.xml': strToU8(`<workbook xmlns="${main}" xmlns:r="${rels}"><sheets><sheet name="cards" sheetId="1" r:id="rId1"/></sheets></workbook>`),
        'xl/_rels/workbook.xml.rels': strToU8(
          `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rels}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
        ),
        'xl/worksheets/sheet1.xml': strToU8(`<worksheet xmlns="${main}"><sheetData>${sheet}</sheetData></worksheet>`),
      });
    };
    const refused = (n: number) => ({ ok: false, errors: [{ line: 0, message: `wide has ${n} sides; a deck from a file can have 64.` }] });

    it.each([
      ['.csv', () => file(csvOf(65, 100), 'wide.csv')],
      ['.md', () => file(mdOf(65, 100), 'wide.md')],
      ['.xlsx', () => file(xlsxOf(65, 100), 'wide.xlsx')],
    ])('refuses a %s of 65 sides with no card built', async (_, make) => {
      readWork.cards = 0;
      expect(await readImport(make())).toEqual(refused(65));
      expect(readWork.cards).toBe(0);
    });

    it.each([
      ['.csv', () => file(csvOf(1_000, 49_999), 'wide.csv')],
      ['.md', () => file(mdOf(1_000, 20_000), 'wide.md')],
      ['.xlsx', () => file(xlsxOf(1_000, 5_000), 'wide.xlsx')],
    ])("refuses S-I1's %s of 1,000 sides and thousands of rows with no card built", async (_, make) => {
      readWork.cards = 0;
      expect(await readImport(make())).toEqual(refused(1_000));
      expect(readWork.cards).toBe(0);
    });

    it('reads a deck of 64 sides', async () => {
      const read = await readImport(file(csvOf(64, 3), 'wide.csv'));
      expect(read.ok && read.decks[0]?.deck.settings.sides).toEqual(names(64));
    });
  });

  // Every card keeps its side names, and every deck its name: a 33 KB file with one 100,000-character
  // side name over 2,000 rows made a 200 MB record (wave 4b's reviews, S-I2 and P-I2).
  describe('the name cap, checked before any card is built', () => {
    const LONG = 'S'.repeat(100_000);
    const rows = (n: number, separator: string) => Array.from({ length: n }, (_, i) => `w${i}${separator}m${i}`);
    const xlsxOf = async (sheets: { sheet: string; data: string[][] }[]) => file((await writeXlsxFile(sheets as Parameters<typeof writeXlsxFile>[0]).toBlob()) as Blob, 'long.xlsx');
    const said = (what: string, length: number) => `${what} has ${length.toLocaleString('en')} characters; a name in a deck from a file can have 200. Shorten it, then import it again.`;

    it.each([
      ['a .csv side name', () => file(`${LONG},Meaning\n${rows(2_000, ',').join('\n')}\n`, 'long.csv'), "Side 1's name"],
      ['a .txt #deck: name', () => file(`#deck:${LONG}\n#columns:Term|Meaning\n${rows(2_000, '|').join('\n')}\n`, 'long.txt'), "The deck's name"],
      ['a .md side name', () => file(`---\nsides: [Term, ${LONG}]\n---\n${'Term: x\n---\n'.repeat(2_000)}`, 'long.md'), "Side 2's name"],
      ['a .md deck name', () => file(`---\ndeck: ${LONG}\nsides: [Term, Meaning]\n---\n${'Term: x\n---\n'.repeat(2_000)}`, 'long.md'), "The deck's name"],
      ['an .xlsx header', () => xlsxOf([{ sheet: 'cards', data: [[LONG, 'Meaning'], ...rows(2_000, '\t').map((r) => r.split('\t'))] }]), "Side 1's name"],
      [
        "an .xlsx settings sheet's deck",
        () => xlsxOf([{ sheet: 'cards', data: [['Term', 'Meaning'], ...rows(2_000, '\t').map((r) => r.split('\t'))] }, { sheet: 'settings', data: [['deck', LONG]] }]),
        "The deck's name",
      ],
      ['an Anki #columns: name', () => file(['#separator:tab', '#html:true', `#columns:${LONG}\tMeaning`, ...rows(2_000, '\t'), ''].join('\n'), 'long.txt'), "Field 1's name"],
      ['an Anki #deck: name', () => file(['#separator:tab', '#html:false', `#deck:${LONG}`, ...rows(2_000, '\t'), ''].join('\n'), 'long.txt'), "The #deck: line's deck name"],
      ['an Anki #notetype: name', () => file(['#separator:tab', '#html:false', `#notetype:${LONG}`, ...rows(2_000, '\t'), ''].join('\n'), 'long.txt'), "The #notetype: line's note type"],
      ['an Anki deck column', () => file(['#separator:tab', '#html:false', '#deck column:1', `${LONG}\tw\tm`, ...rows(2_000, '\t').map((r) => `d\t${r}`), ''].join('\n'), 'long.txt'), "Line 4's deck name"],
    ])('refuses %s of 100,000 characters, with no card built', async (_, make, what) => {
      readWork.cards = 0;
      expect(await readImport(await make())).toEqual({ ok: false, errors: [{ line: 0, message: said(what, 100_000) }] });
      expect(readWork.cards).toBe(0);
    });

    it('reads names of 200 characters', async () => {
      const name = 'N'.repeat(200);
      const read = await readImport(file(`#deck:${name}\n#columns:${name}|Meaning\nw|m\n`, 'names.txt'));
      expect(read.ok && [read.decks[0]?.deck.settings.deck, read.decks[0]?.deck.settings.sides]).toEqual([name, [name, 'Meaning']]);
    });
  });

  it('turns an error a reader throws into a message', async () => {
    const broken = { name: 'deck.txt', size: 10, arrayBuffer: () => Promise.reject(new Error('the disk went away')) } as unknown as File;
    expect(await readImport(broken)).toEqual({
      ok: false,
      errors: [{ line: 0, message: "deck.txt couldn't be read: the disk went away" }],
    });
  });
});
