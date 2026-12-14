# Phase 3 retro: Spreadsheets and Anki text

Phase 3 moved decks in and out of the app:
- an Import / Export page (`#/import-export`), loaded on first use and precached for offline;
- `.xlsx` in and out, CSV and TSV out, Anki plain text in and out, and table ⇄ blocks;
- one entry point for importing a file, refusing a huge or hostile one before any card is built;
- "Study on this device", kept whole or not at all, with Replace keeping progress card by card;
- "Download for your repo", a repo's `.xlsx` listed as skipped saying what to do, and the Guide's
  spreadsheet recipe;
- `make anki-check`, which imports the Anki-text export with Anki's own code;
- a supply-chain check in `make add` and in CI, and DOMPurify 3.5.0;
- a policy that lets Export's zip workers start (`worker-src blob:`).

It ran from 2026-12-06 to 2026-12-14, fully vibed, with a pause from 2026-12-07 to 2026-12-13:
- 15 build tasks, each with a subagent implementer and two review axes (Task 0c a self-review);
- then a final whole-branch review and its fix wave, a four-lens council with a verifier, two fix
  waves, and a forward look over Phases 4–7.

Dan was asked three times, all by Task 1. The end council left nothing new for him to decide.

## 1. Departures from the plan

**At the phase start, the council and the listing run reshaped the plan** (6f29392):
- **Cut:** Task 7's "Save to a repo", which used Phase 7's names and didn't build. Phase 7's Task 11
  takes its rules, not its code.
- **Added or split:** Task 0b (every library and DOMPurify, Tier 1), Task 0c (`docs/architecture.md`
  trimmed, Tier 3), Tasks 5a and 5b (Anki text read, then written), Tasks 7a (Tier 1) and 7b, and
  Task 8a (from the laptop to the phone).
- **Moved:** Task 10, the by-eye Anki check, to Phase 4's end (R5).
- **New rules:** the import caps (R1); an import kept whole or not at all, Replace keeping progress by
  key (R3); CI's supply job and a 14-day Dependabot cooldown (R6); `make anki-check` from a uv lock
  under `env -i`.
- The plan grew from 4,422 lines to 5,451, and from 10 build tasks to 15. It is 5,967 lines now.

