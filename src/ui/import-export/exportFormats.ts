// The formats Export offers, one entry each (spec, The editor, import and export › Export), and the
// builders Import's "Download for your repo" reuses. Phase 4 appends the .apkg entry, with its card
// type picker.
import { BOM, convertDeck, distinctPaths, fileBase, writeAnkiText, writeCsv, writeXlsx, type ConvertResult } from '../../convert';
import { count, nameFromFile, readRows, type Deck, type Issue } from '../../format';
import { FORMULA_START } from '../../progress';
import type { LoadedDeck } from '../../store';
import { textBlob } from '../download';
import { isDeckCandidate, MAX_DECK_BYTES } from '../library/refresh';

export interface ExportFile {
  name: string;
  blob: Blob;
  warnings?: Issue[];
}

export interface ExportOption {
  id: string;
  label: string;
  hint?: string;
  build(decks: LoadedDeck[]): Promise<ExportFile[]>;
}

/** Why an export made no file: each issue names its deck. The one error class the page's writers throw. */
export class ExportError extends Error {
  constructor(readonly issues: Issue[]) {
    super(issues.map((i) => i.message).join(' '));
    this.name = 'ExportError';
  }
}

/** What a build that threw says: an ExportError's issues, else the error's own words. */
export const issuesOf = (error: unknown): Issue[] =>
  error instanceof ExportError ? error.issues : [{ line: 0, message: error instanceof Error ? error.message : String(error) }];

/**
 * A file name per deck: its own file's name, so a repo deck exported, edited and committed again
 * stays the deck its progress and review log belong to (the Phase 3 start council's goal fit 6);
 * a repeat numbered "-2", "-3" by distinctPaths, which never takes another deck's name.
 */
export function exportNames(decks: LoadedDeck[], extension: string): string[] {
  const names = decks.map((d) => `${nameFromFile(d.path) || fileBase(d.deck.settings.deck) || 'deck'}.${extension}`);
  return distinctPaths(names, { extension, ignoreCase: true });
}

/**
 * How many cells of `text`, split at `separator`, start like a formula. A header line is written raw,
 * so a deck name such as `Words, "basic" set` isn't valid CSV and readRows refuses it; then each line
 * is split at the separator and a leading quote dropped. That may count a cell more or less than a
 * spreadsheet would, which is harmless: the result is only a warning, never a rewrite (the Task 8
 * standards review, I2).
 */
