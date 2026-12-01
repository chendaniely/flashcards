# flashcards: kickoff Q&A

Answers to kickoff's questions, in the order given, each with Dan's reason in his words.

## Setup

| # | Question | Answer | Dan's words |
|---|---|---|---|
| 1 | Size: small (one sitting) or large (phases)? | **Large, in phases** (2026-11-30, asked again after the spike). First answer, the same day: spike first, then decide. | Chose "Large, in phases (Recommended)" once the guide page and the new kinds of deck were in scope; first chose "Spike first, then decide". |
| 2 | Public or private? | **Public** (from the request). | "you can create a public repo for this project" |
| 3 | A live demo site? | **Yes: the app itself, on GitHub Pages** (from the request). | "I like this to be a resource that can be deployed via GitHub pages so there's no database running in the backend" |
| 4 | Where the repo lives? | **GitHub; the agent may create it** (from the request). | "you can create a public repo for this project" |
| 5 | Mode: attended or fully vibed? | **Fully vibed** (2026-11-30): the agent rules on conflicts, logging each as "decided without Dan", and merges a phase PR once CI is green and the phase end is done. | Chose "Fully vibed" over the recommended attended mode. |

## The spike (throwaway)

- **Built** 2026-11-30, from setup answer 1, as a private claude.ai artifact: Dan's alone, and not
  part of the repo. Two sample decks: HSK 1 in a one-card-per-line table
  using Anki's text-import headers, and named reactions in a one-card-per-block format with SMILES
  diagrams. Study options: decks to mix, the side each card starts from (a named side, the first, or
  a random one), sides left out, shuffle or deck order, one side or all per tap, Again or Got it.
- **Checked against the Anki manual** (docs.ankiweb.net, importing text files): Anki 2.1.54+ reads
  `#separator`, `#html`, `#tags`, `#columns`, `#notetype`, `#deck` and the `… column` headers;
  quoted fields may hold the separator or line breaks; media is `[sound:x.mp3]` and
  `<img src="x.jpg">`, with files in `collection.media`. The manual doesn't say what Anki does with an
  unknown header such as the spike's `#tts`.
- **What Dan took from it** (2026-11-30): he likes the study options and choosing decks. Not yet
  tried on a phone. Dan: "this looks good. i can't test it on my phone, but i like the options and
  able to select decks."
- **Added from it:** a page on the Pages site explaining how to write deck files for different
  uses, filled with example decks of several kinds, including machine learning and intro code
  decks for data science. Dan: "let's also have an about page or something else on how to create
  deck files for multiple use-cases. we can fill it with multiple kinds of flashcard setups";
  "maybe some machine learning or intro code decks for data science as well." Which decks go in
  was settled by design question 12: four recipes.

## Design (grilling)

