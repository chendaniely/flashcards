# Phase 3 end council

Four read-only reviewers on the whole `phase-3` branch (main's 975a5f7 to f530239, after the final
review's fix wave), one per lens, all on the most capable model. Their reports are committed here
before anyone acts on them; paths are repo-relative, and probes lived in a scratch folder outside
the repo. Decisions on each finding follow at the end, once each claim is checked.


## Goal fit and scenarios

## Phase 3 end council: goal

**Read:** `AGENTS.md`; the spec (Intent, *Deck files*, *Deck repos*, *The editor, import and export*,
*Constraints*, the scenario table, Revisions); the Phase 3 plan (Global Constraints, Review Focus, every
**Built differently** note, the Run notes, the Phase-end list); the Phase 3 Q&A page (items 1–3, R1–R11,
*Waiting on Dan*); the start council and its Decisions; the final review's two reports, the fix wave's brief
and its re-review; the kickoff Q&A (Q&A 1, 9, 9a, D1, D2); `docs/deck-format.md`, `docs/architecture.md`,
`README.md`; and the code Dan's week goes through: `src/ui/import-export/` (the panels, `importActions.ts`,
`exportFormats.ts`), `src/convert/` (`import.ts`, `xlsx.ts`, `anki-text.ts`, `paths.ts`),
`src/ui/library/refresh.ts`, `src/ui/guide/GuidePage.tsx`.

**Ran,** in a scratch copy of `f530239` with its own `node_modules` (nothing written to the repo but this
file; nothing left running):
- unit probes (Vitest, node environment, the store on fake IndexedDB) walking each journey below through
  `readImport`, `exportedFrom`, `studyHere` and `EXPORT_OPTIONS`;
- the app's own `.xlsx` of each of three recipe decks (HSK, named reactions, the wrangling Rosetta),
  re-saved by headless LibreOffice as `.xlsx` and as CSV, then read back through `readImport`.

### Dan's week, walked

- **The Chinese deck, Excel to phone.** A repo deck `hsk1/ch3.txt` (key `Hanzi,Pinyin`, `tts` zh-CN,
  three directions) exports as `ch3.xlsx`; re-imported, it is kept as `ch3.txt`, `exportedFrom` finds
  `hsk1/ch3.txt`, "Download for your repo" preselects Table and names the file `ch3.txt`, and the status says
  to commit it as `hsk1/ch3.txt` in its repo, in place of the one there. Committed and refreshed, it is the
  same deck id on the phone. The loop exists end to end, and it holds through a third-party save: each
  recipe's `.xlsx`, re-saved by LibreOffice, reads back as the same deck, key, speech, directions and name
  included.
- **The chemistry deck.** `chem/named-reactions.md` exported as CSV, `.xlsx` or Anki text comes back as
  `named-reactions.txt`, still matched to the repo's `.md`, with Blocks preselected for the download. Anki
  text names the one value that won't come back (card 5's Conditions), as R7 promises.