function formulaCells(text: string, separator: string): number {
  try {
    return readRows(text, separator).cells.flat().filter((cell) => FORMULA_START.test(cell)).length;
  } catch {
    return text.split('\n').flatMap((line) => line.split(separator)).filter((cell) => FORMULA_START.test(cell.trim().replace(/^"+/, ''))).length;
  }
}

/**
 * The cells of a CSV or TSV a spreadsheet may read as a formula (council S14): a warning, never a
 * rewrite, so a formula card comes back as it went out. Every cell of the written file counts, its
 * header lines' too, so a deck name, a side name or a tag is warned about as a value is (the Phase 3
 * start council's security F2). The signs are those Phase 2's review log escapes (FORMULA_START).
 */
export function formulaWarnings(text: string, separator: ',' | '\t'): Issue[] {
  // A .csv may be opened splitting at ; (many European locales) or a tab, so those cells count too,
  // and the largest count is reported; values stay as written (council S14), only the warning widens.
  const body = text.startsWith(BOM) ? text.slice(BOM.length) : text;
  const cells = Math.max(...(separator === ',' ? [',', ';', '\t'] : ['\t']).map((s) => formulaCells(body, s)));
  if (cells === 0) return [];
  return [{ line: 0, message: `In ${count(cells, 'cell')}, the first character other than white space is =, +, -, @ or ", which a spreadsheet may read as a formula when it opens this file. To edit in Excel, export .xlsx instead.` }];
}

/** A writer's text, or ExportError naming the deck. */
function written(d: LoadedDeck, result: ConvertResult): string {
  if (!result.ok) throw new ExportError(result.errors.map((e) => ({ ...e, message: `${d.deck.settings.deck}: ${e.message}` })));
  return result.text;
}

/**
 * A file a repo's refresh would skip for its size: one it reads as a deck (isDeckCandidate, so an
 * Anki text file's ".anki.txt" too) over MAX_DECK_BYTES. The one rule Export's note and Import's
 * download status both use (wave 4b's review, M3).
 */
export const skippedInRepo = (file: { name: string; blob: Blob }) => isDeckCandidate(file.name) && file.blob.size > MAX_DECK_BYTES;

/**
 * One file per deck, named by exportNames, each with what its writer warned about; a deck file the
 * Library would skip in a repo, for its size, says so: Import reads files up to 10 MB, so a deck kept
 * from one can pass the 2 MB the Library reads from a repo (the end council's reliability 2).
 */
function perDeck(extension: string, make: (d: LoadedDeck, name: string) => Promise<{ blob: Blob; warnings: Issue[] }> | { blob: Blob; warnings: Issue[] }) {
  return async (decks: LoadedDeck[]): Promise<ExportFile[]> => {
    const names = exportNames(decks, extension);
    return Promise.all(
      decks.map(async (d, i) => {
        const name = names[i] ?? '';
        const { blob, warnings: made } = await make(d, name);
        const tooLarge = skippedInRepo({ name, blob });
        const warnings = tooLarge
          ? [
              ...made,
              {
                line: 0,
                message: `It is ${(blob.size / 1_000_000).toFixed(1)} MB, and no device will read it from a repo: the Library reads a deck file of up to ${MAX_DECK_BYTES / 1_000_000} MB. Split it into smaller decks before committing it.`,
              },
            ]
          : made;
        return { name, blob, ...(warnings.length > 0 ? { warnings } : {}) };
      }),
    );
  };
}

const spreadsheet = (separator: ',' | '\t', type: string) => (d: LoadedDeck, name: string) => {
  const text = written(d, writeCsv(d.deck, separator, name));
  return { blob: textBlob(text, type), warnings: formulaWarnings(text, separator) };
};
const deckFile = (format: Deck['format'], type: string) => (d: LoadedDeck, name: string) => ({
  blob: textBlob(written(d, convertDeck(d.deck, format, { fileName: name })), type),
  warnings: [],
});

export const EXPORT_OPTIONS: ExportOption[] = [
  { id: 'table', label: 'Table (.txt)', build: perDeck('txt', deckFile('table', 'text/plain')) },
  { id: 'blocks', label: 'Blocks (.md)', build: perDeck('md', deckFile('blocks', 'text/markdown')) },
  {
    id: 'csv',
    label: 'CSV (.csv)',
    hint: 'For scripts and spreadsheets. To edit in Excel, choose .xlsx: a spreadsheet may read a value that starts with =, +, -, @ or ", as a formula.',
    build: perDeck('csv', spreadsheet(',', 'text/csv')),
  },
  {
    id: 'tsv',
    label: 'TSV (.tsv)',
    hint: 'Tab-separated, for scripts and for pasting into a spreadsheet. To edit in Excel, choose .xlsx: a spreadsheet may read a value that starts with =, +, -, @ or ", as a formula.',
    build: perDeck('tsv', spreadsheet('\t', 'text/tab-separated-values')),
  },
  {
    id: 'xlsx',
    label: 'Excel workbook (.xlsx)',
    hint: 'The cards on the first sheet, the settings on a sheet named "settings". Edit it in Excel or Numbers, then import it here.',
    build: perDeck('xlsx', (d) => writeXlsx(d.deck)),
  },
  {
    id: 'anki-text',
    label: 'Anki text (.txt)',
    hint: "In Anki, choose File › Import, and a note type with a field for each side. Images and sounds aren't included.",
    build: perDeck('anki.txt', (d) => {
      const { text, warnings } = writeAnkiText(d.deck);
      return { blob: textBlob(text, 'text/plain'), warnings };
    }),
  },
];
