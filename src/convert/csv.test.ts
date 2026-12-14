// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { parseDeck } from '../format';
import { BOM, writeCsv } from './csv';
import { content, SAMPLE_NAME, sampleDeck } from './test-decks';

const text = (written: ReturnType<typeof writeCsv>) => {
  if (!written.ok) throw new Error(JSON.stringify(written.errors));
  return written.text;
};

describe('writeCsv', () => {
  it.each([
    [',', 'csv'],
    ['\t', 'tsv'],
  ] as const)('writes %j with a UTF-8 mark first, and reads back as the same deck (S29)', async (separator, ext) => {
    const written = text(writeCsv(sampleDeck(), separator));
    expect(written.startsWith(BOM)).toBe(true);
    const bytes = new Uint8Array(await new Blob([written]).arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const read = parseDeck(written, `${SAMPLE_NAME}.${ext}`);
    expect(read.ok).toBe(true);
    if (read.ok) expect(content(read.deck)).toEqual(content(sampleDeck()));
  });

  it('reads back after Excel pads its header lines with commas and ends its lines with CRLF', () => {
    const padded = text(writeCsv(sampleDeck(), ','))
      .split('\n')
      .map((line) => (line.startsWith('#') ? `${line},,,,\r` : line))
      .join('\n');
    const read = parseDeck(padded, `${SAMPLE_NAME}.csv`);
    expect(read.ok).toBe(true);
    if (read.ok) expect(content(read.deck)).toEqual(content(sampleDeck()));
  });

  it.each(['=SUM(A1:A3)', '+1', '-1', '@dataclass', '"quoted'])('writes a value starting with %j unchanged, and reads it back the same (S14)', (value) => {
    const plain = parseDeck(`English,Hanzi\n"${value.replace(/"/g, '""')}",x\n`, 'v.csv');
    if (!plain.ok) throw new Error('the plain sheet reads');
    expect(plain.deck.cards[0]?.values.English).toBe(value);
    const written = text(writeCsv(plain.deck, ',', 'v.csv'));
    const read = parseDeck(written, 'v.csv');
    expect(read.ok).toBe(true);
    if (read.ok) expect(content(read.deck)).toEqual(content(plain.deck));
  });

  it("passes a deck's html setting and header lines through, and reads them back", () => {
    const html = parseDeck('#separator:Comma\n#html:true\n#deck:Marked\n#columns:English,Hanzi\nhello,<b>你好</b>\n', 'marked.csv');
    if (!html.ok) throw new Error('the html deck reads');
    expect(html.deck.table?.html).toBe(true);
    const written = text(writeCsv(html.deck, ',', 'marked.csv'));
    expect(written).toContain('#html:true');
    const read = parseDeck(written, 'marked.csv');
    expect(read.ok).toBe(true);
    if (read.ok) {
      expect(read.deck.table?.html).toBe(true);
      expect(read.deck.table?.headerLines).toBe(true);
      expect(content(read.deck)).toEqual(content(html.deck));
    }
  });

  it("keeps a plain spreadsheet's name when the file is named otherwise (the Phase 3 start council, reliability 8)", () => {
    const plain = parseDeck('English,Hanzi\nhello,你好\n', 'Vocab List.csv');
    if (!plain.ok) throw new Error('the plain sheet reads');
    const read = parseDeck(text(writeCsv(plain.deck, ',', 'vocab-list.csv')), 'vocab-list.csv');
    expect(read.ok && read.deck.settings.deck).toBe('Vocab List');
    expect(text(writeCsv(plain.deck, ',', 'Vocab List.csv'))).toBe(`${BOM}English,Hanzi\nhello,你好\n`);
  });
});
