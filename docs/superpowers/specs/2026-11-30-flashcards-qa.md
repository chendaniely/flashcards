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
  is still to be settled.

## Design (grilling)

| # | Question | Answer | Dan's words |
|---|---|---|---|
| 1 | Deck files: one format or two? | **Asked again** (2026-11-30). Dan picked the recommended "two formats" (an Anki-style table for vocab, Markdown blocks for long sides) but questioned it. Reply: the table form is Anki's text format, which import and export need anyway, so the real question is whether tables are also a format decks are written in. | "why are you suggesting 2 formats? i would think 1 format would be better and easier to maintain?" |

## Added during kickoff

- **Phone apps** (2026-11-30): an Android app to load decks onto the phone and practise, with room
  for iOS. Dan: "if possible we can have an android app to accompany so i can load the decks onto
  my phone to practice"; "and we can make room for the iOS app as well". Proposed in reply, not yet
  decided: an installable offline web app (PWA) from the same Pages site covers both, with a native
  wrapper (e.g. Capacitor) kept as a later option.
