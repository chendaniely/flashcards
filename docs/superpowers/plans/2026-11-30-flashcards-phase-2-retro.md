# Phase 2 retro: Spaced repetition

Phase 2 built spaced repetition with no token:
- FSRS Review on the Study page beside Practice;
- the plain-text review log beside each deck, read from public repos and cached on the device;
- unsaved reviews kept on the device;
- the "This repo's progress is mine" answer deciding whose log counts;
- Export and Import of one deck's log or of every deck in one progress file;
- bounded storage;
- one home for repo ids, keys and paths.

It ran from 2026-12-02 to 2026-12-04, fully vibed:
- 13 build tasks, each with a subagent implementer and two review axes;
- then a final whole-branch review, a four-lens council and two fix waves.

Dan was asked six times.

## 1. Departures from the plan

**At the phase start, Dan reshaped the phase** (Q&A items 2 and 3):
- **Item 2:** the app stays on the shared origin, with a fine-grained token narrowed to the deck repos.
- **Item 3:** all token work (sign-in, private repos, committing to GitHub) moved to a new last
  phase, Phase 7.

Phase 2 was re-planned as spaced repetition without a token. Tasks 1–5, 10 and 11 became stubs moved
to Phase 7. Task 0 was split into 0a, 0b and 0c, and Tasks 8a, 9a and 12a were added.