| # | Question | Answer | Dan's words |
|---|---|---|---|
| 1 | Deck files: one format or two? | **Two formats, both imported and exported** (2026-11-30, the second time asked): an Anki-style table (one card per line) and Markdown blocks (one card per block, multi-line sides). Tables carry spreadsheet and Excel data. First time asked, Dan picked two formats but questioned it; the reply said the table form is Anki's text format, needed for import and export either way, and the question was asked again with one Markdown block format recommended. | First time: "why are you suggesting 2 formats? i would think 1 format would be better and easier to maintain?" Second time: "actually we can support 2 formats the table format is useful for excel or spreadsheet data imports. we should be able to impor tand export both types of formats." |
| 3 | How do decks get onto a device? | **From GitHub repos of decks** (2026-11-30): decks live in their own repos (e.g. `flashcards-chinese`), this repo keeps a few examples, and the app reads decks from one or more GitHub repos. Not one of the three options offered (library + files + links; library + files; library only). | "let's have decks in a separate repo. i imagine i'll have a flashcards-chinese repo with all the chinese learning decks i'm planning to build. and etc. we can leave a few example ones in this repo, but i'll create a separate one for my other decks, and the app can take single/multiple github repos for decks to read" |
| 4 | Added from answer 3: private decks: public repos only, or private ones too? | **Private repos too, via a read-only GitHub token (PAT)** (2026-11-30). Refined the same day: the app asks for the token, which Dan keeps in his password manager and fills in. Agent's proposal, logged: the app holds it in memory only, never in browser storage, and needs it only to refresh a private repo; decks already fetched stay on the device for offline study. Recommended was public repos plus local files, with no token anywhere. | Chose "Private repos too, via a token"; then: "private repos can also ask the user for a PAT. this way the token can be in a password manager and passed in the app" |
| 5 | Where do audio and image files live? | **Any URL, plus `tts:` and text-drawn sides** (SMILES and the like) (2026-11-30). Agent's call, logged: a relative URL (e.g. `audio/nihao.mp3` beside the deck) counts as a URL and resolves against the deck file. Recommended was files beside the deck. | Chose "Any URL": "we can allow any url. but also the tts and orgo text format as well." |
| 6 | Remembering progress: fresh sessions, weak cards, or full spaced repetition? | **Full spaced repetition** (2026-11-30). Progress is saved beside its deck; for a GitHub repo it is committed to that repo; auto save, manual save and importing progress are all offered. Consequence, recorded here: the token now needs write access (contents: read and write), replacing "read-only" in answer 4, and saving progress to a public deck repo needs the token too and makes the progress public. Agent's proposal, logged: progress is an append-only plain-text review log, one line per review, so logs from two devices merge by union without conflicts. Recommended was fresh sessions with Anki doing the scheduling. | "full spaced repetition, we can auto save the metadata in the corresponding directory where the deck or card is located. for github repos we can commit the progress into the repo. and have the ability to auto save, manual save, or import progress" |
| 7 | Added from answer 6: how does a card keep its history when edited? | **A key side** (2026-11-30): each deck names the side that identifies a card (`#key:Hanzi`; the first side by default). Editing other sides keeps the history; changing the key starts that card over; duplicate keys are flagged. No IDs in files, and the app never edits deck files. Agent's call, logged with it: four grades, Again / Hard / Good / Easy (keys 1–4), as in Anki. | Chose "A key side (Recommended)". |
| 8 | Answering: flip, type, or pick? | **Flip, or type short sides** (2026-11-30): by default recall, reveal and grade; for short text sides (pinyin, English, terms) typing can be switched on, with tone numbers converted (`cha2` → chá), a loose check, and a suggested grade Dan can override. Audio, diagrams, steps and code stay flip-only. | Chose "Flip, or type short sides (Recommended)". |
| 9 | Anki: text or `.apkg`, which directions, when? | **`.apkg` both ways** (2026-11-30), as well as Anki's plain-text format (answer 1): import, including the newer compressed layout current Anki writes, bringing media; and export carrying the note type, a card template per prompt side and the media. Recommended was text both ways, then `.apkg` export, with `.apkg` import on the Later list. | Chose ".apkg both ways". |
| 9a | Added from answer 9: Anki cards have two faces, so export needs a way to choose which field goes on which face. | **Agent's proposal, logged** (2026-11-30): each card exports as one Anki note holding all N sides as N fields; each direction Dan picks becomes one Anki card type (front: the prompt side; back: the sides he chooses), so Anki schedules each direction separately; the choice is saved as a header line in the deck file, and `.apkg` import reads card types back into it. The header's exact form is settled in the design sections. | "with multi side anki export: i assume anki only has 2 faces, so when we export we need a way to manage whihc field goes on with side of the anki card" |
| 10 | Phones: an installable web app, native apps, or both? | **Web app now, Android app later** (2026-11-30): the Pages site installs to the home screen on Android and iOS and works offline; a later phase wraps the same code as an Android app (Capacitor) for on-phone due-card reminders, installed directly at no cost, the Play Store only if Dan chooses; an iOS app stays for later. | Chose "Web app now, Android app later (Recommended)". |
| 11 | Editing cards in the app, or only in files? | **A full deck editor** (2026-11-30): create decks and add or edit cards in forms inside the app, which commits them to the deck repo with the token. This reverses answer 7's "the app never edits deck files". Agent's proposals, logged: when the editor changes a card's key side it adds a "renamed" line to the review log, so the history carries over (a key edited in a text editor still starts over); a save goes through only if the file is unchanged on GitHub since it was loaded, otherwise the app reloads it and shows both versions. Recommended was files only, with an "Edit on GitHub" link. | Chose "A full deck editor". |
| 12 | Which deck recipes ship in Phase 1? | **Four recipes** (2026-11-30): Chinese vocab, o-chem named reactions, a data-wrangling Rosetta (pandas / dplyr / SQL) and ML concepts with formulas, so Phase 1 also brings highlighted code and rendered formulas. Recommended was Chinese and o-chem, with code and maths in a later phase. | Chose "Four recipes, code and maths too". |
| 2 | Added from answer 1: a photo of a vocabulary sheet becomes a table, which is then imported. How? | **A prompt on the guide page** (2026-11-30): you give the photo and a ready-made prompt to an AI chat, which returns a table in the deck format, and you import it. Nothing in the app calls an AI or holds a key. | Raised it: "for chinese, i can see taking a picture of a vocabulary sheet to convert to a table, which then gets imported into this system." Chose "A prompt on the guide (Recommended)". |

