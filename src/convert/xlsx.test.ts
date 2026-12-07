// @vitest-environment node
import { readFileSync } from 'node:fs';
import { strToU8, unzipSync, zipSync } from 'fflate';
import readXlsxFile, { readSheet } from 'read-excel-file/universal';
import writeXlsxFile from 'write-excel-file/universal';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { content, SAMPLE_NAME, sampleDeck } from './test-decks';
import { columnLetter, readXlsx, scanSheet, writeXlsx } from './xlsx';

// The library, spied on: a refusal "before anything is parsed" is proved by its never being called.
vi.mock('read-excel-file/universal', async (importOriginal) => {
  const actual = await importOriginal<typeof import('read-excel-file/universal')>();
  return { ...actual, default: vi.fn(actual.default), readSheet: vi.fn(actual.readSheet) };
});
const libraryCalls = () => vi.mocked(readXlsxFile).mock.calls.length + vi.mocked(readSheet).mock.calls.length;
beforeEach(() => vi.clearAllMocks());

const workbook = async (sheets: { sheet: string; data: unknown[][] }[]) =>
  (await writeXlsxFile(sheets as Parameters<typeof writeXlsxFile>[0]).toBlob()).arrayBuffer();

/** A workbook zipped from XML text, as another program wrote it. */
function zipped(parts: Record<string, string | Uint8Array>): ArrayBuffer {
  const zip = zipSync(Object.fromEntries(Object.entries(parts).map(([path, part]) => [path, typeof part === 'string' ? strToU8(part) : part])));
  return zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.byteLength) as ArrayBuffer;
}

const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const RELS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
/** One sheet named "cards", its XML given: the parts the reader needs and nothing else. */
const RELATIONSHIP = `<Relationship Id="rId1" Type="${RELS}/worksheet" Target="worksheets/sheet1.xml"/>`;
const oneSheet = (sheetData: string, relationship = RELATIONSHIP, sheetName = 'cards') =>
  zipped({
    'xl/workbook.xml': `<workbook xmlns="${MAIN}" xmlns:r="${RELS}"><sheets><sheet name="${sheetName}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relationship}</Relationships>`,
    'xl/worksheets/sheet1.xml': `<worksheet xmlns="${MAIN}"><sheetData>${sheetData}</sheetData></worksheet>`,
  });
const inline = (ref: string, text: string) => `<c r="${ref}" t="inlineStr"><is><t>${text}</t></is></c>`;

/** The XML parts LibreOffice 26.8 wrote when it opened the app's CSV of the sample deck (writeCsv) with its
 * default CSV settings and saved it as .xlsx; the parts read-excel-file needs, as LibreOffice wrote them. */
const libreOffice = () =>
  zipped(
    Object.fromEntries(
      (
        [
          ['xl/workbook.xml', 'workbook.xml'],
          ['xl/_rels/workbook.xml.rels', 'workbook.xml.rels'],
          ['xl/styles.xml', 'styles.xml'],
          ['xl/sharedStrings.xml', 'sharedStrings.xml'],
          ['xl/worksheets/sheet1.xml', 'sheet1.xml'],
        ] as const
      ).map(([path, file]) => [path, readFileSync(new URL(`./fixtures/libreoffice/${file}`, import.meta.url))]),
    ),
  );

