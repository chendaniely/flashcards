# flashcards

Flashcards with any number of sides, studied from plain-text decks kept in GitHub repos.

A word can carry its English, its Hanzi, its pinyin and a recording; a reaction its name,
conditions, steps and a drawn structure. Any side can be the question, sides can be randomised, and
decks from several repos can be mixed in one session. Decks are plain text you can diff and edit
anywhere: a one-card-per-line table (Anki's own text format, so spreadsheets fit) or Markdown blocks
for long sides.

Everything runs in your browser: there is no server and no account. The app installs on Android
and iOS and studies offline.

**Status:** being planned. Phase 1, the study app with four example decks, is next; the live app
will be at <https://chendaniely.github.io/flashcards/>.

## Planned

- spaced repetition, with progress committed beside each deck as a plain-text review log;
- private deck repos, through a GitHub token you paste in, held in memory only;
- import and export: CSV, TSV, `.xlsx`, Anki plain text and Anki `.apkg`;
- a deck editor that commits to GitHub;
- an Android app.

## Working on it

`make help` lists every command. Start with `make hooks`, which turns on this clone's leak checks.

## Docs

- [The design spec](docs/superpowers/specs/2026-11-30-flashcards-design.md): what the app does,
  and the phases that build it.
- [Kickoff Q&A](docs/superpowers/specs/2026-11-30-flashcards-qa.md): every decision, in the owner's
  words.
- [How we work](AGENTS.md): the rules every session follows.
- [Changelog](CHANGELOG.md).

## License

The code is MIT-licensed (`LICENSE`). The example decks in `decks/` are CC BY 4.0.
