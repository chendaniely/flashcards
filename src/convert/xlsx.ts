// .xlsx in and out (spec, Deck files › Spreadsheets): the cards on the first sheet with the side
// names as its header row, the settings on a second sheet named "settings", one setting a row.
// The cells become a deck through src/format's deckFromRows and checkRead, the table format's own
// reader (council Y1), so a workbook is the same deck as its table form. The app's own CSV, opened in
// a spreadsheet and saved as .xlsx, reads too: its header lines are the sheet's first rows.
//
// Before read-excel-file parses anything, openWorkbook bounds what a file can cost (the Phase 3
// start council's reliability 1–3, security F7): parts that unzip to over MAX_XLSX_BYTES are refused
// unread; only the workbook's XML is unzipped (the library's own unzip takes every part); and a
// cards sheet or settings sheet that uses more than MAX_IMPORT_ROWS rows or MAX_IMPORT_COLUMNS columns is refused, since the
// library pads every row out to the last column in use.
import { unzipSync, zipSync, type Unzipped } from 'fflate';
import { readSheet } from 'read-excel-file/universal';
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

/** What one sheet's XML says, read before the library parses it: how far it reaches, and which cells hold a formula or an error. */
interface SheetScan {
  name: string;
  /** The rows it spans: its last row reference (any row or cell, empty ones too), or its count of rows if more. */
  rows: number;
  /** The last column (0-based) holding a value; -1 for a sheet with none. */
  lastColumn: number;
  formulas: string[];
  errors: string[];
}
type Scanned = { ok: true } & SheetScan;
/** A scan that refused the markup, and the tokenizer's steps either way: tests count them. */
type ScanResult = (Scanned | { ok: false; reason: string }) & { steps: number };

interface Tag {
  /** Its name without a namespace prefix, as read-excel-file reads it. */
  name: string;
  closing: boolean;
  selfClosing: boolean;
  /** Its attributes by name without a prefix (xmlns attributes left out), values still encoded. */
  attributes: Map<string, string>;
}
const XML_ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
/** Text with its XML character references decoded, as read-excel-file's parser decodes an attribute. */
const decodeReferences = (text: string) =>
  text.replace(/&(?:#(\d{1,7})|#x([0-9a-fA-F]{1,6})|(amp|lt|gt|quot|apos));/g, (_, dec?: string, hex?: string, named?: string) => {
    if (named) return XML_ENTITIES[named] ?? '';
    const code = dec !== undefined ? Number(dec) : parseInt(hex ?? '0', 16);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
  });
