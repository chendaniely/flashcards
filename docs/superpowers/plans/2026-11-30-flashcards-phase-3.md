# flashcards Phase 3: Spreadsheets and Anki text Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Decks move in and out of the app as `.xlsx`, CSV, TSV and Anki plain text, and convert between the table and block formats. An Import / Export page previews any file, then studies it on this device only or commits it to a deck repo.

**Architecture:** All the new logic lives in `src/convert/`, which is pure and makes no requests, and the screens live in `src/ui/import-export/`, loaded only when that page opens. There is one table reader, Phase 1's (council Y1): an `.xlsx` sheet and Anki's text export become decks through `src/format`'s `readRows`, `deckFromRows` and `checkRead`, and a CSV or TSV is simply `parseDeck`. Every writer path checks the text reads back as the same deck (`readsBack`, council R6). Saving to a repo commits through Phase 2's `commitFiles`, in chunks, and never replaces a file the person didn't see. `scripts/anki_check.py` imports the Anki-text export with Anki's own code (`make anki-check`). Before any of it, Task 0 puts a supply-chain check in `make add` (`build/supply-check.ts`), so the libraries this phase adds bring in nothing under 14 days old.

**Tech Stack:** TypeScript 6, React 19, Vite 8, Vitest 5.1, Playwright 1.65, all set up by Phase 1. New in this phase: `read-excel-file` 9.3.17, `write-excel-file` 4.1.1, `turndown` 7.2.5 (with `@types/turndown` 5.0.6 as a dev dependency), and, for `make anki-check` only, the `anki` 26.9.4 Python package run by `uv`. `marked` 18.2.1 comes from Phase 1. papaparse is dropped (council Y1).

**Spec:** `docs/superpowers/specs/2026-11-30-flashcards-design.md`

**Now:** Task 0: The supply-chain check in make add, open.

***

