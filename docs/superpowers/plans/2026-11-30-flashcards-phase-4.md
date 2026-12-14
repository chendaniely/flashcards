# flashcards Phase 4: Anki packages Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `.apkg` import in both of Anki's layouts and `.apkg` export with directions, media and tags, all computed in the browser.

**Architecture:** Four layers in `src/convert/`, each with its own tests: the package (`apkg-package.ts`: zip, `meta`, zstd, the media map, size limits), the collection (`apkg-collection.ts`: Anki's SQLite through sql.js, both schema 11 and schema 18), the fields (`apkg-fields.ts`: Anki HTML ⇄ side values, card templates ⇄ directions, built on Phase 3's `src/convert/html.ts`), and the two entry points `readApkg` and `writeApkg`. Tests build their own packages with sql.js, fflate and a test-only WebAssembly zstd encoder; `make anki-check`, which Phase 3 starts, runs Anki's own code (the `anki` Python package) against both directions, at this phase's end and monthly in CI. The Import / Export page gains `.apkg` last, after the Content Security Policy allows WebAssembly; the Export page gets an Anki card type picker.

**Tech Stack:** TypeScript, React, Vite, Vitest, Playwright (Phase 1); `sql.js` 1.16.0 (its inline build, not precached), `fflate` 0.8.3 (sync API), `fzstd` 0.1.1; test-only `@hpcc-js/wasm-zstd` 1.17.0 and `@types/sql.js` 1.4.11; the `anki` 26.9.4 Python package, run by `uv` in Phase 3's `scripts/anki_check.py`, for the checks against Anki.

**Spec:** `docs/superpowers/specs/2026-11-30-flashcards-design.md`

**Now:** Task 1: Check Anki's package formats with Anki's own code, open.

***

> **Forward (Phase 2 start):** Phase 2's Task 0 is now three tasks: 0a (`src/github/ref.ts`:
> `entryKey`, `localDeckId`, `localMediaKey`, `mediaKey` and the rest), 0b (`LoadedDeck.flagged`
> required, `src/format/values.ts`, the barrels) and 0c (deck HTML's classes); a "Phase 2's Task 0"
> below means those, and the names are unchanged. Nothing in this plan needs a token, so Dan's move
> of all token work to Phase 7 (phase 2 Q&A item 3) changes nothing here but Task 9's note.

> **Forward (Phase 2 end):** checked at Phase 2's end, step 5, against what Phases 1–2 built
> (`phase-2` at 45968cb) and against Phase 3's plan as that step rewrote it. Each task's own note
> says what changed there.
> - **Task 1:** its `make add` calls now run Phase 3's Task 0 supply-chain check, which lists every
>   package the lockfile gains and refuses one published less than 14 days ago.
> - **Task 8:** Phase 3's "Study on this device" refuses, keeping nothing, a deck whose path
>   `isLocalName` won't take (Phase 2 Q&A R27), so an `.apkg` deck's folder path is held to it too.
>   "Save to a repo" is Phase 7's, so the task's intro and commit message no longer say this task
>   saves to a repo.
> - **Task 9:** Phase 3's `ExportPanel` listing now takes the ticked decks from
>   `useAppData().decks`, so `ApkgCardTypes` gets them as `LoadedDeck`s, without `loadDecks`.
> - **Task 10:** the forward look reaches Phase 7.
> - **The Tier 1 line:** AGENTS.md's now also names the sanitiser's URL rule, `resolveUrl` (Phase 2
>   Q&A R22). This plan changes none of `src/github/`, the sanitising or `resolveUrl`, so Task 7 is
>   still its only Tier 1 task.
> - **Checked, nothing to change:** no listing here names `unchecked.ts`, `isImportNote`,
>   `refreshLogs`, `putLog`, `confirmLog`, a cached log's `stale`, Review's choices or GitHub's
>   reads. Task 4's hostile-HTML test asserts only what must be absent, so deck HTML's new drops
>   (R26) can't break it. `renderMarkdown(md, deckUrl, holdMedia?)`, `getDeckMedia`,
>   `localMediaKey`, `localDeckUrl`, `putMedia`, `sniffMediaType`, `vite.config.ts`'s `workbox` block,
>   `src/csp.ts` and `ci.yml`'s pins are as this plan quotes them. Every deck an `.apkg` adds joins
>   Review on its own, as every deck now does (Dan's Phase 2 Q&A item 4); no listing here needs to
>   change for it.

> **Forward (Phase 3 start):** Phase 3's start council rewrote what this plan consumes. Each task's
> own note says what changed there:
> - **Task 1:** `make anki-check` imports four files now (`flashcards-check.txt`, `flashcards-hsk.txt`,
>   `flashcards-hostile.txt` and `flashcards-plain.txt`, each into a note type with a field per side),
>   and runs `uv run --locked --no-build` with no environment but `PATH` and `HOME`, its packages from
>   `scripts/anki_check.py.lock`; Task 5b's review and fix round tightened it further (*Forward (Phase 3,
>   Task 5b)* at Tasks 1 and 6). `fflate` 0.8.3 is a direct
>   dependency already (Phase 3's Task 0b).
> - **Task 4:** `ttsToAnki` returns `null` for a language that isn't a BCP 47 tag, and
>   `htmlToMarkdown` keeps a value as written (a `<br>` is a plain line break, list markers take one
>   space, a backslash stays only where it changes what shows).
> - **Task 8:** `readImport` refuses a file over 10 MB before it reads it, and `studyHere` answers
>   four ways: `studied`, `exists` (with `replacing`), `refused` and `failed`.
>   Since Task 7a's close, `studyHere(decks, now, replace?)` takes on Replace the `replacing` list the
>   `exists` answer gave (each with `held`, the record as the question read it), not `true`, and
>   `putImport` writes only over what was shown: a deck changed since the question gives `failed`.
> - **Task 9:** Phase 3's `ExportOption` has no `Settings`, and `build` takes the decks alone: Task 9
>   adds both back, with the `.apkg` option that uses them.
> - **Phase end, step 9:** Dan's look in Anki desktop now covers the Anki-text export too (Phase 3's
>   Task 10, moved here, as the kickoff council's Y6 had it).

## Global Constraints

Every task's requirements include these. Quotes are the spec's words; "council" points at `docs/superpowers/specs/2026-11-30-flashcards-kickoff-council.md`, *Decisions*.

- **Browser only:** "All computing in the browser (D6). Anything plain JavaScript can't do uses a WebAssembly build (`sql.js` for SQLite), never a server, in every phase including Android." The Python script and the zstd encoder are test tools; nothing the app ships calls them.
- **Import:** "From an `.apkg`: each Anki deck and note type becomes one deck file; fields become sides; card types become `directions`; HTML becomes Markdown (`\(…\)` maths becomes `$…$`); media goes into a `media/` folder beside the deck; tags are kept. A preview comes first."
- **Both layouts:** "`.apkg` in both the older layout (`collection.anki2` or `collection.anki21`, a JSON `media` map) and the newer compressed one (`collection.anki21b`, zstd, a protobuf media map)."
- **Export:** "`.apkg`: one note type with every side as a field, a card type per direction (front: the prompt side; back: the sides chosen), CSS for the Hanzi grid, the media and the tags. Each note's Anki ID is derived from the deck name and the key, so exporting again updates notes in Anki rather than duplicating them. The `.apkg` is written in the older layout, which current Anki imports."
- **The card types are chosen at export** (council G4): a picker on the Export page, preselected from the deck's `directions` and used for that export only, so Review's schedule is untouched; it lists the card types Anki will get.
- **A direction is its prompt side and its first revealed side** (council G9): two directions may not share both; revealed sides after the first can change freely. `directionId` (Phase 2) is `prompt>first revealed`.
- **Keys may name several sides** (council G1): `DeckSettings.key` is `string[]`, and `cardKey` joins their values with " · ". An Anki import's key comes from Phase 3's `chooseAnkiKey` (council G2), the rule Anki-text import shares.
- **One media allowlist** (council S5): PNG, JPEG, GIF, WebP, SVG, MP3, M4A, Ogg, WAV, checked by content with Phase 1's `sniffMediaType`; `putMedia` refuses anything else. An `.apkg`'s other files (`.html`, `.js`) are left out, with a warning, before the preview.
- **Untrusted packages are bounded** (council S16): a package that unpacks to more than 512 MB is refused, a collection over 128 MB is refused, and a media file over 128 MB is left out with a warning; zip entries are checked by declared size before inflating, zstd frames while decompressing.
- **Known limits (D5):** "a deck from Anki duplicates once when sent back to the same collection; cloze kept as text". Anki's review history is not imported (S50 is on the Later list). Exporting again replaces edits made to those notes in Anki (council R24), which the Export page says.
- **No raw deck HTML:** "Values are never inserted as raw HTML: Markdown is rendered, then cleaned (D3)." Anki HTML becomes Markdown before it is stored; Markdown sent to Anki goes through Phase 3's `markdownToHtml`, which escapes raw HTML and keeps only `https:` targets and media paths (relative, with no leading `/`, `..` segment, `?`, `#` or `_anki`, read percent-decoded; Phase 3's Task 4).
- **One network module:** "`src/github/` is the only module that makes requests." `src/convert/` makes none; `sql.js` loads from a bundled chunk, never a CDN ("every library is bundled at a pinned version, with no runtime CDN"). The chunk is left out of the service worker's precache (council Y4), so the first `.apkg` on a device needs the network once, and the app says so.
- **The token** lives in memory only: never in a fixture, a test, a log or an error message.
- **Tier 1** covers the Content Security Policy (Task 7). AGENTS.md's line: "**Tier 1** covers any change to `src/github/`, the sanitising in `src/render/` and the URL rule it applies (`src/format/values.ts`'s `resolveUrl`), and the Content Security Policy." This plan touches no other part of it.
- **Pinned versions** (published on or before 2026-11-16): `sql.js` 1.16.0, `fflate` 0.8.3, `fzstd` 0.1.1, `@types/sql.js` 1.4.11 (dev), `@hpcc-js/wasm-zstd` 1.17.0 (dev); Python `anki` 26.9.4 in the script's PEP 723 block (Phase 3's). Phase 1 pins `marked` 18.2.1, Vite 8.3.8, Vitest 5.1.0; Phase 3 pins `turndown` and its xlsx libraries, which resolve `fflate` to the same single 0.8.3 (council R20).
- **fflate's sync API** (`unzipSync`, `zipSync`): an `.apkg` is read and written in one pass over bytes already in memory, so workers gain nothing; the sync `unzipSync` also takes the size filter above.
- **Commands** go through `make`. `make test ARGS=<file>` runs one test file. Phase 4 adds no target: it extends Phase 3's `make anki-check`.

## Review Focus

The five inputs most likely to bite a person that the scenario rows don't name, each pinned by a test in the task that owns the code:

1. **A file that isn't the `.apkg` the app expects:** not a zip, a zip with no collection, a package from a newer Anki (`meta` version 4), or one that unpacks past the size limits (a zip or zstd bomb). Expected: a sentence saying what's wrong and what to do, never a stack trace or a frozen tab. Test: Task 2, `apkg-package.test.ts`, its "refuses …" and size-limit cases.
2. **Media names Anki allows but URLs and Markdown don't:** spaces, parentheses, CJK, and two names that clean to the same one; and files that aren't media at all (`.html`, `.js`). Expected: every picture and sound kept under a safe name, references rewritten, no file overwriting another, everything else left out with a warning. Test: Task 5, `apkg-read.test.ts`, "renames media …" and "leaves out media …".
3. **A vocabulary deck whose first field repeats** (行 xíng and 行 háng) or is empty. Expected: the deck still imports, keyed on another unique field, or on a new `Anki ID` side, with a warning; never refused. Test: Task 5, "keys a deck whose first field repeats".
4. **Hostile HTML in someone else's Anki deck** (`<script>`, `onerror`, `javascript:` links), and raw HTML in a deck exported to Anki. Expected: imported values hold no HTML and render clean; exported fields hold the HTML escaped. Test: Task 4, `apkg-fields.test.ts`, "hostile HTML …" cases.
5. **Exporting a deck whose media isn't on the device** (media is fetched when a card first shows it, so a repo deck's unseen pictures aren't stored). Expected: the `.apkg` is still made, and the page lists the files it left out. Test: Task 9, `apkgExport.test.ts`, its `collectMedia` case and the export-notes case.

## Checked while planning

Facts the listings rely on, checked on 2026-11-30 against Anki's source (ankitects/anki at `7ae6c3d`) and against real exports made with Anki's own code (`anki` 26.9.4):

- **Layouts** (`rslib/src/import_export/package/meta.rs`): a `meta` file holds protobuf `PackageMetadata { version = 1 }`: 1 is `collection.anki2`, 2 `collection.anki21`, 3 `collection.anki21b`; with no `meta`, `collection.anki21` means 2, else 1. Version 3 zstd-compresses the collection, the media map and every media file; versions 1 and 2 compress none of them. Every export also holds a stub `collection.anki2` that says "please update" (`colpkg/export.rs`, `write_dummy_collection`), so the reader must follow `meta`, never the stub.
- **Media** (`package/media.rs`, `proto/anki/import_export.proto`): files are stored under their index, `"0"`, `"1"`, …; the older map is JSON `{"0": "name.jpg"}`; the newer is `MediaEntries { repeated MediaEntry entries = 1 }`, `MediaEntry { string name = 1; uint32 size = 2; bytes sha1 = 3; optional uint32 legacy_zip_filename = 255 }`, the zip name being `legacy_zip_filename` when set, else the entry's index. A real map from Anki 26.9.4 is the test vector in Task 1. Anki's encoder streams, so its frames carry no content size: a size limit has to count while decompressing.
- **Schema 11** (`rslib/src/storage/schema11.sql`): tables `col`, `notes`, `cards`, `revlog`, `graves`; `col.models`, `col.decks`, `col.dconf` and `col.conf` are JSON; fields are joined by `\x1f`; tags are space-separated with a space at each end. The JSON keys Anki requires are those without `#[serde(default)]` in `notetype/schema11.rs`, `decks/schema11.rs` and `deckconfig/schema11.rs`.
- **Schema 18** (`storage/upgrades/schema14_upgrade.sql`, `schema15_upgrade.sql`): note types, fields, templates and decks move to tables; `notetypes.config` is protobuf `Notetype.Config` (`kind = 1`, 1 for cloze; `sort_field_idx = 2`; `css = 3`), `templates.config` is `Template.Config` (`q_format = 1`, `a_format = 2`); deck names use `\x1f` between levels where schema 11 uses `::`. The `col` JSON columns are empty. A real newer export holds every note type in the collection, used or not.
- **The `unicase` collation:** schema 18 declares `name text NOT NULL COLLATE unicase` on `notetypes`, `fields`, `templates`, `decks`, `deck_config` and `tags`. sql.js can't register a collation, and with it unregistered `SELECT * FROM fields` fails with "no query solution". Rewriting `sqlite_master` with `PRAGMA writable_schema` to drop the collation, then reopening, reads every table; a sql.js database can't create a `COLLATE unicase` column either, so fixtures create `COLLATE NOCASE` and rewrite it to `unicase` the same way. Checked with sql.js 1.16.0.
- **Import matching** (`apkg/import/notes.rs`): an incoming note with a known GUID updates the existing note only if both use the same note type id and the incoming `mod` is newer (`UpdateCondition::IfNewer`, the default); a note type with a changed set of fields or templates is added as a copy, and its notes are skipped as "conflicting" unless the import ticks "Merge note types". Note and card ids must not be later than tomorrow (`dbcheck.rs`, `maybe_fix_invalid_ids`). Anki recomputes `sfld` and `csum` when it adds or updates a note (`notes/mod.rs`, `prepare_for_update`). Card type names must be unique in a note type (`idx_templates_name_ntid`); names such as `Hanzi → English` import fine.
- **The writer, imported by Anki:** this plan's `writeApkg`, exporting the same two decks twice, was imported twice by `anki` 26.9.4: 4 notes new, then 4 updated, 0 duplicated, 7 cards both times, media and tags kept. Adding a direction between the two exports made Anki skip the notes as conflicting unless "Merge note types" was ticked, which then updated them.
- **Speech in Anki** (`rslib/src/card_rendering/parser.rs`, `template_filters.rs`): `[anki:tts lang=zh_CN]你好[/anki:tts]` in a field is spoken; `[sound:name]` plays a media file.
- **The listings, run:** every listing of Tasks 1 to 6, and Tasks 8 and 9's unit tests, as printed here, type-checked under `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` and `verbatimModuleSyntax` with TypeScript 6.0.3, and passed on Vitest 5.1.0 with jsdom 31.0.1 and React 19.1.10 (77 tests, plus 4 run by `make anki-check`), against Phase 3's own listings of `src/convert/html.ts`, `paths.ts` and `types.ts`, and stand-ins for the other names they consume, shaped as their plans give them after the council (Phase 1's `src/format` with `key: string[]`, `src/render/classify.ts`, `src/render/markdown.ts`, `src/render/deckMedia.ts`, `src/store` with `mediaKey` and `sniffMediaType`; Phase 2's `directionId`; Phase 3's `anki-key.ts`, `ttsToAnki`/`ttsFromAnki`, `import.ts`, `exportFormats.ts` with `Settings`); the e2e specs type-checked against `@playwright/test` 1.65.1. `make anki-check`'s Phase 4 steps passed with `anki` 26.9.4 through a copy of Phase 3's `scripts/anki_check.py` with these commands added. All of it runs again, for real, at Phase 4's start.
- **A jsdom pitfall:** in Vitest's jsdom environment `TextEncoder` (and so fflate's `strToU8`) returns a `Uint8Array` from another realm: `instanceof Uint8Array` is false, and `toEqual` fails against fflate's or sql.js's arrays with the same bytes. The tests compare bytes as text or plain arrays, and the code tests a blob with `typeof value === 'object'`.
- **Libraries:** sql.js's `dist/sql-wasm-inline.js` (965 KB) embeds the WebAssembly, runs in Vitest's jsdom and node environments and in a Vite 8.3.8 build (which warns that `node:fs` and `node:crypto` are externalized; those paths never run in a browser), as a chunk named `sql-wasm-inline-<hash>.js`. In Chromium, compiling it under `script-src 'self'` fails ("Compiling or instantiating WebAssembly module violates … script-src 'self'") and works with `'wasm-unsafe-eval'` added. fzstd decompresses frames with and without a content size, and its streaming `Decompress` hands out 128 KB chunks, so a limit stops a bomb early; a throw in its handler leaves `push`. `@hpcc-js/wasm-zstd`'s `compressChunk`/`compressEnd` writes frames without a content size, as Anki does. fflate 0.8.2 and 0.8.3 share their worker thresholds (160 000 and 524 288 bytes).

