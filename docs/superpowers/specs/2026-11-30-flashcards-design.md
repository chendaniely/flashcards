# flashcards: design spec

**Status:** spec approved 2026-11-30 · Phase 1 merged c49a840 2026-12-01 · Phase 2 merged 975a5f7 2026-12-04 ·
Phase 3 merged 38e8ab8 2026-12-14 · Phase 4 in progress on `phase-4` · Phase 5 planned · Phase 6 planned · Phase 7 planned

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
  Security Policy goes in a `<meta>` tag (D3, D6). Its sources name the app's own path (the Pages
  URL above, from Vite's `base`), not `'self'`, which on github.io covers every Pages site on the
  account. `base-uri` and `frame-src` are `'none'`. `style-src` is split, and style attributes come
  only from the app's own code: deck HTML is cleaned of them, and of every class but the app's own
  drawing's (`hljs…`, `name_`, `language-…`, `math-display`), of `aria-live` and its kin, of every
  role but `img`, `math`, `presentation` and `none`, of `tabindex` but `-1`, of the colours, fonts,
  sizes and backgrounds of old HTML (`color`, `bgcolor`, `face`, `size`, `background`, and `border`
  but on a table), of MathML's `mathcolor`, `mathbackground` and `mathsize`, and of the attributes
  that name another element by id (the ARIA references, `aria-labeledby` too, a misspelling Chromium
  follows, a label's `for`, a cell's `headers` and `commandfor`); a `<details>` fold
  shows as plain blocks, its summary first, nothing folded. So no deck HTML sets a widget, landmark
  or notice `role`, a Tab stop ahead of the app's, a colour or background from old HTML, or a
  reference to the app's elements (council security F5; the Phase 2 end council's security F4; the
  wave 4a reviews; Phase 2 Q&A R26, decided without Dan). What stays: a deck's own links, and media with `controls`, keep their roles and
  Tab stops, in the card's order; `<progress>` and `<meter>` keep theirs; a deck's own `<nav>`,
  `<main>`, `<aside>`, labelled `<section>` and `<search>` elements are still landmarks, inside the
  card, beside the app's (wave 4a's re-review, N1); and a picture in a deck can still look like
  anything. KaTeX's output goes in after the cleaning (agent's ruling after the
  kickoff council, decided without Dan). Two more allowances,
  each a planning call: `worker-src blob:` for the spreadsheet code's workers (built in Phase 3, Task 9), and
  `'wasm-unsafe-eval'` so `sql.js` can compile, never `'unsafe-eval'` (Phase 4).
- **All computing in the browser** (D6). Anything plain JavaScript can't do uses a WebAssembly
  build (`sql.js` for SQLite), never a server, in every phase including Android.
- **Fully vibed** (setup answer 5): the agent rules on conflicts, logging each as "decided without
  Dan", and merges a phase PR once CI is green and the phase end is done. Never-relaxed stops stay
  Dan's.
- **GitHub's API limits:** 60 requests an hour per device without a token, 5,000 with one. The app
  never takes an answer from the browser's cache without asking GitHub (`no-cache`), so a read is
  never a minute behind; an unchanged answer (a 304) still counts toward the 60 (the Phase 2 end
  council's reliability 2; Phase 2 Q&A R29, decided without Dan).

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
inserted as raw HTML: Markdown is rendered, then cleaned (D3). A Markdown value longer than 20,000
characters, or nested more than 50 levels deep (leading indentation at two spaces a level, quote
and list markers, `{` braces anywhere), shows as plain text with the reason, as does one that fails
to draw (phase 1 end council, reliability 1 and 2). A Markdown value with more than 500 formulas
draws the first 500 with KaTeX and shows the rest as their TeX, with the reason. A `smiles:` value over 400 characters, or over
20 ring-closure digits in a molecule (60 in a whole reaction), shows as text with the reason.

### The table format

`.txt`, `.tsv` or `.csv`: one card per line, Anki's own header lines (`#separator`, `#html`,
`#deck`, `#columns`, `#tags column`) plus the app's (`#key`, `#tts`, `#directions`). Cells may be
double-quoted to hold the separator or line breaks, with `""` for a quote, as in Anki's text
import. A file with no `#` lines whose first row names the sides also reads as a deck, named after
the file. Its first row must name at least two sides: a first row naming one (a `LICENSE.txt`, or
a sentence with no tab, `|`, `,` or `;` above a pasted deck) is refused at that line; a paste shows
the message, which says to paste only the deck, and a refresh lists the file as skipped with it. Pasted text holding exactly one code block, as an AI chat's
answer with a sentence, a `---` rule or a heading around it does, is read from inside that block,
and the page says so; text whose first line starts a deck (front matter, or a header line) is read
whole (phase 1 end council, goal F1).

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

