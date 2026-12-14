# flashcards Phase 4: Anki packages Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `.apkg` import in both of Anki's layouts and `.apkg` export with directions, media and tags, all computed in the browser.

**Architecture:** Four layers in `src/convert/`, each with its own tests: the package (`apkg-package.ts`: its own reading of the zip's directory, `meta`, zstd, the media map, one budget for every byte unpacked), the collection (`apkg-collection.ts`: Anki's SQLite through sql.js, both schema 11 and schema 18, its tables checked to be plain tables and its notes counted and capped before any is read), the fields (`apkg-fields.ts`: Anki HTML ⇄ side values, card templates ⇄ directions, built on Phase 3's `src/convert/html.ts`, each field read in one pass), and the two entry points `readApkg` and `writeApkg`, with `apkg-record.ts` between them: the record in a note type's CSS that brings a deck's real side names, key, tags side and own id back from Anki (Dan's Q&A item 2). Tests build their own packages with sql.js, fflate and a test-only zstd frame writer; `make anki-check`, which Phase 3 starts, runs Anki's own code (the `anki` Python package) against both directions, at this phase's end and monthly in CI. The Import / Export page gains `.apkg` last, after the Content Security Policy allows WebAssembly; the Export page gets an Anki card type picker. First of all, Task 0a makes Phase 3's `htmlToMarkdown` read a field once and adds the check that keeps invisible characters out of the code, and Task 0 caps the side names an import's cards keep, in every reader Import, the Library's refresh and its paste use.

**Tech Stack:** TypeScript, React, Vite, Vitest, Playwright (Phase 1); `sql.js` 1.16.0 (its inline build, not precached), `fflate` 0.8.3 (sync API, and its streaming `Inflate`), `fzstd` 0.1.1; test-only `@types/sql.js` 1.4.11; the `anki` 26.9.4 Python package, run by `uv` in Phase 3's `scripts/anki_check.py`, for the checks against Anki.

**Spec:** `docs/superpowers/specs/2026-11-30-flashcards-design.md`

**Now:** Phase start stopped: waiting on Dan (Q&A, item 3): keep Phase 4 whole, or split it, since the re-plan grew it to 5,989 lines?

***

> **Re-plan (Phase 4 start, step 4):** every listing below is rewritten from the start council's
> *Decisions* (`…-phase-4-start-council.md`), Dan's Q&A item 2 ("Map, and record") and the listing
> run's rewrites R1 to R4 and C1, then run in a scratch clone of `phase-4`, task by task (*Checked
> while planning*). 5,041 lines before, 5,989 after.
> - **Cut first:** the test-only WebAssembly zstd encoder `@hpcc-js/wasm-zstd` (and `@types/emscripten`):
>   a frame writer of about 30 lines in the test builder makes every frame the tests need, bombs
>   included (simplicity 7); every task's pre-written commit bodies, close-message templates and `git`
>   blocks (D13: a build commit keeps its subject and trailer, its body is written from
>   `git diff --cached`, and a close follows `docs/agents/close-task.txt`); the cards list Task 3 read
>   only to find each note's deck (the collection now gives a note its deck); a warning per media
>   file, card type or map entry (one counted sentence instead); `readApkgImport`, `ankiGuid` and
>   `ApkgExport` from the barrel (simplicity 8); and what the *Decisions* table sends to Later (*Later*,
>   at the end).
> - **Added:** Task 0a (D3's live part on `main`, and simplicity 5's check); D10's one limits object,
>   which the Library's refresh and paste now pass (Task 0); D4, D5 and D7's package budget, field
>   budgets and caps (Tasks 1 to 3); D6's checked collection (Task 3); D3's linear scans and the
>   sub- and superscript ruling's maths fallback (Task 4); D2's record and D7, D8, D9's read (Task 5); D1's
>   field names, D8, D11 and the render check in `make anki-check` (Task 6); D2's match by id and D12's
>   `.zip` (Task 8); the tiers of D13 throughout. The Minors the table fixes now are in their tasks.
> - **Carried:** Phase 3's phase-end rows on files this phase changes stay on Phase 3's list, by their
>   *Source task* names, for each task's reviewers: `html.ts` (Start council security F1; Task 4
>   review S-M1 to S-M6, re-review new, the work bound, Spec), `anki-text.ts` (Task 5a re-review N3,
>   m1 to m8; Task 5a review S-M7 to S-M11; Task 5b review S-M4, re-review N4, N6, N7; Task 6 re-review
>   N2; End council goal fit 2, 3, reliability 6, simplicity 4), `import.ts` (Start council goal fit 12
>   and 15, reliability 15; Task 6 review S-M3 to S-M6), `xlsx.ts` (Task 1 review S-M3 to S-M5, S-M10,
>   S-M11, P-M4, P-M5, re-review N2; Wave 4b re-review N1, N2), the import panel (Task 7a review S-M1
>   to S-M3, S-M7, S-M8, P-M4, P-M6, P-M8, re-review M-A; Task 7b fix round, review S-M3; Final review
>   S-M8, S-M9; Wave 4a re-review N3), the export panel (Start council goal fit 11, 14, reliability 9,
>   which Task 8's `.zip` meets for a package; Task 8 review S-M1, Spec M1; Task 9 review M4, M5),
>   `index.ts` and `paths.ts` (Final review S-M5, which Task 9's barrel meets; Task 5a review S-M6).

## Global Constraints

Every task's requirements include these. Quotes are the spec's words; "council" points at `docs/superpowers/specs/2026-11-30-flashcards-kickoff-council.md`, *Decisions*; "the start council" at `docs/superpowers/plans/2026-11-30-flashcards-phase-4-start-council.md`, its findings by lens and number and its *Decisions* by D-row.

- **Browser only:** "All computing in the browser (D6). Anything plain JavaScript can't do uses a WebAssembly build (`sql.js` for SQLite), never a server, in every phase including Android." The Python script and the zstd frame writer are test tools; nothing the app ships calls them.
- **Import:** "From an `.apkg`: each Anki deck and note type becomes one deck file; fields become sides; card types become `directions`; HTML becomes Markdown (`\(…\)` maths becomes `$…$`); media goes into a `media/` folder beside the deck; tags are kept. A preview comes first."
- **Both layouts:** "`.apkg` in both the older layout (`collection.anki2` or `collection.anki21`, a JSON `media` map) and the newer compressed one (`collection.anki21b`, zstd, a protobuf media map)."
- **Export:** "`.apkg`: one note type with every side as a field, a card type per direction (front: the prompt side; back: the sides chosen), CSS for the Hanzi grid, the media and the tags. Each note's Anki ID is derived from the deck name and the key, so exporting again updates notes in Anki rather than duplicating them. The `.apkg` is written in the older layout, which current Anki imports."
- **The card types are chosen at export** (council G4): a picker on the Export page, preselected from the deck's `directions` and used for that export only, so Review's schedule is untouched; it lists the card types Anki will get.
- **A direction is its prompt side and its first revealed side** (council G9): two directions may not share both; revealed sides after the first can change freely. `directionId` (Phase 2) is `prompt>first revealed`.
- **Keys may name several sides** (council G1): `DeckSettings.key` is `string[]`, and `cardKey` joins their values with " · ". An Anki import's key is the record's when a package this app wrote names one that tells every note apart (Dan's Q&A item 2), else Phase 3's `chooseAnkiKey` (council G2), the rule Anki-text import shares.
- **Map, and record** (Dan's Q&A item 2, the start council's D1 and D2): a side reaches Anki as a field named by Anki's own rule (`ankiFieldName`: `:{}"` dropped, a leading `#`, `/`, `^` or space trimmed), the only name a card template holds; Export refuses, with a sentence, a side that leaves no name and two that leave one. The note type's CSS records the real side names, the key, the tags side and the deck's own id, as JSON with `/` and `<` escaped; Import reads that record as untrusted input (a size cap, its shape checked, ignored whole if it doesn't fit) and Study finds the deck it names before R13's matching by name.
- **One media allowlist** (council S5): PNG, JPEG, GIF, WebP, SVG, MP3, M4A, Ogg, WAV, checked by content with Phase 1's `sniffMediaType`; `putMedia` refuses anything else. An `.apkg`'s other files (`.html`, `.js`) are left out, with a warning, before the preview.
- **Untrusted packages are bounded** (council S16; the start council's D4 to D9; Q&A R2 and R3): a package is read from its own zip directory, never fflate's `unzipSync`; every byte a decoder gives, kept or not, counts against one budget of 256 MB, refused past it; a zip entry unpacks within its declared size, streamed in 4 KB slices, and is refused if it holds anything else; a zstd frame is one whole frame whose window is within the 128 MB entry limit before it is decoded; a file the media map names many times unpacks once; the media map lists at most 50,000 files, each name a plain file name of at most 200 characters; a media file declared past 128 MB is left out unread; media unpack only when a deck names them, after the caps, and the media a package's decks keep come to at most 256 MB, a file counted once for each deck that keeps it. The collection, at most 128 MB, holds tables and indexes only (no view, trigger, virtual table or generated column, checked as SQLite loaded them) and at most 50,000 notes, counted before any is read. Names from a package are looked up in a `Map`, never a plain object; a protobuf read builds only the fields asked for, within a field budget.
- **Import's caps hold for a package too** (Phase 3's rulings R1 and R14, Task 0's, and `IMPORT_LIMITS`): before any card is built, a note type whose fields, with a side each for tags and an Anki ID, pass 64, a deck, note type or field name of more than 200 characters, and side names that the package's cards would keep past 100 million characters in all are refused, each with a sentence; a package file larger than a package may unpack to (256 MB) is refused unread. The 10 MB file cap and the 50,000-line cap are for deck files and workbooks: a package meets council S16's limits instead.
- **Known limits (D5):** "a deck from Anki duplicates once when sent back to the same collection; cloze kept as text". Anki's review history is not imported (S50 is on the Later list). Exporting again replaces edits made to those notes in Anki (council R24), which the Export page says.
- **No raw deck HTML:** "Values are never inserted as raw HTML: Markdown is rendered, then cleaned (D3)." Anki HTML becomes Markdown before it is stored; Markdown sent to Anki goes through Phase 3's `markdownToHtml`, which escapes raw HTML and keeps a link or image target only if `exportTarget` takes it: an `https:` address, or a media path (relative, read percent-decoded, with no leading `/`, `\`, `?` or `#`, no `\` anywhere, no `.` or `..` segment, not under `_anki`; Phase 3's ruling R8). The card templates Export writes hold a side only as its Anki field name, and its label escaped (*Map, and record*).
- **One network module:** "`src/github/` is the only module that makes requests." `src/convert/` makes none; `sql.js` loads from a bundled chunk, never a CDN ("every library is bundled at a pinned version, with no runtime CDN"). The chunk is left out of the service worker's precache (council Y4), so the first `.apkg` on a device needs the network once, and the app says so.
- **The token** lives in memory only: never in a fixture, a test, a log or an error message.
- **Escapes:** an invisible or direction-turning character is written in code as its six-character `\u` escape, never as itself; Task 0a's `src/invisible-characters.test.ts` fails on any other, in `src/`, `e2e/` and `build/`.
- **Tiers** (the start council's D13; Q&A R1): Tier 1 covers Task 0 (it changes what the Library stores: its refresh and paste now refuse past Import's caps), Task 0a (`html.ts`, the escaping of HTML the app writes and reads for Anki, and the escape check), Task 1 (new runtime dependencies, `sql.js` and `fzstd`), Task 4 (`html.ts`'s and the fields' conversion of Anki's HTML), Task 5 (it decides a card's key, from the record or `chooseAnkiKey`), Task 6 (`writeApkg` writes the HTML and card templates Anki renders, and `ankiGuid` decides a note's identity), Task 7 (the Content Security Policy) and Task 8 (it skips the 10 MB file cap, first stores a package's media, and decides which stored deck an import replaces); Tasks 2, 3 and 9 are Tier 2. AGENTS.md's line: "**Tier 1** covers any change to `src/github/`, the sanitising in `src/render/` and the URL rule it applies (`src/format/values.ts`'s `resolveUrl`), the Content Security Policy, any change that stores, merges or deletes a learner's data on the device, any change to how a card's key or a direction's id is decided (`src/format`'s key rules, `parseKey` and `cardKey`; `src/convert/anki-key.ts`'s `chooseAnkiKey`; `src/progress`'s `directionId`), any change to the escaping or the URL rule of HTML the app writes for another program to render (`src/convert/html.ts`, the Anki writers and the card templates they write), and any new runtime dependency." Task 0a's edit to `src/github/ref.ts` is in that line too.
- **Each task's last step** follows AGENTS.md's loop. Its review is the task's tier: Tier 1 is Matt Pocock's `code-review` from the task's base, Standards and Spec in two subagents, plus the security checklist (secrets, permissions, network exposure, failing closed, injection, logging), one line each under `Rounds:`, and at most one re-review; Tier 2 is the same without the checklist, fixing Critical and Important, with a re-review only if a fix changed behaviour beyond its finding. The close is its own commit, its message by `docs/agents/close-task.txt`, written from `git diff --cached` (a Tier 1 task's says `Tier: 1` and puts the checklist's six lines under `Rounds:`): the plan with the task's boxes ticked and **Now** set to the next task, any ruling on the Phase 4 Q&A page, the spec's statuses; then the ledger line `Task N: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`); then CI green on the closing commit.
- **Commits:** each build step's commit has the subject the step gives, a body written from `git diff --cached` (what changed and why, and the output line that showed a new test failing), then the trailer paragraph `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task N` and `Co-Authored-By:`, the message in `"$(git rev-parse --git-dir)/COMMIT_MSG"`, `git commit -F`, the trailers checked with `git log -1 --format='%(trailers)'`; the files staged by path, the task's **Files** list.
- **Pinned versions** (published on or before 2026-11-16): `sql.js` 1.16.0, `fflate` 0.8.3, `fzstd` 0.1.1, `@types/sql.js` 1.4.11 (dev); Python `anki` 26.9.4 in the script's PEP 723 block (Phase 3's). Phase 1 pins `marked` 18.2.1, Vite 8.3.8, Vitest 5.1.0; Phase 3 pins `turndown` and its xlsx libraries, which resolve `fflate` to the same single 0.8.3 (council R20).
- **fflate's sync API** (`zipSync` to write, and its streaming `Inflate`, fed slices, to read a package's entries): an `.apkg` is read and written in one pass over bytes already in memory, so workers gain nothing.
- **Commands** go through `make`. `make test ARGS=<file>` runs one test file. Phase 4 adds no target: it extends Phase 3's `make anki-check`.

## Review Focus

The five inputs most likely to bite a person that the scenario rows don't name, each pinned by a test in the task that owns the code:

1. **A file that isn't the `.apkg` the app expects:** not a zip, a zip with no collection, a package from a newer Anki (`meta` version 4), one that unpacks past the limits (a zip entry that lies about its size, a zstd frame named many times, a frame asking for a 2 GB window), or a collection whose own SQL makes a few kilobytes answer with millions of rows. Expected: a sentence saying what's wrong and what to do, never a stack trace or a frozen tab, and the work done counted, never timed. Test: Task 2, `apkg-package.test.ts`'s "refuses …" and size-limit cases; Task 3, `apkg-collection.test.ts`'s view, trigger and generated-column cases.
2. **Media names Anki allows but URLs and Markdown don't:** spaces, parentheses, CJK, and thousands of names that clean to the same one; and files that aren't media at all (`.html`, `.js`). Expected: every picture and sound kept under a safe name, references rewritten, no file overwriting another, the numbering linear in the files, everything else left out with one warning. Test: Task 5, `apkg-read.test.ts`, "renames media …", "leaves out media …" and "numbers 4,000 media names …".
3. **A vocabulary deck whose first field repeats** (行 xíng and 行 háng) or is empty. Expected: the deck still imports, keyed on another unique field, or on a new `Anki ID` side, with a warning; a deck this app wrote comes back keyed as it was (Hanzi and Pinyin). Test: Task 5, "keys a deck whose first field repeats", and Task 6's round trip (S37).
4. **Hostile HTML in someone else's Anki deck** (`<script>`, `onerror`, `javascript:` links, and fields built to make a regex backtrack), raw HTML in a deck exported to Anki, and side names that would break or script a card template (`/ipa/`, `Say "it"`, `x}}<img src=x onerror=alert(1) y="`). Expected: imported values hold no HTML and render clean, each field read in one pass; exported fields hold the HTML escaped, and templates hold only Anki field names. Test: Task 4, `apkg-fields.test.ts`, "hostile HTML …" and "hostile fields, read once"; Task 6, `apkg-write.test.ts`'s field-name case and `make anki-check`'s render check.
5. **Exporting a deck whose media isn't on the device** (media is fetched when a card first shows it, so a repo deck's unseen pictures aren't stored). Expected: the `.apkg` is still made, and the page says in one note how many files it left out and what to do. Test: Task 9, `apkgExport.test.ts`, its `collectMedia` case and the export-notes case.

## Checked while planning

Facts the listings rely on, checked on 2026-11-30 against Anki's source (ankitects/anki at `7ae6c3d`) and against real exports made with Anki's own code (`anki` 26.9.4), and again at this re-plan:

- **Layouts** (`rslib/src/import_export/package/meta.rs`): a `meta` file holds protobuf `PackageMetadata { version = 1 }`: 1 is `collection.anki2`, 2 `collection.anki21`, 3 `collection.anki21b`; with no `meta`, `collection.anki21` means 2, else 1. Version 3 zstd-compresses the collection, the media map and every media file; versions 1 and 2 compress none of them. Every export also holds a stub `collection.anki2` that says "please update" (`colpkg/export.rs`, `write_dummy_collection`), so the reader must follow `meta`, never the stub.
- **Media** (`package/media.rs`, `proto/anki/import_export.proto`): files are stored under their index, `"0"`, `"1"`, …; the older map is JSON `{"0": "name.jpg"}`; the newer is `MediaEntries { repeated MediaEntry entries = 1 }`, `MediaEntry { string name = 1; uint32 size = 2; bytes sha1 = 3; optional uint32 legacy_zip_filename = 255 }`, the zip name being `legacy_zip_filename` when set, else the entry's index. A real map from Anki 26.9.4 is the test vector in Task 1. Anki's encoder streams, so its frames carry no content size: the map's `size` is a file's declared size, and a limit has to count while decompressing.
- **Schema 11** (`rslib/src/storage/schema11.sql`): tables `col`, `notes`, `cards`, `revlog`, `graves`; `col.models`, `col.decks`, `col.dconf` and `col.conf` are JSON; fields are joined by `\x1f`; tags are space-separated with a space at each end. The JSON keys Anki requires are those without `#[serde(default)]` in `notetype/schema11.rs`, `decks/schema11.rs` and `deckconfig/schema11.rs`.
- **Schema 18** (`storage/upgrades/schema14_upgrade.sql`, `schema15_upgrade.sql`): note types, fields, templates and decks move to tables; `notetypes.config` is protobuf `Notetype.Config` (`kind = 1`, 1 for cloze; `sort_field_idx = 2`; `css = 3`), `templates.config` is `Template.Config` (`q_format = 1`, `a_format = 2`); deck names use `\x1f` between levels where schema 11 uses `::`. The `col` JSON columns are empty. A real newer export holds every note type in the collection, used or not.
- **The `unicase` collation:** schema 18 declares `name text NOT NULL COLLATE unicase` on `notetypes`, `fields`, `templates`, `decks`, `deck_config` and `tags`. sql.js can't register a collation, and with it unregistered `SELECT * FROM fields` fails with "no query solution". Rewriting `sqlite_master` with `PRAGMA writable_schema` to drop the collation, then `PRAGMA writable_schema = RESET`, reloads the schema and reads every table with no export or reopen (the start council's reliability 9); a sql.js database can't create a `COLLATE unicase` column either, so fixtures create `COLLATE NOCASE` and rewrite it to `unicase` the same way. Checked with sql.js 1.16.0 (SQLite 3.54.1), which has `PRAGMA table_list` and `table_xinfo`; SQLite itself refuses a schema row whose `type` was forged to `table` over a view's statement.
- **Import matching** (`apkg/import/notes.rs`): an incoming note with a known GUID updates the existing note only if both use the same note type id and the incoming `mod` is newer (`UpdateCondition::IfNewer`, the default); a note type with a changed set of fields or templates is added as a copy, and its notes are skipped as "conflicting" unless the import ticks "Merge note types". Note and card ids must not be later than tomorrow (`dbcheck.rs`, `maybe_fix_invalid_ids`). Anki recomputes `sfld` and `csum` when it adds or updates a note (`notes/mod.rs`, `prepare_for_update`). Card type names must be unique in a note type (`idx_templates_name_ntid`); names such as `Hanzi → English` import fine.
- **Names Anki rewrites:** a field's name loses `:`, `{`, `}` and `"`, its ends' spaces and a leading `#`, `/` or `^` (`notetype/fields.rs`, `fix_name`); a card type's name loses the same characters (an export with `Say "it"` in a card type's name came back `Say it`, and the second import then skipped the note as conflicting), so card types are named from field names. Field names are unique whatever their case (`COLLATE unicase`).
- **The writer, imported by Anki:** this plan's `writeApkg`, exporting three decks twice (HSK 1 keyed on Hanzi and Pinyin with 行 twice, Named reactions, and Odd names), was imported twice by `anki` 26.9.4: 7 notes new, then 7 updated, 0 duplicated or conflicting, 12 cards both times; every note held the package's fields, tags and card types; a card given 3 reviews and a 7-day interval between the imports kept both; every card rendered with no template error and no `onerror`; the note type's CSS came back as written. Adding a direction between two exports made Anki skip the notes as conflicting unless "Merge note types" was ticked, which then updated them.
- **Speech in Anki** (`rslib/src/card_rendering/parser.rs`, `template_filters.rs`): `[anki:tts lang=zh_CN]你好[/anki:tts]` in a field is spoken; `{{tts zh_CN:Field}}` in a template speaks a field; `[sound:name]` plays a media file.
- **The listings, run (this re-plan, 2026-12-14):** every listing of Tasks 0a to 9, as printed here, was built in order in a scratch clone of `phase-4` (`origin` removed, never pushed), from the listing run's code for each task with this re-plan's changes, each task a commit; every block below is that commit's file, whole, or appears in it verbatim (checked by script). Per task, its new and changed tests were run against the task before it, and failed as each Step 2 says; then `make check` (the suite three times, `TZ=UTC` and `America/New_York` included, `tsc`, ESLint, the leak scan, the build and the browser tests) was green at every task: the suite, task by task, 1,132 tests (Task 0a; 1,127 on `main`), 1,139, 1,150 and 2 skipped, 1,170, 1,178, 1,207, 1,235 and 3 skipped, 1,251 and 4 skipped (Tasks 6 and 7), 1,259 and 1,268, the 4 skipped being the files only `make anki-check` runs; the browser tests 35, then 36 (Task 7), 40 (Task 8) and 41 (Task 9). `make anki-check` exited 0 after Tasks 1, 4, 5 and 6 as they were built, and on the last task's head, Anki's import of the three sample decks reading `found 7, new 7` then `found 7, new 0, updated 7`, 7 notes and 12 cards both times.
- **A jsdom pitfall:** in Vitest's jsdom environment `TextEncoder` (and so fflate's `strToU8`) returns a `Uint8Array` from another realm: `instanceof Uint8Array` is false, and `toEqual` fails against fflate's or sql.js's arrays with the same bytes. The tests compare bytes as text or plain arrays, and the code tests a blob with `typeof value === 'object'`.
- **Libraries:** sql.js's `dist/sql-wasm-inline.js` (965 KB) embeds the WebAssembly, runs in Vitest's jsdom and node environments and in a Vite 8.3.8 build (which warns that `node:fs` and `node:crypto` are externalized; those paths never run in a browser), as a chunk named `sql-wasm-inline-<hash>.js`. In Chromium, compiling it under `script-src 'self'` fails ("Compiling or instantiating WebAssembly module violates … script-src 'self'") and works with `'wasm-unsafe-eval'` added. fzstd decompresses frames with and without a content size; its streaming `Decompress` hands out a block (up to 128 KB) at a time, and a throw in its handler leaves `push`; it allocates the window a frame's header names before it decodes a byte. fflate's streaming `Inflate` gives each `push` its whole output in one call; its `unzipSync` inflates an entry's whole stream into a buffer of its declared size, dropping the rest. A zstd frame of raw or RLE blocks with no content size, as the test builder writes it, reads in fzstd and in libzstd 1.5.6. fflate 0.8.2 and 0.8.3 share their worker thresholds (160 000 and 524 288 bytes).

## Calls this plan makes

Agent's calls, each a design choice the spec and the council leave open; a reviewer may question any of them. Each is listed on the kickoff Q&A page's "Decided without Dan (planning)" (council G10), or on the Phase 4 Q&A page's *Decided without Dan* where this re-plan made it.

- **Which deck a note joins:** the deck of its card with the lowest `ord`; notes with no cards and note types no note uses are left out.
- **Names and paths:** an Anki deck with one note type keeps its name (`Languages::Chinese`); with several, each deck file is named `<deck> · <note type>`. The path follows the levels: `languages/chinese.txt`, built with Phase 3's `fileBase` and `suggestedPath`; a taken path, in any case, gets `-2` from Phase 3's `distinctPaths`. A package that makes one deck is Task 8's ruling (its file's name, as Phase 3's R11 has it for Anki text, recommended).
- **Tags:** a `Tags` side (`Tags 2` if a field already has that name, the record's tags side for a package this app wrote), last, only when some note has tags or the record names one.
- **Format:** blocks (`.md`) when any value holds a line break, else a table (`.txt`, tab-separated).
- **Media:** renamed to letters, digits, `.`, `_` and `-` (others become `_`), `-2` on a clash in any case; only files a deck names go with it; files named but missing, or not on the allowlist, are each one warning naming the first ten.
- **Card types on import:** a front showing no field is left out with a warning; a back showing no other field reveals every other side; two card types with the same prompt and first revealed side keep the first (council G9); a `{{tts …}}` filter sets the deck's `tts` and says the side shows as text here.
- **Card types on export:** named `<prompt> → <first revealed>` from their sides' Anki field names (Anki matches card types by name, so the name stays while later reveals change), each revealed side under its name on the back, hidden when empty; note type `flashcards: <deck>`, its id and the Anki deck's derived from the deck name; every note's `mod` the export time, which is what makes Anki update rather than skip; no card for an empty prompt; `tts:` as Anki's tts tag when the deck has a `tts` language, `smiles:` as text, 1 to 6 Hanzi as grid cells the note type's CSS draws.
- **The size limits:** 128 MB a file, 256 MB a package, unpacked and kept (council S16 left the numbers open; Q&A R2 lowered the package's from 512 MB until Dan's phone check shows 512 MB holds).
- **sql.js's inline build**, loaded on first use as its own chunk and left out of the precache, and `'wasm-unsafe-eval'` in the policy's `script-src` (Task 7, Tier 1).
- **Anki's own code as a test tool:** Phase 3's `scripts/anki_check.py` gains `export` and `import`, and its `make anki-check` runs them (council Y6). It never ships, and `make check` doesn't run it (it downloads Anki's wheel); Tasks 1, 4, 5 and 6, the phase end, and a monthly CI run do (council R15). The check by eye in Anki desktop is offered to Dan after the merge and holds nothing up.

***

### Task 0a: Read htmlToMarkdown's spans once, and check for invisible characters

**Tier:** 1 (`src/convert/html.ts`, which reads Anki's HTML for Import, and `src/github/ref.ts`; Q&A R1) · **Scenarios:** S31, S33 (`htmlToMarkdown` reads every Anki field), S71 (a hostile file)

New at Phase 4's start (the start council's D3, its `main` part, and simplicity 5). Phase 3's `htmlToMarkdown` finds `\[…\]`, `\(…\)` and `[sound:…]` with three regexes (`src/convert/html.ts:199–201`) that rescan to the field's end from every opener with no closer: a field of 20,000 `[sound:` (140,000 characters) costs about 2.8 billion steps, and a 280 KB Anki-text file within every Phase 3 cap took 16 s through `readImport`, with the tab frozen. This task replaces them with one scan, `replaceSpans`, that reads each span's closer once and stops at an opener with no closer after it; Task 4 reuses it. It escaped from Phase 3's Task 4 (Tier 2), found by the Phase 4 start council. The escape rule, broken by the file tools in six of Phase 3's tasks, becomes a test, after the four lines that break it today are fixed.

**Files:**
- Modify: `src/convert/html.ts`, `src/github/ref.ts`
- Test: `src/convert/html.test.ts`, `src/github/ref.test.ts`, `src/invisible-characters.test.ts` (new)

**Interfaces:**
- Consumes: Phase 3's `htmlToMarkdown(html: string): string` (`src/convert/html.ts`: its `OPEN`/`CLOSE` placeholders, `keep`, `texOf`, `decodeEntities`, and `unescapeWork`, the pattern for a work counter), `html.test.ts`'s imports from `./html`; Phase 2's `CONTROL_OR_DIRECTION` in `src/github/ref.ts` and its test "refuses a C0 or C1 control character, and every mark or override …" in `src/github/ref.test.ts`.
- Produces: in `src/convert/html.ts`, `spanWork: { scanned: number }` (tests only) and `replaceSpans(text, open, close, least, replace)`, which Task 4 exports and reuses; `src/invisible-characters.test.ts`.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Write the failing tests.** In `src/convert/html.test.ts`, `spanWork` joins the import from `./html`:

```ts
import { exportTarget, htmlToMarkdown, markdownToHtml, spanWork, ttsFromAnki, ttsToAnki, unescapeWork } from './html';
```

and at the end of the file:

```ts
// An opener with no closer made each pre-pass rescan the rest of the field: 20,000 of [sound: (a
// 140,000-character field) cost about 2.8 billion regex steps, four times as many for each doubling,
// and a 280 KB Anki-text file took 16 s (the Phase 4 start council's reliability 2).
describe("htmlToMarkdown's maths and sound passes read a field once (the Phase 4 start council's reliability 2)", () => {
  const scannedFor = (html: string): number => {
    spanWork.scanned = 0;
    htmlToMarkdown(html);
    return spanWork.scanned;
  };

  it.each([
    ['[sound:', '[sound:'.repeat(20_000)],
    ['\\[', '\\['.repeat(20_000)],
    ['\\(', '\\('.repeat(20_000)],
  ])('reads a field of %s openers with no closer once in each of its three passes', (_, html) => {
    expect(scannedFor(html)).toBeLessThanOrEqual(3 * html.length);
  });

  it('keeps every closed span as before, and an opener with no closer as text', () => {
    expect(htmlToMarkdown('\\[x^2\\] and \\(y\\) [sound:a b.mp3] then \\[ open')).toBe('$$x^2$$ and $y$ [sound:a b.mp3] then \\\\[ open');
    expect(htmlToMarkdown('[sound:a.mp3] then [sound: open')).toBe('[sound:a.mp3] then [sound: open');
    expect(htmlToMarkdown('\\[\\]x\\]')).toBe('$$\\]x$$');
  });
});
```

`src/invisible-characters.test.ts` (every `\u` in it is its six characters):

```ts
// @vitest-environment node
// An invisible character, or one that turns the text's direction, is written in code as its \u
// escape, never as itself: no reader or reviewer sees it, and a copy can drop or change it. The rule
// was broken by the file tools in six of Phase 3's tasks, each slip caught only by reading (its
// retro), so this test is the check (the Phase 4 start council's simplicity 5).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const FOLDERS = ['src', 'e2e', 'build'];
// U+00AD, U+061C, U+180E, U+200B to U+200F, U+202A to U+202E, U+2060 to U+2069, U+FEFF, and the private-use area.
const INVISIBLE = /[\u00ad\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff\ue000-\uf8ff]/u;

const files = (folder: string): string[] =>
  readdirSync(folder, { recursive: true, withFileTypes: true }).flatMap((entry) => (entry.isFile() ? [join(entry.parentPath, entry.name)] : []));

describe('invisible and direction characters', () => {
  it('appear in src/, e2e/ and build/ only as \\u escapes', () => {
    const found = FOLDERS.flatMap(files).flatMap((path) =>
      readFileSync(path, 'utf8')
        .split('\n')
        .flatMap((line, i) => {
          const at = line.search(INVISIBLE);
          return at < 0 ? [] : [`${path}:${i + 1}: U+${(line.codePointAt(at) ?? 0).toString(16).toUpperCase().padStart(4, '0')}`];
        }),
    );
    expect(found).toEqual([]);
  });
});
```

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS="src/convert/html.test.ts src/invisible-characters.test.ts"`. Expected: the three `spanWork` cases FAIL with `TypeError: Cannot set properties of undefined (setting 'scanned')`, the case on closed spans passes, and the invisible-character test FAILs, `AssertionError: expected [ …(4) ] to deeply equal []`, listing `src/github/ref.test.ts:80: U+061C`, `:85: U+202E`, `:87: U+200D` and `src/github/ref.ts:54: U+061C`.

- [ ] **Step 3: Write the code.** In `src/convert/html.ts`, the scan goes before `htmlToMarkdown`'s doc comment, and `htmlToMarkdown`'s first lines, through its `safe`, become:

```ts
/** For tests: how many characters htmlToMarkdown's delimiter scans read (work, never time). */
export const spanWork = { scanned: 0 };

/**
 * Each `open` … `close` span of `text`, left to right, through `replace` (given the span's inner text,
 * of at least `least` characters, and the span whole), as a global regex with a lazy or negated middle
 * would find them, but read once: an opener with no closer after it ends the scan, since no later one
 * has a closer either. The regexes rescanned to the end from every such opener, so a field of them
 * cost time quadratic in its length (the Phase 4 start council's reliability 2).
 */
function replaceSpans(text: string, open: string, close: string, least: number, replace: (inner: string, whole: string) => string): string {
  let out = '';
  let from = 0;
  for (;;) {
    const start = text.indexOf(open, from);
    const end = start < 0 ? -1 : text.indexOf(close, start + open.length + least);
    spanWork.scanned += (end < 0 ? text.length : end + close.length) - from;
    if (end < 0) return out + text.slice(from);
    out += text.slice(from, start) + replace(text.slice(start + open.length, end), text.slice(start, end + close.length));
    from = end + close.length;
  }
}

/** Anki field HTML → the Markdown a side holds. */
export function htmlToMarkdown(html: string): string {
  const kept: string[] = [];
  const keep = (text: string) => `${OPEN}${kept.push(text) - 1}${CLOSE}`;
  // The two placeholder characters can't be in the input: a private-use character there would be mistaken for one.
  const scrubbed = html.replace(/[\uE000\uE001]/g, '\uFFFD');
  const display = replaceSpans(scrubbed, '\\[', '\\]', 1, (tex) => keep(`$$${texOf(tex)}$$`));
  const inline = replaceSpans(display, '\\(', '\\)', 1, (tex) => keep(`$${texOf(tex)}$`));
  const safe = replaceSpans(inline, '[sound:', ']', 0, (_, sound) => {
    // Kept as written only if it holds no angle bracket once decoded; otherwise turndown sees it as text.
    const decoded = decodeEntities(sound);
    return /[<>]/.test(decoded) ? sound : keep(decoded);
  });
```

(the rest of `htmlToMarkdown`, from `return unescape(turndown.turndown(safe))`, stays). In `src/github/ref.ts`, line 54, whose character class holds the characters themselves, becomes:

```ts
const CONTROL_OR_DIRECTION = /[\p{Cc}\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/u;
```

and in `src/github/ref.test.ts` the three lines that hold them, 80, 85 and 87, become:

```ts
    const direction = ['\u061c', '\u200e', '\u200f', '\u202a', '\u202b', '\u202c', '\u202d', '\u202e', '\u2066', '\u2067', '\u2068', '\u2069'];
```

```ts
    expect(isLocalName('\u202etxt.exe')).toBe(false);
```

```ts
    for (const name of ['قاموس.txt', 'עברית.txt', 'emoji 👩\u200d🔬.txt', 'é.txt']) expect(isLocalName(name)).toBe(true);
```

Write each with a script or an editor that keeps `\u` as typed (`node -e` with the line as a JS string, `\\u` for each); then `node -e` over the four lines, printing each character's code point, shows none above U+007F but the Arabic, Hebrew and emoji letters of line 87.

- [ ] **Step 4: Run the checks; they pass.** `make test ARGS="src/convert/html.test.ts src/invisible-characters.test.ts src/github/ref.test.ts src/convert/anki-text.test.ts"`, then `make check`.

- [ ] **Step 5: Commit** `fix(convert): 🤖 read htmlToMarkdown's maths and sound spans in one pass`, its body saying "escaped from Phase 3 Task 4 (Tier 2), found by the Phase 4 start council" with the 2.8-billion-step field and the 16 s file; the `ref.ts` lines and the new test in the same commit, as the rule they make a check.

- [ ] **Step 6: Review, look forward, close (Tier 1).** The review is given this task, S31, S33, S71, the start council's reliability 2 and simplicity 5, and AGENTS.md's escape rule; its checklist's injection line weighs that `replaceSpans` finds the same spans the regexes did (the closed-span case), and its failing-closed line that an opener with no closer stays text. **Forward:** Task 4 exports `replaceSpans` and reuses it for `[sound:]`. **Docs:** none (an internal function; the escape rule is AGENTS.md's). **Close:** **Now** `Task 0: Import caps side names times cards, in every reader, open.`

***

### Task 0: Import caps side names times cards, in every reader

**Tier:** 1 (it changes what the Library stores: its refresh of a repo and its paste now refuse past Import's caps; Q&A R1) · **Scenarios:** S71

Every card keeps its values under its side names, so a deck's record holds those names once per card. Within every cap Phase 3 set, a 6.6 MB CSV of 64 sides with 200-character names over 49,999 rows stores a 661 MB record: one write when it is studied here, and the whole of it read at every start. A lower name cap doesn't close it without refusing plausible names. This task adds one product check, the side names' length times the cards that keep them, to every reader Import uses, before any card is built, beside the side and name caps; Task 5 holds an `.apkg` to it too. Phase 3's carried Important (its phase-end row "Wave 4b re-review: names times cards").

The start council found the caps opt-in per call, and the Library's refresh, which reads other people's repos, passing none: a 2 MB public deck read as 262,277 cards and 3.4 billion characters of side names, which `JSON.stringify` can't write (simplicity 2, the start council's D10). So the caps become one object, `IMPORT_LIMITS`, which Import's readers, the refresh and the paste all pass (Q&A R5: a repo deck past a cap is skipped, with its reason, as an unreadable file is).

**The ruling** (the Phase 4 Q&A page's next R, decided without Dan; it changes S71's expected outcome, as R14 did): Import refuses a file whose side names, counted once for each card that would keep them, come to more than 100,000,000 characters: 64 sides of about 31 characters over 50,000 cards, about the record an honest deck at the caps with the recipes' longest names (25 characters) makes. A table counts its rows, a block deck the lines of `---` after its front matter plus one, an Anki text file its `#columns:` names times its notes, and a package (Task 5) each note type's fields, with the two sides a deck can add, times its notes. If wrong, a real deck with long side names and many cards is refused with a sentence saying to shorten the names or split the deck: 64 names of 200 characters allow 7,812 cards.

**Files:**
- Modify: `src/convert/limits.ts`, `src/format/types.ts`, `src/format/settings.ts`, `src/format/index.ts`, `src/format/table.ts`, `src/format/blocks.ts`, `src/convert/import.ts`, `src/convert/xlsx.ts`, `src/convert/anki-text.ts`, `src/ui/library/refresh.ts`, `src/ui/library/LibraryPage.tsx`
- Modify: `docs/deck-format.md` (*Importing a file*), the spec (*Spreadsheets*; S71), `docs/architecture.md` (`ReadLimits`, `tooManyNameCopies`, `limits.ts`)
- Test: `src/convert/import.test.ts`, `src/ui/library/refresh.test.ts`, `src/ui/library/LibraryPage.test.tsx`

**Interfaces:**
- Consumes: Phase 3's `src/convert/limits.ts` (`MAX_IMPORT_COLUMNS`, `MAX_NAME_CHARS`), `ReadLimits { maxSides?: number; maxNameChars?: number }` (`src/format/types.ts`, not yet in the barrel) and `longName` (`src/format/settings.ts`, in the barrel), each reader's place for them: `buildDeck` in `table.ts` (which `readTable` and `deckFromRows` share) and `readBlocks` in `blocks.ts`, each right after its `longName` check; `readAnkiText`'s labels budget (`copies > MAX_IMPORT_BYTES`); the limits `readXlsx` passes `deckFromRows` and `readAny` passes `parseDeck`; the Library's `refreshRepo` (`src/ui/library/refresh.ts`, `parseDeck(read.text, file.path)`, a file that doesn't read skipped with its first error as the reason) and its paste (`PasteDeck` in `LibraryPage.tsx`, two `parseDeck` calls, the first error shown in the form's alert), which import from `src/convert` only `paths.ts`, never its barrel (it brings the spreadsheet libraries into the main chunk). `readWork.cards` (`src/format/work.ts`) counts the cards the readers built; `import.test.ts` has `file(body, name)` and imports `strToU8`, `zipSync` and `readWork`; `refresh.test.ts` has `github(repo, files)`, a fake api.github.com, and `listDecks`; `LibraryPage.test.tsx` renders `App` and finds the form named "Paste a deck".
- Produces: `MAX_NAME_COPIES = 100_000_000` and `IMPORT_LIMITS: ReadLimits` (`src/convert/limits.ts`); `ReadLimits.maxNameCopies?: number`, and `ReadLimits` in the `src/format` barrel; `tooManyNameCopies(what: string, decks: readonly { sides: readonly string[]; cards: number }[], max: number | undefined): Issue | null` in the `src/format` barrel (Task 5's `.apkg` reader uses it).

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Write the failing tests.** In `src/convert/import.test.ts`, before `it('turns an error a reader throws into a message', …)`, with a blank line after it:

```ts
  // Every card keeps its values under its side names, so a record holds the names once per card: 64
  // names of 200 characters over 49,999 rows, a 6.6 MB file, made a 661 MB record (wave 4b's re-review,
  // Q3; Phase 4's Task 0 ruling). 64 names of 200 characters are 12,800 characters a card.
  describe('side names times cards, checked before any card is built', () => {
    const NAMES = Array.from({ length: 64 }, (_, i) => `${String(i).padStart(2, '0')}${'N'.repeat(198)}`);
    const rows = (n: number) => Array.from({ length: n }, (_, i) => `x${i}`);
    const csvOf = (cards: number) => `${[NAMES.join(','), ...rows(cards)].join('\n')}\n`;
    const mdOf = (cards: number) => `---\nsides: [${NAMES.join(', ')}]\n---\n${`${NAMES[0] ?? ''}: x\n---\n`.repeat(cards)}`;
    const ankiOf = (cards: number) => ['#separator:tab', '#html:true', `#columns:${NAMES.join('\t')}`, ...rows(cards), ''].join('\n');
    // The app's table saved as a workbook: its header lines are the first sheet's first rows.
    const xlsxOf = (cards: number) => {
      const cell = (row: number, text: string) => `<row r="${row}"><c r="A${row}" t="inlineStr"><is><t>${text}</t></is></c></row>`;
      const sheet = [cell(1, '#separator:Pipe'), cell(2, `#columns:${NAMES.join('|')}`), ...rows(cards).map((text, i) => cell(i + 3, text))].join('');
      const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
      const rels = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
      return zipSync({
        'xl/workbook.xml': strToU8(`<workbook xmlns="${main}" xmlns:r="${rels}"><sheets><sheet name="cards" sheetId="1" r:id="rId1"/></sheets></workbook>`),
        'xl/_rels/workbook.xml.rels': strToU8(
          `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rels}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
        ),
        'xl/worksheets/sheet1.xml': strToU8(`<worksheet xmlns="${main}"><sheetData>${sheet}</sheetData></worksheet>`),
      });
    };
    const said = (what: string, copies: number) =>
      `${what}'s side names, kept with every card, come to as many as ${copies.toLocaleString('en')} characters; a deck from a file can keep 100,000,000 at most. Shorten the side names, or split the cards into smaller decks.`;

    it.each([
      ['.csv', () => file(csvOf(7_813), 'names.csv'), 'names', 12_800 * 7_813],
      ['.md', () => file(mdOf(7_813), 'names.md'), 'names', 12_800 * 7_814],
      ['.xlsx', () => file(xlsxOf(7_813), 'names.xlsx'), 'names', 12_800 * 7_813],
      ['an Anki text file', () => file(ankiOf(7_813), 'names.txt'), 'names.txt', 12_800 * 7_813],
    ])('refuses %s whose 64 names of 200 characters 7,813 cards would keep, with no card built', async (_, make, what, copies) => {
      readWork.cards = 0;
      expect(await readImport(make())).toEqual({ ok: false, errors: [{ line: 0, message: said(what, copies) }] });
      expect(readWork.cards).toBe(0);
    });

    it('reads one that 7,812 cards keep: 99,993,600 characters', async () => {
      const read = await readImport(file(csvOf(7_812), 'names.csv'));
      expect(read.ok && read.decks[0]?.deck.cards.length).toBe(7_812);
    });
  });
```

A block deck's cards are counted as its lines of `---` after the front matter, plus one for a last card with none, so the `.md` case's bound is 7,814. In `src/ui/library/refresh.test.ts`, after the `../../format` import:

```ts
import { readWork } from '../../format/work';
```

and, before `it('S16: skips a deck file too large to read, with the reason', …)`:

```ts
  it("S71: a repo deck past Import's caps is skipped with the reason before any card is built, as a file picked for Import is (the Phase 4 start council's simplicity 2)", async () => {
    // 64 names of 200 characters, which 7,813 cards would keep: 100,006,400 characters, in a file of 28 KB.
    const names = Array.from({ length: 64 }, (_, i) => `${String(i).padStart(2, '0')}${'N'.repeat(198)}`);
    github('wide', [{ path: 'names.txt', text: `#columns:${names.join('|')}\n${'x\n'.repeat(7_813)}` }]);
    readWork.cards = 0;
    const report = await refreshRepo({ owner: 'learner', repo: 'wide' });
    expect(report.skipped).toEqual([
      { path: 'names.txt', reason: "names's side names, kept with every card, come to as many as 100,006,400 characters; a deck from a file can keep 100,000,000 at most. Shorten the side names, or split the cards into smaller decks.", kept: false },
    ]);
    expect(readWork.cards).toBe(0);
    expect(await listDecks()).toEqual([]);
  });

```

In `src/ui/library/LibraryPage.test.tsx`, in `describe('Paste a deck', …)`, before `it('a fenced paste that does not read shows the deck text in the box, …')`:

```ts
  it("S71: a paste past Import's caps is refused with the reason, as a file picked for Import is (the Phase 4 start council's simplicity 2)", async () => {
    render(<App />);
    const box = await screen.findByRole('form', { name: 'Paste a deck' });
    await userEvent.click(box.querySelector('textarea') as HTMLTextAreaElement);
    const sides = Array.from({ length: 65 }, (_, i) => `S${i + 1}`);
    await userEvent.paste(`#columns:${sides.join('|')}\n${sides.join('|')}\n`);
    await userEvent.click(screen.getByRole('button', { name: 'Study this deck' }));
    expect((await within(box).findByRole('alert')).textContent).toBe('pasted has 65 sides; a deck from a file can have 64.');
  });

```

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS="src/convert/import.test.ts src/ui/library/refresh.test.ts src/ui/library/LibraryPage.test.tsx"`. Expected: the four refusals FAIL, each `AssertionError: expected { ok: true, decks: [ { …(4) } ] } to deeply equal { ok: false, …(1) }`, and the read of 7,812 cards passes; the refresh case FAILs, `AssertionError: expected [] to deeply equal [ { path: 'names.txt', …(2) } ]`; the paste case FAILs, `TestingLibraryElementError: Unable to find role="alert"`.

- [ ] **Step 3: Write the code.** `src/convert/limits.ts`, after its header comment:

```ts
import type { ReadLimits } from '../format';
```

and after `MAX_NAME_CHARS`:

```ts
/**
 * The most characters a file's side names may come to, counted once for each card that keeps them:
 * every card stores its values under its side names, so 64 names of 200 characters over 49,999 rows
 * (a 6.6 MB file) made a 661 MB record (wave 4b's re-review, Q3; Phase 4's Task 0 ruling). 64 sides
 * of about 31 characters over 50,000 cards; the recipe decks' names (25 characters at most) stay
 * well within it.
 */
export const MAX_NAME_COPIES = 100_000_000;
/**
 * Import's caps on what a deck file names, as one object every reader of a file from outside the app
 * is given: Import's (readAny, readXlsx), and the Library's refresh of a repo and its paste, which
 * passed none (the Phase 4 start council's simplicity 2: a 2 MB repo deck made a record too large to
 * store). A deck past one is refused with its sentence before any card is built.
 */
export const IMPORT_LIMITS: ReadLimits = { maxSides: MAX_IMPORT_COLUMNS, maxNameChars: MAX_NAME_CHARS, maxNameCopies: MAX_NAME_COPIES };
```

`src/format/types.ts`, in `ReadLimits`, after `maxNameChars`:

```ts
  /** The most characters the side names may come to, counted once for each card that keeps them. */
  maxNameCopies?: number;
```

`src/format/settings.ts`, after `longName`:

```ts
/**
 * Import's cap on side names times cards, as the readers apply it once they know the sides and how
 * many cards there can be, before any card is built: every card keeps its values under its side
 * names, so a deck's record holds them once per card (wave 4b's re-review, Q3; Phase 4's Task 0
 * ruling). `decks` are what one file makes, each its sides and its cards at most; an issue when their
 * names, counted once per card, come to more than `max` characters, else null. `what` names the file
 * or the deck.
 */
export function tooManyNameCopies(what: string, decks: readonly { sides: readonly string[]; cards: number }[], max: number | undefined): Issue | null {
  if (max === undefined) return null;
  const copies = decks.reduce((sum, d) => sum + d.sides.reduce((length, side) => length + side.length, 0) * d.cards, 0);
  if (copies <= max) return null;
  return {
    line: 0,
    message: `${what}'s side names, kept with every card, come to as many as ${copies.toLocaleString('en')} characters; a deck from a file can keep ${max.toLocaleString('en')} at most. Shorten the side names, or split the cards into smaller decks.`,
  };
}
```

`src/format/index.ts`: the types line and the settings line become

```ts
export type { Card, Deck, DeckFormat, DeckSettings, Direction, Issue, ParseResult, ReadLimits, ReadResult, SettingName, SourceLines, TableLayout } from './types';
```

```ts
export { formatDirection, longName, nameFromFile, separatorFromHeader, tooManyNameCopies } from './settings';
```

`src/format/table.ts`: `tooManyNameCopies` joins the import from `./settings` (after `sideNames`), and in `buildDeck`, after `if (tooLong) return { ok: false, errors: [tooLong] };`:

```ts
  // And the names times the cards that keep them: each row is a card at most.
  const tooMany = tooManyNameCopies(header('deck') || nameFromFile(fileName), [{ sides, cards: cardRows.length }], limits.maxNameCopies);
  if (tooMany) return { ok: false, errors: [tooMany] };
```

`src/format/blocks.ts`: `tooManyNameCopies` joins the import from `./settings` (after `sideNames`), and in `readBlocks`, after `if (tooLong) return { ok: false, errors: [tooLong] };`:

```ts
  // And the names times the cards that keep them: a card ends at a line of ---, or at the file's end.
  const cardsAtMost = lines.slice(close + 1).filter((line) => CARD_END.test(line)).length + 1;
  const tooMany = tooManyNameCopies(asText(front.deck) || nameFromFile(fileName), [{ sides, cards: cardsAtMost }], limits.maxNameCopies);
  if (tooMany) return { ok: false, errors: [tooMany] };
```

`src/convert/import.ts`: its import from `./limits` and `readAny`'s `parseDeck` call become

```ts
import { IMPORT_LIMITS, MAX_IMPORT_BYTES, MAX_IMPORT_COLUMNS, MAX_IMPORT_ROWS } from './limits';
```

```ts
  const read = parseDeck(decoded.text, file.name, IMPORT_LIMITS);
```

`src/convert/xlsx.ts`: its import from `./limits` and `readXlsx`'s `deckFromRows` call become

```ts
import { IMPORT_LIMITS, MAX_IMPORT_CHARACTERS, MAX_IMPORT_COLUMNS, MAX_IMPORT_ROWS, MAX_XLSX_BYTES } from './limits';
```

```ts
  const read = deckFromRows(headerLines, cards, fileName, IMPORT_LIMITS);
```

`src/convert/anki-text.ts`: its imports from `../format` and `./limits` become

```ts
import { cardKey, checkRead, classifyValue, clip, count as counted, deckFromRows, differences, formatDirection, longName, nameFromFile, readRows, separatorFromHeader, tooManyNameCopies, type Deck, type Issue } from '../format';
```

```ts
import { MAX_IMPORT_BYTES, MAX_IMPORT_COLUMNS, MAX_NAME_CHARS, MAX_NAME_COPIES } from './limits';
```

and in `readAnkiText`, after the labels budget's `if (copies > MAX_IMPORT_BYTES) { … }` and before the comment on `speech.lang`, with a blank line after it:

```ts
  // And the field names times the notes that keep them, over the whole file: each note is a card of one
  // of its decks (Phase 4's Task 0 ruling). Without #columns: the names are Anki's own or "Field N".
  const tooMany = tooManyNameCopies(fileName, [{ sides: labels ?? [], cards: notes.length }], MAX_NAME_COPIES);
  if (tooMany) return { ok: false, errors: [tooMany] };
```

`src/ui/library/refresh.ts`, before its `../../format` import:

```ts
import { IMPORT_LIMITS } from '../../convert/limits';
```

and its `parseDeck` call becomes

```ts
        result = parseDeck(read.text, file.path, IMPORT_LIMITS); // Import's caps, as a file picked for Import meets them
```

`src/ui/library/LibraryPage.tsx`: the comment over its `../../convert/paths` import and the import before it become

```ts
// limits.ts and paths.ts alone, never the src/convert barrel, which brings the spreadsheet libraries into the main chunk.
import { IMPORT_LIMITS } from '../../convert/limits';
```

and its two `parseDeck` calls become

```ts
    let result = parseDeck(deckText, first, IMPORT_LIMITS); // Import's caps, as a file picked for Import meets them
```

```ts
    if (fileName !== first) result = parseDeck(deckText, fileName, IMPORT_LIMITS);
```

`docs/deck-format.md`, *Importing a file*: "deck of more than 64 sides; a deck name or side name of more than 200 characters; and a workbook whose cells hold" becomes "deck of more than 64 sides; a deck name or side name of more than 200 characters; side names that the cards would keep past 100,000,000 characters in all (every card keeps each side's name, so 64 names of 200 characters allow 7,812 cards); and a workbook whose cells hold", and "all, a value shown in many cells counted in each. A review log" becomes "all, a value shown in many cells counted in each. The Library holds a repo's deck file, and a pasted deck, to the same caps on sides, names and side names times cards: a repo deck past one is listed as skipped, with the reason. A review log".

The spec, *Spreadsheets*: "security F7, and R14 at its end, decided without Dan). The total of side names times cards isn't capped yet: carried to Phase 4's start." (it runs over a line break) becomes "security F7, and R14 at its end, decided without Dan), and side names that the cards would keep past 100 million characters in all (Phase 4's Task 0 ruling, decided without Dan); the caps on sides and names hold for a repo's deck and a pasted one too (Phase 4's R5)." S71's row: in its expected outcome, "10 million characters in a workbook's cells) is read (agent's rulings R1 and R14, decided without Dan)" becomes "10 million characters in a workbook's cells; side names times cards, 100 million characters) is read (agent's rulings R1, R14 and Phase 4's Task 0, decided without Dan)".

`docs/architecture.md`, *Module interfaces*: the `types.ts` line becomes

```ts
// types.ts: ReadLimits { maxSides?: number; maxNameChars?: number; maxNameCopies?: number }, Import's caps, checked before a reader builds any card
```

after the `longName` line, add

```ts
export function tooManyNameCopies(what: string, decks: { sides: string[]; cards: number }[], max?: number): Issue | null;  // side names × cards past max
```

and the second `limits.ts` line becomes these two

```ts
// limits.ts: MAX_NAME_CHARS (200), the longest deck or side name a file Import reads may give; MAX_NAME_COPIES (100 M), side names × cards
// limits.ts: IMPORT_LIMITS, the ReadLimits that Import, the Library's refresh and its paste give every reader: sides, names, names × cards
```

(`src/architecture.test.ts` fails until the barrel's new names are there; each line stays within its 160 characters.)

- [ ] **Step 4: Run the checks; they pass.** `make test ARGS="src/convert/import.test.ts src/ui/library/refresh.test.ts src/ui/library/LibraryPage.test.tsx"`, `make test ARGS=src/architecture.test.ts`, then `make check`.

- [ ] **Step 5: Commit** `fix(import): 🤖 refuse side names the cards would keep past 100 million characters`, its body naming the 661 MB record, the readers and the Library's two callers that now pass `IMPORT_LIMITS`, and the three failing lines of Step 2.

- [ ] **Step 6: Review, look forward, close (Tier 1).** The review is given this task, S71, the spec's *Spreadsheets*, Phase 3's rulings R1 and R14, and Q&A R5; its checklist's failing-closed line weighs that a repo deck past a cap is skipped with its reason and stores nothing, and the paste shows the reason and stores nothing. **Forward:** Task 5's caps consume `tooManyNameCopies` and `IMPORT_LIMITS`. **Docs:** Step 3's; grep the docs for "names times cards" and "carried to Phase 4" and fix what this made untrue. **Close:** **Now** `Task 1: Check Anki's package formats with Anki's own code, open.`; the cap on the Phase 4 Q&A page as the next R, decided without Dan; S71's status stays partly built, its note naming what is left: a package's caps, Tasks 2, 3, 5 and 8.

***

### Task 1: Check Anki's package formats with Anki's own code

**Tier:** 1 (new runtime dependencies: `sql.js` and `fzstd`) · **Scenarios:** S33, S34 (the layouts' facts)

This is the spec's open item "The newer `.apkg` layout (zstd, protobuf media map) is checked against a real export from current Anki at Phase 4's start". The export comes from Anki's own code (the `anki` package is Anki's Rust core with its Python layer), so no binary file is committed and no [Dan] step is needed. Since the start council, `readProto` builds only the fields its caller asks for, within a field budget the caller shares with the messages inside (an automated review of the re-plan: a small media map of many tiny entries built millions of objects), and `loadSqlJs` forgets a failed start as it forgets a failed load (reliability 11). The test-only WebAssembly zstd encoder is gone (simplicity 7): Task 2's builder writes frames itself.

**Files:**
- Modify: `package.json`, `package-lock.json` (the four pins)
- Create: `src/convert/protobuf.ts`, `src/convert/sqlite.ts`, `src/convert/sql-wasm-inline.d.ts`
- Modify: `scripts/anki_check.py` (Phase 3's: the `export` command), `Makefile` (Phase 3's `anki-check`: two steps), the spec (*Open items*)
- Test: `src/convert/protobuf.test.ts`, `src/convert/sqlite.test.ts`, `src/convert/apkg-real.test.ts`

**Interfaces:**
- Consumes: Phase 1's `Makefile` (its `node_modules` target; `make test ARGS=<file>` is `npx vitest run $(ARGS)`), Vitest's jsdom environment; Phase 3's `scripts/anki_check.py` (PEP 723 `anki==26.9.4`; commands as `name(args: list[str]) -> int` in `COMMANDS`, `main()` dispatching on `sys.argv[1]` and exiting 2 with the docstring on an unknown one) and its `make anki-check` recipe (`DIR=<folder>` keeps the files).
- Produces:
  - `src/convert/protobuf.ts`: `interface ProtoField { field: number; wire: 0 | 1 | 2 | 5; value: bigint | Uint8Array }`, `interface ProtoBudget { fields: number }`, `class ProtoError extends Error`, `readProto(bytes: Uint8Array, budget?: ProtoBudget, only?: readonly number[]): ProtoField[]` (a `RangeError` past the budget), `protoHas(fields, field): boolean`, `protoUint(fields, field): number`, `protoBytes(fields, field): Uint8Array`, `protoString(fields, field): string`, `protoMessages(fields, field, budget?, only?): ProtoField[][]`.
  - `src/convert/sqlite.ts`: `SQL_JS_OFFLINE: string`, `SQL_JS_FAILED: string`, `loadSqlJs(): Promise<SqlJsStatic>`, `openDatabase(bytes?: Uint8Array): Promise<Database>` (types from `sql.js`).
  - `scripts/anki_check.py export DIR`; `make anki-check` exporting `latest.apkg` and `legacy.apkg` with Anki's own code into its folder and running `src/convert/apkg-real.test.ts` on them.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Write the failing tests.** `src/convert/protobuf.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  ProtoError,
  protoBytes,
  protoHas,
  protoMessages,
  protoString,
  protoUint,
  readProto,
} from './protobuf';

const hex = (text: string): Uint8Array =>
  new Uint8Array((text.match(/../g) ?? []).map((byte) => parseInt(byte, 16)));

// The media map of a real export from Anki 26.9.4, unzstd-ed: two MediaEntry messages.
const MEDIA_MAP = hex(
  '0a240a0a6e692068616f2e6d703310081a1426d310fee93093b2f8b7857ac2a0192f30f76b69' +
    '0a250a0b706963206f6e652e706e6710091a1471dd83d49dcc003832f5799d5b6f19c04fd82677',
);

describe('readProto', () => {
  it("reads Anki's PackageMetadata { version: 3 }", () => {
    expect(protoUint(readProto(hex('0803')), 1)).toBe(3);
  });

  it("reads a real MediaEntries map: each entry's name, size and 20-byte sha1", () => {
    const entries = protoMessages(readProto(MEDIA_MAP), 1);
    expect(entries.map((e) => [protoString(e, 1), protoUint(e, 2), protoBytes(e, 3).length])).toEqual([
      ['ni hao.mp3', 8, 20],
      ['pic one.png', 9, 20],
    ]);
    expect(entries.map((e) => protoHas(e, 255))).toEqual([false, false]);
  });

  it('reads a multi-byte varint such as a 13-digit Anki id', () => {
    expect(protoUint(readProto(hex('08d9d4f1f8a234')), 1)).toBe(1796086721113);
  });

  it('reads field 255, where MediaEntry keeps legacy_zip_filename', () => {
    const fields = readProto(hex('f80f07'));
    expect(protoHas(fields, 255)).toBe(true);
    expect(protoUint(fields, 255)).toBe(7);
  });

  it('decodes strings as UTF-8, and the last occurrence of a field wins', () => {
    expect(protoString(readProto(hex('1206e4bda0e5a5bd')), 2)).toBe('你好');
    expect(protoUint(readProto(hex('08010802')), 1)).toBe(2);
  });

  it('gives proto3 defaults for absent fields', () => {
    expect(protoUint([], 1)).toBe(0);
    expect(protoString([], 1)).toBe('');
    expect(protoBytes([], 1).length).toBe(0);
    expect(protoHas([], 1)).toBe(false);
  });

  it("builds only the fields asked for, from one budget the messages inside share, and stops past it (the start council's reliability 7)", () => {
    // A map of 100 entries, each a name and 50 fields (field 9) no reader asks for.
    const entry = [0x0a, 0x01, 0x61, ...Array.from({ length: 50 }, () => [0x48, 0x00]).flat()];
    const map = new Uint8Array(Array.from({ length: 100 }, () => [0x0a, entry.length, ...entry]).flat());
    const budget = { fields: 1_000 };
    const entries = protoMessages(readProto(map, budget, [1]), 1, budget, [1, 2, 255]);
    expect(entries.map((e) => protoString(e, 1))).toEqual(Array.from({ length: 100 }, () => 'a'));
    expect(1_000 - budget.fields).toBe(200); // the 100 entries and their names; the 5,000 others passed over unbuilt
    const short = { fields: 150 };
    expect(() => protoMessages(readProto(map, short, [1]), 1, short, [1, 2, 255])).toThrow(RangeError);
  });

  it('refuses a truncated field, a group wire type and field number 0', () => {
    expect(() => readProto(hex('0a0561'))).toThrow(ProtoError);
    expect(() => readProto(hex('0b'))).toThrow(ProtoError);
    expect(() => readProto(hex('0001'))).toThrow(ProtoError);
  });
});
```

`src/convert/sqlite.test.ts` (council Y4: sql.js isn't precached, so its chunk can fail to load offline; reliability 11: its engine can fail to start):

```ts
import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.doUnmock('sql.js/dist/sql-wasm-inline.js');
  vi.resetModules();
});

describe('loadSqlJs', () => {
  it('opens a database', async () => {
    const { openDatabase } = await import('./sqlite');
    const db = await openDatabase();
    expect(db.exec('SELECT 1 + 1')[0]?.values).toEqual([[2]]);
    db.close();
  });

  it("says why when its chunk can't load (offline before the first use), and tries again next time", async () => {
    vi.resetModules();
    vi.doMock('sql.js/dist/sql-wasm-inline.js', () => {
      throw new TypeError('Failed to fetch dynamically imported module');
    });
    const { loadSqlJs, SQL_JS_OFFLINE } = await import('./sqlite');
    await expect(loadSqlJs()).rejects.toThrow(SQL_JS_OFFLINE);
    vi.doUnmock('sql.js/dist/sql-wasm-inline.js');
    await expect(loadSqlJs()).resolves.toHaveProperty('Database');
  });

  it("says why when the engine loads but won't start (no WebAssembly memory, or a policy that refuses it), and tries again next time", async () => {
    vi.resetModules();
    vi.doMock('sql.js/dist/sql-wasm-inline.js', () => ({ default: () => Promise.reject(new Error('CompileError: WebAssembly.instantiate(): refused')) }));
    const { loadSqlJs, SQL_JS_FAILED } = await import('./sqlite');
    await expect(loadSqlJs()).rejects.toThrow(SQL_JS_FAILED);
    vi.doUnmock('sql.js/dist/sql-wasm-inline.js');
    await expect(loadSqlJs()).resolves.toHaveProperty('Database');
  });
});
```

`src/convert/apkg-real.test.ts`, skipped unless `make anki-check` runs it:

```ts
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { decompress } from 'fzstd';
import { describe, expect, it } from 'vitest';
import { protoMessages, protoString, protoUint, readProto } from './protobuf';
import { openDatabase } from './sqlite';

// `make anki-check` exports latest.apkg and legacy.apkg with Anki's own code
// (scripts/anki_check.py export) and sets APKG_REAL to their folder. Every other run skips this file.
const dir = process.env.APKG_REAL ?? '';
const ZSTD_MAGIC = [0x28, 0xb5, 0x2f, 0xfd];

function unzip(name: string): Record<string, Uint8Array> {
  return unzipSync(new Uint8Array(readFileSync(join(dir, name))));
}

function entry(files: Record<string, Uint8Array>, name: string): Uint8Array {
  const bytes = files[name];
  if (!bytes) throw new Error(`the package holds no ${name}`);
  return bytes;
}

const isZstd = (bytes: Uint8Array): boolean => ZSTD_MAGIC.every((byte, i) => bytes[i] === byte);

describe.runIf(dir !== '')('an export from current Anki', () => {
  it('latest.apkg: meta 3, a zstd collection.anki21b of schema 18 with unicase names, a zstd protobuf media map, zstd media files', async () => {
    const files = unzip('latest.apkg');
    expect(protoUint(readProto(entry(files, 'meta')), 1)).toBe(3);
    expect(Object.keys(files).sort()).toEqual(['0', '1', 'collection.anki2', 'collection.anki21b', 'media', 'meta']);
    expect(isZstd(entry(files, 'collection.anki21b'))).toBe(true);
    expect(isZstd(entry(files, 'media'))).toBe(true);
    const entries = protoMessages(readProto(decompress(entry(files, 'media'))), 1);
    expect(entries.map((e) => protoString(e, 1)).sort()).toEqual(['ni hao.wav', 'pic one.png']);
    expect([isZstd(entry(files, '0')), isZstd(entry(files, '1'))]).toEqual([true, true]);
    const db = await openDatabase(decompress(entry(files, 'collection.anki21b')));
    expect(db.exec('SELECT ver FROM col')[0]?.values).toEqual([[18]]);
    const unicase = db.exec("SELECT name FROM sqlite_master WHERE sql LIKE '%COLLATE unicase%'")[0]?.values.flat();
    expect(unicase).toEqual(expect.arrayContaining(['notetypes', 'fields', 'templates', 'decks']));
    db.close();
  });

  it('legacy.apkg: meta 2, collection.anki21 of schema 11 with JSON note types, a JSON media map, plain media files', async () => {
    const files = unzip('legacy.apkg');
    expect(protoUint(readProto(entry(files, 'meta')), 1)).toBe(2);
    const map = JSON.parse(new TextDecoder().decode(entry(files, 'media'))) as Record<string, string>;
    expect(Object.values(map).sort()).toEqual(['ni hao.wav', 'pic one.png']);
    expect([isZstd(entry(files, '0')), isZstd(entry(files, '1'))]).toEqual([false, false]);
    const db = await openDatabase(entry(files, 'collection.anki21'));
    expect(db.exec('SELECT ver FROM col')[0]?.values).toEqual([[11]]);
    const models = JSON.parse(String(db.exec('SELECT models FROM col')[0]?.values[0]?.[0])) as Record<
      string,
      { name: string; type: number }
    >;
    expect(Object.values(models).map((m) => [m.name, m.type]).sort()).toEqual([
      ['Basic (and reversed card)', 0],
      ['Cloze', 1],
    ]);
    db.close();
  });
});
```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/convert/protobuf.test.ts`. Expected: FAIL, `Failed to resolve import "./protobuf" from "src/convert/protobuf.test.ts". Does the file exist?`

- [ ] **Step 3: Write the code.** The pins, then the check that fflate stays one copy (council R20):

```bash
make add PKGS="sql.js@1.16.0 fflate@0.8.3 fzstd@0.1.1"
make add DEV=1 PKGS="@types/sql.js@1.4.11"
npm ls fflate
```

Each `make add` runs Phase 3's supply-chain check (`build/supply-check.ts`): it lists every entry the lockfile gains or changes, with its publish date, and refuses the change, adding nothing, if one was published less than 14 days ago or has no publish date, isn't the npm registry's own tarball for its version, has no integrity hash or one that changed, or has a name or version npm wouldn't publish; npm itself resolves nothing newer than 14 days (`--before`), so a pin that new stops it with `ETARGET`. Expected, as this re-plan's scratch run gave on 2026-12-14: the first, `supply check: the lockfile gains 2 packages`, lists `fzstd` 0.1.1 (published 2024-03-15) and `sql.js` 1.16.0 (2026-11-10), `fflate` 0.8.3 being in the lockfile already (Phase 3's Task 0b); the second, `the lockfile gains 2 packages`, lists `@types/emscripten` 1.41.6 (2026-09-01) and `@types/sql.js` 1.4.11 (2026-03-27). Copy both lists into Step 6's commit body. On a refusal the task stops, as Phase 3's Task 0b did: an age refusal waits, or a ruling pins an older version, logged as decided without Dan; another host or a missing integrity hash is a stop for Dan.

Expected from `npm ls fflate`: one `fflate@0.8.3` at the top and `fflate@0.8.3 deduped` under Phase 3's `read-excel-file` and `write-excel-file`. A second version listed is drift: pin `fflate` to the version those libraries resolve instead, and re-run Phase 3's large-spreadsheet e2e test (its worker thresholds). `src/convert/protobuf.ts`:

```ts
// A minimal protobuf reader for the messages inside Anki packages: `meta` (PackageMetadata) and
// the media map (MediaEntries), from proto/anki/import_export.proto, and the note type and card
// template configs of the newer collection, from proto/anki/notetypes.proto.

export interface ProtoField {
  field: number;
  wire: 0 | 1 | 2 | 5;
  value: bigint | Uint8Array; // a bigint for a varint (wire 0); bytes for wires 1, 2 and 5
}

export class ProtoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProtoError';
  }
}

/** How many fields a read may still build, shared by a message and the messages read from it: past it, a RangeError. */
export interface ProtoBudget {
  fields: number;
}

// Every field of one message, in order, or only those numbered in `only`: the rest are passed over
// unbuilt. Each field built takes one from `budget`, which a caller shares with the messages inside
// (protoMessages), so a small map of many tiny entries can't build more than the caller allows (the
// Phase 4 start council's reliability 7, and an automated review of its re-plan).
export function readProto(bytes: Uint8Array, budget: ProtoBudget = { fields: Number.POSITIVE_INFINITY }, only?: readonly number[]): ProtoField[] {
  const fields: ProtoField[] = [];
  let at = 0;
  const varint = (): bigint => {
    let result = 0n;
    for (let shift = 0n; shift < 70n; shift += 7n) {
      const byte = bytes[at++];
      if (byte === undefined) throw new ProtoError('A protobuf varint is cut short.');
      result |= BigInt(byte & 0x7f) << shift;
      if ((byte & 0x80) === 0) return result;
    }
    throw new ProtoError('A protobuf varint runs longer than 10 bytes.');
  };
  const take = (length: number): Uint8Array => {
    if (at + length > bytes.length) throw new ProtoError('A protobuf field is cut short.');
    const value = bytes.subarray(at, at + length);
    at += length;
    return value;
  };
  while (at < bytes.length) {
    const key = Number(varint());
    const field = Math.floor(key / 8);
    const wire = key % 8;
    if (field === 0) throw new ProtoError('A protobuf field is numbered 0.');
    if (wire !== 0 && wire !== 1 && wire !== 2 && wire !== 5) throw new ProtoError(`Protobuf wire type ${wire} is not read here.`);
    const value = wire === 0 ? varint() : take(wire === 1 ? 8 : wire === 5 ? 4 : Number(varint()));
    if (only !== undefined && !only.includes(field)) continue;
    budget.fields -= 1;
    if (budget.fields < 0) throw new RangeError('A protobuf message holds more fields than its reader allows.');
    fields.push({ field, wire, value });
  }
  return fields;
}

// proto3: a field that is absent holds its default, and the last occurrence wins.
function last(fields: ProtoField[], field: number): ProtoField | undefined {
  for (let i = fields.length - 1; i >= 0; i--) {
    const f = fields[i];
    if (f?.field === field) return f;
  }
  return undefined;
}

export function protoHas(fields: ProtoField[], field: number): boolean {
  return last(fields, field) !== undefined;
}

export function protoUint(fields: ProtoField[], field: number): number {
  const value = last(fields, field)?.value;
  return typeof value === 'bigint' ? Number(value) : 0;
}

export function protoBytes(fields: ProtoField[], field: number): Uint8Array {
  const value = last(fields, field)?.value;
  return value === undefined || typeof value === 'bigint' ? new Uint8Array(0) : value;
}

export function protoString(fields: ProtoField[], field: number): string {
  return new TextDecoder().decode(protoBytes(fields, field));
}

// Every occurrence of a repeated message field, each decoded.
export function protoMessages(fields: ProtoField[], field: number, budget?: ProtoBudget, only?: readonly number[]): ProtoField[][] {
  return fields.flatMap((f) =>
    f.field === field && typeof f.value !== 'bigint' ? [readProto(f.value, budget, only)] : [],
  );
}
```

`src/convert/sqlite.ts`:

```ts
import type { Database, SqlJsStatic } from 'sql.js';

// sql.js's inline build embeds its WebAssembly in the JavaScript, so the same file runs in Vitest
// and in the browser with no .wasm asset to locate. The dynamic import makes it its own chunk,
// loaded on first use. The service worker doesn't precache it (council Y4: about 1 MB that most
// visits never use), so the first .apkg import on a device needs the network once. Compiling it
// needs 'wasm-unsafe-eval' in the policy's script-src (src/csp.ts).
export const SQL_JS_OFFLINE =
  'Reading and writing Anki packages needs the network once, to load the database engine they use. Connect, then try again.';
/** When the engine loads but won't start: no memory for its WebAssembly, or a policy that refuses to compile it. */
export const SQL_JS_FAILED = "The database engine that reads and writes Anki packages wouldn't start in this browser. Try again, or try another browser.";

let loading: Promise<SqlJsStatic> | null = null;

export function loadSqlJs(): Promise<SqlJsStatic> {
  loading ??= import('sql.js/dist/sql-wasm-inline.js')
    .then(
      (module) =>
        module.default().catch(() => {
          throw new Error(SQL_JS_FAILED);
        }),
      () => {
        throw new Error(SQL_JS_OFFLINE);
      },
    )
    .catch((error: unknown) => {
      loading = null; // a failed start isn't kept: a later call tries again (the Phase 4 start council's reliability 11)
      throw error;
    });
  return loading;
}

export async function openDatabase(bytes?: Uint8Array): Promise<Database> {
  const SQL = await loadSqlJs();
  return new SQL.Database(bytes);
}
```

`src/convert/sql-wasm-inline.d.ts`:

```ts
// sql.js ships one set of types (@types/sql.js, for the package's main entry); its inline build
// exports the same initSqlJs function.
declare module 'sql.js/dist/sql-wasm-inline.js' {
  import type { InitSqlJsStatic } from 'sql.js';

  const initSqlJs: InitSqlJsStatic;
  export default initSqlJs;
}
```

`scripts/anki_check.py`, Phase 3's script with `export` added. Its docstring becomes:

```python
"""Check flashcards' Anki files against Anki's own code: the `anki` package is Anki's Rust core.

  import-text FILE...   import each Anki-text file into a fresh collection with Anki's text import,
                        into a note type made with a field for each of the file's columns but its
                        tags, print what it made, and fail if Anki adds fewer notes than the file
                        has rows (or reports a skipped, duplicate or updated note), leaves a field
                        empty, keeps a deck name or tag as raw HTML, or puts one of the app's own
                        header lines (#key:, #tts:, #directions:) in a field
  export DIR            make a small collection (two decks, two note types, a picture, a sound,
                        tags, a cloze) and export it as DIR/latest.apkg (the newer layout) and
                        DIR/legacy.apkg ("Support older Anki versions")

Run it through the Makefile: `make anki-check`. Its packages are pinned with hashes in
anki_check.py.lock (`uv lock --script`), none newer than the exclude-newer date above, and it runs
with no environment but PATH and HOME (the Phase 3 start council's security F5). That keeps other
exported variables out of its own environment only: a package can still read an ancestor's, as any
process of the same user can (`ps -E`, /proc/<pid>/environ), and nothing sandboxes it (the end
council's security 1; whether to is Dan's call).
"""
```

The script's PEP 723 block, with its `[tool.uv]` `exclude-newer`, stays as Phase 3 left it, and so does `scripts/anki_check.py.lock`: `export` uses Anki's own code and the standard library only. If a step here adds a Python package, `uv lock --script scripts/anki_check.py` runs again and the lock joins the commit.

its imports:

```python
import csv
import io
import math
import os
import struct
import sys
import tempfile
import wave
import zlib

from anki.collection import Collection, ExportAnkiPackageOptions, ImportCsvRequest
```

these three functions after `import_text`, two blank lines before each:

```python
def red_square_png() -> bytes:
    """A 16 by 16 red PNG, so the picture is visible when checked by eye in Anki."""

    def chunk(kind: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(kind + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", crc)

    header = struct.pack(">IIBBBBB", 16, 16, 8, 2, 0, 0, 0)
    rows = b"".join(b"\x00" + b"\xc0\x39\x2b" * 16 for _ in range(16))
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", header)
        + chunk(b"IDAT", zlib.compress(rows))
        + chunk(b"IEND", b"")
    )


def tone_wav() -> bytes:
    """A 0.3 second 440 Hz tone, so the sound is audible when checked by ear in Anki."""
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(8000)
        out.writeframes(
            b"".join(
                struct.pack("<h", int(8000 * math.sin(2 * math.pi * 440 * i / 8000)))
                for i in range(2400)
            )
        )
    return buffer.getvalue()


def export(args: list[str]) -> int:
    if len(args) != 1:
        print(__doc__, file=sys.stderr)
        return 2
    out_dir = args[0]
    os.makedirs(out_dir, exist_ok=True)
    col = Collection(os.path.join(tempfile.mkdtemp(), "check.anki2"))
    try:
        note = col.new_note(col.models.by_name("Basic (and reversed card)"))
        note["Front"] = 'hello <img src="pic one.png">'
        note["Back"] = "你好 [sound:ni hao.wav]"
        note.tags = ["greeting", "hsk1"]
        col.add_note(note, col.decks.id("Check::Sub"))
        note = col.new_note(col.models.by_name("Cloze"))
        note["Text"] = "{{c1::Paris}} is the capital of {{c2::France}}"
        note["Back Extra"] = "geography"
        col.add_note(note, col.decks.id("Check"))
        with open(os.path.join(col.media.dir(), "pic one.png"), "wb") as f:
            f.write(red_square_png())
        with open(os.path.join(col.media.dir(), "ni hao.wav"), "wb") as f:
            f.write(tone_wav())
        for legacy, name in ((False, "latest.apkg"), (True, "legacy.apkg")):
            col.export_anki_package(
                out_path=os.path.join(out_dir, name),
                options=ExportAnkiPackageOptions(
                    with_scheduling=False,
                    with_deck_configs=False,
                    with_media=True,
                    legacy=legacy,
                ),
                limit=None,
            )
    finally:
        col.close()
    print(f"exported latest.apkg and legacy.apkg to {out_dir}")
    return 0
```

and its command table:

```python
COMMANDS = {"import-text": import_text, "export": export}
```

`Makefile`, Phase 3's `anki-check` recipe (its `import-text` line, which ends the recipe there, gains ` && \`) with two steps and a closing line appended; the comment above the target stays as Phase 3 left it:

```make
anki-check: node_modules ## Check this app's Anki files with Anki's own code (the anki Python package, locked, run by uv with only PATH and HOME passed, not sandboxed); DIR=<folder> keeps them
	@dir="$(DIR)"; [ -n "$$dir" ] || dir=$$(mktemp -d); \
	ANKI_TEXT_OUT="$$dir" $(MAKE) --no-print-directory test ARGS=src/convert/anki-sample.test.ts && \
	env -i PATH="$$PATH" HOME="$$HOME" uv run --quiet --locked --no-build --script scripts/anki_check.py import-text "$$dir/flashcards-check.txt" "$$dir/flashcards-hsk.txt" "$$dir/flashcards-hostile.txt" "$$dir/flashcards-plain.txt" && \
	env -i PATH="$$PATH" HOME="$$HOME" uv run --quiet --locked --no-build --script scripts/anki_check.py export "$$dir" && \
	APKG_REAL="$$dir" $(MAKE) --no-print-directory test ARGS=src/convert/apkg-real.test.ts && \
	echo "Anki's own code read and wrote every check file; they are in $$dir"
```

- [ ] **Step 4: Run the tests, then the check against Anki.** `make test ARGS=src/convert/protobuf.test.ts` (8 passed) and `make test ARGS=src/convert/sqlite.test.ts` (3 passed). `make anki-check`. Expected: Phase 3's `import-text` lines, then `exported latest.apkg and legacy.apkg to <folder>`, then `Tests  2 passed (2)`, then the closing line. If Anki's output no longer matches (a test fails), this is the open item's finding: record it, and rewrite Tasks 2 to 6's listings to what Anki now writes before going on (*Forward*). Then record the result in the spec, replacing the open item's line "**The newer `.apkg` layout** (zstd, protobuf media map) is checked against a real export from current Anki at Phase 4's start." (it runs over a line break) with:

```markdown
- **The newer `.apkg` layout** was checked on 2026-12-14 against exports from Anki's own code (`anki`
  26.9.4) by `make anki-check`: `meta` version 3; a zstd `collection.anki21b` at schema 18, its
  name columns `COLLATE unicase`; a zstd protobuf media map; zstd media files; and a stub
  `collection.anki2` beside them. The older layout: `meta` version 2, `collection.anki21` at schema
  11, a JSON media map. `make anki-check` repeats the check at each phase end and monthly in CI.
```

(the date is the day it runs).

- [ ] **Step 5: Run the checks; they pass.** `make check`.

- [ ] **Step 6: Commit** `feat(convert): 🤖 read protobuf and check Anki's package formats with Anki's own code`, its body with the two supply-check lists, `npm ls fflate`'s one copy, what `make anki-check` checked, and Step 2's line.

- [ ] **Step 7: Review, look forward, close (Tier 1).** The review is given this task, S33, S34 and the spec; the checklist's lines: secrets (none touched; `make anki-check` passes Anki's packages only `PATH` and `HOME`), permissions (no package runs an install script: `make add`'s `--ignore-scripts`), network exposure (sql.js loads from a bundled chunk, never a CDN; fzstd and the protobuf reader make no request), failing closed (the supply check's refusals; `SQL_JS_OFFLINE` and `SQL_JS_FAILED`, and a later call tries again; `ProtoError` on a cut-short or malformed message, a `RangeError` past a field budget), injection (the protobuf reader bounds every length it reads, and builds only the fields asked for), logging (none). **Forward:** Tasks 2 to 6 consume `readProto` (with a budget), `openDatabase` and the facts `make anki-check` checked; if Step 4 found Anki writing something else, their listings are rewritten now and named under `Forward:`. **Docs:** the spec's open item (Step 4). **Close:** **Now** `Task 2: Read the package layer of an .apkg, open.`

***

### Task 2: Read the package layer of an .apkg

**Tier:** 2 (a reader whose output the app sanitises; its hostile inputs are in its tests) · **Scenarios:** S33, S34, S71

The start council found the plan's limits bounding memory, not work: fflate's `unzipSync` inflates an entry's whole stream into a buffer of its declared size, so a zip declaring 16 bytes that held 256 MB cost the whole 256 MB of decoding; a zstd frame left out at the entry limit counted toward nothing; and one 4 KB frame named 40 times by the media map cost 5.4 GB of decoding (D4). Names from the package indexed fflate's plain object (`constructor` gave a function's bytes; D5); every bad map entry was a warning, 4,000,000 of them from a 0.4 KB map (reliability 7); and a 9-byte frame header made fzstd allocate 1.9 GB (reliability 3). So this layer reads the zip's own directory, unpacks each entry within its declared size through fflate's streaming `Inflate`, checks each zstd frame's window before decoding it, counts every decoded byte against one budget, unpacks a media file only when it is read (Task 5 reads the ones its decks name, after its caps), once per zip entry, and copies out what it keeps, so the file's bytes can go (reliability 9). The package's limit is 256 MB until Dan's phone check shows 512 MB holds (Q&A R2); its media map lists at most 50,000 files, each name at most 200 characters, and it gives at most 100 warnings and one counting the rest (Q&A R3).

**Files:**
- Create: `src/convert/apkg-package.ts`
- Create: `src/convert/fixtures/apkg-builder.ts` (test-only: packages, and zstd frames of raw or RLE blocks)
- Test: `src/convert/apkg-package.test.ts`

**Interfaces:**
- Consumes: Task 1's `readProto` (with a field budget and the fields wanted), `protoHas`, `protoUint`, `protoString`, `protoMessages`; fflate's streaming `Inflate` (each `push` gives its whole output in one call) and `zipSync`/`strToU8` (the builder); fzstd's streaming `Decompress`; Phase 1's `clip` and `count` (`src/format`); Phase 3's `MAX_NAME_CHARS` (`src/convert/limits.ts`).
- Produces:
  - `src/convert/apkg-package.ts`: `type ApkgLayout = 'legacy1' | 'legacy2' | 'latest'`, `interface ApkgPackage { layout: ApkgLayout; collection: Uint8Array; mediaNames: string[]; readMedia(name: string): Uint8Array | undefined; warnings: string[] }`, `interface ApkgLimits { entryBytes: number; totalBytes: number; mediaEntries: number }`, `APKG_LIMITS` (128 MB, 256 MB, 50,000), `MAX_WARNINGS` (100), `unpackWork` (tests only), `class ApkgError extends Error`, `openPackage(bytes: Uint8Array, limits?: ApkgLimits): ApkgPackage`.
  - `src/convert/fixtures/apkg-builder.ts` (tests only): `type FixtureLayout`, `interface FixtureMedia { name: string; bytes: Uint8Array }`, `interface PackageOptions { meta?: number | null; stub?: boolean; mediaMap?: boolean; zipNamesFrom?: number; dropFiles?: string[] }`, `type ProtoInput`, `writeProto(fields: ProtoInput[]): Uint8Array`, `zstdFrame(data: Uint8Array): Uint8Array`, `zstdZeros(length: number): Uint8Array`, `STUB_TEXT`, `buildPackage(collection: Uint8Array, media: FixtureMedia[], layout: FixtureLayout, options?: PackageOptions): Uint8Array`.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Write the failing test.** The builder first, `src/convert/fixtures/apkg-builder.ts`:

```ts
// Test-only: builds Anki packages the way Anki writes them, so the tests need no binary fixtures.
// Nothing the app ships imports this file.
import { strToU8, zipSync, type Zippable } from 'fflate';

export type FixtureLayout = 'legacy1' | 'legacy2' | 'latest';
export interface FixtureMedia {
  name: string;
  bytes: Uint8Array;
}
export interface PackageOptions {
  meta?: number | null; // the version written to `meta`; null writes none (default: legacy1 none, else the layout's)
  stub?: boolean; // the "please update" collection.anki2 Anki adds beside a newer collection (default true)
  mediaMap?: boolean; // write the `media` list (default true)
  zipNamesFrom?: number; // latest only: store files from this index on and record it in legacy_zip_filename
  dropFiles?: string[]; // zip entries to leave out, to test a package that lists a file it lacks
}

export type ProtoInput = [field: number, value: number | bigint | string | Uint8Array];

export function writeProto(fields: ProtoInput[]): Uint8Array {
  const out: number[] = [];
  const varint = (value: bigint) => {
    let n = value;
    do {
      let byte = Number(n & 0x7fn);
      n >>= 7n;
      if (n > 0n) byte |= 0x80;
      out.push(byte);
    } while (n > 0n);
  };
  for (const [field, value] of fields) {
    if (typeof value === 'number' || typeof value === 'bigint') {
      varint(BigInt(field * 8));
      varint(BigInt(value));
    } else {
      const bytes = typeof value === 'string' ? strToU8(value) : value;
      varint(BigInt(field * 8 + 2));
      varint(BigInt(bytes.length));
      for (const byte of bytes) out.push(byte);
    }
  }
  return new Uint8Array(out);
}

// zstd frames as Anki's streaming encoder writes them, with no content size, but of raw blocks (or RLE
// blocks, a bomb's cheapest form), which fzstd and libzstd read alike: the tests need no encoder.
const BLOCK = 128 * 1024;
const FRAME_HEAD = [0x28, 0xb5, 0x2f, 0xfd, 0x00, 0x38]; // the magic number; no content size or checksum; a 128 KB window

function zstdBlocks(length: number, type: 0 | 1, body: (at: number, size: number) => Uint8Array): Uint8Array {
  const count = Math.max(1, Math.ceil(length / BLOCK));
  const parts: Uint8Array[] = [new Uint8Array(FRAME_HEAD)];
  for (let i = 0; i < count; i++) {
    const size = Math.min(BLOCK, length - i * BLOCK);
    const header = (i === count - 1 ? 1 : 0) | (type << 1) | (size << 3);
    parts.push(new Uint8Array([header & 0xff, (header >> 8) & 0xff, header >> 16]), body(i * BLOCK, size));
  }
  const out = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** `data` as one zstd frame of raw blocks. */
export const zstdFrame = (data: Uint8Array): Uint8Array => zstdBlocks(data.length, 0, (at, size) => data.subarray(at, at + size));

/** `length` zero bytes as one zstd frame of RLE blocks: 4 bytes for each 128 KB. */
export const zstdZeros = (length: number): Uint8Array => zstdBlocks(length, 1, () => new Uint8Array(1));

export const STUB_TEXT = 'Please update to the latest Anki version, then import the .colpkg/.apkg file again.';

const COLLECTION: Record<FixtureLayout, string> = {
  legacy1: 'collection.anki2',
  legacy2: 'collection.anki21',
  latest: 'collection.anki21b',
};
const VERSION: Record<FixtureLayout, number> = { legacy1: 1, legacy2: 2, latest: 3 };

export function buildPackage(collection: Uint8Array, media: FixtureMedia[], layout: FixtureLayout, options: PackageOptions = {}): Uint8Array {
  const latest = layout === 'latest';
  const files: Zippable = {};
  const dropped = new Set(options.dropFiles ?? []);
  const put = (name: string, bytes: Uint8Array) => {
    if (!dropped.has(name)) files[name] = [bytes, { level: name.startsWith('collection.anki21') && !latest ? 6 : 0 }];
  };
  const meta = options.meta === undefined ? (layout === 'legacy1' ? null : VERSION[layout]) : options.meta;
  if (meta !== null) put('meta', writeProto([[1, meta]]));
  put(COLLECTION[layout], latest ? zstdFrame(collection) : collection);
  if (layout !== 'legacy1' && options.stub !== false) put('collection.anki2', strToU8(STUB_TEXT));
  const offset = latest ? (options.zipNamesFrom ?? 0) : 0;
  for (const [i, m] of media.entries()) {
    put(String(i + offset), latest ? zstdFrame(m.bytes) : m.bytes);
  }
  if (options.mediaMap !== false) {
    if (latest) {
      const entries = media.map((m, i) =>
        writeProto([
          [1, m.name],
          [2, m.bytes.length],
          [3, new Uint8Array(20)],
          ...(offset > 0 ? [[255, i + offset] as ProtoInput] : []),
        ]),
      );
      put('media', zstdFrame(writeProto(entries.map((e): ProtoInput => [1, e]))));
    } else {
      put('media', strToU8(JSON.stringify(Object.fromEntries(media.map((m, i) => [String(i), m.name])))));
    }
  }
  return zipSync(files);
}
```

`src/convert/apkg-package.test.ts` (Review Focus 1 is its "refuses …" and size-limit cases; each bomb's work is counted in bytes decoded, never timed):

```ts
import { strToU8, zipSync } from 'fflate';
import { beforeEach, describe, expect, it } from 'vitest';
import { ApkgError, openPackage, unpackWork, type ApkgPackage } from './apkg-package';
import { buildPackage, STUB_TEXT, writeProto, zstdFrame, zstdZeros, type FixtureMedia, type ProtoInput } from './fixtures/apkg-builder';

// The package layer never parses the collection, so any bytes stand in for one here.
const COLLECTION = strToU8('the collection database');
const MEDIA: FixtureMedia[] = [
  { name: 'ni hao.mp3', bytes: strToU8('ID3 ni hao') },
  { name: 'pic one.png', bytes: strToU8('PNG pic') },
];
const text = (bytes: Uint8Array | undefined) => new TextDecoder().decode(bytes);
const media = (pkg: ApkgPackage) => pkg.mediaNames.map((name) => [name, text(pkg.readMedia(name))]);
const zeros = (name: string, length: number): FixtureMedia => ({ name, bytes: new Uint8Array(length) });

// A newer-layout package put together by hand, for media maps the builder won't write: each entry a
// name, the size it declares, and the zip file holding it; every file stored, as Anki stores them.
function latest(entries: { name: string; size: number; file: number }[], files: Record<string, Uint8Array>): Uint8Array {
  const map = entries.map((e): ProtoInput => [1, writeProto([[1, e.name], [2, e.size], [255, e.file]])]);
  return zipSync({ meta: writeProto([[1, 3]]), 'collection.anki21b': zstdFrame(COLLECTION), media: zstdFrame(writeProto(map)), ...files }, { level: 0 });
}

// The zip with one entry's unpacked size, as its central directory declares it, changed.
function declare(zip: Uint8Array, name: string, size: number): Uint8Array {
  const out = zip.slice();
  const view = new DataView(out.buffer);
  for (let at = 0; at + 46 < out.length; at++) {
    const length = view.getUint16(at + 28, true);
    if (view.getUint32(at, true) === 0x02014b50 && text(out.subarray(at + 46, at + 46 + length)) === name) view.setUint32(at + 24, size, true);
  }
  return out;
}

beforeEach(() => {
  unpackWork.bytes = 0;
});

describe('openPackage', () => {
  it('reads the oldest layout: collection.anki2, no meta, a JSON media map', () => {
    const pkg = openPackage(buildPackage(COLLECTION, MEDIA, 'legacy1'));
    expect(pkg.layout).toBe('legacy1');
    expect(text(pkg.collection)).toBe('the collection database');
    expect(media(pkg)).toEqual([
      ['ni hao.mp3', 'ID3 ni hao'],
      ['pic one.png', 'PNG pic'],
    ]);
    expect(pkg.warnings).toEqual([]);
  });

  it('reads collection.anki21 with meta 2, never the "please update" stub beside it', () => {
    const pkg = openPackage(buildPackage(COLLECTION, MEDIA, 'legacy2'));
    expect(pkg.layout).toBe('legacy2');
    expect(text(pkg.collection)).not.toBe(STUB_TEXT);
    expect(text(pkg.collection)).toBe('the collection database');
  });

  it('reads collection.anki21 when there is no meta', () => {
    expect(openPackage(buildPackage(COLLECTION, MEDIA, 'legacy2', { meta: null, stub: false })).layout).toBe('legacy2');
  });

  it('reads the newer layout (S34): meta 3, zstd collection.anki21b, zstd protobuf media map, zstd media', () => {
    const pkg = openPackage(buildPackage(COLLECTION, MEDIA, 'latest'));
    expect(pkg.layout).toBe('latest');
    expect(text(pkg.collection)).toBe('the collection database');
    expect(media(pkg)).toEqual([
      ['ni hao.mp3', 'ID3 ni hao'],
      ['pic one.png', 'PNG pic'],
    ]);
  });

  it("finds newer-layout media by legacy_zip_filename when it's set", () => {
    expect(media(openPackage(buildPackage(COLLECTION, MEDIA, 'latest', { zipNamesFrom: 5 }))).map(([, bytes]) => bytes)).toEqual(['ID3 ni hao', 'PNG pic']);
  });

  it('reads a package with no media map as one with no media', () => {
    expect(openPackage(buildPackage(COLLECTION, MEDIA, 'legacy2', { mediaMap: false })).mediaNames).toEqual([]);
  });

  it('warns about a listed media file the zip lacks, and skips a name with a path in it or of more than 200 characters', () => {
    const unsafe = [...MEDIA, { name: '../escape.sh', bytes: strToU8('#!/bin/sh') }, { name: `${'L'.repeat(197)}.png`, bytes: strToU8('PNG') }];
    const pkg = openPackage(buildPackage(COLLECTION, unsafe, 'legacy2', { dropFiles: ['1'] }));
    expect(pkg.mediaNames).toEqual(['ni hao.mp3']);
    expect(pkg.warnings).toEqual([
      'The package lists the media file "pic one.png" but does not hold it.',
      'Skipped the media file "../escape.sh": its name is not a plain file name of at most 200 characters.',
      `Skipped the media file "${'L'.repeat(40)}…": its name is not a plain file name of at most 200 characters.`,
    ]);
  });

  it("looks a package's names up as names, never as an object's own properties (the start council's security 7)", () => {
    const map = '{"constructor":"a.png","toString":"b.png","__proto__":"c.png"}';
    const pkg = openPackage(zipSync({ 'collection.anki2': COLLECTION, media: strToU8(map) }));
    expect(pkg.mediaNames).toEqual([]);
    expect(pkg.readMedia('constructor')).toBeUndefined();
    expect(pkg.warnings).toEqual(['a.png', 'b.png', 'c.png'].map((name) => `The package lists the media file "${name}" but does not hold it.`));
  });

  it('says once how many more warnings there were, past the first 100 (the start council\'s reliability 7)', () => {
    const bad = Array.from({ length: 150 }, (_, i) => ({ name: `../x${i}`, bytes: strToU8('x') }));
    const pkg = openPackage(buildPackage(COLLECTION, bad, 'legacy2'));
    expect(pkg.warnings).toHaveLength(101);
    expect(pkg.warnings.at(-1)).toBe('And 50 more warnings like these.');
  });

  it('refuses a package from a newer Anki, saying what to do', () => {
    expect(() => openPackage(buildPackage(COLLECTION, MEDIA, 'latest', { meta: 4 }))).toThrow(
      new ApkgError(
        'This package was made by a newer Anki than this app reads. In Anki, export it again with "Support older Anki versions" ticked.',
      ),
    );
  });

  it('refuses a file that is not a zip, and a zip with no collection', () => {
    expect(() => openPackage(strToU8('hello'))).toThrow('This file is not an Anki package: it is not a zip archive.');
    expect(() => openPackage(zipSync({ 'notes.txt': strToU8('hi') }))).toThrow('This file holds no Anki collection.');
  });

  it('refuses a damaged media list', () => {
    expect(() => openPackage(zipSync({ 'collection.anki2': COLLECTION, media: strToU8('{not json') }))).toThrow(
      'The list of media files inside this package is damaged.',
    );
  });
});

describe('openPackage, size limits (council S16; the start council\'s reliability 3 and 7, security 2)', () => {
  const LIMITS = { entryBytes: 200_000, totalBytes: 1_000_000, mediaEntries: 50 };

  it('leaves out a media file declared past the entry limit without unpacking it, in either layout', () => {
    for (const layout of ['legacy2', 'latest'] as const) {
      unpackWork.bytes = 0;
      const pkg = openPackage(buildPackage(COLLECTION, [{ name: 'ni hao.mp3', bytes: strToU8('ID3 ni hao') }, zeros('huge.wav', 300_000)], layout), LIMITS);
      expect(pkg.mediaNames).toEqual(['ni hao.mp3']);
      expect(pkg.warnings).toEqual(['Left out the media file "huge.wav": it unpacks to more than 200,000 bytes.']);
      expect(unpackWork.bytes).toBeLessThan(1_000); // the collection and the media map
    }
  });

  it('refuses a collection past the entry limit, by its declared size or as its zstd frame decodes', () => {
    for (const layout of ['legacy2', 'latest'] as const) {
      expect(() => openPackage(buildPackage(new Uint8Array(300_000), [], layout), LIMITS)).toThrow(
        'The collection inside this package unpacks to more than 200,000 bytes, more than this app reads.',
      );
    }
    unpackWork.bytes = 0;
    const bomb = zipSync({ meta: writeProto([[1, 3]]), 'collection.anki21b': zstdZeros(64 * 2 ** 20) }, { level: 0 }); // 64 MB in 2 KB
    expect(() => openPackage(bomb, LIMITS)).toThrow('The collection inside this package unpacks to more than 200,000 bytes');
    expect(unpackWork.bytes).toBeLessThanOrEqual(200_000 + 128 * 1024); // stopped within one of the decoder's 128 KB chunks
  });

  it('refuses a package whose media, as they are read, unpack past the total', () => {
    for (const layout of ['legacy2', 'latest'] as const) {
      const pkg = openPackage(buildPackage(COLLECTION, ['a', 'b', 'c', 'd', 'e', 'f'].map((n) => zeros(`${n}.wav`, 180_000)), layout), LIMITS);
      expect(() => pkg.mediaNames.forEach((name) => pkg.readMedia(name))).toThrow(
        'This package unpacks to more than 1,000,000 bytes, more than this app reads in a browser.',
      );
    }
  });

  it('refuses a zip entry that holds more than it declares, having unpacked at most one slice past it', () => {
    const zip = declare(zipSync({ 'collection.anki21': new Uint8Array(64 * 2 ** 20) }), 'collection.anki21', 16); // 64 MB declared as 16 bytes
    expect(() => openPackage(zip)).toThrow("The collection inside this package is damaged: it doesn't hold the size its zip says.");
    expect(unpackWork.bytes).toBeLessThan(5 * 2 ** 20);
  });

  it('refuses a zstd media file that decodes past the size the media map declares, stopping there', () => {
    const pkg = openPackage(latest([{ name: 'bomb.wav', size: 900, file: 0 }], { 0: zstdZeros(64 * 2 ** 20) }), LIMITS);
    unpackWork.bytes = 0;
    expect(() => pkg.readMedia('bomb.wav')).toThrow('The media file "bomb.wav" inside this package is damaged');
    expect(unpackWork.bytes).toBeLessThanOrEqual(128 * 1024);
  });

  it('unpacks a file the media map names many times once (the start council\'s security 2)', () => {
    const copies = Array.from({ length: 40 }, (_, i) => ({ name: `copy${i}.wav`, size: 180_000, file: 0 }));
    const pkg = openPackage(latest(copies, { 0: zstdZeros(180_000) }), LIMITS);
    unpackWork.bytes = 0;
    expect(pkg.mediaNames.map((name) => pkg.readMedia(name)?.length)).toEqual(copies.map(() => 180_000));
    expect(unpackWork.bytes).toBe(180_000);
  });

  it('refuses a zstd frame whose header asks for a window past the entry limit, before decoding it', () => {
    const huge = new Uint8Array([0x28, 0xb5, 0x2f, 0xfd, 0x00, 21 << 3, 0x03, 0x00, 0x00, 0x00]); // a 2 GB window, then one empty RLE block
    expect(() => openPackage(zipSync({ meta: writeProto([[1, 3]]), 'collection.anki21b': huge }, { level: 0 }), LIMITS)).toThrow(
      'Could not decompress the collection inside this package: it asks for more memory than one file may unpack to.',
    );
    expect(unpackWork.bytes).toBe(0);
  });

  it('refuses a media map of more names than a package may hold, before building them, in either layout', () => {
    const many = Array.from({ length: 51 }, (_, i) => ({ name: `${i}.png`, bytes: strToU8('PNG') }));
    const files = many.map((_, i) => String(i));
    for (const layout of ['legacy2', 'latest'] as const) {
      expect(() => openPackage(buildPackage(COLLECTION, many, layout, { dropFiles: files }), LIMITS)).toThrow(
        'This package lists 51 media files or more; this app reads a package of at most 50.',
      );
    }
    expect(() => openPackage(buildPackage(COLLECTION, many, 'legacy2'), LIMITS)).toThrow('This package holds 55 files; this app reads a package of at most 50 media files.');
  });
});
```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/convert/apkg-package.test.ts`. Expected: FAIL, `Failed to resolve import "./apkg-package" from "src/convert/apkg-package.test.ts". Does the file exist?`

- [ ] **Step 3: Write the code,** `src/convert/apkg-package.ts`:

```ts
import { Inflate } from 'fflate';
import { Decompress } from 'fzstd';
import { clip, count } from '../format';
import { MAX_NAME_CHARS } from './limits';
import { protoHas, protoMessages, protoString, protoUint, readProto } from './protobuf';

// The package layer of an .apkg, read as Anki's rslib/src/import_export/package/ reads it. `meta`
// (protobuf PackageMetadata) names the layout; with no `meta`, collection.anki21 means legacy 2
// and collection.anki2 legacy 1. The latest layout zstd-compresses the collection, the media map
// (protobuf MediaEntries) and each media file; the legacy ones compress none and keep a JSON map,
// {"0": "name.jpg"}. Media files are stored under their index: "0", "1", ….

export type ApkgLayout = 'legacy1' | 'legacy2' | 'latest';
export interface ApkgPackage {
  layout: ApkgLayout;
  collection: Uint8Array; // an SQLite database
  /** The media map's names this app may keep, in its order: plain file names of at most 200 characters, held and within the entry limit. */
  mediaNames: string[];
  /** One of those files, unpacked on its first read within the package's budget (and kept for the next); undefined for any other name. */
  readMedia(name: string): Uint8Array | undefined;
  warnings: string[];
}

// A browser holds a package in memory while it reads it, and decodes it on the page's only thread.
// So every byte a decoder gives counts against one budget, whatever becomes of it, and a package
// that unpacks past it is refused; a file unpacks within its declared size, which must be what it
// holds, and one declared past the entry limit is left out unread (council S16; the Phase 4 start
// council's reliability 3 and security 2). Media files unpack only when read, so a caller reads the
// ones its decks name, after its own caps (reliability 5).
export interface ApkgLimits {
  entryBytes: number; // one file, unpacked
  totalBytes: number; // every byte unpacked: the collection, the media map and each media file read
  mediaEntries: number; // the names in the media map
}
export const APKG_LIMITS: ApkgLimits = { entryBytes: 128 * 2 ** 20, totalBytes: 256 * 2 ** 20, mediaEntries: 50_000 };

/** The most warnings a package gives; past it, one more counts the rest (the Phase 4 start council's reliability 7). */
export const MAX_WARNINGS = 100;

/** For tests: every byte the decoders gave, kept or not (work, never time). */
export const unpackWork = { bytes: 0 };

export class ApkgError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ApkgError';
  }
}

const COLLECTION: Record<ApkgLayout, string> = {
  legacy1: 'collection.anki2',
  legacy2: 'collection.anki21',
  latest: 'collection.anki21b',
};

const NOT_ZIP = 'This file is not an Anki package: it is not a zip archive.';
// Deflate gives at most about 1,032 bytes for each byte it reads, so a decoder fed this much at a
// time stops within about 4 MB of a limit.
const SLICE = 4_096;

const size = (bytes: number): string => (bytes >= 2 ** 20 ? `${Math.round(bytes / 2 ** 20)} MB` : `${bytes.toLocaleString('en')} bytes`);

interface ZipEntry {
  method: number; // 0 stored, 8 deflated
  packed: Uint8Array; // the bytes as stored: a view of the file, until openPackage copies what it keeps
  size: number; // unpacked, as the zip declares it
}

class OverLimit extends Error {}

export function openPackage(bytes: Uint8Array, limits: ApkgLimits = APKG_LIMITS): ApkgPackage {
  const files = zipEntries(bytes, limits.mediaEntries + 4); // the media files, meta, the media map and two collections
  let unpacked = 0;
  const spend = (length: number) => {
    unpackWork.bytes += length;
    unpacked += length;
    if (unpacked > limits.totalBytes) {
      throw new ApkgError(`This package unpacks to more than ${size(limits.totalBytes)}, more than this app reads in a browser.`);
    }
  };
  // A decoder's output, spent as it comes; null past `cap`, where a throw from its handler stops it.
  const collect = (cap: number, what: string, run: (ondata: (chunk: Uint8Array) => void) => void): Uint8Array | null => {
    const chunks: Uint8Array[] = [];
    let length = 0;
    try {
      run((chunk) => {
        spend(chunk.length);
        length += chunk.length;
        if (length > cap) throw new OverLimit();
        chunks.push(chunk);
      });
    } catch (error) {
      if (error instanceof OverLimit) return null;
      if (error instanceof ApkgError) throw error;
      throw new ApkgError(`Could not decompress ${what} inside this package.`);
    }
    const out = new Uint8Array(length);
    let at = 0;
    for (const chunk of chunks) {
      out.set(chunk, at);
      at += chunk.length;
    }
    return out;
  };
  const damaged = (what: string) =>
    new ApkgError(`${what.charAt(0).toUpperCase()}${what.slice(1)} inside this package is damaged: it doesn't hold the size its zip says.`);
  // A zip entry, unpacked within the size it declares (null when that is past `cap`). A stored entry
  // costs nothing to unpack: it counts only when `spendStored` (the latest layout's are zstd frames,
  // whose decoded bytes count instead).
  const unzip = (entry: ZipEntry, cap: number, what: string, spendStored: boolean): Uint8Array | null => {
    if (entry.size > cap) return null;
    if (entry.method === 0) {
      if (entry.packed.length !== entry.size) throw damaged(what);
      if (spendStored) spend(entry.size);
      return entry.packed;
    }
    if (entry.method !== 8) throw new ApkgError(`Could not decompress ${what} inside this package.`);
    const out = collect(entry.size, what, (ondata) => {
      const inflater = new Inflate((chunk) => ondata(chunk));
      for (let at = 0; at < entry.packed.length || at === 0; at += SLICE) {
        inflater.push(entry.packed.subarray(at, at + SLICE), at + SLICE >= entry.packed.length);
      }
    });
    if (out === null || out.length !== entry.size) throw damaged(what);
    return out;
  };
  // A zstd frame, decoded up to `cap` bytes (null past it), once its header's window, which fzstd
  // allocates before it decodes a byte, is found within the entry limit (reliability 3).
  const unzstd = (frame: Uint8Array, cap: number, what: string): Uint8Array | null => {
    const window = zstdWindow(frame);
    if (window === null) throw new ApkgError(`Could not decompress ${what} inside this package.`);
    if (window > limits.entryBytes) {
      throw new ApkgError(`Could not decompress ${what} inside this package: it asks for more memory than one file may unpack to.`);
    }
    return collect(cap, what, (ondata) => new Decompress((chunk) => ondata(chunk)).push(frame, true));
  };
  const tooLargeError = (what: string) =>
    new ApkgError(`${what} inside this package unpacks to more than ${size(limits.entryBytes)}, more than this app reads.`);

  const meta = files.get('meta');
  const layout = detectLayout(files, meta === undefined ? undefined : unzip(meta, 1_024, 'meta', false));
  const zstd = layout === 'latest';
  // A file of the package, whole: zstd-decoded in the latest layout. Null past the entry limit.
  const whole = (entry: ZipEntry, what: string): Uint8Array | null => {
    const stored = unzip(entry, limits.entryBytes, what, !zstd);
    return stored === null || !zstd ? stored : unzstd(stored, limits.entryBytes, what);
  };
  const stored = files.get(COLLECTION[layout]);
  if (stored === undefined) throw new ApkgError('This file holds no Anki collection.');
  const collection = whole(stored, 'the collection');
  if (collection === null) throw tooLargeError('The collection');

  const warnings: string[] = [];
  let unsaid = 0;
  const warn = (message: string) => {
    if (warnings.length < MAX_WARNINGS) warnings.push(message);
    else unsaid += 1;
  };
  const kept = new Map<string, { entry: ZipEntry; size: number | null }>(); // a name → its zip entry, and the size the map declares
  const copies = new Map<string, ZipEntry>();
  const rawList = files.get('media'); // older AnkiDroid packages have no media map
  if (rawList !== undefined) {
    const listBytes = whole(rawList, 'the list of media files');
    if (listBytes === null) throw tooLargeError('The list of media files');
    for (const { name, zipName, declared } of mediaList(listBytes, zstd, limits.mediaEntries)) {
      if (!isPlainFileName(name)) {
        warn(`Skipped the media file "${clip(name)}": its name is not a plain file name of at most ${MAX_NAME_CHARS} characters.`);
        continue;
      }
      if (kept.has(name)) continue; // a name listed twice: the first is kept
      const entry = files.get(zipName);
      if (entry === undefined) warn(`The package lists the media file "${clip(name)}" but does not hold it.`);
      else if ((declared ?? entry.size) > limits.entryBytes) warn(`Left out the media file "${clip(name)}": it unpacks to more than ${size(limits.entryBytes)}.`);
      else {
        // Its own copy of the stored bytes, one for each zip entry, so the file's bytes can go once this returns (reliability 9).
        const own = copies.get(zipName) ?? { ...entry, packed: entry.packed.slice() };
        copies.set(zipName, own);
        kept.set(name, { entry: own, size: declared });
      }
    }
  }
  if (unsaid > 0) warnings.push(`And ${count(unsaid, 'more warning')} like these.`);

  // Unpacked on first read, and once per zip entry, so a file the map names many times costs one
  // decode (the Phase 4 start council's security 2).
  const read = new Map<ZipEntry, Uint8Array>();
  const readMedia = (name: string): Uint8Array | undefined => {
    const media = kept.get(name);
    if (media === undefined) return undefined;
    const done = read.get(media.entry);
    if (done !== undefined) return done;
    const what = `The media file "${name}"`;
    const stored = unzip(media.entry, limits.entryBytes, what, !zstd);
    const bytes = stored !== null && zstd ? unzstd(stored, media.size ?? limits.entryBytes, what) : stored;
    if (bytes === null || (media.size !== null && bytes.length !== media.size)) throw damaged(what);
    read.set(media.entry, bytes);
    return bytes;
  };
  // A stored collection is a view of the file: copied, as the media are.
  return { layout, collection: collection.buffer === bytes.buffer ? collection.slice() : collection, mediaNames: [...kept.keys()], readMedia, warnings };
}

// The zip's central directory, read without unpacking or copying anything: each entry's method,
// declared size and stored bytes. fflate's unzipSync
// inflates an entry's whole stream into a buffer of its declared size, so a lying size cost all of
// the stream's work (reliability 3); here each entry unpacks later, within its declared size. A
// name is looked up in a Map, never a plain object (security 7). The first of two entries with one
// name is kept.
function zipEntries(bytes: Uint8Array, most: number): Map<string, ZipEntry> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const names = new TextDecoder();
  const entries = new Map<string, ZipEntry>();
  try {
    let end = bytes.length - 22; // the end of the central directory, after which only a comment may come
    while (end >= 0 && end >= bytes.length - 22 - 0xffff && view.getUint32(end, true) !== 0x06054b50) end -= 1;
    if (end < 0 || end < bytes.length - 22 - 0xffff) throw new RangeError();
    const listed = view.getUint16(end + 10, true);
    if (listed > most) throw new ApkgError(`This package holds ${count(listed, 'file')}; this app reads a package of at most ${(most - 4).toLocaleString('en')} media files.`);
    let at = view.getUint32(end + 16, true);
    for (let i = 0; i < listed; i++) {
      if (view.getUint32(at, true) !== 0x02014b50) throw new RangeError();
      const nameLength = view.getUint16(at + 28, true);
      const name = names.decode(bytes.subarray(at + 46, at + 46 + nameLength));
      const local = view.getUint32(at + 42, true);
      if (view.getUint32(local, true) !== 0x04034b50) throw new RangeError();
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const packedLength = view.getUint32(at + 20, true);
      if (start + packedLength > bytes.length) throw new RangeError();
      if (!entries.has(name)) {
        entries.set(name, { method: view.getUint16(at + 10, true), packed: bytes.subarray(start, start + packedLength), size: view.getUint32(at + 24, true) });
      }
      at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    }
  } catch (error) {
    if (error instanceof ApkgError) throw error;
    throw new ApkgError(NOT_ZIP);
  }
  return entries;
}

// A zstd frame's window size, from its header, once its blocks are walked to check it is one whole
// frame with nothing after it; null for anything else, such as a dictionary Anki never writes.
function zstdWindow(frame: Uint8Array): number | null {
  const at = (i: number) => frame[i] ?? 0;
  if (frame.length < 6 || at(0) !== 0x28 || at(1) !== 0xb5 || at(2) !== 0x2f || at(3) !== 0xfd) return null;
  const descriptor = at(4);
  if ((descriptor & 0x0b) !== 0) return null; // a reserved bit, or a dictionary id
  const single = (descriptor >> 5) & 1;
  const sizeFlag = descriptor >> 6;
  let pos = 5;
  let window = 0;
  if (!single) {
    const base = 2 ** (10 + (at(pos) >> 3));
    window = base + (base / 8) * (at(pos) & 7);
    pos += 1;
  }
  const sizeBytes = [single, 2, 4, 8][sizeFlag] ?? 0;
  if (single) {
    let content = 0;
    for (let i = sizeBytes - 1; i >= 0; i--) content = content * 256 + at(pos + i);
    window = sizeFlag === 1 ? content + 256 : content; // a single-segment frame's window is its content
  }
  pos += sizeBytes;
  for (let last = 0; last === 0; ) {
    if (pos + 3 > frame.length) return null;
    const header = at(pos) | (at(pos + 1) << 8) | (at(pos + 2) << 16);
    last = header & 1;
    const type = (header >> 1) & 3; // raw, RLE (one byte follows), compressed, reserved
    if (type === 3) return null;
    pos += 3 + (type === 1 ? 1 : header >> 3);
  }
  if ((descriptor >> 2) & 1) pos += 4; // the content checksum
  return pos === frame.length ? window : null;
}

// `meta`, unpacked (null when it declares more than a kilobyte), names the layout.
function detectLayout(files: ReadonlyMap<string, ZipEntry>, meta: Uint8Array | null | undefined): ApkgLayout {
  if (meta !== undefined) {
    let version = 0;
    try {
      version = protoUint(readProto(meta ?? new Uint8Array(0), { fields: 8 }, [1]), 1); // PackageMetadata.version, a few fields at most
    } catch {
      // an unreadable meta is treated as an unknown version
    }
    if (version === 1) return 'legacy1';
    if (version === 2) return 'legacy2';
    if (version === 3) return 'latest';
    throw new ApkgError(
      'This package was made by a newer Anki than this app reads. In Anki, export it again with "Support older Anki versions" ticked.',
    );
  }
  if (files.has('collection.anki21')) return 'legacy2';
  if (files.has('collection.anki2')) return 'legacy1';
  throw new ApkgError('This file holds no Anki collection.');
}

// The media map's entries, each name with its zip entry's name and, in the latest layout, the size
// it declares; refused past `most` entries before any is built (reliability 7).
function mediaList(raw: Uint8Array, zstd: boolean, most: number): { name: string; zipName: string; declared: number | null }[] {
  const tooMany = (listed: number) =>
    new ApkgError(`This package lists ${listed.toLocaleString('en')} media files or more; this app reads a package of at most ${most.toLocaleString('en')}.`);
  try {
    if (zstd) {
      // At most `most` entries, and in all of them three fields each that this reads (name, size and
      // legacy_zip_filename); any other is passed over unbuilt.
      let entries;
      try {
        entries = readProto(raw, { fields: most }, [1]);
      } catch (error) {
        throw error instanceof RangeError ? tooMany(most + 1) : error;
      }
      return protoMessages(entries, 1, { fields: 3 * most }, [1, 2, 255]).map((entry, index) => ({
        name: protoString(entry, 1),
        zipName: String(protoHas(entry, 255) ? protoUint(entry, 255) : index),
        declared: protoUint(entry, 2),
      }));
    }
    const text = new TextDecoder().decode(raw);
    const listed = jsonEntries(text);
    if (listed > most) throw tooMany(listed);
    const map: unknown = JSON.parse(text);
    if (map === null || typeof map !== 'object') throw new Error('not an object');
    return Object.entries(map)
      .filter((pair): pair is [string, string] => typeof pair[1] === 'string')
      .sort((a, b) => Number(a[0]) - Number(b[0]))
      .map(([zipName, name]) => ({ name, zipName, declared: null }));
  } catch (error) {
    if (error instanceof ApkgError) throw error;
    throw new ApkgError('The list of media files inside this package is damaged.');
  }
}

// A JSON object's entries, counted without parsing it: a ':' outside a string starts each.
function jsonEntries(text: string): number {
  let entries = 0;
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (inString) {
      if (c === 92) i += 1; // a backslash escapes the next character
      else if (c === 34) inString = false;
    } else if (c === 34) inString = true;
    else if (c === 58) entries += 1;
  }
  return entries;
}

// Anki's filename_is_safe: one path segment, never "." or "..", here with Import's name cap too
// (the Phase 4 start council's reliability 14).
function isPlainFileName(name: string): boolean {
  return name !== '' && name !== '.' && name !== '..' && name.length <= MAX_NAME_CHARS && !/[/\\]/.test(name) && !name.includes('\u0000');
}
```

- [ ] **Step 4: Run the checks; they pass.** `make test ARGS=src/convert/apkg-package.test.ts` (20 passed), then `make check`.

- [ ] **Step 5: Commit** `feat(convert): 🤖 read an .apkg's package layer in all three layouts, within size limits`, its body naming the budget and what it counts, the declared sizes, the window check, the unpack-once cache and the copies, and Step 2's line.

- [ ] **Step 6: Review, look forward, close (Tier 2).** The review is given this task, S33, S34, S71, the spec, council S16, the start council's D4, D5, D7 and D9, and Q&A R2 and R3; it runs Phase 3's hostile-input checklist over the layer (the largest file under every cap, each cap before the work it bounds, nothing worse than linear, nothing copied into each entry, two parsers agreeing: the zip's directory against its local headers). **Forward:** Task 5 consumes `openPackage`, `readMedia`, `ApkgError`, `APKG_LIMITS` and `MAX_WARNINGS`; Tasks 3, 5 and 8 extend or use the builder. **Docs:** none (an internal module). **Close:** **Now** `Task 3: Read Anki's collection in both schemas, open.`

***

### Task 3: Read Anki's collection in both schemas

**Tier:** 2 (a reader; its hostile inputs are in its tests) · **Scenarios:** S33, S34, S71

The start council found that the package's own SQL decides what the reader reads: `notes` as a recursive view gave 200,000 notes from 53 KB, and a generated `flds` column 50 million characters from 10 rows (D6); that every cap ran only after every note was in memory (D7); that schema 11's JSON wasn't type-checked, so a note type's name given as an array of one passed the name cap (security 8); that a throw while opening the database escaped the reader's `try` and left it open (reliability 12); and that dropping the `unicase` collation took an export and a reopen, two more copies of up to 128 MB (reliability 9). So the reader checks the database's shape as SQLite loaded it, before and after it drops the collation (an automated review of the re-plan: a forged `type` column in `sqlite_master`, and the rewrite changing what was checked), reloads the schema with `PRAGMA writable_schema = RESET`, counts the notes and refuses more than 50,000 (Q&A R3), hands its caller the note types, decks and the notes of each deck and note type to check before any note is read, reads a note's deck with it in place of the cards, and reads protobuf configs within a field budget.

**Files:**
- Create: `src/convert/anki-schema.ts`, `src/convert/apkg-collection.ts`
- Modify: `src/convert/fixtures/apkg-builder.ts` (collections at schema 11 and 18)
- Test: `src/convert/apkg-collection.test.ts`

**Interfaces:**
- Consumes: Task 1's `openDatabase`, `readProto` (with a budget and the fields wanted), `protoString`, `protoUint`; Task 2's `ApkgError`, `writeProto`; Phase 3's `MAX_IMPORT_ROWS` (`src/convert/limits.ts`, 50,000).
- Produces:
  - `src/convert/anki-schema.ts`: `SCHEMA_11: string` (Anki's `schema11.sql`, without its INSERT).
  - `src/convert/apkg-collection.ts`: `interface AnkiTemplate { name: string; qfmt: string; afmt: string }`, `interface AnkiNotetype { id: number; name: string; cloze: boolean; sortField: number; fields: string[]; templates: AnkiTemplate[]; css: string }`, `interface AnkiDeck { id: number; name: string }` (levels joined by `::`), `interface AnkiNote { id: number; guid: string; notetypeId: number; deckId: number; tags: string[]; fields: string[] }`, `interface AnkiCollection { notetypes: AnkiNotetype[]; decks: AnkiDeck[]; notes: AnkiNote[] }`, `interface AnkiShape { notetypes; decks; groups: { deckId: number; notetypeId: number; notes: number }[] }`, `interface ReadOptions { check?: (shape: AnkiShape) => void; maxNotes?: number }`, `readCollection(bytes: Uint8Array, options?: ReadOptions): Promise<AnkiCollection>`.
  - The builder adds: `interface FixtureNotetype` (with `css?`), `FixtureDeck`, `FixtureNote`, `FixtureCollection` (below), `buildCollection(c: FixtureCollection, schema: 11 | 18): Promise<Uint8Array>`.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Write the failing test.** `src/convert/anki-schema.ts`, which the builder and Task 6's writer share:

```ts
// The tables of an Anki collection at schema 11: Anki's rslib/src/storage/schema11.sql, without
// its INSERT. Older-layout packages hold a collection of this schema.
export const SCHEMA_11 = `
CREATE TABLE col (id integer PRIMARY KEY, crt integer NOT NULL, mod integer NOT NULL, scm integer NOT NULL, ver integer NOT NULL, dty integer NOT NULL, usn integer NOT NULL, ls integer NOT NULL, conf text NOT NULL, models text NOT NULL, decks text NOT NULL, dconf text NOT NULL, tags text NOT NULL);
CREATE TABLE notes (id integer PRIMARY KEY, guid text NOT NULL, mid integer NOT NULL, mod integer NOT NULL, usn integer NOT NULL, tags text NOT NULL, flds text NOT NULL, sfld integer NOT NULL, csum integer NOT NULL, flags integer NOT NULL, data text NOT NULL);
CREATE TABLE cards (id integer PRIMARY KEY, nid integer NOT NULL, did integer NOT NULL, ord integer NOT NULL, mod integer NOT NULL, usn integer NOT NULL, type integer NOT NULL, queue integer NOT NULL, due integer NOT NULL, ivl integer NOT NULL, factor integer NOT NULL, reps integer NOT NULL, lapses integer NOT NULL, left integer NOT NULL, odue integer NOT NULL, odid integer NOT NULL, flags integer NOT NULL, data text NOT NULL);
CREATE TABLE revlog (id integer PRIMARY KEY, cid integer NOT NULL, usn integer NOT NULL, ease integer NOT NULL, ivl integer NOT NULL, lastIvl integer NOT NULL, factor integer NOT NULL, time integer NOT NULL, type integer NOT NULL);
CREATE TABLE graves (usn integer NOT NULL, oid integer NOT NULL, type integer NOT NULL);
CREATE INDEX ix_notes_usn ON notes (usn);
CREATE INDEX ix_cards_usn ON cards (usn);
CREATE INDEX ix_revlog_usn ON revlog (usn);
CREATE INDEX ix_cards_nid ON cards (nid);
CREATE INDEX ix_cards_sched ON cards (did, queue, due);
CREATE INDEX ix_revlog_cid ON revlog (cid);
CREATE INDEX ix_notes_csum ON notes (csum);
`;
```

In `src/convert/fixtures/apkg-builder.ts`, add two imports after the fflate import:

```ts
import { SCHEMA_11 } from '../anki-schema';
import { openDatabase } from '../sqlite';
```

and append, after a blank line:

```ts
// ---- Collections ----

export interface FixtureNotetype {
  id: number;
  name: string;
  cloze?: boolean;
  sortField?: number;
  fields: string[];
  templates: { name: string; qfmt: string; afmt: string }[];
  css?: string; // default: '.card { font-size: 20px; }'
}
export interface FixtureDeck {
  id: number;
  name: string; // levels joined by '::', as Anki shows them
}
export interface FixtureNote {
  id: number;
  guid: string;
  notetypeId: number;
  deckId: number;
  tags: string[];
  fields: string[];
  cardOrds?: number[]; // default: one card per template (a cloze note type: one card)
  filteredDeckId?: number; // its cards sit in this filtered deck, with deckId as their home deck
}
export interface FixtureCollection {
  notetypes: FixtureNotetype[];
  decks: FixtureDeck[];
  notes: FixtureNote[];
}

// The tables Anki's schema 14 and 15 upgrades add (rslib/src/storage/upgrades/). Anki declares the
// name columns COLLATE unicase, which sql.js can't create, so they are made COLLATE NOCASE and
// rewritten to unicase in sqlite_master afterwards, leaving the file as Anki writes it.
const SCHEMA_18_TABLES = `
CREATE TABLE deck_config (id integer PRIMARY KEY NOT NULL, name text NOT NULL COLLATE NOCASE, mtime_secs integer NOT NULL, usn integer NOT NULL, config blob NOT NULL);
CREATE TABLE config (KEY text NOT NULL PRIMARY KEY, usn integer NOT NULL, mtime_secs integer NOT NULL, val blob NOT NULL) without rowid;
CREATE TABLE tags (tag text NOT NULL PRIMARY KEY COLLATE NOCASE, usn integer NOT NULL) without rowid;
CREATE TABLE fields (ntid integer NOT NULL, ord integer NOT NULL, name text NOT NULL COLLATE NOCASE, config blob NOT NULL, PRIMARY KEY (ntid, ord)) without rowid;
CREATE UNIQUE INDEX idx_fields_name_ntid ON fields (name, ntid);
CREATE TABLE templates (ntid integer NOT NULL, ord integer NOT NULL, name text NOT NULL COLLATE NOCASE, mtime_secs integer NOT NULL, usn integer NOT NULL, config blob NOT NULL, PRIMARY KEY (ntid, ord)) without rowid;
CREATE UNIQUE INDEX idx_templates_name_ntid ON templates (name, ntid);
CREATE TABLE notetypes (id integer NOT NULL PRIMARY KEY, name text NOT NULL COLLATE NOCASE, mtime_secs integer NOT NULL, usn integer NOT NULL, config blob NOT NULL);
CREATE UNIQUE INDEX idx_notetypes_name ON notetypes (name);
CREATE TABLE decks (id integer PRIMARY KEY NOT NULL, name text NOT NULL COLLATE NOCASE, mtime_secs integer NOT NULL, usn integer NOT NULL, common blob NOT NULL, kind blob NOT NULL);
CREATE UNIQUE INDEX idx_decks_name ON decks (name);
`;

const CRT = 1796036400; // a collection's creation time, in seconds
const CSS = '.card { font-size: 20px; }';

export async function buildCollection(c: FixtureCollection, schema: 11 | 18): Promise<Uint8Array> {
  const db = await openDatabase();
  db.run(SCHEMA_11);
  if (schema === 11) {
    const models = Object.fromEntries(
      c.notetypes.map((nt) => [
        String(nt.id),
        {
          id: nt.id,
          name: nt.name,
          type: nt.cloze ? 1 : 0,
          mod: CRT,
          usn: 0,
          sortf: nt.sortField ?? 0,
          did: null,
          tmpls: nt.templates.map((t, ord) => ({ name: t.name, ord, qfmt: t.qfmt, afmt: t.afmt, bqfmt: '', bafmt: '', did: null, bfont: '', bsize: 0 })),
          flds: nt.fields.map((name, ord) => ({ name, ord, sticky: false, rtl: false, font: 'Arial', size: 20 })),
          css: nt.css ?? CSS,
          latexPre: '',
          latexPost: '',
          latexsvg: false,
          req: [],
        },
      ]),
    );
    const decks = Object.fromEntries(
      c.decks.map((d) => [
        String(d.id),
        { id: d.id, name: d.name, mod: CRT, usn: 0, lrnToday: [0, 0], revToday: [0, 0], newToday: [0, 0], timeToday: [0, 0], collapsed: false, browserCollapsed: false, desc: '', dyn: 0, conf: 1, extendNew: 0, extendRev: 0 },
      ]),
    );
    db.run('INSERT INTO col VALUES (1, ?, ?, ?, 11, 0, 0, 0, ?, ?, ?, ?, ?)', [
      CRT, CRT * 1000, CRT * 1000, '{}', JSON.stringify(models), JSON.stringify(decks), '{}', '{}',
    ]);
  } else {
    db.run(SCHEMA_18_TABLES);
    db.run("INSERT INTO col VALUES (1, ?, ?, ?, 18, 0, 0, 0, '', '', '', '', '')", [CRT, CRT * 1000, CRT * 1000]);
    for (const nt of c.notetypes) {
      const config = writeProto([
        ...(nt.cloze ? [[1, 1] as ProtoInput] : []),
        ...(nt.sortField ? [[2, nt.sortField] as ProtoInput] : []),
        [3, nt.css ?? CSS],
      ]);
      db.run('INSERT INTO notetypes VALUES (?, ?, ?, 0, ?)', [nt.id, nt.name, CRT, config]);
      for (const [ord, name] of nt.fields.entries()) {
        db.run('INSERT INTO fields VALUES (?, ?, ?, ?)', [nt.id, ord, name, writeProto([[3, 'Arial'], [4, 20]])]);
      }
      for (const [ord, t] of nt.templates.entries()) {
        db.run('INSERT INTO templates VALUES (?, ?, ?, 0, 0, ?)', [nt.id, ord, t.name, writeProto([[1, t.qfmt], [2, t.afmt]])]);
      }
    }
    for (const d of c.decks) {
      db.run('INSERT INTO decks VALUES (?, ?, ?, 0, ?, ?)', [d.id, d.name.split('::').join('\u001f'), CRT, new Uint8Array(0), new Uint8Array(0)]);
    }
  }
  for (const [position, note] of c.notes.entries()) {
    const nt = c.notetypes.find((n) => n.id === note.notetypeId);
    db.run("INSERT INTO notes VALUES (?, ?, ?, ?, 0, ?, ?, ?, 0, 0, '')", [
      note.id, note.guid, note.notetypeId, CRT, note.tags.length > 0 ? ` ${note.tags.join(' ')} ` : '', note.fields.join('\u001f'), note.fields[0] ?? '',
    ]);
    const ords = note.cardOrds ?? (nt?.cloze ? [0] : (nt?.templates ?? []).map((_, ord) => ord));
    for (const ord of ords) {
      const home = note.filteredDeckId === undefined ? 0 : note.deckId;
      db.run("INSERT INTO cards VALUES (?, ?, ?, ?, ?, 0, 0, 0, ?, 0, 0, 0, 0, 0, 0, ?, 0, '')", [
        note.id * 100 + ord, note.id, note.filteredDeckId ?? note.deckId, ord, CRT, position + 1, home,
      ]);
    }
  }
  if (schema === 18) {
    db.run('PRAGMA writable_schema = ON');
    db.run("UPDATE sqlite_master SET sql = replace(sql, 'COLLATE NOCASE', 'COLLATE unicase') WHERE sql LIKE '%COLLATE NOCASE%'");
    db.run('PRAGMA writable_schema = OFF');
  }
  const bytes = db.export();
  db.close();
  return bytes;
}
```

`src/convert/apkg-collection.test.ts`:

```ts
import { strToU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { readCollection, type AnkiCollection, type AnkiShape } from './apkg-collection';
import { ApkgError } from './apkg-package';
import { buildCollection, type FixtureCollection } from './fixtures/apkg-builder';
import { openDatabase } from './sqlite';

const COLLECTION: FixtureCollection = {
  notetypes: [
    {
      id: 1001,
      name: 'Basic (and reversed card)',
      fields: ['Front', 'Back'],
      templates: [
        { name: 'Card 1', qfmt: '{{Front}}', afmt: '{{FrontSide}}\n\n<hr id=answer>\n\n{{Back}}' },
        { name: 'Card 2', qfmt: '{{Back}}', afmt: '{{FrontSide}}\n\n<hr id=answer>\n\n{{Front}}' },
      ],
    },
    {
      id: 1003,
      name: 'Cloze',
      cloze: true,
      sortField: 1,
      fields: ['Text', 'Back Extra'],
      templates: [{ name: 'Cloze', qfmt: '{{cloze:Text}}', afmt: '{{cloze:Text}}<br>\n{{Back Extra}}' }],
    },
  ],
  decks: [
    { id: 1, name: 'Default' },
    { id: 2001, name: 'Languages::Chinese' },
    { id: 2009, name: 'Filtered' },
  ],
  notes: [
    { id: 3001, guid: 'g1', notetypeId: 1001, deckId: 2001, tags: ['hsk1', 'greeting'], fields: ['你好', 'hello'] },
    { id: 3002, guid: 'g2', notetypeId: 1003, deckId: 1, tags: [], fields: ['{{c1::Paris}}', 'Europe'], filteredDeckId: 2009 },
  ],
};

const EXPECTED: AnkiCollection = {
  notetypes: [
    {
      id: 1001,
      name: 'Basic (and reversed card)',
      cloze: false,
      sortField: 0,
      fields: ['Front', 'Back'],
      templates: [
        { name: 'Card 1', qfmt: '{{Front}}', afmt: '{{FrontSide}}\n\n<hr id=answer>\n\n{{Back}}' },
        { name: 'Card 2', qfmt: '{{Back}}', afmt: '{{FrontSide}}\n\n<hr id=answer>\n\n{{Front}}' },
      ],
      css: '.card { font-size: 20px; }',
    },
    {
      id: 1003,
      name: 'Cloze',
      cloze: true,
      sortField: 1,
      fields: ['Text', 'Back Extra'],
      templates: [{ name: 'Cloze', qfmt: '{{cloze:Text}}', afmt: '{{cloze:Text}}<br>\n{{Back Extra}}' }],
      css: '.card { font-size: 20px; }',
    },
  ],
  decks: [
    { id: 1, name: 'Default' },
    { id: 2001, name: 'Languages::Chinese' },
    { id: 2009, name: 'Filtered' },
  ],
  notes: [
    { id: 3001, guid: 'g1', notetypeId: 1001, deckId: 2001, tags: ['hsk1', 'greeting'], fields: ['你好', 'hello'] },
    // in the filtered deck, reported in its home deck
    { id: 3002, guid: 'g2', notetypeId: 1003, deckId: 1, tags: [], fields: ['{{c1::Paris}}', 'Europe'] },
  ],
};

// The collection, its SQL changed afterwards as someone else's file might be.
async function altered(sql: string): Promise<Uint8Array> {
  const db = await openDatabase(await buildCollection(COLLECTION, 11));
  db.run(sql);
  const bytes = db.export();
  db.close();
  return bytes;
}

const byId = <T extends { id: number }>(list: T[]) => [...list].sort((a, b) => a.id - b.id);
const sorted = (c: AnkiCollection) => ({ ...c, notetypes: byId(c.notetypes), decks: byId(c.decks) });

describe('readCollection', () => {
  it('reads schema 11: note types and decks from the JSON in col', async () => {
    expect(sorted(await readCollection(await buildCollection(COLLECTION, 11)))).toEqual(EXPECTED);
  });

  it('reads schema 18 (S34): note types, fields, templates and decks from their tables, as schema 11', async () => {
    expect(sorted(await readCollection(await buildCollection(COLLECTION, 18)))).toEqual(EXPECTED);
  });

  it("reads schema 18 tables declared COLLATE unicase, which sql.js alone can't", async () => {
    const bytes = await buildCollection(COLLECTION, 18);
    const db = await openDatabase(bytes);
    expect(() => db.exec('SELECT ntid, ord, name FROM fields')).toThrow(); // as Anki writes it
    db.close();
    expect((await readCollection(bytes)).notetypes).toHaveLength(2);
  });

  it('refuses bytes that are not a database', async () => {
    await expect(readCollection(strToU8('not sqlite at all, just text'))).rejects.toThrow(
      new ApkgError('The collection inside this package is not a database this app can read.'),
    );
  });

  it("refuses a collection whose notes are a view, or that holds a trigger or a generated column (the start council's reliability 4, security 3)", async () => {
    const strange = "The collection inside this package holds SQL Anki never writes (a view, a trigger or a generated column), so this app won't read it.";
    // A recursive view of 200,000 notes in a file of a few kilobytes.
    const view = await altered("DROP TABLE notes; CREATE VIEW notes AS WITH RECURSIVE n(id) AS (SELECT 1 UNION ALL SELECT id + 1 FROM n LIMIT 200000) SELECT id, 'g' || id AS guid, 1001 AS mid, 0 AS mod, 0 AS usn, '' AS tags, 'x' AS flds, 0 AS sfld, 0 AS csum, 0 AS flags, '' AS data FROM n");
    const trigger = await altered("CREATE TRIGGER t AFTER INSERT ON notes BEGIN SELECT 1; END");
    const generated = await altered("DROP TABLE notes; CREATE TABLE notes (id integer PRIMARY KEY, guid text, mid integer, mod integer, usn integer, tags text, n integer, flds text GENERATED ALWAYS AS (printf('%.*c', n, 'x')), sfld integer, csum integer, flags integer, data text)");
    for (const bytes of [view, trigger, generated]) await expect(readCollection(bytes)).rejects.toThrow(new ApkgError(strange));
  });

  it("goes by each statement, not the type sqlite_master claims, and checks again what SQLite loaded once unicase is dropped (an automated review of the re-plan)", async () => {
    const forge = "PRAGMA writable_schema = ON; UPDATE sqlite_master SET type = 'table' WHERE type = 'view'; PRAGMA writable_schema = OFF";
    const forgedView = await altered(`CREATE VIEW v AS SELECT 1; ${forge}`);
    const forgedNotes = await altered(`DROP TABLE notes; CREATE VIEW notes AS SELECT 1 AS id; ${forge}`);
    // SQLite may refuse such a schema itself, unreadable, or load the view: refused either way.
    for (const bytes of [forgedView, forgedNotes]) await expect(readCollection(bytes)).rejects.toThrow(/^The collection inside this package (holds SQL Anki never writes|is not a database this app can read)/);
    // notes' own statement declaring a field COLLATE unicase, which the rewrite changes: read as before.
    const db = await openDatabase(await buildCollection(COLLECTION, 18));
    db.run(
      "PRAGMA writable_schema = ON; UPDATE sqlite_master SET sql = replace(sql, 'flds text NOT NULL', 'flds text NOT NULL COLLATE unicase') WHERE name = 'notes'; PRAGMA writable_schema = OFF",
    );
    const bytes = db.export();
    db.close();
    expect((await readCollection(bytes)).notes.map((n) => n.fields)).toEqual(EXPECTED.notes.map((n) => n.fields));
  });

  it("refuses a schema 11 name that isn't text, which would pass the name cap as an array of one (the start council's security 8)", async () => {
    const models = JSON.stringify({ 1001: { id: 1001, name: ['x'.repeat(10_000)], type: 0, flds: [], tmpls: [] } });
    await expect(readCollection(await altered(`UPDATE col SET models = '${models}'`))).rejects.toThrow('The collection inside this package could not be read.');
  });

  it("counts the notes of each deck and note type for the reader's caps before it reads a note (the start council's reliability 5)", async () => {
    let shape: AnkiShape | undefined;
    const stop = new ApkgError('past a cap');
    const check = (seen: AnkiShape) => {
      shape = seen;
      throw stop;
    };
    await expect(readCollection(await buildCollection(COLLECTION, 18), { check })).rejects.toThrow(stop);
    expect(shape?.groups.sort((a, b) => a.notetypeId - b.notetypeId)).toEqual([
      { notetypeId: 1001, deckId: 2001, notes: 1 },
      { notetypeId: 1003, deckId: 1, notes: 1 },
    ]);
    await expect(readCollection(await buildCollection(COLLECTION, 11), { check: () => undefined, maxNotes: 1 })).rejects.toThrow(
      'This package holds 2 notes; Import reads 1 at most. In Anki, export fewer decks at a time, and import each.',
    );
  });
});
```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/convert/apkg-collection.test.ts`. Expected: FAIL, `Failed to resolve import "./apkg-collection" from "src/convert/apkg-collection.test.ts". Does the file exist?`

- [ ] **Step 3: Write the code,** `src/convert/apkg-collection.ts`:

```ts
import type { Database, SqlValue } from 'sql.js';
import { ApkgError } from './apkg-package';
import { MAX_IMPORT_ROWS } from './limits';
import { protoString, protoUint, readProto } from './protobuf';
import { openDatabase } from './sqlite';

// The collection inside a package: Anki's SQLite database. Schema 11 (the older layout) keeps
// note types and decks as JSON in the `col` row; schema 18 (the newer layout) keeps them in tables
// whose configs are protobuf (proto/anki/notetypes.proto). Notes and cards are alike in both.
//
// The database is someone else's file, and its own SQL decides what a query reads: a view or a
// generated column can make a few kilobytes answer with millions of rows (the Phase 4 start
// council's reliability 4, security 3). So its tables are checked to be plain tables first; then its
// note types, decks and the notes per deck and note type are read, counted and capped, and only then
// the notes themselves (reliability 5).

export interface AnkiTemplate {
  name: string;
  qfmt: string; // the front template
  afmt: string; // the back template
}
export interface AnkiNotetype {
  id: number;
  name: string;
  cloze: boolean;
  sortField: number;
  fields: string[]; // in order
  templates: AnkiTemplate[]; // in order: a card's `ord` indexes this list
  css: string;
}
export interface AnkiDeck {
  id: number;
  name: string; // levels joined by '::'
}
export interface AnkiNote {
  id: number;
  guid: string;
  notetypeId: number;
  deckId: number; // the deck of its card with the lowest ord: the home deck, for a card in a filtered deck
  tags: string[];
  fields: string[]; // HTML
}
export interface AnkiCollection {
  notetypes: AnkiNotetype[];
  decks: AnkiDeck[];
  notes: AnkiNote[]; // a note with no card is left out
}
/** What a collection holds, counted before its notes are read: the notes of each deck and note type. */
export interface AnkiShape {
  notetypes: AnkiNotetype[];
  decks: AnkiDeck[];
  groups: { deckId: number; notetypeId: number; notes: number }[];
}
export interface ReadOptions {
  /** Called with the shape before any note is read; a throw stops the read (a reader's caps). */
  check?: (shape: AnkiShape) => void;
  maxNotes?: number; // default MAX_IMPORT_ROWS: a package makes no more cards than a text file may
}

const UNREADABLE = 'The collection inside this package is not a database this app can read.';
const STRANGE = "The collection inside this package holds SQL Anki never writes (a view, a trigger or a generated column), so this app won't read it.";

export async function readCollection(bytes: Uint8Array, options: ReadOptions = {}): Promise<AnkiCollection> {
  let db: Database | undefined;
  try {
    db = await openDatabase(bytes);
    checkShape(db); // before the schema is changed below, so nothing but tables and indexes is rewritten
    dropUnicase(db);
    const newer = checkShape(db); // and again, on what SQLite then loaded
    const notes = Number(rows(db, 'SELECT count(*) FROM notes')[0]?.[0]);
    const most = options.maxNotes ?? MAX_IMPORT_ROWS;
    if (notes > most) {
      throw new ApkgError(`This package holds ${notes.toLocaleString('en')} notes; Import reads ${most.toLocaleString('en')} at most. In Anki, export fewer decks at a time, and import each.`);
    }
    const { notetypes, decks } = newer ? readTables(db) : readJson(db);
    options.check?.({ notetypes, decks, groups: countGroups(db) });
    return { notetypes, decks, notes: readNotes(db) };
  } catch (error) {
    if (error instanceof ApkgError) throw error;
    throw new ApkgError(db === undefined ? UNREADABLE : 'The collection inside this package could not be read.');
  } finally {
    db?.close();
  }
}

// The database holds tables and indexes only, as Anki writes it, and every table this reader queries
// is a plain table with no generated column. SQLite loads each sqlite_master row by its statement,
// whatever its `type` says, so each statement must be the kind its row claims and create the name
// it claims, and the tables are then checked as SQLite loaded them (PRAGMA table_list; an automated
// review of the re-plan). True for schema 18, whose note types live in tables.
function checkShape(db: Database): boolean {
  let master: SqlValue[][];
  let loaded: SqlValue[][];
  try {
    master = rows(db, 'SELECT type, name, sql FROM sqlite_master');
    loaded = rows(db, 'PRAGMA table_list').filter(([schema]) => schema === 'main');
  } catch {
    throw new ApkgError(UNREADABLE);
  }
  for (const [type, name, sql] of master) {
    if (sql === null) continue; // an index SQLite made for a constraint has no statement
    const made = /^CREATE\s+(TABLE|UNIQUE\s+INDEX|INDEX)\s+"?([^\s"(]+)/i.exec(text(sql));
    if (made === null || (made[1]?.toUpperCase() === 'TABLE') !== (type === 'table') || made[2] !== name) throw new ApkgError(STRANGE);
  }
  if (loaded.some(([, , type]) => type !== 'table')) throw new ApkgError(STRANGE);
  const newer = loaded.some(([, name]) => name === 'notetypes');
  for (const table of newer ? ['col', 'notes', 'cards', 'notetypes', 'fields', 'templates', 'decks'] : ['col', 'notes', 'cards']) {
    if (!loaded.some(([, name]) => name === table)) throw new ApkgError(UNREADABLE);
    // table_xinfo's `hidden` is 2 or 3 for a generated column.
    if (rows(db, `PRAGMA table_xinfo(${table})`).some((column) => Number(column[6]) >= 2)) throw new ApkgError(STRANGE);
  }
  return newer;
}

// Anki declares its name columns COLLATE unicase, a collation only Anki registers. Without it
// SQLite won't read those tables ("no query solution", "no such collation sequence"), and sql.js
// can't register one. This code only reads, so it drops the collation from its own in-memory copy's
// schema, which RESET reloads: no export and reopen, so no more copies (reliability 9).
function dropUnicase(db: Database): void {
  if (rows(db, "SELECT name FROM sqlite_master WHERE sql LIKE '%COLLATE unicase%'").length === 0) return;
  db.run('PRAGMA writable_schema = ON');
  db.run("UPDATE sqlite_master SET sql = replace(sql, 'COLLATE unicase', '') WHERE sql LIKE '%COLLATE unicase%'");
  db.run('PRAGMA writable_schema = RESET');
}

function rows(db: Database, sql: string): SqlValue[][] {
  return db.exec(sql)[0]?.values ?? [];
}

const text = (value: SqlValue | undefined): string => (value === null || value === undefined ? '' : String(value));
// A blob, the one SqlValue that is an object.
const blob = (value: SqlValue | undefined): Uint8Array =>
  typeof value === 'object' && value !== null ? value : new Uint8Array(0);

// Schema 11's JSON, checked as it is read: a name, a field or a template that isn't text is a
// damaged collection (security 8: an array of 10,000 characters passed the name cap as one).
function string(value: unknown): string {
  if (typeof value !== 'string') throw new Error('not text');
  return value;
}
function list(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) throw new Error('not a list');
  return value.map((item: unknown) => (typeof item === 'object' && item !== null ? (item as Record<string, unknown>) : {}));
}
const byOrd = (a: Record<string, unknown>, b: Record<string, unknown>) => Number(a.ord) - Number(b.ord);

function readJson(db: Database): Pick<AnkiCollection, 'notetypes' | 'decks'> {
  const [row] = rows(db, 'SELECT models, decks FROM col');
  const models = Object.values(JSON.parse(text(row?.[0])) as Record<string, Record<string, unknown>>);
  const decks = Object.values(JSON.parse(text(row?.[1])) as Record<string, Record<string, unknown>>);
  return {
    notetypes: models.map((m) => ({
      id: Number(m.id),
      name: string(m.name),
      cloze: m.type === 1,
      sortField: Number(m.sortf ?? 0),
      fields: list(m.flds).sort(byOrd).map((f) => string(f.name)),
      templates: list(m.tmpls)
        .sort(byOrd)
        .map((t) => ({ name: string(t.name), qfmt: string(t.qfmt), afmt: typeof t.afmt === 'string' ? t.afmt : '' })),
      css: typeof m.css === 'string' ? m.css : '',
    })),
    decks: decks.map((d) => ({ id: Number(d.id), name: string(d.name) })),
  };
}

function readTables(db: Database): Pick<AnkiCollection, 'notetypes' | 'decks'> {
  const fields = new Map<number, string[]>();
  for (const [ntid, , name] of rows(db, 'SELECT ntid, ord, name FROM fields ORDER BY ntid, ord')) {
    const list = fields.get(Number(ntid)) ?? [];
    list.push(text(name));
    fields.set(Number(ntid), list);
  }
  const templates = new Map<number, AnkiTemplate[]>();
  for (const [ntid, , name, config] of rows(db, 'SELECT ntid, ord, name, config FROM templates ORDER BY ntid, ord')) {
    const c = readProto(blob(config), { fields: 8 }, [1, 2]); // Notetype.Template.Config: q_format = 1, a_format = 2; nothing else built
    const list = templates.get(Number(ntid)) ?? [];
    list.push({ name: text(name), qfmt: protoString(c, 1), afmt: protoString(c, 2) });
    templates.set(Number(ntid), list);
  }
  return {
    notetypes: rows(db, 'SELECT id, name, config FROM notetypes').map(([id, name, config]) => {
      const c = readProto(blob(config), { fields: 8 }, [1, 2, 3]); // Notetype.Config: kind = 1 (1 is cloze), sort_field_idx = 2, css = 3
      return {
        id: Number(id),
        name: text(name),
        cloze: protoUint(c, 1) === 1,
        sortField: protoUint(c, 2),
        fields: fields.get(Number(id)) ?? [],
        templates: templates.get(Number(id)) ?? [],
        css: protoString(c, 3),
      };
    }),
    // Schema 18 separates deck levels with \x1f where Anki shows '::'.
    decks: rows(db, 'SELECT id, name FROM decks').map(([id, name]) => ({
      id: Number(id),
      name: text(name).split('\u001f').join('::'),
    })),
  };
}

// Each note's deck: its card with the lowest ord's (SQLite gives a bare column from the row min()
// picks), the home deck for a card in a filtered deck. A note with no card has none, and is left out.
const DECKS = 'SELECT nid, CASE WHEN odid != 0 THEN odid ELSE did END AS did, min(ord) FROM cards GROUP BY nid';

function countGroups(db: Database): AnkiShape['groups'] {
  const sql = `SELECT n.mid, d.did, count(*) FROM notes n JOIN (${DECKS}) d ON d.nid = n.id GROUP BY n.mid, d.did`;
  return rows(db, sql).map(([mid, did, notes]) => ({ notetypeId: Number(mid), deckId: Number(did), notes: Number(notes) }));
}

function readNotes(db: Database): AnkiNote[] {
  const sql = `SELECT n.id, n.guid, n.mid, d.did, n.tags, n.flds FROM notes n JOIN (${DECKS}) d ON d.nid = n.id ORDER BY n.id`;
  return rows(db, sql).map(([id, guid, mid, did, tags, flds]) => ({
    id: Number(id),
    guid: text(guid),
    notetypeId: Number(mid),
    deckId: Number(did),
    tags: text(tags).split(/\s+/).filter((tag) => tag !== ''),
    fields: text(flds).split('\u001f'),
  }));
}
```

- [ ] **Step 4: Run the checks; they pass.** `make test ARGS=src/convert/apkg-collection.test.ts` (8 passed), then `make check`.

- [ ] **Step 5: Commit** `feat(convert): 🤖 read Anki's collection at schema 11 and schema 18`, its body naming the shape check (before and after the rewrite, as SQLite loaded it), `RESET`, the note cap and the counts handed to the caller, and Step 2's line.

- [ ] **Step 6: Review, look forward, close (Tier 2).** The review is given this task, S33, S34, S71, the spec and the start council's D6, D7, D9 and its security 8 and reliability 12; it runs Phase 3's hostile-input checklist over the reader (what a database within 128 MB can make a query cost; the counts before the notes; two parsers agreeing: `sqlite_master`'s claimed `type` against `PRAGMA table_list`). **Forward:** Task 5 consumes `readCollection` with its `check`, and the `Anki*` types; Task 6 consumes `SCHEMA_11`; Task 5 appends to the builder. **Docs:** none (an internal module). **Close:** **Now** `Task 4: Convert Anki fields and card types, open.`

***

### Task 4: Convert Anki fields and card types

**Tier:** 1 (it changes how Anki's HTML is read and written, in `html.ts` and the fields; Phase 3's retro, R15; Q&A R1) · **Scenarios:** S33, S36, S37

The start council found the listing's three field regexes unsafe in JavaScript: `MEDIA_TAG`, Anki's Rust pattern copied, backtracks exponentially (`<img` and 20 copies of `"a"` took over a second, a 125-character field hours), and `stripHtml` and `SOUND_TAG` rescan to the field's end from every opener with no closer (a 200 KB field of `<` took 80 s) (D3; reliability 1 and 2, security 4). Each becomes one pass that counts its steps; `[sound:]` reuses Task 0a's `replaceSpans`. A card type's `{{tts …}}` filter, read as a plain prompt before, now names its side and language, so Task 5 can set the deck's `tts` and say so (goal fit 5).

**The ruling: how a value holds Anki's sub- and superscripts** (the Phase 4 Q&A page's next R, decided without Dan; the Phase 3 end council's reliability 5, which left it to this task, and the start council's goal fit 7, which asked it to weigh maths). Markdown has none, and Phase 3's `htmlToMarkdown` keeps only their text (`H<sub>2</sub>SO<sub>4</sub>` → `H2SO4`, `10<sup>-x</sup>` → `10-x`, which reads as something else), with a warning naming the fields (wave 4b). Chemistry and data science are two of Dan's three subjects, and Anki's editor has buttons for both. Three ways were weighed:
- **Unicode's forms, else maths** (taken, and listed below): a sub- or superscript whose every character has a form in Unicode's Superscripts and Subscripts block (digits, `+`, `-`, `=`, parentheses; `i` and `n` above, `a e o x h k l m n p s t` below) is written in it: `H₂SO₄`, `10⁻³`, `Fe³⁺`, `x²`, `vₘₐₓ`. Any other whose text is letters, digits and `+ - = ( ) . ,`, with no digit right after it, is written as the deck format's own maths: `x$^{y}$`, `C$_{A}$`, `e$^{-kt}$`, which KaTeX draws and `markdownToHtml` already sends to Anki as `\(…\)`. Any other keeps its text (`x<sup>n + 1</sup>` → `xn + 1`), and the reader's warning names only those fields. Values stay plain text, so nothing about raw HTML changes. If wrong, a learner sees `H₂O` where Anki showed a smaller `2` set lower, the same in meaning; maths draws its letters in italics, as a formula's are; a deck file holds characters a keyboard doesn't type.
- **Unicode's forms alone:** `x<sup>y</sup>` → `xy`, `x<sup>T</sup>` → `xT`: a formula that means something else. Not taken.
- **`<sub>` and `<sup>` kept as HTML in the value:** the app's renderer already allows and cleans them, but a value would then hold HTML (*No raw deck HTML*, and Review Focus 4's test that an imported value holds none), and `markdownToHtml` would have to pass those two tags to Anki, past the escaping council S15 asked for. Not taken: it reaches the D3 rule, which is Dan's.

**Files:**
- Create: `src/convert/apkg-fields.ts`
- Modify: `src/convert/html.ts` (the ruling: a turndown rule, `lostScripts`, `lostScriptsNote`; `replaceSpans` exported), `src/convert/anki-text.ts` (its warning through them), `docs/deck-format.md` (*Anki plain text*)
- Test: `src/convert/apkg-fields.test.ts`, `src/convert/html.test.ts`, `src/convert/anki-text.test.ts`

**Interfaces:**
- Consumes: Phase 1's `Direction`, `clip`, `count` and `classifyValue(value: string): ValueKind` (the `src/format` barrel; `classifyValue` imports nothing from the DOM), `renderMarkdown(md: string, deckUrl: string, holdMedia?): string` (`src/render/markdown.ts`, in the test only); Phase 3's `src/convert/html.ts`: `htmlToMarkdown(html: string): string` (turndown with its `listItem` and `bareLink` rules; a `<br>` a line break, a backslash kept only where it changes what shows), `markdownToHtml(md: string): string` (marked; `$…$` → `\(…\)`; `[sound:x]` passed through; raw HTML escaped; a link or image target only if `exportTarget` takes it, ruling R8), `decodeEntities(text: string): string`, `escapeHtml(text: string): string`, `LANGUAGE_TAG`, `ttsToAnki(text: string, lang: string): string | null` (null for a `lang` `LANGUAGE_TAG` refuses) and `ttsFromAnki(field: string): { text: string; lang: string } | null` (council Y11, G14: one tts tag writer and reader for Anki text and `.apkg`); Task 0a's `replaceSpans` and `spanWork`; Phase 3's `src/convert/anki-text.ts`, whose `readAnkiText` warns, for an HTML file, through `SCRIPT = /<su[bp][\s>]/i` and its own sentence ("… held subscripts or superscripts, kept as plain text: H<sub>2</sub>O reads as H2O."), tested in `anki-text.test.ts`'s "names the fields whose subscripts or superscripts read as plain text".
- Produces, in `src/convert/apkg-fields.ts`: `fieldWork` (tests only), `stripHtml(html: string): string`, `rewriteMedia(html: string, rename: (name: string) => string | undefined): string`, `interface FieldValue { value: string; ttsLang: string | null; media: string[]; missing: string[] }`, `fieldToValue(html: string, mediaPaths: ReadonlyMap<string, string>): FieldValue`, `interface FieldContext { tts: string | undefined; mediaNames: ReadonlyMap<string, string> }`, `hanziGrid(text: string): string`, `valueToField(value: string, ctx: FieldContext): string`, `interface CardType { direction: Direction; speech: { side: string; lang: string } | null }`, `templateSides(qfmt: string, afmt: string, fields: readonly string[]): CardType | null`; in `src/convert/html.ts`: `lostScripts(html: string): boolean`, `lostScriptsNote(fields: readonly string[], lost: readonly number[]): Issue | null` (Task 5's reader uses both), and `replaceSpans` exported.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Write the failing test,** `src/convert/apkg-fields.test.ts` (Review Focus 4 is its two "hostile HTML" cases and "hostile fields, read once", which counts each scan's steps):

```ts
import { describe, expect, it } from 'vitest';
import { renderMarkdown } from '../render/markdown';
import { fieldToValue, fieldWork, rewriteMedia, stripHtml, templateSides, valueToField } from './apkg-fields';
import { spanWork } from './html';

const PATHS = new Map([
  ['pic one.png', 'media/pic_one.png'],
  ['ni hao.mp3', 'media/ni_hao.mp3'],
  ['a&b.png', 'media/a_b.png'],
]);
const NAMES = new Map([
  ['media/pic.png', 'pic.png'],
  ['media/xie.mp3', 'xie.mp3'],
  ['media/你好.png', '你好.png'],
]);
const ctx = (tts?: string) => ({ tts, mediaNames: NAMES });

describe('fieldToValue', () => {
  it('turns HTML into Markdown', () => {
    expect(fieldToValue('<b>thank</b> you', PATHS).value).toBe('**thank** you');
  });

  it('points images and sounds at the media folder, by their decoded Anki names', () => {
    const r = fieldToValue('hello <img src="pic one.png"> [sound:ni hao.mp3] <img src="a&amp;b.png">', PATHS);
    expect(r.value).toBe('hello ![](media/pic_one.png) [sound:media/ni_hao.mp3] ![](media/a_b.png)');
    expect(r.media).toEqual(['pic one.png', 'a&b.png', 'ni hao.mp3']);
    expect(r.missing).toEqual([]);
  });

  it("rewrites only the src, in single-quoted and unquoted forms too", () => {
    expect(rewriteMedia(`<img alt="pic one.png" src='pic one.png'>`, (n) => PATHS.get(n))).toBe(
      `<img alt="pic one.png" src='media/pic_one.png'>`,
    );
    expect(rewriteMedia('<img src=a&amp;b.png>', (n) => PATHS.get(n))).toBe('<img src=media/a_b.png>');
  });

  it('reports a file the package lacks and leaves full addresses alone', () => {
    const r = fieldToValue('<img src="gone.png"><img src="https://example.org/x.png">', PATHS);
    expect(r.missing).toEqual(['gone.png']);
    expect(r.value).toBe('![](gone.png)![](https://example.org/x.png)');
  });

  it("reads Anki's tts tag as a tts: value and its language", () => {
    expect(fieldToValue('[anki:tts lang=zh_CN]你好[/anki:tts]', PATHS)).toEqual({
      value: 'tts:你好',
      ttsLang: 'zh-CN',
      media: [],
      missing: [],
    });
  });

  it('keeps smiles: values exactly, brackets and all', () => {
    expect(fieldToValue('smiles:CC(=O)O.OCC&gt;&gt;CC(=O)OCC.O', PATHS).value).toBe('smiles:CC(=O)O.OCC>>CC(=O)OCC.O');
    expect(fieldToValue('smiles:[NH4+].[Cl-]', PATHS).value).toBe('smiles:[NH4+].[Cl-]');
  });

  it('keeps cloze markup as text (S36) and turns \\(…\\) into $…$', () => {
    expect(fieldToValue('{{c1::Paris}} is the capital of {{c2::France}}', PATHS).value).toBe(
      '{{c1::Paris}} is the capital of {{c2::France}}',
    );
    expect(fieldToValue('\\(x^2\\) at x = 3', PATHS).value).toBe('$x^2$ at x = 3');
  });

  it("writes sub- and superscripts in Unicode's forms where it has them (this task's ruling)", () => {
    expect(fieldToValue('H<sub>2</sub>SO<sub>4</sub>, 10<sup>-3</sup> M', PATHS).value).toBe('H₂SO₄, 10⁻³ M');
  });

  it('hostile HTML: the value holds no HTML and renders clean', () => {
    const r = fieldToValue(
      '<img src="pic one.png" onerror="alert(1)"><script>alert(2)</script><a href="javascript:alert(3)">x</a>',
      PATHS,
    );
    expect(r.value).not.toMatch(/<[a-z]/i);
    expect(renderMarkdown(r.value, 'https://example.org/deck.txt')).not.toMatch(/javascript:|onerror|<script/i);
  });
});

describe('valueToField', () => {
  it("speaks tts: values with Anki's tts tag in the deck's language, or keeps the text without one", () => {
    expect(valueToField('tts:你好', ctx('zh-CN'))).toBe('[anki:tts lang=zh_CN]你好[/anki:tts]');
    expect(valueToField('tts:你好', ctx())).toBe('tts:你好');
  });

  it('escapes smiles: values', () => {
    expect(valueToField('smiles:CC(=O)O.OCC>>CC(=O)OCC.O', ctx())).toBe('smiles:CC(=O)O.OCC&gt;&gt;CC(=O)OCC.O');
  });

  it('draws 1 to 6 Hanzi on the grid the note type CSS styles', () => {
    expect(valueToField('你好', ctx())).toBe(
      '<span class="hanzi-grid"><span class="hanzi-cell">你</span><span class="hanzi-cell">好</span></span>',
    );
  });

  it('renders Markdown, naming media by their Anki names', () => {
    expect(valueToField('a ![wave](media/pic.png)', ctx())).toContain('src="pic.png"');
    expect(valueToField('[sound:media/xie.mp3]', ctx())).toBe('[sound:xie.mp3]');
    expect(valueToField('see ![](media/你好.png)', ctx())).toContain('src="你好.png"');
    expect(valueToField('$x^2$', ctx())).toContain('\\(x^2\\)');
  });

  it('hostile HTML: raw HTML in a value reaches Anki escaped', () => {
    const html = valueToField('<script>alert(1)</script><img src=x onerror=alert(2)>', ctx());
    expect(html).not.toMatch(/<script|<img/i);
    expect(html).toContain('&lt;script&gt;');
  });

  it('round-trips through fieldToValue for each kind of value', () => {
    const paths = new Map([['pic.png', 'media/pic.png'], ['xie.mp3', 'media/xie.mp3']]);
    for (const value of ['tts:你好', 'smiles:CC(=O)O', '你好', '[sound:media/xie.mp3]', '![](media/pic.png)', 'plain words', 'H₂SO₄', 'x$^{y}$']) {
      expect(fieldToValue(valueToField(value, ctx('zh-CN')), paths).value).toBe(value);
    }
  });
});

// Each field of someone else's deck goes through these, so each reads a field once: Anki's own regexes,
// copied, took over a second on `<img` and 20 copies of `"a"`, and minutes on a long run of `<` (the
// Phase 4 start council's reliability 1 and 2, security 4).
describe('hostile fields, read once', () => {
  const stepsOf = (run: () => void): number => {
    fieldWork.steps = 0;
    spanWork.scanned = 0;
    run();
    return fieldWork.steps + spanWork.scanned;
  };

  it.each([
    ['<img and 20,000 quoted words with no src', `<img ${'"a" '.repeat(20_000)}`],
    ['40,000 of <', '<'.repeat(40_000)],
    ['10,000 of <script', '<script'.repeat(10_000)],
    ['10,000 of <!--', '<!--'.repeat(10_000)],
    ['20,000 of [sound:', '[sound:'.repeat(20_000)],
  ])('%s', (_, html) => {
    expect(stepsOf(() => rewriteMedia(html, () => 'x'))).toBeLessThanOrEqual(2 * html.length);
    expect(stepsOf(() => stripHtml(html))).toBeLessThanOrEqual(html.length);
    expect(stepsOf(() => fieldToValue(html, PATHS))).toBeLessThanOrEqual(8 * html.length);
  });

  it("still strips and rewrites as Anki's regexes do", () => {
    expect(stripHtml('a<!-- c -->b<style>x{}</STYLE>c<script>alert(1)</script>d<b>e</b><!-- open')).toBe('abcde<!-- open'); // an opener with no closer stays text
    expect(stripHtml('1 < 2 and 3')).toBe('1 < 2 and 3');
    expect(rewriteMedia('<IMG alt=x SRC="a&amp;b.png"><video data=pic one.png>', (n) => PATHS.get(n))).toBe('<IMG alt=x SRC="media/a_b.png"><video data=pic one.png>');
  });
});

describe('templateSides', () => {
  const basic = ['Front', 'Back'];
  const sides = (qfmt: string, afmt: string, fields: string[]) => templateSides(qfmt, afmt, fields)?.direction ?? null;
  it('reads a card type as a direction: the front field is the prompt', () => {
    expect(sides('{{Front}}', '{{FrontSide}}\n\n<hr id=answer>\n\n{{Back}}', basic)).toEqual({ prompt: 'Front', reveal: ['Back'] });
    expect(sides('{{Back}}', '{{FrontSide}}<hr id=answer>{{Front}}', basic)).toEqual({ prompt: 'Back', reveal: ['Front'] });
  });

  it('reads cloze, type-in, tts and optional-reverse templates', () => {
    expect(sides('{{cloze:Text}}', '{{cloze:Text}}<br>\n{{Back Extra}}', ['Text', 'Back Extra'])).toEqual({ prompt: 'Text', reveal: ['Back Extra'] });
    expect(sides('{{Front}}\n\n{{type:Back}}', '{{Front}}<hr id=answer>{{type:Back}}', basic)).toEqual({ prompt: 'Front', reveal: ['Back'] });
    expect(sides('{{#Add Reverse}}{{Back}}{{/Add Reverse}}', '{{FrontSide}}{{Front}}', ['Front', 'Back', 'Add Reverse'])).toEqual({ prompt: 'Back', reveal: ['Front'] });
  });

  it('reveals every other field when the back names none, and finds no direction in a front with no field', () => {
    expect(sides('{{Front}}', '{{FrontSide}}', ['Front', 'Back', 'Extra'])).toEqual({ prompt: 'Front', reveal: ['Back', 'Extra'] });
    expect(templateSides('<b>{{Deck}}</b>', '{{Back}}', basic)).toBeNull();
  });

  it("names the side a tts filter on the front speaks in Anki, and its language (the start council's goal fit 5)", () => {
    expect(templateSides('{{tts zh_CN:Hanzi}}', '{{FrontSide}}{{English}}', ['Hanzi', 'English'])).toEqual({
      direction: { prompt: 'Hanzi', reveal: ['English'] },
      speech: { side: 'Hanzi', lang: 'zh-CN' },
    });
    expect(templateSides('{{Hanzi}}', '{{English}}', ['Hanzi', 'English'])?.speech).toBeNull();
  });
});
```

The ruling's tests. In `src/convert/html.test.ts`, the import from `./html` becomes

```ts
import { exportTarget, htmlToMarkdown, lostScripts, lostScriptsNote, markdownToHtml, spanWork, ttsFromAnki, ttsToAnki, unescapeWork } from './html';
```

and at its end, after Task 0a's `describe`:

```ts
describe("sub- and superscripts (the Phase 3 end council's reliability 5; Phase 4's Task 4 ruling)", () => {
  it("writes them in Unicode's forms when every character has one", () => {
    expect(htmlToMarkdown('H<sub>2</sub>SO<sub>4</sub>')).toBe('H₂SO₄');
    expect(htmlToMarkdown('10<sup>-3</sup> M, x<sup>2</sup> + y<sup>2</sup>, Fe<sup>3+</sup>, v<sub>max</sub>, e<sup>i</sup>')).toBe('10⁻³ M, x² + y², Fe³⁺, vₘₐₓ, eⁱ');
    expect(htmlToMarkdown('a<SUB class="x"><b>2</b></SUB>')).toBe('a₂');
  });

  it('writes one with a character Unicode has no form for as maths, when its text is letters, digits and + - = ( ) . ,', () => {
    expect(htmlToMarkdown('x<sup>y</sup>, C<sub>A</sub> and e<sup>-kt</sup>')).toBe('x$^{y}$, C$_{A}$ and e$^{-kt}$');
    expect(lostScripts('x<sup>y</sup>, C<sub>A</sub> and e<sup>-kt</sup>')).toBe(false);
  });

  it('keeps only the text of one neither holds, and lostScripts says so', () => {
    expect(htmlToMarkdown('x<sup>n + 1</sup>')).toBe('xn + 1');
    expect(lostScripts('x<sup>n + 1</sup>')).toBe(true);
    // A digit right after it would stop the closing $ ending the maths.
    expect(htmlToMarkdown('x<sup>y</sup>2')).toBe('xy2');
    expect(lostScripts('x<sup>y</sup>2')).toBe(true);
    expect(lostScripts('H<sub>2</sub>O and x<SUP class="a">2</SUP>')).toBe(false);
    expect(lostScripts('no scripts at all')).toBe(false);
    // Markup inside one, or one never closed, is counted as lost: the warning may say more than was lost, never less.
    expect(lostScripts('a<sub><b>2</b></sub>')).toBe(true);
    expect(lostScripts('a<sub>2')).toBe(true);
  });

  it('names the fields that lost one, counting the values', () => {
    expect(lostScriptsNote(['Formula', 'Notes'], [0, 0])).toBeNull();
    expect(lostScriptsNote(['Formula', 'Name', 'Notes'], [2, 0, 1])).toEqual({
      line: 0,
      message: '3 values in Formula and Notes held subscripts or superscripts that neither Unicode nor maths holds here, kept as plain text: x<sup>n + 1</sup> reads as xn + 1.',
    });
  });
});
```

In `src/convert/anki-text.test.ts`, the test "names the fields whose subscripts or superscripts read as plain text (the end council, reliability 5)" becomes, through its `toContainEqual` (its last two lines, on a file that isn't HTML, stay):

```ts
  it("reads subscripts and superscripts in Unicode's forms or as maths, and names the fields where neither holds one (the end council, reliability 5; Phase 4's Task 4 ruling)", () => {
    const file = (html: boolean) =>
      ['#separator:tab', `#html:${html}`, '#columns:Formula\tName\tNotes', 'H<sub>2</sub>SO<sub>4</sub>\tsulfuric acid\tstrong', 'Fe<sup>3+</sup>\tiron(III)\tx<SUP class="a">2</SUP>', 'NaCl\tsalt\tx<sup>n + 1</sup>', ''].join('\n');
    const read = readAnkiText(file(true), 'acids.txt');
    expect(read.ok && read.decks[0]?.deck.cards.map((c) => [c.values.Formula, c.values.Notes])).toEqual([
      ['H₂SO₄', 'strong'],
      ['Fe³⁺', 'x²'],
      ['NaCl', 'xn + 1'],
    ]);
    expect(read.ok && read.decks[0]?.warnings).toContainEqual({
      line: 0,
      message: '1 value in Notes held subscripts or superscripts that neither Unicode nor maths holds here, kept as plain text: x<sup>n + 1</sup> reads as xn + 1.',
    });
```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/convert/apkg-fields.test.ts`. Expected: FAIL, `Failed to resolve import "./apkg-fields" from "src/convert/apkg-fields.test.ts". Does the file exist?` Then `make test ARGS="src/convert/html.test.ts src/convert/anki-text.test.ts"`. Expected: the four new `html.test.ts` cases FAIL, the first with `expected 'H2SO4' to be 'H₂SO₄'`, the maths case with `expected 'xy, CA and e-kt' to be 'x$^{y}$, C$_{A}$ and e$^{-kt}$'`, and the two on `lostScripts` and `lostScriptsNote`, which aren't there yet, with `TypeError: lostScripts is not a function` and `TypeError: lostScriptsNote is not a function`; the Anki-text case FAILs on the values, `expected [ [ 'H2SO4', 'strong' ], …(2) ] to deeply equal [ [ 'H₂SO₄', 'strong' ], …(2) ]`.

- [ ] **Step 3: Write the code,** `src/convert/apkg-fields.ts`:

```ts
import { classifyValue, type Direction } from '../format';
import { decodeEntities, escapeHtml, htmlToMarkdown, LANGUAGE_TAG, markdownToHtml, replaceSpans, ttsFromAnki, ttsToAnki } from './html';

// Between Anki's fields (HTML) and this app's side values (Markdown plus tts:, [sound:], smiles:
// and Hanzi), and between Anki's card templates and directions. Media references are rewritten
// on the way: Anki names flat files ("pic.png"); a deck names them relative to its file
// ("media/pic.png").

/** For tests: the steps stripHtml's and rewriteMedia's scans take, each past at least one character (work, never time). */
export const fieldWork = { steps: 0 };

// Anki's strip_html (rslib/src/text.rs): comments, style and script blocks, then every tag. Anki's
// one regex rescans to the field's end from every opener with no closer, in time quadratic in the
// field's length (the Phase 4 start council's reliability 2, security 4); this finds each closer once,
// and a closer found missing is never looked for again, since none follows any later opener either.
export function stripHtml(html: string): string {
  const missing = new Set<string>();
  const after = (closer: string, from: number, caseless: boolean): number => {
    if (missing.has(closer)) return -1;
    let at: number;
    if (caseless) {
      const find = new RegExp(closer, 'gi'); // a literal closer, any case, searched from `from`
      find.lastIndex = from;
      at = find.exec(html)?.index ?? -1;
    } else at = html.indexOf(closer, from);
    if (at < 0) missing.add(closer);
    return at < 0 ? -1 : at + closer.length;
  };
  let out = '';
  let from = 0;
  for (let open = html.indexOf('<'); open >= 0; open = html.indexOf('<', from)) {
    fieldWork.steps += 1;
    const head = html.slice(open, open + 7).toLowerCase();
    const block = head.startsWith('<!--')
      ? after('-->', open + 4, false)
      : head.startsWith('<style')
        ? after('</style>', open, true)
        : head === '<script'
          ? after('</script>', open, true)
          : -1;
    const end = block >= 0 ? block : after('>', open + 1, false);
    if (end < 0) break; // no ">" after this "<": the rest is text
    out += html.slice(from, open);
    from = end;
  }
  return out + html.slice(from);
}

// Anki's HTML_MEDIA_TAGS (rslib/src/text.rs) as one pass over the field: each img, audio, video,
// object or source tag is read to its end, attribute by attribute, quoted values and all, and its src
// or data value goes through `swap`. Anki's regex, copied, backtracks exponentially in JavaScript:
// `<img` and 20 copies of `"a"` took over a second (the Phase 4 start council's reliability 1).
function rewriteMediaTags(html: string, swap: (raw: string) => string): string {
  let out = '';
  let from = 0;
  let at: number;
  for (let open = html.indexOf('<'); open >= 0; open = html.indexOf('<', at)) {
    fieldWork.steps += 1;
    at = open + 1;
    const tag = /^<(img|audio|video|object|source)(?=[\s/>]|$)/i.exec(html.slice(open, open + 8));
    if (tag === null) continue;
    at = open + (tag[0]?.length ?? 1);
    while (at < html.length && html[at] !== '>') {
      fieldWork.steps += 1;
      if (/[\s/]/.test(html[at] ?? '')) {
        at += 1;
        continue;
      }
      const nameStart = at;
      while (at < html.length && !/[\s=>/]/.test(html[at] ?? '')) at += 1;
      const name = html.slice(nameStart, at).toLowerCase();
      let next = at;
      while (/\s/.test(html[next] ?? '')) next += 1;
      if (html[next] !== '=') continue; // an attribute with no value
      next += 1;
      while (/\s/.test(html[next] ?? '')) next += 1;
      const quote = html[next] === '"' || html[next] === "'" ? html[next] : '';
      const valueStart = quote === '' ? next : next + 1;
      let valueEnd = quote === '' ? valueStart : html.indexOf(quote, valueStart);
      if (valueEnd < 0) return out + html.slice(from); // a quote never closed: the tag never ends
      if (quote === '') while (valueEnd < html.length && !/[\s>]/.test(html[valueEnd] ?? '')) valueEnd += 1;
      if ((name === 'src' || name === 'data') && valueEnd > valueStart) {
        out += html.slice(from, valueStart) + swap(html.slice(valueStart, valueEnd));
        from = valueEnd;
      }
      at = valueEnd + (quote === '' ? 0 : 1);
    }
  }
  return out + html.slice(from);
}

// Calls `rename` with each media reference's decoded name; a string it returns replaces the name.
export function rewriteMedia(html: string, rename: (name: string) => string | undefined): string {
  const swap = (raw: string): string => {
    const next = rename(decodeEntities(raw));
    return next === undefined ? raw : escapeHtml(next);
  };
  // Anki's AV_TAGS: [sound:name], a name of at least one character, found as Task 0a's scan finds them.
  return replaceSpans(rewriteMediaTags(html, swap), '[sound:', ']', 1, (name, whole) => {
    const next = rename(decodeEntities(name));
    return next === undefined ? whole : `[sound:${next}]`;
  });
}

const SCHEME = /^[a-z][a-z0-9+.-]*:|^\/\//i; // a full address, not a file in the package

export interface FieldValue {
  value: string;
  ttsLang: string | null; // from [anki:tts lang=zh_CN], as a BCP 47 tag: "zh-CN"
  media: string[]; // Anki file names the value now names by their media/ path
  missing: string[]; // Anki file names the field names that the package doesn't hold
}

// One Anki field to one side value. `mediaPaths` maps every Anki file name in the package to its
// path beside the deck file.
export function fieldToValue(html: string, mediaPaths: ReadonlyMap<string, string>): FieldValue {
  const trimmed = html.trim();
  const tts = ttsFromAnki(trimmed);
  if (tts) return { value: `tts:${tts.text}`, ttsLang: tts.lang === '' ? null : tts.lang, media: [], missing: [] };
  // smiles: and tts: values are kept as written, away from Markdown escaping.
  const plain = decodeEntities(stripHtml(trimmed)).trim();
  if (/^(smiles|tts):/.test(plain)) return { value: plain, ttsLang: null, media: [], missing: [] };
  const media: string[] = [];
  const missing: string[] = [];
  const rewritten = rewriteMedia(trimmed, (name) => {
    if (SCHEME.test(name)) return undefined;
    const path = mediaPaths.get(name);
    if (path === undefined) missing.push(name);
    else media.push(name);
    return path;
  });
  return { value: htmlToMarkdown(rewritten).trim(), ttsLang: null, media, missing };
}

export interface FieldContext {
  tts: string | undefined; // the deck's tts language
  mediaNames: ReadonlyMap<string, string>; // a URL as the deck writes it → its Anki file name
}

export function hanziGrid(text: string): string {
  const cells = [...text].map((c) => `<span class="hanzi-cell">${escapeHtml(c)}</span>`).join('');
  return `<span class="hanzi-grid">${cells}</span>`;
}

function decodeUri(url: string): string {
  try {
    return decodeURI(url);
  } catch {
    return url;
  }
}

// One side value to one Anki field.
export function valueToField(value: string, ctx: FieldContext): string {
  const trimmed = value.trim();
  switch (classifyValue(trimmed)) {
    case 'tts':
      // ttsToAnki gives null for a language that isn't a BCP 47 tag: the value goes as text (Phase 3's security F1).
      return (ctx.tts ? ttsToAnki(trimmed.slice('tts:'.length), ctx.tts) : null) ?? escapeHtml(trimmed);
    case 'smiles':
      return escapeHtml(trimmed); // Anki can't draw SMILES; the text survives a round trip
    case 'hanzi':
      return hanziGrid(trimmed);
    default:
      return rewriteMedia(markdownToHtml(value), (url) => ctx.mediaNames.get(url) ?? ctx.mediaNames.get(decodeUri(url)));
  }
}

// Template references: {{Field}}, {{filter:Field}}, {{tts zh_CN:Field}}; not sections ({{#Field}},
// {{^Field}}, {{/Field}}) or comments ({{!…}}), and not special fields (FrontSide, Tags, …),
// which aren't in `fields`. A tts filter's language comes with its field, as a BCP 47 tag.
function fieldRefs(template: string, fields: readonly string[]): { name: string; tts: string | null }[] {
  const found: { name: string; tts: string | null }[] = [];
  for (const match of template.matchAll(/\{\{([^{}]+)\}\}/g)) {
    const inner = (match[1] ?? '').trim();
    if (/^[#^/!]/.test(inner)) continue;
    const name = inner.slice(inner.lastIndexOf(':') + 1).trim();
    const lang = /^tts\s+([A-Za-z_-]+)/.exec(inner)?.[1]?.replace(/_/g, '-') ?? '';
    if (fields.includes(name) && !found.some((ref) => ref.name === name)) found.push({ name, tts: LANGUAGE_TAG.test(lang) ? lang : null });
  }
  return found;
}

export interface CardType {
  direction: Direction;
  /** The side a tts filter on the front speaks in Anki ({{tts zh_CN:Hanzi}}), and its language; the app shows its text. */
  speech: { side: string; lang: string } | null;
}

// A card type as a direction: the first field its front shows is the prompt; the other fields
// either side shows, in order, are revealed. A back that shows no other field reveals them all.
export function templateSides(qfmt: string, afmt: string, fields: readonly string[]): CardType | null {
  const front = fieldRefs(qfmt, fields);
  const prompt = front[0]?.name;
  if (prompt === undefined) return null;
  const shown = [...front.slice(1), ...fieldRefs(afmt, fields)]
    .map((ref) => ref.name)
    .filter((name, i, all) => name !== prompt && all.indexOf(name) === i);
  const spoken = front.find((ref) => ref.tts !== null);
  return {
    direction: { prompt, reveal: shown.length > 0 ? shown : fields.filter((name) => name !== prompt) },
    speech: spoken?.tts ? { side: spoken.name, lang: spoken.tts } : null,
  };
}
```

The ruling's code. In `src/convert/html.ts`, after the turndown import:

```ts
import { clip, count, type Issue } from '../format';
```

after the `bareLink` rule, before `unescape`'s doc comment (the two tables are `\u` escapes, six characters each):

```ts
/** Each character to its form in Unicode's Superscripts and Subscripts block (and ¹ ² ³): a minus sign or a hyphen to its minus. */
const scriptForms = (from: string, to: string): ReadonlyMap<string, string> => new Map([...from].map((c, i) => [c, [...to][i] ?? '']));
const SUPERSCRIPT = scriptForms('0123456789+-\u2212=()in', '\u2070\u00b9\u00b2\u00b3\u2074\u2075\u2076\u2077\u2078\u2079\u207a\u207b\u207b\u207c\u207d\u207e\u2071\u207f');
const SUBSCRIPT = scriptForms(
  '0123456789+-\u2212=()aeoxhklmnpst',
  '\u2080\u2081\u2082\u2083\u2084\u2085\u2086\u2087\u2088\u2089\u208a\u208b\u208b\u208c\u208d\u208e\u2090\u2091\u2092\u2093\u2095\u2096\u2097\u2098\u2099\u209a\u209b\u209c',
);

/** A sub- or superscript's text in Unicode's forms, or null when a character (a space included) has none. */
function scripted(text: string, forms: ReadonlyMap<string, string>): string | null {
  let out = '';
  for (const c of text.trim()) {
    const form = forms.get(c);
    if (form === undefined) return null;
    out += form;
  }
  return out === '' ? null : out;
}
/** The text maths holds as written in a sub- or superscript: letters, digits and + - = ( ) . , with no space. */
const MATHS_TEXT = /^[A-Za-z0-9+\-=().,]+$/;

/**
 * A sub- or superscript as a value writes it: in Unicode's forms when every character has one (H₂O, x²),
 * else as maths when its text is plain and no digit follows the closing $, which would stop it reading
 * as maths (x$^{y}$, C$_{A}$), else null: only its text is kept, and the readers say so.
 */
function scriptOf(tag: string, text: string, digitAfter: boolean): string | null {
  const sub = tag.toLowerCase() === 'sub';
  const unicode = scripted(text, sub ? SUBSCRIPT : SUPERSCRIPT);
  if (unicode !== null) return unicode;
  const plain = text.trim();
  return MATHS_TEXT.test(plain) && !digitAfter ? `$${sub ? '_' : '^'}{${plain}}$` : null;
}

// Markdown has no sub- or superscript (the Phase 3 end council's reliability 5, Phase 4's Task 4
// ruling): scriptOf writes one in Unicode's forms or as maths where it can, and lostScripts finds the rest.
turndown.addRule('scripts', {
  filter: ['sub', 'sup'],
  replacement: (content, node) => scriptOf(node.nodeName, node.textContent ?? '', /^\d/.test(node.nextSibling?.textContent ?? '')) ?? content,
});

/** A whole <sub> or <sup> element with no tag inside, and a digit right after it: "<" ends the scan, so a hostile field costs time linear in its length. */
const SCRIPT_ELEMENT = /<(su[bp])\b[^<>]*>([^<]*)<\/\1\s*>(\d?)/gi;
const SCRIPT_OPEN = /<su[bp][\s>]/gi;

/** Whether htmlToMarkdown keeps only the text of some sub- or superscript in a field: one neither
 * Unicode's forms nor maths hold (scriptOf), or with markup inside. */
export function lostScripts(html: string): boolean {
  const opened = html.match(SCRIPT_OPEN)?.length ?? 0;
  if (opened === 0) return false;
  let kept = 0;
  for (const [, tag = '', text = '', digit = ''] of html.matchAll(SCRIPT_ELEMENT)) {
    if (scriptOf(tag, decodeEntities(text), digit !== '') === null) return true;
    kept += 1;
  }
  return kept < opened;
}

/** What a reader says about the values that lost a sub- or superscript (lostScripts), `lost[k]` of them in `fields[k]`; null when none did. */
export function lostScriptsNote(fields: readonly string[], lost: readonly number[]): Issue | null {
  const values = lost.reduce((sum, n) => sum + n, 0);
  if (values === 0) return null;
  const named = fields.filter((_, k) => (lost[k] ?? 0) > 0).map(clip);
  const list = named.length > 1 ? `${named.slice(0, -1).join(', ')} and ${named.at(-1) ?? ''}` : (named[0] ?? '');
  return { line: 0, message: `${count(values, 'value')} in ${list} held subscripts or superscripts that neither Unicode nor maths holds here, kept as plain text: x<sup>n + 1</sup> reads as xn + 1.` };
}
```

and Task 0a's `replaceSpans` is exported, its first line becoming:

```ts
export function replaceSpans(text: string, open: string, close: string, least: number, replace: (inner: string, whole: string) => string): string {
```

In `src/convert/anki-text.ts`, delete `SCRIPT` and its doc comment (after `MEDIA_FILE`); its imports from `../format` and `./html` become (Task 0's `tooManyNameCopies` kept; `clip` and `count as counted` go, unused now):

```ts
import { cardKey, checkRead, classifyValue, deckFromRows, differences, formatDirection, longName, nameFromFile, readRows, separatorFromHeader, tooManyNameCopies, type Deck, type Issue } from '../format';
```

```ts
import { decodeEntities, htmlToMarkdown, LANGUAGE_TAG, lostScripts, lostScriptsNote, markdownToHtml, ttsFromAnki, ttsToAnki } from './html';
```

and in `readAnkiText`, the block that opens "Markdown has no sub- or superscript, and htmlToMarkdown keeps only their text" (its comment and its `if (header.html) { … }`) becomes:

```ts
    // One that neither Unicode's forms nor maths holds keeps only its text: say which fields lost one
    // (the end council's reliability 5; Phase 4's Task 4 ruling).
    if (header.html) {
      const note = lostScriptsNote(fields, columns.map((col) => group.notes.filter((n) => lostScripts(n.cells[col] ?? '')).length));
      if (note) warnings.push(note);
    }
```

`docs/deck-format.md`, *Anki plain text*: "Subscripts and superscripts (`<sub>`, `<sup>`) keep only their text, `H<sub>2</sub>O` reading as `H2O`, with a warning naming the fields." (it runs over a line break) becomes "Subscripts and superscripts (`<sub>`, `<sup>`) are written in Unicode's forms where every character has one (`H<sub>2</sub>O` reads as `H₂O`, `x<sup>2</sup>` as `x²`), else as maths when its text is letters, digits and `+ - = ( ) . ,` (`x<sup>y</sup>` reads as `x$^{y}$`); any other keeps only its text (`x<sup>n + 1</sup>` reads as `xn + 1`), with a warning naming the fields."

- [ ] **Step 4: Run the checks; they pass.** `make test ARGS=src/convert/apkg-fields.test.ts` (25 passed), `make test ARGS="src/convert/html.test.ts src/convert/anki-text.test.ts"`, then `make check`, and `make anki-check` (the Anki-text export's values with sub- or superscripts now go to Anki in Unicode's forms or as maths).

- [ ] **Step 5: Commit** `feat(convert): 🤖 convert between Anki fields and side values, card types and directions`, its body naming the one-pass scans and the ruling, and Step 2's lines.

- [ ] **Step 6: Review, look forward, close (Tier 1).** The review is given this task, S33, S36, S37, the ruling above, the spec's D3 rule (values never inserted as raw HTML) and the start council's D3; its checklist's injection line weighs that the media scan rewrites only a real `src` or `data` attribute's value, escaped, and that nothing of a field reaches a value as HTML; its failing-closed line, that a tag or a quote never closed leaves the rest as text. The review also decides whether `valueToField` should warn, as Phase 3's Anki-text writer does (ruling R7), when a deck's `tts` isn't a language tag and its `tts:` values go to Anki as text. **Forward:** Task 5 consumes `fieldToValue`, `templateSides` (with `speech`), `lostScripts` and `lostScriptsNote`; Task 6 `valueToField` and `stripHtml`. **Docs:** `docs/deck-format.md` (Step 3); grep the docs for "H2O" and "subscripts" and fix what the ruling made untrue. **Close:** **Now** `Task 5: readApkg: a deck per Anki deck and note type, open.`; the ruling on the Phase 4 Q&A page as the next R, decided without Dan.

***

### Task 5: readApkg: a deck per Anki deck and note type

**Tier:** 1 (it decides a card's key: the record's, or `chooseAnkiKey`'s; Q&A R1) · **Scenarios:** S33, S34, S36, S37, S71

The start council found the plan's reader doing the heavy work first and capping after: every media file decompressed, every note loaded and grouped, and only then `checkCaps` (reliability 5); one media file handed to every deck that names it, 10 decks of a 100 MB picture making 1,000 MB that Study would copy for each (reliability 6); a warning per missing file, per card type and per map entry, spread into an array until the call stack overflowed (reliability 7); "-2, -3, …" numbering from 2 for every name, n(n+1)/2 lookups (reliability 8, simplicity 1); the side cap written a fourth way (simplicity 6); and a deck keyed on two sides, as the HSK recipe is, coming back keyed on another side, so its progress detaches and Anki duplicates its notes (goal fit 1). Dan's answer to the Critical (Q&A item 2, "Map, and record") gives the reader the record Task 6 writes in a note type's CSS: the real side names, the key, the tags side and the deck's own id. So the caps run on the collection's counts, before a note is read (Task 3's `check`), with one side-cap rule and the two sides a deck can add counted; the media files a deck names are unpacked after that, counted once for each deck that keeps them against the package's 256 MB (Q&A R3); paths are numbered by Phase 3's `distinctPaths`; warnings are one sentence a kind, 100 at most and one counting the rest; the file's bytes go before the collection is read (reliability 9); a card type's `{{tts …}}` sets the deck's `tts` and says so (goal fit 5); a cloze note type says its answers show on the front (goal fit 6); and a package this app wrote comes back with its sides, key, tags side and the deck it came from (D2).

**Files:**
- Create: `src/convert/apkg-read.ts`, `src/convert/apkg-record.ts`
- Modify: `src/convert/types.ts` (`ImportedDeck.from`), `src/format/index.ts` (`tooManySides` in the barrel)
- Modify: `src/convert/fixtures/apkg-builder.ts` (whole packages; S33's sample; media with real signatures)
- Modify: `src/convert/apkg-real.test.ts` (`readApkg` on Anki's own exports)
- Modify: `docs/architecture.md` (`tooManySides`, `ImportedDeck`, the `src/convert` block's Phase 4 lines)
- Test: `src/convert/apkg-read.test.ts`, `src/convert/apkg-record.test.ts`

**Interfaces:**
- Consumes: Phase 1's `validateDeck`, `cardKey`, `clip`, `Card`, `Deck` (`settings.key: string[]`), `DeckFormat`, `DeckSettings`, `Direction`, `Issue` (`{ line: number; message: string; card?: number; setting?: SettingName; flag?: true }`, `flag` on an issue that flags the deck rather than refusing it), `sniffMediaType(bytes: Uint8Array): MediaType | null` (`src/store`, council S5); Phase 2's `directionId(d: Direction): string` (`src/progress`: `prompt>first revealed`, council G9); Phase 3's `ImportedDeck` (`{ deck: Deck; media: Map<string, Uint8Array>; suggestedPath: string; warnings: Issue[] }`, media keyed by the path relative to the deck file) and `ImportResult` (`{ ok: true; decks: ImportedDeck[] } | { ok: false; errors: Issue[] }`) from `src/convert/types.ts`, `fileBase`, `suggestedPath(deckName: string, format?: DeckFormat): string` and `distinctPaths(paths: string[], options?: { extension?: string; ignoreCase?: boolean }): string[]` from `src/convert/paths.ts`, `chooseAnkiKey(fields: string[], notes: Record<string, string>[], sortField: number, guids: readonly string[]): AnkiKeyChoice` with `AnkiKeyChoice { key: string[]; added?: { side: string; values: string[] }; warning?: Issue }` and `ANKI_ID_SIDE` (`'Anki ID'`) from `src/convert/anki-key.ts` (council G2), `longName` and `tooManySides(deckName: string, sides: number, limits: ReadLimits): Issue | null` (`src/format/settings.ts`; `tooManySides` joins the barrel here); Task 0's `tooManyNameCopies` and `IMPORT_LIMITS`; Task 2's `openPackage`, `ApkgPackage`, `ApkgLimits`, `ApkgError`, `APKG_LIMITS`, `MAX_WARNINGS`, `unpackWork`; Task 3's `readCollection` with its `check`, `AnkiShape`; Task 4's `fieldToValue`, `templateSides`, `lostScripts`, `lostScriptsNote`; Phase 3's `MAX_NAME_CHARS`.
- Produces:
  - `src/convert/apkg-record.ts`: `interface DeckRecord { sides: string[]; key: string[]; tags: string | null; deck: string | null }`, `MAX_RECORD_CHARS` (32,768), `ankiFieldName(side: string): string`, `recordCss(record: DeckRecord): string`, `readRecord(css: string, fields: readonly string[]): DeckRecord | null`. Task 6 writes with the first three.
  - `src/convert/apkg-read.ts`: `readApkg(bytes: Uint8Array, limits?: ApkgLimits): Promise<ImportedDeck[]>` (throws `ApkgError` for a package past Import's caps), `readApkgImport(file: File): Promise<ImportResult>` (Task 8's `readImport` case; a file over `APKG_LIMITS.totalBytes` refused unread), `safeMediaName(name: string): string`.
  - `ImportedDeck.from?: string` (`src/convert/types.ts`): the id of the deck a package's record says it was exported from; Task 8's Study finds that deck by it.
  - The builder adds `buildApkg(c: FixtureCollection, media: FixtureMedia[], layout: FixtureLayout, options?: PackageOptions): Promise<Uint8Array>`, `pngBytes(text: string): Uint8Array`, `mp3Bytes(text: string): Uint8Array`, `SAMPLE`, `SAMPLE_MEDIA`, `UNUSED_NOTETYPES`.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Write the failing tests.** Append to `src/convert/fixtures/apkg-builder.ts`, after a blank line:

```ts
// ---- Whole packages ----

export async function buildApkg(
  c: FixtureCollection,
  media: FixtureMedia[],
  layout: FixtureLayout,
  options: PackageOptions = {},
): Promise<Uint8Array> {
  return buildPackage(await buildCollection(c, layout === 'latest' ? 18 : 11), media, layout, options);
}

const BASIC_REVERSED: FixtureNotetype = {
  id: 1001,
  name: 'Basic (and reversed card)',
  fields: ['Front', 'Back'],
  templates: [
    { name: 'Card 1', qfmt: '{{Front}}', afmt: '{{FrontSide}}\n\n<hr id=answer>\n\n{{Back}}' },
    { name: 'Card 2', qfmt: '{{Back}}', afmt: '{{FrontSide}}\n\n<hr id=answer>\n\n{{Front}}' },
  ],
};

// S33's package: two decks, three note types (one of them cloze, for S36), media and tags.
export const SAMPLE: FixtureCollection = {
  notetypes: [
    BASIC_REVERSED,
    {
      id: 1002,
      name: 'Chinese',
      fields: ['Hanzi', 'Pinyin', 'English', 'Audio'],
      templates: [
        { name: 'Read', qfmt: '{{Hanzi}}', afmt: '{{FrontSide}}<hr id=answer>{{Pinyin}}<br>{{English}}<br>{{Audio}}' },
        { name: 'Say', qfmt: '{{English}}', afmt: '{{FrontSide}}<hr id=answer>{{Hanzi}}<br>{{Pinyin}}' },
      ],
    },
    {
      id: 1003,
      name: 'Cloze',
      cloze: true,
      fields: ['Text', 'Back Extra'],
      templates: [{ name: 'Cloze', qfmt: '{{cloze:Text}}', afmt: '{{cloze:Text}}<br>\n{{Back Extra}}' }],
    },
  ],
  decks: [
    { id: 1, name: 'Default' },
    { id: 2001, name: 'Languages::Chinese' },
    { id: 2002, name: 'Geography' },
  ],
  notes: [
    { id: 3001, guid: 'g3001', notetypeId: 1002, deckId: 2001, tags: ['hsk1', 'greeting'], fields: ['你好', 'nǐ hǎo', 'hello', '[sound:ni hao.mp3]'] },
    { id: 3002, guid: 'g3002', notetypeId: 1002, deckId: 2001, tags: ['hsk1'], fields: ['谢谢', 'xiè xie', '<b>thank</b> you', ''] },
    { id: 3003, guid: 'g3003', notetypeId: 1001, deckId: 2001, tags: [], fields: ['tea <img src="tea cup.png">', '茶'] },
    { id: 3004, guid: 'g3004', notetypeId: 1003, deckId: 2002, tags: ['capitals'], fields: ['{{c1::Paris}} is the capital of {{c2::France}}', 'Europe'] },
    { id: 3005, guid: 'g3005', notetypeId: 1001, deckId: 2002, tags: [], fields: ['\\(x^2\\) at x = 3', '9'] },
  ],
};

// Media that starts with the signature Phase 1's sniffMediaType checks, then some text.
export const pngBytes = (text: string): Uint8Array =>
  new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...strToU8(text)]);
export const mp3Bytes = (text: string): Uint8Array => new Uint8Array([...strToU8('ID3'), 4, 0, 0, 0, 0, 0, 0, ...strToU8(text)]);

export const SAMPLE_MEDIA: FixtureMedia[] = [
  { name: 'ni hao.mp3', bytes: mp3Bytes('ni hao') },
  { name: 'tea cup.png', bytes: pngBytes('tea cup') },
  { name: 'unused.jpg', bytes: pngBytes('unused') },
];

// Note types a real newer export carries whether or not a note uses them.
export const UNUSED_NOTETYPES: FixtureNotetype[] = [
  { ...BASIC_REVERSED, id: 1009, name: 'Basic (type in the answer)', templates: [{ name: 'Card 1', qfmt: '{{Front}}\n\n{{type:Back}}', afmt: '{{Front}}<hr id=answer>{{type:Back}}' }] },
];
```

`src/convert/apkg-record.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { ankiFieldName, MAX_RECORD_CHARS, readRecord, recordCss, type DeckRecord } from './apkg-record';

describe('ankiFieldName (Anki’s own rule for a field’s name)', () => {
  it("drops : { } \" and trims a leading # / ^ and spaces, so a name can't close or open a template's reference", () => {
    expect(['/ipa/', 'Say "it"', '  #tag ', 'a:b{c}', '^x', 'x}}<img src=x onerror=alert(1) y="', '#', 'Hanzi'].map(ankiFieldName)).toEqual([
      'ipa/',
      'Say it',
      'tag',
      'abc',
      'x',
      'x<img src=x onerror=alert(1) y=',
      '',
      'Hanzi',
    ]);
  });
});

describe('the record in a note type’s CSS', () => {
  const RECORD: DeckRecord = { sides: ['/ipa/', 'Say "it"', 'x */ </style><script>'], key: ['/ipa/'], tags: 'Labels', deck: 'local:words.txt' };
  const FIELDS = RECORD.sides.map(ankiFieldName);

  it('reads back as written, its JSON holding no "*/" to end the comment, and no "<" at all', () => {
    const css = `.card { color: red; }\n${recordCss(RECORD)}`;
    expect(css.slice(css.indexOf('/* flashcards: ') + 2, -2)).not.toMatch(/\*\/|</);
    expect(readRecord(css, FIELDS)).toEqual(RECORD);
  });

  it("is ignored when it doesn't fit the note type's fields, names a key that isn't a side, or isn't a record at all", () => {
    expect(readRecord('.card { color: red; }', FIELDS)).toBeNull();
    expect(readRecord(recordCss(RECORD), ['ipa/', 'Say it'])).toBeNull(); // a field gone in Anki
    expect(readRecord(recordCss(RECORD), ['ipa', ...FIELDS.slice(1)])).toBeNull(); // a field renamed
    expect(readRecord(recordCss({ ...RECORD, key: ['Pinyin'] }), FIELDS)).toBeNull();
    expect(readRecord('/* flashcards: {"sides": 3} */', FIELDS)).toBeNull();
    expect(readRecord('/* flashcards: {not json} */', FIELDS)).toBeNull();
  });

  it(`reads no record longer than ${MAX_RECORD_CHARS.toLocaleString('en')} characters, as untrusted input`, () => {
    expect(readRecord(recordCss({ ...RECORD, deck: `local:${'w'.repeat(MAX_RECORD_CHARS)}` }), FIELDS)).toBeNull();
  });
});
```

`src/convert/apkg-read.test.ts` (Review Focus 2 and 3 are its "renames media …", "leaves out media …", "numbers 4,000 media names …" and "keys a deck …" cases):

```ts
import { strToU8 } from 'fflate';
import { describe, expect, it, vi } from 'vitest';
import * as apkgFields from './apkg-fields';
import { readApkg, readApkgImport } from './apkg-read';
import {
  buildApkg,
  mp3Bytes,
  pngBytes,
  SAMPLE,
  SAMPLE_MEDIA,
  UNUSED_NOTETYPES,
  type FixtureCollection,
  type FixtureMedia,
  type FixtureNotetype,
} from './fixtures/apkg-builder';
import { unpackWork } from './apkg-package';
import { recordCss, type DeckRecord } from './apkg-record';

// Each field converted is a value made, so a test can count the work a refusal saves.
vi.mock('./apkg-fields', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./apkg-fields')>();
  return { ...actual, fieldToValue: vi.fn(actual.fieldToValue) };
});

const text = (bytes: Uint8Array | undefined) => new TextDecoder().decode(bytes);
const table = { separator: '\t', html: false, headerLines: true };

// A one-deck collection for the edge cases.
function single(notetype: FixtureNotetype, notes: { fields: string[]; tags?: string[] }[]): FixtureCollection {
  return {
    notetypes: [notetype],
    decks: [{ id: 1, name: 'Default' }, { id: 2, name: 'Edge' }],
    notes: notes.map((n, i) => ({ id: 100 + i, guid: `guid-${i}`, notetypeId: notetype.id, deckId: 2, tags: n.tags ?? [], fields: n.fields })),
  };
}
const FRONT_BACK: FixtureNotetype = {
  id: 7,
  name: 'Basic',
  fields: ['Front', 'Back'],
  templates: [{ name: 'Card 1', qfmt: '{{Front}}', afmt: '{{FrontSide}}<hr id=answer>{{Back}}' }],
};

describe('readApkg, the older layout (S33)', () => {
  it('makes one deck per Anki deck and note type, named and placed by both', async () => {
    const decks = await readApkg(await buildApkg(SAMPLE, SAMPLE_MEDIA, 'legacy2'));
    expect(decks.map((d) => [d.deck.settings.deck, d.suggestedPath])).toEqual([
      ['Languages::Chinese · Chinese', 'languages/chinese-chinese.txt'],
      ['Languages::Chinese · Basic (and reversed card)', 'languages/chinese-basic-and-reversed-card.txt'],
      ['Geography · Cloze', 'geography-cloze.txt'],
      ['Geography · Basic (and reversed card)', 'geography-basic-and-reversed-card.txt'],
    ]);
  });

  it('turns fields into sides, card types into directions and tags into a Tags side', async () => {
    const [chinese] = await readApkg(await buildApkg(SAMPLE, SAMPLE_MEDIA, 'legacy2'));
    expect(chinese?.deck).toEqual({
      format: 'table',
      table,
      settings: {
        deck: 'Languages::Chinese · Chinese',
        sides: ['Hanzi', 'Pinyin', 'English', 'Audio', 'Tags'],
        key: ['Hanzi'],
        tags: 'Tags',
        directions: [
          { prompt: 'Hanzi', reveal: ['Pinyin', 'English', 'Audio'] },
          { prompt: 'English', reveal: ['Hanzi', 'Pinyin'] },
        ],
      },
      cards: [
        { values: { Hanzi: '你好', Pinyin: 'nǐ hǎo', English: 'hello', Audio: '[sound:media/ni_hao.mp3]' }, tags: ['hsk1', 'greeting'] },
        { values: { Hanzi: '谢谢', Pinyin: 'xiè xie', English: '**thank** you', Audio: '' }, tags: ['hsk1'] },
      ],
    });
    expect(chinese?.warnings).toEqual([]);
  });

  it('turns HTML into Markdown and puts the media each deck names in media/ beside it, and no others', async () => {
    const decks = await readApkg(await buildApkg(SAMPLE, SAMPLE_MEDIA, 'legacy2'));
    expect(decks[1]?.deck.cards[0]?.values).toEqual({ Front: 'tea ![](media/tea_cup.png)', Back: '茶' });
    expect(decks.map((d) => [...d.media.keys()])).toEqual([['media/ni_hao.mp3'], ['media/tea_cup.png'], [], []]);
    expect([...(decks[1]?.media.get('media/tea_cup.png') ?? [])]).toEqual([...pngBytes('tea cup')]);
    expect(decks[3]?.deck.cards[0]?.values.Front).toBe('$x^2$ at x = 3');
  });

  it('keeps cloze notes as text with their cloze markup, and says so (S36)', async () => {
    const cloze = (await readApkg(await buildApkg(SAMPLE, SAMPLE_MEDIA, 'legacy2')))[2];
    expect(cloze?.deck.settings.directions).toEqual([{ prompt: 'Text', reveal: ['Back Extra'] }]);
    expect(cloze?.deck.cards).toEqual([
      { values: { Text: '{{c1::Paris}} is the capital of {{c2::France}}', 'Back Extra': 'Europe' }, tags: ['capitals'] },
    ]);
    expect(cloze?.warnings).toEqual([
      { line: 0, message: '"Cloze" is a cloze note type: its cloze markup, such as {{c1::…}}, is kept as text, so its answers show on the front here; study it in Anki.' },
    ]);
  });

  it('reads the oldest layout, collection.anki2, the same', async () => {
    const legacy2 = await readApkg(await buildApkg(SAMPLE, SAMPLE_MEDIA, 'legacy2'));
    expect(await readApkg(await buildApkg(SAMPLE, SAMPLE_MEDIA, 'legacy1'))).toEqual(legacy2);
  });
});

describe('readApkg, the newer layout (S34)', () => {
  it('gives the same decks as the older layout, ignoring unused note types and the stub collection', async () => {
    const older = await readApkg(await buildApkg(SAMPLE, SAMPLE_MEDIA, 'legacy2'));
    const withUnused = { ...SAMPLE, notetypes: [...SAMPLE.notetypes, ...UNUSED_NOTETYPES] };
    expect(await readApkg(await buildApkg(withUnused, SAMPLE_MEDIA, 'latest'))).toEqual(older);
  });
});

describe('readApkg, awkward input', () => {
  it("renames media whose names URLs and Markdown can't hold, without two files colliding", async () => {
    const media: FixtureMedia[] = [
      { name: 'a b.png', bytes: pngBytes('first') },
      { name: 'a_b.png', bytes: pngBytes('second') },
      { name: '你好 (1).mp3', bytes: mp3Bytes('third') },
    ];
    const c = single(FRONT_BACK, [{ fields: ['x', '<img src="a b.png"><img src="a_b.png">[sound:你好 (1).mp3]'] }]);
    const [deck] = await readApkg(await buildApkg(c, media, 'legacy2'));
    expect(deck?.deck.cards[0]?.values.Back).toBe('![](media/a_b.png)![](media/a_b-2.png)[sound:media/你好__1_.mp3]');
    expect([...(deck?.media ?? [])].map(([path, bytes]) => [path, text(bytes)])).toEqual([
      ['media/a_b.png', text(pngBytes('first'))],
      ['media/a_b-2.png', text(pngBytes('second'))],
      ['media/你好__1_.mp3', text(mp3Bytes('third'))],
    ]);
  });

  it('leaves out media that is not a picture or a sound on the allowlist, saying so (council S5)', async () => {
    const media: FixtureMedia[] = [
      { name: 'page.html', bytes: strToU8('<script>alert(1)</script>') },
      { name: 'run.js', bytes: strToU8('alert(2)') },
      { name: 'ok.png', bytes: pngBytes('fine') },
    ];
    const c = single(FRONT_BACK, [{ fields: ['x', '<img src="page.html"><img src="ok.png">[sound:run.js]'] }]);
    const [deck] = await readApkg(await buildApkg(c, media, 'legacy2'));
    expect([...(deck?.media.keys() ?? [])]).toEqual(['media/ok.png']);
    expect(deck?.warnings.map((w) => w.message)).toEqual([
      'Left out the media files "page.html", "run.js": they are not pictures or sounds this app shows (PNG, JPEG, GIF, WebP, SVG, MP3, M4A, Ogg or WAV).',
    ]);
  });

  it('keys a deck whose first field repeats on a later unique field, else on a new Anki ID side', async () => {
    const homographs = single(FRONT_BACK, [{ fields: ['行', 'xíng'] }, { fields: ['行', 'háng'] }]);
    const [keyed] = await readApkg(await buildApkg(homographs, [], 'legacy2'));
    expect(keyed?.deck.settings.key).toEqual(['Back']);
    expect(keyed?.warnings).toEqual([]);

    const twins = single(FRONT_BACK, [{ fields: ['行', 'x'] }, { fields: ['行', 'x'] }]);
    const [anki] = await readApkg(await buildApkg(twins, [], 'legacy2'));
    expect(anki?.deck.settings.sides).toEqual(['Front', 'Back', 'Anki ID']);
    expect(anki?.deck.settings.key).toEqual(['Anki ID']);
    expect(anki?.deck.cards.map((c) => c.values['Anki ID'])).toEqual(['guid-0', 'guid-1']);
    expect(anki?.warnings).toEqual([
      { line: 0, message: "No field is filled in and different on every note, so the key is a new side, Anki ID, holding each note's Anki ID." },
    ]);
  });

  it('keeps two card types from one field when they show different fields first, and drops a repeat (council G9)', async () => {
    const chinese: FixtureNotetype = {
      id: 8,
      name: 'Chinese',
      fields: ['Hanzi', 'Pinyin', 'English'],
      templates: [
        { name: 'Say it', qfmt: '{{Hanzi}}', afmt: '{{FrontSide}}<hr id=answer>{{Pinyin}}' },
        { name: 'Mean it', qfmt: '{{Hanzi}}', afmt: '{{FrontSide}}<hr id=answer>{{English}}<br>{{Pinyin}}' },
        { name: 'Again', qfmt: '<b>{{Hanzi}}</b>', afmt: '{{Pinyin}}' },
      ],
    };
    const [deck] = await readApkg(await buildApkg(single(chinese, [{ fields: ['你好', 'nǐ hǎo', 'hello'] }]), [], 'legacy2'));
    expect(deck?.deck.settings.directions).toEqual([
      { prompt: 'Hanzi', reveal: ['Pinyin'] },
      { prompt: 'Hanzi', reveal: ['English', 'Pinyin'] },
    ]);
    expect(deck?.warnings).toEqual([
      { line: 0, message: 'The card type "Again" starts from Hanzi and shows Pinyin first, as an earlier one does, so it was left out.' },
    ]);
  });

  it("reads the deck's tts language from a card type's tts filter, saying Anki speaks that side and here it shows the text (the start council's goal fit 5)", async () => {
    const listen: FixtureNotetype = { ...FRONT_BACK, templates: [{ name: 'Listen', qfmt: '{{tts zh_CN:Front}}', afmt: '{{FrontSide}}<hr id=answer>{{Back}}' }] };
    const [deck] = await readApkg(await buildApkg(single(listen, [{ fields: ['你好', 'hello'] }]), [], 'legacy2'));
    expect(deck?.deck.settings.tts).toBe('zh-CN');
    expect(deck?.warnings).toEqual([{ line: 0, message: 'The card type "Listen" speaks Front in Anki; here it shows the text.' }]);
  });

  it("names the missing media files in one warning, the first ten and a count (the start council's goal fit 9)", async () => {
    const names = Array.from({ length: 12 }, (_, i) => `gone${i}.png`);
    const [deck] = await readApkg(await buildApkg(single(FRONT_BACK, [{ fields: ['x', names.map((n) => `<img src="${n}">`).join('')] }]), [], 'legacy2'));
    expect(deck?.warnings).toEqual([
      { line: 0, message: `The media files ${names.slice(0, 10).map((n) => `"${n}"`).join(', ')} and 2 more are named on cards but are not in the package.` },
    ]);
  });

  it("reads the deck's tts language from Anki's tts tags", async () => {
    const [deck] = await readApkg(await buildApkg(single(FRONT_BACK, [{ fields: ['[anki:tts lang=zh_CN]你好[/anki:tts]', 'hello'] }]), [], 'legacy2'));
    expect(deck?.deck.settings.tts).toBe('zh-CN');
    expect(deck?.deck.cards[0]?.values.Front).toBe('tts:你好');
  });

  it("writes sub- and superscripts in Unicode's forms, and names the fields where it has none (Task 4's ruling)", async () => {
    const [deck] = await readApkg(await buildApkg(single(FRONT_BACK, [{ fields: ['H<sub>2</sub>O and x<sup>y</sup>', 'x<sup>n + 1</sup>'] }]), [], 'legacy2'));
    expect(deck?.deck.cards[0]?.values).toEqual({ Front: 'H₂O and x$^{y}$', Back: 'xn + 1' });
    expect(deck?.warnings).toEqual([
      { line: 0, message: '1 value in Back held subscripts or superscripts that neither Unicode nor maths holds here, kept as plain text: x<sup>n + 1</sup> reads as xn + 1.' },
    ]);
  });
});

describe("readApkg, Import's caps, checked before any field is converted (Phase 3's R1 and R14; Task 0)", () => {
  const converted = () => vi.mocked(apkgFields.fieldToValue).mock.calls.length;

  it('refuses a note type of more than 64 fields', async () => {
    const wide: FixtureNotetype = { ...FRONT_BACK, fields: Array.from({ length: 65 }, (_, i) => `F${i + 1}`) };
    const bytes = await buildApkg(single(wide, [{ fields: ['a', 'b'] }]), [], 'legacy2');
    vi.mocked(apkgFields.fieldToValue).mockClear();
    await expect(readApkg(bytes)).rejects.toThrow('The note type "Basic", with sides for its tags and an Anki ID, has 67 sides; a deck from a file can have 64.');
    expect(converted()).toBe(0);
  });

  it('refuses a deck, note type or field name of more than 200 characters', async () => {
    const long = 'L'.repeat(201);
    const base = single(FRONT_BACK, [{ fields: ['a', 'b'] }]);
    const packageOf = (c: FixtureCollection) => buildApkg(c, [], 'legacy2');
    const deck = await packageOf({ ...base, decks: [{ id: 1, name: 'Default' }, { id: 2, name: long }] });
    const notetype = await packageOf({ ...base, notetypes: [{ ...FRONT_BACK, name: long }] });
    const field = await packageOf({ ...base, notetypes: [{ ...FRONT_BACK, fields: ['Front', long] }] });
    vi.mocked(apkgFields.fieldToValue).mockClear();
    await expect(readApkg(deck)).rejects.toThrow('An Anki deck name has 201 characters; a name in a deck from a file can have 200. Shorten it, then import it again.');
    await expect(readApkg(notetype)).rejects.toThrow('A note type name has 201 characters');
    await expect(readApkg(field)).rejects.toThrow('Field 2 of "Basic" has 201 characters');
    expect(converted()).toBe(0);
  });

  it("refuses side names the package's cards would keep past 100,000,000 characters", async () => {
    const names = Array.from({ length: 62 }, (_, i) => `${String(i).padStart(2, '0')}${'N'.repeat(198)}`);
    const notetype: FixtureNotetype = { ...FRONT_BACK, fields: names, templates: [{ name: 'Card 1', qfmt: `{{${names[0] ?? ''}}}`, afmt: '{{FrontSide}}' }] };
    // Each card keeps the 62 names, 12,400 characters, and Anki ID and Tags: 12,411; 8,058 cards pass the budget.
    const bytes = await buildApkg(single(notetype, Array.from({ length: 8_058 }, (_, i) => ({ fields: [`x${i}`] }))), [], 'legacy2');
    vi.mocked(apkgFields.fieldToValue).mockClear();
    await expect(readApkg(bytes)).rejects.toThrow(
      "This package's side names, kept with every card, come to as many as 100,007,838 characters; a deck from a file can keep 100,000,000 at most. Shorten the side names, or split the cards into smaller decks.",
    );
    expect(converted()).toBe(0);
  });
});

describe("readApkg, a package's own work bounded (the start council's reliability 6 and 8, simplicity 1)", () => {
  const op = (i: number) => String.fromCodePoint(0x2200 + (i % 64), 0x2200 + Math.floor(i / 64)); // two of the 64 maths operators from U+2200: no letter

  it('numbers 4,000 media names and 1,000 deck paths that clean to one each, with work linear in their number', async () => {
    const media = Array.from({ length: 4_000 }, (_, i) => ({ name: `a${op(i)}.png`, bytes: pngBytes('') }));
    const c: FixtureCollection = {
      notetypes: [FRONT_BACK],
      decks: Array.from({ length: 1_000 }, (_, i) => ({ id: 10 + i, name: `D${op(i)}` })),
      notes: Array.from({ length: 1_000 }, (_, i) => ({ id: 100 + i, guid: `g${i}`, notetypeId: 7, deckId: 10 + i, tags: [], fields: [`x${i}`, '<img src="a∀∀.png">'] })),
    };
    const bytes = await buildApkg(c, media, 'legacy2');
    const has = vi.spyOn(Set.prototype, 'has');
    const decks = await readApkg(bytes);
    // One by one from -2, as the plan first had it, was n(n+1)/2: 8,002,000 lookups for the media alone.
    expect(has.mock.calls.length).toBeLessThan(100_000);
    expect(decks.map((d) => d.suggestedPath).slice(0, 3)).toEqual(['d.txt', 'd-2.txt', 'd-3.txt']);
    expect([...(decks[0]?.media.keys() ?? [])]).toEqual(['media/a__.png']);
  });

  it('refuses a package whose decks would keep a media file more times than its budget holds, unpacking it once', async () => {
    const limits = { entryBytes: 200_000, totalBytes: 1_000_000, mediaEntries: 50 };
    const picture = [{ name: 'big.png', bytes: pngBytes('x'.repeat(180_000)) }];
    const decks = (n: number): FixtureCollection => ({
      notetypes: [FRONT_BACK],
      decks: Array.from({ length: n }, (_, i) => ({ id: 10 + i, name: `Deck ${i}` })),
      notes: Array.from({ length: n }, (_, i) => ({ id: 100 + i, guid: `g${i}`, notetypeId: 7, deckId: 10 + i, tags: [], fields: ['x', '<img src="big.png">'] })),
    });
    expect(await readApkg(await buildApkg(decks(5), picture, 'latest'), limits)).toHaveLength(5);
    unpackWork.bytes = 0;
    await expect(readApkg(await buildApkg(decks(6), picture, 'latest'), limits)).rejects.toThrow(
      "This package's decks would keep more pictures and sounds than this app reads in a browser, a file several decks name counted for each. In Anki, export fewer decks at a time, and import each.",
    );
    expect(unpackWork.bytes).toBeLessThan(2 * 180_000);
  });
});

describe("readApkg, a package this app wrote: its record (Dan's Phase 4 Q&A item 2)", () => {
  const WORDS: FixtureNotetype = {
    id: 9,
    name: 'flashcards: Words',
    fields: ['ipa/', 'Say it'],
    templates: [{ name: 'ipa/ → Say it', qfmt: '{{ipa/}}', afmt: '{{FrontSide}}<hr id=answer>{{Say it}}' }],
  };
  const css = (record: DeckRecord) => `.card { font-size: 20px; }\n${recordCss(record)}`;
  const homographs = [{ fields: ['xíng', '行'], tags: ['hsk1'] }, { fields: ['xíng', '形'] }];

  it('brings back the real side names, the key, the tags side and the deck it came from', async () => {
    const record: DeckRecord = { sides: ['/ipa/', 'Say "it"'], key: ['/ipa/', 'Say "it"'], tags: 'Labels', deck: 'local:words.txt' };
    const [deck] = await readApkg(await buildApkg(single({ ...WORDS, css: css(record) }, homographs), [], 'legacy2'));
    expect(deck?.deck.settings).toEqual({
      deck: 'Edge',
      sides: ['/ipa/', 'Say "it"', 'Labels'],
      key: ['/ipa/', 'Say "it"'],
      tags: 'Labels',
      directions: [{ prompt: '/ipa/', reveal: ['Say "it"'] }],
    });
    expect(deck?.deck.cards.map((c) => c.values)).toEqual([{ '/ipa/': 'xíng', 'Say "it"': '行' }, { '/ipa/': 'xíng', 'Say "it"': '形' }]);
    expect(deck?.from).toBe('local:words.txt');
  });

  it("chooses the key as for any package when the record's key doesn't tell every note apart", async () => {
    const record: DeckRecord = { sides: ['/ipa/', 'Say "it"'], key: ['/ipa/'], tags: null, deck: null };
    const [deck] = await readApkg(await buildApkg(single({ ...WORDS, css: css(record) }, homographs), [], 'legacy2'));
    expect(deck?.deck.settings.sides).toEqual(['/ipa/', 'Say "it"', 'Tags']);
    expect(deck?.deck.settings.key).toEqual(['Say "it"']);
  });

  it("ignores a record that doesn't fit the note type's fields, and one too long to read", async () => {
    const wrong: DeckRecord = { sides: ['ipa', 'Say it'], key: ['ipa'], tags: null, deck: 'local:words.txt' };
    const long: DeckRecord = { sides: ['/ipa/', 'Say "it"'], key: ['/ipa/'], tags: null, deck: `local:${'w'.repeat(40_000)}` };
    for (const record of [wrong, long]) {
      const [deck] = await readApkg(await buildApkg(single({ ...WORDS, css: css(record) }, homographs), [], 'legacy2'));
      expect(deck?.deck.settings.sides).toEqual(['ipa/', 'Say it', 'Tags']);
      expect(deck?.from).toBeUndefined();
    }
  });
});

describe('readApkgImport', () => {
  it('refuses a file larger than a package may unpack to without reading it (S71; council S16)', async () => {
    const arrayBuffer = vi.fn(() => Promise.resolve(new ArrayBuffer(0)));
    const huge = { name: 'huge.apkg', size: 600 * 2 ** 20, arrayBuffer } as unknown as File;
    expect(await readApkgImport(huge)).toEqual({
      ok: false,
      errors: [{ line: 0, message: 'huge.apkg is 600 MB; Import reads an Anki package of up to 256 MB. In Anki, export fewer decks at a time, and import each.' }],
    });
    expect(arrayBuffer).not.toHaveBeenCalled();
  });

  it("gives the Import page the decks, or the file's problem as an error", async () => {
    const good = new File([(await buildApkg(SAMPLE, SAMPLE_MEDIA, 'latest')).slice()], 'sample.apkg');
    const result = await readApkgImport(good);
    expect(result.ok && result.decks.length).toBe(4);
    expect(await readApkgImport(new File([strToU8('not a zip')], 'broken.apkg'))).toEqual({
      ok: false,
      errors: [{ line: 0, message: 'broken.apkg: This file is not an Anki package: it is not a zip archive.' }],
    });
  });
});
```

In `src/convert/apkg-real.test.ts`, add after the `./protobuf` import

```ts
import { readApkg } from './apkg-read';
```

and a third test at the end of the `describe` block, after a blank line:

```ts
  it('readApkg reads both alike: Check::Sub from the reversed note type, Check from the cloze one', async () => {
    const latest = await readApkg(new Uint8Array(readFileSync(join(dir, 'latest.apkg'))));
    expect(await readApkg(new Uint8Array(readFileSync(join(dir, 'legacy.apkg'))))).toEqual(latest);
    expect(latest.map((d) => [d.deck.settings.deck, d.suggestedPath, [...d.media.keys()]])).toEqual([
      ['Check::Sub', 'check/sub.txt', ['media/pic_one.png', 'media/ni_hao.wav']],
      ['Check', 'check.txt', []],
    ]);
    expect(latest[0]?.deck.cards).toEqual([
      { values: { Front: 'hello ![](media/pic_one.png)', Back: '你好 [sound:media/ni_hao.wav]' }, tags: ['greeting', 'hsk1'] },
    ]);
    expect(latest[1]?.deck.cards[0]?.values.Text).toBe('{{c1::Paris}} is the capital of {{c2::France}}');
  });
```

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS="src/convert/apkg-read.test.ts src/convert/apkg-record.test.ts"`. Expected: both FAIL, `Failed to resolve import "./apkg-read" from "src/convert/apkg-read.test.ts". Does the file exist?` and the same for `./apkg-record`.

- [ ] **Step 3: Write the code.** `src/convert/apkg-record.ts`:

```ts
import { MAX_NAME_CHARS } from './limits';

// What an .apkg from this app records about each deck, in its note type's CSS, for this app to read
// back (Dan's Phase 4 Q&A item 2, "Map, and record"): the deck's real side names, which Anki's field
// names can't always hold, its key, its tags side, and the deck it was exported from, by id. Anki
// keeps a note type's CSS as written, in both layouts and through its own export. Anyone can write
// CSS, so the reader holds the record to a size and a shape, and a record that doesn't fit the note
// type's fields is ignored whole: the reader then chooses the key as for any package.

export interface DeckRecord {
  sides: string[]; // the real side names, one for each field, in the fields' order
  key: string[];
  tags: string | null; // the tags side's name
  deck: string | null; // the id of the deck it was exported from (a LoadedDeck's)
}

const MARK = '/* flashcards: ';
/** The longest record read: 64 side names of 200 characters, with the key, tags and an id, fit well within it. */
export const MAX_RECORD_CHARS = 32_768;

/**
 * A side's name as Anki names a field (rslib/src/notetype/fields.rs, fix_name): ':', '{', '}' and '"'
 * dropped, the ends trimmed, then a leading '#', '/', '^' or space. "" when nothing is left. Only
 * these names reach a card template, so a side name can't close a {{…}} reference or open a section
 * (the Phase 4 start council's security 1).
 */
export function ankiFieldName(side: string): string {
  return side.replace(/[:{}"]/g, '').trim().replace(/^[#/^\s]+/, '');
}

/**
 * The record as a CSS comment. JSON with every "/" written "\/" and every "<" as its escape, so nothing in it
 * can close the comment ("*" then "/"), close the <style> element Anki puts the CSS in, or read as a tag.
 */
export function recordCss(record: DeckRecord): string {
  const { sides, key, tags, deck } = record;
  const json = JSON.stringify({ sides, key, ...(tags === null ? {} : { tags }), ...(deck === null ? {} : { deck }) });
  return `${MARK}${json.replace(/[/<]/g, (c) => (c === '/' ? '\\/' : '\\u003c'))} */`;
}

const names = (value: unknown): string[] | null =>
  Array.isArray(value) && value.every((name) => typeof name === 'string' && name.length <= MAX_NAME_CHARS) ? (value as string[]) : null;

/** The record in a note type's CSS, if it has one that fits its fields: one side per field, each mapping to its field's name, distinct, and a key among them; else null. */
export function readRecord(css: string, fields: readonly string[]): DeckRecord | null {
  const start = css.lastIndexOf(MARK);
  const end = start < 0 ? -1 : css.indexOf(' */', start);
  if (end < 0 || end - start > MAX_RECORD_CHARS) return null;
  let value: unknown;
  try {
    value = JSON.parse(css.slice(start + MARK.length, end));
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null) return null;
  const { sides: rawSides, key: rawKey, tags, deck } = value as Record<string, unknown>;
  const sides = names(rawSides);
  const key = names(rawKey);
  if (sides === null || sides.length !== fields.length || new Set(sides).size !== sides.length) return null;
  if (sides.some((side, i) => ankiFieldName(side) !== fields[i])) return null;
  if (key === null || key.length === 0 || !key.every((side) => sides.includes(side))) return null;
  if (tags !== undefined && (typeof tags !== 'string' || tags.length > MAX_NAME_CHARS || tags === '' || sides.includes(tags))) return null;
  if (deck !== undefined && (typeof deck !== 'string' || deck.length > 2_000)) return null; // an id: a device's deck's path has at most 1,000 characters
  return { sides, key, tags: typeof tags === 'string' ? tags : null, deck: typeof deck === 'string' ? deck : null };
}
```

`src/convert/apkg-read.ts`:

```ts
import {
  cardKey,
  clip,
  longName,
  tooManyNameCopies,
  tooManySides,
  validateDeck,
  type Card,
  type Deck,
  type DeckFormat,
  type DeckSettings,
  type Direction,
  type Issue,
} from '../format';
import { directionId } from '../progress';
import { sniffMediaType } from '../store';
import { ANKI_ID_SIDE, chooseAnkiKey } from './anki-key';
import { readCollection, type AnkiCollection, type AnkiNote, type AnkiNotetype, type AnkiShape } from './apkg-collection';
import { fieldToValue, templateSides } from './apkg-fields';
import { APKG_LIMITS, ApkgError, MAX_WARNINGS, openPackage, type ApkgLimits, type ApkgPackage } from './apkg-package';
import { readRecord } from './apkg-record';
import { lostScripts, lostScriptsNote } from './html';
import { IMPORT_LIMITS } from './limits';
import { distinctPaths, fileBase, suggestedPath } from './paths';
import type { ImportedDeck, ImportResult } from './types';

// An .apkg as decks: one deck per Anki deck and note type, fields as sides, card types as
// directions, HTML as Markdown, media under media/ beside the deck, tags in a Tags side. A package
// this app wrote brings back its record (apkg-record.ts): the real side names, the key, the tags side
// and the deck it came from; any other key comes from Phase 3's chooseAnkiKey, which Anki text import
// shares (council G2). Import's caps hold here as in every reader: the collection is counted and
// capped before a note is read, and only the media files a deck names are unpacked, after that
// (the Phase 4 start council's reliability 5).

export async function readApkg(bytes: Uint8Array, limits: ApkgLimits = APKG_LIMITS): Promise<ImportedDeck[]> {
  return decksOf(openPackage(bytes, limits), limits);
}

// The Import page's entry point (readImport's '.apkg' case). The package is read into memory whole,
// so one larger than a package may unpack to is refused unread (S71; council S16).
export async function readApkgImport(file: File): Promise<ImportResult> {
  if (file.size > APKG_LIMITS.totalBytes) {
    const mb = (bytes: number) => (bytes / 2 ** 20).toFixed(0);
    return {
      ok: false,
      errors: [issue(`${file.name} is ${mb(file.size)} MB; Import reads an Anki package of up to ${mb(APKG_LIMITS.totalBytes)} MB. In Anki, export fewer decks at a time, and import each.`)],
    };
  }
  try {
    const decks = await decksOf(await opened(file), APKG_LIMITS);
    if (decks.length === 0) return { ok: false, errors: [issue(`${file.name} holds no notes.`)] };
    return { ok: true, decks };
  } catch (error) {
    if (error instanceof ApkgError) return { ok: false, errors: [issue(`${file.name}: ${error.message}`)] };
    throw error;
  }
}

// The package opened from its file in a call of its own, so the file's bytes are garbage before the
// collection is read: openPackage keeps copies of what it needs (the start council's reliability 9).
async function opened(file: File): Promise<ApkgPackage> {
  return openPackage(new Uint8Array(await file.arrayBuffer()));
}

const issue = (message: string): Issue => ({ line: 0, message });

async function decksOf(pkg: ApkgPackage, limits: ApkgLimits): Promise<ImportedDeck[]> {
  const col = await readCollection(pkg.collection, { check: checkCaps });
  const paths = mediaPaths(pkg.mediaNames);
  const groups = groupNotes(col);
  const perDeck = new Map<string, number>();
  for (const g of groups) perDeck.set(g.deckName, (perDeck.get(g.deckName) ?? 0) + 1);
  // Each media file a deck names, unpacked now, after the caps, and counted once for every deck that
  // keeps it, since Study stores a copy for each (the start council's reliability 6).
  let handed = 0;
  const keep = (name: string): Uint8Array | 'refused' | undefined => {
    const bytes = pkg.readMedia(name);
    if (bytes === undefined) return undefined;
    if (sniffMediaType(bytes) === null) return 'refused';
    handed += bytes.length;
    if (handed > limits.totalBytes) {
      throw new ApkgError("This package's decks would keep more pictures and sounds than this app reads in a browser, a file several decks name counted for each. In Anki, export fewer decks at a time, and import each.");
    }
    return bytes;
  };
  const built = groups.map((g) => toDeck(g, (perDeck.get(g.deckName) ?? 0) > 1, paths, keep));
  // Paths numbered once for all decks, linear in their number (the start council's reliability 8).
  const numbered = distinctPaths(built.map((d) => d.suggestedPath), { ignoreCase: true });
  const decks = built.map((d, i) => ({ ...d, suggestedPath: numbered[i] ?? d.suggestedPath }));
  const first = decks[0];
  if (first) first.warnings = pkg.warnings.map(issue).concat(first.warnings);
  return decks;
}

// A media file's name as a URL path segment and Markdown link both accept: letters, digits, '.',
// '_' and '-' kept, anything else '_', no leading dot.
export function safeMediaName(name: string): string {
  return name.normalize('NFC').replace(/[^\p{L}\p{N}._-]/gu, '_').replace(/^\./, '_');
}

// Every media name in the package → its path beside the deck, two names that clean to one (in any
// case) numbered -2, -3, … by distinctPaths, linearly (simplicity 1).
function mediaPaths(names: readonly string[]): Map<string, string> {
  const paths = distinctPaths(names.map((name) => `media/${safeMediaName(name)}`), { ignoreCase: true });
  return new Map(names.map((name, i) => [name, paths[i] ?? `media/${safeMediaName(name)}`]));
}

interface Group {
  deckName: string;
  notetype: AnkiNotetype;
  notes: AnkiNote[];
}

// The notes of each deck and note type; note types no note uses (a newer export holds every note
// type in the collection) make no deck.
function groupNotes(col: AnkiCollection): Group[] {
  const deckNames = new Map(col.decks.map((d) => [d.id, d.name]));
  const notetypes = new Map(col.notetypes.map((n) => [n.id, n]));
  const groups = new Map<string, Group>();
  for (const note of col.notes) {
    const notetype = notetypes.get(note.notetypeId);
    if (notetype === undefined) continue;
    const deckName = deckNames.get(note.deckId) ?? 'Default';
    const k = `${deckName}\u001f${notetype.id}`;
    const group = groups.get(k) ?? { deckName, notetype, notes: [] };
    group.notes.push(note);
    groups.set(k, group);
  }
  return [...groups.values()];
}

// Import's caps (Phase 3's R1 and R14, Task 0's ruling; IMPORT_LIMITS), on the collection's counts,
// before a note is read (readCollection's check): a deck's sides, the names a deck takes, and the
// side names every card keeps, over the whole package. A deck can add two sides to its note type's
// fields, its Tags and an Anki ID for its key, so both are counted (the start council's simplicity 6).
function checkCaps({ notetypes, decks, groups }: AnkiShape): void {
  const types = new Map(notetypes.map((n) => [n.id, n]));
  const deckNames = new Map(decks.map((d) => [d.id, d.name]));
  const counted: { sides: string[]; cards: number }[] = [];
  for (const g of groups) {
    const nt = types.get(g.notetypeId);
    if (nt === undefined) continue;
    const sides = readRecord(nt.css, nt.fields)?.sides ?? nt.fields;
    const wide = tooManySides(`The note type "${clip(nt.name)}", with sides for its tags and an Anki ID,`, sides.length + 2, IMPORT_LIMITS);
    if (wide) throw new ApkgError(wide.message);
    const long = longName(
      [
        { what: 'An Anki deck name', name: deckNames.get(g.deckId) },
        { what: 'A note type name', name: nt.name },
        ...sides.map((name, i) => ({ what: `Field ${i + 1} of "${clip(nt.name)}"`, name })),
      ],
      IMPORT_LIMITS.maxNameChars,
    );
    if (long) throw new ApkgError(long.message);
    counted.push({ sides: [...sides, ANKI_ID_SIDE, 'Tags'], cards: g.notes });
  }
  const tooMany = tooManyNameCopies('This package', counted, IMPORT_LIMITS.maxNameCopies);
  if (tooMany) throw new ApkgError(tooMany.message);
}

function uniqueName(base: string, taken: readonly string[]): string {
  let name = base;
  for (let n = 2; taken.includes(name); n++) name = `${base} ${n}`;
  return name;
}

/** "a", "b" and 3 more: names as a warning lists them, the first ten. */
const listed = (names: readonly string[]) =>
  `${names.slice(0, 10).map((name) => `"${clip(name)}"`).join(', ')}${names.length > 10 ? ` and ${names.length - 10} more` : ''}`;

function toDeck(
  g: Group,
  manyTypes: boolean,
  paths: ReadonlyMap<string, string>,
  keep: (name: string) => Uint8Array | 'refused' | undefined,
): ImportedDeck {
  const nt = g.notetype;
  const record = readRecord(nt.css, nt.fields);
  const sides = record ? [...record.sides] : [...nt.fields];
  const sideOf = new Map(nt.fields.map((field, i) => [field, sides[i] ?? field]));
  const notes: Issue[] = []; // the deck's own warnings, MAX_WARNINGS of them at most
  const used = new Set<string>();
  const missing = new Set<string>();
  let tts: string | undefined;
  const lost = nt.fields.map(() => 0); // values per field whose sub- or superscripts kept only their text
  const cards: Card[] = g.notes.map((note) => {
    const values: Record<string, string> = {};
    for (const [i, field] of nt.fields.entries()) {
      const html = note.fields[i] ?? '';
      const value = fieldToValue(html, paths);
      if (lostScripts(html)) lost[i] = (lost[i] ?? 0) + 1;
      values[sideOf.get(field) ?? field] = value.value;
      tts ??= value.ttsLang ?? undefined;
      for (const name of value.media) used.add(name);
      for (const name of value.missing) missing.add(name);
    }
    return { values, tags: [...note.tags] };
  });

  // Only a picture or a sound on the app's one allowlist, checked by content (council S5).
  const media = new Map<string, Uint8Array>();
  const refused: string[] = [];
  for (const name of used) {
    const path = paths.get(name);
    const bytes = keep(name);
    if (bytes === 'refused') refused.push(name);
    else if (path !== undefined && bytes !== undefined) media.set(path, bytes);
  }

  // A direction is its prompt and first revealed side (council G9): two card types that share both
  // are one direction, so the later one is left out.
  const directions: Direction[] = [];
  const ids = new Set<string>();
  for (const t of nt.templates) {
    const type = templateSides(t.qfmt, t.afmt, nt.fields);
    if (type === null) {
      notes.push(issue(`The card type "${clip(t.name)}" shows no field on its front, so it was left out.`));
      continue;
    }
    const d: Direction = { prompt: sideOf.get(type.direction.prompt) ?? type.direction.prompt, reveal: type.direction.reveal.map((f) => sideOf.get(f) ?? f) };
    if (type.speech) {
      tts ??= type.speech.lang;
      notes.push(issue(`The card type "${clip(t.name)}" speaks ${clip(sideOf.get(type.speech.side) ?? type.speech.side)} in Anki; here it shows the text.`));
    }
    if (ids.has(directionId(d))) {
      notes.push(issue(`The card type "${clip(t.name)}" starts from ${clip(d.prompt)} and shows ${clip(d.reveal[0] ?? 'nothing')} first, as an earlier one does, so it was left out.`));
    } else {
      ids.add(directionId(d));
      directions.push(d);
    }
  }
  if (directions.length === 0) directions.push({ prompt: sides[0] ?? '', reveal: sides.slice(1) });
  if (nt.cloze) {
    const occlusion = /image occlusion/i.test(nt.name) ? ', and an Image Occlusion picture shows without its masks' : '';
    notes.push(issue(`"${clip(nt.name)}" is a cloze note type: its cloze markup, such as {{c1::…}}, is kept as text, so its answers show on the front here${occlusion}; study it in Anki.`));
  }
  if (missing.size === 1) notes.push(issue(`The media file ${listed([...missing])} is named on a card but is not in the package.`));
  if (missing.size > 1) notes.push(issue(`The media files ${listed([...missing])} are named on cards but are not in the package.`));
  const allowed = 'PNG, JPEG, GIF, WebP, SVG, MP3, M4A, Ogg or WAV';
  if (refused.length === 1) notes.push(issue(`Left out the media file ${listed(refused)}: it is not a picture or sound this app shows (${allowed}).`));
  if (refused.length > 1) notes.push(issue(`Left out the media files ${listed(refused)}: they are not pictures or sounds this app shows (${allowed}).`));
  const scripts = lostScriptsNote(sides.slice(0, nt.fields.length), lost); // Task 4's ruling
  if (scripts) notes.push(scripts);

  const name = manyTypes ? `${g.deckName} · ${nt.name}` : g.deckName;
  const tagsSide = record?.tags ?? (cards.some((c) => c.tags.length > 0) ? uniqueName('Tags', sides) : undefined);
  // The key: the record's when it names every note by values filled and different on each; else the
  // sort field if every note fills it differently, else the first field that does, else a new side
  // holding each note's Anki ID.
  let key = record?.key ?? [];
  if (record === null || !keyed({ format: 'table', settings: { deck: name, sides, key, directions }, cards })) {
    const choice = chooseAnkiKey(sides.slice(0, nt.fields.length), cards.map((c) => c.values), nt.sortField, g.notes.map((n) => n.guid));
    key = choice.key;
    if (choice.added) {
      sides.push(choice.added.side);
      for (const [j, card] of cards.entries()) card.values[choice.added.side] = choice.added.values[j] ?? '';
    }
    if (choice.warning) notes.unshift(choice.warning);
  }
  // In the order the deck readers give a deck's settings, so a deck read back compares alike.
  const settings: DeckSettings = {
    deck: name,
    sides: tagsSide === undefined ? sides : [...sides, tagsSide],
    key,
    ...(tts === undefined ? {} : { tts }),
    directions,
    ...(tagsSide === undefined ? {} : { tags: tagsSide }),
  };
  const format: DeckFormat = cards.some((c) => Object.values(c.values).some((v) => v.includes('\n'))) ? 'blocks' : 'table';
  const deck: Deck = { format, settings, cards, ...(format === 'table' ? { table: { separator: '\t', html: false, headerLines: true } } : {}) };
  const warnings = notes.length > MAX_WARNINGS ? [...notes.slice(0, MAX_WARNINGS), issue(`And ${notes.length - MAX_WARNINGS} more warnings like these.`)] : notes;
  return {
    deck,
    media,
    suggestedPath: deckPath(g.deckName, manyTypes ? nt.name : null, format),
    // Whole, `flag` included: Phase 3's localDeck keeps the flagged ones as the deck's flags.
    warnings: warnings.concat(validateDeck(deck)),
    ...(record?.deck ? { from: record.deck } : {}),
  };
}

/** Whether every card has a key under the deck's key: filled and different on each (cardKey's rule). */
function keyed(deck: Deck): boolean {
  const seen = new Set<string>();
  for (const card of deck.cards) {
    const key = cardKey(deck, card);
    if (key === '' || seen.has(key)) return false;
    seen.add(key);
  }
  return true;
}

// "Languages::Chinese" → languages/chinese.txt; with its note type when the deck has several:
// languages/chinese-basic.txt. decksOf numbers a path taken twice.
function deckPath(deckName: string, notetypeName: string | null, format: DeckFormat): string {
  const levels = deckName.split('::');
  const last = levels.pop() ?? deckName;
  const file = suggestedPath(notetypeName === null ? last : `${last} ${notetypeName}`, format);
  // Phase 3's fileBase gives "" for a name with no letter or digit; suggestedPath's own fallback is "deck".
  return `${levels.map((level) => `${fileBase(level) || 'deck'}/`).join('')}${file}`;
}
```

`src/convert/types.ts`, in `ImportedDeck`, after `warnings`:

```ts
  /** The id of the deck it was exported from, as an Anki package from this app records it (Phase 4's Task 5): Study finds that deck by it. */
  from?: string;
```

`src/format/index.ts`: the settings line becomes

```ts
export { formatDirection, longName, nameFromFile, separatorFromHeader, tooManyNameCopies, tooManySides } from './settings';
```

`docs/architecture.md`: after the `longName` line, add

```ts
export function tooManySides(deckName: string, sides: number, limits: ReadLimits): Issue | null;  // Import's side cap: past limits.maxSides
```

the `ImportedDeck` line becomes

```ts
export interface ImportedDeck { deck: Deck; media: Map<string, Uint8Array>; suggestedPath: string; warnings: Issue[]; from?: string }
```

and in the `src/convert` block, the lines under its `// Phase 4` comment (whatever Phase 3 left there, the comment included) become:

```ts
// Phase 4 (ImportedDeck, ImportResult and chooseAnkiKey are Phase 3's)
export function readApkg(bytes: Uint8Array, limits?: ApkgLimits): Promise<ImportedDeck[]>;  // both layouts; one deck per Anki deck and note type
export function writeApkg(decks: { deck: Deck; media: Map<string, Uint8Array>; id?: string }[]): Promise<Uint8Array>;  // older layout; media by URL
export function cardTypeName(d: Direction): string;  // "Hanzi → English": one Anki card type per directionId
```

(each within the 160 characters `src/architecture.test.ts` allows; Tasks 8 and 9 put these three in the barrel).

- [ ] **Step 4: Run the checks; they pass.** `make test ARGS="src/convert/apkg-read.test.ts src/convert/apkg-record.test.ts"` (24 and 4 passed); `make anki-check` (its `apkg-real` step now `Tests  3 passed (3)`); then `make check`.

- [ ] **Step 5: Commit** `feat(convert): 🤖 read .apkg packages as decks, one per Anki deck and note type`, its body naming the caps on counts, the media after them and their per-copy count, `distinctPaths`, the warnings' cap, the record, and Step 2's lines.

- [ ] **Step 6: Review, look forward, close (Tier 1).** The review is given this task, S33, S34, S36, S37, S71, the spec's *The editor, import and export* and *Spreadsheets* (Import's caps), council G2, G9, S5 and S16, Phase 3's rulings R1 and R14, Dan's Q&A item 2, the start council's D2 and D7 to D9, and Q&A R3; it runs Phase 3's hostile-input checklist over `readApkg` (what one small thing is copied into each deck: a media file, counted per copy; each cap before its work; nothing worse than linear, counted by `Set.prototype.has`). Its checklist's injection line weighs the record as untrusted input: its size cap, its shape, and that a record that doesn't fit is ignored whole, never half-used. **Forward:** Task 6's round trip and Task 8's import consume `readApkg`, `readApkgImport` and `ImportedDeck.from`; Task 6 writes with `ankiFieldName` and `recordCss`; Phase 5's editor opens these decks like any other. **Docs:** `docs/architecture.md` (Step 3); grep the docs for `ImportedDeck` and `readApkg` and fix any line this made untrue. **Close:** **Now** `Task 6: writeApkg and ankiGuid, checked by Anki's own import, open.`; the spec's S33, S34 and S36 rows `built`.

***

### Task 6: writeApkg and ankiGuid, checked by Anki's own import

**Tier:** 1 (it writes HTML and card templates Anki renders, and decides a note's identity; Phase 3's retro, R15) · **Scenarios:** S35, S37

The start council's Critical (security 1, Dan's Q&A item 2): the plan wrote side names into Anki's card templates raw, so a deck with a side named `x}}<img src=x onerror=alert(1) y="` ran script in Anki, and honest names such as `/ipa/` and `Say "it"` broke every card ("Back template has a problem"). Dan chose "Map, and record": each side becomes a field under the name Anki gives it (`ankiFieldName`), the only name a template holds, its label escaped; Export refuses a side that leaves no name and two that leave one; card types are named from field names, since Anki drops the same characters from them (seen in this re-plan's run: a card type named with `"` came back without it, and the second import skipped the note as conflicting); and the note type's CSS records the real side names, the key, the tags side and the deck's own id, which Task 5 reads back. The council also found `make anki-check` marking S35 verified while asserting only counts (goal fit 2), the media list's clash loop quadratic (reliability 8), and each insert committed on its own (reliability 13). So `import` asserts each note's fields, tags and card types against the package, gives a card a review between the imports and asserts it survives, and renders every card, failing on a template error or an `onerror`; `MediaFiles` keeps maps; the inserts are one transaction. S37's sample keys on Hanzi and Pinyin, with a second 行 (D2), and a third sample deck carries the names that broke the templates.

**Files:**
- Create: `src/convert/apkg-write.ts`
- Create: `src/convert/fixtures/sample-decks.ts` (test-only)
- Modify: `scripts/anki_check.py` (the `import` command), `Makefile` (`anki-check`: two more steps)
- Create: `.github/workflows/anki-check.yml` (monthly, council R15)
- Test: `src/convert/apkg-write.test.ts` (S35), `src/convert/apkg-roundtrip.test.ts` (S37), `src/convert/apkg-sample.test.ts` (for `make anki-check`), `src/anki-check-workflow.test.ts`

**Interfaces:**
- Consumes: Phase 1's `cardKey(deck, card): string` (key sides joined with " · "), `studySides(deck): string[]`, `clip`, `Deck` (`settings.key: string[]`), `Direction`, `classifyValue` (S37's test), and `yaml`'s `parse` (the workflow test); Phase 1's CI pins (`actions/checkout` v7.0.1, `actions/setup-node` v7.1.0, `astral-sh/setup-uv` v10.2.0 with uv 0.12.18, each by SHA) and `npm ci --ignore-scripts` (council S8); Phase 2's `directionId`; Phase 3's `escapeHtml`, `markdownToHtml` (S37's test); Task 1's `openDatabase`; Task 3's `SCHEMA_11`; Task 4's `valueToField`, `stripHtml`; Task 5's `ankiFieldName`, `recordCss`, `readApkg`, `ImportedDeck.from`, `pngBytes`, `mp3Bytes`.
- Produces, in `src/convert/apkg-write.ts`: `interface ApkgExport { deck: Deck; media: Map<string, Uint8Array>; id?: string }`, `ankiGuid(deckName: string, key: string): string`, `ankiId(seed: string): number`, `cardTypeName(d: Direction): string`, `ANKI_CSS: string`, `writeWork` (tests only), `writeApkg(decks: ApkgExport[]): Promise<Uint8Array>`. `src/convert/fixtures/sample-decks.ts`: `HSK`, `HSK_MEDIA`, `REACTIONS`, `ODD_NAMES`. `scripts/anki_check.py import FIRST SECOND`; `make anki-check` importing two exports with Anki's own code; the `anki-check` workflow.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Write the failing tests.** `src/convert/fixtures/sample-decks.ts`:

```ts
// Test-only decks for the .apkg export tests (S35, S37).
import type { Deck } from '../../format';
import { mp3Bytes, pngBytes } from './apkg-builder';

// Keyed on two sides, as the HSK recipe is: 行 is xíng and háng (the start council's goal fit 1).
export const HSK: Deck = {
  format: 'table',
  table: { separator: '|', html: false, headerLines: true },
  settings: {
    deck: 'HSK 1',
    sides: ['English', 'Hanzi', 'Pinyin', 'Audio', 'Picture', 'Tags'],
    key: ['Hanzi', 'Pinyin'],
    tts: 'zh-CN',
    tags: 'Tags',
    directions: [
      { prompt: 'Hanzi', reveal: ['English', 'Pinyin', 'Audio'] },
      { prompt: 'English', reveal: ['Hanzi', 'Pinyin', 'Picture'] },
    ],
  },
  cards: [
    { values: { English: 'hello', Hanzi: '你好', Pinyin: 'nǐ hǎo', Audio: 'tts:你好', Picture: '![wave](media/pic.png)' }, tags: ['hsk1', 'greeting'] },
    { values: { English: 'thank you', Hanzi: '谢谢', Pinyin: '**xiè** xie', Audio: '[sound:media/xie.mp3]', Picture: '' }, tags: ['hsk1'] },
    { values: { English: 'squared, as in $x^2$', Hanzi: '平方', Pinyin: 'píng fāng', Audio: '', Picture: '' }, tags: [] },
    { values: { English: 'to walk', Hanzi: '行', Pinyin: 'xíng', Audio: '', Picture: '' }, tags: [] },
    { values: { English: 'a row', Hanzi: '行', Pinyin: 'háng', Audio: '', Picture: '' }, tags: [] },
  ],
};

export const HSK_MEDIA = new Map([
  ['media/pic.png', pngBytes('wave')],
  ['media/xie.mp3', mp3Bytes('xie')],
]);

export const REACTIONS: Deck = {
  format: 'table',
  table: { separator: '|', html: false, headerLines: true },
  settings: {
    deck: 'Named reactions',
    sides: ['Name', 'Reaction'],
    key: ['Name'],
    directions: [{ prompt: 'Name', reveal: ['Reaction'] }],
  },
  cards: [{ values: { Name: 'Fischer esterification', Reaction: 'smiles:CC(=O)O.OCC>>CC(=O)OCC.O' }, tags: [] }],
};

// Side names Anki's field names can't hold as written (the start council's security 1): a slash, quotes,
// and braces with markup after them, which written raw into a template ran script in Anki.
export const ODD_NAMES: Deck = {
  format: 'table',
  table: { separator: '|', html: false, headerLines: true },
  settings: {
    deck: 'Odd names',
    sides: ['/ipa/', 'Say "it"', 'x}}<img src=x onerror=alert(1) y="'],
    key: ['/ipa/'],
    directions: [{ prompt: '/ipa/', reveal: ['Say "it"', 'x}}<img src=x onerror=alert(1) y="'] }],
  },
  cards: [{ values: { '/ipa/': 'xíng', 'Say "it"': '行', 'x}}<img src=x onerror=alert(1) y="': 'walk' }, tags: [] }],
};
```

`src/convert/apkg-write.test.ts` (S35's part that runs without Anki; Review Focus 4's templates):

```ts
import { unzipSync } from 'fflate';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Deck } from '../format';
import { ankiGuid, ankiId, writeApkg, writeWork, type ApkgExport } from './apkg-write';
import { mp3Bytes, pngBytes } from './fixtures/apkg-builder';
import { HSK, HSK_MEDIA, ODD_NAMES, REACTIONS } from './fixtures/sample-decks';
import { openDatabase } from './sqlite';

const NOW = new Date('2026-12-01T10:00:00Z');
const text = (bytes: Uint8Array | undefined) => new TextDecoder().decode(bytes);

interface Written {
  files: Record<string, Uint8Array>;
  ver: number;
  models: Record<string, { id: number; name: string; mod: number; sortf: number; css: string; flds: { name: string }[]; tmpls: { name: string; qfmt: string; afmt: string }[] }>;
  decks: Record<string, { name: string }>;
  notes: { id: number; guid: string; mid: number; mod: number; tags: string; flds: string[] }[];
  cards: { nid: number; did: number; ord: number; due: number }[];
}

async function write(decks: ApkgExport[], at = NOW): Promise<Written> {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(at);
  const files = unzipSync(await writeApkg(decks));
  const collection = files['collection.anki21'];
  if (!collection) throw new Error('no collection.anki21');
  const db = await openDatabase(collection);
  const rows = (sql: string) => db.exec(sql)[0]?.values ?? [];
  const [col] = rows('SELECT ver, models, decks FROM col');
  const written: Written = {
    files,
    ver: Number(col?.[0]),
    models: JSON.parse(String(col?.[1])) as Written['models'],
    decks: JSON.parse(String(col?.[2])) as Written['decks'],
    notes: rows('SELECT id, guid, mid, mod, tags, flds FROM notes ORDER BY id').map(([id, guid, mid, mod, tags, flds]) => ({
      id: Number(id),
      guid: String(guid),
      mid: Number(mid),
      mod: Number(mod),
      tags: String(tags),
      flds: String(flds).split('\u001f'),
    })),
    cards: rows('SELECT nid, did, ord, due FROM cards ORDER BY id').map(([nid, did, ord, due]) => ({
      nid: Number(nid),
      did: Number(did),
      ord: Number(ord),
      due: Number(due),
    })),
  };
  db.close();
  return written;
}

afterEach(() => {
  vi.useRealTimers();
});

describe('ankiGuid', () => {
  it('is fixed by the deck name and the key, in Anki’s alphabet', () => {
    expect(ankiGuid('HSK 1', '你好')).toBe('KOCdI4j%(F');
    expect(ankiGuid('HSK 1', '你好')).toBe(ankiGuid('HSK 1', '你好'));
    expect(ankiGuid('HSK 1', '谢谢')).not.toBe(ankiGuid('HSK 1', '你好'));
    expect(ankiGuid('HSK 2', '你好')).not.toBe(ankiGuid('HSK 1', '你好'));
  });
});

describe('writeApkg (S35)', () => {
  it('writes the older layout: collection.anki21 of schema 11, a JSON media map, the media, no meta', async () => {
    const w = await write([{ deck: HSK, media: HSK_MEDIA }]);
    expect(Object.keys(w.files).sort()).toEqual(['0', '1', 'collection.anki21', 'media']);
    expect(w.ver).toBe(11);
    expect(JSON.parse(text(w.files.media))).toEqual({ 0: 'pic.png', 1: 'xie.mp3' });
    expect([text(w.files['0']), text(w.files['1'])]).toEqual([text(pngBytes('wave')), text(mp3Bytes('xie'))]);
  });

  it('makes one note type with every side as a field, a card type per direction and the Hanzi grid CSS', async () => {
    const w = await write([{ deck: HSK, media: HSK_MEDIA }]);
    const nt = w.models[String(ankiId('notetype\u001fHSK 1'))];
    expect(nt?.name).toBe('flashcards: HSK 1');
    expect(nt?.flds.map((f) => f.name)).toEqual(['English', 'Hanzi', 'Pinyin', 'Audio', 'Picture']);
    expect(nt?.sortf).toBe(1);
    expect(nt?.tmpls.map((t) => [t.name, t.qfmt])).toEqual([
      ['Hanzi → English', '{{Hanzi}}'],
      ['English → Hanzi', '{{English}}'],
    ]);
    expect(nt?.tmpls[0]?.afmt).toBe(
      [
        '{{FrontSide}}',
        '',
        '<hr id=answer>',
        '',
        '{{#English}}<div class="side"><div class="side-name">English</div>{{English}}</div>{{/English}}',
        '{{#Pinyin}}<div class="side"><div class="side-name">Pinyin</div>{{Pinyin}}</div>{{/Pinyin}}',
        '{{#Audio}}<div class="side"><div class="side-name">Audio</div>{{Audio}}</div>{{/Audio}}',
      ].join('\n'),
    );
    expect(nt?.css).toContain('.hanzi-cell');
    // The record, for this app to read back (Dan's Phase 4 Q&A item 2).
    expect(nt?.css).toContain('/* flashcards: {"sides":["English","Hanzi","Pinyin","Audio","Picture"],"key":["Hanzi","Pinyin"],"tags":"Tags"} */');
    expect(w.decks[String(ankiId('deck\u001fHSK 1'))]?.name).toBe('HSK 1');
  });

  it('writes a note per card with GUIDs from the deck name and key, its tags, and its media by Anki name', async () => {
    const w = await write([{ deck: HSK, media: HSK_MEDIA }]);
    expect(w.notes.map((n) => [n.guid, n.tags, n.mod])).toEqual([
      [ankiGuid('HSK 1', '你好 · nǐ hǎo'), ' hsk1 greeting ', NOW.getTime() / 1000],
      [ankiGuid('HSK 1', '谢谢 · **xiè** xie'), ' hsk1 ', NOW.getTime() / 1000],
      [ankiGuid('HSK 1', '平方 · píng fāng'), '', NOW.getTime() / 1000],
      [ankiGuid('HSK 1', '行 · xíng'), '', NOW.getTime() / 1000],
      [ankiGuid('HSK 1', '行 · háng'), '', NOW.getTime() / 1000],
    ]);
    const [hello, thanks] = w.notes;
    expect(hello?.flds[1]).toContain('class="hanzi-cell"');
    expect(hello?.flds[3]).toBe('[anki:tts lang=zh_CN]你好[/anki:tts]');
    expect(hello?.flds[4]).toContain('src="pic.png"');
    expect(thanks?.flds[3]).toBe('[sound:xie.mp3]');
    expect(w.notes.every((n) => n.id <= NOW.getTime())).toBe(true);
  });

  it('makes a card per note and direction, none for an empty prompt', async () => {
    const noEnglish: Deck = { ...HSK, cards: [{ values: { Hanzi: '好', English: '' }, tags: [] }] };
    const w = await write([{ deck: noEnglish, media: new Map() }]);
    expect(w.cards.map((c) => c.ord)).toEqual([0]);
    expect(w.cards[0]?.did).toBe(ankiId('deck\u001fHSK 1'));
  });

  it('exports again with the same GUIDs and note type and a later mod, so Anki updates the notes', async () => {
    const first = await write([{ deck: HSK, media: HSK_MEDIA }]);
    const later = await write([{ deck: HSK, media: HSK_MEDIA }], new Date(NOW.getTime() + 60_000));
    expect(later.notes.map((n) => [n.guid, n.mid])).toEqual(first.notes.map((n) => [n.guid, n.mid]));
    expect(later.notes.every((n, i) => n.mod > (first.notes[i]?.mod ?? Infinity))).toBe(true);
  });

  it('exports several decks, sharing a media file only when its bytes match', async () => {
    const other: ApkgExport = {
      deck: REACTIONS,
      media: new Map([
        ['img/pic.png', pngBytes('another')],
        ['media/xie.mp3', mp3Bytes('xie')],
      ]),
    };
    const w = await write([{ deck: HSK, media: HSK_MEDIA }, other]);
    expect(JSON.parse(text(w.files.media))).toEqual({ 0: 'pic.png', 1: 'xie.mp3', 2: 'pic-2.png' });
    expect(Object.keys(w.models)).toHaveLength(2);
    expect(w.notes.find((n) => n.guid === ankiGuid('Named reactions', 'Fischer esterification'))?.flds[1]).toBe(
      'smiles:CC(=O)O.OCC&gt;&gt;CC(=O)OCC.O',
    );
  });

  it('makes two card types from one side when they show different sides first, and refuses two that match (council G9)', async () => {
    const twoFromHanzi: Deck = {
      ...HSK,
      settings: {
        ...HSK.settings,
        directions: [
          { prompt: 'Hanzi', reveal: ['Pinyin'] },
          { prompt: 'Hanzi', reveal: ['English', 'Pinyin'] },
        ],
      },
    };
    const w = await write([{ deck: twoFromHanzi, media: HSK_MEDIA }]);
    expect(w.models[String(ankiId('notetype\u001fHSK 1'))]?.tmpls.map((t) => t.name)).toEqual(['Hanzi → Pinyin', 'Hanzi → English']);
    const same: Deck = { ...HSK, settings: { ...HSK.settings, directions: [{ prompt: 'Hanzi', reveal: ['English'] }, { prompt: 'Hanzi', reveal: ['English', 'Pinyin'] }] } };
    await expect(writeApkg([{ deck: same, media: new Map() }])).rejects.toThrow(
      'Two card types in "HSK 1" start from Hanzi and show English first; Anki needs each to differ.',
    );
  });

  it("names each field as Anki would and only so in the templates, the real names in its record, and escapes each label (the start council's security 1)", async () => {
    const w = await write([{ deck: ODD_NAMES, media: new Map(), id: 'local:odd-names.txt' }]);
    const nt = w.models[String(ankiId('notetype\u001fOdd names'))];
    const fields = ['ipa/', 'Say it', 'x<img src=x onerror=alert(1) y='];
    expect(nt?.flds.map((f) => f.name)).toEqual(fields);
    for (const template of nt?.tmpls.flatMap((t) => [t.qfmt, t.afmt]) ?? []) {
      // Every reference names a field (or FrontSide), and outside them is the app's own markup alone.
      const refs = [...template.matchAll(/\{\{([#/^]?)([^{}]*)\}\}/g)].map((m) => m[2] ?? '');
      expect(refs.every((ref) => fields.includes(ref) || ref === 'FrontSide')).toBe(true);
      const outside = template.replace(/\{\{[^{}]*\}\}/g, '').replace(/<div class="side(?:-name)?">|<\/div>|<hr id=answer>/g, '');
      expect(outside).not.toContain('<');
    }
    expect(nt?.tmpls[0]?.afmt).toContain('<div class="side-name">x}}&lt;img src=x onerror=alert(1) y=&quot;</div>');
    expect(nt?.css).toContain('"deck":"local:odd-names.txt"');
  });

  it('refuses a side that leaves no Anki field name, and two sides Anki would name alike', async () => {
    const hash: Deck = { ...ODD_NAMES, settings: { ...ODD_NAMES.settings, sides: ['Front', '#'], key: ['Front'], directions: [{ prompt: 'Front', reveal: ['#'] }] } };
    await expect(writeApkg([{ deck: hash, media: new Map() }])).rejects.toThrow(
      'The side "#" in "Odd names" leaves no name for an Anki field, which drops : { } and " and a leading #, / or ^. Rename it, then export again.',
    );
    const alike: Deck = { ...ODD_NAMES, settings: { ...ODD_NAMES.settings, sides: ['/ipa/', 'IPA/'], key: ['/ipa/'], directions: [{ prompt: '/ipa/', reveal: ['IPA/'] }] } };
    await expect(writeApkg([{ deck: alike, media: new Map() }])).rejects.toThrow(
      'The sides "/ipa/" and "IPA/" in "Odd names" would both be the Anki field "IPA/"; rename one, then export again.',
    );
  });

  it("numbers 2,000 media files with one name in time linear in their number (the start council's reliability 8)", async () => {
    const media = new Map(Array.from({ length: 2_000 }, (_, i) => [`m${i}/pic.png`, pngBytes(String(i))]));
    writeWork.names = 0;
    const w = await write([{ deck: REACTIONS, media }]);
    expect(Object.keys(JSON.parse(text(w.files.media)) as object)).toHaveLength(2_000);
    expect(writeWork.names).toBeLessThanOrEqual(2 * 2_000);
  });

  it('refuses two decks with one name', async () => {
    await expect(writeApkg([{ deck: HSK, media: new Map() }, { deck: HSK, media: new Map() }])).rejects.toThrow(
      'Two decks are both named "HSK 1"; rename one to export them together.',
    );
  });
});
```

`src/convert/apkg-roundtrip.test.ts` (S37):

```ts
import { describe, expect, it } from 'vitest';
import { classifyValue } from '../format';
import { readApkg } from './apkg-read';
import { writeApkg } from './apkg-write';
import { mp3Bytes } from './fixtures/apkg-builder';
import { HSK, HSK_MEDIA, ODD_NAMES, REACTIONS } from './fixtures/sample-decks';
import { markdownToHtml } from './html';

const entries = (media: Map<string, Uint8Array> | undefined) =>
  [...(media ?? [])].map(([path, bytes]) => [path, new TextDecoder().decode(bytes)]);

// Markdown may come back spelled differently (`*a*` as `_a_`); it must mean the same.
const same = (value: string) => (classifyValue(value) === 'markdown' ? markdownToHtml(value) : value);

describe('an .apkg exported, then imported here (S37)', () => {
  it('keeps the sides, directions, key, tts, tags and media, two-side keys and odd side names included, and names the deck it came from', async () => {
    const [hsk, reactions, odd] = await readApkg(
      await writeApkg([
        { deck: HSK, media: HSK_MEDIA, id: 'local:hsk-1.txt' },
        { deck: REACTIONS, media: new Map() },
        { deck: ODD_NAMES, media: new Map() },
      ]),
    );
    expect(hsk?.deck.settings).toEqual(HSK.settings); // keyed on Hanzi and Pinyin, 行 twice (the start council's goal fit 1)
    expect(reactions?.deck.settings).toEqual(REACTIONS.settings);
    expect(odd?.deck.settings).toEqual(ODD_NAMES.settings);
    expect(odd?.deck.cards).toEqual(ODD_NAMES.cards);
    expect([hsk?.from, reactions?.from]).toEqual(['local:hsk-1.txt', undefined]);
    expect(hsk?.deck.cards.map((c) => c.tags)).toEqual(HSK.cards.map((c) => c.tags));
    for (const [i, card] of HSK.cards.entries()) {
      for (const [side, value] of Object.entries(card.values)) {
        expect(same(hsk?.deck.cards[i]?.values[side] ?? '')).toBe(same(value));
      }
    }
    expect(reactions?.deck.cards[0]?.values.Reaction).toBe('smiles:CC(=O)O.OCC>>CC(=O)OCC.O');
    expect(entries(hsk?.media)).toEqual(entries(HSK_MEDIA));
    expect([hsk?.suggestedPath, reactions?.suggestedPath, odd?.suggestedPath]).toEqual(['hsk-1.txt', 'named-reactions.txt', 'odd-names.txt']);
    expect(hsk?.warnings).toEqual([]);
  });

  it('brings media kept outside media/ back into media/, with the values naming it', async () => {
    const deck = { ...HSK, cards: [{ values: { Hanzi: '谢谢', English: 'thanks', Audio: '[sound:audio/xie.mp3]' }, tags: [] }] };
    const [back] = await readApkg(await writeApkg([{ deck, media: new Map([['audio/xie.mp3', mp3Bytes('xie')]]) }]));
    expect(back?.deck.cards[0]?.values.Audio).toBe('[sound:media/xie.mp3]');
    expect(entries(back?.media)).toEqual(entries(new Map([['media/xie.mp3', mp3Bytes('xie')]])));
  });
});
```

`src/convert/apkg-sample.test.ts`:

```ts
import { statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Deck } from '../format';
import { writeApkg } from './apkg-write';
import { HSK, HSK_MEDIA, ODD_NAMES, REACTIONS } from './fixtures/sample-decks';

// `make anki-check` sets APKG_OUT to its folder: this file writes first.apkg, and a minute later
// second.apkg with one card changed, for scripts/anki_check.py import to load into Anki's own
// code: HSK 1 keyed on two sides, Named reactions, and Odd names, whose side names Anki's field names
// can't hold as written. Every other run skips it.
const out = process.env.APKG_OUT ?? '';

afterEach(() => {
  vi.useRealTimers();
});

describe.runIf(out !== '')('two exports for Anki to import', () => {
  it('writes first.apkg and second.apkg', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const decks = (hsk: Deck) => [
      { deck: hsk, media: HSK_MEDIA },
      { deck: REACTIONS, media: new Map<string, Uint8Array>() },
      { deck: ODD_NAMES, media: new Map<string, Uint8Array>() },
    ];
    vi.setSystemTime(new Date('2026-12-01T10:00:00Z'));
    writeFileSync(join(out, 'first.apkg'), await writeApkg(decks(HSK)));
    const changed: Deck = {
      ...HSK,
      cards: HSK.cards.map((c) => (c.values.Hanzi === '你好' ? { ...c, values: { ...c.values, English: 'hello there' } } : c)),
    };
    vi.setSystemTime(new Date('2026-12-01T10:01:00Z'));
    writeFileSync(join(out, 'second.apkg'), await writeApkg(decks(changed)));
    expect(statSync(join(out, 'second.apkg')).size).toBeGreaterThan(0);
  });
});
```

`src/anki-check-workflow.test.ts`:

```ts
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

interface Workflow {
  on: { schedule?: { cron: string }[]; workflow_dispatch?: unknown };
  permissions: Record<string, string>;
  jobs: Record<string, { steps: { uses?: string; run?: string }[] }>;
}

const workflow = parse(readFileSync('.github/workflows/anki-check.yml', 'utf8')) as Workflow;
const steps = Object.values(workflow.jobs).flatMap((job) => job.steps);

describe('the monthly Anki check (council R15)', () => {
  it('runs make anki-check each month and by hand', () => {
    expect(workflow.on.schedule?.map((s) => s.cron)).toEqual(['23 7 1 * *']);
    expect(workflow.on).toHaveProperty('workflow_dispatch');
    expect(steps.flatMap((s) => (s.run === undefined ? [] : [s.run]))).toEqual(['npm ci --ignore-scripts', 'make anki-check']);
  });

  it('only reads the repo, and pins every action by its commit', () => {
    expect(workflow.permissions).toEqual({ contents: 'read' });
    for (const step of steps) if (step.uses !== undefined) expect(step.uses).toMatch(/@[0-9a-f]{40}$/);
  });
});
```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/convert/apkg-write.test.ts`. Expected: FAIL, `Failed to resolve import "./apkg-write" from "src/convert/apkg-write.test.ts". Does the file exist?` `make test ARGS=src/anki-check-workflow.test.ts`. Expected: FAIL, `ENOENT: no such file or directory, open '.github/workflows/anki-check.yml'`.

- [ ] **Step 3: Write the code,** `src/convert/apkg-write.ts`:

```ts
import { strToU8, zipSync, type Zippable } from 'fflate';
import { cardKey, clip, studySides, type Deck, type Direction } from '../format';
import { directionId } from '../progress';
import { SCHEMA_11 } from './anki-schema';
import { stripHtml, valueToField } from './apkg-fields';
import { ankiFieldName, recordCss } from './apkg-record';
import { escapeHtml } from './html';
import { openDatabase } from './sqlite';

// Decks as an .apkg in the older layout (collection.anki21, schema 11, a JSON media map), which
// current Anki imports: one note type per deck with every side but the tags side as a field, a
// card type per direction, notes tagged from the tags side, GUIDs from the deck name and key. A side
// becomes a field under the name Anki gives it (ankiFieldName), the only name a template holds, and
// the note type's CSS records the real names, the key, the tags side and the deck's own id, for this
// app to read back (Dan's Phase 4 Q&A item 2).

export interface ApkgExport {
  deck: Deck;
  media: Map<string, Uint8Array>; // URLs as the deck's values write them → bytes
  id?: string; // the deck's own id (a LoadedDeck's), recorded so an import finds it again
}

const MASK_64 = (1n << 64n) - 1n;

function fnv1a64(text: string): bigint {
  let hash = 0xcbf29ce484222325n;
  for (const byte of strToU8(text)) hash = ((hash ^ BigInt(byte)) * 0x100000001b3n) & MASK_64;
  return hash;
}

// Anki's own GUID alphabet (rslib/src/notes/mod.rs, base91_u64).
const GUID_ALPHABET = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!#$%&()*+,-./:;<=>?@[]^_`{|}~';

// Anki matches an imported note to one it has by GUID (apkg/import/notes.rs), so a GUID made
// from the deck name and the key makes a later export update the notes the first one added.
export function ankiGuid(deckName: string, key: string): string {
  let n = fnv1a64(`${deckName}\u001f${key}`);
  let guid = '';
  while (n > 0n) {
    guid = GUID_ALPHABET.charAt(Number(n % 91n)) + guid;
    n /= 91n;
  }
  return guid === '' ? 'a' : guid;
}

// A stable id for a deck's note type and Anki deck, in the range of Anki's own millisecond ids
// (2001 to 2017), so a later export names the same note type.
export function ankiId(seed: string): number {
  return 1_000_000_000_000 + Number(fnv1a64(seed) % 500_000_000_000n);
}

export const ANKI_CSS = `.card {
  font-family: system-ui, -apple-system, "Segoe UI", "Noto Sans", "PingFang SC", "Microsoft YaHei", sans-serif;
  font-size: 22px;
  text-align: center;
  color: #1d1d1f;
  background-color: #ffffff;
}
.card.nightMode, .night_mode .card { color: #f2f2f2; background-color: #1e1e1e; }
.side { margin: 0.8em 0; }
.side-name { font-size: 0.6em; letter-spacing: 0.05em; text-transform: uppercase; opacity: 0.6; }
.hanzi-grid { display: inline-flex; gap: 0.15em; }
.hanzi-cell {
  display: inline-block;
  width: 1.5em;
  height: 1.5em;
  line-height: 1.5em;
  font-size: 2.4em;
  border: 2px solid #c0392b;
  background-image:
    linear-gradient(to right, transparent calc(50% - 0.5px), rgba(192, 57, 43, 0.45) calc(50% - 0.5px), rgba(192, 57, 43, 0.45) calc(50% + 0.5px), transparent calc(50% + 0.5px)),
    linear-gradient(to bottom, transparent calc(50% - 0.5px), rgba(192, 57, 43, 0.45) calc(50% - 0.5px), rgba(192, 57, 43, 0.45) calc(50% + 0.5px), transparent calc(50% + 0.5px));
}
`;

// A card type's name: its prompt and first revealed side, which identify a direction (council G9),
// each as its field is named, since Anki drops the same characters from a card type's name. Anki
// matches card types by name, so the name stays the same while later reveals change.
export function cardTypeName(d: Direction): string {
  const prompt = ankiFieldName(d.prompt);
  return d.reveal[0] === undefined ? prompt : `${prompt} → ${ankiFieldName(d.reveal[0])}`;
}

// Each revealed side under its name, escaped, its field named by `field`: a side's name reaches the
// template only as a field name Anki takes, never raw (the start council's security 1).
function answerFormat(reveal: string[], field: (side: string) => string): string {
  const sides = reveal.map((side) => {
    const name = field(side);
    return `{{#${name}}}<div class="side"><div class="side-name">${escapeHtml(side)}</div>{{${name}}}</div>{{/${name}}}`;
  });
  return ['{{FrontSide}}', '', '<hr id=answer>', '', ...sides].join('\n');
}

// Anki's default deck options (rslib/src/deckconfig/schema11.rs), with the keys schema 11 requires.
const DECK_CONFIG = {
  id: 1,
  mod: 0,
  name: 'Default',
  usn: 0,
  maxTaken: 60,
  autoplay: true,
  timer: 0,
  replayq: true,
  dyn: false,
  new: { bury: false, delays: [1, 10], initialFactor: 2500, ints: [1, 4, 0], order: 1, perDay: 20 },
  rev: { bury: false, ease4: 1.3, ivlFct: 1, maxIvl: 36500, perDay: 200, hardFactor: 1.2 },
  lapse: { delays: [10], leechAction: 1, leechFails: 8, minInt: 1, mult: 0 },
};

function deckJson(id: number, name: string, now: number) {
  return {
    id,
    name,
    mod: now,
    usn: -1,
    lrnToday: [0, 0],
    revToday: [0, 0],
    newToday: [0, 0],
    timeToday: [0, 0],
    collapsed: false,
    browserCollapsed: false,
    desc: '',
    dyn: 0,
    conf: 1,
    extendNew: 0,
    extendRev: 0,
  };
}

/** For tests: the names MediaFiles tries, at least one a file (work, never time). */
export const writeWork = { names: 0 };

// Anki keeps media in one flat folder: each file takes its URL's last segment as its name; a file with
// the bytes of the one already under its name is that file, and any other gets -2, -3, … before its
// extension, counted from where its name's last clash left off, so the numbering stays linear (the
// start council's reliability 8).
class MediaFiles {
  readonly files = new Map<string, Uint8Array>(); // Anki name → bytes, in the order added
  private readonly next = new Map<string, number>();

  add(media: Map<string, Uint8Array>): Map<string, string> {
    const names = new Map<string, string>();
    for (const [url, bytes] of media) names.set(url, this.place(ankiMediaName(url), bytes));
    return names;
  }

  private place(base: string, bytes: Uint8Array): string {
    writeWork.names += 1;
    const held = this.files.get(base);
    if (held === undefined || sameBytes(held, bytes)) {
      this.files.set(base, bytes);
      return base;
    }
    const dot = base.lastIndexOf('.');
    for (let n = this.next.get(base) ?? 2; ; n++) {
      writeWork.names += 1;
      const name = dot > 0 ? `${base.slice(0, dot)}-${n}${base.slice(dot)}` : `${base}-${n}`;
      if (!this.files.has(name)) {
        this.files.set(name, bytes);
        this.next.set(base, n + 1);
        return name;
      }
    }
  }
}

function ankiMediaName(url: string): string {
  const path = url.split(/[?#]/)[0] ?? url;
  let last = path.slice(path.lastIndexOf('/') + 1);
  try {
    last = decodeURIComponent(last);
  } catch {
    // keep it as written
  }
  return last.replace(/[\\/:*?"<>|[\]^]/g, '_') || 'media';
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((byte, i) => byte === b[i]);
}

// Notes and cards get ids from about a day before now: Anki rewrites ids later than tomorrow.
const ID_BASE_OFFSET = 100_000_000;

export async function writeApkg(decks: ApkgExport[]): Promise<Uint8Array> {
  if (decks.length === 0) throw new Error('Choose at least one deck to export.');
  const names = decks.map((d) => d.deck.settings.deck);
  const twice = names.find((name, i) => names.indexOf(name) !== i);
  if (twice !== undefined) throw new Error(`Two decks are both named "${twice}"; rename one to export them together.`);

  const nowMs = Date.now();
  const now = Math.floor(nowMs / 1000);
  const idBase = nowMs - ID_BASE_OFFSET;
  const mediaFiles = new MediaFiles();
  const models: Record<string, unknown> = {};
  const ankiDecks: Record<string, unknown> = { 1: deckJson(1, 'Default', now) };
  const notes: (number | string)[][] = [];
  const cards: (number | string)[][] = [];

  for (const { deck, media, id } of decks) {
    const name = deck.settings.deck;
    const fields = studySides(deck);
    if (fields.length === 0) throw new Error(`The deck "${name}" has no sides to export.`);
    // Each side's field name, by Anki's own rule: refused when one has none, or two would share one
    // (Anki's names are unique whatever their case).
    const fieldNames = fields.map(ankiFieldName);
    const blank = fields.find((_, i) => fieldNames[i] === '');
    if (blank !== undefined) {
      throw new Error(`The side "${clip(blank)}" in "${name}" leaves no name for an Anki field, which drops : { } and " and a leading #, / or ^. Rename it, then export again.`);
    }
    const folded = fieldNames.map((n) => n.toLowerCase());
    const shared = folded.findIndex((n, i) => folded.indexOf(n) !== i);
    if (shared >= 0) {
      const first = fields[folded.indexOf(folded[shared] ?? '')] ?? '';
      throw new Error(`The sides "${clip(first)}" and "${clip(fields[shared] ?? '')}" in "${name}" would both be the Anki field "${clip(fieldNames[shared] ?? '')}"; rename one, then export again.`);
    }
    const fieldOf = (side: string) => fieldNames[fields.indexOf(side)] ?? side;
    const ntid = ankiId(`notetype\u001f${name}`);
    const did = ankiId(`deck\u001f${name}`);
    const mediaNames = mediaFiles.add(media);
    const valid = deck.settings.directions.filter((d) => fields.includes(d.prompt));
    const directions: Direction[] = valid.length > 0 ? valid : [{ prompt: fields[0] ?? '', reveal: fields.slice(1) }];
    const ids = directions.map(directionId);
    const twice = directions.find((d, i) => ids.indexOf(directionId(d)) !== i);
    if (twice !== undefined)
      throw new Error(
        `Two card types in "${name}" start from ${twice.prompt} and show ${twice.reveal[0] ?? 'nothing'} first; Anki needs each to differ.`,
      );
    const sortField = Math.max(0, fields.indexOf(deck.settings.key[0] ?? ''));
    models[String(ntid)] = {
      id: ntid,
      name: `flashcards: ${name}`,
      type: 0,
      mod: now,
      usn: -1,
      sortf: sortField,
      did,
      tmpls: directions.map((d, ord) => ({
        name: cardTypeName(d),
        ord,
        qfmt: `{{${fieldOf(d.prompt)}}}`,
        afmt: answerFormat(d.reveal.filter((side) => side !== d.prompt && fields.includes(side)), fieldOf),
        bqfmt: '',
        bafmt: '',
        did: null,
        bfont: '',
        bsize: 0,
      })),
      flds: fieldNames.map((fieldName, ord) => ({ name: fieldName, ord, sticky: false, rtl: false, font: 'Arial', size: 20 })),
      css: `${ANKI_CSS}${recordCss({ sides: fields, key: deck.settings.key, tags: deck.settings.tags ?? null, deck: id ?? null })}\n`,
      latexPre: '',
      latexPost: '',
      latexsvg: false,
      req: directions.map((d, ord) => [ord, 'any', [fields.indexOf(d.prompt)]]),
    };
    ankiDecks[String(did)] = deckJson(did, name, now);

    for (const card of deck.cards) {
      const nid = idBase + notes.length;
      const position = notes.length + 1;
      const html = fields.map((field) => valueToField(card.values[field] ?? '', { tts: deck.settings.tts, mediaNames }));
      const tags = card.tags.filter((tag) => tag !== '');
      // sfld and csum: Anki recomputes both when it adds or updates a note (notes/mod.rs).
      notes.push([nid, ankiGuid(name, cardKey(deck, card)), ntid, now, -1, tags.length > 0 ? ` ${tags.join(' ')} ` : '', html.join('\u001f'), stripHtml(html[sortField] ?? ''), 0, 0, '']);
      for (const [ord, d] of directions.entries()) {
        if ((card.values[d.prompt] ?? '').trim() === '') continue; // Anki makes no card with an empty front
        cards.push([idBase + cards.length, nid, did, ord, now, -1, 0, 0, position, 0, 0, 0, 0, 0, 0, 0, 0, '']);
      }
    }
  }

  const first = decks[0]?.deck.settings.deck ?? '';
  const conf = {
    schedVer: 2,
    nextPos: notes.length + 1,
    curModel: ankiId(`notetype\u001f${first}`),
    curDeck: ankiId(`deck\u001f${first}`),
    activeDecks: [ankiId(`deck\u001f${first}`)],
  };
  const db = await openDatabase();
  try {
    db.run(SCHEMA_11);
    db.run('INSERT INTO col VALUES (1, ?, ?, ?, 11, 0, 0, 0, ?, ?, ?, ?, ?)', [
      Math.floor(nowMs / 86_400_000) * 86_400,
      nowMs,
      nowMs,
      JSON.stringify(conf),
      JSON.stringify(models),
      JSON.stringify(ankiDecks),
      JSON.stringify({ 1: DECK_CONFIG }),
      '{}',
    ]);
    db.run('BEGIN'); // one transaction: a commit for each row made a 20,000-card deck 16 times slower (reliability 13)
    const noteRow = db.prepare('INSERT INTO notes VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    for (const row of notes) noteRow.run(row);
    noteRow.free();
    const cardRow = db.prepare('INSERT INTO cards VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    for (const row of cards) cardRow.run(row);
    cardRow.free();
    db.run('COMMIT');
    const zip: Zippable = {
      'collection.anki21': [db.export(), { level: 6 }],
      media: [strToU8(JSON.stringify(Object.fromEntries([...mediaFiles.files.keys()].map((name, i) => [String(i), name])))), { level: 0 }],
    };
    for (const [i, bytes] of [...mediaFiles.files.values()].entries()) zip[String(i)] = [bytes, { level: 0 }];
    return zipSync(zip);
  } finally {
    db.close();
  }
}
```

`scripts/anki_check.py`: in the docstring, after the `export` lines, add:

```text
  import FIRST SECOND   import two .apkg exports of the same decks into a fresh collection, in
                        order, giving one card a review between them, and fail unless the second
                        updates the first's notes in place, each with the package's fields, tags and
                        card types, the review kept, and every card rendering with no template
                        error and no onerror in its HTML
```

its imports become:

```python
import csv
import io
import json
import math
import os
import re
import sqlite3
import struct
import sys
import tempfile
import wave
import zipfile
import zlib

from anki.collection import (
    Collection,
    ExportAnkiPackageOptions,
    ImportAnkiPackageOptions,
    ImportAnkiPackageRequest,
    ImportCsvRequest,
)
```

add these after `export`, two blank lines before each:

```python
def package_notes(path: str) -> dict[str, tuple[list[str], list[str], list[str]]]:
    """Each note of an .apkg this app wrote, by GUID: its fields, its tags and its cards' type names."""
    folder = tempfile.mkdtemp()
    with zipfile.ZipFile(path) as package:
        package.extract("collection.anki21", folder)
    db = sqlite3.connect(os.path.join(folder, "collection.anki21"))
    try:
        models = json.loads(db.execute("SELECT models FROM col").fetchone()[0])
        types = {int(mid): [t["name"] for t in m["tmpls"]] for mid, m in models.items()}
        notes = {}
        for nid, guid, mid, tags, flds in db.execute("SELECT id, guid, mid, tags, flds FROM notes"):
            ords = [row[0] for row in db.execute("SELECT ord FROM cards WHERE nid = ?", (nid,))]
            notes[guid] = (flds.split("\x1f"), sorted(tags.split()), sorted(types[mid][o] for o in ords))
        return notes
    finally:
        db.close()


# A tag in a rendered card's own HTML (its CSS left out) with an onerror attribute: script a side's
# name could carry into a template (the Phase 4 start council's security 1).
SCRIPTED = re.compile(r"<[a-z][^>]*\bonerror\b", re.IGNORECASE)


def import_twice(args: list[str]) -> int:
    if len(args) != 2:
        print(__doc__, file=sys.stderr)
        return 2
    first, second = args
    failures: list[str] = []
    col = Collection(os.path.join(tempfile.mkdtemp(), "check.anki2"))
    try:
        counts = []
        reviewed = None
        for label, path in (("first", first), ("second", second)):
            log = col.import_anki_package(
                ImportAnkiPackageRequest(
                    package_path=path,
                    options=ImportAnkiPackageOptions(
                        with_scheduling=False, with_deck_configs=False
                    ),
                )
            ).log
            counts.append((col.note_count(), col.card_count()))
            print(
                f"{label} import: found {log.found_notes}, new {len(log.new)}, "
                f"updated {len(log.updated)}, duplicate {len(log.duplicate)}, "
                f"conflicting {len(log.conflicting)}; the collection holds "
                f"{col.note_count()} notes and {col.card_count()} cards"
            )
            if label == "first" and len(log.new) != log.found_notes:
                failures.append("the first import did not add every note")
            if label == "second" and (
                len(log.updated) != log.found_notes
                or len(log.new) > 0
                or len(log.duplicate) > 0
                or len(log.conflicting) > 0
            ):
                failures.append("the second import did not update every note in place")
            if label == "first":
                # A learner's progress in Anki, given to one card between the two imports.
                reviewed = col.get_card(min(col.find_cards("")))
                reviewed.type = reviewed.queue = 2
                reviewed.ivl, reviewed.reps, reviewed.due = 7, 3, col.sched.today + 7
                col.update_card(reviewed)
        if counts[0] != counts[1]:
            failures.append(f"notes and cards went from {counts[0]} to {counts[1]}")
        if reviewed is not None:
            again = col.get_card(reviewed.id)
            if (again.ivl, again.reps) != (7, 3):
                failures.append(f"a card's progress in Anki did not survive the second import: interval {again.ivl}, reviews {again.reps}")
        with zipfile.ZipFile(second) as package:
            names = json.loads(package.read("media"))
        missing = sorted(
            name
            for name in names.values()
            if not os.path.exists(os.path.join(col.media.dir(), name))
        )
        if missing:
            failures.append(f"media missing after the import: {missing}")
        # Every note holds the second package's sides, tags and card types, and every card renders.
        for guid, (fields, tags, types) in package_notes(second).items():
            note_id = col.db.scalar("SELECT id FROM notes WHERE guid = ?", guid)
            if note_id is None:
                failures.append(f"no note has the GUID {guid}")
                continue
            note = col.get_note(note_id)
            cards = note.cards()
            names_here = sorted(card.template()["name"] for card in cards)
            print(f"  {note.note_type()['name']}: {dict(note.items())} tags {note.tags} cards {names_here}")
            if note.fields != fields:
                failures.append(f"{guid}: Anki holds the fields {note.fields}, the package {fields}")
            if sorted(note.tags) != tags:
                failures.append(f"{guid}: Anki holds the tags {note.tags}, the package {tags}")
            if names_here != types:
                failures.append(f"{guid}: Anki made the cards {names_here}, the package {types}")
            for card in cards:
                output = card.render_output()
                for side in (output.question_text, output.answer_text):
                    if "template has a problem" in side.lower() or SCRIPTED.search(side):
                        failures.append(f"{guid}: the card {card.template()['name']} renders as {side[:300]!r}")
    finally:
        col.close()
    for failure in failures:
        print(f"FAIL: {failure}")
    return 1 if failures else 0
```

and the command table becomes:

```python
COMMANDS = {"import-text": import_text, "export": export, "import": import_twice}
```

`Makefile`, the `anki-check` recipe with two steps before its closing line:

```make
anki-check: node_modules ## Check this app's Anki files with Anki's own code (the anki Python package, locked, run by uv with only PATH and HOME passed, not sandboxed); DIR=<folder> keeps them
	@dir="$(DIR)"; [ -n "$$dir" ] || dir=$$(mktemp -d); \
	ANKI_TEXT_OUT="$$dir" $(MAKE) --no-print-directory test ARGS=src/convert/anki-sample.test.ts && \
	env -i PATH="$$PATH" HOME="$$HOME" uv run --quiet --locked --no-build --script scripts/anki_check.py import-text "$$dir/flashcards-check.txt" "$$dir/flashcards-hsk.txt" "$$dir/flashcards-hostile.txt" "$$dir/flashcards-plain.txt" && \
	env -i PATH="$$PATH" HOME="$$HOME" uv run --quiet --locked --no-build --script scripts/anki_check.py export "$$dir" && \
	APKG_REAL="$$dir" $(MAKE) --no-print-directory test ARGS=src/convert/apkg-real.test.ts && \
	APKG_OUT="$$dir" $(MAKE) --no-print-directory test ARGS=src/convert/apkg-sample.test.ts && \
	env -i PATH="$$PATH" HOME="$$HOME" uv run --quiet --locked --no-build --script scripts/anki_check.py import "$$dir/first.apkg" "$$dir/second.apkg" && \
	echo "Anki's own code read and wrote every check file; they are in $$dir"
```

`.github/workflows/anki-check.yml`:

```yaml
# This app's Anki files against Anki's own code (council R15): monthly, and by hand from the
# Actions tab, so a change in Anki shows up between phase ends. It reads the repo and needs no
# secrets.
name: anki-check

on:
  schedule:
    - cron: "23 7 1 * *" # 07:23 UTC on the 1st of each month
  workflow_dispatch:

permissions:
  contents: read

jobs:
  anki-check:
    runs-on: ubuntu-24.04
    timeout-minutes: 20
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false
      - uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0
        with:
          node-version-file: .node-version
          package-manager-cache: false
      - uses: astral-sh/setup-uv@c18668ad3cf93ea998bef934396af7bb5c839dc7 # v10.2.0
        with:
          version: "0.12.18"
          enable-cache: false
      - run: npm ci --ignore-scripts
      - run: make anki-check
```

(S35's row already names this check as its proof: the phase start wrote it.)

- [ ] **Step 4: Run the tests, then Anki's import.** `make test ARGS=src/convert/apkg-write.test.ts` (12 passed), `make test ARGS=src/convert/apkg-roundtrip.test.ts` (2 passed), `make test ARGS=src/anki-check-workflow.test.ts` (2 passed). `make anki-check`. Expected, after Task 1's lines:

```text
first import: found 7, new 7, updated 0, duplicate 0, conflicting 0; the collection holds 7 notes and 12 cards
second import: found 7, new 0, updated 7, duplicate 0, conflicting 0; the collection holds 7 notes and 12 cards
```

then each note, the first `flashcards: HSK 1` note's English reading `hello there` and its cards `English → Hanzi` and `Hanzi → English`, the `flashcards: Odd names` note with fields `ipa/`, `Say it` and `x<img src=x onerror=alert(1) y=` and its card `ipa/ → Say it`, no `FAIL:` line, and the closing line.

- [ ] **Step 5: Run the checks; they pass.** `make check`.

- [ ] **Step 6: Commit** `feat(convert): 🤖 write decks as .apkg packages Anki updates in place`, its body naming the field names, the refusals, the record, the card type names, the maps and the transaction, what `make anki-check` now asserts, and Step 2's lines.

- [ ] **Step 7: Review, look forward, close (Tier 1).** The review is given this task, S35, S37, the spec's *Export* line, council G9 and R15, Dan's Q&A item 2 and the start council's D1, D8 and D11; the checklist's injection line weighs every `{{…}}` the templates hold (a field name, never a side name) and every label (escaped), the record (no `*/` or `<` in it), and what `make anki-check` renders; the workflow gets the checklist's permissions and supply-chain lines (read-only token, actions pinned by SHA, no secrets, `--ignore-scripts`). **Forward:** Task 9 consumes `writeApkg` (with each deck's `id`) and `cardTypeName`; Task 8's match by id consumes the record's `deck`; the phase end runs `make anki-check`. **Docs:** none beyond the phase start's S35 row. **Close:** **Now** `Task 7: Let the policy compile WebAssembly, open.`; S35 and S37 stay `planned` until Tasks 9 and 8.

***

### Task 7: Let the policy compile WebAssembly

**Tier:** 1 (the Content Security Policy) · **Scenarios:** S33, S35 (their browser path: sql.js is WebAssembly)

`script-src` is pinned exactly in five places, and each would fail once `'wasm-unsafe-eval'` joins it: three tests in `src/csp.test.ts`, `e2e/csp.spec.ts`'s first test and CI's check that the deployed build names the Pages site. Steps 1 and 3 update each to the new exact text. The CI check stays as strict as it was (the whole `script-src` directive, the Pages site in it), matched as Vite writes it into the `<meta>` tag's `content` attribute, each `'` as `&#39;` (the listing run's R3: the plan's literal `'` matched nothing, so CI's `build` job would have gone red); loosening it would be a never-relaxed stop. Phase 3's Task 9 added `worker-src ${site} blob:` and pinned every directive in `src/csp.test.ts`; this task leaves them as they are, and corrects `src/csp.ts`'s header comment, which says `script-src` is unchanged.

The failure this fixes was seen while planning: a Vite 8.3.8 build loading sql.js's inline build under `script-src 'self'`, in Chromium, gave "CompileError: WebAssembly.instantiate(): Compiling or instantiating WebAssembly module violates the following Content Security policy directive because 'unsafe-eval' is not an allowed source of script in the following Content Security Policy directive: "script-src 'self'"", and loaded with `'wasm-unsafe-eval'` added. `'wasm-unsafe-eval'` lets the site's own scripts compile WebAssembly. It does not allow `eval` or `new Function`, and scripts still load only from the site: the policy's rule "allows scripts only from the site" stands.

**Files:**
- Modify: `src/csp.ts` (the `script-src` entry, and its header comment)
- Modify: `src/csp.test.ts` (its three `script-src` expectations)
- Modify: `e2e/csp.spec.ts` (the policy test's `script-src` expectation)
- Modify: `.github/workflows/ci.yml` (the `build` job's check that the deployed policy names the Pages site: its expected text only)
- Create: `e2e/wasm.spec.ts`
- Modify: the spec (*Deck repos, tokens and security*, the policy's line)

**Interfaces:**
- Consumes: Phase 1's `contentSecurityPolicy(site: string): string` (`src/csp.ts`, built from a directive list and injected as a `<meta>` at build time only), `cspDirectives(policy: string)` and `SITE` (`'https://chendaniely.github.io/flashcards/'`) in `src/csp.test.ts`, whose `const csp = cspDirectives(contentSecurityPolicy(SITE))`. Three of its tests pin `script-src` exactly: `expect(csp.get('script-src')).toEqual([SITE])`, `expect(contentSecurityPolicy("'self'")).toContain("script-src 'self';")` and `…get('script-src')).toEqual(['http://localhost:4173/flashcards/'])`; and `expect(contentSecurityPolicy(SITE)).not.toContain("'unsafe-eval'")`. `e2e/csp.spec.ts` checks the built page's policy `toContain(`script-src ${SITE};`)`, with its own `SITE` the test server's, read through the DOM, so already decoded. `ci.yml`'s `build` job runs `grep -F "script-src https://chendaniely.github.io/flashcards/;" dist/index.html`. Phase 3's `worker-src ${site} blob:` (its Task 9) and its test "lets workers start from the site and from blob: URLs …", which also checks that `script-src` holds no `blob:`, and "has exactly these directives"; the header comment of `src/csp.ts`, whose `blob:` paragraph ends "what keeps it safe is that only script can start a worker, and script-src is unchanged."
- Produces: `script-src` becomes `[SITE, "'wasm-unsafe-eval'"]`; every other directive as Phases 1 and 3 left it.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Write the failing tests.** In `src/csp.test.ts`, the "runs scripts from the site only" test's first assertion,

```ts
    expect(csp.get('script-src')).toEqual([SITE]);
```

becomes

```ts
    expect(csp.get('script-src')).toEqual([SITE, "'wasm-unsafe-eval'"]);
```

In the "refuses a site that does not end in a slash …" test,

```ts
    expect(contentSecurityPolicy("'self'")).toContain("script-src 'self';");
```

becomes

```ts
    expect(contentSecurityPolicy("'self'")).toContain("script-src 'self' 'wasm-unsafe-eval';");
```

and in "builds the same policy for another site, such as the test server",

```ts
    expect(cspDirectives(contentSecurityPolicy('http://localhost:4173/flashcards/')).get('script-src')).toEqual(['http://localhost:4173/flashcards/']);
```

becomes

```ts
    expect(cspDirectives(contentSecurityPolicy('http://localhost:4173/flashcards/')).get('script-src')).toEqual(['http://localhost:4173/flashcards/', "'wasm-unsafe-eval'"]);
```

The test that no directive holds `'unsafe-eval'` stays as it is. In `e2e/csp.spec.ts`'s first test,

```ts
  expect(first?.[2]).toContain(`script-src ${SITE};`);
```

becomes

```ts
  expect(first?.[2]).toContain(`script-src ${SITE} 'wasm-unsafe-eval';`);
```

`e2e/wasm.spec.ts`:

```ts
import { expect, test } from '@playwright/test';

// sql.js, which reads and writes .apkg files, is WebAssembly, so the built page's policy must let
// the site's own scripts compile it.
test('the built page may compile WebAssembly', async ({ page }) => {
  await page.goto('#/about');
  const outcome = await page.evaluate(async () => {
    // The smallest module there is: the magic number and version 1.
    const module = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);
    return WebAssembly.compile(module).then(
      () => 'compiled',
      (error: unknown) => String(error),
    );
  });
  expect(outcome).toBe('compiled');
});
```

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS=src/csp.test.ts`. Expected: three tests FAIL on their `script-src` assertions, the first with `AssertionError: expected [ Array(1) ] to deeply equal [ …(2) ]`. `make e2e ARGS="e2e/wasm.spec.ts e2e/csp.spec.ts"`. Expected: the WebAssembly test FAILs, `Expected: "compiled"`, `Received: "CompileError: WebAssembly.compile(): … violates the following Content Security policy directive …"`, and csp.spec's policy test FAILs, `Expected substring: "script-src http://localhost:4173/flashcards/ 'wasm-unsafe-eval';"`.

- [ ] **Step 3: Write the code.** In `src/csp.ts`'s directive list, the `script-src` entry, `` `script-src ${site}` ``, becomes `` `script-src ${site} 'wasm-unsafe-eval'` ``; no other directive changes. In its header comment, "what keeps it safe is that only script can start a worker, and script-src is unchanged." becomes "what keeps it safe is that only script can start a worker, and script-src allows no blob:." and, after the comment's last line ("A worker inherits this policy, …"), one more:

```ts
// script-src also allows 'wasm-unsafe-eval': the site's own scripts may compile WebAssembly (sql.js, for .apkg files), never eval or new Function.
```

In `.github/workflows/ci.yml`, the `build` job's step "the deployed build's policy names the Pages site" keeps its name and checks the new directive whole, as Vite writes it into the `<meta>` tag's `content` attribute (each `'` as `&#39;`; the browser decodes it):

```yaml
      - name: the deployed build's policy names the Pages site
        run: grep -F "script-src https://chendaniely.github.io/flashcards/ &#39;wasm-unsafe-eval&#39;;" dist/index.html
```

The spec, *Deck repos, tokens and security*: "the `<meta>` policy allows scripts only from the site and requests only to GitHub" becomes "the `<meta>` policy allows scripts only from the site (which may compile WebAssembly, `'wasm-unsafe-eval'`, for `sql.js`) and requests only to GitHub".

- [ ] **Step 4: Run the checks; they pass.** `make test ARGS=src/csp.test.ts`, `make e2e ARGS="e2e/wasm.spec.ts e2e/csp.spec.ts"`, then `make check`, then `make build` and the CI step's own command, `grep -F "script-src https://chendaniely.github.io/flashcards/ &#39;wasm-unsafe-eval&#39;;" dist/index.html`, which prints the policy's `<meta>` line.

- [ ] **Step 5: Commit** `feat(csp): 🤖 let the site's own scripts compile WebAssembly`, its body naming the one source added, the five checks that pin `script-src`, CI's match as Vite writes it, and Step 2's lines.

- [ ] **Step 6: Review, look forward, close (Tier 1).** The review is given this task and the spec's D3 section; the checklist's lines: secrets (none touched), permissions (`wasm-unsafe-eval` grants WebAssembly compilation only, to scripts already allowed), network exposure (no source or host added), failing closed (`'unsafe-eval'` still absent, tested; CI's deployed-policy check names the whole new directive, as strict as before), injection (deck text still never reaches a script; the policy still blocks inline and foreign scripts), logging (none). **Forward:** Tasks 8 and 9 run sql.js in the built page and rely on this; Phase 6's WebView uses the same policy. **Docs:** the spec's policy line (Step 3); grep the docs for `script-src` and fix any line it made untrue. **Close:** **Now** `Task 8: .apkg on the Import page, open.`

***

### Task 8: .apkg on the Import page

**Tier:** 1 (it skips the 10 MB file cap, first stores a package's media through Study, and decides which stored deck an import replaces: the start council's security 6; Q&A R1) · **Scenarios:** S33, S34, S37, S71

This task adds `.apkg` to Phase 3's Import page through `readImport`, which the page previews whatever it returns; "Study on this device" keeps each `ImportedDeck`'s media beside its deck in one write (Phase 3's `studyHere` and `putImport`), through Phase 1's allowlist. The 10 MB file cap is for deck files and workbooks; a package meets its own limits (Task 2's, and Task 5's check of its file's size). `studyHere` holds every deck's `suggestedPath` to `isLocalName` (a `safeSegments` path of at most 1,000 characters, with no control character or mark that turns the text's direction; Phase 2 Q&A R27) and keeps nothing, listing why under "Study errors", if one fails; Task 5's paths hold only letters, digits, `-`, `/` and the extension's `.`, so only a deck nested deep enough, or named long enough, to pass 1,000 characters is refused. sql.js, which the import path now reaches, stays out of the service worker's precache (council Y4): Phase 1's `globPatterns` takes every JavaScript chunk, so `globIgnores` is what keeps it out, and the inline build carries its WebAssembly inside the JavaScript, so no `.wasm` file is emitted. "Save to a repo" is Phase 7's (Phase 2 Q&A item 3); it will commit a package's media as it does any import's.

Since the start council: a deck this app wrote comes back from Anki under Anki's file name for it (`Languages::Chinese` saves as `Languages__Chinese.apkg`), so Study finds the deck its record names, by id, before R13's matching by name, which can't see past a renamed file or a deck with media (D2; reliability 10, Dan's Q&A item 2); "Download for your repo" left a package's media behind, files the repo then names but doesn't hold, so a package with media now downloads as one `.zip` of its deck files and their `media/` folders (D12; goal fit 3; Q&A R4); a repo's `.apkg` and `.colpkg` are listed as skipped, saying what to do, as a spreadsheet is (goal fit 4); and `.apkg` has one test by name, `isPackage`, and the barrel only `readApkg` (simplicity 8).

**The ruling: the name a package that makes one deck is kept under** (the Phase 4 Q&A page's next R, decided without Dan; Phase 3's R11 left it to this task). Phase 3 keeps a deck from a file under the file's name (Q&A R3), Anki text of one deck too (R11), so a deck exported and imported again is the deck it came from, found by R13 at its own path; only a file of several decks keeps each one's path from its Anki deck name. Task 9 names a one-deck package after its deck's own file, as Phase 3's Export names every file (R3).
- **The file's name** (recommended, and listed below): `HSK 1.apkg` holding one deck is kept as `hsk-1.txt` (`.md` for blocks), its deck name still Anki's; a package of several decks keeps Task 5's paths, from the Anki deck names. So `ch3.txt`, exported as `ch3.apkg` and imported again, is `ch3.txt` again, and Import asks before Replace; and one that went through Anki, `Languages__Chinese.apkg`, is kept as `languages-chinese.txt` but found as the deck its record names. If wrong, a learner who downloads `Spanish_Top_5000.apkg` gets `spanish-top-5000.txt` where they expected the deck's own name (the deck's name is unchanged), and a package from elsewhere renamed before it comes back makes a second copy, as a renamed CSV does.
- **The deck's name** (Task 5's paths): a one-deck package from the app comes back at `languages/chinese.txt` rather than at its own file's place, a second copy, unless its file was named from its deck name to begin with.

R13's matching then applies to a package's decks with no record as Phase 3 built it: a deck with media of its own (most decks from Anki) matches only at its own path, so the same package chosen again finds its decks there, and Import asks before Replace (the e2e test below); a deck with no media also matches by its folded file stem and deck name. The close also logs, as the next R, the 10 MB exemption (a package meets its own limits, Q&A R2 and R3, instead), and S71's row names a package's limits.

**Files:**
- Modify: `src/convert/import.ts` (the `.apkg` case, `isPackage`, `ankiPaths` for packages, its header comment), `src/convert/index.ts` (the barrel), `src/ui/import-export/ImportPanel.tsx` (the hint; the `.zip`), `src/ui/import-export/importActions.ts` (the match by the record's id; `repoZip`), `src/ui/library/refresh.ts` (a repo's `.apkg` and `.colpkg`)
- Modify: `vite.config.ts` (`workbox.globIgnores`)
- Modify: `docs/deck-format.md` (*Importing a file*; *Versions*), the spec (*Spreadsheets*: a package's limits; S71)
- Test: `src/convert/import-apkg.test.ts`, `src/convert/import.test.ts` (its refusal names `.apkg`), `src/ui/import-export/importActions.test.ts`, `src/ui/library/refresh.test.ts`, `e2e/apkg.spec.ts`

**Interfaces:**
- Consumes: Phase 3's `IMPORT_EXTENSIONS: string[]` and `readImport(file: File): Promise<ImportResult>` (`src/convert/import.ts`: `readImport` refuses a review log by name and a file over `MAX_IMPORT_BYTES`, then calls `readAny`, a run of `if`s on the file's name, inside a try/catch that words any other error as "<file> couldn't be read: <why>", and refuses a deck of more than 64 sides after it; `ankiPaths(read, fileName)`, R11's rule, names a one-deck Anki-text import after its file without `.anki`, always `.txt`), the barrel `src/convert/index.ts`, `import.test.ts`'s refusal "photo.jpg isn't a file this app imports: choose a .txt, .md, .csv, .tsv, .xlsx file.", and its Import page (`ImportPanel.tsx`): the file input labelled "Choose a file", whose `accept` and hint (`<p className="note" id="import-hint">`) come from `IMPORT_EXTENSIONS`, an `article` named `Preview of <deck>` per deck with a `<p>` reading `<n> cards · sides: <sides> · key: <key>`, a `list` named "Import warnings", a table of the first cards, the "Study on this device" button and its status text `On this device now: <names>.`, and, for a deck already here, an alert "Already on this device, and replaced only if you say so; …" over a list named "Replacing"; its `download()` for "Download for your repo", which builds each deck's file with the chosen format's `build(decks)` (`files`), saves each with `downloadBlob`, and says `Downloaded <names>. <commit>` with `commitLine(names, matches)`; Phase 3's `studyHere` and `keepImport` (R13: the deck at the import's path, else `matchOf`'s, for one with no media the one with its folded stem and deck name) and `exportedFrom` (the repo deck a download is named after) in `importActions.ts`, with its test's `imported(media, suggestedPath)`, `PNG`, `NOW`, `asked(outcome)`, `localDeck` and `putDeck`; Phase 3's `refresh.ts` (`spreadsheetReason`, `WORKBOOK_SKIPPED`, `SPREADSHEET_SKIPPED`) and its test's `github(repo, files)`; Phase 1's `vite.config.ts` (`VitePWA({ registerType: 'prompt', injectRegister: false, manifest, workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'], navigateFallback: '/flashcards/index.html', cleanupOutdatedCaches: true, clientsClaim: true, runtimeCaching: [the cross-site image cache, 100 entries, emptied on a quota error] } })`, no `globIgnores` yet) and e2e conventions (`page.goto('#/…')`, `test.use({ serviceWorkers: 'block' })`, `baseURL` `http://localhost:4173/flashcards/`); fflate's `zipSync`; Task 5's `readApkgImport` and `ImportedDeck.from`; Task 6's `writeApkg`, `HSK` and `HSK_MEDIA`; the builder's `buildApkg`, `SAMPLE`, `SAMPLE_MEDIA` and `FixtureCollection`.
- Produces: `.apkg` in `IMPORT_EXTENSIONS`; `ankiPaths` naming a one-deck package after its file; `readApkg` in the barrel (Task 9's export reads its package back with it); `repoZip(files, decks): Uint8Array` and the match by `ImportedDeck.from` in `importActions.ts`; `PACKAGE_SKIPPED` and `COLLECTION_SKIPPED` in `refresh.ts`; `globIgnores: ['**/sql-wasm-inline-*.js']`.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Write the failing tests.** `src/convert/import-apkg.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { writeApkg } from './apkg-write';
import { buildApkg, SAMPLE, SAMPLE_MEDIA, type FixtureCollection } from './fixtures/apkg-builder';
import { HSK, HSK_MEDIA } from './fixtures/sample-decks';
import { IMPORT_EXTENSIONS, readImport } from './import';

describe("readImport's .apkg case", () => {
  it('accepts .apkg files, whatever the extension’s case, and reads one deck per Anki deck and note type', async () => {
    expect(IMPORT_EXTENSIONS).toContain('.apkg');
    const file = new File([(await buildApkg(SAMPLE, SAMPLE_MEDIA, 'legacy2')).slice()], 'Sample.APKG');
    const result = await readImport(file);
    expect(result.ok && result.decks.map((d) => d.deck.settings.deck)).toEqual([
      'Languages::Chinese · Chinese',
      'Languages::Chinese · Basic (and reversed card)',
      'Geography · Cloze',
      'Geography · Basic (and reversed card)',
    ]);
  });

  it('turns a damaged package into an import error, not a crash', async () => {
    expect(await readImport(new File(['not a zip'], 'broken.apkg'))).toEqual({
      ok: false,
      errors: [{ line: 0, message: 'broken.apkg: This file is not an Anki package: it is not a zip archive.' }],
    });
  });

  it("keeps a package that makes one deck under its file's name, as one Anki text file is (this task's ruling; R11)", async () => {
    const one: FixtureCollection = { ...SAMPLE, notes: SAMPLE.notes.filter((n) => n.notetypeId === 1002) };
    const result = await readImport(new File([(await buildApkg(one, SAMPLE_MEDIA, 'legacy2')).slice()], 'My Chinese.apkg'));
    expect(result.ok && result.decks.map((d) => [d.deck.settings.deck, d.suggestedPath, [...d.media.keys()]])).toEqual([
      ['Languages::Chinese', 'my-chinese.txt', ['media/ni_hao.mp3']],
    ]);
  });

  it("names the deck it was exported from when it comes back from Anki under Anki's file name (Dan's Phase 4 Q&A item 2; the start council's reliability 10)", async () => {
    const chinese = { ...HSK, settings: { ...HSK.settings, deck: 'Languages::Chinese' } };
    const bytes = await writeApkg([{ deck: chinese, media: HSK_MEDIA, id: 'local:languages/chinese.txt' }]);
    // Anki's export dialog names the file after the deck, each ":" as "_".
    const result = await readImport(new File([bytes.slice()], 'Languages__Chinese.apkg'));
    expect(result.ok && result.decks.map((d) => [d.suggestedPath, d.from, d.deck.settings.key])).toEqual([
      ['languages-chinese.txt', 'local:languages/chinese.txt', ['Hanzi', 'Pinyin']],
    ]);
  });
});
```

In `src/convert/import.test.ts`, the refusal of `photo.jpg` names the new extension: its message becomes `"photo.jpg isn't a file this app imports: choose a .txt, .md, .csv, .tsv, .xlsx, .apkg file."`.

In `src/ui/import-export/importActions.test.ts`, the imports from `fflate` and `./importActions` become

```ts
import { unzipSync } from 'fflate';
import { exportedFrom, localDeck, numberedNote, repoZip, studyHere, type Replacing, type StudyOutcome } from './importActions';
```

before `describe('studyHere', …)`:

```ts
describe('repoZip', () => {
  it("holds the deck files and each deck's media under media/, once each (the start council's goal fit 3)", () => {
    const decks = [imported([['media/x.png', PNG]], 'a.txt'), imported([['media/x.png', PNG], ['media/y.png', PNG]], 'b.txt')];
    const zip = unzipSync(repoZip([{ name: 'a.txt', bytes: new Uint8Array([1]) }, { name: 'b.txt', bytes: new Uint8Array([2]) }], decks));
    expect(Object.keys(zip).sort()).toEqual(['a.txt', 'b.txt', 'media/x.png', 'media/y.png']);
    expect([...(zip['media/x.png'] ?? [])]).toEqual(PNG);
  });
});

```

and inside it, before `describe("a deck exported and imported again is the deck it came from, wherever its file name went …")`:

```ts
  describe("an Anki package's deck that names the deck it was exported from (Dan's Phase 4 Q&A item 2; the start council's reliability 10)", () => {
    it('is that deck, found by its id before any match by name, media and all, and replaces it only when asked', async () => {
      const stored = localDeck(imported([], 'languages/chinese.txt'), NOW);
      await putDeck(stored);
      const back: ImportedDeck = { ...imported([['media/x.png', PNG]], 'languages-chinese.txt'), from: stored.id };
      expect(asked(await studyHere([back], NOW)).map((r) => r.held.id)).toEqual([stored.id]);
    });

    it('names its download after the repo deck it names', async () => {
      const repoDeck: LoadedDeck = { ...localDeck(imported([], 'ch3.txt'), NOW), id: 'learner/chinese@main:hsk1/ch3.txt', repo: { owner: 'learner', repo: 'chinese', branch: 'main' }, path: 'hsk1/ch3.txt' };
      await putDeck(repoDeck);
      const [found] = await exportedFrom([{ ...imported([['media/x.png', PNG]], 'hsk1-ch3.txt'), from: repoDeck.id }]);
      expect(found?.deck?.id).toBe(repoDeck.id);
    });
  });

```

In `src/ui/library/refresh.test.ts`, its import from `./refresh` becomes

```ts
import { COLLECTION_SKIPPED, forgetRepo, isDeckCandidate, MAX_DECK_BYTES, PACKAGE_SKIPPED, refreshRepo, SPREADSHEET_SKIPPED, WORKBOOK_SKIPPED } from './refresh';
```

and before `it("says what CSV loses: …")`:

```ts
  it("lists a repo's Anki package and collection as skipped, saying what to do, and never reads them (the Phase 4 start council's goal fit 4)", async () => {
    const fake = github('anki', [
      { path: 'hsk1/HSK 1.apkg', bytes: Buffer.from('PK') },
      { path: 'hsk1/all.colpkg', bytes: Buffer.from('PK') },
      { path: 'hsk1/ch2.txt', text: '#columns:English|Hanzi\ntea|茶\n' },
    ]);
    const report = await refreshRepo({ owner: 'learner', repo: 'anki', folder: 'hsk1' });
    expect(report.skipped).toEqual([
      { path: 'hsk1/HSK 1.apkg', reason: PACKAGE_SKIPPED },
      { path: 'hsk1/all.colpkg', reason: COLLECTION_SKIPPED },
    ]);
    expect(fake.requests.filter((request) => /pkg/i.test(request))).toEqual([]);
  });

```

`e2e/apkg.spec.ts`:

```ts
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { unzipSync } from 'fflate';
import { buildApkg, SAMPLE, SAMPLE_MEDIA } from '../src/convert/fixtures/apkg-builder';

test.use({ serviceWorkers: 'block' });

// S33's package in the newer layout (S34), built here with sql.js and the test zstd encoder.
async function importSample(page: Page): Promise<void> {
  await page.goto('#/import-export');
  await page.getByLabel('Choose a file').setInputFiles({
    name: 'sample.apkg',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from(await buildApkg(SAMPLE, SAMPLE_MEDIA, 'latest')),
  });
}

test('an .apkg is previewed deck by deck, then studied on this device (S33, S34)', async ({ page }) => {
  await importSample(page);
  await expect(page.getByRole('article')).toHaveCount(4);
  const chinese = page.getByRole('article', { name: 'Preview of Languages::Chinese · Chinese' });
  await expect(chinese.getByText('2 cards · sides: Hanzi, Pinyin, English, Audio, Tags · key: Hanzi')).toBeVisible();
  await expect(chinese.getByRole('cell', { name: '谢谢' })).toBeVisible();
  const cloze = page.getByRole('article', { name: 'Preview of Geography · Cloze' });
  await expect(cloze.getByRole('list', { name: 'Import warnings' })).toContainText('is kept as text');
  await page.getByRole('button', { name: 'Study on this device' }).click();
  await expect(page.getByText(/^On this device now: Languages::Chinese · Chinese, /)).toBeVisible();
});

test('the same package chosen again finds its decks at their paths, and asks before Replace (R13)', async ({ page }) => {
  await importSample(page);
  await page.getByRole('button', { name: 'Study on this device' }).click();
  await expect(page.getByText(/^On this device now: /)).toBeVisible();
  await importSample(page);
  await page.getByRole('button', { name: 'Study on this device' }).click();
  await expect(page.getByRole('alert')).toContainText('Already on this device');
  await expect(page.getByRole('list', { name: 'Replacing' }).getByRole('listitem')).toHaveCount(4);
});

test("a package's decks download for a repo as one .zip, their pictures and sounds beside them (the start council's goal fit 3)", async ({ page }) => {
  await importSample(page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download for your repo' }).click()]);
  expect(download.suggestedFilename()).toBe('sample.zip');
  const files = unzipSync(new Uint8Array(await readFile(await download.path())));
  expect(Object.keys(files).sort()).toEqual([
    'chinese-basic-and-reversed-card.txt',
    'chinese-chinese.txt',
    'geography-basic-and-reversed-card.txt',
    'geography-cloze.txt',
    'media/ni_hao.mp3',
    'media/tea_cup.png',
  ]);
  await expect(page.getByText(/Unzip it into your repo's folder/)).toBeVisible();
});

test('the service worker leaves sql.js out of its precache (council Y4)', async ({ request }) => {
  const worker = await (await request.get('sw.js')).text();
  expect(worker).toContain('index.html');
  expect(worker).not.toContain('sql-wasm-inline');
  expect(worker).not.toContain('.wasm');
});
```

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS="src/convert/import-apkg.test.ts src/convert/import.test.ts src/ui/import-export/importActions.test.ts src/ui/library/refresh.test.ts"`. Expected: nine FAIL. The four `.apkg` cases: the first with `AssertionError: expected [ '.txt', '.md', '.csv', '.tsv', …(1) ] to include '.apkg'`, the damaged-package case with `expected { ok: false, …(1) } to deeply equal { ok: false, …(1) }`, the one-deck case with `expected false to deeply equal [ [ 'Languages::Chinese', …(2) ] ]` and the Anki-name case with `expected false to deeply equal [ [ 'languages-chinese.txt', …(2) ] ]`, each on `readImport`'s refusal of the extension; the `photo.jpg` case, its message still listing five extensions (`expected { ok: false, …(1) } to deeply equal { ok: false, …(1) }`); `repoZip`, `TypeError: repoZip is not a function`; the record's two, Study asking nothing (`Error: expected the question, got {"kind":"studied",…}`) and the download naming no deck (`expected undefined to be 'learner/chinese@main:hsk1/ch3.txt'`); and the repo package case, `AssertionError: expected [] to deeply equal [ …(2) ]`. `make e2e ARGS=e2e/apkg.spec.ts`. Expected: the first FAILs, `expect(page.getByRole('article')).toHaveCount(4)` with `Received: 0`, since `readImport` answers that `.apkg` isn't a file it imports; the second times out at its first step, `locator.click: Test timeout of 30000ms exceeded.` waiting for `getByRole('button', { name: 'Study on this device' })`, and the download test at `page.waitForEvent: Test timeout of 30000ms exceeded.` waiting for `"download"`; the precache test passes, because no app code reaches sql.js yet. It guards Step 3's `globIgnores`: once the `.apkg` case imports sql.js, removing that entry makes it fail.

- [ ] **Step 3: Write the code.** In `src/convert/import.ts`, the imports from `./apkg-read` (new, after `./anki-text`) and `./limits`:

```ts
import { readApkgImport } from './apkg-read';
import { IMPORT_LIMITS, MAX_IMPORT_BYTES, MAX_IMPORT_COLUMNS, MAX_IMPORT_ROWS } from './limits';
```

`IMPORT_EXTENSIONS` gains `.apkg`, and one test by name follows it:

```ts
export const IMPORT_EXTENSIONS: string[] = ['.txt', '.md', '.csv', '.tsv', '.xlsx', '.apkg'];

/** An Anki package, by its name: read by readApkgImport, within its own limits. */
const isPackage = (name: string) => /\.apkg$/i.test(name);
```

`ankiPaths`, R11's rule, names a one-deck package after its file too (this task's ruling), in its own format's extension:

```ts
/**
 * Anki text's decks, and an Anki package's, kept as every other format's are: a file of one deck is
 * named after the file, without Export's ".anki" ("chapter-3.anki.txt" → "chapter-3.txt"; "HSK 1.apkg"
 * → "hsk-1.txt"), so a deck exported to Anki and imported again is the deck it came from (Q&A R3;
 * ruling R11, and Phase 4's Task 8 ruling for packages). A file of several decks keeps each one's path
 * from its own Anki deck name, as one file name names none of them. A deck's name is what the file
 * says either way.
 */
function ankiPaths(read: ImportResult, fileName: string): ImportResult {
  const stem = fileBase(nameFromFile(fileName).replace(/\.anki$/i, ''));
  if (!read.ok || read.decks.length !== 1 || stem === '') return read;
  return { ok: true, decks: read.decks.map((d) => ({ ...d, suggestedPath: `${stem}.${d.deck.format === 'blocks' ? 'md' : 'txt'}` })) };
}
```

as `readAny`'s first line, before its `.xlsx` line (Phase 3's `readAny` is a run of `if`s, not a switch):

```ts
  if (isPackage(file.name)) return ankiPaths(await readApkgImport(file), file.name);
```

and in `readImport`, the size check, which is for deck files and workbooks, leaves an `.apkg` to its own limits:

```ts
  // An Anki package meets its own limits instead (council S16: readApkgImport, and openPackage's).
  if (!isPackage(file.name) && file.size > MAX_IMPORT_BYTES) {
```

The header comment's "Phase 4 adds '.apkg' to IMPORT_EXTENSIONS and a case to readAny." becomes "An Anki package (Phase 4) is readAny's first case, and meets its own limits."

In `src/convert/index.ts`, after the `./anki-text` line, add:

```ts
export { readApkg } from './apkg-read';
```

In `src/ui/import-export/importActions.ts`, first among its imports:

```ts
import { zipSync, type Zippable } from 'fflate';
```

before the doc comment of `numberedNote` ("What a match through a copy's number says"):

```ts
/**
 * The deck an Anki package from this app names as the one it was exported from (its record, `from`),
 * if it is among `stored`: found by that id before R13's matching by name, since a deck's round trip
 * through Anki renames its file (Anki saves "Languages::Chinese" as Languages__Chinese.apkg), media or
 * none (Dan's Phase 4 Q&A item 2; the start council's reliability 10).
 */
function recorded(imported: ImportedDeck, stored: readonly LoadedDeck[]): LoadedDeck | undefined {
  return imported.from === undefined ? undefined : stored.find((d) => d.id === imported.from);
}

```

`exportedFrom`'s doc comment, through its last line before `*/`, becomes

```ts
 * The repo deck each imported deck was exported from (the one its record names, else matchOf's, among
 * the repo decks only), which "Download for your repo" names its file after, keeping that file's own
 * name and format (the Phase 3 start council's goal fit 6 and 7; Task 8a's review, S-I1). On a tie it
 * names none, and says why, as Study does (the wave's review, P-F5). The device's decks are read once.
```

and in `exportedFrom`, before its `matchOf` line:

```ts
    const named = recorded(imported, repos);
    if (named) return { deck: named };
```

before `keepImport`'s doc comment:

```ts
/**
 * "Download for your repo" for decks with media of their own, an Anki package's: one .zip of the deck
 * files and the pictures and sounds they name, each under media/ as beside its deck, to unzip into the
 * repo's folder (the start council's goal fit 3; R4 at Phase 4's start). A file is stored, not deflated.
 */
export function repoZip(files: readonly { name: string; bytes: Uint8Array }[], decks: readonly ImportedDeck[]): Uint8Array {
  const entries = new Map<string, Uint8Array>(files.map((f) => [f.name, f.bytes]));
  for (const d of decks) for (const [rel, bytes] of d.media) if (!entries.has(rel)) entries.set(rel, bytes);
  const zip: Zippable = {};
  for (const [path, bytes] of entries) zip[path] = [bytes, { level: 0 }];
  return zipSync(zip);
}

```

and in `keepImport`, the match:

```ts
    const atPath = stored.find((d) => d.id === fresh.id);
    const named = recorded(imported, stored);
    const match: Match = atPath ? { deck: atPath, tied: [] } : named ? { deck: named, tied: [] } : matchOf(imported, stored);
```

In `src/ui/import-export/ImportPanel.tsx`, the imports from `../../convert`, `../../format` and `./importActions` become

```tsx
import { fileBase, IMPORT_EXTENSIONS, readImport, type ImportedDeck, type ImportResult } from '../../convert';
import { count, nameFromFile, type Issue } from '../../format';
```

```tsx
import { badName, exportedFrom, localDeck, numberedNote, repoZip, studyHere, type RepoMatch, type Replacing, type StudyOutcome } from './importActions';
```

in `download()`, from its `option.build` through `setDownloaded`'s `commit`:

```tsx
      const files = await option.build(decks);
      // A package's pictures and sounds go with its decks, in one .zip (repoZip).
      const media = result.decks.some((d) => d.media.size > 0);
      const zipped = media
        ? new Blob([repoZip(await Promise.all(files.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.blob.arrayBuffer()) }))), result.decks).slice()], { type: 'application/zip' })
        : null;
      const saved = zipped ? [{ name: `${fileBase(nameFromFile(fileName)) || 'decks'}.zip`, blob: zipped }] : files;
      for (const file of saved) downloadBlob(file.name, file.blob);
      const names = saved.map((f) => f.name);
      setDownloaded({
        names,
        large: files.some(skippedInRepo),
        commit: [...(zipped ? ["Unzip it into your repo's folder, so each deck file keeps its media folder beside it."] : []), commitLine(files.map((f) => f.name), matches), ...(await keptHere(result.decks, matches))].join(' '),
```

and the hint under "Choose a file" names packages, and how their media reach a repo:

```tsx
      <p className="note" id="import-hint">
        {IMPORT_EXTENSIONS.join(', ')}: a deck file, a spreadsheet, Anki's plain-text export, or an Anki package. "Download for your repo" saves a package's decks with their pictures and sounds as one .zip, to unzip into your repo's folder.
      </p>
```

In `src/ui/library/refresh.ts`, after `SPREADSHEET_SKIPPED`, its reason for a package, and `spreadsheetReason` with both:

```ts
/** The same, for an Anki package: its decks come through the Import / Export page (the Phase 4 start council's goal fit 4). */
export const PACKAGE_SKIPPED =
  "An Anki package isn't read from a repo. Open it on the Import / Export page: study its decks there, or download them for your repo and commit what that gives.";

/** The same, for a whole Anki collection, which Import doesn't read: as an .apkg first. */
export const COLLECTION_SKIPPED = "An Anki collection (.colpkg) isn't read here. In Anki, export its decks as an .apkg, then open that on the Import / Export page.";

/** Why a repo file is listed as skipped without being read, when it is a spreadsheet or an Anki package; undefined for any other file. */
function spreadsheetReason(path: string): string | undefined {
  if (/\.xlsx$/i.test(path)) return WORKBOOK_SKIPPED;
  if (/\.apkg$/i.test(path)) return PACKAGE_SKIPPED;
  if (/\.colpkg$/i.test(path)) return COLLECTION_SKIPPED;
  return /\.(xls|xlsm|ods|numbers)$/i.test(path) ? SPREADSHEET_SKIPPED : undefined;
}
```

In `vite.config.ts`, inside `VitePWA({ workbox: { … } })`, after `globPatterns`, at the `workbox` keys' indentation (8 spaces):

```ts
        // sql.js's inline build (about 1 MB) loads only for .apkg files; most visits never need it,
        // so it isn't precached (council Y4). The first .apkg on a device needs the network once.
        globIgnores: ['**/sql-wasm-inline-*.js'],
```

`docs/deck-format.md`, *Importing a file*: its first sentence's "(`.xlsx`) or Anki's plain text, and shows a preview first" becomes "(`.xlsx`), Anki's plain text or an Anki package (`.apkg`), and shows a preview first", and after the section's last sentence ("… as under *Anki plain text*."), a paragraph:

```markdown
An Anki package (`.apkg`, in either of Anki's layouts) becomes a deck for each Anki deck and note
type in it, each with its pictures and sounds in a `media/` folder beside it. It meets its own
limits, not the 10 MB file cap: a package that unpacks to at most 256 MB, every byte it unpacks
counted (its file no larger); a collection of at most 128 MB and 50,000 notes, holding tables
alone; a list of at most 50,000 media files, each of at most 128 MB (a larger one is left out, with
a warning); and at most 256 MB of pictures and sounds kept by its decks, a file several decks name
counted for each. Before any card is built it meets the caps above on sides, names, and side names
times cards. A package that makes one deck is kept under the file's name, as one Anki text file is;
one of several keeps each deck's path from its Anki deck name. A package this app wrote brings back
each deck's side names, key and tags side as they were, and Study finds the deck it was exported
from, whatever Anki named its file. "Download for your repo" saves a package's decks and their
media as one `.zip`, to unzip into the repo's folder.
```

and *Versions* gains:

```markdown
- **4** (<this task's date>): Anki packages (`.apkg`) imported; side names that an import's cards
  would keep past 100,000,000 characters refused (Phase 4's Task 0); Anki's sub- and superscripts
  read in Unicode's forms where they have them, else as maths (Phase 4's Task 4).
```

The spec, *Spreadsheets*: "Import reads at most a 10 MB file," becomes "Import reads at most a 10 MB file (an `.apkg` meets council S16's limits instead, and the caps on sides and names that follow),". S71's row: in its expected outcome, "side names times cards, 100 million characters) is read (agent's rulings R1, R14 and Phase 4's Task 0, decided without Dan)" becomes "side names times cards, 100 million characters; an `.apkg` unpacking to 256 MB, every byte counted, with a collection of 128 MB and 50,000 notes and 50,000 media files of 128 MB each) is read (agent's rulings R1, R14, Phase 4's Task 0 and its R2 and R3, decided without Dan)".

- [ ] **Step 4: Run the checks; they pass.** `make test ARGS="src/convert/import-apkg.test.ts src/convert/import.test.ts src/ui/import-export/importActions.test.ts src/ui/library/refresh.test.ts"`, `make e2e ARGS=e2e/apkg.spec.ts` (4 passed), then `make check`.

- [ ] **Step 5: Commit** `feat(import): 🤖 import .apkg packages on the Import page`, its body naming the `.apkg` case and its limits, the ruling, the match by the record's id, the `.zip`, the Library's two reasons, the precache, and Step 2's lines.

- [ ] **Step 6: Review, look forward, close (Tier 1).** The review is given this task, S33, S34, S37, S71, the ruling above, the spec's *Import* line ("A preview comes first"), Phase 3's rulings R3, R11 and R13, council Y4, Dan's Q&A item 2 and Q&A R2 to R4; its checklist's failing-closed line weighs that a record's id finds a stored deck only to ask before Replace, never to write without asking, and that the 10 MB exemption hands the package to its own limits; its injection line, that the `.zip`'s paths are the decks' own file names and `media/` names Task 5 made safe. **Forward:** Task 9 extends `e2e/apkg.spec.ts` and reads its package back with `readApkg`; Phase 5's editor opens imported decks like any other; Phase 6's offline check must not expect `.apkg` import offline before a first online use; Phase 7's Import save names a one-deck package's deck as Study does, and commits its media. **Docs:** Step 3's; the Guide's or About's list of import formats gains `.apkg`, and About says the first Anki package on a device needs the network once; grep the docs for `IMPORT_EXTENSIONS` and lists of import formats. **Close:** **Now** `Task 9: .apkg on the Export page, with a card type picker, open.`; the ruling and the 10 MB exemption on the Phase 4 Q&A page as the next Rs, decided without Dan; the spec's S71 and S37 rows `built`.

***

### Task 9: .apkg on the Export page, with a card type picker

**Tier:** 2 (it reads the store and writes a file; the escaping it relies on is Task 6's) · **Scenarios:** S35, S37

The council's ruling on G4: "Anki export gets a direction picker, preselected from the deck's `directions` and used for export only, so Review's schedule is untouched. The preview lists the card types it will make." The picker is the option's `Settings` component, which the Export panel shows under the hint while `.apkg` is chosen. Phase 3's start council (simplicity 8) took `Settings` out of `ExportOption`, since no Phase 3 option had one; this task, whose `.apkg` option is its first user, puts it back. The panel ticks decks from `useAppData().decks`, whole, in the list's order, and hands them to the option's `build`; Phase 3's options' `build(decks)` still fit a `build(decks, settings?)` type. The test decks are local decks as Phase 1 keeps them: their `url` is `localDeckUrl(id, path)`, the only root `getDeckMedia` finds a local deck's media under, and the stored picture's key is `localMediaKey(deckId, path)`.

Since the start council: each deck goes to `writeApkg` with its own id, which Task 6 records, so a deck that comes back from Anki is found again (D2); the HSK sample, keyed on Hanzi and Pinyin, now reads back with its key, so the read-back's key note is shown on a deck keyed on Hanzi alone, whose 行 twice no key can tell apart (goal fit 1); the hint says an export updates Anki's notes as long as the deck's name and each card's key stay the same; media not stored on the device are one note a deck, naming the first ten and what to do (goal fit 9); and the barrel exports `writeApkg` and `cardTypeName` alone (simplicity 8).

**Files:**
- Create: `src/ui/import-export/ApkgCardTypes.tsx`, `src/ui/import-export/apkgExport.ts`
- Modify: `src/ui/import-export/exportFormats.ts` (`ExportSettingsProps`; `Settings` and `build`'s `settings` in `ExportOption`; the `.apkg` option), `src/ui/import-export/ExportPanel.tsx` (the option's `Settings` and its value), `src/convert/index.ts` (the barrel)
- Modify: `e2e/apkg.spec.ts` (the export test)
- Modify: the spec (*Open items*: Anki and changed note types)
- Test: `src/ui/import-export/ApkgCardTypes.test.tsx`, `src/ui/import-export/apkgExport.test.ts`, `src/ui/import-export/exportFormats.test.ts` (the options' list; the recipes' round trip)

**Interfaces:**
- Consumes: Phase 1's `LoadedDeck` (with `flagged: Issue[]`), `putMedia`, `localMediaKey(deckId: string, path: string): string` (`src/store`; `resetDb` from `src/store/db.ts` in the test; fake-indexeddb in every test's setup), `localDeckUrl(deckId: string, path: string): string` and `getDeckMedia(deck: LoadedDeck, ref: string): Promise<Blob | undefined>` (`src/render/deckMedia.ts`: the stored file a value's relative ref names, resolved against `deck.url`, which for a local deck must be its `localDeckUrl`; or undefined, since media is fetched on first show), and from the `src/format` barrel `mediaRefs(value: string): string[]`, `nameFromFile`, `clip`, `count`, `differences(deck: Deck, back: Deck): Issue[]` (the first setting, value or card count a deck read back holds differently: "The deck's <setting> setting doesn't read back the same.", or a card's "… reads back with …"), `studySides`, `Direction`, `Issue`; React and Testing Library as Phase 1 pins them; Phase 3's `src/ui/import-export/exportFormats.ts`: `ExportFile { name: string; blob: Blob; warnings?: Issue[] }`, `ExportOption { id: string; label: string; hint?: string; build(decks: LoadedDeck[]): Promise<ExportFile[]> }` (no `Settings`), `EXPORT_OPTIONS` (table, blocks, csv, tsv, xlsx and anki-text; its imports end with `../library/refresh`'s) and `exportNames`' rule for a file's stem (`nameFromFile(d.path) || fileBase(d.deck.settings.deck) || 'deck'`, ruling R3); `exportFormats.test.ts`'s test "offers table, blocks, CSV, TSV, .xlsx and Anki text, in that order" and its round trip of the four recipe decks through every option, which holds every option but `anki-text` to coming back the same; `fileBase`; and its Export panel (`ExportPanel.tsx`): a checkbox per deck labelled `<deck> (<owner/repo or this device>)` whose `toggle` updates `chosen`, the select labelled "Format" whose option values are the option ids (`onChange={(e) => setFormatId(e.target.value)}`), `<p className="note" id="export-hint">` holding the option's hint, the "Export" button, whose `run` calls `option.build(picked)`, any thrown error's issues shown (`issuesOf`), each file's warnings listed under "Export notes", and `downloadBlob` saving each file under its name; Task 6's `writeApkg` (with each deck's `id`), `cardTypeName` and `HSK` (keyed on Hanzi and Pinyin); Task 5's `pngBytes`; Task 8's `readApkg` in the barrel.
- Produces, in `src/ui/import-export/exportFormats.ts`: `interface ExportSettingsProps { decks: LoadedDeck[]; value: unknown; onChange: (value: unknown) => void }`, and in `ExportOption` `Settings?: (props: ExportSettingsProps) => JSX.Element` and `build(decks: LoadedDeck[], settings?: unknown): Promise<ExportFile[]>`; in `ExportPanel.tsx`, the chosen option's `Settings` under its hint, its value reset when the format or the ticked decks change and passed to `build`. In `src/ui/import-export/ApkgCardTypes.tsx`: `type CardTypeChoice = Record<string, Direction[]>`, `chosenCardTypes(decks: LoadedDeck[], value: unknown): CardTypeChoice`, `cardTypesSummary(types: Direction[]): string`, `ApkgCardTypes(props: { decks: LoadedDeck[]; value: unknown; onChange: (value: unknown) => void })`; in `src/ui/import-export/apkgExport.ts`: `APKG_HINT: string`, `collectMedia(loaded: LoadedDeck): Promise<{ media: Map<string, Uint8Array>; missing: string[] }>`, `apkgExportFiles(decks: LoadedDeck[], settings?: unknown): Promise<ExportFile[]>` (one package, named after one deck's own file, else `flashcards.apkg`; read back first, what wouldn't come back the same among its warnings); the option `{ id: 'apkg', label: 'Anki package (.apkg)', hint: APKG_HINT, Settings: ApkgCardTypes, build: apkgExportFiles }`, last in `EXPORT_OPTIONS`; `cardTypeName` and `writeApkg` in the barrel.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Write the failing tests.** `src/ui/import-export/ApkgCardTypes.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { HSK } from '../../convert/fixtures/sample-decks';
import { localDeckUrl } from '../../render/deckMedia';
import type { LoadedDeck } from '../../store';
import { ApkgCardTypes, chosenCardTypes } from './ApkgCardTypes';

const LOADED: LoadedDeck = {
  id: 'local:hsk-1.txt',
  repo: null,
  path: 'hsk-1.txt',
  url: localDeckUrl('local:hsk-1.txt', 'hsk-1.txt'),
  sha: null,
  deck: HSK,
  flagged: [],
  fetchedAt: '2026-12-01T10:00:00.000Z',
};

const front = (n: number) => (screen.getByLabelText(`Front of card type ${n}`) as HTMLSelectElement).value;
const back = (n: number, side: string) => (screen.getByLabelText(`Back of card type ${n}: ${side}`) as HTMLInputElement).checked;

// The Export panel keeps the value; this stands in for it.
function Panel({ seen }: { seen: unknown[] }) {
  const [value, setValue] = useState<unknown>(undefined);
  return (
    <ApkgCardTypes
      decks={[LOADED]}
      value={value}
      onChange={(next) => {
        seen.push(next);
        setValue(next);
      }}
    />
  );
}

describe('the Anki card type picker (council G4)', () => {
  it("starts from the deck's directions and lists the card types Anki gets", () => {
    render(<ApkgCardTypes decks={[LOADED]} value={undefined} onChange={() => undefined} />);
    expect([front(1), front(2)]).toEqual(['Hanzi', 'English']);
    expect([back(1, 'English'), back(1, 'Pinyin'), back(1, 'Audio'), back(1, 'Picture')]).toEqual([true, true, true, false]);
    expect(screen.getByText('Anki gets 2 card types: Hanzi → English, English → Hanzi.')).toBeTruthy();
  });

  it('adds, changes and removes card types for this export only', async () => {
    const user = userEvent.setup();
    const seen: unknown[] = [];
    render(<Panel seen={seen} />);
    await user.click(screen.getByRole('button', { name: 'Add a card type' }));
    await user.selectOptions(screen.getByLabelText('Front of card type 3'), 'Pinyin');
    await user.click(screen.getByLabelText('Back of card type 3: Hanzi'));
    expect(screen.getByText('Anki gets 3 card types: Hanzi → English, English → Hanzi, Pinyin → Hanzi.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Remove card type 1' }));
    expect(chosenCardTypes([LOADED], seen.at(-1))[LOADED.id]).toEqual([
      { prompt: 'English', reveal: ['Hanzi', 'Pinyin', 'Picture'] },
      { prompt: 'Pinyin', reveal: ['Hanzi'] },
    ]);
    expect(HSK.settings.directions).toHaveLength(2); // the deck itself is unchanged
  });
});
```

`src/ui/import-export/apkgExport.test.ts` (Review Focus 5 is its `collectMedia` case and the export-notes case):

```ts
import { unzipSync } from 'fflate';
import { beforeEach, describe, expect, it } from 'vitest';
import { pngBytes } from '../../convert/fixtures/apkg-builder';
import { HSK } from '../../convert/fixtures/sample-decks';
import { openDatabase } from '../../convert/sqlite';
import { localDeckUrl } from '../../render/deckMedia';
import { localMediaKey, putMedia, type LoadedDeck } from '../../store';
import { resetDb } from '../../store/db';
import { apkgExportFiles, collectMedia } from './apkgExport';
import { EXPORT_OPTIONS } from './exportFormats';

// A deck on this device only, as Phase 1 keeps one: its media resolve under its localDeckUrl.
const LOADED: LoadedDeck = {
  id: 'local:hsk-1.txt',
  repo: null,
  path: 'hsk-1.txt',
  url: localDeckUrl('local:hsk-1.txt', 'hsk-1.txt'),
  sha: null,
  deck: HSK,
  flagged: [],
  fetchedAt: '2026-12-01T10:00:00.000Z',
};
const storePic = () => putMedia(localMediaKey(LOADED.id, 'media/pic.png'), new Blob([pngBytes('wave').slice()], { type: 'image/png' }));

async function cardTypes(blob: Blob | undefined): Promise<string[]> {
  const zip = unzipSync(new Uint8Array(await (blob ?? new Blob()).arrayBuffer()));
  const db = await openDatabase(zip['collection.anki21']);
  const models = JSON.parse(String(db.exec('SELECT models FROM col')[0]?.values[0]?.[0])) as Record<string, { tmpls: { name: string }[] }>;
  db.close();
  return Object.values(models).flatMap((m) => m.tmpls.map((t) => t.name));
}

beforeEach(async () => {
  await resetDb();
});

describe('collectMedia', () => {
  it('gathers the relative media a deck names from this device and lists what is missing', async () => {
    await storePic();
    const { media, missing } = await collectMedia(LOADED);
    expect([...media].map(([ref, bytes]) => [ref, [...bytes]])).toEqual([['media/pic.png', [...pngBytes('wave')]]]);
    expect(missing).toEqual(['media/xie.mp3']);
  });
});

describe('the .apkg export option', () => {
  it('is offered last, with the card type picker and its hint', () => {
    const option = EXPORT_OPTIONS.at(-1);
    expect(option).toMatchObject({ id: 'apkg', label: 'Anki package (.apkg)' });
    expect(option?.Settings).toBeTypeOf('function');
    expect(option?.hint).toContain('Merge note types');
    expect(option?.hint).toContain('replacing any edits made to them there'); // council R24
  });

  it('exports one package named after the deck, noting media not on this device', async () => {
    await storePic();
    const [file] = await apkgExportFiles([LOADED]);
    expect(file?.name).toBe('hsk-1.apkg');
    expect(file?.warnings).toEqual([
      {
        line: 0,
        message:
          "HSK 1: 1 media file it names isn't stored on this device yet, so the package leaves it out: media/xie.mp3. Media is fetched when a card first shows it: study the deck here once, online, then export again.",
      },
    ]);
    const zip = unzipSync(new Uint8Array(await (file?.blob ?? new Blob()).arrayBuffer()));
    expect(JSON.parse(new TextDecoder().decode(zip.media))).toEqual({ 0: 'pic.png' });
  });

  it("uses the card types chosen for this export, else the deck's directions (council G4)", async () => {
    expect(await cardTypes((await apkgExportFiles([LOADED]))[0]?.blob)).toEqual(['Hanzi → English', 'English → Hanzi']);
    const chosen = { [LOADED.id]: [{ prompt: 'Pinyin', reveal: ['Hanzi'] }] };
    expect(await cardTypes((await apkgExportFiles([LOADED], chosen))[0]?.blob)).toEqual(['Pinyin → Hanzi']);
    await expect(apkgExportFiles([LOADED], { [LOADED.id]: [] })).rejects.toThrow('Choose at least one card type for HSK 1.');
  });

  it('names a package of several decks flashcards.apkg', async () => {
    const other = { ...LOADED, id: 'local:other.txt', deck: { ...HSK, settings: { ...HSK.settings, deck: 'Other' } } };
    expect((await apkgExportFiles([LOADED, other]))[0]?.name).toBe('flashcards.apkg');
  });

  it("reads the package back first and names what won't come back the same (council R6)", async () => {
    // Keyed on Hanzi alone, 行 twice: no key tells those notes apart, so the record's can't come back.
    const repeated = { ...LOADED, deck: { ...HSK, settings: { ...HSK.settings, key: ['Hanzi'] } } };
    const [file] = await apkgExportFiles([repeated]);
    expect(file?.warnings).toContainEqual({ line: 0, setting: 'key', message: "HSK 1: The deck's key setting doesn't read back the same." });
  });

  it("brings a deck keyed on two sides back keyed so, with no note about its key (the start council's goal fit 1)", async () => {
    await storePic();
    const [file] = await apkgExportFiles([LOADED]);
    expect(file?.warnings?.filter((w) => w.setting === 'key')).toEqual([]);
  });
});
```

In `src/ui/import-export/exportFormats.test.ts`, the list of options gains the package:

```ts
  it('offers table, blocks, CSV, TSV, .xlsx, Anki text and Anki packages, in that order', () => {
    expect(EXPORT_OPTIONS.map((o) => o.id)).toEqual(['table', 'blocks', 'csv', 'tsv', 'xlsx', 'anki-text', 'apkg']);
  });
```

and the recipes' round trip, which runs every option, holds a package as it holds Anki text, by its notes: its last check, `if (id !== 'anki-text') expect(same, …).toBe(true);`, becomes

```ts
        // Anki text and a package go through Anki's HTML: either comes back the same, or its notes say what won't.
        if (id !== 'anki-text' && id !== 'apkg') expect(same, `${recipe.path} as ${id}`).toBe(true);
```

In `e2e/apkg.spec.ts`, add after its last import

```ts
import { openDatabase } from '../src/convert/sqlite';
```

and append:

```ts
test('a deck from an .apkg exports as an .apkg with the card types chosen, its media and its tags (S35, S37; council G4)', async ({
  page,
}) => {
  await importSample(page);
  await page.getByRole('button', { name: 'Study on this device' }).click();
  await expect(page.getByText(/^On this device now: /)).toBeVisible();
  await page.getByRole('checkbox', { name: /^Languages::Chinese · Chinese/ }).check();
  await page.getByLabel('Format').selectOption('apkg');
  await expect(page.locator('#export-hint')).toContainText('Merge note types');
  const picker = page.getByRole('group', { name: 'Anki card types for Languages::Chinese · Chinese' });
  await expect(picker.getByText('Anki gets 2 card types: Hanzi → Pinyin, English → Hanzi.')).toBeVisible();
  await picker.getByRole('button', { name: 'Remove card type 2' }).click();
  await expect(picker.getByText('Anki gets 1 card type: Hanzi → Pinyin.')).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('chinese-chinese.apkg'); // its deck's own file, languages/chinese-chinese.txt (R3)
  const files = unzipSync(new Uint8Array(await readFile(await download.path())));
  expect(JSON.parse(new TextDecoder().decode(files.media))).toEqual({ 0: 'ni_hao.mp3' });
  expect([...(files['0'] ?? [])]).toEqual([...(SAMPLE_MEDIA[0]?.bytes ?? [])]);
  expect(files['collection.anki21']).toBeDefined();
  const db = await openDatabase(files['collection.anki21']);
  const rows = (sql: string) => db.exec(sql)[0]?.values ?? [];
  const models = Object.values(
    JSON.parse(String(rows('SELECT models FROM col')[0]?.[0])) as Record<
      string,
      { name: string; flds: { name: string }[]; tmpls: { name: string }[] }
    >,
  );
  expect(models.map((m) => [m.name, m.flds.map((f) => f.name), m.tmpls.map((t) => t.name)])).toEqual([
    ['flashcards: Languages::Chinese · Chinese', ['Hanzi', 'Pinyin', 'English', 'Audio'], ['Hanzi → Pinyin']],
  ]);
  expect(rows('SELECT tags FROM notes ORDER BY id').map((row) => row[0])).toEqual([' hsk1 greeting ', ' hsk1 ']);
  expect(String(rows('SELECT flds FROM notes ORDER BY id')[0]?.[0])).toContain('[sound:ni_hao.mp3]');
  expect(rows('SELECT count(*) FROM cards')[0]?.[0]).toBe(2);
  db.close();
});
```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/ui/import-export/ApkgCardTypes.test.tsx`. Expected: FAIL, `Failed to resolve import "./ApkgCardTypes" from "src/ui/import-export/ApkgCardTypes.test.tsx". Does the file exist?` (`apkgExport.test.ts` fails the same way on `./apkgExport`). `make test ARGS=src/ui/import-export/exportFormats.test.ts`: the options' list FAILs, `AssertionError: expected [ 'table', 'blocks', 'csv', …(3) ] to deeply equal [ 'table', 'blocks', 'csv', …(4) ]`, its received list ending at `'anki-text'`. `make e2e ARGS=e2e/apkg.spec.ts`: the export test FAILs, `Test timeout of 30000ms exceeded.`, waiting to choose `apkg` in a format list that hasn't it; Task 8's four pass.

- [ ] **Step 3: Write the code.** In `src/convert/index.ts`, after the `./apkg-read` line, add:

```ts
export { cardTypeName, writeApkg } from './apkg-write';
```

`src/ui/import-export/ApkgCardTypes.tsx`:

```tsx
import { cardTypeName } from '../../convert';
import { studySides, type Direction } from '../../format';
import type { LoadedDeck } from '../../store';

// The card types each ticked deck becomes in Anki, chosen for this export only and starting from
// the deck's own directions (council G4): Review keeps scheduling the deck's directions.

export type CardTypeChoice = Record<string, Direction[]>; // LoadedDeck.id → card types

export function chosenCardTypes(decks: LoadedDeck[], value: unknown): CardTypeChoice {
  const picked: Partial<CardTypeChoice> = typeof value === 'object' && value !== null ? (value as CardTypeChoice) : {};
  return Object.fromEntries(decks.map((d) => [d.id, picked[d.id] ?? d.deck.settings.directions]));
}

export function cardTypesSummary(types: Direction[]): string {
  if (types.length === 0) return 'No card types yet: add at least one.';
  const s = types.length === 1 ? '' : 's';
  return `Anki gets ${types.length} card type${s}: ${types.map(cardTypeName).join(', ')}.`;
}

export function ApkgCardTypes({
  decks,
  value,
  onChange,
}: {
  decks: LoadedDeck[];
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  const choice = chosenCardTypes(decks, value);
  const set = (deckId: string, types: Direction[]) => onChange({ ...choice, [deckId]: types });
  return (
    <div className="apkg-card-types">
      {decks.map((loaded) => {
        const name = loaded.deck.settings.deck;
        const sides = studySides(loaded.deck);
        const types = choice[loaded.id] ?? [];
        const update = (i: number, next: Direction) => set(loaded.id, types.map((t, j) => (j === i ? next : t)));
        return (
          <fieldset key={loaded.id} aria-label={`Anki card types for ${name}`}>
            <legend>{name}</legend>
            <ol>
              {types.map((t, i) => (
                <li key={i}>
                  <label>
                    Front{' '}
                    <select
                      aria-label={`Front of card type ${i + 1}`}
                      value={t.prompt}
                      onChange={(e) => update(i, { prompt: e.target.value, reveal: t.reveal.filter((s) => s !== e.target.value) })}
                    >
                      {sides.map((side) => (
                        <option key={side} value={side}>
                          {side}
                        </option>
                      ))}
                    </select>
                  </label>{' '}
                  Back:{' '}
                  {sides
                    .filter((side) => side !== t.prompt)
                    .map((side) => (
                      <label key={side}>
                        <input
                          type="checkbox"
                          aria-label={`Back of card type ${i + 1}: ${side}`}
                          checked={t.reveal.includes(side)}
                          onChange={(e) =>
                            update(i, {
                              prompt: t.prompt,
                              reveal: e.target.checked ? [...t.reveal, side] : t.reveal.filter((r) => r !== side),
                            })
                          }
                        />{' '}
                        {side}
                      </label>
                    ))}{' '}
                  <button type="button" onClick={() => set(loaded.id, types.filter((_, j) => j !== i))}>
                    Remove card type {i + 1}
                  </button>
                </li>
              ))}
            </ol>
            <button type="button" onClick={() => set(loaded.id, [...types, { prompt: sides[0] ?? '', reveal: [] }])}>
              Add a card type
            </button>
            <p>{cardTypesSummary(types)}</p>
          </fieldset>
        );
      })}
    </div>
  );
}
```

`src/ui/import-export/apkgExport.ts`:

```ts
import { fileBase, readApkg, writeApkg } from '../../convert';
import { clip, count, differences, mediaRefs, nameFromFile, type Issue } from '../../format';
import { getDeckMedia } from '../../render/deckMedia';
import type { LoadedDeck } from '../../store';
import { chosenCardTypes } from './ApkgCardTypes';
import type { ExportFile } from './exportFormats';

export const APKG_HINT =
  'Choose below the card types each deck becomes in Anki; they apply to this export only, and the deck keeps its own directions. ' +
  'Each card becomes a note with every side as a field. Exporting a deck again updates its notes in Anki, as long as the deck\'s name and each card\'s key stay the same, replacing any edits made to them there. ' +
  'If you added or removed a side or a card type since the last import, tick "Merge note types" in Anki\'s import options.';

const SCHEME = /^[a-z][a-z0-9+.-]*:|^\/\//i; // a full address: Anki fetches it itself, if at all

// The media files a deck's values name by relative path, from this device's store. Media is
// fetched when first shown, so a file never shown here isn't stored, and is listed as missing.
export async function collectMedia(loaded: LoadedDeck): Promise<{ media: Map<string, Uint8Array>; missing: string[] }> {
  const refs = new Set<string>();
  for (const card of loaded.deck.cards) {
    for (const value of Object.values(card.values)) {
      for (const ref of mediaRefs(value)) if (!SCHEME.test(ref)) refs.add(ref);
    }
  }
  const media = new Map<string, Uint8Array>();
  const missing: string[] = [];
  for (const ref of refs) {
    const blob = await getDeckMedia(loaded, ref);
    if (blob === undefined) missing.push(ref);
    else media.set(ref, new Uint8Array(await blob.arrayBuffer()));
  }
  return { media, missing };
}

// The Export panel's .apkg option: every ticked deck in one package, each with the card types
// chosen in ApkgCardTypes (its settings), or its own directions when none were changed.
export async function apkgExportFiles(decks: LoadedDeck[], settings?: unknown): Promise<ExportFile[]> {
  const chosen = chosenCardTypes(decks, settings);
  const empty = decks.filter((d) => (chosen[d.id] ?? []).length === 0).map((d) => d.deck.settings.deck);
  if (empty.length > 0) throw new Error(`Choose at least one card type for ${empty.join(', ')}.`);
  const parts = await Promise.all(
    decks.map(async (loaded) => ({
      loaded,
      deck: { ...loaded.deck, settings: { ...loaded.deck.settings, directions: chosen[loaded.id] ?? [] } },
      ...(await collectMedia(loaded)),
    })),
  );
  const bytes = await writeApkg(parts.map(({ loaded, deck, media }) => ({ deck, media, id: loaded.id })));
  const only = decks.length === 1 ? decks[0] : undefined;
  // One note for each deck with media not stored here, naming the first ten (the start council's goal fit 9).
  const warnings: Issue[] = parts.flatMap(({ loaded, missing }) => {
    if (missing.length === 0) return [];
    const names = `${missing.slice(0, 10).map(clip).join(', ')}${missing.length > 10 ? ` and ${missing.length - 10} more` : ''}`;
    const are = missing.length === 1 ? "isn't" : "aren't";
    return [
      {
        line: 0,
        message: `${loaded.deck.settings.deck}: ${count(missing.length, 'media file')} it names ${are} stored on this device yet, so the package leaves ${missing.length === 1 ? 'it' : 'them'} out: ${names}. Media is fetched when a card first shows it: study the deck here once, online, then export again.`,
      },
    ];
  });
  // Read back first, as every writer is (council R6; the Phase 3 start council's reliability 7): the
  // package imported here again, each deck by its name, and what wouldn't come back the same named.
  const back = await readApkg(bytes);
  for (const { deck } of parts) {
    const again = back.find((d) => d.deck.settings.deck === deck.settings.deck);
    const differ = again ? differences(deck, again.deck) : deck.cards.length > 0 ? [{ line: 0, message: "The deck doesn't read back from the package." }] : [];
    warnings.push(...differ.map((issue) => ({ ...issue, message: `${deck.settings.deck}: ${issue.message}` })));
  }
  // One deck's package is named after its deck's own file, as every export is (Phase 3's R3: exportNames'
  // rule, written out here because exportFormats.ts imports this module).
  return [
    {
      name: only === undefined ? 'flashcards.apkg' : `${nameFromFile(only.path) || fileBase(only.deck.settings.deck) || 'deck'}.apkg`,
      blob: new Blob([bytes.slice()], { type: 'application/octet-stream' }),
      warnings,
    },
  ];
}
```

In `src/ui/import-export/exportFormats.ts`, first among its imports:

```ts
import type { JSX } from 'react';
```

after its last import (`../library/refresh`'s):

```ts
import { ApkgCardTypes } from './ApkgCardTypes';
import { APKG_HINT, apkgExportFiles } from './apkgExport';
```

`ExportOption` gets its `Settings` back, and `build` its `settings` (Phase 3's options' `build(decks)` still fit):

```ts
export interface ExportSettingsProps {
  decks: LoadedDeck[];
  value: unknown;
  onChange: (value: unknown) => void;
}

export interface ExportOption {
  id: string;
  label: string;
  hint?: string;
  /** Option-specific choices, drawn under the hint: the .apkg card type picker (council G4). */
  Settings?: (props: ExportSettingsProps) => JSX.Element;
  build(decks: LoadedDeck[], settings?: unknown): Promise<ExportFile[]>;
}
```

and the option goes at the end of `EXPORT_OPTIONS`, after `anki-text`:

```ts
  { id: 'apkg', label: 'Anki package (.apkg)', hint: APKG_HINT, Settings: ApkgCardTypes, build: apkgExportFiles },
```

In `src/ui/import-export/ExportPanel.tsx`, the option's choices are kept beside `busy`, reset when the ticked decks or the format change, passed to `build`, and drawn under the hint:

```tsx
  const [busy, setBusy] = useState(false);
  // The chosen option's own choices (its Settings), reset when the format or the ticked decks change.
  const [settings, setSettings] = useState<unknown>(undefined);
```

```tsx
  function toggle(id: string) {
    setChosen((ids) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]));
    setSettings(undefined);
  }
```

`run`'s `const files = await option.build(picked);` becomes `const files = await option.build(picked, settings);`, the select's `onChange` becomes

```tsx
        <select
          value={formatId}
          onChange={(e) => {
            setFormatId(e.target.value);
            setSettings(undefined);
          }}
          aria-describedby="export-hint"
        >
```

and after the hint's `</p>`:

```tsx
      {option?.Settings && <option.Settings decks={picked} value={settings} onChange={setSettings} />}
```

(`apkgExport.ts` imports `ExportFile` from `exportFormats.ts` as a type only and throws plain `Error`s, so the two modules don't load each other at run time.) The spec, *Open items and risks*, after the line on decks that came from Anki, add:

```markdown
- **Changed note types in Anki:** an export after a side or a card type was added or removed has a
  note type Anki sees as different, so Anki skips those notes as "conflicting" unless its import
  ticks "Merge note types" (checked with `anki` 26.9.4). Any export replaces edits made to its
  notes in Anki (council R24). The Export page's hint says both.
```

- [ ] **Step 4: Run the checks; they pass.** `make test ARGS=src/ui/import-export/ApkgCardTypes.test.tsx` (2 passed), `make test ARGS=src/ui/import-export/apkgExport.test.ts` (7 passed), `make test ARGS=src/ui/import-export/exportFormats.test.ts` (the recipes' round trip now meets the package too: a recipe that won't come back the same must say so in its notes), `make e2e ARGS=e2e/apkg.spec.ts` (5 passed), then `make check`.

- [ ] **Step 5: Commit** `feat(export): 🤖 export decks as Anki packages, choosing their card types`, its body naming the picker, the ids recorded, the read-back, the hint, the one note for missing media, the barrel, and Step 2's lines.

- [ ] **Step 6: Review, look forward, close (Tier 2).** The review is given this task, S35, S37, the spec's *Export* line and its rule that every path that writes a deck checks it reads back, council G4, R6 and R24, Phase 3's ruling R3, and the start council's goal fit 1 and 9. **Forward:** the phase end runs `make anki-check` and offers Dan the check by eye (the package he exports is named after its deck's file); Phase 5's editor will change decks Anki later re-imports (the open item above is why its hint matters); Phase 7's listings that name `ExportOption` or `EXPORT_OPTIONS` take its `Settings` and the seventh option. **Docs:** the spec's open item (Step 3); the Guide's or About's list of export formats gains `.apkg`; `docs/architecture.md`'s `ExportOption` line gains `Settings?` and `build`'s `settings?`, its `EXPORT_OPTIONS` comment names `apkg`, and one line for `src/ui/import-export/ApkgCardTypes.tsx` (council Y7), each within the 160 characters `src/architecture.test.ts` allows. **Close:** **Now** `Phase end, step 1: The final whole-branch review.`; the spec's S35 row `built`.

***

### Task 10: Phase end

**Tier:** each step at the tier of what it touches (the final review covers the Tier 1 work of Tasks 0, 0a, 1, 4, 5, 6, 7 and 8) · **Scenarios:** S33, S34, S35, S36, S37, S71

Each step ends with its own commit, `docs(plan): 🤖 phase end step K: <what it did>`, whose body says what it did and whose trailer paragraph is `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Phase end` then `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; it ticks the step's box and sets **Now** to `Phase end, step K+1: <title>.` Fix commits inside a step use *Commits*' build-or-fix format with the same trailer.

- [ ] **1. The final whole-branch review.** First `make anki-check` on the branch's head (council R15: the real-Anki check at Phase 4's end), its output in this step's commit body; S35 `verified` in the spec when it passes, since it now asserts each note's sides, card types and tags, a card's progress kept, and every card rendering clean. Then superpowers' final review, run as Matt Pocock's two-axis `code-review` from `git merge-base main HEAD`, with the security checklist over `src/csp.ts`; the import path (hostile packages: the zip's directory and declared sizes, zstd windows, the one budget, a collection's own SQL, file names, media types, HTML and each field's one pass; Import's caps, each checked before the work it bounds, with a test that counts work, as Phase 3's end checked them; the Library's refresh and paste under the same caps; the record read as untrusted input and the match by its id); the export path (`writeApkg`'s HTML, its field names, card templates and record, `ankiGuid`); Task 1's new runtime dependencies; `scripts/anki_check.py` and the `anki-check` workflow; then one fix dispatch and one scoped re-review (`re-review-prompt.md`), each fix its own commit; a ruling on whatever is left.

- [ ] **2. The rest of the ledger copied into the plan:** whatever `.superpowers/sdd/2026-11-30-flashcards-phase-4/progress.md` holds that no closing commit carries, under its task.

- [ ] **3. The phase-end council:** four read-only reviewers (goal fit and scenarios, reliability, security, simplicity) on the whole branch, given the spec and this plan; the security reviewer runs the checklist and re-checks every task's tier. Their report is committed first, as `docs/superpowers/plans/2026-11-30-flashcards-phase-4-end-council.md`; then each claim is checked against the code it cites, and each finding gets a severity and a decision.

- [ ] **4. The phase-end list worked through:** each row fixed in its own commit at the tier of what it touches, or moved to the spec's Later with a reason. Docs: README's *Planned* (Anki `.apkg` import and export built), `docs/architecture.md` (the overview's `src/convert` node solid for its `.apkg` part, its label naming sql.js, fflate and fzstd; the Phase 4 interface block true to the code), the Guide's or About's format lists if they name import and export formats.

- [ ] **5. The forward look** over Phases 5 to 7: their plans rewritten to fit what was built. Phase 5 (the editor) consumes Phase 3's import path, which `.apkg` decks now use, and edits decks whose record Anki carries back; Phase 6 (Android) runs sql.js in Capacitor's WebView under the same `<meta>` policy (`'wasm-unsafe-eval'` included) and must not expect an `.apkg` import offline before a first online use (sql.js isn't precached); Phase 7's Task 11 saves imports to a repo, an `.apkg` deck's media included (Task 8's `.zip` is the hand route until then), and names a one-deck package's deck as Study does (Task 8's ruling).

- [ ] **6. The retro,** `docs/superpowers/plans/2026-11-30-flashcards-phase-4-retro.md`: departures (each Built differently note and ruling), items carried forward, metrics per tier from the closing commits (`git log --format='%h %s%n%b' --grep='close Task' "$(git merge-base main HEAD)..HEAD"` and the reopen and escaped-bug greps), and starting over; then the retuning rules, their changes written into Phase 5's plan and the retro.

- [ ] **7. A dated `CHANGELOG.md` entry** (Anki packages: `.apkg` import in both layouts, export with card types chosen at export, media and tags, which Anki updates in place, and a deck that comes back from Anki as it was), and the spec's status line set to `Phase 4 PR open (#N)`, the number filled in once step 8 opens it.

- [ ] **8. The PR,** by phase-end.md's *The PR*: title `chore(repo): 🤖 merge Phase 4: Anki packages`; the body summarizes each task, `make anki-check`'s result, the council's findings and what became of them, and the retro's link, lists every file the leak check couldn't scan (none expected: the fixtures are built in the tests), and ends `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Phase end`. First, in the project's root on `phase-4`:

```bash
git log --format= --numstat origin/main..HEAD |
  awk '$1 == "-" { print "not scanned, check by eye: " $3 }'
```

  then the scans and `gh pr create --base main --head phase-4` exactly as phase-end.md gives them. An unscannable file is a stop: the merge waits for Dan, vibed or not. With none and CI green, the merge with *Commits*' subject `chore(repo): 🤖 merge Phase 4: Anki packages (#N)`, scanned first, by phase-end.md's merge command (`--merge --match-head-commit`, never `--admin`, `--delete-branch`, squash or rebase).

- [ ] **9. After the merge:** the live URL, `https://chendaniely.github.io/flashcards/`, serves the new build: its Import / Export page offers "Anki package (.apkg)" and imports an `.apkg` (the check deck from `make anki-check DIR=<folder>`) in the deployed page, under its real policy. The status line's `merged` entry comes with Phase 5's start. Then Dan is offered the checks by eye (council Y6; the start council's goal fit 10). They hold nothing up, and their result, whenever it comes, is recorded under this step and in the spec's S35 row, with any problem added to Phase 5's list:
  - **[Dan, on the Mac]** `make anki-check DIR=<a new folder outside the repo>`; on the live site, Import / Export: choose `latest.apkg` from that folder, press "Study on this device"; in Export, tick `Check::Sub (this device)`, choose "Anki package (.apkg)", keep both card types, press Export (`sub.apkg`, named after its deck's file, `check/sub.txt`).
  - **[Dan, in Anki]** File → Switch Profile → Add, `flashcards check`; File → Import → `sub.apkg`. Expected: 1 note added; note type `flashcards: Check::Sub` with fields Front and Back; cards `Front → Back` and `Back → Front`; tags `greeting` and `hsk1`; the red square shows and the tone plays.
  - **[Dan]** In Anki, change the note's Back to `changed in Anki`; export `Check::Sub` again from the site and import that file. Expected: 1 note updated, none added; still 1 note and 2 cards; Back reads `你好` and the sound again, as the Export page's hint warned. Then, in Anki, export `Check::Sub` (Anki names it `Check__Sub.apkg`) and import it on the site. Expected: Import asks before replacing `check/sub.txt` (the record's id), its sides and key as they were.
  - **[Dan, in Anki]** Phase 3's Anki-text export, by eye (its Task 10, moved here; the kickoff council's Y6): in the same profile, File → Import → `flashcards-hsk.txt` from the same folder, into a note type with fields English, Hanzi, Pinyin and Example (Anki's import dialog can add one). Expected: 3 notes in the deck "HSK 1 · first words", every field filled, `hsk1` and `greeting` among the tags, and no field holding `#key:`, `#tts:` or `#directions:`. Then delete the profile `flashcards check`.
  - **[Dan, one real deck]** One of his own Anki decks (Chinese with audio; chemistry with images or cloze), exported from Anki: imported on the Mac and, from Files, on the iPhone; studied; the page reloaded. Recorded: what surprised him, and whether iOS's file picker offered the `.apkg` (its `accept` comes from `IMPORT_EXTENSIONS`, the trap Phase 3's end council named for `.md`). Also his phone's: whether a package near 256 MB imports (Q&A R2's cap waits on it).

***

## Phase-end list

| Source task | Severity | File | Status |
|---|---|---|---|
| Start council security 9 (a kept media file keeps its extension whatever its bytes: a package's `page.html` whose bytes open with `<svg` is kept as `media/page.html`, which Anki's media server, and a Pages site once Phase 7 commits it, serve as HTML; fix: the extension of its sniffed type) | Minor | `src/convert/apkg-read.ts`, `src/convert/apkg-write.ts` | open (the *Decisions* table: the phase-end list, or with Phase 7's save) |
| Start council simplicity 8, its rest (`isMediaPath` shared by Task 4's `fieldToValue` and Task 9's `collectMedia`, so `collectMedia` packs no `../x.png` that `markdownToHtml` then drops; one `exportStem` in `paths.ts` for `exportNames` and `apkgExportFiles`) | Minor | `src/convert/html.ts`, `src/ui/import-export/apkgExport.ts`, `src/ui/import-export/exportFormats.ts` | open (the *Decisions* table took `isPackage` and the barrel; these weren't in its row) |
| Start council reliability 13, its rest (`apkgExportFiles` reads the whole package back, unpacking every media file again; the read-back can skip media bytes) | Minor | `src/ui/import-export/apkgExport.ts` | open |

## Later

The start council's *Decisions* table sends these past Phase 4; each waits for the phase or the person named.

- **A note's identity across repos** (the start council's security 11, "Dan (or Later)"): a deck from another repo named like one of Dan's, with the same keys, exported later, replaces his notes in Anki; the fix (the Export hint saying so, or seeding `ankiGuid` with the deck's own id) changes the spec's identity rule, which is Dan's.
- **The Docs table's deck-format and import-cap rows** (simplicity 4, "for Dan's eye"): trimming where the spec restates a rule changes a process rule he approved; the import-cap row's contradiction is fixed by naming `deck-format.md` as the rule's one full statement.
- **Chemistry decks' LaTeX tags and `\ce{…}`** (goal fit 8): Anki's `[$]…[/$]`, `[$$]…[/$$]` and `[latex]…[/latex]` stay text, and mhchem's `\ce{…}` doesn't draw in KaTeX without `katex/contrib/mhchem`, a `src/render` change.
- **The own `.xlsx` writer** (goal fit 11; Phase 3's end council's simplicity 3): after Dan's Excel and Numbers check, which hasn't happened.
- **Fetching an export's missing media** (goal fit 9's second half): `collectMedia` could fetch a repo deck's unseen files with Phase 1's `fetchDeckMedia`, at one of GitHub's 60 hourly requests each.
- **One media file stored once for many decks** (reliability 6): it needs a change to Phase 1's media keys; until then a file several decks keep counts once for each against the package's 256 MB.
