# Phase 1 Q&A

Questions put to Dan during Phase 1, with his answers and his reasons in his own words, and every
ruling made without him that changed the spec, one of his decisions or a scenario.

## Asked

| # | Asked | Question | Dan's answer | His words | What changes |
|---|---|---|---|---|---|
| 1 | 2026-12-01, phase end step 3 | Council G20, from kickoff (Q&A B5), not asked at approval as planned. Scenario: an HSK deck on an Android phone with no Chinese voice downloaded; Play on a `tts:` side. Phase 1 ships online voices off, so the app says no on-device voice speaks zh-CN until "Allow online voices" is turned on in Settings; with them on, the browser may send the text to its maker to be spoken. Options: ask on the first Play (recommended), off by default, on by default. | **Ask on the first Play** | Chose the recommended option, with no further words. | The first Play with no on-device voice for the side's language asks once whether to allow online voices, naming what may be sent and to whom; the answer is kept in Settings, where it can be changed. Built in phase end step 4; the spec's *Audio* paragraph changes with it. |

## Decided without Dan

None in Phase 1's build: the phase-end council's goal-fit reviewer checked every ruling in the plan
and the run's ledger, and none was Dan's to make.

## Waiting on Dan

- **S13, on his phones** (phase end step 9, after the merge): install the live app on an Android
  phone and an iPhone and study offline; the result goes here.
- **By ear:** whether his phone's voice reads 一行字 with 行 as háng (Task 20).
- **Kickoff settings checklist:** required status checks (tests, leaks, shellcheck, build) on the
  `main` ruleset.
