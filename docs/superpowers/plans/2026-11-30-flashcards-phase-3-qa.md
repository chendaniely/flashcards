# Phase 3 Q&A

Questions put to Dan during Phase 3, with his answers and his reasons in his own words, and every
ruling made without him that changed the spec, one of his decisions or a scenario.

## Asked

| # | Asked | Question | Dan's answer | His words | What changes |
|---|---|---|---|---|---|
| 1 | 2026-12-04, after Phase 2's merge | Scenario: Phase 2 live and merged; Phase 3 (spreadsheets, Anki text, converting between formats) planned and rewritten to fit what's built, opening with Task 0's supply-chain check and the DOMPurify upgrade; its start runs a council and the listing run on `phase-3`, pushed under the same standing OK. Options: start Phase 3 now (recommended), after his phone checks, or stop for today. | **Start Phase 3 now** | Chose the recommended option, with no further words. | Phase 3 starts at once; `phase-3` is pushed under the standing push OK until its merge; Dan's phone checks happen when convenient, and what they find becomes a Phase 3 fix. |
| 2 | 2026-12-06, phase start (start council goal fit) | Scenario: Dan edits a deck in Excel and commits `hsk2.xlsx` to his repo; the Import page reads .xlsx on a laptop, but the Library's refresh reads only plain-text decks and skips it silently. Options: skip it, saying what to do (recommended); read .xlsx from repos with the import caps; read it and suggest CSV. | **Skip it, saying what to do** | Chose the recommended option, with no further words. | The Library lists a repo's `.xlsx` as skipped with a reason: save it as CSV UTF-8 (Excel and Numbers both can), or open it on the Import page and download the deck file to commit. Decks in repos stay plain text; refresh never parses spreadsheets. Built in Phase 3. |
| 3 | 2026-12-07, Task 1's build | Scenario: Task 1's implementer committed d32cf73 on `phase-3`, but the permission classifier refused its plain `git push`; every other commit this phase was pushed under the standing push OK. Options: Claude pushes it (recommended); hold every push until Dan says; Dan pushes it himself. | **Claude pushes it** | Chose the recommended option, with no further words. | The controller pushed d32cf73 from its own session under the standing OK; later subagents keep pushing their own commits, and a refused push is surfaced again rather than pushed on a subagent's behalf. |

## Decided without Dan

The re-plan at Phase 3's start, from its start council and the listing run, made these rulings
(fully vibed); each is logged in the spec where it changes it, and any can be reversed by Dan. None
changes a scenario's expected outcome or one of his decisions: S32's "save to a repo, which commits
it" stays Phase 7's, as his phase 2 Q&A item 3 put it, and R2's download is the way to a repo until
then. R6 and R7 change the spec in the tasks that build them.

| # | Ruling | Why | Spec | Commits |
|---|---|---|---|---|
| R1 | Import refuses, before reading or parsing it, a file over 10 MB, a workbook whose parts would unzip to over 50 MB, a sheet using more than 50,000 rows or 64 columns (one stray value far right or far down included), a text file of more than 50,000 lines, and a deck of more than 64 sides, each with a sentence saying what to do | a 391 KB `.xlsx` took 575 MB, and one stray cell made a 26 KB file 808 MB; 150,000 rows overflowed the stack; a phone's tab must survive whatever file a learner picks (start council reliability 1–3, security F7) | *Deck files › Spreadsheets*; S71 | phase 3 start commit |
| R2 | Import gains "Download for your repo": the imported deck as a deck file the Library reads (Table, Blocks, CSV or TSV), named as the import is kept, to commit by hand until Phase 7 commits; the Guide gains "Make a deck in a spreadsheet" | without "Save to a repo", which used Phase 7's names and didn't build (the listing run's R4), a deck imported on the laptop stayed there, and a repo is the way to every device (start council goal fit 2 and 9) | *Outline* (Phase 3); *Deck repos* (Import) | phase 3 start commit |
| R3 | A deck kept from a file is named after the file, and Export names each file after its deck's own; re-importing an edited repo deck replaces it on the device, after asking, under its own id (its sha cleared, so the next refresh reads the repo's file); Replace keeps a deck's progress card by card on its key and says first what won't match; one import is kept whole or not at all | Export renamed files, orphaning their progress and logs; a re-import made a second copy Review dealt too; Replace could detach progress unseen; a storage refusal part-way left half an import with no message (start council goal fit 6 and 7, reliability 4–6, security F6) | *Deck files › Spreadsheets*; *Deck repos* (Import) | phase 3 start commit |
| R4 | Two scenarios join the table: S70, Dan's item 2 (a repo's `.xlsx` listed as skipped, saying what to do), and S71, R1's limits | each rule needs a proof row; S70 records Dan's answer as S69 recorded his phase 2 item 4 | *Scenarios* | phase 3 start commit |
| R5 | The by-eye check of Anki-text export in Anki desktop moves to Phase 4's end, beside its `.apkg` check; S31 is verified on `make anki-check`, which imports the export with Anki's own code at every run | the kickoff council's Y6 put the by-eye check at Phase 4's end; a separate task asked Dan a question he never asked for (start council simplicity 12) | none (S31's row is unchanged) | phase 3 start commit |
| R6 | CI runs the supply-chain check on every pull request that changes `package-lock.json`, Dependabot's included, and Dependabot's npm cooldown rises from 7 days to 14 | the 14-day rule held only inside `make add` (start council security F4); each tightens a guard and loosens none | *Deck repos › Hostile decks* (Task 0) | Task 0: 6bb4352, fixed in db65817..b8a5643 |
| R7 | Anki-text export always keeps the app's `#key`, `#tts` and `#directions` (Anki 26.9.4 skips them: the open item's answer), writes a speech tag only for a `tts` that is a BCP 47 language tag, leaving any other out with a warning, and names the first value that wouldn't read back the same | a deck's `tts` setting reached Anki's field as raw HTML, verified with Anki's own import (start council security F1); Anki text didn't round-trip (reliability 7) | *Open items* (Anki and unknown header lines; Task 5b) | Task 5b: 8738b5d, fixed in 9e8bb71..f6b28b9 |
| R8 | An Anki export keeps a link or image target only if it is `https:` or a media path: a relative target, read percent-decoded, with no leading `/` or `\`, no `\`, `?` or `#`, no `.` or `..` segment, and not under `_anki`; a file named with a bare `%` (`100%.png`) is dropped on export | council S15 said "relative", and in Anki a relative target resolves against its media server, whose `/_anki/` paths are its own; `%2e%2e/_anki/x` got past the first check (Task 4's review M7 and two automated security reviews). Narrows S15 only; if wrong, an export drops a target a deck meant | none (the plans' quotes of S15) | 381c3bb, 505f667 |

## Waiting on Dan

- From Phases 1 and 2 (their Q&A pages): the phone checks (S13, Review offline, Export, a hand
  commit, Import, opening an export in Excel), the by-ear check of 一行字, and the required status
  checks on `main`'s ruleset.
- Six Dependabot PRs (#2–#7), which this run may not merge.