## Calls this plan makes

Agent's calls, each a design choice the spec and the council leave open; a reviewer may question any of them. Each is listed on the kickoff Q&A page's "Decided without Dan (planning)" (council G10).

- **Which deck a note joins:** the deck of its card with the lowest `ord`; notes with no cards and note types no note uses are left out.
- **Names and paths:** an Anki deck with one note type keeps its name (`Languages::Chinese`); with several, each deck file is named `<deck> · <note type>`. The path follows the levels: `languages/chinese.txt`, built with Phase 3's `fileBase` and `suggestedPath`; a taken path gets `-2`.
- **Tags:** a `Tags` side (`Tags 2` if a field already has that name), last, only when some note has tags.
- **Format:** blocks (`.md`) when any value holds a line break, else a table (`.txt`, tab-separated).
- **Media:** renamed to letters, digits, `.`, `_` and `-` (others become `_`), `-2` on a clash; only files a deck names go with it; a file named but missing, or not on the allowlist, is a warning.
- **Card types on import:** a front showing no field is left out with a warning; a back showing no other field reveals every other side; two card types with the same prompt and first revealed side keep the first (council G9).
- **Card types on export:** named `<prompt> → <first revealed>` (Anki matches card types by name, so the name stays while later reveals change), each revealed side under its name on the back, hidden when empty; note type `flashcards: <deck>`, its id and the Anki deck's derived from the deck name; every note's `mod` the export time, which is what makes Anki update rather than skip; no card for an empty prompt; `tts:` as Anki's tts tag when the deck has a `tts` language, `smiles:` as text, 1 to 6 Hanzi as grid cells the note type's CSS draws.
- **The size limits:** 128 MB a file, 512 MB a package, unpacked (council S16 left the numbers open).
- **sql.js's inline build**, loaded on first use as its own chunk and left out of the precache, and `'wasm-unsafe-eval'` in the policy's `script-src` (Task 7, Tier 1).
- **Anki's own code as a test tool:** Phase 3's `scripts/anki_check.py` gains `export` and `import`, and its `make anki-check` runs them (council Y6). It never ships, and `make check` doesn't run it (it downloads Anki's wheel); Tasks 1 and 6, the phase end, and a monthly CI run do (council R15). The check by eye in Anki desktop is offered to Dan after the merge and holds nothing up.

***

### Task 1: Check Anki's package formats with Anki's own code

**Tier:** 2 · **Scenarios:** S33, S34 (the layouts' facts)

> **Forward (Phase 3, Task 5b):** Phase 3's Task 5b's review and fix round changed `make anki-check`
> and `scripts/anki_check.py` after this task's listings were written. The recipe now has `--no-build`
> and checks four files (`flashcards-check.txt`, `flashcards-hsk.txt`, `flashcards-hostile.txt`,
> `flashcards-plain.txt`); the script's docstring names its new checks (Anki's note count against the
> file's rows, a skipped note, a deck name or tag kept as raw HTML), and its imports include `csv` and
> `io`. Step 3's docstring, imports and recipe below start from that text, so applying them keeps the
> fixes; the Makefile's comment above the target and `anki-sample.test.ts` stay as Phase 3 built them.

> **Forward (Phase 1 end):** Step 3 adds the five pins through Phase 1's `make add` (pinned exactly, no install scripts; `DEV=1` for the test-only two; end council security F3), not a bare `npm install`.

> **Forward (Phase 2 end):** Step 3's two `make add` calls run Phase 3's Task 0 supply-chain check (`build/supply-check.ts`). It lists every entry the lockfile gains or changes, with its publish date, and refuses the change if one was published less than 14 days ago or has no publish date, isn't the npm registry's own tarball for its version, has no integrity hash or one that changed, or has a name or version npm wouldn't publish (Phase 3's Task 0 as built; *Forward (Phase 3, Task 0)*). npm resolves no version newer than 14 days (`--before`), so an exact pin newer than that stops npm with `ETARGET`. Either way, nothing is added. In a scratch run on 2026-12-04, after Phase 3's three adds, both calls passed:
> - the first listed `fzstd` 0.1.1 (published 2024-03-15) and `sql.js` 1.16.0 (2026-11-10). `fflate` 0.8.3 was already in the lockfile from Phase 3, so it gained no entry;
> - the second listed `@hpcc-js/wasm-zstd` 1.17.0 (2026-10-21), `@types/emscripten` 1.41.6 (2026-09-01) and `@types/sql.js` 1.4.11 (2026-03-27).
>
> Copy both lists into Step 6's commit body. On a refusal the task stops, as Phase 3's Task 0b says: an age refusal waits, or a ruling pins an older version, logged as decided without Dan; another host or a missing integrity hash is a stop for Dan.

> **Forward (Phase 3 start):** Phase 3's Task 5b rewrote `scripts/anki_check.py`'s `import-text` (a
> note type with a field per column, a check that no field is empty), locked its packages
> (`scripts/anki_check.py.lock`, `[tool.uv]` `exclude-newer`), and runs it with `env -i PATH HOME`
> and `uv run --locked`; its files were `flashcards-check.txt` and `flashcards-hsk.txt` (four now:
> see *Forward (Phase 3, Task 5b)* above). Step 3's docstring and recipe above are rewritten to match; `export` adds no Python package, so the lock
> stands. Phase 3's Task 0b made `fflate` 0.8.3 a direct dependency, so Step 3's `make add` changes
> no `fflate` entry.

Listing run: at Phase 4's start (consumes code from Phases 1–3). While planning, on 2026-11-30, this task's listings ran green against real exports from `anki` 26.9.4 (see *Checked while planning*).

This is the spec's open item "The newer `.apkg` layout (zstd, protobuf media map) is checked against a real export from current Anki at Phase 4's start". The export comes from Anki's own code (the `anki` package is Anki's Rust core with its Python layer), so no binary file is committed and no [Dan] step is needed.

**Files:**
- Modify: `package.json`, `package-lock.json` (the five pins)
- Create: `src/convert/protobuf.ts`, `src/convert/sqlite.ts`, `src/convert/sql-wasm-inline.d.ts`
- Modify: `scripts/anki_check.py` (Phase 3's: the `export` command), `Makefile` (Phase 3's `anki-check`: two steps), the spec (*Open items*)
- Test: `src/convert/protobuf.test.ts`, `src/convert/sqlite.test.ts`, `src/convert/apkg-real.test.ts`

**Interfaces:**
- Consumes: Phase 1's `Makefile` (its `node_modules` target; `make test ARGS=<file>` is `npx vitest run $(ARGS)`), Vitest's jsdom environment; Phase 3's `scripts/anki_check.py` (PEP 723 `anki==26.9.4`; commands as `name(args: list[str]) -> int` in `COMMANDS`, `main()` dispatching on `sys.argv[1]` and exiting 2 with the docstring on an unknown one) and its `make anki-check` recipe (`DIR=<folder>` keeps the files).
- Produces:
  - `src/convert/protobuf.ts`: `interface ProtoField { field: number; wire: 0 | 1 | 2 | 5; value: bigint | Uint8Array }`, `class ProtoError extends Error`, `readProto(bytes: Uint8Array): ProtoField[]`, `protoHas(fields: ProtoField[], field: number): boolean`, `protoUint(fields, field): number`, `protoBytes(fields, field): Uint8Array`, `protoString(fields, field): string`, `protoMessages(fields, field): ProtoField[][]`.
  - `src/convert/sqlite.ts`: `SQL_JS_OFFLINE: string`, `loadSqlJs(): Promise<SqlJsStatic>`, `openDatabase(bytes?: Uint8Array): Promise<Database>` (types from `sql.js`).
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

  it('refuses a truncated field, a group wire type and field number 0', () => {
    expect(() => readProto(hex('0a0561'))).toThrow(ProtoError);
    expect(() => readProto(hex('0b'))).toThrow(ProtoError);
    expect(() => readProto(hex('0001'))).toThrow(ProtoError);
  });
});
```

`src/convert/sqlite.test.ts` (council Y4: sql.js isn't precached, so its chunk can fail to load offline):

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
make add DEV=1 PKGS="@types/sql.js@1.4.11 @hpcc-js/wasm-zstd@1.17.0"
npm ls fflate
```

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

