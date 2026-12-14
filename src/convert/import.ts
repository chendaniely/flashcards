// A file from the device → the decks it holds, for Import's preview (S32). One entry point, and one
// switch on the file's type, for every kind of file (the Phase 3 start council's simplicity 5);
// Phase 4 adds '.apkg' to IMPORT_EXTENSIONS and a case to readAny. What a file may cost is checked
// before any card is built (limits.ts; reliability 1 to 3, security F7).
import { count, formatOf, nameFromFile, parseDeck, type DeckFormat, type Issue, type ParseResult } from '../format';
import { isAnkiText, readAnkiText } from './anki-text';
import { MAX_IMPORT_BYTES, MAX_IMPORT_COLUMNS, MAX_IMPORT_ROWS, MAX_NAME_CHARS } from './limits';
import { fileBase } from './paths';
import type { ImportResult } from './types';
import { readXlsx } from './xlsx';

export const IMPORT_EXTENSIONS: string[] = ['.txt', '.md', '.csv', '.tsv', '.xlsx'];

const refuse = (message: string): { ok: false; errors: Issue[] } => ({ ok: false, errors: [{ line: 0, message }] });

/** UTF-8 bytes → text without its byte-order mark; anything else is refused with a way out. */
export function decodeUtf8(bytes: ArrayBuffer, fileName: string): { ok: true; text: string } | { ok: false; errors: Issue[] } {
  try {
    return { ok: true, text: new TextDecoder('utf-8', { fatal: true }).decode(bytes) };
  } catch {
    return refuse(`${fileName} isn't UTF-8 text. In Excel, save it as "CSV UTF-8 (Comma delimited)"; in other programs, choose the UTF-8 encoding.`);
  }
}

/**
 * The text's lines, counted without splitting it, as the readers split them: "\r\n", a lone "\r"
 * (Excel for Mac's "CSV (Macintosh)") and "\n" each end one (Task 6's standards review, S-I3).
 */
function lineCount(text: string): number {
  let lines = 0;
  for (let at = 0; at < text.length; at += 1) {
    const code = text.charCodeAt(at);
    if (code === 13) {
      lines += 1;
      if (text.charCodeAt(at + 1) === 10) at += 1;
    } else if (code === 10) {
      lines += 1;
    }
  }
  const last = text.charCodeAt(text.length - 1);
  return text === '' || last === 10 || last === 13 ? lines : lines + 1;
}

/**
 * A file that holds one deck, its path made from the file's own name ("ch3.xlsx" → "ch3.txt"), so a
 * deck exported, edited in a spreadsheet and imported again keeps its file name, and with it its
 * progress (the Phase 3 start council's goal fit 6). Its flagged keys join its warnings.
 */
function single(read: ParseResult, fileName: string, format: DeckFormat, notes: Issue[] = []): ImportResult {
  if (!read.ok) return read;
  const stem = fileBase(nameFromFile(fileName)) || fileBase(read.deck.settings.deck) || 'deck';
  return {
    ok: true,
    decks: [{ deck: read.deck, media: new Map(), suggestedPath: `${stem}.${format === 'blocks' ? 'md' : 'txt'}`, warnings: [...notes, ...read.warnings, ...read.flagged] }],
  };
}

/**
 * Anki text's decks, kept as every other format's are: a file of one deck is named after the file,
 * without Export's ".anki" ("chapter-3.anki.txt" → "chapter-3.txt"), so a deck exported as Anki text
 * and imported again is the deck it came from (Q&A R3; ruling R11). A file of several decks keeps
 * each one's path from its own Anki deck name, as one file name names none of them. A deck's name is
 * what the file says either way.
 */
function ankiPaths(read: ImportResult, fileName: string): ImportResult {
  const stem = fileBase(nameFromFile(fileName).replace(/\.anki$/i, ''));
  if (!read.ok || read.decks.length !== 1 || stem === '') return read;
  return { ok: true, decks: read.decks.map((d) => ({ ...d, suggestedPath: `${stem}.txt` })) };
}

async function readAny(file: File): Promise<ImportResult> {
  if (/\.xlsx$/i.test(file.name)) return single(await readXlsx(await file.arrayBuffer(), file.name), file.name, 'table');
  const format = formatOf(file.name);
  if (format === null) return refuse(`${file.name} isn't a file this app imports: choose a ${IMPORT_EXTENSIONS.join(', ')} file.`);
  const decoded = decodeUtf8(await file.arrayBuffer(), file.name);
  if (!decoded.ok) return decoded;
  const lines = lineCount(decoded.text);
  if (lines > MAX_IMPORT_ROWS) {
    return refuse(`${file.name} has ${count(lines, 'line')}; Import reads ${MAX_IMPORT_ROWS.toLocaleString('en')} at most. Split it into smaller decks.`);
  }
  if (format === 'table' && isAnkiText(decoded.text)) return ankiPaths(readAnkiText(decoded.text, file.name), file.name);
  const read = parseDeck(decoded.text, file.name, { maxSides: MAX_IMPORT_COLUMNS, maxNameChars: MAX_NAME_CHARS });
  // A deck file may say #html:true, as Anki's text does: only Anki's own header lines send a file to
  // the Anki reader (isAnkiText), so the preview names the choice (Task 6's ruling).
  const html = read.ok && read.deck.table?.html;
  const note = `${file.name} says #html:true, as Anki's text does, but was read as a deck file, its values as Markdown: only a file with Anki's own header lines, as Anki and this app write them (#separator:tab, #html:true), is read as HTML.`;
  return single(read, file.name, format, html ? [{ line: 0, message: note }] : []);
}

/** The decks a file holds, or why it can't be imported. A file's size, and a review log's name, are checked before it is read. */
export async function readImport(file: File): Promise<ImportResult> {
  // A review log is never a deck (docs/deck-format.md, Review logs).
  if (/\.reviews\.tsv$/i.test(file.name)) {
    return refuse(`${file.name} is a review log, not a deck: import it with its deck's Import in the Library, or as part of a progress file in Settings.`);
  }
  if (file.size > MAX_IMPORT_BYTES) {
    return refuse(`${file.name} is ${(file.size / 1_000_000).toFixed(1)} MB; Import reads files up to ${MAX_IMPORT_BYTES / 1_000_000} MB. Split it into smaller decks.`);
  }
  let read: ImportResult;
  try {
    read = await readAny(file);
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    return refuse(`${file.name} couldn't be read: ${why}`);
  }
  if (!read.ok) return read;
  const wide = read.decks.find((d) => d.deck.settings.sides.length > MAX_IMPORT_COLUMNS);
  return wide ? refuse(`${wide.deck.settings.deck} has ${wide.deck.settings.sides.length} sides; a deck from a file can have ${MAX_IMPORT_COLUMNS}.`) : read;
}
