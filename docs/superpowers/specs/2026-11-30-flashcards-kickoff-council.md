# flashcards: kickoff council

Four read-only reviewers, one per lens, on the spec and the six phase plans as committed at
`595e8a2` (2026-11-30). Their reports are recorded here as given, before anyone acts on them.
Finding IDs carry the lens: **G** goal fit and scenarios, **R** reliability, **S** security,
**Y** simplicity. The session's check of each claim, and each finding's severity and decision,
follow in *Decisions*, added in a later commit.

## Goal fit and scenarios

Read-only. Line numbers are for the files as they stand on `phase-1`. Spec = `docs/superpowers/specs/2026-11-30-flashcards-design.md`, Q&A = `docs/superpowers/specs/2026-11-30-flashcards-qa.md`, P1–P6 = `docs/superpowers/plans/2026-11-30-flashcards-phase-N.md`.

**Overall:** the plans cover everything I was asked to check: the four recipes and the photo prompt in Phase 1 (P1 Tasks 20, 21 and 24), spreadsheet export (P3 Task 8), the format spec (P1 Task 2, extended in P2 and P3) and Android (P6). The phase order is the one Dan approved in D6, and every phase ends with something usable. The gaps are in how some of Dan's decisions were carried out, and in what a Chinese-vocab user would run into.

### Findings (most important first)

**G1. One duplicate key blocks the whole deck, Practice included; Chinese homographs make this common. Important.**
- **Where:** spec:153 says "a deck that breaks either is flagged, not studied". Dan's choice (Q&A:46) was only "duplicate keys are flagged". In P1 Task 7, `parseDeck` returns `ok:false`, and `refreshRepo` (P1 ~8079) moves the file to "skipped". Practice uses no keys, yet can't study the deck.
- **Recipe and prompt make it worse:** the HSK recipe and the Guide teach `#key:Hanzi`, and the photo prompt (P1:8850) says "each Hanzi only once", so the AI silently drops one of 行 xíng / 行 háng. P4's own Review Focus 3 names exactly this case.
- **Why it matters to Dan:** one homograph makes a whole chapter unstudyable, with no editor until Phase 5. "Not studied" is neither Dan's words nor marked as the agent's call.
- **Fix:** keep flagging, but still allow Practice. In Review, leave out only the clashing cards and show the message. Teach homographs in the recipe and the prompt, and drop "each Hanzi only once". Mark "not studied" as the agent's call, or ask Dan.

**G2. Phase 3's Anki-text import refuses homographs that Phase 4's `.apkg` import accepts. Important.**
- **Where:** P3:1597, the test "names the file line of a duplicate first field", returns `ok:false` for the whole file. P4:41 says such a deck "still imports, keyed on another unique field, or on a new `Anki ID` side … never refused".
- **Why:** the same Chinese Anki deck imports as `.apkg` but is refused as text.
- **Fix:** move P4's key-choice rule (sort field, then the first unique field, then `Anki ID`) into a shared helper that P3's `readAnkiText` uses.

**G3. Auto save publishes review logs in public repos and never says so. Important.**
- **Where:** Q&A:45 records the consequence: "saving progress to a public deck repo … makes the progress public". The spec never mentions it. `DEFAULT_SETTINGS` has `autoSave: true` (P1:4485), and P2 has no warning text or test about public repos.
- **Why:** Dan's first signed-in Review on a public deck repo commits his study times and typed answers publicly. The same happens to students who fork a public deck repo.
- **Fix:** carry the Q&A 6 consequence into the spec's *Studying and progress*. Before the first log commit to a public repo, ask once per repo (commit, or keep on this device) and remember the answer. Say so on About, and add a scenario row.

**G4. "Anki directions chosen at export" became "no picker". Important.**
- **Where:** spec:36–37 says "with the Anki directions chosen at export". P4:73 says "the deck's `directions` setting is that choice … so the Export page adds no picker". Dan raised the need himself (Q&A 9a): "when we export we need a way to manage whihc field goes on with side of the anki card".
- **Why:**
  - Without a picker, choosing card types means editing the file by hand until Phase 5.
  - The change also moves Review's schedule, because `directions` is shared.
  - The Export page doesn't show which card types it will make.
  - The ruling isn't logged on any Q&A page.
- **Fix:** either reword the spec Goal and get Dan's OK, or add an export-only picker preselected from `directions` and list the card types in the export preview.

**G5. Offline study leaves out media named by a full URL. Important.**
- **Where:**
  - What the spec promises: spec:176 says "Studying never needs the network", and spec:387–389 says the app "caches only media the decks name".
  - What P1 builds: cross-site audio is never cached (P1:9182), and cross-site images are kept only once shown (P1:9296).
  - S12's test uses only a relative SVG.
