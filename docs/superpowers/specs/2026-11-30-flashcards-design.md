# flashcards: design spec

**Status:** spec drafted 2026-11-30, waiting on the council and Dan's approval · Phase 1 planned ·
Phase 2 planned · Phase 3 planned · Phase 4 planned · Phase 5 planned · Phase 6 planned

Every decision below is Dan's unless it says "agent's call". Each one links to the kickoff Q&A
page, [`2026-11-30-flashcards-qa.md`](2026-11-30-flashcards-qa.md), where his words are recorded.
Diagrams live in [`docs/architecture.md`](../../architecture.md) only.

## Intent

An installable web app at `https://chendaniely.github.io/flashcards/` for studying flashcards with
any number of sides, from plain-text decks kept in GitHub repos. There is no server: the browser
does all the work.

**For whom:** Dan first (Chinese, organic chemistry, data science teaching), then anyone who
points it at a public deck repo, students included.

**Why:** two-sided flashcard apps force one question and one answer, and their files aren't plain
text. Dan learns Chinese with English, Hanzi, pinyin and audio for each word, and has built
organic chemistry cards with a reaction's name, its steps and a diagram. He needs any side to be the
question, sides to be randomised, decks he can import and export as plain text, and media. The app
works with Anki rather than replacing it.

## Goals

- Cards with any number of sides. Study from a named side, the first side or a random side, and
  mix decks in one session.
- Two plain-text deck formats, a table and blocks, each read and written by the app, with a
  published spec so other tools can read and write them (Q&A 1, D1, D2).
- Sides that are text, Hanzi, audio (`tts:` or a URL), images (a URL), SMILES diagrams, code and
  formulas (Q&A 5, D2).
- Decks read from one or more GitHub repos, public or private (Q&A 3, 4).
- Spaced repetition, with progress committed beside each deck as a plain-text review log (Q&A 6).
- A deck editor that commits to GitHub (Q&A 11).
- Spreadsheets (CSV, TSV, `.xlsx`) and Anki (plain text and `.apkg`), each imported and exported,
  with the Anki directions chosen at export (Q&A 9, 9a, D1).
- Installable on Android and iOS and usable offline; an Android app in a later phase (Q&A 10).
- A Guide with four recipes (Chinese vocab, named reactions, a pandas / dplyr / SQL Rosetta, and ML
  concepts with formulas) and a photo-to-table prompt (Q&A 2, 12).

## Non-goals and anti-goals

**Not now** (see Later): an iOS app, multiple choice, in-app audio recording, Anki review history on
import, a separate log per learner, running the code in data-science cards.

**Never:** a server or accounts; AI calls inside the app (Q&A 2); analytics or tracking; any
computing outside the browser (D6).

**Failure even if it works:**

- a deck you can't read or fix in a text editor;
- review history lost without you being told;
- the token stored on the device, logged, or sent anywhere but `api.github.com`;
- decks that only work in this app.

## Constraints

- **Static hosting on GitHub Pages,** from this public repo (setup answers 2, 3). Addresses are
  `#/…`, because Pages can't redirect paths. Pages can't set response headers, so the Content
  Security Policy goes in a `<meta>` tag (D3, D6).
- **All computing in the browser** (D6). Anything plain JavaScript can't do uses a WebAssembly
  build (`sql.js` for SQLite), never a server, in every phase including Android.
- **Fully vibed** (setup answer 5): the agent rules on conflicts, logging each as "decided without
  Dan", and merges a phase PR once CI is green and the phase end is done. Never-relaxed stops stay
  Dan's.
- **GitHub's API limits:** 60 requests an hour per device without a token, 5,000 with one.

## Approaches

The build approach, chosen 2026-11-30 (Q&A A1):

| Approach | Trade-off | Chosen |
|---|---|---|
| TypeScript + React + Vite | the stack agents get right most often; types guard the parsers, Anki code and scheduler; Vite builds the static site; Capacitor wraps it for Android | **yes** |
| TypeScript + Svelte + Vite | less UI code and a smaller download; fewer agents are fluent, and its newest syntax is recent | no |
| Plain JavaScript, no build | no toolchain, like the spike; no type checking across a large codebase | no |

