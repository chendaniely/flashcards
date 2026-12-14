// The table format: one card per line, Anki's text-import headers plus the app's own
// (docs/deck-format.md, "The table format"). One reader for every table: deck files, CSV and TSV
// from spreadsheets, and (through readRows and deckFromRows) the rows of .xlsx and Anki text.
import {
  defaultDirections,
  extensionOf,
  formatDirection,
  hasDefaultDirections,
  nameFromFile,
  normalValue,
  parseDirections,
  parseKey,
  separatorFromHeader,
  repeatedKeyWarning,
  separatorName,
  longName,
  sideNames,
  tooManySides,
} from './settings';
import type { Card, Deck, Issue, ReadLimits, ReadResult, SettingName, TableLayout } from './types';
import { readWork } from './work';

/** The headers this app reads; any other #name: line is reported and left out on save. */
const KNOWN_HEADERS = new Set(['separator', 'html', 'deck', 'columns', 'tags column', 'key', 'tts', 'directions']);
const HEADER = /^#([^:]+):(.*)$/;
/**
 * Excel pads a saved sheet's short rows with separators, so `#deck:HSK,,,` means `HSK`. A match
 * starts only where a run of separators starts (the lookbehind), so each run is scanned once and the
 * trim takes time linear in the line; `/[,;\t]+$/` retried a run from each of its characters, and an
 * 80 KB `#deck:,,,…,x` line froze the tab for 13 s (Phase 3 Task 6's standards review, S-I4).
 */
export const PADDING = /(?<![,;\t])[,;\t]+$/;

/**
 * Splits text into rows of cells, honouring double-quoted cells ("" for a quote, line breaks
 * allowed). Cells are trimmed; blank lines and rows whose cells are all empty are skipped. `lines`
 * gives each row's first line, 1-based, in `text`. Lines starting with # get no special meaning.
 */
export function readRows(text: string, separator: string): { cells: string[][]; lines: number[] } {
  const result = scanRows(text, 1, separator);
  if ('error' in result) throw new Error(result.error.message);
  return result;
}

function scanRows(text: string, startLine: number, separator: string): { cells: string[][]; lines: number[] } | { error: Issue } {
  const cells: string[][] = [];
  const lines: number[] = [];
  let line = startLine;
  let i = 0;
  while (i < text.length) {
    // Skip blank (or whitespace-only) lines between rows.
    const lineEnd = text.indexOf('\n', i) < 0 ? text.length : text.indexOf('\n', i);
    if (!text.slice(i, lineEnd).trim()) {
      line += 1;
      i = lineEnd + 1;
      continue;
    }
    const rowLine = line;
    const row: string[] = [];
    let atRowEnd = false;
    while (!atRowEnd) {
      // Leading spaces before a quote don't count.
      let j = i;
      while (text[j] === ' ' && separator !== ' ') j += 1;
      if (text[j] === '"') {
        let value = '';
        j += 1;
        for (;;) {
          if (j >= text.length) {
            return { error: { line: rowLine, message: `Line ${rowLine} opens a quoted cell that never closes.` } };
          }
          if (text[j] === '"') {
            if (text[j + 1] === '"') {
              value += '"';
              j += 2;
              continue;
            }
            j += 1;
            break;
          }
          if (text[j] === '\n') line += 1;
          value += text[j];
          j += 1;
        }
        // After the closing quote: spaces, then the separator or the end of the row.
        while (text[j] === ' ' && separator !== ' ') j += 1;
        if (j < text.length && text[j] !== separator && text[j] !== '\n') {
          return { error: { line, message: `Line ${line} has text after a quoted cell's closing quote.` } };
        }
        row.push(value.trim());
        i = j;
      } else {
        let end = i;
        while (end < text.length && text[end] !== separator && text[end] !== '\n') end += 1;
        row.push(text.slice(i, end).trim());
        i = end;
      }
      if (i >= text.length || text[i] === '\n') {
        atRowEnd = true;
        if (i < text.length) {
          line += 1;
          i += 1;
        }
      } else {
        i += 1; // past the separator
      }
    }
    if (row.some((cell) => cell)) {
      cells.push(row);
      lines.push(rowLine);
    }
  }
  return { cells, lines };
}