/** A sheet's name as read-excel-file reads it: character references decoded, then `_xHHHH_` escapes. Only names are unescaped. */
export const decodeName = (text: string) => decodeReferences(text).replace(/_x([0-9A-Fa-f]{4})_/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
/** A relationship's Id or Target, or a sheet's r:id, which the library reads without `_xHHHH_` escapes: one that holds one is refused. */
const ESCAPED = /_x[0-9A-Fa-f]{4}_/;

const isSpace = (code: number) => code === 32 || code === 9 || code === 10 || code === 13;
const localName = (name: string) => name.slice(name.lastIndexOf(':') + 1);

/**
 * Reads XML tags one at a time, in one pass: every character is looked at once, whatever the input,
 * and `work.steps` counts them. A tag that opens inside a tag, runs off the end, or repeats an
 * attribute, and a DOCTYPE, end the read as 'malformed', never as a search. `visit` returns false to
 * stop it ('stopped').
 */
function readTags(xml: string, work: { steps: number }, visit: (tag: Tag) => boolean): 'done' | 'malformed' | 'stopped' {
  const end = xml.length;
  let i = 0;
  while (i < end) {
    const lt = xml.indexOf('<', i);
    if (lt < 0) {
      work.steps += end - i;
      return 'done';
    }
    work.steps += lt - i + 1;
    i = lt + 1;
    const first = xml.charCodeAt(i);
    if (first === 33 || first === 63) {
      // <!-- … -->, <![CDATA[ … ]]> and <? … ?> are skipped; any other <! (a DOCTYPE) is refused.
      const [open, close] = first === 63 ? ['<?', '?>'] : xml.startsWith('<!--', lt) ? ['<!--', '-->'] : xml.startsWith('<![CDATA[', lt) ? ['<![CDATA[', ']]>'] : ['', ''];
      const stop = open === '' ? -1 : xml.indexOf(close, lt + open.length);
      if (stop < 0) return 'malformed';
      work.steps += stop + close.length - i;
      i = stop + close.length;
      continue;
    }
    const closing = first === 47;
    if (closing) {
      i += 1;
      work.steps += 1;
    }
    const nameStart = i;
    while (i < end && !isSpace(xml.charCodeAt(i)) && xml[i] !== '/' && xml[i] !== '>' && xml[i] !== '<') i += 1;
    work.steps += i - nameStart;
    if (i === nameStart || i >= end || xml[i] === '<') return 'malformed';
    const tag: Tag = { name: localName(xml.slice(nameStart, i)), closing, selfClosing: false, attributes: new Map() };
    for (;;) {
      while (i < end && isSpace(xml.charCodeAt(i))) {
        i += 1;
        work.steps += 1;
      }
      if (i >= end) return 'malformed';
      work.steps += 1;
      if (xml[i] === '>') {
        i += 1;
        break;
      }
      if (xml[i] === '/') {
        if (xml[i + 1] !== '>') return 'malformed';
        tag.selfClosing = true;
        i += 2;
        work.steps += 1;
        break;
      }
      if (closing) return 'malformed';
      const attributeStart = i;
      while (i < end && !isSpace(xml.charCodeAt(i)) && xml[i] !== '=' && xml[i] !== '>' && xml[i] !== '/' && xml[i] !== '<') i += 1;
      work.steps += i - attributeStart;
      const attributeName = xml.slice(attributeStart, i);
      while (i < end && isSpace(xml.charCodeAt(i))) {
        i += 1;
        work.steps += 1;
      }
      if (attributeName === '' || xml[i] !== '=') return 'malformed';
      i += 1;
      while (i < end && isSpace(xml.charCodeAt(i))) {
        i += 1;
        work.steps += 1;
      }
      const quote = xml[i];
      if (quote !== '"' && quote !== "'") return 'malformed';
      const valueStart = i + 1;
      const valueEnd = xml.indexOf(quote, valueStart);
      if (valueEnd < 0) return 'malformed';
      const value = xml.slice(valueStart, valueEnd);
      // A "<" in a value is not XML; a run of them must not make the next search start over.
      if (value.includes('<')) return 'malformed';
      work.steps += valueEnd + 1 - i;
      i = valueEnd + 1;
      if (attributeName === 'xmlns' || attributeName.startsWith('xmlns:')) continue;
      const key = localName(attributeName);
      if (tag.attributes.has(key)) return 'malformed';
      tag.attributes.set(key, value);
    }
    if (!visit(tag)) return 'stopped';
  }
  return 'done';
}

const ROW_NUMBER = /^[1-9][0-9]{0,6}$/;
const CELL_ADDRESS = /^([A-Z]{1,3})([1-9][0-9]{0,6})$/;

/**
 * What the sheet's XML says about its reach, read the way read-excel-file reads it: tags with or
 * without a prefix, either quote, every row and cell reference counted (empty rows too, since the
 * library makes an array for each), a row or cell without one taking the next position. A reference
 * that isn't plainly a row number or a cell address (A1 to ZZZ…) refuses the sheet: where two readers
 * might read it differently, the cap fails closed.
 */
export function scanSheet(name: string, xml: string): ScanResult {
  const work = { steps: 0 };
  const scan: Scanned & { steps: number } = { ok: true, name, rows: 0, lastColumn: -1, formulas: [], errors: [], steps: 0 };
  let rowNumber = 0;
  let rowsSeen = 0;
  let column = -1;
  let inRow = false;
  let inCell: { row: number; column: number; error: boolean; value: boolean; formula: boolean } | null = null;
  let problem = '';
  const reach = (row: number) => {
    scan.rows = Math.max(scan.rows, row, rowsSeen);
  };
  const outcome = readTags(xml, work, (tag) => {
    if (tag.name === 'row') {
      if (tag.closing) {
        if (!inRow || inCell) problem = 'its rows are out of place';
        inRow = false;
      } else {
        if (inRow) problem = 'its rows are out of place';
        const r = tag.attributes.get('r');
        if (r !== undefined && !ROW_NUMBER.test(r)) problem = 'a row number it cannot check';
        rowsSeen += 1;
        rowNumber = r === undefined ? rowNumber + 1 : Number(r);
        column = -1;
        inRow = !tag.selfClosing;
        reach(rowNumber);
      }
    } else if (tag.name === 'c') {
      if (tag.closing) {
        if (!inCell) problem = 'its cells are out of place';
        else if (inCell.value) {
          scan.lastColumn = Math.max(scan.lastColumn, inCell.column);
          const address = `${columnLetter(inCell.column)}${inCell.row}`;
          if (inCell.error) scan.errors.push(address);
          else if (inCell.formula) scan.formulas.push(address);
        }
        inCell = null;
      } else {
        if (!inRow || inCell) problem = 'its cells are out of place';
        const r = tag.attributes.get('r');
        const address = r === undefined ? null : CELL_ADDRESS.exec(r);
        if (r !== undefined && !address) problem = 'a cell address it cannot check';
        if (address) {
          column = columnIndex(address[1] ?? 'A');
          rowNumber = Number(address[2]);
        } else column += 1;
        reach(rowNumber);
        inCell = tag.selfClosing ? null : { row: rowNumber, column, error: tag.attributes.get('t') === 'e', value: false, formula: false };
      }
    } else if (inCell && !tag.closing && (tag.name === 'v' || tag.name === 'is' || tag.name === 'f')) {
      inCell.value = true;
      if (tag.name === 'f') inCell.formula = true;
    }
    return problem === '';
  });
  if (outcome === 'done' && (inRow || inCell)) problem = 'it ends inside a row or a cell';
  if (outcome === 'malformed') problem = 'its markup is malformed';
  if (problem !== '') return { ok: false, reason: problem, steps: work.steps };
  return { ...scan, steps: work.steps };
}

const refuse = (message: string): { ok: false; errors: Issue[] } => ({ ok: false, errors: [{ line: 0, message }] });
const unreadable = (fileName: string, why: string) => refuse(`${fileName} isn't an .xlsx workbook this app can read (${why}).`);

const RELATIONSHIP_BASES = ['http://schemas.openxmlformats.org/officeDocument/2006/relationships/', 'http://purl.oclc.org/ooxml/officeDocument/relationships/'];

/**
 * The workbook's sheets in order, as read-excel-file lists them (a `<sheet>` with a name), each with
 * the part its relationship names; null when workbook.xml or its relationships are malformed.
 */
function listSheets(parts: Unzipped): { name: string; path: string | undefined }[] | null {
  const text = (path: string) => new TextDecoder().decode(parts[path] ?? new Uint8Array(0));
  const work = { steps: 0 };
  const targets = new Map<string, string>();
  let ambiguous = false;
  const relationships = readTags(text('xl/_rels/workbook.xml.rels'), work, (tag) => {
    const type = tag.attributes.get('Type') ?? '';
    const target = tag.attributes.get('Target');
    const id = tag.attributes.get('Id');
    if (tag.name === 'Relationship' && !tag.closing && id !== undefined && target !== undefined && RELATIONSHIP_BASES.some((base) => type === `${base}worksheet`)) {
      // Fail closed where the scan and the library might resolve a part differently: an escape
      // in an Id or Target, or two Ids that are one once decoded.
      const path = decodeReferences(target);
      const key = decodeReferences(id);
      if (ESCAPED.test(id) || ESCAPED.test(target) || targets.has(key)) ambiguous = true;
      targets.set(key, path.startsWith('/') ? path.slice(1) : `xl/${path}`);
    }
    return true;
  });
  const sheets: { name: string; path: string | undefined }[] = [];
  const workbook = readTags(text('xl/workbook.xml'), work, (tag) => {
    const name = tag.attributes.get('name');
    const relationId = tag.attributes.get('id') ?? '';
    if (ESCAPED.test(relationId)) ambiguous = true;
    if (tag.name === 'sheet' && !tag.closing && name) sheets.push({ name: decodeName(name), path: targets.get(decodeReferences(relationId)) });
    return true;
  });
  return relationships === 'malformed' || workbook === 'malformed' || ambiguous ? null : sheets;
}

/** The sheet holding the deck's settings: named "settings", in any case. */
const isSettingsSheet = (name: string) => name.trim().toLowerCase() === SETTINGS_SHEET;

interface OpenedWorkbook {
  ok: true;
  /** The workbook's XML, without the parts of sheets the deck doesn't use. */
  workbook: ArrayBuffer;
  /** Every sheet's name, in order. */
  names: string[];
  /** The cards sheet's and the settings sheet's places among them (0-based), the settings sheet's if there is one. */
  cards: number;
  settings: number | undefined;
  /** The cards sheet's scan. */
  scan: SheetScan;
}

/**
 * The workbook's XML parts, unzipped within MAX_XLSX_BYTES, then only the cards sheet and the
 * settings sheet scanned against the caps and kept (the library parses every sheet it is given, and
 * pads each to its used range), zipped again without compression for read-excel-file; or why the
 * file is refused, before anything is parsed.
 */
function openWorkbook(bytes: ArrayBuffer, fileName: string): OpenedWorkbook | { ok: false; errors: Issue[] } {
  let declared = 0;
  let lied = false;
  let parts: Unzipped;
  try {
    parts = unzipSync(new Uint8Array(bytes), {
      // fflate gives each part a buffer of the size the zip declares and never grows it, so the sum
      // of declared sizes bounds the memory unzipping takes. It keeps inflating past the buffer,
      // though, so a part whose compressed size is more than deflate can make of its declared size
      // (zlib's own bound, plus a little) is refused before it is inflated. Time isn't bounded here,
      // only by the 10 MB file cap: a part honest about its sizes still inflates in full.
      filter: (file) => {
        declared += file.originalSize;
        if (declared > MAX_XLSX_BYTES) throw new RangeError('the parts are too large');
        if (file.compression === 8 && file.size > file.originalSize + (file.originalSize >> 12) + (file.originalSize >> 14) + 64) {
          lied = true;
          throw new RangeError('a part is larger than the zip says');
        }
        return file.name.endsWith('.xml') || file.name.endsWith('.rels');
      },
    });
  } catch (error) {
    if (declared > MAX_XLSX_BYTES) {
      return refuse(`${fileName} unzips to more than ${MAX_XLSX_BYTES / 1_000_000} MB, more than a deck's workbook needs. Save the cards alone in a new workbook, or as CSV UTF-8, and import that.`);
    }
    return unreadable(fileName, lied ? 'a part is larger than the zip says' : error instanceof Error ? error.message : String(error));
  }
  const listed = listSheets(parts);
  if (!listed) return unreadable(fileName, 'its list of sheets is malformed');
  const settings = listed.findIndex((sheet) => isSettingsSheet(sheet.name));
  const cards = listed.findIndex((sheet) => !isSettingsSheet(sheet.name));
  if (cards < 0) return refuse(`${fileName} has no sheet of cards; the first sheet holds them.`);
  let scan: SheetScan | undefined;
  for (const place of [cards, settings]) {
    const sheet = listed[place];
    if (!sheet) continue;
    const xml = sheet.path === undefined ? undefined : parts[sheet.path];
    if (!xml) return unreadable(fileName, `the sheet "${sheet.name}" has no part in the file`);
    const scanned = scanSheet(sheet.name, new TextDecoder().decode(xml));
    if (!scanned.ok) return unreadable(fileName, `the sheet "${sheet.name}" can't be checked: ${scanned.reason}`);
    if (scanned.rows > MAX_IMPORT_ROWS || scanned.lastColumn >= MAX_IMPORT_COLUMNS) {
      return refuse(
        `The sheet "${sheet.name}" uses ${count(scanned.rows, 'row')} and ${count(scanned.lastColumn + 1, 'column')}; a deck's sheet can use ${MAX_IMPORT_ROWS.toLocaleString('en')} rows and ${MAX_IMPORT_COLUMNS} columns (A to ${columnLetter(MAX_IMPORT_COLUMNS - 1)}). Delete what lies past them, such as a stray value far down or to the right, and import it again.`,
      );
    }
    if (place === cards) scan = scanned;
  }
  // The sheets left out are only named: their parts aren't handed to the library at all.
  for (const [place, sheet] of listed.entries()) if (place !== cards && place !== settings && sheet.path !== undefined) delete parts[sheet.path];
  const workbook = zipSync(parts, { level: 0 });
  return {
    ok: true,
    workbook: workbook.buffer.slice(workbook.byteOffset, workbook.byteOffset + workbook.byteLength) as ArrayBuffer,
    names: listed.map((sheet) => sheet.name),
    cards,
    settings: settings < 0 ? undefined : settings,
    scan: scan as SheetScan,
  };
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
  let cardsData: unknown[][];
  let settingsData: unknown[][] | undefined;
  try {
    // Positions are 1-based, among the sheets as the scan listed them: the library lists them alike.
    cardsData = await readSheet(opened.workbook, opened.cards + 1, { trim: false });
    settingsData = opened.settings === undefined ? undefined : await readSheet(opened.workbook, opened.settings + 1, { trim: false });
  } catch (error) {
    return unreadable(fileName, error instanceof Error ? error.message : String(error));
  }
  const notes: Issue[] = [];
  const others = opened.names.filter((_, place) => place !== opened.cards && place !== opened.settings).map((name) => `"${name}"`);
  if (others.length > 0) notes.push({ line: 0, message: `A workbook holds one deck, on its first sheet, so these sheets were left out: ${others.join(', ')}.` });
  const formulas = formulaNote(opened.scan);
  if (formulas) notes.push(formulas);

  const kept = cardsData.map((cells, i) => ({ cells: cells.map(cellText), row: i + 1 })).filter(({ cells: row }) => row.some((c) => c.trim() !== ''));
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
    const read = settingsData ? readSettings(settingsData) : { settings: {}, warnings: [] };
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
  // The side cap too, before any card is built: a #columns: cell may name more sides than the sheet has columns.
  const read = deckFromRows(headerLines, cards, fileName, { maxSides: MAX_IMPORT_COLUMNS });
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

/** A value written as a text cell in the text format ("@"), so a spreadsheet keeps it as typed. An empty value is no cell, so it has no format. */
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
