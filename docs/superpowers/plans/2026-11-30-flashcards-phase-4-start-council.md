# Phase 4 start council

Four read-only reviewers on Phase 4's plan against the code as built in Phases 1 to 3 (`phase-4` at
f2ccf63, from main's 38e8ab8), one per lens, all on the most capable model. Their reports are
committed here before anyone acts on them; local paths are made repo-relative. Decisions on each
finding follow at the end, once each claim is checked.


## Goal fit and scenarios

## Phase 4 start council: goal

**Read:** `AGENTS.md`; the spec (Intent, Goals, *Constraints*, *Deck files*, *The editor, import and export*,
the Outline, S33–S37, S64, S70, S71, *Open items*); the Phase 4 plan (header and forward note, Global
Constraints, Review Focus, *Checked while planning*, *Calls this plan makes*, Tasks 0–10); Phase 3's retro
(*Starting over*, *Retuning for Phase 4*), end council (Decisions), Q&A R1–R15 and its *Phase-end list*;
the Phase 4 Q&A page; `src/convert/anki-key.ts`, `anki-text.ts`, `html.ts`, `src/render/deckMedia.ts`,
`src/ui/import-export/ImportPanel.tsx`, `importActions.ts`, `src/ui/library/refresh.ts`, the four recipe decks.
**Ran:** in a scratch clone at f2ccf63 with its own `node_modules`, one Vitest probe: the HSK recipe read
with Phase 1's reader, then keyed as Task 5's `readApkg` keys a package Task 6's `writeApkg` wrote
(`chooseAnkiKey` with the sort field at `key[0]`). Greps over the recipe for repeated values. Nothing left running.

**Scenarios and the Outline row.** Every part of Phase 4's row has a task: import in both layouts (Tasks
1–5, 7, 8), export with directions, media and tags (Tasks 4, 6, 9). S33 is proven as written
(`apkg-read.test.ts`, the e2e preview), and so are S34 (the same decks from both layouts, and from Anki's own
exports) and S36. S37 is proven as written for its sample, but the sample avoids two-side keys (finding 1).
S35 is half proven: Anki's update is asserted, but its sides, card types and tags are only printed (finding 2).

**The three rulings.** None is Dan's to make. Task 0's cap extends R14 at no cost to a real deck (64
names of about 31 characters over 50,000 cards). Task 8's name extends R11 and R3. Task 4's stays inside
D3 by design. Task 4's should still weigh one option it skips (finding 7).

**Not counted again:** a package's number of decks (the header's "not yet a row") is reliability's. A
shared Anki deck with a subdeck per lesson makes one deck file per lesson.

### 1. A deck keyed on two sides comes back from an `.apkg` keyed on another side, so its progress detaches and Anki duplicates its notes. Important.

- **Claim:** S37's test promises "the sides, directions, key, tts, tags and media", but its sample keys on
  one side that is also the sort field. The spec's own homograph deck doesn't come back with its key.
- **Evidence:**
  - The sample is `key: ['Hanzi']` (plan:3169). The writer sets the sort field to `key[0]` (plan:3692),
    and the reader keys with `chooseAnkiKey` (plan:2989; `src/convert/anki-key.ts:20-24`).
  - The HSK recipe keys on `Hanzi,Pinyin` (`decks/chinese/hsk1-first-words.txt:5`) and holds 行 twice
    (:36-37). The spec says this recipe and the photo prompt key this way (spec:193; S64, spec:615).
  - Probe: the recipe comes back keyed on `English`. Of its 30 cards, 0 keep their key (`你好 · nǐ hǎo`
    → `hello`).
  - The plan knows this. Task 9's R6 test asserts the note "The deck's key setting doesn't read back the
    same." for that key (plan:4592-4596). The recipes' round trip exempts `apkg` (plan:4608-4613).
  - Anki text keeps the key with its `#key` line (R7, `src/convert/anki-text.ts:383`), so `.apkg` is the
    only export that loses it.
- **Why it matters:** Dan's Chinese decks use two-side keys, and he means to send decks to Anki and back.
  - When he brings a deck back from Anki (S37's route), Replace, or a downloaded file committed over the
    repo's, detaches every card's progress.
  - Exporting that deck again builds GUIDs from the new keys. Anki then adds 30 new notes beside the old
    ones, which breaks S35's "updates instead of duplicating".
  - The R6 note fires on every export of the recipe and doesn't say what it costs. The Export hint
    (plan:4784-4787) promises updates without condition.
- **Fix:**
  - **Task 6:** write the deck's key, the name of its tags side, and its `tts` into the note type where Anki
    keeps them. One way: a CSS comment, `/* flashcards: {"key":["Hanzi","Pinyin"]} */`, written as JSON
    with `/` escaped so a side name can't close the comment. Anki stores a note type's CSS as written in
    both layouts. `make anki-check`'s `export` proves it survives Anki's own export.
  - **Task 5:** use that key when every side it names is a field and the joined values are non-empty and
    unique. Otherwise use `chooseAnkiKey`. This decides a card's key, so this part is Tier 1.
  - **Tests:** S37's sample takes `key: ['Hanzi', 'Pinyin']` and a second 行. Task 9's R6 test then expects
    no key note.
  - **The hint:** add "as long as the deck's name and each card's key stay the same".
- **If the council cuts it instead:** S37's row and *Known limits* name the loss, and the R6 note says
  that progress detaches.
- **Decision:** fix in the plan now (Tasks 5, 6, 9). This is the agent's ruling: it strengthens S37 and
  changes nothing Dan decided.

### 2. `make anki-check` marks S35 verified without asserting three of its four outcomes. Important.

- **Claim:** S35 expects every side, a card type per direction, and media and tags present in Anki.
  `import_twice` asserts only the import log's counts, equal note and card totals, and the media files.
  It prints each note's fields, tags and card types for a person to read (plan:3796-3848, 3844).
- **Evidence:**
  - Task 10's step 1 sets S35 to `verified` when this check passes (plan:5007).
  - The monthly CI run is there to catch a change in Anki, and nobody reads its output.
  - Nothing checks that the changed note now reads `hello there`.
  - Nothing checks that a card's progress in Anki survives the second import, which is why updating
    matters to a learner.
- **Fix:** in `import_twice`:
  - Read `second.apkg`'s own `collection.anki21` with Python's standard `sqlite3`.
  - For each GUID, assert that Anki's note has the package's fields and tags, and that its cards carry the
    package's card type names.
  - Assert the changed note's new value.
  - Between the two imports, give one card a review (`col.sched.answer_card`, or `col.update_card` with
    `reps` and `ivl` set). Assert the card keeps it.

  This adds no Python package, so the lock stands.
- **Decision:** fix in the plan now (Task 6).

### 3. "Download for your repo" leaves a package's media behind, and there is no way to get it by hand. Important.

- **Claim:**
  - Task 8 keeps Phase 3's "Download for your repo", which saves deck files only. Its hint says a
    package's pictures and sounds go only to "Study on this device" (plan:4158, 4322).
  - Those files can't be taken out of the package by hand: they are stored as `0`, `1`, …, and
    zstd-compressed in the newer layout.
  - So a committed deck names `media/…` files the repo doesn't hold. On the phone its sounds are missing
    until Phase 7's "save to a repo".
  - A package of several decks also downloads several files at once. Phase 3's open row "Start council goal
    fit 14, reliability 9" (Important) fears that iOS saves only the first.
- **Why it matters:** this is Dan's central case: Chinese with audio, imported on the laptop, studied on the
  phone. R2 added the download because "a repo is the way to every device" (Phase 3 Q&A).
- **Fix:** Task 8. When an import has media or more than one deck, "Download for your repo" saves one `.zip`
  made with fflate's `zipSync`, which the app already ships. The zip holds each deck file at its path and
  its `media/` files. The status says to unzip it into the repo's folder and commit. A test unzips it.
- **Decision:** fix in the plan now. If the council cuts it, put it on the phase-end list, with the hint
  telling the learner to import the package on each device.

### 4. A repo's `.apkg` is passed over by the Library without a word. Minor.

- **Evidence:** `src/ui/library/refresh.ts:66-70` names only spreadsheets. S70's rule (Dan's item 2) is that
  decks in repos stay plain text, and say what to do.
- **Fix:** Task 8 adds `.apkg` and `.colpkg` to `spreadsheetReason`, each with a sentence.
  - `.apkg`: "An Anki package isn't read from a repo: open it on the Import / Export page, study it there,
    or download its decks for your repo."
  - `.colpkg`: "In Anki, export the decks as an `.apkg`."

  Add one case in `refresh.test.ts`.
- **Decision:** fix in the plan now (Task 8).

### 5. Speech set in Anki's card templates is dropped without a word. Minor.

- **Evidence:**
  - `{{tts zh_CN:Hanzi}}` reads as a plain `Hanzi` prompt (plan:2091).
  - The deck's `tts` comes only from tags inside fields (plan:2973).
  - So a listening card type becomes a reading card. If another card type shows the same first field, it
    is then dropped as a repeat, with G9's sentence, which doesn't say why.
