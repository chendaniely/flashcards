# Phase 2 end council

Four read-only reviewers on the whole `phase-2` branch (main's c49a840 to e5cc472, after the final
review's fix wave), one per lens, all on the most capable model. Their reports are committed here
before anyone acts on them; local paths are made repo-relative, and probes lived in a scratch folder
outside the repo. Decisions on each finding follow at the end, once each claim is checked.


## Goal fit and scenarios

## Phase 2 end council: goal fit and scenarios

Reviewer: goal fit and scenarios. Read-only, over `c49a840..398b9d0` on `phase-2`. I read the spec, the
Phase 2 plan with its Phase-end list, the Phase 2 Q&A page, the ledger, the start council and the final
reviews, and the code as built. Known items (the Phase-end list, the ledger, the final reviews) are not
counted again below.

One probe ran in the scratchpad, outside the repo, against `src/format/deck.ts` and `src/progress/log.ts`
as they are. A review log saved under any name not ending `.reviews.tsv` reads as a valid table deck:
`ok: true`, no warnings, the first line's fields become side names, and timestamps become the keys.
A progress file is refused ("No side names").

### 1. Dan's first week, walked through

- **Day 0 (one phone).** He installs from the Pages URL. Study opens on Practice, since no mode is
  kept yet. He tries the recipes, as the Guide's recipe text suggests ("switch Study to Review to
  study them on a schedule"), adds his public repos, and ticks "This repo's progress is mine" on
  each. The tick reads the logs at once.
- **Day 1.** He opens Review. Every grade is kept on the device before the card moves on. Offline
  works: the first card comes from IndexedDB and the log read runs in the background.
  - **Finding 1 bites here.** If he graded any recipe card on day 0, Review's decks are now the
    recipes alone. His own repo's decks have no history, so they stay out until he ticks them under
    Study settings, which is folded on a phone.
  - **Finding 2.** If he did tick them, new cards are dealt one per deck in turn. With a file per
    chapter, he gets a word from every chapter on day 1.
- **Day 1, evening (saving).** In the Library he opens each deck's progress line and taps Export.
  The note names the path to commit. He then uploads each file to GitHub by hand from the phone's
  browser, one file per deck (finding 5). A refresh says "In the repo's log." This holds in the tests
  and a scratch run, but has never been tried on a phone (known: the phone-check row).
- **Day 2.**
  - **The deck set shrinks.** Any deck that got no grade on day 1 (he stopped early, or had more
    decks than 20 new cards cover) drops out of Review without a word (finding 1).
  - **The second Export clashes.** A second Export of the same deck downloads under a name the
    browser has changed, for example Chrome's `words.reviews (1).tsv`. Uploaded as it is, it isn't
    the log, and the Library then reads it as a deck (finding 4).
- **Day 3 (the iPhone).** He adds the repo and has to remember the tick: nothing hints that the repo
  holds his logs (finding 6). Once ticked, the hand-committed logs give him his schedule. To carry
  over reviews he didn't commit, the deck's own log can't be imported into a deck with no history
  there. Only Settings' progress file works, and moving a file from Android to iPhone is its own
  chore (finding 3).
- **Days 4–7.** Each day: Review, Export per deck, then the uploads. Two devices stay consistent,
  because neither ever deletes its kept reviews and the union heals overwrites. The cost is the
  chores, not lost data.

**Verdict.** The core works: Review offline, grades kept at once, and the log's read, export,
merge and replay. But the deck-set default (finding 1) and the per-deck deal (finding 2) are what
Dan will see first. The hand commit is heavier than his item-3 words suggest he expects (finding 5).

### 2. Are the Phase 2 scenario statuses honest?

Mostly yes. S05, S07, S10, S15, S20, S21, S23, S55, S56 and S57 read true. S12's unkept promise, S22's
one engine and S26's weak proof are known from the final spec review, and I agree.

Three statuses don't hold:

- **S25 "built"**, and the Outline's "each deck's progress … imported": a deck's own log can't be
  imported into a deck with no history on this device (finding 3).
- **S27 "planned (Phase 7)"**: its Situation, the limit reached without a token, is the app today.
  The Library's half is built under S61; Phase 2's new log reads don't say so (finding 7).
- **S13**: its status points to Phase 1's step 9, which has passed (finding 9).

No scenario row covers Review's own deck choice (R4), the deal order (goal 5), or Study opening on
its last mode (R5). That is why findings 1 and 2 reached the end of the phase unseen.

### 3. Findings

Severity: C = Critical, I = Important, M = Minor.

| # | Sev | Where | What, and why it matters | Fix | Decision |
|---|---|---|---|---|---|
| 1 | I | `src/study/review.ts:218-223` (pinned by `src/study/review.test.ts:277-279`), `src/ui/study/StudyPage.tsx:215`, spec `:279-286` | **Review's default shrinks to the decks with history.** Before any choice is kept, the first graded deck anywhere narrows Review from "every deck from a repo or a paste" to "only decks with history". Grading a recipe first, as the Guide invites, leaves Dan's own repo out. One partial session drops every deck not yet graded. A deck added later (a new chapter file) never joins until ticked in a folded panel (`reviewChoicesFor`'s "joins once it has history", `:225-231`), on each device. Nothing says so, and the start council's "N due in decks not ticked" was not built. This is the opposite of start council goal 4's "defaulting to every deck from a repo or a paste". | Default to every deck from a repo or a paste, less those unticked, so new decks join. The recipes join only when ticked or with history. Rewrite `review.test.ts:277`. Add a scenario row, and a Guide line on Review's decks. | **Dan's** (R4, decided without Dan). Vibed: rule it in step 4 and log it. |
| 2 | I | `src/study/review.ts:53-59,131`; spec `:284-286`; Q&A R4 | **New cards are dealt in turn per deck, not per subject.** With Chinese split a file per chapter (the spec's own `hsk1/chapter-3.txt`), day 1 brings a word from each chapter, and Chinese takes 12 of every 15 new cards if it has 12 decks to orgo's 1 and data science's 2. Goal 5 wanted each subject to get cards daily. The final spec review's walk-through reads it as "across Chinese, o-chem and data-science", which the code doesn't do. | Deal in turn across repos (or top folders), and within each, deck by deck in path order. Pin it with a two-repo test, and add a scenario row. | **Dan's** (R4 / goal 5, decided without Dan; it changes what he studies every day). |
| 3 | I | `src/ui/progress/DeckProgress.tsx:105`; `e2e/progress.spec.ts:76-84`; spec `:381-382`, S25 `:509`, Outline `:474` | **A deck's Import exists only once the deck has history on this device.** That is goal 14's line, which hid the Import with the line. A second phone can't import `words.reviews.tsv` into the deck. The e2e test passes only because Settings' progress file lands first ("The deck's line now shows"). Settings refuses a plain log ("isn't a progress file"). A deck file renamed in the repo leaves its kept reviews under "Progress for decks no longer here", with no way into the renamed deck until it has been graded once. | Offer Import for every deck that isn't this app's own, folded per repo entry so goal 14's clutter stays down. Add an e2e test on a fresh device that imports the deck's log straight into the deck. Set S25 to built only then. | Fix (Tier 2). |
| 4 | I | `src/ui/library/refresh.ts:50-52` (`isDeckCandidate`), `src/ui/progress/DeckProgress.tsx:70`, `src/progress/log.ts:60-72` (no header line) | **The day-2 Export of a deck likely downloads as `words.reviews (1).tsv`.** Phones keep the last download, so the browser renames the new one: Chrome appends ` (1)`, and Safari likely does the same. Uploaded to GitHub as it is, it isn't the log: the app keeps the old one and goes on saying "N reviews kept on this device". The probe shows that file then reads as a deck, keyed by timestamps. It is listed in the Library and dealt in Practice's all-deck default. | Skip any file whose first line parses as a log event in the refresh, naming it: "a review log: to count, name it `<stem>.reviews.tsv` beside its deck". Say in the Export note and the Guide to delete the earlier download first. Optionally add a "Copy log" button with a link to the log's edit page on github.com: a link, not a request. Check at the phone check. | Fix (Tier 2); the Guide line Tier 3. |
| 5 | I | Q&A item 3 (`2026-11-30-flashcards-phase-2-qa.md:12`); spec `:237-242`; `DeckProgress.tsx:68` | **The save loop is one Export and one hand upload per deck per day, from a phone, until Phase 7.** Phase 7 comes after Phases 3–6. Each Export also lists the tree, so it costs one of 60 requests an hour (known as M12). Dan's words, "making my repos public so no real token is needed", hold for reading only. Committing progress needs a token even for a public repo. In practice the device is the store, and Settings' Export is the backup. | At the phone check, ask: keep Phase 7 last, or bring its progress commit (his own plan: paste a fine-grained token) ahead of Phases 3–6? Until then, the Guide should say the daily commit is optional and when it is worth doing. | **Dan's** (phase order, his item 3). |
| 6 | M | `src/ui/library/LibraryPage.tsx:495-503` | **An unticked repo whose tree holds `*.reviews.tsv` gives no hint.** On a second device every card shows as new until Dan remembers the tick, and the per-deck line says only "export to keep a copy". | Under an unticked box, show "This repo holds N review logs; tick if they're yours", from the tree the refresh already listed. No log is read, so S55 holds. | Fix (Tier 2). |
| 7 | M | spec S27 `:511`; `src/ui/progress/DeckProgress.tsx:78`; `src/ui/study/useReview.ts:143-145`; `src/progress/mine.ts:115-119` | **S27's status and Phase 2's limit messages.** S27 is "planned, Phase 7", but its Situation, the limit reached with no token, is today's app, and Phase 2 added untokened requests: Review's start and each Export. When the limit is hit, Export says "Couldn't reach GitHub" with no reset time. `RateLimitError` carries one, and the Library's refresh already says it. | Name the limit and its reset time in Export's note. Update S27's status: the Library's half is built under S61, and the log reads come with this fix. | Fix (Tier 3 words, plus a test). |
| 8 | M | `src/ui/study/useReview.ts:172-182` | **No undo for a mis-tapped grade.** On a phone, Again sits beside Hard. The grade is kept and the card moves on, so the slip enters the schedule for good. Anki has Undo, and the spec doesn't mention one. | Add a Later row, or an Undo that drops the last unsaved record before it is exported. | Dan's call. Later is fine. |
| 9 | M | Q&A *Waiting on Dan* (`2026-11-30-flashcards-phase-2-qa.md:52-55`); spec S13 `:497` | **What waits on Dan is out of date.** The page lists only Phase 1's checks. The Phase-end list's phone-check row, Review offline plus Export, commit and Import on each phone, waits on Dan but isn't listed there. S13's status still points to Phase 1's step 9. | List the Phase 2 phone check, and the questions from findings 1, 2 and 5, under *Waiting on Dan*. Reword S13's status. | Fix (Tier 3). |

### 4. Rulings decided without Dan: which are really his

**Really his.** Each changes behaviour he'd notice every day:

- **R4's default deck set** (finding 1).
- **R4 and goal 5's deal order** (finding 2).
- **The homograph prompt.** This is the known row "Phase 1 Task 20, carried to Task 12 … Minor, or
  Dan". 行 xíng and 行 háng both prompt "行" in the HSK recipe's Hanzi direction, so he grades
  guesses, and they can come back to back. It is still open and still Dan's. Vibed, it needs a ruling
  or a question before the PR, not the Phase-end list's limbo.

**His to notice, fine as the agent's:**

- **R1:** the tick, once per repo per device. Finding 6 softens it.
- **R5.**
- **R9 and R17:** an Export refused over lines it can't read, or over 10 MB.
- **R14:** "Read them all".
- **R18:** the fork warning.
- **R20:** the export's wording.
- **R21:** typed answers. It loosens Good within Q&A 8's "loose check", and Dan's grade wins.
- **R23:** unticking forgets the cached log.
- **R6 and R10:** the backslash before `= + - @ "`. His own R and Python scripts must drop it. This
  is documented in `docs/deck-format.md`.

**Not noticeable in daily use:**

- R2, R3, R7, R8, R11, R12, R13, R15, R16, R19, R22, R24 and R25.
- The cap rulings in the ledger: Task 0a's case-insensitive clear; Task 8's and Task 9a's process
  rulings; Task 13's "the Progress region counts Review's decks".
- Task 14's ruling that a log a full tree no longer lists is emptied. Dan sees it only if he deletes
  or moves a log, and then the repo is rightly the truth.


## Reliability

## Phase 2 end council: reliability

Reviewer: reliability. Read-only over `c49a840..e5cc472` on `phase-2`. I read the spec, AGENTS.md,
`docs/architecture.md`, the code as built, the Phase 3–7 plans where they touch the store, the
Phase-end list and the ledger. Known rows (the Phase-end list, the ledger, the final reviews) are not
counted again. Where a sibling end-council report overlaps, it is named.

**Probes** were run in a scratch clone with its own `node_modules`
(`scratch/p2-council-end-rel/`;
`repo/src/probe/sim.ts`, `repo/e2e/probe-perf.spec.ts`, the copied tests in `probe-keep/`, results in `perf-*.txt`).
- `sim.ts` simulates a year of daily Review with the app's own `applyReview`: 10 decks × 400 cards,
  2 directions, 20 new a day, grades again 10%, hard 5%, good 80%, easy 5%. That gives **57,117 events**
  (about 156 a day), 3.6 MB of log text, and 9.5 MB of `unsaved` records as JSON.
- Node (Vitest, Apple M1 Pro):
  - `replay` of all 10 decks takes **1.03 s**. ts-fsrs's `review()` alone is 0.77 s (13.6 µs a review).
  - `mergeLogs(cache, unsaved)` over 10 decks takes 0.18 s, and `buildReview` given the states 8 ms.
  - `buildReview` without states takes 0.99 s.
  - One deck's `readProgress`, which each grade's recount runs, takes 20 ms.
  - The Library's per-deck reads take 0.49 s, Settings' Export 0.34 s, and reading the whole text 0.13 s.
- Chromium (Playwright, the production build, the store seeded, a ticked repo, GitHub aborted):

| | CPU ×1 (M1 Pro) | CPU ×4 (CDP throttle) | Phone (×3–5 of ×1) |
|---|---|---|---|
| App load to Review's first card | 2.7 s | 6.6 s | about 8–13 s |
| Long tasks after the first card | 0.85 s, one of 0.79 s | 10.2 s over 16 s, one of 3.6 s | a 3–4 s freeze |
| A grade to the next card | 0.17 s | 0.18 s (then 81 ms) | fine |
| Library: 10 progress lines | 1.5 s | 2.5 s (2.0 s of long tasks) | about 4–7 s |
| Settings' Export progress | 2.0 s | 3.2 s | about 6–10 s |

- **Time zones:** the unit suite passes under `Pacific/Kiritimati` (+14), `Pacific/Pago_Pago` (−11),
  `Australia/Lord_Howe` (a 30-minute DST), `Asia/Kathmandu` (+5:45) and `America/St_Johns`. The
  failures seen were load flakes (finding 6).

Severity: as AGENTS.md defines it. "Forward" findings are about a later phase's listing on Phase 2's
store.

### Findings

#### 1. Review's start replays every deck twice on the main thread, and reads a year's history five times. Important.
- **Where:**
  - `src/ui/study/useReview.ts:136-142`: `recount()`, then `refreshLogs`, then `build(true)` and
    `recount()`, whatever `refreshLogs` found. For a learner with no ticked repo, `refreshLogs`
    returns at once, so the second replay follows the first immediately.
  - `src/ui/study/useReview.ts:114-126` and `src/progress/replay.ts:247-259`: `build` replays each deck
    through FSRS.
  - `src/ui/study/StudyPage.tsx:195-199`: Study's `loadReviewLogs`.
  - `src/progress/mine.ts:59-123`: `refreshLogs` says which decks it couldn't check, never which it
    changed.
- **Scenario:** Dan, a year in, opens Review on his phone (57k events, 10 decks).
  1. Study's read and the first replay come before the first card: about 8–13 s.
  2. The first count then reads every deck again.
  3. `refreshLogs` reads every cached log.
  4. `build(true)` reads every deck and replays them all again. It is a 3–4 s freeze, measured at
     3.6 s under the ×4 throttle, while he looks at card 1.
  5. A last `recount` reads every deck once more.
  - The rebuild is thrown away whenever its queue matches, which it does unless a log changed.
  - `historyWork.test.tsx` pins "replays nothing more" only with a card already graded. The
    ungraded path, the common one, is unpinned.
- **Fix, cheapest first:**
  - (a) `refreshLogs` also returns the ids whose cache it rewrote. `useReview` rebuilds and recounts
    only when one is in the session. This removes the freeze in the usual case. Add a test that an
    ungraded start with nothing changed replays each deck once.
  - (b) The first count comes from the logs already read, not a ten-deck re-read.
  - (c) Later, from the phase-end list:
    - memoise each deck's replay by (cached sha and `readAt`, the unsaved count, retention), or replay
      incrementally from the last state;
    - or run `replay` in a module Worker (CSP `worker-src 'self'`).
  - Simplicity's finding 9 (drop the `takeLogs` hand-off) would add one more ten-deck read. The
    measured cost is in the second replay, not the hand-off.

#### 2. GitHub's 60-second cache can make R20's "current" false, and the phone check's Refresh shows the old state. Important.
- **Where:**
  - `src/github/client.ts:95`: `fetch` with no `cache` option. GitHub answers trees and contents with
    `Cache-Control: public, max-age=60` (checked today with `curl -I`), so the browser reuses an answer
    for a minute without asking.
  - `src/progress/mine.ts:88`: a matching sha keeps the copy current.
  - `src/ui/progress/DeckProgress.tsx:31` and `:68`, and `src/progress/transfer.ts:68`: the Export
    lists the tree first, then names the file as the one to commit in place.
- **Scenario A, the Phase-end list's phone check:**
  1. Export (this lists the tree).
  2. Commit the file on GitHub, then Refresh within the minute.
  3. The tree comes from the cache: the copy reads "current", the line still says "N reviews kept on
     this device", and the check reports a bug that isn't one.
  - This fails safe, but costs a debugging round.
- **Scenario B, two devices:**
  1. Phone B commits its export.
  2. Laptop A, whose tree read is under a minute old, exports. Its Export's `refreshLogs` gets the
     cached tree, the copy is "current", and the line says "Commit it as … in place of the one there".
  3. A's file lacks B's reviews, so committing it drops them from the repo's log.
  - B still has them in `unsaved`, which nothing deletes in Phase 2. But any device that refreshes
    meanwhile replays without them, and B's copy is the only one left if B is a Safari tab that gets
    cleared.
- **Known in part:** the plan's Review Focus 5 accepted a minute's delay before R20 existed. R20's
  guarantee, decided to stop exactly this overwrite, rests on that freshness.
- **Fix:** move Phase 7's planned no-token `cache: 'no-cache'` (Phase 7 plan :1529) into
  `exchange()` now. Every answer is then revalidated by ETag. Also check whether GitHub counts an
  unauthenticated 304 against the 60 an hour. A test like Phase 7's (`spy…cache` is `'no-cache'`).

#### 3. Forward, Phase 6: reminders replay every deck seven times at every sync. Important.
- **Where:** the Phase 6 plan `:1533`, where `planReminders` calls `buildReview(studied, logs, at,
  settings)` once per reminder time, with no states. `syncReminders` (`:1552`) runs at start, on each
  hide and show, and on a Settings change.
- **Measured:** `buildReview` without states takes 0.99 s for a year of 10 decks, so seven times is
  about 7 s on an M1. In an Android WebView, at ×3–5, that is 20–35 s of CPU each time the app goes to
  the background. That means a frozen screen on resume and battery spent on a hidden app.
- **Fix:** a forward note on Phase 6's Task 2.
  - Replay each deck once (`replay(logs, now, retention)`), then pass those `states` to every
    `buildReview(…, at, settings, states)`. States replayed at `now` are the same at any later `at`,
    since no event is dated after `now`.
  - A test that counts one replay per deck per sync, as `historyWork.test.tsx` counts them.

#### 4. Forward, Phase 6: the clipboard backup passes Android's clip size limit after about four months. Important.
- **Where:** the Phase 6 plan's Task 5 (`:2351`). It copies with `navigator.clipboard.writeText`
  (`:2847`), and "shows the text to copy by hand when the clipboard refuses" (`:2588`).
- **Measured:** the backup's JSON of per-deck `writeLog` texts is 0.60 MB after 90 days, 1.5 MB after
  180 days and 3.9 MB after a year. Before Phase 7, every review is in the backup. Gzip and base64 bring
  a year to 0.72 MB.
- **Failure:** Android hands a clip to the system through Binder, whose transaction buffer is 1 MB per
  process. A clip of a few MB fails (`TransactionTooLargeException`) or is dropped. Copying by hand
  from a textarea goes through the same clipboard.
  - That is exactly when the backup matters: before a reinstall, which deletes everything (kickoff
    council R2, Critical).
- **Fix:** Phase 6's start council, as a forward note on Task 5.
  - Back up to a file: Phase 2's progress file, through the save-file plugin already among Dan's
    three calls, or the share sheet.
  - Or compress and say the size. Size the test fixture to a year, not a handful of reviews.

#### 5. Forward, Phase 7: the cache write is safe within a tab only, and once saves delete `unsaved` a refresh in another tab can drop committed reviews from the device. Important.
- **Where:**
  - `src/progress/mine.ts:85, :112`: `putLog` replaces the cached record with what this refresh read.
  - `src/store/reviews.ts:54-63`.
  - The Phase 7 plan `:69-73` and `:4778-4790`: its fix for start council reliability 2 is `serialised`,
    a module-level `Map`, so one lock per tab.
- **Scenario, Phase 7 with two tabs, or Android's installed app and a Chrome tab, which share the
  origin's storage:**
  1. Tab B's `refreshLogs` (Review's start) reads log L0.
  2. Tab A's save commits L1, caches it, and deletes the committed records by id.
  3. Tab B then caches L0 over L1.
  - Those reviews are now nowhere on the device until a refresh reads L1. Offline, they are gone, and
    the cards come back due.
  - Finding 2's minute-old cached answers widen the window.
  - Phase 2 is safe today only because nothing deletes `unsaved`.
- **Fix:**
  - **Now, in Phase 2's store:** a compare-and-set write. `refreshLogs` passes the record it read, and
    one readwrite transaction writes only if the record is unchanged. IndexedDB serialises that across
    tabs. Fold in the Phase-end list's `putLogIfMine` (Task 9 re-review N2): the same transaction.
  - **In Phase 7:** take the save lock with `navigator.locks.request('flashcards:save:' + repoKey…)`,
    prefixed because the Pages origin is shared. Add a forward note on Phase 7's Task 8, and a test
    with two connections.

#### 6. Tests that wait on the wall clock fail under load: reproduced. Minor.
- **Where:**
  - `src/ui/progress/historyWork.test.tsx:124`: a `waitFor` capped at 15 s, inside a 60 s test, over
    108k events in jsdom and fake-indexeddb.
  - `src/ui/library/LibraryPage.test.tsx:131-134`: `settle()` is a 50 ms sleep, then the test asserts
    the end state (`:195-196`, and 4 more users).
  - `src/ui/library/LibraryMine.test.tsx:151` is the same kind.
- **Reproduced:**
  - The machine was at a load average of about 120 from other agents. Running the full suite three
    times in parallel failed 3 of 3: historyWork both tests (29–30 s against the 15 s cap), and once
    LibraryPage's "I2 … Remove stops it". There, `listDecks()` still held deck `b`, because Remove's
    `forgetRepo` hadn't run within the 50 ms.
  - One of 7 single full runs failed the same way (plus "R5: Remove right after Add").
  - Each file passes alone.
  - CI's runner takes 3.9 s for historyWork's first test, about 4× headroom.
  - A red CI run reopens the newest closed task (AGENTS.md step 7), so a flake is costly.
- **Fix:**
  - historyWork: simplicity's finding 13. A small fixture counts the same calls; drop the 15 s cap.
  - `settle()`: wait for the Remove's last write (the `removing` mark gone: `waitFor(async () =>
    expect(await listRemovals()).toEqual([]))`), then assert, never after a fixed sleep. Leave the
    absence-after-a-sleep waits (Task 14 spec M4(b)) for the known row.

#### 7. Two tabs, or Android's installed app and a Chrome tab, each deal the same cards and a full day's new ones. Minor.
- **Where:** `src/ui/study/useReview.ts:117-125` builds the queue once from the device at the session's
  start. `src/study/review.ts:112-131` counts `newToday` then. No tab hears another's grades.
- **Scenario:** Review is open in both.
  - Each tab's queue holds the same due cards and the same first new cards. Grading in both logs two
    reviews of one direction minutes apart, which FSRS counts as a same-day re-review and which changes
    its stability.
  - The day's new cards can reach twice `newPerDay`.
  - Nothing is lost or duplicated as a record. The schedule is skewed.
- **Fix:**
  - A `BroadcastChannel('flashcards')` message from `addUnsaved`. A session that hears one for a
    direction it still has queued drops it, and counts it toward the day's new cards.
  - Or say "Review is open in another tab" via the same channel.

#### 8. A rollback below DB_VERSION 2 reads as "private browsing", which invites the clear that loses every review. Minor (for the merge's runbook now).
- **Where:**
  - `src/store/db.ts:131-134`: any failed open, a `VersionError` from a newer database included,
    reports `failed`.
  - `src/ui/notices.ts:12` then says "This browser won't let the app keep anything on this device
    (private browsing can do this) … progress can't be kept."
  - Phase 1, live now, has the same code.
- **Scenario:** a bad Phase 2 deploy is reverted on `main`.
  - Every device that ran Phase 2 holds a v2 database that Phase 1 can't open. The Library shows no
    repo decks, and the notice blames the browser.
  - A learner who clears site data, or reinstalls the PWA, "to fix it" deletes every review. Before
    Phase 7, those exist nowhere else.
- **Fix:**
  - The merge runbook gets one rule, never relaxed: never deploy a build whose `DB_VERSION` is lower
    than one deployed; roll forward instead of reverting a merge that raised it.
  - In code (phase-end list): report `VersionError` as its own trouble, with a notice like "This
    device holds data from a newer version of the app. Reload to get it; don't clear this site's data."
  - Optional: a CI check that `DB_VERSION` never falls below `origin/main`'s.
  - No later phase plans a bump (drafts and records by id use existing stores), so the rule matters
    mostly at this merge.

#### 9. A repo removed and added back in another spelling leaves its device-only history out of Review. Minor.
- **Where:**
  - `src/ui/library/LibraryPage.tsx:374`: the one-spelling check covers listed entries only.
  - `src/store/reviews.ts:25` and `src/progress/mine.ts:142-146`: history is looked up by the exact
    deck id.
- **Scenario:** Dan removes `Learner/decks`, keeping its reviews when Remove asks, then adds
  `learner/decks`.
  - The decks get new ids, and Review deals every card as new.
  - The old reviews sit under "Progress for decks no longer here".
  - Recoverable: Settings' Export, then Import, maps them by `deckKey`. But nothing says so, and Review
    has meanwhile dealt known cards as new.
- **Fix:** on Add, when `progressDeckIds()` holds ids of the repo in another spelling, add it in that
  spelling, or refuse with today's "add it spelled …" sentence.

#### 10. The browser's answer to "keep this site's storage" is dropped. Minor.
- **Where:** `src/store/persist.ts:4-12`; the callers are `src/ui/start.tsx:20` and
  `src/ui/study/useReview.ts:127`, which `void` it.
- **Scenario:** Dan studies in a Safari tab, not added to the Home Screen.
  - Safari can clear a site's script-written storage after 7 days without use. `persist()` says no
    there, but nothing on screen says so.
  - The progress line's "kept on this device only; export to keep a copy" is the same either way.
  - Security's F3 notes the same refusal under quota pressure.
- **Fix:** keep the answer, for example in the `askPersistentStorage` result held by AppData. When it
  is no and reviews are kept here only, Settings and the progress status add: "This browser hasn't
  agreed to keep them; add the app to the Home Screen, or export."

### The four questions

1. **Lost, duplicated or silently dropped history.** Phase 2's code has no path beyond the known rows.
   - `unsaved` is append-only: nothing in `src/` deletes it, and `resetDb` is the known F6 row.
   - Unticking removes only the cache.
   - Imports dedupe by line; the progress-file round trip is the known 9a M7 row.
   - Remove keeps progress, and finishes after a kill.
   - A grade is kept before the card moves, so a kill loses at most the grade not yet kept, with its
     card still due. The relaxed durability is known (F5).
   - The Phase 1 → 2 upgrade only adds stores. Phase 1's records read through the shape guards
     (`withFlags`, `elementsOf`, `getReviewChoices`), and a Phase 1 tab yields to the upgrade.
   - The gaps found are freshness (2), two tabs (7), spelling (9), and two upgrade-adjacent risks
     (8, 10).
2. **Phone speed, a year across 10 decks.**
   - A grade is fast: 0.17 s to the next card.
   - Review's start is not: about 8–13 s to the first card, then a 3–4 s freeze (finding 1).
   - The Library takes about 4–7 s, and the Export about 6–10 s.
3. **Tests.**
   - Dates are pinned (fake clocks at 09:00 local, setFixedTime in e2e).
   - Five unusual zones pass, and locale text is compared through `readTime` itself.
   - The weak spot is wall-clock waits under load (finding 6).
4. **Phases 3–7 on this store.**
   - No later phase bumps `DB_VERSION`, and Phase 7's records by id use the existing key path. Both
     are good.
   - Three listings need forward notes: Phase 6's reminders (3), Phase 6's backup (4), and Phase 7's
     lock (5).
   - Phase 2 can make the cache write safe now (5).


## Security

## Phase 2 end council: security

Reviewer: security. Read-only, over `c49a840..398b9d0` on `phase-2`. I read AGENTS.md (*This project*,
*Reviews*, *Stops*), the spec's *Constraints*, *Deck repos, tokens and security* and *Studying and
progress*, `docs/architecture.md`, the start council's security part and *Decisions*, the Phase 1 end
council's F4 to F6, the Phase 2 Q&A page, the plan's Phase-end list and the ledger, the final reviews,
and the code as built. Known items (the Phase-end list, the ledger, the final reviews) are not counted
again below.

Probes ran in a scratch clone with its own `node_modules`
(`scratch/p2-council-end-sec/`):
`repo/src/render/probe-sec.test.ts` (what deck HTML keeps), `repo/src/progress/probe-sec.test.ts` and
`repo/e2e/probe-sec.spec.ts` (a crafted progress file, in Vitest and in Chromium against a build; the
accessibility tree), `repo/src/progress/probe-lo.test.ts` with `lo/` (exports opened in headless
LibreOffice), and read-only `npm view` and `npm audit` against the registry. The main repo was not
touched. Nothing is left running.

"Verified" means run here. "Unverified" means not run here.

### Security checklist (Phase 2 as built)

- **Secrets: fine.** Phase 2 holds no token and sends no `Authorization` header. `src/` has no
  `localStorage`, `sessionStorage`, cookie, `postMessage` or `BroadcastChannel` (grep). Fixtures use
  example owners. No guard file changed in the phase: hooks, `gitleaks.toml`, `leakcheck.py`, CI,
  `eslint.config.js`, `index.html`'s policy, `vite.config.ts` and the `Makefile` are all untouched
  (empty `git diff --stat`). The exports carry the learner's typed answers (F7).
- **Permissions: fine, with findings.** Nothing writes to GitHub. The one new grant is the per-repo
  "This repo's progress is mine":
  - it is no until ticked, and never for `APP_REPO` (`mine.ts:18-22`);
  - it is keyed by `repoKey`;
  - an untick forgets the cached logs in the same transaction (`reviews.ts:89-104`);
  - a fork warns (R18).

  Gaps:
  - A backup round trip outlives the untick (F2).
  - A sibling Pages site (S1, accepted by Dan at Q&A item 2) can now also plant "mine" answers,
    unsaved events and cached logs. Phase 7's write-access check is the only gate before they become
    commits.
- **Network exposure: fine.**
  - The new requests are `forkOf` (the repo answer `defaultBranch` already reads), and the tree and
    log reads for ticked repos.
  - All go through `src/github` to `api.github.com`, with no token. No `fetch` exists outside
    `src/github`.
  - The built policy and the worker's routes are unchanged. `ts-fsrs` and `srs-kit` make no request.
- **Failing closed: fine, with findings.** These all fail closed:
  - Export is refused over unreadable or too-large logs, and warns when a log is stale or unchecked.
  - A refused grade keeps the card, and says so.
  - A refused untick stays ticked, and says so.
  - Meta records not of their shape read as none (`mineKeys`, Review's choices, 9756aa8).
  - Imports over their byte limits are refused before the file is read into memory.

  Gaps:
  - A progress file's deck count is unbounded, and its effect is permanent (F1).
  - A ticked repo's cached logs have no total bound (F3).
- **Injection: fine, with findings.**
  - There is no new HTML sink: only `SideValue`'s two `dangerouslySetInnerHTML` remain, as in
    Phase 1.
  - Log problems reach the screen as line numbers only. Their 40-character quotes are never shown.
  - Every free-text log field, and the progress file's deck id, goes through `escapeField`.
  - Re-verified at HEAD in LibreOffice: **0** formula cells in the app's progress file and deck log,
    under three import settings (the default, "Evaluate formulas", and "Evaluate formulas" plus
    "Trim spaces"). A raw control file with the same 24 hostile fields gave 17, 17 and 20.
  - Gaps: deck HTML can still pose as the app's controls (F4); `local:` deck ids aren't checked (F1).
- **Logging: fine.**
  - `src/` has no `console.*` (grep).
  - `srs-kit`'s one `console.error` (`schema-CgTDED3c.js:75`, also in `ts-fsrs`'s UMD build) sits on
    the async Standard Schema path, which the synchronous replay never takes.
  - Errors shown are fixed sentences, or the browser's own words for a storage refusal.

### The start council's security decisions in Phase 2's scope

| Decision | Built? |
|---|---|
| Security 5: Task 9 at Tier 1 (it decides which logs are trusted) | Yes: plan:5089, two axes, then the security checklist and a re-review (ledger) |
| Security 12: the `make add` age rule, to the phase-end list | Carried and still open; it is due before Phase 3's first step (F5) |
| Security 13: export escapes formula signs and says so; import reverses it | Yes (`log.ts:13`, `:38-55`; R6, R10). The note sits beside Settings' and the deck's Export, not the left-behind progress's (F7). Re-verified at HEAD (checklist, Injection) |
| Security 1 to 4 and 6 to 11 | Token work, Phase 7's (listed at the head of its plan); not checked, per the brief |
| Phase 1 end council F5 (deck classes, live regions), landing in P2 | Yes, Task 0c (`markdown.ts:141-183`). Chromium's accessibility tree shows no live region from deck HTML, and `<marquee>` is not exposed as one. Its stated aim is overstated (F4) |
| Phase 1 end council F4 / reliability 6 (storage only grows), landing in P2 | Yes: Task 8a's media prune, and Task 14's storage use in Settings |

### Tiers against AGENTS.md's Tier 1 scope and the retro

Each commit's files were mapped to its `Plan:` task:

| Task | Tier | Tier 1 scope or retro rule touched | Right? |
|---|---|---|---|
| 0a | 1 | `src/github/ref.ts`, `repo.ts`, `raw.ts` | yes |
| 0b | 2 | moved `resolveUrl`, the sanitiser's URL rule, out of `src/render/`; edited `markdown.ts`'s import | **under** (the final review's I1; R22 fixed the rule, not this review) |
| 0c | 1 | the sanitiser | yes |
| 6 | 1 | the log's writer and merge (retro) | yes |
| 7 | 2 | adds the first new runtime dependency (`ts-fsrs`, `srs-kit`) | borderline: no Tier 1 rule names dependencies; the start council's package audit stood in for the checklist (F6) |
| 8, 8a, 9, 9a, 14 | 1 | store, prune, whose log counts, import | yes |
| 12, 12a | 2 | pure queue and typing check | yes |
| 13 | 2 | `addUnsaved` on every grade (the only copy until an export); new meta records `review` and `mode` | **under** (the final review's M11, which acted as the missing Tier 1 pass; its I1 fix to the grade path was never re-reviewed) |
| Phase end fix wave | 1 | `refreshLogs`, `progressOf`, the grade path's recount | yes (`final-fix-wave-rereview.md`) |

The retro's "stores, merges or deletes a learner's data" rule exists only in plan text, not in
AGENTS.md's Tier 1 line, so each new plan must re-apply it by hand. That is how Task 13 slipped (F6).

### What a hostile public repo can do to a learner who ticks it "mine" by mistake

**It can:**
- **Become the learner's schedule.** Its logs are read, cached and replayed as theirs. Reviews graded
  Easy far ahead bury cards. Reviews dated today use up the day's new cards. `rename` and
  `rename-side` lines alias keys and side names, so the learner's own reviews kept on the device
  join other cards' histories. Unticking undoes all of this (R23), except through a backup (F2).
- **Block that deck's Export.** One unreadable line, a log over 10 MB, or a stale read refuses or
  warns the deck's Export while the box is ticked. Settings' Export progress still backs everything
  up, so nothing is lost.
- **Fill storage and time.** It can commit as many logs as it has decks, each up to 10 MB. Only
  GitHub's 60 requests an hour, and the learner's refreshes and Review starts, pace the reads. Each
  Library load and each Review start then sorts each deck's whole log (F3; not measured).

**It can't:**
- **Run future-dated reviews.** They wait (`replay.ts`, `histories`: `e.time > until`), so a log dated
  2099 doesn't push the learner's own reviews' times (`useReview` logs at `state.lastReview`, which
  comes only from events up to now).
- **Reach the page:** log text is never put into HTML, and problems show as line numbers.
- **Trigger reads of other repos:** `mineByBranch` reads only the ticked repo, any spelling of it.
- **Get anything sent to it:** every read goes to `api.github.com`.

**A crafted progress file**, which the learner must import themselves:
- **It may name any deck id.** These include `local:` ids with any characters: a right-to-left
  override, a NUL, ".." and 100,000 characters were all stored (verified).
- **Its byte bounds hold:** 50 MB for a file, 10 MB for a deck.
- **The number of decks isn't bounded,** and imported reviews can't be removed in the app (F1).
- **Its `rename` lines re-route a deck's history for good,** and from Phase 7 its reviews are
  committed as the learner's (F8).

**Deck HTML:**
- **Classes:** only the renderers' survive, and app CSS colours only `hljs-*` (checked against
  `styles.css` and KaTeX's CSS).
- **Live-region roles:** gone.
- **Still possible** (verified): the legacy presentational attributes; MathML's colour and size; a
  link as `role="button"` with an `aria-label` and a positive `tabindex`; landmark roles; ARIA
  references holding raw ids (F4).
- **Contained:** `contain: paint` and `overflow: clip` keep it all inside the card, and links open in
  a new tab with no opener.

### Is every exported file safe to open in a spreadsheet, and to commit?

- **In a spreadsheet: yes in LibreOffice** (0 formulas, three settings, at HEAD). The files are the
  deck's `.reviews.tsv` from the Library or from left-behind progress, and Settings' progress file.
  - Every free-text field goes through `escapeField`: key, direction, new key, old and new side,
    typed answer, and deck id.
  - Times are rewritten by `toISOString`. Events and grades are fixed words.
  - The blob's type is `text/tab-separated-values`, so a `blob:` URL opened in the tab shows text,
    never HTML.
  - Excel, Numbers and Google Sheets are unverified. Excel is installed on this Mac; I didn't open
    it, since it was not running and would have written to its recent-files list (F7).
- **To commit: the content is safe,** and nothing secret is in it. But the file is the learner's
  study history: every review time and typed answer, and, for the progress file, every deck id,
  pasted decks' names included. About says to "commit beside the deck in your own repo" and
  "Nothing sends it anywhere". Nowhere does the app say that a log committed to a public repo (Dan's
  plan for his decks, Q&A item 3) publishes that history (F7).

### CI and the supply chain

- **`ts-fsrs` 6.0.0 and `@open-spaced-repetition/srs-kit` 1.0.0:**
  - `ts-fsrs` is exact in `package.json`. `srs-kit` is pinned exactly by `ts-fsrs` itself.
  - The lockfile diff adds just these two, both resolved from `registry.npmjs.org`, with sha512
    integrity matching the registry's (`npm view`).
  - Both have SLSA provenance attestations. Neither has an install script.
  - Both were published 2026-10-28, before the 2026-11-16 cutoff. 6.0.1 and 1.0.1 (2026-11-22) will
    come through Dependabot's seven-day cooldown.
  - Neither uses `eval`, `Function`, `fetch`, XHR, storage, workers or WebAssembly (grep). The only
    dynamic imports are `ts-fsrs`'s own model files, bundled under `script-src`.
- **The whole lockfile:** 561 packages, every one from `registry.npmjs.org` with an integrity hash.
  The only install script is `fsevents`'s, which never runs.
  - CI and the `Makefile` run `npm ci` with scripts off. `npm ci` checks every hash against the
    lockfile.
  - `npm audit signatures` failed on a registry error (the attestations endpoint for `tinybench`).
- **`npm audit`:** 0 advisories in runtime packages. 4 moderate ones are in the build-only chain
  `vite-plugin-pwa` → `workbox-build` → `glob`, `minimatch`. They predate Phase 2 (no lockfile
  change there), and are Dependabot's to propose.
- **`make add`:**
  - It pins the named package and runs no scripts.
  - It doesn't bound the packages it pulls in (security 12, F5). Phase 3's Task 1 adds
    `read-excel-file` 9.3.17, whose four dependencies are caret ranges (`saxen ^11.1.0`,
    `fflate ^0.8.3`, `worker-f ^0.1.12`, `unzipper-esm ^0.13.3`; `npm view`), so each resolves to the
    newest at add time.
  - Nothing checks a lockfile diff's hosts or publish dates.
- **CI:** unchanged in the phase. Actions are pinned by SHA, the workflow has `contents: read`, and
  checkout sets `persist-credentials: false`. The gitleaks download is pinned by checksum.

### Findings (most important first)

**F1. A crafted progress file can name any number of decks, and what it adds stays for good:
every Library load and Settings' Export then take tens of seconds to minutes. Important (verified).**
- **Where:**
  - `src/progress/transfer.ts:206-238` (`readProgressFile`) and `:264-282` (`importAllProgress`):
    there is no cap on distinct deck ids.
  - `src/github/ref.ts:85` (`isDeckId`: a `local:` id needs only one character).
  - `src/progress/mine.ts:240-249` (`orphanedProgress` reads each id's progress on each Library
    load).
  - `src/ui/progress/OrphanedProgress.tsx:44-52` (one row each).
  - There is no way in the app to remove device progress before Phase 7.
- **Failure:**
  - A file of one-review sections fits about 910,000 decks in R19's 50 MB.
  - In Chromium against a build, 100,000 decks (5.5 MB) took 51 s to import. The Library's
    left-behind list then took 36 s, 52 s after a reload, every load, with 100,000 rows.
  - In Vitest, `exportAllProgress` grew faster than linearly: 0.7 s for 5,000 decks, 37 s for 50,000.
  - The only way back is clearing the site's data, which also deletes the learner's real reviews kept
    on the device.
  - `local:` ids holding a right-to-left override, a NUL, `..` or 100,000 characters are stored, and
    the Library and the download name show them.
  - R19 bounded bytes and the per-deck quadratic, but not the number of decks.
- **Fix:**
  - Refuse a progress file naming more than a set number of deck ids the device has no deck or
    progress for (1,000 is generous for one learner), named in the note, as R19 names a file over
    50 MB.
  - `isDeckId` holds a `local:` name to `safeSegments` and a length cap.
  - The left-behind list shows the first 50, then "and N more".
  - Log it as R26, decided without Dan. A "Forget this progress" control for left-behind decks,
    offered after an Export, can be Phase 7's or a Later row.
- **Decision:** fix now, in the phase end's fix wave. The spec's R19 sentence gains the cap.

**F2. A backup made while a repo is ticked carries its committed log; importing it turns that log
into reviews kept on the device, which no untick forgets. Minor (verified).**
- **Where:**
  - `src/progress/transfer.ts:163-170`: `exportAllProgress` writes `loadReviewLog`, which merges the
    cached committed log while the repo is ticked (`mine.ts:142-146`).
  - `:264-282`: `importAllProgress` keeps every line the device lacks as an unsaved event.
- **Failure:**
  - The probe:
    1. tick a stranger's repo, cache its log;
    2. Export progress;
    3. untick (R23 forgets the cache);
    4. Import that file.
  - After step 4, the stranger's review is back as the learner's own, with the box unticked. A second
    device restoring the same backup gets the same.
  - S55's guarantee ("unticking forgets the logs cached for it, so none counts, or exports as the
    learner's") holds only until the first restore. The reviews can't be removed (F1). From Phase 7,
    if the learner owns the repo (a fork, R18), they are committed as theirs.
- **Fix:** the progress file holds only the reviews kept on the device (`listUnsaved`). A committed
  log is in its repo already, and is read back on a tick. The deck's own Export keeps the merged log,
  as R20 needs. This changes R8's "every deck's progress the device keeps": log it as a ruling.
- **Decision:** the phase end's fix wave, as a logged ruling; else the phase-end list.

**F3. One ticked repo's cached logs have no total bound. Minor (by reading; the storage and time
not measured).**
- **Where:**
  - `src/progress/mine.ts:59-124` (`refreshLogs` reads every changed log of the repo, each up to 10 MB).
  - `src/store/reviews.ts:54-65` (`putLog` stores the parsed events).
  - The decks' 10 MB folder prompt (`refresh.ts:47`) counts deck files, not logs.
- **Failure:**
  - A repo of many tiny decks, each with a log just under 10 MB, can cache about 600 MB an hour of
    refreshes. GitHub's 60 requests an hour are the only pace.
  - When the quota fills, grades are refused (said, the card stays). If the browser didn't grant
    persistence, it may instead clear the whole origin under pressure, and with it every review kept
    on the device, unannounced.
  - Every Library load and Review start sorts each deck's whole log.
  - Unticking frees it all.
- **Fix:** a cap on one repo's cached logs (50 MB, R19's file limit). Logs past it are named as not
  read, as R17 names one log over 10 MB.
- **Decision:** the phase-end list (or Later), since an untick recovers.

**F4. Deck HTML can still pose as the app's controls; the spec says it can't. Important (a factually
wrong doc; verified).**
- **Where:**
  - spec *Constraints* ("so a deck can't dress itself as the app's buttons or notices") and
    *Hostile decks*;
  - `src/render/markdown.ts:145-151` (what `FORBID_ATTR` and `NOTICE_ROLE` leave).
- **Verified** (DOMPurify 3.4.18 through `renderMarkdown`, then Chromium's accessibility tree):
  - These survive the cleaning:
    - `<table bgcolor width height cellpadding background=https://…>`;
    - `<font color size face>`;
    - MathML's `mathbackground`, `mathcolor` and `mathsize`;
    - `mspace` sizes;
    - `menclose notation="roundedbox"`;
    - `role="button"`, landmark roles (`region` "Notice", `banner`, `navigation`);
    - a positive `tabindex`;
    - `aria-owns`, `aria-labelledby` and `aria-describedby`, holding raw ids (only `id` and `name`
      are prefixed), such as the app's `suggested-grade`.
  - A deck link with `role="button" aria-label="Good" tabindex="1"` is exposed as `button "Good"` and
    takes the page's first Tab stop, ahead of the app's own Good button.
  - An `<img>` of a button needs none of this.
  - The card is itself a polite live region (`CardView.tsx:119`), so a deck's text is spoken whenever
    a card shows.
- **What still holds:**
  - `contain: paint` keeps it all inside the card.
  - Links open in a new tab with no opener.
  - No class of the app's applies.
- **Why it matters:** Phase 7 asks for a token. A card can draw a "Sign in again" link, coloured as
  the app's, to a look-alike page.
- **Fix:**
  - Correct the spec's two sentences: the class filter stops a deck reusing the app's styles;
    containment and new-tab links are the defence.
  - As defence in depth, add these to `FORBID_ATTR`, and test them:
    - `bgcolor`, `background`, `color`, `face`;
    - `tabindex`;
    - `mathbackground`, `mathcolor`, `mathsize`.
  - Drop `role` values other than `img` and `presentation`/`none`, and drop the ARIA reference
    attributes (`aria-owns`, `aria-labelledby`, `aria-describedby`, `aria-controls`, `aria-flowto`,
    `aria-details`, `aria-errormessage`, `aria-activedescendant`).
  - Carry to Phase 7's Task 6: the sign-in page and Guide say the app asks for a token only on its
    Sign in page, never inside a card.
  - The code change is Tier 1, the sanitiser.
- **Decision:** the doc now (fix wave). The hardening in the fix wave or Phase 7's Task 6, before
  sign-in ships.

**F5. `make add` still doesn't bound the packages it pulls in, and Phase 3's first step needs it.
Minor (verified on the registry).**
- **Where:** `Makefile:40-42`; start council security 12, on the phase-end list.
  `docs/superpowers/plans/2026-11-30-flashcards-phase-3.md:116`.
- **Failure:** `read-excel-file` 9.3.17 brings in four packages by caret range, each resolved to the
  newest at add time. A version published the day before is taken, past the plan's cutoff and
  Dependabot's seven-day cooldown. Phase 4 (`sql.js`, `fflate`, `fzstd`) and Phase 6 (Capacitor) do
  the same.
- **Fix:**
  - `make add` requires `BEFORE=<date>`, passed as `npm install --before`. It then prints each new
    or changed lockfile entry with its host and publish time, and fails on a host other than
    `registry.npmjs.org` or a missing integrity hash.
  - Phase 3's step 1 passes the plan's cutoff.
  - This adds a guard and removes none.
- **Decision:** before Phase 3's Task 1. Name it in Phase 3's start council brief, not silently
  carried.

**F6. Tier 1's scope lives partly in plan text: Task 13 wrote every grade at Tier 2, and Task 7's
dependency had no security checklist. Minor (process).**
- **Where:**
  - AGENTS.md:25-26 (the Tier 1 line);
  - `phase-1-retro.md:167-171` (the data rule, applied by hand to Tasks 6, 8 and 8a);
  - plan:7243 (Task 13, Tier 2);
  - plan:2504 (Task 7, Tier 2).
- **Failure:**
  - Task 13 stores the only copy of each grade. Its review's I1 fix changed the grade path with no
    re-review (the final review's M11).
  - Task 0b moved the sanitiser's URL rule at Tier 2 (the final review's I1).
  - Task 7 brought in code that runs with all the origin's data, and from Phase 7 beside the token,
    reviewed at Tier 2. The start council's audit was the only security look.
- **Fix:** AGENTS.md's Tier 1 line gains "any change that stores, merges or deletes a learner's data,
  and adding or upgrading a runtime dependency (the package audit: install scripts, network, eval,
  storage, the lockfile diff)". It extends a guard. The Phase 2 retro records it.
- **Decision:** phase end (the retro), with the AGENTS.md line.

**F7. Exports: committing one publishes the learner's typed answers, and the app doesn't say so.
Excel and Numbers are unverified. Minor.**
- **Where:**
  - `src/ui/about/AboutPage.tsx:36-40` ("Nothing sends it anywhere"; "commit beside the deck in your
    own repo");
  - `src/ui/progress/DeckProgress.tsx:115`, `src/ui/settings/SettingsPage.tsx:76`;
  - `src/ui/progress/OrphanedProgress.tsx:41-43` (no `SPREADSHEET_NOTE` beside its Export, which R6
    asks for);
  - spec *The site*'s About list ("that progress in a public repo is public").
- **Failure:**
  - Until Phase 7, the hand commit is the app's way to save. Dan plans public deck repos.
  - A committed log shows every review time and typed answer to anyone.
  - The progress file, meant as a backup, also names every repo and pasted deck; from Phase 7, it
    names private repos' decks and keys too.
- **Fix:**
  - One sentence beside each Export and in About: a log committed to a public repo is public, typed
    answers included; the progress file is a backup, not for a repo.
  - Add `SPREADSHEET_NOTE` to the left-behind Export.
  - Add to Dan's phone and desktop check (the phase-end list's S13 row): open the deck's file and the
    progress file in Excel (installed here) and Numbers, and confirm no cell runs.
  - Forward to Phase 7: the progress file's note names private repos.
- **Decision:** the wording in the fix wave (Tier 3); Dan's check on the phase-end list.

**F8. Imported reviews are permanent and, from Phase 7, committed as the learner's, with nothing
showing what an import brought. Minor (forward to Phase 7).**
- **Where:**
  - `src/progress/transfer.ts:120-152` (`importProgress`, `addNew`: any `rename` or `rename-side`
    line is kept);
  - Phase 7's plan:4800 (`saveAllProgress` commits every unsaved event of a deck the learner may
    commit to, imported ones included).