describe('readXlsx', () => {
  it('reads cards on sheet 1 and settings on sheet 2 as the same deck as its table form (S28)', async () => {
    const bytes = await workbook([
      {
        sheet: 'Cards',
        data: [
          ['English', 'Hanzi', 'Pinyin', 'Example', 'Tags'],
          ['hello', '你好', 'nǐ hǎo', '你好！我叫小明。\n(a second line)', 'greeting hsk1'],
          ['thanks', '谢谢', 'xièxie', 'He said "thanks" | twice', 'hsk1'],
          ['#hashtag', '井号', 'jǐng hào', '=SUM(A1:A3) @dataclass', null],
        ],
      },
      {
        sheet: 'settings',
        data: [
          ['setting', 'value'],
          ['deck', SAMPLE_NAME],
          ['key', 'Hanzi'],
          ['tts', 'zh-CN'],
          ['directions', 'Hanzi>English,Pinyin; English>Hanzi,Pinyin'],
          ['tags', 'Tags'],
        ],
      },
    ]);
    const read = await readXlsx(bytes, 'vocab.xlsx');
    expect(read.ok).toBe(true);
    if (read.ok) expect(content(read.deck)).toEqual(content(sampleDeck()));
  });

  it("reads the app's CSV as LibreOffice saved it: its header lines from the first rows, and the formula it made named (S28)", async () => {
    const read = await readXlsx(libreOffice(), 'hsk-1-first-words.xlsx');
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    // LibreOffice read "=SUM(A1:A3) @dataclass" as a formula, which fails: its cell is an error.
    const lost = structuredClone(sampleDeck());
    const third = lost.cards[2];
    if (third) third.values.Example = '';
    expect(content(read.deck)).toEqual(content(lost));
    expect(read.warnings.map((w) => w.message)).toEqual(['The sheet "hsk-1-first-words" holds errors (D11), each read as empty.']);
  });

  it('reads a hand-made sheet: numbers as written, dates as YYYY-MM-DD, blank rows and columns skipped', async () => {
    const bytes = await workbook([
      {
        sheet: 'Sheet1',
        data: [
          ['Term', 'Chapter', 'Due', 'Done', null],
          ['ester', 3, { value: new Date(Date.UTC(2026, 0, 2)), type: Date, format: 'yyyy-mm-dd' }, true, null],
          [null, null, null, null, null],
          ['amide', 4.5, null, false, null],
        ],
      },
    ]);
    const read = await readXlsx(bytes, 'Organic.xlsx');
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.deck.settings.deck).toBe('Organic');
    expect(read.deck.settings.sides).toEqual(['Term', 'Chapter', 'Due', 'Done']);
    expect(read.deck.cards.map((c) => c.values)).toEqual([
      { Term: 'ester', Chapter: '3', Due: '2026-01-02', Done: 'TRUE' },
      { Term: 'amide', Chapter: '4.5', Due: '', Done: 'FALSE' },
    ]);
  });

  it('reads a formula as the value it last showed, and names it (spec M2)', async () => {
    const read = await readXlsx(oneSheet(`<row r="1">${inline('A1', 'Term')}${inline('B1', 'Sum')}</row><row r="2">${inline('A2', 'two')}<c r="B2"><f>1+1</f><v>2</v></c></row>`), 'f.xlsx');
    expect(read.ok && read.deck.cards.map((c) => c.values)).toEqual([{ Term: 'two', Sum: '2' }]);
    expect(read.ok && read.warnings.map((w) => w.message)).toEqual(['The sheet "cards" holds formulas (B2), each read as the value it last showed, or as empty if it never ran.']);
  });

  it('names the sheets it leaves out, and the formulas it reads as values (the Phase 3 start council, reliability 10)', async () => {
    const bytes = await workbook([
      { sheet: 'Chapter 1', data: [['Hanzi', 'English'], ['你好', 'hello'], [{ value: 'LOWER("HI")', type: 'Formula' }, 'hi']] },
      { sheet: 'Chapter 2', data: [['Hanzi', 'English'], ['谢谢', 'thanks']] },
      { sheet: 'Chapter 3', data: [['Hanzi', 'English'], ['茶', 'tea']] },
    ]);
    const read = await readXlsx(bytes, 'chapters.xlsx');
    expect(read.ok && read.warnings.map((w) => w.message)).toEqual([
      'A workbook holds one deck, on its first sheet, so these sheets were left out: "Chapter 2", "Chapter 3".',
      'The sheet "Chapter 1" holds formulas (A3), each read as the value it last showed, or as empty if it never ran.',
    ]);
  });

  it('flags a duplicate key by its sheet row, counting blank rows, and still reads the deck', async () => {
    const bytes = await workbook([
      { sheet: 'cards', data: [['Hanzi', 'English'], ['你好', 'hello'], [null, null], ['谢谢', 'thanks'], ['你好', 'hi']] },
    ]);
    const read = await readXlsx(bytes, 'dup.xlsx');
    expect(read.ok && read.flagged).toEqual([{ line: 5, card: 2, flag: true, message: 'Row 5: Card 3 repeats the key "你好" of card 1.' }]);
  });

  it('refuses a column with values but no side name, naming its letter and row', async () => {
    const bytes = await workbook([{ sheet: 'cards', data: [['Hanzi', null, 'English'], ['你好', 'stray', 'hello']] }]);
    expect(await readXlsx(bytes, 'gap.xlsx')).toEqual({
      ok: false,
      errors: [{ line: 2, message: 'Row 2: column B has values but no side name in its first row.' }],
    });
  });

  it('warns about an unknown setting, and refuses a file that is not a workbook', async () => {
    const bytes = await workbook([
      { sheet: 'cards', data: [['Hanzi', 'English'], ['你好', 'hello']] },
      { sheet: 'Settings', data: [['setting', 'value'], ['colour', 'red']] },
    ]);
    const read = await readXlsx(bytes, 'x.xlsx');
    expect(read.ok && read.warnings).toEqual([
      { line: 0, message: "The settings sheet's row 2 names colour, which isn't a setting; it was ignored." },
    ]);
    const junk = await readXlsx(new TextEncoder().encode('not a zip').buffer as ArrayBuffer, 'junk.xlsx');
    expect(junk.ok).toBe(false);
    if (!junk.ok) expect(junk.errors[0]?.message).toMatch(/^junk\.xlsx isn't an \.xlsx workbook this app can read/);
  });
});