**Built differently** (each note is at its task's head):
- **Task 0:** stricter than listed: one strict lockfile reader; identity by name, version, address and
  hash (F8 (c), taken now); a failed `npm ci` leaves no `node_modules`; CI runs the base's checker
  from outside the checkout.
- **Task 0b:** the test failed first on `fflate`; `graceful-fs` moved from dev-only to runtime (F8 (d),
  on the list).
- **Task 0c:** the page went from 89.6 KB to 49.7 KB; the two `// Phase 7` markers stayed word for
  word, since later listings insert against them.
- **Task 1:** a linear, prefix- and quote-aware scan replaced the regex, and only two sheets are
  parsed. Its remaining gaps were ruled to the phase end, where the library reads only XML the app
  wrote (d97fcad).
- **Tasks 2 and 3:** none in code. Task 3's doc claims of unbuilt behaviour moved to the tasks that
  built them.
- **Task 4:** a bounded unescape (16 trials a block, 4,096 characters), maths and `$` kept apart,
  sound tags and bare links checked, and `exportTarget`'s media-path rule (R8).
- **Task 5a:** caps before building (64 sides, tags times notes), a linear `distinctPaths`, and a
  speech language per deck.
- **Task 5b:** names and tags escaped for Anki, an empty first field warned about, and
  `anki_check.py` comparing note counts over four files.
- **Task 6:** the routing rule (R9); the side cap in every reader before any card; four fixes escaped
  from Phase 1, among them R10's key rule.
- **Task 7a:** Replace names each card whose progress it would detach, writes only over what it showed
  (a check inside the one transaction), and matches repo decks by folded stem.
- **Task 7b:** a page like the others; status regions kept mounted; the file input cleared after each
  pick.
- **Task 8:** no two exported files share a name, case included; the formula count never throws, and
  counts `,`, `;` and tab splits.
- **Task 8a:** the download keeps the repo file's own name and format; `.xls`, `.xlsm`, `.ods` and
  `.numbers` are listed as skipped too.
- **Task 9:** the policy test pins `worker-src`, `manifest-src` and all 14 directive names; the browser
  test counts workers and fails in about 2 s on a refused one.

**Dan's answers** (Q&A items 1–3):
- **Item 1:** start Phase 3 now, `phase-3` pushed under the standing OK.
- **Item 2:** a repo's `.xlsx` is listed as skipped, saying what to do; repo decks stay plain text.
- **Item 3:** the controller pushes Task 1's commit, which the classifier had refused.

**Rulings decided without Dan** (the Phase 3 Q&A page, each with its why and its cost if wrong):
- **R1:** Import's caps, checked before any card is built.
- **R2:** "Download for your repo", and the Guide's spreadsheet recipe.
- **R3:** files named after their decks; Replace keeps progress by key; one import whole or none.
- **R4:** S70 and S71 join the scenarios.
- **R5:** the by-eye Anki check moves to Phase 4's end.
- **R6:** CI's supply check on every lockfile change; Dependabot waits 14 days.
- **R7:** Anki text keeps the app's headers, and writes a speech tag only for a language tag.
- **R8:** an Anki export keeps only `https:` targets and media paths.
- **R9:** which text files go to the Anki reader.
- **R10:** a key naming a side twice reads as written.
- **R11:** a one-deck Anki-text file is kept under its file's name.
- **R12:** a repo `.xlsx`'s reason leads with Import's download, which keeps the settings.
- **R13:** which deck an import replaces.
- **R14:** three more import limits (10 million characters of cells, 200-character names, Anki's
  copies budget).
- **In closes, unnumbered:** F8 (c) taken at Task 0; Task 1's gaps ruled to the phase end; Task 7a's
  second-tab race rated Important, not Critical (fixed in the task); the final review's P-I2 and
  P-I3 sent to step 4's Tier 1 wave; names times cards carried to Phase 4.

**Process departures and incidents** (the Run notes above the plan's Task 11 hold the detail):
- **The refused push:** the classifier refused Task 1's implementer's `git push`. The controller
  didn't push on its behalf, and asked Dan (item 3), who chose that the controller push it.
- **Escapes:** the file tools turned `\u` escapes into the characters themselves in six tasks. From
  Task 1's dispatch, the contract says to write them as six characters and check after each write.
  Every task's files were scanned clean before review.
- **Heredocs and Python outside uv:** heredocs in Tasks 5a, 7b and 8a, wave 4b and step 5 (four of
  them empty); `python3` outside uv in Task 5b (twice) and step 5. The contract gained "Python and
  scratch files" after Task 5b, and the heredoc ban was restated in every dispatch from Task 8 on.
  Each slip finished, and nothing was left running. Two stray files outside the repo: `/tmp/c.out`,
  left in place, and one from step 5, removed at once.
- **A spec edit in a build:** Task 6's build moved the side cap after parsing in the spec. Its review
  had the edit reverted, and the cap moved before any card instead.
- **A false record:** 48ef600 said it made three wordings it hadn't. An edit chained behind a grep
  that matched nothing never ran, and the message was written without checking the diff. The end
  council's goal fit reviewer found it; 6fd9381 made the wordings and says so.
- **The restart:** the session resumed on 2026-12-13 to Dan's "try again". The resume checks found
  `phase-3` clean, in sync and green; Task 8a's Standards review, stopped by a network error, was run
  again.
- **Reports that overclaimed:** Task 7b's report called a changed line verbatim, and Task 8a's didn't
  say whether `make check` passed (the controller ran it: 1,041 unit and 34 browser tests).
- **Automated security reviews**, mostly taken:
  - at the start, on the listing run's scratch clone: the `tts` language became the council's F1,
    and CSV formula signs went to the council as input;
  - Task 0: CI running a pull request's own checker, and a swapped `resolved` or `integrity`; both
    fixed;
  - Task 1: decoding in relationship ids, fixed in the shapes found and the rest in wave 4b;
  - Task 3: CSV formula signs, acknowledged under council S14 (values kept, Export warns);
  - Task 4: a sound tag checked after decoding, and `exportTarget` read percent-decoded; both taken
    (R8). The task reviews hadn't found either.

## 2. Items carried forward

**To Phase 4's plan** (step 5 wrote them into its listings and deleted the 21 notes it applied):
- **Task 0 (new, Tier 2):** side names times cards capped at 100 million characters, before any card
  is built. This is the carried Important; S71 goes back to built with it.
- **Task 4:** sub- and superscripts in Unicode's forms where they exist (the end council's
  reliability 5), a ruling to log.
- **Task 5:** the `.apkg` reader checks Import's caps.
- **Task 8:** a one-deck package kept under its file's name (R11), and R13's matching pinned by a
  browser test.
- **Task 9:** Export names a one-deck package after its deck's own file, and reads it back first.
- **Task 1** is Tier 1, by AGENTS.md's current line (new runtime dependencies).
- **For its start council:**
  - an own `.xlsx` writer, dropping write-excel-file and `worker-src blob:` (the end council's
    simplicity 3); only Dan's Excel and Numbers check can prove it;
  - the phase-end rows on files Phase 4 changes, by name in its header (`html.ts`, `anki-text.ts`,
    `import.ts`, `xlsx.ts`, the import and export panels, `index.ts`, `paths.ts`);
  - caps on a package's notes or decks; whether 512 MB is too large for a phone; Task 8's tier.

**To Phases 5–7** (step 5):
- **Phase 5:** the editor saves through `convertDeck` under the deck's own file name, keeps decks
  through `putImport`'s check and R13's matching, and skips bundled decks by `isBuiltin`.
- **Phase 6:** `make add` names the supply check; a new browser test checks the Android build serves
  the web policy with `worker-src blob:`; restore writes through `putImport`.
- **Phase 7:** Task 11's save takes its formats and file names from "Download for your repo" (R13,
  then R21).
