# Changelog

## 2026-12-14: Phase 3, spreadsheets and Anki text

- **The Import / Export page** reads a deck file, an Excel workbook (`.xlsx`), a CSV or TSV, or
  Anki's plain-text export, and shows a preview first. "Study on this device" keeps it on the device,
  whole or not at all.
- **Re-importing an edited deck replaces it** rather than making a second copy: a deck you exported,
  edited in a spreadsheet and imported again finds the deck it came from (on the device or in a repo).
  It asks before Replace, keeps the deck's progress card by card on its key, and names any card whose
  progress won't match. If two decks match equally, it chooses neither and says how to tell them apart.
- **"Download for your repo"** turns an imported file into a deck file to commit by hand, named as the
  repo file it came from, so committed in its place it is the same deck. It says when a file is too
  big for the Library to read from a repo, and what stays on this device.
- **Export** writes any deck as table, blocks, CSV, TSV, `.xlsx` or Anki text. CSV and TSV carry the
  UTF-8 mark Excel needs for Hanzi. Values a spreadsheet would read as a formula are kept as written,
  with a warning. Anki text is checked with Anki's own import code (`make anki-check`).
- **Anki** fields come in as Markdown, maths and sound tags kept, and a speech tag is written only for
  a real language code. Sub- and superscripts that can't be kept yet are named.
- **A repo's `.xlsx`** (and other spreadsheet types) is listed as skipped, saying what to do: open it
  on the Import / Export page and download its deck file, or save it as CSV UTF-8, which keeps only the
  cards.
- **Hostile or huge files** are refused with a sentence before any card is built: a file over 10 MB, a
  workbook that would unzip past 50 MB, more than 50,000 rows or 64 sides, a name over 200 characters,
  and other limits. A spreadsheet library now reads only what the app has checked.
- **New packages** come in only through a supply-chain check that refuses anything published less
  than 14 days ago; CI runs it on every pull request that changes the lockfile.
- Saving to GitHub still comes last, in Phase 7; `.apkg` packages come next, in Phase 4.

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