/** Whether a line is a header line this format reads as a setting: `#name:value`, a known name in any case. */
export function isHeaderLine(line: string): boolean {
  const match = HEADER.exec(line.replace(PADDING, ''));
  return match !== null && KNOWN_HEADERS.has(match[1].trim().toLowerCase());
}

/** The first of tab, pipe, comma and semicolon a line holds; tab when it holds none. */
function guessSeparator(line: string): string {
  return ['\t', '|', ',', ';'].find((char) => line.includes(char)) ?? '\t';
}

/** A spreadsheet's CSV uses commas, or semicolons where the comma is the decimal mark. */
function csvSeparator(line: string): string {
  return line.includes(';') && !line.includes(',') ? ';' : ',';
}

interface Headers {
  values: Record<string, string>;
  lines: Record<string, number>;
  /** False for a plain spreadsheet: no header lines at all. */
  present: boolean;
  /** With no `columns`, whether the first row names the sides (a plain spreadsheet, deckFromRows). */
  firstRowNamesSides: boolean;
}

/** Builds a deck from header values and rows of cells; the shared half of every table reader. */
function buildDeck(
  headers: Headers,
  rows: string[][],
  rowLines: number[],
  fileName: string,
  fallbackSeparator: string,
  warnings: Issue[],
  limits: ReadLimits,
): ReadResult {
  const header = (name: string) => headers.values[name];
  const lineOf = (name: string) => headers.lines[name] ?? 0;
  const hasHeaders = headers.present;

  let separator = fallbackSeparator;
  if (header('separator') !== undefined) {
    const parsed = separatorFromHeader(header('separator') ?? '');
    if (!parsed) {
      const line = lineOf('separator');
      return { ok: false, errors: [{ line, message: `Line ${line}: "${header('separator')}" isn't a separator; use Pipe, Tab, Comma, Semicolon, Colon, Space or one character.` }] };
    }
    separator = parsed;
  }

  let sides: string[];
  let sidesLine: number;
  let cardRows = rows;
  let cardLines = rowLines;
  if (header('columns') !== undefined) {
    sides = (header('columns') ?? '').split(separator).map((side) => side.trim());
    sidesLine = lineOf('columns');
  } else if (headers.firstRowNamesSides && rows.length > 0) {
    sides = rows[0];
    sidesLine = rowLines[0];
    cardRows = rows.slice(1);
    cardLines = rowLines.slice(1);
  } else {
    return { ok: false, errors: [{ line: 1, message: 'No side names: add a #columns: line naming the sides, or make the first row name them.' }] };
  }
  // Import's side cap, before any card is built: filling and checking cards costs cards × sides.
  const tooWide = tooManySides(header('deck') || nameFromFile(fileName), sides.length, limits);
  if (tooWide) return { ok: false, errors: [tooWide] };
  // Import's name cap too: every card keeps its side names.
  const tooLong = longName([{ what: "The deck's name", name: header('deck')?.trim() }, ...sideNames(sides)], limits.maxNameChars);
  if (tooLong) return { ok: false, errors: [tooLong] };
  if (sides.every((side) => !side)) return { ok: false, errors: [{ line: sidesLine, message: `Line ${sidesLine} names no sides.` }] };
  // A first row naming one side is a text file (a LICENSE.txt), or a sentence above a pasted deck,
  // not a deck: refuse it rather than read every line as a one-sided card (goal F1).
  if (header('columns') === undefined && sides.filter(Boolean).length < 2) {
    return { ok: false, errors: [{ line: sidesLine, message: `Line ${sidesLine} names one side, and a deck needs at least two. If you pasted it, paste only the deck itself.` }] };
  }

  const settingLines: Partial<Record<SettingName, number>> = { sides: sidesLine };
  let tags: string | undefined;
  if (header('tags column') !== undefined) {
    const column = Number(header('tags column'));
    const line = lineOf('tags column');
    if (!Number.isInteger(column) || column < 1 || column > sides.length) {
      return { ok: false, errors: [{ line, message: `Line ${line}: #tags column:${header('tags column')} isn't one of the ${sides.length} columns.` }] };
    }
    tags = sides[column - 1];
    settingLines.tags = line;
  }

  const studied = sides.filter((side) => side !== tags);
  let key = studied.length > 0 ? [studied[0]] : [];
  if (header('key') !== undefined) {
    const parsed = parseKey(header('key') ?? '');
    if (parsed.key.length > 0) key = parsed.key;
    settingLines.key = lineOf('key');
    if (parsed.repeated.length > 0) warnings.push(repeatedKeyWarning(parsed.repeated, lineOf('key')));
  }

  let directions = defaultDirections({ sides, tags });
  if (header('directions') !== undefined) {
    const line = lineOf('directions');
    const parsed = parseDirections(header('directions') ?? '');
    if ('bad' in parsed) return { ok: false, errors: [{ line, message: `Line ${line}: "${parsed.bad}" isn't a direction; write Prompt>Side,Side.` }] };
    directions = parsed.directions;
    settingLines.directions = line;
  }
  if (header('deck') !== undefined) settingLines.deck = lineOf('deck');

  const cards: Card[] = [];
  for (const [index, row] of cardRows.entries()) {
    if (row.length > sides.length) {
      const line = cardLines[index];
      return { ok: false, errors: [{ line, message: `Line ${line} has ${row.length} cells, but there are ${sides.length} sides.` }] };
    }
    const values: Record<string, string> = {};
    let cardTags: string[] = [];
    sides.forEach((side, column) => {
      const cell = (row[column] ?? '').trim();
      if (side === tags) cardTags = cell.split(/\s+/).filter(Boolean);
      else values[side] = cell;
    });
    cards.push({ values, tags: cardTags });
    readWork.cards += 1;
  }
  if (cards.length === 0) warnings.push({ line: sidesLine, message: 'The deck has no cards yet.' });

  const tts = header('tts');
  const deck: Deck = {
    format: 'table',
    settings: {
      deck: header('deck') || nameFromFile(fileName),
      sides,
      key,
      ...(tts ? { tts } : {}),
      directions,
      ...(tags !== undefined ? { tags } : {}),
    },
    cards,
    table: { separator, html: header('html')?.toLowerCase() === 'true', headerLines: hasHeaders },
  };
  return { ok: true, deck, warnings, lines: { cards: cardLines, settings: settingLines } };
}

