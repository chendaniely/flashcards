# flashcards

Flashcards with any number of sides, studied from plain-text decks kept in GitHub repos.

A word can carry its English, its Hanzi, its pinyin and a recording; a reaction its name,
conditions, steps and a drawn structure. Any side can be the question, sides can be randomised, and
decks from several repos can be mixed in one session. Decks are plain text you can diff and edit
anywhere: a one-card-per-line table (Anki's own text format, so spreadsheets fit) or Markdown blocks
for long sides.

Everything runs in your browser: there is no server and no account. The app installs on Android
and iOS and studies offline.

**Status:** the study app, spaced repetition, and spreadsheets and Anki text (Phases 1 to 3) are
live at <https://chendaniely.github.io/flashcards/>: Review, progress kept on the device, and the
Import / Export page for `.xlsx`, CSV, TSV and Anki text, with no token. Anki packages (`.apkg`) come
next; sign-in, private repos and saving to GitHub come last, in Phase 7.

## Phase 1: the study app

- both deck formats, read and written, CSV and TSV included: [the deck format](docs/deck-format.md);
- sides drawn by kind: Markdown, formulas (KaTeX), highlighted code, `tts:` speech, `[sound:]`
  audio, images, SMILES diagrams, and Hanzi on a 田字格 grid;
- Practice: mix decks, start from a named, first or random side, leave sides out, type short answers
  (tone numbers become marks: `cha2` → chá);
- a Library of public GitHub deck repos, kept on the device for offline study, and a box to paste
  a deck and study it on this device;
- a Guide with four recipe decks (in [`decks/`](decks/)) and a photo-to-deck prompt.

## Phase 2: spaced repetition

- FSRS-scheduled Review, with progress kept on the device as a plain-text review log, exported and
  imported, and read back from a repo you mark as yours.

## Phase 3: spreadsheets and Anki text

- the Import / Export page: import a deck file, CSV, TSV, an Excel workbook (`.xlsx`) or Anki's
  plain text, see it first, then study it on this device or download a deck file to commit to your
  deck repo; export any deck as a table, blocks, CSV, TSV, `.xlsx` or Anki plain text
  ([the deck format](docs/deck-format.md) says what each keeps).

## Planned

- Anki packages (`.apkg`), in and out (Phase 4);
- a deck editor, saving on the device and downloading the file;
- an Android app;
- last (Phase 7): private deck repos, and saving progress and decks to GitHub, through a GitHub
  token you paste in, held in memory only.

## Working on it

`make help` lists every command. Start with `make hooks`, which turns on this clone's leak checks,
then:

| Command | What it does |
|---|---|
| `make dev` | serve the app with live reload at <http://localhost:5173/flashcards/> |
| `make test` | the unit tests (Vitest); `make test ARGS=src/format/table.test.ts` runs one file |
| `make test-utc`, `make test-dst` | the unit tests again in UTC and in a zone with daylight saving, as CI runs them |
| `make lint` | type-check, then ESLint |
| `make e2e` | build, then the browser tests (Playwright, Chromium) |
| `make check` | everything a change needs before review |
| `make anki-check` | import this app's Anki text files with Anki's own code (the `anki` Python package, locked by hash, run by `uv` with only `PATH` and `HOME` passed, not sandboxed); needs `uv` and, the first time, the network to fetch the packages; `make check` doesn't run it |
| `make add PKGS="name@1.2.3"` | add a package, pinned exactly, with no install scripts, after a check that lists every package it brings in and refuses one published less than 14 days before, with no publish date, from anywhere but the npm registry's own tarball for that version, or with no integrity hash; CI runs the same check, the base's copy of it, on every pull request that changes the lockfile (`DEV=1` for a dev dependency) |

CI runs Node 24, the version in `.node-version`. Your machine may run a newer one (`package.json`
asks for 24 or later), but CI's Node 24 run is the one that counts. `make` installs the npm packages
on first use, with no package's install script run.

## Docs

- [The deck format](docs/deck-format.md): how to write decks, for people and scripts.
- [The design spec](docs/superpowers/specs/2026-11-30-flashcards-design.md): what the app does,
  and the phases that build it.
- [Architecture](docs/architecture.md): the diagrams and module interfaces.
- [Kickoff Q&A](docs/superpowers/specs/2026-11-30-flashcards-qa.md): every decision, in the owner's
  words.
- [How we work](AGENTS.md): the rules every session follows.
- [Changelog](CHANGELOG.md).

## License

The code is MIT-licensed ([`LICENSE`](LICENSE)). The example decks in [`decks/`](decks/) are
CC BY 4.0 ([`decks/LICENSE.md`](decks/LICENSE.md)): share and adapt them, crediting this repo.