export function readProto(bytes: Uint8Array): ProtoField[] {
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
    if (wire === 0) fields.push({ field, wire, value: varint() });
    else if (wire === 1) fields.push({ field, wire, value: take(8) });
    else if (wire === 2) fields.push({ field, wire, value: take(Number(varint())) });
    else if (wire === 5) fields.push({ field, wire, value: take(4) });
    else throw new ProtoError(`Protobuf wire type ${wire} is not read here.`);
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
export function protoMessages(fields: ProtoField[], field: number): ProtoField[][] {
  return fields.flatMap((f) =>
    f.field === field && typeof f.value !== 'bigint' ? [readProto(f.value)] : [],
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

let loading: Promise<SqlJsStatic> | null = null;

export function loadSqlJs(): Promise<SqlJsStatic> {
  loading ??= import('sql.js/dist/sql-wasm-inline.js').then(
    (module) => module.default(),
    () => {
      loading = null; // let a later call try again
      throw new Error(SQL_JS_OFFLINE);
    },
  );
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

these three functions after `import_text`:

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

- [ ] **Step 4: Run the tests, then the check against Anki.** `make test ARGS=src/convert/protobuf.test.ts` (7 passed) and `make test ARGS=src/convert/sqlite.test.ts` (2 passed). `make anki-check`. Expected: Phase 3's `import-text` lines, then `exported latest.apkg and legacy.apkg to <folder>`, then `Tests  2 passed (2)`, then the closing line. If Anki's output no longer matches (a test fails), this is the open item's finding: record it, and rewrite Tasks 2 to 6's listings to what Anki now writes before going on (*Forward*). Then record the result in the spec, replacing the open item's line "**The newer `.apkg` layout** (zstd, protobuf media map) is checked against a real export from current Anki at Phase 4's start." with:

```markdown
- **The newer `.apkg` layout** was checked on <date> against exports from Anki's own code (`anki`
  26.9.4) by `make anki-check`: `meta` version 3; a zstd `collection.anki21b` at schema 18, its
  name columns `COLLATE unicase`; a zstd protobuf media map; zstd media files; and a stub
  `collection.anki2` beside them. The older layout: `meta` version 2, `collection.anki21` at schema
  11, a JSON media map. `make anki-check` repeats the check at each phase end and monthly in CI.
```

- [ ] **Step 5: Run the checks; they pass.** `make check`.

- [ ] **Step 6: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

```text
feat(convert): 🤖 read protobuf and check Anki's package formats with Anki's own code

Adds a protobuf reader for the messages inside Anki packages, sql.js's
inline build behind openDatabase (a sentence when its chunk can't load,
since it isn't precached), and an export command in scripts/anki_check.py,
which writes a small deck in both .apkg layouts with Anki's own code (the
anki package, 26.9.4). make anki-check now runs it and checks what the
reader will rely on: meta 3, a zstd collection.anki21b at schema 18 with
unicase name columns, a zstd protobuf media map and zstd media files; meta
2, collection.anki21 at schema 11 and a JSON media map for the older layout.
npm ls fflate shows one copy. The spec's open item records the result.

The new test failed first with: Failed to resolve import "./protobuf" from
"src/convert/protobuf.test.ts".

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 1
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add package.json package-lock.json src/convert/protobuf.ts src/convert/protobuf.test.ts \
  src/convert/sqlite.ts src/convert/sqlite.test.ts src/convert/sql-wasm-inline.d.ts \
  src/convert/apkg-real.test.ts scripts/anki_check.py Makefile \
  docs/superpowers/specs/2026-11-30-flashcards-design.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

Expected: the trailers show `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 1`.

- [ ] **Step 7: Review, look forward, close.**
  - **Review (Tier 2):** Matt Pocock's `code-review` from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, Standards and Spec in two subagents, given this task, S33, S34 and the spec; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding.
  - **Forward:** Tasks 2 to 6 consume `readProto`, `openDatabase` and the facts `make anki-check` checked; if Step 4 found Anki writing something else, their listings are rewritten now and named under `Forward:`.
  - **Docs:** the spec's open item (Step 4).
  - **Close:** the plan with this task's boxes ticked and **Now** set to `Task 2: Read the package layer of an .apkg, open.` Message:

```text
docs(plan): 🤖 close Task 1: Check Anki's package formats with Anki's own code

Drift: <how the build departed from the plan, and why; or "none">
Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <later tasks or phases the forward review changed, and how; or "none">
Tier: 2
Rounds: <Matt's code-review, Standards and Spec in two subagents; any re-review>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 1
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

  `git add docs/superpowers/plans/2026-11-30-flashcards-phase-4.md` (and any doc the review fixed), `git commit -F`, check the trailers; then the ledger line `Task 1: complete (commits <base7>..<close7>, review clean)`; then CI green on the closing commit.

***

### Task 2: Read the package layer of an .apkg

**Tier:** 2 · **Scenarios:** S33, S34

Listing run: at Phase 4's start (consumes code from Phases 1–3).

**Files:**
- Create: `src/convert/apkg-package.ts`
- Create: `src/convert/fixtures/apkg-builder.ts` (test-only: packages)
- Test: `src/convert/apkg-package.test.ts`

**Interfaces:**
- Consumes: Task 1's `readProto`, `protoHas`, `protoUint`, `protoString`, `protoMessages`; fflate's `unzipSync` (with its `filter` option, given each entry's declared `originalSize`); fzstd's streaming `Decompress`.
- Produces:
  - `src/convert/apkg-package.ts`: `type ApkgLayout = 'legacy1' | 'legacy2' | 'latest'`, `interface ApkgMedia { name: string; bytes: Uint8Array }`, `interface ApkgPackage { layout: ApkgLayout; collection: Uint8Array; media: ApkgMedia[]; warnings: string[] }`, `interface ApkgLimits { entryBytes: number; totalBytes: number }`, `APKG_LIMITS` (128 MB, 512 MB), `class ApkgError extends Error`, `openPackage(bytes: Uint8Array, limits?: ApkgLimits): ApkgPackage`.
  - `src/convert/fixtures/apkg-builder.ts` (tests only): `type FixtureLayout`, `interface FixtureMedia { name: string; bytes: Uint8Array }`, `interface PackageOptions { meta?: number | null; stub?: boolean; mediaMap?: boolean; zipNamesFrom?: number; dropFiles?: string[] }`, `type ProtoInput`, `writeProto(fields: ProtoInput[]): Uint8Array`, `zstdCompress(data: Uint8Array): Promise<Uint8Array>`, `STUB_TEXT`, `buildPackage(collection: Uint8Array, media: FixtureMedia[], layout: FixtureLayout, options?: PackageOptions): Promise<Uint8Array>`.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Write the failing test.** The builder first, `src/convert/fixtures/apkg-builder.ts`:

```ts
// Test-only: builds Anki packages the way Anki writes them, so the tests need no binary fixtures.
// Nothing the app ships imports this file.
import { Zstd } from '@hpcc-js/wasm-zstd';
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

let zstd: Promise<Zstd> | null = null;

// Streamed, as Anki's encoder writes: the frame header carries no content size.
export async function zstdCompress(data: Uint8Array): Promise<Uint8Array> {
  const codec = await (zstd ??= Zstd.load());
  codec.resetCompression(0);
  const head = codec.compressChunk(data);
  const tail = codec.compressEnd();
  const out = new Uint8Array(head.length + tail.length);
  out.set(head, 0);
  out.set(tail, head.length);
  return out;
}

export const STUB_TEXT = 'Please update to the latest Anki version, then import the .colpkg/.apkg file again.';

const COLLECTION: Record<FixtureLayout, string> = {
  legacy1: 'collection.anki2',
  legacy2: 'collection.anki21',
  latest: 'collection.anki21b',
};
const VERSION: Record<FixtureLayout, number> = { legacy1: 1, legacy2: 2, latest: 3 };

export async function buildPackage(
  collection: Uint8Array,
  media: FixtureMedia[],
  layout: FixtureLayout,
  options: PackageOptions = {},
): Promise<Uint8Array> {
  const latest = layout === 'latest';
  const files: Zippable = {};
  const dropped = new Set(options.dropFiles ?? []);
  const put = (name: string, bytes: Uint8Array) => {
    if (!dropped.has(name)) files[name] = [bytes, { level: name.startsWith('collection.anki21') && !latest ? 6 : 0 }];
  };
  const meta = options.meta === undefined ? (layout === 'legacy1' ? null : VERSION[layout]) : options.meta;
  if (meta !== null) put('meta', writeProto([[1, meta]]));
  put(COLLECTION[layout], latest ? await zstdCompress(collection) : collection);
  if (layout !== 'legacy1' && options.stub !== false) put('collection.anki2', strToU8(STUB_TEXT));
  const offset = latest ? (options.zipNamesFrom ?? 0) : 0;
  for (const [i, m] of media.entries()) {
    put(String(i + offset), latest ? await zstdCompress(m.bytes) : m.bytes);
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
      put('media', await zstdCompress(writeProto(entries.map((e): ProtoInput => [1, e]))));
    } else {
      put('media', strToU8(JSON.stringify(Object.fromEntries(media.map((m, i) => [String(i), m.name])))));
    }
  }
  return zipSync(files);
}
```

`src/convert/apkg-package.test.ts` (Review Focus 1 is its "refuses …" and size-limit cases):

```ts
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { ApkgError, openPackage } from './apkg-package';
import { buildPackage, STUB_TEXT, type FixtureMedia } from './fixtures/apkg-builder';

// The package layer never parses the collection, so any bytes stand in for one here.
const COLLECTION = strToU8('the collection database');
const MEDIA: FixtureMedia[] = [
  { name: 'ni hao.mp3', bytes: strToU8('ID3 ni hao') },
  { name: 'pic one.png', bytes: strToU8('PNG pic') },
];
const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

describe('openPackage', () => {
  it('reads the oldest layout: collection.anki2, no meta, a JSON media map', async () => {
    const pkg = openPackage(await buildPackage(COLLECTION, MEDIA, 'legacy1'));
    expect(pkg.layout).toBe('legacy1');
    expect(text(pkg.collection)).toBe('the collection database');
    expect(pkg.media.map((m) => [m.name, text(m.bytes)])).toEqual([
      ['ni hao.mp3', 'ID3 ni hao'],
      ['pic one.png', 'PNG pic'],
    ]);
    expect(pkg.warnings).toEqual([]);
  });

  it('reads collection.anki21 with meta 2, never the "please update" stub beside it', async () => {
    const pkg = openPackage(await buildPackage(COLLECTION, MEDIA, 'legacy2'));
    expect(pkg.layout).toBe('legacy2');
    expect(text(pkg.collection)).not.toBe(STUB_TEXT);
    expect(text(pkg.collection)).toBe('the collection database');
  });

  it('reads collection.anki21 when there is no meta', async () => {
    const pkg = openPackage(await buildPackage(COLLECTION, MEDIA, 'legacy2', { meta: null, stub: false }));
    expect(pkg.layout).toBe('legacy2');
  });

  it('reads the newer layout (S34): meta 3, zstd collection.anki21b, zstd protobuf media map, zstd media', async () => {
    const pkg = openPackage(await buildPackage(COLLECTION, MEDIA, 'latest'));
    expect(pkg.layout).toBe('latest');
    expect(text(pkg.collection)).toBe('the collection database');
    expect(pkg.media.map((m) => [m.name, text(m.bytes)])).toEqual([
      ['ni hao.mp3', 'ID3 ni hao'],
      ['pic one.png', 'PNG pic'],
    ]);
  });

  it("finds newer-layout media by legacy_zip_filename when it's set", async () => {
    const pkg = openPackage(await buildPackage(COLLECTION, MEDIA, 'latest', { zipNamesFrom: 5 }));
    expect(pkg.media.map((m) => text(m.bytes))).toEqual(['ID3 ni hao', 'PNG pic']);
  });

  it('reads a package with no media map as one with no media', async () => {
    const pkg = openPackage(await buildPackage(COLLECTION, MEDIA, 'legacy2', { mediaMap: false }));
    expect(pkg.media).toEqual([]);
  });

  it('warns about a listed media file the zip lacks, and skips a name with a path in it', async () => {
    const unsafe = [...MEDIA, { name: '../escape.sh', bytes: strToU8('#!/bin/sh') }];
    const pkg = openPackage(await buildPackage(COLLECTION, unsafe, 'legacy2', { dropFiles: ['1'] }));
    expect(pkg.media.map((m) => m.name)).toEqual(['ni hao.mp3']);
    expect(pkg.warnings).toEqual([
      'The package lists the media file "pic one.png" but does not hold it.',
      'Skipped the media file "../escape.sh": its name is not a plain file name.',
    ]);
  });

  it('refuses a package from a newer Anki, saying what to do', async () => {
    const bytes = await buildPackage(COLLECTION, MEDIA, 'latest', { meta: 4 });
    expect(() => openPackage(bytes)).toThrow(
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
    const bytes = zipSync({ 'collection.anki2': COLLECTION, media: strToU8('{not json') });
    expect(() => openPackage(bytes)).toThrow('The list of media files inside this package is damaged.');
  });
});

describe('openPackage, size limits (council S16)', () => {
  const LIMITS = { entryBytes: 1000, totalBytes: 5000 };
  const zeros = (name: string, length: number): FixtureMedia => ({ name, bytes: new Uint8Array(length) });

  it('leaves out a media file that unpacks past the entry limit, in either layout', async () => {
    for (const layout of ['legacy2', 'latest'] as const) {
      const media = [{ name: 'ni hao.mp3', bytes: strToU8('ID3 ni hao') }, zeros('huge.wav', 2000)];
      const pkg = openPackage(await buildPackage(COLLECTION, media, layout), LIMITS);
      expect(pkg.media.map((m) => m.name)).toEqual(['ni hao.mp3']);
      expect(pkg.warnings).toEqual(['Left out the media file "huge.wav": it unpacks to more than 1000 bytes.']);
    }
  });

  it('refuses a collection that unpacks past the entry limit, zstd frames included', async () => {
    for (const layout of ['legacy2', 'latest'] as const) {
      const bytes = await buildPackage(new Uint8Array(2000), [], layout);
      expect(() => openPackage(bytes, LIMITS)).toThrow(
        'The collection inside this package unpacks to more than 1000 bytes, more than this app reads.',
      );
    }
  });

  it('refuses a package that unpacks past the total limit', async () => {
    for (const layout of ['legacy2', 'latest'] as const) {
      const media = ['a', 'b', 'c', 'd', 'e', 'f'].map((n) => zeros(`${n}.wav`, 900));
      const bytes = await buildPackage(COLLECTION, media, layout);
      expect(() => openPackage(bytes, LIMITS)).toThrow(
        'This package unpacks to more than 5000 bytes, more than this app reads in a browser.',
      );
    }
  });
});
```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/convert/apkg-package.test.ts`. Expected: FAIL, `Failed to resolve import "./apkg-package" from "src/convert/apkg-package.test.ts". Does the file exist?`

- [ ] **Step 3: Write the code,** `src/convert/apkg-package.ts`:

```ts
import { unzipSync } from 'fflate';
import { Decompress } from 'fzstd';
import { protoHas, protoMessages, protoString, protoUint, readProto } from './protobuf';

// The package layer of an .apkg, read as Anki's rslib/src/import_export/package/ reads it. `meta`
// (protobuf PackageMetadata) names the layout; with no `meta`, collection.anki21 means legacy 2
// and collection.anki2 legacy 1. The latest layout zstd-compresses the collection, the media map
// (protobuf MediaEntries) and each media file; the legacy ones compress none and keep a JSON map,
// {"0": "name.jpg"}. Media files are stored under their index: "0", "1", ….

export type ApkgLayout = 'legacy1' | 'legacy2' | 'latest';
export interface ApkgMedia {
  name: string; // the file name Anki's fields use
  bytes: Uint8Array;
}
export interface ApkgPackage {
  layout: ApkgLayout;
  collection: Uint8Array; // an SQLite database
  media: ApkgMedia[];
  warnings: string[];
}

// A browser holds the whole package in memory while it reads it, so a package that unpacks to
// more than this is refused, and a single media file over the entry limit is left out (council
// S16). Zip entries are checked by their declared size before they are inflated; zstd frames as
// they are decompressed, since Anki's encoder writes no content size.
export interface ApkgLimits {
  entryBytes: number; // one file, unpacked
  totalBytes: number; // every file, unpacked
}
export const APKG_LIMITS: ApkgLimits = { entryBytes: 128 * 2 ** 20, totalBytes: 512 * 2 ** 20 };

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

class OverLimit extends Error {}

const size = (bytes: number): string => (bytes >= 2 ** 20 ? `${Math.round(bytes / 2 ** 20)} MB` : `${bytes} bytes`);

export function openPackage(bytes: Uint8Array, limits: ApkgLimits = APKG_LIMITS): ApkgPackage {
  const tooLarge = new Set<string>();
  let declared = 0;
  let overTotal = false;
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, {
      filter: (file) => {
        if (file.originalSize > limits.entryBytes) {
          tooLarge.add(file.name);
          return false;
        }
        declared += file.originalSize;
        if (declared > limits.totalBytes) overTotal = true;
        return !overTotal;
      },
    });
  } catch {
    throw new ApkgError('This file is not an Anki package: it is not a zip archive.');
  }
  const totalError = () =>
    new ApkgError(`This package unpacks to more than ${size(limits.totalBytes)}, more than this app reads in a browser.`);
  if (overTotal) throw totalError();
  let unpacked = declared;
  // A zstd frame, decompressed up to `cap` bytes; null when it holds more.
  const unzstd = (data: Uint8Array, what: string): Uint8Array | null => {
    const chunks: Uint8Array[] = [];
    let length = 0;
    try {
      new Decompress((chunk) => {
        length += chunk.length;
        if (length > limits.entryBytes) throw new OverLimit();
        chunks.push(chunk);
      }).push(data, true);
    } catch (error) {
      if (error instanceof OverLimit) return null;
      throw new ApkgError(`Could not decompress ${what} inside this package.`);
    }
    unpacked += length - data.length; // the zip entry's own size was counted already
    if (unpacked > limits.totalBytes) throw totalError();
    const out = new Uint8Array(length);
    let at = 0;
    for (const chunk of chunks) {
      out.set(chunk, at);
      at += chunk.length;
    }
    return out;
  };
  const tooLargeError = (what: string) =>
    new ApkgError(`${what} inside this package unpacks to more than ${size(limits.entryBytes)}, more than this app reads.`);

  const layout = detectLayout(files, tooLarge);
  const zstd = layout === 'latest';
  const name = COLLECTION[layout];
  const stored = files[name];
  if (!stored) throw tooLarge.has(name) ? tooLargeError('The collection') : new ApkgError('This file holds no Anki collection.');
  const collection = zstd ? unzstd(stored, 'the collection') : stored;
  if (collection === null) throw tooLargeError('The collection');
  if (tooLarge.has('media')) throw tooLargeError('The list of media files');
  const media: ApkgMedia[] = [];
  const warnings: string[] = [];
  const leftOut = (file: string) =>
    warnings.push(`Left out the media file "${file}": it unpacks to more than ${size(limits.entryBytes)}.`);
  let list: { name: string; zipName: string }[] = []; // older AnkiDroid packages have no media map
  const rawList = files.media;
  if (rawList !== undefined) {
    const listBytes = zstd ? unzstd(rawList, 'the media list') : rawList;
    if (listBytes === null) throw tooLargeError('The list of media files');
    list = mediaList(listBytes, zstd);
  }
  for (const { name: file, zipName } of list) {
    if (!isPlainFileName(file)) {
      warnings.push(`Skipped the media file "${file}": its name is not a plain file name.`);
      continue;
    }
    const data = files[zipName];
    if (!data) {
      if (tooLarge.has(zipName)) leftOut(file);
      else warnings.push(`The package lists the media file "${file}" but does not hold it.`);
      continue;
    }
    const content = zstd ? unzstd(data, `the media file "${file}"`) : data;
    if (content === null) leftOut(file);
    else media.push({ name: file, bytes: content });
  }
  return { layout, collection, media, warnings };
}

function detectLayout(files: Record<string, Uint8Array>, tooLarge: Set<string>): ApkgLayout {
  const meta = files.meta;
  if (meta) {
    let version = 0;
    try {
      version = protoUint(readProto(meta), 1);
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
  if (files['collection.anki21'] || tooLarge.has('collection.anki21')) return 'legacy2';
  if (files['collection.anki2'] || tooLarge.has('collection.anki2')) return 'legacy1';
  throw new ApkgError('This file holds no Anki collection.');
}

function mediaList(raw: Uint8Array, zstd: boolean): { name: string; zipName: string }[] {
  try {
    if (zstd) {
      return protoMessages(readProto(raw), 1).map((entry, index) => ({
        name: protoString(entry, 1),
        zipName: String(protoHas(entry, 255) ? protoUint(entry, 255) : index),
      }));
    }
    const map: unknown = JSON.parse(new TextDecoder().decode(raw));
    if (map === null || typeof map !== 'object') throw new Error('not an object');
    return Object.entries(map)
      .filter((pair): pair is [string, string] => typeof pair[1] === 'string')
      .sort((a, b) => Number(a[0]) - Number(b[0]))
      .map(([zipName, name]) => ({ name, zipName }));
  } catch {
    throw new ApkgError('The list of media files inside this package is damaged.');
  }
}

// Anki's filename_is_safe: one path segment, never "." or "..".
function isPlainFileName(name: string): boolean {
  return name !== '' && name !== '.' && name !== '..' && !/[/\\]/.test(name) && !name.includes('\u0000');
}
```

- [ ] **Step 4: Run the checks; they pass.** `make test ARGS=src/convert/apkg-package.test.ts` (13 passed), then `make check`.

- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

```text
feat(convert): 🤖 read an .apkg's package layer in all three layouts, within size limits

openPackage follows `meta` as Anki does (legacy 1 collection.anki2, legacy 2
collection.anki21, latest collection.anki21b), never the stub collection.anki2
a newer export carries; unzstds the newer layout's collection, protobuf media
map and media files; reads the older JSON media map; and turns a package
from a newer Anki, a non-zip or a zip without a collection into a sentence
saying what to do. Untrusted sizes are bounded (council S16): zip entries by
their declared size before inflating, zstd frames while decompressing, 128 MB
a file and 512 MB a package. A test-only builder makes the packages, zstd
frames included, so no binary fixture is committed.

The new test failed first with: Failed to resolve import "./apkg-package"
from "src/convert/apkg-package.test.ts".

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 2
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/convert/apkg-package.ts src/convert/apkg-package.test.ts src/convert/fixtures/apkg-builder.ts
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

Expected: the trailers show `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 2`.

- [ ] **Step 6: Review, look forward, close.**
  - **Review (Tier 2):** Matt Pocock's `code-review` from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, Standards and Spec in two subagents, given this task, S33, S34, the spec and council S16; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding.
  - **Forward:** Task 5 consumes `openPackage` and `ApkgError`; Tasks 3, 5 and 8 extend or use the builder.
  - **Docs:** none (an internal module).
  - **Close:** the plan with this task's boxes ticked and **Now** set to `Task 3: Read Anki's collection in both schemas, open.` Message:

```text
docs(plan): 🤖 close Task 2: Read the package layer of an .apkg

Drift: <how the build departed from the plan, and why; or "none">
Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <later tasks or phases the forward review changed, and how; or "none">
Tier: 2
Rounds: <Matt's code-review, Standards and Spec in two subagents; any re-review>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 2
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

  `git add docs/superpowers/plans/2026-11-30-flashcards-phase-4.md`, `git commit -F`, check the trailers; then the ledger line `Task 2: complete (commits <base7>..<close7>, review clean)`; then CI green on the closing commit.

***

### Task 3: Read Anki's collection in both schemas

**Tier:** 2 · **Scenarios:** S33, S34

Listing run: at Phase 4's start (consumes code from Phases 1–3).

**Files:**
- Create: `src/convert/anki-schema.ts`, `src/convert/apkg-collection.ts`
- Modify: `src/convert/fixtures/apkg-builder.ts` (collections at schema 11 and 18)
- Test: `src/convert/apkg-collection.test.ts`

**Interfaces:**
- Consumes: Task 1's `openDatabase`, `readProto`, `protoString`, `protoUint`; Task 2's `ApkgError`, `writeProto`.
- Produces:
  - `src/convert/anki-schema.ts`: `SCHEMA_11: string` (Anki's `schema11.sql`, without its INSERT).
  - `src/convert/apkg-collection.ts`: `interface AnkiTemplate { name: string; qfmt: string; afmt: string }`, `interface AnkiNotetype { id: number; name: string; cloze: boolean; sortField: number; fields: string[]; templates: AnkiTemplate[] }`, `interface AnkiDeck { id: number; name: string }` (levels joined by `::`), `interface AnkiNote { id: number; guid: string; notetypeId: number; tags: string[]; fields: string[] }`, `interface AnkiCard { noteId: number; deckId: number; ord: number }`, `interface AnkiCollection { notetypes: AnkiNotetype[]; decks: AnkiDeck[]; notes: AnkiNote[]; cards: AnkiCard[] }`, `readCollection(bytes: Uint8Array): Promise<AnkiCollection>`.
  - The builder adds: `interface FixtureNotetype`, `FixtureDeck`, `FixtureNote`, `FixtureCollection` (below), `buildCollection(c: FixtureCollection, schema: 11 | 18): Promise<Uint8Array>`.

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

and append:

```ts
// ---- Collections ----

export interface FixtureNotetype {
  id: number;
  name: string;
  cloze?: boolean;
  sortField?: number;
  fields: string[];
  templates: { name: string; qfmt: string; afmt: string }[];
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
          css: '.card { font-size: 20px; }',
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
        [3, '.card { font-size: 20px; }'],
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
import { readCollection, type AnkiCollection } from './apkg-collection';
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
    { id: 3001, guid: 'g1', notetypeId: 1001, tags: ['hsk1', 'greeting'], fields: ['你好', 'hello'] },
    { id: 3002, guid: 'g2', notetypeId: 1003, tags: [], fields: ['{{c1::Paris}}', 'Europe'] },
  ],
  cards: [
    { noteId: 3001, deckId: 2001, ord: 0 },
    { noteId: 3001, deckId: 2001, ord: 1 },
    { noteId: 3002, deckId: 1, ord: 0 }, // in the filtered deck, reported in its home deck
  ],
};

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
});
```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/convert/apkg-collection.test.ts`. Expected: FAIL, `Failed to resolve import "./apkg-collection" from "src/convert/apkg-collection.test.ts". Does the file exist?`

- [ ] **Step 3: Write the code,** `src/convert/apkg-collection.ts`:

```ts
import type { Database, SqlValue } from 'sql.js';
import { ApkgError } from './apkg-package';
import { protoString, protoUint, readProto } from './protobuf';
import { openDatabase } from './sqlite';

// The collection inside a package: Anki's SQLite database. Schema 11 (the older layout) keeps
// note types and decks as JSON in the `col` row; schema 18 (the newer layout) keeps them in tables
// whose configs are protobuf (proto/anki/notetypes.proto). Notes and cards are alike in both.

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
}
export interface AnkiDeck {
  id: number;
  name: string; // levels joined by '::'
}
export interface AnkiNote {
  id: number;
  guid: string;
  notetypeId: number;
  tags: string[];
  fields: string[]; // HTML
}
export interface AnkiCard {
  noteId: number;
  deckId: number; // the home deck, for a card in a filtered deck
  ord: number;
}
export interface AnkiCollection {
  notetypes: AnkiNotetype[];
  decks: AnkiDeck[];
  notes: AnkiNote[];
  cards: AnkiCard[];
}

export async function readCollection(bytes: Uint8Array): Promise<AnkiCollection> {
  const db = await openCollection(bytes);
  try {
    const newer = rows(db, "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'notetypes'").length > 0;
    const { notetypes, decks } = newer ? readTables(db) : readJson(db);
    return { notetypes, decks, notes: readNotes(db), cards: readCards(db) };
  } catch (error) {
    if (error instanceof ApkgError) throw error;
    throw new ApkgError('The collection inside this package could not be read.');
  } finally {
    db.close();
  }
}

// Anki declares its name columns COLLATE unicase, a collation only Anki registers. Without it
// SQLite won't read those tables ("no query solution", "no such collation sequence"), and sql.js
// can't register one. This code only reads, so it drops the collation from the schema of its own
// in-memory copy and reopens that copy.
async function openCollection(bytes: Uint8Array): Promise<Database> {
  const db = await openDatabase(bytes);
  let unicase: number;
  try {
    unicase = rows(db, "SELECT name FROM sqlite_master WHERE sql LIKE '%COLLATE unicase%'").length;
  } catch {
    db.close();
    throw new ApkgError('The collection inside this package is not a database this app can read.');
  }
  if (unicase === 0) return db;
  db.run('PRAGMA writable_schema = ON');
  db.run("UPDATE sqlite_master SET sql = replace(sql, 'COLLATE unicase', '') WHERE sql LIKE '%COLLATE unicase%'");
  db.run('PRAGMA writable_schema = OFF');
  const plain = db.export();
  db.close();
  return openDatabase(plain);
}

function rows(db: Database, sql: string): SqlValue[][] {
  return db.exec(sql)[0]?.values ?? [];
}

const text = (value: SqlValue | undefined): string => (value === null || value === undefined ? '' : String(value));
// A blob, the one SqlValue that is an object.
const blob = (value: SqlValue | undefined): Uint8Array =>
  typeof value === 'object' && value !== null ? value : new Uint8Array(0);

interface JsonNotetype {
  id: number | string;
  name: string;
  type?: number;
  sortf?: number;
  flds: { name: string; ord: number }[];
  tmpls: { name: string; ord: number; qfmt: string; afmt?: string }[];
}
interface JsonDeck {
  id: number | string;
  name: string;
}

function readJson(db: Database): Pick<AnkiCollection, 'notetypes' | 'decks'> {
  const [row] = rows(db, 'SELECT models, decks FROM col');
  const models = JSON.parse(text(row?.[0])) as Record<string, JsonNotetype>;
  const decks = JSON.parse(text(row?.[1])) as Record<string, JsonDeck>;
  return {
    notetypes: Object.values(models).map((m) => ({
      id: Number(m.id),
      name: m.name,
      cloze: m.type === 1,
      sortField: m.sortf ?? 0,
      fields: [...m.flds].sort((a, b) => a.ord - b.ord).map((f) => f.name),
      templates: [...m.tmpls]
        .sort((a, b) => a.ord - b.ord)
        .map((t) => ({ name: t.name, qfmt: t.qfmt, afmt: t.afmt ?? '' })),
    })),
    decks: Object.values(decks).map((d) => ({ id: Number(d.id), name: d.name })),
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
    const c = readProto(blob(config)); // Notetype.Template.Config: q_format = 1, a_format = 2
    const list = templates.get(Number(ntid)) ?? [];
    list.push({ name: text(name), qfmt: protoString(c, 1), afmt: protoString(c, 2) });
    templates.set(Number(ntid), list);
  }
  return {
    notetypes: rows(db, 'SELECT id, name, config FROM notetypes').map(([id, name, config]) => {
      const c = readProto(blob(config)); // Notetype.Config: kind = 1 (1 is cloze), sort_field_idx = 2
      return {
        id: Number(id),
        name: text(name),
        cloze: protoUint(c, 1) === 1,
        sortField: protoUint(c, 2),
        fields: fields.get(Number(id)) ?? [],
        templates: templates.get(Number(id)) ?? [],
      };
    }),
    // Schema 18 separates deck levels with \x1f where Anki shows '::'.
    decks: rows(db, 'SELECT id, name FROM decks').map(([id, name]) => ({
      id: Number(id),
      name: text(name).split('\u001f').join('::'),
    })),
  };
}

function readNotes(db: Database): AnkiNote[] {
  return rows(db, 'SELECT id, guid, mid, tags, flds FROM notes ORDER BY id').map(([id, guid, mid, tags, flds]) => ({
    id: Number(id),
    guid: text(guid),
    notetypeId: Number(mid),
    tags: text(tags).split(/\s+/).filter((tag) => tag !== ''),
    fields: text(flds).split('\u001f'),
  }));
}

function readCards(db: Database): AnkiCard[] {
  const sql = 'SELECT nid, CASE WHEN odid != 0 THEN odid ELSE did END, ord FROM cards ORDER BY nid, ord';
  return rows(db, sql).map(([nid, did, ord]) => ({ noteId: Number(nid), deckId: Number(did), ord: Number(ord) }));
}
```

- [ ] **Step 4: Run the checks; they pass.** `make test ARGS=src/convert/apkg-collection.test.ts` (4 passed), then `make check`.

- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

```text
feat(convert): 🤖 read Anki's collection at schema 11 and schema 18

readCollection reads note types and decks from the col row's JSON (schema
11) or from their tables with protobuf configs (schema 18, deck levels split
by \x1f), and notes and cards alike from both; a card in a filtered deck
counts in its home deck. Schema 18 declares its name columns COLLATE unicase,
which sql.js can't register and without which SQLite refuses the tables ("no
query solution"), so the reader drops the collation from its own copy's
schema and reopens it. The builder writes both schemas, unicase included.

The new test failed first with: Failed to resolve import "./apkg-collection"
from "src/convert/apkg-collection.test.ts".

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 3
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/convert/anki-schema.ts src/convert/apkg-collection.ts src/convert/apkg-collection.test.ts \
  src/convert/fixtures/apkg-builder.ts
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

Expected: the trailers show `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 3`.

- [ ] **Step 6: Review, look forward, close.**
  - **Review (Tier 2):** Matt Pocock's `code-review` from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, Standards and Spec in two subagents, given this task, S33, S34 and the spec; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding.
  - **Forward:** Task 5 consumes `readCollection` and the `Anki*` types; Task 6 consumes `SCHEMA_11`.
  - **Docs:** none (an internal module).
  - **Close:** the plan with this task's boxes ticked and **Now** set to `Task 4: Convert Anki fields and card types, open.` Message:

```text
docs(plan): 🤖 close Task 3: Read Anki's collection in both schemas

Drift: <how the build departed from the plan, and why; or "none">
Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <later tasks or phases the forward review changed, and how; or "none">
Tier: 2
Rounds: <Matt's code-review, Standards and Spec in two subagents; any re-review>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 3
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

  `git add docs/superpowers/plans/2026-11-30-flashcards-phase-4.md`, `git commit -F`, check the trailers; then the ledger line `Task 3: complete (commits <base7>..<close7>, review clean)`; then CI green on the closing commit.

***

### Task 4: Convert Anki fields and card types

**Tier:** 2 · **Scenarios:** S33, S36, S37

> **Forward (Phase 3 start):** Phase 3's `src/convert/html.ts` was rewritten at its start (its Task
> 4): `ttsToAnki(text, lang)` returns `string | null`, null for a language `LANGUAGE_TAG` refuses, so
> `valueToField` falls back to the escaped text (rewritten below; the `.apkg` export doesn't yet warn,
> as Anki text does: this task's review decides whether it should); `htmlToMarkdown` writes a `<br>`
> as a plain line break, list items with one space after the marker, and keeps a backslash only
> where the value would show differently without it. Where an expectation below quotes the old
> output, it follows the new one (drift, not a change of meaning).

> **Forward (Phase 1 end):** `classifyValue` comes from the `src/format` barrel: Phase 2's Task 0 moves `src/render/classify.ts` to `src/format/values.ts`. The hostile-HTML test still renders through Phase 1's `renderMarkdown`, whose per-side limits (20,000 characters, 50 levels, 500 formulas; ruling R1) the test's short value is well inside.

Listing run: at Phase 4's start (consumes code from Phases 1–3). While planning, its tests passed against Phase 3's own listing of `src/convert/html.ts`; the expected Markdown (`**thank** you`, `![](media/…)`, `$x^2$`) is what that listing gives. If Phase 3 is built differently, the expectations follow its output (drift, not a change of meaning).

**Files:**
- Create: `src/convert/apkg-fields.ts`
- Test: `src/convert/apkg-fields.test.ts`

**Interfaces:**
- Consumes: Phase 1's `Direction` and `classifyValue(value: string): ValueKind` (the `src/format` barrel; Phase 2's Task 0 moved it there from `src/render/classify.ts`, and it imports nothing from the DOM), `renderMarkdown(md: string, deckUrl: string, holdMedia?): string` (`src/render/markdown.ts`, in the test only); Phase 3's `src/convert/html.ts`: `htmlToMarkdown(html: string): string`, `markdownToHtml(md: string): string` (turndown and marked; `\(…\)` ⇄ `$…$`; `[sound:x]` passed through; raw HTML escaped; only `https:` and relative link targets), `decodeEntities(text: string): string`, `escapeHtml(text: string): string`, `ttsToAnki(text: string, lang: string): string` and `ttsFromAnki(field: string): { text: string; lang: string } | null` (council Y11, G14: one tts tag writer and reader for Anki text and `.apkg`).
- Produces, in `src/convert/apkg-fields.ts`: `stripHtml(html: string): string`, `rewriteMedia(html: string, rename: (name: string) => string | undefined): string`, `interface FieldValue { value: string; ttsLang: string | null; media: string[]; missing: string[] }`, `fieldToValue(html: string, mediaPaths: ReadonlyMap<string, string>): FieldValue`, `interface FieldContext { tts: string | undefined; mediaNames: ReadonlyMap<string, string> }`, `hanziGrid(text: string): string`, `valueToField(value: string, ctx: FieldContext): string`, `templateSides(qfmt: string, afmt: string, fields: readonly string[]): Direction | null`.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Write the failing test,** `src/convert/apkg-fields.test.ts` (Review Focus 4 is its two "hostile HTML" cases):

```ts
import { describe, expect, it } from 'vitest';
import { renderMarkdown } from '../render/markdown';
import { fieldToValue, rewriteMedia, templateSides, valueToField } from './apkg-fields';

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
    for (const value of ['tts:你好', 'smiles:CC(=O)O', '你好', '[sound:media/xie.mp3]', '![](media/pic.png)', 'plain words']) {
      expect(fieldToValue(valueToField(value, ctx('zh-CN')), paths).value).toBe(value);
    }
  });
});

