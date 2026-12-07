// .xlsx in and out (spec, Deck files › Spreadsheets): the cards on the first sheet with the side
// names as its header row, the settings on a second sheet named "settings", one setting a row.
// The cells become a deck through src/format's deckFromRows and checkRead, the table format's own
// reader (council Y1), so a workbook is the same deck as its table form. The app's own CSV, opened in
// a spreadsheet and saved as .xlsx, reads too: its header lines are the sheet's first rows.
//
// Before read-excel-file parses anything, openWorkbook bounds what a file can cost (the Phase 3
// start council's reliability 1–3, security F7): parts that unzip to over MAX_XLSX_BYTES are refused
// unread; only the workbook's XML is unzipped (the library's own unzip takes every part); and a
// sheet that uses more than MAX_IMPORT_ROWS rows or MAX_IMPORT_COLUMNS columns is refused, since the
// library pads every row out to the last column in use.
import { unzipSync, zipSync, type Unzipped } from 'fflate';
import readXlsxFile from 'read-excel-file/universal';
import writeXlsxFile from 'write-excel-file/universal';
import { checkRead, count, deckFromRows, differences, formatDirection, isHeaderLine, separatorFromHeader, type Deck, type Issue, type ParseResult } from '../format';
import { MAX_IMPORT_COLUMNS, MAX_IMPORT_ROWS, MAX_XLSX_BYTES } from './limits';

export const SETTINGS_SHEET = 'settings';
const SETTING_NAMES = ['deck', 'key', 'tts', 'directions', 'tags'] as const;
type SettingName = (typeof SETTING_NAMES)[number];
/** The most cells a note names one by one; it counts the rest. */
const NAMED_CELLS = 5;

/** 0 → "A", 25 → "Z", 26 → "AA". */
export function columnLetter(index: number): string {
  let n = index + 1;
  let letters = '';
  while (n > 0) {
    letters = String.fromCharCode(65 + ((n - 1) % 26)) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

/** "A" → 0, "BL" → 63. */
function columnIndex(letters: string): number {
  let n = 0;
  for (const letter of letters) n = n * 26 + (letter.charCodeAt(0) - 64);
  return n - 1;
}

/** A cell as the text a side holds: numbers as written, dates as YYYY-MM-DD, empty as "". */
export function cellText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) {
    const iso = value.toISOString();
    return iso.endsWith('T00:00:00.000Z') ? iso.slice(0, 10) : iso.replace(/\.000Z$/, 'Z');
  }
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  return String(value);
}

/** What one sheet's XML says, read before the library parses it: where its values end, and which cells hold a formula or an error. */
interface SheetScan {
  name: string;
  /** The last row and column (0-based) holding a value; 0 and -1 for an empty sheet. */
  lastRow: number;
  lastColumn: number;
  formulas: string[];
  errors: string[];
}

const XML_ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decodeXml = (text: string) => text.replace(/&(amp|lt|gt|quot|apos);/g, (_, name: string) => XML_ENTITIES[name] ?? '');
// A <row> start tag, or a cell with what it holds. A cell without a value (a style only) counts for nothing.
const SHEET_TOKEN = /<row\b([^>]*)>|<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;

function scanSheet(name: string, xml: string): SheetScan {
  const scan: SheetScan = { name, lastRow: 0, lastColumn: -1, formulas: [], errors: [] };
  let row = 0;
  let column = -1;
  for (const [, rowAttributes, attributes = '', body = ''] of xml.matchAll(SHEET_TOKEN)) {
    if (rowAttributes !== undefined) {
      // A row without r="…" is the one after the last.
      const r = /\br="(\d+)"/.exec(rowAttributes);
      row = r ? Number(r[1]) : row + 1;
      column = -1;
      continue;
    }
    // A cell without r="…" is the one after the last in its row.
    const ref = /\br="([A-Z]+)(\d+)"/.exec(attributes);
    column = ref ? columnIndex(ref[1] ?? 'A') : column + 1;
    if (ref) row = Number(ref[2]);
    if (!/<(?:v|is|f)\b/.test(body)) continue;
    scan.lastRow = Math.max(scan.lastRow, row);
    scan.lastColumn = Math.max(scan.lastColumn, column);
    const address = `${columnLetter(column)}${row}`;
    if (/\bt="e"/.test(attributes)) scan.errors.push(address);
    else if (/<f\b/.test(body)) scan.formulas.push(address);
  }
  return scan;
}