- **Fix:**
  - `templateSides` also returns a tts filter's language.
  - `readApkg` sets the deck's `tts` from it, and warns: "The card type "…" speaks Hanzi in Anki; here it
    shows the text."
  - One case in `apkg-read.test.ts`.
- **Decision:** fix in the plan now (Tasks 4, 5).

### 6. The cloze warning doesn't say the answers show on the front. Minor.

- **Evidence:**
  - The warning reads "is kept as text" (plan:3009).
  - The prompt shows `{{c1::Paris}} is the capital of {{c2::France}}`.
  - Anki's Image Occlusion note type is a cloze type, and chemistry decks use it. It arrives as its picture
    unmasked plus `{{c1::image-occlusion:…}}` text.
- **Fix:** add to the warning: "so its answers show on the front here; study it in Anki". Name Image
  Occlusion when the note type is one. D5's known limit stands.
- **Decision:** fix in the plan now (Task 5, wording).

### 7. Task 4's ruling turns some superscripts into text that means something else, and doesn't weigh a way that keeps them. Minor.

- **Evidence:**
  - `x<sup>y</sup>` becomes `xy` (plan:2113). By the same rule, `10<sup>-x</sup>` becomes `10-x`,
    `e<sup>-kt</sup>` becomes `e-kt`, and `x<sup>T</sup>` becomes `xT`.
  - Chemistry and data science are two of Dan's three subjects.
  - The ruling weighs only Unicode's forms and HTML (plan:1950-1952). It doesn't weigh the deck format's own
    maths, `x$^{y}$` with text in `\text{}`. KaTeX draws that, `markdownToHtml` already sends it to Anki as
    `\(…\)`, and it stays inside D3.
- **Fix:** the ruling weighs it. If maths is taken as the fallback, `lostScripts` names only what maths can't
  hold.
- **Decision:** the agent's ruling in Task 4, without Dan.

### 8. Chemistry decks from Anki: LaTeX tags stay as text, and `\ce{…}` doesn't draw. Minor.

- **Evidence:**
  - Neither the plan nor `src/convert/html.ts` handles Anki's `[$]…[/$]`, `[$$]…[/$$]` or `[latex]…[/latex]`.
  - mhchem's `\ce{…}`, common in chemistry decks' MathJax, fails in KaTeX.
  - `katex/contrib/mhchem` ships in the pinned katex 0.19.1 but isn't imported (`src/render/markdown.ts:15`).
- **Fix:** Task 4 maps `[$]` to `$` and `[$$]` to `$$`, and `[latex]` to `$$` with a warning. The one
  mhchem import is a `src/render` change.
- **Decision:** fix in the plan now (the tags). The mhchem import goes on the phase-end list.

### 9. The note about media missing from an export is one line per file, and could fetch them instead. Minor.

- **Evidence:** plan:4826-4828 writes one note per file. A repo deck whose cards this device hasn't all shown
  lists every unseen file. Phase 1's `fetchDeckMedia` (`src/render/deckMedia.ts:86`) could fetch them, at
  one of GitHub's 60 hourly requests each.
- **Fix:** one note with the count, the first few names, and what to do (study the deck once online).
- **Decision:** the phase-end list for the wording; Later for fetching.

### 10. No real deck and no phone in the plan's checks. Minor.

- **Evidence:**
  - Every package the plan reads is a test fixture or Anki's export of a tiny check deck.
  - Step 9 is on the Mac only (plan:5030-5034).
  - iOS may grey out `.apkg` in the file picker: `accept` comes from `IMPORT_EXTENSIONS`
    (`ImportPanel.tsx:182`), the same trap Phase 3's end council named for `.md`.
- **Fix:** step 9 and *Waiting on Dan* gain one step: import one of Dan's own Anki decks (Chinese with audio;
  chemistry with images or cloze) on the Mac and, from Files, on the iPhone; study it; restart; record what
  surprised him.
- **Decision:** fix in the plan now (the step's wording). The check itself is Dan's.

### 11. The own `.xlsx` writer stays out of Phase 4. Minor.

- **Evidence:**
  - It is not on Phase 4's Outline row.
  - It would add a build task, which the retro says a re-plan must pay for by cutting.
  - Its only proof is Dan's Excel and Numbers check, still under *Waiting on Dan* (`…-phase-4-qa.md`).
- **Decision:** Later. Raise it when Dan's Excel check is done.

### 12. S71's row won't name the package's caps. Minor.

- **Evidence:** Task 5 tests S71's caps for a package (plan:2725-2772), but its close updates only S33, S34
  and S36 (plan:3113). Task 0's S71 edit names only the spreadsheet and text proofs.
- **Fix:** Task 5's close adds `src/convert/apkg-read.test.ts`, and "Phase 4, Tasks 0, 5", to S71's row, as
  the Docs table's import-cap row asks.
- **Decision:** fix in the plan now.


## Reliability

## Phase 4 start council: reliability

**Read and ran.** I read the brief, `AGENTS.md`, the plan in full (header, Global Constraints, Review Focus, *Checked while planning*, Tasks 0 to 10), Phase 3's retro (*Starting over*, *Retuning*), its phase-end list, its Q&A page (R11, R13), and the code the plan consumes: `src/convert/` (html.ts, anki-text.ts, anki-key.ts, paths.ts, limits.ts, import.ts), `src/ui/import-export/` (importActions.ts, ImportPanel.tsx, IssueList.tsx), `src/format/validate.ts` and the fflate 0.8.3 and fzstd 0.1.1 sources. I ran the probes in a scratch copy of `phase-4` (f2ccf63). There I added the plan's pins through `make add`, which passed its supply check, and pasted in the listings of Tasks 0 to 6 as printed; `tsc --noEmit` was clean. The probes counted bytes, notes, warnings and copies, and timed the steps on Node 25 with jsdom. I also ran one import of two `writeApkg` exports with Anki's own code (`anki` 26.9.4, the repo's lock, `env -i`). In what follows, "plan" means `docs/superpowers/plans/2026-11-30-flashcards-phase-4.md`.

I ran Phase 3's hostile-input checklist over every reader the plan adds or changes: the package layer, the collection, the fields and `readApkg`. Each fix below should come with a test that counts work, as the retro asks.

### 1. Anki's media regex backtracks exponentially in JavaScript (Task 4)