describe('templateSides', () => {
  const basic = ['Front', 'Back'];
  it('reads a card type as a direction: the front field is the prompt', () => {
    expect(templateSides('{{Front}}', '{{FrontSide}}\n\n<hr id=answer>\n\n{{Back}}', basic)).toEqual({ prompt: 'Front', reveal: ['Back'] });
    expect(templateSides('{{Back}}', '{{FrontSide}}<hr id=answer>{{Front}}', basic)).toEqual({ prompt: 'Back', reveal: ['Front'] });
  });

  it('reads cloze, type-in, tts and optional-reverse templates', () => {
    expect(templateSides('{{cloze:Text}}', '{{cloze:Text}}<br>\n{{Back Extra}}', ['Text', 'Back Extra'])).toEqual({ prompt: 'Text', reveal: ['Back Extra'] });
    expect(templateSides('{{Front}}\n\n{{type:Back}}', '{{Front}}<hr id=answer>{{type:Back}}', basic)).toEqual({ prompt: 'Front', reveal: ['Back'] });
    expect(templateSides('{{tts zh_CN:Hanzi}}', '{{FrontSide}}{{English}}', ['Hanzi', 'English'])).toEqual({ prompt: 'Hanzi', reveal: ['English'] });
    expect(templateSides('{{#Add Reverse}}{{Back}}{{/Add Reverse}}', '{{FrontSide}}{{Front}}', ['Front', 'Back', 'Add Reverse'])).toEqual({ prompt: 'Back', reveal: ['Front'] });
  });

  it('reveals every other field when the back names none, and finds no direction in a front with no field', () => {
    expect(templateSides('{{Front}}', '{{FrontSide}}', ['Front', 'Back', 'Extra'])).toEqual({ prompt: 'Front', reveal: ['Back', 'Extra'] });
    expect(templateSides('<b>{{Deck}}</b>', '{{Back}}', basic)).toBeNull();
  });
});
```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/convert/apkg-fields.test.ts`. Expected: FAIL, `Failed to resolve import "./apkg-fields" from "src/convert/apkg-fields.test.ts". Does the file exist?`

- [ ] **Step 3: Write the code,** `src/convert/apkg-fields.ts`:

```ts
import { classifyValue, type Direction } from '../format';
import { decodeEntities, escapeHtml, htmlToMarkdown, markdownToHtml, ttsFromAnki, ttsToAnki } from './html';

// Between Anki's fields (HTML) and this app's side values (Markdown plus tts:, [sound:], smiles:
// and Hanzi), and between Anki's card templates and directions. Media references are rewritten
// on the way: Anki names flat files ("pic.png"); a deck names them relative to its file
// ("media/pic.png").

// Anki's strip_html (rslib/src/text.rs): comments, style and script blocks, then every tag.
export function stripHtml(html: string): string {
  return html.replace(/<!--[\s\S]*?-->|<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>|<[^>]*>/gi, '');
}

// Anki's HTML_MEDIA_TAGS and AV_TAGS (rslib/src/text.rs), with the part before the file name
// captured so only the name is replaced.
const MEDIA_TAG =
  /(<\b(?:img|audio|video|object|source)\b(?:[^>]|"[^"]+?"|'[^']+?')+?\b(?:src|data)\b=)(?:"([^"]+?)"([^>]*>)|'([^']+?)'([^>]*>)|([^ >]+?)( [^>]*>|>))/gis;
const SOUND_TAG = /\[sound:([^\]]+?)\]/g;

// Calls `rename` with each media reference's decoded name; a string it returns replaces the name.
export function rewriteMedia(html: string, rename: (name: string) => string | undefined): string {
  const swap = (raw: string): string => {
    const next = rename(decodeEntities(raw));
    return next === undefined ? raw : escapeHtml(next);
  };
  return html
    .replace(MEDIA_TAG, (_whole, before: string, dq?: string, dqRest?: string, sq?: string, sqRest?: string, bare?: string, bareRest?: string) => {
      if (dq !== undefined) return `${before}"${swap(dq)}"${dqRest ?? ''}`;
      if (sq !== undefined) return `${before}'${swap(sq)}'${sqRest ?? ''}`;
      return `${before}${swap(bare ?? '')}${bareRest ?? ''}`;
    })
    .replace(SOUND_TAG, (whole, name: string) => {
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
// which aren't in `fields`.
function fieldRefs(template: string, fields: readonly string[]): string[] {
  const found: string[] = [];
  for (const match of template.matchAll(/\{\{([^{}]+)\}\}/g)) {
    const inner = (match[1] ?? '').trim();
    if (/^[#^/!]/.test(inner)) continue;
    const name = inner.slice(inner.lastIndexOf(':') + 1).trim();
    if (fields.includes(name) && !found.includes(name)) found.push(name);
  }
  return found;
}

// A card type as a direction: the first field its front shows is the prompt; the other fields
// either side shows, in order, are revealed. A back that shows no other field reveals them all.
export function templateSides(qfmt: string, afmt: string, fields: readonly string[]): Direction | null {
  const front = fieldRefs(qfmt, fields);
  const prompt = front[0];
  if (prompt === undefined) return null;
  const shown = [...front.slice(1), ...fieldRefs(afmt, fields)].filter(
    (name, i, all) => name !== prompt && all.indexOf(name) === i,
  );
  return { prompt, reveal: shown.length > 0 ? shown : fields.filter((name) => name !== prompt) };
}
```

- [ ] **Step 4: Run the checks; they pass.** `make test ARGS=src/convert/apkg-fields.test.ts` (17 passed), then `make check`.

- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

```text
feat(convert): 🤖 convert between Anki fields and side values, card types and directions

fieldToValue turns a field's HTML into Markdown with Phase 3's htmlToMarkdown,
pointing each img src and [sound:] at media/ by its entity-decoded Anki name
(Anki's own media regexes), reading Anki's tts tag with Phase 3's ttsFromAnki,
and keeping smiles: text out of Markdown escaping; cloze markup stays as text.
valueToField goes back: tts: through ttsToAnki, smiles: as escaped text, 1 to
6 Hanzi as grid cells, Markdown through markdownToHtml, which escapes raw
HTML. templateSides reads a card type as a direction: the first field on the
front is the prompt.

The new test failed first with: Failed to resolve import "./apkg-fields"
from "src/convert/apkg-fields.test.ts".

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 4
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/convert/apkg-fields.ts src/convert/apkg-fields.test.ts
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

Expected: the trailers show `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 4`.

- [ ] **Step 6: Review, look forward, close.**
  - **Review (Tier 2):** Matt Pocock's `code-review` from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, Standards and Spec in two subagents, given this task, S33, S36, S37 and the spec (its D3 rule: values never inserted as raw HTML); fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding.
  - **Forward:** Task 5 consumes `fieldToValue` and `templateSides`; Task 6 `valueToField` and `stripHtml`.
  - **Docs:** none (an internal module).
  - **Close:** the plan with this task's boxes ticked and **Now** set to `Task 5: readApkg: a deck per Anki deck and note type, open.` Message:

```text
docs(plan): 🤖 close Task 4: Convert Anki fields and card types