Dropped before asking: Shinylive or Pyodide for the whole app (about a 30 MB first download on a
phone, weak offline); the app inside a Quarto site (the app is the site); native apps first (Q&A
10 chose web now, Android later).

## Deck files (D2)

### Side values

Every side's value is Markdown: text, lists, emphasis, inline code and fenced code blocks, images as
`![alt](url)`, and formulas as `$…$` or `$$…$$`. Four additions:

| Value | Drawn as |
|---|---|
| `tts:你好` | a play button that speaks the text in the deck's `tts` language |
| `[sound:url]` | an audio player, written as Anki writes it |
| `smiles:CC(=O)O.OCC>>CC(=O)OCC.O` | a structure or reaction diagram (SMILES) |
| 1 to 6 Chinese characters and nothing else | each character on a 田字格 practice grid |

A URL is a full `https` address or a path relative to the deck file (Q&A 5). Values are never
inserted as raw HTML: Markdown is rendered, then cleaned (D3).

### The table format

`.txt`, `.tsv` or `.csv`: one card per line, Anki's own header lines (`#separator`, `#html`,
`#deck`, `#columns`, `#tags column`) plus the app's (`#key`, `#tts`, `#directions`). Cells may be
double-quoted to hold the separator or line breaks, with `""` for a quote, as in Anki's text
import. A file with no `#` lines whose first row names the sides also reads as a deck, named after
the file.

```text
#separator:Pipe
#deck:HSK 1 · first words
#key:Hanzi
#tts:zh-CN
#directions:Hanzi>English,Pinyin,Audio; English>Hanzi,Pinyin,Audio
#columns:English|Hanzi|Pinyin|Audio|Example
hello|你好|nǐ hǎo|tts:你好|你好！我叫小明。
```

### The block format

`.md`: settings in YAML front matter, then cards. Each card is `Side: value` lines, a blank line
between sides (so GitHub renders each side as its own paragraph), and a line of `---` ends the
card. A value runs until the next line that starts with a declared side name and a colon, or the
`---`; a line starting with any other word and a colon belongs to the value.

```markdown
---
deck: Named reactions
sides: [Name, Conditions, Steps, Reaction]
key: Name
---
Name: Fischer esterification

Steps:
1. Protonate the carbonyl oxygen.
2. The alcohol attacks the carbonyl carbon.

Reaction: smiles:CC(=O)O.OCC>>CC(=O)OCC.O

---
```

### Settings, shared by both formats

| Setting | Meaning | Default |
|---|---|---|
| `deck` | the deck's name | the file name |
| `columns` (table) or `sides` (blocks) | the side names, in order | required |
| `key` | the side that identifies a card (Q&A 7) | the first side |
| `tts` | the language `tts:` values are spoken in, e.g. `zh-CN` | none |
| `directions` | the prompt side and the sides it reveals, one per direction; used by Review and by Anki export (Q&A 9a, D4) | first side → the rest |
| `tags` | the name of the side that holds each card's tags, space-separated, as Anki writes them; that side is metadata, never studied or shown as a side; a table deck also writes Anki's `#tags column:N` for it | none |