**Built differently** (each note is at its task's head):
- **Task 0a:** clearing a repo matches in any case.
- **Task 0c:** the class filter is scoped to deck HTML after it stripped SMILES' label classes.
- **Task 6:** the formula escape extends to a leading `"` and white space; times are parsed part by
  part.
- **Task 7:** replay is linear, and a back-dated review counts 1 ms after the last (R13).
- **Task 9:** logs over 10 MB aren't read (R17), and ticking a fork warns (R18).
- **Task 9a:** progress files are bounded (R19), and an export flags an unread or stale log (R20).
- **Task 13:** the unreadable-lines note follows Task 9's forward note.
- **Task 14:** a log the tree no longer lists is emptied, counted as read.

**At the phase end, Dan answered three of the council's questions** (Q&A items 4–6):
- **Item 4:** Review deals every deck, recipes aside, and was rebuilt to do so.
- **Item 5:** new cards stay dealt deck by deck.
- **Item 6:** Phase 7 stays last, and the Guide explains both saving paths.

**Rulings decided without Dan:** R1–R32 on the Phase 2 Q&A page, each with its why and its cost if
wrong.

**Process departures:**
- Task 0a closed before its re-review. After that, implementers stopped before the close.
- A session restart cut off Task 9a's re-review, which was rerun.
- Three incidents, each answered by a contract rule:
  - **The shared `node_modules`:** a scratch clone emptied the main repo's for a minute (Task 8a).
    Scratch copies now get their own `node_modules`.
  - **The stray shell:** an implementer left a shell stuck on `cat > …` with a script behind it that
    would have overwritten `src/study/typing.ts` after its task closed (Task 12a). Stopping it
    needed Dan's approval. Implementers now edit with file tools and leave nothing running.
  - **The heredoc:** a fix-wave implementer used a heredoc into Python once; it finished at once.
- An automated security review on a pushed commit found an incomplete live-region blocklist (Task 0c).
  The fix round took it.

## 2. Items carried forward

**To later phases' plans** (step 5; each under a `Forward (Phase 2 end)` line):
- **Phase 3:**
  - Task 0, the supply-chain check in `make add`;
  - then DOMPurify 3.5.0 or later, for GHSA-hrxw-jjj6-2g2j, a `SAFE_FOR_TEMPLATES` bypass the app
    never uses;
  - `local:` names checked on import;
  - downloads through Phase 2's helper.
- **Phase 5:** the editor keeps device-only decks safe, refuses a new card on a key with history
  (R11), and saves to the device until Phase 7.
- **Phase 6:** reminders replay each deck once over Review's decks, and the backup is the compressed
  progress file in clipboard-sized parts.
- **Phase 7:**
  - one cached-log writer that writes only over what it read, across tabs;
  - the token findings from Phase 2's start council;
  - Dan's narrowed token;
  - S51 (per-learner logs) for its start council to decide.

**Carried, no task yet:**
- **`local:` names:** older pasted decks whose names break the new `isLocalName` rule no longer
  round-trip through a progress file. This is R27's cost, and not data loss: the export works.
- **`confirmLog`:** a narrow case (wave 4a re-review m2).
- **Speed:** time to Review's first card at a year of history is about 1.9 s on a desktop and 4.5 s
  at four times slower CPU. The work after it halved, and the rest wants a worker or summaries
  (Later).
- **The bundle:** the main chunk grew about 10%, mostly `ts-fsrs` and `srs-kit`. It's still over
  Vite's warning, mostly KaTeX (Later).
- **The architecture doc** tripled in size and restates the code's comments. Trim it at Phase 3's
  start.
- **The Minors no wave took,** listed in the plan's `## Phase-end list`.

**Waiting on Dan** (Q&A pages):
- S13 on his phones, now with Review offline, Export, a hand commit and Import on each, plus Excel;
- the by-ear check of 一行字;
- the required status checks on `main`.

## 3. Metrics per tier

Tallied from the closing commits. No task was reopened, no commit says "escaped", and CI never went
red on `phase-2`.

| Tier | Tasks | Re-reviews | Findings: Critical / Important / Minor |
|---|---|---|---|
| 1 | 8 (0a, 0c, 6, 8, 8a, 9, 9a, 14) | 7: 4 clean, 3 found more | 0 / 38 / 153 |
| 2 | 5 (0b, 7, 12, 12a, 13) | 0 | 0 / 9 / 48 |
| 3 | 0 | 0 | 0 / 0 / 0 |

**Found after the task reviews:**

| Stage | Findings |
|---|---|
| The final review | 4 Important, and one Minor (speed) rated up |
| Its fix wave's re-review | 1 Important (N1 after an app reload) |
| The end council | 15 Important claims: 12 confirmed, 3 partly true; 3 were Dan's |
| Step 4's waves and re-reviews | about 9 more Important, all fixed |

The same pattern as Phase 1: what no single task's diff shows was found when the whole branch was
read. In Phase 2 that was:
- stored data's flow across tasks (currency marks, caches, imports);
- speed with a year of history;
- the "Dan's first week" walk-through.

**Commits:** 147 on the branch before this retro (67 fix, 53 docs, 12 test, 10 feat, 4 refactor, 1 perf).

**Tests:** unit tests went from 436 to 784, and browser tests from 15 to 23.

## 4. Starting over

- **Ask the "whose decision" questions with the plan, not at the phase end.** Review's default decks,
  how new cards are shared out, and how progress is saved were all Dan's to make. All three surfaced
  only at the end council.
- **Walk the learner's first week before building.** The goal-fit reviewer's walk-through found
  three Importants in an hour. A plan-time walk-through would have found them before any code.
- **Measure at a year of history from the first task that reads it.** The speed findings came at the
  phase end. A fixture with a year of history in Task 7's tests would have caught them early.
- **Give scratch work its own folder and processes from the first dispatch.** Both incidents came
  from shared state: `node_modules`, and a shell left behind.
- **Keep one writer per stored record.** Currency was held three ways until the end council. Phase 7's
  plan now has one writer.

### Retuning for Phase 3 (applied)

- **Tier 3:** no Tier 3 task ran, so nothing to retune.
- **Tier 1 re-reviews** found more in 3 of 7. They stay.
- **No bug reached CI.** No new check, beyond Phase 3's Task 0 supply-chain check, which the council
  asked for.
- **Tier 2's Standards axis** found Important findings (Task 13's grade race, Task 7's doc), so Tier 2
  keeps two reviewers.
- **By judgement** (end council security F6; ruling R33, decided without Dan): Task 13 writes every
  grade, yet it ran at Tier 2; Task 0b moved the sanitiser's URL rule; Task 7 added a runtime
  dependency without the security checklist.
  - AGENTS.md's Tier 1 line now also names any change that stores, merges or deletes a learner's
    data on the device, and any new runtime dependency.
  - Phase 3's start council applies the extended line to its tasks' tiers.
