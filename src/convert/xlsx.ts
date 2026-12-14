// .xlsx in and out (spec, Deck files › Spreadsheets): the cards on the first sheet with the side
// names as its header row, the settings on a second sheet named "settings", one setting a row.
// The cells become a deck through src/format's deckFromRows and checkRead, the table format's own
// reader (council Y1), so a workbook is the same deck as its table form. The app's own CSV, opened in
// a spreadsheet and saved as .xlsx, reads too: its header lines are the sheet's first rows.
//
// Before read-excel-file parses anything, openWorkbook bounds what a file can cost (the Phase 3
// start council's reliability 1–3, security F7): parts that unzip to over MAX_XLSX_BYTES are refused
// unread; only the workbook's XML is unzipped (the library's own unzip takes every part); and a
// cards sheet or settings sheet that uses more than MAX_IMPORT_ROWS rows or MAX_IMPORT_COLUMNS
// columns is refused, since the library pads every row out to the last column in use. The library
// then reads only XML the app wrote: the two sheets written again from the scan's own tokens, with
// the shared strings, the styles and a workbook naming just those sheets, so no shape the scan and
// the library would read apart reaches it (the ruling at Task 1's head; the Task 1 re-review).
import { strToU8, unzipSync, zipSync, type Unzipped } from 'fflate';
import { readSheet } from 'read-excel-file/universal';
import writeXlsxFile from 'write-excel-file/universal';
import { checkRead, count, deckFromRows, differences, formatDirection, isHeaderLine, separatorFromHeader, type Deck, type Issue, type ParseResult } from '../format';
import { MAX_IMPORT_CHARACTERS, MAX_IMPORT_COLUMNS, MAX_IMPORT_ROWS, MAX_NAME_CHARS, MAX_XLSX_BYTES } from './limits';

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

