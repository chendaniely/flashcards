# Phase 2 start council

Four read-only reviewers on Phase 2's plan against the code as built in Phase 1 (`phase-2` at
289d798, from main's c49a840), one per lens, all on the most capable model. Their reports are
committed here before anyone acts on them; local paths are made repo-relative. Decisions on each
finding follow at the end, once each claim is checked.


## Goal fit and scenarios

## Phase 2 start council: goal fit and scenarios

Read-only review of the Phase 2 plan at 289d798 ("plan:" below is
`docs/superpowers/plans/2026-11-30-flashcards-phase-2.md`), against Phase 1's code on `phase-2`, the
spec ("spec:"), the kickoff Q&A, the Phase 1 and Phase 2 Q&A pages and the Phase 1 end council.
The yardstick is Dan's use: Chinese vocabulary with audio, organic chemistry and data-science decks,
studied daily on his phones, offline, from his own private repos.

### The four questions, briefly

1. **Outline row and scenarios.** Every part of the Outline row has a task, and S17–S27, S55, S56
   (the log and the Library's count), S57's Review part, S60 and S20 each have a named test that
   proves its row at unit or page level. S20, for example, is plan:8468-8520: 30 cards, two
   directions each, 20 new a day. What no test proves is the flow Dan will actually use: Review
   signed out and offline in the browser, then saving later (findings 2 and 3). Review Focus 5 is
   tested only at unit level (plan:7239).
2. **Phone use.** The log beside the deck, the union merge and auto save on hide all fit. Five
   things don't: the save bar's status (1), the sign-in loop (3), how rarely logs are cached (2), a
   start that waits on the network (6), and Review's deck choice and new-card order for three
   subjects (4, 5).
3. **Reuse.** The plan reuses, rather than rebuilds, the online-voices question (Review passes
   `onOnlineVoices`, and the session key leaves the answer out), the Library's one `DeckList` and
   Remove, and Paste's local decks. Practice's kept choices are reused too widely (4), and
   ReviewSession copies PracticeSession's shell (10).
4. **Dan's choices.** Two items are Dan's: 7 and 8. I checked these and found none of them Dan's:
   - Task 0, which is internal.
   - Task 8a's "Read them all" gate: one tap, first refresh only, and already logged as decided
     without Dan.
   - Task 12's F6.
   - Task 9's cached-log ruling, already on the kickoff Q&A.
   - Task 13's two agent's calls. They are goal-fit problems (findings 4 and 9), not decisions that
     belong to Dan.

### Findings

#### 1. Important: the save bar says "All reviews saved." while reviews are kept only on the device
- **Where:** plan:9351-9360 (`countProgress` counts unsaved reviews only for decks with a cached log),
  plan:9394, plan:9502.
- **Why:**
  - Take a session of device-only decks: pasted decks, the recipes, a course repo, or Dan's own deck
    before its log was cached (finding 2). At the end, auto save returns `'local-only'`, the count is
    0, and the status reads "All reviews saved."
  - Those reviews exist only on the device. That is the risk at spec:465-467 (iOS clearing storage)
    and the failure at spec:53, "review history lost without you being told".
  - The note below the status tells recipe and pasted decks to "sign in with write access to save it
    to GitHub". That never happens for them (S55).
- **Fix:**
  - Count device-only reviews too. Whenever any are waiting, show "N reviews kept on this device
    only", never "All reviews saved."
  - Word the note per kind of deck: your own repo, "sign in to save"; a recipe, pasted deck or
    someone else's repo, "export from the Library".
  - In Review.test.tsx's first test, assert the status after "Review done".

#### 2. Important: committed logs are cached only when a Review session starts signed in
- **Where:** plan:9405 is the only caller of `refreshLogs` outside tests; plan:7359-7362 (`committed`
  means a log is cached); plan:7323-7334.
- **Why:**
  - Review Focus 5 (plan:106-109) depends on a cached log.
  - On a phone, Dan signs in to add or refresh his private repo. The OS kills the app, and the next
    launch is signed out. Because no Review session started while he was signed in, no log was
    cached.
  - His own decks then count as device-only (finding 1's note). On a second phone every card looks
    new, so he relearns known cards and spends the day's 20 new cards on them.
  - Phase 6's reminders read the same cache (plan:7437).
- **Fix:**
  - Run `refreshLogs` for a repo's decks after each signed-in Library refresh and on sign-in
    (`onAuthChange`). Then every deck fetched while signed in has its log offline too.
  - Add a browser test to `e2e/offline.spec.ts`: sign in, refresh, reload (the token is gone), cut
    the network, and check that Review shows the committed schedule.

#### 3. Important: "save later" has no way back from sign-in, and Save gives no feedback when signed out
- **Where:**
  - plan:4238: the header's "Sign in" link carries no `back`.
  - plan:4164: after sign-in the default return is `/library`.
  - plan:9496-9512: the save bar has no sign-in link.
  - plan:9385-9394: Save while signed out returns `'local-only'` and leaves the status as it was.
- **Why:**
  - The spec (spec:229-230) says progress is "queued, and committed once signed in".
  - Signed out, pressing Save on queued reviews of his own deck does nothing visible.
  - Signing in from the header lands on the Library, Study then opens on Practice (finding 9), and
    Dan has to reopen Review and press Save.
  - Nothing commits at sign-in.
- **Fix:**
  - The header link carries `back=<current route>`.
  - When queued reviews belong to the signed-out owner's repos, the save bar shows "Sign in to save"
    (with `back`).
  - When signed in and reviews are waiting, save them: on sign-in, or as a Review session starts.
  - Add a browser test: review signed out, sign in from the save bar, return to Review, and check
    that the commit lands.

#### 4. Important: Review shares Practice's ticked decks
- **Where:** plan:8942-8947 and plan:9658-9664; src/store/settings.ts:43-51 (`PracticeChoices.deckIds`).
- **Why:**
  - Practising one deck (an HSK chapter on the bus) unticks the others for tomorrow's Review too.
  - The orgo and data-science cards due that day then don't appear, and the summary says only "1 deck
    · due cards, then new". Overdue cards pile up without Dan seeing them.
  - The plan itself names the fix ("a second meta key").
- **Fix:**
  - Give Review its own ticked decks (meta key `'review'`), defaulting to every deck from a repo or a
    paste.
  - Reveal and typed sides can stay shared with Practice.
  - When decks that aren't ticked have cards due, show "N due in decks not ticked".

#### 5. Important: new cards go to one deck at a time, in id order, with the bundled recipes ticked by default
- **Where:**
  - plan:8416-8420 and 8666: new directions are ordered by rank, then by deck.
  - plan:8516-8519: a test pins that order.
  - src/ui/study/StudyPage.tsx:135: no ticks means every deck.
  - src/ui/library/builtin.ts:66-67: the bundled decks are always listed, sorted by id.
- **Why:**
  - With Chinese, orgo and data-science decks ticked, the first deck by id takes all 20 new cards a
    day until it runs out. For a 600-word HSK deck that is a month in which the other subjects get no
    new cards.
  - By default the four recipe decks are ticked too. They take part of the daily allowance, and
    their progress is never committed.
- **Fix:**
  - Deal new directions round robin across the ticked decks: each deck's cards in order, first
    directions before second.
  - Leave the bundled decks out of Review's default.
  - Change the test at plan:8516 to two 30-card decks that alternate.

#### 6. Important: Review waits on the network before showing a card
- **Where:**
  - plan:9404-9409: `await refreshLogs` runs before `loadReviewLogs` and `buildReview`.
  - plan:7323-7334: logs are refreshed one deck at a time.
  - plan:3306: a failed answer isn't kept, so every deck asks again.
  - src/github/client.ts:11: a 30-second idle deadline per request.
- **Why:**
  - Signed in on a weak signal (the subway, a captive portal), each deck can wait up to 30 s twice
    (`canWrite`, then the log), one deck after another. That is minutes of "Working out today's
    review…".
  - The spec (spec:210) says studying needs no network.
- **Fix:**
  - Build the queue from the device at once.
  - Refresh logs in the background, and rebuild the queue only if nothing has been graded yet.
    Alternatively, cap `refreshLogs` at a few seconds in total.
  - Add a page test whose fetch never answers: the first card shows at once.

#### 7. Important (Dan's): the own-origin question wasn't asked again before sign-in ships
- **Where:**
  - `docs/superpowers/plans/2026-11-30-flashcards-phase-1-end-council.md:709-710`: "re-offer S1's
    own-origin fix to Dan before Phase 2 ships sign-in".
  - spec:477-492: "that is Dan's call".
  - The question is not on the Phase 2 Q&A page or in Task 5 (plan:3817 onwards).
- **Why:**
  - From Task 5 on, the token is typed into a page whose origin every Pages site on the account
    shares.
  - A sibling page can persist script through the offline cache (spec:481-487).
  - Dan accepted the shared-origin risk before there was a token to steal, and the end council
    said to ask him again before sign-in ships.
- **Fix:** add a Phase 2 Q&A item, asked before Task 5 starts. The options are to stay, given what
  Task 5 adds, or to move to an origin of the app's own (a free organisation's github.io, or a
  custom subdomain). Use the scenario format, with the recommended option first.

#### 8. Important (Dan's): the "Verify at Phase 2's start" checks need Dan's tokens and changes on GitHub
- **Where:**
  - plan:3195-3199: whether `permissions.push` reflects a fine-grained token's grant.
  - plan:3484-3488: a refused fast-forward, a protected branch, an empty repo.
  - plan:3858-3860: `X-OAuth-Scopes`.
- **Why:**
  - Between them, the checks need real fine-grained tokens (read-only and read-write), a classic
    token, and writes to a real repo.
  - Secrets and anything outside the repo are stops that are never relaxed (AGENTS.md *Stops*).
  - In a vibed run they would be skipped without anyone noticing, or run with a credential the
    agent shouldn't touch. S17, S19 and S24 would then read "built" on the fake's word alone.
- **Fix:**
  - List the checks on the Phase 2 Q&A page under "Waiting on Dan", as steps he runs. One option is
    a `make` target he runs in his own shell with his token, printing statuses only.
  - Build against the fake meanwhile, and mark those rows "built (GitHub's answers unverified)"
    until he reports.

#### 9. Minor: Study opens on Practice at every launch
- **Where:** plan:8954-8957; src/ui/router.ts:16; vite.config.ts:41 (`start_url`).
- **Why:** Dan's daily use is Review, but the home-screen app opens on Practice. Practice's card
  looks much the same, and its grades schedule nothing.
- **Fix:** keep the last mode with the kept choices, and open on it when the address names no mode.
  The Guide's "Study this" still opens Practice.

#### 10. Minor: ReviewSession copies PracticeSession's shell, and grading by key drops typed answers
- **Where:**
  - plan:9494 and plan:9524-9554, against src/ui/study/StudyPage.tsx:20-52.
  - src/ui/study/CardView.tsx:152.
  - plan:9855: Task 19's autoplay Minor, which the copy carries.
- **Why:**
  - There are now two copies of the key handler, `interacted`, the progress line and the meter, so a
    fix to one misses the other.
  - Keys 1 to 4 call `grade(g)` without the typed answers that CardView passes on a click. A grade
    by keyboard therefore logs no typed answer (spec:270-273).
- **Fix:** use one session shell for both modes, with the keys mapped through CardView's `grades`
  and passing its typed answers.

#### 11. Minor: "Keep it on this device" for a public repo can't be undone
- **Where:** plan:9462-9466 (the only caller of `setRepoChoice`); plan:9813-9816 (About).
- **Why:** one mis-tap keeps that repo's progress on the device for good, exposed to iOS clearing
  storage, and there is nowhere to change it.
- **Fix:** the Library's progress line for a deck in such a repo says so and offers "Save to GitHub
  instead". About says where to change it.

#### 12. Minor: a card's two due directions can come back to back
- **Where:** plan:8665 (due directions are sorted by time only).
- **Why:** Hanzi→English followed by English→Hanzi for the same word gives the second answer away.
  Dan's Chinese decks have two or three directions per word.
- **Fix:** keep a card's directions a few items apart in the queue, or move a due sibling behind
  the rest.

#### 13. Minor: a corrected paste starts with no history
- **Where:** src/ui/library/LibraryPage.tsx:85-95 (a second paste gets a new name, so a new deck
  id); plan Task 14 (progress export and import exist).
- **Why:** Dan studies the photo prompt's table in Review, finds a mistake and pastes it again with
  the fix. The new paste starts over, and nothing tells him how to carry the progress across.
- **Fix:** the Paste note says that a second paste is a new deck, and that exporting progress from
  the old deck and importing it into the new one carries it over. Alternatively, offer a Replace
  that keeps the id; that changes ruling R5, so log it.

#### 14. Minor: every deck in the Library gets a progress line
- **Where:** plan:10338-10341 (inside `DeckList`), plan:10203-10220.
- **Why:** every deck, including the four recipes and decks never reviewed, gets a status and two
  buttons. A 30-deck repo shows 60 buttons on a phone.
- **Fix:** show the line only when a deck has review events, and put Export and Import behind it.

#### 15. Minor: S55's row disagrees with Task 9, and S13's results have no place in the plan
- **Where:**
  - spec:411: S55 says "signed out … the committed log is ignored".
  - plan:7109-7113: Task 9's ruling says a cached log counts when signed out.
  - `docs/superpowers/plans/2026-11-30-flashcards-phase-2-qa.md:10` and lines 16-19; plan:10491-10497.
- **Why:**
  - Read as written, S55 contradicts Task 9 for the deck's owner, and a reviewer may "fix" the wrong
    one.
  - Phase 2's Q&A says Dan's S13 phone check and the by-ear check become Phase 2 fixes, but no plan
    line holds them.
- **Fix:**
  - Add to S55: "on a device that never cached it as its owner".
  - Add a row to the phase-end list for the S13 and by-ear results.


## Reliability

## Phase 2 start council: reliability

Read-only review of `docs/superpowers/plans/2026-11-30-flashcards-phase-2.md` (HEAD 289d798) against
Phase 1 as merged (no `src/`, `e2e/` or `vite.config.ts` change since f905bd5, the commit the plan was
rewritten against), the spec and `docs/architecture.md`. The lens is the retro's: a stored record's
life, which covers upgrades, removal, quotas and start-up order. "plan:N" is a line of the plan file.

`ts-fsrs` 6.0.0 was installed with `--ignore-scripts` in a scratch folder and probed:
- Task 7's synchronous preset gives the same cards as `DefaultScheduler()`, which runs FSRS-7.
- On a new card, Good is due in about 4.8 days, Hard in about 14 h and Again in 1 min. So Task 13's
  "Review done" and "Nothing to review today" tests hold.
- `review()` **throws** ("elapsedDays must be finite and non-negative") when `now` is earlier than
  the card's last review. See finding 8.

Severity: **Important** means fix the plan before its task starts. **Minor** means fix when
convenient.

### Findings

#### 1. A save that finds its reviews already on GitHub leaves the cache stale, then deletes them. Important.
- **Where:** plan:7957. The `changes.length === 0` return in `commitWithLogs` comes before any
  `putLog`, although `bases` may have been re-read from GitHub (plan:7964-7968).
  `saveAllProgress` then runs `deleteUnsaved(ids)` (plan:8056).
- **Scenario:** Dan saves on the subway.
  - The PATCH lands, but its answer is lost. Or `putLog` is refused after the commit (quota).
  - The next save's base is the old cache (sha0), so it gets a `ConflictError` and re-reads the
    log, which already holds the reviews.
  - The merge adds nothing, the function returns without caching, and the records are deleted.
  - Result: the cache is the old log and `unsaved` is empty, so those reviews drop out of
    `loadReviewLog`.
  - A new tab is signed out, so no `refreshLogs` runs. That tab replays without them: the cards
    come back due, or new, and grading them again adds duplicate history.
  - This is Review Focus 5's own case, with history silently dropped.
- **Fix:** before returning, `commitWithLogs` caches every log whose base came from GitHub (the
  first read or a re-read), with its merged events and that base's sha. This includes the
  nothing-to-commit return.
- **Test:** "reviews already committed (an answer lost): the save caches GitHub's log, deletes the
  records, and `loadReviewLog` still has them".

#### 2. `refreshLogs` replaces the cache with no lock against a save. Important.
- **Where:**
  - plan:7329: `putLog(deck.id, parseLog(text), sha)` replaces whatever is cached.
  - plan:9405: it runs at each session's start.
  - plan:9399 and :9420: `auto.end()` saves on hide and on unmount.
- **Scenario:** two saves meet whenever a new session starts while the last one's save is still
  running.
  - Triggers: the session key changes (Restart, a reveal or typed choice, or a background Library
    refresh that changes a ticked deck's sha), the page is hidden while "Working out today's
    review…" shows, or a second tab is open.
  - Each time, the old session's save and the new session's `refreshLogs` run together.
  - `refreshLogs` reads L0. That can happen before the commit lands, or from a GitHub replica that
    hasn't seen it yet.
  - Meanwhile the save commits L1, caches it and deletes the records. Then `refreshLogs` caches L0.
  - The session just finished comes back. Its new cards count as new again, since `newToday` drops.
- **Fix:**
  - `refreshLogs` merges into the cache rather than replacing it, keeping the cached copy when it
    already holds every remote event.
  - Its read-and-put takes the per-repo lock. To share that lock, move `save.ts`'s `serialised`
    into `commitWithLogs`, so Phase 5's editor holds it too.
- **Test:** "a refresh that read before a save landed doesn't undo it".

#### 3. One unreadable line in a committed log leaves a device with no cache with no history. Important.
- **Where:** plan:7328. `if (logProblems(text).length > 0) continue;` caches nothing. That
  contradicts Review Focus 1 (plan:91-94: "Review uses the readable lines").
- **Scenario:** Dan types a note line into `ch3.reviews.tsv`. Then his phone's storage is cleared
  (the spec's iOS risk), or he opens another browser.
  - Every card in ch3 is new. Review offers 20 known cards a day.
  - The only word comes from Save's `LogFormatError`, and the schedule is wrong until then.
- **Why the plan holds back:** caching the readable events under the real sha would let the next
  commit write over the bad lines.
- **Fix:**
  - `LogRecord` keeps the readable events together with `problems: Issue[]`.
  - `commitWithLogs` treats a cache that has problems as no cache: it reads GitHub and throws
    `LogFormatError`.
  - Review's "Left out of Review" list names the lines.
- **Test:** for a device with no cache.

#### 4. Unsaved reviews outside the current session are never saved. Important.
- **Where:** plan:9385, `saveAllProgress(session.decks)`. This is the phase's only call site.
  Task 14 gives the Library Export and Import but no Save (plan:10216).
- **Scenario:** deck A's end-of-session save fails offline. The learner then reviews other decks.
  - A's reviews wait until A is in a Review session again, which may be weeks away.
  - Meanwhile another device schedules A without them.
  - If the phone clears storage, they are gone. The spec says of exactly this risk that the app
    "saves often" (spec:465-466).
- **Fix:** `saveAll` saves every deck the device holds unsaved progress for whose log can be the
  learner's. That is `progressDeckIds()` matched against AppData's summaries, which
  `saveAllProgress` takes as places, not just `session.decks`. Also offer Save on the Library's
  progress line.
- **Test:** "a session's save also commits another deck's waiting reviews".

#### 5. The rename alias doesn't end the way the published layout says. Important.
- **Where:**
  - plan:4775 (deck-format.md, version 2) says a review under the old name joins the new one
    "until the old name is used again".
  - plan:5296-5297: replay ends an alias only on a rename *onto* the old name.
  - plan:5345-5347: `keysWithHistory` leaves aliased names out.
- **Scenario:** a log renames 茶 to 茶叶. The rename is typed by hand now, and Phase 5's editor will
  write one later. Then a new card keyed 茶 is added.
  - Every review of the new 茶 is replayed into 茶叶. `stateKey('茶', …)` never exists, so 茶 is new
    every day and 茶叶's schedule takes another card's grades.
  - Phase 5's guard can't see this: `keysWithHistory` returns only 茶叶.
- **Fix:**
  - Export the names still aliased (`keysWithHistory` includes them, or a new `aliasedKeys`), so the
    editor refuses the key or ends the alias with a logged event.
  - Word the doc as "until a rename gives the old name to another card".
  - Add a replay test for a card added under an aliased key.

#### 6. Refresh, Remove and finishing a Remove at start-up still load every card of every deck. Important.
- **Where:**
  - plan:1082: `refreshRepo`'s `stored`.
  - plan:1174: `forgetRepo`.
  - plan:6816: `pruneRepo`.
  - plan:1678 and :6219: `finishRemovals` runs at start-up before the list.
  - Task 8a fixes only AppData's list (reliability 7).
- **Scenario:** the learner presses "Read them all" on a 1 GB course repo, then Remove. The tab dies
  during Remove's wait, and the `'removing'` mark stays.
  - Every later start runs `finishRemovals`, then `forgetRepo`, then `listDecks()`, which loads
    1 GB. The tab runs out of memory again.
  - The result is a start-up crash loop. This is the retro's own class of bug.
  - Each Refresh, and each full refresh's prune, also loads every deck whole, twice.
- **Fix:**
  - `forgetRepo`, `refreshRepo`'s `stored` and `pruneRepo` read `listDeckSummaries()`.
    `DeckSummary` keeps `media`, which is small.
  - A refresh calls `getDeck(id)` only for a deck it rewrites.
- **Test:** start-up with a mark never calls `listDecks`.

#### 7. `pruneRepo` trusts an entry list read when the refresh began, through `listRepos`. Minor.
- **Where:** plan:6878 (`entries` read before `refreshRepo` starts) and plan:6819.
- **Scenarios:**
  - Entry A (repo R, default branch) is refreshing. The learner adds B = {R, branch `dev`}, and B's
    refresh stores the `dev` decks. A's prune then deletes them as a renamed branch's old copies.
  - A record `listRepos` can't parse reads as `[]`, which marks every other-branch deck as old.
    Task 0 added `getSavedRepos` to stop exactly this.
  - An old-branch deck that holds unsaved reviews is pruned without the question Remove asks
    (Task 14). Its reviews are orphaned unasked.
- **Fix:**
  - `pruneRepo` reads `getSavedRepos()` itself, at prune time. On null, it prunes only media.
  - It skips any deck that `progressDeckIds()` names with unsaved events, leaving it for Remove's
    question.

#### 8. A clock that steps back freezes Review. Minor.
- **Where:**
  - plan:9442: `afterGrade` runs after `addUnsaved` and outside the `try`, so `busy.current` stays
    true if it throws.
  - plan:5236-5244: `applyReview`.
- **Scenario:** the phone's clock is corrected back by a few seconds between an Again and its
  return three cards later.
  - `ts-fsrs` throws (probed), and every later key press is ignored until a reload. The grade
    itself was kept.
  - Also, `saveAll`'s `countProgress`, after its `try` (plan:9392), can throw on a superseded tab.
    "Saving…" then stays, because `AutoSaver`'s `onError` is `() => undefined`.
- **Fix:**
  - `applyReview` clamps `now` to at least `prev.card.lastReviewAt`.
  - `grade()` resets `busy` in a `finally`.
  - Guard `countProgress` too.
- **Test:** a clock stepped back.

#### 9. Tier lines. Minor.
- **Where:** plan:4847, :5818 and :7081. Tasks 6, 8 and 8a are Tier 1, but their close templates
  say `Tier: 2`. The retro's metrics are tallied from those lines.
- **Also:** by the retro's own rule (it stores, merges or deletes a learner's data), Task 9 is
  Tier 1. Its `refreshLogs` replaces the cache and decides what Review replays. Findings 2 and 3
  are in it. Task 13's `useReview`, which keeps grades and orders saves against refreshes,
  deserves the failing-closed line in its review.
- **Fix:** correct the three lines, raise Task 9, and add the line to Task 13's review step.

#### 10. Testing Library's 1 s default wait on heavy page tests. Minor.
- **Where:**
  - `src/test/setup.ts` sets no `asyncUtilTimeout`.
  - plan:6651: `waitFor(… toHaveLength(21))` after "Read them all", which means 21 reads, parses
    and two-store writes.
  - Task 13's save waits (plan:9102, :9117 and :9150).
- **Why it matters:**
  - The retro saw page tests run many times slower with six suites at once. `testTimeout` went to
    20 s for that reason.
  - But `findBy` and `waitFor` still give up after 1 s. That is a second wall-clock bound, and
    nobody raised it.
- **Fix:** `configure({ asyncUtilTimeout: 5000 })` in `setup.ts`, or a `{ timeout }` on these waits.

#### 11. No test runs Review's "today" on a daylight-saving day. Minor.
- **Where:** plan:8432-8434. `make test-dst` runs in America/New_York, but no Task 12 or 13 date
  falls near 2027-03-14 or 2026-11-01.
- **Gap:** `startOfNextDay` uses the Date constructor, which is right. But `afterGrade`'s
  requeue and `newToday` are untested on a 23 h or 25 h day.
- **Fix:** one `buildReview` and `afterGrade` test at 01:30 local on each change day.

#### 12. A deck that misses its summary is invisible for good. Minor.
- **Where:** plan:6087-6096 (the upgrade's per-record `catch`) and plan:6016-6018 (the lists read
  summaries only).
- **Why it stays missing:** a refresh rewrites a deck only when its sha or media changed
  (`refresh.ts:152`), so a missing summary is never made. A pasted deck has no refresh at all.
- **Triggers:**
  - a record that `summarise` throws on;
  - a dev device that opened a mid-phase build: Task 8 ships version 2 without summaries, and 8a
    adds them to the same version block.
- **Fix:** at start-up, compare `getAllKeys` of `decks` and of `summaries` (no cards are loaded) and
  fill any gap. Or `refreshRepo` puts a deck whose summary is missing.

#### 13. `refreshLogs` holds up the session's start. Minor.
- **Where:** plan:9405 and plan:7323-7334. It runs one deck after another: `canWrite`, then the
  contents read. Each request has a 30 s idle deadline (`REQUEST_TIMEOUT_MS`).
- **Scenario:** signed in, on a weak signal, "Working out today's review…" can show for minutes,
  although the cache would serve.
- **Fix:** build the queue from the cache at once and run `refreshLogs` in the background, per repo
  in parallel. Or put one overall deadline on it.

### Checked, no finding

- **Commits never overwrite.**
  - Each expected sha is checked against the head's tree, and the branch update is fast-forward
    only.
  - A missing path in a truncated tree throws.
  - A conflict re-reads and merges.
  - Three conflicts throw, and the records stay.
- **A token revoked mid-save:** `AuthRequiredError`; no records are deleted, and the next auto save
  retries harmlessly.
- **The version 2 upgrade:**
  - Phase 1 tabs give way.
  - In a superseded tab, `addUnsaved` fails into council R5's alert, and the card stays.
  - `storage-failed` can't replace `update-ready`.
  - The upgrade test's blocked open fits the built `startApp`.
- **`deleteUnsaved`** deletes by id, in one transaction.
- **Two devices:** union merge, deterministic order, and the same replay from either merge.
- **Task 0's sweep:**
  - The mark is written before the list.
  - Removes are finished only for marked entries.
  - A null or malformed list keeps every mark.
  - A failure leaves the mark for the next start.
- **Listings against the built code:** the `AppData` effect, LibraryPage's `remove`, the
  `refreshes.ts` keys (Task 0 moves `runRefresh` and `stopRefresh` together to `entryKey`), the
  `db.ts` meta line, Practice in `StudyPage` and `startApp` all match what Phase 1 built.


## Security

## Phase 2 start council: security

Read-only review of the Phase 2 plan at 289d798 ("plan:" below is
`docs/superpowers/plans/2026-11-30-flashcards-phase-2.md`; "spec:" is the design spec), against the
code on `phase-2`, AGENTS.md, the kickoff council's S1–S24 and the Phase 1 end council's security
part and Decisions. "Verified" means run here: Node 25.8.2 (the unit tests' `fetch`/`Headers`), the
repo's Playwright Chromium, the npm registry's metadata, and the `ts-fsrs` and `srs-kit` tarballs
unpacked in the scratchpad and not run. A read-only `gh api` listed the account's public repos with
Pages on. "Unverified" means not run here.

### Security checklist (the plan's design)

- **Secrets: mostly fine, with findings.** The token lives only in `token.ts`'s Map (plan:2793) and
  the one `Authorization` header (plan:2914). The password field is uncontrolled and has no name,
  and it is emptied at submit (plan:4166-4169). Tests use `fakeToken()`, a fresh UUID per run, so no
  fixture holds one. Requests that carry it go with `no-store`. The S17 browser test searches
  storage, the address, the page, the console and every request. Findings: two paths put the token
  in an error message (2, 3). Cache Storage would keep its header if a worker route ever cached an
  API call (8). The real-token checks need Dan (4).
- **Permissions: fine, with findings.** The token goes only with its owner's `/repos/{owner}/…`
  paths, the owner read from the normalised path, and with `/user` at sign-in. A write needs the
  owner's token. `logIsMine` requires all four of these (plan:7299-7305):
  - signed in as the owner;
  - `push` permission;
  - not `APP_REPO`;
  - not a repo answered "device".

  A classic token gets a warning. Findings: what `permissions.push` means is unverified (it fails
  closed: the commit gets a 403 and the reviews stay unsaved). `request` is exported to every module
  with the ambient token (6). The gate that decides where commits go is Tier 2 (5).
- **Network exposure: fine, apart from S1.** `connect-src` is unchanged (the site plus
  `api.github.com`), and Phase 2 makes no CSP change. Host and path checks run before `fetch`, and
  `redirect: 'manual'` applies while the token is carried. Media goes through `readBytes` (the API);
  `download_url` and raw URLs are never fetched (`raw.ts` only builds names). The worker caches
  cross-site images only. S1 now reaches the token (1).
- **Failing closed: fine, one gap.** These all fail closed:
  - a refused path throws before `fetch`;
  - a refused or mismatched token holds nothing;
  - `commitFiles` checks every expected sha before the first POST, never forces, and throws on a
    truncated tree;
  - only a non-fast-forward is a conflict;
  - `'ask'` sends nothing;
  - a log with lines the app can't read refuses to save;
  - Forget token during a save leaves the branch untouched (the PATCH goes without a token).

  The gap: a 401 leaves the refused token held and in use (11).
- **Injection: fine, with Minors.**
  - Paths travel in JSON bodies, and URL segments are encoded. A branch like `a/../x` is refused by
    `request()`, and `%2F` in an owner selects no token.
  - Log fields are escaped (plan:4633-4639).
  - GitHub's sentence and every error render as React text.
  - `?back=` only sets the hash (`src/ui/router.ts:28-33`).

  Gaps: `commitFiles` doesn't check its paths (7). Deck names flow into commit subjects (9). An
  exported `.tsv` opens with live formulas (13).
- **Logging: fine.** No planned app code logs, and tests spy on every console level and page error.
  `srs-kit` 1.0.0 has one `console.error`, reached only by an async schema, which the synchronous
  replay never uses. The token never reaches the library.

### The token, path by path

| Path | Holds? |
|---|---|
| localStorage, sessionStorage, IndexedDB, cookies | Holds; the unit and browser tests search them all. |
| Cache Storage | Holds today; the only route is cross-site images. Verified in Chromium: a cached request keeps its `Authorization` header, readable through `caches.keys()`, so a future API route would store the token (8). |
| URL | Holds. Routes live in the hash, with no token in any path or query. The inputs have no name, and `form-action 'none'` blocks a native submission. |
| Error message | Breaks in two paths: the typed login is echoed (2), and `Headers.set`'s TypeError quotes the header in Node (3). |
| Log | Holds. |
| Test fixture | Holds: the token is generated at run time. |
| React devtools | Holds. No state or prop holds it: `useSignedIn` returns the login, and the field is read through a ref. |
| Another host | Holds: an origin check before `fetch`, `'manual'` redirects with the token, and the CSP's `connect-src`. Signed out, redirects are followed, with no token. |
| raw.githubusercontent.com | Never fetched. A deck's own raw URL maps to an API read; any other is a cross-site `<img>`/`<audio>` with no token. |
| Media fetches | `readBytes` sends the token only for its owner's repos, with `no-store`. Media tags never carry it. |
| Service worker | Doesn't handle API requests: Workbox routes only images and navigations. |
| Password manager | Stored by Dan's choice, bound to `chendaniely.github.io`, an origin 92 public Pages repos share (1). |

### A hostile public deck, or a hostile repo signed into

- **Phishing:**
  - Phase 1's open items are closed before sign-in. The `class` filter is Task 0 (plan:1742), before
    Task 5. Its pattern admits `hljs…`, `language-…`, `math-display` and `word_`; the app's CSS gives
    `hljs-*` colours only (checked). The MathML `href` is dropped (`src/render/markdown.ts:171-176`,
    `sanitize.test.ts:172`).
  - Links open in a new tab with `noopener`. A new tab holds no token, and a password manager won't
    fill a look-alike origin, but it will fill any sibling page (1).
- **CSRF-like commits:**
  - The memory-only token means any navigation from outside lands in a document with no token.
  - The app has no `message`, `opener` or `BroadcastChannel` listener (grep). No route acts on its
    own, and a save needs grades the learner made.
  - Auto save makes every five minutes a push, with side effects (9).
- **The wrong repo:**
  - A save commits only to the deck's own repo, signed in as its owner with `push`, one commit per
    repo and branch.
  - `logPath` always gives `<stem>.reviews.tsv` beside a deck GitHub listed inside the entry's folder
    (plan:4626-4631).
  - Only IndexedDB tampering (S1) can point a save elsewhere: it plants deck places, unsaved events
    or a `publicLogs` answer.

### Tiers against AGENTS.md's Tier 1 scope

- Every task that changes Tier 1 scope is Tier 1:
  - Tasks 0, 2, 3, 4 and 5 (`src/github/`, and the sanitising in Task 0);
  - Task 8a (`src/store/media.ts`, end council F9);
  - Tasks 6, 8 and 10 (data, by the retro).
- Task 1 is test-only, so Tier 3 is right.
- **Under-tiered:** Task 9 (5).
- **Borderline but fine:** Task 11, whose auto save goes through Task 10's Tier 1 helper. Task 13's
  public-repo question is non-modal, with two explicit buttons and nothing sent before an answer
  (plan:9504-9508).
- **Tier 1 without needing to be:** none.

### make add, ts-fsrs, the CSP

- **`make add`** (`Makefile:40-42`) pins the named package exactly, with no install scripts. The
  age rule for transitive packages is unenforced (12).
- **`ts-fsrs` 6.0.0 (verified):**
  - Published 2026-10-28; its one dependency, `@open-spaced-repetition/srs-kit`, is pinned exactly at
    1.0.0, also from 2026-10-28.
  - Neither package has an install script. Neither calls `eval`, `new Function`, WebAssembly,
    `fetch`, XHR, storage or workers.
  - The only dynamic imports are of its own model files, which Vite bundles under `script-src`.
  - Node 24 or later is needed, and CI pins 24.
- **CSP:** no change in Phase 2. Task 5's review re-checks `form-action 'none'` (plan:4405).

### Findings (most important first)

**1. S1's re-offer was dropped, and Phase 2 is where the shared origin reaches the token. Important (to Dan).**
- **Where:**
  - `docs/superpowers/plans/2026-11-30-flashcards-phase-1-end-council.md:709-710`: F7's fix, "re-offer
    S1's own-origin fix to Dan before Phase 2 ships sign-in";
  - `:946`, where the Decisions table built only the risk text;
  - `docs/superpowers/plans/2026-11-30-flashcards-phase-2-qa.md:15-17`: no item;
  - spec:224-225 (the password-manager form) and spec:477-492 (the open item).
- **Problem (verified):** the origin is shared by 92 public repos with Pages on, the user site
  `chendaniely.github.io` among them. The user site can register a worker scoped to `/`.
- **Failure:** Phase 2 adds four exposures:
  - (a) A password-manager entry bound to that origin is offered on every sibling page. Some browsers
    fill on page load, where script can read the value (unverified, browser-dependent).
  - (b) A planted Cache Storage file runs as the app and reads the field at sign-in.
  - (c) IndexedDB writes become commits made with Dan's token, and they bypass the public-repo
    question. The writes are deck places, unsaved events and `publicLogs`.
  - (d) Private deck text and cached logs are readable by every sibling page.
- **Fix:** put it to Dan now as a phase Q&A item, recommending an origin of the app's own (a free
  organisation's github.io). Phase end step 8 (the merge that ships sign-in) waits on his answer.
  Add (a)–(d) to the spec's open item. Moving the origin is outside the repo, so it can't be a
  vibed ruling.

**2. A token typed into the login field reaches an error message and the page. Important.**
- **Where:** plan:3057-3058 (`` `That token belongs to ${user.login}, not ${name}.` ``); plan:4214
  (the login field is controlled).
- **Failure:** the user pastes the token into both fields, or a manager fills the username with it.
  The alert then shows the token, and React writes it into the login field's `value` attribute
  (S11's mechanism, verified at kickoff for React 19.1.10) until the field changes.
- **Fix:**
  - Never echo the typed login; say "That token belongs to `<user.login>`, not the login you entered."
  - Before any request, refuse a login that isn't GitHub-shaped, matching
    `/^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i`, with a fixed sentence.
  - Make the login field uncontrolled, or clear it on refusal.
  - Test: type the token into both fields, then check the alert and `outerHTML`.

**3. An unusable token makes `Headers.set` throw a message that quotes it. Minor (verified in Node).**
- **Where:** plan:2914 (`headers.set('Authorization', …)`); plan:4177 (`setError(e.message)`);
  plan:3052 (only `trim()`).
- **Verified:**
  - Node 25's TypeError for an embedded LF or NUL reads `Headers.set: "Bearer <token>…" is an invalid header value.`.
  - Chromium's message is clean.
  - Firefox and WebKit are unverified.
- **Reach:** a browser password field strips CR and LF, so in the page only NUL-like input reaches
  it. Unit tests reach it fully.
- **Fix:** `signIn` refuses a token with characters outside `[A-Za-z0-9_]`, giving a fixed sentence
  and sending nothing. `send` builds the header in a `try` that rethrows `AuthRequiredError` with
  fixed text. Test with `\n` and `\0`.

**4. The "Verify at Phase 2's start" checks need a real token and writes on GitHub: Dan's steps, unassigned. Important (process).**
- **Where:** plan:3195-3199 (`permissions.push`), plan:3484-3488 (the 422 and 409 sentences, which
  need a commit to a real repo), plan:3858-3860 (`X-OAuth-Scopes`).
- **Problem:** each check needs one of these:
  - a fine-grained token, which is a secret;
  - a repo to write to, which is outside the repo;
  - `gh api` writes.

  All are never-relaxed stops. The `gh` CLI's own credential is broad, and nothing says an agent
  mustn't use it.
- **Fix:**
  - Make them [Dan] steps on the phase Q&A ("Waiting on Dan"), with an explicit line that no agent
    uses `gh`'s or any real token.
  - Record that each fails closed if unverified:
    - push meaning the role only: the commit gets a 403, and the reviews stay unsaved;
    - other sentences: `StatusError`, no retry, nothing overwritten.
  - Detect a classic token by prefix, which needs no check: `github_pat_` is fine-grained; `ghp_`,
    `gho_` and `ghu_` warn.
  - Add a [Dan] step after the merge: one real sign-in on Pages from his password manager, then one
    save to a private test repo.

**5. Task 9 holds the gate for every write and every trusted log, at Tier 2. Important (process).**
- **Where:** plan:7104 (`**Tier:** 2`); plan:7299-7305 (`logIsMine`, which `saveAllProgress` uses
  at plan:8025 to pick the commit target); plan:7329 (`putLog`); plan:10452-10453 (step 1's
  checklist covers Tasks 0, 2–5 and 10 only).
- **Problem:** if it's wrong, logs commit to the wrong repo, or another person's log is replayed and
  cached. `putLog` meets the retro's Tier 1 rule (it stores a learner's data;
  `phase-1-retro.md:167-171`).
- **Fix:** make Task 9 Tier 1 with the checklist. Its permissions line: "commits and caches only for
  the signed-in owner's repos with push, never `APP_REPO`, never a 'device' repo". Add Tasks 9 and
  11 to phase end step 1's checklist list.

**6. `request` and `requestJson` stay in the barrel and attach the held token to any `/repos/{owner}` call. Minor.**
- **Where:**
  - `src/github/index.ts:4`;
  - plan:2407-2409, which says "inside `src/github` only", with a third `token` parameter;
  - plan:2791, where "Only src/github/ imports this file" is unenforced;
  - `eslint.config.js:22-34`.
- **Problem:** no module outside `src/github` imports either function today (grep). Exported, they
  let later phases send any method to any of the owner's repo paths with the token.
- **Fix:**
  - Drop both from the barrel; simplicity 7 already asks that a barrel export only what crosses a
    module.
  - Add `no-restricted-imports` for `**/github/token` and `**/github/client` outside `src/github/`,
    with a case in `src/test/network-rule.test.ts`. This adds a guard; it removes none.

**7. `commitFiles` writes whatever paths it is given. Minor (defence in depth).**
- **Where:** plan:3722-3731 (paths go into the tree unchecked); plan:3787 (the checklist says only
  "paths travel in JSON bodies").
- **Today:** the only callers write `logPath(deck.path)`, which stays beside a listed deck.
- **Later:** Phase 5's editor will pass deck and media names, some from imports.
- **Fix:** before any request, refuse a path that:
  - fails Task 0's `safeSegments`;
  - has a `.git` segment;
  - starts with `/`.

  Add a test for each.

**8. Cache Storage keeps request headers, and S17's browser test can't see a cached token. Minor (verified in Chromium).**
- **Where:** plan:4008 (`serviceWorkers: 'block'`); plan:4039-4041 (only `request.url` from
  `caches.keys()`); `vite.config.ts:57-73` (no test pins the worker's routes; `e2e/offline.spec.ts:84-88`
  checks only the image cache's options).
- **Failure:** a later worker route that caches an API answer would write `Authorization: Bearer …`
  to disk, in a cache every sibling site can read, and no test would fail.
- **Fix:**
  - `everythingKept` adds each cached request's headers.
  - One S17 run with the worker allowed.
  - A check that the built `sw.js` has exactly one runtime route: cross-site images.

**9. Every save is a push that carries deck-chosen text. Minor.**
- **Where:** plan:7996-7998 (`commitMessage` from deck paths); spec:296-299 (auto save every 5
  minutes).
- **Failure:**
  - Each push runs the repo's `on: push` workflows, such as a Pages deploy, or CI minutes on a
    private repo, which cost money.
  - A deck named `fixes #12` closes issue 12 when pushed to the default branch.
  - In a fork of a hostile course repo with Actions enabled, the upstream's workflow runs at each
    auto save.
- **Fix:** add a `[skip ci]` line to the commit body (the spec's subject is unchanged). Rule whether
  `commitMessage` drops `#` and `@` from names; log the ruling.

**10. Forget token leaves private decks and logs on the device. Minor.**
- **Where:** plan:4195, plan:4199 and plan:4242 (it clears the token only); spec:226-227.
- **Failure:** on a shared or borrowed device, private deck text, media and cached committed logs
  (typed answers included) stay in the Library, readable offline by the next person.
- **Fix:** the Signed-in text and About say so. Forget token offers "also remove private repos'
  decks and progress from this device", as a logged ruling.

**11. A 401 keeps the refused token held and in use. Minor (failing closed).**
- **Where:** plan:2968.
- **Failure:** an expired or revoked token keeps "Signed in as" showing. Every request, auto save
  every 5 minutes included, resends it.
- **Fix:** on a 401 to a request that carried the held token, `forgetTokens()`; `onAuthChange`
  updates the header. Add a test.

**12. `make add` enforces the age rule only for the package named. Minor.**
- **Where:** `Makefile:40-42`; plan:4918-4921 (Task 7 checks only that `package.json` gains one line).
- **Problem:** transitive packages resolve to the newest version in each range. That is harmless for
  `ts-fsrs`, whose one dependency is pinned exactly (verified), but not in general.
- **Fix:**
  - `make add` takes a required `BEFORE=<cutoff>` passed as npm's `--before`, or runs a post-add check
    of each new lockfile entry's publish time.
  - Task 7's step 1 also checks that the lockfile diff adds exactly `ts-fsrs` and `srs-kit`, each
    resolved from `registry.npmjs.org` with an integrity hash.

**13. An exported progress `.tsv` keeps a deck's key as written, formula signs included. Minor.**
- **Where:** plan:8083 (`exportProgress`); plan:10190 (the download is typed `text/tab-separated-values`).
- **Failure:** a hostile deck's key starting `=`, `+`, `-` or `@` becomes a live formula when the
  learner opens the export in a spreadsheet.
- **Fix:** extend kickoff S14's warning (Phase 3) to the log export, without rewriting the log.


## Simplicity

## Phase 2 start council: simplicity

Read-only review of `docs/superpowers/plans/2026-11-30-flashcards-phase-2.md` (HEAD 289d798)
against Phase 1 as merged (no `src/` or `e2e/` change since f905bd5, the commit the plan was
rewritten against), the spec, the Phase 1 end council's simplicity findings and the Phase 1 retro.
Every export the plan adds was grepped for callers in Phase 2–6's plans. None of the items below
is one of Dan's own decisions: summaries, the folder prompt, pruning and storage use came from the
end council's routing table, and Task 0's bundle came from that table too, so each change below
would be an agent ruling, logged as one.

Severity: **Important** means fix the plan before Task 0 starts; **Minor** means fix when
convenient.

### Findings

#### 1. Task 0 does four unrelated things, plus a dozen carried Minors. Important.
- **Where:** plan:138-235 (scope), :1392-1700 (finishing a Remove), :1704-1766 (deck HTML classes),
  :1822 (twelve carried Phase 1 Minors, "fix now if cheap").
- **The four things:**
  - the ids/keys/paths module, which is the task's purpose (simplicity 2);
  - six unrelated Minors (simplicity 4, 5, 6, 7, 11), which touch about 30 files;
  - a crash-recovery journal for Remove (rereview 4a, Minor 2);
  - a sanitiser rule (security F5).
- **The review load:** 1,690 plan lines and about 35 files, all under one Tier 1 review. The
  security checklist at :1793 has to cover path decoding, Remove's deletions and DOMPurify in one
  line.
- **Simpler:** split it, keeping the numbers stable.
  - **0:** `ref.ts`, plus moving the id, key and path copies into it (simplicity 2 and 10). Tier 1.
  - **0b:** the mechanical Minors (`flagged` required, `RefreshReport.decks`, `classify` →
    `values.ts`, the barrels, `DeckList`'s `onRemove`, `itemId`). Tier 2, since `tsc` checks most
    of it.
  - **0c:** the class allow-list. Tier 1, small, with its own checklist, and still before Task 5.
  - **Finishing Removes:** move it into Task 8a. The retro's first "starting over" lesson is "Plan
    stored data's life as one task", and 8a already owns refresh, pruning and start-up order.
  - **The carried Minors:** move them to the phase-end list, unless a moved line is touched anyway.
- **Saves:** each review sees one concern. A rejected sanitiser change no longer reopens a 35-file
  refactor.
- **Risks:** three closes instead of one. Tasks 8a, 9, 10 and 14 quote Task 0's text in their
  edits, so their forward lines must name the new task.

#### 2. Task 0's one-home rule leaks: Phase 2's later listings still hand-build four case rules. Important.
- **Where:**
  - `getRepoChoice` and `setRepoChoice` take a string and lower-case it themselves (plan:5756-5765).
    Yet `ref.ts` documents `repoName` as "the name the public-repo answer is kept under"
    (plan:325).
  - Callers key those answers by `repoName` (:7303, :8036, :9463).
  - Task 13 compares repos with `repoName(a) === repoName(b)`, which is case-sensitive, not
    `sameRepo` (:9387, :9464). So two spellings of one repo get asked twice.
  - `logIsMine` adds its own owner check, `signedIn()?.toLowerCase() !== repo.owner.toLowerCase()`
    (:7302). `canWrite` already answers false without a token for that owner (`tokenFor`, :3317).
  - Collision keys lower-case a whole deck id, branch and path included (:7376).
  - The save lock lower-cases `repoPrefix`, branch included (:8030).
  - Tests build ids by hand (:7156, :7645), and so does one message (:3354).
- **Simpler:**
  - `getRepoChoice(ref)` and `setRepoChoice(ref, …)` keyed by `repoKey(ref)`; `repoName` is then
    only a label.
  - Every comparison uses `sameRepo`.
  - Drop the owner line from `logIsMine`.
  - Key the save group by `entryKey({ owner, repo, branch })`.
  - If folding case in paths is wanted (:7375 says so), name it once in `ref.ts`, as
    `logFileKey(repo, branch, path)`.
  - Tests use `deckId`.
- **Saves:** five hand-written case rules, which is the Shotgun Surgery simplicity 2 set out to
  stop. The case rule then lives in `ref.ts` alone.
- **Risks:** none in behaviour beyond fixing the double prompt. A bigger option is to store owner
  and repo as GitHub's `full_name` at Add, after which every comparison is exact. That needs
  Phase 1's live entries rewritten once, so it is not recommended now.

#### 3. Task 8a's summaries don't lower memory on the default start; the folder prompt does. Important.
- **What happens:**
  - Study is the first page (`src/ui/pages.tsx:19`, and an unknown route shows it).
  - With no saved choices, every deck is ticked (`src/ui/study/StudyPage.tsx:104, 135`).
  - `useLoadedDecks` then loads every ticked deck whole (plan:6332).
  - `refreshRepo` still reads `listDecks()` whole (`src/ui/library/refresh.ts:79`), and so does the
    new `pruneRepo` (plan:6816).
  - So the 1 GB case (forty 2 MB CSVs, plan:5844) still reaches memory once the learner chooses
    Read them all. Without Read them all, the folder prompt alone keeps that repo out.
- **The cost of summaries:**
  - a third store, kept in step by dual writes in one transaction;
  - a migration cursor inside the upgrade;
  - `DeckSummary` threaded through about 10 files;
  - `loadDecks` in two homes (`builtin.ts` :6171 and AppData's context :6211);
  - `<ReviewSession decks all>` taking two deck lists (:9521);
  - forward rewrites of `useAppData().decks` in Phases 3–6.
- **Simpler:** keep 8a's folder prompt as the bound, and move summaries to Later. Add them when a
  measured start that isn't all ticked needs them.
- **Saves:** about 590 plan lines (:5951-6541), one IndexedDB store, Task 8's upgrade left as it
  is, and the Phase 3–6 rewrites.
- **Risks:** a learner who reads a huge repo with Read them all loads it at every start. That is
  also true with summaries while all decks are ticked.

#### 4. The renamed-default-branch prune adds an options bag and a rule for a Minor. Minor.
- **Where:**
  - `RefreshOptions.entries` (plan:6734);
  - the `oldCopy` rule in `pruneRepo` (:6814-6830);
  - the Library passes `listRepos()` into every refresh (:6878).
- **Context:** it serves reliability 8, verified Minor, for a rare event. Remove and Add clears it.
- **Simpler:** keep the media prune (reliability 6) and move the old-branch decks to Later. If it
  is kept, express it as `forgetRepo({ ...ref, branch: old }, savedEntries)` for each stale branch.
  That reuses Remove's own "another entry still covers it" rule instead of a second copy.
- **Saves:** the `entries` option, one test (:6618-6634), and a second covers-by-other-entries
  rule.
- **Risks:** a renamed default branch keeps a second copy of its decks until the learner removes
  and re-adds the entry.

#### 5. One threshold for "large", not two. Minor.
- **Where:** `LARGE_REPO_FILES = 20`, together with `LARGE_REPO_BYTES` (plan:6742, :6783).
- **Why:** the measured harm is bytes (reliability 7). A file count stops an ordinary chaptered
  vocab repo, such as HSK 1–3 at 15 chapters each with no folder, behind "Read them all" on its
  first Add. Many files already have a guard: Phase 1's `limited` stop at the rate limit.
- **Simpler:** bytes only.
- **Saves:** one constant, one branch, and part of a test. It also takes a friction step off Dan's
  own use.
- **Risks:** a repo of hundreds of tiny files spends requests until `limited`. A signed-in learner
  has 5,000 an hour.

#### 6. Storage use belongs in Task 14's Settings, not in Tier 1 Task 8a. Minor.
- **Where:** plan:6934-7060. It is a display sentence from `navigator.storage.estimate()`, which
  deletes nothing, yet it is reviewed as Tier 1 data code.
- **Overlap:** Task 14 already edits `SettingsPage.tsx` (:9898).
- **Also:** 8a's header says "Four green steps, each its own commit" (:5848), but there are three
  commits.
- **Simpler:** move it into Task 14, or into 0b with the other display changes.
- **Saves:** one Tier 1 step, and a second edit to `SettingsPage.tsx` in the phase.
- **Risks:** none.

#### 7. Finishing a Remove: a journal of four functions and a second reader of `'repos'`. Minor.
- **Where:**
  - `markRemoval`, `clearRemoval`, `listRemovals` and `finishRemovals`;
  - `getSavedRepos` (plan:1531), which reads the same `'repos'` record as `listRepos`, with
    other rules (null against `[]`, and a shape check).
  - Remove now writes twice, the mark then the list, and the order between them is load-bearing
    (:1793).
- **Simpler:** keep the mark inside the list record. Remove saves the entry as
  `{ ...ref, removing: true }` in one write. Start-up forgets the marked entries and saves the list
  without them. The Library hides marked entries.
- **Saves:** a meta key, `getSavedRepos`, and the ordering rule, because one write is atomic.
- **Risks:** every `listRepos()` reader must skip marked entries (the Library, Task 8a's refresh,
  Phase 6's backup). One filter inside `listRepos` does it. Done together with finding 1's move,
  it lands in 8a.

#### 8. Task 7 copies ts-fsrs's DefaultScheduler preset by hand to keep `replay()` synchronous. Minor.
- **Where:**
  - 13 imports, 7 middlewares and 9 config values (plan:5133-5190);
  - a test that holds the copy equal to `DefaultScheduler` (:4942).
- **Why it is synchronous:** the only callers that need that are `unmatchedHistory` and
  `keysWithHistory` (:5338, :5345). They replay with FSRS at a made-up retention of 0.9 only to learn
  which keys and directions have history.
- **Simpler:**
  - Split `replay` into a synchronous grouping pass (keys, sides, aliases, merges) and a scheduling
    pass.
  - `unmatchedHistory` and `keysWithHistory` use the grouping only.
  - Review builds its scheduler once with `await DefaultScheduler({ desiredRetention, enableFuzz: false })`
    and passes it in. Its callers (Tasks 12 and 13) already await the logs.
- **Saves:** the copied preset, the equivalence test, and FSRS runs where none is needed. A later
  ts-fsrs update then needs no re-copy.
- **Risks:** `buildReview` and `applyReview` take a `Scheduler`, not a retention. That is the same
  number of parameters.

#### 9. Aliases and one-user exports. Minor.
- **The list:**
  - `exportProgress(deck)` is `exportLog(deck.id)` (plan:8083-8085). Two names for one export.
  - `repo.ts` imports `repoApiPath as repoPath` (:663), only so Task 3's quoted edit text still
    matches. That gives two names in `src/github` for one function.
  - `loadDecks` is exported from `builtin.ts` and also put on AppData's context (:5886, :6211). If
    summaries stay, keep one.
  - `unmatchedCards` is exported (:5353), but only `unmatchedHistory` and tests call it.
  - `src/progress/errors.ts` holds one class (:7872). It could sit in `log.ts`, beside
    `logProblems`, which feeds it.
- **Simpler:** one name each. Rewrite Task 3's quoted text rather than alias around it.
- **Saves:** five names in the barrels and in architecture.md, which AGENTS.md's sync table makes
  every reviewer track.
- **Risks:** none.

#### 10. Task 12 carries goal F6 (typed glosses), which isn't Review's queue. Minor.
- **Where:** plan:8764-8895.
  - The task is "Review's queue, and what it leaves out" (`src/study/review.ts`).
  - Steps 6–9 change `typing.ts`'s matching for Practice and Review alike.
  - It already has a commit of its own.
- **Simpler:** its own small Tier 2 task (for example, 12a), or Task 0b.
- **Saves:** the queue's review isn't diluted, and a fresh reviewer isn't asked to judge pinyin and
  gloss matching against the Review scenarios.
- **Risks:** one more close.

#### 11. Whole-file listings transcribe about 470 lines of unchanged Phase 1 code. Minor.
- **Where:**
  - `src/test/fake-github.ts`: 351 plan lines, of which about 200 are Phase 1's (plan:1952). The
    plan itself warns "If Phase 1's merged file differs … keep Phase 1's" (:1840-1842).
  - `e2e/fake-github.ts` (:2249).
  - `client.ts`: 199 lines, about 100 of them Phase 1's (:2828).
  - `refresh.ts`: 187 lines, nearly all Phase 1's, with Task 8a's edits then quoting it (:1001).
- **Why it matters:** the retro records that whole-file replacements twice nearly deleted newer
  tests (Phase 1, Tasks 5 and 8).
- **Simpler:** replace-or-add edits, as the rest of the plan does. These are still full code for
  everything the step writes, so AGENTS.md's "full code in every step" holds.
- **Saves:** about 470 plan lines, and the hazard of replacing a whole file.
- **Risks:** a quoted edit fails loudly if the file drifted, which is the better failure.

#### 12. Per-task boilerplate repeats AGENTS.md and contradicts itself. Minor.
- **Where:**
  - the close-message template, copied 16 times, though `docs/agents/close-task.txt` holds it;
  - 21 identical `make check` lines;
  - 22 `git add` / `commit -F` / `log -1` sentences;
  - 14 "Listing run: 2026-11-30 … N of N" paragraphs.
- **The contradiction:** in rewritten tasks, the "Listing run" line contradicts the task's own
  Forward note. Task 2 says "rewritten … not yet run" (plan:2360) above "Listing run … 8 of 8"
  (:2376). Tasks 9, 10, 13 and 14 do the same.
- **Simpler:** one line in each close step: "Close per AGENTS.md, message `docs/agents/close-task.txt`,
  Tier N". Keep the task-specific parts: the dispatch line, the checklist, Forward, Docs and the
  carried Minors. Drop the stale "Listing run" lines, since the closing commit's `Rounds:` records
  what ran.
- **Saves:** about 350 plan lines and one false status per rewritten task.
- **Risks:** an implementer must open `close-task.txt`. The dispatch already sends it.

### Answers to the brief

1. **Building more than needed:**
   - summaries (3);
   - the old-branch prune and its options bag (4);
   - a second threshold (5);
   - a hand-copied scheduler preset (8);
   - aliases and one-user exports (9);
   - a second reader of the saved list (7).
2. **Task 0:**
   - It is the right idea, at the wrong size (1).
   - It removes Phase 1's copies, but later tasks still add five case rules of their own (2).
   - `ref.ts` itself adds no duplicate. Its 15 exports each have a caller, and `deckPathOf` has
     exactly one (Task 14).
3. **Task 8a:**
   - Keep the folder prompt and the media prune.
   - Summaries should wait (3); the old-branch prune can wait (4).
   - Storage use moves to Task 14 (6).
   - Finishing Removes joins it (1, 7).
4. **Task sizing:**
   - Task 0 should split (1), and Task 12 should shed F6 (10).
   - Two pairs belong together: storage use with Task 14's Settings (6), and Remove's journal with
     Task 8a's stored-data work (1).
   - Tasks 3/4 and 10/11 are right as separate tasks.
5. **Length:** about 1,400 of the plan's 10,498 lines go with findings 3, 11 and 12, and none of
   that is code the build needs.


## Decisions

Made at Phase 2's start, after Dan moved all token work to a new last phase, Phase 7 (Phase 2 Q&A
item 3). Each finding about the token, sign-in or committing is carried to Phase 7's plan, in its
"From Phase 2's start council" list; the rest land in Phase 2's re-planned tasks. Rulings that
change the spec are on the Phase 2 Q&A page's *Decided without Dan*.

| Finding | Severity | Decision | Lands in |
|---|---|---|---|
| Goal 1 | Important | The bar tells the truth: "N reviews kept on this device" with how to export them, or "In the repo's log"; never "All reviews saved." in Phase 2 | Phase 2, Tasks 13 and 14; Phase 7, Task 10 for the committed states |
| Goal 2 | Important | Logs are read and cached on every Library refresh and as Review starts, signed out, for repos ticked "This repo's progress is mine" (Q&A ruling R1) | Phase 2, Tasks 9 and 13 |
| Goal 3 | Important | Token work: Phase 7, from Phase 2's start council list (the header link's `back`, "Sign in to save", saving on sign-in) | Phase 7, Tasks 6, 9 and 10 |
| Goal 4 | Important | Review keeps its own choices (meta `'review'`): every deck with history, plus the decks ticked, less those unticked (Q&A ruling R4) | Phase 2, Task 13 |
| Goal 5 | Important | New cards dealt in turn across the ticked decks; the recipes ticked for Review only when no other deck is on the device | Phase 2, Tasks 12 and 13 |
| Goal 6 | Important | The first card shows from the device at once; logs refresh in the background, and the queue is rebuilt only before the first grade | Phase 2, Task 13 |
| Goal 7 | Important (Dan's) | Asked: Phase 2 Q&A item 2, stay on the shared origin and narrow the token; carried in Phase 7's list | Phase 7, Task 6; the spec's shared-origin paragraph |
| Goal 8 | Important (Dan's) | Asked: Phase 2 Q&A item 3 moved the token work, and these checks with it, to Phase 7: Dan runs `make verify-github` at its start | Phase 7, Task 1 |
| Goal 9 | Minor | Fix: Study opens on its last mode (Q&A ruling R5) | Phase 2, Task 13 |
| Goal 10 | Minor | Fix: one session shell for Review and Practice; keys 1 to 4 grade with the typed answers | Phase 2, Task 13 |
| Goal 11 | Minor | Token work: Phase 7, from Phase 2's start council list ("Keep it on this device" can be undone) | Phase 7, Task 10 |
| Goal 12 | Minor | Fix: a card's directions kept apart in the queue | Phase 2, Task 12 |
| Goal 13 | Minor | Carry to Phase 2's phase-end list | Phase 2, phase-end list |
| Goal 14 | Minor | Fix: a progress line only for decks with history, Export and Import behind it | Phase 2, Task 14 |
| Goal 15 | Minor | Fix: S55's Situation made precise (the spec, this re-plan); a phase-end row for the S13 and by-ear results | the spec; Phase 2, phase-end list |
| Reliability 1 | Important | Token work: Phase 7, from Phase 2's start council list (cache GitHub's log on a save with nothing new) | Phase 7, Task 8 |
| Reliability 2 | Important | Save side: Phase 7, from Phase 2's start council list (one lock for saving and refreshing). Refresh side: Phase 2 has no save to race; the cache holds the committed file as last read | Phase 7, Task 8; Phase 2, Task 9 |
| Reliability 3 | Important | Read the log line by line; a bad line is skipped and named with its line number, never all or nothing (Q&A ruling R9) | Phase 2, Tasks 6, 8, 9, 9a, 13 and 14 |
| Reliability 4 | Important | Export covers every deck's progress: Settings' "Export progress", one progress file, and its import (Q&A ruling R8) | Phase 2, Tasks 9a and 14 |
| Reliability 5 | Important | The code and the published layout agree; the doc's "used again" was the wrong half and changes (Q&A ruling R7); `keysWithHistory` names the aliased keys; a replay test | Phase 2, Tasks 6 and 7 |
| Reliability 6 | Important | Refresh, Remove and finishing a Remove read decks by key range, never every deck | Phase 2, Task 8a |
| Reliability 7 | Minor | Moot: the deck prune it concerns goes to Later (S68, Q&A ruling R3); the media prune needs no entry list | the spec, Later |
| Reliability 8 | Minor | Fix: `applyReview` takes a review dated before the last one as at the last one; `grade()` resets its busy flag in a `finally` | Phase 2, Tasks 7 and 13 |
| Reliability 9 | Minor | Fix: the close messages' tier lines; Task 9 Tier 1; Task 13's review gets the failing-closed line | Phase 2, Tasks 6, 8, 8a, 9 and 13 |
| Reliability 10 | Minor | Fix: Testing Library's wait raised to 5 s for page tests | Phase 2, Task 8a |
| Reliability 11 | Minor | Fix: a Review test at 01:30 on each daylight-saving change day | Phase 2, Task 12 |
| Reliability 12 | Minor | Moot once summaries go to Later (simplicity 3) | the spec, Later (S67) |
| Reliability 13 | Minor | With goal 6 | Phase 2, Task 13 |
| Security 1 | Important (to Dan) | Asked: Phase 2 Q&A item 2, stay and narrow the token; the spec's open item names the mitigation | the spec; Phase 7, Task 6 |
| Security 2 | Important | Token work: Phase 7, from Phase 2's start council list (never echo the login; refuse a login that isn't GitHub-shaped; an uncontrolled login field) | Phase 7, Tasks 3 and 6 |
| Security 3 | Minor | Token work: Phase 7, from Phase 2's start council list (refuse a token with other characters; build the header in a `try`) | Phase 7, Task 3 |
| Security 4 | Important (process) | Token work: Phase 7, from Phase 2's start council list: Dan's steps, `make verify-github`; no agent uses a real token | Phase 7, Task 1 |
| Security 5 | Important (process) | Token work: Phase 7, from Phase 2's start council list (whose log counts once signed in, Tier 1 with the checklist). Phase 2's Task 9 is Tier 1 too: it decides which logs are trusted | Phase 7, Task 7; Phase 2, Task 9 |
| Security 6 | Minor | Token work: Phase 7, from Phase 2's start council list (`request` and `requestJson` off the barrel; a lint rule) | Phase 7, Task 3 |
| Security 7 | Minor | Token work: Phase 7, from Phase 2's start council list (`commitFiles` checks its paths) | Phase 7, Task 5 |
| Security 8 | Minor | Token work: Phase 7, from Phase 2's start council list (cached requests' headers in S17's search; one worker route) | Phase 7, Task 6 |
| Security 9 | Minor | Token work: Phase 7, from Phase 2's start council list (`[skip ci]`; a ruling on `#` and `@` in commit subjects) | Phase 7, Task 8 |
| Security 10 | Minor | Token work: Phase 7, from Phase 2's start council list (Forget token offers to remove private repos' decks and progress) | Phase 7, Task 6 |
| Security 11 | Minor | Token work: Phase 7, from Phase 2's start council list (a 401 forgets the token) | Phase 7, Task 3 |
| Security 12 | Minor | Carry to Phase 2's phase-end list | Phase 2, phase-end list |
| Security 13 | Minor | Export makes cells safe for spreadsheets (a leading `=`, `+`, `-` or `@` gets a backslash) and says so; Import reverses it (Q&A ruling R6) | Phase 2, Tasks 6, 9a and 14 |
| Simplicity 1 | Important | Split: Task 0a, `ref.ts` (Tier 1); 0b, the cleanup Minors (Tier 2); 0c, deck HTML's classes (Tier 1); finishing a Remove moves into Task 8a | Phase 2, Tasks 0a, 0b, 0c and 8a |
| Simplicity 2 | Important | Every later listing keys per-repo answers with `repoKey` and compares repos with `sameRepo` only | Phase 2, Tasks 8, 9, 13 and 14; Phase 7 |
| Simplicity 3 | Important | Summaries go to Later, with that reason (S67, Q&A ruling R2); Task 8a keeps the folder prompt as the bound, the media prune, and finishing a Remove | the spec, Later; Phase 2, Task 8a |
| Simplicity 4 | Minor | The renamed-branch prune goes to Later (S68, Q&A ruling R3) | the spec, Later |
| Simplicity 5 | Minor | One byte threshold for "large" | Phase 2, Task 8a |
| Simplicity 6 | Minor | Storage use goes to Task 14's Settings | Phase 2, Task 14 |
| Simplicity 7 | Minor | Remove's journal becomes a mark in the repos list | Phase 2, Task 8a |
| Simplicity 8 | Minor | Keep the hand-copied preset, with its test against `DefaultScheduler` | Phase 2, Task 7 (unchanged) |
| Simplicity 9 | Minor | Trim aliases and one-user exports (`exportProgress`, `repoPath`, `unmatchedCards` from the barrel; `LogFormatError` goes with saving to Phase 7) | Phase 2, Tasks 0a, 7 and 9a; Phase 7, Task 8 |
| Simplicity 10 | Minor | Goal F6 (typed glosses) becomes its own small task | Phase 2, Task 12a |
| Simplicity 11 | Minor | Whole-file listings transcribe only what changes | Phase 2, Tasks 0a and 0b; Phase 7's fake and client, at its start |
| Simplicity 12 | Minor | Per-task boilerplate fixed where it contradicts itself: each `Listing run:` line made true, the tier lines right | every Phase 2 task |

Claims checked: each task's Forward (Phase 2 start) note says what it checked against the code or
the plan. Every claim held against the plan as it stood, except where the split or another decision
made it moot or smaller:
- **Reliability 7** held against the old plan, and is moot: only the renamed-branch deck prune read
  the entry list, and it went to Later (simplicity 4).
- **Reliability 12** is moot with the summaries gone (simplicity 3).
- **Reliability 5** held, with a narrower gap than claimed: Phase 5's own `namesWithHistory` already
  counts renamed-away keys for a rename, so the editor's rename guard wasn't blind; the gap is a card
  added under a key still aliased, which `keysWithHistory` now names.
- **Simplicity 7** held, saving less than claimed: `getSavedRepos`, the `'removing'` key and the
  order between two writes go, but `saveRepos` must keep the marked entries and `listRepos` leave them
  out.
- **Goal 14**, applied, costs one thing: a deck with no history on this device has no per-deck Import
  in the Library; Settings' Import progress (the progress file) and a repo marked "mine" are the ways
  in.
- From the listing run, not the council: **R4** is moot (it quoted the summaries' AppData edit), and
  **R5**'s two causes were the summaries' loading; its third fix stays in Task 8a.