- **Anki in and out.** Anki's own one-deck export reads, `[sound:]` files warned about; the app's Anki text
  needs a note type made by hand in Anki, and the hint says so (card types wait for Phase 4's `.apkg`).
- **Statuses.** S29, S30, S32, S70 and S71 read true against the code and the proofs; S31's `verified` rests on
  `make anki-check`, as R5 says. S28 is the one I'd qualify (6).
- **Rulings.** R1–R11 are the agent's to make: each is a cost, routing or naming rule, and none changes one of
  Dan's decisions or a scenario's outcome. Two things are his: the order of the advice his item 2 chose (4),
  now that its first route is known to drop the settings; and, as already listed, `make anki-check`'s sandbox.

### Findings

1. **A numbered file name loses its repo deck: re-importing makes a silent second copy, and the download is
   named to be a new deck.**
   - **Evidence:** `src/ui/import-export/importActions.ts:70`, `:82-91`: `exportedFrom` needs the import's
     folded stem to equal the repo file's. Two ordinary ways give the file a number:
     - Export numbers a repeated stem in one export (`exportNames`, `exportFormats.ts`, through
       `distinctPaths`). Probe: repo decks `hsk1/lesson-01.txt` ("HSK 1 · lesson 1") and
       `hsk2/lesson-01.txt` ("HSK 2 · lesson 1") export together as `lesson-01.xlsx` and `lesson-01-2.xlsx`.
       The first re-imports as `exists` (Replace offered). The second is kept as `lesson-01-2.txt`, matches
       nothing, and `studyHere` answers `studied`: a second deck of that name, which Review deals beside the
       repo's.
     - A browser numbers a second download of the same name (Chrome: `lesson-01 (1).xlsx`, which the app
       already warns about for its own downloads, `ImportPanel.tsx:38-53`). Probe: that file is kept as
       `lesson-01-1.txt`, `exportedFrom` finds none. Exporting the same chapter again next week, the first
       copy still in Downloads, does this.
     - In both cases "Download for your repo" names the file `lesson-01-2.txt` or `lesson-01-1.txt`, and the
       status says only "Commit it to your deck repo": committed, it is a second deck on every device.
   - **Why it matters:** per-level folders with the same chapter names (`hsk1/lesson-01`, `hsk2/lesson-01`)
     are the natural layout for a textbook, and re-exporting a chapter is the weekly loop. This is the
     duplication R3 was made to remove (a copy Review deals too, progress split), and the spec's promise
     that "a deck exported, edited in a spreadsheet and imported again keeps its progress"
     (*Deck files › Spreadsheets*) fails without a word. P-I3's planned fix matches *local* decks; it doesn't
     reach this. The deck name, which Export keeps in the file, already tells the decks apart.
   - **Fix:** when no repo deck has the import's stem, `exportedFrom` takes the one repo deck whose deck name
     is the import's (exactly one, as now). Don't strip a trailing `-N` from stems: `lesson-01` ends in one.
     P-I3's local match should do the same. Tests for both probes, and a scenario row for the main loop
     ("a repo deck exported, as the second file of an export or a second download, edited and imported:
     Replace is offered for that deck, and the download is named as its repo file").
   - **Severity:** Important. **Decision:** fix now, in step 4's Tier 1 wave with P-I3 (it decides which
     stored deck an import replaces).

2. **"Download for your repo" says nothing when an edit changes card keys, and Replace says so only from
   this device's log.**
   - **Evidence:** probe on the HSK deck (key `Hanzi,Pinyin`), one review of 你好 · nǐ hǎo kept: fixing that
     pinyin in the workbook, "Study on this device" asks with "the progress of 1 card ("你好 · nǐ hǎo")
     matches no card…"; the download (`ImportPanel.tsx:90-117`) builds `ch3.txt` with no note, and its status
     says "in place of the one there" (`:43`); committed and refreshed, `unmatchedHistory` is 1. And
     `progressNotes` (`importActions.ts:104-113`) reads only this device's log, so on the laptop, where Dan
     edits but studies little, even Replace stays quiet.
   - **Why it matters:** the Guide recommends a key of `Hanzi,Pinyin`, so a pinyin fix, the commonest Excel
     edit of a photo prompt's deck, is a key change. The spec accepts that it starts the card over, and the
     phone's Library says so afterwards ("History for N cards no longer matches"), so nothing is lost
     unseen; but the page that holds both versions could say it before the commit.
   - **Fix:** compare the matched deck's card keys with the new deck's (no log needed) and name the keys that
     go, beside both buttons: "the keys of 3 cards change (…): their progress, on this or any device, starts
     over." Tier 2.
   - **Severity:** Minor. **Decision:** phase-end list, or with finding 1 since it touches the same files.

3. **Anki in: Dan's own note types arrive as "Field 1 … Field N", with no word on how to name them.**
   - **Evidence:** `src/convert/anki-text.ts:235`: Anki's text export carries no field names, so only the stock
     note types get names. Probe: a custom "Chinese (Hanzi)" note type reads as sides `Field 1`–`Field 4`, key
     `Field 2`, one direction `Field 1 → the rest`; the only warning is the missing sounds.
     `docs/deck-format.md` documents it; the preview doesn't.
   - **Why it matters:** Dan's Chinese decks in Anki use their own note type. Renaming a side after studying
     starts the directions that use it over (spec, *What a direction's history is tied to*), so the names
     must come before the first study, and the one route (export as `.xlsx`, rename the first row, import
     that) appears nowhere.
   - **Fix:** when any side is `Field N`, the preview warns: "Anki's text export doesn't name fields. To name
     these sides, export this deck as .xlsx, rename its first row, and import that before studying it; a
     .apkg (Phase 4) brings the names." Tier 2.
   - **Severity:** Minor. **Decision:** phase-end list.

4. **The Library's advice for a repo `.xlsx` leads with the route that drops the deck's settings.**
   - **Evidence:** `src/ui/library/refresh.ts:59-60` (`WORKBOOK_SKIPPED`): "Save it as CSV UTF-8 and commit
     that, though only its cards sheet is saved, so its settings … are lost; or open it on the Import / Export
     page…". Probe: LibreOffice's CSV of the HSK workbook reads as key `English`, no `tts`, the file's name
     for the deck, one direction; the chemistry deck's `Tags` becomes a studied side.
   - **Why it matters:** every workbook made the Guide's way has a `settings` sheet, so the first advice always
     loses the key, the speech, the directions and the name; the warning is honest, but the order recommends
     the lossy path. The order is Dan's item 2 as he chose it, and S70's expected outcome quotes it.
   - **Fix:** lead with Import's download, CSV second with its caveat.
   - **Severity:** Minor. **Decision:** Dan (attended), or a logged ruling under the vibed mode; it rewords
     his item 2 and S70.

5. **Step 1's commit says three wordings were fixed that weren't, so they are on no list.**
   - **Evidence:** 48ef600's body: "its three Minor wordings are fixed in this commit (deck-format's version 3
     key line, the spec's Revisions credit for 'save to a repo', R11's cost if wrong)". The commit changes only
     the plan and the Q&A page. Still there:
     - N1: `docs/deck-format.md:581`, "(named twice, it still reads as written)", false for
       `Hanzi,Hanzi,Hanzi,Pinyin,Pinyin` (the re-review's probe);
     - N2: spec `:724-725` credits the start council, "decided without Dan", with "Import's 'save to a repo'
       moves to Phase 7", which Dan's phase 2 item 3 decided;
     - N3: R11's "If wrong" leaves out its real cost: a one-deck Anki export imported again under another file
       name is a second copy.
   - **Why it matters:** the Revisions list and the rulings' "If wrong" are what Dan reads to judge what was
     decided without him; N2 credits his own decision to a council, and N3 hides the part of R11 he'd weigh.
     (plan-driven-development's `references/plans.md` also keeps Revisions to Dan's decisions; this line is
     the agents' rulings, so a pointer at most.)
   - **Fix:** the three one-line edits in step 4, the commit body saying 48ef600 claimed them (history stays
     as it is).
   - **Severity:** Minor. **Decision:** fix now.

6. **S28's `built` rests on files the app and LibreOffice wrote; no Excel- or Numbers-saved workbook is read
   by any test.**
   - **Evidence:** `src/convert/xlsx.test.ts:57`, `:85`; the only fixture is
     `src/convert/fixtures/libreoffice/` (the app's CSV saved as `.xlsx`). My LibreOffice re-saves of the
     app's own `.xlsx` read back whole, which helps, but Excel and Numbers are Dan's named tools and his
     check is pending.
   - **Why it matters:** S28 exists for Dan's Excel workflow; S12's row shows the repo's habit of naming what
     a `built` status doesn't prove.
   - **Fix:** S28's status adds "(a workbook Excel or Numbers saved: Dan's laptop check, Q&A *Waiting on
     Dan*)". Tier 3.
   - **Severity:** Minor. **Decision:** fix now.

7. **Dan's pending checks stop before the phone, and miss three traps worth looking at.**
   - **Evidence:** the Q&A's Phase 3 bullet ends at "use 'Download for your repo'". The goal ends on the phone:
     commit the download in place, refresh there, and Review still has the chapter's progress. Unverified here
     (Numbers isn't on this machine; from memory): Numbers' Export To Excel can add an "Export Summary"
     worksheet first and name worksheets per table ("settings - Table 1"); the reader takes the first sheet not
     named `settings` (`xlsx.ts:343`) and matches `settings` exactly (`:292`), so the preview would show the
     summary or lose the settings. A row typed below the app's cells takes Excel's own format
     (`docs/deck-format.md` says so; the Guide's recipe, `GuidePage.tsx:152-168`, doesn't), so `3/4` reads
     as a date and `007` as `7`. On an iPhone, the picker's `accept` list (`src/convert/import.ts:12`) names
     `.md` and `.tsv`, which may show greyed out.
   - **Why it matters:** three phases have merged with no check on the phone; this phase's loop is the first
     whose last step is there.
   - **Fix:** rewrite the Phase 3 bullet as one loop (export `.xlsx`, edit in Excel and in Numbers with its
     default export options, add a row, import, download, commit, refresh on the phone, Review's progress
     still there; on the phone, pick an `.xlsx`, a `.md` and an Anki `.txt`). The Guide's recipe gains one
     clause: format the columns as Text before adding rows.
   - **Severity:** Minor. **Decision:** Dan (the check); fix now (the wording).

8. **Replace on the laptop is undone by the next refresh, which says only "Read 1 changed deck file."**
   - **Evidence:** `importActions.ts:181` clears the sha; `ImportPanel.tsx:234` and the Guide warn once;
     `LibraryPage.tsx:163` is the refresh's whole report.
   - **Why it matters:** Dan studies an edited chapter on the laptop for a few days, refreshes for another
     repo's change, and the edit is gone from the laptop. The `.xlsx` is still on disk and progress stays by
     key, so nothing is lost, but nothing says why the cards changed back.
   - **Fix:** the Library marks a repo deck with no sha, "edited on this device: the next refresh reads the
     repo's file", or the refresh names the decks it read back over such an edit.
   - **Severity:** Minor. **Decision:** Later (Phase 5's editor keeps a deck on the device by these rules).

**Counts:** Critical 0, Important 1, Minor 7. No known row is worse than its row says, except that N1–N3
(finding 5) were recorded as fixed and aren't.


## Reliability

## Phase 3 end council: reliability

**Read:** `AGENTS.md`; the spec's *Constraints*, *Deck files*, *Deck repos*, *The editor, import and export*, the risk list and rows S28–S32, S70, S71; the plan's Global Constraints, Review Focus, every **Built differently** note, the Run notes and the `## Phase-end list`; the Phase 3 Q&A (items 1–3, R1–R11); the start council and its Decisions; the final review (both axes, the fix wave and its re-review); `docs/deck-format.md`, `docs/architecture.md`, `README.md`; the code at f530239 (`src/convert`, `src/ui/import-export`, `src/store/decks.ts`, `src/ui/library/refresh.ts`, `src/ui/AppData.tsx`, `src/ui/download.ts`, `src/format/validate.ts`, `src/format/table.ts`).
**Ran:** a scratch copy of `f530239` with its own `node_modules`, and twelve probe tests written there, never in the repo. Under Vitest they used the app's own `readImport`, `studyHere`, `refreshRepo` with the fake GitHub, `EXPORT_OPTIONS` and the store on fake IndexedDB. Memory was counted with V8's serializer, which is what IndexedDB's structured clone uses in Chrome, and with the heap and peak RSS before and after each call. Nothing is left running.

**Counts:** Critical 0 · Important 5 · Minor 4. One known row is worse than its row says (finding 7, still Minor).

### What holds (checked)

- **Two tabs keeping one file at once:** one tab gets `studied` and the other gets `failed` ("its decks changed after this import looked at them"). Both pressing Replace on the same question: one wins, and the other gets the same sentence. The device ends with one deck of 2 cards. `putImport`'s check inside its own transaction does its job.
- **Excel's shared strings:** rich-text runs come back whole (`你<b>好</b>` → `你好`), and phonetic `<rPh>` runs are ignored (`茶` stays `茶`).
- **A deck from Anki's own text export** goes through all six formats and back through Import with the same cards. Each comes back as `from-anki.txt` (or `.md`), with no warning either way.
- **No IndexedDB version change** this phase, so no migration can strand a device.
- **A lazy chunk that fails to load** after another tab applied an update shows the page's "couldn't be shown … reload" fallback, beside the `stale-app` notice.

***

### 1. A small `.xlsx` gets past every cap through one shared string, and crashes or bloats the tab

- **Claim:** R1's caps bound a workbook's bytes, rows and columns, but not the text its cells hold. One entry in `sharedStrings.xml` can be named by every cell, so a tiny file reads "ok" as a huge deck.
- **Evidence (probes):**
  - **2,000 rows, each naming one 100,000-character shared string:**
    - the file is 20 KB, and `readImport` says ok with 1,999 cards;
    - the deck holds 200 M characters;
    - as `putImport` would keep it, the record is 200 MB, about 9,900 times the file;
    - read back, as `listDecks` does at every start (`src/ui/AppData.tsx:53`), it takes 200 MB of heap, since deserialising un-shares the strings.
  - **The same string as a repeated key:**
    - a 477 KB file of 50,000 rows with a 10,000-character key grows the heap by 561 MB inside `readImport` alone, through 49,998 flagged warnings that hold 502 M characters;
    - with a 1 MB string, the probe process ran out of memory (V8's OOM abort) before `readImport` returned.
  - **Where in the code:**
    - the repeated-key message quotes the whole key: `src/format/validate.ts:91`. Every other quote in that file goes through `clip()`, the file's own rule that "issues grow with the file, never its square";
    - `asRow` (`src/convert/xlsx.ts:455`) then copies each message whole;
    - the preview's `short()` (`src/ui/import-export/ImportPanel.tsx:18-21`) spreads a whole value into an array to cut 80 characters;
    - Replace's note quotes keys whole too (`src/ui/import-export/importActions.ts:98`).
- **Why it matters:**
  - S71 promises that a hostile file is refused with a sentence. This one instead takes the tab down at the preview, or is kept and then costs its full expanded size at every start.
  - If a kept record ever grows past what a phone can load, the app fails at every start until site data is cleared, and clearing it loses unsaved reviews. I didn't measure that last step in a browser.
  - Task 1's ruling ("the library reads only XML the app wrote") doesn't close this, since `sharedStrings.xml` still comes from the file.
- **Fix:**
  1. In `readXlsx`, count the characters as `cellText` makes them (`xlsx.ts:476`). Refuse, before `deckFromRows`, past a cap: say `MAX_IMPORT_BYTES` characters, the most a 10 MB CSV could hold. The test is one shared string named by 50,000 cells: refused, and the conversion stops at the cap (it counts cells, not time).
  2. `clip(key)` at `validate.ts:91`, and clip the keys in `named()`.
  3. In `short()`, slice before spreading.
  4. S71's status names this gap until it is fixed.
- **Severity:** Important. This is the same class, and the same consequence, as the Task 1 re-review's S-I1, A1 and N1 rows.
- **Decision:** fix now, in step 4, beside the Task 1 ruling's rewrite (Tier 2: `src/convert`, `src/format`).

### 2. Import keeps decks up to 10 MB, but the Library reads deck files up to 2 MB, and "Download for your repo" doesn't say so

- **Claim:** Import's caps are about five times the Library's.
  - A deck Import takes, sent out through "Download for your repo" or Export and committed, is skipped by the Library on every device.
  - Yet the page says "Then refresh the repo in the Library: every device that has the repo studies it" (`ImportPanel.tsx:158-159`).
- **Evidence:**
  - A 3.5 MB CSV (50,000 rows × 8 sides) imports ok, and its Table download is about 3.5 MB.
  - `refresh.ts:162-165` skips any deck file over `MAX_DECK_BYTES` (2 MB, `refresh.ts:42`).
  - Neither `download()` (`ImportPanel.tsx:90-121`) nor `EXPORT_OPTIONS` (`exportFormats.ts:104-128`) looks at a file's size.
  - The Blocks form of the HSK recipe deck is 2.2 times its Table form (2,651 against 1,184 characters), so a 1 MB repo vocabulary deck downloaded as Blocks is over the cap too.
  - `docs/deck-format.md`, the contract scripts write to, never states the 2 MB limit. Only the spec does (`:248`).
- **Why it matters:**
  - R2's download is the phase's way from the laptop to the phone. A large deck (a big Anki export, a full HSK list with examples) follows every step, then shows as skipped after the commit.
  - The status sentence is untrue for such decks.
- **Fix:**
  - "Download for your repo" and Export's text formats note any file over `MAX_DECK_BYTES`: "over 2 MB: the Library won't read it from a repo; split it into smaller decks". That is one check in `perDeck`, with a unit test at 2,000,001 bytes.
  - `docs/deck-format.md` states the 2 MB limit for a deck file in a repo.
- **Severity:** Important (a case a user would hit, and a sentence that is wrong for it).
- **Decision:** fix now, in step 4 (Tier 2 for the note, Tier 3 for the doc).

### 3. "Study on this device", then "Download for your repo", leaves two decks with the progress on the copy

- **Claim:** the Guide offers both routes side by side (`GuidePage.tsx:163-165`). A learner who tries the deck on the laptop first, then commits the downloaded file, ends with two decks after the refresh:
  - Review deals each card twice;
  - the reviews made so far stay on the device-only copy;
  - every later re-import's Study replaces the local copy, never the repo one, while its "Download for your repo" names the repo one. So the copies drift apart.
- **Evidence:**
  - Probe: `hsk2.csv` is studied here (`local:hsk2.txt`) and one review is added; the Table download (`hsk2.txt`) is committed to a fake repo, and `refreshRepo` runs.
  - The device then holds `learner/decks@main:hsk2.txt` (named hsk2, 2 cards, 0 reviews) and `local:hsk2.txt` (named hsk2, 2 cards, 1 review).
  - `importActions.ts:159` looks for the local deck first, and only then calls `exportedFrom`, which skips `local:` ids (`:87`).
  - Nothing in the refresh or the download's status mentions the local twin.
- **Why it matters:**
  - This is the duplication R3 exists to remove (a second copy that Review deals, with progress split), reached through the phase's own laptop-to-phone flow.
  - It isn't the known P-I3 row, which covers a local deck exported and imported again.
- **Fix:**
  - Now: when a deck at the import's path is already on this device, the download's status says so: "This device also keeps it as hsk2.txt. Once the repo deck is in the Library, export that copy's progress, commit it beside the deck, and remove the copy." The Guide gets the same sentence.
  - Later: when a refresh first stores a repo deck whose folded stem and name match a `local:` deck, the Library offers to move that deck's progress. That merges a learner's data, so it is Tier 1.
- **Severity:** Important.
- **Decision:** the sentence now, in step 4 (Tier 3); the move to Later, or to Dan.

### 4. One file name in two folders (`hsk1/chapter-1.txt`, `hsk2/chapter-1.txt`) breaks the export round trip without a word

- **Claim:** R3's promise ("Export names a file after its deck's own, so a deck exported, edited and imported again keeps its progress") fails silently for the folder layout the spec itself uses (`hsk1/chapter-3`).
- **Evidence (probe, two repo decks, each exported as `.xlsx`, then imported and studied):**
  - **With `#deck:` lines:**
    - one deck exported alone comes back as `exists` (good);
    - two exported together are named `chapter-1.xlsx` and `chapter-1-2.xlsx` (`exportFormats.ts:42`, `distinctPaths`);
    - the second comes back as `chapter-1-2.txt`, and the outcome is `studied`: a silent new deck.
  - **Without `#deck:` lines:**
    - both decks are named `chapter-1`, so even one exported alone comes back `studied`;
    - the reason is that `exportedFrom` takes only an exact single match (`importActions.ts:91`).
  - In both cases, "Download for your repo" then names the file as the import would be kept and says only "Commit it to your deck repo", so committing it makes a third deck.
- **Why it matters:**
  - This is the same silent second copy, with progress left behind, that P-I3 was raised to Important for.
  - The cause is the repo-deck side of the same function.
- **Fix:**
  - When names repeat, Export prefixes the folder (`hsk2-chapter-1.xlsx`), and `exportedFrom` also matches a folder-qualified stem.
  - With two candidates, Import asks which one to replace, or at least says it kept a new deck and why.
  - Take it with P-I3.
- **Severity:** Important.
- **Decision:** fix now, in step 4, with P-I3. It is Tier 1, as P-I3 is, since it decides which stored deck an import replaces.

### 5. Anki HTML that Markdown can't hold is dropped on import, silently: sub- and superscripts

- **Claim:** `htmlToMarkdown` (turndown, `src/convert/html.ts`) keeps only the text of `<sub>`, `<sup>`, `<u>` and tables.
  - A chemistry or maths field changes meaning, and Import says nothing.
  - Phase 4's `.apkg` import reuses the same converter.
- **Evidence (probe):**
  - `10<sup>-3</sup> M` → `10-3 M`; `x<sup>2</sup> + y<sup>2</sup>` → `x2 + y2`; `H<sub>2</sub>SO<sub>4</sub>` → `H2SO4`; `Fe<sup>3+</sup>` → `Fe3+`.
  - A two-row `<table>` → four paragraphs.
  - An Anki file of such fields imports with `warnings: []`.
  - Neither `docs/deck-format.md`'s reading table nor any test mentions `sub` or `sup`.
- **Why it matters:**
  - Chemistry is one of Dan's two named uses, and Anki's editor has buttons for exactly these.
  - The writers name the first value that wouldn't come back the same (R6, R7), but the reader has no such note.
- **Fix:**
  - Now: Import warns, naming the count and the first field ("12 fields held subscripts or superscripts, kept as plain text: H<sub>2</sub>SO<sub>4</sub> → H2SO4").
  - Then a ruling, or Dan, on how to represent them. Options:
    - keep `<sub>` and `<sup>` as inline HTML (`turndown.keep`); the renderer already allows and cleans them (`src/render/markdown.ts:135`). The Anki-text writer, which shows raw HTML as text, would then pass those two tags through;
    - or use Unicode sub- and superscript digits.
- **Severity:** Important.
- **Decision:** the warning now (Tier 2); the representation goes to Dan before Phase 4 starts.

### 6. One Anki text file can make any number of decks, each removed by its own click

- **Claim:** R1 caps rows, lines and sides, but not decks.
- **Evidence (probe):**
  - A 33 KB file of 2,000 one-note decks (`#deck column:1`) reads ok, and one Study keeps all 2,000.
  - That Study made 2,000 `getDeck` and 2,000 `listDeckIds` calls, each reading every id on the device.
  - A file of about 1 MB, within the line cap, makes 50,000 decks. The preview draws 12 elements per deck: 60,010 for 5,000 decks, so about 600,000 for 50,000.
  - Every kept deck loads at each start. The Library removes a local deck one click at a time, each reloading every deck (`LibraryPage.tsx:475`), and nothing undoes an import.
- **Why it matters:** R1's own aim is that "a phone's tab must survive whatever file a learner picks". Phase 4's `.apkg` (one deck per Anki deck and note type) has the same gap.
- **Fix:** `MAX_IMPORT_DECKS` in `limits.ts` (say 100), checked in `readAnkiText`'s grouping before any deck is built. The test counts the decks built.
- **Severity:** Minor (it takes a crafted or pathological file).
- **Decision:** phase-end list, or Phase 4's `.apkg` task.

### 7. Known row, worse than it says: a deck Import accepted can't come back through `.xlsx`

- **Claim:** the row "Task 1 review S-M10, P-M4" says "a deck past the caps gets Import's refusal sentence as an Export warning". But the deck needn't be past any cap.
- **Evidence (probe):**
  - **A 7.3 MB CSV of 50,000 rows × 16 sides imports ok.** Its `.xlsx` export:
    - is 4.5 MB and unzips to 54 MB, which Import refuses;
    - carries one warning, Import's "Save the cards alone in a new workbook, or as CSV UTF-8".
  - **At the caps, a 9.6 MB CSV of 50,000 × 64:**
    - the export grew peak memory by a further 946 MB (node);
    - it wrote a 14 MB file, over the 10 MB file cap.
  - 50,000 × 8 still round-trips (2.3 MB file, 28 MB unzipped).
- **Why it matters:** S29's round trip fails for large decks Import took in, and the export's sentence tells the learner to do something else entirely.
- **Fix:** when the read-back refuses on a cap, Export says plainly "this workbook is larger than Import reads, so it won't import back; export CSV, or split the deck".
- **Severity:** Minor (decks of about 800,000 cells), still.
- **Decision:** phase-end list (amend that row).

### 8. The caps were set by counting and have never met a phone

- **Claim:** R1's "a phone holds what it reads" rests on numbers no device has checked.
- **Evidence (honest files at the caps, node):**
  - **A 4.4 MB `.xlsx` whose parts unzip to 50 MB:** `readImport`'s peak RSS grew by 408 MB.
  - **A 9.6 MB CSV of 50,000 × 64:**
    - `readImport`'s peak grew by 420 MB, and the preview then holds 275 MB of heap;
    - the kept record is 39 MB, and loading it takes 114 MB of heap at each start.
- **Why it matters:** an older or low-memory phone may not survive these numbers, and S71's "a file within the limits … is read" is a promise about phones.
- **Fix:** add one at-cap file to Dan's phone checks on *Waiting on Dan*: import a 9.6 MB, 50,000-row CSV on the iPhone, study it here, and restart the app. If the tab dies, lower the caps.
- **Severity:** Minor.
- **Decision:** Dan's phone check.

### 9. The spec's storage risk doesn't name decks kept from Import

- **Claim:** the risk "Phones clearing web storage" (spec `:651-654`) names unsaved reviews only.
  - Phase 3 makes a device-only deck a main route on the phone ("Study on this device keeps it on that device only", `GuidePage.tsx:163-164`).
  - iOS clearing the site loses that deck and its progress together.
- **Fix:** one clause in the risk ("and decks kept on the device from Import, which come back only from their file"), and half a sentence in the Guide's recipe.
- **Severity:** Minor (an incomplete risk statement).
- **Decision:** phase-end list (Tier 3, step 4).


## Security

## Phase 3 end council: security

Reviewer: security, read-only, over `975a5f7..f530239`. **Read:** AGENTS.md (the Tier 1 line,
*Reviews*, *Stops*); the spec's Phase 3 rows and *Constraints*; the plan's Global Constraints,
Review Focus, every Built differently note, the Run notes and the Phase-end list; the Q&A page; the
start council's security report and Decisions; the final reviews and the fix wave's re-review; and
the code as built: `build/supply-check.ts`, `Makefile`, `.github/workflows/ci.yml`,
`.github/dependabot.yml`, `scripts/anki_check.py` and its lock, `src/csp.ts`, `src/convert/html.ts`,
`anki-text.ts`, `import.ts`, `src/store/decks.ts` (`putImport`), `src/format/settings.ts`, and each
task's diff, file by file.

**Ran**, in a scratch copy (`git archive f530239`, its own `node_modules`), nothing in the repo:
- an isolation probe with the anki-check recipe's shape (`env -i PATH HOME uv run --script`), run
  through `make`, using a dummy variable I exported myself; it prints booleans and variable names,
  never a value;
- the supply check's `newPackages` and `judge` on four crafted lockfile entries;
- 35 hostile side values through `markdownToHtml`, and a hostile blocks deck through `writeAnkiText`;
- side names `__proto__` and `constructor` through `readImport`;
- `npm ls fflate`, a lockfile scan, `npm audit --omit=dev`, a grep of the built chunks, and Vitest
  on the supply-check, CSP, html and anki-text tests (92 passed).

**Read on GitHub, read-only:** the open PRs' files and check runs, and `main`'s rules. Anki's own
packages were not run.

### Security checklist, the whole phase

- **Secrets: one finding.** No Phase 3 file names an auth token; the only "token" hits are parser
  tokens in `xlsx.ts` and `html.ts`. The fixtures hold no personal data. CI's `supply` job has
  `contents: read`, `persist-credentials: false` and no secret. But `make anki-check` doesn't keep
  exported secrets from Anki's packages, as its comments say it does (finding 1).
- **Permissions: fine.**
  - No runtime package has an install script. The lockfile's only `hasInstallScript` is `fsevents`,
    a dev package, and scripts are off.
  - The policy adds only `blob:` to `worker-src`.
  - `putImport` writes on a click only, in one transaction, and only over the records Replace showed.
- **Network exposure: fine.** The built Import / Export chunk has one `new Worker` (fflate's) and no
  `fetch`, XHR, `importScripts`, `eval` or `new Function`. `connect-src` is unchanged. The supply
  check's only request is `npm view`, through npm. Exports download as `text/*` blobs or `.xlsx`,
  never as HTML.
- **Failing closed: fine, with known gaps.**
  - `readImport` turns any throw into a refusal (`src/convert/import.ts:100-105`).
  - The supply check refuses a malformed lockfile, a missing date, the wrong tarball, a missing or
    changed hash, and a bundled entry with no address.
  - `--locked --no-build` refuse a stale lock or a source build.
  - Gaps: the open Task 1 scan rows (S-I1, A1, N1) and Task 9's M5 hang are known. A new linked
    folder passes the supply check unlisted (finding 4), and so does a pull request that predates
    the `supply` job (finding 2).
- **Injection: fine.** The preview and the Replace list are React text.
  - 35 hostile values through `markdownToHtml` gave no tag outside the plain set, no attribute but
    `href`, `src` and `alt`, and no target but `https:` or a media path. That covers `javascript:`
    in any case or entity form, `data:`, `//host`, `%2e%2e/_anki`, title and alt breakouts,
    autolinks, raw `<svg>` and `<details>`, and U+2028 and U+00A0 before a scheme.
  - A deck named `"Evil\n#notetype:Basic\n#html:false"` writes one `#deck:` line, with its line
    breaks made spaces.
  - Tags and names are escaped. Maths' `\href` is the known open row.
  - A side named `__proto__` throws, and fails closed, with no prototype pollution (finding 6).
- **Logging: not applicable, one Minor.** No `console.*` call in Phase 3's `src/`. Import's refusal
  repeats an exception's message, which can be internal code text (finding 6).

### The re-checks the brief names

- **Task 9's ruling (`worker-src blob:`): holds.**
  - Only script can start a dedicated worker, and `script-src` is unchanged and pinned
    (`src/csp.test.ts`, the whole directive list).
  - A blob URL is bound to its origin.
  - A service worker can't register from `blob:`, so the service worker's rule is unchanged.
  - The worker's code is fflate's own source, and the chunk shows no eval.
  - A hash or nonce can't scope a blob worker. write-excel-file zips through fflate's async `zip`
    and exposes no sync path, so `blob:` is the narrowest source that lets a large export finish.
  - Import starts no worker: it hands the library parts that are stored, not deflated.
- **`make add` and the `supply` job: hold, with findings 2 and 4.**
  - The checker validates names and versions before `npm view` runs (`--` and the name regex).
  - It runs from `$RUNNER_TEMP` with the base's copy, so a pull request's `.npmrc` or `package.json`
    `type` can't reach it.
  - An alias is judged under its real name (probe).
  - A changed hash on a version already there is refused.
- **The dependencies (Task 0b): hold.**
  - `npm ls fflate` shows one `fflate@0.8.3`, deduped.
  - Every lockfile entry comes from `registry.npmjs.org` with a sha512 hash.
  - `npm audit --omit=dev` finds 0 vulnerabilities.
  - The pins in `package.json` are exact.
- **`make anki-check`'s isolation: findings 1 and 5.**
  - The lock has 249 wheel URLs, all from `files.pythonhosted.org`, each with a sha256 hash. The
    newest upload is 2026-11-21, under `exclude-newer` 2026-11-22.
  - `env -i` does empty the child's own environment. Under it, the probe saw only `HOME`,
    `LC_CTYPE`, `PATH`, `UV`, `UV_RUN_RECURSION_DEPTH`, `VIRTUAL_ENV` and
    `__CF_USER_TEXT_ENCODING`.
- **Every task's tier against AGENTS.md's Tier 1 line:**

| Task | Planned | Verdict | Why |
|---|---|---|---|
| 0, 0b, 7a, 9 | 1 | right | the guard; new runtime libraries; `putImport`/`studyHere`; the policy |
| 0c | 3 | right | `docs/architecture.md` and its test only |
| 1, 2, 3, 5a | 2 | right | readers and writers whose output goes through the app's own sanitiser, or to a file that is plain text; `src/format`'s Task 1 changes are `differences` and `count` |
| 7b, 8, 8a | 2 | right | the page over 7a's Tier 1 actions; Task 8 only exports `FORMULA_START` from `src/progress/log.ts`; Task 8a only exports `badName` and `exportedFrom` from `importActions.ts`, and lists skipped files in `refresh.ts` |
| **4** | 2 | **1 by the table** | `markdownToHtml`, `exportTarget` and `escapeHtml` clean HTML that Anki renders live; R8's `_anki` and `%2e%2e` escapes were found only by automated security reviews (finding 3) |
| **5b** | 2 | **1 by the table** | the Anki writer's escaping (`ankiName`, `ttsToAnki`), and 14 Python packages that run on the developer's machine (finding 3) |
| **6** | 2 | **1 by the table** | `parseKey` decides every card's key, which progress is matched on; its N1 detached progress (S-M13; finding 3) |
| final wave, a4593a7 | 2 | borderline | R11 decides which stored deck an Anki import collides with. The Spec reviewer called the same kind of change Tier 1 (P-I3). Its scoped re-review showed a collision always asks first, so nothing is overwritten silently |

### Findings

**1. `make anki-check`'s `env -i` doesn't keep exported secrets from Anki's packages; three committed
places say it does. Important. Worse than the phase-end row "Task 5b review S-M2" says.**
- **Claim:** `env -i` empties only the child's own environment. Any locked package can read the
  environment of the `make` process and of the shell that ran it, with every variable `~/.zshrc`
  exports, through `ps -E` (macOS's `KERN_PROCARGS2`; `/proc/<pid>/environ` on Linux).
- **Evidence:** the probe ran through a Makefile with the recipe's shape, and I exported a dummy
  `FLASHCARDS_PROBE_DUMMY` first:
  - `own environment holds the marker: False`;
  - `ancestor 1 (uv): False`, `ancestor 2 (bash): False`;
  - `ancestor 3 (make): True`, `ancestor 4 (zsh): True`.

  The claims:
  - `Makefile:88-89`: "`env -i` passes only PATH and HOME, so no other exported variable reaches uv
    or Anki's code";
  - `Makefile:92`, the help text: "run by uv in a clean environment";
  - `scripts/anki_check.py:18-20`: "so no exported secret reaches a package";
  - copied into `docs/superpowers/plans/2026-11-30-flashcards-phase-4.md:505` and `:51`;
  - the phase-end row (plan `:5912`) says "`env -i` closes only the environment channel". It
    doesn't close that channel either: it closes only the inherited copy.
- **Why it matters:** this is a factually wrong security statement, and it frames the sandbox
  question waiting on Dan as being about file access only. A compromised pinned wheel gets the
  secrets themselves, not only `~/.secrets`'s file.
  - **Context for Dan's decision:** `make test` and `make e2e` already run about 360 npm packages
    (Vitest, Vite, Playwright and their trees) with the full environment, guarded only by hashes and
    the 14-day rule. A sandbox around anki-check alone narrows little. On macOS, `ps -E` reads every
    same-user process, so a "clean parent" doesn't help: only a sandbox that denies process-info and
    the home folder (`sandbox-exec`, a container) closes it, or not exporting secrets globally.
- **Fix now (Tier 3, wording):**
  - In the Makefile comment, the help text and the docstring, say what holds: "`env -i` keeps the
    exported variables out of the child's own environment; it doesn't stop a package reading them
    from the parent processes (`ps -E`) or reading the user's files; the hashes and the 14-day age
    of the pins carry that."
  - Rewrite the phase-end row and Phase 4's two quotes the same way.
  - Add the `ps -E` channel to the *Waiting on Dan* sandbox line.
- **Decision:** fix the wording now; the sandbox stays Dan's, with the corrected facts.

**2. The open Dependabot npm PRs (#3–#7) show green without the `supply` job, and `main` requires no
check, so merging one as it stands skips R6's 14-day rule. Important.**
- **Evidence:**
  - Each of #3 (typescript-eslint), #4 (marked, runtime), #5 (vitest), #6 (@types/node) and #7
    (smiles-drawer, runtime) changes `package-lock.json`.
  - `gh pr checks` lists only build, leaks, pages, shellcheck and tests. They ran before the job
    existed, under the old 7-day cooldown.
  - `main`'s rules are `deletion`, `non_fast_forward` and `pull_request`, with no
    `required_status_checks`. The required checks have waited on Dan since Phases 1 and 2.
  - **A re-run won't add the job:** it reuses the old merge commit, whose `ci.yml` has no `supply`.
    Only a new push to the PR (`@dependabot rebase`) or closing and reopening it builds a merge
    commit with the new workflow. Dependabot rebases on its own only when the lockfile conflicts.
  - The Q&A's *Waiting on Dan* (`…-phase-3-qa.md:41`) still says "Six Dependabot PRs (#2–#7)". The
    open ones are #3–#7 (npm) and #9, #10 (Actions, `ci.yml` only).
- **Why it matters:** R6 says CI checks "every pull request that changes `package-lock.json`,
  Dependabot's included". For these five it hasn't, and on GitHub nothing tells the person merging.
  Two of them ship to every learner.
- **Fix:**
  - After the phase merge, rebase each npm PR before judging it.
  - Make `supply` a required check with the others when the ruleset gets its checks. That works
    because the job runs on every pull request and passes when the lockfile is unchanged.
  - Correct the *Waiting on Dan* line now.
- **Decision:** Dan. The rebase comments and the ruleset are outside the repo and are repo
  settings. The doc line is fixed now.

**3. AGENTS.md's Tier 1 line misses two classes Phase 3 touched at Tier 2, and Phase 4 will hit both
again. Important (process), like the start council's F3.**
- **Card identity.** `parseKey` (Task 6, `src/format/settings.ts:46`) decides every card's key, which
  progress is matched on. The fix round's change detached a real deck's progress (N1), and only the
  re-review caught it (S-M13). That is the tier table's "if wrong, could … lose … data".
- **HTML the app writes for another program to render live.** These are `src/convert/html.ts:52-92`
  (`exportTarget`, the `html`, `link` and `image` renderers) and `anki-text.ts:305` (`ankiName`),
  with `ttsToAnki`. Anki shows fields as HTML in a webview that runs scripts, and it serves `/_anki/`
  paths of its own.
  - The task reviews didn't find R8's `_anki` and `%2e%2e` bypasses: automated security reviews
    did (Run notes).
  - The `tts` raw-HTML bug (F1) came from the start council.
  - Task 5b also brought 14 Python packages that run on the developer's machine, at Tier 2.
- **Forward:** Phase 4's Task 4 writes Anki fields and card templates (`qfmt`, `afmt`, which Anki
  runs as HTML and script), and Task 6 writes the `.apkg`. Both are planned at Tier 2
  (`…-phase-4.md:1709`, `:2642`).
- **Fix:**
  - Extend the Tier 1 line with "anything that decides a card's key or a direction's id
    (`parseKey`, `cardKey`, `directionId`)" and "the escaping and URL rule of what the app writes
    for another program to render (`src/convert/html.ts`, the Anki writers, card templates)".
  - Move Phase 4's Tasks 4 and 6 to Tier 1, with the security checklist.
  - The retro records Tasks 4, 5b and 6 as under-tiered.
- **Decision:** the phase-end list, at step 6 (the retro's retuning of Phase 4's tiers). The line
  only tightens, so a logged ruling is enough.

**4. The supply check skips link entries entirely, so a new linked folder, even one outside the repo,
passes unlisted. Minor. Worse than the phase-end row "Start council security F8 (d, e)" says.**
- **Evidence:**
  - `build/supply-check.ts:81` and `:91` skip `link === true` and any path without
    `node_modules/`.
  - The probe added `node_modules/evil` (`link: true`, `resolved: '../../outside/evil'`), and
    `newPackages` returned `[]`, which prints "the lockfile gains no package". The row's (e), "a
    link's line has no name", is stale: there is no line at all.
  - A new entry whose only hash is `sha1-…` also passes (probe). Every current entry is sha512.
- **Why it matters:** there is no remote fetch through a link. Its target is a local folder, which
  in CI must be in the pull request's diff, or `npm ci` fails. So the risk is low. But the
  Makefile's comment (`:38-47`) and the spec say the check refuses "anywhere but the npm registry's
  own tarball", and locally `make add PKGS=../folder` installs a symlink outside the repo with no
  line.
- **Fix:** refuse any new `link: true` entry or new entry outside `node_modules` (this project has
  no workspaces), and any new integrity that isn't sha512. Test both, and update the row. It's a
  Tier 1 file that only tightens.
- **Decision:** the phase-end list.

**5. AGENTS.md's never-relaxed guard list doesn't name anki-check's pins and isolation. Minor.**
- **Evidence:** `AGENTS.md:143-146` names the hooks, `gitleaks.toml`, `leakcheck.py`,
  `build/supply-check.ts`, `make add`, CI's jobs and Dependabot's cooldown. It doesn't name the
  recipe's `env -i`, `--locked` and `--no-build`, or `scripts/anki_check.py`'s `exclude-newer` and
  its lock.
  - The start council's F5 fix said "Name it in Task 0's guard list". The Decisions row
    (`…-start-council.md:1053`) neither took that part nor declined it.
  - Phase 4 re-locks if it adds a package (`…-phase-4.md:510`).
  - Nothing ages the Python side the way the npm check does, so moving `exclude-newer` forward
    would be no stop.
- **Fix:** add "`make anki-check`'s `env -i`, `--locked` or `--no-build` dropped, or
  `scripts/anki_check.py`'s `exclude-newer` set later than 14 days before the change" to the list.
- **Decision:** the phase-end list (step 4); it only tightens.

**6. A side named `__proto__` makes every reader throw; Import shows the internal message, and the
Library's paste fails with no message. Minor (since Phase 1; Phase 3's readers inherit it).**
- **Evidence:**
  - `values[side] = cell` (`src/format/table.ts:230`, `blocks.ts:139`) is dropped for `__proto__`,
    and the read returns `Object.prototype`. So `cardKey`'s `.trim` throws
    (`src/format/validate.ts:23-24`).
  - Probe: a CSV `__proto__,constructor,Back` and an Anki file whose `#columns` name `__proto__`
    both gave `couldn't be read: (card.values[side] ?? "").trim is not a function`.
  - `Object.prototype` stayed intact, and a `constructor` side reads normally.
  - The refresh catches the throw (`src/ui/library/refresh.ts:195-200`). The paste
    (`src/ui/library/LibraryPage.tsx:192`) has no catch: an unhandled rejection, and nothing shown.
- **Why it matters:** this fails closed and pollutes nothing. But a hostile or careless file gets a
  message in code, not words, and the paste is silent.
- **Fix:** refuse `__proto__` in `validateDeck`'s side-name rule, before any card is built, or build
  `values` with no prototype. Have Import say "couldn't be read" without the raw message. Tier 2.
- **Decision:** the phase-end list.

**Counts:** Critical 0 · Important 3 (1, 2, 3) · Minor 3 (4, 5, 6).


## Simplicity

## Phase 3 end council: simplicity

**Read:** AGENTS.md; the brief; the plan (Global Constraints, Review Focus, *Closing a task*, every
Built differently note, the Run notes and the Phase-end list); the Q&A page; the start council and
its Decisions; the start council's simplicity report; the final review's two reports and the fix
wave's report and re-review; `docs/deck-format.md`, `docs/architecture.md`, `README.md` and the
spec's Phase 3 sections; all of `src/convert`, `src/ui/import-export`, the Phase 3 diff of
`src/format`, `src/store`, `src/ui/library`, `src/csp.ts`, `build/supply-check.ts`, the `Makefile`
and `ci.yml`; the forward notes in the Phase 4–7 plans; and, in `node_modules`, the two `.xlsx`
libraries' entry points. **Ran** (in a scratch copy of f530239 with its own `node_modules`; the repo
untouched; nothing left running): the `src/convert`, `src/format` and `src/ui/import-export` suites
(352 tests) as a baseline and under two probe edits; each `.xlsx` library's entry bundled on its own
by rolldown, to measure it; and `zipSync` over two deck-sized sheets. One slip: a bare `python3 -`
with no input ran once in the scratch shell. It read nothing and changed nothing, but the brief says
Python runs only through uv.

Below, "the spec" is `docs/superpowers/specs/2026-11-30-flashcards-design.md`, and `phase-4.md` is
`docs/superpowers/plans/2026-11-30-flashcards-phase-4.md`.

**Counts:** Critical 0 · Important 0 · Minor 5. Findings are in order of what they would save
Phases 4–7. Known rows are not counted again. Where a finding touches one, it says so.

### 1. One rule, written out in four to six places, caused most of the final review's findings. Minor.

- **Claim:** Phase 3's rules are written out in full in several prose places at once: code
  comments, `deck-format.md`, the spec (twice in one case), the Q&A page and the plan. Most of the
  final review's findings were these copies drifting apart, from the code or from each other. The
  fix wave left the copies of one rule disagreeing again.
- **Evidence:**
  - **R9's routing rule** (when a text file is Anki's), in full, five times:
    - `src/convert/anki-text.ts:78-88`;
    - `src/convert/import.ts:83-86`, and the note string the preview shows;
    - `docs/deck-format.md:5-10` and `:553-562`;
    - the spec, `:497-503`;
    - Q&A R9.

    The plan's Task 6 note is a sixth.
  - **R10's key rule:** three wordings on one page, `docs/deck-format.md:6`, `:42` and `:581`, plus
    the spec `:194`. Only `:42` is exact. The re-review's N1 showed this:
    `parseKey('Hanzi,Hanzi,Hanzi,Pinyin,Pinyin')` gives `["Hanzi","Pinyin"]`, so `:581`'s "named
    twice, it still reads as written" is wrong for a mixed key. Finding 5 covers that this row was
    lost.
  - **The repo spreadsheet skip:** the spec says it twice, almost word for word (`:221-223` in
    *Spreadsheets*, and `:236-241` in the Library bullet). `deck-format.md:507`, the Guide and
    `refresh.ts`'s two sentences say it too.
  - **The naming rule (R3, R11):** `import.ts:44-69`, `deck-format.md:567-572`, the spec `:217-221`,
    and Q&A R3 and R11.
  - **What it cost:** prose copies disagreeing were behind four of the final review's six Important
    findings (Standards S-I1; Spec I1, I4 and I5). They were also behind six of its 23 Minor
    findings (S-M3, S-M4, S-M10, S-M12, M3 and M6), and the re-review's N1 and N2. Two of the fix
    wave's seven commits (f7e334b, 8f19792) were spent bringing the copies back into line.
- **Why it matters:** Phase 4 brings `.apkg` rules: its caps (128 MB, 512 MB), its naming (the
  re-review's out-of-scope note: R11 doesn't reach `.apkg`), its media folder and its card types. As
  things stand, each one would be written four to six times, and found apart by a later review.
  AGENTS.md's Docs table requires the copies: a deck-format rule changes `deck-format.md`, the
  Guide's recipes and the spec's *Deck files* in the same commit.
- **Fix (smallest):**
  - **One home for each rule's text:** `deck-format.md` for format rules, and the Q&A page for who
    decided and why.
  - **The spec** states the requirement and its decision in one clause and points to the section.
    For example: "Import reads a file as Anki's text by R9's rule (`deck-format.md`, *Importing a
    file*)."
  - **Code comments** name the rule (R9) and don't restate it.
  - **Two edits now:** drop the spec's second statement of the spreadsheet skip, and cut its R9
    paragraph down to that pointer.
  - **AGENTS.md:** the Docs table's deck-format row adds "the spec's *Deck files* only when a
    decision changes".
- **Saves:** for Phases 4–7, each format rule written once, and the review rounds that catch the
  copies drifting. For this phase's step 4, two spec edits.
- **Decision:** phase-end list. Step 4 makes the two spec edits. The retro (step 6) proposes the
  AGENTS.md row from Phase 4's start.

### 2. The later plans carry 113 stacked forward notes, some of which void others. Minor.

- **Claim:** forward notes pile up in Phases 4–7 rather than being written into the listings they
  describe. Step 5 is about to add another layer.
- **Evidence:**
  - **Phases 4–7 hold 113 `Forward (…)` notes, 1,015 quoted lines in all:** Phase 4 has 21 (157
    lines), Phase 5 32 (259), Phase 6 24 (204) and Phase 7 36 (395). They are layered by source:
    Phase 1 end, Phase 2 start, Phase 2 end, Phase 3 start, and single tasks.
  - **Phase 3 added 314 lines to those plans.** In Phase 4, 89 of the 133 lines it added are notes.
  - **Phase 4's Task 9 stacks four notes** (`phase-4.md:3864`, `:3890`, `:3899`, `:3905`). Two of
    them say another is void: "the Forward (Phase 1 end) note's last line no longer holds", and "So
    the Phase 1 end note's last bullet is void".
  - **Phase 4's Task 8 note is stale** (`phase-4.md:3664`): it still describes `exists` as
    `{ name, from, notes }`. Its own header note (`:60-62`) and the code
    (`src/ui/import-export/importActions.ts:17-25`, `held`) say otherwise.
  - **Phase 3's start rule already applied this to Phase 3:** it applied its own notes and deleted
    them (simplicity 14; plan header, "applied and gone"). The later plans only get cleaned at their
    own start, four phases from now for Phase 7.
- **Why it matters:**
  - every task's forward review (loop step 4), and step 5, read through these notes, in order;
  - a stale note can steer a listing wrong;
  - AGENTS.md already keeps the record: the close commit's `Forward:` field names each rewrite.
- **Fix (smallest):**
  - step 5 edits Phase 4's listings and Consumes lines in place, and deletes Phase 4's applied
    notes, as Phase 3's start did for Phase 3;
  - in Phases 5–7, a task step 5 touches keeps one current note at most, replacing the older ones
    on that task rather than adding a "Forward (Phase 3 end)" layer;
  - the commit body carries the history.
- **Saves:** about 160 lines that Phase 4's start and its every forward review would otherwise read
  and reconcile, and a stop to the stacking in Phases 5–7.
- **Decision:** phase end step 5.

### 3. The ruling's fix writes most of an `.xlsx` writer. Finishing it would drop write-excel-file and the policy's `blob:` workers. Minor.

- **Claim:** the fix for the three known Important xlsx rows writes most of an `.xlsx` writer. The
  ruling at Task 1's head says the library reads only XML the app wrote: a `workbook.xml`,
  relationships listing the two scanned parts, and each sheet written from the scan's tokens. Export
  needs only a little more than that: `[Content_Types].xml`, `_rels/.rels` and a `styles.xml` with
  the text format. It also needs the widths and frozen row `writeXlsx` asks for
  (`src/convert/xlsx.ts:541-544`). Zipped with `zipSync`, that would retire write-excel-file. It
  would also retire the only reason the policy allows `blob:` workers.
- **Evidence:**
  - **The policy:** `src/csp.ts:7-11` and `:31` allow `worker-src blob:` only because write-excel-file
    zips with fflate's async `zip()`. That spawns workers for parts of 160 KB or more, and the package
    exports no sync path: its `exports` map has `./universal`, and `generateXlsxFileSync` isn't
    reachable.
  - **Phase 4 chose the sync API** for `.apkg` "so workers gain nothing" (`phase-4.md:87`). After
    Phase 4, this one library default is the app's only worker.
  - **Measured:**
    - write-excel-file's entry bundles to 59,289 bytes minified (14,081 gzip), fflate excluded,
      about a third of the 181 KB lazy chunk;
    - `zipSync` of a 6,000-card sheet (1.19 MB of XML) took 42 ms on this laptop, and 278 ms at
      50,000 cards. That is the main-thread cost the `.apkg` writer already accepts.
  - **What goes with it:** Task 9's policy change and its test; the worker counting in
    `e2e/large-spreadsheet.spec.ts:13-32`; and the known row "Task 9 review M4, M5" (Export hangs
    with no message when a worker can't start).
  - **When the ruling is applied, it should also delete the mirroring it makes moot**, rather than
    keep both:
    - the `ESCAPED` refusals and the "as read-excel-file reads it" decoding (`xlsx.ts:75-86`, `:271-276`,
      `:284`);
    - `readSheet` by position over the original list (`:464-466`, N1's cause);
    - the drop-and-re-zip of the original parts (`:361-365`).
- **Why it matters:** this is one runtime dependency fewer (Tier 1 surface, plus Dependabot's PRs
  for it), one policy exception fewer, and one known hang gone. The writer the ruling makes would be
  used twice instead of once.
- **The cost:**
  - the app owns writing OOXML that Excel and Numbers open without a repair prompt. Dan's pending
    laptop check (Excel and Numbers, *Waiting on Dan*) is the test for that;
  - an export at the caps blocks the main thread for a few hundred ms;
  - reading cells straight from the scan, which would drop read-excel-file too, is not recommended:
    it would mean owning date detection (that library's `isDateFormat` alone is 402 lines).
- **Fix:**
  - build the ruling's writer so that it can write the export's workbook;
  - switch `writeXlsx` to it and `zipSync`;
  - drop write-excel-file;
  - take `blob:` out of `worker-src`. That is a tightening, so no guard is weakened.
- **Saves:** Phases 4–7 keep one zip path (sync, as `.apkg`), and the Task 9 rows close.
- **Decision:** step 4, decided with the ruling's fix, at Tier 1 (the policy). If step 4 can't take
  it, Later, at Phase 4's start, with that reason.

### 4. Three small rules in `src/convert` are kept twice. Minor.

- **The side cap's sentence:**
  - `src/convert/import.ts:107-108` writes out by hand the sentence `tooManySides` already makes
    (`src/format/settings.ts:18-22`). `anki-text.ts:192-194` words it a third way.
  - The backstop is needed for Anki text only because `readAnkiText` calls `deckFromRows` without
    `{ maxSides }` (`anki-text.ts:271`).
  - **Probe:** with that argument passed and the backstop removed, all 352 tests pass. An Anki file
    of 64 fields plus a tags column (65 sides) is still refused, with the identical sentence ("a has
    65 sides; a deck from a file can have 64.").
  - Phase 4's `.apkg` reader will pass through this backstop, and its plan names no side cap.
  - **Fix:** pass `{ maxSides: MAX_IMPORT_COLUMNS }` at `anki-text.ts:271`, and have the backstop call
    `tooManySides`. Step 5 tells Phase 4's `readApkg` to pass the same limit.
- **Anki's header names:** `ANKI_HEADERS` (`anki-text.ts:74`) and `readHeader`'s chain of `if`s
  (`:54-66`) list the same 13 names. If a header is added to one but not the other, `isAnkiText`
  silently sends the file to the table reader. **Fix:** drive `readHeader` from one table, and make
  `ANKI_HEADERS` its keys.
- **"Is this a review log?":**
  - `import.ts:93` (`/\.reviews\.tsv$/i`, case-insensitive) and `src/ui/library/refresh.ts:52`
    (`endsWith('.reviews.tsv')`, case-sensitive) spell the test differently. `src/progress/log.ts:33`
    writes the name.
  - **Fix:** an `isLogPath` beside `logPath`, used by both.
  - Phase 7, which commits logs, then has one test to use.
- **Decision:** phase-end list, at the tier of what each touches: the `src/convert` items at Tier 2,
  the `refresh.ts` one at Tier 2.

### 5. The fix wave re-review's N1–N3 have no row, and are still in the docs. Minor.

- **Claim:** the step 1 commit (48ef600) says the leftovers are "on the phase-end list or Later".
  The re-review's three Minor findings are in neither, and are unfixed:
  - **N1:** `docs/deck-format.md:581`'s parenthetical, and the same looseness at `:6` and in the spec
    at `:194`, all still there;
  - **N2:** the spec's Revisions line still says "save to a repo" "moves to Phase 7" (`:724-725`).
    That move was Dan's phase 2 item 3;
  - **N3:** R11's "If wrong" cell on the Q&A page doesn't name the second copy that a renamed
    one-deck Anki export makes.
- **Why it matters:** N1 is a contract sentence that would mislead a script author on a mixed key,
  and N2 credits the start council with Dan's decision. Each is one line, which is under the cap.
- **Fix:**
  - **N1:** `:581` becomes "a key naming a side more than twice counts each side once (one that names
    a side only twice still reads as written)". `:6` and spec `:194` take the same words, or
    finding 1's pointer.
  - **N2:** the re-review's own wording.
  - **N3:** its added clause.
- **Decision:** fix now, in step 4's docs commit.

### Checked, and kept as built

- **`unescapeBlock`'s per-backslash trials** (`src/convert/html.ts:177-184`). When the probe made it
  keep a block's escapes all or none, two tests failed: a Windows path (`C:\Users\…`) came back
  with every backslash doubled.
  The loop earns its lines.
- **`studyHere`'s media branch and `putImport`'s media argument.** No Phase 3 reader yields media,
  but Phase 4's Task 8 relies on them as built (`phase-4.md:3663-3666`, "Phase 3's Import page
  needs no change").
- **`chooseAnkiKey`'s `sortField`** is always 0 here, but Phase 4's `.apkg` passes the note type's.
- **The known rows this lens would otherwise raise are already listed and rated right:**
  - the format lists in six places (Task 6 S-M3 to S-M6, final review S-M6): the costliest for
    Phase 4, which adds `.apkg` to each;
  - unused barrel exports (S-M5);
  - no AGENTS.md row for the supply rules and caps (S-M10, finding 1's cousin);
  - `ImportPanel`'s four jobs (S-M9);
  - English messages parsed for line numbers (Task 5a S-M7/S-M8, final review S-M7);
  - the `make add` recipe as unlinted shell (Task 0 S-M8).


## Decisions

Each claim was checked against the code and the docs, most with a probe in a scratch copy where the
proposed fixes ran together with the existing suite passing (1,069 of 1,069), by a verifier on the most
capable model (`.superpowers/sdd/2026-11-30-flashcards-phase-3/council-end-verify.md`, git-ignored).
Rulings are on the Phase 3 Q&A page. "Step 4" is phase end step 4's two fix waves (Tier 1, then Tiers 2
and 3), each with a review and one fix round.

| Finding | Verdict | Severity | Decision | Lands in |
|---|---|---|---|---|
| Goal 1: a numbered file name (`lesson-01-2.xlsx`, `lesson-01 (1).xlsx`) loses its repo deck | holds | Important | `exportedFrom` falls back to the one repo deck with the import's deck name, so both get Replace; R11's cost cell changes with it | step 4, Tier 1, with P-I3 |
| Goal 2: Download says nothing when an edit changes card keys | holds | Minor | the download's status names changed keys, as Replace does | phase-end list |
| Goal 3: Anki note types arrive as "Field 1 … N" | holds | Minor | a hint on naming them | phase-end list |
| Goal 4: the Library's `.xlsx` advice leads with CSV, which drops the settings | holds | Minor | ruling R12: the reason leads with Import's download, which keeps them; both routes stay, S70's row and Dan's item 2 unchanged | step 4 |
| Goal 5: step 1's commit claimed three wordings it hadn't made | holds | Minor | made and the record corrected | fixed, 6fd9381 |
| Goal 6: S28 rests on files the app and LibreOffice wrote | holds | Minor | S28's row says Excel- and Numbers-saved workbooks wait on Dan's check | step 4 |
| Goal 7: Dan's pending check stops before the phone | holds | Minor | the Waiting on Dan entry runs the whole loop, laptop to phone, and names three traps (Numbers' summary sheet, rows Excel adds below, the iPhone file picker) | this commit |
| Goal 8: a laptop Replace is undone by the next refresh | holds | Minor | with Reliability 3's status note | step 4 |
| Reliability 1: one shared string makes a 20 KB `.xlsx` a 200 MB deck | holds | Important | a character cap in `readXlsx`; the key clipped in `validate.ts`'s repeated-key warning, `named()` and `short()` | step 4, Tier 2 |
| Reliability 2: Import keeps 10 MB decks, the Library reads 2 MB | holds | Important | Download for your repo says when a file passes 2 MB that no device will read it from a repo; `docs/deck-format.md` states the 2 MB limit | step 4, Tiers 2 and 3 |
| Reliability 3: Study here, then Download, commit and refresh leaves two decks | holds | Important | the download's status names the device copy and how to remove it; moving its progress on its own is Later (Tier 1) | step 4, Tier 2; Later |
| Reliability 4: one file name in two folders breaks the round trip | holds | Important | Goal 1's fix covers a `#deck:` line; with none, a sentence saying the decks match | step 4, Tier 1, with P-I3 |
| Reliability 5: Anki's `<sub>` and `<sup>` dropped silently | holds | Important | a warning naming the fields now; how Markdown holds them is a ruling for Phase 4's Task 4 (`.apkg` uses the same converter) | step 4, Tier 2; Phase 4 |
| Reliability 6: one Anki file, any number of decks, one click each to remove | holds | Minor | phase-end list | phase-end list |
| Reliability 7: a deck Import accepted can't come back through `.xlsx` (known row, worse) | holds | Minor | the row is raised to name it | phase-end list |
| Reliability 8: the caps have never met a phone | holds | Minor | Dan's phone check covers a deck at the caps | Waiting on Dan |
| Reliability 9: the spec's storage risk doesn't name imported decks | holds | Minor | one clause in the spec's risks | step 4 |
| Security 1: `env -i` doesn't keep exported secrets from Anki's packages (`ps -E` reads an ancestor's environment) | holds | Important | the wording in the Makefile, `scripts/anki_check.py`, the help text, README, Phase 4's quote and the phase-end row says what `env -i` does and doesn't; the sandbox stays Dan's | step 4, Tier 3; Waiting on Dan |
| Security 2: Dependabot's npm PRs never ran the `supply` job | partly holds | Minor | the job exists only on `phase-3` until it merges; the verifier ran the check on all five PRs and they pass (newest package 19 days old); the rebases and `main`'s required checks are Dan's | this commit (Waiting on Dan) |
| Security 3: Tasks 4, 5b and 6 ran at Tier 2 | partly holds | Important (process) | by AGENTS.md's Tier 1 line as written they were Tier 2; by its general test Task 6 was Tier 1 and 5b arguably. Step 6 retunes the line, logged as a ruling | step 6 |
| Security 4: a linked folder or a sha1-only hash passes the supply check (F8 e, worse) | holds | Minor | the F8 row is raised | phase-end list |
| Security 5: the never-relaxed list doesn't name `make anki-check`'s isolation | holds | Minor | AGENTS.md's list gains `env -i`, `--locked`, `--no-build` and `exclude-newer`; tightening only | step 4 |
| Security 6: a side named `__proto__` makes the readers throw (Phase 1) | holds | Minor | phase-end list, Tier 2 | phase-end list |
| Simplicity 1: one rule written out in four to six places | holds | Minor | the retro proposes a Docs table row and the spec pointing to `deck-format.md`; with the final review's S-M10 | step 6 |
| Simplicity 2: 113 stacked forward notes in Phases 4–7 | holds | Minor | step 5 writes its changes into Phase 4's listings and deletes the notes it applies | step 5 |
| Simplicity 3: finish an own `.xlsx` writer, dropping write-excel-file and `worker-src blob:` | holds | Minor | Later, at Phase 4's start: only Dan's Excel and Numbers check can prove a new writer | Later |
| Simplicity 4: three small rules kept twice in `src/convert` | holds | Minor | phase-end list | phase-end list |
| Simplicity 5: the fix-wave re-review's three wordings on no list | holds | Minor | made | fixed, 6fd9381 |