## Build approach

| # | Question | Answer | Dan's words |
|---|---|---|---|
| A1 | Which stack? | **TypeScript + React + Vite** (2026-11-30): a static build for GitHub Pages and the offline install; Capacitor wraps the same build for Android later; tests in Vitest and Playwright. Dropped before asking: Shinylive or Pyodide (about a 30 MB first download on a phone, weak offline), the app inside a Quarto site, native apps first. Also offered: TypeScript + Svelte + Vite; plain JavaScript with no build. | Chose "TypeScript + React + Vite (Recommended)". |

## Design sections

| # | Section | Dan's OK | Dan's words |
|---|---|---|---|
| D1 | What it is, and what it isn't | **OK with changes** (2026-11-30): `.xlsx` comes into scope (off the Later list); decks export to spreadsheet formats (CSV, TSV, `.xlsx`) as well as importing from them, not only to Anki; and a written spec of the two native formats is published, so other tools can read and write decks directly. | Picked "Bring .xlsx into scope", and: "i'd like a way to at least export out to some format that is spreadsheet compatiable. not just anki import/export. i feel like this will make creating the data much more modular. also provide the spec for the more native import/export if that is also easier to work with" |

| D2 | Deck files: the two formats, sides, the key, the Anki header | **OK as written** (2026-11-30): Markdown values plus `tts:`, `[sound:]`, `smiles:` and the Hanzi grid; the table format with Anki's headers and quoted cells; `.md` blocks with front matter and a blank line between sides; shared settings (`deck`, sides, `key`, `tts`, `anki`, `tags`); CSV, TSV and `.xlsx` (cards on sheet 1, settings on sheet 2); the spec in `docs/deck-format.md`. Open risk: whether Anki's text import ignores the app's own header lines. | Chose "Nothing; it's right (Recommended)". |
| D3 | Deck repos, tokens and security | **OK as written** (2026-11-30): a Library of deck repos (`owner/repo`, optional branch and folder), with this repo's `decks/` always listed; decks found by parsing every file; offline copies in IndexedDB; Import to study a device file locally or commit it; a fine-grained token (Contents: read and write on chosen repos) asked for in a password-manager form, held in memory only and sent only to `api.github.com`; cleaned Markdown, bundled pinned libraries, a `<meta>` Content Security Policy, and the strictest review tier for token, request and sanitising code. | Chose "Nothing; it's right (Recommended)". |
| D4 | Studying and progress | **OK as written** (2026-11-30): Review (scheduled: due cards, then new up to a daily limit, each direction scheduled on its own) and Practice (the spike's free mode, which leaves the schedule alone); the `anki` setting renamed `directions`, shared by Review and Anki export; typed answers suggest a grade; FSRS via `ts-fsrs`; a plain-text review log beside each deck (`<deck>.reviews.tsv`), merged by union; auto save (session end, at most every 5 minutes), manual save, progress export and import. Later: Anki review history on `.apkg` import, and a log per learner. | Chose "Nothing; it's right (Recommended)". |
| D5 | The editor, import and export | **OK as written** (2026-11-30): grid and card views with live previews; uploads committed beside the deck; checks before saving; save only if unchanged on GitHub, with key renames written to the review log in the same commit; decks written in one standard layout. Import: native files, spreadsheets, Anki text, `.apkg` in both layouts (fields → sides, card types → directions, HTML → Markdown, media to `media/`). Export: spreadsheets, `.md`, Anki text, `.apkg` (a card type per direction, Anki IDs derived from deck and key). Known limits: a deck from Anki duplicates once when sent back to the same collection; cloze kept as text; in-app audio recording on Later. | Chose "Nothing; it's right (Recommended)". |
| D6 | The site, the architecture and the phases | **OK with a change** (2026-11-30): all computing happens in the browser; whatever needs more than plain JavaScript uses a WebAssembly build (as `sql.js` does for `.apkg`), never a server, in every phase including Android. Otherwise as written: the pages (Study, Library, Editor, Import / Export, Guide, About, Settings), `#/` addresses, the code layout with one network module, Vite, Vitest, Playwright and ESLint, CI with the Pages deploy, and six phases: study app → sign-in and spaced repetition → spreadsheets and Anki text → `.apkg` → editor → Android. Agent's call, logged: running the code in data-science cards (Pyodide for Python, webR for R) goes on the Later list. | Picked "Right, with changes", then: "whenever we need do something WASM compatiable just so we can have all compute in the browser." |

## Builder check on the spec

A fresh reviewer read the spec as a builder would (2026-11-30) and asked five questions. Four were
settled as the agent's calls, logged in the spec, each one Dan's to overrule; one is Dan's:

| # | Question | Settled |
|---|---|---|
| B1 | Whose committed `.reviews.tsv` counts when someone signed out, or without write access, studies a deck? | Agent's call: a committed log counts only when the token can write to its repo; otherwise a device-only log. This app's own recipe decks never get a committed log. |
| B2 | What ties a direction's history together, so edits don't wipe it? | Agent's call: the card's key and the direction's prompt side; reveal lists may change; two directions may not share a prompt; the editor's side renames write a `rename-side` log line. |
| B3 | Are all deck repos Dan writes to under his own GitHub account? (A fine-grained token covers one owner.) | **Dan's answer** (2026-11-30, asked after the builder check): **his account only, one token.** Progress saves to repos under his own account; an organisation's public repo can be studied with its progress kept on the device. Agent's call with it: tokens are keyed by owner inside the app, so more owners can be added later as a sign-in change only. Dan chose "My account only, one token (Recommended)". |
| B4 | Does a card have its own tags, and where do they go in each format? | Agent's call: per card, in the side the `tags` setting names, space-separated; a table deck also writes Anki's `#tags column:N`. |
| B5 | May `tts:` use voices that send text to an online service? | Agent's call: on-device voices only, unless Settings' "Allow online voices" (off by default) is on; About explains. |

## Added during kickoff

- **A council on the plan** (2026-11-30): Dan asked for a council of agents to review the plan; kickoff's review before approval runs one on the spec and every phase plan. Dan: "also let's have you fan out with a council of agentts to review the plan"

- **Phone apps** (2026-11-30): an Android app to load decks onto the phone and practise, with room
  for iOS. Dan: "if possible we can have an android app to accompany so i can load the decks onto
  my phone to practice"; "and we can make room for the iOS app as well". Proposed in reply: an
  installable offline web app (PWA) from the same Pages site covers both, with a native wrapper
  (e.g. Capacitor) kept as a later option. Settled by design question 10: web app now, an Android
  app later, an iOS app on the Later list.

## Decided without Dan (planning and council)

The project is fully vibed (setup answer 5), so the agent rules on what comes up and logs each
ruling here, where Dan can overrule it. One line each, with where it lives (2026-11-30).

**The builder check** (above):

| # | Ruling | Where it lives |
|---|---|---|
| B1 | A committed `.reviews.tsv` counts only when the token can write to its repo; otherwise a device-only log. This app's own recipe decks never get a committed log. | spec, *Studying and progress*, "Whose log counts" |
| B2 | A direction's history is tied to the card's key and its prompt side; the editor's side renames write a `rename-side` line. Revised by the council's ruling 2 (below), which keeps the `rename-side` lines (Y10). | spec, *Studying and progress*, "What a direction's history is tied to" |
| B4 | Tags are per card, in the side the `tags` setting names, space-separated; a table deck also writes `#tags column:N`. | spec, *Deck files*, the settings table and the paragraph under it |
| B5 | `tts:` uses on-device voices only, unless "Allow online voices" (off by default) is on; About explains. The council (G20) raises it to Dan in the approval briefing. It wasn't asked then; Dan answered at Phase 1's end: ask on the first Play (`docs/superpowers/plans/2026-11-30-flashcards-phase-1-qa.md`, item 1). | spec, *Studying and progress*, "Audio" |

**Planning:**

| Ruling | Where it lives |
|---|---|
| A committed log cached while signed in counts signed out and offline too, so Dan's schedule is there without signing in (`ffe8c26`). | spec, *Studying and progress*, "Whose log counts"; Phase 2, Task 9 |
| Audio plays when it appears, if Settings' autoplay is on. The spec had said Dan liked it in the spike, which this page doesn't record (council G17). | spec, *Studying and progress*, "Audio" |

Each plan keeps its own rulings under the task they belong to. In the plans as committed at
`595e8a2`:

- Phase 1: none in its listing.
- Phase 2: Task 9's "Ruling" (the cached log, above) and Task 13's agent's call (Study opens on
  Practice).
