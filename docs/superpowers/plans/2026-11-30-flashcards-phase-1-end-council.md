# Phase 1 end council

Four read-only reviewers on the whole `phase-1` branch (main's cfbaa9d to b624ab6, after the final
review's fix wave), one per lens, all on the most capable model. Their reports are committed here
before anyone acts on them; local paths are made repo-relative, and probes lived in a scratch folder
outside the repo. Decisions on each finding follow at the end, once each claim is checked.


## Goal fit and scenarios

## Phase 1 end council: goal fit and scenarios

Reviewer: goal fit and scenarios (read-only). Scope: `phase-1`, `cfbaa9d..b624ab6`, read as the code
stands. Read: the spec, the kickoff Q&A, the kickoff council page (G20), the Phase 1 plan (front
matter, rulings, Task 26, phase-end list), the ledger, `phase-end-list.md`, the final reviews, the
fix-wave report and re-review, and the code under `src/`, `e2e/`, `decks/`. Probes ran through
Vitest from a scratch folder outside the repo, importing `src/` by path; nothing in the repo changed
except this file.

Items already on the ledger, `phase-end-list.md` or the final reviews aren't repeated unless rated
differently (last section).

Counts: Critical 0, Important 4, Minor 6.

### The four questions, in short

1. **Goal fit.** Mostly yes. The four recipes are there, with the right content. The Hanzi grid,
   tone-number typing, SMILES reactions, KaTeX and highlighted code all draw. The bundled decks study
   offline, and the shell, fonts and the SMILES chunk are precached. The photo route works for a bare
   or fenced answer. Gaps: a pasted answer with prose around its fence (F1), Practice forgetting
   every choice on a phone (F2), and a phone check that can't fail for Dan's own decks (F3).
2. **Scenario statuses.** Honest for S01–S11, S14–S16, S57–S59 and S63. S05 and S57 are now
   correctly "partly built", and S13 and S16 are correctly "planned". S12 claims more than its proof
   shows, and the Proof cells of S61 and S64 don't name their tests (F9).
3. **Missing or wrong for Dan:** F1, F2, F5, F6, F7, F8.
4. **Rulings that were Dan's.** None of the build's rulings: pre-flight F1–F5, Task 4's `flag`,
   Task 11's "local voice wins", Task 12's SMILES caps, Task 13's deadline, Task 20's 行, Task 21's
   formula sides, Task 25's parking, and the fix wave's choices. Each is drift or implementation, and
   none changes the spec, a Dan decision or a scenario's outcome. 152b2c9's S10 text follows council
   G15, which was logged at kickoff. Two Dan items have fallen through the cracks, though: G20 (F4)
   and his settings checklist (F10).

### Findings

#### F1. Important: an AI answer with one sentence around its code block still pastes as a junk deck

- **Where:** `src/ui/library/LibraryPage.tsx:34-35`. `unwrapFence` unwraps only when a fence wraps
  the whole text. Then `src/format/table.ts:148` makes any first line of a headerless table its side
  names.
- **Probe:** the photo prompt's header and two rows in a ```` ```text ```` fence.
  - With "Here is the deck." before the fence: `ok: true`, sides `["Here is the deck."]`, 11 cards,
    nothing flagged.
  - With only "Let me know if you want an Example column." after the fence: sides
    `["```text"]`, 11 cards.
  - With a preamble ending in ":": refused, but with a side-name message ("can't hold : > , ; |…").
    It doesn't say to copy only the block.
- **Why:** chat models often add a sentence despite "deck file only". A phone's copy-message button
  copies all of it. S63's "text that doesn't read as a deck gets a clear message" then fails silently,
  on a route Dan asked for (Q&A 2). This is the residue of the final review's Important 2: its fix
  and its test cover only a bare fence.
- **Fix:** in `PasteDeck`, when the text holds exactly one fenced block, read that block and say so.
  Also refuse a headerless table with fewer than two sides (the fix for the known Minor 7, "one-column
  text files"), so whatever slips through gets a message. Test it with prose before and after the
  fence.

#### F2. Important: Practice forgets every choice, and opens on every deck mixed

- **Where:** `src/ui/study/StudyPage.tsx:97-107`:
  - the choices live in React state only;
  - with no `?deck=`, every deck on the device is ticked;
  - the start side is random, and the order shuffled.

  Also `:116`: any settings change remounts the session.
- **Why:** the installed app opens on `#/study`, since the manifest's `start_url` has no hash. So
  every launch on the phone opens all four recipes, plus every repo and pasted deck, shuffled, on a
  random side. The prompt can be an Example sentence or a SQL query. To study one Chinese deck from
  Hanzi with Pinyin typed, Dan must do this every session:
  1. open the settings, which are folded on phones;
  2. untick the recipes;
  3. pick the start side;
  4. tick the typed sides.

  Changing one setting mid-session restarts the session. Dan liked "able to select decks" in the
  spike. Phase 2's Review studies "the ticked decks" (phase-2 plan:5276), so the same default
  carries over.
- **Fix:** keep the last Practice choices in the meta store and use them when the address names no
  deck. The choices are the ticked decks, start side, sides in play, typed sides, order and reveal.
  It's a small Tier 2 change. Alternatively, make it the first item of Phase 2's Study task, logged as
  a ruling.

#### F3. Important: S13's phone check proves only the bundled decks, and comes after the merge

- **Where:** `docs/superpowers/plans/2026-11-30-flashcards-phase-1.md:11601` (step 9, "[Dan] S13 …
  study a recipe deck"); spec:375.
- **Why:**
  - **The check can't fail.** The recipe decks are compiled into the JS
    (`src/ui/library/builtin.ts:7`). They study offline even if IndexedDB, refresh, device media or
    Paste fail on that phone.
  - **It misses Dan's goal.** Dan wants his own decks, on his phone, offline.
  - **iOS storage needs checking.** iOS keeps a home-screen app's storage apart from Safari's, so
    decks added in Safari may be missing from the installed app.
  - **Untested on a phone:** `tts:` (F4) and typing Pinyin on a phone keyboard.
  - **It runs after the vibed merge,** so any failure is fixed after Phase 1 merges.
- **Fix:** extend step 9's [Dan] list. Inside the installed app:
  1. add a small public repo with a relative image or sound, or paste the photo prompt's answer;
  2. show a card;
  3. turn on airplane mode, force-close the app and reopen it;
  4. study the card;
  5. press Play on a `tts:` side;
  6. type Pinyin.

  Record each result on `2026-11-30-flashcards-phase-1-qa.md`, which doesn't exist yet. S13 stays
  "planned" until then.

#### F4. Important (question 4): G20 was never put to Dan, and Phase 1 ships it

- **Where:**
  - Q&A:109 says "The council (G20) raises it to Dan in the approval briefing".
  - `kickoff-council.md:127-129` and `:589` say the same.
  - The Approval table (Q&A:164-172) has no G20 row.
  - The code: `src/store/settings.ts:23` (`allowOnlineVoices: false`); spec:244-247.
- **Why:** G20's own words: "on a browser whose only Chinese voice is online, `tts:` stays silent by
  default … this is Dan's main audio path … surface it to Dan as an explicit choice." Nothing records
  that it was asked or answered. Suppose an Android phone has no Chinese voice data on the device.
  Every HSK Audio side then says "No on-device voice speaks zh-CN".
- **Fix:** ask Dan, in the *Asking Dan* format, at the phase-end briefing or at F3's Play step. The
  options are: off by default, on by default, or ask on the first Play. Record his answer on the
  phase Q&A page.

#### F5. Minor: the photo prompt gives polyphones the wrong sound, and its test reads an answer the prompt doesn't ask for

- **Where:** `src/ui/guide/photoPrompt.ts:19` ("tts: followed by the Hanzi"). Commit b3f3bd2 reverted
  that line from a sentence asking for a phrase that fixes the reading (`tts:一行字`).
  `src/ui/guide/photoPrompt.test.ts:10` writes `row|行|háng|tts:一行字`, which the prompt no longer asks
  for.
- **Why:** the prompt asks for 行 xíng and 行 háng as two lines, then for `tts:行` on both. So the háng
  card speaks xíng, and the same goes for 长 zhǎng, 还 huán and 觉 jiào. The HSK recipe avoids this
  (`decks/chinese/hsk1-first-words.txt:37`). The revert restored the listing's words, but the
  listing had the weaker text.
- **Fix:** restore the reverted sentence, as drift with a "Built differently" note. Make the test's
  row follow what the prompt asks.

#### F6. Minor: a typed English answer rarely matches a gloss with alternatives or "to"

- **Where:** `src/study/typing.ts:35-41`.
- **Probe:** each of these typed answers suggests Again ("Not this time"):

  | Typed | Expected |
  |---|---|
  | `eat` | "to eat" |
  | `ok` | "OK; all right" |
  | `row` | "row; line (of text)" |
  | `Chinese` | "Chinese (language)" |
  | `thanks` | "thank you" |

- **Why:** Q&A 8 asks for "short text sides (pinyin, English, terms) … a loose check". 7 of the HSK
  recipe's 30 English sides have this shape. In Practice Dan can override the suggestion, but from
  Phase 2 it feeds Review's grade.
- **Fix:** count an answer as exact when it matches any `;`-separated alternative, with parentheses
  and a leading "to " optional. Test it with the HSK glosses, and add a line on typed answers to
  `docs/deck-format.md`.

#### F7. Minor: the Guide's HSK text promises directions that Practice doesn't use

- **Where:** `src/ui/guide/GuidePage.tsx:19` ("three directions study it from the characters, the
  English or the sound"). Practice ignores `directions` (`src/study/practice.ts:19-33`), and Study this
  opens on a random start side.
- **Why:** Study this then prompts with Pinyin or an Example sentence. Directions matter only to
  Review (Phase 2) and to Anki export.
- **Fix:** reword it: "Start each card from Hanzi, English or Audio in Study settings; Review (coming)
  studies its three directions."

#### F8. Minor: a pasted deck is kept as "pasted.txt" and can't be read back

- **Where:** `src/ui/library/LibraryPage.tsx`:
  - `:97`: the default file name is `pasted.txt`;
  - `:114`: a second paste under that name asks to replace the first, and Cancel does nothing, with
    no hint;
  - `:265-281`: "On this device" offers only Remove.
- **Why:** the photo route makes one deck per sheet. The second sheet either replaces the first or
  silently does nothing. The device copy is the only one the app has, with no way to copy its text out
  and save it to a repo (Import's save comes in Phase 3).
- **Fix:**
  - default the file name from the pasted `#deck:` line, or make the id unique;
  - on Cancel, say "Rename it to keep both";
  - add "Copy the text" to each deck under "On this device".

#### F9. Minor (question 2): three "built" rows claim more than, or don't name, their proof

- **S12** (spec:374) is marked "built". `e2e/offline.spec.ts` proves three things: relative media
  shown or not shown, and a recipe deck offline. Two clauses are unproven: "full-URL images already
  shown appear", and audio at a full URL being missing. The test gap is on the phase-end list; the
  status word doesn't mention it.
- **S61** (spec:396) and **S64** (spec:398) are built, but their Proof cells read "named with the
  tasks". The tests exist:
  - S61: `src/ui/library/refresh.test.ts:215`, and `:85` for the limit;
  - S64: `src/format/table.test.ts:99`, `src/recipes.test.ts:27` and
    `src/ui/guide/photoPrompt.test.ts`.
- **Fix:** either set S12 to "built (full-URL image and audio parts unproven, on the phase-end list)",
  or add the e2e test. Name the tests in S61's and S64's Proof cells.

#### F10. Minor (question 4): Dan's last kickoff settings item is still open before a vibed merge

- **Where:** Q&A:178, "[ ] The ruleset's required status checks: added once Phase 1 Task 1's CI has
  run". CI has run since 4a77cf7. No phase-end step or list carries the item.
- **Why:** step 8 merges on the agent's own read of CI. Without required checks, the ruleset would
  let a red PR merge, and repo settings are Dan's to change.
- **Fix:** put it in the phase-end briefing as waiting on Dan, before step 8. The checks to require
  are `tests`, `leaks`, `shellcheck` and `build`.

### Known items, rated against Dan's goals

- **The SMILES ring cap** (Task 12 re-review: "revisit if a deck hits it") is closer to sophomore
  o-chem than that note suggests. The ring-digit counts for a Wittig with Ph₃P on both sides:

  | Molecule | Ring digits |
  |---|---|
  | ylide | 8 |
  | benzaldehyde | 2 |
  | stilbene | 4 |
  | Ph₃P=O | 6 |
  | **Total** | **20**, exactly the cap |

  The same reaction with naphthaldehyde is refused. The error text also says "20 ring closures" where
  it means 20 ring-closure digits (`src/render/smiles.ts`). Worth a timing check of a 12-ring
  reaction at step 4, and a per-molecule limit if that is fast. Minor.
- **The two 行 cards share one Hanzi prompt** (Task 20 Minor). This matters in Practice now, not only
  in Review: starting from Hanzi, Dan can't tell which reading is asked for. It stays Minor.


## Reliability

## Phase 1 end council: reliability

**Scope:** `phase-1`, cfbaa9d..6256b03, read as it stands. **Read:** the spec, AGENTS.md,
docs/architecture.md, `src/` (store, github, render, ui, study), `main.tsx`, `vite.config.ts`,
`playwright.config.ts`, the Makefile, `ci.yml`, the Phase 2 plan's Task 8 (DB_VERSION 2), and
`progress.md`, `phase-end-list.md`, the final reviews and the fix-wave report (to leave known items
out).

**Runs:**
- `make check` at 6256b03 was green: 342 unit tests in each of the three zones, lint, leaks, and
  14 browser tests.
- `make e2e ARGS="--repeat-each=8"` passed 112 of 112.
- The probes are scratch files outside the repo, under
  `scratch/rel/`.
  They import the repo's own modules:
  - `probe-db.mjs` (fake-indexeddb);
  - `v/*.probe.ts(x)` (Vitest, jsdom);
  - `pw/hostile.pw.mjs` (`markdown.ts` bundled into Chromium, as `e2e/render.spec.ts` does).

**Counts:** Critical 0 · Important 7 · Minor 6.

### Important

#### 1. One hostile card blanks the whole app: `renderMarkdown` throws, and nothing catches it

- **Where:**
  - `src/render/markdown.ts:151`: `marked.parse` rethrows any error inside it, a KaTeX error from
    the formula extension included.
  - `src/render/SideValue.tsx:135`: `renderMarkdown` runs inside `useMemo`, during render.
  - `src/ui/App.tsx:29-39`: the app has no error boundary anywhere.
- **Failure:** Chromium throws `RangeError: Maximum call stack size exceeded` from `renderMarkdown`
  for either of these values:
  - `'>'.repeat(2000)`, 2 KB of nested quotes;
  - `'$' + '{'.repeat(2000) + '$'`.

  In jsdom, a pasted deck holding one such card, opened at `#/study`, raised one uncaught
  `RangeError`. React then unmounted the root, leaving 0 characters of HTML: no header and no
  banner.
- **Why it matters:**
  - Study is the default page, and its defaults are all decks, a random start and a shuffle. So any
    start can land on that card and go white again.
  - An installed app has no address bar for reaching `#/library` to remove the repo.
  - The spec's *Hostile decks* treats every deck as hostile.
- **Fix:**
  - Wrap `marked.parse`, the cleaning and the formula pass in a try/catch. On failure, return the
    escaped text with a note, as `Smiles` already does.
  - Add an error boundary around each side value, and one around each page with a link to the
    Library.
  - Test both values above in `sanitize.test.ts`, and add a page test where the app survives.

#### 2. No size or depth budget on drawing a side: a large value freezes the tab

- **Where:** `src/render/markdown.ts:146-151`. The only caps are 2 MB per deck file
  (`refresh.ts:30`) and SMILES's limits (`smiles.ts:9-10`). Nothing limits one value.
- **Failure:** the time grows faster than linearly. Timed in Chromium on this Mac (phones are
  slower):

  | Value | Size | Time |
  |---|---|---|
  | `'*a'` repeated | 80 KB / 320 KB | 0.6 s / 8.7 s |
  | a nested list | 20 KB / 40 KB | 0.3 s / 2.3 s |
  | `<b>` repeated | 80 KB | 0.9 s |

  `'$x$ '` repeated to 80 KB gives 8.5 MB of HTML. A 2 MB value at those rates freezes the tab for
  minutes, or runs out of memory. It happens when the card shows, not at refresh.
- **Fix:**
  - Draw Markdown only for a value under a stated limit, say 20,000 characters and a nesting depth
    of about 50 (leading `>`, list indents, `{`). Beyond that, show the text as plain text, with the
    reason.
  - This is the pattern `MAX_SMILES_LENGTH` set. Put the limit in `docs/deck-format.md` beside the
    SMILES one.

#### 3. After giving way to DB_VERSION 2, a Phase 1 tab misreports storage as refused, and its repo decks vanish

- **Where:**
  - `src/store/db.ts:61-65`: `blocking()` closes the connection and sets `opening = null`.
  - `:47-84`: the next call opens at `DB_VERSION` 1 again.
  - `src/ui/notices.ts:21-24`: one notice slot, and the last one wins.
  - `src/ui/AppData.tsx:37`: `reloadDecks` falls back to the built-in decks on any error.
- **Failure (`probe-db.mjs`):**
  - **The run:** an old tab opens at v1, then another opens at v2. The old tab's next `openDb()`
    rejects with `VersionError`, and every later call does the same. The troubles reported are
    `['blocking', 'failed', 'failed']`.
  - **In the browser:** the banner moves from "A newer version… Reload this one" to "This browser
    won't let the app keep anything on this device (private browsing can do this)…", which is
    false. The next `reloadDecks` lists only the four recipes, so the learner's repo decks seem gone
    until a reload.
  - **When it happens:** at the Phase 2 rollout, with two tabs, or the installed app beside a
    browser tab. One tab's Reload applies the update, and the other gets the Phase 2 upgrade.
- **Why now:** an old tab runs Phase 1's code, so Phase 2 can't fix this afterwards. Phase 2's own
  R4 test (plan, Task 8, "upgrades while another tab still has version 1 open") uses a stand-in v1
  connection. It never runs this `openDb` in the old tab's role.
- **Fix:**
  - After `blocking`, keep a `superseded` flag. `openDb()` then rejects with a typed error and
    reports `blocking` again, never `failed`.
  - Give notices a priority: `update-ready`, `stale-app` and `app-update` aren't replaced by
    `storage-failed`.
  - On that typed error, `reloadDecks` keeps the decks it has.
  - Test: Phase 1's `openDb`, then a v2 `openDB` from idb, then `openDb()`. The trouble stays
    `blocking`.

#### 4. Start-up waits for IndexedDB before drawing anything, so a blocked upgrade is a blank page

- **Where:**
  - `src/main.tsx:14-23`: `createRoot(...).render` runs only in `syncBuiltinDecks().finally`.
  - `src/ui/App.tsx:27`: `watchForTrouble` subscribes in an effect, after that render.
  - `src/store/db.ts:58-60`: `blocked` is reported once, to no listener.
- **Failure:**
  - **Probe:** with another v1 connection that doesn't close, a v2 open stayed pending (still
    unsettled after 500 ms). It settled only once the other connection closed.
  - **In a Phase 2 tab:** this is the case where any v1 connection doesn't run its `blocking`
    handler, such as a tab frozen in the background or one still mid-open. The tab never renders.
  - **The notice:** the design's "An older copy of the app is open in another tab. Close it, then
    reload." (council R4) can't show. Its event fired before any listener existed, and nothing
    renders anyway.
- **Fix:**
  - Render at once, and run `syncBuiltinDecks` inside `AppDataProvider`'s load (or race it against a
    few seconds).
  - Call `watchForTrouble` at module load in `main.tsx`, before the first `openDb`.
  - Phase 2's R4 test should add a v1 connection with no `blocking` handler, and assert that the app
    renders with the notice.

#### 5. Remove during a refresh leaves ghost decks that no screen can remove

- **Where:**
  - `src/ui/library/LibraryPage.tsx:206-212` (`remove`), and `:295`: Remove stays enabled while a
    refresh is busy.
  - `src/ui/library/refresh.ts:113` (`putDeck`) and `:123` (`remember`) carry on after
    `forgetRepo`.
- **Failure (`v/race.probe.ts`):**
  - **The run:** a six-deck repo, with Remove pressed after about two reads. When the refresh
    finished, the store held 5 decks of a repo no longer in the Library.
  - **Where they show:** in Study's deck list and in the default all-decks Practice.
  - **No way to remove them:** the Library shows decks only under a repo entry, so there is no
    Remove for them.
  - **The memos:** `remember()` also writes back the memos that `forgetSkipped` had just cleared.
  - **How it happens:** "Add the wrong repo, press Remove at once" does this, because Add starts a
    refresh.
- **Also:** `forgetRepo` (`refresh.ts:130`) for an entry with no branch deletes the decks of every
  branch. That includes another Library entry for the same repo at a set branch, or one with an
  overlapping folder.
- **Fix:**
  - Disable Remove while that repo is busy, or give `refreshRepo` an `AbortSignal` that it checks
    before each `putDeck` and `saveSkipped`.
  - `forgetRepo` should spare ids that another remaining entry covers.
  - Add a page test for Remove during Add.

#### 6. Storage only grows, and quota errors are swallowed; Phase 2's unsaved reviews will share it

- **Where:**
  - `src/store/media.ts:57-72`: put and get only. Nothing ever deletes media.
  - `src/ui/library/refresh.ts:128-134`: `forgetRepo` drops decks and memos, but not media.
  - `src/render/deckMedia.ts:100-103`: `QuotaExceededError` gives `undefined` and isn't
    remembered, so each showing fetches the file again. Each fetch spends one of the 60 hourly
    requests.
  - `vite.config.ts:66`: 300 opaque images. Workbox's docs put each at about 7 MB of Chrome's quota,
    so about 2 GB counted.
- **Failure:**
  - Every re-recorded audio file leaves its old copy, because keys carry the SHA.
  - Every removed repo leaves all its media.
  - Nothing reports the usage.
  - When the origin hits its quota, or a phone evicts it, all of it goes, because eviction is per
    origin. `persist()` may be refused, as `persist.ts` says.
  - From Phase 2, "all of it" includes unsaved reviews. That is the spec's failure "review history
    lost without you being told".
- **Fix:**
  - `forgetRepo` deletes the repo's media by key range (the encoded `owner/repo@` prefix).
  - A full refresh deletes that repo's keys whose path and SHA no stored deck names.
  - Lower `maxEntries` (about 60), or set `purgeOnQuotaError: true`.
  - Remember a quota refusal for the session.
  - Phase 2 shows `navigator.storage.estimate()` in Settings.

#### 7. Every deck is loaded whole at every start, and nothing bounds what one repo brings in

- **Where:**
  - `src/ui/AppData.tsx:48` and `:37`: `listDecks()` puts every card of every deck into React state.
  - `src/ui/library/builtin.ts:61`: `syncBuiltinDecks` runs a second `listDecks()` before the first
    render.
  - `src/ui/library/refresh.ts:33-35` and `:62`: every `.csv`, `.tsv` and `.txt` file up to 2 MB is
    read.
- **Failure:**
  - **Measured (`v/heap.probe.ts`):** a 1.95 MB data CSV, the kind a data-science course repo keeps,
    reads as a 10-side deck of 43,781 cards. Each parsed deck takes about 25 MB of heap.
  - **A course repo:** adding one with no folder, holding 40 such files (an hour's 60 requests
    covers them), keeps about 1 GB.
  - **At every start:** that 1 GB is loaded twice before Study shows. A phone tab can run out of
    memory on every start, and the only way out is clearing the site's data. From Phase 2, that
    also clears the unsaved reviews.
- **Fix:**
  - Keep a summary per deck (id, name, card count, flags) for start-up and the lists, and load a
    deck's cards when a session starts.
  - `syncBuiltinDecks` reads only the bundled key range (`getAllKeys` with
    `IDBKeyRange.bound(PREFIX, PREFIX + '￿')`).
  - When a refresh finds more than, say, 20 candidate files or 10 MB, it suggests a folder before
    reading.

### Minor

#### 8. A renamed default branch keeps a second copy of every deck for good

- **Where:** `src/ui/library/refresh.ts:57-59`: `stored` covers only the current branch's prefix.
  `LibraryPage.tsx:215`: `decksOf` for an entry with no branch lists every branch.
- **Failure:** after `master` becomes `main`, the next refresh stores every deck again under
  `@main`. The `@master` copies are never refreshed or removed, so the Library and Practice list
  each deck twice. From Phase 2, progress kept on the device stays on the old ids.
- **Fix:** after a full refresh of an entry with no branch, drop that repo's decks on other
  branches that no other entry claims. Or filter `decksOf` to the resolved branch.

#### 9. CI's retries hide the flakes the local gate catches

- **Where:** `playwright.config.ts:12`, `retries: process.env.CI ? 1 : 0`.
- **Failure:** S12 failed 2 of 5 runs locally while CI stayed green. The Pages deploy is gated on
  this job, and a task closes on green CI. The final review noted this but listed no item for it.
- **Fix:** keep `retries: 1`, and add `failOnFlakyTests: !!process.env.CI`. It is in Playwright 1.65
  (`types/test.d.ts:1327`), so a pass on retry fails the job.

#### 10. Local checks run on Node 25 while CI runs Node 24, and nothing says so

- **Where:** `.node-version` says 24. This machine runs Node 25.8.2. `Makefile:31` (`check`) runs no
  version check.
- **Failure:** a local green `make check` doesn't predict CI on a runtime difference, and the
  reverse is true too.
- **Fix:** a `node-version` prerequisite for `check` that compares `node --version`'s major with
  `.node-version` and warns or fails.

#### 11. Two `make e2e` runs in one folder collide

- **Where:**
  - `Makefile:58-61`: `vite build` empties and rewrites `dist/` each run.
  - `playwright.config.ts:19`: `reuseExistingServer` is on locally, on the fixed port 4173.
- **Failure:** this project runs several agents at once (a council, fix agents). A second run
  rebuilds `dist/` under the first run's live server, so requests fail mid-test. A run that finds
  4173 taken tests whatever that server serves.
- **Fix:** build into a per-run `outDir` with a free port, or take a lock in the target (`mkdir` is
  atomic and works with make 3.81).

#### 12. A stale tab's SMILES card shows a JavaScript error as its reason

- **Where:** `src/ui/notices.ts:54-56` calls `preventDefault()` on `vite:preloadError`. In the
  build, Vite's preload helper then resolves `undefined`, and `src/render/smiles.ts:30`
  destructures it.
- **Failure:** this happens in a tab left open across a deploy that changed the smiles-drawer
  chunk, after `cleanupOutdatedCaches`. The card reads "Couldn't draw the SMILES … (Cannot
  destructure property 'default' …)". The `stale-app` banner is right; the card's sentence isn't.
- **Fix:** in `drawSmiles`, check the module before using it and throw "This part of the app was
  updated; reload to draw it."

#### 13. One unreadable file fails the whole refresh, and the message blames the repo name

- **Where:**
  - `src/github/repo.ts:73`: a symlink with a deck extension, whose target is outside the repo,
    gives NotFoundError "… isn't a file". So does a file deleted between the list and the read.
  - `src/ui/library/refresh.ts:89` rethrows it.
  - `src/ui/library/messages.ts:9-10` turns it into "GitHub can't find that repo, branch or
    folder."
- **Failure:** every refresh of that repo fails, and the message sends the learner to check a name
  that is right.
- **Already known:** the whole-refresh abort is T22 M3 on the list. The message is new.
- **Fix:** catch NotFoundError per file in `refreshRepo` and list the file as skipped with that
  reason.

### The four questions

1. **Loss, hangs and crashes:** 1, 2 and 7 (crash or freeze), 3 and 4 (DB_VERSION 2), 5 and 8
   (refresh and remove), 6 (storage).
   - **Fine:**
     - A rate-limited refresh keeps unread decks and saves its memos, and listTree's limit gives
       the reset time.
     - A truncated tree deletes nothing.
     - Offline start: every built file is precached, and the main chunk is 765 KB, under Workbox's
       2 MiB per-file cap. That cap needs watching as Phases 3–4 add libraries.
     - The update flow after d9a402c holds: the first install's `controllerchange` is ignored, and
       a dead press reloads at once.
2. **Tests:**
   - **Results:** green and stable here: three zones, and the browser tests 112 of 112 at eight
     repeats.
   - **Time and randomness:** time is pinned (fake timers are restored in `afterEach`, resets are
     fixed epochs, locale text is matched by prefix). Randomness is avoided: tests pick Deck order
     and the first side.
   - **Still open, already listed:** `render.test.tsx` reaches the real api.github.com. A
     `beforeEach` fetch stub that throws, in `src/test/setup.ts`, would close it.
   - **New:** 9 and 11.
3. **CI against local:**
   - **What CI covers:** what `make check` covers, plus shellcheck, the history leak scans, the
     Pages build and its CSP check. CI's default zone is UTC, so its `make test` repeats
     `test-utc`; Dan's own zone runs only locally.
   - **Gaps:** retries (9) and the Node version (10). The denylist scan runs locally only, by
     design.
4. **Phase 2:**
   - **Sound:** the v2 upgrade itself (`if (oldVersion < 2)` keeps the decks, and Task 8 tests it).
   - **Fix in Phase 1:** 3 and 4. Old tabs and the start-up order are Phase 1's code, and Phase 2's
     R4 test can't see either.
   - **Already a forward item:** Phase 2 Task 2's `client.ts` listing would undo the idle deadline.


## Security

## Phase 1 end council: security

Reviewer: security lens, read-only. Range: `cfbaa9d..b624ab6` on `phase-1` (131 commits). Read: AGENTS.md,
the spec's *Constraints*, *Deck repos, tokens and security* and *Open items*, `docs/architecture.md`,
the kickoff council's S1–S24 and decisions, `progress.md`, `phase-end-list.md`, the fix-wave report and
re-review, and the code. Probes ran in the scratchpad against the repo's own `node_modules` (marked
18.2.1, DOMPurify 3.4.18 under jsdom); action SHAs checked with `git ls-remote`; the Pages environment's
branch policy read with `gh api` (read only). "Unverified" means not run here.

### Checklist (the built app)

- **Secrets: fine.** No token exists in Phase 1 (`src/github/index.ts:1`); tests use `fakeToken()`
  (a fresh UUID). CI uses no `secrets.`. The hooks, `gitleaks.toml`, `leakcheck.py` and the leak jobs
  are unchanged since `cfbaa9d`. One forward gap: S8's protection is per command, and later plans drop it (F3).
- **Permissions: fine.** The workflow has `contents: read`. Only `pages` has `pages: write` and
  `id-token: write`, and the `github-pages` environment deploys from `main` only (custom branch policy).
  Every checkout has `persist-credentials: false`. There is no `pull_request_target`. The app asks the
  browser for persistent storage only.
- **Network exposure: fine, apart from S1 (Dan's accepted risk).** `connect-src` is the path plus
  `api.github.com`. `request()` refuses control characters, `//`, backslashes and dot segments before
  `fetch` (`client.ts:16-33`), and sends with `credentials: 'omit'` and no referrer. ESLint's network
  rule has a test. Images and audio from any https host are trackers by design (Q&A 5). Online voices
  are opt-in. The worker caches cross-site images only. Findings: F4 (quota) and F7 (S1's record).
- **Failing closed: fine, one gap.** These all fail closed:
  - `resolveUrl` gives `''` for anything that isn't https;
  - a file of unknown size is refused (`repo.ts:75`);
  - bytes off the allowlist are refused (`media.ts:59-60`);
  - `formulaFits` defaults to false;
  - the CSP builder throws on a malformed site;
  - CI greps the deployed policy.

  The gap: unit tests can reach the real `api.github.com`, because nothing denies `fetch` by default (F8).
- **Injection: findings.** No script path was found. The `<script>`, event-handler, `javascript:`,
  `style`, `<base>`, `<form>`, `<dialog>`, `<area>`, `<use>`/`<image>`/`<feImage>` and `srcset`
  routes are closed, and KaTeX goes in after cleaning, with `trust:false` and `maxSize:10`. What
  remains is navigation, imitation and denial of service: F1, F2, F5, F6.
- **Logging: fine.** There is no `console.*` in `src/` or `build/`, and none in the built `sw.js` or
  Workbox. Errors name a status and a path only. A body that isn't JSON gets a fixed sentence.

### Kickoff security decisions for Phase 1: built?

| ID | Decision | Built? |
|---|---|---|
| S1/S22 | Path-scoped CSP, `base-uri`/`frame-src 'none'`, split `style-src`, `data:` only where needed; open item | Yes (`src/csp.ts`; CI check at `ci.yml:104`; spec :450). `img-src data:` (SVG) and `font-src data:` (Vite inlines a small KaTeX font) are both used. |
| S2 | No style attributes; KaTeX after cleaning; `dialog`/`map`/`area` forbidden; every URL attribute through `resolveUrl`; tests | Yes (`markdown.ts:85-131`, `sanitize.test.ts:63-172`). But MathML `href` survives without a target (F2), and `class` survives (F5). |
| S3 | Media keyed by repo, branch, path and SHA; prefix check; a bad `%` skips one reference | Yes (`media.ts:48-54`, `raw.ts:22-32`, `deckMedia.ts:21-46`). |
| S4 | `resolveUrl` resolves first, https only (or the app's origin); control-character and backslash tests; Tier 1 | Yes (`classify.ts:36-50`, `classify.test.ts:45`). |
| S5 | One allowlist, checked by bytes, always typed; SVG from `data:` | Yes (`media.ts:25-41`, `deckMedia.ts:108-114`). |
| S8 | No install scripts | Built differently (plan:92): `--ignore-scripts` on each command and in the Makefile export, no repo npm config file. Holds in Phase 1; later plans break it (F3). |
| S9 | Tasks 9 and 25 Tier 1; Task 22 runs the checklist | Yes (see the tiers below). |
| S12 | KaTeX `maxSize` | Yes. Negative `\kern`/`\raisebox` sizes aren't capped, but `.value, .math { contain: paint; overflow: clip }` (`styles.css:141`) clips them. |
| S13 | `<meta name="referrer" content="no-referrer">` | Yes (`index.html:6`), plus `referrerpolicy` on every `src`. |
| S16 (P1 part) | Size caps on fetched files | Yes: 10 MB a file, 2 MB a deck, an unknown size refused. There is no cap on what one side renders (F1). |
| S17 (P1 part) | Dot segments and backslashes refused | Yes, both in `request()` and in `parseRepoInput` (`LibraryPage.tsx:20-27`). |
| S20 | ESLint refuses network globals outside `src/github/` | Yes (`eslint.config.js`, `src/test/network-rule.test.ts`). |
| S24 | `SANITIZE_NAMED_PROPS` | Yes (`markdown.ts:153`). |
| S6 | No change (Dan's own step) | Not applicable to Phase 1. |

S7, S11, S18 and S21 are Phase 2's; S14 and S15 are Phase 3's; S10, S19 and S23 are Phase 6's.

### Tiers against AGENTS.md's Tier 1 scope

I mapped every commit that touched `src/github/`, `src/render/markdown.ts`, `classify.ts`,
`deckMedia.ts`, `SideValue.tsx`, `smiles.ts`, `src/csp.ts`, `vite.config.ts`, `index.html` or
`eslint.config.js` to its `Plan:` trailer:
- Tasks 1, 3, 9, 10, 12, 13, 15 and 25 are Tier 1, and are the only tasks that changed that scope.
- Task 22's only `src/github` change (8d995aa) had a Tier 1 re-review with the checklist
  (`task-22-rereview.md:51`).
- The phase-end fix wave's Tier 1 diffs (603682d, a6d7c76, d9a402c, 18695f0) had the checklist
  (`final-fix-wave-rereview.md:114`).

One borderline task: Task 14 (Tier 2) built `src/store/media.ts`, S5's byte allowlist and S3's keys (F9).
No task is Tier 1 without needing to be.

### What a hostile public deck can still do

- **Run script:** nothing found, under both DOMPurify's checks and the CSP.
- **Phish:** a MathML `href` can send the app's own tab to a look-alike page on WebKit (F2). The
  app's CSS classes can imitate its UI inside the card (F5). An ordinary link opens a new tab, by design.
- **Exfiltrate:** only what the deck already knows, through https image and audio loads (accepted, Q&A
  5). Deck HTML can't read other decks or the store.
- **Overlay:** contained. Style attributes are gone, and `.value` has paint containment, so even the
  app's `position:absolute` classes stay inside the card. `popover` survives but has no invoker today (F6).
- **Deny service:**
  - a side built for the block-math tokenizer freezes the tab (F1, measured);
  - cross-site images, and media of 10 MB a file, can fill the origin's shared quota (F4);
  - deck `<audio autoplay loop>` ignores the app's Autoplay setting (F6).

### CI and supply chain

- **Actions:** all five pinned actions match their tags (`git ls-remote`). `upload-pages-artifact`
  pins its inner `upload-artifact` by SHA too.
- **npm:** exact versions, and every resolved package comes from `registry.npmjs.org` with an
  integrity hash. The only package with an install script is `fsevents` (optional, macOS), and it
  doesn't run under `--ignore-scripts`. Dependabot watches actions and npm, with a 7-day cooldown.
- **No dependency cache;** the leak scripts have no Python dependencies.
- **Deploy:** `pages` runs on `main` only, after `tests`, `leaks`, `shellcheck` and `build`. It deploys
  the separate `make build`, whose policy CI checks names the Pages site.
- **Playwright's Chromium download:** fixed by the locked Playwright version but has no checksum of
  ours. That is the norm; no finding.

### Findings

**F1. A side built for the block-math tokenizer freezes the tab for minutes or more. Important (verified).**
- **Where:** `src/render/markdown.ts:47-50`.
- **Attack:** for every line starting `$$`, the regex `^\$\$([\s\S]+?)\$\$…` scans the rest of the
  side, so time grows with the square of the side's length. With marked 18.2.1 and this extension
  copied verbatim, lines of `$$a`:

  | Side length | Time |
  |---|---|
  | 16 KB | 0.25 s |
  | 32 KB | 1.0 s |
  | 64 KB | 3.9 s |

  Without the extension, 128 KB takes 17 ms. The 2 MB deck cap allows a side far beyond these. The
  tab freezes when the card shows, and again on every Practice start that reaches it. Separately,
  nothing caps how much Markdown, KaTeX or highlight.js work one side gets.
- **Fix:** cap the Markdown one side renders (for example 100 KB, shown as text with a sentence,
  like SMILES). Make the block tokenizer linear: bound the search, for example to the paragraph, or
  find each closing `$$` once per render. Add a time-bound test like `classify.test.ts:86`.

**F2. A MathML `href` stays a same-tab link. Important (unverified in a browser).**
- **Where:** `src/render/markdown.ts:128-131`, which adds `target`/`rel` only when `localName === 'a'`;
  `src/ui/study/CardView.tsx:89`, whose click filter doesn't exclude it.
- **Attack:** DOMPurify keeps `href` on MathML elements (probed: `<math href>` and `<mrow href>`
  survive, resolved to https). WebKit treats `href` on any MathML element as a link in the same
  frame. That is from memory of WebKit's MathML code, not run here, and WebKit is every browser on
  iOS. So tapping the card to reveal can replace the app with a deck-chosen page: S2's "navigate the
  tab to a look-alike sign-in page", on the phone, which matters once Phase 2 has sign-in.
- **Fix:** in `afterSanitizeAttributes`, drop `href` and `xlink:href` from every element except `a`
  (HTML or SVG). Add a test with `<math href>` and `<mrow href>`.

**F3. Later plans' `npm install` listings drop `--ignore-scripts`. Important.**
- **Where:**
  - `docs/superpowers/plans/2026-11-30-flashcards-phase-3.md:99` and `:891`;
  - `…phase-4.md:275-276`;
  - `…phase-6.md:313-314`.
- **Problem:** S8 was built as a flag on every command plus the Makefile export, with no repo npm
  config file (`phase-1.md:92`). These bare commands, run outside make, would run every transitive
  install script in Dan's shell, where his secrets are exported. That is the exact case S8 closes.
- **Fix:** at phase-end step 5, add `--ignore-scripts` to each listing. A `make add` target
  (`npm install --ignore-scripts --save-exact $(PKGS)`) would make it structural. A repo npm config
  file stays Dan's call (plan:92).

**F4. Cross-site images and deck media can fill the origin's shared quota. Important.**
- **Where:** `vite.config.ts:61-67` (`maxEntries: 300`, opaque responses kept, no
  `purgeOnQuotaError`); `src/render/deckMedia.ts:94-98` (each file up to 10 MB, no total).
- **Attack:** a deck naming a few hundred distinct https images fills the quota. Workbox's docs put
  Chrome's padding at about 7 MB per opaque entry (unverified here), so roughly 2 GB. Relative media
  adds up to 10 MB a file. The quota is shared with every sibling Pages site. After that, IndexedDB
  writes fail: refreshed decks, media, and Phase 2's unsaved reviews.
- **Status:** the phase-end list has the opaque cache as Minor (Task 25, M3). From the security side,
  a hostile deck can trigger it on purpose, and it reaches data in Phase 2.
- **Fix:** `expiration: { maxEntries: 100, purgeOnQuotaError: true }`; consider a per-repo budget for
  kept media; fix the "count fully" comment.

**F5. Deck HTML keeps `class`, so it can wear the app's own UI inside a card. Minor (verified).**
- **Where:** `src/render/markdown.ts:153`.
- **Attack:** `class="btn primary"`, `notice`, `error` and `visually-hidden` survive (probed). A deck
  can draw a fake "Reveal" or "Sign in again" button or banner as a link to its own page.
  `contain: paint` (`styles.css:141`) keeps it inside the card, so it imitates the app but can't cover it.
- **Fix:** an `uponSanitizeAttribute` filter that keeps only the classes the renderer makes
  (`hljs…`, `language-…`, `math-display`), and a test.

**F6. Deck `autoplay`, `loop` and `popover` attributes survive. Minor (verified).**
- **Where:** `src/render/markdown.ts:90`.
- **Problem:** `<audio autoplay loop src="https://…">` plays by itself, ignoring the app's Autoplay
  setting. `popover` and `popovertarget` survive. No invoker exists today, because `button` and
  `input` are forbidden, but a shown popover sits in the top layer, which escapes containment.
- **Fix:** add `autoplay`, `popover`, `popovertarget` and `popovertargetaction` to `FORBID_ATTR`.

**F7. The S1 risk record doesn't say a sibling site can persist script through the offline cache. Minor (docs).**
- **Where:** spec `:450-458`.
- **Problem:** since Task 25, any page on the shared origin can rewrite the app's precache, because
  Cache Storage is per origin. One visit to a compromised sibling page leaves JS that runs as the app
  on every start until the next deploy, and the path-scoped CSP doesn't stop it. Task 25's review
  ruled this inside S1 (`task-25-review-standards.md:34`); the record only says "replace its service
  worker".
- **Fix:** one sentence in the open item, and re-offer S1's own-origin fix to Dan before Phase 2
  ships sign-in.

**F8. Unit tests can reach the real network. Minor here (Important on the phase-end list already).**
- **Where:** `src/test/setup.ts:1-9`.
- **Problem:** nothing denies `fetch` by default. The held-media tests in `render.test.tsx` call
  `api.github.com`. From the security side, Phase 2's tests will hold tokens, fake ones, and should
  fail closed.
- **Fix:** stub `fetch` to throw in `setup.ts`; tests opt in to the fake GitHub.

**F9. Task 14 was Tier 2 but built a security boundary. Minor (process).**
- **Where:** `src/store/media.ts`: the byte allowlist and keys that decide what becomes a
  same-origin `blob:`.
- **Problem:** it is outside AGENTS.md's literal Tier 1 scope and ran no security checklist. This
  council's check found it correct: bytes sniffed, blobs typed, SVG from `data:`, keys unambiguous.
- **Fix:** name media typing (`src/store/media.ts`) in AGENTS.md's Tier 1 line, or record it in the retro.


## Simplicity

## Phase 1 end council: simplicity

Read-only review of `phase-1` (cfbaa9d..6256b03) against the spec, AGENTS.md, docs/architecture.md,
the kickoff council's Y rulings, progress.md, phase-end-list.md and the final whole-branch review.

**How it was checked.**
- Every export was grepped for callers in `src/`, `e2e/` and `build/`, and for users in the Phase 2–6 plans.
- The bundle was measured from a source-mapped `vite build` into a scratch folder, so `dist/` was left alone.
- `make test` passed: 342 tests in 4 s.

**What's already parked.** The final review parked many duplicates as Minor: its M1 (helpers), M8 (owner case), M10 (`hasMedia`) and M11 (re-parsing on each keystroke), plus T15 M7 (`decodePath`). This report names them only where a simpler structural fix removes them, or where Phase 2's plans would add more copies.

**What the severities mean here.**
- **Important:** do it before Phase 2 builds on it.
- **Minor:** do it when convenient.

Nothing below drops one of Dan's decisions, a council ruling or a scenario.

### Findings

**1. Keep the bundled decks out of IndexedDB. Important.**
- **Where:**
  - `src/main.tsx:12-23` holds the first render until `syncBuiltinDecks()` finishes.
  - `src/ui/library/builtin.ts:52-62` writes the bundled decks to the store, using a JSON deep-equal to decide.
  - `src/ui/AppData.tsx:18-23, 37, 57-61` falls back to the in-memory copy when storage is refused.
  - `src/ui/library/LibraryPage.tsx:149, 252` re-parses all four decks on every render, then filters them back out of the store list (`isBuiltin`).
- **Why it's more than needed:** the decks are already in the precached JavaScript. The store copy adds a start-up dependency, a second code path, and a known bug that is parked: "a store that opens but missed the start-up sync shows no bundled decks" (progress.md:221; final-fix-wave-report.md:86).
- **Also:** `builtinDecks()` stamps `fetchedAt: new Date()` on every call (`builtin.ts:41`), and StudyPage's `sessionKey` includes `fetchedAt` (`StudyPage.tsx:116`). So on the storage-refused path, every `reloadDecks` restarts a Practice session.
- **Simpler:**
  - Parse once, as a module constant: `BUILTIN = builtinDecks()`.
  - AppData shows `[...BUILTIN.decks, ...await listDecks()]`.
  - The Library lists `BUILTIN.decks` and `BUILTIN.skipped` directly.
  - Delete `syncBuiltinDecks`, `storageRefused` and the gate in `main.tsx`.
- **Saves:**
  - about 30 lines, plus the start-up IndexedDB round trips;
  - the parked partial-sync bug, by deletion;
  - the first half of final M11.
- **Risks:**
  - Phase 6's `syncReminders` and `makeBackup` read `listDecks()` directly (phase-6.md:1386, 2409). They need one shared `allDecks()`, or the recipe decks' reminders and progress are missed.
  - The Overview diagram's `syncBuiltinDecks` edge changes (diagrams never wait).

**2. One home for repo ids, keys and paths, before Phase 2 adds more copies. Important.**
- **Ids:**
  - `owner/repo@branch:` is built by hand at `builtin.ts:10`, `location.ts:7` and `:12`, `skipped.ts:26`, and in an encoded form at `media.ts:53`.
  - There is a fourth variant, `repoKey`, at `LibraryPage.tsx:15`.
  - The same-repo test is written twice: `LibraryPage.tsx:215` (`decksOf`) and `refresh.ts:130` (`forgetRepo`).
  - `refresh.ts:52` calls `deckLocation(ref, '')` only to learn the branch.
- **Paths:**
  - segment encoding at `raw.ts:6`, `repo.ts:13`, `deckMedia.ts:13` and `media.ts:50`;
  - the decode-and-refuse-dot-segments check at `raw.ts:25-31` and `deckMedia.ts:21-28`;
  - three differing segment rules at `LibraryPage.tsx:25`, `:180` and `:185`.
- **Why now:** Phase 2's listings write the tuple again, lower-cased this time: a new `sameRepo` (phase-2.md:4152) and keys at phase-2.md:4243 and 4890. Phase 5 adds another encoder (phase-5.md:2481). Phase 1's ids are case-sensitive (final M8). Log-collision keys and deck ids built by different hands, with different case rules, are exactly where Shotgun Surgery bites.
- **Simpler:**
  - One small module, for example `src/github/ref.ts`, holding `deckId`, `repoPrefix`, `repoKey`, `sameRepo` (case-insensitive, one rule), `encodePath` and `safeRelativePath`.
  - Phase 2's listings are rewritten to use it (Forward).
  - `client.ts`'s `unsafePath` stays as the Tier 1 last guard.
- **Saves:** about 8 copies today and 4 planned. Final M1, M8 and T15 M7 close in one change.
- **Risks:** it touches Tier 1 files (`raw.ts`, `deckMedia.ts`), so it needs a Tier 1 review. Ids change case only if `sameRepo`'s rule is also applied to storage; keep ids as GitHub returns them.

**3. docs/architecture.md copies UI internals, against the kickoff's Y7 ruling. Important.**
- **Where:** `docs/architecture.md:253-280` and `:300-338`.
- **What it lists that no later plan consumes:**
  - `PracticeState`, `startPractice`, `revealSides`, `answerItem`, `usePractice`, `unionSides` and `PRACTICE_GRADES`;
  - `RECIPES` and `PHOTO_PROMPT`;
  - `parseRepoInput` and `unwrapFence`;
  - `isDeckCandidate`, `mediaShas` and `MAX_DECK_BYTES`;
  - `builtinFile` and `builtinId`;
  - a 600-character behaviour comment on `LibraryPage` (line 277).
- **The ruling:** kickoff-council.md:644 (Y7): "keeps the diagrams and cross-module contracts; UI-internal modules get a line each."
- **Simpler:**
  - Keep what later phases consume: `CardView`'s props, the grade lists, `PAGES`, `useAppData`, the notices, `deckLocation`, `errorMessage` and `StudyChoices`.
  - Give each other UI file one line.
- **Saves:** under AGENTS.md's sync table, every rename of those names is a doc edit plus a grep, and a drift check in each review. Phase 2 would add Review's internals the same way.
- **Risks:** none; agents read the code for UI internals.

**4. Make `LoadedDeck.flagged` required, and drop the fallback for decks stored before flags existed. Minor.**
- **Where:**
  - `src/store/types.ts:18-24` makes `flagged` optional;
  - `LibraryPage.tsx:41-42` re-runs `validateDeck` on every render when it's absent;
  - `architecture.md:206` documents that fallback.
- **Why the fallback isn't needed:** no Phase 1 build has ever shipped. Pages deploys only from `main` (ci.yml:106, 116), and `main` (cfbaa9d) has no app. So no device holds a deck without flags.
- **Simpler:** `flagged: Issue[]`, and no fallback.
- **Saves:**
  - the second half of final M11;
  - the forward note "later LoadedDeck builders set `flagged`" (progress.md:219) becomes a compiler error, so it no longer has to be remembered.
- **Risks:** a developer's own browser that still holds an old deck needs one Refresh.

**5. `RefreshReport.decks` has no reader. Minor.**
- **Where:** it is built at `refresh.ts:19, 74, 82, 92, 103, 115`. The Library reads the decks from AppData, and no later plan reads the field.
- **Simpler:** drop the field. `refresh.test.ts`'s ten `report.decks` assertions read `listDecks()` instead, which is what the page actually shows.
- **Saves:** 6 push sites, a field, and a line in architecture.md:264.
- **Risks:** none found.

**6. `render/classify.ts` belongs in `src/format`, as the spec's layout says. Minor.**
- **Where:**
  - `classify.ts` is pure (its own header says so).
  - `render/index.ts:1-2` documents a workaround: "pure code imports src/render/classify directly".
  - `study/typing.ts:2` and `ui/library/refresh.ts:7` deep-import it.
  - The spec's *Code layout* gives `src/format` "read, write, values, settings".
- **Simpler:** move it to `src/format/values.ts` and export it from the format barrel.
- **Saves:** the deep-import rule, and the risk that someone imports the render barrel (and with it DOMPurify) from pure code. Phase 3 and Phase 4 have 9 listings to rewrite now rather than later.
- **Risks:** an import churn only.

**7. Trim the barrels to what other modules use. Minor.**
- **Format** (`src/format/index.ts:3-7`) exports 11 names used only inside `src/format`, which no later plan names: `readBlocks`, `writeBlocks`, `readTable`, `writeTable`, `DECK_EXTENSIONS`, `defaultDirections`, `KEY_JOINER`, `nameFromFile`, `normalValue`, `parseDirections` and `parseKey`.
- **Render** (`src/render/index.ts:4-8`) exports `fetchDeckMedia`, `displayUrl`, `deckMediaRef`, `LOCAL_MEDIA_ROOT`, `loadVoices`, `pickVoice`, `whenVoicesReady`, `drawSmiles` and `valueBody`, used only inside `src/render`.
- **Elsewhere:**
  - `rawPrefix` is exported (`github/index.ts:6`) for a test only;
  - `hasMedia` (`media.ts:70`) is dead (final M10);
  - `studySides` (`validate.ts:6-9`) and `studiedSides` (`settings.ts:19-22`) are one function under two names, and it is inlined again at `table.ts:170`, `table.ts:320` and `blocks.ts:85`.
- **Simpler:**
  - Export only what crosses a module boundary now or in a written plan.
  - Keep one `studySides`.
  - Tests import from the file.
- **Saves:** a smaller surface for architecture.md and reviews to track.
- **Risks:** none.

**8. KaTeX is 31% of the start-up JavaScript; load it on first formula. Minor (measure on a phone first).**
- **The main chunk:** 765 KB minified, 244 KB gzip. In order of size:
  - KaTeX 235 KB;
  - react-dom 167 KB;
  - yaml 94 KB;
  - highlight.js 50 KB;
  - marked 49 KB;
  - DOMPurify 28 KB;
  - app code about 70 KB.
- **Already lazy:** smiles-drawer (191 KB) and workbox-window load in chunks of their own.
- **Who needs KaTeX:** of the 61 bundled cards, only ML concepts' 14 use formulas. Practice draws its first card on load (`#/study`, all decks ticked), so everything else in the chunk is needed at once.
- **Simpler:**
  - SideValue calls `import('katex')` (and its CSS) only when a value holds `$`.
  - `renderMarkdown` keeps its slot mechanism, and shows TeX as text until KaTeX arrives.
- **Saves:** about 76 KB gzip of parsing at start-up, where phones feel it. Bytes downloaded don't change, since the precache fetches every chunk anyway.
- **Risks:**
  - It's in the sanitiser path (`markdown.ts`), so it needs a Tier 1 review.
  - A second render when KaTeX arrives.
- **Not recommended:** making highlight.js lazy too (it's small for the work), or replacing `yaml` (the bundled `.md` decks need it at start-up, and the spec says YAML).

**9. `e2e/smoke.spec.ts` is covered by csp.spec, and the CSP-violation listener is copied. Minor.**
- **Where:**
  - `csp.spec.ts:22-32` already loads every route and checks the `Flashcards` h1. The smoke test's only extra check is `toHaveTitle`.
  - The console listener is the same at `csp.spec.ts:23-26` and `guide.spec.ts:36-39`.
- **Simpler:**
  - Add the title check to csp.spec and delete smoke.spec.
  - Write one `cspViolations(page)` helper in `e2e/`.
- **Saves:** a spec file and one browser start per run.
- **Risks:** none.

**10. `mediaKey` packs two key shapes into one signature, and `lookUpDeckMedia` rebuilds a key it already has. Minor.**
- **Where:**
  - `media.ts:48-54` builds both shapes, so callers write `mediaKey(null, path, null, deck.id)` (`deckMedia.ts:45`; phase-3.md:2622, phase-4.md:3770).
  - `deckMedia.ts:95-97` recomputes exactly `ref.key`: the same deck, path and SHA as `deckMediaRef` (`:40`).
  - `:98-99` stores the file and then reads it back to get the typed Blob.
- **Simpler:**
  - Split it into `repoMediaKey(repo, path, sha)` and `localMediaKey(deckId, path)`.
  - Use `ref.key` in `lookUpDeckMedia`.
  - Have `putMedia` return the typed Blob.
- **Saves:** two `null` arguments at every call, and one database read per first showing.
- **Risks:** forward rewrites of 6 listings in Phases 3–5.

**11. Two small UI copies. Minor.**
- **Where:**
  - The "On this device" list (`LibraryPage.tsx:269-280`) repeats `DeckList` (`:53-66`), adding only a Remove button.
  - The card id `` `${deckId}␟${cardIndex}` `` is built at `usePractice.ts:22` and again inline at `StudyPage.tsx:76`.
- **Simpler:**
  - `DeckList` takes an optional `onRemove`.
  - Export `itemId` from `usePractice.ts`.
- **Saves:** about 12 lines, and one place to change the id.
- **Risks:** none.

### What Phase 2 should do first (question 2)

In this order, before Review and the review log build on them:
1. Finding 2, the one id, key and path module. Phase 2's own listings are the next copies.
2. Finding 1, the bundled decks out of the store, with one `allDecks()` that Phase 6 will use too.
3. Finding 4, `flagged` required.
4. Finding 3, trimming architecture.md.
5. Finding 6, `classify` moved into `src/format`.

### Docs, scripts and tests (question 4)

**What doesn't earn its keep:**
- architecture.md's UI internals (finding 3);
- `e2e/smoke.spec.ts` (finding 9);
- the `report.decks` assertions (finding 5);
- `hasMedia` and its tests (finding 7).

**What does earn its keep:**
- `network-rule.test.ts` guards S20.
- `render.spec.ts`'s in-test Vite build is the only way to see N2's requests.
- The two containment tests are kept by ruling (Task 18).
- `icons.ts` is there because binaries can't be leak-scanned (kickoff, "checked and not worth changing").
- The leak and commit-message scripts are never-relaxed guards.


## Decisions

Each claim was checked against the code by a separate verifier, with reproductions in Chromium
(`.superpowers/sdd/…/council-verify.md`, git-ignored; verdicts summarised here). Severity is the
verified one. **4a** and **4b** are phase end step 4's two fix waves (4a: Tier 1 and data; 4b: Tier 2
and 3); **P2** is Phase 2's plan, rewritten at step 5; **Later** is the spec's Later.

| Finding | Verified | Severity | Decision |
|---|---|---|---|
| Goal F1: prose around the fence pastes as a junk deck | confirmed | Important | 4b: paste reads the one fenced block and says so; a headerless table with fewer than two sides is refused with a message |
| Goal F2: Practice forgets its choices | confirmed (a goal-fit gap) | Important | 4b: the last Practice choices kept in the meta store and used when the address names no deck |
| Goal F3: S13's check proves only bundled decks | partly: step 9 tests S13 as written | Minor | step 4 (plan text): step 9's [Dan] list adds Dan's own deck in the installed app, a force-close offline, Play on `tts:`, typed Pinyin |
| Goal F4: G20 never asked | confirmed | Important | asked; Dan chose "ask on the first Play" (phase Q&A item 1); built in 4b with the spec's Audio paragraph |
| Goal F5–F10 | confirmed | Minor | F5, F7, F9 in 4b (prompt, Guide, status rows); F8 in 4b (distinct pasted-deck names); F6 to P2 (typed glosses with alternatives); F10 waits on Dan (phase Q&A) |
| Reliability 1 + 2, Security F1: a hostile side blanks or freezes the app | confirmed (smallest: `>`×1,756; `$$` lines quadratic) | Important | 4a: rendering failures contained (text with a note); an error boundary per side and per page; a per-side budget (characters and nesting) drawn as text beyond it; a linear `$$` tokenizer; the limit in `docs/deck-format.md` |
| Reliability 3: an old tab after DB_VERSION 2 | confirmed in Chromium | Important | 4a: a superseded flag, notice priority, `reloadDecks` keeps its decks |
| Reliability 4 + Simplicity 1: start-up waits on IndexedDB; bundled decks stored | confirmed (4 unlikely) | Important | 4a: bundled decks kept in memory and merged into the list; render at once; `watchForTrouble` before the first `openDb` |
| Reliability 5: Remove during a refresh leaves ghost decks | confirmed | Important | 4a: the refresh aborts on Remove, Remove waits for a busy repo, `forgetRepo` spares ids another entry covers and deletes the repo's media |
| Reliability 6 + Security F4: storage only grows | partly: a full quota blocks writes, it doesn't delete | Minor until Phase 2 | 4a: the image cache at 100 entries with `purgeOnQuotaError`; a quota refusal remembered for the session. P2: media no stored deck names deleted on a full refresh; usage in Settings |
| Reliability 7: every deck loaded whole | partly (two reads, not two copies) | Important | the double read goes with 4a's in-memory bundled decks; P2: per-deck summaries, cards loaded when a session starts, a folder suggested for large repos |
| Reliability 8–13 | mostly confirmed | Minor | 9 and 13 in 4a/4b (CI fails on a flaky test; one unreadable file doesn't fail a refresh); 10 in 4b (docs); 8 to P2 with media cleanup; 11 and 12 Later (local-only collision; a stale tab's message) |
| Security F2: MathML `href` | Chromium: not followed; WebKit's source follows it | Important (iOS) | 4a: `href` and `xlink:href` dropped from every element but links |
| Security F3: bare `npm install` in later plans | confirmed | Important | step 5: a `make add` target and every later listing through it |
| Security F5–F9 | confirmed | Minor | F6 in 4a (`autoplay`, `popover` dropped); F8 in 4a (fetch refused by default in unit tests); F7 in 4b (S1 risk text); F5 to P2, before sign-in; F9 to the retro |
| Simplicity 2: one home for ids, keys and paths | confirmed | Important | P2, its first task, with Simplicity 4, 5, 7, 10, 11 |
| Simplicity 3: architecture.md lists UI internals | confirmed | Minor | 4b, with built parts drawn solid |
| Simplicity 6, 8, 9 | partly | Minor | 6 to P2; 8 Later (measure KaTeX on a phone first); 9 in 4b |

The per-task Minors on the phase-end list: behaviour fixes in 4a/4b where cheap (the 403 with no
reset header and the local reset time; `#anchor` links; SMILES's ring limit per molecule after a
timing check; the reused `<audio>` and the late object URL; an unclosed quote's line; Grignard's
steps; the Rosetta example; the `//host` sentence); the rest carried forward in the retro and
attached at step 5 to the later task that next touches the file.