/**
 * Builds a deck from header values (names without #, lower-case: `separator`, `html`, `deck`,
 * `columns`, `tags column`, `key`, `tts`, `directions`) and rows of cells, as an .xlsx sheet or
 * Anki text gives them. With no `columns`, the first non-empty row names the sides, whatever other
 * headers there are. Lines in the result are 1-based indexes into `rows` (empty rows are skipped
 * but still counted). `limits` are Import's, checked before any card is built.
 */
export function deckFromRows(headerLines: Record<string, string>, rows: string[][], fileName: string, limits: ReadLimits = {}): ReadResult {
  const warnings: Issue[] = [];
  const values: Record<string, string> = {};
  for (const [name, value] of Object.entries(headerLines)) {
    const key = name.trim().toLowerCase();
    if (KNOWN_HEADERS.has(key)) values[key] = value.trim();
    else warnings.push({ line: 0, message: `${name} isn't a setting this app reads; it is left out when the deck is saved.` });
  }
  const trimmed = rows.map((row) => row.map((cell) => cell.trim()));
  const keptIndexes = trimmed.flatMap((row, index) => (row.some((cell) => cell) ? [index] : []));
  const present = Object.keys(headerLines).length > 0;
  const fallback = values.columns !== undefined ? guessSeparator(values.columns) : '|';
  return buildDeck(
    { values, lines: {}, present, firstRowNamesSides: true },
    keptIndexes.map((index) => trimmed[index]),
    keptIndexes.map((index) => index + 1),
    fileName,
    fallback,
    warnings,
    limits,
  );
}

