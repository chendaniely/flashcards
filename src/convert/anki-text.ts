// Anki's plain text (S31). Anki 2.1.55 and later write and read header lines at the top of the
// file: #separator, #html, #columns, #deck, #notetype, #tags, and "#guid / #notetype / #deck /
// #tags column:N". Anki's text import reads every leading "#" line as a header and ignores keys it
// doesn't know, and skips any later row starting with "#" as a comment; `make anki-check` imports
// this module's output with Anki's own code (scripts/anki_check.py) to prove it.
import { cardKey, checkRead, classifyValue, clip, count as counted, deckFromRows, differences, formatDirection, longName, nameFromFile, readRows, separatorFromHeader, type Deck, type Issue } from '../format';
import { chooseAnkiKey } from './anki-key';
import { decodeEntities, htmlToMarkdown, LANGUAGE_TAG, markdownToHtml, ttsFromAnki, ttsToAnki } from './html';
import { MAX_IMPORT_BYTES, MAX_IMPORT_COLUMNS, MAX_NAME_CHARS } from './limits';
import { distinctPaths, suggestedPath } from './paths';
import type { ImportedDeck, ImportResult } from './types';

/** Field names of Anki's stock note types, for exports that carry no #columns line. */
const STOCK_FIELDS: Record<string, string[]> = {
  Basic: ['Front', 'Back'],
  'Basic (and reversed card)': ['Front', 'Back'],
  'Basic (optional reversed card)': ['Front', 'Back', 'Add Reverse'],
  'Basic (type in the answer)': ['Front', 'Back'],
  Cloze: ['Text', 'Back Extra'],
};

interface Header {
  separator?: string;
  html: boolean;
  globalTags: string[];
  columns?: string; // raw; split once the separator is known
  columnsAt?: number; // the line's index in the file, for an error on it
  deck?: string;
  notetype?: string;
  guidColumn?: number;
  notetypeColumn?: number;
  deckColumn?: number;
  tagsColumn?: number;
  key?: string;
  tts?: string;
  directions?: string;
}

function readHeader(lines: string[]): { header: Header; count: number } {
  const header: Header = { html: false, globalTags: [] };
  let count = 0;
  for (const raw of lines) {
    const line = raw.replace(/\r$/, '');
    if (count === 0 && line.startsWith('tags:')) {
      header.globalTags = line.slice(5).trim().split(/\s+/).filter(Boolean);
    } else if (!line.startsWith('#')) {
      break;
    } else {
      const colon = line.indexOf(':');
      const key = colon < 0 ? '' : line.slice(1, colon).trim().toLowerCase();
      const value = colon < 0 ? '' : line.slice(colon + 1);
      const word = /^\s*([a-z]+)/i.exec(value)?.[1]?.toLowerCase();
      const number = Number.parseInt(value.trim(), 10);
      if (key === 'separator') header.separator = separatorFromHeader(value) ?? undefined;
      else if (key === 'html') header.html = word === 'true';
      else if (key === 'tags') header.globalTags = value.trim().split(/\s+/).filter(Boolean);
      else if (key === 'columns') [header.columns, header.columnsAt] = [value, count];
      else if (key === 'deck') header.deck = value.trim();
      else if (key === 'notetype') header.notetype = value.trim();
      else if (key === 'guid column' && number > 0) header.guidColumn = number;
      else if (key === 'notetype column' && number > 0) header.notetypeColumn = number;
      else if (key === 'deck column' && number > 0) header.deckColumn = number;
      else if (key === 'tags column' && number > 0) header.tagsColumn = number;
      else if (key === 'key') header.key = value.trim();
      else if (key === 'tts') header.tts = value.trim();
      else if (key === 'directions') header.directions = value.trim();
    }
    count += 1;
  }
  return { header, count };
}