/** What one sheet's XML says, read before the library parses it: how far it reaches, which cells hold a formula or an error, and the sheet written again from what was read. */
interface SheetScan {
  name: string;
  /** The rows it spans: its last row reference (any row or cell, empty ones too), or its count of rows if more. */
  rows: number;
  /** The last column (0-based) holding a value; -1 for a sheet with none. */
  lastColumn: number;
  formulas: string[];
  errors: string[];
  /** The characters of text its cells hold, each cell counted: a shared string's in each cell that names it, or the cell's own. */
  characters: number;
  /** The sheet as the library is handed it: each row and cell read, by its number or address, with its type, style and value, and nothing else. */
  xml: string;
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
const XML_ENTITIES = new Map<string, string>(
  Object.entries({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }).flatMap(([name, char]): [string, string][] => [
    [name, char],
    [name.toUpperCase(), char],
  ]),
);
/**
 * Text or an attribute's value with its references decoded as read-excel-file's parser (saxen) decodes
 * them, so a workbook reads as the library would read it: `&#N;` and `&#xN;` (either case) each as one
 * UTF-16 unit, the five named ones in lower or upper case, any other `&name;` kept as written, and a
 * value of three characters or fewer kept whole.
 */
const decodeXml = (text: string) =>
  text.length > 3 && text.includes('&')
    ? text.replace(/&#(\d+);|&#x([0-9a-f]+);|&(\w+);/gi, (whole: string, dec: string | undefined, hex: string | undefined, name: string | undefined) =>
        name !== undefined ? (XML_ENTITIES.get(name) ?? whole) : String.fromCharCode(dec !== undefined ? Number(dec) : parseInt(hex ?? '', 16)),
      )
    : text;
/** A sheet's name as read-excel-file reads it: references decoded, then `_xHHHH_` escapes. Only names are unescaped here. */
export const decodeName = (text: string) => decodeXml(text).replace(/_x([0-9A-Fa-f]{4})_/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
/** A relationship's Id or Target, or a sheet's r:id, which the library reads without `_xHHHH_` escapes: one that holds one is refused. */
const ESCAPED = /_x[0-9A-Fa-f]{4}_/;

/**
 * Text as the app writes it for the library, read back as exactly this text: "<" escaped, "&" where a
 * reference would start, and a lone surrogate as its reference (UTF-8 can't hold one). Each escape
 * stands for a reference at least as long in the file, so the text grows only where a value of three
 * characters or fewer kept a "&" unread.
 */
const escapeText = (text: string) =>
  text.replace(/<|&(?=#\d+;|#x[0-9a-f]+;|\w+;)|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/gi, (c) =>
    c === '<' ? '&lt;' : c === '&' ? '&amp;' : `&#${c.charCodeAt(0)};`,
  );
/** An attribute's value, quoted: in double quotes, or in single ones when it holds a double quote and no single one. */
function quoted(value: string): string {
  const text = escapeText(value);
  if (!text.includes('"')) return `"${text}"`;
  return text.includes("'") ? `"${text.replace(/"/g, '&quot;')}"` : `'${text}'`;
}

const isSpace = (code: number) => code === 32 || code === 9 || code === 10 || code === 13;
const localName = (name: string) => name.slice(name.lastIndexOf(':') + 1);

/**
 * Reads XML tags one at a time, in one pass: every character is looked at once, whatever the input,
 * and `work.steps` counts them. A tag that opens inside a tag, runs off the end, or repeats an
 * attribute, and a DOCTYPE, end the read as 'malformed', never as a search. `visit` returns false to
 * stop it ('stopped'). `text` is given each run of text between two tags, comments and the like, by
 * its start and end.
 */
function readTags(xml: string, work: { steps: number }, visit: (tag: Tag) => boolean, text?: (start: number, end: number) => void): 'done' | 'malformed' | 'stopped' {
  const end = xml.length;
  let i = 0;
  while (i < end) {
    const lt = xml.indexOf('<', i);
    if (lt < 0) {
      work.steps += end - i;
      return 'done';
    }
    work.steps += lt - i + 1;
    if (lt > i) text?.(i, lt);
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

/** An attribute's value, decoded; undefined when the tag has none. */
const attributeOf = (tag: Tag, name: string) => {
  const value = tag.attributes.get(name);
  return value === undefined ? undefined : decodeXml(value);
};

const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const ROW_NUMBER = /^[1-9][0-9]{0,6}$/;
const CELL_ADDRESS = /^([A-Z]{1,3})([1-9][0-9]{0,6})$/;

/** A cell as read-excel-file reads it: its type and style, the text of its last <v>, and its <is> text, a run's <t>s joined and a phonetic run's left out. */
interface Cell {
  row: number;
  column: number;
  t: string | undefined;
  s: string | undefined;
  v: string | undefined;
  inline: string | undefined;
  /** It holds a <v>, an <is> or an <f>. */
  value: boolean;
  formula: boolean;
  /** The elements open inside it now, as the library tracks them. */
  open: { v: boolean; is: boolean; t: boolean; r: boolean; rPh: boolean };
}

/** A cell written for the library: its address, type, style (as the number the library reads it as) and values, and nothing else. */
function cellXml(cell: Cell): string {
  let xml = `<c r="${columnLetter(cell.column)}${cell.row}"`;
  if (cell.t) xml += ` t=${quoted(cell.t)}`;
  if (cell.s) xml += ` s="${Number(cell.s)}"`;
  xml += '>';
  if (cell.v !== undefined) xml += `<v>${escapeText(cell.v)}</v>`;
  if (cell.inline !== undefined) xml += `<is><t>${escapeText(cell.inline)}</t></is>`;
  return `${xml}</c>`;
}

/**
 * What the sheet's XML says about its reach, read the way read-excel-file reads it: tags with or
 * without a prefix, either quote, every row and cell reference counted (empty rows too, since the
 * library makes an array for each). A reference that isn't plainly a row number or a cell address (A1
 * to ZZZ…) refuses the sheet: where two readers might read it differently, the cap fails closed. The
 * sheet is then written again from these tokens alone, each row under its number and each cell under
 * its address: a row with none takes its first cell's row, else the one after the last row's, as the
 * library places it; a cell with none takes the next column, as a spreadsheet places it (the library
 * itself can't read one). So the library reads only what the scan read (the ruling at Task 1's head).
 * A cell with no value is left out, since the library reads it as empty whatever its type, so the
 * written sheet is never larger than the file's (wave 4b's review, S-I1); and the scan stops as soon as
 * its rows or a valued column pass the caps, writing nothing past them, with `xml` left empty: the
 * caller refuses it. `strings` are the shared strings, for counting each cell's text.
 */
export function scanSheet(name: string, xml: string, strings: readonly string[] = []): ScanResult {
  const work = { steps: 0 };
  const scan: SheetScan = { name, rows: 0, lastColumn: -1, formulas: [], errors: [], characters: 0, xml: '' };
  const written: string[] = [];
  let rowsSeen = 0;
  let lastRow = 0;
  const now: { row: { number: number | undefined; column: number; cells: string[] } | null; cell: Cell | null } = { row: null, cell: null };
  let problem = '';
  const reach = (row: number) => {
    scan.rows = Math.max(scan.rows, row, rowsSeen);
  };
  const pastCaps = () => scan.rows > MAX_IMPORT_ROWS || scan.lastColumn >= MAX_IMPORT_COLUMNS;
  const closeRow = () => {
    const row = now.row;
    if (!row) return;
    const number = row.number ?? lastRow + 1;
    reach(number);
    if (!pastCaps()) written.push(`<row r="${number}">${row.cells.join('')}</row>`);
    lastRow = number;
    now.row = null;
  };
  const closeCell = () => {
    const cell = now.cell;
    if (!cell) return;
    const text = cell.t === 's' ? (cell.v ? strings[Number(cell.v)] : undefined) : cell.t === 'inlineStr' ? cell.inline : cell.v;
    scan.characters += text?.length ?? 0;
    if (cell.value) {
      scan.lastColumn = Math.max(scan.lastColumn, cell.column);
      const address = `${columnLetter(cell.column)}${cell.row}`;
      if (cell.t === 'e') scan.errors.push(address);
      else if (cell.formula) scan.formulas.push(address);
    }
    if (!pastCaps() && ((cell.v ?? '') !== '' || (cell.inline ?? '') !== '')) now.row?.cells.push(cellXml(cell));
    now.cell = null;
  };
  const outcome = readTags(
    xml,
    work,
    (tag) => {
      const cell = now.cell;
      if (tag.name === 'row') {
        if (tag.closing) {
          if (!now.row || cell) problem = 'its rows are out of place';
          closeRow();
        } else {
          if (now.row) problem = 'its rows are out of place';
          const r = tag.attributes.get('r');
          if (r !== undefined && !ROW_NUMBER.test(r)) problem = 'a row number it cannot check';
          rowsSeen += 1;
          now.row = { number: r === undefined ? undefined : Number(r), column: -1, cells: [] };
          reach(now.row.number ?? 0);
          if (tag.selfClosing) closeRow();
        }
      } else if (tag.name === 'c') {
        if (tag.closing) {
          if (!cell) problem = 'its cells are out of place';
          closeCell();
        } else {
          const row = now.row;
          if (!row || cell) problem = 'its cells are out of place';
          if (!row || problem !== '') return false;
          const r = tag.attributes.get('r');
          const address = r === undefined ? null : CELL_ADDRESS.exec(r);
          if (r !== undefined && !address) problem = 'a cell address it cannot check';
          const at = address ? Number(address[2]) : (row.number ?? lastRow + 1);
          row.number ??= at;
          row.column = address ? columnIndex(address[1] ?? 'A') : row.column + 1;
          reach(at);
          now.cell = {
            row: at,
            column: row.column,
            t: attributeOf(tag, 't'),
            s: attributeOf(tag, 's'),
            v: undefined,
            inline: undefined,
            value: false,
            formula: false,
            open: { v: false, is: false, t: false, r: false, rPh: false },
          };
          if (tag.selfClosing) closeCell();
        }
      } else if (cell) {
        // The elements inside a cell, as the library tracks them: each opened, then closed.
        const opened = !tag.closing && !tag.selfClosing;
        if (tag.name === 'v') {
          if (!tag.closing) cell.value = true;
          cell.open.v = opened;
          if (!opened) cell.v ??= '';
        } else if (tag.name === 'is') {
          if (!tag.closing) {
            cell.value = true;
            cell.inline = '';
          }
          cell.open.is = opened;
        } else if (tag.name === 't' || tag.name === 'r' || tag.name === 'rPh') {
          cell.open[tag.name] = opened;
        } else if (tag.name === 'f' && !tag.closing) {
          cell.value = true;
          cell.formula = true;
        }
      }
      return problem === '' && !pastCaps();
    },
    (start, end) => {
      const cell = now.cell;
      if (!cell) return;
      if (cell.open.v) cell.v = decodeXml(xml.slice(start, end));
      else if (cell.open.is && !cell.open.rPh && cell.open.t) {
        const text = decodeXml(xml.slice(start, end));
        cell.inline = cell.open.r ? (cell.inline ?? '') + text : text;
      }
    },
  );
  if (outcome === 'done' && (now.row || now.cell)) problem = 'it ends inside a row or a cell';
  if (outcome === 'malformed') problem = 'its markup is malformed';
  if (problem !== '') return { ok: false, reason: problem, steps: work.steps };
  // Stopped at a cap: nothing is written, and the caller refuses the sheet by its rows and columns.
  if (outcome === 'stopped') return { ok: true, ...scan, steps: work.steps };
  return { ok: true, ...scan, xml: `<worksheet xmlns="${MAIN}"><sheetData>${written.join('')}</sheetData></worksheet>`, steps: work.steps };
}

/**
 * The shared strings as read-excel-file reads them, `_xHHHH_` escapes left for the library to decode:
 * each <si>'s <t>, or its runs' <t>s joined, a phonetic run's left out. null when the markup is malformed.
 */
function scanStrings(xml: string, work: { steps: number }): string[] | null {
  const strings: string[] = [];
  let current: string | undefined;
  const open = { t: false, r: false, rPh: false };
  const outcome = readTags(
    xml,
    work,
    (tag) => {
      if (tag.name === 'si') {
        if (!tag.closing) {
          current = '';
          Object.assign(open, { t: false, r: false, rPh: false });
        }
        if ((tag.closing || tag.selfClosing) && current !== undefined) {
          strings.push(current);
          current = undefined;
        }
      } else if (current !== undefined && (tag.name === 't' || tag.name === 'r' || tag.name === 'rPh')) {
        open[tag.name] = !tag.closing && !tag.selfClosing;
      }
      return true;
    },
    (start, end) => {
      if (current === undefined || open.rPh || !open.t) return;
      const text = decodeXml(xml.slice(start, end));
      current = open.r ? current + text : text;
    },
  );
  return outcome === 'malformed' ? null : strings;
}

/** A number format as read-excel-file keeps it: its id, and from id 100 its template. */
interface NumberFormat {
  id: number;
  template?: string | undefined;
}

/**
 * Each cell style's number format, by its place among <cellXfs>, as read-excel-file reads styles: the
 * style's own numFmtId, looked up among the <numFmt>s read so far, else the base style's (<cellStyleXfs>,
 * by a non-zero xfId), which has no template. null when the markup is malformed.
 */
function scanStyles(xml: string, work: { steps: number }): (NumberFormat | undefined)[] | null {
  const formats = new Map<number, NumberFormat>();
  const bases: (NumberFormat | undefined)[] = [];
  const styles: (NumberFormat | undefined)[] = [];
  const within = { bases: false, styles: false };
  const outcome = readTags(xml, work, (tag) => {
    if (tag.name === 'cellStyleXfs') within.bases = !tag.closing && !tag.selfClosing;
    else if (tag.name === 'cellXfs') within.styles = !tag.closing && !tag.selfClosing;
    else if (tag.closing) return true;
    else if (tag.name === 'numFmt') {
      const id = Number(attributeOf(tag, 'numFmtId'));
      formats.set(id, id >= 100 ? { id, template: attributeOf(tag, 'formatCode') } : { id });
    } else if (tag.name === 'xf' && (within.bases || within.styles)) {
      const own = attributeOf(tag, 'numFmtId');
      const id = Number(own);
      if (within.bases) bases.push(own ? { id } : undefined);
      else {
        const base = Number(attributeOf(tag, 'xfId'));
        styles.push(own ? (formats.get(id) ?? { id }) : base ? bases[base] : undefined);
      }
    }
    return true;
  });
  return outcome === 'malformed' ? null : styles;
}

/**
 * The styles written for the library: each cell style in its place, a number format with a template
 * under an id of the app's own (from 164, one per id the file used), one without as its id, below 100
 * (the library's own date formats), or none. Each style is a date exactly when the file's was.
 */
function stylesXml(styles: (NumberFormat | undefined)[]): string {
  const ids = new Map<number, number>();
  const numFmts: string[] = [];
  const xfs = styles.map((format) => {
    if (format?.template) {
      let id = ids.get(format.id);
      if (id === undefined) {
        id = 164 + ids.size;
        ids.set(format.id, id);
        numFmts.push(`<numFmt numFmtId="${id}" formatCode=${quoted(format.template)}/>`);
      }
      return `<xf numFmtId="${id}"/>`;
    }
    return format && format.id < 100 ? `<xf numFmtId="${format.id}"/>` : '<xf/>';
  });
  return `<styleSheet xmlns="${MAIN}"><numFmts>${numFmts.join('')}</numFmts><cellXfs>${xfs.join('')}</cellXfs></styleSheet>`;
}

const refuse = (message: string): { ok: false; errors: Issue[] } => ({ ok: false, errors: [{ line: 0, message }] });
const unreadable = (fileName: string, why: string) => refuse(`${fileName} isn't an .xlsx workbook this app can read (${why}).`);

const RELATIONSHIP_BASES = ['http://schemas.openxmlformats.org/officeDocument/2006/relationships/', 'http://purl.oclc.org/ooxml/officeDocument/relationships/'];
/** A relationship's Target as a part's path in the zip, as read-excel-file resolves it. */
const partOf = (target: string) => (target.startsWith('/') ? target.slice(1) : `xl/${target}`);

interface Listing {
  /** The workbook's sheets in order, as read-excel-file lists them (a `<sheet>` with a name), each with the part its relationship names. */
  sheets: { name: string; path: string | undefined }[];
  /** The shared strings' part and the styles' part: the last relationship to each, else where they usually are. */
  strings: string;
  styles: string;
  /** Dates count from 1904: the first <workbookPr> says date1904="1". */
  epoch1904: boolean;
}

/** What workbook.xml and its relationships say; null when either is malformed. */
function listSheets(parts: Unzipped): Listing | null {
  const text = (path: string) => new TextDecoder().decode(parts[path] ?? new Uint8Array(0));
  const work = { steps: 0 };
  const targets = new Map<string, string>();
  const listing: Listing = { sheets: [], strings: 'xl/sharedStrings.xml', styles: 'xl/styles.xml', epoch1904: false };
  let ambiguous = false;
  const relationships = readTags(text('xl/_rels/workbook.xml.rels'), work, (tag) => {
    const type = attributeOf(tag, 'Type') ?? '';
    const target = attributeOf(tag, 'Target');
    const id = attributeOf(tag, 'Id');
    if (tag.name !== 'Relationship' || tag.closing || target === undefined) return true;
    const is = (kind: string) => RELATIONSHIP_BASES.some((base) => type === `${base}${kind}`);
    if (is('sharedStrings')) listing.strings = partOf(target);
    else if (is('styles')) listing.styles = partOf(target);
    else if (is('worksheet') && id !== undefined) {
      // Fail closed where a reader could take one part for another: an escape in an Id or Target, or two Ids that are one.
      if (ESCAPED.test(id) || ESCAPED.test(target) || targets.has(id)) ambiguous = true;
      targets.set(id, partOf(target));
    }
    return true;
  });
  let workbookPr = false;
  const workbook = readTags(text('xl/workbook.xml'), work, (tag) => {
    const name = tag.attributes.get('name');
    const relationId = attributeOf(tag, 'id') ?? '';
    if (ESCAPED.test(relationId)) ambiguous = true;
    if (tag.name === 'workbookPr' && !tag.closing && !workbookPr) {
      workbookPr = true;
      listing.epoch1904 = attributeOf(tag, 'date1904') === '1';
    }
    if (tag.name === 'sheet' && !tag.closing && name) listing.sheets.push({ name: decodeName(name), path: targets.get(relationId) });
    return true;
  });
  return relationships === 'malformed' || workbook === 'malformed' || ambiguous ? null : listing;
}

/**
 * The workbook read-excel-file is handed, all of it written by the app (the ruling at Task 1's head):
 * a workbook.xml and relationships naming the scanned sheets alone, at fixed paths, the cards sheet
 * first; each sheet as the scan wrote it; the shared strings and the styles as the app read them; and
 * no other part. So the library resolves no sheet or part the scan didn't read.
 */
function writtenWorkbook(sheets: SheetScan[], strings: string[], styles: (NumberFormat | undefined)[], epoch1904: boolean): Uint8Array {
  const relationships = RELATIONSHIP_BASES[0] ?? '';
  const parts: Record<string, string> = {
    'xl/workbook.xml': `<workbook xmlns="${MAIN}" xmlns:r="${relationships.slice(0, -1)}">${epoch1904 ? '<workbookPr date1904="1"/>' : ''}<sheets>${sheets.map((_, i) => `<sheet name="${i === 0 ? 'cards' : SETTINGS_SHEET}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${relationships}worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="strings" Type="${relationships}sharedStrings" Target="sharedStrings.xml"/><Relationship Id="styles" Type="${relationships}styles" Target="styles.xml"/></Relationships>`,
    'xl/sharedStrings.xml': `<sst xmlns="${MAIN}">${strings.map((s) => `<si><t>${escapeText(s)}</t></si>`).join('')}</sst>`,
    'xl/styles.xml': stylesXml(styles),
  };
  sheets.forEach((sheet, i) => {
    parts[`xl/worksheets/sheet${i + 1}.xml`] = sheet.xml;
  });
  return zipSync(Object.fromEntries(Object.entries(parts).map(([path, xml]) => [path, strToU8(xml)])), { level: 0 });
}

/** The sheet holding the deck's settings: named "settings", in any case. */
const isSettingsSheet = (name: string) => name.trim().toLowerCase() === SETTINGS_SHEET;

interface OpenedWorkbook {
  ok: true;
  /** The workbook the app wrote for the library: the cards sheet, then the settings sheet if there is one. */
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
 * settings sheet scanned against the caps (the library pads each sheet it reads to its used range),
 * and written again, with the shared strings and styles, as the only workbook read-excel-file sees;
 * or why the file is refused, before anything is parsed.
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
  const settings = listed.sheets.findIndex((sheet) => isSettingsSheet(sheet.name));
  const cards = listed.sheets.findIndex((sheet) => !isSettingsSheet(sheet.name));
  if (cards < 0) return refuse(`${fileName} has no sheet of cards; the first sheet holds them.`);
  const text = (path: string) => new TextDecoder().decode(parts[path] ?? new Uint8Array(0));
  const work = { steps: 0 };
  // The shared strings first: each cell that names one counts its characters.
  const strings = scanStrings(text(listed.strings), work);
  if (!strings) return unreadable(fileName, "its shared strings can't be checked: their markup is malformed");
  const scans: SheetScan[] = [];
  let characters = 0;
  for (const place of [cards, settings]) {
    const sheet = listed.sheets[place];
    if (!sheet) continue;
    const xml = sheet.path === undefined ? undefined : parts[sheet.path];
    if (!xml) return unreadable(fileName, `the sheet "${sheet.name}" has no part in the file`);
    const scanned = scanSheet(sheet.name, new TextDecoder().decode(xml), strings);
    if (!scanned.ok) return unreadable(fileName, `the sheet "${sheet.name}" can't be checked: ${scanned.reason}`);
    if (scanned.rows > MAX_IMPORT_ROWS || scanned.lastColumn >= MAX_IMPORT_COLUMNS) {
      return refuse(
        `The sheet "${sheet.name}" uses ${count(scanned.rows, 'row')} and ${count(scanned.lastColumn + 1, 'column')}; a deck's sheet can use ${MAX_IMPORT_ROWS.toLocaleString('en')} rows and ${MAX_IMPORT_COLUMNS} columns (A to ${columnLetter(MAX_IMPORT_COLUMNS - 1)}). Delete what lies past them, such as a stray value far down or to the right, and import it again.`,
      );
    }
    // One shared string named by many cells is one string in the file but that many in the deck (the end council's reliability 1).
    characters += scanned.characters;
    if (characters > MAX_IMPORT_CHARACTERS) {
      return refuse(
        `${fileName}'s cells hold more than ${MAX_IMPORT_CHARACTERS.toLocaleString('en')} characters of text in all, more than a deck's workbook may: a value shown in many cells counts in each. Shorten the long values, or split the cards into smaller decks, and import it again.`,
      );
    }
    scans.push(scanned);
  }
  const styles = scanStyles(text(listed.styles), work);
  if (!styles) return unreadable(fileName, "its styles can't be checked: their markup is malformed");
  const [scan] = scans;
  if (!scan) return unreadable(fileName, 'its sheet of cards was not read');
  const workbook = writtenWorkbook(scans, strings, styles, listed.epoch1904);
  return {
    ok: true,
    workbook: workbook.buffer.slice(workbook.byteOffset, workbook.byteOffset + workbook.byteLength) as ArrayBuffer,
    names: listed.sheets.map((sheet) => sheet.name),
    cards,
    settings: settings < 0 ? undefined : settings,
    scan,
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
    // The workbook the app wrote holds the cards sheet first and the settings sheet, if any, second.
    cardsData = await readSheet(opened.workbook, 1, { trim: false });
    settingsData = opened.settings === undefined ? undefined : await readSheet(opened.workbook, 2, { trim: false });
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
  const read = deckFromRows(headerLines, cards, fileName, { maxSides: MAX_IMPORT_COLUMNS, maxNameChars: MAX_NAME_CHARS });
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
