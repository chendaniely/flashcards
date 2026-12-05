# Changelog

## 2026-12-04: Phase 2, spaced repetition

- **Review** schedules cards with FSRS, on the Study page beside Practice. It deals every deck on
  the device (the bundled recipes once nothing else is there), due cards first, then new cards in
  turn deck by deck. It keeps a card's directions apart, works offline, and shows the first card
  from the device at once.
- **The review log** is a plain-text file beside each deck. One unreadable line never hides the rest,
  impossible dates are named rather than moved, and no field opens as a spreadsheet formula. Logs are
  read from public repos (no token needed to read) and kept on the device.
- **"This repo's progress is mine"** decides whose log counts as yours. It's off by default, so a
  student never takes a teacher's log; ticking a fork warns you.
- **Saving without a token:**
  - **Export progress** writes every deck into one file to move between phones and import there.
  - **A deck's Export** is a file to commit by hand beside the deck. It warns when the repo's current
    log couldn't be checked.
  - **Import** reads either back without losing or overwriting a review.
- **Storage stays bounded:**
  - a large repo asks for a folder before reading;
  - a full refresh prunes media no deck still names;
  - a Remove cut short by closing the app finishes at the next start;
  - Settings shows how much the device holds.
- **Typed answers** accept any listed alternative, ignore words in parentheses, and treat a leading
  "to" as optional.
- **Deck HTML** can no longer pose as the app's own buttons, labels or alerts.
- Sign-in, private repos and saving to GitHub come last, in Phase 7.

## 2026-12-01: Phase 1, the study app

- **The app goes live** at <https://chendaniely.github.io/flashcards/> as a static site on GitHub
  Pages. Everything runs in the browser.
- **Both deck formats** are read, checked and written: tables with Anki's headers (CSV, TSV or `|`)
  and Markdown blocks. Every card can have any number of sides. Problems are named with their line;
  a deck with a repeated or empty key is flagged, not refused.
- **Values are drawn by kind:** Markdown, KaTeX formulas, highlighted code, SMILES structures and
  reactions, speech (`tts:`), images and sound. All of it is cleaned, so a deck can't run script,
  and limits per side keep a hostile deck from freezing the app.
- **The Library** reads public GitHub repos of decks (with a branch and folder), keeps them and
  their media on the device, and shows skipped and flagged files with their reasons. *Paste a deck*
  studies text on the device, such as an AI's answer to the Guide's photo prompt.
- **Practice:** one deck or several, a chosen or random start side, sides in play, shuffle, reveal
  one side or all, Again or Got it, and typed answers, with Pinyin tone numbers accepted. It keeps
  its choices on the device.
- **The Guide** has four recipes, each with a bundled deck: HSK 1 Chinese, named organic reactions,
  data wrangling across pandas, dplyr and SQL, and machine-learning concepts. It also has the photo
  prompt for turning a vocabulary sheet into a deck.
- **Offline:** the app installs on a phone or desktop and studies offline. Online voices are used
  only after the learner says yes on the first Play.
- `make add` adds a package pinned exactly, with no install scripts.

## 2026-11-30: kickoff

- The project starts: a static web app for flashcards with any number of sides, from plain-text
  decks in GitHub repos. Planned in six phases; see the design spec,
  `docs/superpowers/specs/2026-11-30-flashcards-design.md`.
- Leak guards, the `Makefile` and the agent templates added.