Drift: <how the build departed from the plan, and why; or "none">
Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <later tasks or phases the forward review changed, and how; or "none">
Tier: 2
Rounds: <Matt's code-review, Standards and Spec in two subagents; any re-review>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 4
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

  `git add docs/superpowers/plans/2026-11-30-flashcards-phase-4.md`, `git commit -F`, check the trailers; then the ledger line `Task 4: complete (commits <base7>..<close7>, review clean)`; then CI green on the closing commit.

***

### Task 5: readApkg: a deck per Anki deck and note type

**Tier:** 2 · **Scenarios:** S33, S34, S36

> **Forward (Phase 3 start):** Phase 3's `fileBase` now gives `""` for a name with no letter or digit
> (its Task 5a: the Library's paste uses it, and its own fallback is `pasted-N`); `suggestedPath`
> keeps the `deck` fallback. `deckPath` below adds `|| 'deck'` to each folder level, rewritten here,
> and Task 9's `.apkg` file name does the same. Phase 3's `distinctPaths` numbers repeats as this
> task's `used` set does; this task keeps its own, which also sees folders.

> **Forward (Phase 1 end):** Phase 1's `Issue` also carries `setting?` and `flag?: true`, and `validateDeck` marks an empty or repeated key, and two directions with one start, `flag: true` (its Task 4 ruling). `readApkg` now keeps `validateDeck`'s issues whole in a deck's warnings, rather than their messages alone, so Phase 3's `localDeck` finds the flagged ones for `LoadedDeck.flagged`. No test's expectation changes: none of these decks has a `validateDeck` issue.

Listing run: at Phase 4's start (consumes code from Phases 1–3). While planning, the added real-export test ran green on `anki` 26.9.4's exports.

**Files:**
- Create: `src/convert/apkg-read.ts`
- Modify: `src/convert/fixtures/apkg-builder.ts` (whole packages; S33's sample; media with real signatures)
- Modify: `src/convert/apkg-real.test.ts` (`readApkg` on Anki's own exports)
- Modify: `docs/architecture.md` (the `src/convert` block's Phase 4 lines)
- Test: `src/convert/apkg-read.test.ts`

**Interfaces:**
- Consumes: Phase 1's `validateDeck`, `Card`, `Deck` (`settings.key: string[]`), `DeckFormat`, `DeckSettings`, `Direction`, `Issue` (`{ line: number; message: string; card?: number; setting?: SettingName; flag?: true }`, `flag` on an issue that flags the deck rather than refusing it), `sniffMediaType(bytes: Uint8Array): MediaType | null` (`src/store`, council S5); Phase 2's `directionId(d: Direction): string` (`src/progress`: `prompt>first revealed`, council G9); Phase 3's `ImportedDeck` (`{ deck: Deck; media: Map<string, Uint8Array>; suggestedPath: string; warnings: Issue[] }`, media keyed by the path relative to the deck file) and `ImportResult` (`{ ok: true; decks: ImportedDeck[] } | { ok: false; errors: Issue[] }`) from `src/convert/types.ts`, `fileBase(name: string): string` and `suggestedPath(deckName: string, format?: DeckFormat): string` from `src/convert/paths.ts`, and `chooseAnkiKey(fields: string[], notes: Record<string, string>[], sortField: number, guids: readonly string[]): AnkiKeyChoice` with `AnkiKeyChoice { key: string[]; added?: { side: string; values: string[] }; warning?: Issue }` from `src/convert/anki-key.ts` (council G2: the sort field, then the first field every note fills differently, then a new `Anki ID` side it names but doesn't add); Task 2's `openPackage`, `ApkgError`; Task 3's `readCollection`; Task 4's `fieldToValue`, `templateSides`.
- Produces, in `src/convert/apkg-read.ts`: `readApkg(bytes: Uint8Array): Promise<ImportedDeck[]>`, `readApkgImport(file: File): Promise<ImportResult>` (new; Task 8's `readImport` case), `safeMediaName(name: string): string`. The builder adds `buildApkg(c: FixtureCollection, media: FixtureMedia[], layout: FixtureLayout, options?: PackageOptions): Promise<Uint8Array>`, `pngBytes(text: string): Uint8Array`, `mp3Bytes(text: string): Uint8Array`, `SAMPLE`, `SAMPLE_MEDIA`, `UNUSED_NOTETYPES`.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Write the failing tests.** Append to `src/convert/fixtures/apkg-builder.ts`:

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

`src/convert/apkg-read.test.ts` (Review Focus 2 and 3 are its "renames media …", "leaves out media …" and "keys a deck …" cases):

```ts
import { strToU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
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
      { line: 0, message: '"Cloze" is a cloze note type: its cloze markup, such as {{c1::…}}, is kept as text.' },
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
      'Left out the media file "page.html": it is not a picture or sound this app shows (PNG, JPEG, GIF, WebP, SVG, MP3, M4A, Ogg or WAV).',
      'Left out the media file "run.js": it is not a picture or sound this app shows (PNG, JPEG, GIF, WebP, SVG, MP3, M4A, Ogg or WAV).',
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

  it("reads the deck's tts language from Anki's tts tags", async () => {
    const [deck] = await readApkg(await buildApkg(single(FRONT_BACK, [{ fields: ['[anki:tts lang=zh_CN]你好[/anki:tts]', 'hello'] }]), [], 'legacy2'));
    expect(deck?.deck.settings.tts).toBe('zh-CN');
    expect(deck?.deck.cards[0]?.values.Front).toBe('tts:你好');
  });
});

describe('readApkgImport', () => {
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

In `src/convert/apkg-real.test.ts`, add `import { readApkg } from './apkg-read';` after the vitest import, and a third test at the end of the `describe` block:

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

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/convert/apkg-read.test.ts`. Expected: FAIL, `Failed to resolve import "./apkg-read" from "src/convert/apkg-read.test.ts". Does the file exist?`

- [ ] **Step 3: Write the code,** `src/convert/apkg-read.ts`:

```ts
import { validateDeck, type Card, type Deck, type DeckFormat, type DeckSettings, type Direction, type Issue } from '../format';
import { directionId } from '../progress';
import { sniffMediaType } from '../store';
import { chooseAnkiKey } from './anki-key';
import { readCollection, type AnkiCollection, type AnkiNote, type AnkiNotetype } from './apkg-collection';
import { fieldToValue, templateSides } from './apkg-fields';
import { ApkgError, openPackage } from './apkg-package';
import { fileBase, suggestedPath } from './paths';
import type { ImportedDeck, ImportResult } from './types';

// An .apkg as decks: one deck per Anki deck and note type, fields as sides, card types as
// directions, HTML as Markdown, media under media/ beside the deck, tags in a Tags side. The key
// comes from Phase 3's chooseAnkiKey, which Anki text import shares (council G2).

export async function readApkg(bytes: Uint8Array): Promise<ImportedDeck[]> {
  const pkg = openPackage(bytes);
  const col = await readCollection(pkg.collection);
  const files = new Map(pkg.media.map((m) => [m.name, m.bytes]));
  const paths = mediaPaths(pkg.media.map((m) => m.name));
  const groups = groupNotes(col);
  const perDeck = new Map<string, number>();
  for (const g of groups) perDeck.set(g.deckName, (perDeck.get(g.deckName) ?? 0) + 1);
  const usedPaths = new Set<string>();
  const decks = groups.map((g) => toDeck(g, (perDeck.get(g.deckName) ?? 0) > 1, files, paths, usedPaths));
  decks[0]?.warnings.unshift(...pkg.warnings.map(issue));
  return decks;
}

// The Import page's entry point (readImport's '.apkg' case).
export async function readApkgImport(file: File): Promise<ImportResult> {
  try {
    const decks = await readApkg(new Uint8Array(await file.arrayBuffer()));
    if (decks.length === 0) return { ok: false, errors: [issue(`${file.name} holds no notes.`)] };
    return { ok: true, decks };
  } catch (error) {
    if (error instanceof ApkgError) return { ok: false, errors: [issue(`${file.name}: ${error.message}`)] };
    throw error;
  }
}

const issue = (message: string): Issue => ({ line: 0, message });

// A media file's name as a URL path segment and Markdown link both accept: letters, digits, '.',
// '_' and '-' kept, anything else '_', no leading dot; a second file cleaned to the same name
// gets -2, -3, … before its extension.
export function safeMediaName(name: string): string {
  return name.normalize('NFC').replace(/[^\p{L}\p{N}._-]/gu, '_').replace(/^\./, '_');
}

function mediaPaths(names: string[]): Map<string, string> {
  const taken = new Set<string>();
  const paths = new Map<string, string>();
  for (const name of names) {
    let safe = safeMediaName(name);
    const dot = safe.lastIndexOf('.');
    const stem = dot > 0 ? safe.slice(0, dot) : safe;
    const ext = dot > 0 ? safe.slice(dot) : '';
    for (let n = 2; taken.has(safe); n++) safe = `${stem}-${n}${ext}`;
    taken.add(safe);
    paths.set(name, `media/${safe}`);
  }
  return paths;
}

interface Group {
  deckName: string;
  notetype: AnkiNotetype;
  notes: AnkiNote[];
}

// A note belongs to the deck of its card with the lowest ord; notes with no cards are left out,
// as are note types no note uses (a newer export holds every note type in the collection).
function groupNotes(col: AnkiCollection): Group[] {
  const deckOf = new Map<number, number>();
  for (const card of col.cards) if (!deckOf.has(card.noteId)) deckOf.set(card.noteId, card.deckId);
  const deckNames = new Map(col.decks.map((d) => [d.id, d.name]));
  const notetypes = new Map(col.notetypes.map((n) => [n.id, n]));
  const groups = new Map<string, Group>();
  for (const note of col.notes) {
    const deckId = deckOf.get(note.id);
    const notetype = notetypes.get(note.notetypeId);
    if (deckId === undefined || notetype === undefined) continue;
    const deckName = deckNames.get(deckId) ?? 'Default';
    const k = `${deckName}\u001f${notetype.id}`;
    const group = groups.get(k) ?? { deckName, notetype, notes: [] };
    group.notes.push(note);
    groups.set(k, group);
  }
  return [...groups.values()];
}

function uniqueName(base: string, taken: readonly string[]): string {
  let name = base;
  for (let n = 2; taken.includes(name); n++) name = `${base} ${n}`;
  return name;
}

function toDeck(
  g: Group,
  manyTypes: boolean,
  files: ReadonlyMap<string, Uint8Array>,
  paths: ReadonlyMap<string, string>,
  usedPaths: Set<string>,
): ImportedDeck {
  const nt = g.notetype;
  const warnings: Issue[] = [];
  const sides = [...nt.fields];
  const media = new Map<string, Uint8Array>();
  const missing = new Set<string>();
  const refused = new Set<string>();
  let tts: string | undefined;
  const cards: Card[] = g.notes.map((note) => {
    const values: Record<string, string> = {};
    for (const [i, side] of nt.fields.entries()) {
      const field = fieldToValue(note.fields[i] ?? '', paths);
      values[side] = field.value;
      tts ??= field.ttsLang ?? undefined;
      for (const name of field.media) {
        const path = paths.get(name);
        const bytes = files.get(name);
        if (path === undefined || bytes === undefined) continue;
        // Only a picture or a sound on the app's one allowlist, checked by content (council S5).
        if (sniffMediaType(bytes) === null) refused.add(name);
        else media.set(path, bytes);
      }
      for (const name of field.missing) missing.add(name);
    }
    return { values, tags: [...note.tags] };
  });

  // The key: the sort field if every note fills it differently, else the first field that does,
  // else a new side holding each note's Anki ID.
  const choice = chooseAnkiKey(nt.fields, cards.map((c) => c.values), nt.sortField, g.notes.map((n) => n.guid));
  if (choice.added) {
    sides.push(choice.added.side);
    for (const [j, card] of cards.entries()) card.values[choice.added.side] = choice.added.values[j] ?? '';
  }
  if (choice.warning) warnings.push(choice.warning);

  // A direction is its prompt and first revealed side (council G9): two card types that share both
  // are one direction, so the later one is left out.
  const directions: Direction[] = [];
  for (const t of nt.templates) {
    const d = templateSides(t.qfmt, t.afmt, nt.fields);
    if (d === null) warnings.push(issue(`The card type "${t.name}" shows no field on its front, so it was left out.`));
    else if (directions.some((x) => directionId(x) === directionId(d)))
      warnings.push(
        issue(`The card type "${t.name}" starts from ${d.prompt} and shows ${d.reveal[0] ?? 'nothing'} first, as an earlier one does, so it was left out.`),
      );
    else directions.push(d);
  }
  if (directions.length === 0) directions.push({ prompt: nt.fields[0] ?? '', reveal: nt.fields.slice(1) });
  if (nt.cloze) warnings.push(issue(`"${nt.name}" is a cloze note type: its cloze markup, such as {{c1::…}}, is kept as text.`));
  for (const name of missing) warnings.push(issue(`The media file "${name}" is named on a card but is not in the package.`));
  for (const name of refused)
    warnings.push(
      issue(`Left out the media file "${name}": it is not a picture or sound this app shows (PNG, JPEG, GIF, WebP, SVG, MP3, M4A, Ogg or WAV).`),
    );

  const tagsSide = cards.some((c) => c.tags.length > 0) ? uniqueName('Tags', sides) : undefined;
  const name = manyTypes ? `${g.deckName} · ${nt.name}` : g.deckName;
  const settings: DeckSettings = {
    deck: name,
    sides: tagsSide === undefined ? sides : [...sides, tagsSide],
    key: choice.key,
    directions,
    ...(tts === undefined ? {} : { tts }),
    ...(tagsSide === undefined ? {} : { tags: tagsSide }),
  };
  const format: DeckFormat = cards.some((c) => Object.values(c.values).some((v) => v.includes('\n'))) ? 'blocks' : 'table';
  const deck: Deck = {
    format,
    settings,
    cards,
    ...(format === 'table' ? { table: { separator: '\t', html: false, headerLines: true } } : {}),
  };
  // Whole, `flag` included: Phase 3's localDeck keeps the flagged ones as the deck's flags.
  warnings.push(...validateDeck(deck));
  return { deck, media, suggestedPath: deckPath(g.deckName, manyTypes ? nt.name : null, format, usedPaths), warnings };
}

// "Languages::Chinese" → languages/chinese.txt; with its note type when the deck has several:
// languages/chinese-basic.txt; a path already taken gets -2, -3, ….
function deckPath(deckName: string, notetypeName: string | null, format: DeckFormat, used: Set<string>): string {
  const levels = deckName.split('::');
  const last = levels.pop() ?? deckName;
  const file = suggestedPath(notetypeName === null ? last : `${last} ${notetypeName}`, format);
  // Phase 3's fileBase gives "" for a name with no letter or digit; suggestedPath's own fallback is "deck".
  const folders = levels.map((level) => `${fileBase(level) || 'deck'}/`).join('');
  const dot = file.lastIndexOf('.');
  let path = `${folders}${file}`;
  for (let n = 2; used.has(path); n++) path = `${folders}${file.slice(0, dot)}-${n}${file.slice(dot)}`;
  used.add(path);
  return path;
}
```

`docs/architecture.md`: in the `src/convert` block, replace the lines under its `// Phase 4` comment (whatever Phase 3 left there) with:

```ts
// Phase 4 (ImportedDeck, ImportResult and chooseAnkiKey are Phase 3's)
export function readApkg(bytes: Uint8Array): Promise<ImportedDeck[]>;   // both layouts; one deck per Anki deck and note type
export function readApkgImport(file: File): Promise<ImportResult>;      // readImport's '.apkg' case
export interface ApkgExport { deck: Deck; media: Map<string, Uint8Array> }   // media keyed by the URL the deck's values write
export function writeApkg(decks: ApkgExport[]): Promise<Uint8Array>;    // the older layout: collection.anki21, schema 11
export function ankiGuid(deckName: string, key: string): string;        // stable across exports; key is cardKey's
export function cardTypeName(d: Direction): string;                     // "Hanzi → English": one Anki card type per directionId
```

- [ ] **Step 4: Run the checks; they pass.** `make test ARGS=src/convert/apkg-read.test.ts` (12 passed); `make anki-check` (its `apkg-real` step now `Tests  3 passed (3)`); then `make check`.

- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

```text
feat(convert): 🤖 read .apkg packages as decks, one per Anki deck and note type

readApkg opens the package and its collection, groups notes by deck (their
lowest-ord card's) and note type, and makes a deck of each: fields become
sides, card types directions, HTML Markdown, tags a Tags side; media go under
media/ with safe names, only the pictures and sounds a deck names (Phase 1's
sniffMediaType; others left out with a warning, council S5). The key comes
from Phase 3's chooseAnkiKey, as Anki text's does (council G2). Two card types
from one field stay two directions when they show different fields first, and
only a true repeat is dropped (council G9). Cloze note types keep their markup
as text, with a note. Both layouts give the same decks, and so do Anki's own
exports (make anki-check). readApkgImport is the Import page's entry.

The new test failed first with: Failed to resolve import "./apkg-read" from
"src/convert/apkg-read.test.ts".

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 5
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/convert/apkg-read.ts src/convert/apkg-read.test.ts src/convert/fixtures/apkg-builder.ts \
  src/convert/apkg-real.test.ts docs/architecture.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

Expected: the trailers show `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 5`.

- [ ] **Step 6: Review, look forward, close.**
  - **Review (Tier 2):** Matt Pocock's `code-review` from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, Standards and Spec in two subagents, given this task, S33, S34, S36, the spec's *The editor, import and export* and council G2, G9 and S5; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding.
  - **Forward:** Task 6's round trip and Task 8's import consume `readApkg` and `readApkgImport`; Phase 5's editor opens these decks like any other.
  - **Docs:** `docs/architecture.md` (Step 3); grep the docs for `ImportedDeck` and `readApkg` and fix any line this made untrue.
  - **Close:** the plan with this task's boxes ticked and **Now** set to `Task 6: writeApkg and ankiGuid, checked by Anki's own import, open.`; the spec's S33, S34 and S36 rows `built`. Message:

```text
docs(plan): 🤖 close Task 5: readApkg: a deck per Anki deck and note type

Drift: <how the build departed from the plan, and why; or "none">
Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <later tasks or phases the forward review changed, and how; or "none">
Tier: 2
Rounds: <Matt's code-review, Standards and Spec in two subagents; any re-review>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 5
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

  `git add docs/superpowers/plans/2026-11-30-flashcards-phase-4.md docs/superpowers/specs/2026-11-30-flashcards-design.md`, `git commit -F`, check the trailers; then the ledger line `Task 5: complete (commits <base7>..<close7>, review clean)`; then CI green on the closing commit.

***

### Task 6: writeApkg and ankiGuid, checked by Anki's own import

**Tier:** 2 · **Scenarios:** S35, S37

> **Forward (Phase 3, Task 5b):** Phase 3's Task 5b's review and fix round changed `make anki-check`
> after this task's recipe was written, and Task 1 now starts from the built one. The recipe below
> keeps `env -i` (with `PATH` and `HOME` only), `--locked` and `--no-build` on every `uv run`, and
> imports the four files `flashcards-check.txt`, `flashcards-hsk.txt`, `flashcards-hostile.txt` and
> `flashcards-plain.txt` (the old listing's `flashcards-keep.txt` and `flashcards-strip.txt` no longer
> exist). The new `import` step runs the same way and adds no Python package, so the lock stands.

> **Forward (Phase 1 end):** S37's test takes `classifyValue` from the `src/format` barrel (Phase 2's Task 0 moved it from `src/render/classify`). The workflow's action pins and `npm ci --ignore-scripts` still match Phase 1's `ci.yml`.

Listing run: at Phase 4's start (consumes code from Phases 1–3). While planning, `make anki-check`'s steps for this task ran green with `anki` 26.9.4: the first import added 4 notes, the second updated 4, 7 cards both times, media and tags kept, card types named `Hanzi → English`.

**Files:**
- Create: `src/convert/apkg-write.ts`
- Create: `src/convert/fixtures/sample-decks.ts` (test-only)
- Modify: `scripts/anki_check.py` (the `import` command), `Makefile` (`anki-check`: two more steps)
- Create: `.github/workflows/anki-check.yml` (monthly, council R15)
- Modify: the spec (S35's proof)
- Test: `src/convert/apkg-write.test.ts` (S35), `src/convert/apkg-roundtrip.test.ts` (S37), `src/convert/apkg-sample.test.ts` (for `make anki-check`), `src/anki-check-workflow.test.ts`

**Interfaces:**
- Consumes: Phase 1's `cardKey(deck, card): string` (key sides joined with " · "), `studySides(deck): string[]`, `Deck` (`settings.key: string[]`), `Direction`, `classifyValue` (S37's test), and `yaml`'s `parse` (the workflow test); Phase 1's CI pins (`actions/checkout` v7.0.1, `actions/setup-node` v7.1.0, `astral-sh/setup-uv` v10.2.0 with uv 0.12.18, each by SHA) and `npm ci --ignore-scripts` (council S8); Phase 2's `directionId`; Phase 3's `escapeHtml`, `markdownToHtml` (S37's test); Task 1's `openDatabase`; Task 3's `SCHEMA_11`; Task 4's `valueToField`, `stripHtml`; Task 5's `readApkg`, `pngBytes`, `mp3Bytes`.
- Produces, in `src/convert/apkg-write.ts`: `interface ApkgExport { deck: Deck; media: Map<string, Uint8Array> }`, `ankiGuid(deckName: string, key: string): string`, `ankiId(seed: string): number`, `cardTypeName(d: Direction): string`, `ANKI_CSS: string`, `writeApkg(decks: ApkgExport[]): Promise<Uint8Array>`. `src/convert/fixtures/sample-decks.ts`: `HSK`, `HSK_MEDIA`, `REACTIONS`. `scripts/anki_check.py import FIRST SECOND`; `make anki-check` importing two exports with Anki's own code; the `anki-check` workflow.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Write the failing tests.** `src/convert/fixtures/sample-decks.ts`:

```ts
// Test-only decks for the .apkg export tests (S35, S37).
import type { Deck } from '../../format';
import { mp3Bytes, pngBytes } from './apkg-builder';

export const HSK: Deck = {
  format: 'table',
  table: { separator: '|', html: false, headerLines: true },
  settings: {
    deck: 'HSK 1',
    sides: ['English', 'Hanzi', 'Pinyin', 'Audio', 'Picture', 'Tags'],
    key: ['Hanzi'],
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
```

`src/convert/apkg-write.test.ts` (S35's part that runs without Anki):

```ts
import { unzipSync } from 'fflate';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Deck } from '../format';
import { ankiGuid, ankiId, writeApkg, type ApkgExport } from './apkg-write';
import { mp3Bytes, pngBytes } from './fixtures/apkg-builder';
import { HSK, HSK_MEDIA, REACTIONS } from './fixtures/sample-decks';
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
    expect(w.decks[String(ankiId('deck\u001fHSK 1'))]?.name).toBe('HSK 1');
  });

  it('writes a note per card with GUIDs from the deck name and key, its tags, and its media by Anki name', async () => {
    const w = await write([{ deck: HSK, media: HSK_MEDIA }]);
    expect(w.notes.map((n) => [n.guid, n.tags, n.mod])).toEqual([
      [ankiGuid('HSK 1', '你好'), ' hsk1 greeting ', NOW.getTime() / 1000],
      [ankiGuid('HSK 1', '谢谢'), ' hsk1 ', NOW.getTime() / 1000],
      [ankiGuid('HSK 1', '平方'), '', NOW.getTime() / 1000],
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
import { HSK, HSK_MEDIA, REACTIONS } from './fixtures/sample-decks';
import { markdownToHtml } from './html';

const entries = (media: Map<string, Uint8Array> | undefined) =>
  [...(media ?? [])].map(([path, bytes]) => [path, new TextDecoder().decode(bytes)]);

// Markdown may come back spelled differently (`*a*` as `_a_`); it must mean the same.
const same = (value: string) => (classifyValue(value) === 'markdown' ? markdownToHtml(value) : value);

describe('an .apkg exported, then imported here (S37)', () => {
  it('keeps the sides, directions, key, tts, tags and media', async () => {
    const [hsk, reactions] = await readApkg(
      await writeApkg([
        { deck: HSK, media: HSK_MEDIA },
        { deck: REACTIONS, media: new Map() },
      ]),
    );
    expect(hsk?.deck.settings).toEqual(HSK.settings);
    expect(reactions?.deck.settings).toEqual(REACTIONS.settings);
    expect(hsk?.deck.cards.map((c) => c.tags)).toEqual(HSK.cards.map((c) => c.tags));
    for (const [i, card] of HSK.cards.entries()) {
      for (const [side, value] of Object.entries(card.values)) {
        expect(same(hsk?.deck.cards[i]?.values[side] ?? '')).toBe(same(value));
      }
    }
    expect(reactions?.deck.cards[0]?.values.Reaction).toBe('smiles:CC(=O)O.OCC>>CC(=O)OCC.O');
    expect(entries(hsk?.media)).toEqual(entries(HSK_MEDIA));
    expect([hsk?.suggestedPath, reactions?.suggestedPath]).toEqual(['hsk-1.txt', 'named-reactions.txt']);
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
import { HSK, HSK_MEDIA, REACTIONS } from './fixtures/sample-decks';

// `make anki-check` sets APKG_OUT to its folder: this file writes first.apkg, and a minute later
// second.apkg with one card changed, for scripts/anki_check.py import to load into Anki's own
// code. Every other run skips it.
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
import { cardKey, studySides, type Deck, type Direction } from '../format';
import { directionId } from '../progress';
import { SCHEMA_11 } from './anki-schema';
import { stripHtml, valueToField } from './apkg-fields';
import { escapeHtml } from './html';
import { openDatabase } from './sqlite';

// Decks as an .apkg in the older layout (collection.anki21, schema 11, a JSON media map), which
// current Anki imports: one note type per deck with every side but the tags side as a field, a
// card type per direction, notes tagged from the tags side, GUIDs from the deck name and key.

export interface ApkgExport {
  deck: Deck;
  media: Map<string, Uint8Array>; // URLs as the deck's values write them → bytes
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

// A card type's name: its prompt and first revealed side, which identify a direction (council G9).
// Anki matches card types by name, so the name stays the same while later reveals change.
export function cardTypeName(d: Direction): string {
  return d.reveal[0] === undefined ? d.prompt : `${d.prompt} → ${d.reveal[0]}`;
}

function answerFormat(reveal: string[]): string {
  const sides = reveal.map(
    (side) => `{{#${side}}}<div class="side"><div class="side-name">${escapeHtml(side)}</div>{{${side}}}</div>{{/${side}}}`,
  );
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

// Anki keeps media in one flat folder: each file takes its URL's last segment as its name, and a
// different file with a name already taken gets -2, -3, … before its extension.
class MediaFiles {
  readonly files: { name: string; bytes: Uint8Array }[] = [];

  add(media: Map<string, Uint8Array>): Map<string, string> {
    const names = new Map<string, string>();
    for (const [url, bytes] of media) {
      const base = ankiMediaName(url);
      const dot = base.lastIndexOf('.');
      let name = base;
      for (let n = 2; ; n++) {
        const existing = this.files.find((f) => f.name === name);
        if (existing === undefined) {
          this.files.push({ name, bytes });
          break;
        }
        if (sameBytes(existing.bytes, bytes)) break;
        name = dot > 0 ? `${base.slice(0, dot)}-${n}${base.slice(dot)}` : `${base}-${n}`;
      }
      names.set(url, name);
    }
    return names;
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

  for (const { deck, media } of decks) {
    const name = deck.settings.deck;
    const fields = studySides(deck);
    if (fields.length === 0) throw new Error(`The deck "${name}" has no sides to export.`);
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
        qfmt: `{{${d.prompt}}}`,
        afmt: answerFormat(d.reveal.filter((side) => side !== d.prompt && fields.includes(side))),
        bqfmt: '',
        bafmt: '',
        did: null,
        bfont: '',
        bsize: 0,
      })),
      flds: fields.map((field, ord) => ({ name: field, ord, sticky: false, rtl: false, font: 'Arial', size: 20 })),
      css: ANKI_CSS,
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
    const noteRow = db.prepare('INSERT INTO notes VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    for (const row of notes) noteRow.run(row);
    noteRow.free();
    const cardRow = db.prepare('INSERT INTO cards VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    for (const row of cards) cardRow.run(row);
    cardRow.free();
    const zip: Zippable = {
      'collection.anki21': [db.export(), { level: 6 }],
      media: [strToU8(JSON.stringify(Object.fromEntries(mediaFiles.files.map((f, i) => [String(i), f.name])))), { level: 0 }],
    };
    for (const [i, f] of mediaFiles.files.entries()) zip[String(i)] = [f.bytes, { level: 0 }];
    return zipSync(zip);
  } finally {
    db.close();
  }
}
```

`scripts/anki_check.py`: in the docstring, after the `export` lines, add:

```text
  import FIRST SECOND   import two .apkg exports of the same decks into a fresh collection, in
                        order, and fail unless the second updates the first's notes in place
```

add `json` and `zipfile` to the imports, and the anki import becomes:

```python
from anki.collection import (
    Collection,
    ExportAnkiPackageOptions,
    ImportAnkiPackageOptions,
    ImportAnkiPackageRequest,
    ImportCsvRequest,
)
```

add this function after `export`:

```python
def import_twice(args: list[str]) -> int:
    if len(args) != 2:
        print(__doc__, file=sys.stderr)
        return 2
    first, second = args
    failures: list[str] = []
    col = Collection(os.path.join(tempfile.mkdtemp(), "check.anki2"))
    try:
        counts = []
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
        if counts[0] != counts[1]:
            failures.append(f"notes and cards went from {counts[0]} to {counts[1]}")
        with zipfile.ZipFile(second) as package:
            names = json.loads(package.read("media"))
        missing = sorted(
            name
            for name in names.values()
            if not os.path.exists(os.path.join(col.media.dir(), name))
        )
        if missing:
            failures.append(f"media missing after the import: {missing}")
        for note_id in col.find_notes(""):
            note = col.get_note(note_id)
            cards = [card.template()["name"] for card in note.cards()]
            print(f"  {note.note_type()['name']}: {dict(note.items())} tags {note.tags} cards {cards}")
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

The spec's S35 row: its proof becomes "`src/convert/apkg-write.test.ts`; `make anki-check` (Anki's own import, at each phase end and monthly in CI)".

- [ ] **Step 4: Run the tests, then Anki's import.** `make test ARGS=src/convert/apkg-write.test.ts` (9 passed), `make test ARGS=src/convert/apkg-roundtrip.test.ts` (2 passed), `make test ARGS=src/anki-check-workflow.test.ts` (2 passed). `make anki-check`. Expected, after Task 1's lines:

```text
first import: found 4, new 4, updated 0, duplicate 0, conflicting 0; the collection holds 4 notes and 7 cards
second import: found 4, new 0, updated 4, duplicate 0, conflicting 0; the collection holds 4 notes and 7 cards
```

then each note, the first `flashcards: HSK 1` note's English reading `hello there` and its cards `Hanzi → English` and `English → Hanzi`, no `FAIL:` line, and the closing line.

- [ ] **Step 5: Run the checks; they pass.** `make check`.

- [ ] **Step 6: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

```text
feat(convert): 🤖 write decks as .apkg packages Anki updates in place

writeApkg writes the older layout (collection.anki21 at schema 11, a JSON
media map) with a note type per deck: every side but the tags side a field,
a card type per direction named by its prompt and first revealed side
(council G9; two that match are refused), each revealed side under its name,
the Hanzi grid in its CSS. Notes carry GUIDs from ankiGuid(deck name, key),
tags from the tags side and the export time as mod, so Anki updates them on a
later import. Media go flat by file name, -2 on a clash. make anki-check now
imports two exports with Anki's own code and checks the second updated every
note; a workflow runs it monthly (council R15).

The new tests failed first with: Failed to resolve import "./apkg-write" from
"src/convert/apkg-write.test.ts", and ENOENT for the workflow file.

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 6
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/convert/apkg-write.ts src/convert/apkg-write.test.ts src/convert/apkg-roundtrip.test.ts \
  src/convert/apkg-sample.test.ts src/convert/fixtures/sample-decks.ts src/anki-check-workflow.test.ts \
  .github/workflows/anki-check.yml scripts/anki_check.py Makefile \
  docs/superpowers/specs/2026-11-30-flashcards-design.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

Expected: the trailers show `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 6`.

- [ ] **Step 7: Review, look forward, close.**
  - **Review (Tier 2):** Matt Pocock's `code-review` from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, Standards and Spec in two subagents, given this task, S35, S37, the spec's *Export* line and council G9 and R15; the workflow gets the security checklist's permissions and supply-chain lines (read-only token, actions pinned by SHA, no secrets, `--ignore-scripts`). Fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding.
  - **Forward:** Task 9 consumes `writeApkg` and `cardTypeName`; the phase end runs `make anki-check`.
  - **Docs:** the spec's S35 proof (Step 3).
  - **Close:** the plan with this task's boxes ticked and **Now** set to `Task 7: Let the policy compile WebAssembly, open.`; the spec's S37 row `built`, S35 stays `planned` until Task 9. Message:

```text
docs(plan): 🤖 close Task 6: writeApkg and ankiGuid, checked by Anki's own import

Drift: <how the build departed from the plan, and why; or "none">
Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <later tasks or phases the forward review changed, and how; or "none">
Tier: 2
Rounds: <Matt's code-review, Standards and Spec in two subagents; any re-review>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 6
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

  `git add docs/superpowers/plans/2026-11-30-flashcards-phase-4.md docs/superpowers/specs/2026-11-30-flashcards-design.md`, `git commit -F`, check the trailers; then the ledger line `Task 6: complete (commits <base7>..<close7>, review clean)`; then CI green on the closing commit.

***

### Task 7: Let the policy compile WebAssembly

**Tier:** 1 · **Scenarios:** S33, S35 (their browser path: sql.js is WebAssembly)

> **Forward (Phase 1 end):** Phase 1 pins `script-src` exactly in five places, and each would fail once `'wasm-unsafe-eval'` joins it: in `src/csp.test.ts`, the "runs scripts from the site only" test, the `'self'` case of "refuses a site that does not end in a slash …", and "builds the same policy for another site"; `e2e/csp.spec.ts`'s first test (`` `script-src ${SITE};` ``); and CI's check that the deployed build names the Pages site (`ci.yml`, the `build` job's `grep -F "script-src https://chendaniely.github.io/flashcards/;"`). Steps 1 and 3 now update each to the new exact text. The CI check stays as strict as it was (the whole `script-src` directive, the Pages site in it); it is not loosened, which would be a never-relaxed stop.

Listing run: at Phase 4's start (consumes code from Phases 1–3). The failure this fixes was seen while planning: a Vite 8.3.8 build loading sql.js's inline build under `script-src 'self'`, in Chromium, gave "CompileError: WebAssembly.instantiate(): Compiling or instantiating WebAssembly module violates the following Content Security policy directive because 'unsafe-eval' is not an allowed source of script in the following Content Security Policy directive: "script-src 'self'"", and loaded with `'wasm-unsafe-eval'` added.

`'wasm-unsafe-eval'` lets the site's own scripts compile WebAssembly. It does not allow `eval` or `new Function`, and scripts still load only from the site: the policy's rule "allows scripts only from the site" stands.

**Files:**
- Modify: `src/csp.ts` (the `script-src` entry only)
- Modify: `src/csp.test.ts` (its three `script-src` expectations)
- Modify: `e2e/csp.spec.ts` (the policy test's `script-src` expectation)
- Modify: `.github/workflows/ci.yml` (the `build` job's check that the deployed policy names the Pages site: its expected text only)
- Create: `e2e/wasm.spec.ts`
- Modify: the spec (*Deck repos, tokens and security*, the policy's line)

**Interfaces:**
- Consumes: Phase 1's `contentSecurityPolicy(site: string): string` (`src/csp.ts`, built from a directive list and injected as a `<meta>` at build time only), `cspDirectives(policy: string)` and `SITE` (`'https://chendaniely.github.io/flashcards/'`) in `src/csp.test.ts`, whose `const csp = cspDirectives(contentSecurityPolicy(SITE))`. Three of its tests pin `script-src` exactly: `expect(csp.get('script-src')).toEqual([SITE])`, `expect(contentSecurityPolicy("'self'")).toContain("script-src 'self';")` and `…get('script-src')).toEqual(['http://localhost:4173/flashcards/'])`; and `expect(contentSecurityPolicy(SITE)).not.toContain("'unsafe-eval'")`. `e2e/csp.spec.ts` checks the built page's policy `toContain(`script-src ${SITE};`)`, with its own `SITE` the test server's. `ci.yml`'s `build` job runs `grep -F "script-src https://chendaniely.github.io/flashcards/;" dist/index.html`.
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

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS=src/csp.test.ts`. Expected: three tests FAIL on their `script-src` assertions, the first with `expected [ 'https://chendaniely.github.io/flashcards/' ] to deeply equal [ 'https://chendaniely.github.io/flashcards/', "'wasm-unsafe-eval'" ]`. `make e2e ARGS="e2e/wasm.spec.ts e2e/csp.spec.ts"`. Expected: the WebAssembly test FAILs, `Expected: "compiled"`, `Received: "CompileError: WebAssembly.compile(): … violates the following Content Security policy directive …"`, and csp.spec's policy test FAILs, `Expected substring: "script-src http://localhost:4173/flashcards/ 'wasm-unsafe-eval';"`.

- [ ] **Step 3: Write the code.** In `src/csp.ts`'s directive list, the `script-src` entry, `` `script-src ${site}` ``, becomes `` `script-src ${site} 'wasm-unsafe-eval'` ``; nothing else changes. In `.github/workflows/ci.yml`, the `build` job's step "the deployed build's policy names the Pages site" keeps its name and checks the new directive whole:

```yaml
      - name: the deployed build's policy names the Pages site
        run: grep -F "script-src https://chendaniely.github.io/flashcards/ 'wasm-unsafe-eval';" dist/index.html
```

The spec, *Deck repos, tokens and security*: "the `<meta>` policy allows scripts only from the site and requests only to GitHub" becomes "the `<meta>` policy allows scripts only from the site (which may compile WebAssembly, `'wasm-unsafe-eval'`, for `sql.js`) and requests only to GitHub".

- [ ] **Step 4: Run the checks; they pass.** `make test ARGS=src/csp.test.ts`, `make e2e ARGS="e2e/wasm.spec.ts e2e/csp.spec.ts"`, then `make check`, then `make build` and the CI step's own command, `grep -F "script-src https://chendaniely.github.io/flashcards/ 'wasm-unsafe-eval';" dist/index.html`, which prints the policy's `<meta>` line.

- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

```text
feat(csp): 🤖 let the site's own scripts compile WebAssembly

sql.js, which reads and writes .apkg files in the browser, is WebAssembly,
and under a script-src without 'wasm-unsafe-eval' Chromium refuses to
compile it. script-src gains 'wasm-unsafe-eval' and nothing else: scripts
still load only from the site, and eval and new Function stay refused
('unsafe-eval' is in no directive, which the test keeps checking). An e2e
test compiles a module in the built page. The spec's policy line says so.
The checks that pin script-src exactly (three unit tests, csp.spec's
policy test, and CI's check of the deployed build) now expect the new
directive whole, so each stays as strict as before.

The new tests failed first with: expected [ 'https://chendaniely.github.io/
flashcards/' ] to deeply equal [ …, "'wasm-unsafe-eval'" ], and Received:
"CompileError: WebAssembly.compile(): … violates the following Content
Security policy directive".

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 7
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/csp.ts src/csp.test.ts e2e/csp.spec.ts e2e/wasm.spec.ts .github/workflows/ci.yml docs/superpowers/specs/2026-11-30-flashcards-design.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

Expected: the trailers show `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 7`.

- [ ] **Step 6: Review, look forward, close.**
  - **Review (Tier 1):** Matt Pocock's `code-review` from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, Standards and Spec in two subagents, given this task and the spec's D3 section; plus the security checklist, one line each under `Rounds:`: secrets (none touched), permissions (`wasm-unsafe-eval` grants WebAssembly compilation only, to scripts already allowed), network exposure (no source or host added), failing closed (`'unsafe-eval'` still absent, tested; CI's deployed-policy check names the whole new directive, as strict as before), injection (deck text still never reaches a script; the policy still blocks inline and foreign scripts), logging (none). At most one re-review.
  - **Forward:** Tasks 8 and 9 run sql.js in the built page and rely on this; Phase 6's WebView uses the same policy.
  - **Docs:** the spec's policy line (Step 3); grep the docs for `script-src` and fix any line it made untrue.
  - **Close:** the plan with this task's boxes ticked and **Now** set to `Task 8: .apkg on the Import page, open.` Message:

```text
docs(plan): 🤖 close Task 7: Let the policy compile WebAssembly

Drift: <how the build departed from the plan, and why; or "none">
Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <later tasks or phases the forward review changed, and how; or "none">
Tier: 1
Rounds: <Matt's code-review, Standards and Spec in two subagents; the security checklist's six lines; any re-review>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 7
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

  `git add docs/superpowers/plans/2026-11-30-flashcards-phase-4.md` (and any doc the review fixed), `git commit -F`, check the trailers; then the ledger line `Task 7: complete (commits <base7>..<close7>, review clean)`; then CI green on the closing commit.

***

### Task 8: .apkg on the Import page

**Tier:** 2 · **Scenarios:** S33, S34

> **Forward (Phase 3 start):** Phase 3's `readImport` (its Task 6) refuses a file over 10 MB
> (`MAX_IMPORT_BYTES`) before it reads it, and a review log by its name, then switches on the type in
> `readAny`, a run of `if`s. Those limits are for deck files and workbooks: an `.apkg` meets this
> plan's own (128 MB a file, 512 MB unpacked), so Step 3's edit, rewritten here, leaves it out of the
> 10 MB check and puts its case first in `readAny`. Phase 3's `studyHere` (its Task 7a) keeps an import in one transaction (`putImport`),
> media included, and answers `studied`, `exists` (each deck it would replace, `{ name, from, notes }`,
> listed under "Replacing"), `refused` or `failed` (the browser's words); this task's e2e test
> expects `studied`, so it stands. An `.apkg`'s decks can also go out through Import's "Download for
> your repo" (Phase 3's Task 8a), as deck files without their media: the page's hint should say so,
> and this task's review checks it does.

> **Forward (Phase 1 end):** Phase 1's service worker precaches with `globPatterns: ['**/*.{js,css,html,svg,png,woff2}']`, so every JavaScript chunk, sql.js's inline build included, goes into the precache unless something leaves it out: `globIgnores` is what keeps sql.js out, and the e2e test fails without it once the `.apkg` case reaches sql.js. The inline build carries its WebAssembly inside the JavaScript; no `.wasm` file is emitted, and `globPatterns` names no `.wasm` either. The test now also checks that the worker lists no `.wasm` file. Consumes names the current `workbox` block (`registerType: 'prompt'`, the cross-site image cache), which this task leaves as it is.

> **Forward (Phase 2 end):**
> - **A device deck's path takes `localDeckId`'s rule.** Phase 3's `studyHere`, as its plan now
>   reads, checks every deck's `suggestedPath` with `isLocalName` (`src/github`: a `safeSegments`
>   path of at most 1,000 characters, with no control character and no mark that turns the text's
>   direction; Phase 2 Q&A R27). If one fails, it keeps nothing and answers `{ kind: 'refused',
>   errors }`, which the page lists under "Study errors". Task 5's paths (`fileBase` per deck level,
>   then `suggestedPath`) hold only letters, digits, `-`, `/` and the extension's `.`, so only a deck nested deep enough,
>   or named long enough, to pass 1,000 characters is refused. The e2e test's four decks pass.
> - **"Save to a repo" is Phase 7's** (Phase 2 Q&A item 3; Phase 3's plan moves it to Phase 7's
>   Task 11), so the paragraph below and Step 5's commit message speak of studying here only.
>   Phase 7's save commits an `.apkg` deck's media as it does any import's.

Listing run: at Phase 4's start (consumes code from Phases 1–3).

Phase 3's Import page needs no change: it previews whatever `readImport` returns, and its "Study on this device" stores each `ImportedDeck`'s media beside the deck, through Phase 1's allowlist (Phase 7's "Save to a repo" commits them the same way). This task also keeps sql.js, which the import path now reaches, out of the service worker's precache (council Y4).

**Files:**
- Modify: `src/convert/import.ts` (the `.apkg` case), `src/convert/index.ts` (the barrel)
- Modify: `vite.config.ts` (`workbox.globIgnores`)
- Test: `src/convert/import-apkg.test.ts`, `e2e/apkg.spec.ts`

**Interfaces:**
- Consumes: Phase 3's `IMPORT_EXTENSIONS: string[]` and `readImport(file: File): Promise<ImportResult>` (`src/convert/import.ts`: `readImport` refuses a review log by name and a file over `MAX_IMPORT_BYTES`, then calls `readAny`, a run of `if`s on the file's name, inside a try/catch), the barrel `src/convert/index.ts`, and its Import page: the file input labelled "Choose a file", an `article` named `Preview of <deck>` per deck with a `<p>` reading `<n> cards · sides: <sides> · key: <key>`, a `list` named "Import warnings", a table of the first cards, the "Study on this device" button and its status text `On this device now: <names>.`; Phase 1's `vite.config.ts` (`VitePWA({ registerType: 'prompt', injectRegister: false, manifest, workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'], navigateFallback: '/flashcards/index.html', cleanupOutdatedCaches: true, clientsClaim: true, runtimeCaching: [the cross-site image cache, 100 entries, emptied on a quota error] } })`, no `globIgnores` yet) and e2e conventions (`page.goto('#/…')`, `test.use({ serviceWorkers: 'block' })`, `baseURL` `http://localhost:4173/flashcards/`); Task 5's `readApkgImport`; the builder's `buildApkg`, `SAMPLE`, `SAMPLE_MEDIA`.
- Produces: `.apkg` in `IMPORT_EXTENSIONS`; `readApkg` and `readApkgImport` in the barrel; `globIgnores: ['**/sql-wasm-inline-*.js']`.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.

- [ ] **Step 1: Write the failing tests.** `src/convert/import-apkg.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { buildApkg, SAMPLE, SAMPLE_MEDIA } from './fixtures/apkg-builder';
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
});
```

`e2e/apkg.spec.ts`:

```ts
import { expect, test, type Page } from '@playwright/test';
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

test('the service worker leaves sql.js out of its precache (council Y4)', async ({ request }) => {
  const worker = await (await request.get('sw.js')).text();
  expect(worker).toContain('index.html');
  expect(worker).not.toContain('sql-wasm-inline');
  expect(worker).not.toContain('.wasm');
});
```

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS=src/convert/import-apkg.test.ts`. Expected: FAIL, `expected [ '.txt', '.md', '.csv', '.tsv', '.xlsx' ] to include '.apkg'`. `make e2e ARGS=e2e/apkg.spec.ts`. Expected: the first test FAILs, since `readImport` answers that `.apkg` isn't a file it imports and `expect(page.getByRole('article')).toHaveCount(4)` times out with `Received: 0`; the precache test passes, because no app code reaches sql.js yet. It guards Step 3's `globIgnores`: once the `.apkg` case imports sql.js, removing that entry makes it fail.

- [ ] **Step 3: Write the code.** In `src/convert/import.ts`, import the reader:

```ts
import { readApkgImport } from './apkg-read';
```

add `'.apkg'` at the end of `IMPORT_EXTENSIONS`:

```ts
export const IMPORT_EXTENSIONS: string[] = ['.txt', '.md', '.csv', '.tsv', '.xlsx', '.apkg'];
```

and, as `readAny`'s first line, before its `.xlsx` line (Phase 3's `readAny` is a run of `if`s, not a switch):

```ts
  if (/\.apkg$/i.test(file.name)) return readApkgImport(file);
```

and in `readImport`, the size check, which is for deck files and workbooks, leaves an `.apkg` to its own limits (Task 2's, 128 MB a file):

```ts
  if (!/\.apkg$/i.test(file.name) && file.size > MAX_IMPORT_BYTES) {
```

In `src/convert/index.ts`, add:

```ts
export { readApkg, readApkgImport } from './apkg-read';
```

In `vite.config.ts`, inside `VitePWA({ workbox: { … } })`, add:

```ts
      // sql.js's inline build (about 1 MB) loads only for .apkg files; most visits never need it,
      // so it isn't precached (council Y4). The first .apkg on a device needs the network once.
      globIgnores: ['**/sql-wasm-inline-*.js'],
```

- [ ] **Step 4: Run the checks; they pass.** `make test ARGS=src/convert/import-apkg.test.ts` (2 passed), `make e2e ARGS=e2e/apkg.spec.ts` (2 passed), then `make check`.

- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

```text
feat(import): 🤖 import .apkg packages on the Import page

readImport reads .apkg files through readApkgImport, so the Import page
previews each Anki deck and note type as its own deck, warnings included,
and studies them on this device with their media beside them, as it does
any import. sql.js's chunk stays out of the service
worker's precache (council Y4). An e2e test imports a newer-layout package
built in the test, checks the four previews, studies them here, and checks
the service worker's precache list.

The new tests failed first with: expected [ '.txt', '.md', '.csv', '.tsv',
'.xlsx' ] to include '.apkg', and the e2e's four previews never appearing
(Received: 0).

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 8
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/convert/import.ts src/convert/index.ts src/convert/import-apkg.test.ts e2e/apkg.spec.ts vite.config.ts
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

Expected: the trailers show `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 8`.

- [ ] **Step 6: Review, look forward, close.**
  - **Review (Tier 2):** Matt Pocock's `code-review` from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, Standards and Spec in two subagents, given this task, S33, S34, the spec's *Import* line ("A preview comes first") and council Y4; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding.
  - **Forward:** Task 9 extends `e2e/apkg.spec.ts`; Phase 5's editor opens imported decks like any other; Phase 6's offline check must not expect `.apkg` import offline before a first online use.
  - **Docs:** the Guide's or About's list of import formats gains `.apkg`, and About says the first Anki package on a device needs the network once; grep the docs for `IMPORT_EXTENSIONS` and lists of import formats.
  - **Close:** the plan with this task's boxes ticked and **Now** set to `Task 9: .apkg on the Export page, with a card type picker, open.` Message:

```text
docs(plan): 🤖 close Task 8: .apkg on the Import page

Drift: <how the build departed from the plan, and why; or "none">
Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <later tasks or phases the forward review changed, and how; or "none">
Tier: 2
Rounds: <Matt's code-review, Standards and Spec in two subagents; any re-review>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 8
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

  `git add docs/superpowers/plans/2026-11-30-flashcards-phase-4.md` (and any doc the review fixed), `git commit -F`, check the trailers; then the ledger line `Task 8: complete (commits <base7>..<close7>, review clean)`; then CI green on the closing commit.

***

### Task 9: .apkg on the Export page, with a card type picker

> **Forward (Phase 3 start):** Phase 3's start council (simplicity 8) took `Settings` out of
> `ExportOption`, since no Phase 3 option had one; this task, whose `.apkg` option is its first user,
> puts it back, in two more files' edits, before Step 1's tests run:
> - `src/ui/import-export/exportFormats.ts`: add `import type { JSX } from 'react';`, this interface
>   after `ExportFile`,
>
>   ```ts
>   export interface ExportSettingsProps {
>     decks: LoadedDeck[];
>     value: unknown;
>     onChange: (value: unknown) => void;
>   }
>   ```
>
>   and, in `ExportOption`, before `build`, `Settings?: (props: ExportSettingsProps) => JSX.Element;`
>   (doc comment: "Option-specific choices, drawn under the hint: the .apkg card type picker (council
>   G4)."), with `build(decks: LoadedDeck[], settings?: unknown): Promise<ExportFile[]>;`.
> - `src/ui/import-export/ExportPanel.tsx`: `const [settings, setSettings] = useState<unknown>(undefined);`
>   after `busy`'s; `setSettings(undefined);` at the end of `toggle`, and in the select's `onChange`
>   after `setFormatId(e.target.value)`; `option.build(picked, settings)` in `run`; and after the
>   hint, `{option?.Settings && <option.Settings decks={picked} value={settings} onChange={setSettings} />}`.
>
> The panel otherwise is as the Phase 2 end note below describes. Phase 3's options' `build`
> functions take the decks alone, which a `build(decks, settings?)` type accepts. Phase 3's
> `issuesOf` shows a thrown error's issues, and each file's `warnings` show under "Export notes".

> **Forward (Phase 2 start):** Phase 2's Task 8a no longer keeps per-deck summaries (Phase 2 start
> council, simplicity 3; spec S67): `useAppData().decks` stays Phase 1's `LoadedDeck[]`, with every
> card, and there is no `DeckSummary`, `listDeckSummaries` or `useAppData().loadDecks`. So the
> Forward (Phase 1 end) note's last line no longer holds: Phase 3's `ExportPanel` hands `Settings`
> the ticked decks straight from `useAppData().decks`, not through `loadDecks`; `ApkgCardTypes`
> still gets `LoadedDeck`s.

**Tier:** 2 · **Scenarios:** S35, S37

> **Forward (Phase 1 end):**
> - The test decks are local decks as Phase 1 keeps them: their `url` is `localDeckUrl(id, path)` (`https://local.invalid/<id>/<path>`), the only root `getDeckMedia` finds a local deck's media under, so `collectMedia` can find the stored picture; and they set `flagged`, which Phase 2's Task 0 makes required.
> - The stored picture's key is Phase 2's `localMediaKey(deckId, path)`: `mediaKey` now takes a repo only.
> - `mediaRefs` comes from the `src/format` barrel (Phase 2's Task 0 moved it from `src/render/classify`).
> - Phase 3's `ExportPanel` passes `Settings` the ticked decks loaded whole (`useAppData().loadDecks`, Phase 2's Task 8a), so `ApkgCardTypes` still gets `LoadedDeck`s.

> **Forward (Phase 2 end):** Phase 3's plan now lists `ExportPanel` as the Phase 2 start note above
> describes: the ticked decks are `useAppData().decks` filtered by id, in the list's order, each
> labelled `<deck.settings.deck> (<repoName(repo)> | this device)`. `Settings` gets those decks,
> and its value resets when the format or the ticked decks change. Export hands the same decks to
> `build` and saves each file with `downloadBlob` (`src/ui/download.ts`, which revokes the URL
> after 40 s). So the Phase 1 end note's last bullet is void, and this task's Consumes line and
> listings hold as written. `apkgExportFiles` builds its `Blob` from bytes, not text, so it has no
> use for `download.ts`'s new `textBlob`.

Listing run: at Phase 4's start (consumes code from Phases 1–3).

The council's ruling on G4: "Anki export gets a direction picker, preselected from the deck's `directions` and used for export only, so Review's schedule is untouched. The preview lists the card types it will make." The picker is the option's `Settings` component, which Phase 3's Export panel shows under the hint while `.apkg` is chosen.

**Files:**
- Create: `src/ui/import-export/ApkgCardTypes.tsx`, `src/ui/import-export/apkgExport.ts`
- Modify: `src/ui/import-export/exportFormats.ts` (the `.apkg` option), `src/convert/index.ts` (the barrel)
- Modify: `e2e/apkg.spec.ts` (the export test)
- Modify: the spec (*Open items*: Anki and changed note types)
- Test: `src/ui/import-export/ApkgCardTypes.test.tsx`, `src/ui/import-export/apkgExport.test.ts`

**Interfaces:**
- Consumes: Phase 1's `LoadedDeck` (with `flagged: Issue[]`, required since Phase 2's Task 0), `putMedia` (`src/store`; `resetDb` from `src/store/db.ts` in the test; fake-indexeddb in the test setup), Phase 2's Task 0 `localMediaKey(deckId: string, path: string): string` (`src/store`), `localDeckUrl(deckId: string, path: string): string` and `getDeckMedia(deck: LoadedDeck, ref: string): Promise<Blob | undefined>` (`src/render/deckMedia.ts`: the stored file a value's relative ref names, resolved against `deck.url`, which for a local deck must be its `localDeckUrl`; or undefined, since media is fetched on first show), `mediaRefs(value: string): string[]` (the `src/format` barrel, moved there from `src/render/classify.ts` by Phase 2's Task 0), `studySides`, `Direction`, `Issue`; React and Testing Library as Phase 1 pins them; Phase 3's `ExportFile { name: string; blob: Blob; warnings?: Issue[] }`, `ExportOption { id: string; label: string; hint?: string; Settings?: (props: { decks: LoadedDeck[]; value: unknown; onChange: (value: unknown) => void }) => JSX.Element; build(decks: LoadedDeck[], settings?: unknown): Promise<ExportFile[]> }` and `EXPORT_OPTIONS` (`src/ui/import-export/exportFormats.ts`), `fileBase`, and its Export panel: a checkbox per deck labelled `<deck> (<owner/repo or this device>)`, the select labelled "Format" whose option values are the option ids, `<p id="export-hint">`, the option's `Settings` below it (its value reset when the format or the ticked decks change), the "Export" button, any thrown `Error`'s message shown, each file's warnings listed under "Export notes", and `downloadBlob` saving each file under its name; Task 6's `writeApkg`, `ankiGuid`, `cardTypeName`, `ApkgExport` and `HSK`; Task 5's `pngBytes`.
- Produces, in `src/ui/import-export/ApkgCardTypes.tsx`: `type CardTypeChoice = Record<string, Direction[]>`, `chosenCardTypes(decks: LoadedDeck[], value: unknown): CardTypeChoice`, `cardTypesSummary(types: Direction[]): string`, `ApkgCardTypes(props: { decks: LoadedDeck[]; value: unknown; onChange: (value: unknown) => void })`; in `src/ui/import-export/apkgExport.ts`: `APKG_HINT: string`, `collectMedia(loaded: LoadedDeck): Promise<{ media: Map<string, Uint8Array>; missing: string[] }>`, `apkgExportFiles(decks: LoadedDeck[], settings?: unknown): Promise<ExportFile[]>`; the option `{ id: 'apkg', label: 'Anki package (.apkg)', hint: APKG_HINT, Settings: ApkgCardTypes, build: apkgExportFiles }`, last in `EXPORT_OPTIONS`; `ankiGuid`, `cardTypeName`, `writeApkg` and `ApkgExport` in the barrel.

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
        message: "media/xie.mp3, named in HSK 1, isn't stored on this device yet (it is fetched when a card first shows it), so the package leaves it out.",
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
});
```

In `e2e/apkg.spec.ts`, add three imports, so its head reads:

```ts
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { unzipSync } from 'fflate';
import { buildApkg, SAMPLE, SAMPLE_MEDIA } from '../src/convert/fixtures/apkg-builder';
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
  expect(download.suggestedFilename()).toBe('languages-chinese-chinese.apkg');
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

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/ui/import-export/ApkgCardTypes.test.tsx`. Expected: FAIL, `Failed to resolve import "./ApkgCardTypes" from "src/ui/import-export/ApkgCardTypes.test.tsx". Does the file exist?`

- [ ] **Step 3: Write the code.** In `src/convert/index.ts`, add:

```ts
export { ankiGuid, cardTypeName, writeApkg, type ApkgExport } from './apkg-write';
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
import { fileBase, writeApkg } from '../../convert';
import { mediaRefs, type Issue } from '../../format';
import { getDeckMedia } from '../../render/deckMedia';
import type { LoadedDeck } from '../../store';
import { chosenCardTypes } from './ApkgCardTypes';
import type { ExportFile } from './exportFormats';

export const APKG_HINT =
  'Choose below the card types each deck becomes in Anki; they apply to this export only, and the deck keeps its own directions. ' +
  'Each card becomes a note with every side as a field. Exporting a deck again updates its notes in Anki, replacing any edits made to them there. ' +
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
  const parts = await Promise.all(decks.map(async (loaded) => ({ loaded, ...(await collectMedia(loaded)) })));
  const bytes = await writeApkg(
    parts.map(({ loaded, media }) => ({
      deck: { ...loaded.deck, settings: { ...loaded.deck.settings, directions: chosen[loaded.id] ?? [] } },
      media,
    })),
  );
  const only = decks.length === 1 ? decks[0] : undefined;
  const warnings: Issue[] = parts.flatMap(({ loaded, missing }) =>
    missing.map((ref) => ({
      line: 0,
      message: `${ref}, named in ${loaded.deck.settings.deck}, isn't stored on this device yet (it is fetched when a card first shows it), so the package leaves it out.`,
    })),
  );
  return [
    {
      name: only === undefined ? 'flashcards.apkg' : `${fileBase(only.deck.settings.deck) || 'deck'}.apkg`,
      blob: new Blob([bytes.slice()], { type: 'application/octet-stream' }),
      warnings,
    },
  ];
}
```

In `src/ui/import-export/exportFormats.ts`, import them:

```ts
import { ApkgCardTypes } from './ApkgCardTypes';
import { APKG_HINT, apkgExportFiles } from './apkgExport';
```

and add the option at the end of `EXPORT_OPTIONS`, after `anki-text`:

```ts
  { id: 'apkg', label: 'Anki package (.apkg)', hint: APKG_HINT, Settings: ApkgCardTypes, build: apkgExportFiles },
```

(`apkgExport.ts` imports `ExportFile` from `exportFormats.ts` as a type only and throws plain `Error`s, so the two modules don't load each other at run time.) The spec, *Open items and risks*, after the line on decks that came from Anki, add:

```markdown
- **Changed note types in Anki:** an export after a side or a card type was added or removed has a
  note type Anki sees as different, so Anki skips those notes as "conflicting" unless its import
  ticks "Merge note types" (checked with `anki` 26.9.4). Any export replaces edits made to its
  notes in Anki (council R24). The Export page's hint says both.
```

- [ ] **Step 4: Run the checks; they pass.** `make test ARGS=src/ui/import-export/ApkgCardTypes.test.tsx` (2 passed), `make test ARGS=src/ui/import-export/apkgExport.test.ts` (5 passed), `make e2e ARGS=e2e/apkg.spec.ts` (3 passed), then `make check`.

- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

```text
feat(export): 🤖 export decks as Anki packages, choosing their card types

The Export page gains "Anki package (.apkg)" with a card type picker
(council G4): each ticked deck's card types start from its directions and
can be added, changed or removed for this export only, and the panel lists
the card types Anki will get. The decks go into one package through
writeApkg, with each relative media file their values name taken from this
device; a file not stored yet is left out and named under the Export button.
The hint says when to tick Anki's "Merge note types" and that an export
replaces edits made in Anki (council R24). An e2e test imports an .apkg,
studies it here, drops a card type, exports it and reads the download.

The new test failed first with: Failed to resolve import "./ApkgCardTypes"
from "src/ui/import-export/ApkgCardTypes.test.tsx".

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 9
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

```bash
git add src/ui/import-export/ApkgCardTypes.tsx src/ui/import-export/ApkgCardTypes.test.tsx \
  src/ui/import-export/apkgExport.ts src/ui/import-export/apkgExport.test.ts \
  src/ui/import-export/exportFormats.ts src/convert/index.ts e2e/apkg.spec.ts \
  docs/superpowers/specs/2026-11-30-flashcards-design.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

Expected: the trailers show `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 9`.

- [ ] **Step 6: Review, look forward, close.**
  - **Review (Tier 2):** Matt Pocock's `code-review` from `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, Standards and Spec in two subagents, given this task, S35, S37, the spec's *Export* line and council G4 and R24; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding.
  - **Forward:** the phase end runs `make anki-check` and offers Dan the check by eye; Phase 5's editor will change decks Anki later re-imports (the open item above is why its hint matters).
  - **Docs:** the spec's open item (Step 3); the Guide's or About's list of export formats gains `.apkg`; architecture.md gets one line for `src/ui/import-export/ApkgCardTypes.tsx` (council Y7).
  - **Close:** the plan with this task's boxes ticked and **Now** set to `Phase end, step 1: The final whole-branch review.`; the spec's S35 row `built`. Message:

```text
docs(plan): 🤖 close Task 9: .apkg on the Export page, with a card type picker

Drift: <how the build departed from the plan, and why; or "none">
Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <later tasks or phases the forward review changed, and how; or "none">
Tier: 2
Rounds: <Matt's code-review, Standards and Spec in two subagents; any re-review>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Task 9
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

  `git add docs/superpowers/plans/2026-11-30-flashcards-phase-4.md docs/superpowers/specs/2026-11-30-flashcards-design.md` (and any doc the review fixed), `git commit -F`, check the trailers; then the ledger line `Task 9: complete (commits <base7>..<close7>, review clean)`; then CI green on the closing commit.

***

### Task 10: Phase end

**Tier:** each step at the tier of what it touches (the final review covers Task 7's Tier 1 work) · **Scenarios:** S33, S34, S35, S36, S37

Listing run: at Phase 4's start (consumes code from Phases 1–3).

Each step ends with its own commit, `docs(plan): 🤖 phase end step K: <what it did>`, whose body says what it did and whose trailer paragraph is `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Phase end` then `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; it ticks the step's box and sets **Now** to `Phase end, step K+1: <title>.` Fix commits inside a step use *Commits*' build-or-fix format with the same trailer.

- [ ] **1. The final whole-branch review.** First `make anki-check` on the branch's head (council R15: the real-Anki check at Phase 4's end), its output in this step's commit body; S35 `verified` in the spec when it passes. Then superpowers' final review, run as Matt Pocock's two-axis `code-review` from `git merge-base main HEAD`, with the security checklist over `src/csp.ts`, the import path (hostile packages: zip contents, sizes, file names, media types, HTML), `scripts/anki_check.py` and the `anki-check` workflow; then one fix dispatch and one scoped re-review (`re-review-prompt.md`), each fix its own commit; a ruling on whatever is left.

- [ ] **2. The rest of the ledger copied into the plan:** whatever `.superpowers/sdd/2026-11-30-flashcards-phase-4/progress.md` holds that no closing commit carries, under its task.

- [ ] **3. The phase-end council:** four read-only reviewers (goal fit and scenarios, reliability, security, simplicity) on the whole branch, given the spec and this plan; the security reviewer runs the checklist and re-checks every task's tier. Their report is committed first, as `docs/superpowers/plans/2026-11-30-flashcards-phase-4-end-council.md`; then each claim is checked against the code it cites, and each finding gets a severity and a decision.

- [ ] **4. The phase-end list worked through:** each row fixed in its own commit at the tier of what it touches, or moved to the spec's Later with a reason. Docs: README's *Planned* (Anki `.apkg` import and export built), `docs/architecture.md` (the overview's `src/convert` node solid for its `.apkg` part, its label naming sql.js, fflate and fzstd; the Phase 4 interface block true to the code), the Guide's or About's format lists if they name import and export formats.

- [ ] **5. The forward look** over Phases 5 to 7: their plans rewritten to fit what was built. Phase 5 (the editor) consumes Phase 3's import path, which `.apkg` decks now use; Phase 6 (Android) runs sql.js in Capacitor's WebView under the same `<meta>` policy (`'wasm-unsafe-eval'` included) and must not expect an `.apkg` import offline before a first online use (sql.js isn't precached); Phase 7's Task 11 saves imports to a repo, an `.apkg` deck's media included. (Forward, Phase 2 end: Phase 7 joined the list, since it now holds Import's save.)

- [ ] **6. The retro,** `docs/superpowers/plans/2026-11-30-flashcards-phase-4-retro.md`: departures (each Built differently note and ruling), items carried forward, metrics per tier from the closing commits (`git log --format='%h %s%n%b' --grep='close Task' "$(git merge-base main HEAD)..HEAD"` and the reopen and escaped-bug greps), and starting over; then the retuning rules, their changes written into Phase 5's plan and the retro.

- [ ] **7. A dated `CHANGELOG.md` entry** (Anki packages: `.apkg` import in both layouts, export with card types chosen at export, media and tags, which Anki updates in place), and the spec's status line set to `Phase 4 PR open (#N)`, the number filled in once step 8 opens it.

- [ ] **8. The PR,** by phase-end.md's *The PR*: title `chore(repo): 🤖 merge Phase 4: Anki packages`; the body summarizes each task, `make anki-check`'s result, the council's findings and what became of them, and the retro's link, lists every file the leak check couldn't scan (none expected: the fixtures are built in the tests), and ends `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-4.md Phase end`. First, in the project's root on `phase-4`:

```bash
git log --format= --numstat origin/main..HEAD |
  awk '$1 == "-" { print "not scanned, check by eye: " $3 }'
```

  then the scans and `gh pr create --base main --head phase-4` exactly as phase-end.md gives them. An unscannable file is a stop: the merge waits for Dan, vibed or not. With none and CI green, the merge with *Commits*' subject `chore(repo): 🤖 merge Phase 4: Anki packages (#N)`, scanned first, by phase-end.md's merge command (`--merge --match-head-commit`, never `--admin`, `--delete-branch`, squash or rebase).

- [ ] **9. After the merge:** the live URL, `https://chendaniely.github.io/flashcards/`, serves the new build: its Import / Export page offers "Anki package (.apkg)" and imports an `.apkg` (the check deck from `make anki-check DIR=<folder>`) in the deployed page, under its real policy. The status line's `merged` entry comes with Phase 5's start. Then Dan is offered the check by eye in Anki desktop (council Y6). It holds nothing up, and its result, whenever it comes, is recorded under this step and in the spec's S35 row, with any problem added to Phase 5's list:
  - **[Dan, on the Mac]** `make anki-check DIR=<a new folder outside the repo>`; on the live site, Import / Export: choose `latest.apkg` from that folder, press "Study on this device"; in Export, tick `Check::Sub (this device)`, choose "Anki package (.apkg)", keep both card types, press Export (`check-sub.apkg`).
  - **[Dan, in Anki]** File → Switch Profile → Add, `flashcards check`; File → Import → `check-sub.apkg`. Expected: 1 note added; note type `flashcards: Check::Sub` with fields Front and Back; cards `Front → Back` and `Back → Front`; tags `greeting` and `hsk1`; the red square shows and the tone plays.
  - **[Dan]** In Anki, change the note's Back to `changed in Anki`; export `Check::Sub` again from the site and import that file. Expected: 1 note updated, none added; still 1 note and 2 cards; Back reads `你好` and the sound again, as the Export page's hint warned.
  - **[Dan, in Anki]** Phase 3's Anki-text export, by eye (its Task 10, moved here; the kickoff council's Y6): in the same profile, File → Import → `flashcards-hsk.txt` from the same folder, into a note type with fields English, Hanzi, Pinyin and Example (Anki's import dialog can add one). Expected: 3 notes in the deck "HSK 1 · first words", every field filled, `hsk1` and `greeting` among the tags, and no field holding `#key:`, `#tts:` or `#directions:`. Then delete the profile `flashcards check`.

***

## Phase-end list

| Source task | Severity | File | Status |
|---|---|---|---|