- **Failure:**
  - A log someone hands the learner can carry `rename A → B` dated 0100-01-01. From then on, every
    review of A joins B's history, for good: device progress can't be removed (F1).
  - From Phase 7, auto save commits up to 10 MB of imported lines a deck to the learner's repo, with
    the learner's token, unseen.
- **Fix:**
  - Phase 2: the import note counts the renames it added.
  - Phase 7: the first save after an import lists the decks and the lines it will commit, or imported
    events wait for an explicit Save.
  - Add it to Phase 7's "From Phase 2's end council" list.
- **Decision:** Phase 7's plan (a forward note), plus the one-line note now.

### Answers to the brief

1. **The checklist:** above. No Critical. Secrets, network and logging are fine. Permissions,
   failing closed and injection are fine apart from F1 to F4.
2. **Start council decisions:** security 5 and 13 are built. Security 12 is still open and due before
   Phase 3 (F5). The token decisions are Phase 7's.
3. **Tiers:** Task 13 should have been Tier 1, as the final review says. Task 0b was under-tiered
   too. Task 7 sat outside any Tier 1 rule. The fix is the AGENTS.md line (F6).
4. **A hostile repo ticked by mistake** can take over the schedule, refuse that deck's Export, and
   fill storage and time. An untick undoes all of it, except through a backup (F2) and with no bound
   on storage (F3). A crafted progress file is the stronger lever (F1, F8). Deck HTML is contained
   but can pose as controls (F4).