- Phases 5 and 6 still quote AGENTS.md's older Tier 1 line; their start councils requote it.

**Carried, no task yet:** the phase-end list's 66 open Minor rows, by area. A 67th, "Task 7a
re-review, out of scope" (the Library's paste), still reads open, but e70417e fixed it in wave 4a;
the row is to be marked.
- Anki HTML and maths (`src/convert/html.ts`): 10, among them `\href` in exported maths, unverified;
- Anki text and its check (`anki-text.ts`, `scripts/anki_check.py`, `make anki-check`): 13;
- Import's reading and naming (`import.ts`, `convert.ts`, `paths.ts`, `csv.ts`, the barrel, the
  `src/format` readers): 12, among them UTF-16 with no byte-order mark, and a side named
  `__proto__`;
- the Import / Export page and `putImport`: 13, among them Export on the main thread;
- `.xlsx` (`src/convert/xlsx.ts` and its tests): 7;
- the supply check and `make add`: 5, among them a linked folder and a sha1-only entry passing
  unlisted;
- the Library and `src/github`: 3, among them literal direction marks in `src/github/ref.ts` (Tier 1);
- docs: 3, one of them AGENTS.md's Docs table, which the retuning below answers.

Two rows are Later: the tests' work counters with `ImportPanel`'s split (final review S-M8, S-M9),
and the own `.xlsx` writer, for Phase 4's start council.

**Waiting on Dan** (the Q&A pages):
- from Phases 1 and 2: the phone checks, the by-ear check of 一行字, and the required status checks on
  `main`;
