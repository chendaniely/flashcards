# Phase 1 retro: Study app live

Phase 1 built the study app: both deck formats read, checked and written; values drawn by kind
(Markdown, KaTeX, code, SMILES, speech, media) and cleaned; public repos read from GitHub; decks,
media and settings kept on the device; Practice; the Library with Paste; the Guide's four recipes;
offline install. Twenty-five build tasks ran from 2026-11-30 to 2026-12-01, each with a subagent
implementer and two review axes, followed by a phase end of a final whole-branch review, a
four-lens council and two fix waves. Fully vibed: the agent ruled where the rules let it, and Dan was
asked once (phase Q&A item 1).

## 1. Departures from the plan

**Before the build** (pre-flight rulings F1–F5, in the plan's *Run rulings*):
- F1: two directions that share a prompt and first revealed side are a flagged deck, as the spec says;
- F2: the service worker uses a prompted update, not an automatic one;
- F3: the listings were applied as written;
- F4: Add refuses this app's own repo, whose decks are bundled;
- F5: About's offline-image sentence became true at Task 25.

**During the build.** Each Built differently note is at its task's head. The pattern: the plan's
listings were right in shape, but reviews pushed most security-facing tasks past them.
- **Task 4:** `Issue.flag` was added to carry flagged-not-refused deck problems.
- **Task 10:** the sanitiser became text-node insertion into a cleaned DOM fragment, not string
  replacement after cleaning.
- **Task 12:** SMILES got size and ring limits after a hostile string froze the tab.
- **Task 13:** `request()` refuses control characters in raw paths, and its deadline covers the body.
- **Task 15:** deck audio plays when its device copy is ready.
- **Task 16:** the Cantonese guard and the local-first voice choice were added.
- **Task 19:** held keys don't repeat a grade.
- **Task 21:** the pandas sort is made stable.
- **Task 22:** refresh remembers skipped files by SHA.
- **Task 25:** the app owns every reload after an update.
- **Twice (Tasks 5 and 8):** a brief's whole-file replacement would have deleted earlier tests, and
  the file was kept instead.

**At the phase end.** Seven spec changes were made to fix council findings. Each is logged as
"decided without Dan" on the phase Q&A page (R1–R7), with two new scenarios, S65 and S66:
- per-side limits on drawing;
- SMILES limits per molecule;
- a deck needs two sides, and Paste reads an AI answer's fenced block;
- Practice keeps its choices;
- each pasted deck keeps its own name;
- the recipe decks live in memory;
- a refresh stops on errors that aren't the file's own.

**Asked of Dan once:** online voices are asked about on the first Play (phase Q&A item 1). This was
council item G20 from kickoff, which should have been asked at approval and wasn't.

**Process departures:**
- Commits and pushes by subagents were refused by the permission check when chained. Dan added a
  `git push` allow rule, and the contract now says to push with exactly `git push`.
- Implementers twice wrote code before its test (Tasks 15 and 18), and dispatches stressed test-first
  afterwards.
- Two commits were typed `test(…)` where `fix(…)` was briefed. Neither was amended.
- At wave 4a's re-review cap, its regression was fixed inside wave 4b's fix round, so wave 4b's
  still-unused re-review covered it.

## 2. Items carried forward

**To Phase 2's plan** (step 5, each under a `Forward (Phase 1 end)` line):
- **Task 0:** one home for repo ids, keys and paths. It brings in simplicity Minors 4–7, 10 and 11,
  restricts deck HTML's `class` (security F5), and adds a removal-based start-up sweep that finishes
  an interrupted Remove.
- **Task 8a:** deck summaries at start-up, folder suggestions for large repos, media pruning on
  refresh, and storage use shown in Settings.
- **Typed answers:** glosses with alternatives or "to" (goal F6) go into Task 12.
- **Phase 2's phase-end list:** the S12 browser test of a full-URL image offline.

**To Phases 3–6:**
- npm installs go through `make add`;
- Phase 4's `globIgnores` keeps sql.js and its WASM out of the precache;
- Phase 6's base paths, backup and reminders cover the in-memory recipe decks, and its Playwright
  config keeps `failOnFlakyTests` and the 20 s timeout.

**For Phase 5's start council:** editing a recipe deck. A stored copy is ignored until the next
deploy (R6), so the editor must either treat recipe decks as read-only or let the edited copy take
their place.

**Later** (the spec's Later, with the reason):
- KaTeX loaded on the first formula: measure on a phone first (simplicity 8).
- Two `make e2e` runs in one folder collide on `dist/` and the port: local only (reliability 11).
- A stale tab's SMILES card shows a JavaScript error as its reason: cosmetic (reliability 12).

**Carried, no task yet.** Each is attached to the next task that touches its file:
- the render budget is per side, not per deck (`markdown.ts`);
- "Loading decks…" shows while storage is late;
- each entry's last refresh report keeps a copy of every deck for the session;
- a stray network call between unit tests is unreported (it still fails);
- `classify.test.ts`'s "stays fast" test is timed by the clock;
- a CSV whose quoted cell starts with a code block is read from that block;
- actionlint isn't installed locally, so the workflows were checked only by CI;
- the per-task code-quality Minors with no later task: long functions in `table.ts`, `blocks.ts`
  and `validateDeck`, whole-message test assertions, `readsBack` not comparing the table layout,
  fixed SVG ids in reaction drawings, the not-SMILES test accepting any message, the MP3 frame-sync
  check, and `SideValue`'s Standards Minors.

The full table is in the run's forward-look reports, summarised in step 5's commit.

**Waiting on Dan** (phase Q&A page):
- S13 on his phones after the merge;
- the by-ear check of 一行字;
- the required status checks on `main`'s ruleset.

## 3. Metrics per tier

Tallied from the closing commits' `Tier:`, `Rounds:` and `Findings:` lines. No task was reopened,
and no commit says "escaped from Task N".

| Tier | Tasks | Re-reviews | Findings: Critical / Important / Minor | Important that were the architecture doc |
|---|---|---|---|---|
| 1 | 8 (1, 3, 9, 10, 12, 13, 15, 25) | 7: 5 clean; 2 found more (T10's N1, T25's half fix) | 0 / 18 / 100 | 4 |
| 2 | 15 (4–8, 11, 14, 16–23) | 2 (T6, and T22's Tier 1 security re-review) | 0 / 17 / 125 | 6 |
| 3 | 2 (2, 24) | 0 | 0 / 0 / 1 | 0 |

**Found after the task reviews.** The final whole-branch review found 5 new Important findings and
rated one parked Minor up: the in-flight media fetch behind the flaky offline test. The four-lens
council found 18 Important; after the verifier checked them, 14 stood and 4 were Minor. The phase
end's own reviews found 6 more Important, all fixed: 3 in wave 4a's first review, 2 in wave 4b's,
and 1 from the re-review of wave 4a's fixes (a regression in Remove). An implementer also found
the 3.5 s formula side. These were
cross-cutting, which no single task's diff shows:
- a hostile side blanking or freezing the app;
- the life of stored data: upgrades, Remove during a refresh, quotas;
- start-up order;
- the paste route as Dan uses it.

**CI:** three red runs, all the offline test's flake (`f2e0061`, `a6d7c76`, `d9a402c`). The local
gate saw it too. Its cause was a real double fetch, now fixed. `failOnFlakyTests` now fails CI on a
flaky browser test, and timing-based tests count work instead.

**Commits on the branch:**

| Kind | Count |
|---|---|
| `docs` | 84 |
| `fix` | 66 |
| `feat` | 23 |
| `test` | 5 |
| `ci` | 1 |
| `build` | 1 |

Unit tests went from 0 to 436, and browser tests from 0 to 15.

## 4. Starting over

- **Design hostile-input limits once, for the whole render path.** Phase 1 added limits renderer by
  renderer (SMILES at Task 12, the regex at Task 9), and the council still found a blank-app crash
  and a quadratic tokenizer. A per-side budget at the plan's start would have closed the class.
- **Plan stored data's life as one task.** Adding, refreshing, removing, upgrading, the quota and
  start-up order were spread over Tasks 14, 22, 23 and 25. Their interactions (ghost decks, a tab
  after an upgrade, a blank start) surfaced only at the phase end.
- **Count work in tests from the start.** The three wall-clock tests flaked under load, and two were
  rewritten.
- **Ask the kickoff council's "Dan's call" items at approval, as a checklist.** G20 slipped past
  approval and was asked at the phase end.
- **Settle a subagent's command shapes before the first dispatch.** Separate commands, and exactly
  `git push`, cost two stops early on.
- **Keep the architecture doc in the build commit.** It was the most common Important finding (10 of
  35), each time a late doc update at the close.

### Retuning for Phase 2 (applied to its plan)

- **Tier 3 reviews found no Important finding:** Tier 3 stays as it is.
- **Tier 1 re-reviews found something in 2 of 7:** they stay.
- **A bug reached CI that the local checks also caught,** the flake: CI now fails a flaky test, and
  tests count work. No new check is needed.
- **Tier 2's Standards axis found Important findings** (Tasks 5, 22, 23): Tier 2 keeps two reviewers.
- **By judgement, beyond the four rules:** Phase 1's data-loss bugs passed Tier 2 reviews and
  surfaced at the phase end. So Phase 2's Tasks 6 (the review log's merge), 8 (unsaved reviews and
  `DB_VERSION` 2) and 8a (pruning) are raised to Tier 1. Their failing-closed check reads "no path
  loses, or silently drops, a learner's reviews, decks or media". Phase 2's Task 0 is already Tier 1.
- **The controller's dispatch now asks each implementer to update `docs/architecture.md` in the
  build commit,** and each reviewer to check it.