A value line that would read as a declared side name and a colon, or as `---`, is written with a
leading backslash (`\Conditions:`, `\---`), and the reader removes it. Every path that writes a
deck (export, convert, the editor) checks that the text reads back as the same deck before saving
(agent's ruling after the kickoff council, decided without Dan).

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
| `key` | the side, or sides, that identify a card (Q&A 7; several sides: below) | the first side |
| `tts` | the language `tts:` values are spoken in, e.g. `zh-CN` | none |
| `directions` | the prompt side and the sides it reveals, one per direction; used by Review, and preselected in Anki export's picker (Q&A 9a, D4) | first side → the rest |
| `tags` | the name of the side that holds each card's tags, space-separated, as Anki writes them; that side is metadata, never studied or shown as a side; a table deck also writes Anki's `#tags column:N` for it | none |

Keys must be non-empty and unique within a deck. A key may name several sides
(`#key:Hanzi,Pinyin`), joined into one key, so homographs such as 行 xíng and 行 háng are two
cards; the HSK recipe and the photo prompt key this way. A key that names a side twice reads as
written, so a card keeps its progress; one that names a side more than twice is read with it once,
and a warning says so (agent's ruling in Phase 3's Task 6, from its review's S-I5 and re-review's
N1, decided without Dan). No two directions may share both a prompt
side and a first revealed side. A deck that breaks either rule is flagged, with the line, but still
studied in Practice; Review leaves out only the cards with an empty or repeated key, or the clashing
directions, and says which (agent's ruling after the kickoff council, decided without Dan).
(Agent's call after the builder check: tags are per card and live in a named side, so both formats
carry them the same way and an `.apkg` round trip keeps them.)
Which sides can be typed is chosen in the study settings, not the file (Q&A 8; agent's call, D2).

### Spreadsheets

CSV and TSV are the table format with a comma or a tab as the separator; the app writes a UTF-8
byte-order mark so Excel shows Hanzi correctly. An `.xlsx` holds the cards on its first sheet (the
first not named `settings`), side names as the header row, and the settings on a sheet named
`settings`, one setting a row: its name, then its value. One table reader reads them all, and takes what spreadsheet programs write: a
`.csv` separated by `;`, `#` lines padded with trailing separators, and empty rows, which it skips
(agent's ruling after the kickoff council, decided without Dan). Import reads at most a 10 MB file,
a workbook whose parts unzip to 50 MB, a sheet using 50,000 rows and 64 columns, a text file of
50,000 lines, a deck of 64 sides, a deck or side name of 200 characters, and a workbook whose cells hold 10 million characters of text in all
(one string shown in many cells counted in each), each checked before any card is built, so a phone holds what
it reads (S71; agent's rulings at Phase 3's start, from its start council's reliability 1–3 and
security F7, and R14 at its end, decided without Dan). The total of side names times cards isn't capped
yet: carried to Phase 4's start. It never reads a review log (`*.reviews.tsv`) as a deck (the
start council's goal fit 12).
A deck kept from a file is named after the file, and Export names a file after its deck's own, so
a deck exported, edited in a spreadsheet and imported again keeps its progress (agent's ruling at
Phase 3's start, goal fit 6 and 7); an Anki text file of several decks, which one file name can't
name, keeps each after its own Anki deck (agent's ruling R11 at Phase 3's end, decided without
Dan). A workbook is read only through Import: in a deck repo it is listed as skipped, saying what
to do, and decks in repos stay plain text (S70; Dan, phase 3 Q&A item 2); a `.xls`, `.xlsm`, `.ods`
or `.numbers` file there is skipped the same way, saying to save it as `.xlsx` or CSV UTF-8 first
(agent's call in Phase 3's Task 8a).

### The spec

`docs/deck-format.md`, versioned, states every rule above with an example, and is what scripts in
R, Python or anything else write to (D1). Tests read every example in it and check it parses:
`src/format/spec-examples.test.ts` the decks, and `src/progress/log.test.ts` the review log's,
which it also writes back.

## Deck repos, tokens and security (D3)

- **The Library** lists deck repos, each `owner/repo` with an optional branch and folder, as many
  as wanted. This repo's `decks/` folder is always listed. Every file that parses as a deck is a
  deck; other files (a `README.md`) are skipped, and the skip is shown with its reason. An Excel
  workbook (`.xlsx`) is listed as skipped, unread, saying to save it as CSV UTF-8, or to download its
  deck file from Import / Export and commit that: decks in repos stay plain text, and a refresh
  never parses a spreadsheet (S70; Dan, [phase 3 Q&A](../plans/2026-11-30-flashcards-phase-3-qa.md)
  item 2). A `.xls`, `.xlsm`, `.ods` or `.numbers` file is listed as skipped the same way, saying to
  save it as `.xlsx` or CSV UTF-8 first (agent's call in Phase 3's Task 8a). From
  Phase 1, "Paste a deck to study on this device" takes a deck's text, such as the photo prompt's
  answer, checks it as it would a file, and keeps it on the device (agent's ruling after the kickoff
  council, decided without Dan), each paste under its own name: the deck's, else `pasted-N`, so a
  second paste never replaces the first (phase 1 end council, goal F8). A whole repo (no folder)
  whose refresh would newly read more than 10 MB of deck files reads none of them. Only files not
  yet on the device count, each 2 MB or less and not already found not to be a deck. The Library
  says how many files and MB, suggests adding a folder instead, and offers "Read them all"; a
  folder never asks. This is the bound on memory, since the app loads every deck at each start
  (agent's ruling at Phase 2's start, from the phase 1 end council's reliability 7 and the start
  council's simplicity 5, decided without Dan;
  [phase 2 Q&A](../plans/2026-11-30-flashcards-phase-2-qa.md) R14).
- **Offline:** the app shell installs with the page (service worker). Decks, the media beside them
  and progress are kept in IndexedDB. Refresh fetches decks only; relative media is fetched the
  first time a card shows it, then kept for offline use. A full refresh that wrote or deleted a deck
  then deletes the repo's kept media that no deck on the device names, on every branch, so old
  copies of changed files don't pile up. A partial, limited or stopped refresh deletes none, and a
  file kept under no SHA stays (agent's ruling at Phase 2's start, from the phase 1 end council's
  reliability 6, decided without Dan; phase 2 Q&A R15). When GitHub's hourly limit stops a refresh,
  the Library says when it can resume. So studying needs no network once a deck's media has been
  shown. Media at a full URL works offline only once shown (images) or not at all (audio), and the
  Guide and About say so (agent's ruling after the kickoff council, decided without Dan).
- **Media** (agent's ruling after the kickoff council, decided without Dan): one allowlist
  everywhere, PNG, JPEG, GIF, WebP, SVG, MP3, M4A, Ogg and WAV, checked by content and always
  stored with its type. An SVG is shown from a `data:` URL in an `<img>`, never as a `blob:`
  document in the app's origin. Stored media is keyed by repo, branch, path and blob sha, so one
  repo's deck can't fill another repo's media.
- **Import** opens a file from the device (a spreadsheet, an `.apkg`, a deck file): study it on
  this device only, or save it to a deck repo, which commits it (from Phase 7, which brings the
  token; until then it is studied on this device, or downloaded as a deck file, "Download for your
  repo", to commit by hand). Replacing the deck a file was exported from, on the device or from a
  repo, waits for the learner's Replace, keeps the deck's progress card by card on its key, and says
  first what won't match; one import is kept whole or not at all (agent's ruling at Phase 3's start,
  from its start council's reliability 4–6 and goal fit 7, decided without Dan). That deck is, in
  order: the deck kept on this device under the path the import would be kept under; else the one
  deck, on the device or from a repo, whose file has the import's folded stem and whose deck has its
  name; else the one with its deck name whose folded stem is the import's without a copy's number
  (`lesson-01-2`, `lesson-01 (1)`). So a blocks deck back as `.txt`, a typed paste name back folded,
  and a file numbered by Export or a browser each find theirs, while a deck name alone never matches,
  so decks made from one template stay apart under their own file names. A deck found at the third step
  may be another deck made from the same template, so the question and the download's note say how it
  was found, and that a different deck needs its own deck name. When two or more decks match at a step, none is chosen,
  the import is kept new, and a sentence names them and says what tells them apart (only the others'
  deck names can), as "Download for your repo" does. An import with media of its own matches only at
  its path, and two imported decks bound for one deck are refused (agent's ruling R13 at Phase 3's
  end, from its final review's P-I3, its end council's goal fit 1 and reliability 4, and the fix
  wave's review, decided without Dan; [phase 3 Q&A](../plans/2026-11-30-flashcards-phase-3-qa.md)).
- **Until Phase 7** (Dan, [phase 2 Q&A](../plans/2026-11-30-flashcards-phase-2-qa.md) item 3: build
  the app now, and the token work at the very end): the app has no sign-in and holds
  no token. It reads public repos only, as Phase 1 does; Dan makes his deck repos public, or waits
  for Phase 7 to read private ones. Progress is kept on the device and saved to a repo by export: the
  learner downloads a deck's review log and commits it by hand. Phase 7 brings everything below that
  needs the token: sign-in, private repos, and committing progress and decks.
- **The token** (Phase 7): a fine-grained personal access token with "Contents: read and write" on the deck
  repos Dan picks (Q&A 4, 6). The sign-in page and the Guide tell the learner to limit it to the deck
  repos, with the Contents permission only and a short expiry, so a stolen token reaches only those
  repos (Dan, phase 2 Q&A item 2). A fine-grained token covers one owner, and Dan's deck repos are all
  under his own account: one token, one sign-in (Q&A B3). A repo under another owner (a course
  organisation) can be studied if public, its progress kept on the device. Tokens are held keyed by
  owner inside the app, so more owners can be added later as a sign-in change only. The app asks for it in a sign-in form a password manager can fill
  (GitHub login, then the token as the password). It is held in memory only: never in
  `localStorage`, `sessionStorage`, IndexedDB, a URL, a log or an error message; cleared when the
  tab closes and by "Forget token". `src/github/` is the only module that makes requests, and with
  a token present it refuses any host but `api.github.com`.
- **Without a token,** public repos are read-only, and progress is kept on the device, queued, and
  committed once signed in (from Phase 7; before it, exported and committed by hand).
- **Hostile decks:** deck text renders as cleaned Markdown (`marked`, then `DOMPurify`), never raw
  HTML; KaTeX runs with `trust: false`; every library is bundled at a pinned version, with no
  runtime CDN; the `<meta>` policy allows scripts only from the site and requests only to GitHub,
  while images and audio may load from any `https` address (Q&A 5). The policy's sources are the
  app's own path, not the whole github.io host, and deck HTML can't carry style attributes,
  classes other than the renderers', live-region attributes, roles other than `img`, `math`,
  `presentation` and `none`, a `tabindex` but `-1`, old HTML's colours, fonts, sizes and
  backgrounds, a `border` but on a table, MathML's colours and size, or references by id (ARIA's,
  and a label's `for`), and its `<details>` folds show as plain blocks (*Constraints*; agent's
  ruling after the kickoff council, decided without Dan; the Phase 2 end council's security F4; the
  wave 4a reviews; Phase 2 Q&A R26). Dependabot
  watches the libraries, waiting 14 days before it proposes a new version; every package its pull
  requests bring in, those versions' own dependencies included, meets CI's check. `make add` lists
  every package a new one brings in, and refuses the change if one was published less than 14 days
  before, has no publish date, comes from anywhere but the npm registry's own tarball for that
  version, or has no integrity hash; CI runs the same check, the base's copy of it, on every pull
  request that changes the lockfile (Phase 3's Task 0; the Phase 2 end council's security F5, the
  Phase 3 start council's F4 and F8; agent's ruling at Phase 3's start, decided without Dan, Phase 3
  Q&A R6). The token, request and sanitising code, with the URL rule the sanitiser
  applies (`resolveUrl` in `src/format/values.ts`; Phase 2 Q&A R22), is reviewed at Tier 1.

## Studying and progress (D4)

- **Practice** is the spike's free mode: tick any decks; start each card from a named side, the
  first side or a random side (a deck without the named side starts from its first side, and the
  settings say so); sides in play; shuffle or deck order; one side or all per tap; Again brings a
  card back three cards later. Practice leaves the schedule alone and writes nothing to the review
  log (agent's call). With no deck in the address, it keeps the choices made on the device and
  opens on them next time, quietly leaving out a deck no longer there (every deck, if none is). A
  start side no ticked deck has, kept or chosen, becomes each deck's first side, and the settings
  show that. An address naming a deck (the Guide's Study this) opens that deck alone and changes
  nothing kept (phase 1 end council, goal F2). Its answers are Again and Got it, on keys 1 and 2, as
  in the spike (council G15): a typed answer that Review would suggest Good or Hard for suggests Got
  it, and anything else Again.
- **Review** is scheduled: the cards due today across the ticked decks, then new cards up to a
  daily limit (20 by default). Each direction is scheduled on its own, as Anki schedules each card
  type. Review keeps its own ticked decks, apart from Practice's: every deck on the device from a repo
  or a paste, and the bundled recipe decks only when no other deck is on the device, whatever their
  history. Unticking a deck leaves it out, kept as Review's list of decks left out, so a deck added
  later joins on its own; the daily new-card limit still caps the load (Dan, [phase 2 Q&A](../plans/2026-11-30-flashcards-phase-2-qa.md)
  item 4, replacing the start council's goal 4 ruling; S69). A recipe the learner ticks while other
  decks are here joins and stays (agent's ruling at Phase 2's end, decided without Dan: the checkbox
  must do something; Q&A R31), and once a choice is kept, unticking every deck leaves none (agent's
  ruling at Task 13's close, decided without Dan; Q&A R4). New cards are dealt in turn across the ticked
  decks, deck by deck, each deck's in order (Dan, item 5), and a card's directions are kept apart in
  the queue (agent's ruling at Phase 2's start, decided without Dan; start council goal 12). Study opens on the mode used last (Review or
  Practice) when the address names none; the Guide's "Study this" still opens Practice (agent's
  ruling at Phase 2's start, decided without Dan; start council goal 9).
- **Answering** (Q&A 8): recall, reveal and grade by default. For short text sides (one line, no
  media) typing can be switched on in the study settings. Tone numbers convert (`cha2` → chá); an
  exact answer suggests Good (any `;`-separated part of the side counts, its words in parentheses
  and a leading "to" optional: `eat` for "to eat"; phase 1 end council, goal F6), a close one (a
  wrong tone, a one-letter slip) Hard, anything else
  Again; Dan can override. Audio, diagrams, steps and code stay flip-only.
- **Grades** in Review: Again, Hard, Good, Easy, on keys 1 to 4 (agent's call, logged with Q&A 7).
- **Audio** plays when it appears, if Settings' autoplay is on (agent's call). `tts:` uses
  voices that run on the device; some browsers' voices send the side's text to the browser's maker
  (for example Google or Apple) to be spoken, and those are used only once allowed (agent's call
  after the builder check, under the browser-only rule). The first time Play finds no on-device
  voice for a side's language while an online one would speak it, the app asks once whether to
  allow online voices, naming what is sent (the side's text) and to whom; yes speaks it, no says no
  on-device voice speaks it and where to change that. The answer is kept in Settings' "Allow online
  voices", undecided until then, where it can be changed; autoplay never asks. About explains it
  (Dan, [phase 1 Q&A](../plans/2026-11-30-flashcards-phase-1-qa.md) item 1).
- **The scheduler** is FSRS via `ts-fsrs`, target retention 90% by default, changeable.
- **The review log** sits beside its deck: `hsk1/chapter-3.txt` → `hsk1/chapter-3.reviews.tsv`.
  A log saved under another name (`chapter-3.reviews (1).tsv`, as a browser names a second
  download) is read as neither a deck nor a log: the Library lists it as skipped, with the name to
  give it, and a deck's Export says to commit its file under exactly that name (the Phase 2 end
  council's goal fit 4). One line per event, tab-separated: time (UTC, ISO 8601), key, event (`review`, `rename` or
  `rename-side`), direction (`Prompt>Shown,…`, written in full for people reading the log; replay
  uses only the prompt side and the first shown side) or the new key, grade, the typed answer if
  any. A `rename-side` line has an empty key, then the old and new side names; a tab, a line break
  or a backslash inside a field is escaped (`\t`, `\n`, `\\`). `docs/deck-format.md` gives the
  layout in full. A field whose first character other than white space is `=`, `+`, `-`, `@` or
  `"` is written with a backslash before it, so a spreadsheet shows it as text, and readers drop
  that backslash at the start of a field only (agent's ruling at Phase 2's start, decided without
  Dan; start council security 13; `"`, the white space and the start-only drop added at Task 6's
  close, decided without Dan, as a spreadsheet drops a leading `"` before it looks). A review the
  device dates at or before its direction's last one (a clock set back) counts, and is logged,
  1 ms after that one, so a replay of the log puts it where it was graded (Q&A R13). Schedules
  are replayed from the log, so the log is the only progress saved. Two decks whose logs would share
  a path (`ch3.txt` and `ch3.md` both give `ch3.reviews.tsv`) are flagged, and Review studies
  neither until one is renamed (agent's ruling after the kickoff council, decided without Dan).
- **What a direction's history is tied to:** the card's key, the direction's prompt side and its
  first revealed side, so Hanzi→Pinyin and Hanzi→English are scheduled on their own; two directions
  may not share both (agent's ruling after the kickoff council, decided without Dan; it revises
  the builder check's B2, which tied history to the prompt side alone). Revealed sides after the
  first can change, and sides can be added, without any card starting over; changing the first
  revealed side starts that direction over. Renaming a side in the editor writes a `rename-side`
  line (old name, new name) to the log, as a key change writes `rename` (agent's call after the
  builder check). Renaming a side in a text editor starts over the directions that prompt with it
  or reveal it first, and the Library says how many cards' history no longer matches. After a
  `rename` or `rename-side`, a review logged under the old name joins the new one until a rename
  gives the old name to another card (an old side name, until a `rename-side` onto that name); a
  rename from an old name moves no history, and from then on the old name means the rename's new
  name (`docs/deck-format.md`; agent's ruling at Task 7's review, decided without Dan); a
  card added by hand under the old name shares that history
  until then; the names still aliased count as names with history, which the editor won't rename a
  card onto (agent's ruling at Phase 2's start, decided without Dan; start council reliability 5) or
  add a new card under (Phase 5's editor; agent's ruling at Task 7's close, decided without Dan).
- **Whose log counts** (agent's call after the builder check): a committed `.reviews.tsv` is
  read and replayed only when the signed-in token can write to its repo, so a student studying
  Dan's public repo never inherits his schedule. That check happens while signed in, and a log that
  passes it is cached on the device; from then on, signed out or offline (a new tab, the subway),
  Review uses the cached log plus the reviews not yet saved, so Dan's schedule is there without
  signing in (agent's ruling during planning, decided without Dan). Otherwise Review uses a log
  kept on the device only, exportable as `.tsv`. Decks in this app's own repo (`decks/`, the recipes) are never given
  a committed log: their progress stays on the device. **Before Phase 7**, with no sign-in, the app
  can't tell whose repo it is, so each repo in the Library has its own answer, "This repo's
  progress is mine", unticked until the learner ticks it (this app's own repo never offers it).
  Only for a repo ticked so does the app read its committed logs (public repos need no token), when
  it is ticked, on every refresh of it and as Review starts, and cache them on the device with their unreadable lines
  named; Review then uses the cached log plus the reviews kept on the device. Unticking forgets the
  logs cached for it, so none counts, or exports as the learner's, once the answer is no. Every other repo's
  committed log is never read, so a student studying Dan's public repo never inherits his schedule
  unless the student says the repo is theirs. A fork carries its parent's logs, so ticking a repo
  GitHub reports as a fork warns, "This repo is a fork of owner/repo; its review logs may be that
  owner's.", and keeps the tick (Phase 2 Q&A R18), until logs are kept per learner (S51, which
  Phase 7's end re-reads). Phase 7 confirms the answer with the signed-in check
  above before it commits, and never gives or replaces it (agent's ruling at Phase 2's start,
  decided without Dan; Phase 2 listing run, S55). A committed log with lines the app can't read still counts: Review uses the readable
  lines and the Library names the others (start council reliability 3): the first 100 by line, then
  how many more, each quoting at most 40 characters of the field. A committed log over 10 MB isn't
  read at all: the Library names it as too large and keeps the copy it read before (Phase 2 Q&A
  R17: a log is about 60 bytes a review, so 10 MB is years of daily study for one deck).
- **Merging:** logs merge by union, duplicates dropped, sorted by time. A commit that finds the
  file changed on GitHub fetches it, merges and tries again; it never overwrites.
- **Saving** (Phase 7): auto save commits at a session's end and at most every 5 minutes; Save commits now;
  the screen shows how many reviews aren't saved yet. Progress exports as the `.tsv` and imports
  from one, merging the same way. Without write access (someone else's repo), the log stays on the
  device, with export. Commit message: `flashcards: 23 reviews of hsk1/chapter-3`.
- **Saving before Phase 7:** every grade is kept on the device before the card moves on, and the
  screen says how many reviews are kept on the device only, never "saved": "In the repo's log" for
  a deck of a repo ticked as the learner's whose reviews its committed log already holds, else "N
  reviews kept on this device", with how to export them (start council goal 1). A deck's Export
  downloads its log (for a repo ticked as the learner's, the Library always says when the app last
  checked the repo's log, to within the hour (a check that finds the log unchanged within an hour of
  the one kept isn't written: the record holds the whole log; Phase 2 Q&A R32, decided without
  Dan), or that it never read it, and the Export reads it again first; the file is
  named as the one to commit beside the deck, replacing the one there, only while the app has read
  that log and its last check found no newer one; when a check sees a newer log it couldn't read, it
  says when the log was last read and warns that the file may leave out what the repo's log holds;
  when any refresh (the Library's, Review's or an Export's) can't reach GitHub to check it, the
  Export and the Library say the log wasn't checked since its last check, and no longer name the
  file as the one to commit until a check succeeds; the Export warns from its own refresh's answer
  too, so a store that couldn't keep the mark still warns. Why the copy may not be current is kept
  on the device, so a reload of the app keeps it: Phase 2 Q&A R20 and R30, decided without Dan; the
  Phase 2 end council's simplicity 1; the wave 4a standards review's I1); a deck's Import, which every deck has, history on the device or not (the
  Phase 2 end council's goal fit 3), merges a log into the deck by union, and from a progress file takes only that deck's lines, naming
  the rest as Settings' to import. Settings' "Export
  progress" downloads one progress file holding every deck's progress the device keeps, each deck's
  log lines after a `#deck` line naming it, and its "Import progress" reads one back, merging the
  same way (`docs/deck-format.md` gives the layout; agent's ruling at Phase 2's start, decided
  without Dan; start council reliability 4). Either import says, at its line, a `#deck` line naming
  no deck id the app makes, and that the section under it was skipped, never as a line it
  couldn't read (Task 14's review, spec I3). An import reads no progress file over 50 MB and no
  deck's own log over 10 MB, and keeps none of a deck's reviews from a file when they would make
  that deck's log over 10 MB, naming each (Phase 2 Q&A R19, decided without Dan). A progress file
  is bounded too: a `local:` id names a deck only as the app names one (`localDeckId`'s rule: at
  most 1,000 characters, no `\`, C0 or C1 control character, mark that turns the text's direction,
  or empty, `.` or `..` folder, which a paste's typed file name is held to as well), one import adds at most 1,000 decks the device doesn't have,
  naming the rest as skipped, and the Library lists at most 1,000 decks' progress left behind, saying
  so, while Settings' Export progress saves every deck's (the Phase 2 end council's security F1;
  Phase 2 Q&A R27 and R28, decided without Dan).
  The app never
  writes a log back without a line it can't read: the Export of a deck whose committed log has such
  lines is refused, naming them, until they are fixed, and so is the Export of a deck whose
  committed log is over 10 MB, until it is smaller: the learner commits that file in its place
  (agent's ruling at Phase 2's start, decided without Dan; start council reliability 3; Task 9's
  re-review, N5).
- **Public repos** (Phase 7): progress committed to a public repo is public (Q&A 6). Before the first log
  commit to a public repo, the app asks once for that repo: commit the log, or keep it on this
  device. It remembers the answer, and About says so (agent's ruling after the kickoff council,
  decided without Dan).

## The editor, import and export (D5)

- **Until Phase 7** (Dan, phase 2 Q&A item 3), the editor works without a token: it saves to the
  device and downloads the file for the learner to commit by hand; committing to GitHub, and the
  save-if-unchanged check below, come with Phase 7 (Phase 5's start council plans the details).
- **The editor** opens a deck in a repo the token can write to, or starts one (format, repo,
  folder, file name). Two views: a grid, one row per card, for vocab; a card view with a live
  preview beside each side for long sides. Add, delete and reorder cards and sides; edit the
  settings. Media: paste a URL, or upload an image or audio file, which is committed into the
  deck's folder and linked by a relative path.
- **Checks before saving:** no empty or duplicate keys; every side named in `directions` exists;
  the written text reads back as the same deck (*Deck files*).
- **Save** commits only if the deck is unchanged on GitHub since it was loaded; otherwise the app
  reloads it and shows both versions (Q&A 11). That view offers "Use GitHub's version" and keeps
  the user's text visible to copy; it has no "Keep mine" that would overwrite GitHub's version,
  which waits on the Later list (S62) (agent's ruling after the kickoff council, decided without
  Dan). A key change writes a `rename` line to the review log in the same commit. Commit message:
  `flashcards: edit hsk1/chapter-3 (1 added, 2 changed)`.
- **One standard layout** (agent's call): the writer is stable, so writing a deck read from its own
  output changes nothing; the first save of a hand-written deck may tidy its spacing or header
  order once.
- **Import:** native files (table, CSV, TSV, `.xlsx`, a plain spreadsheet, `.md`), Anki plain-text
  exports, and `.apkg` in both the older layout (`collection.anki2` or `collection.anki21`, a JSON
  `media` map) and the newer compressed one (`collection.anki21b`, zstd, a protobuf media map). From
  an `.apkg`: each Anki deck and note type becomes one deck file; fields become sides; card types
  become `directions`; HTML becomes Markdown (`\(…\)` maths becomes `$…$`); media goes into a
  `media/` folder beside the deck; tags are kept. A preview comes first. A text file is read as
  Anki's text only when its `#` lines are all headers Anki or the app's Anki export writes, in
  Anki's shape: `#separator:tab` (spelled so) with `#html:true` and `#columns`, as the app's Anki
  export writes; or no `#columns`, with `#separator:tab` and an `#html:` line, as Anki's own export
  writes, or with one of Anki's column headers. Any other is a deck file, and one that says
  `#html:true` is read as Markdown, with a warning saying so (agent's rulings in Phase 3's Task 6,
  from Task 5a's review and Task 6's, decided without Dan).
- **Export:** any deck, or several, to table `.txt`, CSV, TSV, `.xlsx`, `.md`, Anki text, or
  `.apkg`: one note type with every side as a field, a card type per direction (front: the prompt
  side; back: the sides chosen), CSS for the Hanzi grid, the media and the tags. Each note's Anki ID
  is derived from the deck name and the key, so exporting again updates notes in Anki rather than
  duplicating them. The `.apkg` is written in the older layout, which current Anki imports. The
  Export page has a direction picker, preselected from the deck's `directions` and used for that
  export only, so Review's schedule is untouched; the preview lists the card types it will make
  (agent's ruling after the kickoff council, decided without Dan).

## The site and the architecture (D6)

**Pages:** Study (Review, Practice), Library, Editor, Import / Export, Guide (how decks work; Review,
and until Phase 7 both ways to keep progress, Settings' one progress file moved between devices and
imported there, and a deck's Export committed by hand beside the deck under exactly its log's name,
saying that writing to GitHub needs the token Phase 7 brings (Dan, phase 2 Q&A item 6); the
four recipes each with "Study this", "Make a deck in a spreadsheet" (agent's ruling R2 at Phase 3's
start, decided without Dan), the photo-to-table prompt, a link to the spec), About (what it
is; what leaves the device: the app's own requests go only to GitHub, media a deck names by a full
URL loads from that address, and online voices are used only once allowed; what works offline; that
progress in a public repo is public), Settings (new cards a day, target retention, autoplay, allow
online voices, theme; the storage the app uses; Export progress and Import progress, every deck's
progress in one file, from Phase 2), and, from Phase 7, Sign in.

**Code layout:**

| Folder | Holds | Kind |
|---|---|---|
| `src/format/` | both deck formats: read, write, values, settings; the one table reader (`readRows`, `deckFromRows`) | pure |
| `src/render/` | Markdown to cleaned HTML, KaTeX, highlight.js, smiles-drawer, the Hanzi grid, speech | browser |
| `src/study/` | practice sessions, the FSRS queue, the typed-answer check, pinyin tone numbers | pure |
| `src/progress/` | the review log: read, write, merge, replay | pure |
| `src/convert/` | CSV and TSV, `.xlsx` (`read-excel-file`, `write-excel-file`), Anki text, `.apkg` (`sql.js`, `fflate`, `fzstd`), HTML ⇄ Markdown (`turndown`, `marked`). Spreadsheets and Anki text read through `src/format`'s `readRows` and `deckFromRows`; there is no `papaparse` (agent's ruling after the kickoff council, decided without Dan) | pure and WebAssembly |
| `src/github/` | the only network code: list and read (Phase 1); the memory-only token, the host check, commit and the conflict check (Phase 7) | network |
| `src/store/` | IndexedDB (`idb`): decks, media, settings, reviews kept on the device, cached logs, each repo's 'mine' answer | browser |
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
| 1 | Study app live | Both formats read (CSV and TSV included), and their writer built, used from Phase 3; every kind of side drawn; Practice with typing; a Library of public repos, with "Paste a deck to study on this device" (agent's ruling after the kickoff council, decided without Dan); offline install; the Guide with four recipes and the photo prompt; About; `docs/deck-format.md`; CI and the Pages deploy; live at the Pages URL |
| 2 | Spaced repetition | Review with FSRS, with no token; the review log read beside decks in public repos the learner marks as theirs, and cached on the device; progress kept on the device; each deck's progress, and all of it in one progress file, exported and imported (Dan, phase 2 Q&A item 3) |
| 3 | Spreadsheets and Anki text | `.xlsx` in and out; table ⇄ blocks; Anki text in and out; Import's "study here", and its "Download for your repo", a deck file to commit by hand (its "save to a repo" is Phase 7's); a repo's `.xlsx` listed as skipped, saying what to do (Dan, phase 3 Q&A item 2); what an import may cost, checked before any card is built |
| 4 | Anki packages | `.apkg` import in both layouts; `.apkg` export with directions, media and tags |
| 5 | Deck editor | Grid and card views; uploads; checks; saved on the device and downloaded; renames carried into the log (committing, with save-if-unchanged, is Phase 7's) |
| 6 | Android app | A Capacitor build of the same site, installed directly, with "cards due" reminders on the phone |
| 7 | Sign-in, private repos and saving to GitHub | Token sign-in, the token held in memory only (fine-grained, limited to the deck repos); private repos; committing progress (auto save, Save, merging, the public-repo question); committing decks (Import's "save to a repo", the editor's save-if-unchanged) (Dan, phase 2 Q&A item 3) |

## Scenarios

| ID | Situation | Expected | Phase and task | Proof | Status |
|---|---|---|---|---|---|
| S01 | A table deck with Anki headers, a quoted cell holding a line break and a pipe | every card has every side; the quoted cell keeps both | Phase 1, Task 5 | `src/format/table.test.ts` | built |
| S02 | A block deck with front matter, a multi-line side, and a value line that starts with a word and a colon | each card's sides are split at declared side names only | Phase 1, Task 6 | `src/format/blocks.test.ts` | built |
| S03 | Any deck written, then read back | the same deck; writing it again changes nothing | Phase 1, Task 8 | `src/format/roundtrip.test.ts` | built |
| S04 | A CSV whose first row names the sides, with no `#` lines | a deck named after the file, keyed on the first side | Phase 1, Task 5 | `src/format/table.test.ts` | built |
| S05 | A file with no side names; a deck with an empty or duplicate key | a clear message with the line. The Library lists the first file as skipped, with the reason, and the deck as flagged, with the message; Practice still studies the deck, and Review leaves out only the cards with a bad key and says which | Phase 1, Tasks 4, 7, 22, 23; Phase 2, Tasks 0b (flags always stored), 12, 13 (Review's half) | `src/format/errors.test.ts`; the Library's test with a duplicate-key deck; `src/study/review.test.ts`; `src/ui/study/Review.test.tsx` ("what Review leaves out (council G1)") | built (the checks and the routing, Task 7; the Library, with the line, Task 23 and the phase-end fix wave; Review leaves out every card with an empty or repeated key and says which, Task 12; on screen, Task 13) |
| S06 | Sides with `tts:`, `[sound:]`, an image, `smiles:`, 1–6 Hanzi, a formula, a code block, and a relative URL | each drawn as its kind; the relative URL resolves against the deck file | Phase 1, Tasks 9, 10, 12, 15, 20, 21 | `src/render/render.test.tsx`, `src/render/smiles.test.ts`, `src/recipes.test.ts` | built (every kind drawn, Task 15; in real decks, Tasks 20 and 21) |
| S07 | A deck containing `<script>`, an `onerror` attribute, a `javascript:` link and a KaTeX `\href` | nothing runs; the dangerous parts are removed | Phase 1, Tasks 3, 10, 18; Phase 2, Task 0c | `src/render/sanitize.test.ts` | built (policy, URLs, the sanitiser and its class and live-region rules; containment is Task 18) |
| S08 | Practice across two decks, starting from a side only one deck has | that deck's cards start from the named side, the other's from its first side, and the settings say so | Phase 1, Tasks 17, 19 | `src/study/practice.test.ts` | built (Tasks 17 and 19) |
| S09 | Practice with random start side, Pinyin out of play, reveal one at a time, an Again | sides drawn only from those in play; the Again card returns three cards later | Phase 1, Tasks 17, 19 | `src/study/practice.test.ts` | built (Tasks 17 and 19) |
| S10 | Typing `cha2` for 茶's Pinyin, then `cha4`, then `tea` | `chá` shown; suggestions Good, Hard, Again (in Practice, Got it for the first two, the close answer included, and Again for `tea`); Dan's grade wins | Phase 1, Tasks 16, 19; widened by Phase 2, Task 12a (goal F6) | `src/study/typing.test.ts`, `src/ui/study/StudyPage.test.tsx` | built (Tasks 16 and 19; widened in Task 12a) |
| S11 | Adding a public `owner/repo` with a folder | its decks are listed; non-deck files show as skipped; this repo's `decks/` is always there | Phase 1, Tasks 13, 22, 23 | `e2e/library.spec.ts`; `src/ui/library/refresh.test.ts` (a repo's workbooks, Phase 3 Task 8a) | built (reading, Task 13; refresh and the bundled decks, Task 22; the Library page, Task 23) |
| S12 | The app loaded once and a deck's cards shown, then the network cut | it opens and studies the cached decks; relative media and full-URL images already shown appear; media not yet shown, and audio at a full URL, are missing until the network is back | Phase 1, Tasks 14, 15, 22, 25 | `e2e/offline.spec.ts` ("S12: loaded once, then offline …", "F4: the cross-site image cache …"); `src/render/render.test.tsx` ("S12: media the device keeps is shown from it …", "S12: a kept [sound:] file …") | built (proven in a browser: relative media shown and not shown offline, and a recipe deck offline; the full-URL image kept offline is not proven in a browser, only its cache settings ("F4: …"); Phase 2 adds that browser test) |
| S13 | Opening the site on an Android phone and an iPhone | it offers to install, and runs from the home screen | Phase 1, Task 25 and phase end | manual check, recorded at phase end | planned (installable build done; Dan's phone check comes after the merge, at phase end step 9, with his own deck studied offline in the installed app) |
| S14 | The Guide page | four recipes, each with "Study this"; the photo prompt with a copy button; a link to the spec | Phase 1, Tasks 20, 21, 24 | `e2e/guide.spec.ts` | built |
| S15 | Every example in `docs/deck-format.md` | each parses as the spec says | Phase 1, Tasks 2, 7 | `src/format/spec-examples.test.ts`; the review log's example, `src/progress/log.test.ts` (Phase 2, Task 6); the progress file's example, `src/progress/transfer.test.ts` (Phase 2, Task 9a) | built |
| S16 | A merge to `main` | CI is green and the Pages URL serves that build | Phase 1, Task 1 and phase end | CI's deploy job; live-URL check at phase end | planned |
| S17 | Signing in with a login and token from a password manager | the token is in memory only: not in any browser storage, URL or log; Forget and closing the tab clear it | Phase 7, Tasks 3, 6 (moved from Phase 2, Dan's phase 2 Q&A item 3) | `src/github/token.test.ts`, `e2e/signin.spec.ts` | planned |
| S18 | Any request to a host other than `api.github.com` while a token is held | refused before it is sent | Phase 7, Task 3 (moved from Phase 2) | `src/github/client.test.ts` | planned |
| S19 | A private repo in the Library, with and without a token | with: listed and read; without: "sign in to read this repo" | Phase 7, Tasks 4, 6 (moved from Phase 2) | `e2e/private-repo.spec.ts` | planned |
| S20 | Review with 30 cards, two directions each, 20 new a day | due directions first, then new up to 20; each direction scheduled on its own by FSRS | Phase 2, Tasks 12, 13 | `src/study/review.test.ts`; `src/ui/study/Review.test.tsx` | built (the queue, Task 12; on screen, Task 13) |
| S21 | A review graded | one line appended to `<deck>.reviews.tsv` in the documented layout | Phase 2, Tasks 6 (the layout, one line per review), 13 (appended on a grade), 14 (into the deck's file by Export); Phase 7, Task 10 (committed) | `src/progress/log.test.ts`; `e2e/review.spec.ts`; `src/ui/progress/DeckProgress.test.tsx` (the Export) | partly built (the layout, Task 6; one record per grade kept on the device, Task 13; into the deck's file by Export, Task 14; committed, Phase 7, planned) |
| S22 | Two devices' logs that overlap | the union, duplicates dropped, in time order; replaying it gives the same schedule on both | Phase 2, Tasks 6 (the merge), 7 (the same schedule) | `src/progress/merge.test.ts`, `src/progress/replay.test.ts` | built |
| S23 | Auto save during a session | commits at the session's end and at most every 5 minutes; Save commits now; the unsaved count is shown | Phase 2, Task 13 (the count shown: reviews kept on this device); Phase 7, Tasks 9, 10 (auto save and Save, moved from Phase 2) | `src/ui/study/Review.test.tsx` (the count); `src/progress/save.test.ts` (Phase 7) | partly built (the count of reviews kept on this device, Task 13; Save and auto save, Phase 7) |
| S24 | Saving when the log changed on GitHub since it was loaded | fetch, merge, retry; nothing overwritten | Phase 7, Tasks 5, 8 (moved from Phase 2) | `src/github/commit.test.ts`, `src/progress/save.test.ts` | planned |
| S25 | Studying a repo the token can't write to | the log stays on the device; it exports as `.tsv`, and importing one merges | Phase 2, Tasks 8 (the log kept on the device), 9a (export and import of progress), 14 (the buttons and the display) | `src/store/reviews.test.ts`, `src/progress/transfer.test.ts`, `src/ui/progress/DeckProgress.test.tsx`, `src/ui/settings/Settings.test.tsx`, `src/ui/library/LibraryProgress.test.tsx`; `e2e/progress.spec.ts` ("a second device's first import …") | built (a deck's Import on a device where it has no history, the Phase 2 end council's goal fit 3) |
| S26 | A Practice session | nothing written to the log or the schedule | Phase 2, Task 13 | `src/ui/study/Review.test.tsx`, `e2e/review.spec.ts` | built |
| S27 | GitHub's hourly limit reached without a token | a message with the time it resets | Phase 7, Tasks 3, 6 (moved from Phase 2) | `src/github/client.test.ts` | planned |
| S55 | Studying, signed out or without write access, a deck whose repo holds a committed log, on a device where the learner hasn't said the repo is theirs (before Phase 7: its "This repo's progress is mine" unticked, the default; from Phase 7: a device that never cached that log as its owner's; start council goal 15); then a recipe deck from this app's repo | the committed log is ignored and a device-only log is used; the recipe deck's progress is never committed | Phase 2, Tasks 8 (the answer kept per repo: no until answered, a malformed record none), 9 (no token: a repo not ticked as the learner's has its committed log never read, cached or replayed, and unticking forgets what was cached; the recipes' logs never read or committed), 13 (Review replays only `loadReviewLogs`); Phase 7, Tasks 7, 8 (signed in: write access confirms the answer; commits) | `src/store/reviews.test.ts`; `src/progress/mine.test.ts`; `src/ui/library/LibraryMine.test.tsx`; `src/ui/study/Review.test.tsx` (Task 13); `e2e/review.spec.ts` (Task 13); `src/progress/save.test.ts` (Phase 7) | partly built (the 'mine' answer kept per repo, no until answered, a malformed record none, Task 8; the read guard: a repo not ticked, and this app's own, never read, cached or replayed, and unticking forgets the cache, Task 9; Review replays only `loadReviewLogs` and asks nothing of a repo not ticked, Task 13; signed in, Phase 7, planned) |
| S56 | Adding a side to a deck, adding a side after the first to a direction's reveal list, and renaming a side in the editor; two directions from one prompt (Hanzi→Pinyin, Hanzi→English) | every card keeps its history; the editor's rename writes a `rename-side` line; the two directions are scheduled on their own | Phase 2, Tasks 7, 14 (log); Phase 5, Tasks 1, 2, 5 (editor) | `src/progress/replay.test.ts`, `src/progress/rename.test.ts`, `src/ui/progress/DeckProgress.test.tsx` | partly built (the log, Task 7; the Library's count, Task 14; the editor, Phase 5, planned) |
| S57 | A deck with two directions that share both a prompt side and a first revealed side | flagged, with the line; Practice still studies the deck; Review leaves out the clashing directions and says which | Phase 1, Tasks 4, 7; Phase 2, Tasks 0b (flags always stored), 12, 13 | `src/format/errors.test.ts`; `src/study/review.test.ts`; `src/ui/library/LibraryPage.test.tsx` ("F1, S57: a flag with no card, two clashing directions, shows on the deck …"); `src/ui/study/Review.test.tsx` ("S57: only the directions sharing a prompt and first revealed side, and says which, on the page") | built (the check and the flag routing, Task 7; the Library shows it at the `directions` line, the phase-end fix wave; Review leaves out the clashing directions and says which, Task 12; on screen through the shared "Left out of Review" list, Task 13, with its page test at Phase 2's end, step 4) |
| S58 | A deck whose `tags` setting names a side, in each format | each card's tags read from that side, never shown as a side; a table deck also writes `#tags column:N` | Phase 1, Tasks 5, 6, 8 | `src/format/table.test.ts`, `src/format/blocks.test.ts` | built |
| S59 | `tts:` on a browser whose only Chinese voice is an online one | the first Play asks once whether to allow online voices, naming the side's text and the browser's maker; yes speaks with the online voice, no says "no on-device voice" and where Settings changes it; the answer is kept in Settings' "Allow online voices", and never asked again | Phase 1, Tasks 11, 18 and phase end (Dan, phase 1 Q&A item 1) | `src/render/speech.test.ts`, `src/render/render.test.tsx`, `src/ui/study/StudyPage.test.tsx`, `src/ui/App.test.tsx` | built (speech, Task 11; the setting, Task 18; the question, the phase-end fix wave) |
| S60 | The first save of progress to a public repo the token can write to | before the first log commit, the app asks once for that repo: commit the log (the progress becomes public) or keep it on this device; the answer is remembered and not asked again | Phase 7, Tasks 4, 8, 10 (moved from Phase 2) | named with the tasks | planned |
| S61 | A repo with 100 media files, studied signed out | Refresh fetches the decks only; each card's media is fetched the first time it's shown, then kept for offline use; when GitHub's hourly limit is reached, the message says when refresh can resume | Phase 1, Tasks 15, 22, 25 | `src/ui/library/refresh.test.ts` ("S61: a repo with 100 media files costs the refresh only the decks", "G8: GitHub's hourly limit stops a refresh partway, …"); `src/render/render.test.tsx` ("G8: fetches a deck file through the API the first time it shows, keeps it, …"); `e2e/offline.spec.ts` ("S12: …", media fetched on first show only) | built |
| S63 | The photo prompt's answer pasted into "Paste a deck to study on this device" | the text is checked as a deck file is, kept on this device only and studied in Practice; text that doesn't read as a deck gets a clear message with the line | Phase 1, Task 23 | `src/ui/library/LibraryPage.test.tsx` | built (Task 23; a fenced answer and a pasted deck's flags, the phase-end fix wave; sentences around the code block, and a one-side first row refused, phase end step 4) |
| S64 | A table deck with `#key:Hanzi,Pinyin` holding 行 xíng and 行 háng | two cards, each with its own key; nothing flagged; the HSK recipe and the photo prompt key the same way | Phase 1, Tasks 4, 5, 20, 24 | `src/format/table.test.ts` ("S64: a key of two sides keeps 行 xíng and 行 háng as two cards, …"); `src/recipes.test.ts` (the HSK recipe); `src/ui/guide/photoPrompt.test.ts` (the photo prompt) | built |
| S65 | Practice opened with no deck in the address, after choosing two decks, a start side and typed Pinyin last time | the same choices, kept on the device; a deck no longer there is left out quietly (every deck if none is left); a start side no ticked deck has becomes each deck's first side; a visit whose address names a deck opens that deck alone and keeps the saved choices as they were | Phase 1, phase end step 4 (the end council's goal F2; decided without Dan) | `src/ui/study/StudyPage.test.tsx` ("goal F2: Practice keeps its last choices", "standards M2: …") | built |
| S66 | Two decks pasted one after the other, the second with no deck name | both kept on the device, the first under its deck name, the second as `pasted-1`; neither replaces the other | Phase 1, phase end step 4 (the end council's goal F8; decided without Dan) | `src/ui/library/LibraryPage.test.tsx` ("goal F8: a second paste never replaces the first …") | built |
| S69 | Dan studies a recipe deck first and grades a card, then adds his Chinese repo; later he unticks one chapter for Review, and a new chapter file appears in the repo | Review deals the repo's decks and leaves the recipes out, shown unticked; the unticked chapter stays out at every visit; the new chapter joins unasked; the daily new-card limit still caps the load | Phase 2, phase end step 4 (Dan, phase 2 Q&A item 4) | `src/study/review.test.ts` ("Review's decks (Dan, phase 2 Q&A item 4)"); `src/ui/study/Review.test.tsx` ("the end council's scenario: a recipe graded first, then a repo added: …", "an untick stays at the next visit, and a deck added later joins on its own"); `src/store/store.test.ts` (a choice kept in the shape before Phase 2's end) | built |
| S28 | An `.xlsx` with cards on sheet 1 and settings on sheet 2 | the same deck as its table form | Phase 3, Tasks 1, 9 | `src/convert/xlsx.test.ts`, `e2e/large-spreadsheet.spec.ts` | built (on workbooks the app and LibreOffice wrote; one Excel or Numbers saved waits on Dan's laptop check, phase 3 Q&A *Waiting on Dan*) |
| S29 | A deck exported to `.xlsx`, CSV and TSV, then imported | the same deck; the CSV and TSV start with the UTF-8 mark | Phase 3, Tasks 1, 3, 8, 9 | `src/convert/xlsx.test.ts`, `src/convert/csv.test.ts`, `src/ui/import-export/exportFormats.test.ts`, `e2e/export.spec.ts`, `e2e/large-spreadsheet.spec.ts` | built |
| S30 | A deck converted table → blocks → table | the same deck | Phase 3, Tasks 2, 8 | `src/convert/convert.test.ts`, `src/ui/import-export/exportFormats.test.ts` | built |
| S31 | Anki's plain-text export imported; a deck exported as Anki text | the deck read correctly; Anki imports the export (the app's own headers kept or left out, per what Anki accepts) | Phase 3, Tasks 4, 5a, 5b, 8 | `src/convert/anki-text.test.ts`; `make anki-check` (Anki's own import); `src/ui/import-export/exportFormats.test.ts`, `e2e/export.spec.ts` | verified |
| S32 | Importing a file | a preview; then study on this device only, or save to a repo, which commits it | Phase 3, Tasks 6, 7a, 7b (the preview and study on this device), 8a (until Phase 7, the deck file downloaded to commit by hand); Phase 7, Task 11 (save to a repo, which needs the token; Dan's phase 2 Q&A item 3) | `e2e/import.spec.ts`, `src/ui/import-export/importActions.test.ts`, `e2e/repo-download.spec.ts` | partly built (the preview and study on this device, Tasks 6, 7a, 7b; the deck file for a repo, Task 8a; save to a repo, Phase 7, planned) |
| S70 | A deck repo holding `hsk1/ch3.xlsx`, refreshed in the Library | the workbook is listed as skipped, unread, saying to save it as CSV UTF-8, or to open it on the Import / Export page and download its deck file to commit; decks in repos stay plain text (Dan, phase 3 Q&A item 2) | Phase 3, Task 8a | `src/ui/library/refresh.test.ts` | built |
| S71 | A hostile or huge file picked for Import: a zip bomb, one stray cell at XFD1 or A1048576, a file of 150,000 rows | refused with a sentence before anything is parsed; a file within the limits (10 MB; 50 MB unzipped; 50,000 rows or lines; 64 sides; names of 200 characters; 10 million characters in a workbook's cells) is read (agent's rulings R1 and R14, decided without Dan) | Phase 3, Tasks 1, 5a, 6; Phase 4, Tasks 0, 2, 3, 5, 8 | `src/convert/xlsx.test.ts`, `src/convert/anki-text.test.ts`, `src/convert/import.test.ts`, `src/ui/library/refresh.test.ts`, `src/convert/apkg-package.test.ts`, `src/convert/apkg-collection.test.ts`, `src/convert/apkg-read.test.ts` | partly built (each limit named, refused before any card is built, Tasks 1, 5a, 6 and the phase end; the total of side names times cards, carried to Phase 4's start) |
| S33 | An `.apkg` in the older layout with two decks, two note types, media and tags | one deck file per deck and note type; fields → sides; card types → directions; HTML → Markdown; media in `media/`; tags kept | Phase 4, Tasks 2, 3, 5, 8 | `src/convert/apkg-read.test.ts` | planned |
| S34 | The same content in the newer compressed layout | the same result | Phase 4, Tasks 1, 2, 3, 5, 8 | `src/convert/apkg-read.test.ts` | planned |
| S35 | A deck exported to `.apkg`, then imported into Anki, then exported again and imported again | one note per card with every side; a card type per direction; media and tags present; the second import updates instead of duplicating | Phase 4, Tasks 6, 9, and the phase end | `src/convert/apkg-write.test.ts`; `make anki-check` (Anki's own import, asserting each note's sides, card types and tags, and that a card's progress in Anki survives the second import; at each phase end and monthly in CI); manual check in Anki | planned |
| S36 | An `.apkg` with cloze notes | imported as text with the cloze markup kept | Phase 4, Tasks 4, 5 | `src/convert/apkg-read.test.ts` | planned |
| S37 | A deck exported to `.apkg`, then imported here | sides, directions, tags and media kept | Phase 4, Tasks 5, 6, 8, 9 | `src/convert/apkg-roundtrip.test.ts`, `src/convert/import-apkg.test.ts` | planned |
| S38 | Editing in the grid and the card view | the same deck either way; previews update as you type | Phase 5, Tasks 3, 7 | `e2e/editor.spec.ts` | planned |
| S39 | Saving with an empty key, a duplicate key, or a direction naming a missing side | the save is refused with the reason | Phase 5, Tasks 1, 5, 6 | `src/format/validate.test.ts` | planned |
| S40 | Saving a deck that changed on GitHub since it was loaded | not saved; the app reloads it and shows both versions | Phase 7, Task 11 (moved from Phase 5's Tasks 5, 9: saving to GitHub needs the token; Dan's phase 2 Q&A item 3) | `src/github/commit.test.ts`, `e2e/editor.spec.ts` | planned |
| S41 | Changing a card's key in the editor | the deck and a `rename` line in the log go in one commit; the card keeps its history | Phase 5, Tasks 2, 5 (the `rename` line, kept on the device: the card keeps its history); Phase 7, Task 11 (the deck and the line in one commit) | `src/progress/rename.test.ts` | planned |
| S42 | Uploading an image to a card | the file is committed beside the deck and linked by a relative path | Phase 5, Tasks 4, 5, 9 (named and placed beside the deck, linked by a relative path, kept on the device and in the download); Phase 7, Task 11 (committed) | `e2e/editor.spec.ts` | planned |
| S43 | Starting a new deck | format, repo, folder and file name chosen; the deck committed | Phase 5, Tasks 3, 5, 10 (chosen, saved on the device and downloaded); Phase 7, Task 11 (committed) | `e2e/editor.spec.ts` | planned |
| S44 | Saving a hand-written deck twice | the first save may tidy it; the second changes only what was edited | Phase 5, Task 1 | `src/format/roundtrip.test.ts` | planned |
| S45 | The Android build installed directly on a phone | it studies offline like the web app | Phase 6, Tasks 1, 5, 6 | manual check, recorded at phase end | planned |
| S46 | Cards due at the time set for reminders | a notification on the phone: "N cards due" | Phase 6, Tasks 2, 3, 4, 6 | `src/android/reminders.test.ts`; manual check | planned |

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
| S62 | "Keep mine" in the editor's conflict view | after seeing both versions, the next Save replaces GitHub's version with the user's | optional | the kickoff council (Y17): an overwrite goes beyond the spec's "shows both versions", so it waits for Dan (agent's ruling, decided without Dan) |
| S67 | A device holding a 1 GB course repo, read in full with "Read them all", opens the app | start-up lists each deck's summary (name, sides, card count, flags), and a session loads only the cards of the decks it studies | optional | Phase 2's start council, simplicity 3: summaries don't lower memory on the default start, where every deck is ticked and loaded anyway; the folder prompt for a large repo is the bound. Add them when a measured start that isn't all ticked needs them (agent's ruling at Phase 2's start, decided without Dan) |
| S68 | A repo whose default branch was renamed, refreshed with its entry following the default branch | the old branch's copies of its decks are pruned, unless a saved entry names that branch | optional | Phase 2's start council, simplicity 4: an options bag and a second "covered by another entry" rule for a rare event; Remove and Add again clears the old copies meanwhile (agent's ruling at Phase 2's start, decided without Dan) |

## Open items and risks

- **Anki and unknown header lines** (answered in Phase 3, Task 5b): Anki 26.9.4's text import
  skips `#key`, `#tts` and `#directions`, so Anki-text export keeps them, and `make anki-check`
  checks it with Anki's own code whenever it runs (S31; ruling R7).
- **Decks that came from Anki** get new Anki IDs here, since decks carry no IDs (Q&A 7). Sent back
  to the same Anki collection, they duplicate once; later exports update them (D5).
- **The newer `.apkg` layout** (zstd, protobuf media map) is checked against a real export from
  current Anki at Phase 4's start.
- **Phones clearing web storage:** iOS may clear a site's storage after days without use. Committed
  progress is safe; unsaved reviews are at risk, so the app shows the unsaved count and saves often,
  and so are decks kept on the device from Import, which come back only from their file.
  Until Phase 7 nothing is committed by the app: every screen that counts progress says it is kept
  on this device only, and Settings' "Export progress" saves it all in one file.
- **Cross-site media:** images and audio from other sites display without special headers. Images
  are kept for offline use once shown, as opaque copies, which Chromium charges about 7 MB each
  against the storage every Pages site on the host shares; so at most 100 are kept, and the cache is
  emptied when storage is full (phase 1 end council, security F4). Audio at a full URL isn't kept,
  so it plays only online. The Guide says to put audio beside the deck (S12).
- **Speech:** `tts:` needs a voice for the language on the device; without one, the first Play
  asks whether to allow an online voice (the text then goes to the browser's maker), and once the
  answer is no, or no voice at all speaks the language, the app says so.
- **No framing protection:** a `<meta>` policy can't stop other sites framing the app. Low risk:
  the token is never stored.
- **A shared origin** (the kickoff council's S1; Dan accepted it with the mitigations, approval question 1): the app is served from the
  account's github.io host, which every other Pages site on the account shares. Script on any of
  those sites runs in the app's origin: it can read and change the app's IndexedDB (decks, cached
  logs, unsaved reviews), replace its service worker, and open the app to watch the sign-in form.
  Since Task 25 it can also rewrite the app's offline cache (Cache Storage is per origin), so one
  visit to a compromised sibling page can persist script that runs as the app on every start,
  offline too (phase 1 end council, security F7). A deploy doesn't clear it: the worker keeps each
  cached file whose content the deploy didn't change, under the same key, and fetches only the
  changed ones. A planted copy stays until a deploy changes that file, or the site's data is
  cleared in the browser (a lazily loaded chunk, such as the SMILES drawer's, can stay for many
  deploys).
  The policy names the app's own path instead of `'self'`, so files from sibling sites can't load
  as scripts inside the app (*Constraints*). Nothing the app or a deck does can stop a sibling
  site's own pages running script in the origin. The full fix is an origin of the app's own (a
  GitHub organisation's github.io host, or a custom subdomain, which may cost money); that is
  Dan's call. The Android app already has its own origin. Asked again before sign-in ships (phase
  1 end council F7; phase 2 start council goal 7, security 1), Dan chose to stay on the shared
  origin and narrow the token ([phase 2 Q&A](../plans/2026-11-30-flashcards-phase-2-qa.md) item 2):
  when sign-in arrives in Phase 7, the sign-in page and the Guide tell the learner to use a
  fine-grained token limited to the deck repos, with the Contents permission only and a short
  expiry, so a token stolen through a sibling page reaches only those repos, and not for long.
  Until Phase 7 there is no token to steal; a sibling page can still read and change what the
  device keeps (decks, cached logs, progress kept on the device).
- **The service worker's own requests:** the `<meta>` policy doesn't cover them (council and Task 3 review,
  Standards M5); Task 25 keeps the worker's caching to cross-site images only.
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
- 2026-11-30: the kickoff council's rulings, decided without Dan (`eb7987e`).
- 2026-11-30: spec and the six phase plans approved; MIT code and CC BY 4.0 decks; a subagent per task; Phase 1's standing push OK; the app stays at its github.io path (Q&A, *Approval*).
- 2026-12-02: stay on the shared origin and narrow the token (phase 2 Q&A item 2); all token work
  (sign-in, private repos, committing progress and decks) moves to a new last phase, Phase 7, and
  Phase 2 becomes spaced repetition without a token (phase 2 Q&A item 3). The start council's
  rulings for Phase 2's remaining scope are on that page's *Decided without Dan*.
- 2026-12-04: Review deals every deck from a repo or a paste, the recipes aside once another deck is
  on the device, and keeps the decks unticked as left out, so a deck added later joins (phase 2 Q&A
  item 4); new cards stay dealt deck by deck (item 5); Phase 7 stays last, and until then the Guide
  explains both ways to keep progress (item 6).
- 2026-12-06: a repo's `.xlsx` is listed as skipped, saying what to do, and decks in repos stay
  plain text (phase 3 Q&A item 2; `6e98db5`).
- 2026-12-06: the Phase 3 start council's rulings, decided without Dan (`6f29392`): Import's
  "save to a repo" stays Phase 7's (Dan's phase 2 Q&A item 3), with "Download for your repo" until
  then; what an
  import may cost; a deck kept from a file named after it, and Replace keeping its progress; the
  supply-chain check in CI. They, and the rulings made since, are on the phase 3 Q&A page's
  *Decided without Dan*.