describe('readXlsx on a huge or hostile workbook (the Phase 3 start council, reliability 1–3)', () => {
  it('reads a sheet that uses 50,000 rows, the most a deck may', async () => {
    const rows = [`<row r="1">${inline('A1', 'Term')}${inline('B1', 'Meaning')}</row>`];
    for (let r = 2; r <= 50_000; r += 1) rows.push(`<row r="${r}">${inline(`A${r}`, `word ${r}`)}${inline(`B${r}`, `${r}`)}</row>`);
    const read = await readXlsx(oneSheet(rows.join('')), 'big.xlsx');
    expect(read.ok && read.deck.cards.length).toBe(49_999);
    expect(read.ok && read.deck.cards.at(-1)?.values).toEqual({ Term: 'word 50000', Meaning: '50000' });
  });

  it('refuses, unread, a sheet with one value past row 50,000 or column BL', async () => {
    const header = `<row r="1">${inline('A1', 'Term')}${inline('B1', 'Meaning')}</row><row r="2">${inline('A2', 'ester')}${inline('B2', 'RCOOR')}</row>`;
    const far = await readXlsx(oneSheet(`${header}<row r="3"><c r="XFD3"><v>1</v></c></row>`), 'wide.xlsx');
    expect(far).toEqual({
      ok: false,
      errors: [{ line: 0, message: 'The sheet "cards" uses 3 rows and 16384 columns; a deck\'s sheet can use 50,000 rows and 64 columns (A to BL). Delete what lies past them, such as a stray value far down or to the right, and import it again.' }],
    });
    const deep = await readXlsx(oneSheet(`${header}<row r="1048576"><c r="A1048576"><v>1</v></c></row>`), 'deep.xlsx');
    expect(deep.ok || deep.errors[0]?.message).toMatch(/^The sheet "cards" uses 1048576 rows and 2 columns;/);
    expect(libraryCalls()).toBe(0);
  });

  // The scan reads a sheet the way read-excel-file does, so nothing the library accepts gets past it
  // (the Task 1 reviews, standards I1): each of these once passed the caps and was then parsed.
  const HEADER = `<row r="1">${inline('A1', 'Term')}${inline('B1', 'Meaning')}</row><row r="2">${inline('A2', 'ester')}${inline('B2', 'RCOOR')}</row>`;
  const CAP = /^The sheet "cards" uses (\d+) rows and (\d+) columns; a deck's sheet can use 50,000 rows and 64 columns/;
  const UNREADABLE = /^[\w.]+ isn't an \.xlsx workbook this app can read \(/;
  it.each([
    ['single-quoted attributes', `${HEADER}<row r='3'><c r='XFD3'><v>1</v></c></row>`, RELATIONSHIP, CAP],
    ['prefixed tags', `${HEADER}<x:row r="3"><x:c r="XFD3"><x:v>1</x:v></x:c></x:row>`, RELATIONSHIP, CAP],
    [
      'single-quoted relationships',
      `${HEADER}<row r="3"><c r="XFD3"><v>1</v></c></row>`,
      `<Relationship Id='rId1' Type='${RELS}/worksheet' Target='worksheets/sheet1.xml'/>`,
      CAP,
    ],
    ['an empty row far down', `${HEADER}<row r="1000000"/>`, RELATIONSHIP, CAP],
    ['a cell address with a character reference', `${HEADER}<row r="3"><c r="&#88;FD3"><v>1</v></c></row>`, RELATIONSHIP, UNREADABLE],
    ['a lowercase cell address', `${HEADER}<row r="3"><c r="xfd3"><v>1</v></c></row>`, RELATIONSHIP, UNREADABLE],
    ['a four-letter column', `${HEADER}<row r="3"><c r="AAAA3"><v>1</v></c></row>`, RELATIONSHIP, UNREADABLE],
    ['a row number that is not a number', `${HEADER}<row r="1e9"/>`, RELATIONSHIP, UNREADABLE],
    ['a sheet its relationships do not place', HEADER, `<Relationship Id="rId9" Type="${RELS}/worksheet" Target="worksheets/sheet1.xml"/>`, UNREADABLE],
    ['a sheet part the zip lacks', HEADER, `<Relationship Id="rId1" Type="${RELS}/worksheet" Target="worksheets/missing.xml"/>`, UNREADABLE],
    [
      'a relationship Id with an _xHHHH_ escape, which the library does not decode',
      HEADER,
      `<Relationship Id="rId_x0031_" Type="${RELS}/worksheet" Target="worksheets/sheet1.xml"/>`,
      UNREADABLE,
    ],
    [
      'two relationship Ids that are one once decoded',
      HEADER,
      `${RELATIONSHIP}<Relationship Id="rId&#49;" Type="${RELS}/worksheet" Target="worksheets/other.xml"/>`,
      UNREADABLE,
    ],
    ['a relationship Target with an _xHHHH_ escape', HEADER, `<Relationship Id="rId1" Type="${RELS}/worksheet" Target="worksheets/sheet_x0031_.xml"/>`, UNREADABLE],
    ['unclosed cells', `${HEADER}<row r="3">${'<c r="A3">'.repeat(2)}`, RELATIONSHIP, UNREADABLE],
  ])('refuses, with the library never called, %s', async (_name, sheetData, relationship, sentence) => {
    const read = await readXlsx(oneSheet(sheetData, relationship), 'hostile.xlsx');
    expect(read.ok || read.errors[0]?.message).toMatch(sentence);
    expect(libraryCalls()).toBe(0);
  });

  /** A workbook of sheets given as name and XML, each its own part. */
  const manySheets = (sheets: { name: string; sheetData: string }[]) =>
    zipped({
      'xl/workbook.xml': `<workbook xmlns="${MAIN}" xmlns:r="${RELS}"><sheets>${sheets.map((s, i) => `<sheet name="${s.name}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
      'xl/_rels/workbook.xml.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${RELS}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`,
      ...Object.fromEntries(sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, `<worksheet xmlns="${MAIN}"><sheetData>${s.sheetData}</sheetData></worksheet>`])),
    });

  it('hands the library the cards sheet and the settings sheet only, however many sheets the workbook has (spec I1)', async () => {
    // Twenty sheets, each within the caps (one value at BL50000): parsed, each costs 50 MB of padding.
    const big = `<row r="50000">${inline('BL50000', 'x')}</row>`;
    const other = Array.from({ length: 20 }, (_, i) => ({ name: `Other ${i + 1}`, sheetData: big }));
    const cards = { name: 'cards', sheetData: HEADER };
    const settings = { name: 'Settings', sheetData: `<row r="1">${inline('A1', 'deck')}${inline('B1', 'Chemistry')}</row>` };
    const read = await readXlsx(manySheets([cards, ...other.slice(0, 10), settings, ...other.slice(10)]), 'many.xlsx');
    expect(read.ok && read.deck.settings.deck).toBe('Chemistry');
    expect(vi.mocked(readSheet).mock.calls.length).toBeLessThanOrEqual(2);
    expect(vi.mocked(readXlsxFile)).not.toHaveBeenCalled();
    expect(read.ok && read.warnings.map((w) => w.message)).toEqual([
      `A workbook holds one deck, on its first sheet, so these sheets were left out: ${other.map((o) => `"${o.name}"`).join(', ')}.`,
    ]);
  });

  it('never parses the sheets it leaves out: one the library would reject, or one past the caps, is only named', async () => {
    const outOfOrder = `<row r="2">${inline('A2', 'x')}</row><row r="1">${inline('A1', 'y')}</row>`;
    const past = `<row r="3"><c r="XFD3"><v>1</v></c></row>`;
    const read = await readXlsx(manySheets([{ name: 'cards', sheetData: HEADER }, { name: 'Broken', sheetData: outOfOrder }, { name: 'Huge', sheetData: past }]), 'left-out.xlsx');
    expect(read.ok && read.deck.cards).toHaveLength(1);
    expect(read.ok && read.warnings.map((w) => w.message)).toEqual(['A workbook holds one deck, on its first sheet, so these sheets were left out: "Broken", "Huge".']);
    // The cards sheet itself is still held to the caps.
    const refused = await readXlsx(manySheets([{ name: 'cards', sheetData: past }, { name: 'Other', sheetData: HEADER }]), 'cards-past.xlsx');
    expect(refused.ok || refused.errors[0]?.message).toMatch(CAP);
  });

  it('refuses a sheet whose r:id holds an _xHHHH_ escape, which the library does not decode', async () => {
    const bytes = zipped({
      'xl/workbook.xml': `<workbook xmlns="${MAIN}" xmlns:r="${RELS}"><sheets><sheet name="cards" sheetId="1" r:id="rId_x0031_"/></sheets></workbook>`,
      'xl/_rels/workbook.xml.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId_x0031_" Type="${RELS}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
      'xl/worksheets/sheet1.xml': `<worksheet xmlns="${MAIN}"><sheetData>${HEADER}</sheetData></worksheet>`,
    });
    const read = await readXlsx(bytes, 'escaped.xlsx');
    expect(read.ok || read.errors[0]?.message).toMatch(UNREADABLE);
    expect(libraryCalls()).toBe(0);
  });

  it('refuses an unclosed run of 40,000 tags after a number of steps linear in the sheet, never a search', async () => {
    for (const unclosed of ['<c'.repeat(40_000), '<row '.repeat(40_000), '<c r="A1">'.repeat(40_000), '<row r="1">'.repeat(40_000)]) {
      const xml = `<worksheet><sheetData>${unclosed}`;
      const scan = scanSheet('cards', xml);
      expect(scan.ok).toBe(false);
      expect(scan.steps).toBeLessThanOrEqual(4 * xml.length);
      const read = await readXlsx(oneSheet(unclosed), 'unclosed.xlsx');
      expect(read.ok || read.errors[0]?.message).toMatch(UNREADABLE);
    }
    expect(libraryCalls()).toBe(0);
  });

  it('scans a well-formed sheet in steps linear in its length', () => {
    const rows = Array.from({ length: 5_000 }, (_, r) => `<row r="${r + 1}">${inline(`A${r + 1}`, `w${r}`)}</row>`).join('');
    const xml = `<worksheet><sheetData>${rows}</sheetData></worksheet>`;
    const scan = scanSheet('cards', xml);
    expect(scan.ok && scan.rows).toBe(5_000);
    expect(scan.steps).toBeLessThanOrEqual(3 * xml.length);
  });

  it('keeps the formula warning for a sheet whose name holds a character reference (standards M1)', async () => {
    const sheet = `<row r="1">${inline('A1', 'Term')}</row><row r="2">${inline('A2', 'ester')}</row><row r="3"><c r="A3" t="e"><v>#DIV/0!</v></c></row>`;
    const read = await readXlsx(oneSheet(sheet, RELATIONSHIP, 'Caf&#233;'), 'cafe.xlsx');
    expect(read.ok && read.warnings.map((w) => w.message)).toEqual(['The sheet "Café" holds errors (A3), each read as empty.']);
  });

  it('refuses, unzipping nothing, a workbook whose parts would unzip to over 50 MB', async () => {
    const bytes = new Uint8Array(oneSheet(`<row r="1">${inline('A1', 'Term')}</row>`));
    // Each part's size as the zip declares it, in its central directory entry: say the sheet is 60 MB.
    const view = new DataView(bytes.buffer);
    let entry = view.getUint32(bytes.length - 22 + 16, true);
    for (let i = 0; i < 3; i += 1) {
      const name = new TextDecoder().decode(bytes.subarray(entry + 46, entry + 46 + view.getUint16(entry + 28, true)));
      if (name === 'xl/worksheets/sheet1.xml') view.setUint32(entry + 24, 60_000_000, true);
      entry += 46 + view.getUint16(entry + 28, true) + view.getUint16(entry + 30, true) + view.getUint16(entry + 32, true);
    }
    expect(await readXlsx(bytes.buffer, 'bomb.xlsx')).toEqual({
      ok: false,
      errors: [{ line: 0, message: 'bomb.xlsx unzips to more than 50 MB, more than a deck\'s workbook needs. Save the cards alone in a new workbook, or as CSV UTF-8, and import that.' }],
    });
    expect(libraryCalls()).toBe(0);
  });
});