- Phase 3: Task 9's "Ruling" (`worker-src blob:`), which that task also logs on the phase's own Q&A
  page.
- Phase 4: *Calls this plan makes*, near the top. Its "no picker" line is replaced by the
  council's ruling 4.
- Phase 5: the "Ruling (planning, decided without Dan)" lines under Tasks 1 to 8. Task 7's "Keep
  mine" is replaced by the council's ruling 11.
- Phase 6: Task 3's "Decision in this plan" (which decks count in "N cards due").

**The kickoff council** (`eb7987e`). The four reports and every finding's decision are on
[the council page](2026-11-30-flashcards-kickoff-council.md); these twelve rulings change the spec:

| # | Ruling | From | Where it lives |
|---|---|---|---|
| 1 | A key may name several sides (`#key:Hanzi,Pinyin`), so homographs are two cards. A deck with a bad key is flagged but still studied in Practice; Review leaves out only the clashing cards (for a direction clash, the clashing directions) and says which. | G1, G12 | spec, *Deck files* (settings); S05, S57, S64 |
| 2 | A direction's history is tied to its prompt side and its first revealed side, so Hanzi→Pinyin and Hanzi→English are scheduled on their own; two directions may not share both. Revises B2. | G9 | spec, *Studying and progress*; S56, S57 |
| 3 | Before the first log commit to a public repo, the app asks once per repo (commit, or keep on this device) and remembers the answer; About says progress in a public repo is public. | G3 | spec, *Studying and progress*; S60 |
| 4 | Anki export gets a direction picker, preselected from `directions` and used for that export only; the preview lists the card types. | G4 | spec, *The editor, import and export* |
| 5 | Relative media is fetched on first show, not at refresh; refresh says when it can resume after GitHub's hourly limit; media at a full URL works offline only once shown (images) or not at all (audio), and the docs say so. | G5, G8 | spec, *Deck repos*, *Open items*; S12, S61 |
| 6 | Phase 1 adds "Paste a deck to study on this device" to the Library, so the photo prompt's table can be studied before Phase 3's Import. | G6 | spec, *Deck repos*, *Outline*; S63 |
| 7 | A block-format value line that would read as a side name or as `---` is written with a leading backslash; every writer checks the text reads back as the same deck. | R6, Y2 | spec, *Deck files* (the block format), the editor's checks |
| 8 | Decks whose review logs would share a path are flagged; Review studies neither until one is renamed. | R7 | spec, *Studying and progress* |
| 9 | One table reader in `src/format`, with the spreadsheet tolerances; `papaparse` is dropped. | Y1 | spec, *Deck files* (spreadsheets), *Code layout* |
| 10 | One media allowlist, checked by content and always typed; SVG shown from a `data:` URL; media keyed by repo, branch, path and blob sha. | S3, S5 | spec, *Deck repos* |
| 11 | The editor's conflict view offers "Use GitHub's version" and keeps the user's text to copy; "Keep mine" goes to Later. | Y17 | spec, *The editor, import and export*; S62 |
| 12 | The policy names the app's own path, not `'self'`; `base-uri` and `frame-src` are `'none'`; `style-src` is split so deck HTML can't carry style attributes. | S1, S22 | spec, *Constraints*, *Deck repos*, *Open items* |