- Dependabot's pull requests: Actions bumps, and npm #3–#7, which pass the supply check (the newest
  package 19 days old); whether to rebase them after the merge, so the job runs on each, is his;
- the whole loop from laptop to phone: export an `.xlsx`, edit it in Excel and in Numbers, import it,
  download it for the repo, commit it, refresh on the phone and study. On the phone, also import an
  `.xlsx` from Files or Drive, export two decks at once (the phase-end list's one Important row that
  waits on Dan), and try a deck near the caps;
- whether `make anki-check` should run Anki's packages in a sandbox (Task 5b; the end council's
  security 1).

## 3. Metrics per tier

Tallied from the closing commits. No task was reopened, and no commit says "escaped from Task N".
Task 6 fixed four things escaped from Phase 1 (its note).

| Tier | Tasks | Re-reviews | Findings: Critical / Important / Minor |
|---|---|---|---|
| 1 | 4 (0, 0b, 7a, 9) | 3: 1 clean, 2 found more (Task 0 an Important, Task 7a two Minors) | 0 / 14 / 55 |
| 2 | 10 (1, 2, 3, 4, 5a, 5b, 6, 7b, 8, 8a) | 5: each found a new Important | 0 / 46 / 127 |
| 3 | 1 (0c) | 0 | 0 / 0 / 1 |

**Under-tiered:** by AGENTS.md's Tier 1 line as written, Tasks 4, 5b and 6 were Tier 2. By the tier
table's general test ("if wrong, could … lose … data"), Task 6 was Tier 1: it changed Phase 1's
`parseKey`, and its fix round detached a real deck's progress, caught only by the re-review (N1, R10).
Tasks 4 and 5b arguably were too: they write HTML that Anki renders, and R8's bypasses came from
automated reviews (the end council's security 3; the final review's S-M13).

**Direct fixes at the cap** were made in Tasks 0, 1, 4, 5a, 5b and 6, and wave 4a. Three went past
one line:
- **Task 4** (c6638fc): two fixes in one commit, a fenced block that lost its backslashes and the
  residual of a quadratic parse;
- **Task 6** (0be9b88): a few lines, since the fix round's own change, counting each key side once,
  detached a real deck's progress;
- **Wave 4a** (c9820bc): a copy's number starting at 1, with the Guide's and R13's wordings, across
  six files.

Each fixed a regression or a residual that the fix round had brought in. With the re-review used, the
choice was a few lines now, or a known regression parked until the phase end. Each was test first,
and its close says so.

**Found after the task reviews:**

| Stage | Findings |
|---|---|
| The final review | 6 Important (Standards 1, Spec 5, one a known row rated up), 23 Minor |
| Its fix wave's re-review | no Critical or Important; 3 Minor wordings, which 48ef600 then claimed and 6fd9381 made |
| The end council | 9 Important claims: 7 hold, 2 partly (security 2, rated Minor; security 3, process); 19 Minor; none Dan's |
| Step 4's waves and re-reviews | 14 Important: wave 4a 6, then 1 at its re-review; wave 4b 6, then 1 at its re-review (names times cards, carried to Phase 4's Task 0); the other 13 fixed |

The same pattern as Phases 1 and 2: what no single task's diff shows was found when the whole branch
was read. In Phase 3 that was:
- one rule written out in four to six places, the copies drifting apart (four of the final review's
  six Importants);
- a re-import making a second copy, across formats and tasks (P-I3, S-I1, goal fit 1, reliability 4:
  R11 and R13);
- something small in a file copied into every card or deck, which no single cap saw (one shared
  string, a long side name, names times cards).

**Commits:** 143 on the branch before this retro (76 fix, 47 docs, 11 feat, 6 test, 3 build): 4 at
the phase start, 101 in the tasks, and 38 at the phase end.

**Tests:** unit tests went from 802 to 1,127 per run (each run three times: local, `TZ=UTC` and
America/New_York), and browser tests from 23 to 35.