Keys must be non-empty and unique within a deck, and no two directions may share a prompt side; a
deck that breaks either is flagged, not studied. (Agent's call after the builder check: tags are
per card and live in a named side, so both formats carry them the same way and an `.apkg` round
trip keeps them; one prompt per direction is what keeps a direction's history stable, below.)
Which sides can be typed is chosen in the study settings, not the file (Q&A 8; agent's call, D2).

### Spreadsheets

CSV and TSV are the table format with a comma or a tab as the separator; the app writes a UTF-8
byte-order mark so Excel shows Hanzi correctly. An `.xlsx` holds the cards on its first sheet, side
names as the header row, and the settings on a second sheet named `settings`.

### The spec

`docs/deck-format.md`, versioned, states every rule above with an example, and is what scripts in
R, Python or anything else write to (D1). A test reads every example in it and checks it parses.

## Deck repos, tokens and security (D3)

- **The Library** lists deck repos, each `owner/repo` with an optional branch and folder, as many
  as wanted. This repo's `decks/` folder is always listed. Every file that parses as a deck is a
  deck; other files (a `README.md`) are skipped, and the skip is shown with its reason.
- **Offline:** the app shell installs with the page (service worker). Decks, relative media and
  progress are kept in IndexedDB. Studying never needs the network; Refresh fetches what changed.
- **Import** opens a file from the device (a spreadsheet, an `.apkg`, a deck file): study it on
  this device only, or save it to a deck repo, which commits it.
- **The token:** a fine-grained personal access token with "Contents: read and write" on the deck
  repos Dan picks (Q&A 4, 6). A fine-grained token covers one owner, and Dan's deck repos are all
  under his own account: one token, one sign-in (Q&A B3). A repo under another owner (a course
  organisation) can be studied if public, its progress kept on the device. Tokens are held keyed by
  owner inside the app, so more owners can be added later as a sign-in change only. The app asks for it in a sign-in form a password manager can fill
  (GitHub login, then the token as the password). It is held in memory only: never in
  `localStorage`, `sessionStorage`, IndexedDB, a URL, a log or an error message; cleared when the
  tab closes and by "Forget token". `src/github/` is the only module that makes requests, and with
  a token present it refuses any host but `api.github.com`.
- **Without a token,** public repos are read-only, and progress is kept on the device, queued, and
  committed once signed in.
- **Hostile decks:** deck text renders as cleaned Markdown (`marked`, then `DOMPurify`), never raw
  HTML; KaTeX runs with `trust: false`; every library is bundled at a pinned version, with no
  runtime CDN; the `<meta>` policy allows scripts only from the site and requests only to GitHub,
  while images and audio may load from any `https` address (Q&A 5). Dependabot watches the
  libraries. The token, request and sanitising code is reviewed at Tier 1.

## Studying and progress (D4)

- **Practice** is the spike's free mode: tick any decks; start each card from a named side, the
  first side or a random side (a deck without the named side starts from its first side, and the
  settings say so); sides in play; shuffle or deck order; one side or all per tap; Again brings a
  card back three cards later. Practice leaves the schedule alone and writes nothing (agent's
  call).
- **Review** is scheduled: the cards due today across the ticked decks, then new cards up to a
  daily limit (20 by default). Each direction is scheduled on its own, as Anki schedules each card
  type.
- **Answering** (Q&A 8): recall, reveal and grade by default. For short text sides (one line, no
  media) typing can be switched on in the study settings. Tone numbers convert (`cha2` → chá); an
  exact answer suggests Good, a close one (a wrong tone, a one-letter slip) Hard, anything else
  Again; Dan can override. Audio, diagrams, steps and code stay flip-only.
- **Grades:** Again, Hard, Good, Easy, on keys 1 to 4 (agent's call, logged with Q&A 7).
- **Audio** plays when it appears, if the setting is on (Dan liked this in the spike). `tts:` uses
  only voices that run on the device; some browsers' voices send the text to an online service,
  and those are used only if Settings' "Allow online voices" is on (off by default), which About
  explains (agent's call after the builder check, under the browser-only rule).
- **The scheduler** is FSRS via `ts-fsrs`, target retention 90% by default, changeable.
- **The review log** sits beside its deck: `hsk1/chapter-3.txt` → `hsk1/chapter-3.reviews.tsv`.
  One line per event, tab-separated: time (UTC, ISO 8601), key, event (`review` or `rename`),
  direction (`Prompt>Shown,…`, written in full for people reading the log; replay uses only the
  prompt side) or the new key, grade, the typed answer if any. Schedules are
  replayed from the log, so the log is the only progress saved.
- **What a direction's history is tied to** (agent's call after the builder check): the card's key
  and the direction's prompt side. The sides it reveals can change, and sides can be added, without
  any card starting over. Renaming a side in the editor writes a `rename-side` line (old name, new
  name) to the log, as a key change writes `rename`. Renaming a side in a text editor starts the
  directions prompted by it over, and the Library says how many cards' history no longer matches.
- **Whose log counts** (agent's call after the builder check): a committed `.reviews.tsv` is
  read and replayed only when the signed-in token can write to its repo, so a student studying
  Dan's public repo never inherits his schedule. That check happens while signed in, and a log that
  passes it is cached on the device; from then on, signed out or offline (a new tab, the subway),
  Review uses the cached log plus the reviews not yet saved, so Dan's schedule is there without
  signing in (agent's ruling during planning, decided without Dan). Otherwise Review uses a log
  kept on the device only, exportable as `.tsv`. Decks in this app's own repo (`decks/`, the recipes) are never given
  a committed log: their progress stays on the device.
- **Merging:** logs merge by union, duplicates dropped, sorted by time. A commit that finds the
  file changed on GitHub fetches it, merges and tries again; it never overwrites.
- **Saving:** auto save commits at a session's end and at most every 5 minutes; Save commits now;
  the screen shows how many reviews aren't saved yet. Progress exports as the `.tsv` and imports
  from one, merging the same way. Without write access (someone else's repo), the log stays on the
  device, with export. Commit message: `flashcards: 23 reviews of hsk1/chapter-3`.

## The editor, import and export (D5)

- **The editor** opens a deck in a repo the token can write to, or starts one (format, repo,
  folder, file name). Two views: a grid, one row per card, for vocab; a card view with a live
  preview beside each side for long sides. Add, delete and reorder cards and sides; edit the
  settings. Media: paste a URL, or upload an image or audio file, which is committed into the
  deck's folder and linked by a relative path.
- **Checks before saving:** no empty or duplicate keys; every side named in `directions` exists.
- **Save** commits only if the deck is unchanged on GitHub since it was loaded; otherwise the app
  reloads it and shows both versions (Q&A 11). A key change writes a `rename` line to the review
  log in the same commit. Commit message: `flashcards: edit hsk1/chapter-3 (1 added, 2 changed)`.
- **One standard layout** (agent's call): the writer is stable, so writing a deck read from its own
  output changes nothing; the first save of a hand-written deck may tidy its spacing or header
  order once.
- **Import:** native files (table, CSV, TSV, `.xlsx`, a plain spreadsheet, `.md`), Anki plain-text
  exports, and `.apkg` in both the older layout (`collection.anki2` or `collection.anki21`, a JSON
  `media` map) and the newer compressed one (`collection.anki21b`, zstd, a protobuf media map). From
  an `.apkg`: each Anki deck and note type becomes one deck file; fields become sides; card types
  become `directions`; HTML becomes Markdown (`\(…\)` maths becomes `$…$`); media goes into a
  `media/` folder beside the deck; tags are kept. A preview comes first.
- **Export:** any deck, or several, to table `.txt`, CSV, TSV, `.xlsx`, `.md`, Anki text, or
  `.apkg`: one note type with every side as a field, a card type per direction (front: the prompt
  side; back: the sides chosen), CSS for the Hanzi grid, the media and the tags. Each note's Anki ID
  is derived from the deck name and the key, so exporting again updates notes in Anki rather than
  duplicating them. The `.apkg` is written in the older layout, which current Anki imports.

## The site and the architecture (D6)

**Pages:** Study (Review, Practice), Library, Editor, Import / Export, Guide (how decks work, the
four recipes each with "Study this", the photo-to-table prompt, a link to the spec), About (what it
is; only requests to GitHub leave the device, unless online voices are allowed), Settings (new
cards a day, target retention, autoplay, allow online voices, theme).

**Code layout:**

| Folder | Holds | Kind |
|---|---|---|
| `src/format/` | both deck formats: read, write, values, settings | pure |
| `src/render/` | Markdown to cleaned HTML, KaTeX, highlight.js, smiles-drawer, the Hanzi grid, speech | browser |
| `src/study/` | practice sessions, the FSRS queue, the typed-answer check, pinyin tone numbers | pure |
| `src/progress/` | the review log: read, write, merge, replay | pure |
| `src/convert/` | CSV and TSV (`papaparse`), `.xlsx` (`read-excel-file`, `write-excel-file`), Anki text, `.apkg` (`sql.js`, `fflate`, `fzstd`), HTML ⇄ Markdown (`turndown`, `marked`) | pure and WebAssembly |
| `src/github/` | the only network code: the memory-only token, the host check, list, read, commit, the conflict check | network |
| `src/store/` | IndexedDB (`idb`): decks, media, unsaved reviews, settings | browser |
| `src/ui/` | React screens | browser |
| `decks/` | the four recipe decks and their media | data |
| `docs/` | `deck-format.md` (the spec), `architecture.md` (the diagrams) | docs |

**Build and checks:** Vite builds the site, `vite-plugin-pwa` the offline install. Tests: Vitest
for logic, Playwright in a real browser for the study, offline and import flows. Lint: ESLint and
`tsc --noEmit`. The `Makefile` gains `dev`, `build` and `e2e`, and its `test` and `lint` run the
real commands. CI runs the tests, the leak checks, shellcheck, the build and the browser tests, and
on `main` deploys the built app to Pages. The docs are Markdown read on GitHub; there is no Quarto
site.

## Outline

| Phase | Goal | Done means |
|---|---|---|
| 1 | Study app live | Both formats read and written (CSV and TSV included); every kind of side drawn; Practice with typing; a Library of public repos; offline install; the Guide with four recipes and the photo prompt; About; `docs/deck-format.md`; CI and the Pages deploy; live at the Pages URL |
| 2 | Sign-in and spaced repetition | Token sign-in; private repos; Review with FSRS; the review log with auto save, manual save, merging, progress export and import |
| 3 | Spreadsheets and Anki text | `.xlsx` in and out; table ⇄ blocks; Anki text in and out; Import's "study here or save to a repo" |
| 4 | Anki packages | `.apkg` import in both layouts; `.apkg` export with directions, media and tags |
| 5 | Deck editor | Grid and card views; uploads; checks; save-if-unchanged; renames carried into the log |
| 6 | Android app | A Capacitor build of the same site, installed directly, with "cards due" reminders on the phone |

## Scenarios

| ID | Situation | Expected | Phase and task | Proof | Status |
|---|---|---|---|---|---|
| S01 | A table deck with Anki headers, a quoted cell holding a line break and a pipe | every card has every side; the quoted cell keeps both | Phase 1, Task 5 | `src/format/table.test.ts` | planned |
| S02 | A block deck with front matter, a multi-line side, and a value line that starts with a word and a colon | each card's sides are split at declared side names only | Phase 1, Task 6 | `src/format/blocks.test.ts` | planned |
| S03 | Any deck written, then read back | the same deck; writing it again changes nothing | Phase 1, Task 8 | `src/format/roundtrip.test.ts` | planned |
| S04 | A CSV whose first row names the sides, with no `#` lines | a deck named after the file, keyed on the first side | Phase 1, Task 5 | `src/format/table.test.ts` | planned |
| S05 | A file with no side names, or an empty or duplicate key | a clear message with the line; the Library lists the file as skipped, with the reason | Phase 1, Tasks 4, 7 | `src/format/errors.test.ts` | planned |
| S06 | Sides with `tts:`, `[sound:]`, an image, `smiles:`, 1–6 Hanzi, a formula, a code block, and a relative URL | each drawn as its kind; the relative URL resolves against the deck file | Phase 1, Tasks 9, 10, 12, 15 | `src/render/render.test.tsx` | planned |
| S07 | A deck containing `<script>`, an `onerror` attribute, a `javascript:` link and a KaTeX `\href` | nothing runs; the dangerous parts are removed | Phase 1, Tasks 3, 10 | `src/render/sanitize.test.ts` | planned |
| S08 | Practice across two decks, starting from a side only one deck has | that deck's cards start from the named side, the other's from its first side, and the settings say so | Phase 1, Tasks 17, 19 | `src/study/practice.test.ts` | planned |
| S09 | Practice with random start side, Pinyin out of play, reveal one at a time, an Again | sides drawn only from those in play; the Again card returns three cards later | Phase 1, Tasks 17, 19 | `src/study/practice.test.ts` | planned |
| S10 | Typing `cha2` for 茶's Pinyin, then `cha4`, then `tea` | `chá` shown; suggestions Good, Hard, Again; Dan's grade wins | Phase 1, Tasks 16, 19 | `src/study/typing.test.ts` | planned |
| S11 | Adding a public `owner/repo` with a folder | its decks are listed; non-deck files show as skipped; this repo's `decks/` is always there | Phase 1, Tasks 13, 22, 23 | `e2e/library.spec.ts` | planned |
| S12 | The app loaded once, then the network cut | it opens and studies the cached decks, media included | Phase 1, Tasks 14, 22, 25 | `e2e/offline.spec.ts` | planned |
| S13 | Opening the site on an Android phone and an iPhone | it offers to install, and runs from the home screen | Phase 1, Task 25 and phase end | manual check, recorded at phase end | planned |
| S14 | The Guide page | four recipes, each with "Study this"; the photo prompt with a copy button; a link to the spec | Phase 1, Tasks 20, 21, 24 | `e2e/guide.spec.ts` | planned |
| S15 | Every example in `docs/deck-format.md` | each parses as the spec says | Phase 1, Tasks 2, 7 | `src/format/spec-examples.test.ts` | planned |
| S16 | A merge to `main` | CI is green and the Pages URL serves that build | Phase 1, Task 1 and phase end | CI's deploy job; live-URL check at phase end | planned |
| S17 | Signing in with a login and token from a password manager | the token is in memory only: not in any browser storage, URL or log; Forget and closing the tab clear it | Phase 2, Tasks 2, 5 | `src/github/token.test.ts`, `e2e/signin.spec.ts` | planned |
| S18 | Any request to a host other than `api.github.com` while a token is held | refused before it is sent | Phase 2, Task 2 | `src/github/client.test.ts` | planned |
| S19 | A private repo in the Library, with and without a token | with: listed and read; without: "sign in to read this repo" | Phase 2, Tasks 3, 5 | `e2e/private-repo.spec.ts` | planned |
| S20 | Review with 30 cards, two directions each, 20 new a day | due directions first, then new up to 20; each direction scheduled on its own by FSRS | Phase 2, Tasks 12, 13 | `src/study/review.test.ts` | planned |
| S21 | A review graded | one line appended to `<deck>.reviews.tsv` in the documented layout | Phase 2, Tasks 6, 13 | `src/progress/log.test.ts` | planned |
| S22 | Two devices' logs that overlap | the union, duplicates dropped, in time order; replaying it gives the same schedule on both | Phase 2, Tasks 6, 7 | `src/progress/merge.test.ts` | planned |
| S23 | Auto save during a session | commits at the session's end and at most every 5 minutes; Save commits now; the unsaved count is shown | Phase 2, Tasks 11, 13 | `src/progress/save.test.ts` | planned |
| S24 | Saving when the log changed on GitHub since it was loaded | fetch, merge, retry; nothing overwritten | Phase 2, Tasks 4, 10 | `src/github/commit.test.ts`, `src/progress/save.test.ts` | planned |
| S25 | Studying a repo the token can't write to | the log stays on the device; it exports as `.tsv`, and importing one merges | Phase 2, Tasks 8, 10, 14 | `src/progress/save.test.ts`, `src/ui/library/DeckProgress.test.tsx` | planned |
| S26 | A Practice session | nothing written to the log or the schedule | Phase 2, Task 13 | `src/ui/study/Review.test.tsx`, `e2e/review.spec.ts` | planned |
| S27 | GitHub's hourly limit reached without a token | a message with the time it resets | Phase 2, Tasks 2, 5 | `src/github/client.test.ts` | planned |
| S55 | Studying, signed out or without write access, a deck whose repo holds a committed log; then a recipe deck from this app's repo | the committed log is ignored and a device-only log is used; the recipe deck's progress is never committed | Phase 2, Tasks 8, 9, 10 | `src/progress/save.test.ts` | planned |
| S56 | Adding a side to a deck, adding a side to a direction's reveal list, and renaming a side in the editor | every card keeps its history; the editor's rename writes a `rename-side` line | Phase 2, Tasks 7, 14 (log); Phase 5, Tasks 1, 2, 5 (editor) | `src/progress/replay.test.ts`, `src/progress/rename.test.ts` | planned |
| S57 | A deck with two directions that share a prompt side | flagged, not studied | Phase 1, Tasks 4, 7 | `src/format/errors.test.ts` | planned |
| S58 | A deck whose `tags` setting names a side, in each format | each card's tags read from that side, never shown as a side; a table deck also writes `#tags column:N` | Phase 1, Tasks 5, 6, 8 | `src/format/table.test.ts`, `src/format/blocks.test.ts` | planned |
| S59 | `tts:` on a browser whose only Chinese voice is an online one | "no on-device voice" unless "Allow online voices" is on | Phase 1, Tasks 11, 18 | `src/render/speech.test.ts` | planned |
| S28 | An `.xlsx` with cards on sheet 1 and settings on sheet 2 | the same deck as its table form | Phase 3, Tasks 1, 9 | `src/convert/xlsx.test.ts` | planned |
| S29 | A deck exported to `.xlsx`, CSV and TSV, then imported | the same deck; the CSV and TSV start with the UTF-8 mark | Phase 3, Tasks 1, 2, 8, 9 | `src/convert/xlsx.test.ts`, `src/convert/csv.test.ts` | planned |
| S30 | A deck converted table → blocks → table | the same deck | Phase 3, Tasks 3, 8 | `src/convert/convert.test.ts` | planned |
| S31 | Anki's plain-text export imported; a deck exported as Anki text | the deck read correctly; Anki imports the export (the app's own headers kept or left out, per what Anki accepts) | Phase 3, Tasks 4, 5, 8, 10 | `src/convert/anki-text.test.ts`; manual check in Anki | planned |
| S32 | Importing a file | a preview; then study on this device only, or save to a repo, which commits it | Phase 3, Tasks 6, 7 | `e2e/import.spec.ts` | planned |
| S33 | An `.apkg` in the older layout with two decks, two note types, media and tags | one deck file per deck and note type; fields → sides; card types → directions; HTML → Markdown; media in `media/`; tags kept | Phase 4, Tasks 2, 3, 5, 8 | `src/convert/apkg-read.test.ts` | planned |
| S34 | The same content in the newer compressed layout | the same result | Phase 4, Tasks 1, 2, 3, 5, 8 | `src/convert/apkg-read.test.ts` | planned |
| S35 | A deck exported to `.apkg`, then imported into Anki, then exported again and imported again | one note per card with every side; a card type per direction; media and tags present; the second import updates instead of duplicating | Phase 4, Tasks 6, 9, 10 | `src/convert/apkg-write.test.ts`; manual check in Anki | planned |
| S36 | An `.apkg` with cloze notes | imported as text with the cloze markup kept | Phase 4, Tasks 4, 5 | `src/convert/apkg-read.test.ts` | planned |
| S37 | A deck exported to `.apkg`, then imported here | sides, directions, tags and media kept | Phase 4, Tasks 6, 9 | `src/convert/apkg-roundtrip.test.ts` | planned |
| S38 | Editing in the grid and the card view | the same deck either way; previews update as you type | Phase 5, Tasks 3, 6 | `e2e/editor.spec.ts` | planned |
| S39 | Saving with an empty key, a duplicate key, or a direction naming a missing side | the save is refused with the reason | Phase 5, Tasks 1, 5, 6 | `src/format/validate.test.ts` | planned |
| S40 | Saving a deck that changed on GitHub since it was loaded | not saved; the app reloads it and shows both versions | Phase 5, Tasks 5, 7 | `src/github/commit.test.ts`, `e2e/editor.spec.ts` | planned |
| S41 | Changing a card's key in the editor | the deck and a `rename` line in the log go in one commit; the card keeps its history | Phase 5, Tasks 2, 5 | `src/progress/rename.test.ts` | planned |
| S42 | Uploading an image to a card | the file is committed beside the deck and linked by a relative path | Phase 5, Tasks 4, 5, 7 | `e2e/editor.spec.ts` | planned |
| S43 | Starting a new deck | format, repo, folder and file name chosen; the deck committed | Phase 5, Tasks 3, 5, 8 | `e2e/editor.spec.ts` | planned |
| S44 | Saving a hand-written deck twice | the first save may tidy it; the second changes only what was edited | Phase 5, Task 1 | `src/format/roundtrip.test.ts` | planned |
| S45 | The Android build installed directly on a phone | it studies offline like the web app | Phase 6, Tasks 1, 2, 6 | manual check, recorded at phase end | planned |
| S46 | Cards due at the time set for reminders | a notification on the phone: "N cards due" | Phase 6, Tasks 3, 4, 5, 6 | `src/android/reminders.test.ts`; manual check | planned |

### Later

| ID | Situation | Expected | Kind | Why it waits |
|---|---|---|---|---|
| S47 | An iOS app from the same code | installs from the App Store | optional | Q&A 10 kept it for later; the Apple fee ($99 a year) is spending money, Dan's call |
| S48 | Multiple choice: pick 1 of 4 | wrong options drawn from the same side of other cards | optional | Q&A 8 chose flip or type |
| S49 | Recording a pronunciation in the editor | the recording committed beside the deck | optional | D5: the microphone adds permissions and a recorder UI |
| S50 | Anki's review history arriving with an `.apkg` | the log starts with Anki's reviews | optional | D4: the review log's own format comes first |
| S51 | Two learners writing to one deck repo | a log per learner | optional | D4: one learner (Dan) first |
| S52 | A "what does it print?" card running its own Python or R in the browser (Pyodide, webR) | the output checked against the answer | optional | D6: an idea under the browser-only rule, not asked for |
| S53 | A Play Store listing | the Android app found in the store | optional | Q&A 10: direct install first; the $25 fee is spending money, Dan's call |
| S54 | "Cards due" reminders in the web app | a notification from the site | end | needs a push server, which the no-server rule forbids; Android (S46) covers it |

## Open items and risks

- **Anki and unknown header lines:** the Anki manual doesn't say what its text import does with
  `#key`, `#tts` or `#directions`. Phase 3 tests it in Anki; if Anki refuses them, Anki-text export
  leaves them out (S31).
- **Decks that came from Anki** get new Anki IDs here, since decks carry no IDs (Q&A 7). Sent back
  to the same Anki collection, they duplicate once; later exports update them (D5).
- **The newer `.apkg` layout** (zstd, protobuf media map) is checked against a real export from
  current Anki at Phase 4's start.
- **Phones clearing web storage:** iOS may clear a site's storage after days without use. Committed
  progress is safe; unsaved reviews are at risk, so the app shows the unsaved count and saves often.
- **Cross-site media:** images and audio from other sites display without special headers, but
  cached copies for offline use are opaque and count fully against storage; the app caches only
  media the decks name.
- **Speech:** `tts:` needs a voice for the language on the device; without one the app says so.
- **No framing protection:** a `<meta>` policy can't stop other sites framing the app. Low risk:
  the token is never stored.
- **Phase 1 is the largest phase** (Q&A 12); its plan uses small tasks.

## Revisions

- 2026-11-30: a large project in phases, public, the app live on Pages, a GitHub repo the agent may
  create, fully vibed (`6c19e38`, `93f667e`, `e07c356` for the Q&A page as it stands).
- 2026-11-30: two deck formats, both imported and exported (`93f667e`).
- 2026-11-30: photos become decks through a prompt on the Guide (`26dd8a6`).
- 2026-11-30: decks come from one or more GitHub repos (`5d72c34`).
- 2026-11-30: private repos through a token the app asks for, kept in Dan's password manager
  (`3dfc040`, `78e179c`).
- 2026-11-30: media by any URL, plus `tts:` and text-drawn sides (`78e179c`).
- 2026-11-30: full spaced repetition, progress committed beside each deck (`25565ae`).
- 2026-11-30: a key side identifies each card (`f66693a`).
- 2026-11-30: flip, or type short sides (`625aef2`).
- 2026-11-30: `.apkg` both ways (`915a4e0`); directions chosen at export (`a4f6bf1`).
- 2026-11-30: web app now, Android app later (`a4f6bf1`).
- 2026-11-30: a full deck editor (`9071b8a`).
- 2026-11-30: four recipes in Phase 1 (`f853287`).
- 2026-11-30: TypeScript + React + Vite (`2dc3b62`).
- 2026-11-30: design sections 1–6 approved, with `.xlsx`, spreadsheet export and a format spec
  (`72f9bc5`) and the browser-only rule (`e07c356`).