The council's other decisions, a fix or no change for each finding, are in the council page's
*Each finding* table. The plans carry the fixes.

## Open for Dan

Two of the council's items are Dan's to decide; S1 is answered.

| # | Question | Until Dan answers |
|---|---|---|
| S1 | The app's origin: stay on the account's shared github.io host, or move to an origin of its own? | **Answered 2026-11-30, approval question 1: stay, with mitigations.** The app stays at `chendaniely.github.io/flashcards`; the CSP names the app's own path, and the shared-origin risk stays on the spec's open items as accepted. Dan chose "Stay, with mitigations" over the recommended free organisation. |
| G7, R2 | At Phase 6's start: a stable Android signing key as a repo secret, so an update needs no uninstall, which deletes the phone's decks, unsaved reviews and settings; and Capacitor plugins for the back button and for saving exported files? | an in-app progress backup and restore through the clipboard; `speechSynthesis` checked in Phase 6's first task; the README corrected |

## Approval

| # | Question | Answer | Dan's words |
|---|---|---|---|
| P1 | The app's web address (council S1) | **Stay, with mitigations** (2026-11-30): `chendaniely.github.io/flashcards`, the path-scoped CSP, the risk accepted on the open items. Recommended was its own origin through a free GitHub organisation. | Chose "Stay, with mitigations". |
| P2 | A license for the code and the example decks | **MIT for the code, CC BY 4.0 for the example decks** (2026-11-30). `LICENSE` (MIT, held by the GitHub handle `chendaniely`) is added at kickoff; the decks' CC BY 4.0 note comes with Phase 1's recipe decks. | Chose "MIT code, CC BY 4.0 decks (Recommended)". |
| P4 | How to run the plans | **Subagent per task** (2026-11-30): superpowers:subagent-driven-development, a fresh subagent building each task and the tier's reviewers checking it. Asked before P3, which waited on the last council fixes. | Chose "Subagent per task (Recommended)". |
| P5 | Phase 1's standing push OK | **Given** (2026-11-30): every commit on `phase-1` is pushed, scanned by the pre-push hook, until the phase merges; never `main`. | Chose "Pushed; CI runs (Recommended)". |

**Council S8 (npm install scripts), for Dan:** the agent's tools refuse any command naming npm's repo-level config file, so Phase 1 sets `npm_config_ignore_scripts` in the `Makefile`, passes `--ignore-scripts` to every install, and CI runs `npm ci --ignore-scripts`. Adding a repo-root npm config file with `ignore-scripts=true` by hand, to cover a bare `npm install` typed outside `make`, is optional and Dan's to do.
| P3 | Approve the spec and the six plans | **Approved** (2026-11-30): Phase 1 starts once `main` is on GitHub and the settings checklist is done; the repo's description and website are set. | Chose "Approve; start Phase 1 (Recommended)". |

## GitHub settings checklist (Dan, 2026-11-30)

- [x] First push of `main` (`cfbaa9d`), with `--no-verify`, after the push guard refused it once as designed.
- [x] Ruleset `main`: active on the default branch; restrict deletions, require a pull request (0 approvals), block force pushes; Repository admin may bypass for pull requests only.
- [ ] The ruleset's required status checks: added once Phase 1 Task 1's CI has run (GitHub lists only checks that have run).
- [x] Merge commits only, default message from the PR title and description; squash and rebase off.
- [x] Pages source: GitHub Actions.