**CI:** 131 runs on `phase-3`: 89 green, 41 cancelled by a newer push, and one `startup_failure` on
Task 6's close (4061506), which was GitHub's: no job ran, and later runs were green. None went red.

## 4. Starting over

- **Review the plan's listings as the code they are, with a hostile file in hand.** Every listing ran
  green at the start (898 tests), and the listings still held most of the phase's Importants. Counted
  from the closing commits and the ledger, about 26 of the 60 task-review Importants were hostile
  input:
  - 18 were a file costing far more than its size (Tasks 1, 4, 5a and 6);
  - the rest were a lockfile or pull request getting past the supply check (Task 0), markup reaching
    Anki (5b), and a value dodging or breaking the formula warning (8).

  The end council and step 4's waves found five more. A green listing run proves a listing works, not
  that it is safe.
- **Give every reader of untrusted files a hostile-input checklist at plan time.** Five questions,
  each answered by a test that counts work:
  - what does the largest file under every cap cost, in time, memory and the record it stores?
  - is each cap checked before the work it bounds?
  - is any step worse than linear (a backtracking regex, a spread, a parse per item)?
  - what one small thing in the file is copied into each card, row, note or deck? Six findings were
    this: tags times notes, a header value per note type, one shared string per cell, a key side's
    warnings, a side name per card, and names times cards.
  - do two parsers of one file agree (the scan and read-excel-file did not, three times)?
- **One home for each rule's text.** Four of the final review's six Importants were copies of one
  rule disagreeing (the end council's simplicity 1), and two of its fix wave's seven commits put the
  copies back in line. Phase 4's `.apkg` rules would be written four to six times again. The retuning
  below proposes the rows that hold it.
- **Re-plan by cutting first.** The start council's findings were answered by adding: five more build
  tasks, 1,029 more lines, and only Task 7's save half cut. The phase end then took 38 commits, about
  a quarter of the branch. A re-plan should say what it drops for each task it adds. If nothing can go,
  the phase is too big, and whether to split it is Dan's.
- **Check the diff before writing what a commit did.** 48ef600's false record came from an edit
  chained behind a search that matched nothing, and a message written from memory. Write the body from
  `git diff --cached`, and never chain an edit behind a search.
- **Make a rule a check where one can be written.** The escape rule was broken by the file tools in six
  tasks, and the heredoc rule in five places, each after it was restated in the dispatch. Every slip
  was caught by reading, not by a check.

What Phase 2's retro asked for held:
- the one whose-decision question (item 2) came at the start;
- both councils walked the learner's week (laptop to phone at the start, which gave R2; Dan's week at
  the end);
- the cap tests counted work from the first task;
- scratch work had its own folder and `node_modules`, and there was no shared-state incident;
- every write over a stored deck checks what it read first (`putImport`, and the Library's paste
  since wave 4a).

### Retuning for Phase 4 (applied in step 6, but for the deck-format row)

Each rule, judged over the whole phase:
- **Tier 3:** one Tier 3 task (0c), with no Important, so the rule doesn't fire, and Tier 3 stays. The
  phase's wrong docs came from Tier 2 tasks and the phase end; the Docs table rows below answer them.
- **Tier 1 re-reviews** found more in 3 of 4: Task 0's an Important, Task 7a's two Minors, and wave
  4a's an Important residual. Only Task 9's found nothing. They stay.
- **No bug reached CI:** none of 131 runs went red, and the one startup failure was GitHub's. No new
  check is required. One is offered, by judgement, for Phase 4's start council: a `make lint` step
  that fails on a literal invisible or bidi character in `src/`, `e2e/` and `build/`. It would hold
  the escape rule the file tools broke in six tasks, and it only tightens. The two open rows in
  `src/github/ref.ts:54` and `src/github/ref.test.ts:80` (Tier 1) are fixed first.
