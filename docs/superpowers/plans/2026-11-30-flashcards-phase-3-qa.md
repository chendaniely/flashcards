# Phase 3 Q&A

Questions put to Dan during Phase 3, with his answers and his reasons in his own words, and every
ruling made without him that changed the spec, one of his decisions or a scenario.

## Asked

| # | Asked | Question | Dan's answer | His words | What changes |
|---|---|---|---|---|---|
| 1 | 2026-12-04, after Phase 2's merge | Scenario: Phase 2 live and merged; Phase 3 (spreadsheets, Anki text, converting between formats) planned and rewritten to fit what's built, opening with Task 0's supply-chain check and the DOMPurify upgrade; its start runs a council and the listing run on `phase-3`, pushed under the same standing OK. Options: start Phase 3 now (recommended), after his phone checks, or stop for today. | **Start Phase 3 now** | Chose the recommended option, with no further words. | Phase 3 starts at once; `phase-3` is pushed under the standing push OK until its merge; Dan's phone checks happen when convenient, and what they find becomes a Phase 3 fix. |
| 2 | 2026-12-06, phase start (start council goal fit) | Scenario: Dan edits a deck in Excel and commits `hsk2.xlsx` to his repo; the Import page reads .xlsx on a laptop, but the Library's refresh reads only plain-text decks and skips it silently. Options: skip it, saying what to do (recommended); read .xlsx from repos with the import caps; read it and suggest CSV. | **Skip it, saying what to do** | Chose the recommended option, with no further words. | The Library lists a repo's `.xlsx` as skipped with a reason: save it as CSV UTF-8 (Excel and Numbers both can), or open it on the Import page and download the deck file to commit. Decks in repos stay plain text; refresh never parses spreadsheets. Built in Phase 3. |

## Decided without Dan

None yet.

## Waiting on Dan

- From Phases 1 and 2 (their Q&A pages): the phone checks (S13, Review offline, Export, a hand
  commit, Import, opening an export in Excel), the by-ear check of 一行字, and the required status
  checks on `main`'s ruleset.
- Six Dependabot PRs (#2–#7), which this run may not merge.
