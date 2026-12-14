# flashcards Phase 3: Spreadsheets and Anki text Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Decks move in and out of the app as `.xlsx`, CSV, TSV and Anki plain text, and convert between the table and block formats. An Import / Export page previews any file, then studies it on this device, or downloads it as a deck file to commit to a deck repo, the way to every device until Phase 7 commits for you.

**Architecture:** All the new logic lives in `src/convert/`, which makes no requests and stores nothing (it touches the DOM only through turndown's inert document and `DOMParser`, and the `.xlsx` writer's zip may start fflate's workers, Task 9), and the screens live in `src/ui/import-export/`, loaded only when that page opens (and precached by the service worker for offline use). There is one table reader, Phase 1's (council Y1): an `.xlsx` sheet and Anki's text export become decks through `src/format`'s `readRows`, `deckFromRows` and `checkRead`, and a CSV or TSV is simply `parseDeck`. One entry point, `readImport`, checks what a file may cost before any card is built, the file and line caps before parsing (`limits.ts`). Every writer checks that its file reads back as the same deck: the table writers refuse one that wouldn't, and the `.xlsx` and Anki-text writers name what wouldn't (council R6; the start council's reliability 7). "Study on this device" keeps an import in one write, or none of it, and Replace keeps a deck's progress card by card. `scripts/anki_check.py` imports the Anki-text export with Anki's own code (`make anki-check`), its packages locked by hash. Before any of it, Task 0 puts a supply-chain check in `make add` and in CI, Task 0b adds the phase's libraries through it, and Task 0c trims `docs/architecture.md`.

**Tech Stack:** TypeScript 6, React 19, Vite 8, Vitest 5.1, Playwright 1.65, all set up by Phase 1. New in this phase: `read-excel-file` 9.3.17, `write-excel-file` 4.1.1, `fflate` 0.8.3 (now a direct dependency, the one copy both resolve), `turndown` 7.2.5 (with `@types/turndown` 5.0.6 as a dev dependency), DOMPurify upgraded to 3.5.0, and, for `make anki-check` only, the `anki` 26.9.4 Python package run by `uv` from a lock. `marked` 18.2.1 comes from Phase 1. papaparse is dropped (council Y1).

**Spec:** `docs/superpowers/specs/2026-11-30-flashcards-design.md`

**Now:** Phase end, step 4: The phase-end list worked through.

***

> **Forward (Phase 3 start):** rewritten at Phase 3's start, step 4, from the listing run
> (`.superpowers/sdd/2026-11-30-flashcards-phase-3/listing-run.md`) and the start council's decisions
> (`2026-11-30-flashcards-phase-3-start-council.md`, *Decisions*). The Phase 2 start and end notes
> this plan carried are applied and gone; their history is in the commits that wrote them.
> - **Cut:** Task 7's "Save to a repo" (`saveToRepo`, `importChanges`, the save form and its three
>   browser tests), which used Phase 7's names and didn't build. Phase 7's Task 11 takes its rules.
> - **New or split:** Task 0b (the phase's libraries and DOMPurify, Tier 1), Task 0c (the
>   architecture page trimmed, Tier 3), Tasks 5a and 5b (Anki text read, then written), Tasks 7a
>   (keeping an import on the device, Tier 1) and 7b (the page), and Task 8a (from the laptop to the
>   phone: "Download for your repo", a repo's `.xlsx` listed as skipped, and the Guide's spreadsheet
>   recipe). Task 10, the by-eye Anki check, moved to Phase 4's end.
> - **Hostile and huge files:** import caps, checked before parsing (`src/convert/limits.ts`).
> - **Round trips:** Anki text and `.xlsx` read back; a plain spreadsheet keeps its name; Anki text
>   keeps `_`, `\`, `<`, `>`, line breaks and a leading `=` as written.
> - **Listing run:** Vitest 5.1's wording for a missing module in every Expected line; Task 9's
>   assertion wording; `docs/deck-format.md`'s new sections go before its `## Versions`.
> - **Every listing ran** in a scratch clone of `phase-3` (each task's `Listing run:` line).

## Global Constraints

Every task's requirements include these. Quotes are verbatim from the spec or `AGENTS.md`.

- "**All computing happens in the browser.** Whatever plain JavaScript can't do uses a WebAssembly build, never a server (Dan, design section 6)." Every library here is plain JavaScript and is bundled. The `anki` Python package runs only in `make anki-check`, a developer check that never ships.
- "**`src/github/` is the only code that makes network requests.** With a token present it sends to `api.github.com` and nowhere else." Phase 3 calls `src/github`'s functions and never calls `fetch` itself.
- "**The GitHub token lives in memory only:** never in `localStorage`, `sessionStorage`, IndexedDB, a URL, a log, an error message or a test fixture." Nothing in Phase 3 needs a token, and no Phase 3 test signs in: until Phase 7 the app has none (Dan, phase 2 Q&A item 3).
- "**Deck text is never inserted as raw HTML:** Markdown is rendered, then cleaned." Import's preview shows values as plain text, which React escapes. Anki-text export escapes any raw HTML in a side, keeps only `https:` and relative link targets (council S15), and writes a speech tag only for a `tts` setting that is a language tag (the start council's security F1).
- "**Tier 1** covers any change to `src/github/`, the sanitising in `src/render/` and the URL rule it applies (`src/format/values.ts`'s `resolveUrl`), the Content Security Policy, any change that stores, merges or deletes a learner's data on the device, and any new runtime dependency." That makes Task 0 (the guard on every package), Task 0b (the libraries and DOMPurify), Task 7a (keeping and replacing decks on the device) and Task 9 (the policy) Tier 1.
- Spreadsheets: "CSV and TSV are the table format with a comma or a tab as the separator; the app writes a UTF-8 byte-order mark so Excel shows Hanzi correctly. An `.xlsx` holds the cards on its first sheet, side names as the header row, and the settings on a second sheet named `settings`, one setting a row: its name, then its value."
- Import: "**Import** opens a file from the device (a spreadsheet, an `.apkg`, a deck file): study it on this device only, or save it to a deck repo, which commits it (from Phase 7, which brings the token; until then it is studied on this device, or downloaded as a deck file, "Download for your repo", to commit by hand)." Also: "**Import:** native files (table, CSV, TSV, `.xlsx`, a plain spreadsheet, `.md`), Anki plain-text exports, … A preview comes first." (`.apkg` is Phase 4's.)
- A repo's `.xlsx` is listed as skipped, with the reason: save it as CSV UTF-8, or open it on the Import page and download the deck file to commit (Dan, phase 3 Q&A item 2). Decks in repos stay plain text, and a refresh never parses a spreadsheet.
- Export: "any deck, or several, to table `.txt`, CSV, TSV, `.xlsx`, `.md`, Anki text, or `.apkg`" (`.apkg` is Phase 4's). A deck's file keeps its own name, so its progress and log stay attached.
- **What an import may cost** (`src/convert/limits.ts`; the start council's reliability 1–3, security F7), each checked before any card is built, the file and line caps before parsing: a file over 10 MB; an `.xlsx` whose parts unzip to over 50 MB, as the zip declares them; a sheet that uses more than 50,000 rows or 64 columns, which also catches one stray value far right or far down; a text file of more than 50,000 lines; a deck of more than 64 sides. Tests count work (rows read, a function not called), never time.
- **Formula signs** (council S14, kept): a CSV or TSV keeps a value that starts with `=`, `+`, `-`, `@` or `"` as it is, so a formula card comes back as it went out, and Export warns, counting every cell of the file, header lines and tags included (the start council's security F2). `.xlsx` cells are written as text, in the text format.
- The council's rulings this phase applies:
  - **one table reader** in `src/format`, papaparse dropped (Y1);
  - **backslash escaping** in blocks, and every writer path checks that its text reads back as the same deck (R6, Y2);
  - **one media allowlist** everywhere, checked by content and always typed (S5);
  - **keys may name several sides**, so `DeckSettings.key` is `string[]` (G1);
  - a key is chosen for Anki decks with homographs rather than refusing them (G2).
- Open item: "**Anki and unknown header lines:** the Anki manual doesn't say what its text import does with `#key`, `#tts` or `#directions`. Phase 3 tests it in Anki; if Anki refuses them, Anki-text export leaves them out (S31)." Anki 26.9.4's text import skips them and imports every note, so the export always writes them, and `make anki-check` repeats the test whenever it runs.
- "every library is bundled at a pinned version, with no runtime CDN". Pins are exact: `read-excel-file` 9.3.17 (2026-11-13), `write-excel-file` 4.1.1 (2026-06-08) and `fflate` 0.8.3 (2026-05-16), the single copy both resolve; `turndown` 7.2.5 (2026-11-04); `@types/turndown` 5.0.6 (2025-10-26), a dev dependency (council R20); DOMPurify 3.5.0 (2026-11-22); `anki` 26.9.4 on PyPI (2026-11-04), with its packages locked by hash, none newer than 2026-11-22. Each npm package goes in through `make add`, whose check refuses anything published less than 14 days before, from a host other than `registry.npmjs.org`, or with no integrity hash; CI runs the same check on any change to `package-lock.json`, and Dependabot waits 14 days.
- Addresses are `#/…`. The page is `#/import-export`.
- Every command goes through `make`: `make test ARGS=<file>`, `make e2e ARGS=<spec>`, `make check`, `make anki-check`, `make add`.
- Tests under `src/convert/`, and the import and export action tests, start with `// @vitest-environment node`. Under Phase 1's default jsdom, typed arrays from two realms meet inside fflate (both `.xlsx` libraries zip with it), its `instanceof Uint8Array` checks fail, and workbooks come out empty. The code under test is pure, and a browser has only one realm. For the same reason, `src/convert` and `src/ui/import-export` take the value helpers (`classifyValue`, `mediaRefs`) from the `src/format` barrel, and `localDeckUrl` from `src/render/deckMedia`, never from the `src/render` barrel, which loads DOMPurify and needs a `window`. Code outside the page imports `src/convert/paths` alone, never the `src/convert` barrel, which would bring the libraries into the main chunk.
- **Escapes in listings:** a listing writes `\u` escapes (`'\uFEFF'`, `'\uE000'`, `/\u00a0/g`) as six characters, never as the character itself.
- **How the listings were run:** at Phase 3's start, on 2026-12-06, every listing below ran in a scratch clone of `phase-3` with its own `node_modules`, Tasks 0 to 9 in order; Task 0c's test ran as a script, since its trim is the task's own writing. With the rest applied, the suite was green: 898 unit tests, three times (local, `TZ=UTC`, `America/New_York`), `tsc` and ESLint clean, the leak scan clean, the build, and 32 browser tests. `make anki-check` passed with `anki` 26.9.4 from the lock. Each task's `Listing run:` line gives its own result.

## Review Focus

1. **A large deck to or from `.xlsx` in the browser.** Above 160 KB (zip) and 512 KB (unzip) a part, fflate hands its work to Web Workers started from `blob:` URLs, and Phase 1's `worker-src` doesn't allow them. Import unzips the workbook's XML itself, uncompressed, so only Export's zip starts workers; in Chrome that export never finishes without the policy change. A 6,000-card deck (a 735 KB sheet) crosses the limit. Expected: export and import both finish, with no CSP violation. Test: Task 9, `e2e/large-spreadsheet.spec.ts`.
2. **A CSV that Excel saved:** semicolons (many European locales), CRLF, a byte-order mark, blank rows, and the app's own header lines padded with commas (`#deck:HSK 1,,,`). Phase 1's table reader owns these tolerances (council Y1). Expected: the same deck, through Import. Tests: Task 6, "reads what Excel saves: …" and "reads a deck CSV whose header lines Excel padded with commas"; Task 1, "reads the app's CSV as LibreOffice saved it".
3. **A spreadsheet that isn't UTF-8,** such as Excel's legacy "CSV (Comma delimited)". Expected: a message that says to save as "CSV UTF-8", not garbled text. Test: Task 6, "refuses text that is not UTF-8, saying how to save it".
4. **Replacing what's already there** (council R21): a deck already on this device at the same path, or the repo deck a file was exported from. Expected: nothing is replaced until the person presses Replace; Replace keeps the deck's id, so its progress stays, card by card on the key, and says first what won't match (a changed key setting, cards whose progress matches no new card). Tests: Task 7a's "asks before replacing a deck already on this device …", "says what Replace does to progress …" and "replaces the repo deck a file was exported from …"; the repo half (committing over a file in a repo) is Phase 7's Task 11.
5. **A side value that starts with `#`, `=`, `+`, `-` or `@`:** a hashtag, a C `#include`, a formula card, a Python decorator. Expected:
   - `.xlsx` keeps it as text, in the text format;
   - CSV and TSV keep it unchanged, but warn that a spreadsheet would read it as a formula, header cells included (council S14; security F2);
   - Anki text quotes a leading `#`, so Anki's import doesn't skip the note as a comment, and reads back unchanged.

   Tests: Task 1's round trips of the sample deck (`#hashtag`, `=SUM(A1:A3) @dataclass`), Task 8's two `formulaWarnings` tests, and Task 5b's "writes Anki's headers … and quotes a field that opens with #".
6. **A huge or hostile file:** a zip bomb, one stray cell at XFD1 or A1048576, 150,000 Anki notes. Expected: refused with a sentence before anything parses, or read without a stack overflow up to the caps. Tests: Task 1's "readXlsx on a huge or hostile workbook", Task 5a's 50,000 lines, Task 6's caps.

## Closing a task

Every task's last step is this one, with the tier, scenarios, forward reads, docs and **Now** its own
step names. AGENTS.md's *Each task's loop* is the rule; this is how this plan runs it.

1. **Review**, at the task's tier (AGENTS.md, *Reviews*). Say at dispatch, in one line, "Tier N:
   <the review plan> from <base7>".
   - Tier 1 and 2: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from
     `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, Standards and Spec in two subagents, each given
     the task, its scenario rows, the start council's findings it names, and the spec. Fix every
     Critical and Important finding, each in its own commit (`fix(<scope>): 🤖 …`, with the task's
     `Plan:` trailer). At most one re-review, with superpowers' `re-review-prompt.md` (Tier 2: only if a
     fix changed behaviour beyond its finding).
   - Tier 1 adds the security checklist, one line each under `Rounds:` (secrets, permissions, network
     exposure, failing closed, injection, logging), each fine, a finding, or not applicable and why;
     the task's step lists what each line checks. A Critical finding goes to Dan.
   - Tier 3: a self-review under the two headings, Standards and Spec, plus the mechanical checks; a
     Minor is recorded and never looped, an Important is fixed and counted.
2. **Forward:** read the later tasks and phases the step names; rewrite now, in this plan or theirs,
   every listing that uses what the task changed, and name each under `Forward:`.
3. **Docs:** fix what the task made untrue. Grep `docs/`, `README.md` and `AGENTS.md` for each name it
   added, changed or removed, and for "not yet", "planned" and "unverified" near them. Set the spec's
   scenario rows and status line as the step says.
4. **Close**, in its own commit, before anything else starts: tick the task's boxes; set **Now** as the
   step says; put any "Built differently" note at the task's head and any "Ruling:" line under it; put
   deferred findings on the phase-end list. Write the message to `$(git rev-parse --git-dir)/COMMIT_MSG`,
   every field filled:

   ```text
   docs(plan): 🤖 close Task <N>: <the task's title>

   Drift: <how the build departed from the plan, and why; or "none">
   Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
   Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
   Forward: <later tasks or phases the forward review changed, and how; or "none">
   Tier: <1, 2 or 3>
   Rounds: <the reviews and re-reviews run, and for Tier 1 the security checklist's six lines; "self-review (no subagent tool)" when so>
   Findings: <Critical n, Important n, Minor n, and what became of each>

   Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task <N>
   Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
   ```

   Stage the plan and the spec by path, plus every file the forward review rewrote; then
   `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"` and `git log -1 --format='%(trailers)'`,
   which must show `Plan:`.
5. **Ledger:** only after that commit, add `Task <N>: complete (commits <base7>..<close7>, review clean)`,
   or `, <K> parked` in place of `, review clean`, to
   `.superpowers/sdd/2026-11-30-flashcards-phase-3/progress.md`.
6. **CI:** the task is closed once a run on its closing commit, or on any later commit, is green. If an
   earlier run is red, reopen this task first: `docs(plan): 🤖 reopen Task <N>: CI red`.

***
### Task 0: The supply-chain check in make add and in CI

**Tier:** 1 (the supply chain) · **Scenarios:** none: a guard on what `make add`, CI and Dependabot bring in, which no learner sees (the Phase 2 end council's security F5; the Phase 3 start council's security F4 and F8)

> **Built differently** (fix round 1 and the cap's direct fix; commits db65817, 3c9ff36, 40b52a3,
> aa8af60, b8a5643; the listings below stay as planned). The reviews and an automated security review
> of the pushed commit found the check weaker than the listing:
> - **One strict lockfile reader:** a lockfile must be version 2 or 3, with a `packages` table holding
>   the root, or the check exits 1 (a version-1 shape passed). Every entry's name must be an npm name
>   not starting with `-`, and its version semver, before npm is asked; npm is called as
>   `npm view --json -- <spec> time` (a name like `--registry=…` sent the date lookup elsewhere).
> - **Identity by name, version, address and hash:** a new nested copy of a version already there, or
>   a changed `resolved` or `integrity`, is listed and judged. `resolved` must be the registry's own
>   tarball for that name and version, and a hash that changed for a version already there is refused.
>   This is the start council's F8 (c), taken now: CI feeds the check lockfiles that any pull request
>   writes.
> - **A failed `npm ci`** removes `node_modules`, in `make add` and in Phase 1's `node_modules` rule.
>   The install trap is set before the kept copies go, and `restore` says "as they were" only when its
>   copy succeeded.
> - **CI** runs the base's copy of the checker (the head's only when the base has none, on this
>   phase's own pull request), from `$RUNNER_TEMP`, so no `.npmrc` a pull request adds reaches npm.
> - **Tests:** 18, from 6, including the repo's own lockfile passing every rule, Dependabot's npm
>   cooldown held at `MIN_AGE_DAYS` or more, and the file run under Node.
> - **The spec's sentence** says the cooldown holds back only the version Dependabot bumps, and that
>   CI's check, the base's copy, holds the 14 days for everything a pull request brings in.
>
> Ruling: F8 (c) is taken now, not at the phase end, since CI runs the check on lockfiles any pull
> request author writes; if wrong, it costs a few more lines in a Tier 1 file.

> **Forward (Phase 3 start):** the start council's security F8 found two gaps in the recipe below as
> first planned: a kill between npm's lockfile write and the check's end left both files changed and
> unchecked, and two adds in one second left the second package uninstalled, since `node_modules`
> and `package-lock.json` shared an mtime and make skipped `npm ci`. The restore now runs on a trap,
> and a passed add runs `npm ci` itself. Security F4: the 14 days held only inside `make add`, so CI
> runs the same check on any pull request that changes `package-lock.json`, and Dependabot's npm
> cooldown rises from 7 days to 14. Each tightens a guard and loosens none.

Listing run: 2026-12-04, in a scratch clone of `phase-2` at 45968cb, with Node 25.8.2, npm 11.11.1 and macOS's GNU make 3.81; again at Phase 3's start, 2026-12-06:
- `build/supply-check.test.ts` failed first with `Error: Cannot find module './supply-check' imported from …/build/supply-check.test.ts`, then 6 passed, also under `TZ=UTC` and `TZ=America/New_York`; `make lint` was clean;
- the `make add` below ran this plan's adds (Task 0b), each passing. Two adds run back to back both installed (`left-pad` 1.3.0, then `is-odd` 3.0.1 as a dev dependency). Interrupted with Ctrl-C's signal before the check passed, it printed `make add: refused or stopped, so package.json and package-lock.json are as they were`, and both files were; interrupted during `npm ci`, it printed `make add: stopped while installing, so the next make installs again`, `node_modules` was gone, and the next `make test` installed it;
- `make add PKGS="dompurify@3.5.1"`, a version published on 2026-12-02, stopped at npm with `ETARGET … No matching version found for dompurify@3.5.1 with a date before …`, and both package files were left as they were;
- the CI job and the Dependabot change didn't run here: they run on the phase's first pull request.

Two parts, each doing what the other can't:
- **npm's `--before`** makes every range resolve to a version published at least 14 days ago, so a refusal is rare. An exact pin newer than that stops npm itself.
- **The check** lists what came in and proves the rule held. It also catches what `--before` doesn't: a package from another host, one with no integrity hash, and one the registry gives no date for.

npm makes every registry request (`npm install` and `npm view`); `build/supply-check.ts` makes none, so the network rule (only `src/github/` makes requests, and ESLint holds `src/` to it) is untouched. The file runs under Node's type stripping (`node build/supply-check.ts`), so its types must stay erasable: no `enum`, no parameter properties.

**Files:**
- Create: `build/supply-check.ts`, `build/supply-check.test.ts`
- Modify: `Makefile` (the `add` target and its comment), `.github/workflows/ci.yml` (the `supply` job), `.github/dependabot.yml` (npm's cooldown), `README.md` (the `make add` row), `AGENTS.md` (*Stops*: the guard list), the spec (*Deck repos, tokens and security (D3)*, the *Hostile decks* bullet)

**Interfaces:**
- Consumes:
  - Phase 1's `Makefile`: `add`, which runs `npm install --save-exact --ignore-scripts $(if $(DEV),--save-dev,) $(PKGS)`; `node_modules: package-lock.json`, which runs `npm ci` and touches `node_modules`; and `export npm_config_ignore_scripts := true`;
  - Vitest's `include`, which takes `build/**/*.test.ts` (`vite.config.ts`), and `tsconfig.json`'s `include`, which takes `build`;
  - `package-lock.json`, lockfile version 3: `packages`, keyed `""` for the project and `node_modules/…` for each package, each with `version`, `resolved`, `integrity` and, for an alias, `name`;
  - `npm view <name>@<version> time --json`: the package's publish times, keyed by version;
  - CI's `tests` job steps (`actions/checkout` v7.0.1 and `actions/setup-node` v7.1.0, pinned by SHA, `node-version-file: .node-version`, `package-manager-cache: false`).
- Produces, in `build/supply-check.ts`: `MIN_AGE_DAYS = 14`, `newPackages(before, after)`, `judge(added, publishedAt, now)`, `cutoff(now)`, and `main(args, publishedAt?, now?)`, run as `node build/supply-check.ts <lockfile before> <lockfile after>` (exit 1 refuses, 2 is a wrong call) or `node build/supply-check.ts --cutoff`.
- Produces, `make add PKGS="…" [DEV=1]`: npm changes `package.json` and `package-lock.json` only (`--package-lock-only`, `--before` the cutoff); the check runs on the two lockfiles; a refusal, or a stop before the check passes, puts both files back and installs nothing; a pass runs `npm ci`, and a stop during it removes `node_modules`.
- Produces, CI's `supply` job: on a pull request that changes `package-lock.json`, the check over the base's lockfile and the head's.

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [x] **Step 1: Write the failing test,** `build/supply-check.test.ts`:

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

- [x] **Step 2: Run it; watch it fail.** `make test ARGS=build/supply-check.test.ts`. Expected: FAIL with `Error: Cannot find module './supply-check' imported from …/build/supply-check.test.ts`, and no tests run.

- [x] **Step 3: Write the code,** `build/supply-check.ts`:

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

- [x] **Step 4: Put it in `make add`.** In the `Makefile`, replace the `add` target and the two comment lines above it with this. Recipe lines start with a tab, and the target uses only GNU make 3.81 features:

```make
# Every new package goes in through here, pinned exactly and with no install script (council S8; the
# phase 1 end council's F3), and only past the supply-chain check (the phase 2 end council's F5). npm
# first changes package.json and package-lock.json alone, taking no version published after the
# check's cutoff, 14 days ago; then build/supply-check.ts lists each package the lockfile gains and
# refuses the change if one is under 14 days old, from another host or without an integrity hash. A
# refused change, or one stopped before the check passed, leaves both files as they were, and nothing
# is installed; a stop while npm ci installs removes node_modules, so the next make installs again
# (the phase 3 start council's F8). A bare npm install outside make would skip all of this, and run
# install scripts.
add: ## Add npm packages, pinned exactly, with no install scripts, past the supply-chain check: make add PKGS="name@1.2.3" [DEV=1]
	@[ -n "$(PKGS)" ] || { echo 'name the packages: make add PKGS="name@1.2.3"'; exit 1; }
	@cutoff=$$(node build/supply-check.ts --cutoff) && [ -n "$$cutoff" ] && kept=$$(mktemp -d) && cp package.json package-lock.json "$$kept/" && \
	restore() { cp "$$kept/package.json" "$$kept/package-lock.json" . && rm -rf "$$kept"; echo 'make add: refused or stopped, so package.json and package-lock.json are as they were'; } && \
	trap 'restore; exit 1' HUP INT TERM && \
	if npm install --package-lock-only --save-exact --ignore-scripts --before="$$cutoff" $(if $(DEV),--save-dev,) $(PKGS) && \
	  node build/supply-check.ts "$$kept/package-lock.json" package-lock.json; then \
	  rm -rf "$$kept"; \
	  trap 'rm -rf node_modules; echo "make add: stopped while installing, so the next make installs again"; exit 1' HUP INT TERM; \
	  echo 'npm ci' && npm ci && touch node_modules; \
	else \
	  trap - HUP INT TERM; restore; exit 1; \
	fi
```

  `[ -n "$$cutoff" ]` refuses when the script printed nothing, so a check that didn't run can't pass. A passed add runs `npm ci` itself rather than through the `node_modules` target, whose timestamp test would skip it when two adds land in one second. `make help` now lists `add` as "… past the supply-chain check". Check the trap once by hand, in a scratch clone: run `bash -c 'set -m; make add PKGS="left-pad@1.3.0" & pid=$!; sleep 1; kill -INT -- -$pid; wait $pid'`, then `git status --short` shows no change to `package.json` or `package-lock.json`.

- [x] **Step 5: Put it in CI, and make Dependabot wait as long.** In `.github/workflows/ci.yml`, add this job after the `shellcheck` job, its two `uses:` lines copied from the `tests` job (the same SHAs and version comments):

```yaml
  # The 14-day rule for every lockfile change, Dependabot's included (the phase 3 start council's
  # security F4): make add runs build/supply-check.ts before it changes anything, and a pull request
  # that changes package-lock.json any other way meets the same check here, against its base.
  supply:
    if: github.event_name == 'pull_request'
    runs-on: ubuntu-24.04
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          fetch-depth: 0
          persist-credentials: false
      - uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0
        with:
          node-version-file: .node-version
          package-manager-cache: false
      - name: the supply check over the lockfile's changes
        env:
          BASE: ${{ github.event.pull_request.base.sha }}
        run: |
          if git diff --quiet "$BASE" HEAD -- package-lock.json; then
            echo "supply check: package-lock.json is unchanged"
          else
            git show "$BASE:package-lock.json" > "$RUNNER_TEMP/before.json"
            node build/supply-check.ts "$RUNNER_TEMP/before.json" package-lock.json
          fi
```

  The base's sha reaches the shell through `env`, never inside the script text. In `.github/dependabot.yml`, the npm entry's `cooldown:` becomes `default-days: 14`, and the file's comment sentence "The npm entry waits a week (cooldown), so nothing under a week old is proposed, and package.json pins exact versions." becomes "The npm entry waits two weeks (cooldown), as make add's supply check does, and CI's supply job checks every package its PRs bring in; package.json pins exact versions." The `github-actions` entry keeps its 7 days.

- [x] **Step 6: Update the docs.**
  1. `README.md`, the commands table: the `make add` row's second cell becomes "add a package, pinned exactly, with no install scripts, after a check that lists every package it brings in and refuses one published less than 14 days ago, from another host or with no integrity hash; CI runs the same check on every pull request that changes the lockfile (`DEV=1` for a dev dependency)".
  2. The spec, *Deck repos, tokens and security (D3)*, the *Hostile decks* bullet: "Dependabot watches the libraries." becomes "Dependabot watches the libraries, proposing nothing under 14 days old. `make add` lists every package a new one brings in, and refuses the change if one was published less than 14 days before, comes from another host or has no integrity hash; CI runs the same check on every pull request that changes the lockfile (Phase 3's Task 0; the Phase 2 end council's security F5, the Phase 3 start council's F4)."
  3. `AGENTS.md`, *Stops*, the never-relaxed list: "a check loosened or removed in the hooks, `gitleaks.toml`, `leakcheck.py` or CI's leak or publish jobs" becomes "a check loosened or removed in the hooks, `gitleaks.toml`, `leakcheck.py`, `build/supply-check.ts` or `make add`, or CI's leak, supply or publish jobs, or Dependabot's cooldown shortened". It makes the list stricter, and loosens nothing.

- [x] **Step 7: Run the checks; they pass.** `make check`. Task 0b's adds are the recipe's first real run; its note gives what the scratch run listed.

- [x] **Step 8: Commit.** Write the message to `$(git rev-parse --git-dir)/COMMIT_MSG`:

```text
build(repo): 🤖 make add and CI check every package a new one brings in

make add pinned the named package but took its dependencies' caret ranges
at their newest, so a version published the day before could come in
unseen (the Phase 2 end council's security F5). npm now changes
package.json and package-lock.json alone, resolving no version newer than
14 days, then build/supply-check.ts lists every name and version the
lockfile gains with its publish date, and refuses the change when one is
under 14 days old, from a host other than the npm registry, without an
integrity hash, or with no publish date. A refused change, or one stopped
before the check passed, puts both files back on a trap and installs
nothing; a passed one runs npm ci itself, so two adds in one second both
install, and a stop during it removes node_modules (the Phase 3 start
council's F8). CI's supply job runs the check on any pull request that
changes package-lock.json, and Dependabot's npm cooldown rises to 14 days
(F4). Each adds a guard and removes none; AGENTS.md's never-relaxed list
names them.

Failing first: Error: Cannot find module './supply-check' imported from build/supply-check.test.ts.

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 0
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add build/supply-check.ts build/supply-check.test.ts Makefile .github/workflows/ci.yml .github/dependabot.yml README.md AGENTS.md \
  docs/superpowers/specs/2026-11-30-flashcards-design.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [x] **Step 9: Review, look forward, close** (*Closing a task*). Tier 1, with the end council's F5 and its Decisions row, and the start council's F4 and F8. The security checklist:
  - **secrets:** the check reads only the two lockfiles and npm's public answer; it reads no `.npmrc` and prints no token; CI's job has the read-only token and no secret;
  - **permissions:** no install script runs: `npm install` is `--package-lock-only --ignore-scripts`, and `npm ci` runs under the Makefile's `npm_config_ignore_scripts=true`; the CI job installs nothing;
  - **network exposure:** the only requests are npm's to its registry; the file makes none, and nothing in `src/` changes;
  - **failing closed:** an npm failure, an empty cutoff, a malformed lockfile, a missing date, another host, a missing hash, or a stop before the check passes each refuse and put both files back; a stop while installing leaves no `node_modules` that looks installed;
  - **injection:** a package name reaches `npm view` as one argument through `execFileSync`, with no shell; `PKGS` is the developer's own text; the CI job takes the base sha through `env`;
  - **logging:** it prints names, versions, dates and addresses only.

  Forward: Task 0b's adds, Phase 4's Task 1 Step 3, and Phase 6's Capacitor steps: each `make add` prints the check's list and can refuse. Docs: as Step 6; the spec has no scenario row. **Now:** `Task 0b: The phase's libraries, and DOMPurify 3.5.0, open.`

***
### Task 0b: The phase's libraries, and DOMPurify 3.5.0

**Tier:** 1 (new runtime dependencies, and the sanitiser's library) · **Scenarios:** none of its own; S28 to S31 use these libraries, and S07 the sanitiser

> **Built differently** (commit 221dbbc; the listing stays as planned):
> - The test failed first on `fflate`, which it imports first: `Error: Cannot find package 'fflate'`,
>   not `'read-excel-file'`.
> - The commit body gives each add's list as one line of names and dates, not the check's lines as
>   printed; the packages and dates are the brief's.
> - Every add printed only `ok` lines, and Task 0's stricter check (it now judges changed entries too)
>   listed nothing more.
> - `graceful-fs` 4.2.12 moved from a dev-only entry to a runtime one in the lockfile: same version and
>   hash, no install script, Node-only, never bundled. A dev-only package turning runtime is F8 (d), on
>   the phase-end list.

> **Forward (Phase 3 start):** new, from the start council's simplicity 2 and security F3. Tasks 1
> and 4 each opened with a runtime `make add`, which made them Tier 1 by AGENTS.md's extended line,
> and the DOMPurify upgrade was a note with no steps, review or close. Every package this phase adds
> comes in here, under one security checklist over the lockfile's diff, so Tasks 1 and 4 use
> installed libraries and stay Tier 2. `fflate` becomes a direct dependency: Task 1's `.xlsx` reader
> unzips with it.

Listing run: at Phase 3's start, 2026-12-06 (UTC 2026-12-07), through Task 0's `make add`, npm's `--before` cutoff 2026-11-23T05:12Z:
- `src/convert/libraries.test.ts` fails first with `Error: Cannot find package 'read-excel-file' imported from …/src/convert/libraries.test.ts` (Vitest 5.1's wording for a package not installed, seen in a probe), and its DOMPurify test, on 3.4.18, as `expected 3004 to be greater than or equal to 3005` (the matcher's wording, seen the same way); with every add made, 3 passed;
- the check's lists are in Step 3: the first add, run as written in a worktree at Task 0, listed the same 7 packages the listing run's add without `fflate` had, and put `"fflate": "0.8.3"` in `package.json`; `npm ls fflate` showed one `fflate@0.8.3`, deduped;
- `make test ARGS=src/render` passed 154, and `make e2e ARGS="e2e/render.spec.ts e2e/containment.spec.ts e2e/csp.spec.ts"` 11, on DOMPurify 3.5.0; `npm audit --omit=dev` found 0 advisories (GHSA-hrxw-jjj6-2g2j gone).

The audit's baseline, from the start council's security report (verified there): no new package has an install script (`saxen`'s `prepare` runs only on git installs, and `npm ci` runs with scripts off); none makes a request or calls `eval` or `new Function`; `read-excel-file`, `write-excel-file`, `fflate` and `turndown`'s browser build ship to the browser, in the lazy Import / Export chunk; `@mixmark-io/domino`, `saxen`, `unzipper-esm`, `worker-f` and `node-int64` are Node-only and never bundled. DOMPurify 3.5.0's tag and attribute allowlists are unchanged from 3.4.18, and the app never sets `SAFE_FOR_TEMPLATES`, the option GHSA-hrxw-jjj6-2g2j bypassed.

**Files:**
- Modify: `package.json`, `package-lock.json`
- Create: `src/convert/libraries.test.ts`

**Interfaces:**
- Consumes: Task 0's `make add`.
- Produces: `read-excel-file` 9.3.17 and `write-excel-file` 4.1.1 (no root export: code imports `read-excel-file/universal` and `write-excel-file/universal`, which take and return a `Blob` or an `ArrayBuffer`, the same way in the browser and in Node), `fflate` 0.8.3, `turndown` 7.2.5, `@types/turndown` 5.0.6 (dev), DOMPurify 3.5.0. In the browser, turndown parses HTML with `DOMParser`, into an inert document where nothing runs or loads; under Node it uses domino.

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [x] **Step 1: Write the failing test,** `src/convert/libraries.test.ts`:

```ts
// @vitest-environment node
// The libraries Phase 3 adds (Task 0b), each through make add's supply check: the .xlsx pair agree on
// a workbook, fflate unzips one, turndown turns HTML into Markdown, and DOMPurify is past
// GHSA-hrxw-jjj6-2g2j (3.5.0 or later), all under Node as Vitest runs them.
import DOMPurify from 'dompurify';
import { unzipSync } from 'fflate';
import readXlsxFile from 'read-excel-file/universal';
import TurndownService from 'turndown';
import writeXlsxFile from 'write-excel-file/universal';
import { describe, expect, it } from 'vitest';

describe("the phase's libraries", () => {
  it('write-excel-file writes a workbook that fflate unzips and read-excel-file reads back', async () => {
    const bytes = await (await writeXlsxFile([{ sheet: 'cards', data: [['Hanzi', 'English'], ['你好', 'hello']] }]).toBlob()).arrayBuffer();
    expect(Object.keys(unzipSync(new Uint8Array(bytes)))).toContain('xl/workbook.xml');
    const sheets = await readXlsxFile(bytes);
    expect(sheets.map((s) => [s.sheet, s.data])).toEqual([['cards', [['Hanzi', 'English'], ['你好', 'hello']]]]);
  });

  it('turndown turns HTML into Markdown', () => {
    expect(new TurndownService().turndown('<b>bold</b>')).toBe('**bold**');
  });

  it('DOMPurify is 3.5.0 or later', () => {
    const [major = 0, minor = 0] = DOMPurify.version.split('.').map(Number);
    expect(major * 1000 + minor).toBeGreaterThanOrEqual(3005);
  });
});
```

- [x] **Step 2: Run it; watch it fail.** `make test ARGS=src/convert/libraries.test.ts`. Expected: FAIL with `Error: Cannot find package 'read-excel-file' imported from …/src/convert/libraries.test.ts`, and no tests run.

- [x] **Step 3: Add the libraries,** each through Task 0's check, pinned exactly and with no install scripts. Copy each list the check prints into the commit body.
  1. `make add PKGS="read-excel-file@9.3.17 write-excel-file@4.1.1 fflate@0.8.3"`. Expected, 7 packages, each `ok`: `fflate` 0.8.3 (published 2026-05-16), `node-int64` 0.4.0 (2015-04-04), `read-excel-file` 9.3.17 (2026-11-13), `saxen` 11.2.0 (2026-09-21), `unzipper-esm` 0.13.3 (2026-07-27), `worker-f` 0.1.25 (2026-11-17) and `write-excel-file` 4.1.1 (2026-06-08). Then `npm ls fflate` must show a single `fflate@0.8.3`, deduped: Task 9's worker thresholds were read in it, so another version reruns Task 9's large-spreadsheet test before this task closes.
  2. `make add PKGS="turndown@7.2.5"`. Expected: `@mixmark-io/domino` 2.2.0 (2024-04-06) and `turndown` 7.2.5 (2026-11-04), each `ok`.
  3. `make add DEV=1 PKGS="@types/turndown@5.0.6"`. Expected: `@types/turndown` 5.0.6 (2025-10-26), `ok`.
  4. `make test ARGS=src/convert/libraries.test.ts`. Expected: 2 passed, and the DOMPurify test FAILs, `expected 3004 to be greater than or equal to 3005`.
  5. `make add PKGS="dompurify@3.5.0"`. Expected: `dompurify` 3.5.0 (2026-11-22), `ok`, and the lockfile gains nothing else.

  A list that differs from these is drift, noted under *Built differently*. If the check refuses, or npm stops with `ETARGET` under the cutoff, nothing was added, and the task stops there: a package under 14 days old waits until it is old enough, or a ruling pins an older version, logged on the phase's Q&A page as decided without Dan; a package from another host or with no integrity hash is a stop for Dan.

- [x] **Step 4: Run the checks; they pass.** `make check`: `libraries.test.ts` 3 passed, the sanitiser's tests (`src/render`) and its Chromium probes (`e2e/render.spec.ts`, `e2e/containment.spec.ts`, `e2e/csp.spec.ts`) among them.

- [x] **Step 5: Commit.** Write the message to `$(git rev-parse --git-dir)/COMMIT_MSG`, with the check's lists in place of the `<…>` line:

```text
build(deps): 🤖 add the phase's libraries, and DOMPurify 3.5.0

Every package Phase 3 adds comes in here, through make add's supply
check, so one Tier 1 review covers them (the Phase 3 start council's
simplicity 2, security F3): read-excel-file 9.3.17, write-excel-file
4.1.1 and fflate 0.8.3, the one copy both resolve, for .xlsx; turndown
7.2.5, with @types/turndown 5.0.6 as a dev dependency, for Anki's HTML
fields; and DOMPurify 3.5.0, past GHSA-hrxw-jjj6-2g2j (a
SAFE_FOR_TEMPLATES bypass the app never enabled). None runs an install
script, makes a request or evaluates code. The supply check's lists:
<each make add's lines, as printed>

Failing first: Error: Cannot find package 'read-excel-file' imported from src/convert/libraries.test.ts.

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 0b
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add package.json package-lock.json src/convert/libraries.test.ts
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [x] **Step 6: Review, look forward, close** (*Closing a task*). Tier 1, with the start council's security report (*The supply chain*, its table) as the audit's baseline. The security checklist:
  - **secrets:** no package reads the environment at install (none has an install script) or at run time;
  - **permissions:** no install script (the lockfile's `hasInstallScript` is absent on every new entry); `npm ci` runs with scripts off;
  - **network exposure:** no new package makes a request; the shipped ones are in the lazy chunk only;
  - **failing closed:** every add went through Task 0's check, which refuses rather than guesses;
  - **injection:** no `eval`, `new Function` or `innerHTML` in the shipped packages' code (grep the lazy chunk after `make build`); DOMPurify's allowlists unchanged;
  - **logging:** `read-excel-file` logs step timings only behind a `window.READ_EXCEL_FILE_CHECKPOINTS` flag the app never sets.

  Forward: Tasks 1 and 4 (their Step 1 adds nothing now), Phase 4's Task 1 (its `make add` of `fflate` 0.8.3 now changes no lockfile entry, since it is a direct dependency already). Docs: `README.md`'s stack list, if it names the libraries. **Now:** `Task 0c: docs/architecture.md trimmed to what later plans consume, open.`

***
### Task 0c: docs/architecture.md trimmed to what later plans consume

**Tier:** 3 (docs, and a test of them) · **Scenarios:** none

> **Built differently** (commit c70702f; the rules below stay as planned): the page went from 89,628
> bytes and 644 lines to 49,687 and 574, its longest line 160 characters.
> - **The two `// Phase 7 (moved from Phase 2)` markers stay, word for word,** in `src/store` and
>   `src/progress`, against rule 2's example. Phase 5's Task 2 and its KeptDraft task insert just before
>   them, and Phase 6's backup task quotes one in full. `src/github`'s marker, which no plan quotes, lost
>   its parenthesis.
> - **Signatures and rules that wouldn't fit 160 characters were split.** A few signatures became short
>   multi-line ones (`Settings`, `putLog`, `useReview`, `buildReview` and others), and a rule a later
>   phase keeps became its own `//` line under its signature.
> - **`src/github`'s three Phase 7 error classes moved under its `// Phase 7` marker.**
> - **The diagrams' text has no `;` or `#`,** which Mermaid's sequence parser may end a message at. This
>   is unchecked in a renderer.
> - **`readSpreadsheet` went,** as rule 6 lists. It is in no file under `src/`.

> **Forward (Phase 3 start):** new, from the start council's simplicity 3, the Phase 2 retro ("trim it
> at Phase 3's start") and the Phase 2 end council's simplicity 11. The page is 89.6 KB; its *Module
> interfaces* are 520 lines, 173 of them over 160 characters, and Tasks 1 and 4 to 8 each add to them.
> It is trimmed first, to a map: each name a later plan builds on, with its type and one clause. A test
> holds it there, so each later doc step adds one short line per export.

Listing run: at Phase 3's start, the test's two checks ran as a Node script against `phase-3` at 6e98db5: 173 lines over 160 characters, and eight exports the page doesn't hold: `formatOf` and `nameFromFile` (`src/format`), `resetDb` (`src/store`), `getDeckMedia`, `localDeckUrl`, `DeckMediaRef`, `SpeakResult` and `SideValueProps` (`src/render`). The trim is this task's own writing, so its green run is the build's.

**Files:**
- Create: `src/architecture.test.ts`
- Modify: `docs/architecture.md`

**Interfaces:**
- Consumes: the barrels of the built modules: `src/format/index.ts`, `src/github/index.ts`, `src/store/index.ts`, `src/progress/index.ts`, `src/render/index.ts`, `src/study/index.ts`.
- Produces: `docs/architecture.md` with *Module interfaces* lines of 160 characters or fewer, naming every barrel export; `src/architecture.test.ts`'s `BARRELS`, which Task 6 extends with `src/convert/index.ts`.

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [x] **Step 1: Write the failing test,** `src/architecture.test.ts`:

```ts
// @vitest-environment node
// docs/architecture.md stays a map of the code, not a second copy of it (the Phase 2 retro; the Phase 3
// start council's simplicity 3): each line of its Module interfaces is a name and its type with at
// most one clause, and it names every export of the built modules' barrels, which later plans consume.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const DOC = readFileSync('docs/architecture.md', 'utf8');
const INTERFACES = DOC.slice(DOC.indexOf('## Module interfaces'));
const LONGEST = 160;
const BARRELS = ['src/format/index.ts', 'src/github/index.ts', 'src/store/index.ts', 'src/progress/index.ts', 'src/render/index.ts', 'src/study/index.ts'];

/** The names a barrel exports: `export { a, b as c, type D } from …` and `export type { E } from …`. */
function exported(path: string): string[] {
  const names: string[] = [];
  for (const [, list = ''] of readFileSync(path, 'utf8').matchAll(/export (?:type )?\{([^}]*)\}/g)) {
    for (const item of list.split(',')) {
      const name = item.trim().replace(/^type /, '').split(/\s+as\s+/).at(-1)?.trim();
      if (name) names.push(name);
    }
  }
  return names;
}

describe('docs/architecture.md', () => {
  it(`keeps each line of its Module interfaces to ${LONGEST} characters: a name, its type and one clause`, () => {
    const long = INTERFACES.split('\n').flatMap((line, i) => (line.length > LONGEST ? [`line ${i + 1} of Module interfaces: ${line.length}`] : []));
    expect(long).toEqual([]);
  });

  it.each(BARRELS)('names every export of %s', (path) => {
    expect(exported(path).filter((name) => !new RegExp(`\\b${name}\\b`).test(INTERFACES))).toEqual([]);
  });
});
```

- [x] **Step 2: Run it; watch it fail.** `make test ARGS=src/architecture.test.ts`. Expected: FAIL: the first case lists 173 lines; `src/format/index.ts`'s names `formatOf` and `nameFromFile`, `src/store/index.ts`'s `resetDb`, and `src/render/index.ts`'s `getDeckMedia`, `localDeckUrl`, `DeckMediaRef`, `SpeakResult` and `SideValueProps`; the other three barrel cases pass.

- [x] **Step 3: Trim the page.** Edit `docs/architecture.md` by these rules, until the test passes:
  1. **One line, one name.** Each line in *Module interfaces* is a signature, or a short comment, of 160 characters or fewer: the name, its type, and at most one clause after `//` saying what a caller must know (a unit, a default, what `null` means). The rest of what a line says now goes: the plans and their commit bodies keep it.
  2. **No history.** "built (Task 8a)", "the Phase 2 end council's simplicity 1", "Task 14's review, standards M1", "moved from Phase 2" and the like go, except one phase marker per block heading. Each heading is `` ### `src/<module>` `` and its phases, under 160 characters.
  3. **Keep what later plans consume.** Every name a barrel exports keeps a line, and the eight the test names get one each. A name only a module's own file uses goes, unless a later plan's *Consumes* line names it (grep the Phase 4 to 7 plans for it). Phase 7's planned names stay, one line each.
  4. **Rules a later phase must keep** stay as one comment line each, for example "media keys: `owner/repo@branch:path#sha`, or `local:<deck id>:<path>`, each part percent-encoded".
  5. **The diagrams keep their nodes and edges.** Each node's label becomes its module and what it holds in a few words, with its phases, three `<br/>` lines at most; each edge's label, five words or so. The sequence diagrams' notes become one sentence each.
  6. **The `src/convert` block** keeps Phase 1's planned shape until Phase 3's tasks fill it: under `// Phase 3`, one line for each of `writeCsv`, `writeXlsx`, `readAnkiText`, `writeAnkiText`; under `// Phase 4`, `readApkg`, `writeApkg`, `htmlToMarkdown`, `markdownToHtml`, `ankiGuid` and `ImportedDeck`, as they are, each within 160 characters.

  Then `make test ARGS=src/architecture.test.ts`. Expected: 7 passed.

- [x] **Step 4: Run the checks; they pass.** `make check`.

- [x] **Step 5: Commit.** Write the message to `$(git rev-parse --git-dir)/COMMIT_MSG`:

```text
docs(repo): 🤖 trim docs/architecture.md to what later plans consume

The page had grown to 89.6 KB, its interfaces a second copy of the code
with each line's history (the Phase 2 retro; the Phase 3 start council's
simplicity 3). Each line of Module interfaces is now a name, its type and
at most one clause, 160 characters or fewer, and the diagrams' labels are
names. src/architecture.test.ts holds it there, and checks the page names
every export of the built modules' barrels, which it now does: formatOf,
nameFromFile, resetDb, getDeckMedia, localDeckUrl, DeckMediaRef,
SpeakResult and SideValueProps were missing.

Failing first: 173 lines over 160 characters, and eight barrel exports the page didn't name.

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 0c
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/architecture.test.ts docs/architecture.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [x] **Step 6: Review, look forward, close** (*Closing a task*). Tier 3: the self-review checks that no rule a later phase consumes went (rule 4: media keys, deck ids, the log's layout, the 10 MB and 50 MB limits, the Phase 7 names), against the *Consumes* lines of Phases 4 to 7. Forward: later plans that quote the page (grep `docs/superpowers/plans` for `docs/architecture.md`): Phase 4's Task 5 replaces "the lines under its `// Phase 4` comment", which stay; every Phase 3 doc step below adds one line per export, within 160 characters. Docs: the page itself. **Now:** `Task 1: Spreadsheet .xlsx in and out, open.`

***
### Task 1: Spreadsheet .xlsx in and out

**Tier:** 2 · **Scenarios:** S28, S29, S71 (a hostile workbook)

> **Built differently** (fix round 1 and the cap's direct fix; commits c53a232, 23b82a0, f491bb7,
> 3a54681, 930d25a, 608c792; the listings below stay as planned). The reviews found the planned scan
> weaker than the caps it guards:
> - **The scan:** one forward pass over each sheet's XML, linear in its length, with a step counter
>   that tests read, in place of the regex (quadratic on unclosed tags). It reads prefixed tags and
>   either quote style, and counts every row reference, empty rows included; cells and rows without
>   `r` take the next position.
> - **Refusals:** an `r` that isn't strictly `[A-Z]{1,3}[0-9]+`, an unclosed tag, a DOCTYPE, a
>   missing sheet part, an `_xHHHH_` escape in a relationship Id, Target or r:id, two Ids that clash
>   once decoded, and a deflated part larger than zlib's bound for its declared size. These say the
>   file "isn't an .xlsx workbook this app can read", with why; a reference within reason but past a
>   cap keeps the cap's sentence.
> - **Two sheets only:** read-excel-file reads just the cards sheet and `settings`, by position
>   (`readSheet`), and the other sheets' parts are dropped from the zip it's given; other sheets are
>   still named in the warning. A 20-sheet workbook took 748 MB before.
> - **Ids, Targets and r:id are resolved as the library does,** decoding XML character references
>   only. Sheet names still decode `_xHHHH_`, so an encoded name keeps its formula warning.
> - **Docs:** cells the writer writes are text (`@`); empty cells and whole columns aren't. The number
>   and date wording is narrowed.
> - **Smaller differences:** `architecture.md`'s `readsBack` and `differences` comments sit on their
>   own lines to fit 160 characters, and the fixture files end with a newline.
>
> **Still open** (on the phase-end list, Important): the re-review found shapes where the scan and the
> library still disagree, each padding past the caps (about 50,000 pushes against 1). Ruling, for the
> phase end's fix wave: the library reads only XML the app wrote, namely a `workbook.xml` and
> relationships listing just the two scanned parts, and each sheet written back from the scan's own
> tokens. Then no gap is left between two parsers. Task 6 and Task 9 consume `readXlsx` by its
> signature and messages, which that fix keeps.

> **Forward (Phase 3 start):** rewritten from the start council: the libraries come from Task 0b, so
> this task adds none; `readXlsx` opens a workbook through `openWorkbook`, which refuses one whose parts
> unzip past 50 MB, unzips only its XML (read-excel-file's own unzip ignores its filter and takes every
> part), and refuses a sheet whose used range passes 50,000 rows or 64 columns before the library pads
> every row to it (reliability 1–3, security F7); the widest row is found by a loop, not
> `Math.max(...spread)`; the app's own CSV, opened and saved as `.xlsx` by a spreadsheet, reads back,
> its `#` lines as headers (goal fit 5), proved on XML LibreOffice wrote, not only on the library's
> (goal fit 4); the other sheets, and the cards sheet's formula and error cells, are named in a warning
> (reliability 10); cells are written in the text format (reliability 14), and the written workbook is
> read back, naming any value that wouldn't come back (reliability 7). `src/format` gains
> `differences` (readsBack's comparison, which this writer and Anki text's reuse), `count` (one plural
> helper; simplicity 4) and `separatorFromHeader` in its barrel.

Listing run: at Phase 3's start, in the scratch clone after Tasks 0 to 0b: `xlsx.test.ts` failed first with `Error: Cannot find module './xlsx' imported from …/src/convert/xlsx.test.ts`, `words.test.ts` with `Error: Cannot find module './words' imported from …/src/format/words.test.ts`, and `roundtrip.test.ts`'s readsBack test on "1 cards"; then `xlsx.test.ts` 14 passed in 0.9 s (its 50,000-row sheet included), `words.test.ts` 1, `src/format` all; also under `TZ=UTC`. The fixture is LibreOffice 26.8.3's `--convert-to xlsx` of the sample deck's CSV (`--infilter="CSV:44,34,76,1"`: comma, double quote, UTF-8, the default import), less the parts the reader never opens (`docProps/`, which hold the machine's locale, and the theme).

**Files:**
- Create: `src/convert/limits.ts`, `src/convert/xlsx.ts`, `src/convert/xlsx.test.ts`, `src/convert/test-decks.ts`, `src/format/words.ts`, `src/format/words.test.ts`
- Create: `src/convert/fixtures/libreoffice/workbook.xml`, `workbook.xml.rels`, `styles.xml`, `sharedStrings.xml`, `sheet1.xml`
- Modify: `src/format/deck.ts` (`readsBack`, `differences`), `src/format/index.ts`, `src/format/roundtrip.test.ts` (one message)
- Modify: `docs/deck-format.md` (the `.xlsx` section, just before `## Versions`), `docs/architecture.md`, the spec (*Deck files › Spreadsheets*, one clause)

**Interfaces:**
- Consumes (Phase 1, `src/format`'s barrel):
  - `type Deck, Issue, ParseResult`, where `ParseResult`'s ok side carries `flagged: Issue[]`, each flagged issue marked `flag: true`;
  - `deckFromRows(headerLines: Record<string, string>, rows: string[][], fileName: string): ReadResult`. Header keys are `separator`, `columns`, `deck`, `key`, `tts`, `directions`, `html` and `tags column`; card lines are 1-based indexes into the `rows` passed. It trims values and skips all-empty rows;
  - `checkRead(read: ReadResult): ParseResult`, `formatDirection(d)`, `isHeaderLine(line)`, `parseDeck(text, fileName)`, `readsBack(deck, format?)`;
  - `separatorFromHeader(value: string): string | null` (`src/format/settings.ts`, into the barrel here).
- Consumes (Task 0b): `fflate`'s `unzipSync` and `zipSync`, `read-excel-file/universal`, `write-excel-file/universal`.
- Produces, in `src/format`: `differences(deck: Deck, back: Deck): Issue[]` (readsBack's comparison: the first difference, or `[]`); `readsBack(deck, format?, fileName?)`, its `fileName` the name the file will have; `count(n: number, noun: string, nouns?: string): string`.
- Produces, in `src/convert/limits.ts`: `MAX_IMPORT_BYTES` (10 MB), `MAX_XLSX_BYTES` (50 MB), `MAX_IMPORT_ROWS` (50,000), `MAX_IMPORT_COLUMNS` (64).
- Produces, in `src/convert/xlsx.ts`: `SETTINGS_SHEET`, `columnLetter(index)`, `cellText(value)`, `readXlsx(bytes: ArrayBuffer, fileName: string): Promise<ParseResult>`, `writeXlsx(deck: Deck): Promise<{ blob: Blob; warnings: Issue[] }>`.
- Produces, in `src/convert/test-decks.ts` (tests only): `SAMPLE_NAME`, `SAMPLE_TABLE`, `sampleDeck(): Deck`, `content(deck)`.

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [x] **Step 1: Write the failing tests.** `src/convert/test-decks.ts`:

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

`src/format/words.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { count } from './words';

describe('count', () => {
  it('says a count with its noun, singular only for 1 (the Phase 3 start council, simplicity 4)', () => {
    expect([0, 1, 2].map((n) => count(n, 'card'))).toEqual(['0 cards', '1 card', '2 cards']);
    expect(count(3, 'Again tap')).toBe('3 Again taps');
  });
});
```

In `src/format/roundtrip.test.ts`, both lines expecting `'The deck reads back with 1 cards, not 2.'` now expect `'The deck reads back with 1 card, not 2.'`.

The fixture: the XML parts LibreOffice wrote when it opened `writeCsv(sampleDeck(), ',')` (Task 3's output) and saved it as `.xlsx`, each one line, as written. `src/convert/fixtures/libreoffice/workbook.xml`:

```xml
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:x15="http://schemas.microsoft.com/office/spreadsheetml/2010/11/main" xmlns:xr="http://schemas.microsoft.com/office/spreadsheetml/2014/revision" xmlns:xr6="http://schemas.microsoft.com/office/spreadsheetml/2016/revision6" xmlns:xr10="http://schemas.microsoft.com/office/spreadsheetml/2016/revision10" xmlns:xr2="http://schemas.microsoft.com/office/spreadsheetml/2015/revision2"><fileVersion appName="Calc"/><workbookPr backupFile="false" showObjects="all" date1904="false"/><workbookProtection/><bookViews><workbookView showHorizontalScroll="true" showVerticalScroll="true" showSheetTabs="true" xWindow="0" yWindow="0" windowWidth="16384" windowHeight="8192" tabRatio="500" firstSheet="0" activeTab="0"/></bookViews><sheets><sheet name="hsk-1-first-words" sheetId="1" state="visible" r:id="rId3"/></sheets><calcPr iterateCount="100" refMode="A1" iterate="false" iterateDelta="0.001"/><extLst><ext xmlns:loext="http://schemas.libreoffice.org/" uri="{7626C862-2A13-11E5-B345-FEFF819CDC9F}"><loext:extCalcPr stringRefSyntax="CalcA1"/></ext></extLst></workbook>
```

`src/convert/fixtures/libreoffice/workbook.xml.rels`:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>
</Relationships>
```

`src/convert/fixtures/libreoffice/styles.xml`:

```xml
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="General"/></numFmts><fonts count="5"><font><sz val="10"/><name val="Arial"/><family val="2"/></font><font><sz val="10"/><name val="Arial"/><family val="0"/></font><font><sz val="10"/><name val="Arial"/><family val="0"/></font><font><sz val="10"/><name val="Arial"/><family val="0"/></font><font><sz val="10"/><name val="Linux Libertine G"/><family val="2"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border diagonalUp="false" diagonalDown="false"><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="20"><xf numFmtId="164" fontId="0" fillId="0" borderId="0" applyFont="true" applyBorder="true" applyAlignment="true" applyProtection="true"><alignment horizontal="general" vertical="bottom" textRotation="0" wrapText="false" indent="0" shrinkToFit="false"/><protection locked="true" hidden="false"/></xf><xf numFmtId="0" fontId="1" fillId="0" borderId="0" applyFont="true" applyBorder="false" applyAlignment="false" applyProtection="false"></xf><xf numFmtId="0" fontId="1" fillId="0" borderId="0" applyFont="true" applyBorder="false" applyAlignment="false" applyProtection="false"></xf><xf numFmtId="0" fontId="2" fillId="0" borderId="0" applyFont="true" applyBorder="false" applyAlignment="false" applyProtection="false"></xf><xf numFmtId="0" fontId="2" fillId="0" borderId="0" applyFont="true" applyBorder="false" applyAlignment="false" applyProtection="false"></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" applyFont="true" applyBorder="false" applyAlignment="false" applyProtection="false"></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" applyFont="true" applyBorder="false" applyAlignment="false" applyProtection="false"></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" applyFont="true" applyBorder="false" applyAlignment="false" applyProtection="false"></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" applyFont="true" applyBorder="false" applyAlignment="false" applyProtection="false"></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" applyFont="true" applyBorder="false" applyAlignment="false" applyProtection="false"></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" applyFont="true" applyBorder="false" applyAlignment="false" applyProtection="false"></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" applyFont="true" applyBorder="false" applyAlignment="false" applyProtection="false"></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" applyFont="true" applyBorder="false" applyAlignment="false" applyProtection="false"></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" applyFont="true" applyBorder="false" applyAlignment="false" applyProtection="false"></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" applyFont="true" applyBorder="false" applyAlignment="false" applyProtection="false"></xf><xf numFmtId="43" fontId="1" fillId="0" borderId="0" applyFont="true" applyBorder="false" applyAlignment="false" applyProtection="false"></xf><xf numFmtId="41" fontId="1" fillId="0" borderId="0" applyFont="true" applyBorder="false" applyAlignment="false" applyProtection="false"></xf><xf numFmtId="44" fontId="1" fillId="0" borderId="0" applyFont="true" applyBorder="false" applyAlignment="false" applyProtection="false"></xf><xf numFmtId="42" fontId="1" fillId="0" borderId="0" applyFont="true" applyBorder="false" applyAlignment="false" applyProtection="false"></xf><xf numFmtId="9" fontId="1" fillId="0" borderId="0" applyFont="true" applyBorder="false" applyAlignment="false" applyProtection="false"></xf></cellStyleXfs><cellXfs count="3"><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyFont="false" applyBorder="false" applyAlignment="false" applyProtection="false"><alignment horizontal="general" vertical="bottom" textRotation="0" wrapText="false" indent="0" shrinkToFit="false"/><protection locked="true" hidden="false"/></xf><xf numFmtId="164" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="true" applyBorder="false" applyAlignment="false" applyProtection="false"><alignment horizontal="general" vertical="bottom" textRotation="0" wrapText="false" indent="0" shrinkToFit="false"/><protection locked="true" hidden="false"/></xf><xf numFmtId="164" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="true" applyBorder="false" applyAlignment="true" applyProtection="false"><alignment horizontal="general" vertical="bottom" textRotation="0" wrapText="true" indent="0" shrinkToFit="false"/><protection locked="true" hidden="false"/></xf></cellXfs><cellStyles count="6"><cellStyle name="Normal" xfId="0" builtinId="0"/><cellStyle name="Comma" xfId="15" builtinId="3"/><cellStyle name="Comma [0]" xfId="16" builtinId="6"/><cellStyle name="Currency" xfId="17" builtinId="4"/><cellStyle name="Currency [0]" xfId="18" builtinId="7"/><cellStyle name="Percent" xfId="19" builtinId="5"/></cellStyles></styleSheet>
```

`src/convert/fixtures/libreoffice/sharedStrings.xml`:

```xml
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="27" uniqueCount="26"><si><t xml:space="preserve">#separator:Comma</t></si><si><t xml:space="preserve">#html:false</t></si><si><t xml:space="preserve">#deck:HSK 1 · first words</t></si><si><t xml:space="preserve">#columns:English</t></si><si><t xml:space="preserve">Hanzi</t></si><si><t xml:space="preserve">Pinyin</t></si><si><t xml:space="preserve">Example</t></si><si><t xml:space="preserve">Tags</t></si><si><t xml:space="preserve">#tags column:5</t></si><si><t xml:space="preserve">#key:Hanzi</t></si><si><t xml:space="preserve">#tts:zh-CN</t></si><si><t xml:space="preserve">#directions:Hanzi&gt;English</t></si><si><t xml:space="preserve">Pinyin; English&gt;Hanzi</t></si><si><t xml:space="preserve">hello</t></si><si><t xml:space="preserve">你好</t></si><si><t xml:space="preserve">nǐ hǎo</t></si><si><r><rPr><sz val="10"/><rFont val="Linux Libertine G"/><family val="2"/></rPr><t xml:space="preserve">你好！我叫小明。&#10;</t></r><r><rPr><sz val="10"/><rFont val="Arial"/><family val="2"/></rPr><t xml:space="preserve">(a second line)</t></r></si><si><t xml:space="preserve">greeting hsk1</t></si><si><t xml:space="preserve">thanks</t></si><si><t xml:space="preserve">谢谢</t></si><si><t xml:space="preserve">xièxie</t></si><si><t xml:space="preserve">He said &quot;thanks&quot; | twice</t></si><si><t xml:space="preserve">hsk1</t></si><si><t xml:space="preserve">#hashtag</t></si><si><t xml:space="preserve">井号</t></si><si><t xml:space="preserve">jǐng hào</t></si></sst>
```

`src/convert/fixtures/libreoffice/sheet1.xml`:

```xml
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:x14="http://schemas.microsoft.com/office/spreadsheetml/2009/9/main" xmlns:xr2="http://schemas.microsoft.com/office/spreadsheetml/2015/revision2" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><sheetPr filterMode="false"><pageSetUpPr fitToPage="false"/></sheetPr><dimension ref="A1:E11"/><sheetViews><sheetView showFormulas="false" showGridLines="true" showRowColHeaders="true" showZeros="true" rightToLeft="false" tabSelected="true" showOutlineSymbols="true" defaultGridColor="true" view="normal" topLeftCell="A1" colorId="64" zoomScale="100" zoomScaleNormal="100" zoomScalePageLayoutView="100" workbookViewId="0"><selection pane="topLeft" activeCell="A1" activeCellId="0" sqref="A1"/></sheetView></sheetViews><sheetFormatPr defaultColWidth="11.53515625" defaultRowHeight="12.8" customHeight="false" zeroHeight="false" outlineLevelRow="0" outlineLevelCol="0"></sheetFormatPr><cols><col collapsed="false" customWidth="true" hidden="false" outlineLevel="0" max="1" min="1" style="0" width="22.3"/><col collapsed="false" customWidth="true" hidden="false" outlineLevel="0" max="2" min="2" style="0" width="19.38"/><col collapsed="false" customWidth="true" hidden="false" outlineLevel="0" max="3" min="3" style="0" width="7.83"/><col collapsed="false" customWidth="true" hidden="false" outlineLevel="0" max="4" min="4" style="0" width="20.77"/><col collapsed="false" customWidth="true" hidden="false" outlineLevel="0" max="5" min="5" style="0" width="12.42"/></cols><sheetData><row r="1" customFormat="false" ht="12.8" hidden="false" customHeight="false" outlineLevel="0" collapsed="false"><c r="A1" s="0" t="s"><v>0</v></c></row><row r="2" customFormat="false" ht="12.8" hidden="false" customHeight="false" outlineLevel="0" collapsed="false"><c r="A2" s="0" t="s"><v>1</v></c></row><row r="3" customFormat="false" ht="12.8" hidden="false" customHeight="false" outlineLevel="0" collapsed="false"><c r="A3" s="0" t="s"><v>2</v></c></row><row r="4" customFormat="false" ht="12.8" hidden="false" customHeight="false" outlineLevel="0" collapsed="false"><c r="A4" s="0" t="s"><v>3</v></c><c r="B4" s="0" t="s"><v>4</v></c><c r="C4" s="0" t="s"><v>5</v></c><c r="D4" s="0" t="s"><v>6</v></c><c r="E4" s="0" t="s"><v>7</v></c></row><row r="5" customFormat="false" ht="12.8" hidden="false" customHeight="false" outlineLevel="0" collapsed="false"><c r="A5" s="0" t="s"><v>8</v></c></row><row r="6" customFormat="false" ht="12.8" hidden="false" customHeight="false" outlineLevel="0" collapsed="false"><c r="A6" s="0" t="s"><v>9</v></c></row><row r="7" customFormat="false" ht="12.8" hidden="false" customHeight="false" outlineLevel="0" collapsed="false"><c r="A7" s="0" t="s"><v>10</v></c></row><row r="8" customFormat="false" ht="12.8" hidden="false" customHeight="false" outlineLevel="0" collapsed="false"><c r="A8" s="0" t="s"><v>11</v></c><c r="B8" s="0" t="s"><v>12</v></c><c r="C8" s="0" t="s"><v>5</v></c></row><row r="9" customFormat="false" ht="12.8" hidden="false" customHeight="false" outlineLevel="0" collapsed="false"><c r="A9" s="0" t="s"><v>13</v></c><c r="B9" s="1" t="s"><v>14</v></c><c r="C9" s="0" t="s"><v>15</v></c><c r="D9" s="2" t="s"><v>16</v></c><c r="E9" s="0" t="s"><v>17</v></c></row><row r="10" customFormat="false" ht="12.8" hidden="false" customHeight="false" outlineLevel="0" collapsed="false"><c r="A10" s="0" t="s"><v>18</v></c><c r="B10" s="1" t="s"><v>19</v></c><c r="C10" s="0" t="s"><v>20</v></c><c r="D10" s="0" t="s"><v>21</v></c><c r="E10" s="0" t="s"><v>22</v></c></row><row r="11" customFormat="false" ht="12.8" hidden="false" customHeight="false" outlineLevel="0" collapsed="false"><c r="A11" s="0" t="s"><v>23</v></c><c r="B11" s="1" t="s"><v>24</v></c><c r="C11" s="0" t="s"><v>25</v></c><c r="D11" s="0" t="e"><f aca="false">SUM(A1:A3) @dataclass</f><v>#VALUE!</v></c></row></sheetData><printOptions headings="false" gridLines="false" gridLinesSet="true" horizontalCentered="false" verticalCentered="false"/><pageMargins left="0.7875" right="0.7875" top="1.05277777777778" bottom="1.05277777777778" header="0.7875" footer="0.7875"/><pageSetup paperSize="1" scale="100" fitToWidth="1" fitToHeight="1" pageOrder="downThenOver" orientation="portrait" blackAndWhite="false" draft="false" cellComments="none" firstPageNumber="1" useFirstPageNumber="true" horizontalDpi="300" verticalDpi="300" copies="1"/><headerFooter differentFirst="false" differentOddEven="false"><oddHeader>&amp;C&amp;&quot;Times New Roman&quot;&amp;12&amp;A</oddHeader><oddFooter>&amp;C&amp;&quot;Times New Roman&quot;&amp;12Page &amp;P</oddFooter></headerFooter></worksheet>
```

`src/convert/xlsx.test.ts`:

```ts
// @vitest-environment node
import { readFileSync } from 'node:fs';
import { strToU8, unzipSync, zipSync } from 'fflate';
import readXlsxFile from 'read-excel-file/universal';
import writeXlsxFile from 'write-excel-file/universal';
import { describe, expect, it } from 'vitest';
import { content, SAMPLE_NAME, sampleDeck } from './test-decks';
import { columnLetter, readXlsx, writeXlsx } from './xlsx';

const workbook = async (sheets: { sheet: string; data: unknown[][] }[]) =>
  (await writeXlsxFile(sheets as Parameters<typeof writeXlsxFile>[0]).toBlob()).arrayBuffer();

/** A workbook zipped from XML text, as another program wrote it. */
function zipped(parts: Record<string, string | Uint8Array>): ArrayBuffer {
  const zip = zipSync(Object.fromEntries(Object.entries(parts).map(([path, part]) => [path, typeof part === 'string' ? strToU8(part) : part])));
  return zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.byteLength) as ArrayBuffer;
}

const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const RELS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
/** One sheet named "cards", its XML given: the parts the reader needs and nothing else. */
const oneSheet = (sheetData: string) =>
  zipped({
    'xl/workbook.xml': `<workbook xmlns="${MAIN}" xmlns:r="${RELS}"><sheets><sheet name="cards" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${RELS}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    'xl/worksheets/sheet1.xml': `<worksheet xmlns="${MAIN}"><sheetData>${sheetData}</sheetData></worksheet>`,
  });
const inline = (ref: string, text: string) => `<c r="${ref}" t="inlineStr"><is><t>${text}</t></is></c>`;

/** The XML parts LibreOffice 26.8 wrote when it opened the app's CSV of the sample deck (writeCsv) with its
 * default CSV settings and saved it as .xlsx; the parts read-excel-file needs, as LibreOffice wrote them. */
const libreOffice = () =>
  zipped(
    Object.fromEntries(
      (
        [
          ['xl/workbook.xml', 'workbook.xml'],
          ['xl/_rels/workbook.xml.rels', 'workbook.xml.rels'],
          ['xl/styles.xml', 'styles.xml'],
          ['xl/sharedStrings.xml', 'sharedStrings.xml'],
          ['xl/worksheets/sheet1.xml', 'sheet1.xml'],
        ] as const
      ).map(([path, file]) => [path, readFileSync(new URL(`./fixtures/libreoffice/${file}`, import.meta.url))]),
    ),
  );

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

  it("reads the app's CSV as LibreOffice saved it: its header lines from the first rows, and the formula it made named (S28)", async () => {
    const read = await readXlsx(libreOffice(), 'hsk-1-first-words.xlsx');
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    // LibreOffice read "=SUM(A1:A3) @dataclass" as a formula, which fails: its cell is an error.
    const lost = structuredClone(sampleDeck());
    const third = lost.cards[2];
    if (third) third.values.Example = '';
    expect(content(read.deck)).toEqual(content(lost));
    expect(read.warnings.map((w) => w.message)).toEqual(['The sheet "hsk-1-first-words" holds errors (D11), each read as empty.']);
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

  it('names the sheets it leaves out, and the formulas it reads as values (the Phase 3 start council, reliability 10)', async () => {
    const bytes = await workbook([
      { sheet: 'Chapter 1', data: [['Hanzi', 'English'], ['你好', 'hello'], [{ value: 'LOWER("HI")', type: 'Formula' }, 'hi']] },
      { sheet: 'Chapter 2', data: [['Hanzi', 'English'], ['谢谢', 'thanks']] },
      { sheet: 'Chapter 3', data: [['Hanzi', 'English'], ['茶', 'tea']] },
    ]);
    const read = await readXlsx(bytes, 'chapters.xlsx');
    expect(read.ok && read.warnings.map((w) => w.message)).toEqual([
      'A workbook holds one deck, on its first sheet, so these sheets were left out: "Chapter 2", "Chapter 3".',
      'The sheet "Chapter 1" holds formulas (A3), each read as the value it last showed, or as empty if it never ran.',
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

describe('readXlsx on a huge or hostile workbook (the Phase 3 start council, reliability 1–3)', () => {
  it('reads a sheet that uses 50,000 rows, the most a deck may', async () => {
    const rows = [`<row r="1">${inline('A1', 'Term')}${inline('B1', 'Meaning')}</row>`];
    for (let r = 2; r <= 50_000; r += 1) rows.push(`<row r="${r}">${inline(`A${r}`, `word ${r}`)}${inline(`B${r}`, `${r}`)}</row>`);
    const read = await readXlsx(oneSheet(rows.join('')), 'big.xlsx');
    expect(read.ok && read.deck.cards.length).toBe(49_999);
    expect(read.ok && read.deck.cards.at(-1)?.values).toEqual({ Term: 'word 50000', Meaning: '50000' });
  });

  it('refuses, unread, a sheet with one value past row 50,000 or column BL', async () => {
    const header = `<row r="1">${inline('A1', 'Term')}${inline('B1', 'Meaning')}</row><row r="2">${inline('A2', 'ester')}${inline('B2', 'RCOOR')}</row>`;
    const far = await readXlsx(oneSheet(`${header}<row r="3"><c r="XFD3"><v>1</v></c></row>`), 'wide.xlsx');
    expect(far).toEqual({
      ok: false,
      errors: [{ line: 0, message: 'The sheet "cards" uses 3 rows and 16384 columns; a deck\'s sheet can use 50,000 rows and 64 columns (A to BL). Delete what lies past them, such as a stray value far down or to the right, and import it again.' }],
    });
    const deep = await readXlsx(oneSheet(`${header}<row r="1048576"><c r="A1048576"><v>1</v></c></row>`), 'deep.xlsx');
    expect(deep.ok || deep.errors[0]?.message).toMatch(/^The sheet "cards" uses 1048576 rows and 2 columns;/);
  });

  it('refuses, unzipping nothing, a workbook whose parts would unzip to over 50 MB', async () => {
    const bytes = new Uint8Array(oneSheet(`<row r="1">${inline('A1', 'Term')}</row>`));
    // Each part's size as the zip declares it, in its central directory entry: say the sheet is 60 MB.
    const view = new DataView(bytes.buffer);
    let entry = view.getUint32(bytes.length - 22 + 16, true);
    for (let i = 0; i < 3; i += 1) {
      const name = new TextDecoder().decode(bytes.subarray(entry + 46, entry + 46 + view.getUint16(entry + 28, true)));
      if (name === 'xl/worksheets/sheet1.xml') view.setUint32(entry + 24, 60_000_000, true);
      entry += 46 + view.getUint16(entry + 28, true) + view.getUint16(entry + 30, true) + view.getUint16(entry + 32, true);
    }
    expect(await readXlsx(bytes.buffer, 'bomb.xlsx')).toEqual({
      ok: false,
      errors: [{ line: 0, message: 'bomb.xlsx unzips to more than 50 MB, more than a deck\'s workbook needs. Save the cards alone in a new workbook, or as CSV UTF-8, and import that.' }],
    });
  });
});

describe('columnLetter', () => {
  it('names columns as spreadsheets do', () => {
    expect([0, 25, 26, 63, 701, 702].map(columnLetter)).toEqual(['A', 'Z', 'AA', 'BL', 'ZZ', 'AAA']);
  });
});

describe('writeXlsx', () => {
  it('writes sheet 1 "cards" with the side names first, and sheet 2 "settings"', async () => {
    const { blob, warnings } = await writeXlsx(sampleDeck());
    expect(warnings).toEqual([]);
    const sheets = await readXlsxFile(await blob.arrayBuffer(), { trim: false });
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

  it('writes every cell as text in the text format, so a spreadsheet keeps "=…" and "007" as typed', async () => {
    const parts = unzipSync(new Uint8Array(await (await writeXlsx(sampleDeck())).blob.arrayBuffer()));
    const decode = (path: string) => new TextDecoder().decode(parts[path]);
    expect(decode('xl/worksheets/sheet1.xml')).not.toMatch(/<f>|t="n"/);
    expect(decode('xl/styles.xml')).toContain('formatCode="@"');
  });

  it('reads back as the same deck (S29), and says when a value would not', async () => {
    const deck = sampleDeck();
    const read = await readXlsx(await (await writeXlsx(deck)).blob.arrayBuffer(), `${SAMPLE_NAME}.xlsx`);
    expect(read.ok).toBe(true);
    if (read.ok) expect(content(read.deck)).toEqual(content(deck));
    const bell = structuredClone(deck);
    const second = bell.cards[1];
    if (second) second.values.Example = 'a\u0007b';
    expect((await writeXlsx(bell)).warnings).toEqual([{ line: 0, card: 1, message: "Card 2 (谢谢): its Example side doesn't read back the same." }]);
  });
});
```

- [x] **Step 2: Run them; watch them fail.** `make test ARGS=src/format`, then `make test ARGS=src/convert/xlsx.test.ts`. Expected: `words.test.ts` FAILs with `Error: Cannot find module './words' imported from …/src/format/words.test.ts`, and `roundtrip.test.ts`'s "readsBack names the setting that differs, …" FAILs on `'The deck reads back with 1 cards, not 2.'`; then `xlsx.test.ts` FAILs with `Error: Cannot find module './xlsx' imported from …/src/convert/xlsx.test.ts`, and no tests run.

- [x] **Step 3: Write the code.** `src/format/words.ts`:

```ts
// Words the app says about numbers, one helper everywhere, so nothing says "1 cards" (the Phase 3
// start council's simplicity 4).

/** "1 card", "3 cards": a count and its noun, plural unless the count is 1. */
export function count(n: number, noun: string, nouns = `${noun}s`): string {
  return `${n} ${n === 1 ? noun : nouns}`;
}
```

In `src/format/deck.ts`, add `import { count } from './words';` after the `./validate` import, and replace `readsBack`, from its doc comment to its closing brace, with:

```ts
/**
 * Writes the deck, reads it back under `fileName`, and names what came back different: [] when it
 * reads back as the same deck (values compared trimmed). Every path that saves a deck calls this
 * first. `fileName` is the name the file will have, the deck's own by default: a table written
 * without header lines takes its deck's name from the file's (the Phase 3 start council's
 * reliability 8).
 */
export function readsBack(deck: Deck, format: DeckFormat = deck.format, fileName = `${deck.settings.deck || 'deck'}${format === 'table' ? '.txt' : '.md'}`): Issue[] {
  const read = readDeck(writeDeck(deck, format), fileName);
  if (!read.ok) return read.errors.map((error) => ({ line: 0, message: `The deck doesn't read back: ${error.message}` }));
  return differences(deck, read.deck);
}

/**
 * What `back`, a deck read from a file written from `deck`, holds differently: [] when it is the
 * same deck (values compared trimmed), else the first difference: a setting, a card's side, or the
 * number of cards. readsBack's check, and Phase 3's .xlsx and Anki-text writers'.
 */
export function differences(deck: Deck, back: Deck): Issue[] {
  const { settings } = deck;
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const differs: SettingName | undefined = (
    [
      ['deck', back.settings.deck === settings.deck.trim()],
      ['sides', same(back.settings.sides, settings.sides)],
      ['key', same(back.settings.key, settings.key)],
      ['tts', back.settings.tts === settings.tts],
      ['tags', back.settings.tags === settings.tags],
      ['directions', same(back.settings.directions, settings.directions)],
    ] as [SettingName, boolean][]
  ).find(([, ok]) => !ok)?.[0];
  if (differs) return [{ line: 0, setting: differs, message: `The deck's ${differs} setting doesn't read back the same.` }];
  for (const [index, card] of deck.cards.entries()) {
    const other = back.cards[index] ?? { values: {}, tags: [] };
    for (const side of settings.sides) {
      const want = side === settings.tags ? card.tags.join(' ') : normalValue(card.values[side] ?? '');
      const got = side === settings.tags ? other.tags.join(' ') : normalValue(other.values[side] ?? '');
      if (want !== got) {
        const key = cardKey(deck, card);
        return [{ line: 0, card: index, message: `Card ${index + 1}${key ? ` (${key})` : ''}: its ${side} side doesn't read back the same.` }];
      }
    }
  }
  if (back.cards.length !== deck.cards.length) {
    return [{ line: 0, message: `The deck reads back with ${count(back.cards.length, 'card')}, not ${deck.cards.length}.` }];
  }
  return [];
}
```

In `src/format/index.ts`, the `./deck` line gains `differences` and the `./settings` line `separatorFromHeader`, and a line for `count` goes last:

```ts
export { checkRead, differences, formatOf, parseDeck, readDeck, readsBack, writeDeck } from './deck';
export { formatDirection, nameFromFile, separatorFromHeader } from './settings';
export { count } from './words';
```

`src/convert/limits.ts`:

```ts
// What a file picked for Import may cost, checked before any of it is parsed (the Phase 3 start
// council's reliability 1 to 3 and security F7): a phone's tab must survive a huge or hostile file.
// docs/deck-format.md names each, under "Importing a file".

/** The largest file Import reads at all. */
export const MAX_IMPORT_BYTES = 10_000_000;
/** The most a workbook's parts may unzip to, in all, as the zip declares them. */
export const MAX_XLSX_BYTES = 50_000_000;
/** The most rows a sheet may use (its last value's row), and the most lines a text file may hold. */
export const MAX_IMPORT_ROWS = 50_000;
/** The most columns a sheet may use (A to BL), and the most sides a deck from a file may have. */
export const MAX_IMPORT_COLUMNS = 64;
```

`src/convert/xlsx.ts`. The sheet's cells go to `deckFromRows` and `checkRead`, Phase 1's own reader, so the workbook is the same deck as its table form; only the spreadsheet's padding is dropped first, and messages are renamed to sheet rows:

```ts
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
```

- [x] **Step 4: Update the docs.**
  1. In `docs/deck-format.md`, just before its `## Versions` section. It has no code fences, so the S15 example test has nothing new to parse:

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
     a deck named after the file, keyed on its first side. The app's own CSV or TSV, opened in a
     spreadsheet and saved as a workbook, reads too: its header lines are the first sheet's first rows.
     Every cell reads as text: numbers as written (`3`, `4.5`), dates as `YYYY-MM-DD`, `TRUE` and
     `FALSE`, a formula as the value it last showed, and an empty cell, or an error such as `#N/A`, as
     an empty value. Blank rows, and columns with neither a side name nor a value, are skipped. A
     column with values but no side name is refused. A repeated or empty key is flagged with its row,
     as in the table format. Other sheets, and the cards sheet's formulas and errors, are named in a
     warning. The app writes every cell as text, in a column formatted as text, so a spreadsheet keeps
     a value that starts with `=` as typed. What Import reads at most is under *Importing a file*.
     ```

  2. In the spec's *Deck files › Spreadsheets*, change "and the settings on a second sheet named `settings`." to "and the settings on a second sheet named `settings`, one setting a row: its name, then its value."
  3. In `docs/architecture.md`: under `src/format`, one line each for `differences(deck, back): Issue[]` (readsBack's comparison), `readsBack`'s new `fileName?`, `separatorFromHeader(value): string | null` and `count(n, noun, nouns?): string`; in the `src/convert` block, under `// Phase 3`, `writeXlsx(deck): Promise<{ blob: Blob; warnings: Issue[] }>` in place of its planned line, then `readXlsx(bytes, fileName): Promise<ParseResult>` and one line for `limits.ts`'s four caps. Each within 160 characters (`src/architecture.test.ts`).

- [x] **Step 5: Run the checks; they pass.** `make check`.

- [x] **Step 6: Commit.** Write the message to `$(git rev-parse --git-dir)/COMMIT_MSG`:

```text
feat(convert): 🤖 read and write .xlsx decks, within what a phone can hold

An .xlsx deck holds its cards on the first sheet, with the side names as the
header row, and its settings on a sheet named "settings" (S28, S29). The
cells become a deck through src/format's deckFromRows and checkRead, the
table format's own reader (council Y1), and the app's own CSV saved as .xlsx
by a spreadsheet reads too, its # lines as headers, proved on XML LibreOffice
wrote. Before the library parses anything, a workbook whose parts unzip past
50 MB, or a sheet using more than 50,000 rows or 64 columns, is refused, and
only its XML is unzipped (the Phase 3 start council's reliability 1-3,
security F7). Other sheets, and formula and error cells, are named. Cells are
written as text in the text format, and the written workbook is read back.
src/format gains differences, count and separatorFromHeader in its barrel.

Failing first: Error: Cannot find module './xlsx' imported from src/convert/xlsx.test.ts.

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 1
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/convert/limits.ts src/convert/xlsx.ts src/convert/xlsx.test.ts src/convert/test-decks.ts src/convert/fixtures/libreoffice \
  src/format/words.ts src/format/words.test.ts src/format/deck.ts src/format/index.ts src/format/roundtrip.test.ts \
  docs/deck-format.md docs/architecture.md docs/superpowers/specs/2026-11-30-flashcards-design.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [x] **Step 7: Review, look forward, close** (*Closing a task*). Tier 2: no new dependency (Task 0b's) and no learner data stored; scenario rows S28, S29; the start council's reliability 1–3, 7, 10 and 14, goal fit 4 and 5, security F7. Forward: Tasks 3 and 5a (`test-decks.ts`, `differences`, `count`, `separatorFromHeader`), Task 6 (`readXlsx`, `limits.ts`), Task 8 (`writeXlsx`'s `{ blob, warnings }`), Task 9 (Import now unzips without workers), and Phase 4's plan (it consumes `src/convert`). Spec: set S28 `built`, and make sure the "Phase and task" cell of S28, S29 names Task 1; S71 stays `planned` until Task 6. **Now:** `Task 2: Table ⇄ blocks, open.`

***
### Task 2: Table ⇄ blocks

**Tier:** 2 · **Scenarios:** S30

> **Forward (Phase 3 start):** `convertDeck` takes options, `{ layout?, fileName? }`: given the file's
> name, a table written without header lines gets them when that name wouldn't give the deck's own back,
> and `readsBack` reads it under that name, so a deck from a plain spreadsheet keeps its name
> (the start council's reliability 8). `ConvertError` goes: a writer returns its result, and Export's
> `ExportError` is the page's one error class (simplicity 7).

Listing run: at Phase 3's start, after Task 1: `convert.test.ts` failed first with `Error: Cannot find module './convert' imported from …/src/convert/convert.test.ts`, then 4 passed, also under `TZ=UTC`.

**Files:**
- Create: `src/convert/convert.ts`, `src/convert/convert.test.ts`

**Interfaces:**
- Consumes: Phase 1's `writeDeck`, `parseDeck`, `nameFromFile` and `newTableLayout(fileName: string): TableLayout` (`|` for a `.txt`); Task 1's `readsBack(deck, format?, fileName?)`; Task 1's `test-decks.ts`.
- Produces, in `src/convert/convert.ts`:
  - `type ConvertResult = { ok: true; deck: Deck; text: string } | { ok: false; errors: Issue[] }`
  - `interface ConvertOptions { layout?: TableLayout; fileName?: string }`
  - `convertDeck(deck: Deck, to: DeckFormat, options?: ConvertOptions): ConvertResult`: `writeDeck` after the `readsBack` check (council Y2). A table keeps `layout`, else the deck's own layout, else Phase 1's new one.

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [x] **Step 1: Write the failing test,** `src/convert/convert.test.ts`:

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

  it("keeps a plain spreadsheet's deck name in a file named otherwise, and stays plain where the name comes back (the Phase 3 start council, reliability 8)", () => {
    const plain = parseDeck('English,Hanzi\nhello,你好\n', 'Vocab List.csv');
    if (!plain.ok) throw new Error('the plain sheet reads');
    const renamed = convertDeck(plain.deck, 'table', { fileName: 'vocab-list.csv' });
    expect(renamed.ok && renamed.text.startsWith('#separator:Comma\n')).toBe(true);
    const back = renamed.ok ? parseDeck(renamed.text, 'vocab-list.csv') : null;
    expect(back?.ok && back.deck.settings.deck).toBe('Vocab List');
    const same = convertDeck(plain.deck, 'table', { fileName: 'Vocab List.csv' });
    expect(same.ok && same.text).toBe('English,Hanzi\nhello,你好\n');
  });
});
```

- [x] **Step 2: Run it; watch it fail.** `make test ARGS=src/convert/convert.test.ts`. Expected: FAIL with `Error: Cannot find module './convert' imported from …/src/convert/convert.test.ts`, and no tests run.

- [x] **Step 3: Write the code,** `src/convert/convert.ts`:

```ts
// Table ⇄ blocks (S30): writeDeck in the target format, after src/format's readsBack check, which
// every writer path runs before saving (council R6). Phase 1's block writer escapes a `---` line
// or a line that looks like a side name, so a refusal here is a bug, reported as such.
import { nameFromFile, newTableLayout, readsBack, writeDeck, type Deck, type DeckFormat, type Issue, type TableLayout } from '../format';

export type ConvertResult = { ok: true; deck: Deck; text: string } | { ok: false; errors: Issue[] };

export interface ConvertOptions {
  /** A table's layout; else the deck's own, else Phase 1's new one. */
  layout?: TableLayout;
  /** The file the text goes into. A table written without header lines takes its deck's name from
   * the file's, so it gets them when the file's name wouldn't give the deck's own back (the Phase 3
   * start council's reliability 8). */
  fileName?: string;
}

/** The deck in `to`'s format and its text, checked to read back as the same deck from `fileName`. */
export function convertDeck(deck: Deck, to: DeckFormat, options: ConvertOptions = {}): ConvertResult {
  const layout = options.layout ?? deck.table ?? newTableLayout('deck.txt');
  const named = options.fileName === undefined || nameFromFile(options.fileName) === deck.settings.deck.trim();
  const target: Deck =
    to === 'table'
      ? { format: 'table', settings: deck.settings, cards: deck.cards, table: named ? layout : { ...layout, headerLines: true } }
      : { format: 'blocks', settings: deck.settings, cards: deck.cards };
  const problems = readsBack(target, to, options.fileName);
  return problems.length > 0 ? { ok: false, errors: problems } : { ok: true, deck: target, text: writeDeck(target, to) };
}
```

- [x] **Step 4: Run the checks; they pass.** `make check`.

- [x] **Step 5: Commit.** Write the message to `$(git rev-parse --git-dir)/COMMIT_MSG`:

```text
feat(convert): 🤖 convert decks between table and blocks

convertDeck writes a deck in the other format after src/format's readsBack
check, which every writer path runs before saving (S30, council R6, Y2).
Phase 1's block writer escapes a --- line or a line that looks like a side
name, so a value holding either converts and reads back the same. Given the
file's name, a table without header lines gets them when that name wouldn't
give the deck's own back, so a plain spreadsheet's deck keeps its name (the
Phase 3 start council's reliability 8).

Failing first: Error: Cannot find module './convert' imported from src/convert/convert.test.ts.

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 2
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/convert/convert.ts src/convert/convert.test.ts
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [x] **Step 6: Review, look forward, close** (*Closing a task*). Tier 2; scenario row S30; the start council's reliability 8 and simplicity 7. Forward: Task 3 (`writeCsv` calls `convertDeck`), Task 8 (Export calls it with the file's name), and Phase 5's plan, if its editor converts. Spec: set S30 `built`, and make sure its "Phase and task" cell names Task 2. **Now:** `Task 3: CSV and TSV out, open.`

***
### Task 3: CSV and TSV out

**Tier:** 2 · **Scenarios:** S29

> **Forward (Task 2's close):** `docs/architecture.md`'s Overview now draws `CON` solid, labelled
> "src/convert: xlsx, table ⇄ blocks (Phase 3),<br/>CSV, Anki text (Phase 3, planned),<br/>.apkg via
> sql.js WASM (Phase 4)". This task's doc step also moves CSV out of the planned line, so the label
> reads "xlsx, table ⇄ blocks, CSV (Phase 3),<br/>Anki text (Phase 3, planned)…". Diagrams never wait.

> **Forward (Phase 3 start):** `readSpreadsheet` and `spreadsheet.ts` go: Import has one switch on a
> file's type, `readImport` (Task 6), which sends a `.csv` or `.tsv` straight to `parseDeck`
> (simplicity 5), so the tests of what Excel saves and of non-UTF-8 text move to Task 6's
> `import.test.ts`. `writeCsv` returns `convertDeck`'s result, its text behind the mark, rather than
> throwing (simplicity 7), and takes the file's name, so a plain spreadsheet's deck keeps its name
> (reliability 8).

Listing run: at Phase 3's start, after Task 2: `csv.test.ts` failed first with `Error: Cannot find module './csv' imported from …/src/convert/csv.test.ts`, then 4 passed, also under `TZ=UTC`.

**Files:**
- Create: `src/convert/csv.ts`, `src/convert/csv.test.ts`
- Modify: `docs/deck-format.md` (the CSV and TSV paragraph)

**Interfaces:**
- Consumes: Phase 1's `parseDeck`, whose table reader strips a leading U+FEFF, takes `;` in a `.csv` whose first row has semicolons and no commas, strips Excel's trailing separators from `#` lines, and skips blank rows; Task 2's `convertDeck` and `ConvertResult`; Task 1's `test-decks.ts`.
- Produces, in `src/convert/csv.ts`: `const BOM`, the byte-order mark; `writeCsv(deck: Deck, separator: ',' | '\t', fileName?: string): ConvertResult`, its text starting with the mark.

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [x] **Step 1: Write the failing test,** `src/convert/csv.test.ts`:

```ts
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

  it("keeps a plain spreadsheet's name when the file is named otherwise (the Phase 3 start council, reliability 8)", () => {
    const plain = parseDeck('English,Hanzi\nhello,你好\n', 'Vocab List.csv');
    if (!plain.ok) throw new Error('the plain sheet reads');
    const read = parseDeck(text(writeCsv(plain.deck, ',', 'vocab-list.csv')), 'vocab-list.csv');
    expect(read.ok && read.deck.settings.deck).toBe('Vocab List');
    expect(text(writeCsv(plain.deck, ',', 'Vocab List.csv'))).toBe(`${BOM}English,Hanzi\nhello,你好\n`);
  });
});
```

- [x] **Step 2: Run it; watch it fail.** `make test ARGS=src/convert/csv.test.ts`. Expected: FAIL with `Error: Cannot find module './csv' imported from …/src/convert/csv.test.ts`, and no tests run.

- [x] **Step 3: Write the code,** `src/convert/csv.ts`:

```ts
// CSV and TSV: the table format with a comma or a tab as the separator (spec, Deck files ›
// Spreadsheets), written by src/format's writer behind a UTF-8 byte-order mark for Excel. Reading
// is src/format's too: its table reader takes Excel's ";" and padded "#" lines (council Y1), and
// Import sends a .csv or .tsv straight to parseDeck (Task 6).
import type { Deck } from '../format';
import { convertDeck, type ConvertResult } from './convert';

export const BOM = '\uFEFF';

/** A deck as CSV or TSV text, starting with U+FEFF, after convertDeck's read-back check; `fileName` as convertDeck's. */
export function writeCsv(deck: Deck, separator: ',' | '\t', fileName?: string): ConvertResult {
  const layout = { separator, html: deck.table?.html ?? false, headerLines: deck.table?.headerLines ?? true };
  const converted = convertDeck(deck, 'table', fileName === undefined ? { layout } : { layout, fileName });
  return converted.ok ? { ...converted, text: BOM + converted.text } : converted;
}
```

- [x] **Step 4: Update the docs.** Add to `docs/deck-format.md`, just before Task 1's `## Excel workbooks (.xlsx)` section:

  ```markdown
  ## CSV and TSV from the app

  The app writes a `.csv` or `.tsv` deck with a UTF-8 byte-order mark first, so Excel shows Hanzi
  correctly, and reads it with or without one. A file that isn't UTF-8 is refused: in Excel, save it
  as "CSV UTF-8 (Comma delimited)". A deck whose name its file's name wouldn't give back is written
  with its header lines, so it keeps its name. To edit a deck in Excel, prefer `.xlsx`: a spreadsheet
  may read a CSV cell that starts with `=`, `+`, `-`, `@` or `"` (after any white space) as a
  formula, a deck name, side name or tag included, and the app warns when an export has one.
  ```

- [x] **Step 5: Run the checks; they pass.** `make check`.

- [x] **Step 6: Commit.** Write the message to `$(git rev-parse --git-dir)/COMMIT_MSG`:

```text
feat(convert): 🤖 write decks as CSV and TSV

writeCsv writes the table format with a comma or a tab behind a UTF-8
byte-order mark, after convertDeck's read-back check (S29), and returns its
result rather than throwing (the Phase 3 start council's simplicity 7).
Given the file's name, a plain spreadsheet's deck gets its header lines and
keeps its name (reliability 8). Reading stays src/format's: Import sends a
.csv or .tsv straight to parseDeck (Task 6).

Failing first: Error: Cannot find module './csv' imported from src/convert/csv.test.ts.

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 3
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/convert/csv.ts src/convert/csv.test.ts docs/deck-format.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [x] **Step 7: Review, look forward, close** (*Closing a task*). Tier 2; scenario row S29; the start council's simplicity 5 and 7, reliability 8. Forward: Task 6 (it reads `.csv` and `.tsv`, and tests what Excel saves), Task 8 (`writeCsv`'s result and file name). Spec: set S29's proof to name `src/convert/csv.test.ts` beside `xlsx.test.ts`, and its "Phase and task" cell Task 3. **Now:** `Task 4: HTML ⇄ Markdown for Anki fields, open.`

***
### Task 4: HTML ⇄ Markdown for Anki fields

**Tier:** 2 · **Scenarios:** S31

> **Built differently** (fix round 1 and the cap's direct fix; commits b45fb84 to 4c81525, c6638fc; the
> listings below stay as planned). The reviews found the planned converter slow and leaky on untrusted
> Anki HTML:
> - **Unescaping:** `unescape` judges each blank-line block on its own, at most 16 single-backslash
>   trials a block (`unescapeWork.parses` counts them for tests). A value holding a code fence is
>   judged whole, and a block over 4,096 characters keeps its escapes unjudged. A 4,000-character
>   snake_case field took 20.8 s, and now takes about 47 ms.
> - **Maths:** the TeX inside `\(…\)` and `\[…\]` is trimmed, so `\( x^2 \)` stays maths, and a
>   literal `$` is escaped, so `$x=$y;` isn't maths.
> - **Placeholders:** U+E000 and U+E001 in the input become U+FFFD before placeholders are kept.
> - **Sound tags** match `[sound:…]` without `]`, and are kept only if their decoded text holds no `<`
>   or `>`.
> - **Bare links:** `bareLink` applies only to an `https:` address with no white space, `<` or `>`. It
>   isn't put through turndown's escape, which broke the round trip.
> - **`exportTarget`** keeps `https:` or a media path, read percent-decoded. It refuses bad encoding, a
>   leading `/` or `\`, any `\`, `?` or `#`, a `.` or `..` segment, and a first segment `_anki` (ruling
>   R8). A file named with a bare `%`, such as `100%.png`, is dropped on export.
> - **`<ol start>`** that isn't a number counts from 1.
> - **`ttsFromAnki`** has its own line in `docs/architecture.md`.

> **Forward (Phase 3 start):** `turndown` comes from Task 0b, so this task adds no library and stays
> Tier 2. A value the app writes comes back as written (the start council's reliability 7): a `<br>` is
> a line break without trailing spaces (the app renders with `breaks: true`), list markers take one
> space, a link whose text is its address stays a bare address, and each backslash turndown adds is
> kept only where the value would show differently without it, judged by `marked` set up as the app's
> renderer, raw HTML left as HTML (so `List\<String>` keeps its backslash, and `a_b_c` loses its).
> `ttsToAnki` returns `null` for a language that isn't a BCP 47 tag (`LANGUAGE_TAG`), so a deck's
> `tts` setting never reaches a field's markup (security F1; the automated review's finding on this
> file).

`docs/architecture.md` lists `htmlToMarkdown` and `markdownToHtml` under Phase 4. They move to Phase 3 because Anki's plain-text export writes `#html:true` fields. Phase 4's plan consumes them, with `ttsToAnki`, `ttsFromAnki` and `exportTarget`.

Listing run: at Phase 3's start, after Task 3: `html.test.ts` failed first with `Error: Cannot find module './html' imported from …/src/convert/html.test.ts`, then 15 passed, with `turndown` 7.2.5, `marked` 18.2.1 and Vitest 5.1.0.

**Files:**
- Create: `src/convert/html.ts`, `src/convert/html.test.ts`
- Modify: `docs/architecture.md` (the `src/convert` block)

**Interfaces:**
- Consumes: `marked` 18.2.1 (Phase 1's pin): `new Marked({ …, extensions, renderer })`, and `parse(md, { async: false })`; `turndown` 7.2.5 (Task 0b): `addRule`, `remove`, `escape`, and its `br` option.
- Produces, in `src/convert/html.ts`:
  - `htmlToMarkdown(html: string): string` and `markdownToHtml(md: string): string`
  - `exportTarget(url: string): string | null`, which keeps an `https:` or relative link target and drops anything else (council S15)
  - `LANGUAGE_TAG: RegExp`, a BCP 47 tag as a deck's `tts` names one
  - `ttsToAnki(text: string, lang: string): string | null` (null when `lang` isn't a language tag) and `ttsFromAnki(field: string): { text: string; lang: string } | null`, for Anki's speech tag (council G14)
  - `decodeEntities(text: string): string`, `escapeHtml(text: string): string`

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [x] **Step 1: Write the failing test,** `src/convert/html.test.ts`:

```ts
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { exportTarget, htmlToMarkdown, markdownToHtml, ttsFromAnki, ttsToAnki } from './html';

describe('htmlToMarkdown', () => {
  it('turns Anki field HTML into Markdown', () => {
    expect(htmlToMarkdown('<b>bold</b> and <i>it</i>')).toBe('**bold** and *it*');
    expect(htmlToMarkdown('你好<br>nǐ hǎo')).toBe('你好\nnǐ hǎo');
    expect(htmlToMarkdown('<div>Protonate</div><div>Attack</div>')).toBe('Protonate\n\nAttack');
    expect(htmlToMarkdown('<ol><li>one</li><li>two</li></ol>')).toBe('1. one\n2. two');
    expect(htmlToMarkdown('<ul><li>one</li><li>two</li></ul>')).toBe('- one\n- two');
  });

  it("keeps a backslash only where the value would show differently without it (the Phase 3 start council's reliability 7)", () => {
    expect(htmlToMarkdown('a_b_c x * y [x] #hashtag')).toBe('a_b_c x * y [x] #hashtag');
    expect(htmlToMarkdown('=SUM(A1:A3) @dataclass')).toBe('=SUM(A1:A3) @dataclass');
    expect(htmlToMarkdown('C:\\Users\\dan')).toBe('C:\\Users\\dan');
    expect(htmlToMarkdown('2026. a year')).toBe('2026\\. a year');
    expect(htmlToMarkdown('*not emphasis*')).toBe('*not emphasis\\*');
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

  it("round-trips what turndown would otherwise change: _, \\, <, >, line breaks, a leading =, lists and bare links (reliability 7)", () => {
    for (const md of ['a_b_c', 'C:\\Users\\dan', 'x * y', 'a < b > c', 'line one\nline two', '=SUM(A1:A3) @dataclass', '1. step\n2. next', '- item', '[x]', 'https://example.org/a_b']) {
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

  it("writes no tag for a language that isn't a BCP 47 tag, and escapes the text (security F1)", () => {
    expect(ttsToAnki('你好', 'zh]<img src=x onerror=alert(1)>[x')).toBeNull();
    expect(ttsToAnki('你好', 'zh CN')).toBeNull();
    expect(ttsToAnki('<b>hi</b>', 'yue-Hant-HK')).toBe('[anki:tts lang=yue_Hant_HK]&lt;b&gt;hi&lt;/b&gt;[/anki:tts]');
  });
});
```

- [x] **Step 2: Run it; watch it fail.** `make test ARGS=src/convert/html.test.ts`. Expected: FAIL with `Error: Cannot find module './html' imported from …/src/convert/html.test.ts`, and no tests run.

- [x] **Step 3: Write the code,** `src/convert/html.ts`. Maths and `[sound:]` tags become placeholders before either converter runs, so turndown's escaping never reaches them. `$…$` is a `marked` inline extension, so code spans keep their dollar signs. Raw HTML in a side is escaped, never passed through. Links and images keep only `https:` and relative targets.

```ts
// HTML ⇄ Markdown for Anki fields. Anki stores fields as HTML with MathJax maths (\(…\), \[…\])
// and [sound:…] tags; decks here hold Markdown with $…$ and $$…$$. Both directions keep maths and
// sound tags out of the converters' escaping by swapping them for placeholders first. A value the
// app writes comes back as written (the Phase 3 start council's reliability 7): a line break is a
// line break, list markers take one space, a link whose text is its address stays bare, and each
// backslash turndown adds is kept only where the value would show differently without it.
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

// What a value shows in the app, as far as Markdown decides it: marked as src/render sets it up (GFM,
// a line break a break), with $ maths, and raw HTML left as HTML. Only for comparing two values.
const shown = new Marked({ gfm: true, breaks: true, async: false, extensions: [maths] });

const turndown = new TurndownService({
  headingStyle: 'atx',
  codeBlockStyle: 'fenced',
  bulletListMarker: '-',
  emDelimiter: '*',
  strongDelimiter: '**',
  br: '', // a <br> is a line break, which the app's renderer shows as one (breaks: true)
});
turndown.remove(['script', 'style']);
const escapeMarkdown = turndown.escape.bind(turndown);
// A literal "<" in a field must stay text: escaped, it can't open an HTML tag in the Markdown.
turndown.escape = (text: string) => escapeMarkdown(text).replace(/</g, '\\<');
// List items as the app writes them, one space after the marker: "1. step", "- item".
turndown.addRule('listItem', {
  filter: 'li',
  replacement(content, node) {
    const parent = node.parentNode as Element | null;
    const ordered = parent?.nodeName === 'OL';
    const prefix = ordered ? `${Number(parent.getAttribute('start') ?? 1) + Array.prototype.indexOf.call(parent.children, node)}. ` : '- ';
    const paragraph = /\n$/.test(content);
    const body = `${content.replace(/^\n+|\n+$/g, '')}${paragraph ? '\n' : ''}`.replace(/\n/g, `\n${' '.repeat(prefix.length)}`);
    return prefix + body + (node.nextSibling ? '\n' : '');
  },
});
// A link whose text is its own address is a bare address, as written (marked made it a link).
turndown.addRule('bareLink', {
  filter: (node) => node.nodeName === 'A' && node.getAttribute('href') !== null && node.getAttribute('href') === node.textContent,
  replacement: (_, node) => (node as Element).getAttribute('href') ?? '',
});

/** Turndown's Markdown without each backslash the value shows the same without: "a\_b" → "a_b", but "\<b>" stays. */
function unescape(md: string): string {
  const want = shown.parse(md, { async: false });
  let out = md;
  for (let at = out.indexOf('\\'); at >= 0; at = out.indexOf('\\', at + 1)) {
    const without = out.slice(0, at) + out.slice(at + 1);
    if (shown.parse(without, { async: false }) === want) out = without;
  }
  return out;
}

/** Anki field HTML → the Markdown a side holds. */
export function htmlToMarkdown(html: string): string {
  const kept: string[] = [];
  const keep = (text: string) => `${OPEN}${kept.push(text) - 1}${CLOSE}`;
  const safe = html
    .replace(/\\\[([\s\S]+?)\\\]/g, (_, tex: string) => keep(`$$${decodeEntities(tex)}$$`))
    .replace(/\\\(([\s\S]+?)\\\)/g, (_, tex: string) => keep(`$${decodeEntities(tex)}$`))
    .replace(/\[sound:[^\]]*\]/g, (sound) => keep(decodeEntities(sound)));
  return unescape(turndown.turndown(safe))
    .replace(PLACEHOLDER, (_, index: string) => kept[Number(index)] ?? '')
    .replace(/\u00a0/g, ' ')
    .trim();
}

/** A BCP 47 language tag, as a deck's `tts` setting names one: "zh-CN", "en", "yue-Hant-HK" (the Phase 3 start council's security F1). */
export const LANGUAGE_TAG = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{1,8})*$/;

const TTS_TAG = /^\[anki:tts\b([^\]]*)\]([\s\S]*?)\[\/anki:tts\]$/;

/** A `tts:` value's text as Anki's speech tag (council G14): "你好" in zh-CN → [anki:tts lang=zh_CN]你好[/anki:tts].
 * Null when `lang` isn't a language tag: a deck's setting never reaches a field's markup (security F1). */
export function ttsToAnki(text: string, lang: string): string | null {
  if (!LANGUAGE_TAG.test(lang)) return null;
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

- [x] **Step 4: Update the docs.** In `docs/architecture.md`'s `src/convert` block, move `htmlToMarkdown` and `markdownToHtml` from under `// Phase 4` to under `// Phase 3`, and add after them, each within 160 characters:

  ```ts
  export function ttsToAnki(text: string, lang: string): string | null;  // and ttsFromAnki; null for a lang LANGUAGE_TAG refuses
  export const LANGUAGE_TAG: RegExp;                                     // a BCP 47 tag, as a deck's tts names one
  ```

- [x] **Step 5: Run the checks; they pass.** `make check`.

- [x] **Step 6: Commit.** Write the message to `$(git rev-parse --git-dir)/COMMIT_MSG`:

```text
feat(convert): 🤖 turn Anki field HTML into Markdown and back

Anki's text export writes fields as HTML with MathJax maths and [sound:] tags;
decks hold Markdown with $ maths (S31). htmlToMarkdown (turndown) and
markdownToHtml (marked) keep maths and sound tags out of each converter's
escaping, drop scripts and styles, escape raw HTML on the way out, and keep
only https and relative link targets (council S15). A value comes back as
written: a line break stays one, lists keep one space, a bare address stays
bare, and a backslash stays only where the value would show differently
without it (the Phase 3 start council's reliability 7). ttsToAnki writes a
speech tag only for a BCP 47 language (security F1). Moved from Phase 4,
which consumes them.

Failing first: Error: Cannot find module './html' imported from src/convert/html.test.ts.

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 4
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/convert/html.ts src/convert/html.test.ts docs/architecture.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [x] **Step 7: Review, look forward, close** (*Closing a task*). Tier 2; scenario row S31; the start council's reliability 7 and security F1, field by field against S15 (security F3's note on Task 5). Forward: Task 5b (it writes fields with them) and Phase 4's plan (it consumes `htmlToMarkdown`, `markdownToHtml`, `ttsToAnki`, now `string | null`, `ttsFromAnki` and `exportTarget`; its Task 4's expectations follow this output). Spec: none yet (S31 waits for Task 5b). **Now:** `Task 5a: Reading Anki plain text, open.`

***
### Task 5a: Reading Anki plain text

**Tier:** 2 · **Scenarios:** S31 (the reading half), S71 (50,000 lines read without a stack overflow)

> **Built differently** (fix round 1 and the cap's direct fix; commits 6ccf162 to 5703a68, 7a64ab9; the
> listings below stay as planned). The reviews found a hostile Anki file could cost far more than its
> size, and some decks read wrong:
> - **Caps before building:** a row, or a `#columns:` line, wider than 64 sides is refused as it is
>   read; a tags line whose length times the notes passes 10 MB is refused before copying. Both
>   refusals give line 0.
> - **`distinctPaths`** reserves every original path first, then numbers each repeat from a per-stem
>   counter, so the work is linear and a repeat never takes another deck's own path.
> - **`MEDIA_FILE`** scans a cell in one pass. It is now exported.
> - **Decks:** each deck keeps its own speech language. `isAnkiText` passes blank lines among header
>   lines.
> - **Names:** deck and note-type names have their white space folded, and decks are grouped on
>   `JSON.stringify([deck, notetype])`.
> - **Parsing:** `#columns:` is parsed through `rowsOf`, so a bad quote there is a result on its own
>   line, not a throw. `blankComments` opens a quote only at a cell's start.
> - **`fileBase`** keeps a combining mark only after a letter or digit, so Hindi stems keep their vowel
>   signs and an emoji's variation selector isn't a file name.
> - **`isKey`** trims for sameness.
> - **Smaller differences:** the `CON` label reads "Anki text (Phase 3; the reading half built)". M2 and
>   M3 share commit 5edc0d0.

> **Forward (Phase 3 start):** the old Task 5 split in two (the start council's simplicity 13): this
> half reads Anki's text; Task 5b writes it and adds `make anki-check`. Since the old listing:
> `readRows` still throws on an unclosed quote, so `readAnkiText` catches it and gives the file's own
> line (Phase 1's Task 5 Minor); the header parser takes the separator through Phase 1's
> `separatorFromHeader` and the deck's fallback name through `nameFromFile` (simplicity 6); the widest
> row is a loop, not `Math.max(...spread)`, which overflowed past about 120,000 notes (reliability 3);
> two Anki decks whose names make one file name get their own, numbered (`distinctPaths`; reliability
> 4, security F6); `fileBase` leaves the `deck` fallback to `suggestedPath`, so the Library's paste can
> use it (Task 7a); and a `<br>` reads as a plain line break (Task 4).

Anki's own source decides what the reader takes. `rslib/src/import_export/text/csv/metadata.rs` reads every leading `#` line as a header and ignores keys it doesn't know (`_ => ()`). `import.rs` builds its reader with `.comment(Some(b'#'))`, so any later row that starts with `#` is skipped.

Listing run: at Phase 3's start, after Task 4: `paths.test.ts`, `anki-key.test.ts` and `anki-text.test.ts` each failed first with `Error: Cannot find module './paths' imported from …` (and `'./anki-key'`, `'./anki-text'`), and no tests ran; then 3, 4 and 9 passed (the 50,000-line file included), also under `TZ=UTC`; `tsc` and ESLint clean on this half alone.

**Files:**
- Create: `src/convert/types.ts`, `src/convert/paths.ts`, `src/convert/paths.test.ts`, `src/convert/anki-key.ts`, `src/convert/anki-key.test.ts`, `src/convert/anki-text.ts`, `src/convert/anki-text.test.ts`
- Modify: `src/convert/test-decks.ts` (the check deck), `docs/architecture.md` (the `src/convert` block)

**Interfaces:**
- Consumes:
  - from Phase 1, `readRows(text: string, separator: string): { cells: string[][]; lines: number[] }`, which splits with Anki's quoting, trims, skips blank rows and treats no `#` row specially. It throws an `Error` whose message starts `Line N opens a quoted cell that never closes.`, N counted from the first line of the text it was given. Also `deckFromRows`, `checkRead`, `formatDirection` and `nameFromFile`, all from the `src/format` barrel, and Task 1's `separatorFromHeader`;
  - from Task 4, `htmlToMarkdown` and `ttsFromAnki`.
- Produces:
  - `src/convert/types.ts`: `interface ImportedDeck { deck: Deck; media: Map<string, Uint8Array>; suggestedPath: string; warnings: Issue[] }` (moved here from Phase 4, gaining `warnings`; media keys are paths relative to the deck file, `media/hello.mp3`) and `type ImportResult = { ok: true; decks: ImportedDeck[] } | { ok: false; errors: Issue[] }`;
  - `src/convert/paths.ts`: `fileBase(name: string): string` (lower case, NFC, each run of characters other than Unicode letters and digits as `-`; `""` when nothing is left), `suggestedPath(deckName: string, format?: DeckFormat): string` (`deck.txt` when the name gives nothing), `distinctPaths(paths: string[]): string[]`;
  - `src/convert/anki-key.ts` (council G2; Phase 4's `.apkg` reader consumes it): `ANKI_ID_SIDE`, `AnkiKeyChoice`, `chooseAnkiKey(fields, notes, sortField, guids)`;
  - `src/convert/anki-text.ts`: `isAnkiText(text: string): boolean`, `readAnkiText(text: string, fileName: string): ImportResult` (one deck per Anki deck and note type);
  - `src/convert/test-decks.ts`, for tests: `CHECK_DECK`, `checkDeck(): Deck`.

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [x] **Step 1: Write the failing tests.** Add to `src/convert/test-decks.ts`, just above `export function sampleDeck()`:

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
import { distinctPaths, fileBase, suggestedPath } from './paths';

describe('fileBase', () => {
  it('lower-cases a deck name and joins its words with -, in any script', () => {
    expect(fileBase('HSK 1 · first words')).toBe('hsk-1-first-words');
    expect(fileBase('汉语 1')).toBe('汉语-1');
    expect(fileBase('Chinese::HSK 1')).toBe('chinese-hsk-1');
    expect(fileBase('  ../  ')).toBe('');
    // A name typed on a Mac may come decomposed (NFD): it makes the same stem as the composed one.
    expect(fileBase('Pínyìn'.normalize('NFD'))).toBe(fileBase('Pínyìn'));
  });
});

describe('suggestedPath', () => {
  it('adds the native extension of the format, and names a deck with no letter or digit "deck"', () => {
    expect(suggestedPath('Named reactions')).toBe('named-reactions.txt');
    expect(suggestedPath('Named reactions', 'blocks')).toBe('named-reactions.md');
    expect(suggestedPath('  ../  ')).toBe('deck.txt');
  });
});

describe('distinctPaths', () => {
  it("numbers a path that repeats, as a pasted deck's name is numbered (the Phase 3 start council, reliability 4)", () => {
    expect(distinctPaths(['verbs.txt', 'nouns.txt', 'verbs.txt', 'verbs.txt'])).toEqual(['verbs.txt', 'nouns.txt', 'verbs-2.txt', 'verbs-3.txt']);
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
import { isAnkiText, readAnkiText } from './anki-text';
import { CHECK_DECK } from './test-decks';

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
      { values: { Front: '你好', Back: 'hello\n**greeting**' }, tags: ['hsk1', 'greeting'] },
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

  it("gives two Anki decks whose names make one file name their own, so neither replaces the other (the Phase 3 start council, reliability 4)", () => {
    const read = readAnkiText('#separator:tab\n#html:false\n#deck column:1\nVerbs (irregular)\t走\twalk\nVerbs irregular\t跑\trun\n', 'v.txt');
    expect(read.ok && read.decks.map((d) => [d.deck.settings.deck, d.suggestedPath])).toEqual([
      ['Verbs (irregular)', 'verbs-irregular.txt'],
      ['Verbs irregular', 'verbs-irregular-2.txt'],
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

  it('reads 50,000 lines, the most an import takes, as one deck (the Phase 3 start council, reliability 3)', () => {
    const notes = Array.from({ length: 49_998 }, (_, i) => `word ${i}\tmeaning ${i}`);
    const read = readAnkiText(['#separator:tab', '#html:false', ...notes, ''].join('\n'), 'big.txt');
    expect(read.ok && read.decks[0]?.deck.cards.length).toBe(49_998);
  });
});

describe('isAnkiText', () => {
  it("tells Anki's text from the app's table format", () => {
    expect(isAnkiText(ANKI_EXPORT)).toBe(true);
    expect(isAnkiText(CHECK_DECK)).toBe(false);
    expect(isAnkiText('English|Hanzi\nhello|你好\n')).toBe(false);
  });
});
```

- [x] **Step 2: Run them; watch them fail.** `make test ARGS=src/convert/paths.test.ts`, then the same for `anki-key.test.ts` and `anki-text.test.ts`. Expected: each FAILs with `Error: Cannot find module './paths' imported from …` (and `'./anki-key'`, `'./anki-text'`), and no tests run.

- [x] **Step 3: Write the code.** `src/convert/types.ts`:

```ts
import type { Deck, Issue } from '../format';

/** One deck an import found, ready to preview, study on this device, or download as a deck file. */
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

/** A deck name as a file name's stem: lower case, each run of characters other than letters and
 * digits (in any script) as "-". "HSK 1 · first words" → "hsk-1-first-words"; "汉语 1" → "汉语-1";
 * "" when nothing is left. The Library's paste names a deck with it too. */
export function fileBase(name: string): string {
  return name
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
}

/** The file a deck would be saved as: "hsk-1.txt", or "hsk-1.md" for blocks; "deck.txt" when its name has no letter or digit. */
export function suggestedPath(deckName: string, format: DeckFormat = 'table'): string {
  return `${fileBase(deckName) || 'deck'}.${format === 'blocks' ? 'md' : 'txt'}`;
}

/** The paths with each repeat numbered, as a pasted deck's are: "verbs.txt", "verbs-2.txt", … (the Phase 3
 * start council's reliability 4). */
export function distinctPaths(paths: string[]): string[] {
  const taken = new Set<string>();
  return paths.map((path) => {
    const dot = path.lastIndexOf('.');
    const [stem, ext] = dot > 0 ? [path.slice(0, dot), path.slice(dot)] : [path, ''];
    let candidate = path;
    for (let n = 2; taken.has(candidate); n += 1) candidate = `${stem}-${n}${ext}`;
    taken.add(candidate);
    return candidate;
  });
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

`src/convert/anki-text.ts`, the reading half; Task 5b adds the writer:

```ts
// Anki's plain text (S31). Anki 2.1.55 and later write and read header lines at the top of the
// file: #separator, #html, #columns, #deck, #notetype, #tags, and "#guid / #notetype / #deck /
// #tags column:N". Anki's text import reads every leading "#" line as a header and ignores keys it
// doesn't know, and skips any later row starting with "#" as a comment; `make anki-check` imports
// this module's output with Anki's own code (scripts/anki_check.py) to prove it.
import { checkRead, deckFromRows, formatDirection, nameFromFile, readRows, separatorFromHeader, type Issue } from '../format';
import { chooseAnkiKey } from './anki-key';
import { htmlToMarkdown, ttsFromAnki } from './html';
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
  // The widest row, by a loop: a spread of every note's width overflows the stack past about 120,000
  // notes (the Phase 3 start council's reliability 3).
  let width = labels?.length ?? 0;
  for (const note of notes) width = Math.max(width, note.cells.length);
  const fieldColumns = Array.from({ length: width }, (_, i) => i).filter((i) => !roles.has(i));
  const fallbackDeck = header.deck || nameFromFile(fileName);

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
  if (errors.length > 0) return { ok: false, errors };
  // Two Anki decks whose names make one file name ("Verbs (irregular)", "Verbs irregular") get their
  // own, numbered as a pasted deck's are, so neither replaces the other (reliability 4, security F6).
  const paths = distinctPaths(decks.map((d) => d.suggestedPath));
  return { ok: true, decks: decks.map((d, i) => ({ ...d, suggestedPath: paths[i] ?? d.suggestedPath })) };
}
```

- [x] **Step 4: Update the docs.** In `docs/architecture.md`'s `src/convert` block, under `// Phase 3`, replace the planned `readAnkiText` line with these, each within 160 characters, then delete the `ImportedDeck` line under `// Phase 4`:

  ```ts
  export function readAnkiText(text: string, fileName: string): ImportResult; // one deck per Anki deck and note type
  export function isAnkiText(text: string): boolean;                          // Anki's header lines, not the table format's
  export interface ImportedDeck { deck: Deck; media: Map<string, Uint8Array>; suggestedPath: string; warnings: Issue[] }
  export type ImportResult = { ok: true; decks: ImportedDeck[] } | { ok: false; errors: Issue[] };
  export function chooseAnkiKey(fields, notes, sortField, guids): AnkiKeyChoice;  // G2; Phase 4's .apkg reader too
  export function fileBase(name: string): string;                             // "HSK 1 · first words" → "hsk-1-first-words"
  export function suggestedPath(deckName: string, format?: DeckFormat): string; // and distinctPaths: a repeat gets -2
  ```

- [x] **Step 5: Run the checks; they pass.** `make check`.

- [x] **Step 6: Commit.** Write the message to `$(git rev-parse --git-dir)/COMMIT_MSG`:

```text
feat(convert): 🤖 read Anki's plain-text export

readAnkiText reads Anki's "Notes in Plain Text" export through src/format's
readRows, deckFromRows and checkRead: one deck per Anki deck and note type,
HTML fields as Markdown, speech tags as tts:, tags kept, Anki's comment rows
skipped, and a warning for media the text doesn't carry (S31). A deck whose
first field repeats is keyed by chooseAnkiKey, shared with Phase 4 (council
G2). The separator comes through Phase 1's separatorFromHeader (the Phase 3
start council's simplicity 6), the widest row by a loop, so 150,000 notes
don't overflow the stack (reliability 3), and two decks whose names make one
file name get their own (reliability 4).

Failing first: Error: Cannot find module './anki-text' imported from src/convert/anki-text.test.ts.

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 5a
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/convert/types.ts src/convert/paths.ts src/convert/paths.test.ts src/convert/anki-key.ts src/convert/anki-key.test.ts \
  src/convert/anki-text.ts src/convert/anki-text.test.ts src/convert/test-decks.ts docs/architecture.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [x] **Step 7: Review, look forward, close** (*Closing a task*). Tier 2; scenario row S31; the start council's reliability 3 and 4, simplicity 6 and 13. Forward: Task 5b (it appends the writer), Task 6 (`readAnkiText`, `isAnkiText`, `ImportResult`), Task 7a (`fileBase` for the paste), and Phase 4's plan (it consumes `ImportedDeck`, `ImportResult`, `chooseAnkiKey`, `fileBase`, `suggestedPath`; `fileBase` now gives `""` where it gave `deck`, so a Phase 4 caller that wants a name uses `suggestedPath`). Spec: none yet. **Now:** `Task 5b: Writing Anki plain text, checked by Anki's own code, open.`

***
### Task 5b: Writing Anki plain text, checked by Anki's own code

**Tier:** 2 · **Scenarios:** S31

> **Built differently** (fix round 1 and the cap's direct fix; commits 9e8bb71 to 9353b81, f6b28b9;
> the listings below stay as planned). Checked against Anki 26.9.4 itself:
> - **Names and tags:** a deck's name and its tags are written with `<`, `>` and `"` escaped
>   (`ankiName`), and `&` as it is, since Anki stores names literally and shows them escaped. The
>   reader decodes them back.
> - **Empty first field:** a card whose first field is empty is named in a warning, since Anki skips
>   that note.
> - **`scripts/anki_check.py`** compares Anki's note count and skipped notes with the file's rows,
>   and reads the file's own `#tags column:`.
> - **The files checked:** `make anki-check` checks four, adding a deck whose name and tags hold
>   markup, and one with no tags column.
> - **The recipe** has `--no-build`, and its comment says `env -i` passes `PATH` and `HOME` only and
>   doesn't sandbox.
> - **Docs:** `docs/deck-format.md` gives the media-path rule (R8), writes `#tts:` only for a valid
>   language, and names the escaping. README lists `make anki-check`.

> **Forward (Task 2's and Task 5a's closes):** this task's doc step also makes `docs/architecture.md`'s
> `CON` label read "Anki text (Phase 3)" in place of Task 5a's "Anki text (Phase 3; the reading half
> built)". The `UI -.-> CON` edge is already solid, since Task 7a (its Library paste imports `src/convert/paths`; Task 7a's close). Diagrams never wait.

> **Forward (Phase 3 start):** the writing half of the old Task 5 (the start council's simplicity
> 13). Since the old listing: the app's `#key`, `#tts` and `#directions` lines are always written,
> since Anki 26.9.4 skips them (the open item's answer), so `'strip'`, `AppHeaders` and
> `ANKI_TEXT_APP_HEADERS` go (simplicity 9); `writeAnkiText` returns `{ text, warnings }`: it reads
> its own text back and names the first value that wouldn't come back the same (reliability 7), and
> leaves out a `tts` setting that isn't a language tag, writing its `tts:` values as text, with a
> warning (security F1); `make anki-check` imports two files, the check deck into Basic-like fields
> and the HSK sample into a note type with a field per side, and fails if a field is empty (goal fit
> 11); its Python packages come from `scripts/anki_check.py.lock`, by hash, none newer than
> 2026-11-22, and run with no environment but `PATH` and `HOME`, so no exported secret reaches a
> package (security F5).

Listing run: at Phase 3's start, after Task 5a: `anki-text.test.ts`'s new tests and `anki-sample.test.ts` failed first with `TypeError: writeAnkiText is not a function`, and the reading tests still passed; then 14 and 1 passed. `uv lock --script scripts/anki_check.py` (uv 0.13.13) resolved 14 packages under the `exclude-newer` date; `make anki-check` printed the two lines in Step 4 and exited 0, with and without `DIR`; a file whose field held `#key:Front`, and one with an empty field, made the script exit 1.

**Files:**
- Modify: `src/convert/anki-text.ts` (the writer), `src/convert/anki-text.test.ts`
- Create: `src/convert/anki-sample.test.ts`, `scripts/anki_check.py`, `scripts/anki_check.py.lock`
- Modify: `Makefile` (`make anki-check`), `AGENTS.md` (*Commands*), `docs/deck-format.md` (the Anki section, just before `## Versions`), `docs/architecture.md` (the `src/convert` block)

**Interfaces:**
- Consumes: Task 4's `markdownToHtml`, `ttsToAnki`, `LANGUAGE_TAG`; Task 1's `differences`; Phase 1's `classifyValue`, `formatDirection`; Task 5a's `readAnkiText`; `uv` 0.13 (`uv lock --script`, `uv run --locked --script`).
- Produces:
  - `src/convert/anki-text.ts`: `writeAnkiText(deck: Deck): { text: string; warnings: Issue[] }`;
  - `scripts/anki_check.py import-text FILE...`, its packages locked in `scripts/anki_check.py.lock`, and `make anki-check [DIR=<folder>]`, which writes `flashcards-check.txt` and `flashcards-hsk.txt` there. Phase 4 adds its own `export` and `import` commands to the same script, and its steps to the same target.

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [x] **Step 1: Write the failing tests.** In `src/convert/anki-text.test.ts`, the two import lines become

```ts
import { isAnkiText, readAnkiText, writeAnkiText } from './anki-text';
import { CHECK_DECK, checkDeck, content, sampleDeck } from './test-decks';
```

and this goes at the end of the file:

```ts
describe('writeAnkiText', () => {
  it("writes Anki's headers, named columns, HTML fields and speech tags, then the app's headers, and quotes a field that opens with #", () => {
    expect(writeAnkiText(checkDeck())).toEqual({
      text: [
        '#separator:tab',
        '#html:true',
        '#deck:flashcards Anki check',
        '#columns:Front\tBack\tTags',
        '#tags column:3',
        '#key:Front',
        '#tts:zh-CN',
        '#directions:Front>Back; Back>Front',
        '你好\thello <strong>friend</strong>\thsk1 greeting',
        '谢谢\tthanks \\(x_1\\)\thsk1',
        '"#hashtag"\t井号\t',
        '茶\t[anki:tts lang=zh_CN]茶[/anki:tts]\thsk1',
        '',
      ].join('\n'),
      warnings: [],
    });
  });

  it("reads back as the same deck: the sample's line break, quotes, | and a leading = and # included (the Phase 3 start council, reliability 7)", () => {
    for (const deck of [checkDeck(), sampleDeck()]) {
      const written = writeAnkiText(deck);
      expect(written.warnings).toEqual([]);
      const read = readAnkiText(written.text, 'back.txt');
      expect(read.ok && read.decks.length).toBe(1);
      if (read.ok && read.decks[0]) expect(content(read.decks[0].deck)).toEqual(content(deck));
    }
  });

  it("names the first value that wouldn't come back as written", () => {
    const deck = structuredClone(checkDeck());
    const second = deck.cards[1];
    if (second) second.values.Back = '__strong__ and _em_';
    expect(writeAnkiText(deck).warnings).toEqual([{ line: 0, card: 1, message: "Card 2 (谢谢): its Back side doesn't read back the same." }]);
  });

  it("leaves out a tts setting that isn't a language tag, writing its tts: values as text, with a warning (security F1)", () => {
    const deck = structuredClone(checkDeck());
    deck.settings.tts = 'zh]<img src=x onerror=alert(document.title)>[x';
    const { text, warnings } = writeAnkiText(deck);
    expect(text).not.toContain('<img');
    expect(text).not.toMatch(/^#tts:/m);
    expect(text).toContain('茶\ttts:茶\thsk1');
    expect(warnings).toEqual([
      { line: 0, setting: 'tts', message: 'The deck\'s tts setting, "zh]<img src=x onerror=alert(document.title)>[x", isn\'t a language tag such as zh-CN, so it was left out, and its tts: values are written as text.' },
    ]);
  });

  it("is Anki's text to isAnkiText, so Import reads it with the Anki reader", () => {
    expect(isAnkiText(writeAnkiText(checkDeck()).text)).toBe(true);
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
import { checkDeck, sampleDeck } from './test-decks';

// `make anki-check` sets ANKI_TEXT_OUT, and this writes the two files scripts/anki_check.py then
// imports with Anki's own code: the check deck, whose sides are Anki's Basic fields, and the HSK
// sample, with four sides and tags (the Phase 3 start council's goal fit 11). Without it, the test
// only checks they carry the app's headers and read back here whole.
it('writes the Anki-text files for make anki-check, when asked', () => {
  const check = writeAnkiText(checkDeck());
  const hsk = writeAnkiText(sampleDeck());
  expect([check.warnings, hsk.warnings]).toEqual([[], []]);
  expect(check.text).toContain('#key:Front\n#tts:zh-CN\n#directions:Front>Back; Back>Front\n');
  const dir = process.env.ANKI_TEXT_OUT;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'flashcards-check.txt'), check.text);
  writeFileSync(join(dir, 'flashcards-hsk.txt'), hsk.text);
});
```

- [x] **Step 2: Run them; watch them fail.** `make test ARGS=src/convert/anki-text.test.ts`, then `make test ARGS=src/convert/anki-sample.test.ts`. Expected: each new test FAILs with `TypeError: writeAnkiText is not a function`, and the reading tests still pass.

- [x] **Step 3: Write the code.** In `src/convert/anki-text.ts`, the three import lines from `'../format'`, `'./anki-key'` and `'./html'` become

```ts
import { checkRead, classifyValue, deckFromRows, differences, formatDirection, nameFromFile, readRows, separatorFromHeader, type Deck, type Issue } from '../format';
import { chooseAnkiKey } from './anki-key';
import { htmlToMarkdown, LANGUAGE_TAG, markdownToHtml, ttsFromAnki, ttsToAnki } from './html';
```

and this goes at the end of the file:

```ts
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
    `#deck:${settings.deck.replace(/[\t\r\n]+/g, ' ').trim()}`,
    `#columns:${settings.sides.map(ankiCell).join('\t')}`,
  ];
  if (settings.tags) lines.push(`#tags column:${settings.sides.indexOf(settings.tags) + 1}`);
  lines.push(`#key:${settings.key.join(',')}`);
  if (settings.tts) lines.push(`#tts:${settings.tts}`);
  lines.push(`#directions:${settings.directions.map(formatDirection).join('; ')}`);
  for (const card of deck.cards) {
    const cells = settings.sides.map((side) => (side === settings.tags ? card.tags.join(' ') : ankiField(card.values[side] ?? '', settings.tts)));
    lines.push(cells.map(ankiCell).join('\t'));
  }
  const text = `${lines.join('\n')}\n`;
  const back = readAnkiText(text, `${settings.deck}.txt`);
  const read = back.ok ? back.decks[0]?.deck : undefined;
  if (!back.ok) warnings.push(...back.errors);
  else if (read) warnings.push(...differences({ ...deck, settings }, read));
  return { text, warnings };
}
```

- [x] **Step 4: Add Anki's own check** (council Y6). `scripts/anki_check.py`:

```python
# /// script
# requires-python = ">=3.10"
# dependencies = ["anki==26.9.4"]
#
# [tool.uv]
# exclude-newer = "2026-11-22T00:00:00Z"
# ///
"""Check flashcards' Anki files against Anki's own code: the `anki` package is Anki's Rust core.

  import-text FILE...   import each Anki-text file into a fresh collection with Anki's text import,
                        into a note type made with a field for each of the file's columns but its
                        tags, print what it made, and fail if a file adds no notes, leaves a field
                        empty, or puts one of the app's own header lines (#key:, #tts:,
                        #directions:) in a field

Run it through the Makefile: `make anki-check`. Its packages are pinned with hashes in
anki_check.py.lock (`uv lock --script`), none newer than the exclude-newer date above, and it runs
with no environment but PATH and HOME, so no exported secret reaches a package (the Phase 3 start
council's security F5).
"""

import os
import sys
import tempfile

from anki.collection import Collection, ImportCsvRequest

APP_HEADERS = ("#key:", "#tts:", "#directions:")


def note_type_for(col: Collection, fields: list[str]) -> int:
    """A note type with these fields, the first on the front and the rest on the back; its id."""
    model = col.models.new("flashcards check")
    for name in fields:
        col.models.add_field(model, col.models.new_field(name))
    template = col.models.new_template("Card 1")
    template["qfmt"] = "{{" + fields[0] + "}}"
    template["afmt"] = "{{FrontSide}}<hr id=answer>" + "<br>".join("{{" + name + "}}" for name in fields[1:])
    col.models.add_template(model, template)
    col.models.add(model)
    return model["id"]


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
                # Every column but the tags column is a field (columns count from 1).
                columns = [n for n in range(1, len(metadata.column_labels) + 1) if n != metadata.tags_column]
                fields = [metadata.column_labels[n - 1] for n in columns]
                metadata.global_notetype.id = note_type_for(col, fields)
                del metadata.global_notetype.field_columns[:]
                metadata.global_notetype.field_columns.extend(columns)
                col.import_csv(ImportCsvRequest(path=path, metadata=metadata))
                notes = [col.get_note(nid) for nid in col.find_notes("")]
                if not notes:
                    print(f"{path}: Anki added no notes", file=sys.stderr)
                    failed = True
                    continue
                deck = col.decks.name(col.get_card(notes[0].card_ids()[0]).did)
                print(f"{os.path.basename(path)}: {len(notes)} notes, fields {', '.join(fields)}, deck {deck}")
                for number, note in enumerate(notes, 1):
                    for name, value in note.items():
                        if not value.strip():
                            print(f"{path}: note {number}'s field {name} is empty", file=sys.stderr)
                            failed = True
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

Lock its packages: `uv lock --script scripts/anki_check.py`, which writes `scripts/anki_check.py.lock` (14 packages, each with its hashes; `anki` 26.9.4 and what it needs, none published after the `exclude-newer` date). The lock is text, so the leak scan reads it.

In the `Makefile`, add `anki-check` to the `.PHONY` line, and put this target and its comment after the `e2e` target. The recipe lines start with a tab, and the target uses only GNU make 3.81 features:

```make
# Anki's Python packages come only as scripts/anki_check.py.lock pins them, by hash, and run with no
# environment but PATH and HOME, so no secret a shell exports reaches them (the Phase 3 start
# council's security F5).
anki-check: node_modules ## Check this app's Anki files with Anki's own code (the anki Python package, locked, run by uv in a clean environment); DIR=<folder> keeps them
	@dir="$(DIR)"; [ -n "$$dir" ] || dir=$$(mktemp -d); \
	ANKI_TEXT_OUT="$$dir" $(MAKE) --no-print-directory test ARGS=src/convert/anki-sample.test.ts && \
	env -i PATH="$$PATH" HOME="$$HOME" uv run --quiet --locked --script scripts/anki_check.py import-text "$$dir/flashcards-check.txt" "$$dir/flashcards-hsk.txt"
```

`make check` doesn't run it, because it downloads Anki's wheel. In `AGENTS.md`, end the *Commands* paragraph with this sentence, wrapped to the paragraph's width: "`make anki-check` (Phase 3 on) checks this app's Anki files with Anki's own code (the `anki` Python package, locked by hash, run by `uv` with no environment but `PATH` and `HOME`); `make check` doesn't run it."

Run `make anki-check`. Expected:

```text
flashcards-check.txt: 4 notes, fields Front, Back, deck flashcards Anki check
flashcards-hsk.txt: 3 notes, fields English, Hanzi, Pinyin, Example, deck HSK 1 · first words
```

If Anki ever imports an app header into a field, the check fails: the export then leaves those headers out, and that is recorded under *Built differently* and as the spec's open item's new answer.

- [x] **Step 5: Update the docs.**
  1. Add to `docs/deck-format.md`, just before its `## Versions` section:

     ```markdown
     ## Anki plain text

     The app reads the file Anki writes with **File › Export › Notes in Plain Text** (Anki 2.1.55 or
     later), and writes one that Anki imports with **File › Import**.

     | Header line | Read as |
     |---|---|
     | `#separator:` | the separator: `tab`, `comma`, `semicolon`, `space`, `pipe`, `colon`, or one character |
     | `#html:true` | fields are HTML, turned into Markdown: `<b>` → `**`, `<br>` → a line break, `\(…\)` → `$…$`, `\[…\]` → `$$…$$`, a whole-field `[anki:tts lang=zh_CN]…[/anki:tts]` → `tts:…`; `[sound:…]` kept |
     | `#columns:` | the side names, in order |
     | `#deck:`, `#deck column:N` | the deck: each Anki deck in the file becomes a deck of its own, two whose names make one file name numbered (`-2`) |
     | `#notetype:`, `#notetype column:N` | the note type: two note types in one Anki deck become two decks, `Deck · Note type`; Anki's stock types name their sides (`Front`, `Back`; `Text`, `Back Extra`), others are `Field 1`, `Field 2`, … |
     | `#tags column:N`, `#tags:` | each card's tags, in a side named `Tags` |
     | `#guid column:N` | each note's Anki ID, used only when no field can be the key |
     | `#key:`, `#tts:`, `#directions:` | the app's settings, when the file holds one deck |

     The key is the app's `#key:` when there is one. Otherwise it is the first field, if every note
     fills it in differently, else the first field that does, else a new side, `Anki ID`, holding
     each note's Anki ID. Homographs (行 xíng, 行 háng) still import. A row that starts with `#` after
     the header lines is a comment, as it is to Anki. Images and sounds that name files in Anki's
     media folder are kept as written, with a warning, but don't show: a text export doesn't include
     the files. A backslash that Markdown would need only to keep a character as text is left out, so
     `a_b`, `C:\Users`, `x * y` and a leading `=` read as written.

     Writing: `#separator:tab`, `#html:true`, `#deck:`, `#columns:` (the side names) and, for a deck
     with tags, `#tags column:N`; then the app's `#key:`, `#tts:` and `#directions:`, which Anki's
     import skips. Each card is one note, and each side is a field holding that side's Markdown as
     HTML (`$…$` → `\(…\)`, a line break → `<br>`, `<`, `>` and `&` escaped, raw HTML shown as
     text, only `https:` and relative links kept), or a `tts:` value as Anki's speech tag, written
     only when the deck's `tts` is a language tag such as `zh-CN`; otherwise the setting is left out,
     with a warning, and the values stay text. A field that starts with `#` is quoted, so Anki doesn't
     read its row as a comment. The app reads the file back before it gives it out, and names the first
     value that wouldn't come back the same, such as `__bold__`, which comes back as `**bold**`.
     Directions don't become Anki card types in a text file: pick a note type with a field for each
     side in Anki's import dialog.
     ```

  2. In `docs/architecture.md`'s `src/convert` block, under `// Phase 3`, the planned `writeAnkiText` line becomes, within 160 characters:

     ```ts
     export function writeAnkiText(deck: Deck): { text: string; warnings: Issue[] }; // read back first; a tts setting that isn't a tag left out
     ```

- [x] **Step 6: Run the checks; they pass.** `make check`, then `make anki-check` once more.

- [x] **Step 7: Commit.** Write the message to `$(git rev-parse --git-dir)/COMMIT_MSG`:

```text
feat(convert): 🤖 write Anki plain text, checked by Anki's own code

writeAnkiText writes tab-separated HTML fields with Anki's headers, speech
tags for tts: (G14), quotes any field that opens with "#", and always keeps
the app's own headers, which Anki's import skips (S31). It reads its text
back first and names the first value that wouldn't come back the same (the
Phase 3 start council's reliability 7), and leaves out a tts setting that
isn't a language tag (security F1). scripts/anki_check.py imports the check
deck and the HSK sample with Anki's own code, each into a note type with a
field per side, through `make anki-check` (council Y6; goal fit 11); its
packages come from a lock, by hash, and run with no environment but PATH and
HOME (security F5).

Failing first: TypeError: writeAnkiText is not a function.

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 5b
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/convert/anki-text.ts src/convert/anki-text.test.ts src/convert/anki-sample.test.ts scripts/anki_check.py scripts/anki_check.py.lock \
  Makefile AGENTS.md docs/deck-format.md docs/architecture.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [x] **Step 8: Review, look forward, close** (*Closing a task*). Tier 2; scenario row S31; the start council's reliability 7, security F1 and F5, goal fit 11, simplicity 9; the review checks S15 field by field (security F3's note). Forward: Task 6 (`writeAnkiText`'s `{ text }` in its test), Task 8 (its warnings become Export notes), and Phase 4's plan: its Task 1 extends `scripts/anki_check.py` and the `anki-check` recipe as written here (two files, `--locked`, `env -i`), and re-locks if it adds a package. Spec: set S31 `built`, its proof `src/convert/anki-text.test.ts`; `make anki-check` (Anki's own import), its "Phase and task" cell naming Tasks 4, 5a, 5b and 8; and S31 `verified` once `make anki-check` has passed. Rewrite the spec's open item "Anki and unknown header lines" to its answer: Anki 26.9.4's text import skips them, so the export keeps them, and `make anki-check` checks it whenever it runs. **Now:** `Task 6: One entry point for importing a file, open.`

***
### Task 6: One entry point for importing a file

**Tier:** 2 · **Scenarios:** S32, S71

> **Built differently** (commits b3cc338, 5d50b43; fix round 1, 3b2fa63 to 0a2a0ec; the cap's direct
> fix, 0be9b88; the listings below stay as planned):
> - **Routing (R9):** a file reaches `readAnkiText` only when every leading `#` line is a header that
>   Anki or `writeAnkiText` writes, and one of these holds:
>   - it has `#columns` with `#separator:tab` and `#html:true`;
>   - it has no `#columns`, with `#separator:tab` and an `#html:` line;
>   - it has one of Anki's `… column:` lines.
>
>   Anything else goes to the table reader, and a deck file saying `#html:true` is read as Markdown
>   with a warning. The rule comes from Anki 26.9.4's own exporter over all 32 of its option sets,
>   and the app's two writers.
> - **Caps:** the 64-side cap refuses in the readers, before any card is built: `.csv`, `.tsv`, `.txt`,
>   `.md`, `.xlsx` and Anki text, with `readImport`'s check kept as a backstop. A lone `\r` counts as
>   a line break under the line cap.
> - **Phase 1's code** (escaped from Phase 1, found by this task's review):
>   - the header padding regex is linear;
>   - validation messages quote at most 40 characters of a setting;
>   - a direction names each missing side once;
>   - a key that names a side twice reads as written, and one that names it more than twice counts it
>     once, with a warning (R10).
> - **Docs:** `docs/deck-format.md` is version 3, dated 2026-12-07, and `spec-examples.test.ts`
>   follows. The UTF-8 sentence is back. The Overview has a solid `CON --> FMT` edge.
> - **`architecture.md`** doesn't repeat the `convertDeck` lines already on the page.

> **Forward (Task 5a's close):** `isAnkiText`'s `#html:true` rule sends a valid table deck to the Anki
> reader. `docs/deck-format.md` lets a table deck carry `#html:true` ("values are read as Markdown
> either way"), and `writeTable` keeps it. Probe: `#separator:Pipe`, `#html:true`, `#deck:Chem`,
> `#columns:Term|Meaning`, `#key:Term`, then `ester|**R**COOR`. `parseDeck` gives `**R**COOR`, but
> through Import, `readAnkiText` gives `**R\**COOR`.
> - This task's router must read such a file as the table deck it is, and still send the Anki text
>   Task 5b writes to the Anki reader. Add the probe as a test, with a Task 5b-shaped file beside it.
> - If no rule tells the two apart without guessing, refuse to guess: read it as a table deck, and
>   name the choice in a warning. Record the ruling.

> **Forward (Phase 3, Task 0c):** `docs/architecture.md` is now a map held by `src/architecture.test.ts`, so Step 4's listing also names the barrel's other exports (`convertDeck`, `ConvertOptions`, `ConvertResult`, `BOM`, `SETTINGS_SHEET`, `ANKI_ID_SIDE`, `exportTarget`) rather than leaving them to the test's failure, each line within its 160 characters.

> **Forward (Phase 3 start):** `readImport` is the one switch on a file's type (the start council's
> simplicity 5): `.xlsx` to `readXlsx`; a deck extension (`formatOf`) to `decodeUtf8`, then Anki's
> text by its headers, else `parseDeck`; anything else refused. Before anything is read it refuses a
> review log by its name (goal fit 12; `docs/deck-format.md` says a log is never a deck) and a file over
> 10 MB, and before parsing text, one of over 50,000 lines; a deck of more than 64 sides is refused
> (reliability 1–3, security F7). A single-deck file's path is made from the file's own name, so a deck
> exported, edited and imported again keeps its file name, and with it its progress (goal fit 6). The
> tests of what Excel saves and of non-UTF-8 text, Task 3's before, are here. Task 6 also adds
> `src/convert/index.ts` to `src/architecture.test.ts`'s barrels, so the page names every export.

Listing run: at Phase 3's start, after Task 5b: `import.test.ts` failed first with `Error: Cannot find module './import' imported from …/src/convert/import.test.ts`, then 16 passed (the 50,000-line file included), also under `TZ=UTC`.

**Files:**
- Create: `src/convert/import.ts`, `src/convert/import.test.ts`, `src/convert/index.ts` (the barrel)
- Modify: `src/architecture.test.ts` (its barrels), `docs/architecture.md` (the `src/convert` block), `docs/deck-format.md` (*Importing a file*, and `## Versions`), the spec (*Deck files*, the import caps)

**Interfaces:**
- Consumes: Phase 1's `parseDeck`, `formatOf`, `nameFromFile`, `count`; Tasks 1 to 5b's exports, `limits.ts` among them.
- Produces:
  - `src/convert/import.ts`: `IMPORT_EXTENSIONS: string[]` (`['.txt', '.md', '.csv', '.tsv', '.xlsx']`); `decodeUtf8(bytes, fileName)`; `readImport(file: File): Promise<ImportResult>`, which catches any thrown `Error` as `{ ok: false, errors: [{ line: 0, message: "<name> couldn't be read: <message>" }] }`.
  - `src/convert/index.ts`, the barrel. Phase 4 adds `'.apkg'` to `IMPORT_EXTENSIONS`, a case to `readAny`, and its own exports to the barrel.

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [x] **Step 1: Write the failing test,** `src/convert/import.test.ts`:

```ts
// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { parseDeck } from '../format';
import { writeAnkiText } from './anki-text';
import { BOM, writeCsv } from './csv';
import { readImport } from './import';
import { checkDeck, content, SAMPLE_NAME, SAMPLE_TABLE, sampleDeck } from './test-decks';
import { writeXlsx } from './xlsx';

const file = (body: BlobPart, name: string) => new File([body], name);
const csv = () => {
  const written = writeCsv(sampleDeck(), ',');
  if (!written.ok) throw new Error('the sample writes');
  return written.text;
};

describe('readImport', () => {
  it.each([
    ['a table .txt', () => file(SAMPLE_TABLE, 'vocab.txt'), 'vocab.txt'],
    ['a .csv', () => file(csv(), 'vocab.csv'), 'vocab.txt'],
    ['an .xlsx', async () => file((await writeXlsx(sampleDeck())).blob, `${SAMPLE_NAME}.xlsx`), 'hsk-1-first-words.txt'],
  ])('reads %s as one deck, its path from the file\'s own name', async (_, make, path) => {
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
    expect(read.ok && read.decks[0]?.suggestedPath).toBe('reactions.md');
  });

  it("sends Anki's text to the Anki reader, by its headers", async () => {
    const read = await readImport(file(writeAnkiText(checkDeck()).text, 'from-anki.txt'));
    expect(read.ok && read.decks[0]?.deck.cards[0]?.values).toEqual({ Front: '你好', Back: 'hello **friend**' });
  });

  it('reads a headerless sheet as the same deck as the table reader does', async () => {
    const text = 'English,Hanzi\nhello,你好\nthanks,谢谢\n';
    const read = await readImport(file(text, 'Vocab.csv'));
    const table = parseDeck(text, 'Vocab.csv');
    expect(read.ok && table.ok).toBe(true);
    if (read.ok && table.ok && read.decks[0]) expect(content(read.decks[0].deck)).toEqual(content(table.deck));
  });

  it('reads what Excel saves: a mark, semicolons, CRLF and blank rows', async () => {
    const text = `${BOM}English;Hanzi;Pinyin\r\nhello;你好;nǐ hǎo\r\n;;\r\ntea;茶;"chá; a drink"\r\n;;\r\n`;
    const read = await readImport(file(text, 'Excel.csv'));
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.decks[0]?.deck.settings.sides).toEqual(['English', 'Hanzi', 'Pinyin']);
    expect(read.decks[0]?.deck.cards.map((c) => c.values)).toEqual([
      { English: 'hello', Hanzi: '你好', Pinyin: 'nǐ hǎo' },
      { English: 'tea', Hanzi: '茶', Pinyin: 'chá; a drink' },
    ]);
  });

  it("reads a deck CSV whose header lines Excel padded with commas", async () => {
    const padded = csv()
      .split('\n')
      .map((line) => (line.startsWith('#') ? `${line},,,,\r` : line))
      .join('\n');
    const read = await readImport(file(padded, `${SAMPLE_NAME}.csv`));
    expect(read.ok).toBe(true);
    if (read.ok && read.decks[0]) expect(content(read.decks[0].deck)).toEqual(content(sampleDeck()));
  });

  it('flags a duplicate key by its file line, counting a quoted line break', async () => {
    const read = await readImport(file('Hanzi,English\n你好,"hello\nthere"\n谢谢,thanks\n你好,hi\n', 'dup.csv'));
    expect(read.ok && read.decks[0]?.warnings).toEqual([{ line: 5, card: 2, flag: true, message: 'Line 5: Card 3 repeats the key "你好" of card 1.' }]);
  });

  it('refuses text that is not UTF-8, saying how to save it', async () => {
    const latin1 = new Uint8Array([0x45, 0x6e, 0x67, 0x6c, 0x69, 0x73, 0x68, 0x0a, 0x63, 0x61, 0x66, 0xe9, 0x0a]);
    expect(await readImport(file(latin1, 'old.csv'))).toEqual({
      ok: false,
      errors: [{ line: 0, message: 'old.csv isn\'t UTF-8 text. In Excel, save it as "CSV UTF-8 (Comma delimited)"; in other programs, choose the UTF-8 encoding.' }],
    });
  });

  it('refuses other files, listing what it reads', async () => {
    expect(await readImport(file('x', 'photo.jpg'))).toEqual({
      ok: false,
      errors: [{ line: 0, message: "photo.jpg isn't a file this app imports: choose a .txt, .md, .csv, .tsv, .xlsx file." }],
    });
  });

  it("refuses a review log, which is never a deck (docs/deck-format.md; the Phase 3 start council's goal fit 12)", async () => {
    expect(await readImport(file('2026-12-01T09:30:00.000Z\t你好\treview\tHanzi>English\tgood\n', 'ch3.reviews.tsv'))).toEqual({
      ok: false,
      errors: [{ line: 0, message: "ch3.reviews.tsv is a review log, not a deck: import it with its deck's Import in the Library, or as part of a progress file in Settings." }],
    });
  });

  it('refuses a file over 10 MB without reading it (the Phase 3 start council, reliability 1)', async () => {
    const arrayBuffer = vi.fn(() => Promise.resolve(new ArrayBuffer(0)));
    const big = { name: 'big.csv', size: 10_000_001, arrayBuffer } as unknown as File;
    expect(await readImport(big)).toEqual({ ok: false, errors: [{ line: 0, message: 'big.csv is 10.0 MB; Import reads files up to 10 MB. Split it into smaller decks.' }] });
    expect(arrayBuffer).not.toHaveBeenCalled();
  });

  it('reads 50,000 lines of text, and refuses one more before parsing it', async () => {
    const lines = (n: number) => ['Term,Meaning', ...Array.from({ length: n - 1 }, (_, i) => `word ${i},meaning ${i}`)].join('\n');
    const read = await readImport(file(lines(50_000), 'big.csv'));
    expect(read.ok && read.decks[0]?.deck.cards.length).toBe(49_999);
    expect(await readImport(file(lines(50_001), 'bigger.csv'))).toEqual({
      ok: false,
      errors: [{ line: 0, message: 'bigger.csv has 50001 lines; Import reads 50,000 at most. Split it into smaller decks.' }],
    });
  });

  it('refuses a deck of more than 64 sides', async () => {
    const sides = Array.from({ length: 65 }, (_, i) => `S${i + 1}`);
    expect(await readImport(file(`${sides.join(',')}\n${sides.map((s) => s.toLowerCase()).join(',')}\n`, 'wide.csv'))).toEqual({
      ok: false,
      errors: [{ line: 0, message: 'wide has 65 sides; a deck from a file can have 64.' }],
    });
  });

  it('turns an error a reader throws into a message', async () => {
    const broken = { name: 'deck.txt', size: 10, arrayBuffer: () => Promise.reject(new Error('the disk went away')) } as unknown as File;
    expect(await readImport(broken)).toEqual({
      ok: false,
      errors: [{ line: 0, message: "deck.txt couldn't be read: the disk went away" }],
    });
  });
});
```

- [x] **Step 2: Run it; watch it fail.** `make test ARGS=src/convert/import.test.ts`. Expected: FAIL with `Error: Cannot find module './import' imported from …/src/convert/import.test.ts`, and no tests run.

- [x] **Step 3: Write the code.** `src/convert/import.ts`:

```ts
// A file from the device → the decks it holds, for Import's preview (S32). One entry point, and one
// switch on the file's type, for every kind of file (the Phase 3 start council's simplicity 5);
// Phase 4 adds '.apkg' to IMPORT_EXTENSIONS and a case to readAny. What a file may cost is checked
// before any of it is parsed (limits.ts; reliability 1 to 3, security F7).
import { count, formatOf, nameFromFile, parseDeck, type DeckFormat, type Issue, type ParseResult } from '../format';
import { isAnkiText, readAnkiText } from './anki-text';
import { MAX_IMPORT_BYTES, MAX_IMPORT_COLUMNS, MAX_IMPORT_ROWS } from './limits';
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

/** The text's lines, counted without splitting it. */
function lineCount(text: string): number {
  let lines = text === '' || text.endsWith('\n') ? 0 : 1;
  for (let at = text.indexOf('\n'); at >= 0; at = text.indexOf('\n', at + 1)) lines += 1;
  return lines;
}

/**
 * A file that holds one deck, its path made from the file's own name ("ch3.xlsx" → "ch3.txt"), so a
 * deck exported, edited in a spreadsheet and imported again keeps its file name, and with it its
 * progress (the Phase 3 start council's goal fit 6). Its flagged keys join its warnings.
 */
function single(read: ParseResult, fileName: string, format: DeckFormat): ImportResult {
  if (!read.ok) return read;
  const stem = fileBase(nameFromFile(fileName)) || fileBase(read.deck.settings.deck) || 'deck';
  return {
    ok: true,
    decks: [{ deck: read.deck, media: new Map(), suggestedPath: `${stem}.${format === 'blocks' ? 'md' : 'txt'}`, warnings: [...read.warnings, ...read.flagged] }],
  };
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
  if (format === 'table' && isAnkiText(decoded.text)) return readAnkiText(decoded.text, file.name);
  return single(parseDeck(decoded.text, file.name), file.name, format);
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
```

`src/convert/index.ts`:

```ts
// src/convert: decks in and out of other formats (Phase 3: spreadsheets and Anki text; Phase 4:
// .apkg). Pure: no DOM, no network. The barrel exports what other modules use.
export { ANKI_ID_SIDE, chooseAnkiKey, type AnkiKeyChoice } from './anki-key';
export { isAnkiText, readAnkiText, writeAnkiText } from './anki-text';
export { convertDeck, type ConvertOptions, type ConvertResult } from './convert';
export { BOM, writeCsv } from './csv';
export { exportTarget, htmlToMarkdown, LANGUAGE_TAG, markdownToHtml, ttsFromAnki, ttsToAnki } from './html';
export { decodeUtf8, IMPORT_EXTENSIONS, readImport } from './import';
export { MAX_IMPORT_BYTES, MAX_IMPORT_COLUMNS, MAX_IMPORT_ROWS, MAX_XLSX_BYTES } from './limits';
export { distinctPaths, fileBase, suggestedPath } from './paths';
export type { ImportedDeck, ImportResult } from './types';
export { readXlsx, SETTINGS_SHEET, writeXlsx } from './xlsx';
```

In `src/architecture.test.ts`, `BARRELS` gains `'src/convert/index.ts'` at its end.

- [x] **Step 4: Update the docs.**
  1. In `docs/architecture.md`'s `src/convert` block, under the Phase 3 lines, add these, each within 160 characters, and a line for any other barrel name the test says is missing:

     ```ts
     export const IMPORT_EXTENSIONS: string[];                    // ['.txt', '.md', '.csv', '.tsv', '.xlsx']; Phase 4 adds '.apkg'
     export function readImport(file: File): Promise<ImportResult>; // the one entry point; size, lines, sides and a log's name checked first
     export function decodeUtf8(bytes: ArrayBuffer, fileName: string): { ok: true; text: string } | { ok: false; errors: Issue[] };
     export type ConvertResult = { ok: true; deck: Deck; text: string } | { ok: false; errors: Issue[] };
     export interface ConvertOptions {
       layout?: TableLayout;     // a table's layout; else the deck's own, else a new one
       fileName?: string;        // the file the text goes into: a table gets header lines when its name wouldn't give the deck's back
     }
     export function convertDeck(deck: Deck, to: DeckFormat, options?: ConvertOptions): ConvertResult;  // checked to read back as the same deck
     export const BOM: string;                                    // U+FEFF, the mark CSV and TSV start with
     export const SETTINGS_SHEET: string;                         // 'settings': the .xlsx's second sheet
     export const ANKI_ID_SIDE: string;                           // 'Anki ID': the side chooseAnkiKey adds when no field can be the key
     export function exportTarget(url: string): string | null;    // a target Anki may follow: https, or a media path (Task 4's rule); else null
     ```

  2. Add to `docs/deck-format.md`, just before its `## Versions` section:

     ```markdown
     ## Importing a file

     The Import / Export page reads a deck file (`.txt`, `.md`, `.csv`, `.tsv`), an Excel workbook
     (`.xlsx`) or Anki's plain text, and shows a preview first. So that a phone can hold what it
     reads, it refuses, before reading it: a file over 10 MB; a workbook whose parts would unzip to
     over 50 MB; a sheet that uses more than 50,000 rows or 64 columns (A to BL), a stray value far
     down or to the right included; a text file of more than 50,000 lines; and a deck of more than 64
     sides. A review log (`*.reviews.tsv`) is never read as a deck: it goes back in through its deck's
     Import in the Library, or a progress file through Settings. A deck kept from a file is named
     after the file (`ch3.xlsx` is kept as `ch3.txt`), so a deck exported, edited and imported again
     is the same deck, with its progress.
     ```

     and under `## Versions`, after the line for **2**:

     ```markdown
     - **3** (2026-12-06): Excel workbooks and Anki plain text, read and written; what Import reads.
     ```

  3. The spec's *Deck files › Spreadsheets* has named these limits since the phase start (S71): make sure it says what was built.
  4. In `docs/deck-format.md`'s CSV paragraph, after "…and reads it with or without one.", put back the sentence Task 3's fix round took out until this task builds it: `A file that isn't UTF-8 is refused: in Excel, save it as "CSV UTF-8 (Comma delimited)".` (Forward, Task 3's close.)

- [x] **Step 5: Run the checks; they pass.** `make check`.

- [x] **Step 6: Commit.** Write the message to `$(git rev-parse --git-dir)/COMMIT_MSG`:

```text
feat(convert): 🤖 one entry point for importing a file, within its limits

readImport takes any file from the device and returns the decks it holds,
each with a path made from the file's own name and its warnings, flagged
keys included (S32): .xlsx through readXlsx, .md, .csv, .tsv and table .txt
through parseDeck, and text with Anki's headers through readAnkiText, in one
switch on the file's type (the Phase 3 start council's simplicity 5). A file
over 10 MB, a review log, and text of over 50,000 lines are refused before
they are read or parsed, and a deck of more than 64 sides after (reliability
1-3, security F7, goal fit 12). A thrown error becomes a message.
src/convert/index.ts is the module's barrel.

Failing first: Error: Cannot find module './import' imported from src/convert/import.test.ts.

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 6
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/convert/import.ts src/convert/import.test.ts src/convert/index.ts src/architecture.test.ts \
  docs/architecture.md docs/deck-format.md docs/superpowers/specs/2026-11-30-flashcards-design.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [x] **Step 7: Review, look forward, close** (*Closing a task*). Tier 2; scenario row S32; the start council's reliability 1–3, security F7, goal fit 6 and 12, simplicity 5. Forward: Task 7a and 7b (`readImport`, `IMPORT_EXTENSIONS`, the barrel), Task 8 (`readImport` in its round trips), and Phase 4's plan (its `.apkg` case goes in `readAny`; the 10 MB cap is for deck files and workbooks, so Phase 4's Task 8 checks an `.apkg` against its own limits, 128 MB a file, before `readImport`'s cap: its Task 8 note says so). Spec: set S71 `built`, its proof as the row names it; S32's proof stays `e2e/import.spec.ts` (Task 7b). **Now:** `Task 7a: Keeping an import on this device, open.`

***
### Task 7a: Keeping an import on this device

**Tier:** 1 (it stores and replaces a learner's decks on the device) · **Scenarios:** S32 (studying here)

> **Built differently** (commit 2b9f22f; fix round 1, 0c286a2 to f66198c; the listings below stay as
> planned):
> - **Replace's notes** name each card whose progress Replace would detach, by sets (`detachedKeys` in
>   `src/progress`), at most 10 keys and then "and N more". The planned net count could say nothing
>   while a card's progress detached.
> - **Replace writes only over what the learner was shown:**
>   - `studyHere(decks, now, replace?: readonly Replacing[])` takes the `replacing` list the `exists`
>     answer gave, each with `held` (the record as the question read it);
>   - `putImport(decks, media, replacing?)` checks each target inside its one transaction, comparing
>     records by their JSON, and returns `'kept' | 'changed'`;
>   - a deck that changed or appeared since the question gives `failed`, and nothing is kept. A deck
>     pasted in another tab after the question was overwritten before.
> - **Matching a repo deck:** a repo deck is matched by its stem folded with `fileBase` (names in NFC),
>   so `HSK1.txt` or `Chapter 3.txt` re-imports under its id.
> - **Failures and names:** a refused read gives `failed`, never a rejection. `localDeck` makes its id
>   through `localDeckId` and throws `RangeError` for a name `isLocalName` refuses.
> - **The Overview** draws `UI --> CON` solid, since the Library's paste calls `src/convert/paths`.

> **Forward (Phase 3, Task 0c):** Step 4 now gives the three `src/store` lines and the paste's reworded line in full, each within the 160 characters `src/architecture.test.ts` allows (the page's `MediaType` had no line, so the store barrel's test would fail), and quotes the paste line as the trimmed page has it.

> **Forward (Phase 3 start):** the old Task 7 split in two (the start council's simplicity 2): this
> half keeps decks on the device, at Tier 1 by AGENTS.md's extended line; Task 7b is the page. Its
> "Save to a repo" half (`saveToRepo`, `importChanges`, the save form, their tests) is cut: it used
> Phase 7's `commitFiles`, `ConflictError`, `canWrite` and `signedIn`, and didn't build (the listing
> run's R4). Phase 7's Task 11 takes its rules, not its code. What changed in `studyHere`:
> - **all or nothing** (reliability 5, security F6): every deck and media file goes in one
>   transaction, `putImport` in `src/store`; a refusal keeps none, and says so in the browser's words;
> - **two decks on one path** are refused, keeping neither (reliability 4; `readImport` numbers them
>   first, Task 5a);
> - **Replace keeps progress by card key and says when keys change** (reliability 6): the deck keeps
>   its id, so its progress stays with it, and the question first names a changed key setting and how
>   many cards' progress would match no new card (Phase 2's `unmatchedHistory`);
> - **re-importing an edited repo deck replaces it** (goal fit 7): a file named as a repo deck's file,
>   holding a deck of the same name, replaces that deck under its own id, after asking, rather than
>   adding a second copy Review deals too; its sha is cleared, so the next refresh reads the repo's
>   file again, and the page says to commit the edited file first.
> - The Library's paste names a deck's file with `fileBase` (simplicity 10; goal fit 8: in NFC, so a
>   name typed on a Mac makes the same file as Import), and says "1 card" (`count`, simplicity 4).
> - The Library's "R5: Remove right after Add" test waits for Remove's work (its mark cleared), not
>   50 ms: it failed once under a loaded full run in the listing run.

Listing run: at Phase 3's start, after Task 6: `importActions.test.ts` failed first with `Error: Cannot find module './importActions' imported from …/src/ui/import-export/importActions.test.ts`; the paste test with `expected [ 'local:pi-nyi-n.txt' ] to deeply equal [ 'local:pínyìn.txt' ]` (the old slug made each accent a hyphen); `store.test.ts`'s new test fails as Vitest 5.1 words a missing export, `TypeError: putImport is not a function` (seen in a probe). Then `importActions.test.ts` 9 passed, `src/store` 34, and `LibraryPage.test.tsx` 35 in each of five runs in a row, and in each full run of the suite.

**Files:**
- Create: `src/ui/import-export/importActions.ts`, `src/ui/import-export/importActions.test.ts`
- Modify: `src/store/decks.ts` (`putImport`), `src/store/index.ts`, `src/store/store.test.ts` (one test)
- Modify: `src/ui/library/LibraryPage.tsx` (the paste's file name, a card count), `src/ui/library/LibraryPage.test.tsx` (one test, and "R5"'s wait)
- Modify: `docs/architecture.md` (`src/store`, the Library's paste)

**Interfaces:**
- Consumes:
  - Phase 1 and 2's `src/store`: `LoadedDeck` (with `flagged`), `getDeck`, `listDeckIds`, `localMediaKey(deckId, path)`, `sniffMediaType(bytes)`, `MediaType`, `openDb`; `localDeckUrl(deckId, path)` (`src/render/deckMedia`);
  - `src/github`: `localDeckId(fileName)`, `isLocalName(name)`, `MAX_LOCAL_NAME`, `deckPathOf(id)`, `repoName(ref)`;
  - `src/progress`: `loadReviewLog(deckId)` (the learner's events for a deck, from the device), `unmatchedHistory(deck, events)`;
  - `reasonOf(error)` (`src/ui/reason.ts`); `count`, `nameFromFile` (`src/format`); Task 5a's `fileBase`; Task 6's `ImportedDeck`.
- Produces:
  - in `src/store/decks.ts`: `interface ImportedMedia { key: string; type: MediaType; bytes: Uint8Array }` and `putImport(decks: LoadedDeck[], media: ImportedMedia[]): Promise<void>`, one transaction, all or none; the barrel exports both, and `type MediaType`;
  - in `src/ui/import-export/importActions.ts` (Task 7b's page, Task 8a's download and Phase 4 use these): `interface Replacing { name; from; notes: string[] }`, `type StudyOutcome = { kind: 'studied'; decks; warnings } | { kind: 'exists'; replacing: Replacing[] } | { kind: 'refused'; errors } | { kind: 'failed'; message }`, `localDeck(imported, now): LoadedDeck`, `studyHere(decks, now, replace?): Promise<StudyOutcome>`.

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [x] **Step 1: Write the failing tests.** `src/ui/import-export/importActions.test.ts`:

```ts
// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import type { ImportedDeck } from '../../convert';
import { sampleDeck } from '../../convert/test-decks';
import type { Deck } from '../../format';
import { addUnsaved, getDeck, getMedia, listDecks, localMediaKey, putDeck, resetDb, type LoadedDeck } from '../../store';
import { localDeck, studyHere } from './importActions';

const NOW = new Date('2026-12-01T09:30:00Z');
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function imported(media: [string, number[]][] = [], suggestedPath = 'hsk-1-first-words.txt', deck: Deck = sampleDeck()): ImportedDeck {
  return { deck, media: new Map(media.map(([path, bytes]) => [path, new Uint8Array(bytes)])), suggestedPath, warnings: [] };
}

/** A review of the sample's 你好, kept on this device for the deck with this id. */
const reviewed = (deckId: string, key = '你好') => addUnsaved(deckId, { time: '2026-11-30T09:00:00.000Z', event: 'review', key, direction: 'Hanzi>English,Pinyin', grade: 'good' });

beforeEach(async () => {
  await resetDb();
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

  it('asks before replacing a deck already on this device at the same path, then keeps its progress (R21)', async () => {
    await studyHere([imported()], NOW);
    await reviewed('local:hsk-1-first-words.txt');
    expect(await studyHere([imported()], NOW)).toEqual({ kind: 'exists', replacing: [{ name: 'HSK 1 · first words', from: 'this device', notes: [] }] });
    expect(await studyHere([imported()], NOW, true)).toMatchObject({ kind: 'studied' });
    expect((await listDecks()).map((d) => d.id)).toEqual(['local:hsk-1-first-words.txt']);
  });

  it("says what Replace does to progress: a changed key, and cards whose progress matches no new card (the Phase 3 start council, reliability 6)", async () => {
    await studyHere([imported()], NOW);
    await reviewed('local:hsk-1-first-words.txt');
    const edited = structuredClone(sampleDeck());
    edited.settings.key = ['English'];
    const outcome = await studyHere([imported([], 'hsk-1-first-words.txt', edited)], NOW);
    expect(outcome).toEqual({
      kind: 'exists',
      replacing: [
        {
          name: 'HSK 1 · first words',
          from: 'this device',
          notes: ['its key changes from Hanzi to English, so each card\'s progress is matched on the new key', 'the progress of 1 card matches no card in the new file, and stays on this device unused'],
        },
      ],
    });
  });

  it('replaces the repo deck a file was exported from, under its own id, so its progress stays (goal fit 7)', async () => {
    const repoDeck: LoadedDeck = {
      id: 'learner/chinese@main:hsk1/hsk-1-first-words.txt',
      repo: { owner: 'learner', repo: 'chinese', branch: 'main' },
      path: 'hsk1/hsk-1-first-words.txt',
      url: 'https://raw.githubusercontent.com/learner/chinese/main/hsk1/hsk-1-first-words.txt',
      sha: 'abc123',
      deck: sampleDeck(),
      flagged: [],
      fetchedAt: '2026-11-30T00:00:00.000Z',
    };
    await putDeck(repoDeck);
    await reviewed(repoDeck.id);
    const edited = structuredClone(sampleDeck());
    const first = edited.cards[0];
    if (first) first.values.English = 'hello, hi';
    expect(await studyHere([imported([], 'hsk-1-first-words.txt', edited)], NOW)).toEqual({
      kind: 'exists',
      replacing: [{ name: 'HSK 1 · first words', from: 'learner/chinese, hsk1/hsk-1-first-words.txt', notes: [] }],
    });
    expect(await studyHere([imported([], 'hsk-1-first-words.txt', edited)], NOW, true)).toMatchObject({ kind: 'studied' });
    expect(await listDecks()).toEqual([{ ...repoDeck, deck: edited, sha: null, fetchedAt: NOW.toISOString() }]);
  });

  it("refuses the import, keeping none of it, when a deck's path breaks localDeckId's rule (Phase 2 Q&A R27)", async () => {
    const long = imported([], `${'a'.repeat(1_000)}.txt`);
    expect(await studyHere([imported(), long], NOW)).toEqual({
      kind: 'refused',
      errors: [{ line: 0, message: expect.stringMatching(/^HSK 1 · first words: its file name, made from its name, breaks the rule for a deck kept on this device: at most 1,000 characters/) }],
    });
    expect(await getDeck('local:hsk-1-first-words.txt')).toBeUndefined();
  });

  it('refuses two decks on one path, keeping neither (the Phase 3 start council, reliability 4)', async () => {
    expect(await studyHere([imported(), imported()], NOW)).toEqual({
      kind: 'refused',
      errors: [{ line: 0, message: 'Two decks would both be kept as hsk-1-first-words.txt; neither was kept.' }],
    });
    expect(await listDecks()).toEqual([]);
  });

  it('keeps all of an import or none: a deck the device refuses leaves nothing behind (reliability 5, security F6)', async () => {
    const unkeepable = imported([], 'second.txt', { ...sampleDeck(), settings: { ...sampleDeck().settings, deck: 'second' } });
    // A function can't be stored: the device refuses the second deck after the first was put.
    (unkeepable.deck as unknown as { extra: () => void }).extra = () => undefined;
    const outcome = await studyHere([imported(), unkeepable], NOW);
    expect(outcome.kind === 'failed' && outcome.message).toMatch(/^Nothing was kept on this device: /);
    expect(await listDecks()).toEqual([]);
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
```

In `src/store/store.test.ts`, add `putImport,` to the import list from `'.'` (after `putDeck,`), and this first in `describe('decks', …)`:

```ts
  it("putImport keeps an import's decks and media in one write, or none of them (the Phase 3 start council's reliability 5)", async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const file = { key: localMediaKey('local:a.txt', 'media/a.png'), type: 'image/png' as const, bytes: png };
    await putImport([loaded('a.txt'), loaded('b.txt')], [file]);
    expect((await listDecks()).map((d) => d.path)).toEqual(['a.txt', 'b.txt']);
    expect((await getMedia(file.key))?.type).toBe('image/png');
    await resetDb();
    // A record the store can't keep (a function can't be stored) after a good one: neither is kept.
    const unkeepable = { ...loaded('d.txt'), fetchedAt: (() => '') as unknown as string };
    await expect(putImport([loaded('c.txt'), unkeepable], [file])).rejects.toThrow();
    expect(await listDecks()).toEqual([]);
    expect(await getMedia(file.key)).toBeUndefined();
  });
```

In `src/ui/library/LibraryPage.test.tsx`, after the test "goal F8: a second paste never replaces the first: …", add:

```tsx
  it("names a pasted deck's file as Import does, composed, so a name typed on a Mac makes the same file (the Phase 3 start council's goal fit 8)", async () => {
    render(<App />);
    const box = await screen.findByRole('form', { name: 'Paste a deck' });
    await userEvent.click(box.querySelector('textarea') as HTMLTextAreaElement);
    // "Pínyìn" as a Mac may type it: each accent its own code point (NFD).
    await userEvent.paste(`#deck:${'Pínyìn'.normalize('NFD')}\n#columns:English|Hanzi\ntea|茶\n`);
    await userEvent.click(within(box).getByRole('button', { name: 'Study this deck' }));
    await waitFor(async () => expect((await listDecks()).map((loaded) => loaded.id)).toEqual(['local:pínyìn.txt'.normalize('NFC')]));
  });
```

and in the test "R5: Remove right after Add, while its refresh is reading, leaves no deck of the repo behind", the line `await settle();` becomes:

```tsx
    // Remove's last write clears its mark, after its refresh stopped and its decks went: wait for that
    // work, not for a time, which a loaded machine overran (the Phase 3 listing run).
    await waitFor(async () => expect(await listRemovals()).toEqual([]));
```

- [x] **Step 2: Run them; watch them fail.** `make test ARGS=src/ui/import-export/importActions.test.ts`. Expected: FAIL with `Error: Cannot find module './importActions' imported from …/src/ui/import-export/importActions.test.ts`, and no tests run. Then `make test ARGS=src/store/store.test.ts`: the new test FAILs with `TypeError: putImport is not a function`. Then `make test ARGS=src/ui/library/LibraryPage.test.tsx`: the paste test FAILs with `expected [ 'local:pi-nyi-n.txt' ] to deeply equal [ 'local:pínyìn.txt' ]`.

- [x] **Step 3: Write the code.** In `src/store/decks.ts`, add `import type { MediaType } from './media';` after the `./db` import, and this after `putDeck`:

```ts
/** A media file an import brings, under its key, already typed by its bytes (sniffMediaType; council S5). */
export interface ImportedMedia {
  key: string;
  type: MediaType;
  bytes: Uint8Array;
}

/**
 * Keeps an import's decks and media in one transaction: every one, or, when the device refuses one
 * (storage full, a record it can't store), none, and the refusal rejects (the Phase 3 start council's
 * reliability 5, security F6). A deck already kept under the same id is replaced.
 */
export async function putImport(decks: LoadedDeck[], media: ImportedMedia[]): Promise<void> {
  const tx = (await openDb()).transaction(['decks', 'media'], 'readwrite');
  const writes: Promise<unknown>[] = [];
  try {
    for (const file of media) writes.push(tx.objectStore('media').put({ url: file.key, type: file.type, bytes: file.bytes }));
    for (const deck of decks) writes.push(tx.objectStore('decks').put(deck));
  } catch (error) {
    // A record the store can't take throws before its request is made, which doesn't end the
    // transaction: abort it, so the writes before it go too.
    tx.abort();
    await Promise.allSettled([...writes, tx.done]);
    throw error;
  }
  await Promise.all([...writes, tx.done]);
}
```

In `src/store/index.ts`, the decks and media lines become:

```ts
export { getDeck, listDeckIds, listDecks, putDeck, putImport, removeDeck, type ImportedMedia } from './decks';
export { forgetMedia, getMedia, MEDIA_TYPES, MediaTypeError, pruneMedia, putMedia, sniffMediaType, type MediaType } from './media';
```

`src/ui/import-export/importActions.ts`:

```ts
// What Import does with the decks a file held (S32): keeps them on this device, all or none.
// Committing them to a deck repo is Phase 7's (Task 11). Nothing is replaced unasked: a deck already
// here at the same path, or the repo deck this file was exported from, waits for Replace, which keeps
// its progress, matched card by card on the key, and says what won't match (the Phase 3 start
// council's reliability 4 to 6, security F6).
import type { ImportedDeck } from '../../convert';
import { count, nameFromFile, type Deck, type Issue } from '../../format';
import { deckPathOf, isLocalName, localDeckId, MAX_LOCAL_NAME, repoName } from '../../github';
import { loadReviewLog, unmatchedHistory } from '../../progress';
import { localDeckUrl } from '../../render/deckMedia';
import { getDeck, listDeckIds, localMediaKey, putImport, sniffMediaType, type ImportedMedia, type LoadedDeck } from '../../store';
import { reasonOf } from '../reason';

/** A deck on this device that Replace would replace, and what happens to its progress. */
export interface Replacing {
  name: string;
  /** Where the deck on this device came from: "this device", or the repo and path. */
  from: string;
  /** What Replace changes about its progress: none when every card with progress keeps it. */
  notes: string[];
}

export type StudyOutcome =
  | { kind: 'studied'; decks: LoadedDeck[]; warnings: Issue[] }
  | { kind: 'exists'; replacing: Replacing[] }
  | { kind: 'refused'; errors: Issue[] }
  | { kind: 'failed'; message: string };

const join = (...parts: string[]) =>
  parts
    .map((p) => p.replace(/^\/+|\/+$/g, ''))
    .filter((p) => p !== '')
    .join('/');
const dirname = (path: string) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '');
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

/** A file name's stem: "hsk1/ch3.txt" → "ch3". */
const stemOf = (path: string) => nameFromFile(path.slice(path.lastIndexOf('/') + 1));

/**
 * The repo deck an imported file was exported from: one whose file has the import's stem and whose
 * deck has its name, as Export and "Download for your repo" keep both (the Phase 3 start council's
 * goal fit 6 and 7). Only one such deck counts; a deck with media of its own is kept apart.
 */
async function exportedFrom(imported: ImportedDeck): Promise<LoadedDeck | undefined> {
  if (imported.media.size > 0) return undefined;
  const stem = stemOf(imported.suggestedPath);
  const found: LoadedDeck[] = [];
  for (const id of await listDeckIds()) {
    if (id.startsWith('local:') || stemOf(deckPathOf(id)) !== stem) continue;
    const loaded = await getDeck(id);
    if (loaded?.repo && loaded.deck.settings.deck === imported.deck.settings.deck) found.push(loaded);
  }
  return found.length === 1 ? found[0] : undefined;
}

/** What Replace does to an old deck's progress: a changed key, and cards whose progress matches no new card (reliability 6). */
async function progressNotes(old: LoadedDeck, deck: Deck): Promise<string[]> {
  const events = await loadReviewLog(old.id);
  if (events.length === 0) return [];
  const notes: string[] = [];
  const key = (d: Deck) => d.settings.key.join(', ');
  if (key(old.deck) !== key(deck)) notes.push(`its key changes from ${key(old.deck)} to ${key(deck)}, so each card's progress is matched on the new key`);
  const lost = unmatchedHistory(deck, events) - unmatchedHistory(old.deck, events);
  if (lost > 0) notes.push(`the progress of ${count(lost, 'card')} matches no card in the new file, and stays on this device unused`);
  return notes;
}

/**
 * Keeps the decks, and their allowlisted media, on this device, in one write: all of them, or, if
 * the device refuses, none (`failed`, in the browser's words). A deck already here at the same path,
 * or the repo deck the file was exported from, is replaced only with `replace`, under its own id, so
 * its progress stays with it; a replaced repo deck is read from its repo again at the Library's next
 * refresh.
 */
export async function studyHere(decks: ImportedDeck[], now: Date, replace = false): Promise<StudyOutcome> {
  // Only a path localDeckId's rule takes, so a progress file can carry the deck's reviews back
  // (Phase 2 Q&A R27; the Phase 2 end council's security F1). Checked before anything is kept.
  const refused = decks.filter((d) => !isLocalName(d.suggestedPath));
  if (refused.length > 0) return { kind: 'refused', errors: refused.map(badName) };
  const paths = decks.map((d) => d.suggestedPath);
  const twice = paths.find((path, i) => paths.indexOf(path) !== i);
  if (twice !== undefined) return { kind: 'refused', errors: [{ line: 0, message: `Two decks would both be kept as ${twice}; neither was kept.` }] };

  const kept: LoadedDeck[] = [];
  const replacing: Replacing[] = [];
  for (const imported of decks) {
    const fresh = localDeck(imported, now);
    const old = (await getDeck(fresh.id)) ?? (await exportedFrom(imported));
    if (!old) {
      kept.push(fresh);
      continue;
    }
    // Under the old deck's id, so its progress stays; a repo deck keeps its place, its sha cleared,
    // so the next refresh reads the repo's file again.
    kept.push(old.repo ? { ...old, deck: imported.deck, flagged: fresh.flagged, sha: null, fetchedAt: fresh.fetchedAt } : fresh);
    replacing.push({
      name: old.deck.settings.deck,
      from: old.repo ? `${repoName(old.repo)}, ${old.path}` : 'this device',
      notes: await progressNotes(old, imported.deck),
    });
  }
  if (replacing.length > 0 && !replace) return { kind: 'exists', replacing };

  const warnings: Issue[] = [];
  const media: ImportedMedia[] = [];
  for (const [i, imported] of decks.entries()) {
    const deck = kept[i];
    if (!deck) continue;
    for (const [rel, bytes] of imported.media) {
      const type = sniffMediaType(bytes);
      // Keyed by the path from the deck's root, as a repo path would be: "media/x.mp3" beside
      // "languages/chinese.txt" is "languages/media/x.mp3".
      if (type === null) warnings.push(skipped(rel));
      else media.push({ key: localMediaKey(deck.id, join(dirname(deck.path), rel)), type, bytes: bytes.slice() });
    }
  }
  try {
    await putImport(kept, media);
  } catch (error) {
    return { kind: 'failed', message: `Nothing was kept on this device: ${reasonOf(error)}` };
  }
  return { kind: 'studied', decks: kept, warnings };
}
```

In `src/ui/library/LibraryPage.tsx`:
- the `'../../format'` import becomes these two lines:

  ```tsx
  // paths.ts alone, never the src/convert barrel, which brings the spreadsheet libraries into the main chunk.
  import { fileBase } from '../../convert/paths';
  import { count, isHeaderLine, nameFromFile, parseDeck } from '../../format';
  ```

- the private `slug` function and its doc comment go, and in `pastedFileName`, `const stem = deckName ? slug(deckName) : '';` becomes `const stem = deckName ? fileBase(deckName) : '';`;
- in `DeckList`, `` {` · ${loaded.deck.cards.length} cards · ${loaded.path}`} `` becomes `` {` · ${count(loaded.deck.cards.length, 'card')} · ${loaded.path}`} ``.

- [x] **Step 4: Update the docs.** In `docs/architecture.md`, under `src/store`, after the `listDeckIds` line, add these (the barrel now exports all three, and `src/architecture.test.ts` checks it), each within 160 characters:

  ```ts
  export interface ImportedMedia { key: string; type: MediaType; bytes: Uint8Array }  // a file an import brings, typed by its bytes
  export type MediaType = (typeof MEDIA_TYPES)[number];                                // one of MEDIA_TYPES
  export function putImport(decks: LoadedDeck[], media: ImportedMedia[]): Promise<void>;  // one transaction: every deck and file, or none
  ```

  Under `src/ui/library`, the line `// LibraryPage.tsx's Paste a deck: its file name held to isLocalName, refused with a sentence otherwise` becomes:

  ```ts
  // LibraryPage.tsx's Paste a deck: its file name from src/convert's fileBase, held to isLocalName, refused with a sentence otherwise
  ```

- [x] **Step 5: Run the checks; they pass.** `make check`, and the Library's tests ten times: `for i in 1 2 3 4 5 6 7 8 9 10; do make test ARGS=src/ui/library/LibraryPage.test.tsx || break; done`.

- [x] **Step 6: Commit.** Write the message to `$(git rev-parse --git-dir)/COMMIT_MSG`:

```text
feat(ui): 🤖 keep an import on this device, all of it or none

studyHere keeps an import's decks and media in one transaction, putImport in
src/store: a refusal keeps none and says why (S32; the Phase 3 start
council's reliability 5, security F6). Two decks on one path are refused
(reliability 4). A deck already here, or the repo deck the file was exported
from, waits for Replace, which keeps its id and so its progress, card by card
on the key, and names first a changed key setting and the cards whose
progress would match no new card (reliability 6; goal fit 7). Saving to a
repo is Phase 7's Task 11. The Library's paste names a file with fileBase, in
NFC (goal fit 8), and says "1 card"; its "R5" test waits for Remove's work,
not 50 ms.

Failing first: Error: Cannot find module './importActions' imported from src/ui/import-export/importActions.test.ts.

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 7a
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/ui/import-export/importActions.ts src/ui/import-export/importActions.test.ts src/store/decks.ts src/store/index.ts \
  src/store/store.test.ts src/ui/library/LibraryPage.tsx src/ui/library/LibraryPage.test.tsx docs/architecture.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [x] **Step 7: Review, look forward, close** (*Closing a task*). Tier 1; scenario row S32; the start council's reliability 4 to 6, security F6, goal fit 7 and 8, simplicity 2 and 10. The security checklist, with a data-safety line (what Replace keeps, its atomicity, its bounds):
  - **secrets:** none handled; a refusal's message is the browser's words, never a deck's content;
  - **permissions:** writes only to this device's store, only on the learner's click, and replaces a deck only after Replace;
  - **network exposure:** none; nothing here calls `src/github` but its pure id helpers;
  - **failing closed:** a path `isLocalName` refuses, two decks on one path, or a refused write keep nothing (one transaction); a repo deck replaced loses its sha, so the next refresh reads the repo's file, never a stale copy as the repo's;
  - **injection:** ids come from `localDeckId` over a path `isLocalName` takes, or are an existing deck's own; media are typed by their bytes (council S5);
  - **logging:** none.

  Forward: Task 7b (the page shows `StudyOutcome`'s four kinds), Task 8a (`localDeck` for "Download for your repo"), Phase 4's plan (it consumes `studyHere` with its `refused`, `exists` and `failed` outcomes), Phase 5's plan (an edited deck kept on the device meets the same Replace rules), and Phase 7's Task 11 (its Forward note now carries the save's rules: R17's chunks of 40 files a minute apart, media first; R21's replace only over the sha that was shown; never into `APP_REPO`). Spec: none yet (S32's proof is Task 7b's). **Now:** `Task 7b: The Import / Export page: import, open.`

***
### Task 7b: The Import / Export page: import

**Tier:** 2 · **Scenarios:** S32

> **Built differently** (commit a189a94; fix round 1, 7306df7 to 5a9079b; the listings below stay as
> planned):
> - **The page** is a `section.page` with an `<h2>` title, and no second `<h1>`. It uses the repo's
>   own classes (`note error` and the like).
> - **Accessibility:** status regions stay mounted and are filled when there is news; Replace's button
>   sits outside its alert; the hint is tied to the input. Focus isn't moved after an outcome, as the
>   Library moves none.
> - **Re-picking a file:** the file input is cleared after each pick, so an edited file picked again is
>   read again.
> - **Small fixes:** `short()` cuts on code points, list keys are unique, and the hand-written plurals
>   go through `count`. Practice's deck line keeps its "· " (the build had dropped the space).
> - **The architecture doc:** its line for the page sits under `src/ui`, and the `src/ui/import-export`
>   paragraph the listing gives isn't on the page.
> - **The browser tests** also prove a refused file, Replace's progress notes and the repo-deck line.

> **Forward (Task 7a's close):** `studyHere` is now `studyHere(decks, now, replace?: readonly Replacing[])`,
> and `Replacing` carries `held: LoadedDeck`; Replace passes back the `exists` answer's own `replacing`
> list, where it passed `true`. The page keeps that answer in `studied` and sends `studied.replacing`, so
> a deck that changed since the question is not written over: studyHere answers `failed` ("Nothing was
> kept on this device: its decks changed after this import looked at them. …"), which the page already
> shows. Replace's notes now name at most 10 keys, then "and N more". The steps below are rewritten to it.
>
> **Forward (Task 2's close, as Task 7a's close left it):** the `UI -.-> CON` edge is already solid
> (`UI --> CON`, drawn by Task 7a's Library paste, which imports `src/convert/paths`), so this task's doc
> step has no edge to change. Diagrams never wait.

> **Forward (Phase 3 start):** the page half of the old Task 7 (the start council's simplicity 2), with
> its save half cut (Phase 7's Task 11; the listing run's R4). The page shows `studyHere`'s four
> outcomes, Task 7a's: what Replace does to each deck's progress, under "Replacing", and a refusal of
> the whole write in the browser's words; it reloads the decks after any of them. Its preview says "1
> card" through `count`, and so do Practice's deck list and its summary, and `reviews` is `count`'s too
> (simplicity 4). The Guide's sentence writes `<code>.txt</code>`, as the Guide's JSX marks file names
> (the listing run). The page's code loads only when it opens; the service worker precaches its chunk
> (157 KB, 47 KB gzip at the listing run) with the rest of the app, so Import and Export work offline
> (simplicity 15).

Listing run: at Phase 3's start, after Task 7a, on the built site: before the page, the listing run saw the spec's tests time out on `getByRole('link', { name: 'Import / Export' })`; with it, 4 passed. The build's main chunk was 865.02 kB (856.82 kB before Phase 3), with no Phase 3 library in it; `ImportExportPanels-*.js` 157.34 kB; the precache 29 entries, 1488.23 KiB.

**Files:**
- Create: `src/ui/import-export/IssueList.tsx`, `src/ui/import-export/ImportPanel.tsx`, `src/ui/import-export/ImportExportPage.tsx`, `src/ui/import-export/ImportExportPanels.tsx`, `e2e/import.spec.ts`
- Modify: `src/ui/pages.tsx` (one entry), `src/ui/guide/GuidePage.tsx` (the photo-prompt paragraph, council G6), `src/ui/progress/words.ts` (`reviews`), `src/ui/study/PracticeSettings.tsx` and `src/ui/study/StudyPage.tsx` (counts), `docs/architecture.md` (one line for the page, council Y7)

**Interfaces:**
- Consumes: Task 6's `readImport`, `IMPORT_EXTENSIONS`, `ImportResult`; Task 7a's `studyHere`, `StudyOutcome`; `useAppData(): { decks; reloadDecks(): Promise<void>; … }`, `href(path)` and `PAGES`; `count` (`src/format`); the Guide's photo-prompt paragraph, as Phase 1's ruling R3 left it.
- Produces:
  - `ImportExportPage`, at `#/import-export` with the label "Import / Export". It loads `ImportExportPanels` lazily (council Y4), so its code isn't on the study path.
  - `ImportPanel` and `IssueList({ issues, label })`.
  - Accessible names (Phase 4 and Task 8a use them): the "Choose a file" input; an `article` named "Preview of <deck>", holding `N cards · sides: … · key: …`; lists named "Import errors", "Import warnings", "Replacing", "Study errors" and "Study warnings"; the buttons "Study on this device" and "Replace on this device"; the link "Study it"; the status `On this device now: <names>.`

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [x] **Step 1: Write the failing test,** `e2e/import.spec.ts`:

```ts
// Import (S32): a file previews, then studies on this device only (saving to a repo is Phase 7's).
import { expect, test, type Page } from '@playwright/test';
import writeXlsxFile from 'write-excel-file/universal';

test.use({ serviceWorkers: 'block' });

const CSV = '\uFEFF#separator:Comma\n#deck:HSK sample\n#key:Hanzi\n#columns:English,Hanzi,Pinyin\nhello,你好,nǐ hǎo\nthanks,谢谢,xièxie\ntea,茶,chá\n';

/** Opens Import / Export from the nav and picks a file. */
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

test('a file studied here once asks before Replace, then keeps one copy (R21)', async ({ page }) => {
  await page.goto('#/study');
  await choose(page, 'hsk-sample.csv', CSV, 'text/csv');
  await page.getByRole('button', { name: 'Study on this device' }).click();
  await expect(page.getByText('On this device now: HSK sample.')).toBeVisible();
  await page.getByLabel('Choose a file').setInputFiles({ name: 'hsk-sample.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV.replace('tea,茶,chá', 'tea,茶,chá\nmilk,奶,nǎi')) });
  await page.getByRole('button', { name: 'Study on this device' }).click();
  await expect(page.getByRole('list', { name: 'Replacing' })).toContainText('HSK sample (this device).');
  await page.getByRole('button', { name: 'Replace on this device' }).click();
  await expect(page.getByText('On this device now: HSK sample.')).toBeVisible();
  await page.getByRole('link', { name: 'Library' }).click();
  await expect(page.getByText(/· 4 cards · hsk-sample\.txt/)).toHaveCount(1);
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
```

- [x] **Step 2: Run it; watch it fail.** `make e2e ARGS=e2e/import.spec.ts`. Expected: every test FAILs, timing out on the "Import / Export" link, since there is no such page yet.

- [x] **Step 3: Write the code.** `src/ui/import-export/IssueList.tsx`:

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
// Import (S32): choose a file, see what it holds, then study it on this device (saving it to a deck
// repo is Phase 7's, Task 11). Values are shown as plain text here; the study screen renders them.
import { useState, type ChangeEvent } from 'react';
import { IMPORT_EXTENSIONS, readImport, type ImportResult } from '../../convert';
import { count } from '../../format';
import { useAppData } from '../AppData';
import { href } from '../router';
import { studyHere, type Replacing, type StudyOutcome } from './importActions';
import { IssueList } from './IssueList';

const PREVIEW_CARDS = 5;
const short = (text: string) => (text.length > 80 ? `${text.slice(0, 79)}…` : text);

export function ImportPanel() {
  const { reloadDecks } = useAppData();
  const [fileName, setFileName] = useState('');
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [studied, setStudied] = useState<StudyOutcome | null>(null);

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setFileName(file.name);
    setResult(null);
    setStudied(null);
    setResult(await readImport(file));
    setBusy(false);
  }

  // Replace passes back the `replacing` list the question gave (`studied.replacing`), so studyHere writes over
  // only the decks the learner was shown, as shown; a plain study passes nothing.
  async function study(replace?: readonly Replacing[]) {
    if (!result?.ok) return;
    setBusy(true);
    try {
      setStudied(await studyHere(result.decks, new Date(), replace));
    } finally {
      // The Library and Study show what the device holds now, whatever happened.
      await reloadDecks();
      setBusy(false);
    }
  }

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
                {count(deck.cards.length, 'card')} · sides: {deck.settings.sides.join(', ')} · key: {deck.settings.key.join(', ')}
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
            <button type="button" onClick={() => void study()} disabled={busy}>
              Study on this device
            </button>
          </div>
          {studied?.kind === 'exists' && (
            <div role="alert">
              <p>Already on this device, and replaced only if you say so; each card keeps its progress by its key:</p>
              <ul aria-label="Replacing">
                {studied.replacing.map((r) => (
                  <li key={`${r.from}:${r.name}`}>
                    {r.name} ({r.from}){r.notes.length > 0 ? `: ${r.notes.join('; ')}.` : '.'}
                    {r.from !== 'this device' && ' The Library reads it from its repo again at its next refresh: commit the edited file there first.'}
                  </li>
                ))}
              </ul>
              <button type="button" onClick={() => void study(studied.replacing)} disabled={busy}>
                Replace on this device
              </button>
            </div>
          )}
          {studied?.kind === 'refused' && (
            <>
              <p role="alert">Nothing was kept on this device:</p>
              <IssueList issues={studied.errors} label="Study errors" />
            </>
          )}
          {studied?.kind === 'failed' && <p role="alert">{studied.message}</p>}
          {studied?.kind === 'studied' && (
            <>
              <p role="status">
                On this device now: {studied.decks.map((d) => d.deck.settings.deck).join(', ')}.{' '}
                <a href={href(`/study?deck=${encodeURIComponent(studied.decks[0]?.id ?? '')}`)}>Study it</a>
              </p>
              <IssueList issues={studied.warnings} label="Study warnings" />
            </>
          )}
        </>
      )}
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

In `src/ui/guide/GuidePage.tsx` (council G6, unconditional), the paragraph above the photo prompt reads, as Phase 1 left it (ruling R3): "Take a photo of a vocabulary sheet. Paste this prompt, with the photo, into an AI chat. Paste its answer into the Library's "Paste a deck" box to study it on this device: a sentence before or after its code block is fine, as the deck is read from the block. Or save the block's text as a .txt file in your deck repo and refresh the Library. The app itself never sends anything to an AI." Its second-to-last sentence becomes, in JSX: `Or save the block's text as a <code>.txt</code> file and open it in{' '}<a href={href('/import-export')}>Import / Export</a> to study it on this device, or commit it to your deck repo yourself and refresh the Library.` Until Phase 7 the app writes nothing to GitHub, as the Guide's *Review and your progress* says (Dan's Phase 2 Q&A item 6). `href` is already imported from `'../router'`. `e2e/guide.spec.ts` pins only the prompt's first words, so it needs no change.

The counts, through `count` from `src/format`:
- `src/ui/progress/words.ts`: `import type { Issue } from '../../format';` becomes `import { count, type Issue } from '../../format';`, and `reviews` becomes `export const reviews = (n: number): string => count(n, 'review');`;
- `src/ui/study/PracticeSettings.tsx`: `import { studySides } from '../../format';` becomes `import { count, studySides } from '../../format';`, and `` `${loaded.deck.cards.length} cards · ${studySides(loaded.deck).join(', ')}` `` becomes `` `${count(loaded.deck.cards.length, 'card')} · ${studySides(loaded.deck).join(', ')}` ``;
- `src/ui/study/StudyPage.tsx`: add `import { count } from '../../format';` after the `react` import, and `` `${state.firstTry} of ${state.cards} cards on the first try; ${state.agains} Again ${state.agains === 1 ? 'tap' : 'taps'}.` `` becomes `` `${state.firstTry} of ${count(state.cards, 'card')} on the first try; ${count(state.agains, 'Again tap')}.` ``.

- [x] **Step 4: Update the docs.** In `docs/architecture.md`, after the `src/convert` block, add (council Y7: UI-internal modules get a line, not their internals):

  ```markdown
  `src/ui/import-export` (Phase 3): the Import / Export page at `#/import-export`, its panels loaded when it opens and
  precached for offline use; `importActions.ts` keeps imports on the device (`studyHere`; committing them is Phase 7's).
  ```

- [x] **Step 5: Run the checks; they pass.** `make check`.

- [x] **Step 6: Commit.** Write the message to `$(git rev-parse --git-dir)/COMMIT_MSG`:

```text
feat(ui): 🤖 Import previews a file, then studies it on this device

The Import / Export page (#/import-export, its panels loaded lazily, council
Y4, and precached for offline use) reads any file readImport knows and
previews each deck: card count, sides, key, warnings and first five cards as
plain text (S32). "Study on this device" keeps the decks through studyHere:
what Replace does to progress is said first, and a refused write is said in
the browser's words. Saving to a repo is Phase 7's Task 11. The Guide's photo
prompt points here (G6). The preview, Practice's deck list and its summary
count with src/format's count, so none says "1 cards".

Failing first: page.getByRole('link', { name: 'Import / Export' }) timed out: there was no such page.

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 7b
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/ui/import-export/IssueList.tsx src/ui/import-export/ImportPanel.tsx src/ui/import-export/ImportExportPage.tsx \
  src/ui/import-export/ImportExportPanels.tsx src/ui/pages.tsx src/ui/guide/GuidePage.tsx src/ui/progress/words.ts \
  src/ui/study/PracticeSettings.tsx src/ui/study/StudyPage.tsx e2e/import.spec.ts docs/architecture.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [x] **Step 7: Review, look forward, close** (*Closing a task*). Tier 2; scenario row S32; the start council's simplicity 2, 4 and 15. Forward: Task 8 (`IssueList`, the panels), Task 8a (the import panel gains "Download for your repo"), Task 9 (the page's labels), and Phase 4's plan (it consumes the accessible names above; "Save to a repo" is Phase 7's). Spec: set S32 `partly built (the preview and studying here, Phase 3; save to a repo, Phase 7, planned)`, its proof `e2e/import.spec.ts` and `src/ui/import-export/importActions.test.ts`, and its "Phase and task" cell naming Tasks 6, 7a, 7b and 8a. **Now:** `Task 8: The Import / Export page: export, open.`

***
### Task 8: The Import / Export page: export

**Tier:** 2 · **Scenarios:** S29, S30, S31

> **Built differently** (commit d3188a2; fix round 1, c57234e to c271931; the listings below stay as
> planned):
> - **File names:** `exportNames` goes through Task 5a's `distinctPaths`, which gained `extension` and
>   `ignoreCase` (off by default). No two files of one export share a name, and names that differ only
>   in case count as the same, as on macOS and Windows.
> - **The formula count** never throws: a deck named like `Words, "basic" set` falls back to a lenient
>   split. A CSV warns on the most cells any of a `,`, `;` or tab split makes, and its values stay as
>   written (S14).
> - **The Overview** draws `UI --> FILES` for deck exports, and labels `UI --> CON` with Import /
>   Export. Each `exportFormats.ts` export has its own line on the page.

> **Forward (Task 7b's close):** Task 7b's fix round made the page a `section.page` under an `<h2>`, its sections `<h3>`s,
> in the repo's own classes, with one status region mounted empty and the hint tied by `aria-describedby`; so the Export
> section is an `<h3>` beside Import's, and `ExportPanel` follows suit (a `panel`, `opt` deck boxes, a `note` hint, a mounted
> status, "Nothing was exported:" as the alert above "Export errors"). That second status on the page scopes
> `ImportPanel.test.tsx`'s status test to the Import region, and Step 4's line goes under `src/ui`'s `ImportExportPage`
> line, which replaced the `src/ui/import-export` paragraph.

> **Forward (Phase 3, Task 0c):** Step 4 now gives its page lines in full (the page's `src/ui/import-export` entry is a wrapped paragraph from Task 7b, so a clause is a new line of it, not a longer line), each within 160 characters.

> **Forward (Phase 3 start):** since the old listing:
> - **A file keeps its deck's own name** (`exportNames`: the stem of the deck's path, `hsk1/ch3.txt`
>   → `ch3.csv`), so a repo deck exported, edited and committed again stays the deck its progress and
>   log belong to (the start council's goal fit 6); a table or CSV gets header lines when its file's
>   name wouldn't give the deck's own back (reliability 8, through Task 2's `fileName`).
> - **The formula warning counts every cell of the written file**, a deck name, side names (in
>   `#columns`, `#key` and `#directions`) and tags included (security F2), with Phase 2's
>   `FORMULA_START`, now exported (simplicity 10). Council S14 stands: such values are kept, so a
>   formula card round-trips, and warned about.
> - **The `.xlsx` and Anki-text writers' warnings** become the file's notes (Tasks 1, 5b).
> - **One error class** (simplicity 7): `ExportError`, with `issuesOf`, which Task 8a's download
>   shares; the CSV and table writers return results, so the try/catch wrappers go.
> - **`ExportOption.Settings` goes** (simplicity 8): no Phase 3 option has one. Phase 4's Task 9 adds
>   it with the `.apkg` option that uses it; its Forward note gives the code.
> - **The four recipe decks go through every format and back** (goal fit 10).
> - **The progress downloads' three hand-built Blobs use `textBlob`** (simplicity 4), which moves into
>   `src/ui/download.ts` beside `downloadBlob`.

Listing run: at Phase 3's start, after Task 7b: `exportFormats.test.ts` failed first with `Error: Cannot find module './exportFormats' imported from …/src/ui/import-export/exportFormats.test.ts`; `download.test.ts`'s new test with `TypeError: textBlob is not a function`, `downloadBlob`'s still passing; `e2e/export.spec.ts` timing out on `getByRole('checkbox', { name: /^HSK sample/ })`. Then 14, 2 and 3 passed; the recipes all came back the same in every format but Anki text, where the chemistry deck's "1) BH₃·THF; 2) …" comes back as "1. …" (a Markdown list, either way) and its file's notes say so.

**Files:**
- Create: `src/ui/import-export/exportFormats.ts`, `src/ui/import-export/exportFormats.test.ts`, `src/ui/import-export/ExportPanel.tsx`, `e2e/export.spec.ts`
- Modify: `src/ui/import-export/ImportExportPanels.tsx` (the export section), `src/ui/import-export/ImportPanel.test.tsx` (its status test scoped to the Import region), `src/ui/download.ts` and `src/ui/download.test.ts` (`textBlob`), `src/ui/progress/DeckProgress.tsx`, `src/ui/progress/OrphanedProgress.tsx`, `src/ui/settings/SettingsPage.tsx` (their Blobs), `src/progress/log.ts` and `src/progress/index.ts` (`FORMULA_START`), `docs/architecture.md`

**Interfaces:**
- Consumes:
  - Phase 1's `LoadedDeck`, and `useAppData().decks: LoadedDeck[]`: every deck on the device, whole, with its cards;
  - Phase 2's `downloadBlob(name: string, blob: Blob): void` (`src/ui/download.ts`, council Y11), which revokes its URL after 40 s, and `download.test.ts`, whose one import line is `import { downloadBlob } from './download';`;
  - `repoName(ref): string` (`src/github`); `readRows`, `nameFromFile`, `count` (`src/format`); Phase 2's `FORMULA_START`, `/^\s*[=+\-@"]/` (`src/progress/log.ts`);
  - `convertDeck`, `writeCsv`, `BOM`, `writeXlsx`, `writeAnkiText`, `fileBase` and `readImport` (`src/convert`);
  - Task 7b's `IssueList({ issues, label, error? })` (`error` styles the list `note error`) and panels, as its fix round built them: the page a `section.page` under an `<h2>`, the Import section an `<h3>` (`#import-heading`), Import's one status region mounted empty, and `ImportPanel.test.tsx`'s test that the page has one status region.
- Produces, in `src/ui/download.ts`: `textBlob(text: string, type: string): Blob`, the text in UTF-8 with `;charset=utf-8` on its type.
- Produces, in `src/ui/import-export/exportFormats.ts` (Task 8a's download and Phase 4's `.apkg` entry use these):
  - `interface ExportFile { name: string; blob: Blob; warnings?: Issue[] }`
  - `interface ExportOption { id: string; label: string; hint?: string; build(decks: LoadedDeck[]): Promise<ExportFile[]> }`
  - `class ExportError extends Error { issues: Issue[] }` and `issuesOf(error: unknown): Issue[]`
  - `formulaWarnings(text: string, separator: ',' | '\t'): Issue[]` (council S14)
  - `exportNames(decks: LoadedDeck[], extension: string): string[]`
  - `const EXPORT_OPTIONS: ExportOption[]`, with ids `table`, `blocks`, `csv`, `tsv`, `xlsx` and `anki-text`
- Produces, the page's accessible names: the regions "Import" and "Export", each section named by its `<h3>`; a checkbox per deck, named `<deck> (<owner/repo | this device>)`; the "Format" select, whose option values are the ids, described by `#export-hint`; the "Export" button; Export's status region, mounted empty, saying "Working…" and then `Downloaded <names>.`; the alert "Nothing was exported:"; lists named "Export errors" and "Export notes".
- Produces, in `src/progress`: `FORMULA_START`, exported from `log.ts` and the barrel.

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [x] **Step 1: Write the failing tests.** `src/ui/import-export/exportFormats.test.ts`:

```ts
// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readImport } from '../../convert';
import { content, sampleDeck } from '../../convert/test-decks';
import { parseDeck, type Deck } from '../../format';
import type { LoadedDeck } from '../../store';
import { EXPORT_OPTIONS, exportNames, formulaWarnings } from './exportFormats';

const loaded = (name = 'HSK 1 · first words', deck: Deck = sampleDeck(), path = 'hsk-1-first-words.txt'): LoadedDeck => ({
  id: `local:${path}`,
  repo: null,
  path,
  url: `https://local.invalid/local:${path}/${path}`,
  sha: null,
  fetchedAt: '2026-12-01T00:00:00Z',
  flagged: [],
  deck: { ...deck, settings: { ...deck.settings, deck: name } },
});
const option = (id: string) => {
  const found = EXPORT_OPTIONS.find((o) => o.id === id);
  if (!found) throw new Error(`no ${id} option`);
  return found;
};

/** The four recipe decks in decks/, Dan's deck kinds: Hanzi, SMILES and maths, code. */
const RECIPES = ['chinese/hsk1-first-words.txt', 'chemistry/named-reactions.md', 'data-science/wrangling-rosetta.md', 'data-science/ml-concepts.md'].map((path) => {
  const read = parseDeck(readFileSync(`decks/${path}`, 'utf8'), path);
  if (!read.ok) throw new Error(`decks/${path} doesn't read`);
  return { ...loaded(read.deck.settings.deck, read.deck, path), repo: { owner: 'chendaniely', repo: 'flashcards', branch: 'main' } };
});

describe('EXPORT_OPTIONS', () => {
  it('offers table, blocks, CSV, TSV, .xlsx and Anki text, in that order', () => {
    expect(EXPORT_OPTIONS.map((o) => o.id)).toEqual(['table', 'blocks', 'csv', 'tsv', 'xlsx', 'anki-text']);
  });

  it.each(['table', 'blocks', 'csv', 'tsv', 'xlsx', 'anki-text'])('exports %s as a file that imports as the same deck', async (id) => {
    const [file] = await option(id).build([loaded()]);
    expect(file?.name).toMatch(/^hsk-1-first-words\.(txt|md|csv|tsv|xlsx|anki\.txt)$/);
    if (!file) return;
    const read = await readImport(new File([file.blob], file.name));
    expect(read.ok && read.decks.length).toBe(1);
    if (read.ok && read.decks[0]) expect(content(read.decks[0].deck)).toEqual(content(loaded().deck));
  });

  it("puts the four recipe decks through every format and back: each comes back the same, or the file's notes say what won't (the Phase 3 start council's goal fit 10)", async () => {
    for (const recipe of RECIPES) {
      for (const { id, build } of EXPORT_OPTIONS) {
        const [file] = await build([recipe]);
        if (!file) throw new Error(`${id} made no file`);
        const read = await readImport(new File([file.blob], file.name));
        expect(read.ok, `${recipe.path} as ${id}`).toBe(true);
        const back = read.ok ? read.decks[0]?.deck : undefined;
        const same = back !== undefined && JSON.stringify(content(back)) === JSON.stringify(content(recipe.deck));
        const named = (file.warnings ?? []).some((w) => /doesn't read back the same|reads back with/.test(w.message));
        expect([`${recipe.path} as ${id}`, same || named]).toEqual([`${recipe.path} as ${id}`, true]);
        if (id !== 'anki-text') expect(same, `${recipe.path} as ${id}`).toBe(true);
      }
    }
  });

  it('starts CSV and TSV files with the UTF-8 mark (S29)', async () => {
    for (const id of ['csv', 'tsv']) {
      const [file] = await option(id).build([loaded()]);
      const bytes = new Uint8Array((await file?.blob.arrayBuffer()) ?? new ArrayBuffer(0));
      expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    }
  });

  it('exports Anki text as name.anki.txt with Anki headers', async () => {
    const [file] = await option('anki-text').build([loaded()]);
    expect(file?.name).toBe('hsk-1-first-words.anki.txt');
    expect((await file?.blob.text())?.startsWith('#separator:tab\n#html:true\n')).toBe(true);
  });
});

describe('formulaWarnings', () => {
  it('warns about CSV and TSV values Excel would read as formulas, and changes none (S14)', async () => {
    const [csv] = await option('csv').build([loaded()]);
    expect(csv?.warnings).toEqual([
      { line: 0, message: 'In 1 cell, the first character other than white space is =, +, -, @ or ", which a spreadsheet may read as a formula when it opens this file. To edit in Excel, export .xlsx instead.' },
    ]);
    expect(await csv?.blob.text()).toContain('=SUM(A1:A3) @dataclass');
    const [xlsx] = await option('xlsx').build([loaded()]);
    expect(xlsx?.warnings).toBeUndefined();
  });

  it("counts every cell of the file: a deck name, a side name and a tag too (the Phase 3 start council's security F2)", () => {
    const text = '#separator:Comma\n#deck:Vocab,=1+1\n#columns:English,=SUM(1+1),Tags\n#tags column:3\nhello,你好,=HYPERLINK("x")\n';
    expect(formulaWarnings(text, ',')[0]?.message).toMatch(/^In 3 cells, /);
    expect(formulaWarnings('English\tHanzi\nhello\t你好\n', '\t')).toEqual([]);
  });
});

describe('exportNames', () => {
  it("names each file after the deck's own file, so a repo deck sent out and back keeps its progress (goal fit 6), and gives a repeated name its own", () => {
    const repo = { ...loaded('HSK 1 · chapter 3', sampleDeck(), 'hsk1/ch3.txt'), repo: { owner: 'learner', repo: 'chinese', branch: 'main' } };
    expect(exportNames([repo, loaded('Verbs', sampleDeck(), 'verbs.txt'), loaded('verbs', sampleDeck(), 'verbs.txt'), loaded('Nouns', sampleDeck(), 'nouns.md')], 'csv')).toEqual([
      'ch3.csv',
      'verbs.csv',
      'verbs-2.csv',
      'nouns.csv',
    ]);
  });

  it('keeps a plain spreadsheet\'s deck name in a file named otherwise (the Phase 3 start council, reliability 8)', async () => {
    const plain = parseDeck('English,Hanzi\nhello,你好\n', 'Vocab List.csv');
    if (!plain.ok) throw new Error('the plain sheet reads');
    for (const id of ['table', 'csv']) {
      const [file] = await option(id).build([loaded('Vocab List', plain.deck, 'vocab-list.txt')]);
      const read = file ? await readImport(new File([file.blob], file.name)) : null;
      expect(read?.ok && read.decks[0]?.deck.settings.deck).toBe('Vocab List');
    }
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

- [x] **Step 2: Run them; watch them fail.** `make test ARGS=src/ui/import-export/exportFormats.test.ts`. Expected: FAIL with `Error: Cannot find module './exportFormats' imported from …/src/ui/import-export/exportFormats.test.ts`, and no tests run. Then `make test ARGS=src/ui/download.test.ts`. Expected: the new test FAILs with `TypeError: textBlob is not a function`, and `downloadBlob`'s still passes. Then `make e2e ARGS=e2e/export.spec.ts`. Expected: FAIL, timing out on `getByRole('checkbox', { name: /^HSK sample/ })`, since there's no export section yet.

- [x] **Step 3: Write the code.** In `src/progress/log.ts`, `const FORMULA_START` becomes `export const FORMULA_START`; in `src/progress/index.ts`, the `'./log'` line's list gains `FORMULA_START` after `eventLine`.

`src/ui/import-export/exportFormats.ts`:

```ts
// The formats Export offers, one entry each (spec, The editor, import and export › Export), and the
// builders Import's "Download for your repo" reuses. Phase 4 appends the .apkg entry, with its card
// type picker.
import { BOM, convertDeck, fileBase, writeAnkiText, writeCsv, writeXlsx, type ConvertResult } from '../../convert';
import { count, nameFromFile, readRows, type Deck, type Issue } from '../../format';
import { FORMULA_START } from '../../progress';
import type { LoadedDeck } from '../../store';
import { textBlob } from '../download';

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
 * "-2", "-3" added where decks share one.
 */
export function exportNames(decks: LoadedDeck[], extension: string): string[] {
  const seen = new Map<string, number>();
  return decks.map((d) => {
    const base = nameFromFile(d.path.slice(d.path.lastIndexOf('/') + 1)) || fileBase(d.deck.settings.deck) || 'deck';
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? `${base}.${extension}` : `${base}-${n}.${extension}`;
  });
}

/**
 * The cells of a CSV or TSV a spreadsheet may read as a formula (council S14): a warning, never a
 * rewrite, so a formula card comes back as it went out. Every cell of the written file counts, its
 * header lines' too, so a deck name, a side name or a tag is warned about as a value is (the Phase 3
 * start council's security F2). The signs are those Phase 2's review log escapes (FORMULA_START).
 */
export function formulaWarnings(text: string, separator: ',' | '\t'): Issue[] {
  const cells = readRows(text.startsWith(BOM) ? text.slice(BOM.length) : text, separator).cells.flat().filter((cell) => FORMULA_START.test(cell)).length;
  if (cells === 0) return [];
  return [{ line: 0, message: `In ${count(cells, 'cell')}, the first character other than white space is =, +, -, @ or ", which a spreadsheet may read as a formula when it opens this file. To edit in Excel, export .xlsx instead.` }];
}

/** A writer's text, or ExportError naming the deck. */
function written(d: LoadedDeck, result: ConvertResult): string {
  if (!result.ok) throw new ExportError(result.errors.map((e) => ({ ...e, message: `${d.deck.settings.deck}: ${e.message}` })));
  return result.text;
}

/** One file per deck, named by exportNames, each with what its writer warned about. */
function perDeck(extension: string, make: (d: LoadedDeck, name: string) => Promise<{ blob: Blob; warnings: Issue[] }> | { blob: Blob; warnings: Issue[] }) {
  return async (decks: LoadedDeck[]): Promise<ExportFile[]> => {
    const names = exportNames(decks, extension);
    return Promise.all(
      decks.map(async (d, i) => {
        const name = names[i] ?? '';
        const { blob, warnings } = await make(d, name);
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
    hint: 'For scripts and spreadsheets. To edit in Excel, choose .xlsx: Excel reads a CSV value that starts with = as a formula.',
    build: perDeck('csv', spreadsheet(',', 'text/csv')),
  },
  { id: 'tsv', label: 'TSV (.tsv)', build: perDeck('tsv', spreadsheet('\t', 'text/tab-separated-values')) },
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
```

In `src/ui/download.ts`, add after `downloadBlob`, a blank line between them:

```ts
/** Text as a file's Blob, in UTF-8, its type naming the charset: what every text download saves. */
export function textBlob(text: string, type: string): Blob {
  return new Blob([text], { type: `${type};charset=utf-8` });
}
```

In `src/ui/progress/DeckProgress.tsx`, `src/ui/progress/OrphanedProgress.tsx` and `src/ui/settings/SettingsPage.tsx`, the import `import { downloadBlob } from '../download';` becomes `import { downloadBlob, textBlob } from '../download';`, and `new Blob([text], { type: 'text/tab-separated-values;charset=utf-8' })` becomes `textBlob(text, 'text/tab-separated-values')`: the same bytes and type, from the one builder.

`src/ui/import-export/ExportPanel.tsx`:

```tsx
// Export: any deck, or several, in any format; one file per deck (Phase 4's .apkg: one for all).
// downloadBlob is Phase 2's (src/ui/download.ts). The decks are useAppData's, whole, so the files
// hold the ticked decks as they are when Export is pressed. Laid out as Import is (Task 7b's fix
// round): the repo's classes, the hint tied to its select, the status mounted empty and filled.
import { useState } from 'react';
import type { Issue } from '../../format';
import { repoName } from '../../github';
import { useAppData } from '../AppData';
import { downloadBlob } from '../download';
import { EXPORT_OPTIONS, issuesOf } from './exportFormats';
import { IssueList } from './IssueList';

export function ExportPanel() {
  const { decks } = useAppData();
  const [chosen, setChosen] = useState<string[]>([]);
  const [formatId, setFormatId] = useState(EXPORT_OPTIONS[0]?.id ?? '');
  const [saved, setSaved] = useState<string[]>([]);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [notes, setNotes] = useState<Issue[]>([]);
  const [busy, setBusy] = useState(false);
  const option = EXPORT_OPTIONS.find((o) => o.id === formatId);
  // The ticked decks in the list's order, so files come out in the order the decks are listed; a deck
  // removed meanwhile drops out.
  const picked = decks.filter((d) => chosen.includes(d.id));

  function toggle(id: string) {
    setChosen((ids) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]));
  }

  async function run() {
    if (!option || picked.length === 0) return;
    setBusy(true);
    setSaved([]);
    setIssues([]);
    setNotes([]);
    try {
      const files = await option.build(picked);
      for (const file of files) downloadBlob(file.name, file.blob);
      setSaved(files.map((f) => f.name));
      setNotes(files.flatMap((f) => (f.warnings ?? []).map((w) => ({ line: 0, message: `${f.name}: ${w.message}` }))));
    } catch (error) {
      setIssues(issuesOf(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="panel">
      <fieldset>
        <legend>Decks</legend>
        {decks.length === 0 && <p className="note">No decks on this device yet.</p>}
        {decks.map((d) => (
          <label className="opt" key={d.id}>
            <input type="checkbox" checked={chosen.includes(d.id)} onChange={() => toggle(d.id)} />
            <span>
              {d.deck.settings.deck} <small>({d.repo ? repoName(d.repo) : 'this device'})</small>
            </span>
          </label>
        ))}
      </fieldset>
      <label>
        Format
        <select value={formatId} onChange={(e) => setFormatId(e.target.value)} aria-describedby="export-hint">
          {EXPORT_OPTIONS.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      <p className="note" id="export-hint">
        {option?.hint ?? ''}
      </p>
      <div>
        <button type="button" className="btn primary" onClick={() => void run()} disabled={busy || picked.length === 0}>
          Export
        </button>
      </div>
      {/* Mounted empty and filled, so a screen reader announces what it comes to say. */}
      <p className="note" role="status">
        {busy && 'Working…'}
        {!busy && saved.length > 0 && `Downloaded ${saved.join(', ')}.`}
      </p>
      {issues.length > 0 && <p className="note error" role="alert">Nothing was exported:</p>}
      <IssueList issues={issues} label="Export errors" error />
      <IssueList issues={notes} label="Export notes" />
    </div>
  );
}
```

`src/ui/import-export/ImportExportPanels.tsx`, now with both sections, each an `<h3>` under the page's `<h2>` (Task 7b's fix round):

```tsx
import { ExportPanel } from './ExportPanel';
import { ImportPanel } from './ImportPanel';

/** The page's body, loaded lazily by ImportExportPage. */
export default function ImportExportPanels() {
  return (
    <>
      <section aria-labelledby="import-heading">
        <h3 id="import-heading">Import</h3>
        <ImportPanel />
      </section>
      <section aria-labelledby="export-heading">
        <h3 id="export-heading">Export</h3>
        <ExportPanel />
      </section>
    </>
  );
}
```

In `src/ui/import-export/ImportPanel.test.tsx`, Export's status region makes a second `status` on the page, so the test of Import's finds it inside the Import region. The first import line becomes `import { render, screen, waitFor, within } from '@testing-library/react';`, and this goes after `picker`:

```tsx
/** The Import section: the page also has Export's, with its own status region. */
const importing = () => within(screen.getByRole('region', { name: 'Import' }));
```

and the test "ties its hint to the input, and mounts the status empty …" becomes:

```tsx
  it('ties its hint to the input, and mounts the status empty so a screen reader announces what fills it', async () => {
    const input = await picker();
    const hint = document.getElementById(input.getAttribute('aria-describedby') ?? '');
    expect(hint?.textContent).toMatch(/\.txt, \.md, \.csv/);
    expect(importing().getByRole('status').textContent).toBe('');
    await userEvent.upload(input, new File([CSV], 'tiny.csv', { type: 'text/csv' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Study on this device' }));
    await waitFor(() => expect(importing().getByRole('status').textContent).toContain('On this device now: Tiny.'));
    expect(importing().getAllByRole('status')).toHaveLength(1);
  });
```

- [x] **Step 4: Update the docs.** In `docs/architecture.md`, each line within 160 characters:

  Under `src/ui`, after the `downloadBlob` line:

  ```ts
  export function textBlob(text: string, type: string): Blob;     // download.ts: a text file as a Blob, for downloadBlob
  ```

  Under `src/progress`, after the `eventLine` line:

  ```ts
  export const FORMULA_START: RegExp;                            // a value a spreadsheet would read as a formula: writeLog escapes it, exports warn
  ```

  And under `src/ui`, after the `ImportExportPage` line (Task 7b's fix round put the page there, in place of a
  `src/ui/import-export` paragraph):

  ```ts
  // import-export/exportFormats.ts: EXPORT_OPTIONS lists the export formats, which Phase 4 extends
  ```

  And in `docs/deck-format.md`'s CSV paragraph, the sentence ending "…as a formula, a deck name, side name or tag included." gains back the clause Task 3's fix round took out until this task builds the warning: it ends "…a deck name, side name or tag included, and the app warns when an export has one." (Forward, Task 3's close.)

- [x] **Step 5: Run the checks; they pass.** `make check`.

- [x] **Step 6: Commit.** Write the message to `$(git rev-parse --git-dir)/COMMIT_MSG`:

```text
feat(ui): 🤖 Export decks as table, blocks, CSV, TSV, .xlsx or Anki text

The export section ticks any decks on the device, picks a format from
EXPORT_OPTIONS and downloads one file per deck with Phase 2's downloadBlob
(S29, S30, S31). Each file keeps its deck's own name, so a repo deck sent
out and back keeps its progress (the Phase 3 start council's goal fit 6),
and a plain spreadsheet's deck keeps its name (reliability 8). CSV and TSV
start with the UTF-8 mark and warn about every cell a spreadsheet would read
as a formula, header lines and tags included (council S14; security F2); the
.xlsx and Anki-text writers' read-back notes are the file's notes. The four
recipe decks go through every format and back (goal fit 10). textBlob joins
downloadBlob in src/ui/download.ts, and the progress downloads use it. The
section is laid out as Import is, with a status region of its own, so
Import's status test now looks inside the Import region.

Failing first: Error: Cannot find module './exportFormats' imported from src/ui/import-export/exportFormats.test.ts.

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 8
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/ui/import-export/exportFormats.ts src/ui/import-export/exportFormats.test.ts src/ui/import-export/ExportPanel.tsx \
  src/ui/import-export/ImportExportPanels.tsx src/ui/import-export/ImportPanel.test.tsx e2e/export.spec.ts src/ui/download.ts src/ui/download.test.ts \
  src/ui/progress/DeckProgress.tsx src/ui/progress/OrphanedProgress.tsx src/ui/settings/SettingsPage.tsx \
  src/progress/log.ts src/progress/index.ts docs/architecture.md docs/deck-format.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [x] **Step 7: Review, look forward, close** (*Closing a task*). Tier 2; scenario rows S29, S30, S31; the start council's goal fit 6 and 10, reliability 8, security F2, simplicity 4, 7, 8 and 10. Forward: Task 8a (`EXPORT_OPTIONS`, `issuesOf`), Task 9 (its e2e test uses the export section), and Phase 4's plan (it appends to `EXPORT_OPTIONS`; its Task 9 adds `Settings` back, with the code its Forward note gives, and relies on `hint`, `warnings` and `ExportError`). Spec: S29, S30 and S31's proofs gain `e2e/export.spec.ts` and `src/ui/import-export/exportFormats.test.ts`, and their "Phase and task" cells name Task 8. **Now:** `Task 8a: From the laptop to the phone, open.`

***
### Task 8a: From the laptop to the phone

**Tier:** 2 · **Scenarios:** S32 (the deck file for a repo), S70 (a repo's .xlsx), S11 (a repo's non-deck files listed as skipped)

> **Built differently** (commit 61f4bea; fix round 1, 83c91f6 and 0676a49; the listings below stay as
> planned):
> - **The download keeps the repo file's own name and format:** `Chapter 3.txt` and `ch3.csv`, the
>   select defaulting to that format, so committed in its place it is the same deck, its progress
>   attached. Another format says it won't replace the repo's file.
> - **The status** names the exact file to commit, and the repo and branch. It also warns that a
>   browser may add " (1)" to a second download.
> - **A refused name** is checked before the build, with Study's sentence naming the deck. The
>   listing's `RangeError` catch isn't there.
> - **The CSV advice** keeps S70's words and adds that Excel saves only the cards sheet, so the
>   settings are lost, and the deck file from Import keeps them.
> - **Other workbooks:** `.xls`, `.xlsm`, `.ods` and `.numbers` in a repo are listed as skipped with a
>   reason. Workbooks are listed even when a large repo stops at its 10 MB prompt.
> - **The `.xlsx` sentence** in `docs/deck-format.md` closes *Excel workbooks* rather than sitting under
>   `# Decks`, a heading inside a tested example.

> **Forward (Task 7b's close):** Step 3's `ImportPanel.tsx` is rebuilt from the file Task 7b's fix round left (a `panel`,
> `note` and `btn` classes, `<h4>` previews, the input cleared after each pick, `short()` by code point, Replace's button
> outside the alert, keys with their index), adding only the download. Its news joins Import's one status region as a
> line of its own, since `ImportPanel.test.tsx` holds the panel to one, and "Download errors" gets the alert "Nothing was
> downloaded:" as Import's other error lists do; Step 4's line goes under `src/ui`, as the fix round removed the paragraph.

> **Forward (Task 7a's close):** this task's `ImportPanel.tsx` listing follows 7b's as rewritten: `study(replace?:
> readonly Replacing[])` sends `studied.replacing` on Replace. And `localDeck` throws a `RangeError` for a name
> `isLocalName` refuses, so "Download for your repo" catches it and tells the learner in a sentence ("This deck's
> name can't be kept on this device: …"), never in the code's words `localDeckId` or `isLocalName` (the re-review's M-B).

> **Forward (Phase 3, Task 0c):** Step 4's page lines are now given in full, each within the 160 characters `src/architecture.test.ts` allows; the `src/ui/import-export` clause is a new line of Task 7b's wrapped paragraph, not a longer line.

> **Forward (Phase 3 start):** new, from the start council's goal fit 2, 3 and 9 and Dan's answer to
> phase 3 Q&A item 2. Without "Save to a repo", a deck studied on the laptop stayed there; a repo is the
> way to every device, and until Phase 7 the learner commits by hand. So:
> - **Import gains "Download for your repo"** beside "Study on this device": a select of the deck files
>   the Library reads (Table, Blocks, CSV, TSV; Table first) and Export's builders, named as the import
>   would be kept (`ch3.xlsx` downloads as `ch3.txt`), through `src/ui/download.ts`.
> - **A repo's `.xlsx` is listed as skipped**, unread, with what to do: save it as CSV UTF-8, or open it
>   on the Import page and download its deck file to commit (Dan's item 2: decks in repos stay plain
>   text, and a refresh never parses a spreadsheet).
> - **The Guide gains "Make a deck in a spreadsheet"**: the layout (cards on the first sheet, settings on
>   a `settings` sheet, a two-side key), `.xlsx` or CSV UTF-8, and the way to every device.

Listing run: at Phase 3's start, after Task 8: `refresh.test.ts`'s new test failed first with `AssertionError: expected [] to deeply equal [ { path: 'hsk1/ch3.xlsx', …(1) } ]`; the Guide's with `TestingLibraryElementError: Unable to find an accessible element with the role "heading" and name "Make a deck in a spreadsheet"`; then `refresh.test.ts` 44, `GuidePage.test.tsx` 8 and `e2e/repo-download.spec.ts` 1 passed. The e2e test's failure before the button is by reading: it waits on `getByLabel('Deck file')`.

**Files:**
- Modify: `src/ui/import-export/ImportPanel.tsx` ("Download for your repo"), `src/ui/library/refresh.ts` and `src/ui/library/refresh.test.ts` (a workbook listed as skipped), `src/ui/guide/GuidePage.tsx` and `src/ui/guide/GuidePage.test.tsx` (the recipe)
- Create: `e2e/repo-download.spec.ts`
- Modify: the spec (*Deck repos, tokens and security (D3)*, the Library bullet), `docs/deck-format.md` (*Decks*), `docs/architecture.md`

**Interfaces:**
- Consumes: Task 8's `EXPORT_OPTIONS` and `issuesOf`; Task 7a's `localDeck`; Phase 2's `downloadBlob`; the Library's `refreshRepo` (`report.skipped`, each `{ path, reason }`), `inFolder(ref, path)`.
- Produces: the import panel's "Deck file" select and "Download for your repo" button, the line `Downloaded <names>. Commit it to your deck repo, …` in Import's one status region (a `div`, a `p.note` per piece of news), the alert "Nothing was downloaded:", and the lists "Download notes" and "Download errors"; `WORKBOOK_SKIPPED` (`src/ui/library/refresh.ts`), a refresh's reason for a repo's `.xlsx`; the Guide's heading "Make a deck in a spreadsheet".

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [x] **Step 1: Write the failing tests.** `e2e/repo-download.spec.ts`:

```ts
// From the laptop to every device (the Phase 3 start council's goal fit 2): a workbook edited in a
// spreadsheet goes in through Import, and out as the deck file to commit to a deck repo.
import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import writeXlsxFile from 'write-excel-file/universal';
import { parseDeck } from '../src/format';

test.use({ serviceWorkers: 'block' });

test('an .xlsx in, a table .txt out for the repo, reading as the same deck', async ({ page }) => {
  const blob = await writeXlsxFile([
    { sheet: 'cards', data: [['English', 'Hanzi', 'Pinyin'], ['hello', '你好', 'nǐ hǎo'], ['tea', '茶', 'chá']] },
    { sheet: 'settings', data: [['setting', 'value'], ['deck', 'HSK sample'], ['key', 'Hanzi']] },
  ]).toBlob();
  await page.goto('#/import-export');
  await page.getByLabel('Choose a file').setInputFiles({
    name: 'hsk-sample.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: Buffer.from(await blob.arrayBuffer()),
  });
  await expect(page.getByRole('article', { name: 'Preview of HSK sample' })).toContainText('2 cards');
  await page.getByLabel('Deck file').selectOption('table');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download for your repo' }).click()]);
  expect(download.suggestedFilename()).toBe('hsk-sample.txt');
  const read = parseDeck(await readFile(await download.path(), 'utf8'), 'hsk-sample.txt');
  expect(read.ok && [read.deck.settings.deck, read.deck.settings.key, read.deck.cards.map((c) => c.values.Hanzi)]).toEqual(['HSK sample', ['Hanzi'], ['你好', '茶']]);
  await expect(page.getByRole('status').filter({ hasText: 'Downloaded hsk-sample.txt.' })).toContainText('Commit it to your deck repo');
});
```

In `src/ui/library/refresh.test.ts`, the import from `'./refresh'` gains `WORKBOOK_SKIPPED`, and this goes in `describe('refreshRepo', …)`, after the "S11, G8" test:

```ts
  it("lists a repo's Excel workbook as skipped, saying what to do, and never reads it (Dan, phase 3 Q&A item 2)", async () => {
    const fake = github('sheets', [
      { path: 'hsk1/ch3.xlsx', bytes: Buffer.from('PK') },
      { path: 'hsk1/ch2.txt', text: '#columns:English|Hanzi\ntea|茶\n' },
      { path: 'other/ch9.xlsx', bytes: Buffer.from('PK') },
    ]);
    const report = await refreshRepo({ owner: 'learner', repo: 'sheets', folder: 'hsk1' });
    expect(report.skipped).toEqual([{ path: 'hsk1/ch3.xlsx', reason: WORKBOOK_SKIPPED }]);
    expect(WORKBOOK_SKIPPED).toMatch(/CSV UTF-8.*Import \/ Export page, download its deck file/);
    expect(fake.requests.filter((request) => request.includes('.xlsx'))).toEqual([]);
    expect((await listDecks()).map((loaded) => loaded.path)).toEqual(['hsk1/ch2.txt']);
  });
```

At the end of `src/ui/guide/GuidePage.test.tsx`:

```tsx
describe("the Guide's spreadsheet recipe (the Phase 3 start council's goal fit 9)", () => {
  it('says how to lay out a deck in a spreadsheet, and how it reaches every device until the app writes to GitHub', () => {
    render(<GuidePage />);
    const heading = screen.getByRole('heading', { level: 3, name: 'Make a deck in a spreadsheet' });
    const recipe = [heading.nextElementSibling, heading.nextElementSibling?.nextElementSibling].map((p) => p?.textContent ?? '').join(' ');
    expect(recipe).toMatch(/the cards on the first sheet, under a first row naming the sides, and the settings on a sheet named settings/);
    expect(recipe).toMatch(/Hanzi,Pinyin/);
    expect(recipe).toMatch(/CSV UTF-8/);
    expect(recipe).toMatch(/press "Download for your repo", commit that deck file to your deck repo/);
    expect(recipe).toMatch(/a workbook committed as it is shows there as skipped/);
  });
});
```

- [x] **Step 2: Run them; watch them fail.** `make test ARGS=src/ui/library/refresh.test.ts`: the new test FAILs with `AssertionError: expected [] to deeply equal [ { path: 'hsk1/ch3.xlsx', …(1) } ]`. `make test ARGS=src/ui/guide/GuidePage.test.tsx`: FAIL with `TestingLibraryElementError: Unable to find an accessible element with the role "heading" and name "Make a deck in a spreadsheet"`. `make e2e ARGS=e2e/repo-download.spec.ts`: FAIL, timing out on `getByLabel('Deck file')`.

- [x] **Step 3: Write the code.** `src/ui/import-export/ImportPanel.tsx`, now with the download:

```tsx
// Import (S32): choose a file, see what it holds, then study it on this device, or download it as a
// deck file to commit to a deck repo, the way to every device until Phase 7 commits for you (the Phase
// 3 start council's goal fit 2). Values are shown as plain text here; the study screen renders them.
import { useState, type ChangeEvent } from 'react';
import { IMPORT_EXTENSIONS, readImport, type ImportResult } from '../../convert';
import { count, type Issue } from '../../format';
import { useAppData } from '../AppData';
import { downloadBlob } from '../download';
import { href } from '../router';
import { EXPORT_OPTIONS, issuesOf } from './exportFormats';
import { localDeck, studyHere, type Replacing, type StudyOutcome } from './importActions';
import { IssueList } from './IssueList';

const PREVIEW_CARDS = 5;
// Cut on characters (code points), so an emoji or a rare character is never split in half.
const short = (text: string) => {
  const chars = [...text];
  return chars.length > 80 ? `${chars.slice(0, 79).join('')}…` : text;
};
/** What "Download for your repo" offers: Export's builders for the deck files the Library reads. */
const REPO_FORMATS = EXPORT_OPTIONS.filter((o) => ['table', 'blocks', 'csv', 'tsv'].includes(o.id));

export function ImportPanel() {
  const { reloadDecks } = useAppData();
  const [fileName, setFileName] = useState('');
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [studied, setStudied] = useState<StudyOutcome | null>(null);
  const [repoFormat, setRepoFormat] = useState(REPO_FORMATS[0]?.id ?? 'table');
  const [downloaded, setDownloaded] = useState<{ names: string[]; notes: Issue[] } | { errors: Issue[] } | null>(null);

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    // Cleared, so choosing the same name again (an edited file) fires `change` again.
    input.value = '';
    if (!file) return;
    setBusy(true);
    setFileName(file.name);
    setResult(null);
    setStudied(null);
    setDownloaded(null);
    setResult(await readImport(file));
    setBusy(false);
  }

  async function download() {
    const option = REPO_FORMATS.find((o) => o.id === repoFormat);
    if (!result?.ok || !option) return;
    setBusy(true);
    try {
      // Named as the import would be kept: "ch3.xlsx" downloads as "ch3.txt".
      const files = await option.build(result.decks.map((d) => localDeck(d, new Date())));
      for (const file of files) downloadBlob(file.name, file.blob);
      setDownloaded({ names: files.map((f) => f.name), notes: files.flatMap((f) => (f.warnings ?? []).map((w) => ({ line: 0, message: `${f.name}: ${w.message}` }))) });
    } catch (error) {
      // localDeck throws a RangeError for a name the device's rule refuses (Task 7a's fix round): say it as
      // a sentence, never in the code's words.
      setDownloaded({
        errors:
          error instanceof RangeError
            ? [{ line: 0, message: "This deck's name can't be kept on this device: its file name, made from its name, is too long or has a character the rule for a deck kept here refuses. Shorten its name in the file, then import it again." }]
            : issuesOf(error),
      });
    } finally {
      setBusy(false);
    }
  }

  // Replace passes back the `replacing` list the question gave (`studied.replacing`), so studyHere writes over
  // only the decks the learner was shown, as shown; a plain study passes nothing.
  async function study(replace?: readonly Replacing[]) {
    if (!result?.ok) return;
    setBusy(true);
    try {
      setStudied(await studyHere(result.decks, new Date(), replace));
    } finally {
      // The Library and Study show what the device holds now, whatever happened.
      await reloadDecks();
      setBusy(false);
    }
  }

  return (
    <div className="panel">
      <label>
        Choose a file
        <input type="file" accept={IMPORT_EXTENSIONS.join(',')} aria-describedby="import-hint" onChange={(e) => void choose(e)} disabled={busy} />
      </label>
      <p className="note" id="import-hint">{IMPORT_EXTENSIONS.join(', ')}: a deck file, a spreadsheet, or Anki's plain-text export.</p>
      {/* One region, mounted empty and filled, so a screen reader announces what it comes to say; a line per piece of news. */}
      <div role="status">
        {busy && <p className="note">Working…</p>}
        {!busy && studied?.kind === 'studied' && (
          <p className="note">
            On this device now: {studied.decks.map((d) => d.deck.settings.deck).join(', ')}.{' '}
            <a href={href(`/study?deck=${encodeURIComponent(studied.decks[0]?.id ?? '')}`)}>Study it</a>
          </p>
        )}
        {!busy && downloaded && 'names' in downloaded && (
          <p className="note">
            Downloaded {downloaded.names.join(', ')}. Commit it to your deck repo, in place of the file it came from if it came
            from one, then refresh the repo in the <a href={href('/library')}>Library</a>: every device that has the repo studies it.
          </p>
        )}
      </div>
      {result && !result.ok && (
        <>
          <p className="note error" role="alert">{fileName} can't be imported:</p>
          <IssueList issues={result.errors} label="Import errors" error />
        </>
      )}
      {result?.ok && (
        <>
          {result.decks.map(({ deck, warnings }, index) => (
            <article key={index} className="panel" aria-label={`Preview of ${deck.settings.deck}`}>
              <h4>{deck.settings.deck}</h4>
              <p>
                {count(deck.cards.length, 'card')} · sides: {deck.settings.sides.join(', ')} · key: {deck.settings.key.join(', ')}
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
          <div className="row">
            <button type="button" className="btn primary" onClick={() => void study()} disabled={busy}>
              Study on this device
            </button>
            <label>
              Deck file
              <select value={repoFormat} onChange={(e) => setRepoFormat(e.target.value)}>
                {REPO_FORMATS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className="btn" onClick={() => void download()} disabled={busy}>
              Download for your repo
            </button>
          </div>
          {downloaded && 'names' in downloaded && <IssueList issues={downloaded.notes} label="Download notes" />}
          {downloaded && 'errors' in downloaded && (
            <>
              <p className="note error" role="alert">Nothing was downloaded:</p>
              <IssueList issues={downloaded.errors} label="Download errors" error />
            </>
          )}
          {studied?.kind === 'exists' && (
            <>
              <p className="note error" role="alert">Already on this device, and replaced only if you say so; each card keeps its progress by its key:</p>
              <ul className="note" aria-label="Replacing">
                {studied.replacing.map((r, i) => (
                  <li key={`${i}:${r.from}:${r.name}`}>
                    {r.name} ({r.from}){r.notes.length > 0 ? `: ${r.notes.join('; ')}.` : '.'}
                    {r.from !== 'this device' && ' The Library reads it from its repo again at its next refresh: commit the edited file there first.'}
                  </li>
                ))}
              </ul>
              <button type="button" className="btn" onClick={() => void study(studied.replacing)} disabled={busy}>
                Replace on this device
              </button>
            </>
          )}
          {studied?.kind === 'refused' && (
            <>
              <p className="note error" role="alert">Nothing was kept on this device:</p>
              <IssueList issues={studied.errors} label="Study errors" error />
            </>
          )}
          {studied?.kind === 'failed' && <p className="note error" role="alert">{studied.message}</p>}
          {studied?.kind === 'studied' && <IssueList issues={studied.warnings} label="Study warnings" />}
        </>
      )}
    </div>
  );
}
```

In `src/ui/library/refresh.ts`, after `isDeckCandidate`:

```ts
/**
 * Why a refresh lists a repo's Excel workbook as skipped, unread: decks in repos stay plain text, and a
 * refresh never parses a spreadsheet (Dan, phase 3 Q&A item 2). It says the two ways to a deck file.
 */
export const WORKBOOK_SKIPPED =
  "An Excel workbook isn't read from a repo. Save it as CSV UTF-8 (Excel and Numbers both can) and commit that, or open it on the Import / Export page, download its deck file for your repo, and commit that.";
```

and in `refreshRepo`, after the large-repo check's `return` and before `// Whether this refresh wrote or deleted a deck`:

```ts
  // A workbook is listed, never read, so a learner sees why it isn't a deck here (Dan, phase 3 Q&A item 2).
  for (const file of files) if (/\.xlsx$/i.test(file.path) && inFolder(ref, file.path)) report.skipped.push({ path: file.path, reason: WORKBOOK_SKIPPED });
```

In `src/ui/guide/GuidePage.tsx`, just before `<h3>From a photo to a deck</h3>`:

```tsx
      <h3>Make a deck in a spreadsheet</h3>
      <p>
        A deck can start in Excel or Numbers. On <a href={href('/import-export')}>Import / Export</a>, export a recipe deck as an
        Excel workbook (.xlsx) and use it as a template: the cards on the first sheet, under a first row naming the sides, and the
        settings on a sheet named <code>settings</code>, one a row, its name then its value. A key of two sides, such as{' '}
        <code>Hanzi,Pinyin</code>, keeps 行 xíng and 行 háng two cards. Keep it as .xlsx, or save it as CSV UTF-8, which keeps
        Hanzi; a plain CSV may not.
      </p>
      <p>
        Open the file on Import / Export, on the laptop, or on a phone from Files or Drive. "Study on this device" keeps it on that
        device only. For every device, press "Download for your repo", commit that deck file to your deck repo, and refresh the
        repo in the Library: a workbook committed as it is shows there as skipped, since decks in repos are text. A deck from a
        repo comes back the same way: export it, edit it, import it, and Replace keeps its progress, card by card.
      </p>
```

- [x] **Step 4: Update the docs.**
  1. The spec's *Deck repos, tokens and security (D3)* has said, since the phase start, that the Library lists a repo's `.xlsx` as skipped with what to do (S70), and that Import's file can be downloaded as a deck file to commit by hand: make sure both say what was built.
  2. `README.md`, if its feature list names Import: it gains "Download for your repo".
  3. `docs/deck-format.md`, under `# Decks`, after its first paragraph: "An Excel workbook (`.xlsx`) in a repo isn't read as a deck: the app lists it as skipped and says what to do. Save it as CSV UTF-8, or open it on the Import / Export page and download its deck file to commit."
  4. `docs/architecture.md`, each line within 160 characters: under `src/ui/library`, after the `refresh.ts` lines:

     ```ts
     export const WORKBOOK_SKIPPED: string;   // refresh.ts: a repo's .xlsx is listed as skipped, unread, with what to do instead
     ```

     and under `src/ui`, after Task 8's `import-export/exportFormats.ts` line (Task 7b's fix round left no
     `src/ui/import-export` paragraph):

     ```ts
     // import-export/ImportPanel.tsx: Import's "Download for your repo" saves a deck file through Export's builders
     ```

- [x] **Step 5: Run the checks; they pass.** `make check`.

- [x] **Step 6: Commit.** Write the message to `$(git rev-parse --git-dir)/COMMIT_MSG`:

```text
feat(ui): 🤖 a file in Import goes to the repo; a repo's .xlsx says what to do

Until Phase 7 commits for you, a repo is the way from the laptop to the
phone (the Phase 3 start council's goal fit 2). Import gains "Download for
your repo" beside "Study on this device": the deck file, as Table, Blocks,
CSV or TSV, through Export's builders, named as the import would be kept. A
repo's .xlsx is listed as skipped, unread, saying to save it as CSV UTF-8 or
to download its deck file here and commit that (Dan, phase 3 Q&A item 2).
The Guide gains "Make a deck in a spreadsheet" (goal fit 9).

Failing first: AssertionError: expected [] to deeply equal [ { path: 'hsk1/ch3.xlsx', …(1) } ].

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 8a
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/ui/import-export/ImportPanel.tsx src/ui/library/refresh.ts src/ui/library/refresh.test.ts src/ui/guide/GuidePage.tsx \
  src/ui/guide/GuidePage.test.tsx e2e/repo-download.spec.ts docs/deck-format.md docs/architecture.md \
  docs/superpowers/specs/2026-11-30-flashcards-design.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [x] **Step 7: Review, look forward, close** (*Closing a task*). Tier 2: no learner data is stored (a download, a skipped-file entry, a page of text); scenario rows S32, S11; Dan's phase 3 Q&A item 2; the start council's goal fit 2, 3 and 9. Forward: Task 9 (nothing it uses changed), Phase 4's plan (its `.apkg` imports can be downloaded as deck files too, without their media: its Task 8 says so), and Phase 7's Task 11 (its save sits beside "Download for your repo"). Spec: set S70 `built`; S32's proof gains `e2e/repo-download.spec.ts`; S11's gains `src/ui/library/refresh.test.ts` ("lists a repo's Excel workbook as skipped …"). Add Dan's phone and laptop checks to the phase's Q&A page, *Waiting on Dan*: export a deck as `.xlsx`, edit and save it in Excel and in Numbers, import it, and Download for your repo; on the phone, import an `.xlsx` from Files or Drive, and export two decks at once (the phase-end list's download row waits on it). **Now:** `Task 9: Large spreadsheets under the Content Security Policy, open.`

***
### Task 9: Large spreadsheets under the Content Security Policy

**Tier:** 1 · **Scenarios:** S28, S29 (Review Focus 1)

> **Built differently** (commit 2c0d173; fix round 1, 2255d03, cb212d2 and b10dbb7; the listings below
> stay as planned):
> - **`src/csp.test.ts`** pins more than the listing: `worker-src` exactly (`[SITE, 'blob:']`),
>   `manifest-src` exactly, and the policy's 14 directive names in order. Widening any directive now
>   fails a test; three such widenings were tried in a scratch copy.
> - **`e2e/large-spreadsheet.spec.ts`** expects at least one worker to start, and races the download
>   against the first policy violation. A build without `blob:` fails in about 2 s, not at the 120 s
>   timeout.
> - **`src/csp.ts`'s comments** say only Export starts workers: Import re-zips at level 0 and starts
>   none. They also say safety rests on `script-src`.

> **Forward (Phase 3 start):** Task 1's `readXlsx` now unzips a workbook's XML itself and hands
> read-excel-file the parts uncompressed, so Import starts no worker; Export's zip still does, and that
> is what the policy change lets finish. The test's comment says so, and its Expected lines take the
> listing run's wording.

Listing run: at Phase 3's start, after Task 8a: the new `csp.test.ts` test failed first with `AssertionError: expected [ Array(1) ] to include 'blob:'`, and `e2e/large-spreadsheet.spec.ts` with `page.waitForEvent: Test timeout of 120000ms exceeded.` … `waiting for event "download"` (2.0 m); then `csp.test.ts` 9 passed, the large-spreadsheet test in 1.6 s with no violation, and `e2e/csp.spec.ts` still 3.

The thresholds were checked on 2026-11-30 in fflate's `esm/browser.js`, version 0.8.2 and again in 0.8.3, the one copy both libraries resolve (council R20):
- `unzip` inflates an entry in a Worker when it is 512 KB or more uncompressed and shrank by more than 20% (a part stored uncompressed, as `readXlsx` hands them over, never does);
- `zip` deflates a file in a Worker when it is 160 KB or more;
- each Worker starts from `new Worker(URL.createObjectURL(new Blob([…])))`.

write-excel-file zips this way (`zipToArrayBuffer.js`), with no synchronous option. A 6,000-card deck writes a 735 KB `sheet1.xml`.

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

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [x] **Step 1: Write the failing tests.** Inside `src/csp.test.ts`'s `describe('the Content Security Policy', …)`, add the test below (council Y12: no second test file). If Phase 1's test pins `worker-src` exactly, change that expectation to include `blob:`.

```ts
  it("lets workers start from the site's own blob: URLs, as the spreadsheet libraries' zip code does (Phase 3)", () => {
    expect(csp.get('worker-src')).toContain('blob:');
    expect(csp.get('script-src')).not.toContain('blob:');
  });
```

`e2e/large-spreadsheet.spec.ts`:

```ts
// A deck large enough that write-excel-file hands its zip work to fflate's Web Workers, which start
// from blob: URLs: 6,000 cards make a 735 KB sheet, over fflate's 160 KB threshold. Run against the
// built site, so the real Content Security Policy applies. Import reads the file back with no worker.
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

- [x] **Step 2: Run them; watch them fail.** `make test ARGS=src/csp.test.ts`. Expected: the new test FAILs with `AssertionError: expected [ Array(1) ] to include 'blob:'`. Then `make e2e ARGS=e2e/large-spreadsheet.spec.ts`. Expected: FAIL with `page.waitForEvent: Test timeout of 120000ms exceeded … waiting for event "download"`. The Export button stays disabled, because fflate waits on a worker the policy blocked.

- [x] **Step 3: Write the code.** In `src/csp.ts`, `contentSecurityPolicy`'s `worker-src` entry, `` `worker-src ${site}` ``, becomes `` `worker-src ${site} blob:` ``, keeping the site. Add these lines to the comment at the top of the file, above `PAGES_SITE`:

```ts
// worker-src also allows blob:, because read-excel-file and write-excel-file zip through fflate, which
// runs work on parts over 160 KB (zip) or 512 KB (unzip) in Workers started from blob: URLs the
// site's own bundle makes. Such a worker inherits this policy: scripts and requests stay as limited.
```

- [x] **Step 4: Run the checks; they pass.** `make check`.

- [x] **Step 5: Commit.** Write the message to `$(git rev-parse --git-dir)/COMMIT_MSG`:

```text
fix(csp): 🤖 let the spreadsheet export's zip workers start

A 6,000-card deck failed to export to .xlsx: write-excel-file hands fflate's
zip work for parts over 160 KB to Workers started from blob: URLs, which
worker-src didn't allow (S28, S29). worker-src now allows blob:; script-src
and connect-src are unchanged, and such a worker inherits the page's policy.
The spec's Constraints already record this planning call.

Failing first: AssertionError: expected [ Array(1) ] to include 'blob:'.

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Task 9
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/csp.ts src/csp.test.ts e2e/large-spreadsheet.spec.ts
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [x] **Step 6: Review, look forward, close** (*Closing a task*). Tier 1; scenario rows S28, S29. The security checklist:
  - **secrets:** no token, key or private address in the policy, the tests or the messages;
  - **permissions:** workers get only the site's path and `blob:`, and `script-src` is unchanged;
  - **network exposure:** `connect-src` is unchanged, and a `blob:` worker inherits it;
  - **failing closed:** a blocked worker fails the e2e test, never passes silently;
  - **injection:** `blob:` URLs come only from the site's own bundle, and deck text never becomes script;
  - **logging:** violations reach the console only.

  Forward: Phase 4's plan (it adds `'wasm-unsafe-eval'` to `script-src` in its own Tier 1 task; its test must keep `worker-src`'s `blob:`), Phase 6's plan (the Android build serves the same policy). Docs: none beyond the policy's comment; the spec: none (S28 and S29 stay `built`). **Now:** `Phase end, step 1: The final whole-branch review.`

***

### Task 10: moved to Phase 4's end

> **Forward (Phase 3 start):** the by-eye check of the Anki-text export in Anki desktop moves to Phase
> 4's end, as the kickoff council's Y6 decided (the start council's simplicity 12): `make anki-check`
> imports the export with Anki's own code at every run, and Phase 4's after-merge offer to Dan now
> names the Anki-text file too. The heading stays so the number still points somewhere; there is no
> step to run, and S31 goes to `verified` at Task 5b's close, on `make anki-check`.

***
> **Run notes** (from the ledger, phase end step 2): the run was subagent per task, fully vibed, on
> the standing push OK for `phase-3`. Each task had a fresh implementer that stopped before the close,
> two reviewers (one per axis; Tier 1 with the security checklist), and resumed implementers for fix
> rounds; the controller wrote every close.
> - **Contract rules added** (`.superpowers/sdd/2026-11-30-flashcards-phase-3/implementer-contract.md`):
>   - **after Task 1:** a `\u` escape in a listing is written as six characters, and checked after
>     each write. The file tools turned escapes into the characters themselves in six tasks; each
>     implementer restored them, and every task's files were scanned clean before review;
>   - **after Task 5b:** Python runs only through uv, and scratch files go only in the session's
>     scratchpad. An implementer had run `python3` outside uv twice and written `/tmp/c.out`, which was
>     left in place, since it is outside the repo;
>   - **from Task 8 on:** the ban on heredocs and scripts piped into a program was restated in each
>     dispatch. Implementers had used them in Tasks 5a, 7b and 8a, the last an empty one; each
>     finished and left nothing running.
> - **A refused push** (Task 1): the classifier refused the implementer's `git push`. The controller
>   didn't push on its behalf, and asked Dan, who chose that the controller push it (Q&A item 3).
> - **A restart:** the session resumed on 2026-12-13 to Dan's "try again". The resume checks found
>   `phase-3` clean, in sync and green, with Task 8a's Standards review stopped by a network error,
>   so it was run again.
> - **Fixes made directly under the cap:** in Tasks 0, 1, 4, 5a, 5b and 6. Each is named in its close.
>   Tasks 4 and 6 ran past one line, because the fix round itself had brought in the regression (a
>   fenced block's backslashes; a key detaching progress).
> - **Reviews the automated security review added:** in Tasks 0, 1, 3 and 4. Task 3's, CSV formula
>   signs, was acknowledged under council S14; the others were fixed.

### Task 11: Phase end

**Tier:** by step · **Scenarios:** S28–S32

Each step ends with its own commit, `docs(plan): 🤖 phase end step K: <what it did>`, with the trailer `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-3.md Phase end`. That commit ticks the step's box and sets **Now** to the next step (`references/phase-end.md`). Step 10, Dan's closing commit, belongs to Phase 6 only.

- [x] **1. The final whole-branch review.** Run Matt Pocock's two-axis review (`mattpocock-skills:code-review`) from `git merge-base main HEAD`, then superpowers' one fix dispatch and one scoped re-review, with a ruling on whatever is left. Each fix is its own commit. Five things get a look across tasks:
  - every request is still made in `src/github`, and no Phase 3 file names a token;
  - `make anki-check` still passes, from its lock;
  - every import cap in `limits.ts` is checked before any card is built (the file and line caps before parsing), and every cap's test counts work, not time;
  - the main chunk holds no Phase 3 library (`make build`, then grep `dist/assets/index-*.js` for `turndown` and `invalid zip data`);
  - the real lazy Import / Export chunk passes Task 0b's audit: no `eval`, no `new Function` and no request call from the libraries, and any `innerHTML` only on turndown's inert document. Task 0b audited a scratch bundle of the libraries' entries, since nothing imported them yet; fflate's async API starts a `blob:` worker, which is Task 9's ruling.
- [x] **2. The rest of the ledger copied into the plan:** whatever `.superpowers/sdd/2026-11-30-flashcards-phase-3/progress.md` holds that no closing commit carries, under the task it belongs to.
- [x] **3. The phase-end council:** four read-only reviewers (goal fit and scenarios, reliability, security, simplicity) on the whole branch. Their report goes in `docs/superpowers/plans/2026-11-30-flashcards-phase-3-end-council.md`, committed first. Check each claim, then give each finding a severity and a decision. The security reviewer re-checks Task 9's ruling, the supply job and every task's tier.
- [ ] **4. The phase-end list worked through:** each row is fixed at the tier of what it touches, or moved to the spec's Later with a reason. Write the missing docs:
  - the README's *Planned* list loses CSV, TSV, `.xlsx` and Anki plain text, which are now built;
  - the About page mentions Import / Export, if it lists the pages;
  - in `docs/architecture.md`, the `src/convert` and `src/ui` nodes are drawn solid for what Phase 3 built, and `src/convert`'s label reads "CSV, TSV, xlsx, Anki text (Phase 3); .apkg (Phase 4)".
- [ ] **5. The forward look** over Phases 4–7: rewrite their plans to fit what was built.
  - Phase 4 consumes:
    - from `src/convert`: `ImportedDeck`, `ImportResult`, `readImport` (its caps, and the `.apkg` case its Task 8 adds), `IMPORT_EXTENSIONS`, `htmlToMarkdown`, `markdownToHtml`, `ttsToAnki` (`string | null`), `ttsFromAnki`, `exportTarget`, `chooseAnkiKey`, `fileBase`, `suggestedPath`, `distinctPaths` and the barrel;
    - from the page: `EXPORT_OPTIONS`, `ExportFile`, `ExportOption` (to which its Task 9 adds `Settings`), `ExportError`, `issuesOf`, `studyHere` (with its `refused`, `exists` and `failed` outcomes) and its accessible names;
    - `scripts/anki_check.py` and its lock, `make anki-check`, and `make add`'s supply-chain check (Task 0).
  - Phase 5's editor may reuse `convertDeck`, and keeps a deck on the device by Task 7a's rules.
  - Phase 6's Capacitor packages go in through `make add` and its check.
  - Phase 7's Task 11 holds Import's save, from the rules its Forward note names, not from code.
- [ ] **6. The retro,** `docs/superpowers/plans/2026-11-30-flashcards-phase-3-retro.md`: departures, items carried forward, metrics per tier, and starting over. Then apply the retuning rules to Phase 4's tiers.
- [ ] **7. A dated `CHANGELOG.md` entry** ("Phase 3: spreadsheets and Anki text"), and the spec's status line for Phase 3 set to `PR open (#N)`.
- [ ] **8. The PR,** by `references/phase-end.md` › *The PR*. The title is `chore(repo): 🤖 merge Phase 3: Spreadsheets and Anki text`. The body lists every file the leak check couldn't scan; there should be none, since every listing, the LibreOffice fixture and the Python lock included, is text. Fully vibed: merge once CI is green, the `supply` job included, and steps 1–7 are done.
- [ ] **9. After the merge:** the Pages URL serves the new site, and `#/import-export` opens on it. The status line's `merged` entry comes with Phase 4's start.

***

## Phase-end list

| Source task | Severity | File | Status |
|---|---|---|---|
| Start council goal fit 11 | Minor | `src/ui/import-export/exportFormats.ts` | open: Anki text writes a `smiles:` value as text, which Anki can't draw; the export could say so |
| Start council goal fit 12 | Minor | `src/convert/import.ts` | open: a review log saved under another name (`ch3.reviews (1).tsv`), and Settings' progress file, still read as decks; `refresh.ts`'s `renamedLogReason` and a `#deck`-tab first line could refuse them |
| Start council goal fit 14, reliability 9 | Important | `src/ui/import-export/ExportPanel.tsx` | waits on Dan's phone check: several decks' downloads at once may save only the first on iOS Safari; if so, one `.zip` (`fflate`) |
| Start council goal fit 15 | Minor | `src/convert/import.ts` | open: a spreadsheet or table file naming relative media gets no warning that the files aren't on this device |
| Start council reliability 13 | Minor | `e2e/large-spreadsheet.spec.ts` | fixed in Task 9's fix round (cb212d2): the test counts its workers and races the download against a violation |
| Start council reliability 15 | Minor | `src/convert/import.ts` (`decodeUtf8`) | open: UTF-16 with no byte-order mark decodes as UTF-8 full of U+0000; refuse text holding U+0000 |
| Start council security F1 (maths) | Minor | `src/convert/html.ts` | open, unverified: `$\href{javascript:…}{x}$` reaches Anki's MathJax as written; drop `\href`, `\url` and their kin from exported maths, or say so in the spec |
| Start council security F8 (d, e) | Minor | `build/supply-check.ts` | open: a dev-only package turning runtime passes unlisted; install-script flags aren't printed; a link's line has no name. (c) was taken in Task 0's fix round; worse (end council security 4): a linked folder, even outside the repo, and an entry with only a sha1 hash pass unlisted |
| Task 0 review S-M8 | Minor | `Makefile` (`add`) | open: a Tier 1 guard's control flow is twelve lines of unlinted shell in a make recipe; a `scripts/add.sh` the target calls, added to CI's `shellcheck` job |
| Task 0 re-review N3 | Minor | `Makefile` (`add`, `restore`) | open: when `restore` can't copy back, its message doesn't say the kept copies are still in the temporary folder it names |
| Task 0 re-review O1 | Minor | `build/supply-check.ts`, `ci.yml` (`supply`) | open: `npm ci` prefers a root `npm-shrinkwrap.json` to `package-lock.json`, and neither `make add` nor the `supply` job looks at one; refuse one, or check it |
| Task 0 review (cannot verify) | Minor; Dan's if it arises | `.github/dependabot.yml`, `ci.yml` (`supply`) | open: Dependabot's security updates ignore the cooldown (off on this repo today); if turned on, a fresh security fix would sit red in the `supply` job for up to 14 days, and the guard may not be loosened without Dan |
| Task 1 re-review S-I1 (still open) | Important | `src/convert/xlsx.ts` (the scan) | open: four sheet-XML shapes pass the scan and the library then pads past the caps: `\v` or `\f` after a tag name (saxen's white space, not `isSpace`'s); `<!-->` and `<?>` (where each finds the end); `xmlns:a:r` (read as `r` by the library, dropped by the scan); a quote in an attribute name. Fix by the ruling at Task 1's head: the library reads only XML the app wrote |
| Task 1 re-review A1 (still open) | Important | `src/convert/xlsx.ts` (the relationships) | open: the scan and the library still resolve different parts: `Type` isn't decoded (`…/workshee&#116;`); `decodeReferences` isn't saxen's decoder (`&#X31;`, `&#65585;`); a `Target` with `&#X31;`. Same fix: a `workbook.xml` and relationships the app writes, listing only the two scanned parts |
| Task 1 re-review N1 | Important | `src/convert/xlsx.ts` (`readSheet` by position) | open: a `<sheet xmlns:a:name="Evil" …>` listed first makes the library list a sheet the scan doesn't, so `readSheet(…, 1)` parses a part nobody scanned: "ok, 1 card", no warning. Same fix |
| Task 1 review S-M11, re-review N2 | Minor | `src/convert/xlsx.ts` (the unzip) | open: inflating is bounded in memory, not time: a 391 KB zip honest about its sizes inflated 400 MB in 1.85 s; only the 10 MB file cap bounds it (about 45 s at worst). The comment was corrected in 608c792 |
| Task 1 review S-M3, S-M4, S-M5 | Minor | `src/convert/xlsx.ts` | open: shadowed names; `readXlsx` a long function with two modes; duplicated code. Take with the ruling's rewrite |
| Task 1 review S-M10, P-M4 | Minor | `src/convert/xlsx.ts` (`writeXlsx`), Task 8's export | open: a deck past the caps gets Import's refusal sentence as an Export warning; worse (end council reliability 7): a deck Import accepted, well under the caps (50,000 rows by 16 sides), exports an `.xlsx` that unzips past 50 MB and won't import back, with Import's sentence as the warning; say plainly it won't come back and to export CSV or split it |
| Task 1 review P-M1 | Minor | `src/convert/xlsx.test.ts` | open: the zip-bomb test covers honest declared sizes only, and its name overclaims |
| Task 1 review P-M5 | Minor | `src/convert/xlsx.ts` | open: a hidden first sheet (`state="hidden"` or `veryHidden`) is still taken as the cards, the visible one named as left out; skip hidden sheets when choosing, or name it |
| Task 1 review P-M7 | Minor | `src/convert/xlsx.test.ts` | open: S71's edges are tested on one side only: add BM1 refused beside BL accepted, and row 50,001 refused beside 50,000 read |
| Task 2 review Standards 2 and 3 | Minor | `src/convert/convert.ts` | open: `newTableLayout('deck.txt')` is a magic name, and the layout is built even for blocks; the result aliases the input's settings and cards |
| Task 2 review Spec 1 and 3 | Minor | `src/convert/convert.test.ts` | open: the round trip compares `content()` of shared references (the `reread` check is the real one); no test covers `options.layout` |
| Task 4 review S-M1 | Minor | `src/convert/html.ts`, `src/render/markdown.ts` | open: two grammars for `$` maths; the export can write a formula other than the one the app draws (`$a\$b$`); one DOM-free maths module both import, not through the `src/render` barrel |
| Task 4 review S-M2 (rest), re-review | Minor | `src/convert/html.ts` | open: U+E000 and U+E001 written as entities (`&#xE000;`) still collide with the placeholders; a per-call nonce, as `src/render` uses |
| Task 4 review S-M3 (rest), re-review | Minor | `src/convert/html.ts` | open: a kept `$…$` that isn't read as one formula (TeX holding `$`, a digit after it, a raw newline) carries raw HTML into the Markdown; both renderers still clean it |
| Task 4 review S-M4 | Minor | `src/convert/html.ts` | open: `markdownToHtml` doesn't protect sound tags (`[sound:a*b*c.mp3]` gains `<em>`), and the header comment says it does |
| Task 4 review S-M5 | Minor | `src/convert/html.ts` (`decodeEntities`) | open: `&#0;` and `&#xD800;` give NUL and a lone surrogate; map them, and anything past U+10FFFF, to U+FFFD |
| Task 4 review S-M6 | Minor | `src/convert/html.ts` (`ttsFromAnki`) | open: the read direction doesn't hold its language to `LANGUAGE_TAG`, keeps markup in the spoken text, and reads two tags as one; Task 5a feeds it into deck values |
| Task 4 re-review, new | Minor | `src/convert/html.ts` | open: `\( \)` becomes `$$`, which pairs with the next `$$`; `bareLink` takes an https "address" GFM doesn't autolink (`https://[x](javascript:…)`), no more than an Anki link can do |
| Task 4, the work bound | Minor | `src/convert/html.ts` (`unescape`) | open: each block is bounded (4,096 characters, 16 trials), but a whole hostile 10 MB Anki file still costs time linear in its size times the block cap, about a minute; a per-import budget |
| Task 4 review, Spec | Minor | `src/convert/html.test.ts` | open: no direct bare-link test; no nested-list test |
| Task 5a re-review N2, O2 | Important | `src/convert/anki-text.ts` | open: a long `#deck:` or `#notetype:` value is normalised again for every note (1 MB value: 2.5 s at 4,000 notes; about 2.5 minutes for a 5 MB file inside both caps), and a long `#columns:` label is copied into every deck (about 85 s at the caps); normalise each once, group with a nested Map, and cap a side name's length as the labels are read |
| Task 5a re-review N3 | Minor | `src/convert/anki-text.ts` | open: deck names that differ only in white space now merge into one deck (the cost of S-M2's folding); name the merge in a warning |
| Task 5a review S-M6 | Minor | `src/convert/paths.ts` | open: `suggestedPath` has no length bound; a 300-character deck name passes the common 255-byte file-name limit |
| Task 5a review S-M7, S-M8 | Minor | `src/convert/anki-text.ts` | open: `readAnkiText` is a long function (extract `deckOfGroup`); `rowsOf` gets the line back by parsing an English message; and `xlsx.ts`'s `asRow` renumbers rows by rewriting English messages the same way (final review S-M7) |
| Task 5a review S-M9 | Minor | `src/convert/anki-text.test.ts` | open: the 50,000-line test can't fail on the spread bug it names (that overflowed past about 120,000); the same hazard's other spreads |
| Task 5a review S-M10 | Minor | `src/convert/anki-text.ts` | done: the header's read-back check was built in 8738b5d (final review S-M14) |
| Task 5a review S-M11 | Minor | `src/convert/anki-text.ts` | open: `#html:true` at the caps costs about a minute (Task 4's per-import budget row covers it) |
| Task 5a re-review m1 to m8 | Minor | `src/convert/anki-text.ts` and its test | open: the role-column test can't fail on its bug; a comment row still updates the quote state; `MEDIA_FILE` counts a few odd names differently; refusals at line 0; an exported `/g` regex; a wide row's index array built before the side cap (details in the re-review) |
| Task 5b review S-M2 | Minor; Dan's | `Makefile` (`anki-check`) | open, for Dan: Anki's locked packages run with the user's file access, since `env -i` closes only the environment channel; the hashes and the 14-day age carry the rest. A sandbox would close it; whether it's wanted is Dan's threat model |
| Task 5b review S-M3 | Minor | `scripts/anki_check.py` | open: the check doesn't compare each imported note's fields (NFC) and tags with the file's rows; Anki NFC-normalises text and gives a tag one case across the collection |
| Task 5b review S-M4 | Minor | `src/convert/anki-text.ts` | open: the writer repeats `valueBody`'s prefix knowledge and `writeTable`'s header block, and passes the reader's errors on as its own warnings |
| Task 5b review S-M5 | Minor | `Makefile` (`anki-check`) | open: without `DIR` each run leaves its temporary folder; an exported `DIR` is taken silently (`$(origin DIR)`) |
| Task 5b re-review N4 | Minor | `src/convert/anki-text.ts`, `docs/deck-format.md` | open: a deck name or tag holding a whole entity (`&lt;3`) reads as `<3`; the reading table doesn't mention the decoding |
| Task 5b re-review N5 | Minor | `scripts/anki_check.py` | open: no committed check fails if the note-count or tags-column fix regresses (a regression would only change a printed line); a self-check in the script |
| Task 5b re-review N6, N7 | Minor | `src/convert/anki-text.ts`, `docs/deck-format.md` | open: the first side is converted twice per card; "without a word" may overstate it, since Anki's import log names the skipped note |
| Task 6 re-review N2 | Minor | `src/convert/anki-text.ts` (`isAnkiText`) | open: a lone-`\r` Anki file is refused, since `isAnkiText` splits only on `\r?\n` while the line cap now counts `\r` |
| Task 6 re-review N3 | Minor | `src/format/settings.ts` | open: the repeated-key warning starts in lower case after "Line N: " |
| Task 6 re-review, out of scope | Minor | `src/ui/library/refresh.ts` | open: a repo deck read by the Library meets only the 2 MB file cap, not Import's 50,000-line cap; the side cap now holds in the readers for both |
| Task 6 re-review, out of scope | Minor | `src/format/table.ts` | open: the table reader's "or make the first row name them" advice fails when a file has header lines |
| Task 6 review S-M1, S-M2 | Minor | `docs/deck-format.md` | open: the version promise and the routing rule (lines 5, 134) need one sentence that agrees; *Importing a file* says two things that aren't so (the review lists them) |
| Task 6 review S-M3 to S-M6 | Minor | `src/convert/csv.ts`, `src/convert/import.ts`, `src/convert/import.test.ts`, `src/format/deck.ts` | open: a stale comment in csv.ts; "before" tests that count no work; uneven refusal messages; one list of formats kept in three places; Tasks 8 and 8a added more copies (`REPO_FORMATS`, `FORMAT_OF_EXTENSION`, a local `extensionOf` without the dot, `spreadsheetReason`'s regexes, `readAny`'s `/\.xlsx$/i`), and format ids are untyped strings (final review S-M6); Phase 4's `.apkg` touches them all |
| Phase 1 (seen in Task 6's fix round) | Minor | `src/format/table.test.ts:55` | open: a literal U+FEFF in a test string since Phase 1; write it as the six-character escape; also a literal U+202E (right-to-left override) in `src/ui/library/LibraryPage.test.tsx:477` since Phase 2 (final review S-M15): write both as escapes |
| Task 7a re-review M-A | Minor | `src/ui/import-export/importActions.ts` | open: a review logged in another tab between the question and Replace can detach progress the question never named; nothing is deleted (it stays as orphaned progress) |
| Task 7a re-review, out of scope | Minor | `src/ui/library/LibraryPage.tsx` (about :84 then :464) | open: the Library's paste reads, then writes, with the same gap Replace had: a deck written by another tab between them is overwritten; give the paste `putImport`'s check |
| Task 7a review S-M1, P-M4 | Minor | `src/ui/import-export/importActions.ts` | open: two decks in one import can land on one stored id, the outcome saying both were kept; not reachable through `readImport` or Task 7b (Phase 4's `.apkg` could) |
| Task 7a review S-M2, S-M3 | Minor | `src/store/decks.ts` (`putImport`) | open: a media path from the file goes into a store key unchecked, and the media type its caller gives is trusted; both latent until Phase 4's media |
| Task 7a review S-M5, P-M5; final review P-I3 | Important (raised by the final review) | `src/ui/import-export/importActions.ts` | open, Tier 1: a local deck exported and imported again makes a silent second copy that Review deals when it was kept as blocks (`.md` comes back as `.txt`) or under a typed paste name (folded); `importActions.ts` looks up only the exact local id and `exportedFrom` skips `local:` decks. Match local decks on the folded stem with the deck name, as repo decks are. Also the end council's goal fit 1 and reliability 4: a numbered file name (`lesson-01-2.xlsx` from one export, `lesson-01 (1).xlsx` from a browser) or one file name in two folders matches no repo deck; `exportedFrom` falls back to the one repo deck with the import's deck name, and with no `#deck:` line a sentence says the decks match. R11's cost cell changes with it |
| Task 7a review S-M7, S-M8 | Minor | `src/ui/import-export/importActions.ts` | open: replacing a local deck leaves its earlier media; smells (the review lists them) |
| Task 7a review P-M6, P-M8 | Minor | `importActions.ts`, `LibraryPage.test.tsx` | open: the note's wording is wrong for a direction change; no test proves the Library's "1 card" |
| Task 7b fix round | Minor | `e2e/import.spec.ts` | open: no browser test reaches a `refused` study (a picked file's name always passes `isLocalName`; the unit tests cover it) or a `failed` answer (it needs a store stub) |
| Task 7b review S-M3 | Minor | `src/ui/import-export/ImportPanel.tsx` | open: focus isn't moved to an outcome after an action; the Library moves none either, so decide for both |
| Task 8 review S-M1 | Minor | `src/ui/import-export/ExportPanel.tsx` | open: export runs synchronously on the main thread, so "Working…" never shows for the text formats; 12 MB of Anki text took 3.8 s with no yield |
| Task 8 review S-M5 | Minor | `src/ui/import-export/ExportPanel.tsx` | open: the TSV option has no hint, and the CSV hint names only `=` (S-M3's header comment holds since 61f4bea: ImportPanel reuses `EXPORT_OPTIONS`) |
| Task 8 review, Spec M1 | Minor | `src/ui/import-export/ExportPanel.tsx` | open: no component test of its alert, lists, deck order or disabled button; only the browser tests' happy paths touch it |
| Task 9 review M4, M5 | Minor | `e2e/large-spreadsheet.spec.ts`, `src/ui/import-export/ExportPanel.tsx` | open: `cspViolations` can't see a violation raised inside a worker; Export hangs with no message when a worker can't start (fflate sets no error handler), so a time limit and a sentence |
| Final review P-I4 | Minor | `src/github/repo.ts` (about :112), `src/ui/library/refresh.ts` | open: a repo's file that isn't UTF-8 is read with U+FFFD for what can't be decoded, and nothing is said; Import refuses it. `docs/deck-format.md` says so since the final fix wave; refuse it in the refresh too, with Import's sentence |
| Final review P-M2 | Minor | `docs/architecture.md` (Module interfaces) | open: `studyHere`, `StudyOutcome` and `Replacing` have no line though Phase 4 consumes them; the `src/ui`, `src/store` and `src/format` headings still say Phases 1 and 2 |
| Final review P-M7 | Minor | `docs/deck-format.md`, `src/format/spec-examples.test.ts` | open: the four new sections (CSV and TSV from the app, Excel workbooks, Anki plain text, Importing a file) carry no example; an Anki-text example as `writeAnkiText` writes it, parsed by the test, would pin R9's routing |
| Final review P-M8 | Minor | `README.md` | open: the *Planned* list still has spaced repetition (Phase 2); step 4's README edit drops it and adds a built Phase 3 section naming the Import / Export page |
| Final review S-M5 | Minor | `src/convert/index.ts` | open: ten barrel exports no module outside `src/convert` uses and no later plan names (`ANKI_ID_SIDE`, `isAnkiText`, `readAnkiText`, `ConvertOptions`, `decodeUtf8`, three caps, `SETTINGS_SHEET`, `readXlsx`); drop them, or step 5 names a consumer for each |
| Final review S-M10 | Minor | `AGENTS.md` (*Docs and security*'s table) | open: no row for the supply check's rules (restated in six files) or the import caps (in `deck-format.md`, the spec's *Spreadsheets* and S71) |
| Final review S-M8, S-M9 | Minor | `src/format/work.ts`, `src/convert/html.ts`; `src/ui/import-export/ImportPanel.tsx` | Later: two module-level work counters for tests beside `xlsx.ts`'s returned `steps` (one style); `ImportPanel` holds seven pieces of state and four jobs (split "Download for your repo" out when Phase 4 adds `.apkg`) |
| Final review S-M13 | Minor | Task 6's close (4061506) | for step 3's council: Task 6 changed Phase 1's `parseKey`, which decides card keys, at Tier 2; the security reviewer's tier check and the retro weigh it |
| End council reliability 1 | Important | `src/convert/xlsx.ts`, `src/format/validate.ts` | open, Tier 2: one shared string makes a 20 KB `.xlsx` a 200 M-character deck, and a 477 KB one grows the heap by 519 MB; a character cap in `readXlsx`, and the key clipped in the repeated-key warning, `named()` and `short()` |
| End council reliability 2 | Important | `src/ui/import-export/exportFormats.ts` (`perDeck`), `docs/deck-format.md` | open, Tiers 2 and 3: Import keeps decks up to 10 MB but the Library reads repo files up to 2 MB, so a download can make a file no device reads; Download says so past 2 MB, and the doc states the limit |
| End council reliability 3, goal fit 8 | Important | `src/ui/import-export/ImportPanel.tsx` | open, Tier 2: Study here, then Download, commit and refresh leaves two decks, the progress on the device copy; and a laptop Replace is undone by the next refresh. The download's status names the device copy and how to remove it, and that the repo's file wins at the next refresh. Moving the copy's progress on its own is Later (Tier 1) |
| End council reliability 5 | Important | `src/convert/html.ts`, `src/convert/anki-text.ts` | open, Tier 2: Anki HTML's `<sub>` and `<sup>` are dropped silently (`H<sub>2</sub>SO<sub>4</sub>` → `H2SO4`); a warning naming the fields now; how Markdown holds them is a ruling for Phase 4's Task 4 |
| End council security 1 | Important | `Makefile`, `scripts/anki_check.py`, `README.md`, Phase 4's plan | open, Tier 3: `env -i` keeps no exported variable in the child's own environment, but a package can read an ancestor's (`ps -E`); the wording in each place says so, and the sandbox stays Dan's |
| End council goal fit 4 (R12) | Minor | `src/ui/library/refresh.ts` (`WORKBOOK_SKIPPED`) | open: the reason leads with Import's download, which keeps the settings, then CSV UTF-8; S70 unchanged |
| End council goal fit 6, reliability 9 | Minor | the spec | open: S28's row says Excel- and Numbers-saved workbooks wait on Dan's check; the storage risk names decks kept from Import |
| End council security 5 | Minor | `AGENTS.md` (*Stops*) | open: the never-relaxed list gains `make anki-check`'s `env -i`, `--locked`, `--no-build` and `exclude-newer`; tightening only |
| End council goal fit 2, 3; reliability 6 | Minor | `ImportPanel.tsx`, `src/convert/anki-text.ts` | open: Download says nothing when an edit changes card keys; Anki note types arrive as "Field 1 … N" with no hint; one Anki file can make many decks, each removed by its own click |
| End council security 6 | Minor | `src/format` readers | open, Tier 2: a side named `__proto__` makes the readers throw (since Phase 1; fails closed, no pollution), and Import shows internal text |
| End council simplicity 4 | Minor | `src/convert` | open: the side-cap sentence and its backstop, Anki's 13 header names, and the review-log name test are each kept twice |
| End council simplicity 3 | Minor | `src/convert/xlsx.ts` | Later, at Phase 4's start: finish an own `.xlsx` writer, dropping write-excel-file and `worker-src blob:`; only Dan's Excel and Numbers check can prove it |