/** The header names Anki's text import reads, and the three this app's writer adds (Anki skips them). */
const ANKI_HEADERS = new Set(['separator', 'html', 'tags', 'columns', 'deck', 'notetype', 'guid column', 'notetype column', 'deck column', 'tags column', 'key', 'tts', 'directions']);
/** The column headers Anki's export writes, which the table format doesn't read without #columns. */
const ANKI_COLUMNS = new Set(['guid column', 'notetype column', 'deck column', 'tags column']);

/**
 * Whether a file is Anki's text, by a positive rule (Task 6's rulings, from Task 5a's forward note and
 * Task 6's review, S-I6): every leading "#" line is a `#name:value` header Anki or writeAnkiText writes,
 * and the file has Anki's shape:
 * - with #columns, "#separator:tab" (in that spelling) and #html:true, as writeAnkiText writes them:
 *   writeTable spells a tab "#separator:Tab" (separatorName), and a deck file may say #html:true too;
 * - without #columns, "#separator:tab" and an #html: line, as Anki 26.9.4 writes every export, or one
 *   of Anki's column headers (#guid, #notetype, #deck or #tags column), which a deck file never needs.
 * Anything else, a sheet whose first column is named "#" or a #deck: line above a header row included,
 * goes to the table reader, which reads it or says what to change.
 */
export function isAnkiText(text: string): boolean {
  const names = new Map<string, string>();
  let tabLine = false;
  // Blank lines among the "#" lines are allowed, as the table format's reader allows them.
  for (const line of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    if (line.trim() === '') continue;
    if (!line.startsWith('#')) break;
    const colon = line.indexOf(':');
    const name = colon < 0 ? '' : line.slice(1, colon).trim().toLowerCase();
    if (!ANKI_HEADERS.has(name)) return false;
    names.set(name, line.slice(colon + 1).trim().toLowerCase());
    if (line.trimEnd() === '#separator:tab') tabLine = true;
  }
  if (names.size === 0) return false;
  if (names.has('columns')) return tabLine && names.get('html') === 'true';
  return (tabLine && names.has('html')) || [...names.keys()].some((name) => ANKI_COLUMNS.has(name));
}

/** Empties the rows Anki skips as comments (a row that starts with an unquoted "#"), keeping lines. */
function blankComments(body: string, separator: string): string {
  let quoted = false;
  return body
    .split('\n')
    .map((line) => {
      const comment = !quoted && line.startsWith('#');
      // A quote opens a cell only where the cell starts (after spaces), as readRows reads it; inside
      // one, "" is a quote and a lone " closes it (the Task 5a standards review, M1).
      let atStart = true;
      for (let i = 0; i < line.length; i += 1) {
        const ch = line[i];
        if (quoted) {
          if (ch !== '"') continue;
          if (line[i + 1] === '"') i += 1;
          else quoted = false;
        } else if (ch === separator) atStart = true;
        else if (ch === ' ' && separator !== ' ') continue;
        else {
          if (ch === '"' && atStart) quoted = true;
          atStart = false;
        }
      }
      return comment ? '' : line;
    })
    .join('\n');
}

/**
 * src/format's readRows, with what it throws (an unclosed quote, text after a closing quote) given
 * back as an error on the file's own line: readRows counts lines from the start of the text it is
 * given, which here starts `offset` lines into the file, after the header lines.
 */
function rowsOf(body: string, separator: string, offset: number): { cells: string[][]; lines: number[] } | { error: Issue } {
  try {
    return readRows(body, separator);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const at = /^Line (\d+)/.exec(message);
    if (!at) return { error: { line: 0, message } };
    const line = Number(at[1]) + offset;
    return { error: { line, message: `Line ${line}${message.slice(at[0].length)}` } };
  }
}