/** The workbook's sheets in order, each scanned: xl/workbook.xml names them, its rels find their parts. */
function scanSheets(parts: Unzipped): SheetScan[] {
  const text = (path: string) => new TextDecoder().decode(parts[path] ?? new Uint8Array(0));
  const targets = new Map<string, string>();
  for (const [tag] of text('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\b[^>]*>/g)) {
    const id = /\sId="([^"]*)"/.exec(tag)?.[1];
    const target = /\sTarget="([^"]*)"/.exec(tag)?.[1];
    if (id !== undefined && target !== undefined) targets.set(id, target.startsWith('/') ? target.slice(1) : `xl/${target}`);
  }
  return [...text('xl/workbook.xml').matchAll(/<sheet\b[^>]*>/g)].map(([tag]) => {
    const target = targets.get(/\s[\w-]+:id="([^"]*)"/.exec(tag)?.[1] ?? '');
    return scanSheet(decodeXml(/\sname="([^"]*)"/.exec(tag)?.[1] ?? ''), target === undefined ? '' : text(target));
  });
}

const refuse = (message: string): { ok: false; errors: Issue[] } => ({ ok: false, errors: [{ line: 0, message }] });

/**
 * The workbook's XML parts, unzipped within MAX_XLSX_BYTES and zipped again without compression for
 * read-excel-file, and each sheet's scan; or why the file is refused, before anything is parsed.
 */
function openWorkbook(bytes: ArrayBuffer, fileName: string): { ok: true; workbook: ArrayBuffer; sheets: SheetScan[] } | { ok: false; errors: Issue[] } {
  let declared = 0;
  let parts: Unzipped;
  try {
    parts = unzipSync(new Uint8Array(bytes), {
      // fflate gives each part a buffer of the size the zip declares and never grows it, so the sum
      // of declared sizes bounds what unzipping takes.
      filter: (file) => {
        declared += file.originalSize;
        if (declared > MAX_XLSX_BYTES) throw new RangeError('the parts are too large');
        return file.name.endsWith('.xml') || file.name.endsWith('.rels');
      },
    });
  } catch (error) {
    if (declared > MAX_XLSX_BYTES) {
      return refuse(`${fileName} unzips to more than ${MAX_XLSX_BYTES / 1_000_000} MB, more than a deck's workbook needs. Save the cards alone in a new workbook, or as CSV UTF-8, and import that.`);
    }
    const why = error instanceof Error ? error.message : String(error);
    return refuse(`${fileName} isn't an .xlsx workbook this app can read (${why}).`);
  }
  const sheets = scanSheets(parts);
  for (const sheet of sheets) {
    if (sheet.lastRow > MAX_IMPORT_ROWS || sheet.lastColumn >= MAX_IMPORT_COLUMNS) {
      return refuse(
        `The sheet "${sheet.name}" uses ${count(sheet.lastRow, 'row')} and ${count(sheet.lastColumn + 1, 'column')}; a deck's sheet can use ${MAX_IMPORT_ROWS.toLocaleString('en')} rows and ${MAX_IMPORT_COLUMNS} columns (A to ${columnLetter(MAX_IMPORT_COLUMNS - 1)}). Delete what lies past them, such as a stray value far down or to the right, and import it again.`,
      );
    }
  }
  const workbook = zipSync(parts, { level: 0 });
  return { ok: true, workbook: workbook.buffer.slice(workbook.byteOffset, workbook.byteOffset + workbook.byteLength) as ArrayBuffer, sheets };
}

/** Up to NAMED_CELLS cell addresses, then how many more. */
const cells = (addresses: string[]) =>
  addresses.length > NAMED_CELLS ? `${addresses.slice(0, NAMED_CELLS).join(', ')} and ${addresses.length - NAMED_CELLS} more` : addresses.join(', ');

/** A note on the cards sheet's formula and error cells, which read as values, not formulas. */
function formulaNote(scan: SheetScan): Issue | null {
  const parts: string[] = [];
  if (scan.formulas.length > 0) parts.push(`formulas (${cells(scan.formulas)}), each read as the value it last showed, or as empty if it never ran`);
  if (scan.errors.length > 0) parts.push(`errors (${cells(scan.errors)}), each read as empty`);
  return parts.length === 0 ? null : { line: 0, message: `The sheet "${scan.name}" holds ${parts.join(', and ')}.` };
}