describe('readXlsx on a part that declares less than it inflates (standards M11)', () => {
  it('refuses a deflated part whose compressed size says its declared size is a lie, before inflating it', async () => {
    const bytes = new Uint8Array(oneSheet(`<row r="1">${inline('A1', 'x'.repeat(2_000_000))}</row>`));
    // The sheet's central directory entry says it is 100 bytes, as a bomb would.
    const view = new DataView(bytes.buffer);
    let entry = view.getUint32(bytes.length - 22 + 16, true);
    for (let i = 0; i < 3; i += 1) {
      const name = new TextDecoder().decode(bytes.subarray(entry + 46, entry + 46 + view.getUint16(entry + 28, true)));
      if (name === 'xl/worksheets/sheet1.xml') view.setUint32(entry + 24, 100, true);
      entry += 46 + view.getUint16(entry + 28, true) + view.getUint16(entry + 30, true) + view.getUint16(entry + 32, true);
    }
    const read = await readXlsx(bytes.buffer, 'liar.xlsx');
    expect(read.ok || read.errors[0]?.message).toBe("liar.xlsx isn't an .xlsx workbook this app can read (a part is larger than the zip says).");
    expect(libraryCalls()).toBe(0);
  });
});

describe('columnLetter', () => {
  it('names columns as spreadsheets do', () => {
    expect([0, 25, 26, 63, 701, 702].map(columnLetter)).toEqual(['A', 'Z', 'AA', 'BL', 'ZZ', 'AAA']);
  });
});

