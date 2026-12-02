# Phase 2 Q&A

Questions put to Dan during Phase 2, with his answers and his reasons in his own words, and every
ruling made without him that changed the spec, one of his decisions or a scenario.

## Asked

| # | Asked | Question | Dan's answer | His words | What changes |
|---|---|---|---|---|---|
| 1 | 2026-12-01, after Phase 1's merge | Scenario: Phase 1 live and merged; Phase 2 planned, its start a four-lens council on its plan against the built code, then the build task by task on `phase-2`, pushed under the same standing OK as Phase 1. Options: start Phase 2 now (recommended), after his phone checks, or stop for today. | **Start Phase 2 now** | Chose the recommended option, with no further words. | Phase 2 starts at once; its branch `phase-2` is pushed under the standing push OK until its merge (AGENTS.md, *Pushing*); Dan's S13 and by-ear checks happen when convenient, and what they find becomes a Phase 2 fix. |
| 2 | 2026-12-02, phase start (start council: goal fit and security; Phase 1 end council F7) | The origin asked again before sign-in ships. Scenario: Phase 2 holds the token in memory and reads private decks; any of the 92 public Pages sites on `chendaniely.github.io` shares the origin, and a compromised one could plant script in the offline cache that reads the token at sign-in and the private decks. Options: an origin of its own through a free organisation (recommended), stay and narrow the token, or stay as decided. | **Stay, narrow the token** | Chose "Stay, narrow the token", with no further words. | The app stays at `chendaniely.github.io/flashcards`. The sign-in page and the Guide tell the learner to use a fine-grained token limited to the deck repos, with Contents permission only and a short expiry, so a stolen token reaches only those repos; the spec's shared-origin risk stays accepted, now naming the token's narrowing as its mitigation. Built in Phase 2's sign-in task. |
| 3 | 2026-12-02, phase start | Scenario: three GitHub behaviours the plan guesses at (whether `permissions.push` shows a fine-grained token's own grant; GitHub's status and sentence for a refused fast-forward, a protected branch and an empty repo; `X-OAuth-Scopes` for a fine-grained token) need a real token and repo before Task 3. Options: Dan runs a `make verify-github` target before Task 3 (recommended), at Phase 2's end, or skip. | **None of these: defer all token work to the very end** | "for now let's not worry about tokens and repo access. let's build the app righ tnow and put in the token stuff at the very end. i paln to create a fine-graned token scoped to select repos and paste it in if needed. otherwise i plan on just making my repos public so no real token is needed" | Sign-in, private repos and committing to GitHub (progress and, in Phase 5, decks) move to a new last phase, after the phone apps. Phase 2 becomes spaced repetition without a token: Review, its log read beside decks in public repos, progress kept on the device, and progress exported and imported. Phase 5's editor saves to the device and downloads files until that last phase. The real-GitHub checks go with the token work. The spec's Outline and scenario phases change with it, as Dan's decision. |

## Decided without Dan

None yet.

## Waiting on Dan

- From Phase 1 (its Q&A page): S13 on his phones, the by-ear check of 一行字, and the required status
  checks on `main`'s ruleset.