- **Tier 2's Standards axis** found Importants in 8 of 10 Tier 2 tasks, 28 of the tier's 46. Tier 2
  keeps two reviewers.
- **Also seen:** every Tier 2 re-review (5 of 5) found a new Important, at least four of them
  regressions the fix round brought in. The rule that runs one when a fix goes beyond its finding is
  working; keep it.

**By judgement, the Tier 1 line** (the end council's security 3, partly holding; the final review's
S-M13). A ruling, decided without Dan, to log on the Phase 3 Q&A page as R15: it only tightens. If
wrong, a few more tasks get the security checklist. AGENTS.md's lines 25–27 become:

```markdown
- **Tier 1** covers any change to `src/github/`, the sanitising in `src/render/` and the URL rule it
  applies (`src/format/values.ts`'s `resolveUrl`), the Content Security Policy, any change that stores,
  merges or deletes a learner's data on the device, any change to how a card's key or a direction's id
  is decided (`src/format`'s key rules, `parseKey` and `cardKey`; `src/convert/anki-key.ts`'s
  `chooseAnkiKey`; `src/progress`'s `directionId`), any change to the escaping or the URL rule of HTML
  the app writes for another program to render (`src/convert/html.ts`, the Anki writers and the card
  templates they write), and any new runtime dependency.
```

- `chooseAnkiKey` goes beyond security 3's list: it picks an Anki deck's key, so a change to it
  re-keys every re-imported Anki deck.
- **With it,** Phase 4's Task 4 (Anki fields and card types) and Task 6 (`writeApkg` and `ankiGuid`)
  move to Tier 1, with the security checklist. Task 5 uses `chooseAnkiKey` without changing it, and
  stays Tier 2. Task 8's tier stays its start council's.
- **In the same commit:** Phase 4's Global Constraints quote of the line (`…-phase-4.md:91`), and its
  Tasks 4 and 6's Tier lines and review steps. Phase 6 quotes the line as it read before Phase 2's
  retro (`…-phase-6.md:79`), and Phase 5 paraphrases it (`…-phase-5.md:80`); their start councils
  requote them.

**The Docs and security table** (the end council's simplicity 1; the final review's S-M10). The
deck-format row changes, and two rows are added after it:

```markdown
| a deck-format rule (a setting, a value kind, the layout of either format, how Import reads or names a file) | `docs/deck-format.md` and its examples (a test parses each), the rule's one full statement; the Guide's recipes; the spec's *Deck files* only when a decision changes, as one clause naming the section; code comments name the rule (R9), never restate it |
| the supply check's rules (`build/supply-check.ts`: `MIN_AGE_DAYS` and what it refuses) | its header comment and `build/supply-check.test.ts`, the Makefile's `add` comment, the README's `make add` row, `ci.yml`'s `supply` comment, `dependabot.yml`'s comment and its npm cooldown, and the spec's *Hostile decks* bullet; only a tightening goes ahead without Dan (*Stops*) |
| an import cap (`src/convert/limits.ts`, or a cap a reader keeps, such as `anki-text.ts`'s copies budget) | its comment, `docs/deck-format.md`'s *Importing a file*, `docs/architecture.md`'s `limits.ts` lines, the spec's *Spreadsheets* sentence and S71's row, and a ruling on the phase's Q&A page for a new or changed cap |
```

- **Two spec edits come with the first row** (simplicity 1's smallest fix): drop the spec's second
  statement of the repo spreadsheet skip, and cut its R9 paragraph to a pointer to `deck-format.md`.
- **What step 6 applied:** the Tier 1 line, word for word, and the two new rows (the supply check's
  rules; the import caps), as R15 on the Q&A page, with Phase 4's Tasks 4 and 6 at Tier 1 and its quote
  of the line. **Left for Phase 4's start council:** the deck-format row's rewrite and its two spec
  edits, since trimming where the spec restates a rule changes a process rule Dan approved, rather than
  tightening one; and the optional `make lint` check for literal invisible characters.