function readSettings(data: unknown[][]): { settings: Partial<Record<SettingName, string>>; warnings: Issue[] } {
  const settings: Partial<Record<SettingName, string>> = {};
  const warnings: Issue[] = [];
  data.forEach((row, i) => {
    const name = cellText(row[0]).trim().toLowerCase();
    const value = cellText(row[1]).trim();
    if (name === '' || (i === 0 && name === 'setting')) return;
    if ((SETTING_NAMES as readonly string[]).includes(name)) {
      if (value !== '') settings[name as SettingName] = value;
    } else {
      warnings.push({ line: 0, message: `The settings sheet's row ${i + 1} names ${name}, which isn't a setting; it was ignored.` });
    }
  });
  return { settings, warnings };
}

interface SheetRow {
  cells: string[];
  /** Its row number on the sheet. */
  row: number;
}

/** A row without the empty cells a spreadsheet pads it with on the right. */
function trimRow(cells: string[]): string[] {
  let end = cells.length;
  while (end > 0 && (cells[end - 1] ?? '').trim() === '') end -= 1;
  return cells.slice(0, end);
}

/**
 * The app's own CSV or TSV, opened in a spreadsheet and saved as .xlsx: its header lines are the
 * sheet's first rows, each split into cells at the separator (`#columns:English`, `Hanzi`, …).
 * Joined back with the file's #separator (a comma when it names none), they are the deck's header
 * lines; null when the first row isn't one.
 */
