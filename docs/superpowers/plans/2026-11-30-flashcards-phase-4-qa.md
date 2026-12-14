# Phase 4 Q&A

Questions put to Dan during Phase 4, with his answers and his reasons in his own words, and every
ruling made without him that changed the spec, one of his decisions or a scenario.

## Asked

| # | Asked | Question | Dan's answer | His words | What changes |
|---|---|---|---|---|---|
| 1 | 2026-12-14, after Phase 3's merge | Scenario: Phase 3 (spreadsheets and Anki text) merged as 38e8ab8 and live; Phase 4 (`.apkg` packages in and out) already rewritten at Phase 3's end against the code as built, opening with Task 0's names-times-cards limit. Starting it means a fresh `phase-4` from `main`, the listing run and the start council, the revised plan, then building, under a standing push OK for `phase-4` (never `main`). Options: start Phase 4 now (recommended), the laptop-to-phone check first, or stop for today. | **Start Phase 4 now** | Chose the recommended option, with no further words. | Phase 4 starts at once; `phase-4` is pushed under the standing push OK until its merge; Dan's phone checks happen when convenient, and what they find becomes a Phase 4 fix. |
| 2 | 2026-12-14, phase start (start council security 1, Critical) | Scenario: a deck with a side named `/ipa/` or `Say "it"`, or a repo's deck with a side named `x}}<img src=x onerror=alert(1) y="`, is exported to `.apkg` as Task 6's listing writes it: side names go into Anki's card templates raw, so Anki 26.9.4 shows "Back template has a problem" for the first and renders the `<img onerror>` for the second. Options: map each side to a field name Anki accepts and record the real names, the key and the source deck in the note type, refusing only when two sides map to one name (recommended); refuse the export, naming each side to rename; or forbid those characters in side names in the deck format itself. | **Map, and record** | Chose the recommended option, with no further words. | Task 6 maps each side to a field name by Anki's own rule and uses only mapped names in `flds`, `qfmt`, `afmt` and `req` (the label keeps `escapeHtml`); the note type's CSS carries a JSON record (`*/` escaped) of the real side names, the key and the source deck; Export refuses with a sentence when two sides map to one name or one to nothing; Task 5 reads the record back, so the sides, the key and the deck come home as they were (goal fit 1, reliability 10 share it); tests and `make anki-check` render every card and fail on a template error or an `onerror`. Tasks 5 and 6 are Tier 1. |

## Decided without Dan

Rulings this phase makes without Dan (fully vibed); each is logged in the spec where it changes it,
and any can be reversed by Dan. The plan names three it will ask for: Task 0's cap, Task 4's sub-
and superscripts, and Task 8's name for a package that makes one deck.

| # | Ruling | Why | Spec | Commits |
|---|---|---|---|---|

## Waiting on Dan

- From Phases 1 to 3 (their Q&A pages): the phone checks (S13, Review offline, Export, a hand
  commit, Import, opening an export in Excel), the by-ear check of 一行字, and whether `main`'s
  ruleset requires status checks.
- From Phase 3, the whole loop from laptop to phone: export a deck as `.xlsx`, edit and save it in
  Excel and in Numbers, import it, use "Download for your repo", commit the file, refresh the Library
  on the phone and study it; on the phone, also import an `.xlsx` from Files or Drive, export two
  decks at once (Phase 3's phase-end download row waits on this), and try a deck near the caps.
- From Phase 3: whether `make anki-check` should run Anki's packages in a sandbox (Phase 3's Q&A,
  *Waiting on Dan*, has the threat model).
- Dependabot's PRs, which this run may not merge. The `supply` job is on `main` now, so a rebase
  would run it on each npm PR; whether to rebase them, and whether `main` requires checks, are yours.