- **Why:** Dan chose "Any URL" (Q&A 5). Full-URL audio never plays offline, and images for cards not yet seen are blank on the subway.
- **Fix:** either fetch full-URL media at refresh (this needs a CSP change, so it's a security call), or state the limit in the spec, S12's Expected, the Guide ("put audio beside the deck") and About, and pin the decided behaviour in S12's test.

**G6. In Phase 1 the photo prompt ends in a GitHub commit, not "you import it". Important.**
- **Where:** Q&A:53 says "…returns a table in the deck format, and you import it". The Phase 1 Guide (P1:8965) says "save its answer as a .txt file in your deck repo, and refresh the Library". Import only arrives in Phase 3, and P3:2982 fixes the Guide only "If the Guide's photo-to-table prompt says how to import a table".
- **Why:** Dan's motivating case is a photo taken on the phone. In Phases 1–2 that means a commit through GitHub's web editor, and the Phase 3 fix might not trigger.
- **Fix:** add a "paste a deck to study on this device" box in Phase 1 (`parseDeck` + `putDeck`), or say plainly in the spec that import comes in Phase 3. Make P3's Guide edit unconditional.

**G7. Phase 6 ships known Android gaps decided without Dan, and every update wipes the phone's data. Important.**
- **Where:**
  - P6:905: "Each CI run signs its APK with a new debug key … uninstalling deletes the decks, unsaved reviews and settings".
  - P6:2182: "no download handler, so exports may not save; the back button closes the app …; Android's WebView may have no `tts:` voice".
  - The fixes are deferred to Later at phase end (P6:2283–2286).
  - The README tells users to "export your progress" before updating, which may not work in the app.
- **Why:**
  - S45 expects "studies offline like the web app".
  - Chinese decks depend on `tts:`.
  - "No native code beyond the notification plugin" is a scope call that should be Dan's.
- **Fix:** at Phase 6's start, ask Dan for a stable signing-key secret (secrets are his stop anyway), and whether to add a text-to-speech plugin and `@capacitor/app` back handling as tasks. Check `speechSynthesis` in the WebView in Task 1, not Task 6. Correct the README line.

**G8. The 60-requests-an-hour limit makes media-heavy repos impractical in Phase 1. Important.**
- **Where:** `refreshRepo` (P1 ~8061–8099) makes one request per deck and one per relative media file. Phase 1 has no sign-in (spec:67), yet Q&A 5's own example is `audio/nihao.mp3` beside the deck.
- **Why:** a 150-word chapter with one recording per word needs roughly three hours of refreshes, and students who never sign in stay at that pace. S11 and S12 use repos of 2–5 files.
- **Fix:** fetch media lazily (on first show), or show how many files remain and when the refresh resumes. Note the limit in the spec, and add a scenario: a 100-media repo, signed out.

**G9. "One prompt per direction" (agent's call B2) blocks a common Chinese setup and makes Anki imports lossy. Important.**
- **Where:** spec:153 and Q&A:81 (B2). P4:71 says two card types from the same field "keep the first".
- **Why:** Hanzi→Pinyin and Hanzi→English as separately scheduled directions is common. Dan can't write that, and an imported deck that has it loses a card type.
- **Fix:** put the trade-off to Dan as a scenario question. If he wants it, key a direction's history by its prompt plus an optional direction name.

**G10. Planning rulings aren't on any Q&A page. Minor.**
- **Where:** AGENTS.md:133–134 says a vibed ruling is "logged on the phase's Q&A page as 'decided without Dan'", and Resume step 9 reads only Q&A pages. Rulings that live only in docs:
  - the spec:231 ruling (cached committed log);
  - P4's "Calls this plan makes" (P4:61–77);
  - about 20 P5 planning rulings, including "Keep mine", which overwrites GitHub's version (P5:3741).

  Only P3 writes its ruling to a phase Q&A page.
- **Why:** Dan's briefings won't show these, so he can't overrule them.
- **Fix:** list every planning ruling in a "Decided without Dan (planning)" section of the kickoff Q&A page, or copy them to each phase's Q&A page at phase start.

**G11. S15's test doesn't check what the spec says each example gives. Minor.**
- **Where:** P1 Task 7's spec-examples test asserts only `cards=N` or `error-line=N`.
- **Fix:** let examples also declare `key=` and `sides=`, and assert them.

**G12. S05's Library half is proven only for a README. Minor.**
- **Where:** S05's proof is `errors.test.ts`; the "skipped with the reason" part rests on S11's `hsk1/README.md`.
- **Fix:** add a duplicate-key deck to Task 22's or Task 23's test and assert its reason.

**G13. The photo prompt gives decks one Review direction, and its output is never parsed. Minor.**
- **Where:** the prompt (P1 ~8838) has no `#directions`, so the default (spec:150) makes English→rest the only direction. S14 only checks that the copied text contains two strings.
- **Fix:** add the HSK recipe's `#directions` to the prompt, and test that the prompt's header plus a sample row parses.

**G14. Anki-text export writes `tts:你好` and `smiles:` as literal text. Minor.**
- **Where:** P3:1284; only P4's `.apkg` writes `[anki:tts lang=…]`.
- **Why:** the spec counts "decks that only work in this app" as failure.
- **Fix:** reuse the tts conversion in `writeAnkiText`.

**G15. Practice shows four grades that do the same thing. Minor.**
- **Where:** in `answerItem` (P1:6457), Hard, Good and Easy are identical. The spike Dan liked had "Again or Got it", and the spec calls Practice "the spike's free mode".
- **Fix:** show Again / Got it in Practice.

**G16. The spec's Phase 1 "Done means" claims writing the user can't do. Minor.**
- **Where:** spec:300 says "Both formats read and written". No Phase 1 screen calls `writeDeck`.
- **Fix:** reword to "the writer built; used from Phase 3".

**G17. Stale or wrong lines in the Q&A page and spec. Minor.** Fix each line:
- Q&A:92–94 says "not yet decided", but Q&A 10 settled it.
- Q&A:34–35 says "still to be settled", but Q&A 12 settled it.
- B3 (Q&A:82) cites "design question 13", which the Design table doesn't have.
- spec:211 says "(Dan liked this in the spike)" about autoplay; the Q&A page doesn't record that.
- spec:270–271 says About tells users "only requests to GitHub leave the device", which contradicts full-URL media. P1's About text (P1:5965) is correct.

**G18. Phase 1 shows repo SVGs through `blob:` URLs in the app's origin, the exact risk Phase 5 refuses SVG uploads for. Minor; for the security reviewer.**
- **Where:** the P1 Task 22 test stores `cat.svg` as `image/svg+xml`, and Task 15 shows stored media through object URLs. P5:1779 leaves SVG out "because an SVG opened from an object URL is a document in the app's origin". Real impact unverified.
- **Fix:** apply the same rule to repo media.

**G19. S25's proof path doesn't match the plan. Minor.**
- **Where:** spec:335 names `src/ui/library/DeckProgress.test.tsx`; P2 Task 14 creates `src/ui/progress/DeckProgress.test.tsx`.
- **Fix:** align them.

**G20. Online voices are off by default (agent's call B5). Minor.**
- **Why:** on a browser whose only Chinese voice is online, `tts:` stays silent by default. The app explains why, but this is Dan's main audio path.
- **Fix:** surface it to Dan as an explicit choice.

### Phase order
The order serves Dan's priorities: spaced repetition comes second, and the editor and Android follow what they depend on. The two weak joins are the photo prompt → import gap (G6), and Phase 1's Library being practical only for small public repos until Phase 2's sign-in (G8). Phase 6's app is weaker than the installed web app for Chinese decks (G7).

### Scenario rows
- **S01–S16:** fine except:
  - S05: Library half not proven (G12).
  - S12: relative media only (G5).
  - S13: a manual check; unverified whether Dan has both an Android phone and an iPhone.
  - S14: prompt output never parsed (G13).
  - S15: weak proof (G11).
  - S16 is a phase-end live check and is fine.
- **S57, S58, S59:** fine. Test bodies read for S57 and S58; test names for S59.
- **S17–S27, S55, S56:** tasks and test names match the Expected column. Test body read for S17 only. S25's proof path differs (G19).
- **S28–S32:** fine by test names. S31 rests on Dan's check in Anki (P3 Task 10).
- **S33–S37:** the task mapping is consistent; test bodies not read (unverified). S35 rests on Dan's manual check.
- **S38–S44:** S44's test body read, and it's fine; the rest are fine by test names.
- **S45:** at risk by design (G7).
- **S46:** fine by test names, plus Dan's manual check.

## Reliability

Read-only. The reviewer read the spec, `AGENTS.md`, `docs/architecture.md`, every plan's header, Global Constraints, Review Focus and task list, then the code behind each question. R3, R7 and R9 were re-run as copies of the plan's logic in a scratch `check.mjs`; the rest are read from the listings. P1–P6 are the six plan files, with their line numbers.

**R1. Critical: the editor's save rewrites the committed review log without the lines it can't read.**
- **Where:** P5 Task 2, L846–849, used by `save.ts` `logChange`, L2648–2651: `const merged = mergeLogs(logText === null ? [] : parseLog(logText), events); return { events: merged, text: writeLog(merged) };`
- **Why it's wrong:** `parseLog` silently leaves out unreadable lines. Phase 2 refuses to save in that case (`LogFormatError`, Review Focus 1), and `docs/deck-format.md` (P2 L2602) promises: "The app never writes a log back without a line it can't read."
- **Scenario:** a log holds a hand-typed or future-version line. A key rename in the editor commits the log with every unreadable line gone, and nothing says so.
- **Fix:** check `logProblems(logText)` in `addToLog`/`logChange`, and refuse with `LogFormatError`'s message. Add a test.

**R2. Critical: every Android update deletes device-only progress, and the documented way out doesn't work in the app.**
- **Where:** P6 L905–907 (each CI run signs with a new debug key; uninstalling deletes decks, unsaved reviews and settings); L2182 (no download handler, so exports may not save); L2283 (the stable key on the Later list).
- **Scenario:** recipe decks, other people's repos and local imports keep progress on the device only. A newer APK needs an uninstall, and "Export your progress" doesn't save a file inside the WebView, so all of that history is lost on every update.
- **Fix, before Phase 6 merges (secrets are Dan's call):** a stable signing key as a repo secret, or an in-app backup that needs no native code (copy all decks' progress to the clipboard and paste it back, merged by `importProgress`).

**R3. Critical (narrow race): a save clears unsaved events by time, not by which events it committed.**
- **Where:** P2 L3968 (`upTo` from the unsaved events), L3982 (`clearUnsaved(deck.id, upTo)`), L3312 (deletes every event with `time <= upTo`). `importProgress` (L4012–4018) adds older events to `unsaved`.
- **Scenario:** a save is in flight when Dan imports his phone's older `.tsv`. Those events land after the save's snapshot and are deleted uncommitted. A clock stepped backwards does the same. Reproduced in scratch.
- **Test gap:** P2 L3786 tests only an event newer than `upTo`.
- **Fix:** `listUnsaved` returns record ids, and the save deletes exactly those ids in one transaction.

**R4. Important: an IndexedDB upgrade or open failure leaves the app loading forever, with no message.**
- **Where:** P1 L4646: `openDB(...)` has no `blocking`, `blocked` or `terminated` handler, and `opening` caches a rejected promise. P1 L5848: `Promise.all([getSettings(), listDecks()]).then(...)` has no catch, so `ready` stays false.
- **Scenario:** a Phase 1 tab still holds the v1 connection when Phase 2 deploys v2, so the new tab's open is blocked forever. A deploy rolled back after v2 gives `VersionError` every time.
- **Fix, in Phase 1, to protect the v1→v2 upgrade:** `blocking() { db.close(); opening = null; }` plus a "reload to update" banner; a sentence for `blocked` and failed opens; reset `opening` on rejection.
- **Test gap:** P2's upgrade test closes v1 first.

**R5. Important: a failed write of a grade is silent.**
- **Where:** P2 L4891: `void addUnsaved(item.deckId, event).then(...)` with no catch.
- **Scenario:** storage full, evicted or blocked: the card advances and the review is never stored or reported.
- **Fix:** catch it, show "This review couldn't be kept on the device", and don't advance the queue.

**R6. Important: the editor saves `.md` decks that don't read back as the same deck.**
- **Where:** P5 `save.ts` L2657–2661 (`checkForSave`, then `writeDeck`, no read-back check). P1 `writeBlocks` (~L3037–3045) writes values raw, and the block reader splits a value at `---` or at a line starting with a declared side name and a colon.
- **Scenario:** Dan types `Conditions: acid catalyst`, or a Markdown `---`, into Steps. The commit succeeds; on re-read the text has moved to Conditions, or the card is split and the deck flagged. A flagged deck is then removed from the device (R8).
- **Fix:** parse the text before committing and compare it with the draft, as Phase 3's `roundTrips` does (P3 L1102). Refuse with the card and side.

**R7. Important: decks with the same name stem in one folder share one review log.**
- **Where:** P2 L2446–2449 (`logPath` strips the extension).
- **Scenario:** `hsk1/ch3.txt` and `hsk1/ch3.md` (or `.csv`/`.tsv`, easy after Phase 3's conversions) both map to `hsk1/ch3.reviews.tsv`, so shared keys mix two decks' schedules. Confirmed in scratch.
- **Fix:** the Library flags decks whose log paths collide and studies neither. Changing the mapping is a spec change, Dan's.

**R8. Important: unsaved reviews are orphaned when a deck leaves the device.**
- **Where:** P1 L8565–8571 (Remove, no confirm); L8081 (a deck that no longer parses is removed); L8102 (a deck deleted or renamed on GitHub is removed); L8176 (a bundled recipe renamed in a release is removed). `removeDeck` leaves `unsaved` and `logs` behind, and nothing lists them.
- **Scenario:** Dan reviews offline, renames `ch3.txt` on GitHub and refreshes; the reviews under the old id are never shown or saved. Recipe progress disappears whenever a recipe file is renamed.
- **Fix:** Remove asks first when a deck has unsaved reviews; the Library lists orphaned logs, with Export; refresh keeps a deck that no longer parses (flagged) rather than deleting it.

**R9. Important: a rename doesn't carry reviews logged afterwards under the old key, and can overwrite another card's history.**
- **Where:** P2 L3020 (`move(...)` re-keys existing states only); L3002 (`states.set` overwrites a state already at the new key).
- **Scenario:** the laptop renames 茶→茶叶 at T1; the phone, offline with the old deck, reviews 茶 at T2. After merging, the T2 review becomes a lone 茶 history (reproduced in scratch). Renaming A→B when B already has history silently replaces B's.
- **Fix:** replay keeps an alias map (old→new) for later events. A rename onto a key that already has history merges the two, or the editor refuses it.

**R10. Important: no request timeout, so one stalled save blocks every later save.**
- **Where:** P2 L966 (`fetch` with no signal); L3947 (`saving` returns the running promise to every caller).
- **Scenario:** a stalled subway connection: the bar stays "Saving…" with Save disabled, and auto save waits until reload.
- **Fix:** `AbortSignal.timeout(30_000)` in `request()`, mapped to a sentence, so the per-deck lock is released.

**R11. Important: every 422 counts as a conflict, and the retries have no backoff.**
- **Where:** P2 L1661 (409 or 422 → `ConflictError`); P2 L3972–3987 and P5 L2692 retry three times at once.
- **Scenario:** a deck repo whose `main` has a ruleset or branch protection, or a deleted branch, refuses the ref update (status unverified). The app reports "changed on GitHub" after three futile tries. A read that lags just after another device's commit can burn all three tries in under a second.
- **Fix:** only "Update is not a fast forward" counts as a conflict; anything else surfaces GitHub's message. Add a 1–3 s backoff.

**R12. Important (cross-phase): Phase 3's import e2e test can't sign in against Phase 2's fake.**

| | Phase 3 uses | Phase 2 provides |
|---|---|---|
| The fake | P3 L2533 `fakeGitHub(page, [...])`, no auth (also P3 L2305) | P2 L120 `fakeGitHub(page, repos, auth?)`; with no token, `/user` answers 401 |
| Sign-in | P3 L2476 a "Sign in" button | P2 L1757 a "Sign in" link in the header group "GitHub sign-in", page `#/signin` |
| Token | P3 L2478 `'not-a-real-token'` | `fakeToken()` |

- **Result:** S32's "saves to a repo" tests time out.
- **Fix:** `fakeGitHub(page, repos, { login: OWNER, token })` with `fakeToken()`, and Phase 2's `signInAs`.

**R13. Important (cross-phase): Phase 5 imports names from a module that doesn't export them.**
- P5 L376 `import { studySides, validateDeck } from './deck';`, but P1 defines them in `validate.ts` (only the barrel re-exports them, P1 L2719, L3089), giving a `tsc` error. **Fix:** import from `./validate` or `'.'`.
- Minor, docs only: P5 L2065 says `readTable` returns `cardLines`; P1 L1497 returns `lines: SourceLines`. No Phase 5 code uses the field.

**R14. Important: editor changes are lost without warning.**
- **Where:** P5 L3326–3330 guards only `beforeunload`; hash navigation never fires it, and Android's back button closes the app.
- **Scenario:** 30 cards edited, then a tap on "Library": the draft is gone.
- **Fix:** confirm on route change while there are unsaved changes, and/or keep the draft in IndexedDB.

**R15. Important (CI gap): CI never runs the suite outside UTC.**
- **Where:** P1 L276 and L417–421: `make test` then `make test-utc`, both UTC on an Ubuntu runner.
- **Effect:** P6 L1221–1222's daylight-saving test says "under TZ=UTC nothing moves", so it proves nothing on CI, and Phase 2's local-midnight "today" logic is only tested on the dev Mac. The real-Anki checks (`make anki-formats`, `make anki-roundtrip`) never run in CI either.
- **Fix:** a CI step or `make` target that runs the suite under a zone with daylight saving (e.g. `TZ=America/New_York`), plus a scheduled or phase-end run of the Anki check.

**R16. Minor (flaky): Review tests use the real clock.**
- **Where:** P2 Task 13: `Review.test.tsx` and `e2e/review.spec.ts` use `new Date()`; `afterGrade` re-queues only if the card is due before local midnight.
- **Scenario:** a run within roughly 1–10 minutes of local midnight doesn't re-queue the Again card. P1 L193 `retries: process.env.CI ? 1 : 0` hides such flakes.
- **Fix:** `vi.useFakeTimers({ toFake: ['Date'], now })` and Playwright's `page.clock`.

**R17. Important (partly unverified): GitHub's secondary rate limit.**
- **Where:** P3 `importChanges` (L2660–2674) posts one blob per media file; auto save commits once per deck, about four write requests each.
- **Scenario:** saving an imported `.apkg` with hundreds of media files crosses GitHub's limit on content-creating requests (about 80 a minute, 500 an hour), failing partway with a 403; a retry posts every file again. Whether blob POSTs count is unverified.
- **Fix:** commit every changed log in a repo as one commit; throttle and chunk large imports; on a 403 with `retry-after`, say when to try again.

**R18. Minor: chunks go stale after a deploy.**
- **Where:** P1 L9298 `registerType: 'autoUpdate'`, L9318 `cleanupOutdatedCaches: true`; no `vite:preloadError` handler.
- **Scenario:** a tab open across a deploy lazily loads an old chunk that's gone, and that view crashes.
- **Fix:** catch the error and offer a reload (not automatic, because of editor drafts).

**R19. Minor: some failures give unclear or wrong results.**
- An empty repo shows "GitHub answered 409 for …".
- The editor offline shows "Failed to fetch".
- `listFiles` ignores `truncated` (P1 L4370), and refresh then removes stored decks missing from the partial list (L8102).
- **Fix:** a sentence for each; on a truncated tree, delete nothing.

**R20. Minor: pinned versions.**
- One version per direct package across all six phases (Vite 8.3.8, React 19.1.10, TypeScript 6.0.3, Vitest 5.1.0, jsdom 31.0.1, Playwright 1.65.1, idb 8.0.4, fake-indexeddb 6.2.8, marked 18.2.1, yaml 2.9.1, @testing-library/react 16.3.3, Node 24); later phases' `npm install --save-exact` keeps earlier pins.
- **Exception, fflate:** P3 L3449 checked worker thresholds in fflate 0.8.2 (via the xlsx libraries); P4 L243 pins 0.8.3 directly, which may move them or leave two copies. Run `npm ls fflate` after P4's install and re-check P3 Task 9.
- P4's constraint "async API … which the policy refuses" is stale after P3 Task 9's `worker-src blob:`.
- P3 installs `@types/papaparse` and `@types/turndown` as runtime dependencies.

**R21. Minor: imports can replace or overwrite without asking.**
- "Study on this device" (P3 L2621–2644) uses id `local:${suggestedPath}` and replaces a same-path deck without asking: two `.apkg` files that each produce `default.txt` hand one deck's device-only history to another.
- "Replace" re-lists the repo when pressed (L2690), so "unchanged since listed" means since that second listing.

**R22. Minor: nothing saves on hide, and storage is never made persistent.**
- No save on `visibilitychange`/`pagehide`, and no `navigator.storage.persist()`. On phones, reviews wait in evictable storage until the next Review session.
- **Fix:** save when the page is hidden, and request persistent storage.

**R23. Minor: the editor hides "left out when saved" warnings.**
- P5 L2547 drops the reader's warnings, so the first save of a deck carrying Anki's `#notetype`/`#guid column` headers removes them silently.

**R24. Minor: re-exporting to Anki overwrites edits made in Anki.**
- P4 L72 sets every note's `mod` to the export time, so Anki replaces a typo Dan fixed in Anki. **Fix:** say so on the Export page.

**Checked and fine:** `commitFiles` checks every expected sha before writing, moves the branch fast-forward only and handles a lost response idempotently; Phase 2's fake enforces fast-forward; `cache: 'no-cache'` on every request; tokens absent from error messages; large `.xlsx` handled under the policy (P3 Task 9); Phases 5 and 6 consume the fake as Phase 2 produces it.

**Unverified:** the 422 status for protected branches (R11), whether blob POSTs count toward the secondary limit (R17), the fflate hoisting (R20).

## Security

Read-only; file references are repo-relative. "Verified" means checked by running code on the pinned packages (installed without install scripts, in the session scratchpad); "unverified" means not checked.

Overall, the token core is careful:
- Phase 2 Task 2 holds the token in one module's Map, checks the host before `fetch`, refuses redirects while a token is held, keeps headers out of errors, and gives tests a random token each time.
- Phase 6 turns Capacitor's native HTTP off and blocks the WebView debugger.
- CI follows least privilege, and every action SHA matches its tag.

The serious gaps are elsewhere: the app shares its github.io origin with every other Pages site on the account; the sanitiser keeps `style` attributes and SVG and `<area>` links; a deck can plant media under another repo's key; and `resolveUrl` fails open.

### Security checklist (whole plan set)

- **Secrets: mostly fine, with findings.** The token lives only in `token.ts`'s Map and the one `Authorization` header; tests use `fakeToken()` (a fresh UUID each test) or `not-a-real-token`; the Android CI job asserts it uses no `secrets.`. Findings: the browser's HTTP cache under `cache: 'no-cache'` (S7, unverified); React copies the typed token into the DOM `value` attribute (S11, verified); npm install scripts run with the developer's exported secrets in the environment (S8).
- **Permissions: fine, with two Minor findings.** CI is `contents: read` at workflow level; only `pages` gets `pages: write` and `id-token: write`. The token goes only with its owner's `/repos/{owner}/…` paths, plus `/user` at sign-in. Minor: the owner is read from the raw path, not the normalised URL (S17); classic tokens are accepted (S18).
- **Network exposure: finding (Critical, S1).** `connect-src` is the site plus `api.github.com`; with a token, redirects go `redirect: 'manual'`; `CapacitorHttp` is off and pinned by a test; the service worker caches only cross-site images, never API responses; no `fetch` appears outside `src/github/`. But the app shares the user's github.io origin with every other Pages site on the account.
- **Failing closed: mostly fine, one finding.** A refused host throws before `fetch`, an opaque redirect throws, a refused token holds nothing, and an unresolvable media URL is removed. But `resolveUrl` returns `javascript:`, `data:` and `http:` for inputs with control characters (S4, verified); DOMPurify's own URI check and the CSP catch these today.
- **Injection: findings.** Deck HTML keeps `style` attributes, SVG `<a>`, `<area>`, `poster`, `background`, `feImage` and `<dialog>` (S2, verified). Attacker bytes become same-origin `blob:` URLs typed as SVG or with no type (S5). CSV export has no formula guard (S14). Anki export keeps `javascript:` link targets (S15).
- **Logging: fine.** No `console.*` in app code; errors name a status and a path only; Capacitor's `loggingBehavior` is `'none'`; smiles-drawer logs only when given no error callback, and the plan always gives one.

### Token rules, path by path

| Path | Holds? |
|---|---|
| Error messages with request headers | Holds: `StatusError` names the status and `url.pathname`; `AuthRequiredError` uses fixed text; every `cause:` is another app error. |
| Service worker caching authenticated responses | Holds: `runtimeCaching` matches only cross-site images. See S7 (HTTP cache). |
| Capacitor native HTTP | Holds: `CapacitorHttp: { enabled: false }`, with a test. |
| Redirects | Holds while signed in (`'manual'` throws `HostRefusedError`). Signed out, redirects are followed, but the CSP blocks other hosts and there's no token. |
| Media fetched with the token | Holds: relative media goes through `readBytes` (API only); `<img>` and `<audio>` never carry it. See S3. |
| `fetch` outside `src/github/` | None in any listing, but nothing enforces it (S20). |
| Token in the DOM | Breaks: the controlled password input writes the token into the `value` attribute while it's typed (S11, verified with React 19.1.10). |

### CSP loosenings

| Directive | Needed? | As narrow as it can be? |
|---|---|---|
| `style-src 'unsafe-inline'` | Yes: KaTeX writes style attributes, smiles-drawer writes `<style>` elements (their content verified fixed). | No: split into `style-src-attr` and `style-src-elem`, and filter deck style attributes (S2, S22). |
| `worker-src blob:` (Phase 3 Task 9) | Yes: fflate starts workers from `blob:` URLs. | Yes: blob workers inherit the page's policy. |
| `'wasm-unsafe-eval'` (Phase 4 Task 7) | Yes: sql.js. | Yes: `'unsafe-eval'` stays absent, pinned by a test. |
| `img-src`, `media-src https:` | Yes, Q&A 5. | Allows trackers, which the spec accepts; the `no-referrer` hook can be bypassed (S13). `img-src data:` and `font-src data:` have no user in any listing (unverified). |
| `'self'` everywhere | — | Too wide: on github.io, `'self'` is every sibling site (S1, S22). |

### CI and supply chain

- All nine actions are pinned by SHA and match their tags (verified with `git ls-remote`). The gitleaks 8.30.1 checksum and Gradle 8.14.3's `distributionSha256Sum` match their published values (verified).
- Least privilege throughout; every checkout has `persist-credentials: false`; no `pull_request_target`.
- npm versions are exact, locked and at least two weeks old, with a 7-day Dependabot cooldown. Issues: install scripts run (S8); the Android job turns the npm cache on (S10); Gradle dependencies are neither verified nor watched (S23).
- No listing changes `gitleaks.toml`, `leakcheck.py`, the hooks or the leak jobs. But Phase 6's last phase-end step uses `--no-verify` (S6).

### Tier check against AGENTS.md's Tier 1 scope

- **Touch Tier 1 scope but aren't Tier 1:** Phase 1 Task 9 (Tier 2; `resolveUrl` is the sanitising hook's URL filter, and S4 lives here); Phase 1 Task 25 (Tier 2; replaces `vite.config.ts`, which holds the CSP-injecting plugin, and adds the service worker); Phase 6 Task 2 (Tier 2; edits `ci.yml` and `AndroidManifest.xml` and builds the APK Dan installs).
- **Borderline:** Phase 1 Task 22 (which repo files are fetched and under which key; S3 lives here); Phase 3 Task 4 (`markdownToHtml`, the output-escaping boundary for Anki).
- **Tier 1 without needing to be:** none.

### Findings, most important first

**S1. The app shares its origin with every other Pages site on the account. Critical (design; goes to Dan).**
- **Where:** spec line 12 (`https://chendaniely.github.io/flashcards/`); spec lines 391–392 ("No framing protection … Low risk: the token is never stored"); Phase 1 Task 3, `src/csp.ts` (`"script-src 'self'"`).
- **Problem:** the origin is the account's whole github.io host, shared by the user site and every project site on the account, of which there are several.
- **Failure:** any script on any sibling site (a CDN script in a Quarto or workshop site, a compromised dependency, committed HTML) runs in the same origin. It can read and write the `flashcards` IndexedDB (private deck text, cached logs, unsaved reviews); unregister the app's service worker, or register one at `/` that controls `/flashcards/`; and open or frame `/flashcards/`, wrapping its `fetch` or listening to the token field during sign-in. Because `'self'` is the whole origin, the CSP also lets siblings' JS files load as scripts in the app.
- **Fix:** put the app on its own origin (a GitHub organisation's `<org>.github.io`, or a custom subdomain, possibly spending money); either changes a decision of Dan's and creating an org is outside the repo. Until then: path-scoped CSP sources (`https://chendaniely.github.io/flashcards/` instead of `'self'`), built from `base`; record the risk in the spec's *Open items and risks*. The Android app (`https://localhost`) already has its own origin.

**S2. The sanitiser keeps style attributes and unchecked links, so a deck can draw a fake prompt over the app. Important.**
- **Where:** Phase 1 Task 10, plan lines 3592–3627 (`FORBID_TAGS = ['style', 'form', …]`; a hook that only handles `src` and `if (node.tagName === 'A')`; `purify.sanitize(html, { FORBID_TAGS, ALLOW_DATA_ATTR: false })`); line 1174 (`"style-src 'self' 'unsafe-inline'"`).
- **Verified surviving the sanitiser** (DOMPurify 3.4.18, marked 18.2.1, KaTeX 0.19.1 with Task 10's code): `style` attributes, including `position:fixed` full-page layers and CSS `url()`; SVG `<a href>` and `xlink:href`, including `http:`, with no `target` and not passed through `resolveUrl` (lower-case `a`); `<area href>`; `<video poster>`, `<table background>`, `<feImage href>`; `<dialog open>`.
- **Attack:** a deck in someone else's public repo renders a full-viewport layer, under the app's URL, saying the session has expired, with a "sign in again" link; or an SVG or `<area>` link navigates the tab to a look-alike sign-in page. The token is the asset.
- **Fix:** `FORBID_ATTR: ['style']` for deck HTML, plus `dialog`, `map` and `area` in `FORBID_TAGS`. Keep KaTeX's styles by (a) `output: 'mathml'`, or (b) rendering maths to placeholders, sanitising the Markdown, then inserting KaTeX's output, or by allowing `style` only through an `uponSanitizeAttribute` hook that keeps KaTeX's properties and rejects `position`, `url(`, `z-index` and `inset`. Pass every URL attribute through `resolveUrl`, or use explicit `ALLOWED_TAGS`/`ALLOWED_ATTR` allowlists. Add these cases to `sanitize.test.ts`.

**S3. A deck in one repo can store its file under another repo's media key. Important.**
- **Where:** Phase 1 Task 22, plan lines 8054–8056 and 8093–8097 (`const url = resolveUrl(raw, loaded.url); const path = repoPathOf(raw, file.path); if (!url || !shas.has(path) || (await hasMedia(url))) continue;`).
- **Problem (verified):** `resolveUrl` resolves against `https://raw.githubusercontent.com/{owner}/{repo}/{branch}/…`, so a relative path can climb into another owner's URL space, while `repoPathOf` clamps at the repo root. The store key and the file read disagree.
- **Failure:** repo A's deck reads A's own file and stores it under repo B's media URL, Dan's private repos included. `hasMedia(url)` then stops B's real file being fetched, so B's cards show A's picture or audio until storage is cleared. The same skip means changed media is never re-fetched.
- **Fix:** derive the repo path from the resolved URL and require the deck's own `https://raw.githubusercontent.com/{owner}/{repo}/{branch}/` prefix; key media by repo, branch, path and blob SHA; add a test with a climbing path. Also, a malformed `%` makes `decodeURIComponent` throw (verified) and aborts the whole refresh: catch it per reference.

**S4. `resolveUrl` fails open on control characters. Important.**
- **Where:** Phase 1 Task 9, plan lines 3301–3310 (`if (/^[a-z][a-z\d+.-]*:/i.test(text)) return /^https:\/\//i.test(text) ? text : ''; try { return new URL(text, deckUrl).href; }`).
- **Problem (verified):** a scheme with an embedded tab or newline, or a leading C0 control character, skips the scheme test; `new URL` strips the characters and returns `javascript:`, `data:` or `http:`. A leading backslash yields another host. The doc comment and the test at lines 3230–3238 claim otherwise.
- **Failure:** today only DOMPurify's own URI check and the CSP stop it, but `[sound:…]` (Task 15) and later `putMedia(resolveUrl(…))` callers use the result with no DOMPurify in front. The function is a security boundary at Tier 2.
- **Fix:** resolve first with `new URL(text, deckUrl)`, then accept only `protocol === 'https:'` (or the deck URL's own origin for built-in decks); add control-character and backslash cases; make Task 9 Tier 1.

**S5. Repo and `.apkg` media become same-origin `blob:` URLs typed as SVG or untyped. Important.**
- **Where:** Phase 1 Task 22, line 8041 (`svg: 'image/svg+xml'`); Phase 3 Task 7, line 2639 (`putMedia(resolveUrl(rel, deck.url), new Blob([bytes.slice()]))`, no type), which Phase 4's `.apkg` import uses; `safeMediaName` keeps any extension, so `.html`, `.svg` or `.js` can be committed. Compare Phase 5 Task 4's ruling, line 1779: "SVG is left out, because an SVG opened from an object URL is a document in the app's origin."
- **Failure:** a hostile repo or shared `.apkg` supplies an SVG, or untyped HTML; `useStoredMedia` shows it from a same-origin `blob:` URL; "open image in new tab" makes it a same-origin document (whether the `<meta>` policy is inherited differs by browser, unverified). Committed `.html`/`.js` media in a deck repo with Pages on would also land on the shared origin (S1).
- **Fix:** one media allowlist everywhere (Phase 5's PNG, JPEG, GIF, WebP, MP3, M4A, Ogg, WAV), checked by magic bytes, always with an explicit type; show SVGs from `data:` URLs, or don't store them.

**S6. Phase 6's phase-end step 10 commits and pushes to `main` with `--no-verify`. Important.**
- **Where:** Phase 6, Task 7 step 10, plan lines 2345–2346.
- **Problem:** AGENTS.md says "never `--no-verify`", and the pre-push hook exists to refuse `main`; the step skips the leak scan of the diff and the push guard.
- **Fix:** leave the status at `Phase 6 PR open (#N)`, fold the edit into the phase PR, or land it through a one-line PR with the hooks on.

**S7. The browser's HTTP cache keeps authenticated GitHub responses. Important (Critical if the `Vary` point is confirmed; unverified).**
- **Where:** Phase 2 Task 2, line 971 (`cache: 'no-cache',`; rationale at 629–631).
- **Problem:** `no-cache` revalidates but still stores, so private deck text and logs go into the disk HTTP cache. If authenticated answers carry `Vary: Authorization`, some browsers keep the varied header's value in cache metadata, which would put the token on disk. Verified: unauthenticated answers vary only on `Accept`, `Accept-Encoding` and `X-Requested-With`. Unverified: authenticated answers, and browser storage behaviour.
- **Fix:** `cache: 'no-store'` whenever a token is attached, pinned by a test.

**S8. npm install scripts run with the developer's secrets in the environment. Important.**
- **Where:** Phase 1 Task 1, lines 102–107 (`npm install --save-exact …`), lines 417 and 480 (`npm ci`), and every later phase's install.
- **Problem:** lifecycle scripts of every transitive package run on Dan's Mac, where his shell exports secrets, so a compromised package can read them. In CI the token is read-only with no persisted credentials.
- **Fix:** commit an `.npmrc` with `ignore-scripts=true`, use `npm ci --ignore-scripts` in CI, and list any package that genuinely needs a script (none evident; unverified per package).

**S9. Three tasks are tiered below Tier 1 scope. Important (process).**
- **Where:** Phase 1 Task 9 (line 3176), Phase 1 Task 25 (line 9056), Phase 6 Task 2 (line 490), all `**Tier:** 2`.
- **Fix:** make all three Tier 1, and run the security checklist on Phase 1 Task 22's media keys.

**S10. The Android CI job turns the npm cache on. Minor.** Phase 6 Task 2, line 872 (`cache: npm`), against Phase 1's "No dependency cache" rule. **Fix:** `package-manager-cache: false`.

**S11. The typed token is written into the DOM `value` attribute. Minor (verified).** Phase 2 Task 5, line 2061 (`<input id="signin-token" type="password" … value={token} onChange=…>`): React 19.1.10 put the token in `outerHTML` as `value="…"` until cleared. **Fix:** an uncontrolled input read from the form on submit, then reset; extend the test to check `outerHTML` while filled.

**S12. KaTeX has no `maxSize`. Minor (verified).** Phase 1 Task 10, line 3548: a rule command with a huge size renders a box that covers the UI. **Fix:** `maxSize: 10`. `\href` with `trust: false` and a bad `\color` were verified harmless.

**S13. The `no-referrer` hook is bypassable. Minor.** Phase 1 Task 10, line 3607, covers only elements with `src`; CSS `url()`, `poster`, `background` and `feImage` use the page's default. **Fix:** `<meta name="referrer" content="no-referrer">` in `index.html`.

**S14. CSV and TSV export has no formula guard. Minor.** Phase 3 Task 2, lines 839–842: a value starting with `=`, `+`, `-` or `@` becomes a live formula in Excel (`.xlsx` is safe). **Fix:** warn on such values and suggest `.xlsx`, without rewriting them.

**S15. Anki export keeps `javascript:` link targets. Minor.** Phase 3 Task 4, lines 1374–1386: `[x](javascript:…)` becomes a live link in Anki's webview. **Fix:** in `markdownToHtml`, keep only `https:` and relative targets, by `resolveUrl`'s rule.

**S16. Untrusted input has no size limits. Minor.** Phase 4 Task 2, lines 823 (`unzipSync(bytes)`) and 894 (`decompress(data)`); Phase 1 Tasks 13 and 22 (`readBytes` of any size). **Fix:** `unzipSync`'s `filter` with `originalSize` caps and a total cap; check the zstd frame's content size; skip tree entries over N MB with the reason shown.

**S17. The token's owner comes from the raw path, but the request goes to the normalised URL. Minor.** Phase 2 Task 2, lines 944–947 and 958–960; Phase 1 Task 23, line 8476 (the repo pattern accepts `.` and `..`). The token still goes only to api.github.com, but "only with its owner's repos" breaks. **Fix:** reject dot segments and backslashes in `request()`, take the owner from the normalised path, refuse `.` and `..` as repo names.

**S18. Sign-in accepts any token type. Minor.** Phase 2 Task 2, lines 1009–1019. A classic `repo`-scoped token would work. **Fix:** require the `github_pat_` prefix, or warn when `X-OAuth-Scopes` is present (exposed to CORS, verified).

**S19. Android backups and the debug APK. Minor (unverified).** Phase 6 Task 2 doesn't set `android:allowBackup`, which likely defaults to true, sending WebView IndexedDB to cloud backup against About's promise; a debug APK is debuggable over adb. **Fix:** `android:allowBackup="false"` (or data-extraction rules), a test, and a README note.

**S20. Nothing enforces "network only in `src/github/`". Minor.** Phase 1 Task 1's ESLint config, lines 168–177. **Fix:** `no-restricted-globals`/`no-restricted-syntax` for `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource` and `navigator.sendBeacon` outside `src/github/` and tests.

**S21. The sign-in form renders even when the app is framed. Minor.** Spec lines 391–392. **Fix:** don't render `SignInPage`'s form when `window.top !== window.self`.

**S22. The CSP can be tighter. Minor.** Phase 1 Task 3, lines 1171–1184. **Fix:** path-scoped sources (S1); `style-src-elem 'self'` with smiles-drawer's fixed `<style>` in the bundle's CSS, plus `style-src-attr 'unsafe-inline'` only if KaTeX's HTML output stays; `frame-src 'none'` and `base-uri 'none'`; drop `data:` from `img-src` and `font-src` unless needed. Unrelated: smiles-drawer's `<style>` rules apply to the whole page.

**S23. Android dependencies are neither verified nor watched. Minor.** Phase 1's `dependabot.yml` (lines 519–542) has no `gradle` entry, and Phase 6 has no dependency verification. **Fix:** a `gradle` ecosystem entry with the cooldown, and consider Gradle's `verification-metadata.xml`.

**S24. `id` and `name` from deck HTML survive. Minor (verified).** Phase 1 Task 10, line 3627: `id="root"` and `name="root"` were kept, and can collide with app ids. **Fix:** `SANITIZE_NAMED_PROPS: true`, or `FORBID_ATTR` on `id` and `name` for deck HTML.

## Simplicity

Read-only. Paths are relative to `docs/superpowers/plans/`, so `phase-3.md:661` means `2026-11-30-flashcards-phase-3.md` line 661. "Spec" is `../specs/2026-11-30-flashcards-design.md`. Every finding was checked against the listings by reading and grepping; nothing was built or run, so bundle sizes and runtime behaviour are inferred.

Overall, the design keeps every decision Dan made. Most of the extra complexity is one thing being built twice: once in an early phase and again in a later one. The biggest case is two parsers for the table format.

**Y1. Two parsers for the table format. Important.**
- **Where:**
  - Phase 1 has a hand-written row scanner (`readRows`, phase-1.md:1903) and `guessSeparator` (phase-1.md:1972).
  - Phase 3 adds papaparse in `delimited.ts` (phase-3.md:785–818), plus `readDelimited`, `separatorFor` and `unpadHeaderLines` (phase-3.md:844–872).
  - Phase 3's `rowsToDeck` writes cells back out as text and re-reads them with `readTable` (phase-3.md:335, 447).
  - Phase 3's `isAnkiText` plus a third `guessSeparator` (phase-3.md:1837–1849) decide which reader a file gets.
- **What the plans say:** phase-3.md:661: "Phase 1 reads CSV and TSV with its own parser. Papaparse reads the sheets a spreadsheet program wrote."
- **Why it's more than needed:** the spec (line 161) says "CSV and TSV are the table format". Yet the same `.csv` file reads differently depending on how it arrives:
  - Phase 1 always uses `,` for a `.csv`; Phase 3 switches to `;`.
  - Excel's padded header lines are cleaned up only on the Import path.
  - So a semicolon CSV committed to a deck repo is skipped by the Library, since its single side name contains `;`, while the same file imports fine.
- **Simpler:** one reader in `src/format`. Split Phase 1's `readTable` into an exported `readRows(text, sep)` and `deckFromRows(headers, rows)`, and give it the Excel tolerances: `;` for a `.csv`, trailing separators stripped from `#` lines, all-empty rows skipped. `xlsx.ts` and `readAnkiText` call `deckFromRows` on cells directly.
- **Saves:** papaparse and `@types/papaparse`, `delimited.ts` and its test, `readDelimited`, `separatorFor`, `unpadHeaderLines`, the write-then-re-read with its line remapping, two separator guessers, and the agreement test.
- **Risks:** the hand scanner has to handle Excel quirks papaparse has already seen. Moving Phase 3's Excel test cases into `table.test.ts` covers that.

**Y2. The block writer can't hold a `---` line, and Phase 3 works around it. Important.**
- **Where:**
  - phase-3.md:995: "Phase 1's blocks writer can't hold a `---` line inside a value: the read-back split the card and failed with an empty key."
  - phase-3.md:1087–1130: `firstDifference`, `roundTrips`, and "each card alone, then each side alone".
  - Spec S03: "Any deck written, then read back | the same deck".
- **Why it matters:** `---` is a Markdown horizontal rule, ordinary in a long side. Phase 1 claims S03 but can't meet it, and Phase 3 adds a brute-force search to name the failing side. Phase 5's `checkForSave` (phase-5.md:541–557) has no such guard: from reading, the editor can commit a block deck that reads back with split cards.
- **Simpler:** settle it once in Phase 1. `deck-format.md` gives the rule (escape such lines, or refuse them), `writeDeck` / `validateDeck` report a value that can't be written, and S03's round-trip test includes a `---` line and a line that looks like `Steps:`. Phase 3's `convertDeck` then becomes `writeDeck` plus `parseDeck`.
- **Saves:** Phase 3 Task 3. One guard covers Import, Convert and the Editor.
- **Risks:** it's a deck-format rule (escape or refuse); either way it's the agent's call.

**Y3. Two side-name rules and two validators. Important.**
- **Where:**
  - Phase 1: `SIDE_NAME_FORBIDDEN = /[:>,;|\t\n]/`, plus a leading-`#`/`"` check inside `validateDeck` (phase-1.md:1601, 1640).
  - Phase 5: `STRUCTURAL = /[:|,;>#[\]{}"\t\r\n]/` (phase-5.md:383), `sideNameProblem` (388) and `checkForSave` (541), which also adds "blank deck name" and "key side is the tags side".
- **Why it's a problem:** a deck the Library studies (a side named `Notes [1]` or `C#`) opens in the editor and then can't be saved.
- **Simpler:** one rule, in `validateDeck`, including the two extra checks. The editor calls it.
- **Saves:** `checkForSave` and the second regex.
- **Risks:** whichever regex wins either skips some hand-written decks or lets `[`/`{` reach the YAML `sides:` list. Unverified whether the `yaml` library quotes those automatically.

**Y4. Every page loads on the study path. Important.**
- **Where:** `pages.tsx` imports every page statically (phase-1.md:5993–6006); Phase 3 and Phase 5 add theirs the same way. Workbox precaches every js chunk (phase-1.md:9316), including sql.js's 965 KB inline build (phase-4.md:341, 59).
- **Why it matters:** Import/Export pulls the spreadsheet libraries, turndown, fzstd and the `.apkg` code, and the Editor all of Phase 5, into the main chunk a phone parses before the first card.
- **Simpler:** `React.lazy` for the Import/Export and Editor pages, and optionally a `globIgnores` entry for the sql.js chunk.
- **Saves:** most of Phases 3–5 off the study path, and about 1 MB or more of precache. Sizes unverified, since nothing was built.
- **Risks:** lazy chunks are still precached unless ignored. If sql.js is left out of the precache, `.apkg` import needs one online visit first.
- **Already right:** smiles-drawer and sql.js load lazily, and highlight.js is the core build.

**Y5. One GitHub fake, built once in Phase 1. Important.**
- **Where:** Phase 1 unit tests use per-test fetch routers (phase-1.md:4127–4135, 7859–7871). Phase 1 also writes `e2e/fake-github.ts` with its own `blobSha` (8263, 8330). Phase 2 Task 1 (phase-2.md:94–596) writes `FakeGitHub` and rewrites the e2e fake.
- **Why it's a problem:** from Phase 2 on there are two fakes of the same API, and a whole task rewrites a file Phase 1 just wrote.
- **Simpler:** Phase 1 Task 13 creates `src/test/fake-github.ts` with the read endpoints, the e2e fake wraps it from the start, and Phase 2 adds auth, private repos and writes to the same class.
- **Saves:** most of Phase 2 Task 1, and one fake to keep faithful to GitHub.
- **Risks:** Phase 1 Task 13 (already Tier 1) grows.

**Y6. Two Anki checks waiting on Dan, and three Anki make targets. Important.**
- **Where:** Phase 3 Task 10 (phase-3.md:3624) is a manual import in Anki desktop, though phase-3.md:1465 already cites Anki's source saying unknown headers are ignored. Phase 3 adds `make anki-sample` (1959). Phase 4 says `make anki-roundtrip` "has already checked the same thing with Anki's own code; this is the check by eye and ear" (phase-4.md:3732), and adds `anki-formats` (484) and `anki-roundtrip` (3104).
- **Why it matters:** in fully vibed mode, each task that waits on Dan halts the run.
- **Simpler:** bring `scripts/anki_check.py` forward to Phase 3 with an `import-text` command, so S31's proof is automated (unverified whether the `anki` package exposes text import as `Collection.import_csv` / `get_csv_metadata`). Replace the three targets with one `make anki-check`. Keep Phase 4 Task 10 only if Dan wants the check by eye, inside the phase end rather than as a blocking task.
- **Saves:** one or two waits on Dan, the `anki-sample` target, and `anki-sample.test.ts`.
- **Risks:** Anki's backend import isn't the desktop import dialog, and the audio and picture check can't be automated.

**Y7. `docs/architecture.md` copies module internals. Important.**
- **Where:** phase-5.md:1660–1690 adds a `src/ui/editor` block including `Draft`'s internals, and Phase 5 Tasks 3–8 each modify it. Phase 3 adds a `src/ui/import-export` block, and 8 Phase 3 tasks modify the doc.
- **Why it's a cost:** the doc has 62 exported names today; the listings export about 331. Under AGENTS.md's sync rule, every rename inside `Draft` becomes a doc edit, a grep and a rewrite of later plans.
- **Simpler:** keep the diagrams and the cross-module contracts, and give UI-internal modules one line each.
- **Saves:** about 16 task-level doc edits, and the drift every review has to check.
- **Risks:** agents read the code, not the doc, for editor internals.

**Y8. A hand-written SHA-1, and blob hashing written three times. Minor.**
- **Where:** phase-5.md:1869–1907 (`src/ui/editor/blobsha.ts`, whose header comment names the wrong path); ruling 1781 ("not Web Crypto, because the tests' jsdom has no `crypto.subtle`"); the fakes have `blobSha` too (phase-1.md:8330, phase-2.md:230).
- **Simpler:** use `crypto.subtle.digest` and run `media.test.ts` under `// @vitest-environment node`, as Phases 3–4 do. Node 24 has `crypto.subtle`.
- **Saves:** a crypto routine that needs reviewing.
- **Risks:** `prepareUpload` becomes async.

**Y9. The commit, merge and retry loop is written twice. Minor.**
- **Where:** phase-2.md:3923, 3972 (`TRIES = 3` in `saveProgress`) and phase-5.md:2623, 2668 (`ATTEMPTS = 3` in `saveDraft`).
- **Simpler:** one helper in `src/progress` that owns read, merge, commit and retry; the editor passes extra changes.
- **Saves:** a second retry policy, and one place guarding "never overwrites".

**Y10. Rename handling goes beyond key renames. Minor, Dan's call.**
- **Where:** spec lines 221–225 (`rename-side`, the agent's call after B2); a third log-event kind in phase-2.md:2428, 2501, 2832, 2873; phase-5.md:666–668 (refusing swaps, ordering chains, rename lines 1 ms apart); `sideOrigin` (1385).
- **Simpler:** when the editor renames a side that prompts a direction, warn "N cards' history starts over". Refuse a save where a new key equals another card's old key.
- **Saves:** one event kind across Phases 2 and 5, and the chain-ordering logic.
- **Risks:** that direction's history is lost, but Dan is told first.

**Y11. Small helpers written twice. Minor.**
- **Copies:** `oneLine` (phase-3.md:421, 1934); cell quoting (`cell` 417, `ankiCell` 1930); four separator rules (phase-1.md:1972, phase-3.md:846, 1846, phase-5.md:1412), which already disagree about `.csv` and `;`; `directionsText` (phase-3.md:358) repeating phase-1.md:2993; `NEW_TABLE_LAYOUT` (phase-3.md:1080) repeating Phase 5's `separatorFor`; Phase 2's inline download link (phase-2.md:5392) before Phase 3's `downloadBlob` (phase-3.md:3265).
- **Simpler:** each one once, in the module that owns it, with `src/ui/download.ts` created in Phase 2.

**Y12. Config files tested by string matching. Minor.**
- **Where:** phase-6.md:609–700 (`native-project.test.ts`), `src/android/config.test.ts`, and Phase 3's `src/csp-workers.test.ts` beside `src/csp.test.ts`.
- **Simpler:** keep only the guards (no cleartext traffic, exact alarms removed, actions pinned, no secrets) and fold `csp-workers` into `csp.test.ts`.

**Y13. The Android CI job runs on every push. Minor.**
- **Where:** phase-6.md:860 (JDK 21, Android SDK, Gradle, 30-minute limit) and 848.
- **Simpler:** run it on `main`, on manual runs, and on changes to `android/`, `capacitor.config.ts` or `src/android/`.
- **Risks:** a web change that breaks the Android build is caught only on `main`.

**Y14. Phase 5 Task 6 is too big to review on its own. Minor.**
- **Where:** phase-5.md:2815–3715: 900 plan lines and 8 new files.
- **Simpler:** split it into the page shell plus the grid view, and the card view, previews and settings panel.

**Y15. How the phases are cut. Minor, Dan's call.**
- **Facts:** Phase 1 has 25 build tasks before anything reaches Pages, which deploys only from `main`. Phase 2 mixes the Tier 1 token and commit work with pure FSRS scheduling.
- **Option:** Phase 1 ships the study app with the bundled recipe decks, offline install and the Guide; the Library of GitHub repos moves to the next phase; Review with device-only logs could come before sign-in.
- **Cost:** it changes the outline Dan approved (D6), and adds a phase end's overhead.

**Y16. Tokens are kept in a map keyed by owner. Minor.**
- **Where:** phase-2.md:896–916. Dan's answer B3 was "his account only, one token".
- **Simpler:** hold one `{login, token}` and attach it when `ref.owner` matches the login.

**Y17. The editor's conflict view goes beyond the spec. Minor.**
- **Where:** phase-5.md:3741 (ruling), `compare.ts` (3835), `rebase()` (1652). The spec says the app "reloads it and shows both versions"; the plan adds a card-level diff and "Keep mine", which makes the next Save replace GitHub's version.
- **Simpler:** show both texts and offer "Use GitHub's version", or move "Keep mine" to Later.

**Checked and not worth changing:** build-time PNG icons (binary files can't be leak-scanned); the test-only zstd encoder and the `.apkg` fixture builder (no binary fixtures); the hand-written protobuf reader and fflate's sync API; the separate Tier 1 security-policy tasks; `scripts/anki_check.py` through uv (dev-only). Nothing conflicts with the anti-goals.

**Unverified:** bundle and chunk sizes; the `anki` package's text-import API; that the editor commits a broken block deck when a value holds a `---` line (from reading `checkForSave`, not running it).

## Decisions

The session checked the claims against the plans before deciding. Confirmed word for word: R1
(P5:847), R3 (P2:3312), R7 (P2:2449), R12 (P3:2476–2479), R13 (P5:376), R2/G7 (P6:905, 2182), S2
(P1:3592, 3627), S4 (P1:3304), S7 (P2:629, 952), S11 (P2:2061), G1 (P1:8850; spec:154), G4
(P4:73), Y1 (P3:9, 640). One claim didn't hold as a finding: S6's `--no-verify` step is Dan's own
step 10 from `phase-end.md` ("Dan runs, in the project's root"); the agent never runs it.

"Fix" means the plans and docs change before approval, each phase's writer applying its own rows.
Rulings below are decided without Dan (fully vibed) and logged on the Q&A page, where he can
overrule them. "Dan" means the question goes to him.

### Rulings that change the spec

| Ruling | From | What changes |
|---|---|---|
| A **key may name several sides** (`#key:Hanzi,Pinyin`), joined into one key. The HSK recipe and the photo prompt use it, so homographs (行 xíng / háng) are two cards. A deck with a duplicate key is flagged but still studied in Practice; Review leaves out only the clashing cards and says which. | G1, G12 | spec *Settings*, S05, S57; P1 format, recipes, Guide; P2 review |
| A **direction's history is tied to its prompt side and its first revealed side**, so Hanzi→Pinyin and Hanzi→English can both be scheduled; two directions may not share both. Revealed sides after the first can change freely. Revises B2. | G9 | spec *Studying*, S56, S57; P1 validate; P2 replay; P4 import |
| **Before the first log commit to a public repo,** the app asks once per repo (commit, or keep on this device) and remembers the answer. About says progress in a public repo is public. | G3 | spec *Studying*; new S60; P2 |
| **Anki export gets a direction picker,** preselected from the deck's `directions` and used for export only, so Review's schedule is untouched. The preview lists the card types it will make. | G4 | spec *Export*; P4 |
| **Relative media is fetched on first show, not at refresh,** then kept for offline use. Refresh fetches decks only; on GitHub's hourly limit it says when it can resume. Media at a full URL works offline only once shown (images) or not at all (audio), and the spec, S12, the Guide and About say so. | G5, G8 | spec *Deck repos*, S12; new S61; P1 |
| **Phase 1 adds "Paste a deck to study on this device"** to the Library, so the photo prompt's table can be studied before Phase 3's Import. | G6 | spec Phase 1 outline; P1; P3's Guide edit made unconditional |
| **A block-format value line that would read as a side name or as `---` is written with a leading backslash** (`\Conditions:`, `\---`), and the reader removes it. Every writer path (export, convert, editor) checks that the text reads back as the same deck before saving. | R6, Y2 | spec *Deck files*; `docs/deck-format.md`; P1, P3, P5 |
| **Decks whose review logs would share a path** (`ch3.txt` and `ch3.md`) are flagged; Review studies neither until one is renamed. | R7 | spec *Studying*; P2 |
| **One table reader** in `src/format`, with the spreadsheet tolerances (`;` in a `.csv`, padded `#` lines, empty rows); `papaparse` is dropped. | Y1 | spec *Code layout*; P1, P3 |
| **One media allowlist** everywhere (PNG, JPEG, GIF, WebP, SVG, MP3, M4A, Ogg, WAV), checked by content and always typed. SVG is shown from a `data:` URL in an `<img>`, never as a `blob:` document. Media is keyed by repo, branch, path and blob sha. | S3, S5 | spec *Deck repos*; P1, P3, P4, P5 |
| **The editor's conflict view** offers "Use GitHub's version" and keeps the user's text visible to copy; "Keep mine" (overwrite) goes to Later. | Y17 | spec *Editor*; Later S62; P5 |
| **The CSP names the app's own path** (`https://chendaniely.github.io/flashcards/`, from Vite's `base`) instead of `'self'`, adds `base-uri 'none'` and `frame-src 'none'`, and splits `style-src` so deck HTML can't carry style attributes. The shared-origin risk goes on the open items. | S1, S22 | spec *Deck repos*, *Open items*; P1 |

### Each finding

| ID | Severity | Decision |
|---|---|---|
| G1 | Important | Ruling: composite keys; Practice studies flagged decks (above). |
| G2 | Important | Fix: one key-choice helper (sort field, then first unique field, then `Anki ID`), shared by P3's `readAnkiText` and P4. |
| G3 | Important | Ruling: ask once per public repo (above). |
| G4 | Important | Ruling: export picker (above). |
| G5 | Important | Ruling: offline limit stated and tested (above). |
| G6 | Important | Ruling: paste a deck in Phase 1 (above). |
| G7 | Important | Fix now: an in-app progress backup and restore through the clipboard (no native code); `speechSynthesis` checked in P6 Task 1; README corrected. Dan, at Phase 6's start: a stable signing key (a repo secret), and Capacitor plugins for the back button and file saving. |
| G8 | Important | Ruling: media on first show (above). |
| G9 | Important | Ruling: prompt plus first revealed side (above). |
| G10 | Minor | Fix: the Q&A page gains "Decided without Dan (planning)", pointing at each plan's rulings. |
| G11 | Minor | Fix: spec examples also declare `key=` and `sides=`, and the test asserts them. |
| G12 | Minor | Fix: the Library test includes a duplicate-key deck and asserts its flag. |
| G13 | Minor | Fix: the photo prompt carries the HSK recipe's `#key` and `#directions`; a test parses its header with a sample row. |
| G14 | Minor | Fix: Anki-text export writes `tts:` as Anki's tts tag, as `.apkg` does. |
| G15 | Minor | Fix: Practice shows Again and Got it. |
| G16 | Minor | Fix: Phase 1's "Done means" says the writer is built, and used from Phase 3. |
| G17 | Minor | Fix: the stale lines in the Q&A page and spec. |
| G18 | Minor | Covered by S5's ruling. |
| G19 | Minor | Fix: S25's proof path. |
| G20 | Minor | No change (agent's call B5); raised to Dan in the approval briefing. |
| R1 | Critical | Fix: the editor's log write refuses a log with unreadable lines (`logProblems`), with a test. |
| R2 | Critical | As G7: backup and restore now; the signing key to Dan at Phase 6's start. |
| R3 | Critical | Fix: a save deletes exactly the unsaved records it committed, by id, in one transaction; a test imports older events mid-save. |
| R4 | Important | Fix in Phase 1: IndexedDB `blocking`, `blocked` and failed opens are handled, with a "reload to update" banner. Phase 2 tests the two-tab upgrade. |
| R5 | Important | Fix: a grade that can't be stored says so and doesn't advance. |
| R6 | Important | Ruling: backslash escaping and read-back checks (above). |
| R7 | Important | Ruling: colliding log paths flagged (above). |
| R8 | Important | Fix: Remove asks first when a deck has unsaved reviews; the Library lists orphaned logs, with Export; refresh keeps a deck that no longer parses, flagged. |
| R9 | Important | Fix: replay keeps an old→new alias for events logged after a rename; the editor refuses renaming onto a key that already has history. |
| R10 | Important | Fix: a 30-second timeout on every request, with a sentence. |
| R11 | Important | Fix: only a non-fast-forward answer is a conflict; other refusals show GitHub's message; retries back off 1–3 s. |
| R12 | Important | Fix: P3's e2e signs in with Phase 2's `signInAs` and fake auth. |
| R13 | Important | Fix: P5 imports from the format barrel. |
| R14 | Important | Fix: leaving the editor with unsaved changes asks first, and the draft is kept in IndexedDB. |
| R15 | Important | Fix: `make test-dst` (a zone with daylight saving) joins `make check` and CI; the real-Anki check runs at Phase 4's end and in a monthly CI run. |
| R16 | Minor | Fix: Review tests fake the clock. |
| R17 | Important | Fix: all changed logs in one repo save in one commit; large imports are throttled; a 403 with `retry-after` says when to try again. |
| R18 | Minor | Fix: a chunk that fails to load after a deploy offers a reload. |
| R19 | Minor | Fix: sentences for an empty repo and for offline; a truncated tree deletes nothing. |
| R20 | Minor | Fix: P4 checks `npm ls fflate`; the stale P4 constraint and P3's `@types` dependencies are corrected. |
| R21 | Minor | Fix: replacing a same-path deck on the device asks first; Replace compares against the sha that was shown. |
| R22 | Minor | Fix: unsaved reviews save when the page is hidden, and the app asks for persistent storage. |
| R23 | Minor | Fix: the editor shows the reader's warnings. |
| R24 | Minor | Fix: the Export hint says re-exporting replaces edits made in Anki. |
| S1 | Critical | Dan: the app's origin (its own origin, or staying with the path-scoped mitigations). Fixed now either way: the path-scoped CSP and the open item (above). |
| S2 | Important | Fix: style attributes forbidden in deck HTML (KaTeX rendered to placeholders and inserted after cleaning); `dialog`, `map` and `area` forbidden; every URL attribute passes `resolveUrl`; a test for each. |
| S3 | Important | Ruling: media keys and the prefix check (above); a malformed `%` skips one reference. |
| S4 | Important | Fix: `resolveUrl` resolves first and accepts only `https:` (or the app's own origin, for bundled decks); control-character and backslash tests; Tier 1. |
| S5 | Important | Ruling: one media allowlist (above). |
| S6 | Important | No change: Dan's own step, as above. |
| S7 | Important | Fix: `cache: 'no-store'` whenever a token is attached, with a test. |
| S8 | Important | Fix: an npm config file in the repo setting `ignore-scripts=true`, and `npm ci --ignore-scripts` in CI, verified by running the build. |
| S9 | Important | Fix: P1 Tasks 9 and 25 and P6 Task 2 become Tier 1; P1 Task 22 runs the security checklist. |
| S10 | Minor | Fix: no npm cache in the Android job. |
| S11 | Minor | Fix: the token field is uncontrolled and reset after submit; the test checks `outerHTML`. |
| S12 | Minor | Fix: KaTeX `maxSize`. |
| S13 | Minor | Fix: `<meta name="referrer" content="no-referrer">`. |
| S14 | Minor | Fix: CSV and TSV export warn about values starting with `=`, `+`, `-` or `@`, and suggest `.xlsx`. |
| S15 | Minor | Fix: Anki export keeps only `https:` and relative link targets. |
| S16 | Minor | Fix: size caps on unzipped entries, zstd frames and fetched files. |
| S17 | Minor | Fix: dot segments and backslashes refused; the owner read from the normalised path. |
| S18 | Minor | Fix: sign-in warns when the token is a classic one. |
| S19 | Minor | Fix: `android:allowBackup="false"`, tested; the README notes the debug build. |
| S20 | Minor | Fix: ESLint refuses network globals outside `src/github/`. |
| S21 | Minor | Fix: no sign-in form inside a frame. |
| S22 | Minor | As S1's fix (above); `data:` dropped where nothing needs it. |
| S23 | Minor | Fix: Dependabot watches Gradle. |
| S24 | Minor | Fix: `SANITIZE_NAMED_PROPS`. |
| Y1 | Important | Ruling: one table reader (above). |
| Y2 | Important | Ruling: as R6 (above). |
| Y3 | Important | Fix: one side-name rule, in `validateDeck`. |
| Y4 | Important | Fix: Import/Export and the Editor load lazily; sql.js isn't precached. |
| Y5 | Important | Fix: one GitHub fake, started in Phase 1 and extended in Phase 2. |
| Y6 | Important | Fix: Anki's text import is checked by `scripts/anki_check.py` in Phase 3; one `make anki-check`; the by-eye check moves into Phase 4's end. |
| Y7 | Important | Fix: `docs/architecture.md` keeps the diagrams and cross-module contracts; UI-internal modules get a line each. |
| Y8 | Minor | Fix: `crypto.subtle` instead of a hand-written SHA-1. |
| Y9 | Minor | Fix: one read-merge-commit-retry helper in `src/progress`, used by the editor too. |
| Y10 | Minor | No change: side renames stay logged (agent's call B2), now with R9's aliases. |
| Y11 | Minor | Fix: each helper written once, in the module that owns it. |
| Y12 | Minor | Fix: config tests keep only the guards; `csp-workers` folds into `csp.test.ts`. |
| Y13 | Minor | Fix: the Android job runs on `main`, by hand, and on changes to Android paths. |
| Y14 | Minor | Fix: P5 Task 6 splits in two. |
| Y15 | Minor | No change: the six-phase outline is Dan's (D6). |
| Y16 | Minor | No change: tokens keyed by owner was described to Dan with B3. |
| Y17 | Minor | Ruling: no "Keep mine" (above). |