5. **Exports:** no formula runs in LibreOffice (re-verified at HEAD). Committing them is safe in
   content but public in effect (F7).
6. **Supply chain:** the pins, the lockfile and the provenance are sound. `make add`'s transitive
   age rule (F5) is the gap.


## Simplicity

## Phase 2 end council: simplicity

Read-only review of `phase-2` (c49a840..398b9d0; e5cc472, step 2, changed only the plan) against the spec, AGENTS.md, `docs/architecture.md`,
the code as built (`src/`, `e2e/`), the Phase 2 start council's simplicity findings and their
*Decisions*, the plan's `## Phase-end list` and the ledger. Every claim below was checked against the
code at HEAD. Two were also probed in a scratch copy with its own `node_modules`, and the repo was not
touched: the build, and replay without its per-group sort (finding 6). None of the findings drops one
of Dan's decisions. Where a finding would change spec text, the text is an agent's ruling (R17–R20,
Task 9a's I2), and the change would be logged as a ruling. Where a finding overlaps a phase-end row,
it says so, and what it adds.

Severity, as at the start council: **Important** means do it in phase-end step 4, or before Phase 3
builds on it. **Minor** means fix when convenient (the phase-end list).

### Findings

#### 1. "Is the cached log current?" is held three ways, and step 4's planned fix adds a fourth. Important.
- **Where:**
  - `LogRecord.readAt` and `.stale` (`src/store/db.ts:34-41`, `src/store/reviews.ts:54-69`);
  - the in-memory `unchecked.ts` (44 lines: mark, clear, list, subscribe, forget);
  - `DeckProgress.tsx:41` (`useSyncExternalStore`) and `:68-79` (the `unverified` sum, `markUnchecked`, a second warning sentence);
  - `mine.ts:84` (a six-clause `readNone`) and `:121` (`clearChecked`);
  - `whereItGoes` (`DeckProgress.tsx:25-32`), with four branches.
- **The open Important:** step 4's fix for the row "Final fix-wave re-review (N1 after an app reload)" (plan:10273: the mark is lost on an app reload)
  is "keep the mark on the device (meta store, by deck id)". That is a seventh `meta` key, with its
  own reader and guard, and `unchecked.ts`'s pub/sub stays.
- **Simpler:** keep the mark on the record that already carries `stale`. Make `stale` a reason:
  `false | 'changed' | 'unreached'`, with an old `true` read as `'changed'`.
  - `refreshLogs` is its only writer: it sets the reason for the decks it couldn't check, and clears
    it on a check that succeeds (where `clearChecked` runs today).
  - `progressOf`'s `current` and `exportLog`'s warning read the reason, so `exportLog`'s warning
    covers the unreached case, and `DeckProgress.exportIt` becomes refresh, export, download,
    `setNote(warning)`.
  - Two variants:
    - (a) only an Export's failed check writes `'unreached'`, as today;
    - (b) any failed check writes it. That is one rule, it fails closed, and it matches the spec's
      R20 sentence ("when GitHub can't be reached to check it").
- **Saves:** `unchecked.ts`, its five exports and three tests' `forgetUnchecked`, the subscription,
  about 12 lines of `DeckProgress`, and the new meta key. It fixes the open Important. Variant (b)
  also lets Task 14 re-review N3 (a check time, not only a read time) land on the same record.
- **Risks:** this is Tier 1 (a store record, and which log is trusted). Phase 7's listings call
  `putLog` and read `stale` (12 mentions), so step 5 rewrites them. Variant (b) means that after an
  offline Review start, the Library stops naming the file to commit until the next refresh that
  reaches GitHub. That is truthful.

#### 2. The S55 rule ("a log not ticked mine never counts") is written twice in `mine.ts`. Important.
- **Where:**
  - `learnerEvents` (`src/progress/mine.ts:142-146`) is documented as "the one rule every reader here
    follows";
  - `readProgress` repeats the `mine ? getLog : undefined` choice (`:186-187`);
  - `progressWithEvents` repeats the merge (`:210`);
  - six functions read one deck's progress: `learnerEvents`, `loadReviewLog`, `loadReviewLogs`,
    `readProgress`, `progressOf`, `progressWithEvents`.
- **Simpler:**
  - one device read: `readDevice(deck) → { mine, cached, unsaved }`. The only `isMine` / `getLog`
    choice lives in it.
  - two pure functions over that read: `eventsOf(read)` and `progressFrom(read)`.
  - the exported names stay as one-line wrappers (Phases 5–7 call `loadReviewLogs`).
- **Saves:** one copy of a Tier 1 rule, and about 10 lines. Phase 7 edits this rule (the write-access
  confirmation, deleting what it commits) in one place instead of two.
- **Risks:** a Tier 1 review. Behaviour is unchanged if `eventsOf` keeps today's
  `mine ? mergeLogs(cached ?? [], unsaved) : unsaved`.

#### 3. Import notes and "too large" ride in `Issue[]` as sentinels, then are told apart by string. Minor (best done with 1).
- **Where:**
  - `{ line: 0 }` means "over 10 MB" at `mine.ts:92`, `transfer.ts:121, :126, :266`;
  - it is read back at `transfer.ts:26` and `words.ts:32`;
  - `isImportNote` (`transfer.ts:83, :92-94`) finds notes by message equality against a `Set` of
    constants, and by rebuilding `notADeckId(line)` to compare;
  - `importNote` (`words.ts:53-61`) splits them apart again.
- **Simpler:**
  - the record and `DeckProgressState` carry `tooLarge: boolean`, and `problems` holds lines only;
  - imports return `{ added, problems, notes: { kind, line }[] }`, where a kind is
    file-too-large, deck-too-large, other-decks, nothing-for-deck, not-a-progress-file or
    not-a-deck-id;
  - `words.ts` maps kinds to sentences.
- **Saves:** `isImportNote`, `NOTES`, the `tooLarge()` helper, `LogFormatError`'s line-0 branch, and
  the `line: 0` constant the Task 9a M7 row proposes. It also fixes the open Task 14 re-review N2 row
  for free: the `#deck` note is lost past the 100-problem cap only because it goes through the tally.
  `src/format` keeps `line: 0` meaning "not tied to a line", which Phase 3's import warnings use
  (Phase 3's plan names `Issue` 56 times). Progress's second meaning of it goes.
- **Risks:** the record's shape changes (Tier 1). A cached record from before the change reads
  `tooLarge` from a `line: 0` problem once.

#### 4. Progress wording lives in four places, though `words.ts` says "the same everywhere". Minor.
- **Where:**
  - `words.ts:1-4` claims the one home;
  - `transfer.ts` builds UI sentences (`exportLog`'s warning `:69-73`, `LogFormatError`, five note
    constants) and exports a display formatter, `readTime` (`:36`). `log.ts:78` has a different
    private `readTime`, a parser, under the same name;
  - `ReviewSession.tsx:18-40` (`ProgressBar`) words the same states as `progressWords` again, in other
    words. The Task 13 spec M11 row fixes one sentence in three places;
  - `DeckProgress.tsx:25-32, :74-78`;
  - about 17 hand-written `n === 1 ? … : …` plurals across 8 files, beside `words.ts`'s own `reviews(n)`.
- **Simpler:** `src/progress` returns data (kinds, times, counts) and `src/ui/progress/words.ts` owns
  every sentence:
  - the export warning;
  - `ProgressBar`'s status;
  - `readTime`, moved here; `log.ts`'s becomes `parseTime`;
  - one `count(n, noun)`.
- **Saves:** Phase 7 rewrites these states (its Task 10: `DeckProgress` 6 mentions, `useReview` 9,
  `transfer.ts` 6). With this change it edits one file, instead of finding every copy.
- **Risks:** wording tests move with it. `LogFormatError` keeps its message (Phase 7 throws it),
  built with the shared `lineList` (finding 5).

#### 5. Duplicated helpers, and one to make before Phase 3 copies it. Minor (before Phase 3).
- **Where:**
  - `lineList` (`words.ts:25-29`) is `LogFormatError`'s list (`transfer.ts:23-28`), expression for
    expression. This is not on the list.
  - two size refusals are word for word twice: `DeckProgress.tsx:92` = `transfer.ts:121`, and
    `SettingsPage.tsx:62` = `transfer.ts:266`. Each is checked twice: the UI checks `file.size`, then
    `isOver`/`utf8Bytes` check the text (`transfer.ts:96-110`).
  - the TSV `Blob` is built three times (`DeckProgress.tsx:70`, `OrphanedProgress.tsx:32`,
    `SettingsPage.tsx:50`);
  - `progressFileName` is a component module's export, with a dead fallback (`DeckProgress.tsx:16-18`).
- **Overlap:** the Task 14 M6 row lists the last three. This finding adds `lineList`, and the timing:
  Phase 3's plan writes its own `textBlob` beside `downloadBlob` (phase-3 plan:3403), which would be
  a fourth copy.
- **Simpler:**
  - `downloadText(name, text, type)` in `src/ui/download.ts` now, which Phase 3 consumes;
  - the size check and its sentence in one place, for example `importProgress(deck, file: Blob)`
    checking `.size`, or an exported refusal used by both;
  - `LogFormatError` built with `lineList`, moved beside `problemTally` in `log.ts`.
- **Saves:** five copies, and Phase 3's sixth.
- **Risks:** none in behaviour.

#### 6. Replay sorts each history a second time; two small one-user wrappers. Minor.
- **The extra sort:** `replay.ts:251-253` re-sorts each group by (time, `eventLine`). `histories`
  already walks `mergeLogs(events, [])` (`:222`), whose order is the same comparator, and pushes each
  review in that order, so every group is already sorted.
  - It computes `eventLine` (five escape regexes) a second time per review.
  - The probe: with the sort removed in a scratch copy, `src/progress`, `src/study`, `src/ui/study`
    and `src/ui/progress` all passed, 253 tests. That includes replay's random-log and rename tests.
- **One-user wrappers:**
  - `unmatchedCards` (`:265-271`) has one caller, `unmatchedHistory`, which builds a `Map` only to
    pass it (`:283`). Inline it as a loop over the groups.
  - `mergeLogs(x, [])` is used three times to mean "sort and dedupe" (`transfer.ts:67, :167`,
    `replay.ts:222`). Name it `sortLog`.
- **Saves:** an `eventLine` and a sort per review at every queue build (the final review's M1 path),
  and one export.
- **Risks:** none found. Keep a test that feeds `replay` an unsorted log.

#### 7. Store keys: six `meta` readers in three styles, an untyped union, and more keys coming. Minor (before more keys).
- **Where:**
  - `db.ts:46-49` (the key union and a value union not tied to each other);
  - the readers: `getSettings`, `getPracticeChoices` and `getStudyMode` cast (`settings.ts:35, :55, :95`);
    `getReviewChoices`, `listRepos` and `mineKeys` validate (`:79-84`, `:134-138`, `reviews.ts:72-75`);
  - Phase 2 added `review`, `mode` and `mine`. Phase 7 adds `publicLogs`, and finding 1's planned fix
    would have added one more.
- **Overlap:** the Task 8 F7 row names the untyped union.
- **This adds:** one `MetaValues` key→value map and one `readMeta(key, guard, fallback)`, so every
  record fails closed the same way. Do it before Phase 7's key, and instead of a key for finding 1.
- **Saves:** the casts, and three hand-written guards.
- **Risks:** none. Tier 1 only if `repos`' marked-entry rules move. They needn't.

#### 8. `LibraryPage.tsx` is 541 lines, the app's largest file, and Phase 2 added most of its state. Minor.
- **Where:**
  - three per-repo sets (`mine`, `unkept`, `forks`, `:268-274`);
  - `changeMine` (`:309-333`);
  - Remove's question (`:393`);
  - the reads context (`:421, :540`);
  - Phase 1's paste helpers (`:43-108`) and `PasteDeck` (`:178-251`) sit in the same file;
  - `refreshLogs(await placesOf(ref).catch(() => []))` is written twice (`:331, :348`).
- **Simpler:**
  - a `RepoPanel` component, holding one entry's article (`:479-535`) and its "mine" box state;
  - `PasteDeck` and its helpers in their own file;
  - one `refreshRepoLogs(ref)`.
- **Saves:** a page a reviewer can hold in mind. Phase 5's editor and Phase 7's sign-in (which
  confirms the "mine" box) edit this page.
- **Risks:** a move with no behaviour change. `LibraryPage.test.tsx` (33 tests) pins it. The Task 8a
  M8 row (the flag argument, the long `refreshRepo`) is the same kind of tidy-up.

#### 9. Review's start has two optimisation paths for one read. Minor.
- **Where:**
  - `StudyPage.tsx:181-190, :199-204`: the refs `opening` and `opened`, and `takeLogs`;
  - `useReview.ts:67-74, :117-118`: the session captures `takeLogs`, and checks that every deck was
    handed over;
  - `buildReview`'s optional `states` (`review.ts:103-107, :116`) means two inputs for one history.
  The two came from different reviews (Task 13 M4 and the final review's M1).
- **Simpler:**
  - drop the hand-off, so the session reads its own logs (one IndexedDB read of N decks);
  - or pass the logs as a prop, taken in the session's first state.
  - Measure first with `historyWork.test.tsx`'s fixture. The fix wave's 470→274 ms covers both
    changes together.
  - The Practice/Review skeleton repeat is the known Task 13 M3 row (`ticksKey`).
- **Saves:** two refs, a callback, a guard and its comment block.
- **Risks:** one more device read at Review's start, if the measurement says it matters.

#### 10. Two parsers of a deck id, and a type written twice. Minor.
- **Where:**
  - `deckRepoOf` (a regex, `ref.ts:57-62`) and `inRepo` (a prefix scan, `:168-174`) both split
    `owner/repo@branch:path`;
  - `placesOf` returns `Pick<LoadedDeck, 'id' | 'repo' | 'path'>` (`refresh.ts:222-223`), which is
    `mine.ts:9`'s `DeckPlace`;
  - the barrels export from `./ref` on three lines (`github/index.ts:8-10`), and from `./settings` on
    four (`store/index.ts:3, 11, 13, 14`).
- **Simpler:**
  - `inRepo(id, ref)` becomes `deckRepoOf(id)`, then `sameRepo`, then `deckPathOf(id)`. A branch is
    never empty, so behaviour is the same;
  - `DeckPlace` moves to `src/store/types.ts`, beside `LoadedDeck`, and `placesOf` returns it;
  - one export line per module.
- **Overlap:** the Task 8a M8 row names the repeated Pick. The `isDeckId` patterns copied from
  `parseRepoInput` are the Task 9a row.
- **Saves:** a second id grammar in Tier 1's `ref.ts`.
- **Risks:** Tier 1 (`ref.ts`). `ref.test.ts` pins both functions.

#### 11. `docs/architecture.md` grew from 30 KB to 81 KB, and its interfaces restate the code's comments. Minor.
- **Where:**
  - touched by 60 of the phase's 113 commits;
  - *Module interfaces* `:517-601`, with 36 lines over 300 characters: each signature carries its
    JSDoc again as a trailing comment;
  - the diagram labels are paragraphs (`:41`, `:79`, and `:87`, one arrow of about 900 characters).
  - AGENTS.md's sync table makes every interface change edit both the code and this page.
- **Simpler:**
  - interfaces become signatures with one clause each; the detail stays in the code;
  - diagram labels become names and verbs (`refreshLogs`, `exportLog`), with the rules left to the
    spec;
  - keep "built solid, planned dashed" as it is.
- **Saves:** the per-task doc tax Phases 3–7 would pay on every interface, and the drift it invites.
  The final review found the page already wrong twice (Pages drawn dashed; the Tier 1 line).
- **Risks:** later plans quote this page. Step 5's forward look rewrites the quotes once.

#### 12. Provenance in code comments and the spec costs more than it tells. Minor.
- **Where:**
  - in the files Phase 2 changed, about 1,300 of 6,200 lines are comments, and about 370 lines cite a
    review ("Task 14's review, standards I1");
  - `mine.ts:36-58` is a 23-line comment on one function;
  - the citations go stale: `review.ts:139` says "(a summary will do)", but summaries went to Later at
    the phase start;
  - the spec carries 32 "decided without Dan" parentheticals inline. "Saving before Phase 7"
    (`spec:370-395`) is one sentence of 26 lines.
- **Simpler:**
  - comments keep the why;
  - the provenance lives where AGENTS.md already puts it (commit bodies, the Q&A page's rulings);
  - the spec keeps one R-number per rule, not its history;
  - trim as each file is next touched, never as a sweep.
- **Saves:** reading time on every Tier 1 file, and stale claims.
- **Risks:** a reader follows the R-number to the Q&A page.

#### 13. `historyWork.test.tsx` is the suite's slowest file, for counts that don't depend on its size. Minor.
- **Where:** `src/ui/progress/historyWork.test.tsx:58-77` seeds 10 decks × 300 cards × 90 days
  (about 108,000 events).
  - It took 6.9 s for 2 tests in the scratch run. That is the slowest of 52 files, and
    `make check` runs it three times (about 21 s).
  - Every assertion is per deck: replays per deck, reads per deck id, and no FSRS call.
- **Simpler:** 3 decks × 5 cards × 3 days proves the same counts. It stays "counted, never timed".
- **Saves:** about 20 s of every `make check`, which runs at each task's step 2.
- **Risks:** none to what it proves.

#### 14. A deck's Import also reads progress files, which adds a third import path. Minor (a ruling).
- **Where:**
  - `importDeckSections`, `NOTHING_FOR_DECK` and `OTHER_DECKS_TOO` (`transfer.ts:80-81, :243-254`);
  - `importProgress`'s branch (`:122-123`);
  - the spec's "from a progress file takes only that deck's lines, naming the rest as Settings' to
    import" (`spec:381-382`), from Task 9a's I2. The bug was that the import merged every deck into
    one.
- **Simpler:** a deck's Import that is given a progress file refuses it in one note: "This is a
  progress file: import it in Settings, with Import progress." That fixes the same bug.
- **Saves:** about 25 lines, two notes, their tests, and the deck path through `readProgressFile`.
- **Risks:** one more step for a learner who picks the wrong file. It is an agent's ruling, so it
  needs a ruling and a spec edit.

### Answers to the brief

1. **More complex than needed:**
   - the current/stale/unchecked marks (finding 1);
   - the S55 rule in two copies (2);
   - notes carried as sentinel `Issue`s (3);
   - wording split across layers (4, 5);
   - a redundant sort and one-user wrappers (6);
   - untyped store keys (7);
   - two optimisation paths at Review's start (9);
   - two id parsers (10).

   The progress file is sound in itself. Its deck-level import path is the extra (14). Abstractions
   with one user: `unchecked.ts` (1), `unmatchedCards` (6), `takeLogs` (9) and `RefreshOptions`
   (already on the list).
2. **Before Phase 3 builds:**
   - `downloadText` (5), since Phase 3 exports through it;
   - progress's `line: 0` meaning out of `Issue` (3), since Phase 3's import warnings use `Issue`;
   - findings 1 and 2 in step 4, with the open Important;
   - findings 7 and 8 before Phase 7, which rewrites the "mine" box and adds a meta key.

   Phase 3's plan still says "Phase 2's `commitFiles`" (phase-3 plan:7, :2286) and "The deck list
   holds summaries" (:3477), though its own Forward note at :17-28 retracts both. That belongs to
   step 5's forward look.
3. **The bundle:** still reasonable.
   - The main chunk went from 774.80 kB (246.24 kB gzip) at c49a840 to 851.71 kB (271.49 kB gzip):
     +77 kB, +25 kB gzip, about 10%. The precache went from 1,246 KiB to 1,322 KiB.
   - By source map, Phase 2's share is ts-fsrs 17.2 kB plus its srs-kit 16.0 kB, `src/progress`
     13.1 kB, and the growth in `src/ui` and `src/study`.
   - The chunk has been over Vite's 500 kB warning since Phase 1. The levers are Phase 1's
     libraries: KaTeX 240.9 kB, react-dom 171.2, yaml 96.3, highlight.js 51.3, marked 50.5.
     Lazy-loading KaTeX and highlight.js is the one change that would matter.
   - Phase 3's plan already lazy-loads its page.
4. **Not earning their keep, as they stand:**
   - `architecture.md`'s restated interfaces and paragraph labels (11);
   - review citations in comments (12);
   - `historyWork.test.tsx`'s fixture size (13).

   No script changed in Phase 2. The e2e specs (19) and the other unit tests are proportionate.


## Decisions

A separate verifier checked each Important claim against the code, with reproductions in Chromium
(`.superpowers/sdd/…/council-end-verify.md`, git-ignored): 12 confirmed, 3 partly true. Severity
is the verified one. **4a** and **4b** are phase end step 4's fix waves (4a: Tier 1; 4b: Tier 2
and 3); **Fwd** is step 5's forward look; **Retro** is step 6.

| Finding | Verified | Severity | Decision |
|---|---|---|---|
| Goal 1: Review narrows to decks with history | confirmed | Important | Dan (Q&A item 4): every deck, recipes aside. 4b |
| Goal 2: new cards dealt deck by deck | confirmed, worse (25 decks starve other subjects) | Important | Dan (Q&A item 5): keep deck by deck. Closed |
| Goal 3: a deck's Import needs history on the device | confirmed | Important | 4b: the Import shows for every deck; Settings' refusal points at it |
| Goal 4: `words.reviews (1).tsv` | partly: listed as skipped, not read as a deck | Minor | 4b: a clear skip reason, and Export says the file's name to commit |
| Goal 5: the daily save loop until Phase 7 | confirmed (a phase-order choice) | Dan | Dan (Q&A item 6): keep Phase 7 last; 4b: the Guide explains both saving paths |
| Reliability 1 (with 6, simplicity 13): Review's start replays every deck twice | confirmed | Important | 4b: `refreshLogs` reports what changed and Review skips the rebuild when nothing did |
| Reliability 2: GitHub answers cached 60 s | confirmed in Chromium | Important | 4a: `cache: 'no-cache'` in `src/github/client.ts` (Tier 1) |
| Reliability 3, 4: Phase 6 reminders replay 7×; clipboard size | confirmed; partly (1 MB unverified) | Important (Phase 6) | Fwd: Phase 6 notes |
| Reliability 5: Phase 7's per-tab save lock | partly (no Phase 2 loss) | Minor | Fwd: Phase 7 note |
| Security F1: an unbounded progress file | confirmed | Minor (the learner imports it) | 4a: cap the decks one file may add, check `local:` names, cap the left-behind list |
| Security F4: deck HTML still poses as app controls | confirmed in Chromium | Important | 4a: drop legacy presentational attributes, widget roles, positive `tabindex`, ARIA id references and MathML colours; the spec's sentences true |
| Security F5: `make add` doesn't bound transitive packages | confirmed | Important before Phase 3 | Fwd: a check before Phase 3's first `make add` |
| Security F6: tiers missed learner-data and dependency changes | confirmed | Process | Retro: AGENTS.md's Tier 1 line names them |
| Simplicity 1 (with N1's app-reload row, simplicity 3, Task 14 N3): currency held three ways | confirmed | Important | 4a: one stored reason (`false`, `'changed'`, `'unreached'`) written only by `refreshLogs`; `unchecked.ts` deleted; note kinds, not `line: 0` |
| Simplicity 2: the S55 rule written twice | confirmed | Minor | 4a, with simplicity 1 (same file) |
| The other Minors | mostly confirmed | Minor | the phase-end list, or the retro's carried list |