/** Reads a table deck (.txt, .tsv, .csv) into a Deck, before validateDeck; `limits` are Import's, checked before any card is built. */
export function readTable(input: string, fileName: string, limits: ReadLimits = {}): ReadResult {
  const text = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const lines = text.split('\n');
  const values: Record<string, string> = {};
  const headerLineNumbers: Record<string, number> = {};
  const warnings: Issue[] = [];

  // Header lines: #name:value lines at the top, blank lines allowed among them.
  let bodyStart = 0;
  let sawHeader = false;
  for (; bodyStart < lines.length; bodyStart += 1) {
    const raw = lines[bodyStart];
    if (!raw.trim()) continue;
    // A #separator value may itself be , ; or a tab, so only the other headers lose padding.
    const plain = HEADER.exec(raw);
    const match = plain?.[1].trim().toLowerCase() === 'separator' ? plain : HEADER.exec(raw.replace(PADDING, ''));
    if (!match) break;
    sawHeader = true;
    const name = match[1].trim().toLowerCase();
    const lineNumber = bodyStart + 1;
    if (!KNOWN_HEADERS.has(name)) {
      warnings.push({ line: lineNumber, message: `Line ${lineNumber}: #${match[1].trim()} isn't a header this app reads; it is left out when the deck is saved.` });
      continue;
    }
    // A separator of one space or a tab is the whole value; keep it when trimming empties it.
    values[name] = match[2].trim() || (name === 'separator' ? match[2] : '');
    headerLineNumbers[name] = lineNumber;
  }

  const firstLine = values.columns ?? lines.slice(bodyStart).find((line) => line.trim()) ?? '';
  const ext = extensionOf(fileName);
  const fallback = ext === '.csv' ? csvSeparator(firstLine) : ext === '.tsv' ? '\t' : guessSeparator(firstLine);
  const separator = values.separator !== undefined ? (separatorFromHeader(values.separator) ?? fallback) : fallback;

  const read = scanRows(lines.slice(bodyStart).join('\n'), bodyStart + 1, separator);
  if ('error' in read) return { ok: false, errors: [read.error] };
  return buildDeck({ values, lines: headerLineNumbers, present: sawHeader, firstRowNamesSides: !sawHeader }, read.cells, read.lines, fileName, separator, warnings, limits);
}

/** The layout a new table deck gets from its file name: tabs for .tsv, commas for .csv, else pipes. */
export function newTableLayout(fileName: string): TableLayout {
  const ext = extensionOf(fileName);
  return { separator: ext === '.tsv' ? '\t' : ext === '.csv' ? ',' : '|', html: false, headerLines: true };
}

const DEFAULT_LAYOUT: TableLayout = newTableLayout('');

/** One cell, double-quoted when it holds the separator, a quote or a line break. */
function writeCell(value: string, separator: string, firstInRow: boolean): string {
  const needsQuotes =
    value.includes(separator) || value.includes('"') || value.includes('\n') || (firstInRow && value.startsWith('#'));
  return needsQuotes ? `"${value.replaceAll('"', '""')}"` : value;
}

function writeRow(cells: string[], separator: string): string {
  return cells.map((cell, index) => writeCell(cell, separator, index === 0)).join(separator);
}

/**
 * Writes a deck in the table format, in the one standard layout: Anki's headers, then the app's,
 * then one card per line. A deck read without header lines is written without them, unless a
 * setting other than the name needs one.
 */
export function writeTable(deck: Deck): string {
  const layout = deck.table ?? DEFAULT_LAYOUT;
  const { settings } = deck;
  const { separator } = layout;
  const standardDirections = hasDefaultDirections(deck);
  const studied = settings.sides.filter((side) => side !== settings.tags);
  const needsHeaders =
    layout.headerLines ||
    layout.html ||
    settings.key.join(',') !== (studied[0] ?? '') ||
    settings.tts !== undefined ||
    settings.tags !== undefined ||
    !standardDirections;

  const out: string[] = [];
  if (needsHeaders) {
    out.push(`#separator:${separatorName(separator)}`);
    out.push(`#html:${layout.html ? 'true' : 'false'}`);
    out.push(`#deck:${settings.deck}`);
    out.push(`#columns:${settings.sides.join(separator)}`);
    if (settings.tags !== undefined) out.push(`#tags column:${settings.sides.indexOf(settings.tags) + 1}`);
    out.push(`#key:${settings.key.join(',')}`);
    if (settings.tts !== undefined) out.push(`#tts:${settings.tts}`);
    if (!standardDirections) out.push(`#directions:${settings.directions.map(formatDirection).join('; ')}`);
  } else {
    out.push(writeRow(settings.sides, separator));
  }
  for (const card of deck.cards) {
    const cells = settings.sides.map((side) => normalValue(side === settings.tags ? card.tags.join(' ') : (card.values[side] ?? '')));
    out.push(writeRow(cells, separator));
  }
  return out.join('\n') + '\n';
}