// Each scan stops at the next "<" or "[", so a cell of unclosed openings is read once, not once per
// opening (the Task 5a standards review, I4).
export const MEDIA_FILE = /<img\b[^<>]*?\ssrc=["']?(?!https?:)[^"'\s<>]+|\[sound:(?!https?:)[^[\]\n]+\]/gi;
/** An HTML field's sub- or superscript tag, which Markdown has no form for. Not global: test() keeps no state. */
const SCRIPT = /<su[bp][\s>]/i;

interface Note {
  cells: string[];
  line: number;
}

/** Anki's plain text → one deck per Anki deck and note type in the file. */
export function readAnkiText(text: string, fileName: string): ImportResult {
  const lines = text.replace(/^\uFEFF/, '').split('\n');
  const { header, count } = readHeader(lines);
  const separator = header.separator ?? '\t';
  const read = rowsOf(blankComments(lines.slice(count).join('\n'), separator), separator, count);
  if ('error' in read) return { ok: false, errors: [read.error] };
  const notes: Note[] = read.cells.map((cells, i) => ({ cells, line: (read.lines[i] ?? 0) + count }));
  if (notes.length === 0) return { ok: false, errors: [{ line: 0, message: `${fileName} has no notes.` }] };
  // Tags that apply to every note are copied into each: refuse when the copies alone would be more
  // than a file may hold, before any is made (the Task 5a standards review, I2).
  header.globalTags = [...new Set(header.globalTags)];
  const globalTagsLength = header.globalTags.reduce((sum, tag) => sum + tag.length + 1, 0);
  if (globalTagsLength * notes.length > MAX_IMPORT_BYTES) {
    return {
      ok: false,
      errors: [{ line: 0, message: `${fileName} gives every note ${header.globalTags.length} tags in its tags line, which would make the decks larger than a file may be. Shorten that line, or put the tags on the notes, and import it again.` }],
    };
  }

  const at = (note: Note, column: number | undefined) => (column === undefined ? undefined : note.cells[column - 1]);
  const roles = new Set([header.guidColumn, header.notetypeColumn, header.deckColumn, header.tagsColumn].filter((n) => n !== undefined).map((n) => n - 1));
  const labelRows = header.columns === undefined ? undefined : rowsOf(header.columns, separator, header.columnsAt ?? 0);
  if (labelRows && 'error' in labelRows) return { ok: false, errors: [labelRows.error] };
  const labels = labelRows?.cells[0] ?? (labelRows ? [] : undefined);
  // The widest row, by a loop: a spread of every note's width overflows the stack past about 120,000
  // notes (the Phase 3 start council's reliability 3).
  let width = labels?.length ?? 0;
  for (const note of notes) width = Math.max(width, note.cells.length);
  const fieldColumns = Array.from({ length: width }, (_, i) => i).filter((i) => !roles.has(i));
  // The side cap, before any deck is built: grouping, padding and key choice cost notes x fields.
  if (fieldColumns.length > MAX_IMPORT_COLUMNS) {
    return { ok: false, errors: [{ line: 0, message: `${fileName} has ${fieldColumns.length} fields; a deck from a file can have ${MAX_IMPORT_COLUMNS} sides. Delete the extra columns and import it again.` }] };
  }
  // A deck name and a tag are HTML in an HTML file, written escaped (the Task 5b standards review, I1).
  const plain = (s: string) => (header.html ? decodeEntities(s) : s);
  // Names lose their line breaks as side names do, and the key can't be forged by one (S-M2). The
  // header's names are made once, not once per note (the Task 5a re-review, N2).
  const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();
  const fallbackDeck = oneLine(plain(header.deck ?? '') || nameFromFile(fileName));
  const fallbackNotetype = oneLine(header.notetype ?? '');
  // Import's name cap, before any deck is made: every card keeps its side names, and every deck of a
  // note type its deck's name (wave 4b's reviews, S-I2 and P-I2).
  const longHeader = longName(
    [
      ...(labels ?? []).map((label, i) => ({ what: `Field ${i + 1}'s name`, name: label.trim() })),
      { what: "The #deck: line's deck name", name: header.deck === undefined ? undefined : fallbackDeck },
      { what: "The #notetype: line's note type", name: fallbackNotetype },
    ],
    MAX_NAME_CHARS,
  );
  if (longHeader) return { ok: false, errors: [longHeader] };

  // By deck, then note type: one string each, never a key built per note; `groups` keeps them in the order met.
  const byDeck = new Map<string, Map<string, { deck: string; notetype: string; notes: Note[] }>>();
  const groups: { deck: string; notetype: string; notes: Note[] }[] = [];
  for (const note of notes) {
    const deckCell = plain(at(note, header.deckColumn) ?? '');
    const notetypeCell = at(note, header.notetypeColumn);
    const deck = deckCell ? oneLine(deckCell) : fallbackDeck;
    const notetype = notetypeCell ? oneLine(notetypeCell) : fallbackNotetype;
    if ((deckCell && deck.length > MAX_NAME_CHARS) || (notetypeCell && notetype.length > MAX_NAME_CHARS)) {
      const long = longName([{ what: `Line ${note.line}'s deck name`, name: deckCell ? deck : undefined }, { what: `Line ${note.line}'s note type`, name: notetype }], MAX_NAME_CHARS);
      if (long) return { ok: false, errors: [long] };
    }
    const types = byDeck.get(deck) ?? new Map<string, { deck: string; notetype: string; notes: Note[] }>();
    byDeck.set(deck, types);
    let group = types.get(notetype);
    if (!group) {
      group = { deck, notetype, notes: [] };
      types.set(notetype, group);
      groups.push(group);
    }
    group.notes.push(note);
  }
  // The #columns: names are copied into every deck, and a deck's name into each of its note types'
  // decks: refuse when the copies alone would be more than a file may hold, before any deck is made,
  // as the tags line is (the Task 5a re-review, O2; wave 4b's standards review, I2).
  const labelsLength = (labels ?? []).reduce((sum, label) => sum + label.length, 0);
  const nameLength = (g: { deck: string; notetype: string }) => g.deck.length + ((byDeck.get(g.deck)?.size ?? 0) > 1 && g.notetype ? 3 + g.notetype.length : 0);
  const copies = groups.reduce((sum, g) => sum + labelsLength + nameLength(g), 0);
  if (copies > MAX_IMPORT_BYTES) {
    return {
      ok: false,
      errors: [
        {
          line: 0,
          message: `${fileName}'s field names (#columns:) and deck names, copied into each of its ${groups.length.toLocaleString('en')} decks, come to ${copies.toLocaleString('en')} characters: more than a file may hold. Shorten them, or import fewer decks at a time, and import it again.`,
        },
      ],
    };
  }

  // `speech.lang` is the language of the deck being read: each deck keeps its own (the Task 5a
  // standards review, I5).
  const field = (cell: string, speech: { lang?: string }): string => {
    if (!header.html) return cell.replace(/\u00a0/g, ' ').trim();
    const tts = ttsFromAnki(cell);
    if (tts) {
      speech.lang ??= tts.lang || undefined;
      return `tts:${tts.text}`;
    }
    return htmlToMarkdown(cell);
  };

  const decks: ImportedDeck[] = [];
  const errors: Issue[] = [];
  for (const group of groups) {
    const name = (byDeck.get(group.deck)?.size ?? 0) > 1 && group.notetype ? `${group.deck} · ${group.notetype}` : group.deck;
    const stock = STOCK_FIELDS[group.notetype] ?? [];
    // Anki pads every note to the widest note type: keep the fields up to the last one used.
    let used = stock.length;
    fieldColumns.forEach((col, k) => {
      if ((labels?.[col] ?? '').trim() !== '' || group.notes.some((n) => (n.cells[col] ?? '') !== '')) used = Math.max(used, k + 1);
    });
    const columns = fieldColumns.slice(0, used);
    const fields = columns.map((col, k) => labels?.[col]?.trim() || stock[k] || `Field ${k + 1}`);
    const speech: { lang?: string } = { lang: header.tts };
    const values = group.notes.map((n) => columns.map((col) => field(n.cells[col] ?? '', speech)));
    const media = group.notes.reduce((sum, n) => sum + columns.reduce((m, col) => m + ((n.cells[col] ?? '').match(MEDIA_FILE)?.length ?? 0), 0), 0);

    const warnings: Issue[] = [];
    const headerLines: Record<string, string> = { deck: name };
    const sides = [...fields];
    if (groups.length === 1 && header.key) {
      headerLines.key = header.key;
    } else {
      const guids = header.guidColumn === undefined ? [] : group.notes.map((n) => at(n, header.guidColumn) ?? '');
      const records = values.map((row) => Object.fromEntries(fields.map((f, i) => [f, row[i] ?? ''])));
      const choice = chooseAnkiKey(fields, records, 0, guids);
      headerLines.key = choice.key.join(',');
      if (choice.added) {
        sides.push(choice.added.side);
        values.forEach((row, i) => row.push(choice.added?.values[i] ?? ''));
        if (fields.length > 1) headerLines.directions = formatDirection({ prompt: fields[0] ?? '', reveal: fields.slice(1) });
      }
      if (choice.warning) warnings.push(choice.warning);
    }
    if (groups.length === 1 && header.directions) headerLines.directions = header.directions;
    if (speech.lang) headerLines.tts = speech.lang;

    const tagsOf = (n: Note) => [...new Set([...header.globalTags, ...(at(n, header.tagsColumn) ?? '').split(/\s+/).filter(Boolean)].map(plain))];
    if (group.notes.some((n) => tagsOf(n).length > 0)) {
      const label = header.tagsColumn === undefined ? undefined : labels?.[header.tagsColumn - 1]?.trim();
      sides.push(label || (sides.includes('Tags') ? 'Anki tags' : 'Tags'));
      values.forEach((row, i) => row.push(tagsOf(group.notes[i] as Note).join(' ')));
      headerLines['tags column'] = String(sides.length);
    }

    // The side names go in as `columns`, tab-joined; card i (1-based) is note i - 1, mapped to its file line.
    headerLines.separator = 'Tab';
    headerLines.columns = sides.map((side) => side.replace(/[\t\r\n]+/g, ' ')).join('\t');
    const read = deckFromRows(headerLines, values, fileName);
    const checked = checkRead(
      read.ok ? { ...read, lines: { ...read.lines, cards: read.lines.cards.map((i) => group.notes[i - 1]?.line ?? 0) } } : read,
    );
    if (!checked.ok) {
      errors.push(...checked.errors.map((e) => (groups.length > 1 ? { ...e, message: `${name}: ${e.message}` } : e)));
      continue;
    }
    warnings.push(...checked.warnings, ...checked.flagged);
    // Markdown has no sub- or superscript, and htmlToMarkdown keeps only their text: say which fields
    // lost them (the end council's reliability 5; how Markdown could hold them is Phase 4's Task 4).
    if (header.html) {
      const lost = columns.map((col) => group.notes.filter((n) => SCRIPT.test(n.cells[col] ?? '')).length);
      const named = fields.filter((_, k) => (lost[k] ?? 0) > 0).map(clip);
      const cells = lost.reduce((sum, n) => sum + n, 0);
      if (cells > 0) {
        const list = named.length > 1 ? `${named.slice(0, -1).join(', ')} and ${named.at(-1) ?? ''}` : (named[0] ?? '');
        warnings.push({ line: 0, message: `${counted(cells, 'value')} in ${list} held subscripts or superscripts, kept as plain text: H<sub>2</sub>O reads as H2O.` });
      }
    }
    if (media > 0) {
      warnings.push({ line: 0, message: `Images and sounds that name files in Anki's media folder won't show: a text export doesn't include the files (${media} found).` });
    }
    decks.push({ deck: checked.deck, media: new Map(), suggestedPath: suggestedPath(name), warnings });
  }
  if (errors.length > 0) return { ok: false, errors };
  // Two Anki decks whose names make one file name ("Verbs (irregular)", "Verbs irregular") get their
  // own, numbered as a pasted deck's are, so neither replaces the other (reliability 4, security F6).
  const paths = distinctPaths(decks.map((d) => d.suggestedPath));
  return { ok: true, decks: decks.map((d, i) => ({ ...d, suggestedPath: paths[i] ?? d.suggestedPath })) };
}

/** One Anki field: quoted when it holds a tab, a line break or a quote, or opens with "#", which
 * Anki's import would read as a comment. */
function ankiCell(value: string): string {
  return /[\t\r\n"]/.test(value) || value.startsWith('#') ? `"${value.replace(/"/g, '""')}"` : value;
}

/** One side's value as an Anki field, escaped as HTML: tts: as Anki's speech tag (council G14), else Markdown as HTML. */
function ankiField(value: string, tts: string | undefined): string {
  const tag = tts && classifyValue(value) === 'tts' ? ttsToAnki(value.trim().slice('tts:'.length), tts) : null;
  return tag ?? markdownToHtml(value);
}

/** A deck name or tags for Anki, which stores them as written and shows them escaped: only what could open a tag or an attribute. */
const ankiName = (text: string): string => text.replace(/[<>"]/g, (c) => (c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&quot;'));

/**
 * A deck as Anki plain text: tab-separated HTML fields, named columns, the deck and the tags, then
 * the app's #key, #tts and #directions, which Anki's import skips (`make anki-check` proves it), so
 * the file reads back here whole. The text is read back first (the Phase 3 start council's
 * reliability 7): `warnings` names the first value that wouldn't come back the same, and a `tts`
 * setting that isn't a language tag, which is left out (security F1).
 */
export function writeAnkiText(deck: Deck): { text: string; warnings: Issue[] } {
  const settings = { ...deck.settings };
  const warnings: Issue[] = [];
  if (settings.tts !== undefined && !LANGUAGE_TAG.test(settings.tts)) {
    warnings.push({ line: 0, setting: 'tts', message: `The deck's tts setting, "${settings.tts}", isn't a language tag such as zh-CN, so it was left out, and its tts: values are written as text.` });
    delete settings.tts;
  }
  const lines = [
    '#separator:tab',
    '#html:true',
    `#deck:${ankiName(settings.deck.replace(/[\t\r\n]+/g, ' ').trim())}`,
    `#columns:${settings.sides.map(ankiCell).join('\t')}`,
  ];
  if (settings.tags) lines.push(`#tags column:${settings.sides.indexOf(settings.tags) + 1}`);
  lines.push(`#key:${settings.key.join(',')}`);
  if (settings.tts) lines.push(`#tts:${settings.tts}`);
  lines.push(`#directions:${settings.directions.map(formatDirection).join('; ')}`);
  for (const card of deck.cards) {
    const cells = settings.sides.map((side) => (side === settings.tags ? ankiName(card.tags.join(' ')) : ankiField(card.values[side] ?? '', settings.tts)));
    lines.push(cells.map(ankiCell).join('\t'));
  }
  const text = `${lines.join('\n')}\n`;
  const back = readAnkiText(text, `${settings.deck}.txt`);
  const read = back.ok ? back.decks[0]?.deck : undefined;
  if (!back.ok) warnings.push(...back.errors);
  else if (read) warnings.push(...differences({ ...deck, settings }, read));
  // Anki skips a note whose first field is empty, without a word (the Task 5b standards review, I2).
  // The deck's side order is kept, so the first field is its first side that isn't the tags.
  const first = settings.sides.find((side) => side !== settings.tags);
  if (first !== undefined) {
    deck.cards.forEach((card, index) => {
      if (ankiField(card.values[first] ?? '', settings.tts).trim() !== '') return;
      const key = cardKey({ ...deck, settings }, card);
      warnings.push({ line: 0, card: index, message: `Card ${index + 1}${key ? ` (${key})` : ''}: its ${first} side is empty, and Anki skips a note whose first field is empty.` });
    });
  }
  return { text, warnings };
}