function headerRows(rows: SheetRow[]): { headerLines: Record<string, string>; count: number } | null {
  let count = 0;
  while (count < rows.length && isHeaderLine(rows[count]?.cells[0] ?? '')) count += 1;
  if (count === 0) return null;
  const named = rows.slice(0, count).map((r) => trimRow(r.cells));
  const separatorCell = named.find((cells) => /^#separator:/i.test(cells[0] ?? ''))?.[0];
  const separator = separatorCell === undefined ? ',' : (separatorFromHeader(separatorCell.slice(separatorCell.indexOf(':') + 1)) ?? ',');
  const headerLines: Record<string, string> = {};
  for (const cells of named) {
    const line = cells.join(separator);
    const colon = line.indexOf(':');
    headerLines[line.slice(1, colon).trim().toLowerCase()] = line.slice(colon + 1);
  }
  return { headerLines, count };
}

/** The first sheet as rows of text under its side names: the blank rows, and the columns with
 * neither a side name nor a value that spreadsheets pad with, left out. */
function sheetRows(kept: SheetRow[]): { rows: string[][]; rowNumbers: number[]; errors: Issue[] } {
  const [head, ...body] = kept;
  if (!head) return { rows: [], rowNumbers: [], errors: [{ line: 0, message: 'The first sheet is empty: its first row must name the sides.' }] };
  let width = 0;
  for (const { cells: row } of kept) width = Math.max(width, row.length);
  const columns: number[] = [];
  const errors: Issue[] = [];
  for (let col = 0; col < width; col += 1) {
    const used = body.find(({ cells: row }) => (row[col] ?? '').trim() !== '');
    const name = (head.cells[col] ?? '').trim();
    if (/[\t\r\n]/.test(name)) errors.push({ line: head.row, message: `Row ${head.row}: the side name in column ${columnLetter(col)} holds a tab or a line break.` });
    if (name !== '') columns.push(col);
    else if (used) errors.push({ line: used.row, message: `Row ${used.row}: column ${columnLetter(col)} has values but no side name in its first row.` });
  }
  return { rows: kept.map(({ cells: row }) => columns.map((c) => row[c] ?? '')), rowNumbers: kept.map((k) => k.row), errors };
}

const asRow = (issue: Issue): Issue => ({ ...issue, message: issue.message.replace(/^Line (\d+): /, 'Row $1: ') });

/** Reads a workbook; issues name rows of the first sheet. */
export async function readXlsx(bytes: ArrayBuffer, fileName: string): Promise<ParseResult> {
  const opened = openWorkbook(bytes, fileName);
  if (!opened.ok) return opened;
  let sheets: { sheet: string; data: unknown[][] }[];
  try {
    sheets = await readXlsxFile(opened.workbook, { trim: false });
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    return refuse(`${fileName} isn't an .xlsx workbook this app can read (${why}).`);
  }
  const settingsSheet = sheets.find((s) => s.sheet.trim().toLowerCase() === SETTINGS_SHEET);
  const cardsSheet = sheets.find((s) => s !== settingsSheet);
  if (!cardsSheet) return refuse(`${fileName} has no sheet of cards; the first sheet holds them.`);
  const notes: Issue[] = [];
  const others = sheets.filter((s) => s !== cardsSheet && s !== settingsSheet).map((s) => `"${s.sheet}"`);
  if (others.length > 0) notes.push({ line: 0, message: `A workbook holds one deck, on its first sheet, so these sheets were left out: ${others.join(', ')}.` });
  const formulas = formulaNote(opened.sheets.find((s) => s.name === cardsSheet.sheet) ?? scanSheet(cardsSheet.sheet, ''));
  if (formulas) notes.push(formulas);

  const kept = cardsSheet.data.map((cells, i) => ({ cells: cells.map(cellText), row: i + 1 })).filter(({ cells: row }) => row.some((c) => c.trim() !== ''));
  const header = headerRows(kept);
  let headerLines: Record<string, string>;
  let cards: string[][];
  let rowNumbers: number[];
  let warnings: Issue[] = [];
  if (header) {
    // The app's own file, saved by a spreadsheet: its header lines name the sides and settings.
    headerLines = header.headerLines;
    const body = kept.slice(header.count);
    cards = body.map((r) => trimRow(r.cells));
    rowNumbers = body.map((r) => r.row);
  } else {
    const read = settingsSheet ? readSettings(settingsSheet.data) : { settings: {}, warnings: [] };
    warnings = read.warnings;
    const sheet = sheetRows(kept);
    if (sheet.errors.length > 0) return { ok: false, errors: sheet.errors };
    // The side names go in as `columns`, tab-joined, and the cards as the rows after them.
    const [sides = [], ...rest] = sheet.rows;
    cards = rest;
    rowNumbers = sheet.rowNumbers.slice(1);
    headerLines = { separator: 'Tab', columns: sides.join('\t') };
    for (const name of ['deck', 'key', 'tts', 'directions'] as const) {
      const value = read.settings[name];
      if (value !== undefined) headerLines[name] = value;
    }
    if (read.settings.tags !== undefined) {
      const at = sides.indexOf(read.settings.tags);
      if (at < 0) return refuse(`The settings sheet's tags names ${read.settings.tags}, which is not a side.`);
      headerLines['tags column'] = String(at + 1);
    }
  }
  const read = deckFromRows(headerLines, cards, fileName);
  // deckFromRows counts card i as row i of `cards` (1-based); rowNumbers[i - 1] is its row on the sheet.
  const checked = checkRead(read.ok ? { ...read, lines: { ...read.lines, cards: read.lines.cards.map((i) => rowNumbers[i - 1] ?? 0) } } : read);
  if (!checked.ok) return { ok: false, errors: checked.errors.map(asRow) };
  return {
    ok: true,
    deck: checked.deck,
    warnings: [...notes, ...warnings, ...checked.warnings.map(asRow)],
    flagged: checked.flagged.map(asRow),
  };
}

/** A cell written as text, in a column formatted as text ("@"), so a spreadsheet keeps it as typed. */
const text = (value: string) => (value === '' ? null : { value, type: String, format: '@' });

/**
 * Sheet 1 "cards": the side names, then a row per card, every cell text; sheet 2 "settings". The
 * workbook is read back first (the Phase 3 start council's reliability 7): `warnings` names the
 * first value that wouldn't come back the same (a control character, say), or is empty.
 */
export async function writeXlsx(deck: Deck): Promise<{ blob: Blob; warnings: Issue[] }> {
  const { settings } = deck;
  const sides = settings.sides;
  const cards = deck.cards.map((card) => sides.map((side) => text(side === settings.tags ? card.tags.join(' ') : (card.values[side] ?? ''))));
  const settingRows = [
    ['setting', 'value'],
    ['deck', settings.deck],
    ['key', settings.key.join(',')],
    ...(settings.tts ? [['tts', settings.tts]] : []),
    ['directions', settings.directions.map(formatDirection).join('; ')],
    ...(settings.tags ? [['tags', settings.tags]] : []),
  ].map((row) => row.map(text));
  const blob = await writeXlsxFile([
    { sheet: 'cards', data: [sides.map(text), ...cards], stickyRowsCount: 1, columns: sides.map(() => ({ width: 28 })) },
    { sheet: SETTINGS_SHEET, data: settingRows, columns: [{ width: 14 }, { width: 60 }] },
  ]).toBlob();
  const back = await readXlsx(await blob.arrayBuffer(), `${settings.deck}.xlsx`);
  return { blob, warnings: back.ok ? differences(deck, back.deck) : back.errors };
}