> **Forward (Phase 2 start):** Dan moved all token work to a new last phase, Phase 7 (phase 2 Q&A
> item 3: build the app now, the token work at the very end). Until Phase 7 the app has no sign-in:
> `signIn`, `signedIn`, `canWrite`, `commitFiles`, `ConflictError` and the test helpers `fakeToken`
> and `signInAs` all come with Phase 7 (its Tasks 2 to 5). So Import's "save to a repo, which
> commits it" (Task 7, and the e2e specs that sign in) moves to Phase 7's Task 11, and this phase's
> Import studies a file on this device; S32 now reads Phase 3 for the preview and studying here,
> Phase 7 for the save. Phase 2's Task 0 is now three tasks: 0a (`src/github/ref.ts`: `entryKey`,
> `localDeckId`, `localMediaKey`, `mediaKey` and the rest), 0b (`LoadedDeck.flagged` required,
> `src/format/values.ts`, the barrels) and 0c (deck HTML's classes); a "Phase 2's Task 0" below
> means those, and the names are unchanged. Phase 2's Task 8a no longer keeps per-deck summaries
> (Phase 2 start council, simplicity 3; spec S67): `useAppData().decks` stays Phase 1's
> `LoadedDeck[]`, with every card, and there is no `DeckSummary`, `listDeckSummaries` or
> `useAppData().loadDecks`. Only these notes change now: Phase 3's start council rewrites the
> listings they touch.

> **Forward (Phase 2 end):** rewritten at Phase 2's end, step 5, to fit what Phases 1–2 built
> (`phase-2` at 45968cb). Each task's own note says what changed there.
> - **New Task 0, Tier 1:** `make add` lists every package a new one brings in, and refuses one
>   published less than 14 days ago (the Phase 2 end council's security F5: "Important before
>   Phase 3"). Task 1's Step 1 is this plan's first `make add`, so **Now** is Task 0.
> - **The Tier 1 line** under *Global Constraints* is AGENTS.md's as it now reads: it also names the
>   sanitiser's URL rule, `resolveUrl` in `src/format/values.ts` (Phase 2 Q&A R22).
> - **Tasks 1 and 4:** their `make add` runs Task 0's check; their notes give what it listed in a
>   scratch run on 2026-12-04, and what a refusal means.
> - **Task 7:** "Study on this device" refuses, keeping nothing, a deck whose path `isLocalName`
>   won't take (Phase 2 Q&A R27; wave 4a's forward note). The Guide's new sentence no longer says
>   Import commits to a repo: until Phase 7 the app writes nothing to GitHub (Dan's Phase 2 Q&A
>   item 6, which the Guide now says).
> - **Task 8:** `ExportPanel` takes the ticked decks straight from `useAppData().decks`, the rewrite
>   the note above asked of the start council, done now. `textBlob` moves into `src/ui/download.ts`
>   beside `downloadBlob`, so the export downloads through Phase 2's one helper and adds no copy of
>   its own (the end council's simplicity 5).
> - **Task 11:** the forward look reaches Phase 7, which now holds Import's save.
> - **Checked, nothing to change:** no listing here names `unchecked.ts`, `isImportNote`,
>   `refreshLogs`, `putLog`, `confirmLog`, a cached log's `stale` or Review's choices (its left-out
>   list); deck HTML's new drops (R26) and GitHub reads' `no-cache` (R29) touch no listing here.
>   A deck Import keeps on this device joins Review on its own, as every deck now does (Dan's
>   item 4); no listing here needs to change for it.
> - **Still the start council's:** cutting Task 7's save half, its e2e sign-ins and their Global
>   Constraints line, which are Phase 7's (the note above).

## Global Constraints

Every task's requirements include these. Quotes are verbatim from the spec or `AGENTS.md`.

- "**All computing happens in the browser.** Whatever plain JavaScript can't do uses a WebAssembly build, never a server (Dan, design section 6)." Every library here is plain JavaScript and is bundled. The `anki` Python package runs only in `make anki-check`, a developer check that never ships.
- "**`src/github/` is the only code that makes network requests.** With a token present it sends to `api.github.com` and nowhere else." Phase 3 calls `src/github`'s functions and never calls `fetch` itself.
- "**The GitHub token lives in memory only:** never in `localStorage`, `sessionStorage`, IndexedDB, a URL, a log, an error message or a test fixture." The e2e specs sign in with Phase 2's `fakeToken()` and `signInAs`.
- "**Deck text is never inserted as raw HTML:** Markdown is rendered, then cleaned." Import's preview shows values as plain text, which React escapes. Anki-text export escapes any raw HTML in a side, and keeps only `https:` and relative link targets (council S15).
- "**Tier 1** covers any change to `src/github/`, the sanitising in `src/render/` and the URL rule it applies (`src/format/values.ts`'s `resolveUrl`), and the Content Security Policy." That makes Task 9 Tier 1. Task 0 is Tier 1 too: it is the guard on every package the app ships (the Phase 2 end council's security F5).
- Spreadsheets: "CSV and TSV are the table format with a comma or a tab as the separator; the app writes a UTF-8 byte-order mark so Excel shows Hanzi correctly. An `.xlsx` holds the cards on its first sheet, side names as the header row, and the settings on a second sheet named `settings`."
- Import: "**Import** opens a file from the device (a spreadsheet, an `.apkg`, a deck file): study it on this device only, or save it to a deck repo, which commits it." Also: "**Import:** native files (table, CSV, TSV, `.xlsx`, a plain spreadsheet, `.md`), Anki plain-text exports, … A preview comes first." (`.apkg` is Phase 4's.)
- Export: "any deck, or several, to table `.txt`, CSV, TSV, `.xlsx`, `.md`, Anki text, or `.apkg`" (`.apkg` is Phase 4's).
- The council's rulings this phase applies:
  - **one table reader** in `src/format`, papaparse dropped (Y1);
  - **backslash escaping** in blocks, and every writer path checks that its text reads back as the same deck (R6, Y2);
  - **one media allowlist** everywhere, checked by content and always typed (S5);
  - **keys may name several sides**, so `DeckSettings.key` is `string[]` (G1);
  - a key is chosen for Anki decks with homographs rather than refusing them (G2).
- Open item: "**Anki and unknown header lines:** the Anki manual doesn't say what its text import does with `#key`, `#tts` or `#directions`. Phase 3 tests it in Anki; if Anki refuses them, Anki-text export leaves them out (S31)." It was tested with Anki's own code while planning. Anki 26.9.4's text import (`Collection.get_csv_metadata`, `Collection.import_csv`) skipped the app's headers and imported every note. The outcome is one constant, `ANKI_TEXT_APP_HEADERS` (Task 5), and `make anki-check` repeats the test whenever it runs.
- "every library is bundled at a pinned version, with no runtime CDN". Pins are exact, and each was published on or before 2026-11-16:
  - `read-excel-file` 9.3.17 (2026-11-13) and `write-excel-file` 4.1.1 (2026-06-08), which between them resolve a single `fflate` 0.8.3;
  - `turndown` 7.2.5 (2026-11-04);
  - `@types/turndown` 5.0.6 (2025-10-26), a dev dependency (council R20);
  - `anki` 26.9.4 on PyPI (2026-11-04).

  Each npm package goes in through `make add`, which from Task 0 on lists every package the lockfile gains and refuses the change if one was published less than 14 days ago, comes from a host other than `registry.npmjs.org`, or has no integrity hash. The dependencies a pin brings in by caret range are held to the same 14 days, not to the date above.
- Addresses are `#/…`. The page is `#/import-export`.
- Commit messages to deck repos follow the spec's style (`flashcards: 23 reviews of hsk1/chapter-3`). An import commits as `flashcards: import chinese/hsk-1.txt (120 cards)`.
- Every command goes through `make`: `make test ARGS=<file>`, `make e2e ARGS=<spec>`, `make check`, `make anki-check`.
- Tests under `src/convert/`, and the import and export action tests, start with `// @vitest-environment node`. Under Phase 1's default jsdom, typed arrays from two realms meet inside fflate (both `.xlsx` libraries zip with it), its `instanceof Uint8Array` checks fail, and workbooks come out empty. This was checked in a scratch run of Vitest 5.1.0 with jsdom 31.0.1. The code under test is pure, and a browser has only one realm. For the same reason, `src/convert` and `src/ui/import-export` take the value helpers (`classifyValue`, `mediaRefs`) from the `src/format` barrel, where Phase 2's Task 0 moved them from `src/render/classify`, and `localDeckUrl` from `src/render/deckMedia`, never from the `src/render` barrel, which loads DOMPurify and needs a `window`.
- **How the listings were run:** on 2026-11-30, after the council, every listing ran against the Phase 1 plan writer's post-council working build of Phase 1 (`src/format`, `src/store`, `src/render`, `src/ui`, `src/csp.ts`, Vite, Playwright). Phase 2's `src/github` exports and e2e helpers were stubbed as plan-phase-2 gave them.
  - All 78 Phase 3 unit tests passed, also under `TZ=UTC`, and `tsc` and ESLint were clean on Phase 3's files.
  - On the built site, 7 browser tests passed. Task 9's large-spreadsheet test failed before its change and passed after it.
  - The two save-to-repo browser tests wait for Phase 2's fake.

  Each task's "Listing run:" line gives its own result. All of them rerun at Phase 3's start, against the code as merged.

## Review Focus

1. **A large deck to or from `.xlsx` in the browser.** Above 160 KB (zip) and 512 KB (unzip) a part, both libraries hand fflate's work to Web Workers started from `blob:` URLs, and Phase 1's `worker-src` doesn't allow them. In Chrome the export never finishes: fflate waits for a worker that was never allowed to start, and the Export button stays busy. This was seen on 2026-11-30 against Phase 1's build, and a 6,000-card deck (a 735 KB sheet) crosses both limits. Expected: export and import both finish, with no CSP violation. Test: Task 9, `e2e/large-spreadsheet.spec.ts`.
2. **A CSV that Excel saved:** semicolons (many European locales), CRLF, a byte-order mark, blank rows, and the app's own header lines padded with commas (`#deck:HSK 1,,,`). Phase 1's table reader owns these tolerances (council Y1). Expected: the same deck, through Import. Tests: Task 3, "reads what Excel saves: …" and "reads a deck CSV whose header lines Excel padded with commas".
3. **A spreadsheet that isn't UTF-8,** such as Excel's legacy "CSV (Comma delimited)". Expected: a message that says to save as "CSV UTF-8", not garbled text. Test: Task 3, "refuses text that is not UTF-8, saying how to save it".
4. **Replacing what's already there** (council R21): a deck already on this device at the same path, or a file already in the repo. Expected: nothing is replaced until the person presses Replace. A repo file is replaced only if it is still the version that was shown, and a device deck's own progress is named before it's handed on. Tests:
   - Task 7's `studyHere` test "asks before replacing a deck already on this device at the same path (R21)";
   - Task 7's `saveToRepo` tests "stops before committing when the file is already in the repo, showing its sha" and "replaces only the version that was shown, even if the repo moved on since (R21)";
   - the e2e test "a file already in the repo is replaced only after asking".
5. **A side value that starts with `#`, `=`, `+`, `-` or `@`:** a hashtag, a C `#include`, a formula card, a Python decorator. Expected:
   - `.xlsx` keeps it as text;
   - CSV and TSV keep it unchanged, but warn that Excel would read it as a formula (council S14);
   - Anki text quotes a leading `#`, so Anki's import doesn't skip the note as a comment.

   Tests: Task 1's round trips of the sample deck (`#hashtag`, `=SUM(A1:A3) @dataclass`), Task 8's "warns about CSV and TSV values Excel would read as formulas, and changes none (S14)", and Task 5's "writes Anki headers, named columns, HTML fields, speech tags, and quotes a field that opens with #".

***

### Task 0: The supply-chain check in make add

**Tier:** 1 (the supply chain) · **Scenarios:** none: a guard on what `make add` brings in, which no learner sees (the Phase 2 end council's security F5)

> **Forward (Phase 2 end):** new at Phase 2's end, step 5. The end council's Decisions table: "Security F5: `make add` doesn't bound transitive packages | confirmed | Important before Phase 3 | Fwd: a check before Phase 3's first `make add`". `read-excel-file` 9.3.17 alone brings in four packages by caret range (`saxen ^11.1.0`, `fflate ^0.8.3`, `worker-f ^0.1.12`, `unzipper-esm ^0.13.3`), each resolved to its newest version at add time, past the plan's pin date and Dependabot's seven-day cooldown. Phase 4 (`sql.js`, `fflate`, `fzstd`) and Phase 6 (Capacitor) add more the same way.

Listing run: 2026-12-04, in a scratch clone of `phase-2` at 45968cb, with Node 25.8.2, npm 11.11.1 and macOS's GNU make 3.81:
- `build/supply-check.test.ts` failed first with `Error: Cannot find module './supply-check' imported from …/build/supply-check.test.ts`, then 6 passed, also under `TZ=UTC` and `TZ=America/New_York`; `make lint` was clean;
- the new `make add` ran this plan's three adds and Phase 4's two, each passing, then ran `npm ci`. Task 1's add listed 7 packages: `fflate` 0.8.3 (published 2026-05-16), `node-int64` 0.4.0 (2015-04-04), `read-excel-file` 9.3.17 (2026-11-13), `saxen` 11.2.0 (2026-09-21), `unzipper-esm` 0.13.3 (2026-07-27), `worker-f` 0.1.25 (2026-11-17, 17 days old) and `write-excel-file` 4.1.1 (2026-06-08). Task 4's listed `turndown` 7.2.5 with `@mixmark-io/domino` 2.2.0, then `@types/turndown` 5.0.6;
- `make add PKGS="saxen@12.0.1"`, a version published on 2026-11-27, stopped at npm with `ETARGET … No matching version found for saxen@12.0.1 with a date before …`, and `package.json` and `package-lock.json` were left as they were.

Two parts, each doing what the other can't:
- **npm's `--before`** makes every range resolve to a version published at least 14 days ago, so a refusal is rare. An exact pin newer than that stops npm itself.
- **The check** lists what came in and proves the rule held. It also catches what `--before` doesn't: a package from another host, one with no integrity hash, and one the registry gives no date for.

npm makes every registry request (`npm install` and `npm view`); `build/supply-check.ts` makes none, so the network rule (only `src/github/` makes requests, and ESLint holds `src/` to it) is untouched. The file runs under Node's type stripping (`node build/supply-check.ts`), so its types must stay erasable: no `enum`, no parameter properties.

**Files:**
- Create: `build/supply-check.ts`, `build/supply-check.test.ts`
- Modify: `Makefile` (the `add` target and its comment), `README.md` (the `make add` row), `AGENTS.md` (*Stops*: the guard list), the spec (*Deck repos, tokens and security (D3)*, the *Hostile decks* bullet: one sentence)

**Interfaces:**
- Consumes:
  - Phase 1's `Makefile`: `add`, which runs `npm install --save-exact --ignore-scripts $(if $(DEV),--save-dev,) $(PKGS)`; `node_modules: package-lock.json`, which runs `npm ci` and touches `node_modules`; and `export npm_config_ignore_scripts := true`;
  - Vitest's `include`, which takes `build/**/*.test.ts` (`vite.config.ts`), and `tsconfig.json`'s `include`, which takes `build`;
  - `package-lock.json`, lockfile version 3: `packages`, keyed `""` for the project and `node_modules/…` for each package, each with `version`, `resolved`, `integrity` and, for an alias, `name`;
  - `npm view <name>@<version> time --json`: the package's publish times, keyed by version.
- Produces, in `build/supply-check.ts`:
  - `const MIN_AGE_DAYS = 14` and `const REGISTRY = 'https://registry.npmjs.org/'`
  - `interface Lockfile { packages?: Record<string, LockEntry> }` and `interface NewPackage { name: string; version: string; resolved: string; integrity: string }`
  - `type PublishedAt = (name: string, version: string) => string | undefined`
  - `newPackages(before: Lockfile, after: Lockfile): NewPackage[]`: every name@version `after` holds that `before` doesn't, sorted
  - `judge(added: NewPackage[], publishedAt: PublishedAt, now: Date): { refused: boolean; lines: string[] }`
  - `cutoff(now: Date): string`: 14 days before `now`, as ISO 8601
  - `main(args: string[], publishedAt?: PublishedAt, now?: Date): number`, run as `node build/supply-check.ts <lockfile before> <lockfile after>` (exit 1 refuses, 2 is a wrong call) or `node build/supply-check.ts --cutoff`
- Produces, `make add PKGS="…" [DEV=1]`: npm changes `package.json` and `package-lock.json` only (`--package-lock-only`, `--before` the cutoff); the check runs on the two lockfiles; a refusal puts both files back, installs nothing and exits 1; a pass installs through the `node_modules` target (`npm ci`).

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Write the failing test,** `build/supply-check.test.ts`:

```ts
// @vitest-environment node
// The supply-chain check `make add` runs (the Phase 2 end council's security F5), on a fixture
// lockfile diff: package-lock.json before and after read-excel-file comes in, and publish dates from a
// stand-in for the registry. The versions and dates are the fixture's own, not the registry's.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { cutoff, judge, main, newPackages, type Lockfile, type PublishedAt } from './supply-check';

const NOW = new Date('2026-12-04T12:00:00Z');

/** A lockfile entry as npm writes one for a package from the registry. */
const entry = (name: string, version: string, extra: Record<string, unknown> = {}) => ({
  version,
  resolved: `https://registry.npmjs.org/${name}/-/${name.split('/').at(-1)}-${version}.tgz`,
  integrity: `sha512-${name}-${version}`,
  ...extra,
});

const BEFORE: Lockfile = {
  packages: {
    '': { name: 'flashcards', version: '0.1.0' },
    'node_modules/marked': entry('marked', '18.2.1'),
    'node_modules/fflate': entry('fflate', '0.8.2', { dev: true }),
  },
};

// read-excel-file and its four dependencies, each a caret range resolved when it is added; fflate
// moves to a new version; a scoped package nested under read-excel-file; marked unchanged.
const AFTER: Lockfile = {
  packages: {
    ...BEFORE.packages,
    'node_modules/read-excel-file': entry('read-excel-file', '9.3.17'),
    'node_modules/fflate': entry('fflate', '0.8.3'),
    'node_modules/saxen': entry('saxen', '11.1.2'),
    'node_modules/unzipper-esm': entry('unzipper-esm', '0.13.4'),
    'node_modules/worker-f': entry('worker-f', '0.1.12'),
    'node_modules/read-excel-file/node_modules/@scope/helper': entry('@scope/helper', '1.0.0'),
  },
};

const PUBLISHED: Record<string, string> = {
  '@scope/helper@1.0.0': '2025-01-01T00:00:00.000Z',
  'fflate@0.8.3': '2026-10-01T00:00:00.000Z',
  'read-excel-file@9.3.17': '2026-11-13T09:00:00.000Z',
  'saxen@11.1.2': '2026-11-20T12:00:00.000Z', // 14 days before NOW, to the minute
  'unzipper-esm@0.13.4': '2026-09-15T00:00:00.000Z',
  'worker-f@0.1.12': '2026-08-30T00:00:00.000Z',
};
const registry: PublishedAt = (name, version) => PUBLISHED[`${name}@${version}`];

const PASSED = [
  'ok  @scope/helper@1.0.0  published 2025-01-01, 702 days ago',
  'ok  fflate@0.8.3  published 2026-10-01, 64 days ago',
  'ok  read-excel-file@9.3.17  published 2026-11-13, 21 days ago',
  'ok  saxen@11.1.2  published 2026-11-20, 14 days ago',
  'ok  unzipper-esm@0.13.4  published 2026-09-15, 80 days ago',
  'ok  worker-f@0.1.12  published 2026-08-30, 96 days ago',
];

describe('newPackages', () => {
  it('lists every name and version the lockfile gains, nested and scoped ones and new versions included', () => {
    expect(newPackages(BEFORE, AFTER).map((p) => `${p.name}@${p.version}`)).toEqual([
      '@scope/helper@1.0.0',
      'fflate@0.8.3',
      'read-excel-file@9.3.17',
      'saxen@11.1.2',
      'unzipper-esm@0.13.4',
      'worker-f@0.1.12',
    ]);
    expect(newPackages(BEFORE, BEFORE)).toEqual([]);
  });
});

describe('judge', () => {
  it('passes when each new package is 14 days old or more, listing each with its version and age', () => {
    expect(judge(newPackages(BEFORE, AFTER), registry, NOW)).toEqual({ refused: false, lines: PASSED });
  });

  it('refuses a new transitive package published less than 14 days ago', () => {
    const young: PublishedAt = (name, version) => (name === 'saxen' ? '2026-11-20T12:01:00.000Z' : registry(name, version));
    const verdict = judge(newPackages(BEFORE, AFTER), young, NOW);
    expect(verdict.refused).toBe(true);
    expect(verdict.lines.filter((line) => line.startsWith('REFUSED'))).toEqual([
      'REFUSED  saxen@11.1.2  published 2026-11-20, 13 days ago: under 14 days old',
    ]);
  });

  it('refuses a package from another host, one with no integrity hash, and one with no publish date', () => {
    const odd: Lockfile = {
      packages: {
        ...BEFORE.packages,
        'node_modules/a': entry('a', '1.0.0', { resolved: 'https://example.com/a-1.0.0.tgz' }),
        'node_modules/b': { version: '1.0.0', resolved: 'https://registry.npmjs.org/b/-/b-1.0.0.tgz' },
        'node_modules/c': entry('c', '1.0.0'),
      },
    };
    const dates: PublishedAt = (name) => (name === 'c' ? undefined : '2025-01-01T00:00:00.000Z');
    expect(judge(newPackages(BEFORE, odd), dates, NOW)).toEqual({
      refused: true,
      lines: [
        'REFUSED  a@1.0.0  published 2025-01-01, 702 days ago: from https://example.com/a-1.0.0.tgz, not https://registry.npmjs.org/',
        'REFUSED  b@1.0.0  published 2025-01-01, 702 days ago: no integrity hash',
        'REFUSED  c@1.0.0  publish date unknown: the registry gives no publish date',
      ],
    });
  });
});

describe('the command', () => {
  it('reads the two lockfiles, prints the list, and exits 0 on a pass, 1 on a refusal and 2 on a wrong call', () => {
    const dir = mkdtempSync(join(tmpdir(), 'supply-check-'));
    try {
      const before = join(dir, 'before.json');
      const after = join(dir, 'after.json');
      writeFileSync(before, JSON.stringify(BEFORE));
      writeFileSync(after, JSON.stringify(AFTER));
      const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
      const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      expect(main([before, after], registry, NOW)).toBe(0);
      expect(log.mock.calls.map(([line]) => line)).toEqual(['supply check: the lockfile gains 6 packages', ...PASSED.map((line) => `  ${line}`)]);
      expect(main([before, before], registry, NOW)).toBe(0);
      expect(log.mock.calls.at(-1)).toEqual(['supply check: the lockfile gains no package']);
      expect(main([before, after], () => '2026-12-01T00:00:00.000Z', NOW)).toBe(1);
      expect(error.mock.calls.at(-1)?.[0]).toMatch(/^supply check: refused\. Nothing was added: /);
      expect(main([before], registry, NOW)).toBe(2);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("gives npm's --before date: 14 days before now", () => {
    expect(cutoff(NOW)).toBe('2026-11-20T12:00:00.000Z');
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    expect(main(['--cutoff'], registry, NOW)).toBe(0);
    expect(log.mock.calls).toEqual([['2026-11-20T12:00:00.000Z']]);
  });
});
```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=build/supply-check.test.ts`. Expected: FAIL with `Error: Cannot find module './supply-check' imported from …/build/supply-check.test.ts`, and no tests run.

- [ ] **Step 3: Write the code,** `build/supply-check.ts`:

```ts
// The supply-chain check `make add` runs on the lockfile it changes (the Phase 2 end council's
// security F5). A package pinned exactly can still bring in others by caret range, each resolved to
// the newest version when it is added, so a version published the day before could come in unseen.
// This lists every name and version the lockfile gains, with its publish date, and refuses the change
// when one was published less than MIN_AGE_DAYS ago, comes from a host other than the npm registry,
// has no integrity hash, or has no publish date the registry gives (failing closed). It adds a guard
// and removes none. npm makes the registry request (`npm view`); this file makes none.
//   node build/supply-check.ts <lockfile before> <lockfile after>   the list; exit 1 refuses
//   node build/supply-check.ts --cutoff                             npm's --before date
import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const MIN_AGE_DAYS = 14;
export const REGISTRY = 'https://registry.npmjs.org/';
const DAY_MS = 86_400_000;

interface LockEntry {
  name?: string;
  version?: string;
  resolved?: string;
  integrity?: string;
  link?: boolean;
}

/** The part of package-lock.json (lockfile version 3) the check reads. */
export interface Lockfile {
  packages?: Record<string, LockEntry>;
}

export interface NewPackage {
  name: string;
  version: string;
  resolved: string;
  integrity: string;
}

/** When the registry says a version was published (ISO 8601), or undefined when it doesn't say. */
export type PublishedAt = (name: string, version: string) => string | undefined;

/** The package a lockfile path holds: "node_modules/a/node_modules/@s/b" → "@s/b"; an alias's own name. */
function packageName(path: string, entry: LockEntry): string {
  const marker = 'node_modules/';
  return entry.name ?? path.slice(path.lastIndexOf(marker) + marker.length);
}

/** Every name@version in `after` that `before` doesn't hold: new packages, and new versions of old ones. */
export function newPackages(before: Lockfile, after: Lockfile): NewPackage[] {
  const id = (path: string, entry: LockEntry) => `${packageName(path, entry)}@${entry.version ?? ''}`;
  const had = new Set(Object.entries(before.packages ?? {}).map(([path, entry]) => id(path, entry)));
  const found = new Map<string, NewPackage>();
  for (const [path, entry] of Object.entries(after.packages ?? {})) {
    if (path === '' || entry.link === true || had.has(id(path, entry))) continue;
    found.set(id(path, entry), { name: packageName(path, entry), version: entry.version ?? '', resolved: entry.resolved ?? '', integrity: entry.integrity ?? '' });
  }
  return [...found.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([, added]) => added);
}

/** One line per new package, "ok" or "REFUSED" with the reasons; refused when any line is. */
export function judge(added: NewPackage[], publishedAt: PublishedAt, now: Date): { refused: boolean; lines: string[] } {
  let refused = false;
  const lines = added.map((p) => {
    const why: string[] = [];
    if (!p.resolved.startsWith(REGISTRY)) why.push(`from ${p.resolved || 'no address'}, not ${REGISTRY}`);
    if (p.integrity === '') why.push('no integrity hash');
    const time = Date.parse(publishedAt(p.name, p.version) ?? '');
    let when = 'publish date unknown';
    if (Number.isNaN(time)) why.push('the registry gives no publish date');
    else {
      const age = now.getTime() - time;
      when = `published ${new Date(time).toISOString().slice(0, 10)}, ${Math.floor(age / DAY_MS)} days ago`;
      if (age < MIN_AGE_DAYS * DAY_MS) why.push(`under ${MIN_AGE_DAYS} days old`);
    }
    if (why.length > 0) refused = true;
    return why.length > 0 ? `REFUSED  ${p.name}@${p.version}  ${when}: ${why.join('; ')}` : `ok  ${p.name}@${p.version}  ${when}`;
  });
  return { refused, lines };
}

/** npm's --before date for `make add`: MIN_AGE_DAYS before now, so ranges resolve to versions that old. */
export function cutoff(now: Date): string {
  return new Date(now.getTime() - MIN_AGE_DAYS * DAY_MS).toISOString();
}

/** The registry's publish time for name@version, asked through npm; undefined when npm can't say. */
function npmPublishedAt(name: string, version: string): string | undefined {
  try {
    const times = JSON.parse(execFileSync('npm', ['view', `${name}@${version}`, 'time', '--json'], { encoding: 'utf8' })) as Record<string, string>;
    return times[version];
  } catch {
    return undefined;
  }
}

/** The command: its exit code. */
export function main(args: string[], publishedAt: PublishedAt = npmPublishedAt, now = new Date()): number {
  if (args.length === 1 && args[0] === '--cutoff') {
    console.log(cutoff(now));
    return 0;
  }
  const [beforePath, afterPath] = args;
  if (args.length !== 2 || beforePath === undefined || afterPath === undefined) {
    console.error('usage: node build/supply-check.ts <lockfile before> <lockfile after> | --cutoff');
    return 2;
  }
  const read = (path: string) => JSON.parse(readFileSync(path, 'utf8')) as Lockfile;
  const added = newPackages(read(beforePath), read(afterPath));
  if (added.length === 0) {
    console.log('supply check: the lockfile gains no package');
    return 0;
  }
  const { refused, lines } = judge(added, publishedAt, now);
  console.log(`supply check: the lockfile gains ${added.length} package${added.length === 1 ? '' : 's'}`);
  for (const line of lines) console.log(`  ${line}`);
  if (refused) console.error('supply check: refused. Nothing was added: each REFUSED line above says why.');
  return refused ? 1 : 0;
}

// Run as a command (node build/supply-check.ts …), never when a test imports it.
const entry = process.argv[1];
if (entry !== undefined && realpathSync(entry) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
```

The entry test compares real paths, which works on every Node that strips types; `import.meta.main` would need Node 24.2, and on an older 24 the file would exit 0 having checked nothing. A malformed lockfile throws, and Node exits 1: a refusal.

- [ ] **Step 4: Put it in `make add`.** In the `Makefile`, replace the `add` target and the two comment lines above it with this. Recipe lines start with a tab, and the target uses only GNU make 3.81 features:

```make
# Every new package goes in through here, pinned exactly and with no install script (council S8; the
# phase 1 end council's F3), and only past the supply-chain check (the phase 2 end council's F5). npm
# first changes package.json and package-lock.json alone, taking no version published after the
# check's cutoff, 14 days ago; then build/supply-check.ts lists each package the lockfile gains and
# refuses the change if one is under 14 days old, from another host or without an integrity hash. A
# refused change leaves both files as they were, and nothing is installed. A bare npm install outside
# make would skip all of this, and run install scripts.
add: ## Add npm packages, pinned exactly, with no install scripts, past the supply-chain check: make add PKGS="name@1.2.3" [DEV=1]
	@[ -n "$(PKGS)" ] || { echo 'name the packages: make add PKGS="name@1.2.3"'; exit 1; }
	@cutoff=$$(node build/supply-check.ts --cutoff) && [ -n "$$cutoff" ] && kept=$$(mktemp -d) && cp package.json package-lock.json "$$kept/" && \
	if npm install --package-lock-only --save-exact --ignore-scripts --before="$$cutoff" $(if $(DEV),--save-dev,) $(PKGS) && \
	  node build/supply-check.ts "$$kept/package-lock.json" package-lock.json; then \
	  rm -rf "$$kept"; \
	else \
	  cp "$$kept/package.json" "$$kept/package-lock.json" . && rm -rf "$$kept"; \
	  echo 'make add: refused, so package.json and package-lock.json are as they were'; exit 1; \
	fi
	@$(MAKE) --no-print-directory node_modules
```

  `[ -n "$$cutoff" ]` refuses when the script printed nothing, so a check that didn't run can't pass. `make help` now lists `add` as "… past the supply-chain check". No new target: the check runs only inside `make add`, and its tests run in `make test`.

- [ ] **Step 5: Update the docs.**
  1. `README.md`, the commands table: the `make add` row's second cell becomes "add a package, pinned exactly, with no install scripts, after a check that lists every package it brings in and refuses one published less than 14 days ago, from another host or with no integrity hash (`DEV=1` for a dev dependency)".
  2. The spec, *Deck repos, tokens and security (D3)*, the *Hostile decks* bullet: after "Dependabot watches the libraries." add "`make add` lists every package a new one brings in, and refuses the change if one was published less than 14 days before, comes from another host or has no integrity hash (Phase 3's Task 0; the Phase 2 end council's security F5)."
  3. `AGENTS.md`, *Stops*, the never-relaxed list: "a check loosened or removed in the hooks, `gitleaks.toml`, `leakcheck.py` or CI's leak or publish jobs" becomes "a check loosened or removed in the hooks, `gitleaks.toml`, `leakcheck.py`, `build/supply-check.ts` or `make add`, or CI's leak or publish jobs". It makes the list stricter, and loosens nothing.

- [ ] **Step 6: Run the checks; they pass.** `make check`. Task 1's Step 1 is the recipe's first real run; its note gives what the scratch run listed.

- [ ] **Step 7: Commit.** Write the message to `$(git rev-parse --git-dir)/COMMIT_MSG`:

```text
build(repo): 🤖 make add checks every package a new one brings in

make add pinned the named package but took its dependencies' caret ranges
at their newest, so a version published the day before could come in
unseen (the Phase 2 end council's security F5). npm now changes
package.json and package-lock.json alone, resolving no version newer than
14 days, then build/supply-check.ts lists every name and version the
lockfile gains with its publish date, and refuses the change when one is
under 14 days old, from a host other than the npm registry, without an
integrity hash, or with no publish date. A refused change puts both files
back and installs nothing; a passed one installs through npm ci. It adds
a guard and removes none; AGENTS.md's never-relaxed list names it.

Failing first: Error: Cannot find module './supply-check' imported from build/supply-check.test.ts.

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 0
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add build/supply-check.ts build/supply-check.test.ts Makefile README.md AGENTS.md \
  docs/superpowers/specs/2026-11-30-flashcards-design.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [ ] **Step 8: Review, look forward, close.**
  1. **Review (Tier 1):** say at dispatch, in one line: "Tier 1: two-axis code-review from <base7> plus the security checklist." Then run Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, with Standards and Spec in two subagents, each given this task, the end council's F5 and its Decisions row, and the spec. Fix every Critical and Important finding, each in its own commit (`fix(repo): 🤖 …`, with this task's `Plan:` trailer). Allow at most one re-review, with superpowers' `re-review-prompt.md`. Then the security checklist, one line each under `Rounds:`, each fine, a finding, or not applicable and why:
     - **secrets:** the check reads only the two lockfiles and npm's public answer; it reads no `.npmrc` and prints no token;
     - **permissions:** no install script runs: `npm install` is `--package-lock-only --ignore-scripts`, and `npm ci` runs under the Makefile's `npm_config_ignore_scripts=true`;
     - **network exposure:** the only requests are npm's to its registry; the file makes none, and nothing in `src/` changes;
     - **failing closed:** an npm failure, an empty cutoff, a malformed lockfile, a missing date, another host or a missing hash each refuse and put both files back;
     - **injection:** a package name reaches `npm view` as one argument through `execFileSync`, with no shell; `PKGS` is the developer's own text;
     - **logging:** it prints names, versions, dates and addresses only.

     A Critical finding goes to Dan.
  2. **Forward:** read Task 1's and Task 4's Step 1 (`make add`), Phase 4's Task 1 Step 3, and Phase 6's Capacitor steps. Each `make add` now prints the check's list and can refuse. Rewrite now, in this plan or theirs, every listing that uses what this task changed, and name each one under `Forward:`.
  3. **Docs:** fix what this task made untrue. Grep `docs/`, `README.md` and `AGENTS.md` for `make add`, and for "not yet", "planned" and "unverified" near it. The spec: no scenario row.
  4. **Close:**
     - Tick this task's boxes, and set **Now** to `Task 1: Spreadsheet .xlsx in and out, open.`
     - Under the task, put any "Built differently" note and "Ruling:" line. On the phase-end list, put any deferred finding.
     - Write this message to `$(git rev-parse --git-dir)/COMMIT_MSG`, with every field filled in:

```text
docs(plan): 🤖 close Task 0: The supply-chain check in make add

Drift: <how the build departed from the plan, and why; or "none">
Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <later tasks or phases the forward review changed, and how; or "none">
Tier: 1
Rounds: <the reviews and re-reviews run, and the security checklist's six lines; "self-review (no subagent tool)" when so>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 0
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

     - Commit it. Stage `docs/superpowers/plans/2026-11-30-flashcards-phase-3.md` by path, plus every file the forward review rewrote. Then run `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"` and `git log -1 --format='%(trailers)'`.
     - Only after that commit, add the ledger line to `.superpowers/sdd/2026-11-30-flashcards-phase-3/progress.md`: `Task 0: complete (commits <base7>..<close7>, review clean)`, or `, <K> parked` in place of `, review clean`.
  5. **CI:** the task is closed once a run on its closing commit, or on any later commit, is green. If an earlier run is red, `reopen` this task first: `docs(plan): 🤖 reopen Task 0: CI red`.

***

> **Forward (Phase 2 end), after Task 0:** upgrade DOMPurify to 3.5.0 or later through `make add` (Task 0's check then applies), at Tier 1, the sanitiser's dependency. `npm audit` reports GHSA-hrxw-jjj6-2g2j (high) for 3.4.18, a `SAFE_FOR_TEMPLATES` bypass; the app never sets that option (checked at Phase 2's end: no use in `src/`), so it isn't exploitable here, but the sanitiser's library stays current. Re-run the sanitiser's tests and its Chromium probes after the upgrade.

### Task 1: Spreadsheet .xlsx in and out

**Tier:** 2 · **Scenarios:** S28, S29

> **Forward (Phase 1 end):** Step 1 adds the libraries through `make add` (Phase 1's target: pinned exactly, no install scripts; end council security F3), not a bare `npm install`. Phase 1's `checkRead` marks each flagged issue `flag: true` (its Task 4 ruling), so `ParseResult`'s `flagged` is required and the duplicate-key test expects the mark.

> **Forward (Phase 2 end):** Step 1's `make add` is the first to run Task 0's check. In a scratch run on 2026-12-04 it listed 7 packages, each `ok`: `fflate` 0.8.3, `node-int64` 0.4.0, `read-excel-file` 9.3.17, `saxen` 11.2.0, `unzipper-esm` 0.13.3, `worker-f` 0.1.25 and `write-excel-file` 4.1.1. `worker-f` 0.1.25 was published on 2026-11-17, a day after this plan's pin date, but more than 14 days before the run, so the check takes it. Copy the list into the commit body. A versions list that differs from this one is drift, to note under *Built differently*: Task 9's worker thresholds were read in `fflate` 0.8.3, so a different `fflate` reruns its large-spreadsheet test before this task closes. If the check refuses, or npm stops with `ETARGET` under the cutoff, nothing was added, and the task stops there. A package under 14 days old waits until it is old enough, or a ruling pins an older version, logged on the phase's Q&A page as decided without Dan. A package from another host or with no integrity hash is a stop for Dan.

Listing run: at Phase 3's start (consumes code from Phases 1–2). On 2026-11-30 against Phase 1's post-council build: `xlsx.test.ts` 8 passed, also under `TZ=UTC`.

**Files:**
- Modify: `package.json`, `package-lock.json` (add `read-excel-file` 9.3.17 and `write-excel-file` 4.1.1)
- Create: `src/convert/xlsx.ts`, `src/convert/xlsx.test.ts`, `src/convert/test-decks.ts`
- Modify: `docs/deck-format.md` (append the `.xlsx` section), `docs/superpowers/specs/2026-11-30-flashcards-design.md` (*Deck files › Spreadsheets*, one clause)

**Interfaces:**
- Consumes (Phase 1, `src/format`'s barrel):
  - `type Deck, Issue, ParseResult`, where `ParseResult`'s ok side carries `flagged: Issue[]` (council G1), each flagged issue marked `flag: true`;
  - `deckFromRows(headerLines: Record<string, string>, rows: string[][], fileName: string): ReadResult`. Header keys are `separator`, `columns`, `deck`, `key` (comma-joined, `Hanzi,Pinyin`), `tts`, `directions` and `tags column`. Phase 3 always passes `separator: 'Tab'` and `columns` (the side names, tab-joined), so `rows` are the cards. Card lines are 1-based indexes into the `rows` passed, empty rows counted. It trims values and skips all-empty rows;
  - `checkRead(read: ReadResult): ParseResult`. A deck-level issue becomes an error; an empty or repeated key goes into `flagged`, and the deck is still studied. It puts "Line N: " before each, with N from `read.lines.cards`;
  - `formatDirection(d: Direction): string`, giving `Hanzi>English,Pinyin`;
  - `parseDeck(text: string, fileName: string): ParseResult`;
  - `DeckSettings.key: string[]`.
- Produces, in `src/convert/xlsx.ts`:
  - `const SETTINGS_SHEET = 'settings'`
  - `columnLetter(index: number): string`
  - `cellText(value: unknown): string`
  - `readXlsx(bytes: ArrayBuffer, fileName: string): Promise<ParseResult>`
  - `writeXlsx(deck: Deck): Promise<Blob>`
- Produces, in `src/convert/test-decks.ts` (tests only): `SAMPLE_NAME`, `SAMPLE_TABLE`, `sampleDeck(): Deck`, `content(deck: Deck): Pick<Deck, 'settings' | 'cards'>`.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Add the libraries,** pinned exactly and with no install scripts: `make add PKGS="read-excel-file@9.3.17 write-excel-file@4.1.1"`. Both packages have no root export, so the code imports `read-excel-file/universal` and `write-excel-file/universal`. These take and return a `Blob` or an `ArrayBuffer`, the same way in the browser and in Node. Then `npm ls fflate` must show a single `fflate@0.8.3`, deduped.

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

`src/convert/xlsx.test.ts`:

```ts
// @vitest-environment node
import readXlsxFile from 'read-excel-file/universal';
import writeXlsxFile from 'write-excel-file/universal';
import { describe, expect, it } from 'vitest';
import { content, SAMPLE_NAME, sampleDeck } from './test-decks';
import { columnLetter, readXlsx, writeXlsx } from './xlsx';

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

describe('columnLetter', () => {
  it('names columns as spreadsheets do', () => {
    expect([0, 25, 26, 701, 702].map(columnLetter)).toEqual(['A', 'Z', 'AA', 'ZZ', 'AAA']);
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

- [ ] **Step 3: Run them; watch them fail.** `make test ARGS=src/convert/xlsx.test.ts`. Expected: FAIL with `Failed to resolve import "./xlsx"`.

- [ ] **Step 4: Write the code,** `src/convert/xlsx.ts`. The sheet's cells go to `deckFromRows` and `checkRead`, Phase 1's own reader, so the workbook is the same deck as its table form. Only the spreadsheet padding is dropped first, and messages are renamed to sheet rows.

```ts
// .xlsx in and out (spec, Deck files › Spreadsheets): the cards on the first sheet with the side
// names as its header row, the settings on a second sheet named "settings", one setting a row.
// The cells become a deck through src/format's deckFromRows and checkRead, the table format's own
// reader (council Y1), so a workbook is the same deck as its table form.
import readXlsxFile from 'read-excel-file/universal';
import writeXlsxFile from 'write-excel-file/universal';
import { checkRead, deckFromRows, formatDirection, type Deck, type Issue, type ParseResult } from '../format';

export const SETTINGS_SHEET = 'settings';
const SETTING_NAMES = ['deck', 'key', 'tts', 'directions', 'tags'] as const;
type SettingName = (typeof SETTING_NAMES)[number];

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

/** The first sheet as rows of text, without the blank rows and the columns with neither a side
 * name nor a value that spreadsheets pad with; with each kept row's number on the sheet. */
function sheetRows(data: unknown[][]): { rows: string[][]; rowNumbers: number[]; errors: Issue[] } {
  const kept = data
    .map((cells, i) => ({ cells: cells.map(cellText), row: i + 1 }))
    .filter(({ cells }) => cells.some((c) => c.trim() !== ''));
  const [head, ...body] = kept;
  if (!head) return { rows: [], rowNumbers: [], errors: [{ line: 0, message: 'The first sheet is empty: its first row must name the sides.' }] };
  const columns: number[] = [];
  const errors: Issue[] = [];
  for (let col = 0; col < Math.max(...kept.map((k) => k.cells.length)); col += 1) {
    const used = body.find(({ cells }) => (cells[col] ?? '').trim() !== '');
    const name = (head.cells[col] ?? '').trim();
    if (/[\t\r\n]/.test(name)) errors.push({ line: head.row, message: `Row ${head.row}: the side name in column ${columnLetter(col)} holds a tab or a line break.` });
    if (name !== '') columns.push(col);
    else if (used) errors.push({ line: used.row, message: `Row ${used.row}: column ${columnLetter(col)} has values but no side name in its first row.` });
  }
  return { rows: kept.map(({ cells }) => columns.map((c) => cells[c] ?? '')), rowNumbers: kept.map((k) => k.row), errors };
}

const asRow = (issue: Issue): Issue => ({ ...issue, message: issue.message.replace(/^Line (\d+): /, 'Row $1: ') });

/** Reads a workbook; issues name rows of the first sheet. */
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
  const { rows, rowNumbers, errors } = sheetRows(cardsSheet.data);
  if (errors.length > 0) return { ok: false, errors };

  // The side names go in as `columns`, tab-joined, and the cards as the rows after them.
  const [sides = [], ...cards] = rows;
  const headerLines: Record<string, string> = { separator: 'Tab', columns: sides.join('\t') };
  for (const name of ['deck', 'key', 'tts', 'directions'] as const) {
    const value = settings[name];
    if (value !== undefined) headerLines[name] = value;
  }
  if (settings.tags !== undefined) {
    const at = sides.indexOf(settings.tags);
    if (at < 0) return { ok: false, errors: [{ line: 0, message: `The settings sheet's tags names ${settings.tags}, which is not a side.` }] };
    headerLines['tags column'] = String(at + 1);
  }
  const read = deckFromRows(headerLines, cards, fileName);
  // deckFromRows counts card i as row i of `cards` (1-based); rowNumbers[i] is its row on the sheet.
  const checked = checkRead(read.ok ? { ...read, lines: { ...read.lines, cards: read.lines.cards.map((i) => rowNumbers[i] ?? 0) } } : read);
  if (!checked.ok) return { ok: false, errors: checked.errors.map(asRow) };
  return {
    ok: true,
    deck: checked.deck,
    warnings: [...warnings, ...checked.warnings.map(asRow)],
    flagged: checked.flagged.map(asRow),
  };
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
    ['key', settings.key.join(',')],
    ...(settings.tts ? [['tts', settings.tts]] : []),
    ['directions', settings.directions.map(formatDirection).join('; ')],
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

     The settings take the table format's names and text: `deck`, `key` (one side, or several joined
     with commas, `Hanzi,Pinyin`), `tts`, `directions` (`Hanzi>English,Pinyin; English>Hanzi`) and
     `tags` (the name of the side holding each card's tags). A workbook without a `settings` sheet is
     a deck named after the file, keyed on its first side. Every cell reads as text: numbers as
     written (`3`, `4.5`), dates as `YYYY-MM-DD`, `TRUE` and `FALSE`, and an empty cell as an empty
     value. Blank rows, and columns with neither a side name nor a value, are skipped. A column with
     values but no side name is refused. A repeated or empty key is flagged with its row, as in the
     table format. The app writes every cell as text, so Excel never reads a value that starts with
     `=` as a formula.
     ```

  2. In the spec's *Deck files › Spreadsheets*, change "and the settings on a second sheet named `settings`." to "and the settings on a second sheet named `settings`, one setting a row: its name, then its value."

- [ ] **Step 6: Run the checks; they pass.** `make check`.

- [ ] **Step 7: Commit.** Write the message to `$(git rev-parse --git-dir)/COMMIT_MSG`:

```text
feat(convert): 🤖 read and write .xlsx decks

An .xlsx deck holds its cards on the first sheet, with the side names as the
header row, and its settings on a sheet named "settings" (S28, S29). The
sheet's cells become a deck through src/format's deckFromRows and checkRead,
the table format's own reader (council Y1), so the workbook is the same deck
as its table form and its messages name sheet rows. Cells are written as
text, so a value opening with "=" stays text. Adds read-excel-file 9.3.17
and write-excel-file 4.1.1, pinned.

Failing first: Failed to resolve import "./xlsx" from "src/convert/xlsx.test.ts".

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 1
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add package.json package-lock.json src/convert/xlsx.ts src/convert/xlsx.test.ts src/convert/test-decks.ts \
  docs/deck-format.md docs/superpowers/specs/2026-11-30-flashcards-design.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [ ] **Step 8: Review, look forward, close.**
  1. **Review (Tier 2):** say at dispatch, in one line: "Tier 2: two-axis code-review from <base7>." Then run Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, with Standards and Spec in two subagents, each given this task, scenario rows S28, S29 and the spec. Fix every Critical and Important finding, each in its own commit (`fix(convert): 🤖 …`, with this task's `Plan:` trailer). Allow at most one re-review, with superpowers' `re-review-prompt.md`, and only if a fix changed behaviour beyond its finding.
  2. **Forward:** read the Consumes lines of Tasks 3 and 5 (they use `test-decks.ts`), Task 8 (`writeXlsx`), and Phase 4's plan (it consumes `src/convert`). Rewrite now, in this plan or theirs, every listing that uses what this task changed, and name each one under `Forward:`.
  3. **Docs:** fix what this task made untrue. Grep `docs/` and `README.md` for each name it added or changed, and for "not yet", "planned" and "unverified" near them. In the spec, set S28 `built`, and make sure the "Phase and task" cell of S28, S29 names Task 1.
  4. **Close:**
     - Tick this task's boxes, and set **Now** to `Task 2: Table ⇄ blocks, open.`
     - Under the task, put any "Built differently" note and "Ruling:" line. On the phase-end list, put any deferred finding.
     - Write this message to `$(git rev-parse --git-dir)/COMMIT_MSG`, with every field filled in:

```text
docs(plan): 🤖 close Task 1: Spreadsheet .xlsx in and out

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

### Task 2: Table ⇄ blocks

**Tier:** 2 · **Scenarios:** S30

Listing run: at Phase 3's start (consumes code from Phases 1–2). On 2026-11-30 against Phase 1's post-council build, whose block writer escapes a `---` line and a line that looks like a side name: 3 passed.

**Files:**
- Create: `src/convert/convert.ts`, `src/convert/convert.test.ts`

**Interfaces:**
- Consumes: Phase 1's `writeDeck`, `parseDeck` and `newTableLayout(fileName: string): TableLayout` (`|` for a `.txt`). Also `readsBack(deck: Deck, format?: DeckFormat): Issue[]`: `[]` means the text reads back as the same deck; otherwise the issues name the card and side (council R6). From Task 1, `test-decks.ts`.
- Produces, in `src/convert/convert.ts`:
  - `type ConvertResult = { ok: true; deck: Deck; text: string } | { ok: false; errors: Issue[] }`
  - `class ConvertError extends Error { issues: Issue[] }`
  - `convertDeck(deck: Deck, to: DeckFormat, layout?: TableLayout): ConvertResult`. This is `writeDeck` after the `readsBack` check (council Y2). A table keeps `layout`, else the deck's own layout, else Phase 1's new one.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Write the failing test,** `src/convert/convert.test.ts`:

```ts
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { parseDeck } from '../format';
import { convertDeck } from './convert';
import { content, SAMPLE_NAME, sampleDeck } from './test-decks';

describe('convertDeck', () => {
  it('turns a table deck into blocks and back into the same deck (S30)', () => {
    const deck = sampleDeck();
    const blocks = convertDeck(deck, 'blocks');
    expect(blocks.ok).toBe(true);
    if (!blocks.ok) return;
    expect(blocks.deck.format).toBe('blocks');
    const fromBlocks = parseDeck(blocks.text, `${SAMPLE_NAME}.md`);
    expect(fromBlocks.ok && content(fromBlocks.deck)).toEqual(content(deck));
    const table = convertDeck(blocks.deck, 'table');
    expect(table.ok).toBe(true);
    if (!table.ok) return;
    expect(table.deck.format).toBe('table');
    expect(content(table.deck)).toEqual(content(deck));
    const reread = parseDeck(table.text, `${SAMPLE_NAME}.txt`);
    expect(reread.ok && content(reread.deck)).toEqual(content(deck));
  });

  it('gives a deck that came from blocks the new-table layout', () => {
    const blocks = convertDeck(sampleDeck(), 'blocks');
    const table = blocks.ok ? convertDeck(blocks.deck, 'table') : blocks;
    expect(table.ok && table.deck.table).toEqual({ separator: '|', html: false, headerLines: true });
  });

  it('keeps a --- line and a "Side:" line inside a value, which the blocks writer escapes', () => {
    const tricky = structuredClone(sampleDeck());
    const second = tricky.cards[1];
    if (!second) throw new Error('the sample has three cards');
    second.values.Example = 'before\n---\nEnglish: after';
    const blocks = convertDeck(tricky, 'blocks');
    expect(blocks.ok).toBe(true);
    if (!blocks.ok) return;
    expect(blocks.text).toContain('\\---\n\\English: after');
    const reread = parseDeck(blocks.text, 'tricky.md');
    expect(reread.ok && content(reread.deck)).toEqual(content(tricky));
  });
});
```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/convert/convert.test.ts`. Expected: FAIL with `Failed to resolve import "./convert"`.

- [ ] **Step 3: Write the code,** `src/convert/convert.ts`:

```ts
// Table ⇄ blocks (S30): writeDeck in the target format, after src/format's readsBack check, which
// every writer path runs before saving (council R6). Phase 1's block writer escapes a `---` line
// or a line that looks like a side name, so a refusal here is a bug, reported as such.
import { newTableLayout, readsBack, writeDeck, type Deck, type DeckFormat, type Issue, type TableLayout } from '../format';

export type ConvertResult = { ok: true; deck: Deck; text: string } | { ok: false; errors: Issue[] };

export class ConvertError extends Error {
  constructor(readonly issues: Issue[]) {
    super(issues.map((i) => i.message).join(' '));
    this.name = 'ConvertError';
  }
}

/** The deck in `to`'s format and its text; a table keeps `layout`, else the deck's own, else Phase 1's new layout. */
export function convertDeck(deck: Deck, to: DeckFormat, layout?: TableLayout): ConvertResult {
  const target: Deck =
    to === 'table'
      ? { format: 'table', settings: deck.settings, cards: deck.cards, table: layout ?? deck.table ?? newTableLayout('deck.txt') }
      : { format: 'blocks', settings: deck.settings, cards: deck.cards };
  const problems = readsBack(target, to);
  return problems.length > 0 ? { ok: false, errors: problems } : { ok: true, deck: target, text: writeDeck(target, to) };
}
```

- [ ] **Step 4: Run the checks; they pass.** `make check`.

- [ ] **Step 5: Commit.** Write the message to `$(git rev-parse --git-dir)/COMMIT_MSG`:

```text
feat(convert): 🤖 convert decks between table and blocks

convertDeck writes a deck in the other format after src/format's readsBack
check, which every writer path runs before saving (S30, council R6, Y2).
Phase 1's block writer escapes a --- line or a line that looks like a side
name, so a value holding either converts and reads back the same.

Failing first: Failed to resolve import "./convert" from "src/convert/convert.test.ts".

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 2
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/convert/convert.ts src/convert/convert.test.ts
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [ ] **Step 6: Review, look forward, close.**
  1. **Review (Tier 2):** say at dispatch, in one line: "Tier 2: two-axis code-review from <base7>." Then run Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, with Standards and Spec in two subagents, each given this task, scenario rows S30 and the spec. Fix every Critical and Important finding, each in its own commit (`fix(convert): 🤖 …`, with this task's `Plan:` trailer). Allow at most one re-review, with superpowers' `re-review-prompt.md`, and only if a fix changed behaviour beyond its finding.
  2. **Forward:** read the Consumes lines of Task 3 (`writeCsv` calls `convertDeck`), Tasks 7 and 8 (they call it), and Phase 5's plan if its editor converts. Rewrite now, in this plan or theirs, every listing that uses what this task changed, and name each one under `Forward:`.
  3. **Docs:** fix what this task made untrue. Grep `docs/` and `README.md` for each name it added or changed, and for "not yet", "planned" and "unverified" near them. In the spec, set S30 `built`, and make sure the "Phase and task" cell of S30 names Task 2.
  4. **Close:**
     - Tick this task's boxes, and set **Now** to `Task 3: CSV and TSV, and readSpreadsheet, open.`
     - Under the task, put any "Built differently" note and "Ruling:" line. On the phase-end list, put any deferred finding.
     - Write this message to `$(git rev-parse --git-dir)/COMMIT_MSG`, with every field filled in:

```text
docs(plan): 🤖 close Task 2: Table ⇄ blocks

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

### Task 3: CSV and TSV, and readSpreadsheet

**Tier:** 2 · **Scenarios:** S29

> **Forward (Phase 1 end):** the duplicate-key test expects Phase 1's `flag: true` on the flagged issue, which `parseDeck` now returns. Phase 1's table reader also refuses a headerless sheet whose first row names one side (ruling R3: "a deck needs at least two"); every sheet these tests read names two or more.

Listing run: at Phase 3's start (consumes code from Phases 1–2). On 2026-11-30 against Phase 1's post-council build: `csv.test.ts` 8 passed. The Excel tolerances are Phase 1's (council Y1), so its `table.test.ts` holds their unit tests. These tests prove they reach Import.

**Files:**
- Create: `src/convert/csv.ts`, `src/convert/spreadsheet.ts`, `src/convert/csv.test.ts`
- Modify: `docs/deck-format.md` (append the CSV and TSV paragraph)

**Interfaces:**
- Consumes:
  - from Phase 1, `parseDeck`, whose table reader strips a leading U+FEFF, takes `;` in a `.csv` whose first row has semicolons and no commas, strips Excel's trailing separators from `#` lines, and skips blank rows;
  - from Task 1, `readXlsx` and `test-decks.ts`;
  - from Task 2, `convertDeck` and `ConvertError`.
- Produces:
  - `src/convert/csv.ts`:
    - `const BOM = '\uFEFF'`
    - `writeCsv(deck: Deck, separator: ',' | '\t'): string`, as in `docs/architecture.md`. It throws `ConvertError` if the text wouldn't read back.
  - `src/convert/spreadsheet.ts`:
    - `readSpreadsheet(file: File): Promise<ParseResult>`, as in `docs/architecture.md`
    - `decodeUtf8(bytes: ArrayBuffer, fileName: string): { ok: true; text: string } | { ok: false; errors: Issue[] }`

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Write the failing test,** `src/convert/csv.test.ts`:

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

  it('reads what Excel saves: a mark, semicolons, CRLF and blank rows', async () => {
    const text = `${BOM}English;Hanzi;Pinyin\r\nhello;你好;nǐ hǎo\r\n;;\r\ntea;茶;"chá; a drink"\r\n;;\r\n`;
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

  it('flags a duplicate key by its file line, counting a quoted line break', async () => {
    const text = 'Hanzi,English\n你好,"hello\nthere"\n谢谢,thanks\n你好,hi\n';
    const read = await readSpreadsheet(file(text, 'dup.csv'));
    expect(read.ok && read.flagged).toEqual([{ line: 5, card: 2, flag: true, message: 'Line 5: Card 3 repeats the key "你好" of card 1.' }]);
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

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/convert/csv.test.ts`. Expected: FAIL with `Failed to resolve import "./csv"`.

- [ ] **Step 3: Write the code.** `src/convert/csv.ts`:

```ts
// CSV and TSV: the table format with a comma or a tab as the separator (spec, Deck files ›
// Spreadsheets), written by src/format's writer behind a UTF-8 byte-order mark for Excel. Reading
// is src/format's too: its table reader takes Excel's ";" and padded "#" lines (council Y1).
import type { Deck } from '../format';
import { convertDeck, ConvertError } from './convert';

export const BOM = '\uFEFF';

/** A deck as CSV or TSV text, starting with U+FEFF; throws ConvertError if it wouldn't read back. */
export function writeCsv(deck: Deck, separator: ',' | '\t'): string {
  const layout = { separator, html: deck.table?.html ?? false, headerLines: deck.table?.headerLines ?? true };
  const converted = convertDeck(deck, 'table', layout);
  if (!converted.ok) throw new ConvertError(converted.errors);
  return BOM + converted.text;
}
```

`src/convert/spreadsheet.ts`:

```ts
// A spreadsheet from the device (.csv, .tsv or .xlsx) → a deck.
import { parseDeck, type Issue, type ParseResult } from '../format';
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
  return decoded.ok ? parseDeck(decoded.text, file.name) : decoded;
}
```

- [ ] **Step 4: Update the docs.** Add to `docs/deck-format.md`, just before Task 1's `## Excel workbooks (.xlsx)` section:

  ```markdown
  ## CSV and TSV from the app

  The app writes a `.csv` or `.tsv` deck with a UTF-8 byte-order mark first, so Excel shows Hanzi
  correctly, and reads it with or without one. A file that isn't UTF-8 is refused: in Excel, save it
  as "CSV UTF-8 (Comma delimited)". To edit a deck in Excel, prefer `.xlsx`: a spreadsheet may read a
  CSV value that starts with `=`, `+`, `-`, `@` or `"` (after any white space) as a formula, and the
  app warns when an export has one.
  ```

- [ ] **Step 5: Run the checks; they pass.** `make check`.

- [ ] **Step 6: Commit.** Write the message to `$(git rev-parse --git-dir)/COMMIT_MSG`:

```text
feat(convert): 🤖 read and write CSV and TSV, and read any spreadsheet

writeCsv writes the table format with a comma or a tab behind a UTF-8
byte-order mark, after the read-back check (S29). readSpreadsheet reads .csv
and .tsv through parseDeck, whose table reader takes what Excel saves
(council Y1: one reader, papaparse dropped), and .xlsx through readXlsx.
Text that isn't UTF-8 is refused with the way to save it.

Failing first: Failed to resolve import "./csv" from "src/convert/csv.test.ts".

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 3
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/convert/csv.ts src/convert/spreadsheet.ts src/convert/csv.test.ts docs/deck-format.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [ ] **Step 7: Review, look forward, close.**
  1. **Review (Tier 2):** say at dispatch, in one line: "Tier 2: two-axis code-review from <base7>." Then run Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, with Standards and Spec in two subagents, each given this task, scenario rows S29 and the spec. Fix every Critical and Important finding, each in its own commit (`fix(convert): 🤖 …`, with this task's `Plan:` trailer). Allow at most one re-review, with superpowers' `re-review-prompt.md`, and only if a fix changed behaviour beyond its finding.
  2. **Forward:** read the Consumes lines of Tasks 6, 7 and 8 (`readSpreadsheet`, `writeCsv`). Rewrite now, in this plan or theirs, every listing that uses what this task changed, and name each one under `Forward:`.
  3. **Docs:** fix what this task made untrue. Grep `docs/` and `README.md` for each name it added or changed, and for "not yet", "planned" and "unverified" near them. In the spec, set S29 `built`, and make sure the "Phase and task" cell of S29 names Task 3.
  4. **Close:**
     - Tick this task's boxes, and set **Now** to `Task 4: HTML ⇄ Markdown for Anki fields, open.`
     - Under the task, put any "Built differently" note and "Ruling:" line. On the phase-end list, put any deferred finding.
     - Write this message to `$(git rev-parse --git-dir)/COMMIT_MSG`, with every field filled in:

```text
docs(plan): 🤖 close Task 3: CSV and TSV, and readSpreadsheet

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

> **Forward (Phase 1 end):** Step 1 adds the libraries through `make add` (`DEV=1` for the types), not a bare `npm install` (end council security F3).

> **Forward (Phase 2 end):** Step 1's two `make add` calls run Task 0's check. In a scratch run on 2026-12-04, `turndown@7.2.5` listed `@mixmark-io/domino` 2.2.0 (published 2024-04-06) and `turndown` 7.2.5 (2026-11-04), and `@types/turndown@5.0.6` listed itself (2025-10-26), each `ok`. Copy both lists into the commit body. A refusal stops the task as Task 1's note says.

Listing run: 2026-11-30, with `turndown` 7.2.5, `marked` 18.2.1 and Vitest 5.1.0: 12 passed, also inside Phase 1's post-council build. It consumes no code from Phases 1–2. Rerun it at Phase 3's start.

`docs/architecture.md` lists `htmlToMarkdown` and `markdownToHtml` under Phase 4. They move to Phase 3 because Anki's plain-text export writes `#html:true` fields. Phase 4's plan consumes them, with `ttsToAnki`, `ttsFromAnki` and `exportTarget`, and agrees to the move.

**Files:**
- Modify: `package.json`, `package-lock.json` (add `turndown` 7.2.5; `@types/turndown` 5.0.6 as a dev dependency)
- Create: `src/convert/html.ts`, `src/convert/html.test.ts`
- Modify: `docs/architecture.md` (the `src/convert` block)

**Interfaces:**
- Consumes: `marked` 18.2.1 (Phase 1's pin): `new Marked({ …, extensions, renderer })`, and `parse(md, { async: false })`.
- Produces, in `src/convert/html.ts`:
  - `htmlToMarkdown(html: string): string` and `markdownToHtml(md: string): string`, both in `docs/architecture.md`
  - `exportTarget(url: string): string | null`, which keeps an `https:` or relative link target and drops anything else (council S15)
  - `ttsToAnki(text: string, lang: string): string` and `ttsFromAnki(field: string): { text: string; lang: string } | null`, for Anki's speech tag (council G14)
  - `decodeEntities(text: string): string`
  - `escapeHtml(text: string): string`

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Add the library,** pinned exactly and with no install scripts: `make add PKGS="turndown@7.2.5"` and `make add DEV=1 PKGS="@types/turndown@5.0.6"`. In the browser, turndown parses the HTML with `DOMParser`, into an inert document where nothing runs or loads. Under Node it uses domino.

- [ ] **Step 2: Write the failing test,** `src/convert/html.test.ts`:

```ts
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { exportTarget, htmlToMarkdown, markdownToHtml, ttsFromAnki, ttsToAnki } from './html';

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

  it('keeps only https and relative link and image targets (S15)', () => {
    expect(markdownToHtml('[x](javascript:alert(1))')).toBe('x');
    expect(markdownToHtml('[site](https://example.org/a?b=1&c=2)')).toBe('<a href="https://example.org/a?b=1&amp;c=2">site</a>');
    expect(markdownToHtml('![a](media/a.png)')).toBe('<img src="media/a.png" alt="a">');
    expect(markdownToHtml('![a](data:image/png;base64,AAAA)')).toBe('a');
    expect(['//evil.example/x', 'http://x.org', 'a\\b', ' https://x.org/ok '].map(exportTarget)).toEqual([null, null, null, 'https://x.org/ok']);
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

describe('Anki speech tags', () => {
  it('writes a tts: text as Anki\'s tag and reads a whole-field tag back (G14)', () => {
    expect(ttsToAnki('你好', 'zh-CN')).toBe('[anki:tts lang=zh_CN]你好[/anki:tts]');
    expect(ttsFromAnki(' [anki:tts lang=zh_CN]你好[/anki:tts] ')).toEqual({ text: '你好', lang: 'zh-CN' });
    expect(ttsFromAnki('say [anki:tts lang=zh_CN]你好[/anki:tts]')).toBeNull();
  });
});
```

- [ ] **Step 3: Run it; watch it fail.** `make test ARGS=src/convert/html.test.ts`. Expected: FAIL with `Failed to resolve import "./html"`.

- [ ] **Step 4: Write the code,** `src/convert/html.ts`. Maths and `[sound:]` tags become placeholders before either converter runs, so turndown's escaping never reaches them. `$…$` is a `marked` inline extension, so code spans keep their dollar signs. Raw HTML in a side is escaped, never passed through. Links and images keep only `https:` and relative targets.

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

/** A link or image target Anki may follow: an https address, or a relative path (a media file).
 * Anything else (javascript:, data:, //host, control characters, backslashes) is dropped (council S15). */
export function exportTarget(url: string): string | null {
  const text = url.trim();
  if (text === '' || text.startsWith('//') || /[\p{Cc}\\]/u.test(text)) return null;
  if (/^[a-z][a-z\d+.-]*:/i.test(text)) return /^https:\/\//i.test(text) ? text : null;
  return text;
}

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
    link(token: Tokens.Link) {
      const text = this.parser.parseInline(token.tokens);
      const href = exportTarget(token.href);
      return href === null ? text : `<a href="${escapeHtml(href)}">${text}</a>`;
    },
    image(token: Tokens.Image) {
      const src = exportTarget(token.href);
      return src === null ? escapeHtml(token.text) : `<img src="${escapeHtml(src)}" alt="${escapeHtml(token.text)}">`;
    },
  },
});

/** A side's Markdown → Anki field HTML; one paragraph comes out without its <p>. */
export function markdownToHtml(md: string): string {
  const html = marked.parse(md, { async: false }).trim();
  const single = /^<p>([\s\S]*)<\/p>$/.exec(html);
  return single?.[1] !== undefined && !single[1].includes('<p>') ? single[1] : html;
}

const TTS_TAG = /^\[anki:tts\b([^\]]*)\]([\s\S]*?)\[\/anki:tts\]$/;

/** A `tts:` value's text as Anki's speech tag (council G14): "你好" in zh-CN → [anki:tts lang=zh_CN]你好[/anki:tts]. */
export function ttsToAnki(text: string, lang: string): string {
  return `[anki:tts lang=${lang.replace(/-/g, '_')}]${escapeHtml(text.trim())}[/anki:tts]`;
}

/** Anki's speech tag filling a whole field, as its text and BCP 47 language; null for any other field. */
export function ttsFromAnki(field: string): { text: string; lang: string } | null {
  const match = TTS_TAG.exec(field.trim());
  if (!match) return null;
  const lang = /\blang=([\w-]+)/.exec(match[1] ?? '')?.[1]?.replace(/_/g, '-') ?? '';
  return { text: decodeEntities(match[2] ?? '').trim(), lang };
}
```

- [ ] **Step 5: Update the docs.** In `docs/architecture.md`'s `src/convert` block, move these two lines from under `// Phase 4` to under `// Phase 3`, and add the speech-tag line after them:

  ```ts
  export function htmlToMarkdown(html: string): string;                   // Anki field HTML → Markdown: \(…\) → $…$, [sound:] kept
  export function markdownToHtml(md: string): string;                     // Markdown → Anki field HTML; raw HTML escaped; https or relative links only
  export function ttsToAnki(text: string, lang: string): string;          // and ttsFromAnki: [anki:tts lang=zh_CN]…[/anki:tts]
  ```

- [ ] **Step 6: Run the checks; they pass.** `make check`.

- [ ] **Step 7: Commit.** Write the message to `$(git rev-parse --git-dir)/COMMIT_MSG`:

```text
feat(convert): 🤖 turn Anki field HTML into Markdown and back

Anki's text export writes fields as HTML with MathJax maths and [sound:] tags;
decks hold Markdown with $ maths (S31). htmlToMarkdown (turndown) and
markdownToHtml (marked) keep maths and sound tags out of each converter's
escaping, keep a literal < as text, drop scripts and styles, escape raw HTML
on the way out, and keep only https and relative link targets (council S15).
ttsToAnki and ttsFromAnki write and read Anki's speech tag (council G14).
Moved from Phase 4, which consumes them. Adds turndown 7.2.5 and, as a dev
dependency, @types/turndown 5.0.6.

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
  2. **Forward:** read the Consumes lines of Task 5 (it calls them), and Phase 4's plan (it consumes `htmlToMarkdown`, `markdownToHtml`, `ttsToAnki`, `ttsFromAnki` and `exportTarget`). Rewrite now, in this plan or theirs, every listing that uses what this task changed, and name each one under `Forward:`.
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

> **Forward (Phase 1 end):** `readRows` still throws on an unclosed quote, with a line counted from the text it was given (Phase 1's Task 5 Minor; wave 4a: "Phase 3's callers must catch it"). `readAnkiText` is its first caller, and hands it the notes without the header lines, so it now catches the throw and returns the error with the file's own line; one test more (`anki-text.test.ts`: 11). `classifyValue` comes from the `src/format` barrel: Phase 2's Task 0 moves `src/render/classify.ts` to `src/format/values.ts`.

Listing run: at Phase 3's start (consumes code from Phases 1–2). On 2026-11-30 against Phase 1's post-council build:
- `paths.test.ts` 2, `anki-key.test.ts` 4, `anki-text.test.ts` 10 and `anki-sample.test.ts` 1 passed;
- `make anki-check`'s chain ran with uv and `anki` 26.9.4, on files written by Phase 1's real writer. Both sample files imported as 4 notes each, note type Basic, deck "flashcards Anki check", with no field holding an app header, and the check exited 0;
- a file whose field held `#key:Front` made the check exit 1;
- the recipe ran under macOS's make 3.81, with and without `DIR`.

Anki's own source decides what the export writes. `rslib/src/import_export/text/csv/metadata.rs` reads every leading `#` line as a header and ignores keys it doesn't know (`_ => ()`). `import.rs` builds its reader with `.comment(Some(b'#'))`, so any later row that starts with `#` is skipped. Anki should therefore pass over `#key`, `#tts` and `#directions`, and a field that starts with `#` must be quoted. `make anki-check` proves both with Anki's own import code (council Y6), so no step waits on Dan.

**Files:**
- Create:
  - `src/convert/types.ts`, `src/convert/paths.ts`, `src/convert/paths.test.ts`
  - `src/convert/anki-key.ts`, `src/convert/anki-key.test.ts`
  - `src/convert/anki-text.ts`, `src/convert/anki-text.test.ts`, `src/convert/anki-sample.test.ts`
  - `scripts/anki_check.py`
- Modify:
  - `src/convert/test-decks.ts` (add the check deck)
  - `Makefile` (`make anki-check`), `AGENTS.md` (*Commands*)
  - `docs/deck-format.md` (append the Anki section), `docs/architecture.md` (the `src/convert` block)

**Interfaces:**
- Consumes:
  - from Phase 1, `readRows(text: string, separator: string): { cells: string[][]; lines: number[] }`, which splits with Anki's quoting, trims, skips blank rows and treats no `#` row specially. It throws an `Error` whose message starts `Line N opens a quoted cell that never closes.`, N counted from the first line of the text it was given. Also `deckFromRows`, `checkRead` and `formatDirection`, and `classifyValue` (Phase 1's, in `src/format` since Phase 2's Task 0 moved it there from `src/render/classify`), all from the `src/format` barrel;
  - from Task 4, `htmlToMarkdown`, `markdownToHtml`, `ttsToAnki` and `ttsFromAnki`.
- Produces:
  - `src/convert/types.ts`:
    - `interface ImportedDeck { deck: Deck; media: Map<string, Uint8Array>; suggestedPath: string; warnings: Issue[] }`. This moves from Phase 4 to Phase 3, and gains `warnings`. Media keys are paths relative to the deck file (`media/hello.mp3`).
    - `type ImportResult = { ok: true; decks: ImportedDeck[] } | { ok: false; errors: Issue[] }`
  - `src/convert/paths.ts`:
    - `fileBase(name: string): string`. It lower-cases the name, and each run of characters other than Unicode letters and digits becomes `-`. It does not strip an extension.
    - `suggestedPath(deckName: string, format?: DeckFormat): string`
  - `src/convert/anki-key.ts` (council G2; Phase 4's `.apkg` reader consumes it):
    - `const ANKI_ID_SIDE = 'Anki ID'`
    - `interface AnkiKeyChoice { key: string[]; added?: { side: string; values: string[] }; warning?: Issue }`
    - `chooseAnkiKey(fields: string[], notes: Record<string, string>[], sortField: number, guids: readonly string[]): AnkiKeyChoice`. It picks the sort field if every note fills it in differently, else the first field that does, else a new `Anki ID` side holding the GUIDs, or the notes' numbers when there are none. The caller appends the added side.
  - `src/convert/anki-text.ts`:
    - `type AppHeaders = 'keep' | 'strip'`
    - `const ANKI_TEXT_APP_HEADERS: AppHeaders`
    - `isAnkiText(text: string): boolean`
    - `readAnkiText(text: string, fileName: string): ImportResult`. This changes from `ParseResult` in `docs/architecture.md`, because a file holds one deck per Anki deck and note type.
    - `writeAnkiText(deck: Deck, appHeaders?: AppHeaders): string`. This extends `writeAnkiText(deck)`.
  - `src/convert/test-decks.ts`, for tests: `CHECK_DECK`, `checkDeck(): Deck`.
  - `scripts/anki_check.py import-text FILE...`, and `make anki-check [DIR=<folder>]`. Phase 4 adds its own `export` and `import` commands to the same script, and its steps to the same target.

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
  '茶|tts:茶|hsk1',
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

`src/convert/anki-key.test.ts`:

```ts
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { chooseAnkiKey } from './anki-key';

const notes = (rows: [string, string][]) => rows.map(([Front, Back]) => ({ Front, Back }));

describe('chooseAnkiKey', () => {
  it('keys on the sort field when every note fills it in differently', () => {
    expect(chooseAnkiKey(['Front', 'Back'], notes([['a', 'x'], ['b', 'x']]), 0, [])).toEqual({ key: ['Front'] });
    expect(chooseAnkiKey(['Front', 'Back'], notes([['a', 'x'], ['b', 'y']]), 1, [])).toEqual({ key: ['Back'] });
  });

  it('keys homographs on the next field that is filled in and different (G2)', () => {
    expect(chooseAnkiKey(['Front', 'Back'], notes([['行', 'xíng'], ['行', 'háng']]), 0, [])).toEqual({ key: ['Back'] });
  });

  it("adds an Anki ID side from the GUIDs when no field will do, with a warning", () => {
    expect(chooseAnkiKey(['Front', 'Back'], notes([['行', 'x'], ['行', 'x']]), 0, ['g1', 'g2'])).toEqual({
      key: ['Anki ID'],
      added: { side: 'Anki ID', values: ['g1', 'g2'] },
      warning: { line: 0, message: "No field is filled in and different on every note, so the key is a new side, Anki ID, holding each note's Anki ID." },
    });
  });

  it('numbers the notes when there are no GUIDs, and avoids a field already named Anki ID', () => {
    const choice = chooseAnkiKey(['Anki ID', 'Back'], [{ 'Anki ID': '', Back: 'x' }, { 'Anki ID': '', Back: 'x' }], 0, []);
    expect(choice.key).toEqual(['Anki ID 2']);
    expect(choice.added?.values).toEqual(['1', '2']);
    expect(choice.warning?.message).toContain("holding each note's number in the file.");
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
    expect(hsk?.deck.settings.key).toEqual(['Front']);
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

  it('keys homographs on the next field that differs, and on an Anki ID side from the GUIDs when none does (G2)', () => {
    const homographs = readAnkiText('#separator:tab\n#html:false\n#notetype:Basic\n行\txíng\n行\tháng\n', 'h.txt');
    expect(homographs.ok && homographs.decks[0]?.deck.settings.key).toEqual(['Back']);
    const twins = readAnkiText('#separator:tab\n#html:false\n#guid column:1\n#notetype:Basic\ng1\t行\tx\ng2\t行\tx\n', 't.txt');
    expect(twins.ok).toBe(true);
    if (!twins.ok) return;
    const [deck] = twins.decks;
    expect(deck?.deck.settings.sides).toEqual(['Front', 'Back', 'Anki ID']);
    expect(deck?.deck.settings.key).toEqual(['Anki ID']);
    expect(deck?.deck.settings.directions).toEqual([{ prompt: 'Front', reveal: ['Back'] }]);
    expect(deck?.deck.cards.map((c) => c.values['Anki ID'])).toEqual(['g1', 'g2']);
    expect(deck?.warnings.map((w) => w.message)).toEqual([
      "No field is filled in and different on every note, so the key is a new side, Anki ID, holding each note's Anki ID.",
    ]);
  });

  it("skips rows that Anki reads as comments, but not a quoted field that opens with #", () => {
    const read = readAnkiText('#separator:tab\n#html:false\n#notetype:Basic\n# a comment\n"#tag"\tone\n', 'c.txt');
    expect(read.ok && read.decks[0]?.deck.cards.map((c) => c.values.Front)).toEqual(['#tag']);
  });

  it('refuses a note whose quoted field never closes, naming its line in the file', () => {
    expect(readAnkiText('#separator:tab\n#html:false\nhello\tworld\nbye\t"see you\n', 'open.txt')).toEqual({
      ok: false,
      errors: [{ line: 4, message: 'Line 4 opens a quoted cell that never closes.' }],
    });
  });
});

describe('writeAnkiText', () => {
  it('writes Anki headers, named columns, HTML fields, speech tags, and quotes a field that opens with #', () => {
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
        '茶\t[anki:tts lang=zh_CN]茶[/anki:tts]\thsk1',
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

// `make anki-check` sets ANKI_TEXT_OUT, and this writes the two files scripts/anki_check.py then
// imports with Anki's own code. Without it, the test only checks they differ by the app's headers.
it('writes the Anki-text files for make anki-check, when asked', () => {
  const keep = writeAnkiText(checkDeck(), 'keep');
  const strip = writeAnkiText(checkDeck(), 'strip');
  expect(keep).toContain('#key:Front\n#tts:zh-CN\n#directions:Front>Back; Back>Front\n');
  expect(strip).not.toMatch(/^#(key|tts|directions):/m);
  const dir = process.env.ANKI_TEXT_OUT;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'flashcards-keep.txt'), keep);
  writeFileSync(join(dir, 'flashcards-strip.txt'), strip);
});
```

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS=src/convert/paths.test.ts`, then the same for `anki-key.test.ts`, `anki-text.test.ts` and `anki-sample.test.ts`. Expected: each FAILs with `Failed to resolve import "./paths"` (and `"./anki-key"`, `"./anki-text"`).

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

`src/convert/anki-key.ts`:

```ts
// The key of a deck that came from Anki (council G2), shared by Anki-text import (Phase 3) and
// .apkg import (Phase 4): a deck with homographs (行 xíng, 行 háng) imports, never refused.
import type { Issue } from '../format';

export const ANKI_ID_SIDE = 'Anki ID';

export interface AnkiKeyChoice {
  key: string[];
  /** A side the caller appends to the deck, with each note's value, when no field can be the key. */
  added?: { side: string; values: string[] };
  warning?: Issue;
}

const isKey = (values: string[]) => values.every((v) => v.trim() !== '') && new Set(values).size === values.length;

/**
 * The note type's sort field if every note fills it in differently, else the first field that
 * does, else a new side, `Anki ID`, holding each note's GUID (or its number in the file).
 */
export function chooseAnkiKey(fields: string[], notes: Record<string, string>[], sortField: number, guids: readonly string[]): AnkiKeyChoice {
  const sort = fields[sortField];
  const candidates = sort === undefined ? fields : [sort, ...fields];
  const found = candidates.find((field) => isKey(notes.map((n) => n[field] ?? '')));
  if (found !== undefined) return { key: [found] };
  let side = ANKI_ID_SIDE;
  for (let n = 2; fields.includes(side); n += 1) side = `${ANKI_ID_SIDE} ${n}`;
  const fromGuids = guids.length >= notes.length;
  const what = fromGuids ? "each note's Anki ID" : "each note's number in the file";
  return {
    key: [side],
    added: { side, values: notes.map((_, i) => (fromGuids ? (guids[i] ?? '') : String(i + 1))) },
    warning: { line: 0, message: `No field is filled in and different on every note, so the key is a new side, ${side}, holding ${what}.` },
  };
}
```

`src/convert/anki-text.ts`:

```ts
// Anki's plain text (S31). Anki 2.1.55 and later write and read header lines at the top of the
// file: #separator, #html, #columns, #deck, #notetype, #tags, and "#guid / #notetype / #deck /
// #tags column:N". Anki's text import reads every leading "#" line as a header and ignores keys it
// doesn't know, and skips any later row starting with "#" as a comment; `make anki-check` imports
// this module's output with Anki's own code (scripts/anki_check.py) to prove it.
import { checkRead, classifyValue, deckFromRows, formatDirection, readRows, type Deck, type Issue } from '../format';
import { chooseAnkiKey } from './anki-key';
import { htmlToMarkdown, markdownToHtml, ttsFromAnki, ttsToAnki } from './html';
import { suggestedPath } from './paths';
import type { ImportedDeck, ImportResult } from './types';

export type AppHeaders = 'keep' | 'strip';

/** Whether Anki-text export keeps the app's #key, #tts and #directions lines. `make anki-check`
 * shows Anki 26.9.4's text import skips them, so they stay and the file reads back here whole. */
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
      if (key === 'separator') header.separator = (word && SEPARATORS[word]) ?? (value.length > 0 ? value[0] : undefined);
      else if (key === 'html') header.html = word === 'true';
      else if (key === 'tags') header.globalTags = value.trim().split(/\s+/).filter(Boolean);
      else if (key === 'columns') header.columns = value;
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

/** Empties the rows Anki skips as comments (a row that starts with an unquoted "#"), keeping lines. */
function blankComments(body: string): string {
  let quoted = false;
  return body
    .split('\n')
    .map((line) => {
      const comment = !quoted && line.startsWith('#');
      for (const ch of line) if (ch === '"') quoted = !quoted;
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

const MEDIA_FILE = /<img[^>]*\ssrc=["']?(?!https?:)[^"'\s>]+|\[sound:(?!https?:)[^\]]+\]/gi;

interface Note {
  cells: string[];
  line: number;
}

/** Anki's plain text → one deck per Anki deck and note type in the file. */
export function readAnkiText(text: string, fileName: string): ImportResult {
  const lines = text.replace(/^\uFEFF/, '').split('\n');
  const { header, count } = readHeader(lines);
  const separator = header.separator ?? '\t';
  const read = rowsOf(blankComments(lines.slice(count).join('\n')), separator, count);
  if ('error' in read) return { ok: false, errors: [read.error] };
  const notes: Note[] = read.cells.map((cells, i) => ({ cells, line: (read.lines[i] ?? 0) + count }));
  if (notes.length === 0) return { ok: false, errors: [{ line: 0, message: `${fileName} has no notes.` }] };

  const at = (note: Note, column: number | undefined) => (column === undefined ? undefined : note.cells[column - 1]);
  const roles = new Set([header.guidColumn, header.notetypeColumn, header.deckColumn, header.tagsColumn].filter((n) => n !== undefined).map((n) => n - 1));
  const labels = header.columns === undefined ? undefined : (readRows(header.columns, separator).cells[0] ?? []);
  const width = Math.max(labels?.length ?? 0, ...notes.map((n) => n.cells.length));
  const fieldColumns = Array.from({ length: width }, (_, i) => i).filter((i) => !roles.has(i));
  const fallbackDeck = header.deck || fileName.replace(/\.[^.]*$/, '');

  const groups = new Map<string, { deck: string; notetype: string; notes: Note[] }>();
  for (const note of notes) {
    const deck = at(note, header.deckColumn) || fallbackDeck;
    const notetype = at(note, header.notetypeColumn) || header.notetype || '';
    const group = groups.get(`${deck}\n${notetype}`) ?? { deck, notetype, notes: [] };
    group.notes.push(note);
    groups.set(`${deck}\n${notetype}`, group);
  }
  const notetypesPerDeck = new Map<string, number>();
  for (const g of groups.values()) notetypesPerDeck.set(g.deck, (notetypesPerDeck.get(g.deck) ?? 0) + 1);

  let ttsLang = header.tts;
  const field = (cell: string): string => {
    if (!header.html) return cell.replace(/\u00a0/g, ' ').trim();
    const tts = ttsFromAnki(cell);
    if (tts) {
      ttsLang ??= tts.lang || undefined;
      return `tts:${tts.text}`;
    }
    return htmlToMarkdown(cell);
  };

  const decks: ImportedDeck[] = [];
  const errors: Issue[] = [];
  for (const group of groups.values()) {
    const name = (notetypesPerDeck.get(group.deck) ?? 0) > 1 && group.notetype ? `${group.deck} · ${group.notetype}` : group.deck;
    const stock = STOCK_FIELDS[group.notetype] ?? [];
    // Anki pads every note to the widest note type: keep the fields up to the last one used.
    let used = stock.length;
    fieldColumns.forEach((col, k) => {
      if ((labels?.[col] ?? '').trim() !== '' || group.notes.some((n) => (n.cells[col] ?? '') !== '')) used = Math.max(used, k + 1);
    });
    const columns = fieldColumns.slice(0, used);
    const fields = columns.map((col, k) => labels?.[col]?.trim() || stock[k] || `Field ${k + 1}`);
    const values = group.notes.map((n) => columns.map((col) => field(n.cells[col] ?? '')));
    const media = group.notes.reduce((sum, n) => sum + columns.reduce((m, col) => m + ((n.cells[col] ?? '').match(MEDIA_FILE)?.length ?? 0), 0), 0);

    const warnings: Issue[] = [];
    const headerLines: Record<string, string> = { deck: name };
    const sides = [...fields];
    if (groups.size === 1 && header.key) {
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
    if (groups.size === 1 && header.directions) headerLines.directions = header.directions;
    if (ttsLang) headerLines.tts = ttsLang;

    const tagsOf = (n: Note) => [...new Set([...header.globalTags, ...(at(n, header.tagsColumn) ?? '').split(/\s+/).filter(Boolean)])];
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
      errors.push(...checked.errors.map((e) => (groups.size > 1 ? { ...e, message: `${name}: ${e.message}` } : e)));
      continue;
    }
    warnings.push(...checked.warnings, ...checked.flagged);
    if (media > 0) {
      warnings.push({ line: 0, message: `Images and sounds that name files in Anki's media folder won't show: a text export doesn't include the files (${media} found).` });
    }
    decks.push({ deck: checked.deck, media: new Map(), suggestedPath: suggestedPath(name), warnings });
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, decks };
}

/** One Anki field: quoted when it holds a tab, a line break or a quote, or opens with "#", which
 * Anki's import would read as a comment. */
function ankiCell(value: string): string {
  return /[\t\r\n"]/.test(value) || value.startsWith('#') ? `"${value.replace(/"/g, '""')}"` : value;
}

/** One side's value as an Anki field: tts: as Anki's speech tag (council G14), else Markdown as HTML. */
function ankiField(value: string, tts: string | undefined): string {
  return tts && classifyValue(value) === 'tts' ? ttsToAnki(value.trim().slice('tts:'.length), tts) : markdownToHtml(value);
}

/** A deck as Anki plain text: tab-separated HTML fields, named columns, the deck, the tags. */
export function writeAnkiText(deck: Deck, appHeaders: AppHeaders = ANKI_TEXT_APP_HEADERS): string {
  const { settings } = deck;
  const lines = [
    '#separator:tab',
    '#html:true',
    `#deck:${settings.deck.replace(/[\t\r\n]+/g, ' ').trim()}`,
    `#columns:${settings.sides.map(ankiCell).join('\t')}`,
  ];
  if (settings.tags) lines.push(`#tags column:${settings.sides.indexOf(settings.tags) + 1}`);
  if (appHeaders === 'keep') {
    lines.push(`#key:${settings.key.join(',')}`);
    if (settings.tts) lines.push(`#tts:${settings.tts}`);
    lines.push(`#directions:${settings.directions.map(formatDirection).join('; ')}`);
  }
  for (const card of deck.cards) {
    const cells = settings.sides.map((side) => (side === settings.tags ? card.tags.join(' ') : ankiField(card.values[side] ?? '', settings.tts)));
    lines.push(cells.map(ankiCell).join('\t'));
  }
  return `${lines.join('\n')}\n`;
}
```

- [ ] **Step 4: Add Anki's own check** (council Y6). `scripts/anki_check.py`:

```python
# /// script
# requires-python = ">=3.10"
# dependencies = ["anki==26.9.4"]
# ///
"""Check flashcards' Anki files against Anki's own code: the `anki` package is Anki's Rust core.

  import-text FILE...   import each Anki-text file into a fresh collection with Anki's text import,
                        print what it made, and fail if a file adds no notes or a field holds one
                        of the app's own header lines (#key:, #tts:, #directions:)

Run it through the Makefile: `make anki-check`.
"""

import os
import sys
import tempfile

from anki.collection import Collection, ImportCsvRequest

APP_HEADERS = ("#key:", "#tts:", "#directions:")


def import_text(args: list[str]) -> int:
    if not args:
        print("import-text needs at least one file", file=sys.stderr)
        return 2
    failed = False
    for path in args:
        with tempfile.TemporaryDirectory() as tmp:
            col = Collection(os.path.join(tmp, "check.anki2"))
            try:
                metadata = col.get_csv_metadata(path, None)
                col.import_csv(ImportCsvRequest(path=path, metadata=metadata))
                notes = [col.get_note(nid) for nid in col.find_notes("")]
                if not notes:
                    print(f"{path}: Anki added no notes", file=sys.stderr)
                    failed = True
                    continue
                first = notes[0]
                deck = col.decks.name(col.get_card(first.card_ids()[0]).did)
                print(f"{os.path.basename(path)}: {len(notes)} notes, note type {first.note_type()['name']}, deck {deck}")
                for note in notes:
                    for name, value in note.items():
                        if any(header in value for header in APP_HEADERS):
                            print(f"{path}: the field {name} holds an app header: {value!r}", file=sys.stderr)
                            failed = True
            finally:
                col.close()
    return 1 if failed else 0


COMMANDS = {"import-text": import_text}


def main() -> int:
    if len(sys.argv) < 2 or sys.argv[1] not in COMMANDS:
        print(__doc__, file=sys.stderr)
        return 2
    return COMMANDS[sys.argv[1]](sys.argv[2:])


if __name__ == "__main__":
    sys.exit(main())
```

In the `Makefile`, add `anki-check` to the `.PHONY` line, and put this target after the `e2e` target. The recipe lines start with a tab, and the target uses only GNU make 3.81 features:

  ```make
  anki-check: node_modules ## Check this app's Anki files with Anki's own code (the anki Python package, run by uv); DIR=<folder> keeps them
  	@dir="$(DIR)"; [ -n "$$dir" ] || dir=$$(mktemp -d); \
  	ANKI_TEXT_OUT="$$dir" $(MAKE) --no-print-directory test ARGS=src/convert/anki-sample.test.ts && \
  	uv run --quiet --script scripts/anki_check.py import-text "$$dir/flashcards-keep.txt" "$$dir/flashcards-strip.txt"
  ```

  `make check` doesn't run it, because it downloads Anki's wheel. In `AGENTS.md`, add this sentence at the end of the *Commands* paragraph: "`make anki-check` (Phase 3 on) checks this app's Anki files with Anki's own code (the `anki` Python package, run by `uv`); `make check` doesn't run it."

  Run `make anki-check`. Expected:

  ```text
  flashcards-keep.txt: 4 notes, note type Basic, deck flashcards Anki check
  flashcards-strip.txt: 4 notes, note type Basic, deck flashcards Anki check
  ```

  If the keep file fails while the strip file passes, Anki refuses the app's headers. Set `ANKI_TEXT_APP_HEADERS` to `'strip'`, and record that under *Built differently*.

- [ ] **Step 5: Update the docs.**
  1. Append to `docs/deck-format.md`:

     ```markdown
     ## Anki plain text

     The app reads the file Anki writes with **File › Export › Notes in Plain Text** (Anki 2.1.55 or
     later), and writes one that Anki imports with **File › Import**.

     | Header line | Read as |
     |---|---|
     | `#separator:` | the separator: `tab`, `comma`, `semicolon`, `space`, `pipe`, `colon`, or one character |
     | `#html:true` | fields are HTML, turned into Markdown: `<b>` → `**`, `<br>` → a line break, `\(…\)` → `$…$`, `\[…\]` → `$$…$$`, a whole-field `[anki:tts lang=zh_CN]…[/anki:tts]` → `tts:…`; `[sound:…]` kept |
     | `#columns:` | the side names, in order |
     | `#deck:`, `#deck column:N` | the deck: each Anki deck in the file becomes a deck of its own |
     | `#notetype:`, `#notetype column:N` | the note type: two note types in one Anki deck become two decks, `Deck · Note type`; Anki's stock types name their sides (`Front`, `Back`; `Text`, `Back Extra`), others are `Field 1`, `Field 2`, … |
     | `#tags column:N`, `#tags:` | each card's tags, in a side named `Tags` |
     | `#guid column:N` | each note's Anki ID, used only when no field can be the key |
     | `#key:`, `#tts:`, `#directions:` | the app's settings, when the file holds one deck |

     The key is the app's `#key:` when there is one. Otherwise it is the first field, if every note
     fills it in differently, else the first field that does, else a new side, `Anki ID`, holding
     each note's Anki ID. Homographs (行 xíng, 行 háng) still import. A row that starts with `#` after
     the header lines is a comment, as it is to Anki. Images and sounds that name files in Anki's
     media folder are kept as written, with a warning, but don't show: a text export doesn't include
     the files.

     Writing: `#separator:tab`, `#html:true`, `#deck:`, `#columns:` (the side names) and, for a deck
     with tags, `#tags column:N`; then the app's `#key:`, `#tts:` and `#directions:`, which Anki's
     import skips. Each card is one note, and each side is a field holding that side's Markdown as
     HTML (`$…$` → `\(…\)`, a line break → `<br>`, only `https:` and relative links kept), or a
     `tts:` value as Anki's speech tag. A field that starts with `#` is quoted, so Anki doesn't read
     its row as a comment. Directions don't become Anki card types in a text file: pick the note type
     in Anki's import dialog.
     ```

  2. In `docs/architecture.md`'s `src/convert` block, replace the two Phase 3 Anki lines with these, then delete the `ImportedDeck` line under `// Phase 4`:

     ```ts
     export function readAnkiText(text: string, fileName: string): ImportResult; // one deck per Anki deck and note type
     export function writeAnkiText(deck: Deck, appHeaders?: 'keep' | 'strip'): string; // ANKI_TEXT_APP_HEADERS by default
     export interface ImportedDeck { deck: Deck; media: Map<string, Uint8Array>; suggestedPath: string; warnings: Issue[] } // was Phase 4
     export type ImportResult = { ok: true; decks: ImportedDeck[] } | { ok: false; errors: Issue[] };
     export function chooseAnkiKey(fields: string[], notes: Record<string, string>[], sortField: number, guids: readonly string[]): AnkiKeyChoice; // G2, Phase 4 too
     export function suggestedPath(deckName: string, format?: DeckFormat): string; // "hsk-1-first-words.txt", via fileBase
     ```

- [ ] **Step 6: Run the checks; they pass.** `make check`.

- [ ] **Step 7: Commit.** Write the message to `$(git rev-parse --git-dir)/COMMIT_MSG`:

```text
feat(convert): 🤖 read and write Anki plain text, checked by Anki's own code

readAnkiText reads Anki's "Notes in Plain Text" export through src/format's
readRows, deckFromRows and checkRead: one deck per Anki deck and note type,
HTML fields as Markdown, speech tags as tts:, tags kept, Anki's comment rows
skipped, and a warning for media the text doesn't carry (S31). A deck whose
first field repeats is keyed by chooseAnkiKey, shared with Phase 4 (council
G2). writeAnkiText writes tab-separated HTML fields with Anki's headers,
speech tags for tts: (G14), and quotes any field that opens with "#".
scripts/anki_check.py imports both versions with Anki's own code through
`make anki-check` (council Y6); the app's headers stay
(ANKI_TEXT_APP_HEADERS = 'keep').

Failing first: Failed to resolve import "./anki-text" from "src/convert/anki-text.test.ts".

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 5
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/convert/types.ts src/convert/paths.ts src/convert/paths.test.ts src/convert/anki-key.ts \
  src/convert/anki-key.test.ts src/convert/anki-text.ts src/convert/anki-text.test.ts src/convert/anki-sample.test.ts \
  src/convert/test-decks.ts scripts/anki_check.py Makefile AGENTS.md docs/deck-format.md docs/architecture.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [ ] **Step 8: Review, look forward, close.**
  1. **Review (Tier 2):** say at dispatch, in one line: "Tier 2: two-axis code-review from <base7>." Then run Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, with Standards and Spec in two subagents, each given this task, scenario rows S31 and the spec. Fix every Critical and Important finding, each in its own commit (`fix(convert): 🤖 …`, with this task's `Plan:` trailer). Allow at most one re-review, with superpowers' `re-review-prompt.md`, and only if a fix changed behaviour beyond its finding.
  2. **Forward:** read the Consumes lines of Task 6 (`readAnkiText`, `isAnkiText`, `ImportResult`), Task 8 (`writeAnkiText`), and Phase 4's plan (it consumes `ImportedDeck`, `ImportResult`, `chooseAnkiKey`, `fileBase`, `suggestedPath`, and extends `scripts/anki_check.py` and `make anki-check`). Rewrite now, in this plan or theirs, every listing that uses what this task changed, and name each one under `Forward:`.
  3. **Docs:** fix what this task made untrue. Grep `docs/` and `README.md` for each name it added or changed, and for "not yet", "planned" and "unverified" near them. In the spec, set S31 `built`, its proof now `src/convert/anki-text.test.ts`; `make anki-check` (Anki's own import), and make sure the "Phase and task" cell of S31 names Task 5.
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

Listing run: at Phase 3's start (consumes code from Phases 1–2). On 2026-11-30 against Phase 1's post-council build: 7 passed.

**Files:**
- Create: `src/convert/import.ts`, `src/convert/import.test.ts`, `src/convert/index.ts` (the barrel)
- Modify: `docs/architecture.md` (the `src/convert` block)

**Interfaces:**
- Consumes: Phase 1's `parseDeck`, whose ok result's `flagged` issues join a deck's warnings here; Tasks 1–5's exports.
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
    decks: [
      {
        deck: read.deck,
        media: new Map(),
        suggestedPath: suggestedPath(read.deck.settings.deck, format),
        warnings: [...read.warnings, ...read.flagged],
      },
    ],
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
export { ANKI_ID_SIDE, chooseAnkiKey, type AnkiKeyChoice } from './anki-key';
export { ANKI_TEXT_APP_HEADERS, isAnkiText, readAnkiText, writeAnkiText, type AppHeaders } from './anki-text';
export { convertDeck, ConvertError, type ConvertResult } from './convert';
export { BOM, writeCsv } from './csv';
export { exportTarget, htmlToMarkdown, markdownToHtml, ttsFromAnki, ttsToAnki } from './html';
export { IMPORT_EXTENSIONS, readImport } from './import';
export { fileBase, suggestedPath } from './paths';
export { decodeUtf8, readSpreadsheet } from './spreadsheet';
export type { ImportedDeck, ImportResult } from './types';
export { cellText, columnLetter, readXlsx, SETTINGS_SHEET, writeXlsx } from './xlsx';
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
each with a suggested path and its warnings, flagged keys included (S32):
.xlsx, .csv and .tsv through readSpreadsheet, .md and table .txt through
parseDeck, and a .txt with Anki's headers through readAnkiText. A thrown
error becomes a message. src/convert/index.ts is the module's barrel.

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

> **Forward (Phase 2 start):** this task's "Save to a repo" signs in, asks `canWrite` and commits
> through `commitFiles`, and its e2e signs in with `fakeToken` and `signInAs`: all Phase 7's now
> (phase 2 Q&A item 3). Until Phase 7 the page offers "Study on this device" only. The save, its
> `importActions.test.ts` commit and conflict cases, the signed-in half of `e2e/import.spec.ts` and
> the listing for them move to Phase 7's Task 11, carried there by this phase's start council, which
> rewrites this task; S32's save part is Phase 7's.

**Tier:** 2 · **Scenarios:** S32

> **Forward (Phase 1 end):**
> - `localDeck` sets `LoadedDeck.flagged`, which Phase 2's Task 0 makes required: the flagged issues among the import's warnings (Phase 1 marks each `flag: true`), so the Library shows them as it does a pasted deck's. One test more (`importActions.test.ts`: 14).
> - A local deck's id and media key come from Phase 2's Task 0 homes: `localDeckId` (`src/github`) and `localMediaKey(deckId, path)` (`src/store`), since `mediaKey` now takes a repo only.
> - The unit test's `vi.mock('../../github')` keeps the real module under its four stand-ins: the store and `src/render/deckMedia` now take Task 0's path and id helpers from `src/github`, and a factory that returned only the four would leave them undefined.
> - The Guide's photo-prompt paragraph is quoted as Phase 1 left it (ruling R3: Paste reads the deck from the answer's code block).

> **Forward (Phase 2, Task 0a):** `ImportPanel.tsx` named its own `repoName` ("owner/repo@branch"), a
> hand-built copy that shadowed `src/github`'s `repoName` with another shape, and compared this app's
> repo by hand in one case (Task 0a spec Minor 4; end council simplicity 2). The label is now
> `repoLabel`, built on `src/github`'s `repoName`; the datalist's value is `repoName(r)`; and
> `isAppRepo` is `sameRepo(ref, APP_REPO)`, in any case, as the Library refuses this app's repo.

> **Forward (Phase 2 end):**
> - **A device deck's id takes `localDeckId`'s rule** (Phase 2 Q&A R27; the end council's security
>   F1; wave 4a's forward note: "Phase 3's `localDeck` makes ids from imported paths, which must pass
>   `isLocalName`"). `studyHere` now checks every deck's path with `isLocalName` before it keeps
>   anything, and refuses the whole import with `{ kind: 'refused', errors }` when one fails: one
>   issue per such deck, its name first, saying the rule as the Library's paste does. The page shows
>   them under "Nothing was kept on this device:", in a list named "Study errors". Without it, a
>   deck kept here under a path the rule refuses could never come back from a progress file. A path
>   from `suggestedPath` holds only letters, digits, `-` and the extension's `.`, so only a deck name
>   long enough to make it over 1,000 characters, or a Phase 4 folder path that long, can fail. One test more
>   (`importActions.test.ts`: 15).
> - **The Guide's new sentence** said Import "can also commit it to a deck repo". Until Phase 7 the
>   app writes nothing to GitHub, and the Guide says so (Dan's Phase 2 Q&A item 6), so the sentence
>   now says to study the file here or commit it by hand. Phase 7's Task 11 can add the save to it.
> - The save half of this task (`saveToRepo`, `canWrite`, `commitFiles`, the two signed-in e2e
>   tests) is still listed below for Phase 3's start council to cut to Phase 7, as the Phase 2 start
>   note says. The changes above are in the half that stays.

Listing run: at Phase 3's start (consumes code from Phases 1–2). On 2026-11-30 against Phase 1's post-council build, with `src/github` mocked in the unit test:
- `importActions.test.ts`: 13 passed;
- `e2e/import.spec.ts` on the built site: 4 of 6 passed. They covered the preview and "Study on this device" (with the Study page showing the deck ticked), the `.xlsx` row flagged, the signed-out message, and the page's lazy chunk (`ImportExportPanels-<hash>.js`) loading only when the page opens;
- the two save tests wait for Phase 2's `e2e/fake-github.ts` and sign-in page. They type-check against the signatures plan-phase-2 gave.

The tier is 2 because this task changes nothing in `src/github`. It commits through Phase 2's `commitFiles`, never replaces a file unasked, and git history keeps every version.

**Files:**
- Create:
  - `src/ui/import-export/importActions.ts`, `src/ui/import-export/importActions.test.ts`
  - `src/ui/import-export/IssueList.tsx`, `src/ui/import-export/ImportPanel.tsx`
  - `src/ui/import-export/ImportExportPage.tsx`, `src/ui/import-export/ImportExportPanels.tsx`
  - `e2e/import.spec.ts`
- Modify:
  - `src/ui/pages.tsx` (one entry)
  - `src/ui/guide/GuidePage.tsx` (the photo-prompt paragraph, council G6)
  - `docs/architecture.md` (one line for the page, council Y7)

**Interfaces:**
- Consumes:
  - Phase 1:
    - `src/store`:
      - `LoadedDeck`, whose `flagged: Issue[]` Phase 2's Task 0 makes required, `putDeck`, `getDeck`, `getMedia`, `listRepos` and `resetDb`;
      - `putMedia(key, blob)`, which refuses off-list bytes with `MediaTypeError` and stores the sniffed type;
      - `sniffMediaType(bytes: Uint8Array): MediaType | null`, the one allowlist (council S5).
    - `localDeckUrl(deckId: string, path: string): string` (`src/render/deckMedia`; `https://local.invalid/<id>/<path>`).
    - `listFiles(ref: RepoRef): Promise<RepoFile[]>`, `RateLimitError` (`resetAt: Date`) and `APP_REPO: RepoRef` (`src/github`).
    - `useAppData(): { decks; reloadDecks(): Promise<void>; … }`, `href(path)` and `PAGES`.
    - The Guide's photo-prompt paragraph, as Phase 1's ruling R3 left it.
  - Phase 2's Task 0 (one home for ids, keys and paths):
    - `localDeckId(fileName: string): string` (`src/github`), the id of a deck on this device only, `local:<fileName>`, for a name `isLocalName` takes;
    - `isLocalName(name: string): boolean` and `MAX_LOCAL_NAME` (1,000), `src/github` (Phase 2's end: Q&A R27): a `safeSegments` path of 1 to 1,000 characters with no C0 or C1 control character and no mark that turns the text's direction;
    - `localMediaKey(deckId: string, path: string): string` (`src/store`), the media key of a device-only deck's file, with `path` taken from the deck's root (`mediaKey` takes a repo only);
    - `repoName(ref): string` ("owner/repo" as written, a label) and `sameRepo(a, b): boolean` (one repo, in any case), both `src/github`.
  - Phase 2:
    - `signedIn(): string | null`, `canWrite(ref): Promise<boolean>`, `ConflictError`;
    - `commitFiles(ref, changes: FileChange[], message): Promise<{ commitSha: string; shas: Record<string, string> }>`, where `expectedSha: null` means the file must not exist yet and a string means the blob sha it must still have;
    - in `e2e/fake-github.ts`:
      - `fakeGitHub(page, repos, auth?: { login; token }): Promise<FakeGitHub>`, whose `FakeGitHub` has `commits: { owner; repo; message; paths }[]` and `file(owner, repo, path)`;
      - `fakeToken()`;
      - `signInAs(page, login, token)`, which lands on `#/library`. After it, the spec moves by hash only, since a reload forgets the token.
  - Tasks 2, 3 and 6: `convertDeck`, `ConvertError`, `writeCsv`, `readImport`, `IMPORT_EXTENSIONS`, `ImportedDeck`, `ImportResult`.
- Produces, in `src/ui/import-export/importActions.ts` (Phase 4 consumes these as they are):
  - Saving:
    - `type SaveFormat = 'table' | 'blocks' | 'csv' | 'tsv'` and `const SAVE_FORMATS`
    - `const IMPORT_CHUNK = 40` and `const IMPORT_PAUSE_MS = 60_000` (council R17)
    - `interface SaveTarget { ref: RepoRef; folder: string; format: SaveFormat }`
    - `interface SaveOptions { shown?: Record<string, string>; chunk?: number; pause?: (ms: number) => Promise<void>; onProgress?: (done: number, total: number) => void }`
    - `type SaveOutcome`, which is `{ kind: 'saved'; commitSha; paths; warnings }`, `{ kind: 'exists'; shas: Record<string, string> }`, `{ kind: 'conflict'; saved: string[] }` or `{ kind: 'limited'; resetAt: Date; saved: string[] }`
    - `class SaveError extends Error { issues: Issue[] }`
    - `deckFilePath(imported, target): string`
    - `importChanges(decks, target, expected: ReadonlyMap<string, string>): { changes: FileChange[]; warnings: Issue[] }`, with media first and off-list media left out
    - `saveToRepo(decks, target, options?: SaveOptions): Promise<SaveOutcome>`
  - Studying here:
    - `type StudyOutcome = { kind: 'studied'; decks: LoadedDeck[]; warnings: Issue[] } | { kind: 'exists'; names: string[] } | { kind: 'refused'; errors: Issue[] }`
    - `localDeck(imported: ImportedDeck, now: Date): LoadedDeck`
    - `studyHere(decks: ImportedDeck[], now: Date, replace?: boolean): Promise<StudyOutcome>`, which keeps nothing and answers `refused` when a deck's `suggestedPath` fails `isLocalName` (Phase 2 Q&A R27)
- Produces, the page:
  - `ImportExportPage`, at `#/import-export` with the label "Import / Export". It loads `ImportExportPanels` lazily (council Y4), so its code isn't on the study path.
  - `ImportPanel` and `IssueList({ issues, label })`.
  - Accessible names:
    - the "Choose a file" input;
    - an `article` named "Preview of <deck>", holding `N cards · sides: … · key: …`;
    - lists named "Import errors", "Import warnings", "Study errors", "Study warnings" and "Save warnings";
    - the buttons "Study on this device", "Replace on this device", "Save to a repo", "Commit" and "Replace";
    - the fields "Repo", "Folder" and "Save as";
    - the link "Study it".

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Write the failing tests.** `src/ui/import-export/importActions.test.ts`:

```ts
// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ImportedDeck } from '../../convert';
import { content, sampleDeck } from '../../convert/test-decks';
import { parseDeck } from '../../format';
import { getDeck, getMedia, localMediaKey, resetDb } from '../../store';
import { deckFilePath, IMPORT_PAUSE_MS, importChanges, localDeck, SaveError, saveToRepo, studyHere } from './importActions';

const github = vi.hoisted(() => {
  class ConflictError extends Error {}
  class RateLimitError extends Error {
    constructor(readonly resetAt: Date) {
      super('slow down');
    }
  }
  return { ConflictError, RateLimitError, listFiles: vi.fn(), commitFiles: vi.fn() };
});
// The real module under the four stand-ins: the store and src/render/deckMedia use its id and path
// helpers (Phase 2's Task 0), which must stay real.
vi.mock('../../github', async (importOriginal) => ({ ...(await importOriginal<typeof import('../../github')>()), ...github }));

const NOW = new Date('2026-12-01T09:30:00Z');
const REF = { owner: 'deck-owner', repo: 'decks', branch: 'main' };
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const MP3 = [0x49, 0x44, 0x33, 0x04, 0x00];

function imported(media: [string, number[]][] = [], suggestedPath = 'hsk-1-first-words.txt'): ImportedDeck {
  return { deck: sampleDeck(), media: new Map(media.map(([path, bytes]) => [path, new Uint8Array(bytes)])), suggestedPath, warnings: [] };
}

beforeEach(async () => {
  await resetDb();
  github.listFiles.mockReset().mockResolvedValue([]);
  github.commitFiles.mockReset().mockResolvedValue({ commitSha: 'c0ffee1', shas: {} });
});

describe('studyHere', () => {
  it('keeps each deck on this device under a local id (S32)', async () => {
    const deck = localDeck(imported(), NOW);
    expect(deck).toMatchObject({ id: 'local:hsk-1-first-words.txt', repo: null, path: 'hsk-1-first-words.txt', sha: null, fetchedAt: '2026-12-01T09:30:00.000Z' });
    expect(await studyHere([imported()], NOW)).toMatchObject({ kind: 'studied', warnings: [] });
    expect((await getDeck('local:hsk-1-first-words.txt'))?.deck).toEqual(sampleDeck());
  });

  it("keeps the import's flagged issues as the deck's flags, and its other warnings out of them", () => {
    const flag = { line: 5, card: 2, flag: true as const, message: 'Line 5: Card 3 repeats the key "你好" of card 1.' };
    expect(localDeck(imported(), NOW).flagged).toEqual([]);
    expect(localDeck({ ...imported(), warnings: [{ line: 0, message: 'a note' }, flag] }, NOW).flagged).toEqual([flag]);
  });

  it('asks before replacing a deck already on this device at the same path (R21)', async () => {
    await studyHere([imported()], NOW);
    expect(await studyHere([imported()], NOW)).toEqual({ kind: 'exists', names: ['HSK 1 · first words'] });
    expect(await studyHere([imported()], NOW, true)).toMatchObject({ kind: 'studied' });
  });

  it("refuses the import, keeping none of it, when a deck's path breaks localDeckId's rule (Phase 2 Q&A R27)", async () => {
    const long = imported([], `${'a'.repeat(1_000)}.txt`);
    expect(await studyHere([imported(), long], NOW)).toEqual({
      kind: 'refused',
      errors: [{ line: 0, message: expect.stringMatching(/^HSK 1 · first words: its file name, made from its name, breaks the rule for a deck kept on this device: at most 1,000 characters/) }],
    });
    expect(await getDeck('local:hsk-1-first-words.txt')).toBeUndefined();
  });

  it("stores allowlisted media, typed, under the path from the deck's root, and skips the rest (S5)", async () => {
    const result = await studyHere([imported([['media/a.png', PNG], ['media/x.html', [0x3c, 0x68]]], 'languages/chinese.txt')], NOW);
    expect(result.kind === 'studied' && result.warnings.map((w) => w.message)).toEqual([
      "media/x.html isn't a picture or sound this app keeps (PNG, JPEG, GIF, WebP, SVG, MP3, M4A, Ogg or WAV), so it was left out.",
    ]);
    const stored = await getMedia(localMediaKey('local:languages/chinese.txt', 'languages/media/a.png'));
    expect(stored?.type).toBe('image/png');
  });
});

describe('importChanges', () => {
  it('writes each deck in the chosen format into the folder, media first and beside it', () => {
    const target = { ref: REF, folder: '/chinese/', format: 'table' as const };
    expect(deckFilePath(imported(), target)).toBe('chinese/hsk-1-first-words.txt');
    const { changes } = importChanges([imported([['media/hello.mp3', MP3]])], target, new Map([['chinese/media/hello.mp3', 'abc123']]));
    expect(changes.map((c) => [c.path, c.expectedSha])).toEqual([
      ['chinese/media/hello.mp3', 'abc123'],
      ['chinese/hsk-1-first-words.txt', null],
    ]);
    const text = changes[1]?.content;
    const reread = typeof text === 'string' ? parseDeck(text, 'hsk-1-first-words.txt') : null;
    expect(reread?.ok && content(reread.deck)).toEqual(content(sampleDeck()));
  });

  it('writes CSV with the UTF-8 mark, and blocks as .md', () => {
    const [csv] = importChanges([imported()], { ref: REF, folder: '', format: 'csv' }, new Map()).changes;
    expect(csv?.path).toBe('hsk-1-first-words.csv');
    expect(typeof csv?.content === 'string' && csv.content.startsWith('\uFEFF#')).toBe(true);
    expect(importChanges([imported()], { ref: REF, folder: '', format: 'blocks' }, new Map()).changes[0]?.path).toBe('hsk-1-first-words.md');
  });

  it('leaves out media off the allowlist, and refuses two decks on one path', () => {
    const { changes, warnings } = importChanges([imported([['media/run.js', [0x61]]])], { ref: REF, folder: '', format: 'table' }, new Map());
    expect(changes.map((c) => c.path)).toEqual(['hsk-1-first-words.txt']);
    expect(warnings).toHaveLength(1);
    expect(() => importChanges([imported(), imported()], { ref: REF, folder: '', format: 'table' }, new Map())).toThrow(SaveError);
  });
});

describe('saveToRepo', () => {
  const target = { ref: REF, folder: 'chinese', format: 'table' as const };

  it('commits a new deck file once, as a file that must not exist yet (S32)', async () => {
    expect(await saveToRepo([imported()], target)).toEqual({ kind: 'saved', commitSha: 'c0ffee1', paths: ['chinese/hsk-1-first-words.txt'], warnings: [] });
    expect(github.listFiles).toHaveBeenCalledWith({ owner: 'deck-owner', repo: 'decks', branch: 'main', folder: 'chinese' });
    const [ref, changes, message] = github.commitFiles.mock.calls[0] ?? [];
    expect(ref).toEqual(REF);
    expect(changes).toEqual([expect.objectContaining({ path: 'chinese/hsk-1-first-words.txt', expectedSha: null })]);
    expect(message).toBe('flashcards: import chinese/hsk-1-first-words.txt (3 cards)');
  });

  it('stops before committing when the file is already in the repo, showing its sha', async () => {
    github.listFiles.mockResolvedValue([{ path: 'chinese/hsk-1-first-words.txt', sha: 'old5ha', size: 10 }]);
    expect(await saveToRepo([imported()], target)).toEqual({ kind: 'exists', shas: { 'chinese/hsk-1-first-words.txt': 'old5ha' } });
    expect(github.commitFiles).not.toHaveBeenCalled();
  });

  it('replaces only the version that was shown, even if the repo moved on since (R21)', async () => {
    github.listFiles.mockResolvedValue([{ path: 'chinese/hsk-1-first-words.txt', sha: 'new5ha', size: 10 }]);
    await saveToRepo([imported()], target, { shown: { 'chinese/hsk-1-first-words.txt': 'old5ha' } });
    expect(github.commitFiles.mock.calls[0]?.[1]).toEqual([expect.objectContaining({ expectedSha: 'old5ha' })]);
  });

  it('reports a conflict when the repo changed meanwhile, overwriting nothing', async () => {
    github.commitFiles.mockRejectedValue(new github.ConflictError('changed'));
    expect(await saveToRepo([imported()], target)).toEqual({ kind: 'conflict', saved: [] });
  });

  it('commits a large import in chunks, media first, pausing between commits (R17)', async () => {
    const media: [string, number[]][] = [1, 2, 3, 4, 5].map((n) => [`media/${n}.png`, PNG]);
    const pause = vi.fn(() => Promise.resolve());
    const progress: number[] = [];
    const result = await saveToRepo([imported(media)], target, { chunk: 2, pause, onProgress: (done) => progress.push(done) });
    expect(github.commitFiles.mock.calls.map((call) => [(call[1] as { path: string }[]).map((c) => c.path), call[2]])).toEqual([
      [['chinese/media/1.png', 'chinese/media/2.png'], 'flashcards: import media for chinese/hsk-1-first-words.txt (part 1 of 3)'],
      [['chinese/media/3.png', 'chinese/media/4.png'], 'flashcards: import media for chinese/hsk-1-first-words.txt (part 2 of 3)'],
      [['chinese/media/5.png', 'chinese/hsk-1-first-words.txt'], 'flashcards: import chinese/hsk-1-first-words.txt (3 cards)'],
    ]);
    expect(pause.mock.calls).toEqual([[IMPORT_PAUSE_MS], [IMPORT_PAUSE_MS]]);
    expect(progress).toEqual([2, 4, 6]);
    expect(result.kind).toBe('saved');
  });

  it('stops when GitHub asks it to slow down, saying what was saved and when to try again', async () => {
    const resetAt = new Date('2026-12-01T10:00:00Z');
    github.commitFiles.mockResolvedValueOnce({ commitSha: 'c1', shas: {} }).mockRejectedValueOnce(new github.RateLimitError(resetAt));
    const media: [string, number[]][] = [1, 2, 3].map((n) => [`media/${n}.png`, PNG]);
    expect(await saveToRepo([imported(media)], target, { chunk: 2, pause: () => Promise.resolve() })).toEqual({
      kind: 'limited',
      resetAt,
      saved: ['chinese/media/1.png', 'chinese/media/2.png'],
    });
  });

  it('names several decks in one commit message', async () => {
    await saveToRepo([imported(), imported([], 'hsk-2.txt')], target);
    expect(github.commitFiles.mock.calls[0]?.[2]).toBe('flashcards: import 2 decks (6 cards)');
  });
});
```

`e2e/import.spec.ts`:

```ts
// Import (S32): a file previews, then studies on this device only or commits to a deck repo.
import { expect, test, type Page } from '@playwright/test';
import writeXlsxFile from 'write-excel-file/universal';
import { fakeGitHub, fakeToken, signInAs } from './fake-github';

test.use({ serviceWorkers: 'block' });

const CSV = '\uFEFF#separator:Comma\n#deck:HSK sample\n#key:Hanzi\n#columns:English,Hanzi,Pinyin\nhello,你好,nǐ hǎo\nthanks,谢谢,xièxie\ntea,茶,chá\n';
const OWNER = 'deck-owner';

/** Opens Import / Export from the nav (a hash change: a reload would forget a token) and picks a file. */
async function choose(page: Page, name: string, body: string | Buffer, mimeType: string) {
  await page.getByRole('link', { name: 'Import / Export' }).click();
  await page.getByLabel('Choose a file').setInputFiles({ name, mimeType, buffer: Buffer.isBuffer(body) ? body : Buffer.from(body) });
}

test('a CSV previews, then studies on this device only (S32)', async ({ page }) => {
  await page.goto('#/study');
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

test('an .xlsx with a repeated key previews, flagged at its row', async ({ page }) => {
  const blob = await writeXlsxFile([{ sheet: 'cards', data: [['Hanzi', 'English'], ['你好', 'hello'], ['谢谢', 'thanks'], ['你好', 'hi']] }]).toBlob();
  await page.goto('#/study');
  await choose(page, 'dup.xlsx', Buffer.from(await blob.arrayBuffer()), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  await expect(page.getByRole('list', { name: 'Import warnings' })).toContainText('Row 4: Card 3 repeats the key "你好" of card 1.');
});

test('saving to a repo while signed out says to sign in first', async ({ page }) => {
  await page.goto('#/study');
  await choose(page, 'hsk-sample.csv', CSV, 'text/csv');
  await page.getByRole('button', { name: 'Save to a repo' }).click();
  await expect(page.getByText('Sign in first, then press "Save to a repo" again.')).toBeVisible();
});

test("the page's code loads only when the page opens (Y4)", async ({ page }) => {
  const scripts: string[] = [];
  page.on('request', (request) => {
    if (request.resourceType() === 'script') scripts.push(request.url());
  });
  await page.goto('#/study');
  await page.waitForLoadState('networkidle');
  expect(scripts.some((url) => /ImportExportPanels-[\w-]+\.js$/.test(url))).toBe(false);
  await page.getByRole('link', { name: 'Import / Export' }).click();
  await expect(page.getByLabel('Choose a file')).toBeVisible();
  expect(scripts.some((url) => /ImportExportPanels-[\w-]+\.js$/.test(url))).toBe(true);
});

/** Signs in with Phase 2's fake (council R12), imports the sample CSV and fills the save form. */
async function saveSample(page: Page, files: { path: string; text: string }[]) {
  const token = fakeToken();
  const fake = await fakeGitHub(page, [{ owner: OWNER, repo: 'decks', branch: 'main', private: true, files }], { login: OWNER, token });
  await page.goto('#/study');
  await signInAs(page, OWNER, token);
  await choose(page, 'hsk-sample.csv', CSV, 'text/csv');
  await page.getByRole('button', { name: 'Save to a repo' }).click();
  await page.getByLabel('Repo').fill(`${OWNER}/decks`);
  await page.getByLabel('Folder').fill('chinese');
  await page.getByLabel('Save as').selectOption('table');
  await page.getByRole('button', { name: 'Commit' }).click();
  return fake;
}

test('saving to a repo commits the deck file (S32)', async ({ page }) => {
  const fake = await saveSample(page, [{ path: 'README.md', text: '# decks\n' }]);
  await expect(page.getByText(`Saved to ${OWNER}/decks: chinese/hsk-sample.txt`)).toBeVisible();
  expect(fake.commits.at(-1)).toMatchObject({ message: 'flashcards: import chinese/hsk-sample.txt (3 cards)', paths: ['chinese/hsk-sample.txt'] });
  expect(fake.file(OWNER, 'decks', 'chinese/hsk-sample.txt')).toContain('#deck:HSK sample');
});

test('a file already in the repo is replaced only after asking', async ({ page }) => {
  const fake = await saveSample(page, [{ path: 'chinese/hsk-sample.txt', text: 'English|Hanzi\nhi|嗨\n' }]);
  await expect(page.getByText(`Already in ${OWNER}/decks: chinese/hsk-sample.txt.`)).toBeVisible();
  const before = fake.commits.length;
  await page.getByRole('button', { name: 'Replace' }).click();
  await expect(page.getByText(`Saved to ${OWNER}/decks: chinese/hsk-sample.txt`)).toBeVisible();
  expect(fake.commits.length).toBe(before + 1);
  expect(fake.file(OWNER, 'decks', 'chinese/hsk-sample.txt')).toContain('#deck:HSK sample');
});
```

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS=src/ui/import-export/importActions.test.ts`. Expected: FAIL with `Failed to resolve import "./importActions"`. Then `make e2e ARGS=e2e/import.spec.ts`. Expected: every test FAILs, timing out on the "Import / Export" link, since there is no such page yet.

- [ ] **Step 3: Write the code.** `src/ui/import-export/importActions.ts`:

```ts
// What Import does with the decks a file held (S32): study them on this device only, or commit
// them to a deck repo. Nothing is replaced unasked: a deck already on the device, or a file already
// in the repo, waits for Replace, and Replace commits only over the version that was shown.
import { convertDeck, ConvertError, writeCsv, type ImportedDeck } from '../../convert';
import type { Issue } from '../../format';
import { commitFiles, ConflictError, isLocalName, listFiles, localDeckId, MAX_LOCAL_NAME, RateLimitError, type FileChange, type RepoRef } from '../../github';
import { localDeckUrl } from '../../render/deckMedia';
import { getDeck, localMediaKey, putDeck, putMedia, sniffMediaType, type LoadedDeck } from '../../store';

export type SaveFormat = 'table' | 'blocks' | 'csv' | 'tsv';
export const SAVE_FORMATS: { format: SaveFormat; label: string }[] = [
  { format: 'table', label: 'Table (.txt)' },
  { format: 'blocks', label: 'Blocks (.md)' },
  { format: 'csv', label: 'CSV (.csv)' },
  { format: 'tsv', label: 'TSV (.tsv)' },
];
const EXTENSION: Record<SaveFormat, string> = { table: 'txt', blocks: 'md', csv: 'csv', tsv: 'tsv' };

/** At most this many files a commit, and this long between commits, so a large import stays under
 * GitHub's limit on content-creating requests (council R17). */
export const IMPORT_CHUNK = 40;
export const IMPORT_PAUSE_MS = 60_000;

export interface SaveTarget {
  ref: RepoRef;
  folder: string;
  format: SaveFormat;
}

export interface SaveOptions {
  /** Path → blob sha of the files the person was shown and chose to replace (council R21). */
  shown?: Record<string, string>;
  chunk?: number;
  pause?: (ms: number) => Promise<void>;
  onProgress?: (done: number, total: number) => void;
}

export type SaveOutcome =
  | { kind: 'saved'; commitSha: string; paths: string[]; warnings: Issue[] }
  | { kind: 'exists'; shas: Record<string, string> }
  | { kind: 'conflict'; saved: string[] }
  | { kind: 'limited'; resetAt: Date; saved: string[] };

export type StudyOutcome =
  | { kind: 'studied'; decks: LoadedDeck[]; warnings: Issue[] }
  | { kind: 'exists'; names: string[] }
  | { kind: 'refused'; errors: Issue[] };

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
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const skipped = (name: string): Issue => ({ line: 0, message: `${name} isn't a picture or sound this app keeps (PNG, JPEG, GIF, WebP, SVG, MP3, M4A, Ogg or WAV), so it was left out.` });
/** Why a deck can't be kept on this device under its path: localDeckId's rule, as the Library's paste says it. */
const badName = (imported: ImportedDeck): Issue => ({
  line: 0,
  message: `${imported.deck.settings.deck}: its file name, made from its name, breaks the rule for a deck kept on this device: at most ${MAX_LOCAL_NAME.toLocaleString('en')} characters, with no \\, control character or mark that turns the text's direction, and no empty, "." or ".." folder. Shorten its name in the file, then import it again.`,
});

/** A deck imported to this device only: id `local:<path>`, its url Phase 1's localDeckUrl, and its
 * flags the import's flagged issues (an empty or repeated key), for the Library to show. Its path
 * must pass isLocalName; studyHere checks before it calls this. */
export function localDeck(imported: ImportedDeck, now: Date): LoadedDeck {
  const path = imported.suggestedPath;
  const id = localDeckId(path);
  return {
    id,
    repo: null,
    path,
    url: localDeckUrl(id, path),
    sha: null,
    deck: imported.deck,
    flagged: imported.warnings.filter((issue) => issue.flag === true),
    fetchedAt: now.toISOString(),
  };
}

/** Keeps the decks, and their allowlisted media, on this device. A deck already there at the same
 * path is replaced only with `replace`: it may hold progress made on this device. */
export async function studyHere(decks: ImportedDeck[], now: Date, replace = false): Promise<StudyOutcome> {
  // Only a path localDeckId's rule takes, so a progress file can carry the deck's reviews back
  // (Phase 2 Q&A R27; the Phase 2 end council's security F1). Checked before anything is kept.
  const refused = decks.filter((d) => !isLocalName(d.suggestedPath));
  if (refused.length > 0) return { kind: 'refused', errors: refused.map(badName) };
  const loaded = decks.map((d) => localDeck(d, now));
  if (!replace) {
    const there = (await Promise.all(loaded.map((d) => getDeck(d.id)))).flatMap((d) => (d ? [d.deck.settings.deck] : []));
    if (there.length > 0) return { kind: 'exists', names: there };
  }
  const warnings: Issue[] = [];
  for (const [i, imported] of decks.entries()) {
    const deck = loaded[i];
    if (!deck) continue;
    for (const [rel, bytes] of imported.media) {
      const type = sniffMediaType(bytes);
      if (type === null) warnings.push(skipped(rel));
      // Keyed by the path from the deck's root, as a repo path would be: "media/x.mp3" beside
      // "languages/chinese.txt" is "languages/media/x.mp3".
      else await putMedia(localMediaKey(deck.id, join(dirname(deck.path), rel)), new Blob([bytes.slice()], { type }));
    }
    await putDeck(deck);
  }
  return { kind: 'studied', decks: loaded, warnings };
}

/** The repo path a deck is saved at: the folder, then the suggested name with the format's extension. */
export function deckFilePath(imported: ImportedDeck, target: SaveTarget): string {
  return join(target.folder, `${imported.suggestedPath.replace(/\.[^./]*$/, '')}.${EXTENSION[target.format]}`);
}

function deckText(imported: ImportedDeck, format: SaveFormat): string {
  try {
    if (format === 'csv') return writeCsv(imported.deck, ',');
    if (format === 'tsv') return writeCsv(imported.deck, '\t');
  } catch (error) {
    throw error instanceof ConvertError ? new SaveError(error.issues) : error;
  }
  const converted = convertDeck(imported.deck, format);
  if (!converted.ok) throw new SaveError(converted.errors);
  return converted.text;
}

/** The files to commit, media before their decks: each media file beside its deck, if allowlisted.
 * expectedSha is `expected`'s sha for a path being replaced, else null: the file must be new. */
export function importChanges(
  decks: ImportedDeck[],
  target: SaveTarget,
  expected: ReadonlyMap<string, string>,
): { changes: FileChange[]; warnings: Issue[] } {
  const media: FileChange[] = [];
  const files: FileChange[] = [];
  const warnings: Issue[] = [];
  for (const imported of decks) {
    const path = deckFilePath(imported, target);
    if (files.some((c) => c.path === path)) {
      throw new SaveError([{ line: 0, message: `Two decks would both be saved as ${path}; save them one at a time, or rename one.` }]);
    }
    files.push({ path, content: deckText(imported, target.format), expectedSha: expected.get(path) ?? null });
    for (const [rel, bytes] of imported.media) {
      const mediaPath = join(dirname(path), rel);
      if (sniffMediaType(bytes) === null) warnings.push(skipped(rel));
      else media.push({ path: mediaPath, content: bytes, expectedSha: expected.get(mediaPath) ?? null });
    }
  }
  return { changes: [...media, ...files], warnings };
}

function commitMessage(decks: ImportedDeck[], paths: string[], part: number, parts: number): string {
  const what = decks.length === 1 ? (paths[0] ?? '') : `${decks.length} decks`;
  if (part < parts) return `flashcards: import media for ${what} (part ${part} of ${parts})`;
  const cards = decks.reduce((n, d) => n + d.deck.cards.length, 0);
  return `flashcards: import ${what} (${cards} cards)`;
}

/**
 * Commits the decks, media first, in commits of at most `chunk` files with a pause between them.
 * A path already in the repo stops it, unless `shown` holds the sha the person saw for it.
 */
export async function saveToRepo(decks: ImportedDeck[], target: SaveTarget, options: SaveOptions = {}): Promise<SaveOutcome> {
  const { shown = {}, chunk = IMPORT_CHUNK, pause = wait, onProgress } = options;
  const folder = join(target.folder);
  const listRef: RepoRef = {
    owner: target.ref.owner,
    repo: target.ref.repo,
    ...(target.ref.branch ? { branch: target.ref.branch } : {}),
    ...(folder ? { folder } : {}),
  };
  const existing = new Map((await listFiles(listRef)).map((f) => [f.path, f.sha]));
  const { changes, warnings } = importChanges(decks, target, new Map(Object.entries(shown)));
  const taken = changes.filter((c) => existing.has(c.path) && shown[c.path] === undefined);
  if (taken.length > 0) return { kind: 'exists', shas: Object.fromEntries(taken.map((c) => [c.path, existing.get(c.path) ?? ''])) };

  const deckPaths = decks.map((d) => deckFilePath(d, target));
  const parts = Math.max(1, Math.ceil(changes.length / chunk));
  const saved: string[] = [];
  let commitSha = '';
  try {
    for (let part = 1; part <= parts; part += 1) {
      if (part > 1) await pause(IMPORT_PAUSE_MS);
      const slice = changes.slice((part - 1) * chunk, part * chunk);
      ({ commitSha } = await commitFiles(target.ref, slice, commitMessage(decks, deckPaths, part, parts)));
      saved.push(...slice.map((c) => c.path));
      onProgress?.(saved.length, changes.length);
    }
  } catch (error) {
    if (error instanceof ConflictError) return { kind: 'conflict', saved };
    if (error instanceof RateLimitError) return { kind: 'limited', resetAt: error.resetAt, saved };
    throw error;
  }
  return { kind: 'saved', commitSha, paths: saved, warnings };
}
```

`src/ui/import-export/IssueList.tsx`:

```tsx
import type { Issue } from '../../format';

/** Issues as a list. Their messages already say where ("Line 7: …", "Row 7: …"), or need no place. */
export function IssueList({ issues, label }: { issues: Issue[]; label: string }) {
  if (issues.length === 0) return null;
  return (
    <ul className="issues" aria-label={label}>
      {issues.map((issue, i) => (
        <li key={i}>{issue.message}</li>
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
import { APP_REPO, canWrite, repoName, sameRepo, signedIn, type RepoRef } from '../../github';
import { listRepos } from '../../store';
import { useAppData } from '../AppData';
import { href } from '../router';
import { SAVE_FORMATS, SaveError, saveToRepo, studyHere, type SaveFormat, type SaveOutcome, type StudyOutcome } from './importActions';
import { IssueList } from './IssueList';

const PREVIEW_CARDS = 5;
// This app's own repo: its decks are bundled with the site, so imports aren't saved there.
const isAppRepo = (ref: RepoRef) => sameRepo(ref, APP_REPO);
const short = (text: string) => (text.length > 80 ? `${text.slice(0, 79)}…` : text);
const saved = (paths: string[]) => (paths.length > 0 ? ` after saving ${paths.length} files` : '');
// "owner/repo@branch", a label for people: src/github's repoName and the branch (Phase 2, Task 0a).
const repoLabel = (ref: RepoRef) => `${repoName(ref)}${ref.branch ? `@${ref.branch}` : ''}`;

export function ImportPanel() {
  const { reloadDecks } = useAppData();
  const [fileName, setFileName] = useState('');
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [studied, setStudied] = useState<StudyOutcome | null>(null);
  const [saving, setSaving] = useState(false);
  const [known, setKnown] = useState<RepoRef[]>([]);
  const [repoText, setRepoText] = useState('');
  const [savedTo, setSavedTo] = useState<RepoRef | null>(null);
  const [folder, setFolder] = useState('');
  const [format, setFormat] = useState<SaveFormat>('table');
  const [outcome, setOutcome] = useState<SaveOutcome | null>(null);
  const [progress, setProgress] = useState('');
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

  async function study(replace: boolean) {
    if (!result?.ok) return;
    const done = await studyHere(result.decks, new Date(), replace);
    setStudied(done);
    if (done.kind === 'studied') await reloadDecks();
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

  async function save(shown?: Record<string, string>) {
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
      setOutcome(
        await saveToRepo(result.decks, { ref, folder, format }, {
          ...(shown ? { shown } : {}),
          onProgress: (done, total) => setProgress(`Committed ${done} of ${total} files…`),
        }),
      );
    } catch (error) {
      setOutcome(null);
      setProblem(error instanceof SaveError ? error.message : `Saving failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setBusy(false);
      setProgress('');
    }
  }

  const where = savedTo ? repoLabel(savedTo) : 'the repo';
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
          <IssueList issues={result.errors} label="Import errors" />
        </>
      )}
      {result?.ok && (
        <>
          {result.decks.map(({ deck, warnings }, index) => (
            <article key={index} className="import-preview" aria-label={`Preview of ${deck.settings.deck}`}>
              <h3>{deck.settings.deck}</h3>
              <p>
                {deck.cards.length} cards · sides: {deck.settings.sides.join(', ')} · key: {deck.settings.key.join(', ')}
              </p>
              <IssueList issues={warnings} label="Import warnings" />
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
            <button type="button" onClick={() => void study(false)} disabled={busy}>
              Study on this device
            </button>
            <button type="button" onClick={() => void openSave()} disabled={busy}>
              Save to a repo
            </button>
          </div>
          {studied?.kind === 'exists' && (
            <p role="alert">
              Already on this device: {studied.names.join(', ')}. Replacing keeps the progress made on this device for cards with
              the same key.{' '}
              <button type="button" onClick={() => void study(true)} disabled={busy}>
                Replace on this device
              </button>
            </p>
          )}
          {studied?.kind === 'refused' && (
            <>
              <p role="alert">Nothing was kept on this device:</p>
              <IssueList issues={studied.errors} label="Study errors" />
            </>
          )}
          {studied?.kind === 'studied' && (
            <>
              <p role="status">
                On this device now: {studied.decks.map((d) => d.deck.settings.deck).join(', ')}.{' '}
                <a href={href(`/study?deck=${encodeURIComponent(studied.decks[0]?.id ?? '')}`)}>Study it</a>
              </p>
              <IssueList issues={studied.warnings} label="Study warnings" />
            </>
          )}
          {saving && (
            <form
              className="import-save"
              onSubmit={(event) => {
                event.preventDefault();
                void save();
              }}
            >
              <label>
                Repo
                <input value={repoText} onChange={(e) => setRepoText(e.target.value)} list="import-repos" placeholder="owner/repo" />
              </label>
              <datalist id="import-repos">
                {known.map((r) => (
                  <option key={repoLabel(r)} value={repoName(r)} />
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
          {progress && <p role="status">{progress}</p>}
          {outcome?.kind === 'exists' && (
            <p role="alert">
              Already in {where}: {Object.keys(outcome.shas).join(', ')}.{' '}
              <button type="button" onClick={() => void save(outcome.shas)} disabled={busy}>
                Replace
              </button>
            </p>
          )}
          {outcome?.kind === 'conflict' && (
            <p role="alert">The repo changed while saving, so nothing was overwritten{saved(outcome.saved)}. Commit again to retry.</p>
          )}
          {outcome?.kind === 'limited' && (
            <p role="alert">
              GitHub asked this app to slow down{saved(outcome.saved)}. Try again after {outcome.resetAt.toLocaleTimeString()}.
            </p>
          )}
          {outcome?.kind === 'saved' && (
            <>
              <p role="status">
                Saved to {where}: {outcome.paths.join(', ')} (commit {outcome.commitSha.slice(0, 7)}). Add the repo in the{' '}
                <a href={href('/library')}>Library</a>, or refresh it there, to study the deck from it.
              </p>
              <IssueList issues={outcome.warnings} label="Save warnings" />
            </>
          )}
        </>
      )}
      {problem && <p role="alert">{problem}</p>}
    </div>
  );
}
```

`src/ui/import-export/ImportExportPage.tsx`:

```tsx
import { lazy, Suspense } from 'react';

// The panels pull in the spreadsheet libraries, turndown and (Phase 4) the .apkg code, so they
// load only when this page opens, never on the study path (council Y4).
const Panels = lazy(() => import('./ImportExportPanels'));

export function ImportExportPage() {
  return (
    <div className="page import-export">
      <h1>Import / Export</h1>
      <Suspense fallback={<p role="status">Loading…</p>}>
        <Panels />
      </Suspense>
    </div>
  );
}
```

`src/ui/import-export/ImportExportPanels.tsx` (Task 8 adds the export section):

```tsx
import { ImportPanel } from './ImportPanel';

/** The page's body, loaded lazily by ImportExportPage. Task 8 adds the export section. */
export default function ImportExportPanels() {
  return (
    <section aria-labelledby="import-heading">
      <h2 id="import-heading">Import</h2>
      <ImportPanel />
    </section>
  );
}
```

In `src/ui/pages.tsx`, import the page with the other page imports, and add its entry to `PAGES` after the Library's. The page module is small, and its panels load lazily:

```tsx
import { ImportExportPage } from './import-export/ImportExportPage';
```

```tsx
  { path: '/import-export', label: 'Import / Export', nav: true, Component: ImportExportPage },
```

In `src/ui/guide/GuidePage.tsx` (council G6, unconditional), the paragraph above the photo prompt reads, as Phase 1 left it (ruling R3): "Take a photo of a vocabulary sheet. Paste this prompt, with the photo, into an AI chat. Paste its answer into the Library's "Paste a deck" box to study it on this device: a sentence before or after its code block is fine, as the deck is read from the block. Or save the block's text as a .txt file in your deck repo and refresh the Library. The app itself never sends anything to an AI." Its second-to-last sentence, "Or save the block's text as a .txt file in your deck repo and refresh the Library.", becomes: "Or save the block's text as a `.txt` file and open it in <a href={href('/import-export')}>Import / Export</a> to study it on this device, or commit it to your deck repo yourself and refresh the Library." Until Phase 7 the app writes nothing to GitHub, as the Guide's *Review and your progress* says (Dan's Phase 2 Q&A item 6). The Paste sentence stays as it is. `href` is already imported from `'../router'`. Update Phase 1's `e2e/guide.spec.ts` if it pins the old sentence (at Phase 1's end it pins only the prompt's first words).

- [ ] **Step 4: Update the docs.** In `docs/architecture.md`, add one line after the `src/convert` block (council Y7: UI-internal modules get a line, not their internals):

  ```markdown
  `src/ui/import-export` (Phase 3): the Import / Export page at `#/import-export`, its panels loaded lazily; `importActions.ts` studies imports on the device or commits them (`studyHere`, `saveToRepo`), and `exportFormats.ts`'s `EXPORT_OPTIONS` lists the export formats, which Phase 4 extends.
  ```

- [ ] **Step 5: Run the checks; they pass.** `make check`.

- [ ] **Step 6: Commit.** Write the message to `$(git rev-parse --git-dir)/COMMIT_MSG`:

```text
feat(ui): 🤖 Import previews a file, then studies it here or commits it

The Import / Export page (#/import-export, its panels loaded lazily, council
Y4) reads any file readImport knows and previews each deck: card count,
sides, key, warnings and first five cards as plain text (S32). "Study on this
device" keeps the decks and their allowlisted media (council S5) on the
device, asking before it replaces a deck at the same path, and keeps none
when a deck's path breaks localDeckId's rule (Phase 2 Q&A R27). "Save to a repo"
commits through commitFiles, media first, in chunks of 40 files a minute
apart (R17). A file already in the repo waits for Replace, which commits only
over the version shown (R21). The Guide's photo prompt points here (G6).

Failing first: Failed to resolve import "./importActions" from "src/ui/import-export/importActions.test.ts".

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 7
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/ui/import-export/importActions.ts src/ui/import-export/importActions.test.ts \
  src/ui/import-export/IssueList.tsx src/ui/import-export/ImportPanel.tsx src/ui/import-export/ImportExportPage.tsx \
  src/ui/import-export/ImportExportPanels.tsx src/ui/pages.tsx src/ui/guide/GuidePage.tsx e2e/import.spec.ts docs/architecture.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

  Add `e2e/guide.spec.ts` to `git add` if Step 3 changed it.

- [ ] **Step 7: Review, look forward, close.**
  1. **Review (Tier 2):** say at dispatch, in one line: "Tier 2: two-axis code-review from <base7>." Then run Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, with Standards and Spec in two subagents, each given this task, scenario rows S32 and the spec. Fix every Critical and Important finding, each in its own commit (`fix(ui): 🤖 …`, with this task's `Plan:` trailer). Allow at most one re-review, with superpowers' `re-review-prompt.md`, and only if a fix changed behaviour beyond its finding.
  2. **Forward:** read the Consumes lines of Task 8 (`IssueList`, the panels), Task 9 (the page's labels), Phase 4's plan (it consumes `studyHere`, `saveToRepo`, `importChanges`, `StudyOutcome`, `SaveOutcome` and the accessible names above), and Phase 5's plan if its editor reuses `saveToRepo`. Rewrite now, in this plan or theirs, every listing that uses what this task changed, and name each one under `Forward:`.
  3. **Docs:** fix what this task made untrue. Grep `docs/` and `README.md` for each name it added or changed, and for "not yet", "planned" and "unverified" near them. In the spec, set S32 `built`, and make sure the "Phase and task" cell of S32 names Task 7.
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

> **Forward (Phase 2 start):** Phase 2's Task 8a no longer keeps per-deck summaries (Phase 2 start
> council, simplicity 3; spec S67): `useAppData().decks` stays Phase 1's `LoadedDeck[]`, with every
> card, and there is no `DeckSummary`, `listDeckSummaries` or `useAppData().loadDecks`. So the
> Forward (Phase 1 end) note below no longer holds: `ExportPanel` takes the ticked decks, whole,
> straight from `useAppData().decks`, with no `loadDecks` call or loading state. Phase 3's start
> council rewrites the listing.

> **Forward (Phase 2, Task 6's close):** Phase 2's review log escapes a field whose first character
> other than white space is `=`, `+`, `-`, `@` or `"`, since a spreadsheet drops a leading `"` text
> qualifier before it decides a cell is a formula (LibreOffice ran `"=1+1"`; Task 6's standards
> review, I1). `formulaWarnings` now warns on the same signs (`/^\s*[=+\-@"]/`), and its message and
> test say so; the sample deck still has one such value. Task 3's `docs/deck-format.md` sentence
> follows. Not run here: Phase 3's listing run at its start does.

**Tier:** 2 · **Scenarios:** S29, S30, S31

> **Forward (Phase 1 end):** Phase 2's Task 8a keeps only per-deck summaries in `useAppData().decks` (`DeckSummary`: `name`, no `deck`) and loads whole decks with `useAppData().loadDecks(ids)`, bundled ones from memory (Phase 1's ruling R6). So `ExportPanel` lists the summaries, names each deck by `name`, loads the ticked decks whole for an option's `Settings` (Phase 4's card type picker reads their directions), and loads them again when Export is pressed, so a file holds the decks as they are then. The test fixture sets `LoadedDeck.flagged`, required since Phase 2's Task 0.

> **Forward (Phase 2 end):**
> - **The deck list is `useAppData().decks`, whole.** The Phase 2 start note above asked the start
>   council to rewrite `ExportPanel` without `DeckSummary` and `loadDecks`; the listing below is that
>   rewrite. The ticked decks are the list's decks whose ids are ticked, in the list's order, so the
>   option's `Settings` and the files both get them as they are when Export is pressed, and a deck
>   removed meanwhile drops out. A deck is named by `deck.settings.deck`, and its repo by
>   `src/github`'s `repoName` (Phase 2's Task 0a: no hand-built copy). There is no effect and no
>   loading state. The Forward (Phase 1 end) note above no longer holds.
> - **Downloads go through `src/ui/download.ts`** (the end council's simplicity 5). `ExportPanel`
>   already saved each file with Phase 2's `downloadBlob`, which revokes its URL after 40 s for iOS
>   Safari (Phase 2's final review, spec F2). The listing's own `textBlob` would have been a sixth
>   copy of a text Blob builder (Phase 2's progress code holds the others), so it moves into
>   `download.ts` beside `downloadBlob`, with a test in `download.test.ts`. The progress code's
>   copies stay on Phase 2's phase-end row "Task 14 (standards M6)".

Listing run: at Phase 3's start (consumes code from Phases 1–2). On 2026-11-30 against Phase 1's post-council build, with Phase 2's `downloadBlob` stood in: `exportFormats.test.ts` 10 passed, and `e2e/export.spec.ts` passed 3 on the built site. On 2026-12-04, `textBlob` and its test ran in a scratch clone of `phase-2`: the test failed first with `TypeError: textBlob is not a function`, then passed under jsdom.

**Files:**
- Create: `src/ui/import-export/exportFormats.ts`, `src/ui/import-export/exportFormats.test.ts`, `src/ui/import-export/ExportPanel.tsx`, `e2e/export.spec.ts`
- Modify: `src/ui/import-export/ImportExportPanels.tsx` (the export section), `src/ui/download.ts` and `src/ui/download.test.ts` (`textBlob`)

**Interfaces:**
- Consumes:
  - Phase 1's `LoadedDeck`, and `useAppData().decks: LoadedDeck[]`: every deck on the device, whole, with its cards (Phase 2 built no summaries: its start council's simplicity 3, spec S67);
  - Phase 2's `downloadBlob(name: string, blob: Blob): void` (`src/ui/download.ts`, council Y11), which revokes its URL after 40 s, and `download.test.ts`, whose one import line is `import { downloadBlob } from './download';`;
  - `repoName(ref): string` (`src/github`, Phase 2's Task 0a);
  - `convertDeck`, `ConvertError`, `writeCsv`, `writeXlsx`, `writeAnkiText`, `fileBase` and `readImport`;
  - Task 7's `IssueList` and panels.
- Produces, in `src/ui/download.ts`: `textBlob(text: string, type: string): Blob`, the text in UTF-8 with `;charset=utf-8` on its type.
- Produces, in `src/ui/import-export/exportFormats.ts` (Phase 4 appends its `.apkg` entry, with a direction picker as its `Settings`, council G4):
  - `interface ExportFile { name: string; blob: Blob; warnings?: Issue[] }`
  - `interface ExportSettingsProps { decks: LoadedDeck[]; value: unknown; onChange: (value: unknown) => void }`
  - `interface ExportOption { id: string; label: string; hint?: string; Settings?: (props: ExportSettingsProps) => JSX.Element; build(decks: LoadedDeck[], settings?: unknown): Promise<ExportFile[]> }`
  - `class ExportError extends Error { issues: Issue[] }`
  - `formulaWarnings(deck: Deck): Issue[]` (council S14)
  - `exportNames(decks: LoadedDeck[], extension: string): string[]`
  - `const EXPORT_OPTIONS: ExportOption[]`, with ids `table`, `blocks`, `csv`, `tsv`, `xlsx` and `anki-text`
- Produces, the page's accessible names:
  - a checkbox per deck, named `<deck> (<owner/repo | this device>)`;
  - the "Format" select, whose option values are the ids;
  - `#export-hint`, with the chosen option's `Settings` under it;
  - the "Export" button;
  - lists named "Export errors" and "Export notes".

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Write the failing tests.** `src/ui/import-export/exportFormats.test.ts`:

```ts
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { readImport } from '../../convert';
import { content, sampleDeck } from '../../convert/test-decks';
import type { LoadedDeck } from '../../store';
import { EXPORT_OPTIONS, exportNames, formulaWarnings } from './exportFormats';

const loaded = (name = 'HSK 1 · first words'): LoadedDeck => {
  const deck = sampleDeck();
  return { id: `local:${name}`, repo: null, path: 'x.txt', url: 'https://example.org/x.txt', sha: null, fetchedAt: '2026-12-01T00:00:00Z', flagged: [], deck: { ...deck, settings: { ...deck.settings, deck: name } } };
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

describe('formulaWarnings', () => {
  it('warns about CSV and TSV values Excel would read as formulas, and changes none (S14)', async () => {
    expect(formulaWarnings(loaded().deck)).toEqual([
      { line: 0, message: '1 value starts with =, +, -, @ or " (after any white space), which a spreadsheet may read as a formula when it opens this file. To edit in Excel, export .xlsx instead.' },
    ]);
    const [csv] = (await EXPORT_OPTIONS.find((o) => o.id === 'csv')?.build([loaded()])) ?? [];
    expect(csv?.warnings).toEqual(formulaWarnings(loaded().deck));
    expect(await csv?.blob.text()).toContain('=SUM(A1:A3) @dataclass');
    const [xlsx] = (await EXPORT_OPTIONS.find((o) => o.id === 'xlsx')?.build([loaded()])) ?? [];
    expect(xlsx?.warnings).toBeUndefined();
  });
});

describe('exportNames', () => {
  it('gives decks that share a name their own file names', () => {
    expect(exportNames([loaded('Verbs'), loaded('verbs'), loaded('Nouns')], 'csv')).toEqual(['verbs.csv', 'verbs-2.csv', 'nouns.csv']);
  });
});
```

In `src/ui/download.test.ts`, the import line becomes `import { downloadBlob, textBlob } from './download';`, and this goes at the end of the file:

```ts
describe('textBlob', () => {
  it('holds the text in UTF-8, its type naming the charset, a byte-order mark kept', async () => {
    const blob = textBlob('\uFEFF你好', 'text/csv');
    expect(blob.type).toBe('text/csv;charset=utf-8');
    expect([...new Uint8Array(await blob.arrayBuffer())]).toEqual([0xef, 0xbb, 0xbf, 0xe4, 0xbd, 0xa0, 0xe5, 0xa5, 0xbd]);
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

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS=src/ui/import-export/exportFormats.test.ts`. Expected: FAIL with `Failed to resolve import "./exportFormats"`. Then `make test ARGS=src/ui/download.test.ts`. Expected: the new test FAILs with `TypeError: textBlob is not a function`, and `downloadBlob`'s still passes. Then `make e2e ARGS=e2e/export.spec.ts`. Expected: FAIL, timing out on `getByRole('checkbox', { name: /^HSK sample/ })`, since there's no export section yet.

- [ ] **Step 3: Write the code.** `src/ui/import-export/exportFormats.ts`:

```ts
// The formats Export offers, one entry each (spec, The editor, import and export › Export).
// Phase 4 appends the .apkg entry; ExportPanel needs no change for it.
import type { JSX } from 'react';
import { convertDeck, ConvertError, fileBase, writeAnkiText, writeCsv, writeXlsx } from '../../convert';
import type { Deck, DeckFormat, Issue } from '../../format';
import type { LoadedDeck } from '../../store';
import { textBlob } from '../download';

export interface ExportFile {
  name: string;
  blob: Blob;
  warnings?: Issue[];
}

export interface ExportSettingsProps {
  decks: LoadedDeck[];
  value: unknown;
  onChange: (value: unknown) => void;
}

export interface ExportOption {
  id: string;
  label: string;
  hint?: string;
  /** Option-specific choices, drawn under the hint; Phase 4's .apkg direction picker (council G4). */
  Settings?: (props: ExportSettingsProps) => JSX.Element;
  build(decks: LoadedDeck[], settings?: unknown): Promise<ExportFile[]>;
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

/**
 * Values a spreadsheet may read as a formula in a CSV or TSV (council S14): a warning, never a rewrite.
 * The signs are those Phase 2's review log escapes: =, +, -, @ or " as the first character other than
 * white space (a spreadsheet drops a leading " before it looks; Phase 2's Task 6 review).
 */
export function formulaWarnings(deck: Deck): Issue[] {
  const count = deck.cards.reduce((n, card) => n + Object.values(card.values).filter((v) => /^\s*[=+\-@"]/.test(v)).length, 0);
  if (count === 0) return [];
  const values = count === 1 ? '1 value starts' : `${count} values start`;
  return [{ line: 0, message: `${values} with =, +, -, @ or " (after any white space), which a spreadsheet may read as a formula when it opens this file. To edit in Excel, export .xlsx instead.` }];
}

function perDeck(extension: string, make: (d: LoadedDeck) => Blob | Promise<Blob>, warn?: (deck: Deck) => Issue[]) {
  return async (decks: LoadedDeck[]): Promise<ExportFile[]> => {
    const names = exportNames(decks, extension);
    return Promise.all(
      decks.map(async (d, i) => {
        const warnings = warn?.(d.deck) ?? [];
        return { name: names[i] ?? '', blob: await make(d), ...(warnings.length > 0 ? { warnings } : {}) };
      }),
    );
  };
}

function inFormat(d: LoadedDeck, to: DeckFormat): string {
  const converted = convertDeck(d.deck, to);
  if (!converted.ok) throw new ExportError(converted.errors.map((e) => ({ ...e, message: `${d.deck.settings.deck}: ${e.message}` })));
  return converted.text;
}

function csv(d: LoadedDeck, separator: ',' | '\t'): string {
  try {
    return writeCsv(d.deck, separator);
  } catch (error) {
    if (error instanceof ConvertError) throw new ExportError(error.issues.map((e) => ({ ...e, message: `${d.deck.settings.deck}: ${e.message}` })));
    throw error;
  }
}

export const EXPORT_OPTIONS: ExportOption[] = [
  { id: 'table', label: 'Table (.txt)', build: perDeck('txt', (d) => textBlob(inFormat(d, 'table'), 'text/plain')) },
  { id: 'blocks', label: 'Blocks (.md)', build: perDeck('md', (d) => textBlob(inFormat(d, 'blocks'), 'text/markdown')) },
  {
    id: 'csv',
    label: 'CSV (.csv)',
    hint: 'For scripts and spreadsheets. To edit in Excel, choose .xlsx: Excel reads a CSV value that starts with = as a formula.',
    build: perDeck('csv', (d) => textBlob(csv(d, ','), 'text/csv'), formulaWarnings),
  },
  {
    id: 'tsv',
    label: 'TSV (.tsv)',
    build: perDeck('tsv', (d) => textBlob(csv(d, '\t'), 'text/tab-separated-values'), formulaWarnings),
  },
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

In `src/ui/download.ts`, add after `downloadBlob`, a blank line between them:

```ts
/** Text as a file's Blob, in UTF-8, its type naming the charset: what every text download saves. */
export function textBlob(text: string, type: string): Blob {
  return new Blob([text], { type: `${type};charset=utf-8` });
}
```

`src/ui/import-export/ExportPanel.tsx`:

```tsx
// Export: any deck, or several, in any format; one file per deck (Phase 4's .apkg: one for all).
// downloadBlob is Phase 2's (src/ui/download.ts). The decks are useAppData's, whole, so the option's
// Settings and the files both get the ticked decks as they are when Export is pressed.
import { useState } from 'react';
import type { Issue } from '../../format';
import { repoName } from '../../github';
import { useAppData } from '../AppData';
import { downloadBlob } from '../download';
import { EXPORT_OPTIONS, ExportError } from './exportFormats';
import { IssueList } from './IssueList';

const issuesOf = (error: unknown): Issue[] =>
  error instanceof ExportError ? error.issues : [{ line: 0, message: error instanceof Error ? error.message : String(error) }];

export function ExportPanel() {
  const { decks } = useAppData();
  const [chosen, setChosen] = useState<string[]>([]);
  const [formatId, setFormatId] = useState(EXPORT_OPTIONS[0]?.id ?? '');
  const [issues, setIssues] = useState<Issue[]>([]);
  const [notes, setNotes] = useState<Issue[]>([]);
  const [busy, setBusy] = useState(false);
  const [settings, setSettings] = useState<unknown>(undefined);
  const option = EXPORT_OPTIONS.find((o) => o.id === formatId);
  // The ticked decks in the list's order, so files come out in the order the decks are listed; a deck
  // removed meanwhile drops out.
  const picked = decks.filter((d) => chosen.includes(d.id));

  function toggle(id: string) {
    setChosen((ids) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]));
    setSettings(undefined);
  }

  async function run() {
    if (!option || picked.length === 0) return;
    setBusy(true);
    setIssues([]);
    setNotes([]);
    try {
      const files = await option.build(picked, settings);
      for (const file of files) downloadBlob(file.name, file.blob);
      setNotes(files.flatMap((f) => (f.warnings ?? []).map((w) => ({ line: 0, message: `${f.name}: ${w.message}` }))));
    } catch (error) {
      setIssues(issuesOf(error));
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
            <input type="checkbox" checked={chosen.includes(d.id)} onChange={() => toggle(d.id)} />
            {d.deck.settings.deck} <span className="source">({d.repo ? repoName(d.repo) : 'this device'})</span>
          </label>
        ))}
      </fieldset>
      <label>
        Format
        <select
          value={formatId}
          onChange={(e) => {
            setFormatId(e.target.value);
            setSettings(undefined);
          }}
          aria-describedby="export-hint"
        >
          {EXPORT_OPTIONS.map((o) => (
            <option key={o.id} value={o.id}>{o.label}</option>
          ))}
        </select>
      </label>
      <p id="export-hint" className="hint">{option?.hint ?? ''}</p>
      {option?.Settings && <option.Settings decks={picked} value={settings} onChange={setSettings} />}
      <button type="button" onClick={() => void run()} disabled={busy || picked.length === 0}>
        Export
      </button>
      <IssueList issues={issues} label="Export errors" />
      <IssueList issues={notes} label="Export notes" />
    </div>
  );
}
```

`src/ui/import-export/ImportExportPanels.tsx`, now with both sections:

```tsx
import { ExportPanel } from './ExportPanel';
import { ImportPanel } from './ImportPanel';

/** The page's body, loaded lazily by ImportExportPage. */
export default function ImportExportPanels() {
  return (
    <>
      <section aria-labelledby="import-heading">
        <h2 id="import-heading">Import</h2>
        <ImportPanel />
      </section>
      <section aria-labelledby="export-heading">
        <h2 id="export-heading">Export</h2>
        <ExportPanel />
      </section>
    </>
  );
}
```

- [ ] **Step 4: Run the checks; they pass.** `make check`.

- [ ] **Step 5: Commit.** Write the message to `$(git rev-parse --git-dir)/COMMIT_MSG`:

```text
feat(ui): 🤖 Export decks as table, blocks, CSV, TSV, .xlsx or Anki text

The export section ticks any decks on the device, picks a format from
EXPORT_OPTIONS and downloads one file per deck with Phase 2's downloadBlob
(S29, S30, S31). Table and blocks go through convertDeck's read-back check;
CSV and TSV start with the UTF-8 mark and warn about values Excel would read
as formulas (council S14); Anki text downloads as <name>.anki.txt. An option
may carry a hint and a Settings component, and a file its warnings, for
Phase 4's .apkg entry (council G4). The decks are useAppData's, whole, and
textBlob joins downloadBlob in src/ui/download.ts, so the export keeps no
Blob builder of its own (the Phase 2 end council's simplicity 5).

Failing first: Failed to resolve import "./exportFormats" from "src/ui/import-export/exportFormats.test.ts".

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 8
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/ui/import-export/exportFormats.ts src/ui/import-export/exportFormats.test.ts \
  src/ui/import-export/ExportPanel.tsx src/ui/import-export/ImportExportPanels.tsx e2e/export.spec.ts \
  src/ui/download.ts src/ui/download.test.ts
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [ ] **Step 6: Review, look forward, close.**
  1. **Review (Tier 2):** say at dispatch, in one line: "Tier 2: two-axis code-review from <base7>." Then run Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, with Standards and Spec in two subagents, each given this task, scenario rows S29, S30, S31 and the spec. Fix every Critical and Important finding, each in its own commit (`fix(ui): 🤖 …`, with this task's `Plan:` trailer). Allow at most one re-review, with superpowers' `re-review-prompt.md`, and only if a fix changed behaviour beyond its finding.
  2. **Forward:** read the Consumes lines of Task 9 (its e2e test uses the export section), and Phase 4's plan (it appends to `EXPORT_OPTIONS` and relies on `hint`, `Settings`, `warnings` and `ExportError`). Rewrite now, in this plan or theirs, every listing that uses what this task changed, and name each one under `Forward:`.
  3. **Docs:** fix what this task made untrue. Grep `docs/` and `README.md` for each name it added or changed, and for "not yet", "planned" and "unverified" near them. In the spec, set S29, S30 and S31: proof columns gain `e2e/export.spec.ts` alongside their unit tests, and make sure the "Phase and task" cell of S29, S30, S31 names Task 8.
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

> **Forward (Phase 1 end):** Phase 1's `src/csp.ts` builds the policy with `contentSecurityPolicy(site)` from a directive list, its `worker-src` entry `` `worker-src ${site}` `` (council S1), and `cspDirectives(policy)` takes the policy; there is no `CONTENT_SECURITY_POLICY` constant. Consumes, Produces and Step 3 name them. The e2e test uses Phase 1's shared `cspViolations(page)` (`e2e/csp-violations.ts`, wave 4b) rather than a listener of its own.

Listing run: at Phase 3's start (consumes code from Phases 1–2).

The thresholds were checked on 2026-11-30 in fflate's `esm/browser.js`, version 0.8.2 and again in 0.8.3, the one copy both libraries resolve (council R20):
- `unzip` inflates an entry in a Worker when it is 512 KB or more uncompressed and shrank by more than 20%;
- `zip` deflates a file in a Worker when it is 160 KB or more;
- each Worker starts from `new Worker(URL.createObjectURL(new Blob([…])))`.

Both libraries use fflate this way (`unzipFromArrayBuffer.js`, `zipToArrayBuffer.js`), and neither offers a synchronous option. A 6,000-card deck writes a 735 KB `sheet1.xml`.

On 2026-11-30, against Phase 1's post-council build:
- before the change, `e2e/large-spreadsheet.spec.ts` failed (no download within 120 s, the Export button busy), and the new `csp.test.ts` test failed with `expected [ '\'self\'' ] to include 'blob:'`;
- after it, both passed, and Phase 1's own `src/csp.test.ts` and `e2e/csp.spec.ts` still passed.

**Ruling,** a planning call already recorded in the spec's *Constraints* ("`worker-src blob:` for the spreadsheet code's workers (Phase 3)"): `worker-src` gains `blob:`. The spec names both libraries, and neither can be steered away from blob: workers. Without it, Chrome hangs on a large export. A `blob:` URL can only be made by script already running in the page, so the change opens no path for a deck's text. A worker started from a `blob:` URL inherits the page's policy, so its requests stay GitHub-only, and `script-src` is unchanged. Cost if wrong: an injected script could also start workers, though it could already run in the page.

**Files:**
- Modify: `src/csp.ts`, `src/csp.test.ts` (one test, council Y12)
- Create: `e2e/large-spreadsheet.spec.ts`

**Interfaces:**
- Consumes:
  - Phase 1's `src/csp.ts`: `contentSecurityPolicy(site: string): string`, a list of directives joined with `'; '`, whose `worker-src` entry is `` `worker-src ${site}` ``; its sources name the app's own path (council S1), `PAGES_SITE` in the built site and the test server's under `make e2e`;
  - `cspDirectives(policy: string): Map<string, string[]>`, and `src/csp.test.ts`'s `const csp = cspDirectives(contentSecurityPolicy(SITE))`, none of whose tests pins `worker-src`;
  - Phase 1's `cspViolations(page: Page): string[]` (`e2e/csp-violations.ts`), the policy violations a page reports in its console;
  - Tasks 7–8's page.
- Produces: `contentSecurityPolicy(site)` whose `worker-src` also allows `blob:`.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Write the failing tests.** Inside `src/csp.test.ts`'s `describe('the Content Security Policy', …)`, add the test below (council Y12: no second test file). If Phase 1's test pins `worker-src` exactly, change that expectation to include `blob:`.

```ts
  it("lets workers start from the site's own blob: URLs, as the spreadsheet libraries' zip code does (Phase 3)", () => {
    expect(csp.get('worker-src')).toContain('blob:');
    expect(csp.get('script-src')).not.toContain('blob:');
  });
```

`e2e/large-spreadsheet.spec.ts`:

```ts
// A deck large enough that both .xlsx libraries hand their zip work to fflate's Web Workers, which
// start from blob: URLs: 6,000 cards make a 735 KB sheet, over fflate's 160 KB (zip) and 512 KB
// (unzip) thresholds. Run against the built site, so the real Content Security Policy applies.
import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { cspViolations } from './csp-violations';

const CARDS = 6000;

test('a 6,000-card deck goes out to .xlsx and back in under the CSP', async ({ page }) => {
  test.setTimeout(120_000);
  const violations = cspViolations(page);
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
  expect(violations).toEqual([]);
});
```

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS=src/csp.test.ts`. Expected: the new test FAILs with `expected [ … ] to include 'blob:'`, the brackets holding `worker-src`'s current sources. Then `make e2e ARGS=e2e/large-spreadsheet.spec.ts`. Expected: FAIL with `page.waitForEvent: Test timeout of 120000ms exceeded … waiting for event "download"`. The Export button stays disabled, because fflate waits on a worker the policy blocked.

- [ ] **Step 3: Write the code.** In `src/csp.ts`, `contentSecurityPolicy`'s `worker-src` entry, `` `worker-src ${site}` ``, becomes `` `worker-src ${site} blob:` ``, keeping the site. Add these lines to the comment at the top of the file, above `PAGES_SITE`:

```ts
// worker-src also allows blob:, because read-excel-file and write-excel-file zip through fflate, which
// runs work on parts over 160 KB (zip) or 512 KB (unzip) in Workers started from blob: URLs the
// site's own bundle makes. Such a worker inherits this policy: scripts and requests stay as limited.
```

- [ ] **Step 4: Run the checks; they pass.** `make check`.

- [ ] **Step 5: Commit.** Write the message to `$(git rev-parse --git-dir)/COMMIT_MSG`:

```text
fix(csp): 🤖 let the spreadsheet libraries' zip workers start

A 6,000-card deck failed to export to .xlsx and to import from one: both
libraries hand fflate's zip work for parts over 160 KB (zip) or 512 KB
(unzip) to Workers started from blob: URLs, which worker-src didn't allow
(S28, S29). worker-src now allows blob:; script-src and connect-src are
unchanged, and such a worker inherits the page's policy. The spec's
Constraints already record this planning call.

Failing first: expected [ …(1) ] to include 'blob:'.

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 9
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/csp.ts src/csp.test.ts e2e/large-spreadsheet.spec.ts
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [ ] **Step 6: Review, look forward, close.**
  1. **Review (Tier 1):** say at dispatch, in one line: "Tier 1: two-axis code-review from <base7> plus the security checklist." Then run Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, with Standards and Spec in two subagents, each given this task, scenario rows S28, S29 and the spec. Fix every Critical and Important finding, each in its own commit (`fix(csp): 🤖 …`, with this task's `Plan:` trailer). Allow at most one re-review, with superpowers' `re-review-prompt.md`. Then the security checklist, one line each under `Rounds:`, each fine, a finding, or not applicable and why:
     - **secrets:** no token, key or private address in the policy, the tests or the messages;
     - **permissions:** workers get only `'self'` and `blob:`, and `script-src` is unchanged;
     - **network exposure:** `connect-src` is unchanged, and a `blob:` worker inherits it;
     - **failing closed:** a blocked worker fails the e2e test, never passes silently;
     - **injection:** `blob:` URLs come only from the site's own bundle, and deck text never becomes script;
     - **logging:** violations reach the console only.

     A Critical finding goes to Dan.
  2. **Forward:** read the Consumes lines of Phase 4's plan (it adds `'wasm-unsafe-eval'` to `script-src` in its own Tier 1 task; its test must keep `worker-src`'s `blob:`), Phase 6's plan (the Android build serves the same policy). Rewrite now, in this plan or theirs, every listing that uses what this task changed, and name each one under `Forward:`.
  3. **Docs:** fix what this task made untrue. Grep `docs/` and `README.md` for each name it added or changed, and for "not yet", "planned" and "unverified" near them. The spec: none (S28 and S29 stay `built`).
  4. **Close:**
     - Tick this task's boxes, and set **Now** to `Task 10: [Dan, optional] Check Anki-text export by eye in Anki desktop, open.`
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

### Task 10: [Dan, optional] Check Anki-text export by eye in Anki desktop

**Tier:** 3 · **Scenarios:** S31

Optional (council Y6). `make anki-check` (Task 5) already imports the export with Anki's own code, so this task never blocks the phase. Skip it unless Dan asks for a look by eye. If he doesn't, its close commit says "skipped: `make anki-check` covers S31", and **Now** moves on to the phase end. It runs on Dan's Mac, in Anki desktop 2.1.55 or later. There is no listing to run.

**Files:**
- Modify: `docs/superpowers/specs/2026-11-30-flashcards-design.md` (the open item, if Dan's look adds anything)

**Interfaces:**
- Consumes: `make anki-check DIR=<folder>`, which keeps the two sample files.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Ask, once.** Ask with the *Asking Dan* format, as "Question 1 of 1". Write the self-review line just before it; the recommendation rests on `make anki-check`'s result.

  > Scenario: `make anki-check` imported the app's Anki-text export with Anki's own code: 4 notes, Basic, the app's headers skipped. Do you also want to import it in Anki desktop and look?
  >
  > **A.** (Recommended) No: `make anki-check` is enough.
  > **B.** Yes. I run `make anki-check DIR=<folder>` and give you the path; you import `flashcards-keep.txt` (**File › Import**, note type Basic), look at the four notes, then delete the deck "flashcards Anki check".
  > **C.** Something else.

- [ ] **Step 2: For B only,** record what Dan saw, in his words, on the phase's Q&A page. If it differs from `make anki-check`, rewrite the spec's open item to say so.

- [ ] **Step 3: Review, look forward, close.**
  1. **Review (Tier 3):** a self-review under the two headings, Standards and Spec, against this task, scenario row S31 and the spec, plus the mechanical checks. A Minor finding is recorded and never looped; an Important one is fixed and counted.
  2. **Forward:** nothing later consumes this task; say so under `Forward:`.
  3. **Docs:** fix what this task made untrue. Grep `docs/` and `README.md` for each name it added or changed, and for "not yet", "planned" and "unverified" near them. In the spec, set S31 `verified` once `make anki-check` has passed (Task 5); for B, add Dan's look to its proof, and make sure the "Phase and task" cell of S31 names Task 10.
  4. **Close:**
     - Tick this task's boxes, and set **Now** to `Phase end, step 1: The final whole-branch review.`
     - Under the task, put any "Built differently" note and "Ruling:" line. On the phase-end list, put any deferred finding.
     - Write this message to `$(git rev-parse --git-dir)/COMMIT_MSG`, with every field filled in:

```text
docs(plan): 🤖 close Task 10: [Dan, optional] Check Anki-text export by eye in Anki desktop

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

- [ ] **1. The final whole-branch review.** Run Matt Pocock's two-axis review (`mattpocock-skills:code-review`) from `git merge-base main HEAD`, then superpowers' one fix dispatch and one scoped re-review, with a ruling on whatever is left. Each fix is its own commit. Three things get a look across tasks:
  - every request is still made in `src/github`;
  - no Phase 3 file names a token;
  - `make anki-check` still passes.
- [ ] **2. The rest of the ledger copied into the plan:** whatever `.superpowers/sdd/2026-11-30-flashcards-phase-3/progress.md` holds that no closing commit carries, under the task it belongs to.
- [ ] **3. The phase-end council:** four read-only reviewers (goal fit and scenarios, reliability, security, simplicity) on the whole branch. Their report goes in `docs/superpowers/plans/2026-11-30-flashcards-phase-3-end-council.md`, committed first. Check each claim, then give each finding a severity and a decision. The security reviewer re-checks Task 9's ruling and every task's tier.
- [ ] **4. The phase-end list worked through:** each row is fixed at the tier of what it touches, or moved to the spec's Later with a reason. Write the missing docs:
  - the README's *Planned* list loses CSV, TSV, `.xlsx` and Anki plain text, which are now built;
  - the About page mentions Import / Export, if it lists the pages;
  - in `docs/architecture.md`, the `src/convert` and `src/ui` nodes are drawn solid for what Phase 3 built, and `src/convert`'s label reads "CSV, TSV, xlsx, Anki text (Phase 3); .apkg (Phase 4)".
- [ ] **5. The forward look** over Phases 4–7: rewrite their plans to fit what was built. (Forward, Phase 2 end: Phase 7 joined the list, since it now holds Import's save.)
  - Phase 4 consumes:
    - from `src/convert`: `ImportedDeck`, `ImportResult`, `readImport`, `IMPORT_EXTENSIONS`, `htmlToMarkdown`, `markdownToHtml`, `ttsToAnki`, `ttsFromAnki`, `exportTarget`, `chooseAnkiKey`, `fileBase`, `suggestedPath` and the barrel;
    - from the page: `EXPORT_OPTIONS`, `ExportFile`, `ExportOption` (with `Settings`), `ExportError`, `studyHere` (with its `refused` outcome) and its accessible names;
    - `scripts/anki_check.py`, `make anki-check`, and `make add`'s supply-chain check (Task 0).
  - Phase 5's editor may reuse `convertDeck`.
  - Phase 6's Capacitor packages go in through `make add` and its check.
  - Phase 7's Task 11 takes Import's save (`saveToRepo`, `importChanges`, the save form and its e2e tests), as the Phase 2 start note moved it; Phase 5's editor may reuse `saveToRepo` from there.
- [ ] **6. The retro,** `docs/superpowers/plans/2026-11-30-flashcards-phase-3-retro.md`: departures, items carried forward, metrics per tier, and starting over. Then apply the retuning rules to Phase 4's tiers.
- [ ] **7. A dated `CHANGELOG.md` entry** ("Phase 3: spreadsheets and Anki text"), and the spec's status line for Phase 3 set to `PR open (#N)`.
- [ ] **8. The PR,** by `references/phase-end.md` › *The PR*. The title is `chore(repo): 🤖 merge Phase 3: Spreadsheets and Anki text`. The body lists every file the leak check couldn't scan; there should be none, since every listing is text. Fully vibed: merge once CI is green and steps 1–7 are done.
- [ ] **9. After the merge:** the Pages URL serves the new site, and `#/import-export` opens on it. The status line's `merged` entry comes with Phase 4's start.

***

## Phase-end list

| Source task | Severity | File | Status |
|---|---|---|---|
