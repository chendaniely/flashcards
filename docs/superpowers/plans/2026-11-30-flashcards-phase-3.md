# flashcards Phase 3: Spreadsheets and Anki text Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Decks move in and out of the app as `.xlsx`, CSV, TSV and Anki plain text, and convert between the table and block formats. An Import / Export page previews any file, then studies it on this device only or commits it to a deck repo.

**Architecture:** All the new logic lives in `src/convert/`, which is pure and makes no requests, and the screens live in `src/ui/import-export/`. Every grid of cells (an `.xlsx` sheet, a headerless CSV, Anki's text export) is written out as the table format and read back by Phase 1's `readTable` and `validateDeck`. A deck from a spreadsheet is therefore, by construction, the same deck as its table form, and its messages name the sheet row or file line. Writing goes through Phase 1's `writeDeck`, except the workbook (`write-excel-file`) and Anki text (HTML fields through `marked`). Saving to a repo is one `commitFiles` call that never overwrites a file without asking first.

**Tech Stack:** TypeScript 6, React 19, Vite 8, Vitest 5.1, Playwright 1.65, all set up by Phase 1. New in this phase: `read-excel-file` 9.3.17, `write-excel-file` 4.1.1, `papaparse` 5.7.1 (with `@types/papaparse` 5.5.2) and `turndown` 7.2.5 (with `@types/turndown` 5.0.6). `marked` 18.2.1 comes from Phase 1.

**Spec:** `docs/superpowers/specs/2026-11-30-flashcards-design.md`

**Now:** Task 1: Spreadsheet rows and .xlsx in and out, open.

***

## Global Constraints

Every task's requirements include these. Quotes are verbatim from the spec or `AGENTS.md`.

- "**All computing happens in the browser.** Whatever plain JavaScript can't do uses a WebAssembly build, never a server (Dan, design section 6)." Every library here is plain JavaScript and is bundled.
- "**`src/github/` is the only code that makes network requests.** With a token present it sends to `api.github.com` and nowhere else." Phase 3 calls `src/github`'s functions and never calls `fetch` itself.
- "**The GitHub token lives in memory only:** never in `localStorage`, `sessionStorage`, IndexedDB, a URL, a log, an error message or a test fixture." The e2e sign-in types the placeholder `not-a-real-token`.
- "**Deck text is never inserted as raw HTML:** Markdown is rendered, then cleaned." Import's preview shows values as plain text, which React escapes. Anki-text export escapes any raw HTML in a side.
- "**Tier 1** covers any change to `src/github/`, the sanitising in `src/render/`, and the Content Security Policy." That makes Task 9 Tier 1.
- Spreadsheets: "CSV and TSV are the table format with a comma or a tab as the separator; the app writes a UTF-8 byte-order mark so Excel shows Hanzi correctly. An `.xlsx` holds the cards on its first sheet, side names as the header row, and the settings on a second sheet named `settings`."
- Import: "**Import** opens a file from the device (a spreadsheet, an `.apkg`, a deck file): study it on this device only, or save it to a deck repo, which commits it." Also: "**Import:** native files (table, CSV, TSV, `.xlsx`, a plain spreadsheet, `.md`), Anki plain-text exports, … A preview comes first." (`.apkg` is Phase 4's.)
- Export: "any deck, or several, to table `.txt`, CSV, TSV, `.xlsx`, `.md`, Anki text, or `.apkg`" (`.apkg` is Phase 4's).
- "**One standard layout** (agent's call): the writer is stable, so writing a deck read from its own output changes nothing."
- Open item: "**Anki and unknown header lines:** the Anki manual doesn't say what its text import does with `#key`, `#tts` or `#directions`. Phase 3 tests it in Anki; if Anki refuses them, Anki-text export leaves them out (S31)." That outcome is one constant, `ANKI_TEXT_APP_HEADERS` (Task 5), which Dan's check sets (Task 10).
- "every library is bundled at a pinned version, with no runtime CDN". Pins are exact, and each was published on or before 2026-11-16: `read-excel-file` 9.3.17 (2026-11-13), `write-excel-file` 4.1.1 (2026-06-08), `papaparse` 5.7.1 (2026-11-11), `@types/papaparse` 5.5.2 (2025-12-13), `turndown` 7.2.5 (2026-11-04), `@types/turndown` 5.0.6 (2025-10-26).
- Addresses are `#/…`. The page is `#/import-export`.
- Commit messages to deck repos follow the spec's style (`flashcards: 23 reviews of hsk1/chapter-3`). An import commits as `flashcards: import chinese/hsk-1.txt (120 cards)`.
- Every command goes through `make`: `make test ARGS=<file>`, `make e2e ARGS=<spec>`, `make check`.
- **How the listings were run:** on 2026-11-30 every listing was run against the Phase 1 plan writer's working build of Phase 1 (its `src/format`, `src/store`, `src/render`, `src/ui`, `src/csp.ts`, Vite and Playwright set-up). Phase 2's `src/github` exports (`signedIn`, `canWrite`, `commitFiles`, `ConflictError`, `FileChange`) were stubbed in that run. Each task's "Listing run:" line gives its result. All of them rerun at Phase 3's start, against the code as merged.
- Tests under `src/convert/`, and the import and export action tests, start with `// @vitest-environment node`. Under Phase 1's default jsdom, typed arrays from two realms meet inside fflate (both `.xlsx` libraries zip with it), its `instanceof Uint8Array` checks fail, and workbooks come out empty. This was checked in a scratch run of Vitest 5.1.0 with jsdom 31.0.1. The code under test is pure, and a browser has only one realm.

## Review Focus

1. **A large deck to or from `.xlsx` in the browser.** Above 160 KB (zip) and 512 KB (unzip) a part, both libraries hand fflate's work to Web Workers started from `blob:` URLs, and Phase 1's `worker-src 'self'` blocks those. In Chrome the export never finishes: fflate waits for a worker that was never allowed to start, and the Export button stays busy. This was seen on 2026-11-30 against Phase 1's build. A 6,000-card deck crosses both limits (its sheet is 735 KB). Expected: export and import both finish, with no CSP violation. Test: Task 9, `e2e/large-spreadsheet.spec.ts`.
2. **A CSV that Excel saved.** Excel can write semicolons (many European locales), CRLF line endings, a byte-order mark and padded empty columns and rows, and it pads the app's own header lines with commas (`#deck:HSK 1,,,`). Expected: the same deck. Tests: Task 2, "reads what Excel saves: …" and "reads a deck CSV whose header lines Excel padded with commas".
3. **A spreadsheet that isn't UTF-8,** such as Excel's legacy "CSV (Comma delimited)". Expected: a message that says to save as "CSV UTF-8", not garbled text. Test: Task 2, "refuses text that is not UTF-8, saying how to save it".
4. **"Save to a repo" onto a path that already holds a file.** Expected: nothing is committed until the person presses Replace, and Replace commits only if the file is unchanged since it was listed. Tests: Task 7's `saveToRepo` tests "stops before committing when the file is already in the repo" and "replaces it when asked, only if it is unchanged since it was listed", and the e2e test "a file already in the repo is replaced only after asking".
5. **A side value that starts with `#`, `=` or `@`:** a hashtag, a C `#include`, a formula card, a Python decorator. Expected: `.xlsx` keeps it as text rather than a formula. `writeAnkiText` and `rowsToDeck` quote a leading `#`, so neither Anki (whose text import skips `#` rows as comments) nor the table reader drops the card. Phase 1's `writeDeck` must do the same, and the CSV round trips in Task 2 check it. Tests: Task 1's round trips of the sample deck (`#hashtag`, `=SUM(A1:A3) @dataclass`), and Task 5's "writes Anki headers, named columns, HTML fields, and quotes a field that opens with #".

***

### Task 1: Spreadsheet rows and .xlsx in and out

**Tier:** 2 · **Scenarios:** S28, S29

Listing run: at Phase 3's start (consumes code from Phases 1–2). On 2026-11-30 against Phase 1's working build: `rows.test.ts` 7 passed and `xlsx.test.ts` 7 passed, also under `TZ=UTC`; `tsc --noEmit` and `eslint .` are clean on these files.

**Files:**
- Modify: `package.json`, `package-lock.json` (add `read-excel-file` 9.3.17 and `write-excel-file` 4.1.1)
- Create: `src/convert/rows.ts`, `src/convert/rows.test.ts`, `src/convert/xlsx.ts`, `src/convert/xlsx.test.ts`, `src/convert/test-decks.ts`
- Modify: `docs/deck-format.md` (append the `.xlsx` section), `docs/architecture.md` (the `src/convert` block), `docs/superpowers/specs/2026-11-30-flashcards-design.md` (*Deck files › Spreadsheets*, one clause)

**Interfaces:**
- Consumes (Phase 1, `src/format`):
  - `type Deck, Direction, Issue, ParseResult`, where `Issue` is `{ line: number; message: string; card?: number; setting?: SettingName }`.
  - `validateDeck(deck: Deck): Issue[]`. Card issues come with `line: 0, card: <0-based>`, for example `Card 3 repeats the key "你好" of card 1.`
  - `parseDeck(text: string, fileName: string): ParseResult`. Its messages start `Line N: `.
  - `readTable(text: string, fileName: string): ReadResult`, from `src/format/table.ts` (the barrel exports it too), where `ReadResult` is `{ ok: true; deck; warnings; lines: { cards: number[]; settings: … } } | { ok: false; errors }`. `rowsToDeck` keeps its own card lines and uses only `deck`, `warnings` and `errors`.
  - `formatDirection(d: Direction): string`, giving `Hanzi>English,Pinyin`.
  - Both readers trim every value, so leading and trailing spaces never survive in either format.
  - The table headers `#separator:Tab`, `#deck:`, `#key:`, `#tts:`, `#directions:Hanzi>English,Pinyin; English>Hanzi`, `#columns:`, `#tags column:N`.
  - `Card.tags` is the only place tags live: `card.values` never holds the tags side.
- Produces:
  - `src/convert/rows.ts`:
    - `interface SheetSettings { deck?: string; key?: string; tts?: string; directions?: string; tags?: string }`
    - `interface Rows { sides: string[]; cards: string[][]; cardLines: number[]; headerLine: number; settings: SheetSettings }`
    - `type RowsResult = { ok: true; rows: Rows } | { ok: false; errors: Issue[] }`
    - `columnLetter(index: number): string`
    - `directionsText(directions: Direction[]): string`
    - `rowsFromGrid(grid: string[][], lines: number[], settings: SheetSettings): RowsResult`
    - `rowsToDeck(rows: Rows, fileName: string): ParseResult`
  - `src/convert/xlsx.ts`:
    - `const SETTINGS_SHEET = 'settings'`
    - `cellText(value: unknown): string`
    - `readXlsx(bytes: ArrayBuffer, fileName: string): Promise<ParseResult>`
    - `writeXlsx(deck: Deck): Promise<Blob>`
  - `src/convert/test-decks.ts`, used by tests only: `SAMPLE_NAME`, `SAMPLE_TABLE`, `sampleDeck(): Deck`, `content(deck: Deck): Pick<Deck, 'settings' | 'cards'>`.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Add the libraries,** pinned exactly: `npm install --save-exact read-excel-file@9.3.17 write-excel-file@4.1.1`. Both packages have no root export, so the code imports `read-excel-file/universal` and `write-excel-file/universal`. These take and return a `Blob` or an `ArrayBuffer`, the same way in the browser and in Node.

- [ ] **Step 2: Write the failing tests.** `src/convert/test-decks.ts`:

```ts
// Decks the src/convert tests share. Test-only: no app code imports this file.
import { parseDeck, type Deck } from '../format';

/** The table form every conversion is checked against: tags, a quoted multi-line cell, a "" quote,
 * and values that open with "#", "=" and "@". */
export const SAMPLE_NAME = 'HSK 1 · first words';
export const SAMPLE_TABLE = [
  '#separator:Pipe',
  `#deck:${SAMPLE_NAME}`,
  '#key:Hanzi',
  '#tts:zh-CN',
  '#directions:Hanzi>English,Pinyin; English>Hanzi,Pinyin',
  '#columns:English|Hanzi|Pinyin|Example|Tags',
  '#tags column:5',
  'hello|你好|nǐ hǎo|"你好！我叫小明。',
  '(a second line)"|greeting hsk1',
  'thanks|谢谢|xièxie|"He said ""thanks"" | twice"|hsk1',
  '"#hashtag"|井号|jǐng hào|=SUM(A1:A3) @dataclass|',
  '',
].join('\n');

export function sampleDeck(): Deck {
  const read = parseDeck(SAMPLE_TABLE, `${SAMPLE_NAME}.txt`);
  if (!read.ok) throw new Error(`the sample deck doesn't parse: ${JSON.stringify(read.errors)}`);
  return read.deck;
}

/** What "the same deck" means across formats: settings and cards; the file layout may differ. */
export function content(deck: Deck): Pick<Deck, 'settings' | 'cards'> {
  return { settings: deck.settings, cards: deck.cards };
}
```

`src/convert/rows.test.ts`:

```ts
// @vitest-environment node
// src/convert tests run in Node: under jsdom, typed arrays from two realms meet inside fflate (the
// zip code both .xlsx libraries use), its `instanceof Uint8Array` checks fail, and workbooks come
// out empty. The code under test is pure; the browser has one realm.
import { describe, expect, it } from 'vitest';
import { columnLetter, directionsText, rowsFromGrid, rowsToDeck } from './rows';

describe('columnLetter', () => {
  it('names columns as spreadsheets do', () => {
    expect([0, 25, 26, 701, 702].map(columnLetter)).toEqual(['A', 'Z', 'AA', 'ZZ', 'AAA']);
  });
});

describe('directionsText', () => {
  it("writes directions in the table header's form", () => {
    expect(directionsText([{ prompt: 'Hanzi', reveal: ['English', 'Pinyin'] }, { prompt: 'English', reveal: ['Hanzi'] }])).toBe(
      'Hanzi>English,Pinyin; English>Hanzi',
    );
  });
});

describe('rowsFromGrid', () => {
  it('drops blank rows and columns with neither a name nor a value', () => {
    const grid = [['', '', ''], ['Hanzi', '', 'English', ''], ['你好', '', 'hello', ''], ['', '', '', '']];
    expect(rowsFromGrid(grid, [1, 2, 3, 4], {})).toEqual({
      ok: true,
      rows: { sides: ['Hanzi', 'English'], cards: [['你好', 'hello']], cardLines: [3], headerLine: 2, settings: {} },
    });
  });

  it('refuses two columns with one name, and a side name holding a tab', () => {
    expect(rowsFromGrid([['Hanzi', 'Hanzi', 'a\tb'], ['x', 'y', 'z']], [1, 2], {})).toEqual({
      ok: false,
      errors: [
        { line: 1, message: 'The side name in column C holds a tab or a line break.' },
        { line: 1, message: 'Two columns are both named Hanzi.' },
      ],
    });
  });

  it('refuses a grid with no rows', () => {
    expect(rowsFromGrid([['', '']], [1], {})).toEqual({
      ok: false,
      errors: [{ line: 0, message: 'The file has no rows: its first row must name the sides.' }],
    });
  });
});

describe('rowsToDeck', () => {
  it('reads settings, tags and quoted values through the table format, trimming as it does', () => {
    const read = rowsToDeck(
      {
        sides: ['Hanzi', 'English', 'Tags'],
        cards: [['你好', 'say "hi"\nthen wave', 'a b'], ['#tag', ' padded ', '']],
        cardLines: [2, 3],
        headerLine: 1,
        settings: { deck: 'Greetings', key: 'Hanzi', tts: 'zh-CN', directions: 'English>Hanzi', tags: 'Tags' },
      },
      'greetings.xlsx',
    );
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.deck.settings).toMatchObject({ deck: 'Greetings', key: 'Hanzi', tts: 'zh-CN', tags: 'Tags', directions: [{ prompt: 'English', reveal: ['Hanzi'] }] });
    expect(read.deck.cards).toEqual([
      { values: { Hanzi: '你好', English: 'say "hi"\nthen wave' }, tags: ['a', 'b'] },
      { values: { Hanzi: '#tag', English: 'padded' }, tags: [] },
    ]);
  });

  it('refuses a tags setting that names no side', () => {
    expect(rowsToDeck({ sides: ['Hanzi'], cards: [['你好']], cardLines: [2], headerLine: 1, settings: { tags: 'Labels' } }, 'x.xlsx')).toEqual({
      ok: false,
      errors: [{ line: 0, message: 'The tags setting names Labels, which is not a side.' }],
    });
  });
});
```

`src/convert/xlsx.test.ts`:

```ts
// @vitest-environment node
import readXlsxFile from 'read-excel-file/universal';
import writeXlsxFile from 'write-excel-file/universal';
import { describe, expect, it } from 'vitest';
import { content, SAMPLE_NAME, sampleDeck } from './test-decks';
import { readXlsx, writeXlsx } from './xlsx';

const workbook = async (sheets: { sheet: string; data: unknown[][] }[]) =>
  (await writeXlsxFile(sheets as Parameters<typeof writeXlsxFile>[0]).toBlob()).arrayBuffer();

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

  it('names the sheet row of a duplicate key, counting blank rows', async () => {
    const bytes = await workbook([
      { sheet: 'cards', data: [['Hanzi', 'English'], ['你好', 'hello'], [null, null], ['谢谢', 'thanks'], ['你好', 'hi']] },
    ]);
    expect(await readXlsx(bytes, 'dup.xlsx')).toEqual({
      ok: false,
      errors: [{ line: 5, card: 2, message: 'Card 3 repeats the key "你好" of card 1.' }],
    });
  });

  it('refuses a column with values but no side name, naming its letter and row', async () => {
    const bytes = await workbook([{ sheet: 'cards', data: [['Hanzi', null, 'English'], ['你好', 'stray', 'hello']] }]);
    expect(await readXlsx(bytes, 'gap.xlsx')).toEqual({
      ok: false,
      errors: [{ line: 2, message: 'Column B has values but no side name in its first row.' }],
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

describe('writeXlsx', () => {
  it('writes sheet 1 "cards" with the side names first, and sheet 2 "settings"', async () => {
    const sheets = await readXlsxFile(await (await writeXlsx(sampleDeck())).arrayBuffer(), { trim: false });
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

  it('reads back as the same deck (S29)', async () => {
    const deck = sampleDeck();
    const read = await readXlsx(await (await writeXlsx(deck)).arrayBuffer(), `${SAMPLE_NAME}.xlsx`);
    expect(read.ok).toBe(true);
    if (read.ok) expect(content(read.deck)).toEqual(content(deck));
  });
});
```

- [ ] **Step 3: Run them; watch them fail.** `make test ARGS=src/convert/rows.test.ts` and `make test ARGS=src/convert/xlsx.test.ts`. Expected: both FAIL with `Failed to resolve import "./rows"` (and `"./xlsx"`).

- [ ] **Step 4: Write the code.** `src/convert/rows.ts`:

```ts
// A grid of cells (a spreadsheet's first sheet, a headerless CSV, Anki's text export) → a deck.
// The grid is written out as the table format and read by src/format, so a deck from a sheet is,
// by construction, the same deck as its table form (S28); each message names the grid's own row.
import { formatDirection, validateDeck, type Direction, type Issue, type ParseResult } from '../format';
import { readTable } from '../format/table';

/** Settings by their table-format names; each holds the header's text form. */
export interface SheetSettings {
  deck?: string;
  key?: string;
  tts?: string;
  directions?: string; // "Hanzi>English,Pinyin; English>Hanzi"
  tags?: string; // the name of the side holding each card's tags
}

export interface Rows {
  sides: string[];
  cards: string[][]; // each as long as `sides`
  cardLines: number[]; // the source line or sheet row of each card
  headerLine: number; // the source line or sheet row of the side names
  settings: SheetSettings;
}

/** Directions in the table header's form: "Hanzi>English,Pinyin; English>Hanzi". */
export function directionsText(directions: Direction[]): string {
  return directions.map(formatDirection).join('; ');
}

export type RowsResult = { ok: true; rows: Rows } | { ok: false; errors: Issue[] };

/** 0 → "A", 25 → "Z", 26 → "AA". */
export function columnLetter(index: number): string {
  let n = index + 1;
  let letters = '';
  while (n > 0) {
    const rest = (n - 1) % 26;
    letters = String.fromCharCode(65 + rest) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

const blank = (cell: string | undefined) => (cell ?? '').trim() === '';

/**
 * Reads a grid whose first non-blank row names the sides. Blank rows, and columns with neither a
 * side name nor a value, are dropped (spreadsheets pad both).
 */
export function rowsFromGrid(grid: string[][], lines: number[], settings: SheetSettings): RowsResult {
  const filled = grid.map((cells, i) => ({ cells, line: lines[i] ?? i + 1 })).filter(({ cells }) => !cells.every((c) => blank(c)));
  const [head, ...body] = filled;
  if (!head) return { ok: false, errors: [{ line: 0, message: 'The file has no rows: its first row must name the sides.' }] };
  const width = Math.max(...filled.map(({ cells }) => cells.length));
  const keep: number[] = [];
  const errors: Issue[] = [];
  for (let col = 0; col < width; col += 1) {
    const name = (head.cells[col] ?? '').trim();
    const used = body.find(({ cells }) => !blank(cells[col]));
    if (name === '' && used) {
      errors.push({ line: used.line, message: `Column ${columnLetter(col)} has values but no side name in its first row.` });
    } else if (name !== '') {
      if (/[\t\r\n]/.test(name)) errors.push({ line: head.line, message: `The side name in column ${columnLetter(col)} holds a tab or a line break.` });
      keep.push(col);
    }
  }
  const sides = keep.map((col) => (head.cells[col] ?? '').trim());
  sides.forEach((side, i) => {
    if (sides.indexOf(side) !== i) errors.push({ line: head.line, message: `Two columns are both named ${side}.` });
  });
  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    rows: {
      sides,
      cards: body.map(({ cells }) => keep.map((col) => cells[col] ?? '')),
      cardLines: body.map(({ line }) => line),
      headerLine: head.line,
      settings,
    },
  };
}

/** A cell quoted when it holds a tab, a line break or a quote, or opens with "#" (a header line). */
function cell(value: string): string {
  return /[\t\r\n"]/.test(value) || value.startsWith('#') ? `"${value.replace(/"/g, '""')}"` : value;
}

const oneLine = (value: string) => value.replace(/[\t\r\n]+/g, ' ').trim();

/** Rows → a deck, by way of the table format; messages name the grid's own lines or rows. */
export function rowsToDeck(rows: Rows, fileName: string): ParseResult {
  const { sides, settings } = rows;
  const header = ['#separator:Tab'];
  for (const name of ['deck', 'key', 'tts', 'directions'] as const) {
    const value = settings[name];
    if (value !== undefined && oneLine(value) !== '') header.push(`#${name}:${oneLine(value)}`);
  }
  header.push(`#columns:${sides.join('\t')}`);
  const tagsAt = settings.tags === undefined ? -1 : sides.indexOf(oneLine(settings.tags));
  if (settings.tags !== undefined && oneLine(settings.tags) !== '' && tagsAt < 0) {
    return { ok: false, errors: [{ line: 0, message: `The tags setting names ${settings.tags}, which is not a side.` }] };
  }
  if (tagsAt >= 0) header.push(`#tags column:${tagsAt + 1}`);

  const source: number[] = header.map(() => rows.headerLine);
  const body = rows.cards.map((cells, i) => {
    const text = cells.map(cell).join('\t');
    const line = rows.cardLines[i] ?? 0;
    for (let n = text.split('\n').length; n > 0; n -= 1) source.push(line);
    return text;
  });
  const at = (issue: Issue): Issue => ({ ...issue, line: issue.line > 0 ? (source[issue.line - 1] ?? issue.line) : issue.line });

  const read = readTable(`${[...header, ...body].join('\n')}\n`, fileName.replace(/\.[^.]*$/, '') + '.txt');
  if (!read.ok) return { ok: false, errors: read.errors.map(at) };
  const issues = validateDeck(read.deck).map((issue) =>
    issue.card === undefined ? issue : { ...issue, line: rows.cardLines[issue.card] ?? 0 },
  );
  if (issues.length > 0) return { ok: false, errors: issues };
  return { ok: true, deck: read.deck, warnings: read.warnings.map(at) };
}
```

`src/convert/xlsx.ts`:

```ts
// .xlsx in and out (spec, Deck files › Spreadsheets): the cards on the first sheet with the side
// names as its header row, the settings on a second sheet named "settings", one setting a row.
import readXlsxFile from 'read-excel-file/universal';
import writeXlsxFile from 'write-excel-file/universal';
import type { Deck, Issue, ParseResult } from '../format';
import { directionsText, rowsFromGrid, rowsToDeck, type SheetSettings } from './rows';

export const SETTINGS_SHEET = 'settings';
const SETTING_NAMES = ['deck', 'key', 'tts', 'directions', 'tags'] as const;
type SettingName = (typeof SETTING_NAMES)[number];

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

function readSettings(data: unknown[][]): { settings: SheetSettings; warnings: Issue[] } {
  const settings: SheetSettings = {};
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

/** Reads a workbook; issue lines are rows of the cards sheet. */
export async function readXlsx(bytes: ArrayBuffer, fileName: string): Promise<ParseResult> {
  let sheets: { sheet: string; data: unknown[][] }[];
  try {
    sheets = await readXlsxFile(bytes, { trim: false });
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    return { ok: false, errors: [{ line: 0, message: `${fileName} isn't an .xlsx workbook this app can read (${why}).` }] };
  }
  const settingsSheet = sheets.find((s) => s.sheet.trim().toLowerCase() === SETTINGS_SHEET);
  const cardsSheet = sheets.find((s) => s !== settingsSheet);
  if (!cardsSheet) return { ok: false, errors: [{ line: 0, message: `${fileName} has no sheet of cards; the first sheet holds them.` }] };
  const { settings, warnings } = settingsSheet ? readSettings(settingsSheet.data) : { settings: {}, warnings: [] };
  const grid = cardsSheet.data.map((row) => row.map(cellText));
  const rows = rowsFromGrid(grid, grid.map((_, i) => i + 1), settings);
  if (!rows.ok) return rows;
  const result = rowsToDeck(rows.rows, fileName);
  return result.ok ? { ...result, warnings: [...warnings, ...result.warnings] } : result;
}

/** Sheet 1 "cards": the side names, then a row per card, every cell text; sheet 2 "settings". */
export async function writeXlsx(deck: Deck): Promise<Blob> {
  const { settings } = deck;
  const sides = settings.sides;
  const cards = deck.cards.map((card) =>
    sides.map((side) => {
      const value = side === settings.tags ? card.tags.join(' ') : (card.values[side] ?? '');
      return value === '' ? null : { value, type: String };
    }),
  );
  const settingRows: string[][] = [
    ['setting', 'value'],
    ['deck', settings.deck],
    ['key', settings.key],
    ...(settings.tts ? [['tts', settings.tts]] : []),
    ['directions', directionsText(settings.directions)],
    ...(settings.tags ? [['tags', settings.tags]] : []),
  ];
  return writeXlsxFile([
    { sheet: 'cards', data: [sides, ...cards], stickyRowsCount: 1, columns: sides.map(() => ({ width: 28 })) },
    { sheet: SETTINGS_SHEET, data: settingRows, columns: [{ width: 14 }, { width: 60 }] },
  ]).toBlob();
}
```

- [ ] **Step 5: Update the docs.**
  1. Append to `docs/deck-format.md`. It has no code fences, so the S15 example test has nothing new to parse:

     ```markdown
     ## Excel workbooks (`.xlsx`)

     A workbook holds one deck. The app reads and writes it like this:

     | Sheet | Holds |
     |---|---|
     | the first sheet (the app names it `cards`) | the side names in its first row, then one card per row |
     | a sheet named `settings`, in any case | one setting a row: its name in column A, its value in column B; a first row reading `setting`, `value` is a heading |

     The settings take the table format's names and text: `deck`, `key`, `tts`, `directions`
     (`Hanzi>English,Pinyin; English>Hanzi`) and `tags` (the name of the side holding each card's
     tags). A workbook without a `settings` sheet is a deck named after the file, keyed on its first
     side. Every cell reads as text: numbers as written (`3`, `4.5`), dates as `YYYY-MM-DD`, `TRUE` and
     `FALSE`, and an empty cell as an empty value. Blank rows, and columns with neither a side name
     nor a value, are skipped. A column with values but no side name is refused, as are two columns
     with one name. A message names the row of the first sheet. The app writes every cell as text,
     so Excel never reads a value that starts with `=` as a formula.
     ```

  2. In `docs/architecture.md`'s `src/convert` block, below the `writeXlsx` line, add:

     ```ts
     export function readXlsx(bytes: ArrayBuffer, fileName: string): Promise<ParseResult>; // issue lines are rows of the first sheet
     export function rowsToDeck(rows: Rows, fileName: string): ParseResult;  // any grid → a deck through the table format (rows.ts)
     ```

  3. In the spec's *Deck files › Spreadsheets*, change "and the settings on a second sheet named `settings`." to "and the settings on a second sheet named `settings`, one setting a row: its name, then its value."

- [ ] **Step 6: Run the checks; they pass.** `make check`.

- [ ] **Step 7: Commit.** Write the message to `$(git rev-parse --git-dir)/COMMIT_MSG`:

```text
feat(convert): 🤖 read and write .xlsx decks

An .xlsx deck holds its cards on the first sheet, with the side names as the
header row, and its settings on a sheet named "settings" (S28, S29). Any grid
of cells is written out as the table format and read back by src/format, so
the workbook is the same deck as its table form, and every message names the
sheet row. Cells are written as text, so a value opening with "=" stays text.
Adds read-excel-file 9.3.17 and write-excel-file 4.1.1, pinned.

Failing first: Failed to resolve import "./xlsx" from "src/convert/xlsx.test.ts".

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 1
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add package.json package-lock.json src/convert/rows.ts src/convert/rows.test.ts src/convert/xlsx.ts \
  src/convert/xlsx.test.ts src/convert/test-decks.ts docs/deck-format.md docs/architecture.md \
  docs/superpowers/specs/2026-11-30-flashcards-design.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [ ] **Step 8: Review, look forward, close.**
  1. **Review (Tier 2):** say at dispatch, in one line: "Tier 2: two-axis code-review from <base7>." Then run Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, with Standards and Spec in two subagents, each given this task, scenario rows S28, S29 and the spec. Fix every Critical and Important finding, each in its own commit (`fix(convert): 🤖 …`, with this task's `Plan:` trailer). Allow at most one re-review, with superpowers' `re-review-prompt.md`, and only if a fix changed behaviour beyond its finding.
  2. **Forward:** read the Consumes lines of Tasks 2 and 5 (they call `rowsFromGrid`, `rowsToDeck` and `directionsText`, and use `test-decks.ts`), Task 8 (`writeXlsx`), and Phase 4's plan (it consumes `src/convert`). Rewrite now, in this plan or theirs, every listing that uses what this task changed, and name each one under `Forward:`.
  3. **Docs:** fix what this task made untrue. Grep `docs/` and `README.md` for each name it added or changed, and for "not yet", "planned" and "unverified" near them. In the spec, set S28 `built`, and add "Phase 3, Task 1" to the "Phase and task" cell of S28, S29.
  4. **Close:**
     - Tick this task's boxes, and set **Now** to `Task 2: CSV and TSV, and readSpreadsheet, open.`
     - Under the task, put any "Built differently" note and "Ruling:" line. On the phase-end list, put any deferred finding.
     - Write this message to `$(git rev-parse --git-dir)/COMMIT_MSG`, with every field filled in:

```text
docs(plan): 🤖 close Task 1: Spreadsheet rows and .xlsx in and out

Drift: <how the build departed from the plan, and why; or "none">
Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <later tasks or phases the forward review changed, and how; or "none">
Tier: 2
Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 1
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

     - Commit it. Stage `docs/superpowers/plans/2026-11-30-flashcards-phase-3.md` and `docs/superpowers/specs/2026-11-30-flashcards-design.md` by path, plus every file the forward review rewrote. Then run `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"` and `git log -1 --format='%(trailers)'`.
     - Only after that commit, add the ledger line to `.superpowers/sdd/2026-11-30-flashcards-phase-3/progress.md`: `Task 1: complete (commits <base7>..<close7>, review clean)`, or `, <K> parked` in place of `, review clean`.
  5. **CI:** the task is closed once a run on its closing commit, or on any later commit, is green. If an earlier run is red, `reopen` this task first: `docs(plan): 🤖 reopen Task 1: CI red`.

***

### Task 2: CSV and TSV, and readSpreadsheet

**Tier:** 2 · **Scenarios:** S29

Listing run: at Phase 3's start (consumes code from Phases 1–2). On 2026-11-30 against Phase 1's working build: `delimited.test.ts` 3 passed and `csv.test.ts` 8 passed.

**Files:**
- Modify: `package.json`, `package-lock.json` (add `papaparse` 5.7.1 and `@types/papaparse` 5.5.2)
- Create: `src/convert/delimited.ts`, `src/convert/delimited.test.ts`, `src/convert/csv.ts`, `src/convert/spreadsheet.ts`, `src/convert/csv.test.ts`
- Modify: `docs/deck-format.md` (append the CSV and TSV section), `docs/architecture.md`

**Interfaces:**
- Consumes: Phase 1's `parseDeck`, `writeDeck(deck: Deck, format?: DeckFormat): string`, `TableLayout { separator: string; html: boolean; headerLines: boolean }` (the separator as the raw character). Phase 1's `parseDeck` strips a leading U+FEFF. From Task 1: `rowsFromGrid`, `rowsToDeck`, `readXlsx`, `test-decks.ts`.
- Produces:
  - `src/convert/delimited.ts`:
    - `interface DelimitedRow { cells: string[]; line: number; comment: boolean }`
    - `readRows(text: string, delimiter: string, firstLine?: number): DelimitedRow[]`
    - `blankRow(cells: readonly string[]): boolean`
  - `src/convert/csv.ts`:
    - `const BOM = '\uFEFF'`
    - `writeCsv(deck: Deck, separator: ',' | '\t'): string`, as in `docs/architecture.md`
    - `readDelimited(text: string, fileName: string): ParseResult`
  - `src/convert/spreadsheet.ts`:
    - `readSpreadsheet(file: File): Promise<ParseResult>`, as in `docs/architecture.md`
    - `decodeUtf8(bytes: ArrayBuffer, fileName: string): { ok: true; text: string } | { ok: false; errors: Issue[] }`

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Add the libraries:** `npm install --save-exact papaparse@5.7.1 @types/papaparse@5.5.2`. papaparse is a UMD build, so the code imports it as `import Papa from 'papaparse'`. Phase 1 reads CSV and TSV with its own parser. Papaparse reads the sheets a spreadsheet program wrote, and `readRows` gives each row the line it starts on, from papaparse's `meta.cursor` in `step`.

- [ ] **Step 2: Write the failing tests.** `src/convert/delimited.test.ts`:

```ts
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { blankRow, readRows } from './delimited';

describe('readRows', () => {
  it('gives each row the line it starts on, through quoted line breaks and blank lines', () => {
    const text = 'a\tb\r\n"#quoted"\t"x\ny"\r\n#comment\tz\r\n\r\nlast\tq';
    expect(readRows(text, '\t', 3)).toEqual([
      { cells: ['a', 'b'], line: 3, comment: false },
      { cells: ['#quoted', 'x\ny'], line: 4, comment: false },
      { cells: ['#comment', 'z'], line: 6, comment: true },
      { cells: [''], line: 7, comment: false },
      { cells: ['last', 'q'], line: 8, comment: false },
    ]);
  });

  it('reads "" as a quote and keeps the separator inside quotes', () => {
    expect(readRows('"say ""hi""","a,b"\n', ',')[0]?.cells).toEqual(['say "hi"', 'a,b']);
  });
});

describe('blankRow', () => {
  it('is true only when every cell is empty or whitespace', () => {
    expect(blankRow(['', ' '])).toBe(true);
    expect(blankRow(['', 'x'])).toBe(false);
  });
});
```

`src/convert/csv.test.ts`:

```ts
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { parseDeck } from '../format';
import { BOM, writeCsv } from './csv';
import { readSpreadsheet } from './spreadsheet';
import { content, SAMPLE_NAME, sampleDeck } from './test-decks';

const file = (body: BlobPart, name: string) => new File([body], name);

describe('writeCsv', () => {
  it.each([
    [',', 'csv'],
    ['\t', 'tsv'],
  ] as const)('writes %j with a UTF-8 mark first, and reads back as the same deck (S29)', async (separator, ext) => {
    const text = writeCsv(sampleDeck(), separator);
    expect(text.startsWith(BOM)).toBe(true);
    const bytes = new Uint8Array(await file(text, 'x').arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const read = await readSpreadsheet(file(text, `${SAMPLE_NAME}.${ext}`));
    expect(read.ok).toBe(true);
    if (read.ok) expect(content(read.deck)).toEqual(content(sampleDeck()));
  });
});

describe('readSpreadsheet with CSV and TSV', () => {
  it('reads a headerless sheet as the same deck as the table reader does', async () => {
    const text = 'English,Hanzi\nhello,你好\nthanks,谢谢\n';
    const read = await readSpreadsheet(file(text, 'Vocab.csv'));
    const table = parseDeck(text, 'Vocab.csv');
    expect(read.ok && table.ok).toBe(true);
    if (read.ok && table.ok) expect(content(read.deck)).toEqual(content(table.deck));
  });

  it('reads what Excel saves: a mark, semicolons, CRLF, padded columns and blank rows', async () => {
    const text = `${BOM}English;Hanzi;Pinyin;;\r\nhello;你好;nǐ hǎo;;\r\n;;;;\r\ntea;茶;"chá; a drink";;\r\n;;;;\r\n`;
    const read = await readSpreadsheet(file(text, 'Excel.csv'));
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.deck.settings.sides).toEqual(['English', 'Hanzi', 'Pinyin']);
    expect(read.deck.cards.map((c) => c.values)).toEqual([
      { English: 'hello', Hanzi: '你好', Pinyin: 'nǐ hǎo' },
      { English: 'tea', Hanzi: '茶', Pinyin: 'chá; a drink' },
    ]);
  });

  it('reads a deck CSV whose header lines Excel padded with commas', async () => {
    const padded = writeCsv(sampleDeck(), ',')
      .split('\n')
      .map((line) => (line.startsWith('#') ? `${line},,,,\r` : line))
      .join('\n');
    const read = await readSpreadsheet(file(padded, `${SAMPLE_NAME}.csv`));
    expect(read.ok).toBe(true);
    if (read.ok) expect(content(read.deck)).toEqual(content(sampleDeck()));
  });

  it('names the file line of a duplicate key, counting a quoted line break', async () => {
    const text = 'Hanzi,English\n你好,"hello\nthere"\n谢谢,thanks\n你好,hi\n';
    expect(await readSpreadsheet(file(text, 'dup.csv'))).toEqual({
      ok: false,
      errors: [{ line: 5, card: 2, message: 'Card 3 repeats the key "你好" of card 1.' }],
    });
  });

  it('refuses text that is not UTF-8, saying how to save it', async () => {
    const latin1 = new Uint8Array([0x45, 0x6e, 0x67, 0x6c, 0x69, 0x73, 0x68, 0x0a, 0x63, 0x61, 0x66, 0xe9, 0x0a]);
    expect(await readSpreadsheet(file(latin1, 'old.csv'))).toEqual({
      ok: false,
      errors: [{ line: 0, message: 'old.csv isn\'t UTF-8 text. In Excel, save it as "CSV UTF-8 (Comma delimited)"; in other programs, choose the UTF-8 encoding.' }],
    });
  });

  it('refuses a file that is not a spreadsheet', async () => {
    expect(await readSpreadsheet(file('x', 'notes.txt'))).toEqual({
      ok: false,
      errors: [{ line: 0, message: 'notes.txt isn\'t a spreadsheet: choose a .csv, .tsv or .xlsx file.' }],
    });
  });
});
```

- [ ] **Step 3: Run them; watch them fail.** `make test ARGS=src/convert/delimited.test.ts` and `make test ARGS=src/convert/csv.test.ts`. Expected: both FAIL with `Failed to resolve import "./delimited"` (and `"./csv"`).

- [ ] **Step 4: Write the code.** `src/convert/delimited.ts`:

```ts
// Delimited text (CSV, TSV, Anki text) split into rows, each with the line it starts on, so a
// message can name the line a reader sees in a text editor.
import Papa from 'papaparse';

export interface DelimitedRow {
  cells: string[];
  /** The 1-based line the row starts on. */
  line: number;
  /** The row's first character is an unquoted '#': a comment line to Anki's text import. */
  comment: boolean;
}

function newlines(text: string, from: number, to: number): number {
  let count = 0;
  for (let i = from; i < to; i += 1) if (text[i] === '\n') count += 1;
  return count;
}

/** Splits `text` at `delimiter`, with double-quoted cells and "" for a quote, as Anki and Excel write. */
export function readRows(text: string, delimiter: string, firstLine = 1): DelimitedRow[] {
  const rows: DelimitedRow[] = [];
  let start = 0;
  let line = firstLine;
  Papa.parse<string[]>(text, {
    delimiter,
    quoteChar: '"',
    skipEmptyLines: false,
    step(result) {
      const end = result.meta.cursor;
      rows.push({ cells: result.data, line, comment: text[start] === '#' });
      line += newlines(text, start, end);
      start = end;
    },
  });
  return rows;
}

/** True when every cell is empty or whitespace. */
export function blankRow(cells: readonly string[]): boolean {
  return cells.every((cell) => cell.trim() === '');
}
```

`src/convert/csv.ts`:

```ts
// CSV and TSV: the table format with a comma or a tab as the separator (spec, Deck files ›
// Spreadsheets). Written through src/format's writer, so there's one standard layout, behind a
// UTF-8 byte-order mark for Excel. Read with papaparse when a spreadsheet program wrote the file.
import { parseDeck, writeDeck, type Deck, type ParseResult } from '../format';
import { blankRow, readRows } from './delimited';
import { rowsFromGrid, rowsToDeck } from './rows';

export const BOM = '\uFEFF';

/** A deck as CSV or TSV text, starting with U+FEFF. */
export function writeCsv(deck: Deck, separator: ',' | '\t'): string {
  const table = { separator, html: deck.table?.html ?? false, headerLines: deck.table?.headerLines ?? true };
  return BOM + writeDeck({ format: 'table', settings: deck.settings, cards: deck.cards, table }, 'table');
}

/** The separator of a headerless sheet: tab for .tsv; for .csv a comma, or ";" when the first row
 * has semicolons and no commas (Excel in many European locales). */
function separatorFor(fileName: string, firstLine: string): string {
  if (fileName.toLowerCase().endsWith('.tsv')) return '\t';
  return firstLine.includes(';') && !firstLine.includes(',') ? ';' : ',';
}

/** Excel pads every row to the widest one, header lines included: "#deck:HSK 1,,,". */
function unpadHeaderLines(text: string, separator: string): string {
  const lines = text.split('\n');
  const trailing = new RegExp(`[${separator === '\t' ? '\\t' : separator}]+(\\r?)$`);
  for (let i = 0; i < lines.length && (lines[i] ?? '').startsWith('#'); i += 1) {
    lines[i] = (lines[i] ?? '').replace(trailing, '$1');
  }
  return lines.join('\n');
}

/** CSV or TSV text (no byte-order mark) → a deck. */
export function readDelimited(text: string, fileName: string): ParseResult {
  const firstLine = text.slice(0, text.search(/\r?\n|$/));
  const separator = separatorFor(fileName, firstLine);
  if (firstLine.startsWith('#')) return parseDeck(unpadHeaderLines(text, separator), fileName);
  const rows = readRows(text, separator).filter(({ cells }) => !blankRow(cells));
  const grid = rowsFromGrid(rows.map((r) => r.cells), rows.map((r) => r.line), {});
  if (!grid.ok) return grid;
  const read = rowsToDeck(grid.rows, fileName);
  if (!read.ok) return read;
  return { ...read, deck: { ...read.deck, table: { separator, html: false, headerLines: false } } };
}
```

`src/convert/spreadsheet.ts`:

```ts
// A spreadsheet from the device (.csv, .tsv or .xlsx) → a deck.
import type { Issue, ParseResult } from '../format';
import { readDelimited } from './csv';
import { readXlsx } from './xlsx';

const extension = (name: string) => /\.[^.]*$/.exec(name.toLowerCase())?.[0] ?? '';

/** UTF-8 bytes → text without its byte-order mark; anything else is refused with a way out. */
export function decodeUtf8(bytes: ArrayBuffer, fileName: string): { ok: true; text: string } | { ok: false; errors: Issue[] } {
  try {
    return { ok: true, text: new TextDecoder('utf-8', { fatal: true }).decode(bytes) };
  } catch {
    return {
      ok: false,
      errors: [{ line: 0, message: `${fileName} isn't UTF-8 text. In Excel, save it as "CSV UTF-8 (Comma delimited)"; in other programs, choose the UTF-8 encoding.` }],
    };
  }
}

export async function readSpreadsheet(file: File): Promise<ParseResult> {
  const ext = extension(file.name);
  const bytes = await file.arrayBuffer();
  if (ext === '.xlsx') return readXlsx(bytes, file.name);
  if (ext !== '.csv' && ext !== '.tsv') {
    return { ok: false, errors: [{ line: 0, message: `${file.name} isn't a spreadsheet: choose a .csv, .tsv or .xlsx file.` }] };
  }
  const decoded = decodeUtf8(bytes, file.name);
  return decoded.ok ? readDelimited(decoded.text, file.name) : decoded;
}
```

- [ ] **Step 5: Update the docs.**
  1. Add to `docs/deck-format.md`, just before Task 1's `## Excel workbooks (.xlsx)` section:

     ```markdown
     ## CSV and TSV from spreadsheets

     A `.csv` or `.tsv` deck is the table format with a comma or a tab as the separator. The app
     writes both with a UTF-8 byte-order mark first, so Excel shows Hanzi correctly, and reads them
     with or without one. Header lines that Excel padded with separators when it saved the file
     (`#deck:HSK 1,,,`) read as if unpadded. A sheet with no `#` lines reads as a deck whose first row
     names the sides; in a `.csv` whose first row has semicolons and no commas, semicolons separate
     the cells, as Excel writes them in many European locales. Blank rows, and columns with neither a
     side name nor a value, are skipped. A file that isn't UTF-8 is refused: in Excel, save it as
     "CSV UTF-8 (Comma delimited)". To edit a deck in Excel, prefer `.xlsx`: Excel reads a CSV value
     that starts with `=` as a formula.
     ```

  2. In `docs/architecture.md`'s `src/convert` block, below the `writeCsv` line, add:

     ```ts
     export function readDelimited(text: string, fileName: string): ParseResult; // CSV or TSV text; Excel's padding and ";" tolerated
     ```

- [ ] **Step 6: Run the checks; they pass.** `make check`.

- [ ] **Step 7: Commit.** Write the message to `$(git rev-parse --git-dir)/COMMIT_MSG`:

```text
feat(convert): 🤖 read and write CSV and TSV as Excel saves them

writeCsv writes the table format through src/format's writer with a comma or
a tab, behind a UTF-8 byte-order mark (S29). readSpreadsheet reads .csv, .tsv
and .xlsx: header-line decks go to parseDeck once Excel's padding is removed;
headerless sheets go through papaparse, with ";" for European Excel, and each
message names the file line. Text that isn't UTF-8 is refused with the way to
save it. Adds papaparse 5.7.1 and @types/papaparse 5.5.2, pinned.

Failing first: Failed to resolve import "./csv" from "src/convert/csv.test.ts".

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 2
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add package.json package-lock.json src/convert/delimited.ts src/convert/delimited.test.ts src/convert/csv.ts \
  src/convert/spreadsheet.ts src/convert/csv.test.ts docs/deck-format.md docs/architecture.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [ ] **Step 8: Review, look forward, close.**
  1. **Review (Tier 2):** say at dispatch, in one line: "Tier 2: two-axis code-review from <base7>." Then run Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, with Standards and Spec in two subagents, each given this task, scenario rows S29 and the spec. Fix every Critical and Important finding, each in its own commit (`fix(convert): 🤖 …`, with this task's `Plan:` trailer). Allow at most one re-review, with superpowers' `re-review-prompt.md`, and only if a fix changed behaviour beyond its finding.
  2. **Forward:** read the Consumes lines of Task 5 (it uses `readRows` and `blankRow`), Tasks 6 and 8 (`readSpreadsheet`, `writeCsv`). Rewrite now, in this plan or theirs, every listing that uses what this task changed, and name each one under `Forward:`.
  3. **Docs:** fix what this task made untrue. Grep `docs/` and `README.md` for each name it added or changed, and for "not yet", "planned" and "unverified" near them. In the spec, set S29 `built`, and add "Phase 3, Task 2" to the "Phase and task" cell of S29.
  4. **Close:**
     - Tick this task's boxes, and set **Now** to `Task 3: Table ⇄ blocks, open.`
     - Under the task, put any "Built differently" note and "Ruling:" line. On the phase-end list, put any deferred finding.
     - Write this message to `$(git rev-parse --git-dir)/COMMIT_MSG`, with every field filled in:

```text
docs(plan): 🤖 close Task 2: CSV and TSV, and readSpreadsheet

Drift: <how the build departed from the plan, and why; or "none">
Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <later tasks or phases the forward review changed, and how; or "none">
Tier: 2
Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 2
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

     - Commit it. Stage `docs/superpowers/plans/2026-11-30-flashcards-phase-3.md` and `docs/superpowers/specs/2026-11-30-flashcards-design.md` by path, plus every file the forward review rewrote. Then run `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"` and `git log -1 --format='%(trailers)'`.
     - Only after that commit, add the ledger line to `.superpowers/sdd/2026-11-30-flashcards-phase-3/progress.md`: `Task 2: complete (commits <base7>..<close7>, review clean)`, or `, <K> parked` in place of `, review clean`.
  5. **CI:** the task is closed once a run on its closing commit, or on any later commit, is green. If an earlier run is red, `reopen` this task first: `docs(plan): 🤖 reopen Task 2: CI red`.

***

### Task 3: Table ⇄ blocks

**Tier:** 2 · **Scenarios:** S30

Listing run: at Phase 3's start (consumes code from Phases 1–2). On 2026-11-30 against Phase 1's working build: 4 passed. Phase 1's blocks writer can't hold a `---` line inside a value: the read-back split the card and failed with an empty key. So the run took the refusal branch, and `convertDeck` named card 2's Example side by trying each card, then each side, alone.

**Files:**
- Create: `src/convert/convert.ts`, `src/convert/convert.test.ts`
- Modify: `docs/architecture.md`

**Interfaces:**
- Consumes: Phase 1's `writeDeck`, `parseDeck` and `cardKey(deck: Deck, card: Card): string`; from Task 1, `test-decks.ts`.
- Produces, in `src/convert/convert.ts`:
  - `const NEW_TABLE_LAYOUT: TableLayout`, which is `{ separator: '|', html: false, headerLines: true }`, Phase 1's layout for a new `.txt` deck
  - `type ConvertResult = { ok: true; deck: Deck; text: string } | { ok: false; errors: Issue[] }`
  - `firstDifference(a: Deck, b: Deck): { card: number; side: string } | null`
  - `convertDeck(deck: Deck, to: DeckFormat, fileName: string): ConvertResult`

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Write the failing test,** `src/convert/convert.test.ts`. The third test holds whichever way Phase 1's blocks writer treats a `---` line inside a value: it either round-trips the value or refuses the conversion. What it rules out is a silent change.

```ts
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { parseDeck } from '../format';
import { convertDeck, firstDifference } from './convert';
import { content, SAMPLE_NAME, sampleDeck } from './test-decks';

describe('convertDeck', () => {
  it('turns a table deck into blocks and back into the same deck (S30)', () => {
    const deck = sampleDeck();
    const blocks = convertDeck(deck, 'blocks', `${SAMPLE_NAME}.md`);
    expect(blocks.ok).toBe(true);
    if (!blocks.ok) return;
    expect(blocks.deck.format).toBe('blocks');
    const table = convertDeck(blocks.deck, 'table', `${SAMPLE_NAME}.txt`);
    expect(table.ok).toBe(true);
    if (!table.ok) return;
    expect(table.deck.format).toBe('table');
    expect(content(table.deck)).toEqual(content(deck));
    const reread = parseDeck(table.text, `${SAMPLE_NAME}.txt`);
    expect(reread.ok && content(reread.deck)).toEqual(content(deck));
  });

  it('gives a deck that came from blocks the new-table layout', () => {
    const blocks = convertDeck(sampleDeck(), 'blocks', 'x.md');
    const table = blocks.ok ? convertDeck(blocks.deck, 'table', 'x.txt') : blocks;
    expect(table.ok && table.deck.table).toEqual({ separator: '|', html: false, headerLines: true });
  });

  it('never writes blocks that read back differently: a --- line or a "Side:" line inside a value', () => {
    const deck = sampleDeck();
    const tricky = structuredClone(deck);
    const second = tricky.cards[1];
    if (!second) throw new Error('the sample has three cards');
    second.values.Example = 'before\n---\nEnglish: after';
    const result = convertDeck(tricky, 'blocks', 'tricky.md');
    if (result.ok) {
      expect(content(result.deck)).toEqual(content(tricky));
    } else {
      expect(result.errors).toEqual([
        { line: 0, card: 1, message: "Card 2 (谢谢): its Example side can't be written in the blocks (.md) format and read back the same." },
      ]);
    }
  });
});

describe('firstDifference', () => {
  it('names the first card and side that differ, or null', () => {
    const a = sampleDeck();
    const b = structuredClone(a);
    expect(firstDifference(a, b)).toBeNull();
    const card = b.cards[2];
    if (card) card.values.Pinyin = 'changed';
    expect(firstDifference(a, b)).toEqual({ card: 2, side: 'Pinyin' });
  });
});
```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/convert/convert.test.ts`. Expected: FAIL with `Failed to resolve import "./convert"`.

- [ ] **Step 3: Write the code,** `src/convert/convert.ts`:

```ts
// Table ⇄ blocks (S30). Each conversion writes the deck, reads it back and compares: a value the
// target format can't hold (in blocks, a line of --- or a line starting "Side:") is refused with
// the card's name rather than written into a file that reads back as a different deck.
import { cardKey, parseDeck, writeDeck, type Deck, type DeckFormat, type Issue, type TableLayout } from '../format';

/** Phase 1's layout for a new .txt table deck. */
export const NEW_TABLE_LAYOUT: TableLayout = { separator: '|', html: false, headerLines: true };

export type ConvertResult = { ok: true; deck: Deck; text: string } | { ok: false; errors: Issue[] };

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The first place two decks differ: a card's side, its tags, or the settings; null when the same. */
export function firstDifference(a: Deck, b: Deck): { card: number; side: string } | null {
  if (!same(a.settings, b.settings)) return { card: -1, side: 'settings' };
  const shorter = Math.min(a.cards.length, b.cards.length);
  for (let i = 0; i < shorter; i += 1) {
    const x = a.cards[i];
    const y = b.cards[i];
    if (!x || !y) return { card: i, side: '' };
    const side = a.settings.sides.find((s) => (x.values[s] ?? '') !== (y.values[s] ?? ''));
    if (side !== undefined) return { card: i, side };
    if (!same(x.tags, y.tags)) return { card: i, side: a.settings.tags ?? 'tags' };
  }
  return a.cards.length === b.cards.length ? null : { card: shorter, side: '' };
}

/** True when `deck`, written in `to`, reads back as the same deck. */
function roundTrips(deck: Deck, to: DeckFormat, fileName: string): boolean {
  const back = parseDeck(writeDeck(deck, to), fileName);
  return back.ok && firstDifference(deck, back.deck) === null;
}

/** The deck in `to`'s format, its text, and proof by reading back; `fileName` names the file. */
export function convertDeck(deck: Deck, to: DeckFormat, fileName: string): ConvertResult {
  const target: Deck =
    to === 'table'
      ? { format: 'table', settings: deck.settings, cards: deck.cards, table: deck.table ?? NEW_TABLE_LAYOUT }
      : { format: 'blocks', settings: deck.settings, cards: deck.cards };
  const text = writeDeck(target, to);
  const back = parseDeck(text, fileName);
  if (back.ok && firstDifference(target, back.deck) === null) return { ok: true, deck: back.deck, text };

  // Find the card, then the side, that can't make the trip: each card alone, then each side alone.
  const format = to === 'blocks' ? 'blocks (.md)' : 'table (.txt)';
  const index = target.cards.findIndex((card) => !roundTrips({ ...target, cards: [card] }, to, fileName));
  const card = target.cards[index];
  if (!card) {
    if (!back.ok) return back;
    return { ok: false, errors: [{ line: 0, message: `The deck's settings can't be written in the ${format} format and read back the same.` }] };
  }
  const key = target.settings.key;
  const side = target.settings.sides.find((s) => {
    if (s === target.settings.tags) return false;
    const values = Object.fromEntries(Object.keys(card.values).map((v) => [v, v === s || v === key ? (card.values[v] ?? '') : '']));
    return !roundTrips({ ...target, cards: [{ values, tags: card.tags }] }, to, fileName);
  });
  const what = side === undefined ? 'it' : `its ${side} side`;
  return {
    ok: false,
    errors: [{ line: 0, card: index, message: `Card ${index + 1} (${cardKey(target, card)}): ${what} can't be written in the ${format} format and read back the same.` }],
  };
}
```

- [ ] **Step 4: Update the docs.** In `docs/architecture.md`'s `src/convert` block, below the `// Phase 3` lines, add:

  ```ts
  export type ConvertResult = { ok: true; deck: Deck; text: string } | { ok: false; errors: Issue[] };
  export function convertDeck(deck: Deck, to: DeckFormat, fileName: string): ConvertResult; // table ⇄ blocks, proven by reading back
  ```

- [ ] **Step 5: Run the checks; they pass.** `make check`.

- [ ] **Step 6: Commit.** Write the message to `$(git rev-parse --git-dir)/COMMIT_MSG`:

```text
feat(convert): 🤖 convert decks between table and blocks, proven by reading back

convertDeck writes a deck in the other format, reads the text back and
compares (S30). A value the target can't hold (in blocks, a line of --- or a
line starting with a side name) is refused, naming the card and side, rather
than written into a file that reads back as a different deck.

Failing first: Failed to resolve import "./convert" from "src/convert/convert.test.ts".

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 3
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/convert/convert.ts src/convert/convert.test.ts docs/architecture.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [ ] **Step 7: Review, look forward, close.**
  1. **Review (Tier 2):** say at dispatch, in one line: "Tier 2: two-axis code-review from <base7>." Then run Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, with Standards and Spec in two subagents, each given this task, scenario rows S30 and the spec. Fix every Critical and Important finding, each in its own commit (`fix(convert): 🤖 …`, with this task's `Plan:` trailer). Allow at most one re-review, with superpowers' `re-review-prompt.md`, and only if a fix changed behaviour beyond its finding.
  2. **Forward:** read the Consumes lines of Tasks 7 and 8 (they call `convertDeck`), and Phase 5's editor plan if it saves across formats. Rewrite now, in this plan or theirs, every listing that uses what this task changed, and name each one under `Forward:`.
  3. **Docs:** fix what this task made untrue. Grep `docs/` and `README.md` for each name it added or changed, and for "not yet", "planned" and "unverified" near them. In the spec, set S30 `built`, and add "Phase 3, Task 3" to the "Phase and task" cell of S30.
  4. **Close:**
     - Tick this task's boxes, and set **Now** to `Task 4: HTML ⇄ Markdown for Anki fields, open.`
     - Under the task, put any "Built differently" note and "Ruling:" line. On the phase-end list, put any deferred finding.
     - Write this message to `$(git rev-parse --git-dir)/COMMIT_MSG`, with every field filled in:

```text
docs(plan): 🤖 close Task 3: Table ⇄ blocks

Drift: <how the build departed from the plan, and why; or "none">
Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <later tasks or phases the forward review changed, and how; or "none">
Tier: 2
Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 3
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

     - Commit it. Stage `docs/superpowers/plans/2026-11-30-flashcards-phase-3.md` and `docs/superpowers/specs/2026-11-30-flashcards-design.md` by path, plus every file the forward review rewrote. Then run `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"` and `git log -1 --format='%(trailers)'`.
     - Only after that commit, add the ledger line to `.superpowers/sdd/2026-11-30-flashcards-phase-3/progress.md`: `Task 3: complete (commits <base7>..<close7>, review clean)`, or `, <K> parked` in place of `, review clean`.
  5. **CI:** the task is closed once a run on its closing commit, or on any later commit, is green. If an earlier run is red, `reopen` this task first: `docs(plan): 🤖 reopen Task 3: CI red`.

***

### Task 4: HTML ⇄ Markdown for Anki fields

**Tier:** 2 · **Scenarios:** S31

Listing run: 2026-11-30, with `turndown` 7.2.5, `marked` 18.2.1 and Vitest 5.1.0: 10 passed, under both the node and jsdom environments, and again inside Phase 1's working build. It consumes no code from Phases 1–2. Rerun it at Phase 3's start.

`docs/architecture.md` lists these two functions under Phase 4. They move to Phase 3 because Anki's plain-text export writes `#html:true` fields. Phase 4's plan consumes them and agrees to the move: it relies on `![](src)` with `src` unchanged (wrapped as `![](<src>)` when it holds a space) and on `[sound:…]` left unescaped in both directions.

**Files:**
- Modify: `package.json`, `package-lock.json` (add `turndown` 7.2.5 and `@types/turndown` 5.0.6)
- Create: `src/convert/html.ts`, `src/convert/html.test.ts`
- Modify: `docs/architecture.md`

**Interfaces:**
- Consumes: `marked` 18.2.1 (Phase 1's pin): `new Marked({ …, extensions, renderer })`, and `parse(md, { async: false })`.
- Produces, in `src/convert/html.ts`:
  - `htmlToMarkdown(html: string): string` and `markdownToHtml(md: string): string`, both in `docs/architecture.md`
  - `decodeEntities(text: string): string`
  - `escapeHtml(text: string): string`

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Add the library:** `npm install --save-exact turndown@7.2.5 @types/turndown@5.0.6`. In the browser, turndown parses the HTML with `DOMParser`, into an inert document where nothing runs or loads. Under Node it uses domino.

- [ ] **Step 2: Write the failing test,** `src/convert/html.test.ts`:

```ts
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { htmlToMarkdown, markdownToHtml } from './html';

describe('htmlToMarkdown', () => {
  it('turns Anki field HTML into Markdown', () => {
    expect(htmlToMarkdown('<b>bold</b> and <i>it</i>')).toBe('**bold** and *it*');
    expect(htmlToMarkdown('你好<br>nǐ hǎo')).toBe('你好  \nnǐ hǎo');
    expect(htmlToMarkdown('<div>Protonate</div><div>Attack</div>')).toBe('Protonate\n\nAttack');
    expect(htmlToMarkdown('<ol><li>one</li><li>two</li></ol>')).toBe('1.  one\n2.  two');
  });

  it('turns MathJax into $ maths, decoding entities, with nothing escaped inside', () => {
    expect(htmlToMarkdown('x \\(a_1 &lt; b_{2}\\) and \\[\\frac{1}{2}\\]')).toBe(
      'x $a_1 < b_{2}$ and $$\\frac{1}{2}$$',
    );
  });

  it('keeps [sound:] tags and image sources as written', () => {
    expect(htmlToMarkdown('[sound:hello_1.mp3]')).toBe('[sound:hello_1.mp3]');
    expect(htmlToMarkdown('<img src="https://example.org/a%20b.png?q=1&amp;r=2">')).toBe(
      '![](https://example.org/a%20b.png?q=1&r=2)',
    );
    expect(htmlToMarkdown('<img src="hello world.jpg">')).toBe('![](<hello world.jpg>)');
  });

  it('keeps a literal < as text, drops scripts and styles, and turns no-break spaces into spaces', () => {
    expect(htmlToMarkdown('List&lt;String&gt;')).toBe('List\\<String>');
    expect(htmlToMarkdown('<script>alert(1)</script><style>p{}</style>keep')).toBe('keep');
    expect(htmlToMarkdown('nǐ&nbsp;hǎo&nbsp;')).toBe('nǐ hǎo');
  });

  it('leaves the app’s own value kinds alone', () => {
    expect(htmlToMarkdown('tts:你好')).toBe('tts:你好');
    expect(htmlToMarkdown('smiles:CC(=O)O')).toBe('smiles:CC(=O)O');
  });
});

describe('markdownToHtml', () => {
  it('writes one paragraph without <p>, and blocks as HTML', () => {
    expect(markdownToHtml('**bold**')).toBe('<strong>bold</strong>');
    expect(markdownToHtml('1. a\n2. b')).toBe('<ol>\n<li>a</li>\n<li>b</li>\n</ol>');
    expect(markdownToHtml('a & b < c')).toBe('a &amp; b &lt; c');
    expect(markdownToHtml('line1\nline2')).toBe('line1<br>line2');
  });

  it('turns $ maths into MathJax, and leaves code and prices alone', () => {
    expect(markdownToHtml('$x_1 < 2$ and $$\\frac{1}{2}$$')).toBe('\\(x_1 &lt; 2\\) and \\[\\frac{1}{2}\\]');
    expect(markdownToHtml('`$HOME/$PATH`')).toBe('<code>$HOME/$PATH</code>');
    expect(markdownToHtml('costs $5 and $6')).toBe('costs $5 and $6');
  });

  it('escapes raw HTML instead of passing it to Anki', () => {
    expect(markdownToHtml('<img src=x onerror=alert(1)>')).toBe('&lt;img src=x onerror=alert(1)&gt;');
    expect(markdownToHtml('a <b>raw</b> c')).toBe('a &lt;b&gt;raw&lt;/b&gt; c');
  });

  it('leaves [sound:], tts: and smiles: values as text', () => {
    expect(markdownToHtml('[sound:x.mp3]')).toBe('[sound:x.mp3]');
    expect(markdownToHtml('tts:你好')).toBe('tts:你好');
  });

  it('round-trips plain values, emphasis, maths and sound tags through HTML', () => {
    for (const md of ['你好', '**bold** and *it*', 'x $a_1$ y', 'List\\<String>', '[sound:x.mp3]']) {
      expect(htmlToMarkdown(markdownToHtml(md))).toBe(md);
    }
  });
});
```

- [ ] **Step 3: Run it; watch it fail.** `make test ARGS=src/convert/html.test.ts`. Expected: FAIL with `Failed to resolve import "./html"`.

- [ ] **Step 4: Write the code,** `src/convert/html.ts`. Maths and `[sound:]` tags become placeholders before either converter runs, so turndown's escaping never reaches them. `$…$` is a `marked` inline extension, so code spans keep their dollar signs. Raw HTML in a side is escaped, never passed through.

```ts
// HTML ⇄ Markdown for Anki fields. Anki stores fields as HTML with MathJax maths (\(…\), \[…\])
// and [sound:…] tags; decks here hold Markdown with $…$ and $$…$$. Both directions keep maths and
// sound tags out of the converters' escaping by swapping them for placeholders first.
import { Marked, type Tokens, type TokenizerAndRendererExtension } from 'marked';
import TurndownService from 'turndown';

const OPEN = '\uE000';
const CLOSE = '\uE001';
const PLACEHOLDER = new RegExp(`${OPEN}(\\d+)${CLOSE}`, 'g');
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** Decodes the HTML entities Anki writes (named basics and numeric) in a string of text. */
export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, entity: string) => {
    if (entity.startsWith('#')) {
      const hex = entity[1] === 'x' || entity[1] === 'X';
      const code = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
      return Number.isFinite(code) && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return ENTITIES[entity.toLowerCase()] ?? whole;
  });
}

export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const turndown = new TurndownService({
  headingStyle: 'atx',
  codeBlockStyle: 'fenced',
  bulletListMarker: '-',
  emDelimiter: '*',
  strongDelimiter: '**',
});
turndown.remove(['script', 'style']);
const escapeMarkdown = turndown.escape.bind(turndown);
// A literal "<" in a field must stay text: escaped, it can't open an HTML tag in the Markdown.
turndown.escape = (text: string) => escapeMarkdown(text).replace(/</g, '\\<');

/** Anki field HTML → the Markdown a side holds. */
export function htmlToMarkdown(html: string): string {
  const kept: string[] = [];
  const keep = (text: string) => `${OPEN}${kept.push(text) - 1}${CLOSE}`;
  const safe = html
    .replace(/\\\[([\s\S]+?)\\\]/g, (_, maths: string) => keep(`$$${decodeEntities(maths)}$$`))
    .replace(/\\\(([\s\S]+?)\\\)/g, (_, maths: string) => keep(`$${decodeEntities(maths)}$`))
    .replace(/\[sound:[^\]]*\]/g, (sound) => keep(decodeEntities(sound)));
  return turndown
    .turndown(safe)
    .replace(PLACEHOLDER, (_, index: string) => kept[Number(index)] ?? '')
    .replace(/\u00a0/g, ' ')
    .trim();
}

const maths: TokenizerAndRendererExtension = {
  name: 'ankiMaths',
  level: 'inline',
  start(src: string) {
    const at = src.indexOf('$');
    return at < 0 ? undefined : at;
  },
  tokenizer(src: string) {
    const match = /^\$\$([\s\S]+?)\$\$|^\$([^\s$](?:[^$\n]*?[^\s$])?)\$(?!\d)/.exec(src);
    if (!match) return undefined;
    return { type: 'ankiMaths', raw: match[0], display: match[1] !== undefined, text: match[1] ?? match[2] ?? '' };
  },
  renderer(token: Tokens.Generic) {
    const text = escapeHtml(String(token.text));
    return token.display ? `\\[${text}\\]` : `\\(${text}\\)`;
  },
};

const marked = new Marked({
  gfm: true,
  breaks: true, // a line break typed in a side is a line break in Anki
  async: false,
  extensions: [maths],
  renderer: {
    // Raw HTML in a side is shown as text, never passed into Anki as markup.
    html(token: Tokens.HTML | Tokens.Tag) {
      return escapeHtml(token.text);
    },
  },
});

/** A side's Markdown → Anki field HTML; one paragraph comes out without its <p>. */
export function markdownToHtml(md: string): string {
  const html = marked.parse(md, { async: false }).trim();
  const single = /^<p>([\s\S]*)<\/p>$/.exec(html);
  return single?.[1] !== undefined && !single[1].includes('<p>') ? single[1] : html;
}
```

- [ ] **Step 5: Update the docs.** In `docs/architecture.md`'s `src/convert` block, move these two lines from under `// Phase 4` to under `// Phase 3`, with their comments:

  ```ts
  export function htmlToMarkdown(html: string): string;                   // Anki field HTML → Markdown: \(…\) → $…$, [sound:] kept
  export function markdownToHtml(md: string): string;                     // Markdown → Anki field HTML; raw HTML escaped
  ```

- [ ] **Step 6: Run the checks; they pass.** `make check`.

- [ ] **Step 7: Commit.** Write the message to `$(git rev-parse --git-dir)/COMMIT_MSG`:

```text
feat(convert): 🤖 turn Anki field HTML into Markdown and back

Anki's text export writes fields as HTML with MathJax maths and [sound:] tags;
decks hold Markdown with $ maths (S31). htmlToMarkdown (turndown) and
markdownToHtml (marked) keep maths and sound tags out of each converter's
escaping, keep a literal < as text, drop scripts and styles, and escape raw
HTML on the way out so a side never reaches Anki as markup. Moved from Phase
4 to Phase 3, which needs them first; Phase 4 consumes them. Adds turndown
7.2.5 and @types/turndown 5.0.6, pinned.

Failing first: Failed to resolve import "./html" from "src/convert/html.test.ts".

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 4
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add package.json package-lock.json src/convert/html.ts src/convert/html.test.ts docs/architecture.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [ ] **Step 8: Review, look forward, close.**
  1. **Review (Tier 2):** say at dispatch, in one line: "Tier 2: two-axis code-review from <base7>." Then run Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, with Standards and Spec in two subagents, each given this task, scenario rows S31 and the spec. Fix every Critical and Important finding, each in its own commit (`fix(convert): 🤖 …`, with this task's `Plan:` trailer). Allow at most one re-review, with superpowers' `re-review-prompt.md`, and only if a fix changed behaviour beyond its finding.
  2. **Forward:** read the Consumes lines of Task 5 (it calls both), and Phase 4's plan (it consumes both; confirm its Consumes line still matches). Rewrite now, in this plan or theirs, every listing that uses what this task changed, and name each one under `Forward:`.
  3. **Docs:** fix what this task made untrue. Grep `docs/` and `README.md` for each name it added or changed, and for "not yet", "planned" and "unverified" near them. The spec: none yet (S31 waits for Task 5).
  4. **Close:**
     - Tick this task's boxes, and set **Now** to `Task 5: Anki plain text in and out, open.`
     - Under the task, put any "Built differently" note and "Ruling:" line. On the phase-end list, put any deferred finding.
     - Write this message to `$(git rev-parse --git-dir)/COMMIT_MSG`, with every field filled in:

```text
docs(plan): 🤖 close Task 4: HTML ⇄ Markdown for Anki fields

Drift: <how the build departed from the plan, and why; or "none">
Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <later tasks or phases the forward review changed, and how; or "none">
Tier: 2
Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 4
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

     - Commit it. Stage `docs/superpowers/plans/2026-11-30-flashcards-phase-3.md` and `docs/superpowers/specs/2026-11-30-flashcards-design.md` by path, plus every file the forward review rewrote. Then run `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"` and `git log -1 --format='%(trailers)'`.
     - Only after that commit, add the ledger line to `.superpowers/sdd/2026-11-30-flashcards-phase-3/progress.md`: `Task 4: complete (commits <base7>..<close7>, review clean)`, or `, <K> parked` in place of `, review clean`.
  5. **CI:** the task is closed once a run on its closing commit, or on any later commit, is green. If an earlier run is red, `reopen` this task first: `docs(plan): 🤖 reopen Task 4: CI red`.

***

### Task 5: Anki plain text in and out

**Tier:** 2 · **Scenarios:** S31

Listing run: at Phase 3's start (consumes code from Phases 1–2). On 2026-11-30 against Phase 1's working build: `paths.test.ts` 2, `anki-text.test.ts` 9 and `anki-sample.test.ts` 1 passed, and the sample test wrote both files when `ANKI_SAMPLE_DIR` was set.

Anki's own source decides what the export writes. `rslib/src/import_export/text/csv/metadata.rs` reads every leading `#` line as a header and ignores keys it doesn't know (`_ => ()`). `import.rs` builds its reader with `.comment(Some(b'#'))`, so any later row that starts with `#` is skipped. Anki should therefore pass over `#key`, `#tts` and `#directions`, and a field that starts with `#` must be quoted. Task 10 checks both in Anki itself.

**Files:**
- Create: `src/convert/types.ts`, `src/convert/paths.ts`, `src/convert/paths.test.ts`, `src/convert/anki-text.ts`, `src/convert/anki-text.test.ts`, `src/convert/anki-sample.test.ts`
- Modify: `src/convert/test-decks.ts` (add the check deck), `Makefile` (the `anki-sample` target), `docs/deck-format.md` (append the Anki section), `docs/architecture.md`

**Interfaces:**
- Consumes: from Task 1, `rowsToDeck`, `directionsText` and `SheetSettings`; from Task 2, `readRows`, `blankRow` and `DelimitedRow`; from Task 4, `htmlToMarkdown` and `markdownToHtml`.
- Produces:
  - `src/convert/types.ts`:
    - `interface ImportedDeck { deck: Deck; media: Map<string, Uint8Array>; suggestedPath: string; warnings: Issue[] }`. This moves from Phase 4 to Phase 3, and gains `warnings`.
    - `type ImportResult = { ok: true; decks: ImportedDeck[] } | { ok: false; errors: Issue[] }`
  - `src/convert/paths.ts`:
    - `fileBase(name: string): string`. It lower-cases the name, and each run of characters other than Unicode letters and digits becomes `-`. It does not strip an extension.
    - `suggestedPath(deckName: string, format?: DeckFormat): string`
  - `src/convert/anki-text.ts`:
    - `type AppHeaders = 'keep' | 'strip'`
    - `const ANKI_TEXT_APP_HEADERS: AppHeaders`
    - `isAnkiText(text: string): boolean`
    - `readAnkiText(text: string, fileName: string): ImportResult`. This changes from `ParseResult` in `docs/architecture.md`, because a file holds one deck per Anki deck and note type.
    - `writeAnkiText(deck: Deck, appHeaders?: AppHeaders): string`. This extends `writeAnkiText(deck)`; the default is `ANKI_TEXT_APP_HEADERS`.
  - `src/convert/test-decks.ts`, for tests: `CHECK_DECK`, `checkDeck(): Deck`.
  - `make anki-sample`: writes `flashcards-keep.txt` and `flashcards-strip.txt` into `ANKI_SAMPLE_DIR`, which defaults to `$TMPDIR/flashcards-anki-sample`, outside the repo.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Write the failing tests.** Add to `src/convert/test-decks.ts`, just above `export function sampleDeck()`:

```ts
/** A small deck whose sides map onto Anki's Basic note type by name. */
export const CHECK_DECK = [
  '#separator:Pipe',
  '#deck:flashcards Anki check',
  '#key:Front',
  '#tts:zh-CN',
  '#directions:Front>Back; Back>Front',
  '#columns:Front|Back|Tags',
  '#tags column:3',
  '你好|hello **friend**|hsk1 greeting',
  '谢谢|thanks $x_1$|hsk1',
  '"#hashtag"|井号|',
  '',
].join('\n');

export function checkDeck(): Deck {
  const read = parseDeck(CHECK_DECK, 'check.txt');
  if (!read.ok) throw new Error(JSON.stringify(read.errors));
  return read.deck;
}
```

`src/convert/paths.test.ts`:

```ts
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { fileBase, suggestedPath } from './paths';

describe('fileBase', () => {
  it('lower-cases a deck name and joins its words with -, in any script', () => {
    expect(fileBase('HSK 1 · first words')).toBe('hsk-1-first-words');
    expect(fileBase('汉语 1')).toBe('汉语-1');
    expect(fileBase('Chinese::HSK 1')).toBe('chinese-hsk-1');
    expect(fileBase('  ../  ')).toBe('deck');
  });
});

describe('suggestedPath', () => {
  it('adds the native extension of the format', () => {
    expect(suggestedPath('Named reactions')).toBe('named-reactions.txt');
    expect(suggestedPath('Named reactions', 'blocks')).toBe('named-reactions.md');
  });
});
```

`src/convert/anki-text.test.ts`:

```ts
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { ANKI_TEXT_APP_HEADERS, isAnkiText, readAnkiText, writeAnkiText } from './anki-text';
import { CHECK_DECK, checkDeck, content } from './test-decks';

/** What Anki 2.1.55+ writes for "Notes in Plain Text" with every option ticked. */
const ANKI_EXPORT = [
  '#separator:tab',
  '#html:true',
  '#guid column:1',
  '#notetype column:2',
  '#deck column:3',
  '#tags column:6',
  'a1B2c3D4e5\tBasic\tChinese::HSK 1\t你好\thello<br><b>greeting</b>\thsk1 greeting',
  'f6G7h8I9j0\tBasic\tChinese::HSK 1\t谢谢&nbsp;\tthanks [sound:xiexie.mp3]\thsk1',
  'k1L2m3N4o5\tCloze\tChinese::Grammar\t"{{c1::是}} is ""to be"""\t\\(x_1\\)\t',
  'p6Q7r8S9t0\tBasic\tChemistry\tester\t<img src="ester.png">\t',
  '',
].join('\n');

describe('readAnkiText', () => {
  it("reads Anki's export as one deck per Anki deck and note type, HTML as Markdown (S31)", () => {
    const read = readAnkiText(ANKI_EXPORT, 'All Decks.txt');
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.decks.map((d) => [d.deck.settings.deck, d.suggestedPath, d.deck.settings.sides])).toEqual([
      ['Chinese::HSK 1', 'chinese-hsk-1.txt', ['Front', 'Back', 'Tags']],
      ['Chinese::Grammar', 'chinese-grammar.txt', ['Text', 'Back Extra']],
      ['Chemistry', 'chemistry.txt', ['Front', 'Back']],
    ]);
    const [hsk, grammar, chemistry] = read.decks;
    expect(hsk?.deck.cards).toEqual([
      { values: { Front: '你好', Back: 'hello  \n**greeting**' }, tags: ['hsk1', 'greeting'] },
      { values: { Front: '谢谢', Back: 'thanks [sound:xiexie.mp3]' }, tags: ['hsk1'] },
    ]);
    expect(hsk?.deck.settings.key).toBe('Front');
    expect(grammar?.deck.cards[0]?.values).toEqual({ Text: '{{c1::是}} is "to be"', 'Back Extra': '$x_1$' });
    expect(chemistry?.deck.cards[0]?.values).toEqual({ Front: 'ester', Back: '![](ester.png)' });
  });

  it('warns that media files named by the fields are not in a text export', () => {
    const read = readAnkiText(ANKI_EXPORT, 'All Decks.txt');
    const warnings = read.ok ? read.decks.map((d) => d.warnings.map((w) => w.message)) : [];
    const note = (n: number) => `Images and sounds that name files in Anki's media folder won't show: a text export doesn't include the files (${n} found).`;
    expect(warnings).toEqual([[note(1)], [], [note(1)]]);
  });

  it('reads an export without HTML or column headers, naming fields by position', () => {
    const read = readAnkiText('#separator:tab\n#html:false\nalpha\tone\ttwo\nbeta\tthree\t\n', 'plain.txt');
    expect(read.ok && read.decks.map((d) => [d.deck.settings.deck, d.deck.settings.sides, d.deck.cards.map((c) => c.values)])).toEqual([
      ['plain', ['Field 1', 'Field 2', 'Field 3'], [{ 'Field 1': 'alpha', 'Field 2': 'one', 'Field 3': 'two' }, { 'Field 1': 'beta', 'Field 2': 'three', 'Field 3': '' }]],
    ]);
  });

  it('names the file line of a duplicate first field', () => {
    expect(readAnkiText('#separator:tab\n#html:false\n#notetype:Basic\nsame\tone\nsame\ttwo\n', 'dup.txt')).toEqual({
      ok: false,
      errors: [{ line: 5, card: 1, message: 'Card 2 repeats the key "same" of card 1.' }],
    });
  });
});

describe('writeAnkiText', () => {
  it('writes Anki headers, named columns, HTML fields, and quotes a field that opens with #', () => {
    expect(writeAnkiText(checkDeck(), 'strip')).toBe(
      [
        '#separator:tab',
        '#html:true',
        '#deck:flashcards Anki check',
        '#columns:Front\tBack\tTags',
        '#tags column:3',
        '你好\thello <strong>friend</strong>\thsk1 greeting',
        '谢谢\tthanks \\(x_1\\)\thsk1',
        '"#hashtag"\t井号\t',
        '',
      ].join('\n'),
    );
  });

  it("keeps the app's own headers after Anki's when set to keep", () => {
    const lines = writeAnkiText(checkDeck(), 'keep').split('\n');
    expect(lines.slice(5, 8)).toEqual(['#key:Front', '#tts:zh-CN', '#directions:Front>Back; Back>Front']);
    expect(lines[8]).toBe('你好\thello <strong>friend</strong>\thsk1 greeting');
  });

  it('uses ANKI_TEXT_APP_HEADERS by default', () => {
    expect(writeAnkiText(checkDeck())).toBe(writeAnkiText(checkDeck(), ANKI_TEXT_APP_HEADERS));
  });

  it('reads back as the same deck with the headers kept, and with defaults when stripped', () => {
    const deck = checkDeck();
    const kept = readAnkiText(writeAnkiText(deck, 'keep'), 'check.txt');
    expect(kept.ok && kept.decks.length).toBe(1);
    if (kept.ok && kept.decks[0]) expect(content(kept.decks[0].deck)).toEqual(content(deck));
    const stripped = readAnkiText(writeAnkiText(deck, 'strip'), 'check.txt');
    expect(stripped.ok && stripped.decks[0]?.deck.settings).toEqual({
      ...deck.settings,
      tts: undefined,
      directions: [{ prompt: 'Front', reveal: ['Back'] }],
    });
  });
});

describe('isAnkiText', () => {
  it("tells Anki's text from the app's table format", () => {
    expect(isAnkiText(ANKI_EXPORT)).toBe(true);
    expect(isAnkiText(writeAnkiText(checkDeck(), 'keep'))).toBe(true);
    expect(isAnkiText(CHECK_DECK)).toBe(false);
    expect(isAnkiText('English|Hanzi\nhello|你好\n')).toBe(false);
  });
});
```

`src/convert/anki-sample.test.ts`:

```ts
// @vitest-environment node
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { writeAnkiText } from './anki-text';
import { checkDeck } from './test-decks';

// `make anki-sample` sets ANKI_SAMPLE_DIR, and this writes the two files Dan imports into Anki
// (Task 10). Without it, the test only checks the two files differ by the app's headers.
it('writes the Anki-text samples for the check in Anki, when asked', () => {
  const keep = writeAnkiText(checkDeck(), 'keep');
  const strip = writeAnkiText(checkDeck(), 'strip');
  expect(keep).toContain('#key:Front\n#tts:zh-CN\n#directions:Front>Back; Back>Front\n');
  expect(strip).not.toMatch(/^#(key|tts|directions):/m);
  const dir = process.env.ANKI_SAMPLE_DIR;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'flashcards-keep.txt'), keep);
  writeFileSync(join(dir, 'flashcards-strip.txt'), strip);
});
```

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS=src/convert/paths.test.ts`, `make test ARGS=src/convert/anki-text.test.ts` and `make test ARGS=src/convert/anki-sample.test.ts`. Expected: each FAILs with `Failed to resolve import "./paths"` (and `"./anki-text"`).

- [ ] **Step 3: Write the code.** `src/convert/types.ts`:

```ts
import type { Deck, Issue } from '../format';

/** One deck an import found, ready to preview, study on this device, or save to a repo. */
export interface ImportedDeck {
  deck: Deck;
  /** Files the deck's sides name, by path relative to the deck file ("media/hello.mp3"). */
  media: Map<string, Uint8Array>;
  /** Where the deck file would go: a file name in the deck format, e.g. "hsk-1.txt". */
  suggestedPath: string;
  warnings: Issue[];
}

export type ImportResult = { ok: true; decks: ImportedDeck[] } | { ok: false; errors: Issue[] };
```

`src/convert/paths.ts`:

```ts
import type { DeckFormat } from '../format';

/** A deck name as a file name: lower case, each run of characters other than letters and digits
 * (in any script) as "-". "HSK 1 · first words" → "hsk-1-first-words"; "汉语 1" → "汉语-1". */
export function fileBase(name: string): string {
  const base = name
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  return base === '' ? 'deck' : base;
}

/** The file a deck would be saved as: "hsk-1.txt", or "hsk-1.md" for blocks. */
export function suggestedPath(deckName: string, format: DeckFormat = 'table'): string {
  return `${fileBase(deckName)}.${format === 'blocks' ? 'md' : 'txt'}`;
}
```

`src/convert/anki-text.ts`:

```ts
// Anki's plain text (S31). Anki 2.1.55 and later write and read header lines at the top of the
// file: #separator, #html, #columns, #deck, #notetype, #tags, and "#guid / #notetype / #deck /
// #tags column:N". Anki's text import treats every line starting with "#" as a header or a comment
// and ignores keys it doesn't know (rslib/src/import_export/text/csv/metadata.rs and import.rs),
// so the app's own #key, #tts and #directions should pass through; Task 10 checks it in Anki.
import type { Deck, Issue } from '../format';
import { blankRow, readRows, type DelimitedRow } from './delimited';
import { htmlToMarkdown, markdownToHtml } from './html';
import { suggestedPath } from './paths';
import { directionsText, rowsToDeck, type SheetSettings } from './rows';
import type { ImportedDeck, ImportResult } from './types';

export type AppHeaders = 'keep' | 'strip';

/** Whether Anki-text export keeps the app's #key, #tts and #directions lines. Set from Dan's check
 * in Anki (Task 10): 'keep' if Anki imports the file cleanly, 'strip' if it refuses them. */
export const ANKI_TEXT_APP_HEADERS: AppHeaders = 'keep';

const SEPARATORS: Record<string, string> = { tab: '\t', comma: ',', semicolon: ';', space: ' ', pipe: '|', colon: ':' };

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
      switch (key) {
        case 'separator':
          header.separator = (word && SEPARATORS[word]) ?? (value.length > 0 ? value[0] : undefined);
          break;
        case 'html':
          header.html = word === 'true';
          break;
        case 'tags':
          header.globalTags = value.trim().split(/\s+/).filter(Boolean);
          break;
        case 'columns':
          header.columns = value;
          break;
        case 'deck':
          header.deck = value.trim();
          break;
        case 'notetype':
          header.notetype = value.trim();
          break;
        case 'guid column':
          if (number > 0) header.guidColumn = number;
          break;
        case 'notetype column':
          if (number > 0) header.notetypeColumn = number;
          break;
        case 'deck column':
          if (number > 0) header.deckColumn = number;
          break;
        case 'tags column':
          if (number > 0) header.tagsColumn = number;
          break;
        case 'key':
          header.key = value.trim();
          break;
        case 'tts':
          header.tts = value.trim();
          break;
        case 'directions':
          header.directions = value.trim();
          break;
        default:
          break; // a comment, or a header this app doesn't use
      }
    }
    count += 1;
  }
  return { header, count };
}

/** A file whose header lines are Anki's rather than the table format's: #html:true, or header
 * lines with no #columns line (Anki's own exports). */
export function isAnkiText(text: string): boolean {
  const head: string[] = [];
  for (const line of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    if (!line.startsWith('#')) break;
    head.push(line.toLowerCase());
  }
  return head.length > 0 && (head.some((l) => /^#html:\s*true/.test(l)) || !head.some((l) => l.startsWith('#columns:')));
}

function guessSeparator(body: string): string {
  const first = body.split('\n', 1)[0] ?? '';
  return ['\t', '|', ',', ';'].find((s) => first.includes(s)) ?? '\t';
}

const MEDIA_FILE = /<img[^>]*\ssrc=["']?(?!https?:)[^"'\s>]+|\[sound:(?!https?:)[^\]]+\]/gi;

/** Anki's plain text → one deck per Anki deck and note type in the file. */
export function readAnkiText(text: string, fileName: string): ImportResult {
  const lines = text.replace(/^\uFEFF/, '').split('\n');
  const { header, count } = readHeader(lines);
  const body = lines.slice(count).join('\n');
  const separator = header.separator ?? guessSeparator(body);
  const rows = readRows(body, separator, count + 1).filter((r) => !r.comment && !blankRow(r.cells));
  if (rows.length === 0) return { ok: false, errors: [{ line: 0, message: `${fileName} has no notes.` }] };

  const at = (row: DelimitedRow, column: number | undefined) => (column === undefined ? undefined : row.cells[column - 1]);
  const roles = new Set([header.guidColumn, header.notetypeColumn, header.deckColumn, header.tagsColumn].filter((n) => n !== undefined).map((n) => n - 1));
  const labels = header.columns === undefined ? undefined : (readRows(header.columns, separator)[0]?.cells ?? []);
  const width = Math.max(labels?.length ?? 0, ...rows.map((r) => r.cells.length));
  const fieldColumns = Array.from({ length: width }, (_, i) => i).filter((i) => !roles.has(i));
  const fallbackDeck = header.deck || fileName.replace(/\.[^.]*$/, '');

  const groups = new Map<string, { deck: string; notetype: string; rows: DelimitedRow[] }>();
  for (const row of rows) {
    const deck = at(row, header.deckColumn)?.trim() || fallbackDeck;
    const notetype = at(row, header.notetypeColumn)?.trim() || header.notetype || '';
    const id = `${deck}\n${notetype}`;
    const group = groups.get(id) ?? { deck, notetype, rows: [] };
    group.rows.push(row);
    groups.set(id, group);
  }
  const notetypesPerDeck = new Map<string, number>();
  for (const g of groups.values()) notetypesPerDeck.set(g.deck, (notetypesPerDeck.get(g.deck) ?? 0) + 1);

  const field = (cell: string) => (header.html ? htmlToMarkdown(cell) : cell.replace(/\u00a0/g, ' ').trim());
  const decks: ImportedDeck[] = [];
  const errors: Issue[] = [];
  for (const group of groups.values()) {
    const name = (notetypesPerDeck.get(group.deck) ?? 0) > 1 && group.notetype ? `${group.deck} · ${group.notetype}` : group.deck;
    const stock = STOCK_FIELDS[group.notetype] ?? [];
    // Anki pads every note to the widest note type: keep the fields up to the last one used.
    let count = stock.length;
    fieldColumns.forEach((col, k) => {
      if ((labels?.[col] ?? '').trim() !== '' || group.rows.some((r) => (r.cells[col] ?? '').trim() !== '')) count = Math.max(count, k + 1);
    });
    const columns = fieldColumns.slice(0, count);
    const sides = columns.map((col, k) => labels?.[col]?.trim() || stock[k] || `Field ${k + 1}`);
    const tagsOf = (row: DelimitedRow) => [
      ...new Set([...header.globalTags, ...(at(row, header.tagsColumn) ?? '').split(/\s+/).filter(Boolean)]),
    ];
    const tagged = group.rows.some((r) => tagsOf(r).length > 0);
    const tagLabel = header.tagsColumn === undefined ? undefined : labels?.[header.tagsColumn - 1]?.trim();
    const tagsSide = !tagged ? undefined : tagLabel || (sides.includes('Tags') ? 'Anki tags' : 'Tags');
    const settings: SheetSettings = { deck: name, ...(tagsSide ? { tags: tagsSide } : {}) };
    if (groups.size === 1) {
      if (header.key) settings.key = header.key;
      if (header.tts) settings.tts = header.tts;
      if (header.directions) settings.directions = header.directions;
    }
    const media = group.rows.reduce((n, r) => n + columns.reduce((m, col) => m + ((r.cells[col] ?? '').match(MEDIA_FILE)?.length ?? 0), 0), 0);
    const read = rowsToDeck(
      {
        sides: tagsSide ? [...sides, tagsSide] : sides,
        cards: group.rows.map((r) => [...columns.map((col) => field(r.cells[col] ?? '')), ...(tagsSide ? [tagsOf(r).join(' ')] : [])]),
        cardLines: group.rows.map((r) => r.line),
        headerLine: 1,
        settings,
      },
      fileName,
    );
    if (!read.ok) {
      errors.push(...read.errors.map((e) => (groups.size > 1 ? { ...e, message: `${name}: ${e.message}` } : e)));
      continue;
    }
    const warnings = [...read.warnings];
    if (media > 0) {
      warnings.push({ line: 0, message: `Images and sounds that name files in Anki's media folder won't show: a text export doesn't include the files (${media} found).` });
    }
    decks.push({ deck: read.deck, media: new Map(), suggestedPath: suggestedPath(name), warnings });
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, decks };
}

function ankiCell(value: string): string {
  return /[\t\r\n"]/.test(value) || value.startsWith('#') ? `"${value.replace(/"/g, '""')}"` : value;
}

const oneLine = (value: string) => value.replace(/[\t\r\n]+/g, ' ').trim();

/** A deck as Anki plain text: tab-separated HTML fields, named columns, the deck, the tags. */
export function writeAnkiText(deck: Deck, appHeaders: AppHeaders = ANKI_TEXT_APP_HEADERS): string {
  const { settings } = deck;
  const lines = ['#separator:tab', '#html:true', `#deck:${oneLine(settings.deck)}`, `#columns:${settings.sides.map(ankiCell).join('\t')}`];
  if (settings.tags) lines.push(`#tags column:${settings.sides.indexOf(settings.tags) + 1}`);
  if (appHeaders === 'keep') {
    lines.push(`#key:${settings.key}`);
    if (settings.tts) lines.push(`#tts:${settings.tts}`);
    lines.push(`#directions:${directionsText(settings.directions)}`);
  }
  for (const card of deck.cards) {
    const cells = settings.sides.map((side) => (side === settings.tags ? card.tags.join(' ') : markdownToHtml(card.values[side] ?? '')));
    lines.push(cells.map(ankiCell).join('\t'));
  }
  return `${lines.join('\n')}\n`;
}
```

- [ ] **Step 4: Add the `anki-sample` target** to the `Makefile`. Add `anki-sample` to its `.PHONY` line, and put these lines after the `e2e` target. The two recipe lines start with a tab, and the functions (`or`, `patsubst`) are all in GNU make 3.81. This snippet was tried with macOS's make 3.81 on 2026-11-30:

  ```make
  ANKI_SAMPLE_DIR ?= $(patsubst %/,%,$(or $(TMPDIR),/tmp))/flashcards-anki-sample

  anki-sample: ## Write the two Anki-text files for the check in Anki (Phase 3, Task 10) into ANKI_SAMPLE_DIR
  	ANKI_SAMPLE_DIR="$(ANKI_SAMPLE_DIR)" $(MAKE) --no-print-directory test ARGS=src/convert/anki-sample.test.ts
  	@echo "written: $(ANKI_SAMPLE_DIR)/flashcards-keep.txt and $(ANKI_SAMPLE_DIR)/flashcards-strip.txt"
  ```

  Run `make anki-sample` once. Expected: the test passes, and the two files exist at the paths it prints.

- [ ] **Step 5: Update the docs.**
  1. Append to `docs/deck-format.md`:

     ```markdown
     ## Anki plain text

     The app reads the file Anki writes with **File › Export › Notes in Plain Text** (Anki 2.1.55 or
     later), and writes one that Anki imports with **File › Import**.

     | Header line | Read as |
     |---|---|
     | `#separator:` | the separator: `tab`, `comma`, `semicolon`, `space`, `pipe`, `colon`, or one character |
     | `#html:true` | fields are HTML, turned into Markdown: `<b>` → `**`, `<br>` → a line break, `\(…\)` → `$…$`, `\[…\]` → `$$…$$`; `[sound:…]` kept |
     | `#columns:` | the side names, in order |
     | `#deck:`, `#deck column:N` | the deck: each Anki deck in the file becomes a deck of its own |
     | `#notetype:`, `#notetype column:N` | the note type: two note types in one Anki deck become two decks, `Deck · Note type`; Anki's stock types name their sides (`Front`, `Back`; `Text`, `Back Extra`), others are `Field 1`, `Field 2`, … |
     | `#tags column:N`, `#tags:` | each card's tags, in a side named `Tags` |
     | `#guid column:N` | skipped: decks carry no IDs |
     | `#key:`, `#tts:`, `#directions:` | the app's settings, when the file holds one deck |

     A row that starts with `#` after the header lines is a comment, as it is to Anki. Images and
     sounds that name files in Anki's media folder are kept as written, with a warning, but don't
     show: a text export doesn't include the files.

     Writing: `#separator:tab`, `#html:true`, `#deck:`, `#columns:` (the side names) and, for a deck
     with tags, `#tags column:N`; then the app's `#key:`, `#tts:` and `#directions:`, which Anki's
     import skips. Each card is one note, and each side is a field holding that side's Markdown as
     HTML (`$…$` → `\(…\)`, a line break → `<br>`). A field that starts with `#` is quoted, so Anki
     doesn't read its row as a comment. Directions don't become Anki card types in a text file: pick
     the note type in Anki's import dialog.
     ```

  2. In `docs/architecture.md`'s `src/convert` block, replace the two Phase 3 Anki lines with these:

     ```ts
     export const ANKI_TEXT_APP_HEADERS: 'keep' | 'strip';                   // keep #key, #tts, #directions in Anki-text export (Task 10's check)
     export function readAnkiText(text: string, fileName: string): ImportResult; // one deck per Anki deck and note type
     export function writeAnkiText(deck: Deck, appHeaders?: 'keep' | 'strip'): string;
     export interface ImportedDeck { deck: Deck; media: Map<string, Uint8Array>; suggestedPath: string; warnings: Issue[] } // types.ts; was Phase 4
     export type ImportResult = { ok: true; decks: ImportedDeck[] } | { ok: false; errors: Issue[] };
     export function fileBase(name: string): string;                         // "HSK 1 · first words" → "hsk-1-first-words"
     export function suggestedPath(deckName: string, format?: DeckFormat): string; // "hsk-1-first-words.txt"
     ```

     Then delete the `ImportedDeck` line under `// Phase 4`.

- [ ] **Step 6: Run the checks; they pass.** `make check`.

- [ ] **Step 7: Commit.** Write the message to `$(git rev-parse --git-dir)/COMMIT_MSG`:

```text
feat(convert): 🤖 read and write Anki plain text

readAnkiText reads Anki's "Notes in Plain Text" export: one deck per Anki
deck and note type, HTML fields as Markdown, tags kept, GUIDs skipped, and a
warning for media the text doesn't carry (S31). writeAnkiText writes tab-
separated HTML fields with Anki's headers and named columns, quoting any field
that opens with "#" since Anki reads such rows as comments. Whether the app's
#key, #tts and #directions stay is one constant, ANKI_TEXT_APP_HEADERS
('keep': Anki's source ignores unknown header keys), checked in Anki at Task
10; `make anki-sample` writes both versions for that check.

Failing first: Failed to resolve import "./anki-text" from "src/convert/anki-text.test.ts".

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 5
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/convert/types.ts src/convert/paths.ts src/convert/paths.test.ts src/convert/anki-text.ts \
  src/convert/anki-text.test.ts src/convert/anki-sample.test.ts src/convert/test-decks.ts Makefile \
  docs/deck-format.md docs/architecture.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [ ] **Step 8: Review, look forward, close.**
  1. **Review (Tier 2):** say at dispatch, in one line: "Tier 2: two-axis code-review from <base7>." Then run Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, with Standards and Spec in two subagents, each given this task, scenario rows S31 and the spec. Fix every Critical and Important finding, each in its own commit (`fix(convert): 🤖 …`, with this task's `Plan:` trailer). Allow at most one re-review, with superpowers' `re-review-prompt.md`, and only if a fix changed behaviour beyond its finding.
  2. **Forward:** read the Consumes lines of Task 6 (`readAnkiText`, `isAnkiText`, `ImportResult`), Task 8 (`writeAnkiText`), Task 10 (the constant and `make anki-sample`), and Phase 4's plan (it consumes `ImportedDeck`, `ImportResult`, `fileBase` and `suggestedPath`). Rewrite now, in this plan or theirs, every listing that uses what this task changed, and name each one under `Forward:`.
  3. **Docs:** fix what this task made untrue. Grep `docs/` and `README.md` for each name it added or changed, and for "not yet", "planned" and "unverified" near them. In the spec, set S31 `built` (its manual check comes at Task 10), and add "Phase 3, Task 5" to the "Phase and task" cell of S31.
  4. **Close:**
     - Tick this task's boxes, and set **Now** to `Task 6: One entry point for importing a file, open.`
     - Under the task, put any "Built differently" note and "Ruling:" line. On the phase-end list, put any deferred finding.
     - Write this message to `$(git rev-parse --git-dir)/COMMIT_MSG`, with every field filled in:

```text
docs(plan): 🤖 close Task 5: Anki plain text in and out

Drift: <how the build departed from the plan, and why; or "none">
Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <later tasks or phases the forward review changed, and how; or "none">
Tier: 2
Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 5
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

     - Commit it. Stage `docs/superpowers/plans/2026-11-30-flashcards-phase-3.md` and `docs/superpowers/specs/2026-11-30-flashcards-design.md` by path, plus every file the forward review rewrote. Then run `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"` and `git log -1 --format='%(trailers)'`.
     - Only after that commit, add the ledger line to `.superpowers/sdd/2026-11-30-flashcards-phase-3/progress.md`: `Task 5: complete (commits <base7>..<close7>, review clean)`, or `, <K> parked` in place of `, review clean`.
  5. **CI:** the task is closed once a run on its closing commit, or on any later commit, is green. If an earlier run is red, `reopen` this task first: `docs(plan): 🤖 reopen Task 5: CI red`.

***

### Task 6: One entry point for importing a file

**Tier:** 2 · **Scenarios:** S32

Listing run: at Phase 3's start (consumes code from Phases 1–2). On 2026-11-30 against Phase 1's working build: 7 passed, including the blocks `.md` read through Phase 1's YAML front matter.

**Files:**
- Create: `src/convert/import.ts`, `src/convert/import.test.ts`, `src/convert/index.ts` (the barrel)
- Modify: `docs/architecture.md`

**Interfaces:**
- Consumes: Phase 1's `parseDeck`; Tasks 1–5's exports.
- Produces:
  - `src/convert/import.ts`:
    - `const IMPORT_EXTENSIONS: string[]`, which is `['.txt', '.md', '.csv', '.tsv', '.xlsx']`
    - `readImport(file: File): Promise<ImportResult>`. It switches on the lower-case extension, catches any thrown `Error` as `{ ok: false, errors: [{ line: 0, message: "<name> couldn't be read: <message>" }] }`, and sends a `.txt` with Anki's headers to `readAnkiText`.
  - `src/convert/index.ts` re-exports `src/convert`'s public names. Phase 4 adds `'.apkg'` to `IMPORT_EXTENSIONS`, a `case '.apkg'` to the switch, and its own exports to the barrel.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Write the failing test,** `src/convert/import.test.ts`:

```ts
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { writeAnkiText } from './anki-text';
import { writeCsv } from './csv';
import { readImport } from './import';
import { checkDeck, content, SAMPLE_NAME, SAMPLE_TABLE, sampleDeck } from './test-decks';
import { writeXlsx } from './xlsx';

const file = (body: BlobPart, name: string) => new File([body], name);

describe('readImport', () => {
  it.each([
    ['a table .txt', () => file(SAMPLE_TABLE, 'vocab.txt'), 'hsk-1-first-words.txt'],
    ['a .csv', () => file(writeCsv(sampleDeck(), ','), 'vocab.csv'), 'hsk-1-first-words.txt'],
    ['an .xlsx', async () => file(await writeXlsx(sampleDeck()), `${SAMPLE_NAME}.xlsx`), 'hsk-1-first-words.txt'],
  ])('reads %s as one deck with a suggested path', async (_, make, path) => {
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
    expect(read.ok && read.decks[0]?.suggestedPath).toBe('named-reactions.md');
  });

  it("sends Anki's text to the Anki reader, by its headers", async () => {
    const read = await readImport(file(writeAnkiText(checkDeck(), 'keep'), 'from-anki.txt'));
    expect(read.ok && read.decks[0]?.deck.cards[0]?.values).toEqual({ Front: '你好', Back: 'hello **friend**' });
  });

  it('refuses other files, listing what it reads', async () => {
    expect(await readImport(file('x', 'photo.jpg'))).toEqual({
      ok: false,
      errors: [{ line: 0, message: "photo.jpg isn't a file this app imports: choose a .txt, .md, .csv, .tsv, .xlsx file." }],
    });
  });

  it('turns an error a reader throws into a message', async () => {
    const broken = { name: 'deck.txt', arrayBuffer: () => Promise.reject(new Error('the disk went away')) } as unknown as File;
    expect(await readImport(broken)).toEqual({
      ok: false,
      errors: [{ line: 0, message: "deck.txt couldn't be read: the disk went away" }],
    });
  });
});
```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/convert/import.test.ts`. Expected: FAIL with `Failed to resolve import "./import"`.

- [ ] **Step 3: Write the code.** `src/convert/import.ts`:

```ts
// A file from the device → the decks it holds, for Import's preview (S32). One entry point for
// every kind of file; Phase 4 adds '.apkg' to IMPORT_EXTENSIONS and a case below.
import { parseDeck, type DeckFormat, type ParseResult } from '../format';
import { isAnkiText, readAnkiText } from './anki-text';
import { suggestedPath } from './paths';
import { decodeUtf8, readSpreadsheet } from './spreadsheet';
import type { ImportResult } from './types';

export const IMPORT_EXTENSIONS: string[] = ['.txt', '.md', '.csv', '.tsv', '.xlsx'];

function single(read: ParseResult, format: DeckFormat): ImportResult {
  if (!read.ok) return read;
  return {
    ok: true,
    decks: [{ deck: read.deck, media: new Map(), suggestedPath: suggestedPath(read.deck.settings.deck, format), warnings: read.warnings }],
  };
}

async function readAny(file: File, ext: string): Promise<ImportResult> {
  switch (ext) {
    case '.xlsx':
    case '.csv':
    case '.tsv':
      return single(await readSpreadsheet(file), 'table');
    case '.txt':
    case '.md': {
      const decoded = decodeUtf8(await file.arrayBuffer(), file.name);
      if (!decoded.ok) return decoded;
      if (ext === '.txt' && isAnkiText(decoded.text)) return readAnkiText(decoded.text, file.name);
      return single(parseDeck(decoded.text, file.name), ext === '.md' ? 'blocks' : 'table');
    }
    default:
      return {
        ok: false,
        errors: [{ line: 0, message: `${file.name} isn't a file this app imports: choose a ${IMPORT_EXTENSIONS.join(', ')} file.` }],
      };
  }
}

export async function readImport(file: File): Promise<ImportResult> {
  const ext = /\.[^.]*$/.exec(file.name.toLowerCase())?.[0] ?? '';
  try {
    return await readAny(file, ext);
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    return { ok: false, errors: [{ line: 0, message: `${file.name} couldn't be read: ${why}` }] };
  }
}
```

`src/convert/index.ts`:

```ts
export { ANKI_TEXT_APP_HEADERS, isAnkiText, readAnkiText, writeAnkiText, type AppHeaders } from './anki-text';
export { convertDeck, firstDifference, NEW_TABLE_LAYOUT, type ConvertResult } from './convert';
export { BOM, readDelimited, writeCsv } from './csv';
export { htmlToMarkdown, markdownToHtml } from './html';
export { IMPORT_EXTENSIONS, readImport } from './import';
export { fileBase, suggestedPath } from './paths';
export { columnLetter, directionsText, rowsFromGrid, rowsToDeck, type Rows, type SheetSettings } from './rows';
export { decodeUtf8, readSpreadsheet } from './spreadsheet';
export type { ImportedDeck, ImportResult } from './types';
export { readXlsx, SETTINGS_SHEET, writeXlsx } from './xlsx';
```

- [ ] **Step 4: Update the docs.** In `docs/architecture.md`'s `src/convert` block, under the Phase 3 lines, add:

  ```ts
  export const IMPORT_EXTENSIONS: string[];                               // ['.txt', '.md', '.csv', '.tsv', '.xlsx']; Phase 4 adds '.apkg'
  export function readImport(file: File): Promise<ImportResult>;          // the one entry point: by extension; .txt with Anki headers → readAnkiText
  ```

- [ ] **Step 5: Run the checks; they pass.** `make check`.

- [ ] **Step 6: Commit.** Write the message to `$(git rev-parse --git-dir)/COMMIT_MSG`:

```text
feat(convert): 🤖 one entry point for importing a file

readImport takes any file from the device and returns the decks it holds,
each with a suggested path and its warnings (S32): .xlsx, .csv and .tsv
through readSpreadsheet, .md and table .txt through parseDeck, and a .txt
with Anki's headers through readAnkiText. A thrown error becomes a message.
src/convert/index.ts is the module's barrel.

Failing first: Failed to resolve import "./import" from "src/convert/import.test.ts".

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 6
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/convert/import.ts src/convert/import.test.ts src/convert/index.ts docs/architecture.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [ ] **Step 7: Review, look forward, close.**
  1. **Review (Tier 2):** say at dispatch, in one line: "Tier 2: two-axis code-review from <base7>." Then run Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, with Standards and Spec in two subagents, each given this task, scenario rows S32 and the spec. Fix every Critical and Important finding, each in its own commit (`fix(convert): 🤖 …`, with this task's `Plan:` trailer). Allow at most one re-review, with superpowers' `re-review-prompt.md`, and only if a fix changed behaviour beyond its finding.
  2. **Forward:** read the Consumes lines of Task 7 (`readImport`, `IMPORT_EXTENSIONS`, the barrel), and Phase 4's plan (its `.apkg` case and barrel lines). Rewrite now, in this plan or theirs, every listing that uses what this task changed, and name each one under `Forward:`.
  3. **Docs:** fix what this task made untrue. Grep `docs/` and `README.md` for each name it added or changed, and for "not yet", "planned" and "unverified" near them. The spec: none yet (S32's proof is Task 7's e2e).
  4. **Close:**
     - Tick this task's boxes, and set **Now** to `Task 7: The Import / Export page: import, open.`
     - Under the task, put any "Built differently" note and "Ruling:" line. On the phase-end list, put any deferred finding.
     - Write this message to `$(git rev-parse --git-dir)/COMMIT_MSG`, with every field filled in:

```text
docs(plan): 🤖 close Task 6: One entry point for importing a file

Drift: <how the build departed from the plan, and why; or "none">
Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <later tasks or phases the forward review changed, and how; or "none">
Tier: 2
Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 6
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

     - Commit it. Stage `docs/superpowers/plans/2026-11-30-flashcards-phase-3.md` and `docs/superpowers/specs/2026-11-30-flashcards-design.md` by path, plus every file the forward review rewrote. Then run `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"` and `git log -1 --format='%(trailers)'`.
     - Only after that commit, add the ledger line to `.superpowers/sdd/2026-11-30-flashcards-phase-3/progress.md`: `Task 6: complete (commits <base7>..<close7>, review clean)`, or `, <K> parked` in place of `, review clean`.
  5. **CI:** the task is closed once a run on its closing commit, or on any later commit, is green. If an earlier run is red, `reopen` this task first: `docs(plan): 🤖 reopen Task 6: CI red`.

***

### Task 7: The Import / Export page: import

**Tier:** 2 · **Scenarios:** S32

Listing run: at Phase 3's start (consumes code from Phases 1–2). On 2026-11-30 against Phase 1's working build, with `src/github` mocked in the unit test:
- `importActions.test.ts`: 10 passed;
- `e2e/import.spec.ts`: 3 of 5 passed on the built site, including the Study page showing the imported deck ticked;
- the two save tests were not run, because they need Phase 2's sign-in form (a "Sign in" button, then "GitHub login" and "Token") and Phase 2's `fakeGitHub`, which must answer `GET /user`, `canWrite`'s permissions and the Git Data API writes. Check both against Phase 2's plan at Phase 3's start.

The tier is 2 because this task changes nothing in `src/github`. It commits through Phase 2's `commitFiles`, never overwrites unasked, and git history keeps every version.

**Files:**
- Create: `src/ui/import-export/importActions.ts`, `src/ui/import-export/importActions.test.ts`, `src/ui/import-export/IssueList.tsx`, `src/ui/import-export/ImportPanel.tsx`, `src/ui/import-export/ImportExportPage.tsx`, `e2e/import.spec.ts`
- Modify: `src/ui/pages.tsx` (one entry), `docs/architecture.md` (a `src/ui/import-export` block)

**Interfaces:**
- Consumes:
  - Phase 1:
    - `LoadedDeck`, `putDeck`, `putMedia`, `getDeck`, `getMedia`, `listRepos` and `resetDb` (`src/store`; the store's tests call `await resetDb()` in `beforeEach`)
    - `resolveUrl(url: string, deckUrl: string): string`, imported from `src/render/classify`, not the `src/render` barrel: the barrel loads DOMPurify, which needs a `window` when the module loads
    - `APP_REPO: RepoRef` (`src/github`), so that this app's own repo is never offered as a save target
    - `listFiles(ref: RepoRef): Promise<RepoFile[]>` (repo-relative paths, filtered to `ref.folder`)
    - `useAppData(): { decks; reloadDecks(): Promise<void>; … }` (`src/ui/AppData.tsx`)
    - `href(path: string): string` (`src/ui/router.ts`)
    - `PAGES` (`src/ui/pages.tsx`)
    - `fakeGitHub(page, repos)` (`e2e/fake-github.ts`)
  - Phase 2:
    - `signedIn(): string | null`
    - `canWrite(ref: RepoRef): Promise<boolean>`
    - `commitFiles(ref, changes: FileChange[], message): Promise<{ commitSha: string; shas: Record<string, string> }>`, where `expectedSha: null` means the file must not exist yet, and a string means the blob sha it must still have
    - `ConflictError`
  - Tasks 3 and 6: `convertDeck`, `writeCsv`, `readImport`, `IMPORT_EXTENSIONS`, `ImportedDeck`, `ImportResult`.
- Produces, in `src/ui/import-export/importActions.ts` (Phase 4 consumes these as they are):
  - `type SaveFormat = 'table' | 'blocks' | 'csv' | 'tsv'`
  - `const SAVE_FORMATS: { format: SaveFormat; label: string }[]`
  - `interface SaveTarget { ref: RepoRef; folder: string; format: SaveFormat }`
  - `type SaveOutcome = { kind: 'saved'; commitSha: string; paths: string[] } | { kind: 'exists'; paths: string[] } | { kind: 'conflict' }`
  - `class SaveError extends Error { issues: Issue[] }`
  - `localDeck(imported: ImportedDeck, baseUrl: string, now: Date): LoadedDeck`. The id is `local:${suggestedPath}`, and the url is `new URL('local/' + suggestedPath, baseUrl).href`.
  - `studyHere(decks: ImportedDeck[], baseUrl: string, now: Date): Promise<LoadedDeck[]>`. Each media file is stored with `putMedia(resolveUrl(rel, url), blob)`.
  - `deckFilePath(imported: ImportedDeck, target: SaveTarget): string`
  - `importChanges(decks: ImportedDeck[], target: SaveTarget, existing: Map<string, string>): FileChange[]`
  - `saveToRepo(decks: ImportedDeck[], target: SaveTarget, replace: boolean): Promise<SaveOutcome>`
- Produces, the page:
  - `ImportExportPage`, at `#/import-export` with the label "Import / Export"
  - `ImportPanel`
  - `IssueList({ issues, unit?, label })`
  - Accessible names: the "Choose a file" input; an `article` named "Preview of <deck>" holding `N cards · sides: … · key: …`; lists named "Import errors" and "Import warnings"; the buttons "Study on this device", "Save to a repo", "Commit" and "Replace"; the fields "Repo", "Folder" and "Save as"; the link "Study it".

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Write the failing tests.** `src/ui/import-export/importActions.test.ts`:

```ts
// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ImportedDeck } from '../../convert';
import { content, sampleDeck } from '../../convert/test-decks';
import { parseDeck } from '../../format';
import { getDeck, getMedia, resetDb } from '../../store';
import { deckFilePath, importChanges, localDeck, SaveError, saveToRepo, studyHere } from './importActions';

const github = vi.hoisted(() => {
  class ConflictError extends Error {}
  return { ConflictError, listFiles: vi.fn(), commitFiles: vi.fn() };
});
vi.mock('../../github', () => github);

const BASE = 'https://example.github.io/flashcards/';
const NOW = new Date('2026-12-01T09:30:00Z');
const REF = { owner: 'deck-owner', repo: 'decks', branch: 'main' };

function imported(media: [string, string][] = []): ImportedDeck {
  return {
    deck: sampleDeck(),
    media: new Map(media.map(([path, text]) => [path, new TextEncoder().encode(text)])),
    suggestedPath: 'hsk-1-first-words.txt',
    warnings: [],
  };
}

beforeEach(async () => {
  await resetDb();
  github.listFiles.mockReset().mockResolvedValue([]);
  github.commitFiles.mockReset().mockResolvedValue({ commitSha: 'c0ffee1', shas: {} });
});

describe('studyHere', () => {
  it('keeps each deck on this device with a local id and URL', async () => {
    expect(localDeck(imported(), BASE, NOW)).toEqual({
      id: 'local:hsk-1-first-words.txt',
      repo: null,
      path: 'hsk-1-first-words.txt',
      url: 'https://example.github.io/flashcards/local/hsk-1-first-words.txt',
      sha: null,
      deck: sampleDeck(),
      fetchedAt: '2026-12-01T09:30:00.000Z',
    });
    const [loaded] = await studyHere([imported()], BASE, NOW);
    expect(loaded && (await getDeck(loaded.id))?.deck).toEqual(sampleDeck());
  });

  it("stores a deck's media under the URL its sides resolve to", async () => {
    await studyHere([imported([['media/hello.mp3', 'sound']])], BASE, NOW);
    const blob = await getMedia('https://example.github.io/flashcards/local/media/hello.mp3');
    expect(blob && (await blob.text())).toBe('sound');
  });
});

describe('importChanges', () => {
  it('writes each deck in the chosen format into the folder, and media beside it', () => {
    const target = { ref: REF, folder: '/chinese/', format: 'table' as const };
    expect(deckFilePath(imported(), target)).toBe('chinese/hsk-1-first-words.txt');
    const changes = importChanges([imported([['media/hello.mp3', 'sound']])], target, new Map([['chinese/media/hello.mp3', 'abc123']]));
    expect(changes.map((c) => [c.path, c.expectedSha])).toEqual([
      ['chinese/hsk-1-first-words.txt', null],
      ['chinese/media/hello.mp3', 'abc123'],
    ]);
    const text = changes[0]?.content;
    const reread = typeof text === 'string' ? parseDeck(text, 'hsk-1-first-words.txt') : null;
    expect(reread?.ok && content(reread.deck)).toEqual(content(sampleDeck()));
  });

  it('writes CSV with the UTF-8 mark, and blocks as .md', () => {
    const csv = importChanges([imported()], { ref: REF, folder: '', format: 'csv' }, new Map())[0];
    expect(csv?.path).toBe('hsk-1-first-words.csv');
    expect(typeof csv?.content === 'string' && csv.content.startsWith('\uFEFF#')).toBe(true);
    expect(importChanges([imported()], { ref: REF, folder: '', format: 'blocks' }, new Map())[0]?.path).toBe('hsk-1-first-words.md');
  });

  it('refuses two decks that would land on one path', () => {
    expect(() => importChanges([imported(), imported()], { ref: REF, folder: '', format: 'table' }, new Map())).toThrow(SaveError);
  });
});

describe('saveToRepo', () => {
  const target = { ref: REF, folder: 'chinese', format: 'table' as const };

  it('commits a new deck file once, as a file that must not exist yet (S32)', async () => {
    expect(await saveToRepo([imported()], target, false)).toEqual({
      kind: 'saved',
      commitSha: 'c0ffee1',
      paths: ['chinese/hsk-1-first-words.txt'],
    });
    expect(github.listFiles).toHaveBeenCalledWith({ owner: 'deck-owner', repo: 'decks', branch: 'main', folder: 'chinese' });
    const [ref, changes, message] = github.commitFiles.mock.calls[0] ?? [];
    expect(ref).toEqual(REF);
    expect(changes).toEqual([expect.objectContaining({ path: 'chinese/hsk-1-first-words.txt', expectedSha: null })]);
    expect(message).toBe('flashcards: import chinese/hsk-1-first-words.txt (3 cards)');
  });

  it('stops before committing when the file is already in the repo', async () => {
    github.listFiles.mockResolvedValue([{ path: 'chinese/hsk-1-first-words.txt', sha: 'old5ha', size: 10 }]);
    expect(await saveToRepo([imported()], target, false)).toEqual({ kind: 'exists', paths: ['chinese/hsk-1-first-words.txt'] });
    expect(github.commitFiles).not.toHaveBeenCalled();
  });

  it('replaces it when asked, only if it is unchanged since it was listed', async () => {
    github.listFiles.mockResolvedValue([{ path: 'chinese/hsk-1-first-words.txt', sha: 'old5ha', size: 10 }]);
    await saveToRepo([imported()], target, true);
    expect(github.commitFiles.mock.calls[0]?.[1]).toEqual([expect.objectContaining({ expectedSha: 'old5ha' })]);
  });

  it('reports a conflict when the repo changed meanwhile, overwriting nothing', async () => {
    github.commitFiles.mockRejectedValue(new github.ConflictError('changed'));
    expect(await saveToRepo([imported()], target, false)).toEqual({ kind: 'conflict' });
  });

  it('names several decks in one commit message', async () => {
    const second = { ...imported(), suggestedPath: 'hsk-2.txt' };
    await saveToRepo([imported(), second], target, false);
    expect(github.commitFiles.mock.calls[0]?.[2]).toBe('flashcards: import 2 decks (6 cards)');
  });
});
```

`e2e/import.spec.ts`:

```ts
// Import (S32): a file previews, then studies on this device only or commits to a deck repo.
import { expect, test, type Page } from '@playwright/test';
import writeXlsxFile from 'write-excel-file/universal';
import { fakeGitHub } from './fake-github';

test.use({ serviceWorkers: 'block' });

const CSV = '\uFEFF#separator:Comma\n#deck:HSK sample\n#key:Hanzi\n#columns:English,Hanzi,Pinyin\nhello,你好,nǐ hǎo\nthanks,谢谢,xièxie\ntea,茶,chá\n';
const OWNER = 'deck-owner';

async function choose(page: Page, name: string, body: string | Buffer, mimeType: string) {
  await page.goto('#/import-export');
  await page.getByLabel('Choose a file').setInputFiles({ name, mimeType, buffer: Buffer.isBuffer(body) ? body : Buffer.from(body) });
}

/** Phase 2's sign-in form, as a password manager fills it: the GitHub login, then the token. */
async function signIn(page: Page) {
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByLabel('GitHub login').fill(OWNER);
  await page.getByLabel('Token').fill('not-a-real-token');
  await page.getByRole('button', { name: 'Sign in' }).last().click();
  await expect(page.getByText(OWNER)).toBeVisible();
}

/** The text of every file the app sent to GitHub: Git Data API blobs, or tree entries with content. */
function sentTexts(bodies: string[]): string[] {
  const texts: string[] = [];
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) value.forEach(visit);
    else if (value && typeof value === 'object') {
      const record = value as Record<string, unknown>;
      if (typeof record.content === 'string') {
        texts.push(record.encoding === 'base64' ? Buffer.from(record.content, 'base64').toString('utf8') : record.content);
      }
      Object.values(record).forEach(visit);
    }
  };
  for (const body of bodies) {
    try {
      visit(JSON.parse(body));
    } catch {
      // not JSON: nothing to read
    }
  }
  return texts;
}

test('a CSV previews, then studies on this device only (S32)', async ({ page }) => {
  await choose(page, 'hsk-sample.csv', CSV, 'text/csv');
  const preview = page.getByRole('article', { name: 'Preview of HSK sample' });
  await expect(preview).toContainText('3 cards · sides: English, Hanzi, Pinyin · key: Hanzi');
  await expect(preview.getByRole('cell', { name: '谢谢' })).toBeVisible();
  await page.getByRole('button', { name: 'Study on this device' }).click();
  await expect(page.getByText('On this device now: HSK sample.')).toBeVisible();
  await page.getByRole('link', { name: 'Study it' }).click();
  await expect(page).toHaveURL(/#\/study\?deck=local%3Ahsk-sample\.txt$/);
  await expect(page.getByRole('checkbox', { name: /HSK sample/ })).toBeChecked();
});

test('an .xlsx with a repeated key names its row, and offers nothing to save', async ({ page }) => {
  const blob = await writeXlsxFile([{ sheet: 'cards', data: [['Hanzi', 'English'], ['你好', 'hello'], ['谢谢', 'thanks'], ['你好', 'hi']] }]).toBlob();
  await choose(page, 'dup.xlsx', Buffer.from(await blob.arrayBuffer()), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  await expect(page.getByRole('list', { name: 'Import errors' })).toContainText('Row 4: Card 3 repeats the key "你好" of card 1.');
  await expect(page.getByRole('button', { name: 'Study on this device' })).toHaveCount(0);
});

test('saving to a repo while signed out says to sign in first', async ({ page }) => {
  await choose(page, 'hsk-sample.csv', CSV, 'text/csv');
  await page.getByRole('button', { name: 'Save to a repo' }).click();
  await expect(page.getByText('Sign in first, then press "Save to a repo" again.')).toBeVisible();
});

/** Signs in, imports the sample CSV and fills the save form; returns the writes sent to GitHub. */
async function saveSample(page: Page, files: { path: string; text: string }[]) {
  await fakeGitHub(page, [{ owner: OWNER, repo: 'decks', branch: 'main', files }]);
  const writes: { method: string; path: string; body: string }[] = [];
  page.on('request', (request) => {
    if (request.url().startsWith('https://api.github.com/') && request.method() !== 'GET') {
      writes.push({ method: request.method(), path: new URL(request.url()).pathname, body: request.postData() ?? '' });
    }
  });
  await page.goto('#/import-export');
  await signIn(page);
  await choose(page, 'hsk-sample.csv', CSV, 'text/csv');
  await page.getByRole('button', { name: 'Save to a repo' }).click();
  await page.getByLabel('Repo').fill(`${OWNER}/decks`);
  await page.getByLabel('Folder').fill('chinese');
  await page.getByLabel('Save as').selectOption('table');
  await page.getByRole('button', { name: 'Commit' }).click();
  return writes;
}

function expectCommitted(writes: { method: string; path: string; body: string }[]) {
  expect(sentTexts(writes.map((w) => w.body)).some((t) => t.includes('#deck:HSK sample') && t.includes('谢谢'))).toBe(true);
  expect(writes.some((w) => w.method === 'PATCH' && w.path === `/repos/${OWNER}/decks/git/refs/heads/main`)).toBe(true);
}

test('saving to a repo commits the deck file (S32)', async ({ page }) => {
  const writes = await saveSample(page, [{ path: 'README.md', text: '# decks\n' }]);
  await expect(page.getByText(`Saved to ${OWNER}/decks: chinese/hsk-sample.txt`)).toBeVisible();
  expectCommitted(writes);
});

test('a file already in the repo is replaced only after asking', async ({ page }) => {
  const writes = await saveSample(page, [{ path: 'chinese/hsk-sample.txt', text: 'English|Hanzi\nhi|嗨\n' }]);
  await expect(page.getByText(`Already in ${OWNER}/decks: chinese/hsk-sample.txt.`)).toBeVisible();
  expect(writes).toEqual([]);
  await page.getByRole('button', { name: 'Replace' }).click();
  await expect(page.getByText(`Saved to ${OWNER}/decks: chinese/hsk-sample.txt`)).toBeVisible();
  expectCommitted(writes);
});
```

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS=src/ui/import-export/importActions.test.ts`. Expected: FAIL with `Failed to resolve import "./importActions"`. Then `make e2e ARGS=e2e/import.spec.ts`. Expected: every test FAILs, timing out on `getByLabel('Choose a file')`, since there is no such page yet.

- [ ] **Step 3: Write the code.** `src/ui/import-export/importActions.ts`:

```ts
// What Import does with the decks a file held (S32): study them on this device only, or commit
// them to a deck repo. Never overwrites: a file already in the repo is replaced only when asked,
// and then only if it is unchanged since it was listed (expectedSha).
import { convertDeck, writeCsv, type ImportedDeck } from '../../convert';
import type { Issue } from '../../format';
import { commitFiles, ConflictError, listFiles, type FileChange, type RepoRef } from '../../github';
import { resolveUrl } from '../../render/classify'; // not the barrel: it loads DOMPurify, which needs a window
import { putDeck, putMedia, type LoadedDeck } from '../../store';

export type SaveFormat = 'table' | 'blocks' | 'csv' | 'tsv';
export const SAVE_FORMATS: { format: SaveFormat; label: string }[] = [
  { format: 'table', label: 'Table (.txt)' },
  { format: 'blocks', label: 'Blocks (.md)' },
  { format: 'csv', label: 'CSV (.csv)' },
  { format: 'tsv', label: 'TSV (.tsv)' },
];
const EXTENSION: Record<SaveFormat, string> = { table: 'txt', blocks: 'md', csv: 'csv', tsv: 'tsv' };

export interface SaveTarget {
  ref: RepoRef;
  folder: string;
  format: SaveFormat;
}

export type SaveOutcome =
  | { kind: 'saved'; commitSha: string; paths: string[] }
  | { kind: 'exists'; paths: string[] }
  | { kind: 'conflict' };

export class SaveError extends Error {
  constructor(readonly issues: Issue[]) {
    super(issues.map((i) => i.message).join(' '));
    this.name = 'SaveError';
  }
}

const join = (...parts: string[]) =>
  parts
    .map((p) => p.replace(/^\/+|\/+$/g, ''))
    .filter((p) => p !== '')
    .join('/');
const dirname = (path: string) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '');

/** A deck imported to this device only: id `local:<path>`, relative URLs under the app's `local/`. */
export function localDeck(imported: ImportedDeck, baseUrl: string, now: Date): LoadedDeck {
  const path = imported.suggestedPath;
  return {
    id: `local:${path}`,
    repo: null,
    path,
    url: new URL(`local/${path}`, baseUrl).href,
    sha: null,
    deck: imported.deck,
    fetchedAt: now.toISOString(),
  };
}

/** Keeps the decks, and any media they carry, on this device; a deck of the same path is replaced. */
export async function studyHere(decks: ImportedDeck[], baseUrl: string, now: Date): Promise<LoadedDeck[]> {
  const loaded: LoadedDeck[] = [];
  for (const imported of decks) {
    const deck = localDeck(imported, baseUrl, now);
    for (const [rel, bytes] of imported.media) await putMedia(resolveUrl(rel, deck.url), new Blob([bytes.slice()]));
    await putDeck(deck);
    loaded.push(deck);
  }
  return loaded;
}

/** The repo path a deck is saved at: the folder, then the suggested name with the format's extension. */
export function deckFilePath(imported: ImportedDeck, target: SaveTarget): string {
  return join(target.folder, `${imported.suggestedPath.replace(/\.[^./]*$/, '')}.${EXTENSION[target.format]}`);
}

function deckText(imported: ImportedDeck, format: SaveFormat, path: string): string {
  if (format === 'csv') return writeCsv(imported.deck, ',');
  if (format === 'tsv') return writeCsv(imported.deck, '\t');
  const converted = convertDeck(imported.deck, format, path.slice(path.lastIndexOf('/') + 1));
  if (!converted.ok) throw new SaveError(converted.errors);
  return converted.text;
}

/** One change per deck file and per media file (beside its deck); expectedSha null = must be new. */
export function importChanges(decks: ImportedDeck[], target: SaveTarget, existing: Map<string, string>): FileChange[] {
  const changes: FileChange[] = [];
  for (const imported of decks) {
    const path = deckFilePath(imported, target);
    if (changes.some((c) => c.path === path)) {
      throw new SaveError([{ line: 0, message: `Two decks would both be saved as ${path}; save them one at a time, or rename one.` }]);
    }
    changes.push({ path, content: deckText(imported, target.format, path), expectedSha: existing.get(path) ?? null });
    for (const [rel, bytes] of imported.media) {
      const mediaPath = join(dirname(path), rel);
      changes.push({ path: mediaPath, content: bytes, expectedSha: existing.get(mediaPath) ?? null });
    }
  }
  return changes;
}

function commitMessage(decks: ImportedDeck[], paths: string[]): string {
  const cards = decks.reduce((n, d) => n + d.deck.cards.length, 0);
  return decks.length === 1 ? `flashcards: import ${paths[0] ?? ''} (${cards} cards)` : `flashcards: import ${decks.length} decks (${cards} cards)`;
}

/** Commits the decks in one commit. A path already in the repo stops it, unless `replace`. */
export async function saveToRepo(decks: ImportedDeck[], target: SaveTarget, replace: boolean): Promise<SaveOutcome> {
  const folder = join(target.folder);
  const listRef: RepoRef = {
    owner: target.ref.owner,
    repo: target.ref.repo,
    ...(target.ref.branch ? { branch: target.ref.branch } : {}),
    ...(folder ? { folder } : {}),
  };
  const existing = new Map((await listFiles(listRef)).map((f) => [f.path, f.sha]));
  const changes = importChanges(decks, target, existing);
  const taken = changes.filter((c) => existing.has(c.path)).map((c) => c.path);
  if (taken.length > 0 && !replace) return { kind: 'exists', paths: taken };
  const deckPaths = decks.map((d) => deckFilePath(d, target));
  try {
    const { commitSha } = await commitFiles(target.ref, changes, commitMessage(decks, deckPaths));
    return { kind: 'saved', commitSha, paths: changes.map((c) => c.path) };
  } catch (error) {
    if (error instanceof ConflictError) return { kind: 'conflict' };
    throw error;
  }
}
```

`src/ui/import-export/IssueList.tsx`:

```tsx
import type { Issue } from '../../format';

/** Issues as a list: "Row 7: …" for a workbook, "Line 7: …" for text, the bare message for line 0. */
export function IssueList({ issues, unit = 'Line', label }: { issues: Issue[]; unit?: 'Line' | 'Row'; label: string }) {
  if (issues.length === 0) return null;
  return (
    <ul className="issues" aria-label={label}>
      {issues.map((issue, i) => (
        <li key={i}>{issue.line > 0 ? `${unit} ${issue.line}: ${issue.message}` : issue.message}</li>
      ))}
    </ul>
  );
}
```

`src/ui/import-export/ImportPanel.tsx`:

```tsx
// Import (S32): choose a file, see what it holds, then study it on this device only or save it to
// a deck repo. Values are shown as plain text here; the study screen renders them.
import { useState, type ChangeEvent } from 'react';
import { IMPORT_EXTENSIONS, readImport, type ImportResult } from '../../convert';
import { APP_REPO, canWrite, signedIn, type RepoRef } from '../../github';
import { listRepos, type LoadedDeck } from '../../store';
import { useAppData } from '../AppData';
import { href } from '../router';
import { SAVE_FORMATS, SaveError, saveToRepo, studyHere, type SaveFormat, type SaveOutcome } from './importActions';
import { IssueList } from './IssueList';

const PREVIEW_CARDS = 5;
// This app's own repo: its decks are bundled with the site, so imports aren't saved there.
const isAppRepo = (ref: RepoRef) => ref.owner === APP_REPO.owner && ref.repo === APP_REPO.repo;
const short = (text: string) => (text.length > 80 ? `${text.slice(0, 79)}…` : text);
const repoName = (ref: RepoRef) => `${ref.owner}/${ref.repo}${ref.branch ? `@${ref.branch}` : ''}`;

export function ImportPanel() {
  const { reloadDecks } = useAppData();
  const [fileName, setFileName] = useState('');
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [studied, setStudied] = useState<LoadedDeck[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [known, setKnown] = useState<RepoRef[]>([]);
  const [repoText, setRepoText] = useState('');
  const [savedTo, setSavedTo] = useState<RepoRef | null>(null);
  const [folder, setFolder] = useState('');
  const [format, setFormat] = useState<SaveFormat>('table');
  const [outcome, setOutcome] = useState<SaveOutcome | null>(null);
  const [problem, setProblem] = useState('');

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setFileName(file.name);
    setResult(null);
    setStudied(null);
    setSaving(false);
    setOutcome(null);
    setProblem('');
    setResult(await readImport(file));
    setBusy(false);
  }

  async function study() {
    if (!result?.ok) return;
    setStudied(await studyHere(result.decks, document.baseURI, new Date()));
    await reloadDecks();
  }

  async function openSave() {
    setProblem('');
    if (signedIn() === null) {
      setProblem('Sign in first, then press "Save to a repo" again.');
      return;
    }
    const library = (await listRepos()).filter((ref) => !isAppRepo(ref));
    setKnown(library);
    setRepoText(library[0] ? `${library[0].owner}/${library[0].repo}` : '');
    setFolder(library[0]?.folder ?? '');
    setSaving(true);
  }

  async function save(replace: boolean) {
    if (!result?.ok) return;
    const match = /^\s*([\w.-]+)\/([\w.-]+)\s*$/.exec(repoText);
    if (!match?.[1] || !match[2]) {
      setProblem('Write the repo as owner/repo.');
      return;
    }
    const [owner, repo] = [match[1], match[2]];
    const ref: RepoRef = known.find((r) => r.owner === owner && r.repo === repo) ?? { owner, repo };
    setBusy(true);
    setProblem('');
    try {
      if (!(await canWrite(ref))) {
        setOutcome(null);
        setProblem(`This sign-in can't write to ${owner}/${repo}.`);
        return;
      }
      setSavedTo(ref);
      setOutcome(await saveToRepo(result.decks, { ref, folder, format }, replace));
    } catch (error) {
      setOutcome(null);
      setProblem(error instanceof SaveError ? error.message : `Saving failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setBusy(false);
    }
  }

  const unit = fileName.toLowerCase().endsWith('.xlsx') ? 'Row' : 'Line';
  const where = savedTo ? repoName(savedTo) : 'the repo';
  return (
    <div className="import">
      <label>
        Choose a file
        <input type="file" accept={IMPORT_EXTENSIONS.join(',')} onChange={(e) => void choose(e)} disabled={busy} />
      </label>
      <p className="hint">{IMPORT_EXTENSIONS.join(', ')}: a deck file, a spreadsheet, or Anki's plain-text export.</p>
      {busy && <p role="status">Working…</p>}
      {result && !result.ok && (
        <>
          <p role="alert">{fileName} can't be imported:</p>
          <IssueList issues={result.errors} unit={unit} label="Import errors" />
        </>
      )}
      {result?.ok && (
        <>
          {result.decks.map(({ deck, warnings }, index) => (
            <article key={index} className="import-preview" aria-label={`Preview of ${deck.settings.deck}`}>
              <h3>{deck.settings.deck}</h3>
              <p>
                {deck.cards.length} cards · sides: {deck.settings.sides.join(', ')} · key: {deck.settings.key}
              </p>
              <IssueList issues={warnings} unit={unit} label="Import warnings" />
              <table>
                <thead>
                  <tr>
                    {deck.settings.sides.map((side) => (
                      <th key={side}>{side}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {deck.cards.slice(0, PREVIEW_CARDS).map((card, i) => (
                    <tr key={i}>
                      {deck.settings.sides.map((side) => (
                        <td key={side}>{short(side === deck.settings.tags ? card.tags.join(' ') : (card.values[side] ?? ''))}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </article>
          ))}
          <div className="import-actions">
            <button type="button" onClick={() => void study()} disabled={busy}>
              Study on this device
            </button>
            <button type="button" onClick={() => void openSave()} disabled={busy}>
              Save to a repo
            </button>
          </div>
          {studied && (
            <p role="status">
              On this device now: {studied.map((d) => d.deck.settings.deck).join(', ')}.{' '}
              <a href={href(`/study?deck=${encodeURIComponent(studied[0]?.id ?? '')}`)}>Study it</a>
            </p>
          )}
          {saving && (
            <form
              className="import-save"
              onSubmit={(event) => {
                event.preventDefault();
                void save(false);
              }}
            >
              <label>
                Repo
                <input value={repoText} onChange={(e) => setRepoText(e.target.value)} list="import-repos" placeholder="owner/repo" />
              </label>
              <datalist id="import-repos">
                {known.map((r) => (
                  <option key={repoName(r)} value={`${r.owner}/${r.repo}`} />
                ))}
              </datalist>
              <label>
                Folder
                <input value={folder} onChange={(e) => setFolder(e.target.value)} placeholder="(the repo's top level)" />
              </label>
              <label>
                Save as
                <select value={format} onChange={(e) => setFormat(e.target.value as SaveFormat)}>
                  {SAVE_FORMATS.map((f) => (
                    <option key={f.format} value={f.format}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </label>
              <button type="submit" disabled={busy}>
                Commit
              </button>
            </form>
          )}
          {outcome?.kind === 'exists' && (
            <p role="alert">
              Already in {where}: {outcome.paths.join(', ')}.{' '}
              <button type="button" onClick={() => void save(true)} disabled={busy}>
                Replace
              </button>
            </p>
          )}
          {outcome?.kind === 'conflict' && <p role="alert">The repo changed while saving, so nothing was overwritten. Commit again to retry.</p>}
          {outcome?.kind === 'saved' && (
            <p role="status">
              Saved to {where}: {outcome.paths.join(', ')} (commit {outcome.commitSha.slice(0, 7)}). Add the repo in the{' '}
              <a href={href('/library')}>Library</a>, or refresh it there, to study the deck from it.
            </p>
          )}
        </>
      )}
      {problem && <p role="alert">{problem}</p>}
    </div>
  );
}
```

`src/ui/import-export/ImportExportPage.tsx` (Task 8 adds the export section):

```tsx
import { ImportPanel } from './ImportPanel';

export function ImportExportPage() {
  return (
    <div className="page import-export">
      <h1>Import / Export</h1>
      <section aria-labelledby="import-heading">
        <h2 id="import-heading">Import</h2>
        <ImportPanel />
      </section>
    </div>
  );
}
```

In `src/ui/pages.tsx`, import the page with the other page imports, and add its entry to `PAGES` after the Library's:

```tsx
import { ImportExportPage } from './import-export/ImportExportPage';
```

```tsx
  { path: '/import-export', label: 'Import / Export', nav: true, Component: ImportExportPage },
```

- [ ] **Step 4: Update the docs.** In `docs/architecture.md`, after the `src/convert` block, add:

  ````markdown
  ### `src/ui/import-export` (Phase 3)

  ```ts
  // importActions.ts: what Import does with the decks a file held
  export type SaveFormat = 'table' | 'blocks' | 'csv' | 'tsv';
  export interface SaveTarget { ref: RepoRef; folder: string; format: SaveFormat }
  export type SaveOutcome = { kind: 'saved'; commitSha: string; paths: string[] } | { kind: 'exists'; paths: string[] } | { kind: 'conflict' };
  export function localDeck(imported: ImportedDeck, baseUrl: string, now: Date): LoadedDeck; // id `local:<path>`, url `<base>local/<path>`
  export function studyHere(decks: ImportedDeck[], baseUrl: string, now: Date): Promise<LoadedDeck[]>; // putDeck, and putMedia per media file
  export function importChanges(decks: ImportedDeck[], target: SaveTarget, existing: Map<string, string>): FileChange[]; // media beside its deck
  export function saveToRepo(decks: ImportedDeck[], target: SaveTarget, replace: boolean): Promise<SaveOutcome>; // one commit; never overwrites unasked
  // The page: #/import-export, "Import / Export" (ImportExportPage.tsx, ImportPanel.tsx)
  ```
  ````

  Then grep `docs/` and `src/ui/guide/` for "import" together with "not yet" or "planned". If the Guide's photo-to-table prompt says how to import a table, point it at the Import / Export page.

- [ ] **Step 5: Run the checks; they pass.** `make check`.

- [ ] **Step 6: Commit.** Write the message to `$(git rev-parse --git-dir)/COMMIT_MSG`:

```text
feat(ui): 🤖 Import previews a file, then studies it here or commits it

The Import / Export page (#/import-export) reads any file readImport knows
and previews each deck: its card count, sides, key, warnings and first five
cards as plain text (S32). "Study on this device" keeps the decks, and any
media, in the store under local ids. "Save to a repo" asks for owner/repo,
a folder and a format, checks canWrite, and commits every file in one
commitFiles call: a path already in the repo stops it until Replace, which
commits only if that file is unchanged since it was listed.

Failing first: Failed to resolve import "./importActions" from "src/ui/import-export/importActions.test.ts".

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 7
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/ui/import-export/importActions.ts src/ui/import-export/importActions.test.ts \
  src/ui/import-export/IssueList.tsx src/ui/import-export/ImportPanel.tsx src/ui/import-export/ImportExportPage.tsx \
  src/ui/pages.tsx e2e/import.spec.ts docs/architecture.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [ ] **Step 7: Review, look forward, close.**
  1. **Review (Tier 2):** say at dispatch, in one line: "Tier 2: two-axis code-review from <base7>." Then run Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, with Standards and Spec in two subagents, each given this task, scenario rows S32 and the spec. Fix every Critical and Important finding, each in its own commit (`fix(ui): 🤖 …`, with this task's `Plan:` trailer). Allow at most one re-review, with superpowers' `re-review-prompt.md`, and only if a fix changed behaviour beyond its finding.
  2. **Forward:** read the Consumes lines of Task 8 (`IssueList`, the page), Task 9 (the page's labels), Phase 4's plan (it consumes `studyHere`, `saveToRepo`, `importChanges` and the accessible names above), and Phase 5's plan if its editor reuses `saveToRepo`. Rewrite now, in this plan or theirs, every listing that uses what this task changed, and name each one under `Forward:`.
  3. **Docs:** fix what this task made untrue. Grep `docs/` and `README.md` for each name it added or changed, and for "not yet", "planned" and "unverified" near them. In the spec, set S32 `built`, and add "Phase 3, Task 7" to the "Phase and task" cell of S32.
  4. **Close:**
     - Tick this task's boxes, and set **Now** to `Task 8: The Import / Export page: export, open.`
     - Under the task, put any "Built differently" note and "Ruling:" line. On the phase-end list, put any deferred finding.
     - Write this message to `$(git rev-parse --git-dir)/COMMIT_MSG`, with every field filled in:

```text
docs(plan): 🤖 close Task 7: The Import / Export page: import

Drift: <how the build departed from the plan, and why; or "none">
Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <later tasks or phases the forward review changed, and how; or "none">
Tier: 2
Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 7
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

     - Commit it. Stage `docs/superpowers/plans/2026-11-30-flashcards-phase-3.md` and `docs/superpowers/specs/2026-11-30-flashcards-design.md` by path, plus every file the forward review rewrote. Then run `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"` and `git log -1 --format='%(trailers)'`.
     - Only after that commit, add the ledger line to `.superpowers/sdd/2026-11-30-flashcards-phase-3/progress.md`: `Task 7: complete (commits <base7>..<close7>, review clean)`, or `, <K> parked` in place of `, review clean`.
  5. **CI:** the task is closed once a run on its closing commit, or on any later commit, is green. If an earlier run is red, `reopen` this task first: `docs(plan): 🤖 reopen Task 7: CI red`.

***

### Task 8: The Import / Export page: export

**Tier:** 2 · **Scenarios:** S29, S30, S31

Listing run: at Phase 3's start (consumes code from Phases 1–2). On 2026-11-30 against Phase 1's working build: `exportFormats.test.ts` 9 passed, and `e2e/export.spec.ts` 3 passed on the built site.

**Files:**
- Create: `src/ui/import-export/exportFormats.ts`, `src/ui/import-export/exportFormats.test.ts`, `src/ui/download.ts`, `src/ui/import-export/ExportPanel.tsx`, `e2e/export.spec.ts`
- Modify: `src/ui/import-export/ImportExportPage.tsx` (the export section), `docs/architecture.md`

**Interfaces:**
- Consumes: Phase 1's `LoadedDeck` and `useAppData().decks`; `convertDeck`, `writeCsv`, `writeXlsx`, `writeAnkiText`, `fileBase` and `readImport`; Task 7's `IssueList` and page.
- Produces, in `src/ui/import-export/exportFormats.ts` (Phase 4 appends its `.apkg` entry):
  - `interface ExportFile { name: string; blob: Blob; warnings?: Issue[] }`
  - `interface ExportOption { id: string; label: string; hint?: string; build(decks: LoadedDeck[]): Promise<ExportFile[]> }`
  - `class ExportError extends Error { issues: Issue[] }`
  - `exportNames(decks: LoadedDeck[], extension: string): string[]`
  - `const EXPORT_OPTIONS: ExportOption[]`, with ids `table`, `blocks`, `csv`, `tsv`, `xlsx` and `anki-text`
- Produces, in `src/ui/download.ts`: `downloadBlob(name: string, blob: Blob): void`.
- Produces, the page's accessible names: a checkbox per deck, named `<deck> (<owner/repo | this device>)`; the "Format" select, whose option values are the ids; `#export-hint`; the "Export" button; lists named "Export errors" and "Export notes".

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Write the failing tests.** `src/ui/import-export/exportFormats.test.ts`:

```ts
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { readImport } from '../../convert';
import { content, sampleDeck } from '../../convert/test-decks';
import type { LoadedDeck } from '../../store';
import { EXPORT_OPTIONS, exportNames } from './exportFormats';

const loaded = (name = 'HSK 1 · first words'): LoadedDeck => {
  const deck = sampleDeck();
  return { id: `local:${name}`, repo: null, path: 'x.txt', url: 'https://example.org/x.txt', sha: null, fetchedAt: '2026-12-01T00:00:00Z', deck: { ...deck, settings: { ...deck.settings, deck: name } } };
};

describe('EXPORT_OPTIONS', () => {
  it('offers table, blocks, CSV, TSV, .xlsx and Anki text, in that order', () => {
    expect(EXPORT_OPTIONS.map((o) => o.id)).toEqual(['table', 'blocks', 'csv', 'tsv', 'xlsx', 'anki-text']);
  });

  it.each(['table', 'blocks', 'csv', 'tsv', 'xlsx'])('exports %s as a file that imports as the same deck', async (id) => {
    const option = EXPORT_OPTIONS.find((o) => o.id === id);
    const [file] = (await option?.build([loaded()])) ?? [];
    expect(file?.name).toMatch(/^hsk-1-first-words\.(txt|md|csv|tsv|xlsx)$/);
    if (!file) return;
    const read = await readImport(new File([file.blob], file.name));
    expect(read.ok && read.decks.length).toBe(1);
    if (read.ok && read.decks[0]) expect(content(read.decks[0].deck)).toEqual(content(loaded().deck));
  });

  it('starts CSV and TSV files with the UTF-8 mark (S29)', async () => {
    for (const id of ['csv', 'tsv']) {
      const [file] = (await EXPORT_OPTIONS.find((o) => o.id === id)?.build([loaded()])) ?? [];
      const bytes = new Uint8Array((await file?.blob.arrayBuffer()) ?? new ArrayBuffer(0));
      expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    }
  });

  it('exports Anki text as name.anki.txt with Anki headers', async () => {
    const [file] = (await EXPORT_OPTIONS.find((o) => o.id === 'anki-text')?.build([loaded()])) ?? [];
    expect(file?.name).toBe('hsk-1-first-words.anki.txt');
    expect((await file?.blob.text())?.startsWith('#separator:tab\n#html:true\n')).toBe(true);
  });
});

describe('exportNames', () => {
  it('gives decks that share a name their own file names', () => {
    expect(exportNames([loaded('Verbs'), loaded('verbs'), loaded('Nouns')], 'csv')).toEqual(['verbs.csv', 'verbs-2.csv', 'nouns.csv']);
  });
});
```

`e2e/export.spec.ts`:

```ts
// Export (S29, S30, S31 in the browser): a deck on this device out to CSV, Anki text and .xlsx,
// and the .xlsx back in through Import.
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

const CSV = '#separator:Comma\n#deck:HSK sample\n#key:Hanzi\n#columns:English,Hanzi,Pinyin\nhello,你好,nǐ hǎo\nthanks,谢谢,xièxie\ntea,茶,chá\n';

async function importSample(page: Page) {
  await page.goto('#/import-export');
  await page.getByLabel('Choose a file').setInputFiles({ name: 'hsk-sample.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
  await page.getByRole('button', { name: 'Study on this device' }).click();
  await expect(page.getByText('On this device now: HSK sample.')).toBeVisible();
  await page.getByRole('checkbox', { name: /^HSK sample/ }).check();
}

async function exportAs(page: Page, format: string): Promise<{ name: string; bytes: Buffer }> {
  await page.getByLabel('Format').selectOption(format);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export' }).click()]);
  return { name: download.suggestedFilename(), bytes: await readFile(await download.path()) };
}

test('CSV and TSV downloads start with the UTF-8 mark (S29)', async ({ page }) => {
  await importSample(page);
  const csv = await exportAs(page, 'csv');
  expect(csv.name).toBe('hsk-sample.csv');
  expect([...csv.bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  expect(csv.bytes.toString('utf8')).toContain('#deck:HSK sample');
  const tsv = await exportAs(page, 'tsv');
  expect([...tsv.bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
});

test('blocks and Anki text download with their own layouts (S30, S31)', async ({ page }) => {
  await importSample(page);
  const blocks = await exportAs(page, 'blocks');
  expect(blocks.name).toBe('hsk-sample.md');
  expect(blocks.bytes.toString('utf8')).toMatch(/^---\n/);
  await expect(page.locator('#export-hint')).toHaveText('');
  const anki = await exportAs(page, 'anki-text');
  expect(anki.name).toBe('hsk-sample.anki.txt');
  expect(anki.bytes.toString('utf8')).toMatch(/^#separator:tab\n#html:true\n#deck:HSK sample\n/);
  await expect(page.locator('#export-hint')).toContainText('File › Import');
});

test('an .xlsx download imports back as the same cards (S29)', async ({ page }) => {
  await importSample(page);
  const xlsx = await exportAs(page, 'xlsx');
  expect(xlsx.name).toBe('hsk-sample.xlsx');
  await page.getByLabel('Choose a file').setInputFiles({
    name: xlsx.name,
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: xlsx.bytes,
  });
  const preview = page.getByRole('article', { name: 'Preview of HSK sample' });
  await expect(preview).toContainText('3 cards · sides: English, Hanzi, Pinyin · key: Hanzi');
  await expect(preview.getByRole('cell', { name: 'xièxie' })).toBeVisible();
});
```

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS=src/ui/import-export/exportFormats.test.ts`. Expected: FAIL with `Failed to resolve import "./exportFormats"`. Then `make e2e ARGS=e2e/export.spec.ts`. Expected: FAIL, timing out on `getByRole('checkbox', { name: /^HSK sample/ })`, since there's no export section yet.

- [ ] **Step 3: Write the code.** `src/ui/import-export/exportFormats.ts`:

```ts
// The formats Export offers, one entry each (spec, The editor, import and export › Export).
// Phase 4 appends the .apkg entry; ExportPanel needs no change for it.
import { convertDeck, fileBase, writeAnkiText, writeCsv, writeXlsx } from '../../convert';
import type { DeckFormat, Issue } from '../../format';
import type { LoadedDeck } from '../../store';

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

export class ExportError extends Error {
  constructor(readonly issues: Issue[]) {
    super(issues.map((i) => i.message).join(' '));
    this.name = 'ExportError';
  }
}

/** A file name per deck, from its name; "-2", "-3" added where decks share one. */
export function exportNames(decks: LoadedDeck[], extension: string): string[] {
  const seen = new Map<string, number>();
  return decks.map((d) => {
    const base = fileBase(d.deck.settings.deck);
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? `${base}.${extension}` : `${base}-${n}.${extension}`;
  });
}

const textBlob = (text: string, type: string) => new Blob([text], { type: `${type};charset=utf-8` });

function perDeck(extension: string, make: (d: LoadedDeck, name: string) => Blob | Promise<Blob>) {
  return async (decks: LoadedDeck[]): Promise<ExportFile[]> => {
    const names = exportNames(decks, extension);
    return Promise.all(decks.map(async (d, i) => ({ name: names[i] ?? '', blob: await make(d, names[i] ?? '') })));
  };
}

function inFormat(d: LoadedDeck, to: DeckFormat, name: string): string {
  const converted = convertDeck(d.deck, to, name);
  if (!converted.ok) throw new ExportError(converted.errors.map((e) => ({ ...e, message: `${d.deck.settings.deck}: ${e.message}` })));
  return converted.text;
}

export const EXPORT_OPTIONS: ExportOption[] = [
  { id: 'table', label: 'Table (.txt)', build: perDeck('txt', (d, name) => textBlob(inFormat(d, 'table', name), 'text/plain')) },
  { id: 'blocks', label: 'Blocks (.md)', build: perDeck('md', (d, name) => textBlob(inFormat(d, 'blocks', name), 'text/markdown')) },
  {
    id: 'csv',
    label: 'CSV (.csv)',
    hint: 'For scripts and spreadsheets. To edit in Excel, choose .xlsx: Excel reads a CSV value that starts with = as a formula.',
    build: perDeck('csv', (d) => textBlob(writeCsv(d.deck, ','), 'text/csv')),
  },
  { id: 'tsv', label: 'TSV (.tsv)', build: perDeck('tsv', (d) => textBlob(writeCsv(d.deck, '\t'), 'text/tab-separated-values')) },
  {
    id: 'xlsx',
    label: 'Excel workbook (.xlsx)',
    hint: 'The cards on the first sheet, the settings on a sheet named "settings".',
    build: perDeck('xlsx', (d) => writeXlsx(d.deck)),
  },
  {
    id: 'anki-text',
    label: 'Anki text (.txt)',
    hint: "In Anki, choose File › Import: each side becomes a field of the note type you pick. Images and sounds aren't included.",
    build: perDeck('anki.txt', (d) => textBlob(writeAnkiText(d.deck), 'text/plain')),
  },
];
```

`src/ui/download.ts`:

```ts
/** Hands a file to the browser's downloads: a temporary blob: link, clicked, then let go. */
export function downloadBlob(name: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
```

`src/ui/import-export/ExportPanel.tsx`:

```tsx
// Export: any deck, or several, in any format; one file per deck (Phase 4's .apkg: one for all).
import { useState } from 'react';
import type { Issue } from '../../format';
import { useAppData } from '../AppData';
import { downloadBlob } from '../download';
import { EXPORT_OPTIONS, ExportError } from './exportFormats';
import { IssueList } from './IssueList';

export function ExportPanel() {
  const { decks } = useAppData();
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [formatId, setFormatId] = useState(EXPORT_OPTIONS[0]?.id ?? '');
  const [issues, setIssues] = useState<Issue[]>([]);
  const [notes, setNotes] = useState<Issue[]>([]);
  const [busy, setBusy] = useState(false);
  const option = EXPORT_OPTIONS.find((o) => o.id === formatId);

  function toggle(id: string) {
    const next = new Set(chosen);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setChosen(next);
  }

  async function run() {
    const picked = decks.filter((d) => chosen.has(d.id));
    if (!option || picked.length === 0) return;
    setBusy(true);
    setIssues([]);
    setNotes([]);
    try {
      const files = await option.build(picked);
      for (const file of files) downloadBlob(file.name, file.blob);
      setNotes(files.flatMap((f) => (f.warnings ?? []).map((w) => ({ line: 0, message: `${f.name}: ${w.message}` }))));
    } catch (error) {
      setIssues(error instanceof ExportError ? error.issues : [{ line: 0, message: error instanceof Error ? error.message : String(error) }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="export">
      <fieldset>
        <legend>Decks</legend>
        {decks.length === 0 && <p>No decks on this device yet.</p>}
        {decks.map((d) => (
          <label key={d.id}>
            <input type="checkbox" checked={chosen.has(d.id)} onChange={() => toggle(d.id)} />
            {d.deck.settings.deck} <span className="source">({d.repo ? `${d.repo.owner}/${d.repo.repo}` : 'this device'})</span>
          </label>
        ))}
      </fieldset>
      <label>
        Format
        <select value={formatId} onChange={(e) => setFormatId(e.target.value)} aria-describedby="export-hint">
          {EXPORT_OPTIONS.map((o) => (
            <option key={o.id} value={o.id}>{o.label}</option>
          ))}
        </select>
      </label>
      <p id="export-hint" className="hint">{option?.hint ?? ''}</p>
      <button type="button" onClick={() => void run()} disabled={busy || chosen.size === 0}>
        Export
      </button>
      <IssueList issues={issues} label="Export errors" />
      <IssueList issues={notes} label="Export notes" />
    </div>
  );
}
```

`src/ui/import-export/ImportExportPage.tsx`, now with both sections:

```tsx
import { ExportPanel } from './ExportPanel';
import { ImportPanel } from './ImportPanel';

export function ImportExportPage() {
  return (
    <div className="page import-export">
      <h1>Import / Export</h1>
      <section aria-labelledby="import-heading">
        <h2 id="import-heading">Import</h2>
        <ImportPanel />
      </section>
      <section aria-labelledby="export-heading">
        <h2 id="export-heading">Export</h2>
        <ExportPanel />
      </section>
    </div>
  );
}
```

- [ ] **Step 4: Update the docs.** In `docs/architecture.md`'s `src/ui/import-export` block, add:

  ```ts
  // exportFormats.ts: one entry per format; Phase 4 appends { id: 'apkg', … }
  export interface ExportFile { name: string; blob: Blob; warnings?: Issue[] }
  export interface ExportOption { id: string; label: string; hint?: string; build(decks: LoadedDeck[]): Promise<ExportFile[]> }
  export class ExportError extends Error { issues: Issue[] }
  export const EXPORT_OPTIONS: ExportOption[];                            // table, blocks, csv, tsv, xlsx, anki-text
  // src/ui/download.ts
  export function downloadBlob(name: string, blob: Blob): void;
  ```

- [ ] **Step 5: Run the checks; they pass.** `make check`.

- [ ] **Step 6: Commit.** Write the message to `$(git rev-parse --git-dir)/COMMIT_MSG`:

```text
feat(ui): 🤖 Export decks as table, blocks, CSV, TSV, .xlsx or Anki text

The export section ticks any decks on the device, picks a format from
EXPORT_OPTIONS and downloads one file per deck (S29, S30, S31). Table and
blocks go through convertDeck, so a deck that can't be written in a format
is refused with the card named; CSV and TSV start with the UTF-8 mark; Anki
text downloads as <name>.anki.txt. Each option can carry a hint, and a file
its warnings, which Phase 4's .apkg entry uses.

Failing first: Failed to resolve import "./exportFormats" from "src/ui/import-export/exportFormats.test.ts".

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 8
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/ui/import-export/exportFormats.ts src/ui/import-export/exportFormats.test.ts src/ui/download.ts \
  src/ui/import-export/ExportPanel.tsx src/ui/import-export/ImportExportPage.tsx e2e/export.spec.ts docs/architecture.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [ ] **Step 7: Review, look forward, close.**
  1. **Review (Tier 2):** say at dispatch, in one line: "Tier 2: two-axis code-review from <base7>." Then run Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, with Standards and Spec in two subagents, each given this task, scenario rows S29, S30, S31 and the spec. Fix every Critical and Important finding, each in its own commit (`fix(ui): 🤖 …`, with this task's `Plan:` trailer). Allow at most one re-review, with superpowers' `re-review-prompt.md`, and only if a fix changed behaviour beyond its finding.
  2. **Forward:** read the Consumes lines of Task 9 (its e2e test uses the export section), and Phase 4's plan (it appends to `EXPORT_OPTIONS` and relies on `hint`, `warnings` and `ExportError`). Rewrite now, in this plan or theirs, every listing that uses what this task changed, and name each one under `Forward:`.
  3. **Docs:** fix what this task made untrue. Grep `docs/` and `README.md` for each name it added or changed, and for "not yet", "planned" and "unverified" near them. In the spec, set S29, S30 and S31: proof columns gain `e2e/export.spec.ts` alongside their unit tests, and add "Phase 3, Task 8" to the "Phase and task" cell of S29, S30, S31.
  4. **Close:**
     - Tick this task's boxes, and set **Now** to `Task 9: Large spreadsheets under the Content Security Policy, open.`
     - Under the task, put any "Built differently" note and "Ruling:" line. On the phase-end list, put any deferred finding.
     - Write this message to `$(git rev-parse --git-dir)/COMMIT_MSG`, with every field filled in:

```text
docs(plan): 🤖 close Task 8: The Import / Export page: export

Drift: <how the build departed from the plan, and why; or "none">
Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <later tasks or phases the forward review changed, and how; or "none">
Tier: 2
Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 8
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

     - Commit it. Stage `docs/superpowers/plans/2026-11-30-flashcards-phase-3.md` and `docs/superpowers/specs/2026-11-30-flashcards-design.md` by path, plus every file the forward review rewrote. Then run `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"` and `git log -1 --format='%(trailers)'`.
     - Only after that commit, add the ledger line to `.superpowers/sdd/2026-11-30-flashcards-phase-3/progress.md`: `Task 8: complete (commits <base7>..<close7>, review clean)`, or `, <K> parked` in place of `, review clean`.
  5. **CI:** the task is closed once a run on its closing commit, or on any later commit, is green. If an earlier run is red, `reopen` this task first: `docs(plan): 🤖 reopen Task 8: CI red`.

***

### Task 9: Large spreadsheets under the Content Security Policy

**Tier:** 1 · **Scenarios:** S28, S29 (Review Focus 1)

Listing run: at Phase 3's start (consumes code from Phases 1–2). The thresholds were checked on 2026-11-30 in fflate 0.8.2's `esm/browser.js`:
- `unzip` inflates an entry in a Worker when it is 512 KB or more uncompressed and shrank by more than 20%;
- `zip` deflates a file in a Worker when it is 160 KB or more;
- each Worker starts from `new Worker(URL.createObjectURL(new Blob([…])))`.

Both libraries use fflate this way (`unzipFromArrayBuffer.js`, `zipToArrayBuffer.js`), and neither offers a synchronous option. A 6,000-card deck writes a 735 KB `sheet1.xml`.

On 2026-11-30 against Phase 1's working build:
- before the change, `e2e/large-spreadsheet.spec.ts` failed: no download within 120 s, and the Export button stayed busy;
- after it, the spec passed in 1.4 s with no violation;
- `src/csp-workers.test.ts` failed, then passed;
- Phase 1's own `src/csp.test.ts` and `e2e/csp.spec.ts` still pass.

**Ruling,** decided without Dan, to log on the phase's Q&A page in Step 5: Phase 1's policy says `worker-src 'self'`, and it becomes `worker-src 'self' blob:`. The spec names both libraries, and neither can be steered away from blob: workers. Without the change, Chrome hangs on a large export. A `blob:` URL can only be made by script already running in the page, so the change opens no path for a deck's text. A worker started from a `blob:` URL inherits the page's policy, so its requests stay GitHub-only, and `script-src` is unchanged. Cost if wrong: a script injection that got past the sanitiser could also start workers, though it could already run in the page itself. The alternative was patching fflate through a Vite alias, which would have to be maintained against every fflate update.

**Files:**
- Modify: `src/csp.ts`, `docs/superpowers/specs/2026-11-30-flashcards-design.md` (*Deck repos, tokens and security*, the policy sentence)
- Create: `src/csp-workers.test.ts`, `e2e/large-spreadsheet.spec.ts`; and `docs/superpowers/plans/2026-11-30-flashcards-phase-3-qa.md` if the phase has no Q&A page yet

**Interfaces:**
- Consumes: Phase 1's `src/csp.ts`. `export const CONTENT_SECURITY_POLICY` is an array of directives joined with `'; '`, and includes the entries `"worker-src 'self'"` and `"connect-src 'self' https://api.github.com"`; it is injected into `index.html` at build. Also Tasks 7–8's page.
- Produces: `CONTENT_SECURITY_POLICY` with `worker-src 'self' blob:`.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Write the failing tests.** `src/csp-workers.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { CONTENT_SECURITY_POLICY } from './csp';

const directive = (name: string) =>
  CONTENT_SECURITY_POLICY.split(';')
    .map((d) => d.trim().replace(/\s+/g, ' '))
    .find((d) => d.startsWith(`${name} `));

describe('the Content Security Policy for workers', () => {
  it("lets the site start workers from its own blob: URLs, as the spreadsheet libraries' zip code does", () => {
    expect(directive('worker-src')).toBe("worker-src 'self' blob:");
  });

  it('still runs scripts only from the site and sends requests only to GitHub', () => {
    expect(directive('script-src')?.split(' ')).not.toContain('blob:');
    expect(directive('connect-src')).toBe("connect-src 'self' https://api.github.com");
  });
});
```

`e2e/large-spreadsheet.spec.ts`:

```ts
// A deck large enough that both .xlsx libraries hand their zip work to fflate's Web Workers, which
// start from blob: URLs: 6,000 cards make a 735 KB sheet, over fflate's 160 KB (zip) and 512 KB
// (unzip) thresholds. Run against the built site, so the real Content Security Policy applies.
import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

const CARDS = 6000;

test('a 6,000-card deck goes out to .xlsx and back in under the CSP', async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => {
    const seen: string[] = [];
    (window as unknown as { cspViolations: string[] }).cspViolations = seen;
    document.addEventListener('securitypolicyviolation', (e) => seen.push(`${e.effectiveDirective} ${e.blockedURI}`));
  });
  const rows = ['English,Hanzi,Pinyin', ...Array.from({ length: CARDS }, (_, i) => `word ${i},字${i},zì ${i}`)];
  await page.goto('#/import-export');
  await page.getByLabel('Choose a file').setInputFiles({ name: 'big.csv', mimeType: 'text/csv', buffer: Buffer.from(rows.join('\n')) });
  await expect(page.getByRole('article', { name: 'Preview of big' })).toContainText(`${CARDS} cards`);
  await page.getByRole('button', { name: 'Study on this device' }).click();
  await expect(page.getByText('On this device now: big.')).toBeVisible();

  await page.getByRole('checkbox', { name: /^big/ }).check();
  await page.getByLabel('Format').selectOption('xlsx');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export' }).click()]);
  const bytes = await readFile(await download.path());
  expect(bytes.length).toBeGreaterThan(100_000);

  await page.getByLabel('Choose a file').setInputFiles({
    name: 'big.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: bytes,
  });
  await expect(page.getByRole('article', { name: 'Preview of big' })).toContainText(`${CARDS} cards`);
  expect(await page.evaluate(() => (window as unknown as { cspViolations: string[] }).cspViolations)).toEqual([]);
});
```

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS=src/csp-workers.test.ts`. Expected: FAIL with `expected "worker-src 'self'" to be "worker-src 'self' blob:"`. Then `make e2e ARGS=e2e/large-spreadsheet.spec.ts`. Expected: FAIL with `page.waitForEvent: Test timeout of 120000ms exceeded … waiting for event "download"`. The Export button stays disabled, because fflate waits on a worker the policy blocked.

- [ ] **Step 3: Write the code.** In `src/csp.ts`, change the array entry `"worker-src 'self'",` to `"worker-src 'self' blob:",`, and add these lines to the comment above the constant:

```ts
// worker-src allows blob: because read-excel-file and write-excel-file zip through fflate, which runs
// work on parts over 160 KB (zip) or 512 KB (unzip) in Workers started from blob: URLs the site's own
// bundle makes. Such a worker inherits this policy: scripts and requests stay as limited.
```

- [ ] **Step 4: Update the spec and log the ruling.**
  1. In the spec's *Deck repos, tokens and security*, change "the `<meta>` policy allows scripts only from the site and requests only to GitHub, while images and audio may load from any `https` address (Q&A 5)." to "the `<meta>` policy allows scripts only from the site and requests only to GitHub, while images and audio may load from any `https` address (Q&A 5); workers may also start from `blob:` URLs the site's own code makes, as the bundled zip code does for large spreadsheets (agent's ruling in Phase 3, decided without Dan)."
  2. On `docs/superpowers/plans/2026-11-30-flashcards-phase-3-qa.md`, add this row under `## Decided without Dan`, creating the page and the heading if they don't exist yet:

     ```markdown
     | # | Question | Ruling | Why | Cost if wrong |
     |---|---|---|---|---|
     | R1 | The `.xlsx` libraries start Web Workers from `blob:` URLs for large files, which Phase 1's `worker-src 'self'` blocks. Loosen the policy, or patch the libraries? | `worker-src 'self' blob:` (Task 9) | The spec names both libraries, and neither has a synchronous option; only script already in the page can make a `blob:` URL, and such a worker inherits the page's policy, so requests stay GitHub-only. | An injected script could also start workers; it could already run in the page. |
     ```

- [ ] **Step 5: Run the checks; they pass.** `make check`.

- [ ] **Step 6: Commit.** Write the message to `$(git rev-parse --git-dir)/COMMIT_MSG`:

```text
fix(csp): 🤖 let the spreadsheet libraries' zip workers start

A 6,000-card deck failed to export to .xlsx and to import from one: both
libraries hand fflate's zip work for parts over 160 KB (zip) or 512 KB
(unzip) to Workers started from blob: URLs, which worker-src 'self' blocked
(S28, S29). worker-src now allows blob:; script-src and connect-src are
unchanged, and such a worker inherits the page's policy. Ruling, decided
without Dan, logged on the phase's Q&A page; the spec's policy sentence says
so.

Failing first: expected "worker-src 'self'" to be "worker-src 'self' blob:".

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 9
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/csp.ts src/csp-workers.test.ts e2e/large-spreadsheet.spec.ts \
  docs/superpowers/specs/2026-11-30-flashcards-design.md docs/superpowers/plans/2026-11-30-flashcards-phase-3-qa.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [ ] **Step 7: Review, look forward, close.**
  1. **Review (Tier 1):** say at dispatch, in one line: "Tier 1: two-axis code-review from <base7> plus the security checklist." Then run Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, with Standards and Spec in two subagents, each given this task, scenario rows S28, S29 and the spec. Fix every Critical and Important finding, each in its own commit (`fix(csp): 🤖 …`, with this task's `Plan:` trailer). Allow at most one re-review, with superpowers' `re-review-prompt.md`. Then the security checklist, one line each under `Rounds:`, each fine, a finding, or not applicable and why:
     - **secrets:** no token, key or private address in the policy, the tests or the messages;
     - **permissions:** workers get only `'self'` and `blob:`, and `script-src` is unchanged;
     - **network exposure:** `connect-src` is unchanged, and a `blob:` worker inherits it;
     - **failing closed:** a blocked worker fails the e2e test, never passes silently;
     - **injection:** `blob:` URLs come only from the site's own bundle, and deck text never becomes script;
     - **logging:** violations reach the console only.

     A Critical finding goes to Dan.
  2. **Forward:** read the Consumes lines of Phase 4's plan (it adds `'wasm-unsafe-eval'` to `script-src` in its own Tier 1 task; its test must keep `worker-src 'self' blob:`), Phase 6's plan (the Android build serves the same policy). Rewrite now, in this plan or theirs, every listing that uses what this task changed, and name each one under `Forward:`.
  3. **Docs:** fix what this task made untrue. Grep `docs/` and `README.md` for each name it added or changed, and for "not yet", "planned" and "unverified" near them. The spec: none (S28 and S29 stay `built`).
  4. **Close:**
     - Tick this task's boxes, and set **Now** to `Task 10: [Dan] Check Anki-text export in Anki, open.`
     - Under the task, put any "Built differently" note and "Ruling:" line. On the phase-end list, put any deferred finding.
     - Write this message to `$(git rev-parse --git-dir)/COMMIT_MSG`, with every field filled in:

```text
docs(plan): 🤖 close Task 9: Large spreadsheets under the Content Security Policy

Drift: <how the build departed from the plan, and why; or "none">
Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <later tasks or phases the forward review changed, and how; or "none">
Tier: 1
Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 9
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

     - Commit it. Stage `docs/superpowers/plans/2026-11-30-flashcards-phase-3.md` and `docs/superpowers/specs/2026-11-30-flashcards-design.md` by path, plus every file the forward review rewrote. Then run `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"` and `git log -1 --format='%(trailers)'`.
     - Only after that commit, add the ledger line to `.superpowers/sdd/2026-11-30-flashcards-phase-3/progress.md`: `Task 9: complete (commits <base7>..<close7>, review clean)`, or `, <K> parked` in place of `, review clean`.
  5. **CI:** the task is closed once a run on its closing commit, or on any later commit, is green. If an earlier run is red, `reopen` this task first: `docs(plan): 🤖 reopen Task 9: CI red`.

***

### Task 10: [Dan] Check Anki-text export in Anki

**Tier:** 3 · **Scenarios:** S31

Runs on Dan's Mac, in Anki desktop 2.1.55 or later. There is no listing to run.

**Files:**
- Modify: `docs/superpowers/plans/2026-11-30-flashcards-phase-3-qa.md` (Dan's answer); `docs/superpowers/specs/2026-11-30-flashcards-design.md` (the open item, and S31's status)
- Only if Anki refuses the app's headers: `src/convert/anki-text.ts` (the constant), `docs/deck-format.md` (the writing paragraph)

**Interfaces:**
- Consumes: Task 5's `ANKI_TEXT_APP_HEADERS` and `make anki-sample`.
- Produces: `ANKI_TEXT_APP_HEADERS` set from what Anki does.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`. Set **Now** to `waiting on Dan: [Dan] import the Anki-text sample in Anki (Task 10, Step 2)` in the plan, and commit that line alone as `chore(plan): 🤖 wip Task 10: waiting on Dan's check in Anki`, with the `wip.txt` body and this task's `Plan:` trailer.

- [ ] **Step 1: Make the files.** Run `make anki-sample` and give Dan the two paths it prints.

- [ ] **Step 2: [Dan, in Anki desktop] Import the sample.** Ask with the *Asking Dan* format: one question, "Question 1 of 1".

  > Scenario: in Anki, **File › Import**, choose `flashcards-keep.txt` (the path above). The import screen should show the separator as Tab, "Allow HTML" ticked, the deck "flashcards Anki check" and the note type Basic (pick Basic if it isn't). Map the fields Front → Front, Back → Back and Tags → Tags, then import. What do you see?
  >
  > **A.** (Recommended) 3 notes added; in the Browser the deck holds 你好, 谢谢 and #hashtag on the fronts, with tags, and no note or field contains `#key`, `#tts` or `#directions`.
  > **B.** Anki refuses the file, or adds notes or field text made from the `#key`, `#tts` or `#directions` lines. If so, import `flashcards-strip.txt` the same way and say whether that one works.
  > **C.** Something else: describe it.
  >
  > Afterwards, delete the deck "flashcards Anki check" in Anki.

  Before asking, write the self-review line. The recommendation rests on Anki's source (unknown `#` keys are ignored, and `#` rows are comments), on Task 5's tests, and on the risk that the installed Anki is older than 2.1.55, which would show up as C.

- [ ] **Step 3: Record the answer** on the phase's Q&A page with Dan's words. Then commit: `docs(plan): 🤖 record the Anki check: <A, B or C, in a few words>`, with a body and this task's `Plan:` trailer.

- [ ] **Step 4: Only for B.** In `src/convert/anki-text.ts`, set `export const ANKI_TEXT_APP_HEADERS: AppHeaders = 'strip';`. In `docs/deck-format.md`'s Anki section, change "then the app's `#key:`, `#tts:` and `#directions:`, which Anki's import skips" to "and not the app's own settings, which Anki refuses". Run `make check` and commit:

```text
fix(convert): 🤖 leave the app's own headers out of Anki text

Dan's check in Anki (Task 10, Q&A) found that <what Anki did with #key,
#tts and #directions>, so Anki-text export now leaves them out
(ANKI_TEXT_APP_HEADERS = 'strip'), as the spec's open item says (S31).

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 10
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

  `git add src/convert/anki-text.ts docs/deck-format.md`, then `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, then `git log -1 --format='%(trailers)'`.

- [ ] **Step 5: The spec.** Rewrite the open item "**Anki and unknown header lines:** …" as what happened. For A: "Checked in Anki <version> on <date>: its text import ignores `#key`, `#tts` and `#directions`, so Anki-text export keeps them (S31)." Set S31's status to `verified`, and add "manual check in Anki, Phase 3 Task 10" to its proof.

- [ ] **Step 6: Review, look forward, close.**
  1. **Review (Tier 3):** a self-review under the two headings, Standards and Spec, against this task, scenario row S31 and the spec, plus the mechanical checks. A Minor finding is recorded and never looped; an Important one is fixed and counted.
  2. **Forward:** read the Consumes lines of Phase 4's plan, only if B (its Anki notes mention the text export's headers). Rewrite now, in this plan or theirs, every listing that uses what this task changed, and name each one under `Forward:`.
  3. **Docs:** fix what this task made untrue. Grep `docs/` and `README.md` for each name it added or changed, and for "not yet", "planned" and "unverified" near them. In the spec, set S31 `verified`, and add "Phase 3, Task 10" to the "Phase and task" cell of S31.
  4. **Close:**
     - Tick this task's boxes, and set **Now** to `Phase end, step 1: The final whole-branch review.`
     - Under the task, put any "Built differently" note and "Ruling:" line. On the phase-end list, put any deferred finding.
     - Write this message to `$(git rev-parse --git-dir)/COMMIT_MSG`, with every field filled in:

```text
docs(plan): 🤖 close Task 10: [Dan] Check Anki-text export in Anki

Drift: <how the build departed from the plan, and why; or "none">
Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <later tasks or phases the forward review changed, and how; or "none">
Tier: 3
Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 10
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

     - Commit it. Stage `docs/superpowers/plans/2026-11-30-flashcards-phase-3.md` and `docs/superpowers/specs/2026-11-30-flashcards-design.md` by path, plus every file the forward review rewrote. Then run `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"` and `git log -1 --format='%(trailers)'`.
     - Only after that commit, add the ledger line to `.superpowers/sdd/2026-11-30-flashcards-phase-3/progress.md`: `Task 10: complete (commits <base7>..<close7>, review clean)`, or `, <K> parked` in place of `, review clean`.
  5. **CI:** the task is closed once a run on its closing commit, or on any later commit, is green. If an earlier run is red, `reopen` this task first: `docs(plan): 🤖 reopen Task 10: CI red`.

***

### Task 11: Phase end

**Tier:** by step · **Scenarios:** S28–S32

Each step ends with its own commit, `docs(plan): 🤖 phase end step K: <what it did>`, with the trailer `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Phase end`. That commit ticks the step's box and sets **Now** to the next step (`references/phase-end.md`). Step 10, Dan's closing commit, belongs to Phase 6 only.

- [ ] **1. The final whole-branch review.** Run Matt Pocock's two-axis review (`mattpocock-skills:code-review`) from `git merge-base main HEAD`, then superpowers' one fix dispatch and one scoped re-review, with a ruling on whatever is left. Each fix is its own commit. Two things get a look across tasks: every request is still made in `src/github`, and no Phase 3 file names a token.
- [ ] **2. The rest of the ledger copied into the plan:** whatever `.superpowers/sdd/2026-11-30-flashcards-phase-3/progress.md` holds that no closing commit carries, under the task it belongs to.
- [ ] **3. The phase-end council:** four read-only reviewers (goal fit and scenarios, reliability, security, simplicity) on the whole branch. Their report goes in `docs/superpowers/plans/2026-11-30-flashcards-phase-3-end-council.md`, committed first. Check each claim, then give each finding a severity and a decision. The security reviewer re-checks Task 9's ruling and every task's tier.
- [ ] **4. The phase-end list worked through:** each row is fixed at the tier of what it touches, or moved to the spec's Later with a reason. Write the missing docs:
  - the README's *Planned* list loses CSV, TSV, `.xlsx` and Anki plain text, which are now built;
  - the About page mentions Import / Export, if it lists the pages;
  - in `docs/architecture.md`, the `src/convert` and `src/ui` nodes are drawn solid for what Phase 3 built, and `src/convert`'s label reads "CSV, TSV, xlsx, Anki text (Phase 3); .apkg (Phase 4)".
- [ ] **5. The forward look** over Phases 4–6: rewrite their plans to fit what was built. Phase 4 consumes `ImportedDeck`, `ImportResult`, `readImport`, `IMPORT_EXTENSIONS`, `htmlToMarkdown`, `markdownToHtml`, `EXPORT_OPTIONS`, `ExportFile`, `ExportOption`, `ExportError`, `studyHere`, `saveToRepo`, `fileBase`, `suggestedPath`, the barrel and the page's accessible names. Phase 5's editor may reuse `saveToRepo` and `convertDeck`.
- [ ] **6. The retro,** `docs/superpowers/plans/2026-11-30-flashcards-phase-3-retro.md`: departures, items carried forward, metrics per tier, and starting over. Then apply the retuning rules to Phase 4's tiers.
- [ ] **7. A dated `CHANGELOG.md` entry** ("Phase 3: spreadsheets and Anki text"), and the spec's status line for Phase 3 set to `PR open (#N)`.
- [ ] **8. The PR,** by `references/phase-end.md` › *The PR*. The title is `chore(repo): 🤖 merge Phase 3: Spreadsheets and Anki text`. The body lists every file the leak check couldn't scan; there should be none, since every listing is text. Fully vibed: merge once CI is green and steps 1–7 are done.
- [ ] **9. After the merge:** the Pages URL serves the new site, and `#/import-export` opens on it. The status line's `merged` entry comes with Phase 4's start.

***

## Phase-end list

| Source task | Severity | File | Status |
|---|---|---|---|