- **Claim.** `MEDIA_TAG` (plan:2171) is Anki's Rust pattern, copied as it is. Rust's regex engine runs in linear time; JavaScript's backtracks. The parts `(?:[^>]|"[^"]+?"|'[^']+?')+?` can match the same quote two ways, so a short field freezes the tab. Every field that isn't `tts:` or `smiles:` goes through `rewriteMedia` (plan:2213).
- **Evidence.**
  - `rewriteMedia` on `<img ` followed by n copies of `"a" `: n=16 took 24 ms, n=18 167 ms, n=20 1,236 ms. That is about 7 times longer for every two more words.
  - End to end, a 1.7 KB package with one such field went through `readApkg` in 161 ms (77 characters), 1,032 ms (85 characters) and 6,961 ms (93 characters).
  - Extrapolated, a field of about 125 characters takes hours.
  - Phase 3 wrote its own media pattern safely (`src/convert/anki-text.ts:154`, `[^<>]*?`).
- **Why it matters.** Review Focus 1 promises "never … a frozen tab". This is two engines disagreeing about the same pattern.
- **Fix (Task 4).** Rewrite `src` and `data` on the DOM that turndown already parses, or use a scanner that cannot backtrack. Make `SOUND_TAG` `/\[sound:([^\][]+)\]/g`. Add Review Focus 4's hostile case with a 125-character `<img "a" …` field.
- **Severity:** Important. **Decision:** fix in the plan now.

### 2. Quadratic scans in the field layer (Task 4's `stripHtml`, and Phase 3's `htmlToMarkdown`)

- **Claim.** These patterns rescan to the end of the field from every opener that has no closer:
  - `stripHtml` (plan:2165): `<!--…-->`, `<style…</style>`, `<script…</script>` and `<[^>]*>`.
  - `htmlToMarkdown`'s pre-passes: `src/convert/html.ts:199`, `:200` and `:201` (`\[sound:[^\]]*\]`).
  - `SOUND_TAG` (plan:2173).
- **Evidence.**
  - `stripHtml` on runs of `<`: 10k characters 235 ms, 20k 610 ms, 40k 2,424 ms. A run of 40k `<script` (280 KB) took 31 s.
  - `fieldToValue` on a 200 KB field of `<` took 80 s.
  - `htmlToMarkdown` on runs of `[sound:`: 35 KB 418 ms, 70 KB 2,250 ms, 140 KB 7,799 ms.
  - `htmlToMarkdown` on 40 KB of `\[` or `\(` took 140 ms, four times longer for each doubling.
  - The `[sound:` pass is on `main` today: an Anki-text field of 1 MB costs minutes, within the 10 MB cap. Phase 3's row "Task 4, the work bound" counts only `unescape`.
- **Why it matters.** A package's fields come from a collection of up to 128 MB.
- **Fix (Task 4, which touches `html.ts` at Tier 1).**
  - Find each closer once with `indexOf`; an opener with no closer ends the scan.
  - Make the sound pass `[^\][]*` and the maths passes linear.
  - `fieldToValue` only needs the field's leading text to test for `smiles:` or `tts:`.
  - Add a test per pattern that counts work.
  - The `html.ts` part escaped from Phase 3's Task 4.
- **Severity:** Important. **Decision:** fix in the plan now.

### 3. Declared sizes don't bound the work of unpacking (Task 2)

- **Claim.** fflate's `unzipSync` inflates into a buffer of the declared size, but its loop decodes the whole deflate stream; writes past the end are dropped (`inflt`, no resize for a buffer the caller gives). For a zstd file over the entry limit, the bytes already decompressed are never counted toward the total (plan:1270, :1314). So the plan's "zip entries are checked by declared size before inflating" (plan:85) bounds memory, not time.
- **Evidence.**
  - A zip entry declaring 1 KB that really inflates to 64, 128 or 256 MB (files of 64 to 256 KB) took 312, 539 and 1,099 ms. The collection came back silently cut to 1,024 bytes, with no CRC check. At this rate the 512 MB file cap means about 37 minutes.
  - zstd media bombs of 4 KB each: 2, 4 and 8 of them (files of 9 to 33 KB) took 161, 267 and 508 ms. Each costs 128 MB of decompression and a 128 MB allocation, all were "left out", and nothing was refused. A 10 MB file holds about 2,500 of them, roughly 3 minutes.
  - A 9-byte frame header made fzstd allocate a 1,920 MB buffer. That allocation is lazy in Node; a browser short of memory throws, and the code fails closed.
- **Fix (Task 2).**
  - Inflate each entry through fflate's streaming `Inflate`, a slice at a time. Stop when the output passes the declared size or the entry limit, and refuse a length other than the declared one.
  - Add every byte decompressed, kept or left out, to the total.
  - Check a zstd frame's window size against the entry limit before decompressing it.
  - Add tests: a central directory that lies about sizes, and K zstd bombs, each counting the bytes decoded.
- **Severity:** Important. **Decision:** fix in the plan now.

### 4. A collection's `notes` and `cards` may be views (Task 3)

- **Claim.** `readCollection` (plan:1759–1883) never checks that the tables it reads are tables. sql.js runs synchronously on the main thread and has no progress handler, so a recursive view with no end freezes the tab for good.
- **Evidence.** A 52 KB collection with `notes` as a recursive-CTE view and `cards` as a view over it gave 1,000,000 notes and 1,000,000 cards in 3.0 s. It wasn't refused.
- **Why it matters.** This also makes the header's "its 128 MB collection bounds them" (plan:68) untrue.
- **Fix (Task 3's `openCollection`).**
  - Refuse unless `col`, `notes` and `cards` are `type = 'table'` in `sqlite_master`, and for schema 18 also `notetypes`, `fields`, `templates` and `decks`.
  - Refuse any view or trigger; Anki writes neither.
  - Add a test with a view.
- **Severity:** Important. **Decision:** fix in the plan now.

### 5. Notes are uncapped, and the caps run after the heavy work (Tasks 3 and 5)

This is a known item, but worse than its row says, and the plan should take it now.

- **Claim.** `checkCaps` (plan:2842) runs only after three steps:
  - `openPackage` has decompressed every media file;
  - `readCollection` has loaded every row through `db.exec`;
  - `groupNotes` has run.
- **Evidence.**
  - 200,000 notes with their cards make a 21.6 MB collection: 113 bytes each, 3.6 MB once zstd-compressed. A 128 MB collection holds about 1.2 million notes, 24 times Phase 3's 50,000-line cap. With finding 4, there is no bound at all.
  - `readApkg` cost 108 µs a note at 10,000 notes and 356 µs at 40,000, under jsdom.
  - Every card's `validateDeck` issue becomes a warning, and `IssueList` renders them all (`src/ui/import-export/IssueList.tsx:9`).
- **Fix (Task 3, then Task 5).**
  - Read note types and decks first.
  - Count with `SELECT mid, count(*) FROM notes …` (and decks through `cards`), and run `checkCaps` on those counts before `readNotes`.
  - Add a note cap with its ruling and docs, per the Docs table row for an import cap. For example: 50,000 per deck, what a text file can make, and a total per package.
  - Decompress media only after the caps, and only the files a deck names.
- **Severity:** Important. **Decision:** fix in the plan now, as a ruling like Task 0's. Dan decides if the number would refuse his whole-collection export.

### 6. One media file is copied into every deck that names it (Task 5 with Phase 3's `studyHere`)

- **Claim.** `toDeck` hands each deck the same bytes (plan:2980). `keepImport` then slices a copy for each deck and stores it under that deck's key (`src/ui/import-export/importActions.ts:275`). This is the retro's "one small thing copied into each deck".
- **Evidence.**
  - A 6 KB package (one zstd-compressed 100 MB PNG, 10 decks each with a note naming it) gave 1,000 MB of media across its decks.
  - An 8 KB package with 50 decks gave 5,000 MB, which Study would slice and store. That crashes the tab long before the quota sentence.
  - An honest package of N decks that share a media set stores it N times.
- **Fix (Task 5).**
  - Sum the bytes of every deck's media. Refuse with a sentence past `APKG_LIMITS.totalBytes`, or a smaller store budget.
  - Storing shared files once is Later: it needs a change to Phase 1's media keys.
  - Add a test that counts the bytes handed to decks.
- **Severity:** Important. **Decision:** fix in the plan now.

### 7. One warning per entry, uncounted (Tasks 2 and 5)

- **Claim.** Each of these adds one warning, with no limit:
  - each media-map entry with a bad name (plan:1304), and each entry listed but missing;
  - each missing media name (plan:3010);
  - each card type left out (plan:3002). Duplicates are found by `directions.some`, which builds a `directionId` string for every comparison, and the number of templates is uncapped.
- **Evidence.**
  - A zstd media map of 4,000,000 empty entries fits in a 0.4 KB file. It gave 4,000,000 warnings and +1,173 MB of heap in 2.1 s; 64 million entries fit under the 128 MB map cap.
  - A 1.9 MB legacy file with a JSON map gave 1,000,000 warnings in 339 ms.
  - `warnings.unshift(...pkg.warnings…)` (plan:2847) threw "Maximum call stack size exceeded" from 200,000 warnings.
- **Fix (Tasks 2 and 5).**
  - Cap the media-map entries (a ruling).
  - Collapse repeated warnings into one counted sentence ("… and N more", as `importActions.ts`'s `named` does).
  - Use `concat`, not a spread.
  - Keep the direction ids in a `Set`.
- **Severity:** Important. **Decision:** fix in the plan now.

### 8. Numbering one by one comes back (Tasks 5 and 6)

- **Claim.** `mediaPaths` (plan:2888) and `deckPath` (plan:3050) count up from `-2` for every name. Phase 3's `distinctPaths` fixed exactly this with a counter per path (`src/convert/paths.ts:31–38`, Task 5a's I3). `MediaFiles.add` also runs a linear `find` for every file (plan:3630).
- **Evidence.**
  - 2,000, 4,000 and 8,000 media whose names clean to one name (files of 217 to 873 KB) made `readApkg` take 352, 1,223 and 4,484 ms.
  - 1,000, 2,000 and 4,000 decks whose names make the same path took 187, 372 and 1,379 ms.
  - A 10 MB file holds about 90,000 entries, roughly 10 minutes.
- **Fix.** Task 5 numbers with `distinctPaths` or its counter; Task 6 keys `MediaFiles` by name in a `Map`.
- **Severity:** Important. **Decision:** fix in the plan now.

### 9. A phone's memory: 512 MB as planned (Tasks 2, 3 and 8)

This answers the header's question.

- **Evidence.**
  - `openPackage` keeps the file and every unpacked entry at once: a 195 MB package held 470 MB.
  - `readCollection` makes three more copies of the collection (sql.js's in-memory file, `export`, the reopened file; plan:1790), up to 384 MB at the cap.
  - Then come the rows, the notes, the cards, and Study's copies.
  - For a 512 MB package that is roughly 1.5 to 2 GB at the peak, which is more than a phone's tab keeps. That is `limits.ts`'s own premise.
  - A tab killed by the system keeps nothing, so `putImport`'s single write leaves no half-import. But the learner gets no sentence.
  - `PRAGMA writable_schema = RESET` reads the unicase tables with no export and no reopen: the probe read `fields` back.
- **Fix.**
  - Task 3: use `RESET` instead of export and reopen.
  - Task 5: `readApkgImport` opens the package inside a helper, so the file's buffer is garbage before `readCollection` runs.
  - Task 5: decompress media only after the caps, and only the files a deck names (as in finding 5).
  - Then decide the cap. My suggestion is 256 MB unless Dan's phone check shows 512 MB holds.
- **Severity:** Important. **Decision:** fix the copies in the plan now; the number is Dan's.

### 10. A round trip through Anki comes back as a second copy (Tasks 5 and 8)

- **Claim.** Anki's export dialog names the file after the deck: `qt/aqt/import_export/exporting.py`, `filename()`, `re.sub('[\\/?<>:*|"^]', "_", deck_name)`.
  - So `chinese.txt` (its deck "Languages::Chinese") goes out as `chinese.apkg` and comes back from Anki as `Languages__Chinese.apkg`.
  - Task 8's ruling then keeps it as `languages-chinese.txt` (plan:4161).
  - R13 matches a deck that has media only at its own path, so this is a new deck, with the progress left on the old one.
  - S37's tests go from the app to the app only, and the e2e test chooses the same file again.
- **Why it matters.** Every note the app writes has GUID `ankiGuid(deck name, key)`, which proves which deck it came from.
- **Fix.**
  - Task 5 marks a deck as the app's own when every note's GUID equals that.
  - Task 8 matches it to the stored deck with that name.
- **Severity:** Important. **Decision:** Dan, since this changes R13 and Task 8's ruling.

### 11. `loadSqlJs` keeps a failed start (Task 1)

- **Claim.** `.then(ok, fail)` (plan:690) handles only a failed import. If `module.default()` rejects, `loading` stays rejected until the page reloads, and the learner sees a raw error. That happens when WebAssembly memory can't be allocated, or under a policy without `'wasm-unsafe-eval'`, as Phase 6's WebView could have.
- **Fix.** Add `.catch` after the `.then`, which resets `loading` and throws a sentence. Add a test whose `default` rejects.
- **Severity:** Minor. **Decision:** fix in the plan now.

### 12. Errors escape `readCollection`'s try (Task 3)

- **Claim.** `openCollection` (plan:1760, :1787–1792) runs before the try. A throw from its `UPDATE`, `export` or reopen surfaces as a raw SQLite message, and that database is never closed, so up to 128 MB stays held.
- **Also.** `readJson` trusts the JSON's types: a numeric `name` reaches `fileBase`'s `normalize` as a TypeError.
- **Fix.** Call `openCollection` inside the try and close the database on every path. Pass JSON names through `text()`.
- **Severity:** Minor. **Decision:** fix in the plan now.

### 13. `writeApkg` commits each insert on its own (Tasks 6 and 9)

- **Evidence.** 20,000 note inserts took 522 ms with one commit each, and 33 ms in one transaction. `writeApkg` took 1,579 ms for 20,000 cards. `apkgExportFiles` then reads the whole package back, unpacking every media file again.
- **Fix.** `BEGIN` and `COMMIT` around the inserts (Task 6). The read-back can skip media bytes (Task 9).
- **Severity:** Minor. **Decision:** fix in the plan now.

### 14. Media name length is uncapped

This is Phase 3's known row "Task 7a review S-M2", which this plan makes live.

- **Claim.** A media name of any length becomes a store key and a deck value.
- **Fix.** Cap media names, for example at 255 characters, in Task 2's `isPlainFileName`.
- **Severity:** Minor. **Decision:** fix in the plan now.

### Checked, nothing to report

- **Note and card ids from two exports that overlap.** A 3,000-card deck exported twice, one second apart, was imported by Anki 26.9.4: the first import added 3,000 notes; the second found the same 3,000 and updated all of them, with no new, duplicate or conflicting notes. That left 3,000 notes and 6,000 cards, with the change kept.
- `lostScripts` stays linear.
- Task 0's count of side names times cards.
- An interrupted Study keeps nothing.


## Security

## Phase 4 start council: security

**Read:** AGENTS.md (the Tier 1 line, the tier table, severities, the Docs table's cap row); the plan
whole (`docs/superpowers/plans/2026-11-30-flashcards-phase-4.md`, cited as `plan:<line>`: header,
Global Constraints, Review Focus, *Checked while planning*, *Calls this plan makes*, Tasks 0 to 10);
the spec's S33 to S37, S71 and *Hostile decks* (`docs/superpowers/specs/2026-11-30-flashcards-design.md`,
cited as `spec:<line>`); Phase 3's retro (*Retuning for Phase
4*), end council (security section, Decisions) and its phase-end rows on `html.ts`, `import.ts` and
the readers; the Phase 4 Q&A page; the code as built: `src/csp.ts`, `vite.config.ts`, `Makefile`
(`add`, `anki-check`), `scripts/anki_check.py`, `src/convert/html.ts`, `src/convert/anki-text.ts`,
`src/format/settings.ts` and `validate.ts`, `src/store/media.ts` and `decks.ts`,
`src/render/deckMedia.ts`, `.github/workflows/ci.yml`.
**Ran,** in a scratch copy of `phase-4` at f2ccf63 with its own `node_modules`: both of Task 1's
`make add` lines, `npm ls fflate`, `npm audit --omit=dev`; the listings of Tasks 1 to 4 and 6
extracted from the plan as printed (`tsc --noEmit` clean) and probed on Vitest; two packages made
by the plan's `writeApkg`, imported and rendered with Anki's own code (`anki` 26.9.4 through `uv`,
the repo's lock, `env -i`, `--locked`, `--no-build`); greps of sql.js's inline build. Work is
counted (bytes, rows, characters) except for regular expressions, where V8 counts nothing and the
growth of the time is the measure. Nothing is left running; the repo is unchanged.

### The checklist, over the plan

- **Secrets: fine.** No listing touches `src/github/` or the token; the fixtures are built in the
  tests, with no binary and no personal data. `scripts/anki_check.py`'s new commands add no Python
  package, so the lock and `env -i` stand (their scope is the known row, Dan's sandbox call).
  `anki-check.yml` has `contents: read`, `persist-credentials: false`, no secret, and `ci.yml`'s SHA
  pins.
- **Permissions: fine.** Both `make add` lines pass as Task 1 expects (`sql.js` 1.16.0 34 days old,
  `fzstd` 0.1.1 from 2024; dev: `@hpcc-js/wasm-zstd`, `@types/emscripten`, `@types/sql.js`), each
  entry from `registry.npmjs.org` with a sha512 hash and no `hasInstallScript`; `npm ls fflate` shows
  one copy; `npm audit --omit=dev` finds 0. `'wasm-unsafe-eval'` adds WebAssembly compilation only,
  for scripts already allowed, and sql.js's inline build holds no `eval(` or `new Function`, so it
  needs nothing more. Weighed and not recommended: sql.js's asm.js build (1.43 MB, no eval) would
  need no policy change at all, but is larger and slower, and Task 7 is narrow and tested.
- **Network exposure: fine.** The inline build has no `fetch`; its one `XMLHttpRequest` sits in
  Emscripten's worker-only branch and its `require("node:fs")` and `node:crypto` in its Node branch,
  neither reached in the page. No source or host is added. `collectMedia` reads the store only,
  through `getDeckMedia`, which `deckMediaRef` confines to the deck's own root
  (`src/render/deckMedia.ts:26-49`). Task 8's e2e test guards `globIgnores`.
- **Failing closed: four findings.** The size limits bound memory, not work (2); the package's own
  SQL decides how much is read (3); names from a package index plain objects (7), and schema 11's
  JSON isn't type-checked (8); both of the last fail late, with internal text.
- **Injection: three findings.** Side names reach Anki's card templates raw (1, Critical); the
  regular expressions over Anki fields are exponential or quadratic (4); a kept media file keeps its
  extension whatever its bytes (9). Field values are fine: `valueToField` escapes through
  `markdownToHtml`, `escapeHtml`, `ttsToAnki` and `hanziGrid`, and `ankiMediaName` turns `<>"[]` into
  `_` (plan:3652), so the `[sound:…]` it writes unescaped is safe. Deck names and tags go into the
  collection as text, which Anki shows escaped (Phase 3 escaped them because Anki text is an HTML
  file; a package isn't). Maths' `\href` is the known Phase 3 row, no worse here.
- **Logging: one Minor.** No `console` call in any listing; warnings quote template and media names
  from a package unclipped (10).

### Every task's tier against AGENTS.md's Tier 1 line

| Task | Planned | Verdict | Why |
|---|---|---|---|
| 0 | 2 | right | a reader's cap, as Phase 3's were |
| 1 | 1 | right | new runtime dependencies |
| 2, 3 | 2 | right by the line | readers whose output the app sanitises; but they are a package's trust boundary, so findings 2, 3, 7 and 8 belong in their tests |
| 4 | 1 | right; its bookkeeping isn't | `html.ts`'s escaping; the "key" half of its reason is Task 5's (finding 5) |
| 5 | 2 | right, by the retro | uses `chooseAnkiKey` without changing it |
| 6 | 1 | right; its bookkeeping isn't | the templates and `ankiGuid` (finding 5) |
| 7 | 1 | right | the policy |
| 8 | 2 | **1** | finding 6 |
| 9 | 2 | right | reads the store and writes a file; the escaping it relies on is Task 6's |
| 10 | per step | step 1's scope is short | finding 5 |

### Findings

**1. Side names go into Anki's card templates unescaped: a name `validateDeck` accepts runs script in
Anki, and honest names break the card.**
- *Evidence:* `answerFormat` writes `{{#${side}}}`, `{{${side}}}` and `{{/${side}}}` raw (plan:3575-3580),
  `qfmt` is `{{${d.prompt}}}` (plan:3704) and `flds` take the side names as they are (plan:3712);
  only the label is escaped. A side name may hold `{ } < " = /` (`src/format/settings.ts:146-149`
  forbid only `: > , ; |`, tab, line breaks, and a leading `#`, `"` or `\`). Probe: a deck with sides
  `x` and `x}}<img src=x onerror=alert(1) y="` passes `validateDeck` with no issue; the plan's
  `writeApkg`, imported by `anki` 26.9.4, renders an answer holding `<img src=x onerror=alert(1)
  y="}}<div class="side">…`. An honest deck with sides `/ipa/` and `Say "it"`: Anki renames the fields
  to `ipa/` and `Say it` (its own field-name rule drops `:{}"` and a leading `#`, `/` or `^`), and
  both sides of the card show "Back template has a problem: Found '{{/ipa/}}', but expected
  '{{//ipa/}}'".
- *Why:* AGENTS.md's Tier 1 line names "the escaping … of HTML the app writes for another program
  to render (… the card templates they write)"; decks come from other people's repos, and S35 fails
  for any deck with such a side, while Task 9's read-back (through this app's own reader) can't see
  it. Review Focus 4 (plan:103) and the *No raw deck HTML* constraint (plan:88) cover field values
  only.
- *Fix (Task 6):* map each side to an Anki field name by Anki's own rule (drop `:{}"`, trim a leading
  `#`, `/`, `^` and spaces), refuse the export with a sentence when two sides map to one name or one
  to nothing, and use the mapped names in `flds`, `qfmt`, `afmt` and `req` (the label keeps
  `escapeHtml(side)`); a test that every `{{…}}` in the written templates names a field in `flds`
  and that the text outside them is the app's own markup, with hostile and slash names; and
  `make anki-check`'s `import` renders each card and fails on a template error or an `onerror`. Add
  templates to Review Focus 4 and *No raw deck HTML*.
- *Severity:* Critical. *Decision:* Dan (Critical); the fix belongs in Task 6's listing before it is
  built.

**2. The package limits bound memory, not work: a zip entry's declared size is trusted, and zstd
frames left out at the entry limit count toward nothing.**
- *Evidence:* `openPackage` passes `unzipSync` a filter on `originalSize` (plan:1238-1248). fflate
  inflates a kept entry's whole stream into a buffer of the declared size, dropping the rest. Probe:
  a 262,092-byte zip declaring 16 bytes held 256 MB; `unzipSync` returned 16 bytes after inflating
  all 256 MB (1.1 s; 64 and 128 MB took 0.3 and 0.5 s, linear). At about 1,000 to 1 that is about
  4 s per compressed MB: about 40 s for a 10 MB package, about 37 minutes within the 512 MB file cap.
  `unzstd` returns null at the entry limit before `unpacked +=` (plan:1267-1270), so a left-out
  frame's work is never counted. Probe: a 4,257-byte package of 40 zstd frames (RLE blocks, 4 bytes
  per 128 KB) under limits of 1 MB a file and 4 MB a package made the decoder produce 47,185,920
  bytes, 11.3 times the total, and `openPackage` returned with 40 warnings. At the real limits one
  4.1 KB frame forces 128 MB of decoding: a 10 MB package forces about 320 GB.
- *Why:* S71 (spec:625) says a zip bomb is refused with a sentence before anything is parsed, and
  Review Focus 1 (plan:100) promises never a frozen tab; the import runs on the main thread.
- *Fix (Task 2):* one budget for every decoded byte, kept or left out, refused past `totalBytes`; and
  no trust in a declared size: inflate each entry Task 2 keeps through fflate's `Inflate`, fed its
  compressed bytes in slices, counting output and refusing past the declared size or the entry
  limit (the filter then only lists names and sizes). Tests that count decoder output: a lying entry,
  and many frames over the entry limit, each refused with a sentence.
- *Severity:* Important. *Decision:* fix in the plan now.

**3. A package's own SQL decides what `readCollection` reads: its tables can be views or carry
generated columns.**
- *Evidence:* `readCollection` checks only that `notetypes` is a table (plan:1762), then reads
  `col`, `notes`, `cards`, `fields`, `templates` and `decks` by name (plan:1817-1883). Probe through
  the plan's `readCollection`: an 8,192-byte collection with `notes` and `cards` as recursive views
  gave 20,000 notes and 80,020,000 field characters (the counts are numbers in the view's SQL); a
  16,384-byte one with a generated `flds` column gave 50,000,010 characters from 10 rows.
  `PRAGMA trusted_schema = OFF` (SQLite 3.54.1) doesn't stop either; a recursive view with no bound
  would never return (by construction; not run).
- *Why:* the header's "a package has no cap on its notes (its 128 MB collection bounds them)"
  (plan:68) is false, worse than that item says; every cap Task 5 applies, Task 0's included, runs
  after the notes are in memory.
- *Fix (Task 3, `openCollection`):* before any other query, refuse ("not a database this app can
  read") unless every table the reader queries is `type = 'table'` in `sqlite_master`, no `view` or
  `trigger` exists, and `PRAGMA table_xinfo` shows no generated column (hidden 2 or 3) in them; a test
  with a view and one with a generated column.
- *Severity:* Important. *Decision:* fix in the plan now.

**4. Task 4's regular expressions over untrusted fields are exponential (`MEDIA_TAG`) and quadratic
(`stripHtml`, `SOUND_TAG`).**
- *Evidence:* `MEDIA_TAG`'s `(?:[^>]|"[^"]+?"|'[^']+?')+?` (plan:2172) has overlapping alternatives.
  Probe, on `<img` and n copies of `"a"` with no `src=`: n = 16, 18, 20, 22 took 0.6, 2.4, 9.1,
  36.5 ms, doubling for every 3 characters, so a field of about 130 characters takes hours.
  `stripHtml` (plan:2166), run on every imported field (plan:2209): 35,000, 70,000 and 140,000 `<`
  took 1.8, 10 and 37 s. `SOUND_TAG` (plan:2173): 0.04, 0.17, 0.73 s for 5,000, 10,000 and 20,000
  copies of `[sound:`, four times for each doubling.
- *Why:* someone else's deck freezes the tab during the preview; Phase 3's known row ("Task 4, the
  work bound") is `unescape` in `html.ts`, not these.
- *Fix (Task 4):* `MEDIA_TAG` with disjoint alternatives (`(?:[^>"']|"[^"]*"|'[^']*')`); `stripHtml`
  as one linear scan (or `<[^<>]*>`, with comments, `style` and `script` found by `indexOf`);
  `SOUND_TAG` as `\[sound:([^\][]+)\]`; a test that counts the work on a hostile field, as Phase 3
  bounds `unescape`.
- *Severity:* Important. *Decision:* fix in the plan now.

**5. R15 moved Tasks 4 and 6 to Tier 1, but their bookkeeping and the phase end still read Tier 2.**
- *Evidence:* the close messages of Tasks 4 and 6 say `Tier: 2`, with `Rounds:` lacking the
  checklist's six lines (plan:2420-2421, 3967-3968; Tasks 1 and 7 have them, plan:913-914,
  4138-4139); their review steps keep Tier 2's "at most one re-review, only if a fix changed
  behaviour beyond its finding" (plan:2408, 3955), where Tier 1 has one re-review (AGENTS.md:114),
  which the retro kept because it found more in 3 of 4. Task 10's tier line covers "Tasks 1 and 7's
  Tier 1 work" (plan:4999), and step 1's checklist (plan:5007) names the import path but not the
  export's HTML and templates. Global Constraints (plan:91) and Task 4's tier line (plan:1944) say
  Task 4 changes how a note type's key is chosen; Task 5 does that, through `chooseAnkiKey`.
- *Why:* the retro asked for Tasks 4 and 6's "Tier lines and review steps" in the same commit; a
  close that records Tier 2 drops the checklist, and finding 1 is the kind it exists for.
- *Fix:* Tasks 4 and 6's close messages `Tier: 1` with the six lines; their review steps "at most
  one re-review"; Task 10 names Tasks 4, 6 (and 8, finding 6) and adds `writeApkg`'s HTML and
  templates to step 1's checklist; Task 4's reason drops the key.
- *Severity:* Important (process). *Decision:* fix in the plan now.

**6. Task 8 is Tier 1.**
- *Evidence:* it exempts `.apkg` from Import's 10 MB cap (plan:4306-4307), so a file of up to 512 MB
  is read whole; it is the change through which a package's bytes first reach `studyHere` and
  `putImport`, up to 512 MB of media in one IndexedDB write (plan:4158); and its ruling decides which
  stored deck a package collides with (plan:4160-4164), the kind of change Phase 3's end council
  called borderline Tier 1 (R11). AGENTS.md's Tier 1 line covers "any change that stores … a
  learner's data on the device", and its table "could take the system down". The Docs table
  (AGENTS.md:246) asks a changed cap for a ruling on the Q&A page and S71's row; Task 8 logs a ruling
  for the one-deck name only and leaves S71's row as it is.
- *Fix:* Task 8 at Tier 1 (the checklist and one re-review); its close logs the 10 MB exemption as a
  ruling and updates S71's row with a package's limits.
- *Severity:* Important (process). *Decision:* fix in the plan now.

**7. `openPackage` looks a package's names up in fflate's plain object.**
- *Evidence:* `files[zipName]` (plan:1307) with names from the media map (plan:1351-1354). Probe
  through the plan's `openPackage`: a map `{"constructor": "a.png", "toString": "b.png"}` gave media
  whose bytes are `function Object` and `function toString`; a zip entry named `__proto__` made
  `files["7"]` the number 55; no warning either way. Downstream, `sniffMediaType`'s `subarray`
  throws, and Import shows internal text (the known Phase 3 row).
- *Fix (Task 2):* `Object.hasOwn(files, zipName)` and `ArrayBuffer.isView(data)` (not `instanceof`,
  for the jsdom realm), else "lists but does not hold"; a test.
- *Severity:* Minor. *Decision:* fix in the plan now.

**8. Schema 11's JSON note types aren't type-checked, and an array name passes the 200-character
cap.**
- *Evidence:* `readJson` casts `col.models` and reads `m.name`, `f.name` and `t.qfmt` as they are
  (plan:1817-1834). Probe: a note type name and a field name given as one-element arrays of 10,000
  characters come out of the plan's `readCollection` as arrays, and `longName` passes them (its
  `name.length` is 1; `src/format/settings.ts:31`); as a deck name or key each is 10,000 characters.
- *Fix (Task 3):* refuse a non-string name, field or template as a damaged collection (or take each
  through `text()`); a test.
- *Severity:* Minor. *Decision:* fix in the plan now.

**9. A kept media file keeps its extension whatever its bytes.**
- *Evidence:* the allowlist is checked by content (`src/store/media.ts:25-41`), and `safeMediaName`
  (plan:2876-2878) and `ankiMediaName` (plan:3644-3653) keep any extension. A package's `page.html`
  whose bytes open with `<svg` and hold a `<script>` is kept as `media/page.html` and written to Anki
  as `page.html`. In the app it is safe (an SVG shows from a `data:` URL in an `img`), but Anki's media
  server, and a Pages site once Phase 7 commits the file (one origin per account, council S1), serve
  it by its extension, as HTML.
- *Fix (Tasks 5 and 6):* give a kept file the extension of its sniffed type when they differ
  (`page.html` becomes `page.svg`); a test.
- *Severity:* Minor. *Decision:* the phase-end list (or with Phase 7's save).

**10. Names from a package reach warnings and stored paths unbounded.**
- *Evidence:* template names (plan:3001, 3004) and media names (plan:1304, 1310, 3010, 3013) are
  quoted unclipped, unlike every other name an issue repeats (`clip`, `src/format/validate.ts:17-21`);
  a media name has no length cap, so its whole length becomes a stored media key.
- *Fix (Tasks 2 and 5):* `clip` them in warnings; cap a media name's stem in `safeMediaName` (200
  characters, as other names).
- *Severity:* Minor. *Decision:* fix in the plan now.

**11. A note's identity is its deck's name and key, which someone else's deck can share.**
- *Evidence:* `ankiGuid(deckName, key)` and `ankiId('notetype\u001f' + name)` (plan:3529-3543); Anki
  updates a note when both match and `mod` is newer. A deck from another repo named like one of
  Dan's, with the same keys, exported later, replaces his notes and their Anki edits.
- *Fix:* say so in the Export hint, or seed with the deck's own id; the second changes the spec's
  identity rule.
- *Severity:* Minor. *Decision:* Dan (or Later).

**12. The test-only zstd encoder is a WebAssembly dev dependency the tests don't need.**
- *Evidence:* `@hpcc-js/wasm-zstd` (and `@types/emscripten`) runs on Dan's machine and in CI's
  tests and e2e. A frame of raw or RLE blocks with no content size is about ten lines, and fzstd
  decodes it (finding 2's probe); RLE frames are also the bombs Task 2's limit tests need. Anki's real
  compressed frames are checked by `apkg-real.test.ts` under `make anki-check`.
- *Fix (Tasks 1 and 2):* write frames in `apkg-builder.ts`; drop the package from Task 1's second
  `make add`.
- *Severity:* Minor. *Decision:* fix in the plan now (optional; the simplicity lens may weigh it).


## Simplicity

## Phase 4 start council: simplicity

**Read:** the brief; `AGENTS.md`; the whole Phase 4 plan (header, Global Constraints, Review Focus,
*Checked while planning*, *Calls this plan makes*, Tasks 0–10); the Phase 3 retro, end council
(simplicity in full, Decisions), Q&A R1–R15 and phase-end list; the Phase 4 Q&A page and implementer
contract; the spec's Phase 4 parts, *Spreadsheets*, *Deck repos* and S70/S71; `docs/deck-format.md`
(*Importing a file*), `docs/architecture.md`'s `src/convert` block; `src/convert/{import,paths,html}.ts`,
`src/format/settings.ts`, `src/ui/library/refresh.ts`, `src/ui/import-export/exportFormats.ts`,
`src/architecture.test.ts`, the `Makefile`. **Ran,** in a scratch clone of `phase-4` (f2ccf63) with its own
`node_modules` (`fzstd` 0.1.1 added there only), the repo untouched: the plan's `mediaPaths` listing
against `distinctPaths`, counting set lookups; `parseDeck` on a 2 MB repo deck as the Library's refresh
calls it; a hand-written zstd frame writer against fzstd's `Decompress` and against libzstd (uv's
`zstandard` 0.23.0); a scan of 227 tracked files for literal invisible characters; line counts of the
plan. Nothing is left running.

**Counts:** Critical 0 · Important 3 · Minor 5. Then a list of what was weighed and kept.

**Short names below:** "plan" is `docs/superpowers/plans/2026-11-30-flashcards-phase-4.md` at f2ccf63;
"retro" is `…-phase-3-retro.md`; "Phase 3 plan" is `…-phase-3.md`; "spec" is
`docs/superpowers/specs/2026-11-30-flashcards-design.md`; "the contract" is
`.superpowers/sdd/2026-11-30-flashcards-phase-4/implementer-contract.md` (git-ignored).

**Is the plan a transcript of the program?** Yes, by design: 3,829 of its 5,041 lines are code blocks,
about 3,400 of them the program and its tests, which AGENTS.md's "full code in every step" asks for and
Phase 3's retro says to review as code. Cut what isn't program: about 450 lines of per-task boilerplate
(finding 3).

### 1. Three new "-2 on a clash" loops, each quadratic, where Phase 3 made `distinctPaths` linear. Important.

- **Claim:** "a taken name gets -2, -3, …" has one linear home, `distinctPaths`
  (`src/convert/paths.ts:21`, made linear in Phase 3's Task 5a, its review I3). Phase 4 writes it three
  more times, each a probe loop from 2: `mediaPaths` (plan:2880–2893), `deckPath` (plan:3042–3053), and
  `writeApkg`'s `MediaFiles.add` (plan:3620–3642, a linear `find` inside the loop, so worse).
- **Evidence (probe, counting work):** media names Anki allows that differ only in symbols
  (`a←↑.png`, `a←→.png`, …) all clean to `a__.png`. The listing's `mediaPaths` made 500,500 set lookups
  for 1,000 names, 8,002,000 for 4,000 and 128,008,000 for 16,000: n(n+1)/2. A legacy package of 64,000
  such empty media files is 5,892,030 bytes and costs 2,048,032,000 lookups, inside every cap, since
  `readApkg` names all of a package's media (plan:2840) before `checkCaps`. `distinctPaths` over the same
  names, with `ignoreCase`, gave the identical list. `deckPath` has the same shape over decks (Anki deck
  names `A!`, `a?` … fold to one `fileBase`), and packages have no deck cap.
- **Why it matters:** the retro's hostile-input checklist ("any step worse than linear"); Phase 3 rated
  every such file Important. And it's one rule with four copies.
- **Fix (plan):** Task 5: `mediaPaths` and the deck paths call `distinctPaths` (`ignoreCase: true`, as
  Export's names do); deck paths are made once for all groups, then numbered. Task 6: `MediaFiles` keys a
  `Map` by name, using the file's `fnv1a64` (already in `apkg-write.ts`) for "same bytes". Pin one with a
  test that counts lookups, as Task 5a's did.
- **Decision:** fix in the plan now (Tasks 5 and 6).

### 2. Import's caps are opt-in per call, and the Library's refresh, which reads untrusted repos, passes none. Important (known row, worse).

- **Claim:** the caps are a `ReadLimits` object that each caller spells out. Task 0 spells the full set
  twice (`readAny`, `readXlsx`; plan:281, 287). `refresh.ts:197` calls `parseDeck(read.text, file.path)`
  with none, then stores the parsed deck (`putDeck`, `refresh.ts:217`). The paste (`LibraryPage.tsx:195`,
  `:210`) is the same.
- **Evidence (probe):** a 2,000,000-byte public-repo deck (64 side names of 200 characters, then short
  rows) reads as 262,277 cards and 16,785,728 value keys, holding 3,357,145,600 characters of side
  names. `JSON.stringify` of that deck throws `RangeError: Invalid string length`, and the refresh then
  writes it to IndexedDB. The known row (Phase 3 plan:5926, Minor) speaks of a 50,000-line cap only. Its
  "the side cap now holds in the readers for both" is also untrue for the Library: `tooManySides` returns
  null without `maxSides` (`src/format/settings.ts:19–21`).
- **Why it matters:** the record names-times-cards blows up is the one a hostile public repo reaches with
  no click past "Refresh". Task 0 builds the right check in the right place (the readers), and then only
  Import turns it on.
- **Fix (plan, Task 0):** one `IMPORT_LIMITS: ReadLimits` in `src/convert/limits.ts`. `readAny`,
  `readXlsx`, the refresh and the paste all pass it, and a deck over a cap is skipped with its reason,
  as any unreadable file is. The refresh line changes what the Library stores, so that part is Tier 1
  (the security lens to confirm). Either Task 0 goes to Tier 1, or the refresh line is its own Tier 1 step.
- **Decision:** fix in the plan now (Task 0), logged as a ruling (the Library skips a repo deck past
  Import's caps). Raise the known row to Important.

### 3. The per-task boilerplate restates AGENTS.md, has already drifted, and pre-writes commit bodies the contract makes verbatim. Important.

- **Claim:** each task carries its own close template, `git add`/`commit`/`log` block and a pre-written
  commit body. That is about 452 lines: close templates 140, bodies 214, git blocks 68, one-liners 30.
  They copy `docs/agents/close-task.txt`, *Commits* and each task's own **Files** list.
- **Evidence:**
  - R15 moved Tasks 4 and 6 to Tier 1, but their close templates still say `Tier: 2`, with `Rounds:`
    lacking the security checklist's lines (plan:2420, :3967).
  - Task 10 still says "the final review covers Tasks 1 and 7's Tier 1 work" (plan:4999).
  - Global Constraints quotes AGENTS.md's whole Tier 1 line (plan:91). Phases 5 and 6 hold such quotes,
    already stale (retro:149).
  - The contract makes each body "verbatim" (the contract:3–4). The retro's lesson is "Write
    the body from `git diff --cached`" (retro:267–269). A body written a phase ahead is a message written
    without the diff, which is how 48ef600's false record happened.
- **Why it matters:** a Task 4 or 6 close that follows its template writes a false `Tier:` and `Rounds:`,
  and the retro counts tiers from closing commits.
- **Fix (plan):**
  - Each task's close becomes one line: "Close by `docs/agents/close-task.txt`, Tier N; stage the
    **Files** list and the plan." Drop the git blocks.
  - Keep each commit's subject and its "failed first with" line. The contract says to write the body from
    `git diff --cached`.
  - Global Constraints names each task's tier and why, pointing to AGENTS.md rather than quoting it.
  - Task 10 names Tasks 1, 4, 6 and 7.
- **Saves:** about 400 lines, and the two drifted templates.
- **Decision:** fix in the plan now.

### 4. The Docs table: the deck-format row rewrite, its two spec edits, and the import-cap row, which contradicts it. Minor.

- **Claim:** the retro's deck-format row (retro:329) puts the spec's *Deck files* "only when a decision
  changes, as one clause". But the import-cap row R15 already added (`AGENTS.md:246`) requires each cap
  in its comment, `deck-format.md`, `architecture.md`'s `limits.ts` lines, the spec's *Spreadsheets*
  sentence and S71's row. A cap is "how Import reads a file", so both rows would apply and disagree.
- **Evidence:**
  - Task 0 follows the cap row and writes "100,000,000" into `limits.ts`, `deck-format.md`, the spec's
    *Spreadsheets*, S71 and `architecture.md` twice (plan:299–319). Then come Task 8's *Versions* line,
    the Q&A ruling and the CHANGELOG. The plan names the number on 17 lines.
  - `src/architecture.test.ts:2` calls that doc "a map of the code, not a second copy of it".
  - `APKG_LIMITS` lives in `apkg-package.ts` (plan:1213), not the row's `limits.ts`.
  - The two spec copies end council simplicity 1 named are still there. The Library bullet's skip
    (spec:239–244) still leads with CSV, which R12 reversed in the code (`refresh.ts:61`) and in
    `deck-format.md:512`. The R9 paragraph is spec:511–518.
- **Fix:**
  - Take the retro's deck-format row word for word.
  - Narrow the cap row to: "its constant's comment in `src/convert/limits.ts` (where every cap a reader
    keeps lives, `APKG_LIMITS` included), `docs/deck-format.md`'s *Importing a file*, and a ruling on the
    phase's Q&A page; the spec's *Spreadsheets*, S71's row and `docs/architecture.md` name Import's caps
    without their numbers."
  - Spec edits: the Library bullet's skip becomes one clause pointing to *Spreadsheets* (S70; Dan's item
    2). The R9 paragraph becomes "read as Anki's text only by R9's rule (`docs/deck-format.md`,
    *Importing a file*)". The *Spreadsheets* cap list and S71's outcome become "within Import's caps
    (`docs/deck-format.md`, *Importing a file*)".
  - Task 0's and Task 8's spec edits then shrink to S71's status.
- **Decision:** a ruling at the phase start, decided without Dan and logged. It removes copies and no
  guard. Docs only, Tier 3, in the re-plan commit.

### 5. Take the invisible-character check, as one test, after the `ref.ts` rows. Minor.

- **Claim:** the escape rule is broken by the very tools that copy it, and only a check can hold it.
- **Evidence:**
  - Phase 4's own contract shows the rule's examples as the literal characters U+FEFF, U+E000 and U+00A0
    where it means the six-character escapes (the contract:86). It also cites "the plan's
    Global Constraints", which no longer hold the rule.
  - A scan of every tracked file under `src`, `e2e`, `build`, `scripts`, `docs` and `.github` finds only
    `src/github/ref.ts:54` and `src/github/ref.test.ts:80`, `:85` and `:87`. The open row (Phase 3
    plan:5967) names `:54` and `:80` only.
  - Task 4 is about to write two tables of `\u` escapes (plan:2295–2298).
- **Fix:** take it, as a Vitest test rather than a `make lint` step: about 20 lines, no new script, and it
  runs in `make check` and CI. It reads those folders and fails on a literal U+00AD, U+061C, U+180E,
  U+200B–U+200F, U+202A–U+202E, U+2060–U+2069, U+FEFF or a private-use character. It goes in a small
  Tier 1 task before Task 1, with the four `ref` lines written as escapes. It only tightens. Pay for the
  task with finding 7's cut, and finding 3's lines.
- **Decision:** fix in the plan now (a new Task 0b, Tier 1).

### 6. Task 5 writes the side cap a fourth way, and counts sides differently from its own names cap. Minor (known row; this plan should take it).

- **Claim:** `checkCaps` words its own side-cap sentence (plan:2928). That joins `tooManySides`
  (`settings.ts:21`), `anki-text.ts:195` and `import.ts:108`. It checks a note type's fields only
  (`> 64`), while its names-times-cards line adds `Anki ID` and `Tags` (plan:2940).
- **Evidence:** a 64-field note type whose notes carry tags passes `checkCaps`. Every field is converted,
  and then the deck of 65 sides is refused by `readImport`'s backstop (`import.ts:106–108`), after the
  work the cap was meant to save. Task 9's read-back (`readApkg`, no backstop) gets the 65-side deck.
  End council simplicity 4 asked step 5 to have `readApkg` pass the shared limit; it didn't.
- **Fix (plan):**
  - Task 5's `checkCaps` calls `tooManySides(name, fields.length + 2, IMPORT_LIMITS)`.
  - Task 0, which already edits `anki-text.ts` and `import.ts`, takes simplicity 4's first item:
    `readAnkiText` passes `maxSides` to `deckFromRows`, and the backstop calls `tooManySides`.
  - One sentence instead of four.
- **Decision:** fix in the plan now (Tasks 0 and 5); mark the row taken.

### 7. Drop `@hpcc-js/wasm-zstd`: 19 lines write every zstd frame the tests need. Minor.

- **Claim:** the test-only WebAssembly encoder (plan:9, :580, :949, :992–1004) is only there for
  fixtures. A frame of raw and RLE blocks with no content size is valid zstd, and it is also how a test
  makes a bomb.
- **Evidence (probe):**
  - A 19-line `zstdFrame` round-trips through fzstd's `decompress` and its streaming `Decompress` (as
    `openPackage` uses it) for 30 bytes, an empty input and 300 KB of mixed data.
  - libzstd 1.5.6 reads the same frame (content size unknown, window 128 KB), as Anki's frames are.
  - 512 MB of zeros becomes a 16,390-byte frame, which the 128 MB streaming limit stops.
- **Why it matters:** it is one dependency fewer, and a WebAssembly blob fewer running in tests,
  Playwright and CI, through `make add` and Dependabot. `buildPackage` turns synchronous. Real compressed
  blocks are still met by `make anki-check` on Anki's own exports (Tasks 1 and 5).
- **Fix (plan):** Task 1 drops the pin and the dependency from the supply check's expected list. Task 2's
  builder gets `zstdFrame` in place of `zstdCompress`. Optionally, Task 2 adds one short compressed frame
  from Anki's export as a hex vector, as Task 1 does with the media map.
- **Decision:** fix in the plan now.

### 8. Small rules kept twice, and barrel exports nobody imports. Minor.

- **"Is this a local media file":** Task 4 (plan:2193) and Task 9 (plan:4789) each define a `SCHEME`
  regex, beside R8's `isMediaPath` in `exportTarget` (`src/convert/html.ts:52–70`).
  - So `collectMedia` packs a `../x.png` that `markdownToHtml` then drops from every field.
  - Fix: export `isMediaPath` and use it in both.
- **Export's file stem (R3):** Task 9 writes `exportNames`' rule out again (plan:4839–4843, "written out
  here because exportFormats.ts imports this module").
  - Fix: an `exportStem(path, deckName)` in `src/convert/paths.ts`, used by both.
- **`.apkg` by name:** `/\.apkg$/i` appears twice in `import.ts` (plan:4300, :4307), beside
  `IMPORT_EXTENSIONS`. This is the known format-list row, made worse.
  - Fix: one `isPackage(name)`.
- **The barrel:** Tasks 8 and 9 export `readApkgImport`, `ankiGuid` and `ApkgExport` (plan:4315, :4673),
  which nothing outside `src/convert` imports. This is the known S-M5 row (Phase 3 plan:5948), made worse.
  `src/architecture.test.ts` then makes each a doc line.
  - Fix: export only `readApkg`, `writeApkg` and `cardTypeName`.
- **Decision:** fix in the plan now (Tasks 4, 8, 9).

### Weighed and kept

- **The own `.xlsx` writer** (end council simplicity 3) stays Later. It is Phase 3 work, it waits on Dan's
  Excel and Numbers check, which hasn't happened, and the retro says to re-plan by cutting.
- **The card type picker** (Task 9) is the largest cut that touches no scenario, about 210 plan lines
  (`ApkgCardTypes`, its test, `ExportOption.Settings`). It stays: it answers Dan's own words (spec Q&A
  9a; council G4). Deferring it would be Dan's call.
- **Fold Task 7 into Task 8,** dropping `e2e/wasm.spec.ts`, only if the security lens puts Task 8 at
  Tier 1: Task 8's e2e already imports a package in the built page under the real policy.
- **Kept, too small to pay for the churn:** the monthly workflow's YAML test; the `legacy1`/`legacy2`
  split; `@types/sql.js`.


## Decisions

Each claim was checked before any decision (25 Critical and Important claims and three automated
findings on the listings, run in scratch copies): 24 hold, 1 holds in part (automated 1's undercount is
real but tiny; its prototype half holds). One finding is worse than stated: a 5 KB package naming one
4 KB zstd frame 40 times forces 5.4 GB of decoding. Reliability 2 holds on `main` too: `htmlToMarkdown`'s
`[sound:` pass (`src/convert/html.ts:201`, and the `\[…\]`, `\(…\)` passes at 199–200) is quadratic, and
a 280 KB Anki-text file within every Phase 3 cap takes 16 s through `readImport` (escaped from Phase 3's
Task 4, Tier 2, found by this council). The Critical went to Dan (Phase 4 Q&A, item 2: "Map, and
record"). The rest are decided without Dan, fully vibed; new and changed caps are rulings on the Phase 4
Q&A page.

| Problem (findings) | Severity | Decision |
|---|---|---|
| D1 Card templates (security 1, automated 3) | Critical | Dan, item 2: Task 6 maps each side to a field name by Anki's own rule and uses only mapped names in `flds`, `qfmt`, `afmt`, `req`; the note type's CSS holds a JSON record (`*/` escaped) of the real side names, the key and the source deck; Export refuses with a sentence when two sides map to one name or one to nothing; tests and `make anki-check` render every card and fail on a template error or `onerror`. |
| D2 Round trips through Anki (goal 1, reliability 10) | Important | Fix in the plan, from Dan's item 2: Task 5 reads the record and keys by its key when every named side is a field and the joined values are non-empty and unique, else `chooseAnkiKey`; Task 8 matches a package's deck to the deck the record names (exact id) before R13's name matching. S37's sample keys on `Hanzi,Pinyin` with a second 行. |
| D3 Regexes over fields (reliability 1, 2; security 4; automated 2) | Important | Fix: a new Task 0a (Tier 1, `html.ts`) makes `htmlToMarkdown`'s three pre-passes linear on `main`'s code first, with tests that count work; Task 4's `MEDIA_TAG`, `stripHtml` and `SOUND_TAG` become linear scans, with tests on hostile fields. |
| D4 Decompression work (reliability 3, security 2, automated 1) | Important | Fix in Task 2: one budget for every byte decoded, kept, left out, or decoded again for a repeated name; inflate streamed and stopped past the declared size; zstd frames checked against the budget before decoding; the repeated-name bomb in the tests. |
| D5 Names indexing plain objects (security 7, automated 1) | Minor | Fix in Task 2: a `Map` or `Object.hasOwn` for every lookup by a name from the package. |
| D6 The collection's shape (reliability 4, security 3) | Important | Fix in Task 3: refuse a collection whose tables are views, or that holds triggers or generated columns, from `sqlite_master` before any read. |
| D7 Caps before the heavy work (reliability 5, 6, 7, 9's media order) | Important | Fix in Tasks 3 and 5: count, cap, then read; new caps (rulings): notes per package, entries in the media map, warnings kept (the rest counted, no spread), and media bytes handed to decks counted per copy against the unpack budget; media decompressed only after the caps, and only files a deck names. |
| D8 Clash numbering (reliability 8, simplicity 1) | Important | Fix in Tasks 5 and 6: `distinctPaths` or a `Map`, with a test that counts work. |
| D9 A phone's memory (reliability 9) | Important | Fix the copies (Task 3: `PRAGMA writable_schema = RESET` for schema 18; Task 5: the file's buffer released before `readCollection`); ruling: the package cap is 256 MB until Dan's phone check shows 512 MB holds (it fails closed, with a sentence). |
| D10 The Library's refresh applies no Import cap (simplicity 2; worse than Phase 3's Minor row) | Important | Fix in Task 0 (Tier 1: it changes what the Library stores): one limits object in `limits.ts` that Import, the refresh and the paste all pass, with Task 0's names-times-cards cap in it. |
| D11 S35's check asserts too little (goal 2) | Important | Fix in Task 6: `make anki-check` asserts sides, card types and tags against the package, and that a card's Anki progress survives the second import. |
| D12 A package's media left out of "Download for your repo" (goal 3) | Important | Fix in Task 8 (ruling): a package with media downloads one `.zip` of its deck files and their `media/` folders (`fflate`, already a dependency); one deck with no media stays one file. Phase 3's iOS download row may close with it. |
| D13 Tier bookkeeping (security 5, 6; simplicity 3) | Important | Fix: Tasks 0, 0a, 1, 4, 5, 6, 7 and 8 are Tier 1 (5 reads the record that decides a card's key; 8 skips the 10 MB file cap and first stores a package's media); their close lines carry Tier 1 and the six checklist lines, and Task 10's final review lists them. Pre-written commit bodies go: each close points at `docs/agents/close-task.txt` and is written from `git diff --cached` (the retro). |
| D14 The listing run (R1–R4, C1) | Important (R3), else Minor | Fix: Task 7's CI grep looks for `&#39;wasm-unsafe-eval&#39;;` (Vite's entity); Vitest's wording in Tasks 0, 7, 8; Task 8's counts before the code; Task 8's indentation. |
| Security Minors (2–6 of its Minor list) | Minor | Fix in the plan now where the lens says so; its "with Phase 7's save" row to the phase-end list; its "Dan (or Later)" row to Later. |
| Reliability 11–14 | Minor | Fix in the plan: `loadSqlJs` forgets a failed start; `readCollection`'s errors kept inside its try; `writeApkg` in one transaction; a cap on media name length (with `MAX_NAME_CHARS`). |
| Simplicity 4 (the Docs table's deck-format row and spec edits) | Minor | Later, for Dan's eye: trimming where the spec restates a rule changes a process rule he approved; the import-cap row's contradiction is fixed by naming `deck-format.md` as the rule's one full statement. |
| Simplicity 5 (invisible characters) | Minor | Fix in Task 0a: escape the literal invisible characters at `src/github/ref.ts:54` and `ref.test.ts:80, 85, 87`, then one test that fails on any literal invisible or bidi character in `src/`, `e2e/`, `build/`. |
| Simplicity 6, 8 | Minor | Fix in the plan where Tasks 5 and 9 touch them (one side-cap rule from the limits object; unused barrel exports dropped). |
| Simplicity 7 (`@hpcc-js/wasm-zstd`) | Minor | Cut: a 19-line zstd frame writer in the tests replaces the test dependency. |
| Goal 4, 5, 6, 9, 12 | Minor | Fix in the plan: the Library names a repo's `.apkg` as skipped, with what to do (as R12); a warning when Anki's templates set speech; the cloze warning says the answers show on the front; missing media summarised in one note; S71's row names the package caps. |
| Goal 7 | Minor | Task 4's ruling weighs a maths fallback (`$x^{y}$`) where Unicode has no form. |
| Goal 8 | Minor | Later: chemistry LaTeX tags and `\ce{}` (needs mhchem; a new dependency). |
| Goal 10 | Minor | The phase end's checks add a real shared deck and Dan's phone (waiting on Dan). |
| Goal 11 | Minor | Later: the own `.xlsx` writer, after Dan's Excel and Numbers check. |