describe('writeXlsx', () => {
  it('writes sheet 1 "cards" with the side names first, and sheet 2 "settings"', async () => {
    const { blob, warnings } = await writeXlsx(sampleDeck());
    expect(warnings).toEqual([]);
    const sheets = await readXlsxFile(await blob.arrayBuffer(), { trim: false });
    expect(sheets.map((s) => s.sheet)).toEqual(['cards', 'settings']);
    expect(sheets[0]?.data[0]).toEqual(['English', 'Hanzi', 'Pinyin', 'Example', 'Tags']);
    expect(sheets[0]?.data[3]).toEqual(['#hashtag', '井号', 'jǐng hào', '=SUM(A1:A3) @dataclass', null]);
    expect(sheets[1]?.data).toEqual([
      ['setting', 'value'],
      ['deck', SAMPLE_NAME],
      ['key', 'Hanzi'],
      ['tts', 'zh-CN'],
      ['directions', 'Hanzi>English,Pinyin; English>Hanzi,Pinyin'],
      ['tags', 'Tags'],
    ]);
  });

  it('writes every cell as text in the text format, so a spreadsheet keeps "=…" and "007" as typed', async () => {
    const parts = unzipSync(new Uint8Array(await (await writeXlsx(sampleDeck())).blob.arrayBuffer()));
    const decode = (path: string) => new TextDecoder().decode(parts[path]);
    expect(decode('xl/worksheets/sheet1.xml')).not.toMatch(/<f>|t="n"/);
    expect(decode('xl/styles.xml')).toContain('formatCode="@"');
  });

  it('reads back as the same deck (S29), and says when a value would not', async () => {
    const deck = sampleDeck();
    const read = await readXlsx(await (await writeXlsx(deck)).blob.arrayBuffer(), `${SAMPLE_NAME}.xlsx`);
    expect(read.ok).toBe(true);
    if (read.ok) expect(content(read.deck)).toEqual(content(deck));
    const bell = structuredClone(deck);
    const second = bell.cards[1];
    if (second) second.values.Example = 'a\u0007b';
    expect((await writeXlsx(bell)).warnings).toEqual([{ line: 0, card: 1, message: "Card 2 (谢谢): its Example side doesn't read back the same." }]);
  });
});
