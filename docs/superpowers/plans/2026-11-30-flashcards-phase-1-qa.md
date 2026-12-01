# Phase 1 Q&A

Questions put to Dan during Phase 1, with his answers and his reasons in his own words, and every
ruling made without him that changed the spec, one of his decisions or a scenario.

## Asked

| # | Asked | Question | Dan's answer | His words | What changes |
|---|---|---|---|---|---|
| 1 | 2026-12-01, phase end step 3 | Council G20, from kickoff (Q&A B5), not asked at approval as planned. Scenario: an HSK deck on an Android phone with no Chinese voice downloaded; Play on a `tts:` side. Phase 1 ships online voices off, so the app says no on-device voice speaks zh-CN until "Allow online voices" is turned on in Settings; with them on, the browser may send the text to its maker to be spoken. Options: ask on the first Play (recommended), off by default, on by default. | **Ask on the first Play** | Chose the recommended option, with no further words. | The first Play with no on-device voice for the side's language asks once whether to allow online voices, naming what may be sent and to whom; the answer is kept in Settings, where it can be changed. Built in phase end step 4 (310063f, ddd42cb), with the spec's *Audio* paragraph: Play asks only when an online voice could speak the side's language, since allowing one can't help otherwise (then it says no voice in this browser speaks it); autoplay never asks; the question waits until the stored settings are read. |

## Decided without Dan

The phase-end council's goal-fit reviewer checked every ruling in the plan and the run's ledger up to
its review, and none was Dan's to make. The phase end's fix waves then changed the spec, each change a
fix for a council finding, so each is logged here as decided without Dan (fully vibed); any can be
reversed at Phase 2's start.

| # | Ruling | Why | Spec | Commits |
|---|---|---|---|---|
| R1 | A side longer than 20,000 characters, nested deeper than 50 levels, or holding more than 500 formulas is shown as plain text, with the reason, beyond that limit | one hostile side blanked or froze the whole app (end council: reliability 1 and 2, security F1) | *Deck files* (limits), `docs/deck-format.md` | 9e61c9f, 198b224 |
| R2 | SMILES allows 20 ring-closure digits per molecule and 60 per reaction (was 20 per value) | a Wittig with Ph₃P on both sides was refused at exactly 20; 40 rings draw in about 30 ms | `docs/deck-format.md`, *Deck files* | 8f79167, 79d1676 |
| R3 | A headerless table that yields fewer than two sides is refused ("a deck needs at least two sides"), and refresh skips such files; pasted text holding one fenced block is read from that block | an AI answer with a sentence around its code block pasted silently as a junk one-sided deck (end council: goal F1) | *Deck files*, `docs/deck-format.md` | 7ca51b3, 545cd00, d8973df, 8cdeadf |
| R4 | Practice keeps its last choices on the device and opens on them when the address names no deck (S65) | every phone launch opened every deck, shuffled, from a random side (end council: goal F2) | *Studying and progress* | 18296e2, fcfc594, f7933d9 |
| R5 | Each pasted deck is kept under its own name, the deck's or `pasted-N`; a second paste never replaces the first (S66) | a second paste replaced the first (end council: goal F8) | *Deck repos* (the Library) | 386286d |
| R6 | The bundled recipe decks live in memory and are never stored on the device; the app draws before storage answers | start-up waited on storage, and a blocked upgrade or refused storage hid even the recipe decks (end council: simplicity 1, reliability 4) | *The site and the architecture* | 8f0f7d5 |
| R7 | A refresh stops once on the rate limit, a sign-in refusal, a server error or the network; only a file's own failure skips that file | one bad file failed a whole refresh, and a rate limit was reported once per file (end council: reliability 13; wave 4a review M1) | *Deck repos* | 582613d, edc190e |

## Waiting on Dan

- **S13, on his phones** (phase end step 9, after the merge): install the live app on an Android
  phone and an iPhone and study offline; the result goes here.
- **By ear:** whether his phone's voice reads 一行字 with 行 as háng (Task 20).
- **Kickoff settings checklist:** required status checks (tests, leaks, shellcheck, build) on the
  `main` ruleset.
