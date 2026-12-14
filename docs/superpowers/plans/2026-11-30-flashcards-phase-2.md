# flashcards Phase 2: Spaced repetition Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Study with FSRS-scheduled Review and no token: a plain-text review log beside each deck,
read from the repos the learner marks as theirs and cached on the device on every refresh, progress
kept on the device and saved by exporting it (one deck's log, or one file for every deck) and
importing it back, all of it offline once read. Sign-in, private repos and committing to GitHub are
Phase 7's.

**Architecture:** `src/progress/` is new: the log's layout (read, write, merge, with a spreadsheet's
formula signs escaped), its replay through `ts-fsrs` keyed by (card key, directionId), whose log
counts (the learner's per-repo "This repo's progress is mine", default no, until Phase 7's sign-in
confirms it with write access), and export and import. `src/store/` keeps unsaved events, a cache of
each committed log as last read (with the lines it can't read) and the "mine" answers in IndexedDB,
so Review works offline. `src/study/review.ts` builds Review's queue, new cards dealt across the
ticked decks; `src/ui/` adds Review beside Practice in one session shell, Review's own deck choices,
Study opening on its last mode, the progress status, the settings, each deck's progress in the
Library, the progress left behind by removed decks, Export and Import progress, the storage used,
and the one download helper. First, `src/github/ref.ts` becomes the one home for repo ids, keys and
paths (Task 0a), Phase 1's cleanup Minors follow (Task 0b), and deck HTML keeps only the classes
the app draws with (Task 0c); Task 8a bounds what a large repo costs, prunes old media and finishes a
Remove the app closed during. Phase 2 makes no request with a token and commits nothing: Tasks 1–5,
10 and 11 moved to Phase 7 (`docs/superpowers/plans/2026-11-30-flashcards-phase-7.md`), with the
token and commit parts of Tasks 8, 9 and 13 (Phase 2 Q&A item 3).

**Tech Stack:** TypeScript 6.0.3, React 19.1.10, Vite 8.3.8, Vitest 5.1.0 with jsdom 31.0.1 and
fake-indexeddb 6.2.8, Playwright 1.65.1, idb 8.0.4 (all pinned by Phase 1); new in this phase:
`ts-fsrs` 6.0.0 (published 2026-10-28; FSRS-7; its dependency `@open-spaced-repetition/srs-kit`
1.0.0 comes with it).

**Spec:** `docs/superpowers/specs/2026-11-30-flashcards-design.md`

**Now:** Phase 2 merged (975a5f7, PR #8, 2026-12-04); step 9's live check done; Dan's phone checks wait (phase Q&A).

***

## Global Constraints

Every task's requirements include these, copied from the spec and from Dan's answers.

- **No token in this phase** (Dan, Phase 2 Q&A item 3: "let's not worry about tokens and repo
  access. let's build the app righ tnow and put in the token stuff at the very end"): Phase 2 adds no
  sign-in, sends no token, reads public repos through Phase 1's reads only, and commits nothing.
  `src/github/` stays the only module that makes requests.
- **Review:** "the cards due today across the ticked decks, then new cards up to a daily limit (20
  by default). Each direction is scheduled on its own, as Anki schedules each card type."
- **Grades:** "Again, Hard, Good, Easy, on keys 1 to 4".
- **The scheduler:** "FSRS via `ts-fsrs`, target retention 90% by default, changeable."
- **The log:** "`hsk1/chapter-3.txt` → `hsk1/chapter-3.reviews.tsv`. One line per event,
  tab-separated: time (UTC, ISO 8601), key, event (`review` or `rename`), direction
  (`Prompt>Shown,…`, written in full for people reading the log; replay uses only the prompt side
  and the first shown side) or the new key, grade, the typed answer if any." Plus `rename-side`
  (old name, new name), and a field whose first character other than white space is `=`, `+`, `-`,
  `@` or `"` written with a backslash before it, so a spreadsheet shows it as text; readers drop
  that backslash at a field's start only (Task 6; start council security 13; `"` and white space
  from Task 6's review).
- **History:** "the card's key, the direction's prompt side and its first revealed side, so
  Hanzi→Pinyin and Hanzi→English are scheduled on their own … Revealed sides after the first can
  change, and sides can be added, without any card starting over; changing the first revealed side
  starts that direction over." `docs/architecture.md`: `directionId` is "prompt and first revealed
  side: "English>Hanzi""; replay keeps an old→new alias after a rename.
- **Flagged decks:** "A key may name several sides (`#key:Hanzi,Pinyin`), joined into one key …
  A deck that breaks either rule is flagged, with the line, but still studied in Practice; Review
  leaves out only the cards with an empty or repeated key, or the clashing directions, and says
  which." "Two decks whose logs would share a path (`ch3.txt` and `ch3.md` both give
  `ch3.reviews.tsv`) are flagged, and Review studies neither until one is renamed."
- **Whose log counts, before sign-in** (the spec's rule, "so a student studying Dan's public repo
  never inherits his schedule", with this phase's ruling, decided without Dan): a committed
  `.reviews.tsv` is read and replayed only for a repo the learner has marked "This repo's progress
  is mine" in the Library (default no), never for this app's own decks (`decks/`, the recipes) or a
  deck on this device only. A marked repo's logs are read on every Library refresh and at Review's
  start, and cached on the device, so Review uses them offline. Phase 7 confirms the answer with
  write access once signed in.
- **Merging:** "logs merge by union, duplicates dropped, sorted by time."
- **Saving, until Phase 7:** progress is kept on the device; "Progress exports as the `.tsv` and
  imports from one, merging the same way"; the screen says how many reviews are kept on this device
  only, and never says they are saved when they aren't (start council goal 1). The app never writes
  a log back without a line it can't read.
- **Practice** "leaves the schedule alone and writes nothing".
- **GitHub's limits:** "60 requests an hour per device without a token": reading logs costs one
  tree request per repo and branch, and a read only for a log whose blob changed.
- **Failure even if it works:** "review history lost without you being told".
- **Dependencies:** exact versions published on or before 2026-11-16; all computing in the browser.
- **The kickoff council's rows for this phase**
  (`docs/superpowers/specs/2026-11-30-flashcards-kickoff-council.md`, *Decisions*): G1, G9, R1 (the
  export side: `logProblems`, and an export refused over lines the app can't read), R4, R5, R7, R8,
  R9 (replay's alias), R16, R22 (persistent storage), Y11. Phase 7 carries G3, R1's commit side, R3,
  R11, R17, R22's save on hide, S7, S11, S17, S18, S21, Y5 and Y9. Each task names the rows it
  carries; the phase-end review checks every one.
- **The Phase 2 start council's decisions** (`docs/superpowers/plans/2026-11-30-flashcards-phase-2-start-council.md`,
  *Decisions*): each task's Forward (Phase 2 start) note names the findings it applies; the token
  findings are Phase 7's, listed at the head of its plan.

## Review Focus

The five inputs the spec implies but doesn't spell out that are most likely to bite, each with the
test that pins it:

1. **A committed log with a line this app can't read** (typed by hand, or a later version's event),
   in a repo marked as the learner's: Review uses the readable lines, never all or nothing; the
   Library names the bad lines; and that deck's export is refused until they're fixed, so a hand
   commit of the export never drops them (start council reliability 3). Task 6 `readLog`; Task 9
   "reliability 3: a line it can't read keeps the readable events, with the line named, never all
   or nothing"; Task 9a "refuses to export a deck whose
   committed log has lines it can't read, and names them".
2. **A student's device, and the course owner's log beside the deck:** a repo not marked "mine" is
   never read or replayed, whatever its log holds, and this app's recipes never are (S55). Task 9
   "S55: a repo not ticked is never read, and a log cached while it was stops counting once it
   isn't" and "S55: ticked, then unticked, leaves no committed history on the device and nothing to
   export as the learner's".
3. **A grade on a full or slow device, or a log refresh landing mid-session:** each grade is kept
   with `addUnsaved` before the card moves on, a grade the device refuses says so and the card stays
   (council R5), and the background refresh rebuilds the queue only before the first grade (start
   council goal 6). Task 13 "shows the first card at once while the logs are still being read" and
   "a refresh that lands after a grade leaves the queue as it is".
4. **A key or typed answer holding a tab, a line break, a backslash, or starting with `=` or `"`:**
   escaped in the log, read back unchanged, and shown as text when the export is opened in a
   spreadsheet. Task 6 "escapes tabs, line breaks and backslashes inside a field, and reads them
   back", "puts a backslash before a field a spreadsheet would read as a formula, and reads it back
   (start council security 13)" and "puts a backslash before a field whose first character other
   than white space is =, +, -, @ or ", so no spreadsheet runs it (standards I1)".
5. **Dan's own deck on a second phone, offline:** he marks his repo as his and refreshes once
   online; the cached committed log is replayed offline, and the reviews made meanwhile stay on the
   device until he exports them. (GitHub's answers carry `max-age=60`, so a log he commits by hand
   shows at a refresh a minute or more later.) Task 9's `LibraryMine.test.tsx` "reads no log until
   the learner ticks it; then reads it at once, and again at each refresh";
   Task 13's browser test "a marked repo's schedule, offline after a reload".

## Listings

Every listing below first ran on 2026-11-30, after the kickoff council, in a scratch copy of Phase
1's post-council replay with all fourteen Phase 2 tasks applied (417 of 417 Vitest, `tsc` and ESLint
clean, 14 of 14 browser tests). Phase 1's end rewrote several of them against `phase-1` at f905bd5
(the note below).

> **Forward (Phase 1 end):** Phase 1's end (step 5, the forward look) rewrote this plan against
> `phase-1` at f905bd5, after the phase-end fix waves. Two tasks are new: **Task 0** (one home for
> repo ids, keys and paths; end council simplicity 2) comes first, and **Task 8a** (storage that's
> bounded and shown; end council reliability 6, 7, 8) follows Task 8. They are numbered 0 and 8a, so
> the other tasks keep the numbers this plan's own lines, the ledger and Phases 3–6 cite. Their
> listings, and every listing a `> **Forward (Phase 1 end):**` line says it rewrote, were written
> from the code and have **not** run: they run first at Phase 2's start, and any departure is drift
> with a "Built differently" note. The names they change for later phases (media keys,
> `src/format/values.ts`, `useAppData().decks` as summaries) were sent to Phases 3–6's forward look.
> `make check` runs the suite three times (local, `TZ=UTC`, `America/New_York`), as Phase 1 left it.

> **Forward (Phase 2 start):** every listing ran again on 2026-12-02 against Phase 1 as merged
> (`.superpowers/sdd/2026-11-30-flashcards-phase-2/listing-run.md`): with four patches, all fifteen
> tasks green (639 of 639 Vitest, again under `TZ=UTC` and `America/New_York`; `tsc` and ESLint
> clean; 18 of 18 browser tests). Then Dan moved the token work to a new last phase (Phase 2 Q&A
> item 3), and this plan was re-planned the same day for a Phase 2 without a token, with the start
> council's decisions applied:
> - **Moved to Phase 7:** Tasks 1–5, 10 and 11, and the token and commit parts of Tasks 8, 9 and
>   13. Their headings stay here, without boxes, so the numbers Phases 3–6 and Phase 1's retro cite
>   still point somewhere; a resumed session skips them. Task 10's `transfer.ts` (export and import)
>   stays, as **Task 9a**.
> - **Split or new:** Task 0 is now **0a** (`ref.ts` alone), **0b** (Phase 1's cleanup Minors) and
>   **0c** (deck HTML's classes); a later plan's "Phase 2's Task 0" means these three. Finishing a
>   Remove moves from Task 0 into **Task 8a**. Task 12's typed glosses (end council goal F6) become
>   **Task 12a**. Task 8a's summaries and the renamed-branch prune go to the spec's Later (S67, S68),
>   so `useAppData().decks` stays `LoadedDeck[]` and there is no `loadDecks` or `DeckSummary`.
> - **The listing run's fixes** are in: R1 (Vite's "Failed to resolve import" wording), R2, R3, R8,
>   R9 and R11–R13. R4 is moot with the summaries gone, and so are R5's two causes (the StudyPage
>   flake came from the summaries' loading); Task 8a keeps R5's third fix, the 5 s wait and ten full
>   runs. R6, R7 and R10 are Phase 7's.
> - **Most rewritten listings ran** in scratch builds on 2026-12-02 (each task's `Listing run:` line
>   says what and against what); none ran together with all the others in one tree, and Tasks 12–13
>   ran against stand-ins for Tasks 8 and 9 written to the same names.
> - **Each rewritten task says what changed** in its own `> **Forward (Phase 2 start):**` note, and
>   its `Listing run:` line says what of it has run. What hasn't runs first as the task is built,
>   and a departure is drift with a "Built differently" note.

***

### Task 0a: One home for repo ids, keys and paths

> **Ledger note** (run order): the implementer closed Task 0a (961d5f3) and wrote its `complete` line before the Tier 1 re-review, which should have come first. The re-review of 21288f0..961d5f3 ran afterwards and came back clean (recorded 36372ad); the close's `Rounds:` line was not corrected in place. From then on every implementer stopped after its fix round, and the close came after the re-review. Ruling (fix round, accepted): clearing a repo matches in any letter case, as Task 8a's `inRepo` needs; 8a's `pruneMedia` uses `isRepoMedia`.

> **Forward (Phase 2 start):** the start council's simplicity 1 split the old Task 0 in three, keeping
> the number: this task is `src/github/ref.ts` and Phase 1's id, key and path copies moved into it
> (end council simplicity 2 and 10); Task 0b takes the cleanup Minors (simplicity 4–7, 11) and Task
> 0c the class allow-list (security F5). Finishing a Remove the app closed during (rereview 4a,
> Minor 2) moves to Task 8a, with the rest of stored data's life, so nothing here writes a
> `'removing'` mark. Three changes from the old listing: `sameRepo` takes two `RepoRef`s (listing
> run R2: the test passes a `branch`); `repo.ts` calls `repoApiPath` by its own name, with no
> `repoPath` alias (start council simplicity 9), so Phase 7's Task 4 quotes `defaultBranch` with
> `repoApiPath(ref)`; and `repoName` is a label only, since an answer kept per repo is keyed by
> `repoKey` (start council simplicity 2). The code after Tasks 0a, 0b and 0c is the old Task 0's end
> state without its Remove marks, apart from those three and one blank line, so later tasks quote
> these files as before.

**Tier:** 1 · **Scenarios:** none of its own; S11, S12 and S61 (ids, media keys, a refresh) still
hold · **Council:** end council simplicity 2, 10; start council simplicity 1, 2, 9; listing run R2

Tier 1: this task changes `src/github/` (`ref.ts`, `raw.ts`, `repo.ts`), and AGENTS.md puts any
change there at Tier 1.

Listing run: 2026-12-02, at Phase 2's start (`listing-run.md`): the old Task 0's steps 1–10, from
which this task is cut, ran against Phase 1 as merged; lint failed until `sameRepo` took `RepoRef`
(R2), then green. This task's own listings then ran as written, in a scratch copy of Phase 1 as
merged (289d798), each edit applied exactly as quoted: step 2's failure as quoted; `ref.test.ts` 6
of 6; step 7's two failures as quoted; after step 8 the suite 442 of 442, `tsc --noEmit` and ESLint
clean. The browser tests and the UTC and New York runs ran after Task 0c (below), not here.

**Built differently:** the build (7d35620, 21288f0) as listed, apart from three drifts: `repo.ts`
keeps one blank line where its two consts went (the listing leaves two); `refreshes.ts`'s comment
names `entryKey`, since the change made its "repoKey" wrong; and `docs/architecture.md` changed in
both build commits (the implementer contract), with a solid `ST → GH` edge. Commit 21288f0's body
leaves out its behaviour changes (`covers` and `forgetRepo`'s spare check read the repo in any case;
raw URLs, local media, the folder field and `parseRepoInput` refuse a backslash, control characters
and, for the folder, an empty segment) and two of its files (`docs/architecture.md`, `refreshes.ts`);
it stays unamended (standards M6). The Tier 1 review's fixes, beyond the listing: `fetchDeckMedia`
works a ref's key out from the deck again and, when the ref's key disagrees, reads, fetches and keeps
nothing (standards I1, f3d50a1); Add refuses a repo the Library holds under another spelling, and
`forgetMedia` (through a new `isRepoMedia`) and `forgetSkipped` read stored keys in any case, as
`covers` and the spare check do (standards I2, spec Minor 1; 14f8db6); the architecture doc's
`repoName` line (I3, spec Important 1; 472066a); `covers` reads a record with no `repo` as no
entry's (M1, 813d42f); `forgetSkipped(ref)`'s own test (spec Minor 2, 06039c9); the barrel's header
(M3, 1ecb615); the Library's labels call `repoName` (M4, b011edf); and a branch with a ":" is refused
through a new `safeBranch`, the form's sentence naming the colon (M5, 7f1b1db). A repo deck's media
path that `decodePath` now refuses (a backslash or a control character) loads from its raw URL while
online and isn't kept, as a climbing path did in Phase 1 (standards M7). The listing stays as planned.

**Ruling:** clearing a repo reads its stored keys in any case, as `sameRepo` does, rather than making
`covers` and the spare check exact (standards I2): end council simplicity 2's one rule and Task 8a's
listing (`inRepo`, its mixed-case `finishRemovals` test) read a repo in any case, and Add's refusal
keeps new data to one spelling, so the rule matters only for a list kept from Phase 1. Costs if
wrong: `forgetMedia` and Task 8a's `pruneMedia` read every media key (keys only) instead of deleting
a range, and a Phase 1 list holding two spellings shows a deck under both entries until the last goes.

**Ruling:** `fetchDeckMedia` refuses a ref whose key isn't the deck's own before it reads the device
copy, not only before it writes, so a deck never shows another repo's file (standards I1 asked for
the write). Costs if wrong: nothing today, since `SideValue` builds the ref and the deck in one render.

**Ruling:** standards M2 and spec Minor 2's remaining wiring tests (raw URLs and local media refusing
`%5C` and `%09`, the folder field refusing `a//b`, a first showing not reading its file again) go to
the phase-end list: each rule is unit-tested in `ref.test.ts`, and only the wiring is unpinned.

Phase 1 builds `owner/repo@branch:` by hand in four places and percent-encodes it in a fifth, keys
Library entries a sixth way, compares repos twice (once in each case rule), and encodes and decodes
paths with three copies and three segment rules (simplicity 2). This task gives them one home,
`src/github/ref.ts`, and moves Phase 1's copies into it, in two green steps, each its own commit:
- **the module:** ids, entry keys, media keys, the API's repo path, and one path encoder, decoder
  and segment rule. Owner and repo stay as written in ids (simplicity 2: keep ids as GitHub returns
  them); `sameRepo`, `repoKey` and `entryKey` read them in any case, as GitHub does (final M8);
- **Phase 1's copies moved in:** `raw.ts`, `repo.ts`, `location.ts`'s `repoPrefix`, the bundled
  decks' prefix, skipped-file memos, the Library's entry keys and its form's three path checks, and
  media keys: `mediaKey` takes a repo and `localMediaKey` a device-only deck, and `putMedia` gives
  the typed Blob back, so a first showing doesn't read it again; `hasMedia` (dead) goes
  (simplicity 10).

`client.ts`'s `unsafePath` stays as the request's own last guard (simplicity 2). Later phases keep
`deckLocation` (`src/ui/library/location.ts`) and `localDeckUrl` (`src/render/deckMedia.ts`) as they
are; Phases 3–5's `mediaKey(null, path, null, id)` calls become `localMediaKey(id, path)` (sent to
their forward look).

**Files:**
- Create: `src/github/ref.ts`, `src/github/ref.test.ts`
- Modify: `src/github/raw.ts`, `src/github/repo.ts`, `src/github/index.ts`, `src/store/media.ts`,
  `src/store/skipped.ts`, `src/store/index.ts`, `src/render/deckMedia.ts`,
  `src/ui/library/location.ts`, `src/ui/library/builtin.ts`, `src/ui/library/refresh.ts`,
  `src/ui/library/LibraryPage.tsx`
- Test (changed): `src/store/store.test.ts`, `src/ui/library/refresh.test.ts`

**Interfaces:**
- Consumes: Phase 1's `RepoRef`, `APP_REPO`, `defaultBranch`, `rawUrl`, `repoPathFromRawUrl`,
  `deckLocation`, `covers`, `inFolder`, `refreshRepo(ref, signal?)`, `forgetRepo(ref, remaining?)`,
  `mediaKey`, `putMedia`, `getMedia`, `forgetMedia`, `forgetSkipped`, `isBuiltin`, `builtinId`, and
  the Library's `parseRepoInput` and Add form.
- Produces (Tasks 8, 8a, 9, 9a, 13 and 14, Phase 7, and Phases 3–6 use these):
  - From the `src/github` barrel (`src/github/ref.ts`): `repoName(ref): string` ("owner/repo" as
    written, a label), `repoKey(ref): string` (lower case: the key for answers kept per repo),
    `sameRepo(a: RepoRef, b: RepoRef): boolean`, `repoApiPath(ref): string` ("/repos/owner/repo",
    encoded), `repoPrefix(ref, branch): string`, `deckId(ref, branch, path): string`,
    `localDeckId(fileName): string`, `deckPathOf(id): string`, `entryKey(ref: RepoRef): string` (a
    Library entry: repo in any case, branch, folder), `encodePath(path): string`,
    `decodePath(encoded): string | null`, `safeSegments(path): boolean`,
    `mediaKey(repo: RepoRef, path, sha: string | null): string`,
    `localMediaKey(deckId, path): string`, `mediaPrefixes(repo: RepoRef): string[]`.
  - `src/store` re-exports `mediaKey` and `localMediaKey`; `putMedia(key, blob): Promise<Blob>`;
    `hasMedia` is gone; `forgetSkipped(ref)` takes a ref.
  - `covers(ref, loaded: Pick<LoadedDeck, 'repo' | 'path'>)`, in any case;
    `isBuiltin(loaded: Pick<LoadedDeck, 'id'>)`; `repoPrefix` moves from `location.ts` to
    `src/github`; `src/github` no longer exports `rawPrefix` (`raw.ts` keeps it for its own test).

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [x] **Step 1: Write the failing test,** `src/github/ref.test.ts`:

  ```ts
  import { describe, expect, it } from 'vitest';
  import {
    decodePath,
    deckId,
    deckPathOf,
    encodePath,
    entryKey,
    localDeckId,
    localMediaKey,
    mediaKey,
    mediaPrefixes,
    repoApiPath,
    repoKey,
    repoName,
    repoPrefix,
    safeSegments,
    sameRepo,
  } from './ref';

  describe('one home for repo ids, keys and paths (phase 1 end council, simplicity 2)', () => {
    it('names a repo as written, compares it in any case, and keys answers by it in lower case', () => {
      expect(repoName({ owner: 'Deck-Owner', repo: 'Decks' })).toBe('Deck-Owner/Decks');
      expect(repoKey({ owner: 'Deck-Owner', repo: 'Decks' })).toBe('deck-owner/decks');
      expect(sameRepo({ owner: 'Deck-Owner', repo: 'Decks' }, { owner: 'deck-owner', repo: 'decks', branch: 'main' })).toBe(true);
      expect(sameRepo({ owner: 'deck-owner', repo: 'decks' }, { owner: 'deck-owner', repo: 'decks-2' })).toBe(false);
      expect(repoApiPath({ owner: 'deck-owner', repo: 'my decks' })).toBe('/repos/deck-owner/my%20decks');
    });

    it("builds deck ids as written, and reads an id's path back", () => {
      const ref = { owner: 'Learner', repo: 'chinese' };
      expect(repoPrefix(ref, 'main')).toBe('Learner/chinese@main:');
      expect(deckId(ref, 'feature/x', 'hsk1/ch3.txt')).toBe('Learner/chinese@feature/x:hsk1/ch3.txt');
      expect(localDeckId('words.csv')).toBe('local:words.csv');
      expect(deckPathOf('Learner/chinese@feature/x:hsk1/ch3.txt')).toBe('hsk1/ch3.txt');
      expect(deckPathOf('local:words.csv')).toBe('words.csv');
    });

    it('keys a Library entry by its repo in any case, and its branch and folder as typed', () => {
      expect(entryKey({ owner: 'Learner', repo: 'Chinese', branch: 'main', folder: 'hsk1' })).toBe('learner/chinese@main:hsk1');
      expect(entryKey({ owner: 'learner', repo: 'chinese' })).toBe('learner/chinese@:');
      expect(entryKey({ owner: 'learner', repo: 'chinese', branch: 'Main' })).not.toBe(entryKey({ owner: 'learner', repo: 'chinese', branch: 'main' }));
    });

    it("keys media by repo, branch, path and sha, or by local deck, and gives a repo's key ranges", () => {
      const repo = { owner: 'learner', repo: 'decks', branch: 'main' };
      expect(mediaKey(repo, 'hsk1/a b.mp3', 'abc')).toBe('learner/decks@main:hsk1/a%20b.mp3#abc');
      expect(mediaKey(repo, 'a.png', null)).toBe('learner/decks@main:a.png');
      expect(localMediaKey('local:pasted.txt', 'media/cat.png')).toBe('local:local:pasted.txt:media/cat.png');
      expect(mediaPrefixes(repo)).toEqual(['learner/decks@main:']);
      expect(mediaPrefixes({ owner: 'learner', repo: 'decks' })).toEqual(['learner/decks:', 'learner/decks@']);
    });

    it('encodes a path segment by segment, and decodes one back only when no segment climbs', () => {
      expect(encodePath('hsk 1/猫.svg')).toBe('hsk%201/%E7%8C%AB.svg');
      expect(decodePath('hsk%201/%E7%8C%AB.svg?raw=1#top')).toBe('hsk 1/猫.svg');
      for (const climbing of ['../x', 'a/%2e%2e/x', 'a//b', '', 'a/./b', 'a%5Cb', '%E0%A4%A']) expect(decodePath(climbing)).toBeNull();
    });

    it('one rule for a path a learner types: no empty, . or .. segment, backslash or control character', () => {
      expect(safeSegments('hsk1/chapter-3')).toBe(true);
      expect(safeSegments('feature/x')).toBe(true);
      for (const bad of ['', 'a//b', './a', 'a/..', 'a\\b', 'a\tb', 'a\u007fb']) expect(safeSegments(bad)).toBe(false);
    });
  });
  ```

- [x] **Step 2: Run it; watch it fail.** `make test ARGS=src/github/ref.test.ts`. Expected: FAIL,
  `Error: Failed to resolve import "./ref" from "src/github/ref.test.ts". Does the file exist?`
- [x] **Step 3: Write the code.** `src/github/ref.ts`:

  ```ts
  // One home for what names a repo, a deck and a file (phase 1 end council, simplicity 2): store ids,
  // the Library's entry keys, media keys, the API's repo path, and how a path is encoded into a URL
  // and read back. Every other module builds these here, so a deck has one id however it was reached
  // and a key one shape wherever it is made. Owner and repo stay as written in ids (GitHub's answer,
  // or the learner's typing); repoKey, sameRepo and entryKey read them in any case, as GitHub does.
  // Pure: no requests.
  import type { RepoRef } from './types';

  type RepoName = Pick<RepoRef, 'owner' | 'repo'>;

  /** "owner/repo", as written: a label for people. An answer kept per repo is keyed by repoKey (simplicity 2). */
  export function repoName(ref: RepoName): string {
    return `${ref.owner}/${ref.repo}`;
  }

  /** "owner/repo" in lower case: the key for answers kept per repo, since GitHub's names ignore case. */
  export function repoKey(ref: RepoName): string {
    return repoName(ref).toLowerCase();
  }

  /** True when two refs name one repo, in any case. */
  export function sameRepo(a: RepoRef, b: RepoRef): boolean {
    return repoKey(a) === repoKey(b);
  }

  /** The API's path for a repo: "/repos/owner/repo", each name percent-encoded. */
  export function repoApiPath(ref: RepoName): string {
    return `/repos/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.repo)}`;
  }

  /** The store-id prefix of a repo's decks on a branch: "owner/repo@branch:". */
  export function repoPrefix(ref: RepoName, branch: string): string {
    return `${repoName(ref)}@${branch}:`;
  }

  /** A repo deck's id in the store: "owner/repo@branch:hsk1/ch3.txt". */
  export function deckId(ref: RepoName, branch: string, path: string): string {
    return `${repoPrefix(ref, branch)}${path}`;
  }

  /** The id of a deck kept on this device only: "local:words.txt". */
  export function localDeckId(fileName: string): string {
    return `local:${fileName}`;
  }

  /** A deck id's path: "owner/repo@main:hsk1/ch3.txt" → "hsk1/ch3.txt"; "local:words.csv" → "words.csv". No owner, repo or branch name holds a ":". */
  export function deckPathOf(id: string): string {
    return id.slice(id.indexOf(':') + 1);
  }

  /** A Library entry's key: its repo in any case, its branch and its folder as typed. Two entries with one key are one entry. */
  export function entryKey(ref: RepoRef): string {
    return `${repoKey(ref)}@${ref.branch ?? ''}:${ref.folder ?? ''}`;
  }

  /** A path with each segment percent-encoded and its slashes kept: for a URL, or a key no two paths share. */
  export function encodePath(path: string): string {
    return path.split('/').map(encodeURIComponent).join('/');
  }

  /** True when every segment of a path is a name: none empty, "." or "..", and no backslash or control character anywhere. */
  export function safeSegments(path: string): boolean {
    for (const char of path) {
      const code = char.charCodeAt(0);
      if (char === '\\' || code < 0x20 || code === 0x7f) return false;
    }
    return path.split('/').every((segment) => segment !== '' && segment !== '.' && segment !== '..');
  }

  /**
   * A relative path read back from the encoded end of a URL (any ?query or #fragment cut off): null
   * when a % escape is malformed or the decoded path fails safeSegments, so it can't climb out of
   * the place it was found in (council S3).
   */
  export function decodePath(encoded: string): string | null {
    try {
      const path = encoded.split(/[?#]/)[0].split('/').map(decodeURIComponent).join('/');
      return safeSegments(path) ? path : null;
    } catch {
      return null;
    }
  }

  /**
   * The media key of a repo's file: `owner/repo@branch:path#sha`, every part percent-encoded (the
   * path's slashes kept), so no two files share one (council S3). No `#…` when the SHA isn't known
   * yet; no `@…` when the ref names no branch, which mediaPrefixes uses for every branch at once.
   */
  export function mediaKey(repo: RepoRef, path: string, sha: string | null): string {
    const branch = repo.branch === undefined ? '' : `@${encodeURIComponent(repo.branch)}`;
    return `${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.repo)}${branch}:${encodePath(path)}${sha ? `#${encodeURIComponent(sha)}` : ''}`;
  }

  /** The media key of a file beside a deck kept on this device only: `local:<deck id>:<path>`. */
  export function localMediaKey(deckId: string, path: string): string {
    return `local:${deckId}:${encodePath(path)}`;
  }

  /** The key prefixes of a repo's media: on the ref's branch, or on every branch when it names none. */
  export function mediaPrefixes(repo: RepoRef): string[] {
    const repoOnly = mediaKey({ owner: repo.owner, repo: repo.repo }, '', null); // "owner/repo:"
    return repo.branch === undefined ? [repoOnly, `${repoOnly.slice(0, -1)}@`] : [mediaKey(repo, '', null)];
  }
  ```

  Add to the end of `src/github/index.ts`:

  ```ts
  export { decodePath, deckId, deckPathOf, encodePath, entryKey, localDeckId, localMediaKey, mediaKey, mediaPrefixes, repoApiPath, repoKey, repoName, repoPrefix, safeSegments, sameRepo } from './ref';
  ```

- [x] **Step 4: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC` and `America/New_York`, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests.
- [x] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  feat(github): 🤖 one home for repo ids, deck ids, media keys and paths

  src/github/ref.ts builds every name the app gives a repo, a deck and a file: store ids as
  written, Library entry keys and per-repo keys in any case, media keys, the API's repo path, and
  one path encoder, decoder and segment rule. Phase 1 built these by hand in eight places with
  three segment rules (phase 1 end council, simplicity 2); the next step moves those copies here.
  sameRepo takes two RepoRefs, as its callers pass them (listing run R2).

  New test failed first with: Error: Failed to resolve import "./ref" from
  "src/github/ref.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 0a
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add src/github/ref.ts src/github/ref.test.ts src/github/index.ts`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [x] **Step 6: Write the failing tests for the moves.** In `src/store/store.test.ts`, in its import list from `'.'`, replace

  ```ts
    hasMedia,
    listDecks,
    listRepos,
  ```

  with

  ```ts
    listDecks,
    listRepos,
    localMediaKey,
  ```

  then

  ```ts
      expect(mediaKey(null, 'media/cat.png', null, 'local:pasted.txt')).toBe('local:local:pasted.txt:media/cat.png');
  ```

  with

  ```ts
      expect(localMediaKey('local:pasted.txt', 'media/cat.png')).toBe('local:local:pasted.txt:media/cat.png');
  ```

  then

  ```ts
      expect(await hasMedia(key)).toBe(false);
      await putMedia(key, new Blob([MP3], { type: 'text/html' }));
      const blob = await getMedia(key);
      expect(blob?.type).toBe('audio/mpeg');
      expect([...new Uint8Array(await blob!.arrayBuffer())]).toEqual([...MP3]);
      expect(await hasMedia(key)).toBe(true);
  ```

  with

  ```ts
      expect(await getMedia(key)).toBeUndefined();
      // Given back typed, so a first showing needn't read it again (simplicity 10).
      expect((await putMedia(key, new Blob([MP3], { type: 'text/html' }))).type).toBe('audio/mpeg');
      const blob = await getMedia(key);
      expect(blob?.type).toBe('audio/mpeg');
      expect([...new Uint8Array(await blob!.arrayBuffer())]).toEqual([...MP3]);
  ```

  and `    expect(await hasMedia('k')).toBe(false);` with `    expect(await getMedia('k')).toBeUndefined();`.

  In `src/ui/library/refresh.test.ts` (`hasMedia` goes; `getMedia` answers the same question): replace

  ```ts
  import { getDeck, getSkipped, hasMedia, listDecks, mediaKey, putMedia, resetDb } from '../../store';
  ```

  with

  ```ts
  import { getDeck, getMedia, getSkipped, listDecks, mediaKey, putMedia, resetDb } from '../../store';
  ```

  then

  ```ts
      expect(await hasMedia(`learner/chinese@main:hsk1/media/cat.svg#${stored?.media?.['hsk1/media/cat.svg']}`)).toBe(false);
  ```

  with

  ```ts
      expect(await getMedia(`learner/chinese@main:hsk1/media/cat.svg#${stored?.media?.['hsk1/media/cat.svg']}`)).toBeUndefined();
  ```

  and

  ```ts
      const kept = async () => (await Promise.all(keys.map(hasMedia))).map((has, index) => (has ? keys[index] : null)).filter(Boolean);
  ```

  with

  ```ts
      const kept = async () => (await Promise.all(keys.map(async (media) => (await getMedia(media)) !== undefined))).map((has, index) => (has ? keys[index] : null)).filter(Boolean);
  ```

- [x] **Step 7: Run them; watch them fail.** `make test ARGS=src/store/store.test.ts`. Expected:
  FAIL, `TypeError: localMediaKey is not a function` and `TypeError: Cannot read properties of
  undefined (reading 'type')` (putMedia gives nothing back yet): 2 failed, 12 passed. The
  `refresh.test.ts` edits pass on the old code too (31 of 31): `getMedia` answers what `hasMedia`
  did.
- [x] **Step 8: Write the code.** `src/github/raw.ts` builds its URLs with `ref.ts`'s encoder and reads a path back with its decoder: replace

  ```ts
  import type { RepoRef } from './types';

  const encodeSegments = (path: string): string => path.split('/').map(encodeURIComponent).join('/');
  ```

  with

  ```ts
  import { decodePath, encodePath } from './ref';
  import type { RepoRef } from './types';
  ```

  then `` ${encodeSegments(ref.branch)}/`; `` with `` ${encodePath(ref.branch)}/`; ``,

  ``   return `${rawPrefix(ref)}${encodeSegments(path)}`; `` with ``   return `${rawPrefix(ref)}${encodePath(path)}`; ``, and

  in `repoPathFromRawUrl`,

  ```ts
    if (!url.startsWith(prefix)) return null;
    const rest = url.slice(prefix.length).split(/[?#]/)[0];
    try {
      const path = rest.split('/').map(decodeURIComponent).join('/');
      return path && !path.split('/').some((segment) => segment === '..' || segment === '.' || segment === '') ? path : null;
    } catch {
      return null;
    }
  ```

  with

  ```ts
    return url.startsWith(prefix) ? decodePath(url.slice(prefix.length)) : null;
  ```

  In `src/github/repo.ts` (simplicity 9: one name, `repoApiPath`, with no alias), replace

  ```ts
  import type { RepoFile, RepoRef } from './types';
  ```

  with

  ```ts
  import { encodePath, repoApiPath, repoKey } from './ref';
  import type { RepoFile, RepoRef } from './types';
  ```

  delete

  ```ts
  const repoPath = (ref: RepoRef): string => `/repos/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.repo)}`;
  const encodePath = (path: string): string => path.split('/').map(encodeURIComponent).join('/');
  ```

  replace ``   const key = `${ref.owner}/${ref.repo}`.toLowerCase(); `` with `  const key = repoKey(ref);`,

  and each `repoPath(ref)` with `repoApiPath(ref)` (four: `defaultBranch`, `listTree`, and `readBytes`'s two reads). Phase 7's Task 4 quotes `defaultBranch` with `repoApiPath`.

  In `src/github/index.ts`, replace `export { rawPrefix, rawUrl, repoPathFromRawUrl } from './raw';` with `export { rawUrl, repoPathFromRawUrl } from './raw';` (`rawPrefix` stays in `raw.ts` for its own test).

  `src/store/media.ts` keeps media; its keys now come from `src/github`: replace `import type { RepoRef } from '../github';` with `import { mediaPrefixes, type RepoRef } from '../github';`;

  delete (`ref.ts`'s `mediaKey` and `localMediaKey` take its place)

  ```ts
  /**
   * Where a media file came from: `${owner}/${repo}@${branch}:${path}#${sha}` for a repo's file
   * (no `#…` when the SHA isn't known yet), `local:${deckId}:${path}` for a deck on this device only.
   * `path` is the file's path from the repo's (or the local deck's) root.
   */
  export function mediaKey(repo: RepoRef | null, path: string, sha: string | null, deckId?: string): string {
    // Every part is percent-encoded (slashes in a path kept), so no two inputs make one key.
    const encodedPath = path.split('/').map(encodeURIComponent).join('/');
    if (!repo) return `local:${deckId ?? ''}:${encodedPath}`;
    const branch = repo.branch === undefined ? '' : `@${encodeURIComponent(repo.branch)}`;
    return `${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.repo)}${branch}:${encodedPath}${sha ? `#${encodeURIComponent(sha)}` : ''}`;
  }
  ```

  then replace

  ```ts
  /** Keeps a media file under its key, typed by its bytes; MediaTypeError for anything else. */
  export async function putMedia(key: string, blob: Blob): Promise<void> {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const type = sniffMediaType(bytes);
    if (!type) throw new MediaTypeError(key);
    await (await openDb()).put('media', { url: key, type, bytes });
  }
  ```

  with

  ```ts
  /** Keeps a media file under its key (src/github's mediaKey or localMediaKey), typed by its bytes, and gives it back so typed; MediaTypeError for anything else. */
  export async function putMedia(key: string, blob: Blob): Promise<Blob> {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const type = sniffMediaType(bytes);
    if (!type) throw new MediaTypeError(key);
    await (await openDb()).put('media', { url: key, type, bytes });
    return new Blob([bytes], { type });
  }
  ```

  delete (dead: no caller outside tests)

  ```ts
  /** True when the media file is kept already, without reading its bytes into a Blob. */
  export async function hasMedia(key: string): Promise<boolean> {
    return (await (await openDb()).getKey('media', key)) !== undefined;
  }
  ```

  and

  ```ts
  /**
   * Deletes the media kept for a repo, by key range: on the ref's branch, or on every branch when it
   * names none. The prefixes come from mediaKey, so they follow its layout.
   */
  export async function forgetMedia(repo: RepoRef): Promise<void> {
    const repoOnly = mediaKey({ owner: repo.owner, repo: repo.repo }, '', null); // "owner/repo:"
    const prefixes = repo.branch === undefined ? [repoOnly, `${repoOnly.slice(0, -1)}@`] : [mediaKey(repo, '', null)];
    const db = await openDb();
    for (const prefix of prefixes) await db.delete('media', IDBKeyRange.bound(prefix, `${prefix}\uffff`));
  }
  ```

  with

  ```ts
  /** Deletes the media kept for a repo, by key range: on the ref's branch, or on every branch when it names none. */
  export async function forgetMedia(repo: RepoRef): Promise<void> {
    const db = await openDb();
    for (const prefix of mediaPrefixes(repo)) await db.delete('media', IDBKeyRange.bound(prefix, `${prefix}\uffff`));
  }
  ```

  In `src/store/skipped.ts`, the memos' prefix is the repo's name from `src/github`: replace

  ```ts
  import { openDb } from './db';
  ```

  with

  ```ts
  import { repoName, type RepoRef } from '../github';
  import { openDb } from './db';
  ```

  and

  ```ts
  export async function forgetSkipped(owner: string, repo: string): Promise<void> {
    const db = await openDb();
    for (const stored of await db.getAllKeys('meta')) {
      if (typeof stored === 'string' && stored.startsWith(`skipped:${owner}/${repo}@`)) await db.delete('meta', stored);
    }
  }
  ```

  with

  ```ts
  export async function forgetSkipped(ref: Pick<RepoRef, 'owner' | 'repo'>): Promise<void> {
    const db = await openDb();
    for (const stored of await db.getAllKeys('meta')) {
      if (typeof stored === 'string' && stored.startsWith(`skipped:${repoName(ref)}@`)) await db.delete('meta', stored);
    }
  }
  ```

  In `src/store/index.ts`, replace

  ```ts
  export { forgetMedia, getMedia, hasMedia, MEDIA_TYPES, mediaKey, MediaTypeError, putMedia, sniffMediaType } from './media';
  ```

  with

  ```ts
  export { forgetMedia, getMedia, MEDIA_TYPES, MediaTypeError, putMedia, sniffMediaType } from './media';
  // Media keys are built with every other id, in src/github/ref.ts; the store's callers take them from here.
  export { localMediaKey, mediaKey } from '../github';
  ```

  In `src/render/deckMedia.ts` (its `./classify` import moves in Task 0b), replace

  ```ts
  import { FileTooLargeError, NotFoundError, readBytes, repoPathFromRawUrl } from '../github';
  import { getMedia, mediaKey, MediaTypeError, putMedia, type LoadedDeck } from '../store';
  ```

  with

  ```ts
  import { decodePath, encodePath, FileTooLargeError, localMediaKey, mediaKey, NotFoundError, readBytes, repoPathFromRawUrl } from '../github';
  import { getMedia, MediaTypeError, putMedia, type LoadedDeck } from '../store';
  ```

  then

  ```ts
    return `${LOCAL_MEDIA_ROOT}${encodeURIComponent(deckId)}/${path.split('/').map(encodeURIComponent).join('/')}`;
  ```

  with

  ```ts
    return `${LOCAL_MEDIA_ROOT}${encodeURIComponent(deckId)}/${encodePath(path)}`;
  ```

  delete (src/github's `decodePath` takes its place, with the same refusals and the one segment rule)

  ```ts
  function decodePath(rest: string): string | null {
    try {
      const path = rest.split(/[?#]/)[0].split('/').map(decodeURIComponent).join('/');
      return path && !path.split('/').some((segment) => segment === '..' || segment === '.' || segment === '') ? path : null;
    } catch {
      return null; // a malformed % escape skips this one reference (council S3)
    }
  }
  ```

  then

  ```ts
    return path ? { path, key: mediaKey(null, path, null, deck.id) } : null;
  ```

  with

  ```ts
    return path ? { path, key: localMediaKey(deck.id, path) } : null;
  ```

  and

  ```ts
      // Kept under the SHA the deck names, the one a showing looks up, so a file that changed since
      // the refresh is found next time rather than fetched on every showing.
      const key = mediaKey(deck.repo, ref.path, deck.media[ref.path] ?? null);
      await putMedia(key, new Blob([bytes as Uint8Array<ArrayBuffer>]));
      return await getMedia(key);
  ```

  with

  ```ts
      // Kept under the key a showing looks up (the SHA the deck names), so a file that changed since
      // the refresh is found next time rather than fetched on every showing; putMedia gives it back
      // typed, so it isn't read again (simplicity 10).
      return await putMedia(ref.key, new Blob([bytes as Uint8Array<ArrayBuffer>]));
  ```

  In `src/ui/library/location.ts`, ids come from `deckId`, `repoPrefix` moves to `src/github`, and `covers` compares repos in any case: replace

  ```ts
  // The Library and the editor both use this, so a deck has one id however it was opened.
  import { defaultBranch, rawUrl, type RepoRef } from '../../github';
  ```

  with

  ```ts
  // The Library and the editor both use this, so a deck has one id however it was opened; the id's
  // shape is src/github's deckId.
  import { deckId, defaultBranch, rawUrl, sameRepo, type RepoRef } from '../../github';
  ```

  then

  ```ts
    return { id: `${ref.owner}/${ref.repo}@${branch}:${path}`, url: rawUrl({ ...ref, branch }, path), branch };
  }

  /** The store-id prefix of a repo's decks on a branch: "owner/repo@branch:". */
  export function repoPrefix(ref: RepoRef, branch: string): string {
    return `${ref.owner}/${ref.repo}@${branch}:`;
  }
  ```

  with

  ```ts
    return { id: deckId(ref, branch, path), url: rawUrl({ ...ref, branch }, path), branch };
  }
  ```

  and

  ```ts
  /** True when a Library entry covers a stored deck: the same repo, its branch (any, when the entry names none), inside its folder. */
  export function covers(ref: RepoRef, loaded: LoadedDeck): boolean {
    return loaded.repo?.owner === ref.owner && loaded.repo.repo === ref.repo && (!ref.branch || loaded.repo.branch === ref.branch) && inFolder(ref, loaded.path);
  ```

  with

  ```ts
  /** True when a Library entry covers a stored deck: the same repo in any case, its branch (any, when the entry names none), inside its folder. */
  export function covers(ref: RepoRef, loaded: Pick<LoadedDeck, 'repo' | 'path'>): boolean {
    return loaded.repo !== null && sameRepo(ref, loaded.repo) && (!ref.branch || loaded.repo.branch === ref.branch) && inFolder(ref, loaded.path);
  ```

  In `src/ui/library/builtin.ts`, replace `import { APP_REPO } from '../../github';` with `import { APP_REPO, deckId, repoPrefix } from '../../github';`, then

  ```ts
  const PREFIX = `${APP_REPO.owner}/${APP_REPO.repo}@${APP_REPO.branch}:`;
  ```

  with

  ```ts
  const BRANCH = APP_REPO.branch ?? 'main';
  const PREFIX = repoPrefix(APP_REPO, BRANCH);
  ```

  then, in `builtinId`, ``   return `${PREFIX}${path}`; `` with `  return deckId(APP_REPO, BRANCH, path);`,

  and `export function isBuiltin(loaded: LoadedDeck): boolean {` with `export function isBuiltin(loaded: Pick<LoadedDeck, 'id'>): boolean {`.

  In `src/ui/library/refresh.ts` (Task 0b changes its report and its `src/format` imports), replace

  ```ts
  import { FileTooLargeError, listTree, NotFoundError, RateLimitError, readText, repoPathFromRawUrl, StatusError, type RepoRef } from '../../github';
  ```

  with

  ```ts
  import { defaultBranch, FileTooLargeError, listTree, NotFoundError, RateLimitError, readText, repoPathFromRawUrl, repoPrefix, sameRepo, StatusError, type RepoRef } from '../../github';
  ```

  then `import { covers, deckLocation, inFolder, repoPrefix } from './location';` with `import { covers, deckLocation, inFolder } from './location';`,

  `  const { branch } = await deckLocation(ref, '');` with `  const branch = ref.branch ?? (await defaultBranch(ref));` (the branch alone, without making an id for a file named ''),

  and, in `forgetRepo`,

  ```ts
   * range) and skipped-file memos go too, unless a remaining entry names the same repo (council
   * reliability 5, 6).
  ```

  with

  ```ts
   * range) and skipped-file memos go too, unless a remaining entry names the same repo, in any case
   * (council reliability 5, 6).
  ```

  and

  ```ts
    if (remaining.some((other) => other.owner === ref.owner && other.repo === ref.repo)) return;
    await forgetMedia(ref);
    await forgetSkipped(ref.owner, ref.repo);
  ```

  with

  ```ts
    if (remaining.some((other) => sameRepo(other, ref))) return;
    await forgetMedia(ref);
    await forgetSkipped(ref);
  ```

  In `src/ui/library/LibraryPage.tsx`, the Library's entry keys, local ids, repo comparisons and its form's three path checks come from `src/github` (Task 0b changes its `src/format` import, its flags and its lists): replace `import { APP_REPO, type RepoRef } from '../../github';` with `import { APP_REPO, entryKey, localDeckId, safeSegments, sameRepo, type RepoRef } from '../../github';`;

  delete

  ```tsx
  const repoKey = (ref: RepoRef) => `${ref.owner}/${ref.repo}@${ref.branch ?? ''}:${ref.folder ?? ''}`;
  ```

  then replace

  ```tsx
    const dotted = (part: string | undefined) => part !== undefined && part.split('/').some((segment) => segment === '.' || segment === '..' || segment === '');
    if (trimmed.includes('\\') || repo === '.' || repo === '..' || dotted(branch) || dotted(folder)) return null;
  ```

  with

  ```tsx
    // One segment rule for everything a learner types (simplicity 2); the owner and repo patterns admit no backslash.
    const unsafe = (part: string | undefined) => part !== undefined && !safeSegments(part);
    if (repo === '.' || repo === '..' || unsafe(branch) || unsafe(folder)) return null;
  ```

  then ``     if (!(await getDeck(`local:${name(n)}`))) return name(n); `` with `    if (!(await getDeck(localDeckId(name(n))))) return name(n);`;

  then ``     const id = `local:${fileName}`; `` with `    const id = localDeckId(fileName);`;

  then `      repoKey(ref),` with `      entryKey(ref),` (in `refresh`);

  then

  ```tsx
      if (!parsed || folder.includes('\\') || folder.split('/').some((segment) => segment === '.' || segment === '..')) {
  ```

  with

  ```tsx
      if (!parsed || (folder !== '' && !safeSegments(folder))) {
  ```

  then

  ```tsx
      if (typedBranch && ([...typedBranch].some((char) => char === '\\' || char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127) || typedBranch.split('/').some((segment) => segment === '.' || segment === '..' || segment === ''))) {
  ```

  with

  ```tsx
      if (typedBranch && !safeSegments(typedBranch)) {
  ```

  then

  ```tsx
      if (`${parsed.owner}/${parsed.repo}`.toLowerCase() === `${APP_REPO.owner}/${APP_REPO.repo}`.toLowerCase()) {
  ```

  with

  ```tsx
      if (sameRepo(parsed, APP_REPO)) {
  ```

  then each of these four lines with the same line calling `entryKey` in place of `repoKey` (a Library entry's key now reads the repo in any case, so one repo typed twice is one entry):

  | Replace | With |
  |---|---|
  | `    if (reposNow.current.some((known) => repoKey(known) === repoKey(ref))) {` | `    if (reposNow.current.some((known) => entryKey(known) === entryKey(ref))) {` |
  | `    const next = reposNow.current.filter((known) => repoKey(known) !== repoKey(ref));` | `    const next = reposNow.current.filter((known) => entryKey(known) !== entryKey(ref));` |
  | `    await stopRefresh(repoKey(ref));` | `    await stopRefresh(entryKey(ref));` |
  | `        const key = repoKey(ref);` | `        const key = entryKey(ref);` |

- [x] **Step 9: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC` and `America/New_York`, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests. Then `grep -rn "hasMedia\|rawPrefix\|mediaKey(null\|encodeSegments\|repoKey(known)" src e2e` should find `rawPrefix` in `src/github/raw.ts` and `read.test.ts` only; fix any comment it finds besides.
- [x] **Step 10: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  refactor(github): 🤖 build every id, key and path in one place

  Phase 1's hand-built ids, keys, repo comparisons and path rules now come from
  src/github/ref.ts: deck ids, the bundled decks' prefix, skipped-file memos, media keys and their
  ranges, the Library's entry keys (now in any case, so one repo typed twice is one entry), the
  API's repo path, and one segment rule for the Library's form, raw URLs and local media
  (simplicity 2). mediaKey takes a repo and localMediaKey a device-only deck, and putMedia gives the
  typed Blob back, so a first showing doesn't read it again (simplicity 10); hasMedia, dead, goes.
  repo.ts calls repoApiPath by its own name, with no alias (start council simplicity 9).

  New test failed first with: TypeError: localMediaKey is not a function

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 0a
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add src/github/raw.ts src/github/repo.ts src/github/index.ts src/store/media.ts src/store/skipped.ts src/store/index.ts src/render/deckMedia.ts src/ui/library/location.ts src/ui/library/builtin.ts src/ui/library/refresh.ts src/ui/library/LibraryPage.tsx src/store/store.test.ts src/ui/library/refresh.test.ts`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [x] **Step 11: Review, look forward, close.**

  Tier 1: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `TASK_BASE`, its two axes (Standards, Spec) in two subagents, given this task, the end council's simplicity findings 2 and 10 (`docs/superpowers/plans/2026-11-30-flashcards-phase-1-end-council.md`) and the start council's simplicity 1, 2 and 9, its scenario rows and the spec; plus the security checklist below; at most one re-review (superpowers' `re-review-prompt.md`). Say at dispatch: "Tier 1; two-axis code-review plus the security checklist; one re-review at most."

  Security checklist, one line each in the review and under `Rounds:`:
  - **Secrets:** none handled; no id, key or message gains a header or token.
  - **Permissions:** no request changes; `repoApiPath` encodes each name exactly as `repo.ts` did,
    and the four API paths it builds are the ones `read.test.ts` pins.
  - **Network exposure:** none added; `client.ts`'s `unsafePath` is untouched and still guards every
    request.
  - **Failing closed:** `decodePath` refuses a malformed escape and every empty, `.` or `..` segment
    (now also a backslash or control character), for raw URLs and local media alike; the form's three
    checks are one rule, no looser for any of the three; `forgetRepo` keeps a repo's media and memos
    when a remaining entry names the repo in any case.
  - **Injection:** ids and media keys keep their layout, each part percent-encoded (`store.test.ts`'s
    S3 tests pin it), so no two inputs share a key.
  - **Logging:** none added.

  Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Grep the docs for every name this task renamed or removed (`hasMedia`, `rawPrefix` from the barrel, `mediaKey(null`, `repoPrefix` in `location.ts`, `repoPath`, `encodeSegments`, `forgetSkipped(owner, repo)`), and for "not yet", "planned", "unverified" where it touched.

  Forward: Task 8 keys the "mine" answer with `repoKey`; Task 8a's Remove and refresh use `entryKey`,
  `covers`, `deckId`, `deckPathOf`, `repoPrefix`, `mediaKey`, `sameRepo` and (since the close)
  `isRepoMedia`; Task 9 builds log keys with `repoKey`, `sameRepo`, `entryKey`, `deckId` and
  `localDeckId`, and adds `fileKey`; Task 9a takes `deckPathOf`; Task 13 takes `sameRepo`; Task 14
  takes `repoName` and `deckPathOf` from `src/github`; Phase 7's Task 4 quotes
  `defaultBranch` with `repoApiPath(ref)`, and its tasks build API paths with `repoApiPath`,
  `encodePath` and `repoKey`; Phases 3–5 use `localMediaKey`, and Phase 6 `entryKey` (all sent to
  their forward look). Check each listing still matches what was built.

  Docs: `docs/architecture.md`: `src/github` lists `ref.ts`'s names; `src/store`'s `mediaKey` moves
  there with `localMediaKey`, `putMedia` gives the Blob back, and `hasMedia` goes.

  Carried here from Phase 1's per-task Minors, on files this task touches (fix now if cheap, else the phase-end list): Task 22's "skipped-file memos carry no parser version, so a file a later parser accepts stays hidden until it changes" (`src/store/skipped.ts`); Task 10's spec Minor "holdMedia has no test of its own" and Task 15's "M4's in-flight dedupe and blob-by-sha helper" (`deckMedia.ts`; the dedupe was built in Phase 1's step 1); Task 15's Standards M1–M3, M5–M8, M10, M11 (`task-15-review-standards.md`; `deckMedia.ts` here, `SideValue.tsx` in Task 0b); Task 22's "a bundled deck's relative media points at nothing served; no bundled deck has media yet" (`builtin.ts`); Task 13's "test that a %2F slashed branch passes, and check the real API accepts it" (`repo.ts`; the real-API half is Phase 7's `make verify-github`).

  Close, in its own commit: tick this task's boxes, set **Now** to the next task, add any "Built differently" note and "Ruling:" lines, put deferred findings on the phase-end list, fill this task's scenarios in the spec's Phase and task column and set their status to `built`. The message:

  ```text
  docs(plan): 🤖 close Task 0a: One home for repo ids, keys and paths

  Drift: <how the build departed from the plan, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 1
  Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 0a
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then the ledger line `Task 0a: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) in `.superpowers/sdd/2026-11-30-flashcards-phase-2/progress.md`. CI: the task is closed once a run on its closing commit, or a later one on the branch, is green; a red run reopens it (`docs(plan): 🤖 reopen Task 0a: CI red`).

***

> **Re-review (after Task 0a's close, 2026-12-02):** the scoped Tier 1 re-review of 21288f0..961d5f3 found all 16 findings addressed (standards M2 and spec Minor 2 in part, the rest of their tests on the phase-end list), no new Critical or Important; the security checklist fine (logging not applicable). The close ran before this re-review, out of order; its `Rounds:` line says "no re-review yet". Two Minors outside the fix diff go to the phase-end list (O1, O2).

### Task 0b: Phase 1's cleanup Minors: required flags, the report without decks, values in src/format, the barrels

> **Built differently (Task 0b, commits 363a4cd, 1044919, 7b232fb):** the listing stays as planned. The
> build ran `git mv` before the test edits, so the RED came from `make lint` (TS2305, TS2532, TS2741),
> not from `values.test.ts`'s failed import. The Library's lines were indented differently from the
> quotes, so its edits were adapted. The reviews added two fixes: `docs/architecture.md`'s diagram
> gained `REN --> FMT` and `STU --> FMT`, and `getDeck` and `listDecks` read a deck stored without
> `flagged` as `[]` (Standards M1).

> **Forward (Phase 2 start):** cut from the old Task 0 by the start council's simplicity 1: the
> end council's Minors that no id or path needs, reviewed apart from `ref.ts`. It touches nothing in
> `src/github/` and not the sanitising (in `src/render/markdown.ts` only the line that imports
> `resolveUrl` changes), so Tier 2. Its edits quote the files as Task 0a leaves them.

**Tier:** 2 · **Scenarios:** S05 and S57 (the Library's flags, now always stored) · **Council:** end
council simplicity 4, 5, 6, 7, 11; wave 4a's Minor (each entry's last report kept at module scope)

Listing run: 2026-12-02, at Phase 2's start: these edits were the old Task 0's steps 6–10, green
there (`listing-run.md`). Cut out as written here, they ran in a scratch copy after Task 0a: step 2's
failures as quoted (the `values.test.ts` import, then `make lint`'s four errors); after step 3 the
suite 442 of 442, `tsc --noEmit` and ESLint clean. The browser tests ran after Task 0c, 15 of 15.

Six Minors the end council sent to Phase 2, all mechanical, in one green step:
- `LoadedDeck.flagged` is required, and the Library's fallback that checked an old deck again goes
  (simplicity 4): no build before this one shipped a deck without it;
- a refresh's report keeps no decks (simplicity 5): only tests read them, and each entry's last
  report kept a copy of every deck at module scope (wave 4a's Minor); the tests read the store,
  which is what the Library shows;
- `src/render/classify.ts` moves to `src/format/values.ts`, as the spec's *Code layout* gives
  `src/format` "values" (simplicity 6);
- the barrels export only what crosses a module, with one `studySides` (simplicity 7);
- the Library's two deck lists are one, and StudyPage uses `usePractice`'s `itemId` (simplicity 11).

**Files:**
- Move: `src/render/classify.ts` → `src/format/values.ts`, `src/render/classify.test.ts` →
  `src/format/values.test.ts`
- Modify: `src/render/markdown.ts` (its import only), `src/render/SideValue.tsx`,
  `src/render/deckMedia.ts`, `src/render/index.ts`, `src/format/index.ts`, `src/format/settings.ts`,
  `src/format/validate.ts`, `src/study/typing.ts`, `src/store/types.ts`, `src/ui/library/refresh.ts`,
  `src/ui/library/LibraryPage.tsx`, `src/ui/study/usePractice.ts`, `src/ui/study/StudyPage.tsx`
- Test (changed): `src/recipes.test.ts`, `src/ui/library/refresh.test.ts`,
  `src/ui/library/refreshes.test.ts`, and the `LoadedDeck` fixtures in `src/store/store.test.ts`,
  `src/study/practice.test.ts`, `src/ui/study/StudyPage.test.tsx`, `src/ui/AppData.test.tsx`,
  `src/ui/start.test.tsx`, `src/render/render.test.tsx`, `e2e/containment.spec.ts`

**Interfaces:**
- Consumes: Task 0a's files as it leaves them; Phase 1's `LoadedDeck`, `RefreshReport`,
  `studiedSides` and `studySides`, the barrels, the Library's `DeckList` and `Flags`, `usePractice`'s
  `itemId`.
- Produces (Tasks 8a, 9, 13 and 14 and Phases 3–6 use these):
  - `LoadedDeck.flagged: Issue[]`, required.
  - `RefreshReport` is `{ skipped; fetched; limited?; truncated }`.
  - `src/format` exports `classifyValue`, `mediaRefs`, `resolveUrl`, `valueBody`, `ValueKind` (from
    `values.ts`), and no longer `readBlocks`, `writeBlocks`, `readTable`, `writeTable`,
    `DECK_EXTENSIONS`, `defaultDirections`, `KEY_JOINER`, `normalValue`, `parseDirections`,
    `parseKey`; `studySides(deck: { settings })` is the one, from `./settings`, re-exported by
    `./validate`.
  - `src/render` no longer exports `fetchDeckMedia`, `displayUrl`, `deckMediaRef`,
    `LOCAL_MEDIA_ROOT`, `loadVoices`, `pickVoice`, `whenVoicesReady`, `drawSmiles` or classify's
    names.
  - `itemId` is exported from `usePractice.ts`; the Library's `DeckList` takes `onRemove?`.

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [x] **Step 1: Write the failing tests.** The classify tests move with their file (the spec's *Code layout* gives `src/format` "values"; simplicity 6): `git mv src/render/classify.test.ts src/format/values.test.ts`,

  then in it replace `import { classifyValue, mediaRefs, resolveUrl, valueBody } from './classify';` with `import { classifyValue, mediaRefs, resolveUrl, valueBody } from './values';`. In `src/recipes.test.ts`, replace

  ```ts
  import { parseDeck, studySides, validateDeck, type Deck } from './format';
  import { classifyValue, valueBody } from './render/classify';
  ```

  with

  ```ts
  import { classifyValue, parseDeck, studySides, validateDeck, valueBody, type Deck } from './format';
  ```

  In `src/ui/library/refresh.test.ts` (the report no longer carries the decks: each check reads the store, which is what the Library shows; simplicity 5), replace each line on the left with the one on the right (the one at `report.decks.map((loaded) => loaded.path)).toEqual(['a.txt'])` occurs twice; replace both):

  | Replace | With |
  |---|---|
  | `    expect(report.decks.map((loaded) => [loaded.id, loaded.deck.settings.deck])).toEqual([['learner/chinese@main:hsk1/chapter-1.txt', 'Chapter 1']]);` | `    expect((await listDecks()).map((loaded) => [loaded.id, loaded.deck.settings.deck])).toEqual([['learner/chinese@main:hsk1/chapter-1.txt', 'Chapter 1']]);` |
  | `    expect(report.decks.map((loaded) => loaded.path)).toEqual(['words.txt']);` | `    expect((await listDecks()).map((loaded) => loaded.path)).toEqual(['words.txt']);` |
  | `    expect((await refreshRepo({ owner: 'learner', repo: 'huge', folder: 'none' })).decks).toEqual([]);` | `    expect((await refreshRepo({ owner: 'learner', repo: 'huge', folder: 'none' })).fetched).toBe(0);` |
  | `    expect(second.decks.map((loaded) => loaded.path)).toEqual(['z.txt']);` | `    expect((await listDecks()).map((loaded) => loaded.path)).toEqual(['z.txt']);` |
  | `    const report = await refreshRepo({ owner: 'learner', repo: 'lots' });` | `    await refreshRepo({ owner: 'learner', repo: 'lots' });` |
  | `    expect(Object.keys(report.decks[0].media ?? {})).toHaveLength(100);` | `    expect(Object.keys((await listDecks())[0].media ?? {})).toHaveLength(100);` |
  | `    expect(report.decks).toEqual([]);` | `    expect(await listDecks()).toEqual([]);` |
  | `    expect(report.decks.map((loaded) => loaded.path)).toEqual(['a.txt', 'z.txt']);` | `    expect((await listDecks()).map((loaded) => loaded.path)).toEqual(['a.txt', 'z.txt']);` |
  | `    expect(report.decks.map((loaded) => loaded.deck.cards[0].values.B)).toEqual(['y']);` | `    expect((await listDecks()).map((loaded) => loaded.deck.cards[0].values.B)).toEqual(['y']);` |

  and both `    expect(report.decks.map((loaded) => loaded.path)).toEqual(['a.txt']);` with `    expect((await listDecks()).map((loaded) => loaded.path)).toEqual(['a.txt']);`; then these two blocks: replace

  ```ts
      const report = await refreshRepo({ owner: 'learner', repo: 'dupes' });
      expect(report.decks).toHaveLength(1);
      expect(validateDeck(report.decks[0].deck).map((issue) => issue.message)).toEqual(['Card 2 repeats the key "行" of card 1.']);
      // S05: the deck keeps the flag with its line in the file, for the Library to show.
      expect((await getDeck(report.decks[0].id))?.flagged?.map((issue) => issue.message)).toEqual(['Line 4: Card 2 repeats the key "行" of card 1.']);
  ```

  with

  ```ts
      await refreshRepo({ owner: 'learner', repo: 'dupes' });
      const stored = await listDecks();
      expect(stored).toHaveLength(1);
      expect(validateDeck(stored[0].deck).map((issue) => issue.message)).toEqual(['Card 2 repeats the key "行" of card 1.']);
      // S05: the deck keeps the flag with its line in the file, for the Library to show.
      expect((await getDeck(stored[0].id))?.flagged.map((issue) => issue.message)).toEqual(['Line 4: Card 2 repeats the key "行" of card 1.']);
  ```

  and

  ```ts
      const report = await refreshRepo({ owner: 'learner', repo: 'shared', folder: 'hsk1' });
      expect(report.decks.map((loaded) => loaded.path)).toEqual(['hsk1/a.txt']);
      expect(report.decks[0].media).toEqual({ 'shared/x.svg': fake.sha('learner', 'shared', 'shared/x.svg') });
  ```

  with

  ```ts
      await refreshRepo({ owner: 'learner', repo: 'shared', folder: 'hsk1' });
      const stored = await listDecks();
      expect(stored.map((loaded) => loaded.path)).toEqual(['hsk1/a.txt']);
      expect(stored[0].media).toEqual({ 'shared/x.svg': fake.sha('learner', 'shared', 'shared/x.svg') });
  ```

  In `src/ui/library/refreshes.test.ts`, replace

  ```ts
  const REPORT: RefreshReport = { decks: [], skipped: [], fetched: 1, truncated: false };
  ```

  with

  ```ts
  const REPORT: RefreshReport = { skipped: [], fetched: 1, truncated: false };
  ```

  Every `LoadedDeck` a test builds now says what was flagged (simplicity 4): in each line on the left, the right adds `flagged`:

  | File | Replace | With |
  |---|---|---|
  | `src/study/practice.test.ts` | ``   return { id, repo: null, path: `${id}.txt`, url: `https://example.org/${id}.txt`, sha: null, deck, fetchedAt: '2026-11-30T00:00:00Z' }; `` | ``   return { id, repo: null, path: `${id}.txt`, url: `https://example.org/${id}.txt`, sha: null, deck, flagged: [], fetchedAt: '2026-11-30T00:00:00Z' }; `` |
  | `src/ui/study/StudyPage.test.tsx` | ``   return { id, repo: null, path: fileName, url: `https://example.org/${fileName}`, sha: null, deck: result.deck, fetchedAt: '2026-11-30T00:00:00Z' }; `` | ``   return { id, repo: null, path: fileName, url: `https://example.org/${fileName}`, sha: null, deck: result.deck, flagged: result.flagged, fetchedAt: '2026-11-30T00:00:00Z' }; `` |
  | `src/ui/AppData.test.tsx` | `    await putDeck({ id: 'local:mine.txt', repo: null, path: 'mine.txt', url: 'https://local.invalid/mine.txt', sha: null, deck: read.deck, fetchedAt: '2026-12-01T00:00:00.000Z' });` | `    await putDeck({ id: 'local:mine.txt', repo: null, path: 'mine.txt', url: 'https://local.invalid/mine.txt', sha: null, deck: read.deck, flagged: read.flagged, fetchedAt: '2026-12-01T00:00:00.000Z' });` |
  | `src/ui/start.test.tsx` | `      decks.settle([{ id: 'local:mine.txt', repo: null, path: 'mine.txt', url: 'https://local.invalid/mine.txt', sha: null, deck: read.deck, fetchedAt: '2026-12-01T00:00:00.000Z' }]);` | `      decks.settle([{ id: 'local:mine.txt', repo: null, path: 'mine.txt', url: 'https://local.invalid/mine.txt', sha: null, deck: read.deck, flagged: read.flagged, fetchedAt: '2026-12-01T00:00:00.000Z' }]);` |
  | `e2e/containment.spec.ts` | `  const loaded = { id: 'attack', repo: null, path: 'attack.txt', url: 'https://example.org/attack.txt', sha: null, deck: parsed.deck, fetchedAt: '2026-11-30T00:00:00Z' };` | `  const loaded = { id: 'attack', repo: null, path: 'attack.txt', url: 'https://example.org/attack.txt', sha: null, deck: parsed.deck, flagged: parsed.flagged, fetchedAt: '2026-11-30T00:00:00Z' };` |

  Two more decks get `flagged: [],` on a line of its own above `fetchedAt`: in `src/store/store.test.ts` (the deck it builds), replace

  ```ts
    fetchedAt: '2026-11-30T12:00:00.000Z',
  ```

  with

  ```ts
    flagged: [],
    fetchedAt: '2026-11-30T12:00:00.000Z',
  ```

  and in `src/render/render.test.tsx` (the deck at the top), replace

  ```tsx
    fetchedAt: '2026-11-30T00:00:00Z',
  ```

  with

  ```tsx
    flagged: [],
    fetchedAt: '2026-11-30T00:00:00Z',
  ```

- [x] **Step 2: Run them; watch them fail.** `make test ARGS=src/format/values.test.ts`. Expected:
  FAIL, `Error: Failed to resolve import "./values" from "src/format/values.test.ts". Does the file
  exist?`, until the next step moves the module. Then `make lint`: FAIL, with
  `src/recipes.test.ts(6,10): error TS2305: Module '"./format"' has no exported member
  'classifyValue'.` (and `'valueBody'`), `src/ui/library/refresh.test.ts(78,12): error TS2532: Object
  is possibly 'undefined'.` (`flagged` is optional yet) and `src/ui/library/refreshes.test.ts(8,7):
  error TS2741: Property 'decks' is missing in type …`. The other edits pass on the old code too.
- [x] **Step 3: Write the code.** The module's file moves first: `git mv src/render/classify.ts src/format/values.ts` (its content is unchanged: it was pure). Its importers:

  | File | Replace | With |
  |---|---|---|
  | `src/render/markdown.ts` | `import { resolveUrl } from './classify';` | `import { resolveUrl } from '../format';` |
  | `src/render/SideValue.tsx` | `import { classifyValue, resolveUrl, valueBody } from './classify';` | `import { classifyValue, resolveUrl, valueBody } from '../format';` |
  | `src/study/typing.ts` | `import { classifyValue } from '../render/classify';` | `import { classifyValue } from '../format';` |

  In `src/render/deckMedia.ts`, replace its imports, as Task 0a left them,

  ```ts
  import { decodePath, encodePath, FileTooLargeError, localMediaKey, mediaKey, NotFoundError, readBytes, repoPathFromRawUrl } from '../github';
  import { getMedia, MediaTypeError, putMedia, type LoadedDeck } from '../store';
  import { resolveUrl } from './classify';
  ```

  with

  ```ts
  import { resolveUrl } from '../format';
  import { decodePath, encodePath, FileTooLargeError, localMediaKey, mediaKey, NotFoundError, readBytes, repoPathFromRawUrl } from '../github';
  import { getMedia, MediaTypeError, putMedia, type LoadedDeck } from '../store';
  ```

  In `src/ui/library/refresh.ts`, replace `import { formatOf, parseDeck, type Deck } from '../../format';` with `import { formatOf, mediaRefs, parseDeck, resolveUrl, type Deck } from '../../format';`,

  delete

  ```ts
  import { mediaRefs, resolveUrl } from '../../render/classify';
  ```

  and replace

  ```ts
  import { forgetMedia, forgetSkipped, getSkipped, listDecks, putDeck, removeDeck, saveSkipped, type LoadedDeck } from '../../store';
  ```

  with

  ```ts
  import { forgetMedia, forgetSkipped, getSkipped, listDecks, putDeck, removeDeck, saveSkipped } from '../../store';
  ```

  The report keeps no decks, which only tests read and each entry's last report held at module scope (simplicity 5, wave 4a's Minor): replace

  ```ts
  export interface RefreshReport {
    decks: LoadedDeck[];
    skipped: SkippedFile[];
  ```

  with

  ```ts
  /** What a refresh did, for the Library to say. The decks it read are in the store, which is what the Library shows (simplicity 5). */
  export interface RefreshReport {
    skipped: SkippedFile[];
  ```

  then `  const report: RefreshReport = { decks: [], skipped: [], fetched: 0, truncated };` with `  const report: RefreshReport = { skipped: [], fetched: 0, truncated };`;

  delete each of the four lines `        if (loaded) report.decks.push(loaded);` (eight spaces before it), then the one line `      if (loaded) report.decks.push(loaded);` (six spaces, in the size check) and the line `          for (const rest of [loaded, ...stored.values()]) if (rest) report.decks.push(rest);` (where the rate limit stops the refresh);

  then replace

  ```ts
        loaded = { ...loaded, media };
        stopIfAborted();
        await putDeck(loaded);
      }
      report.decks.push(loaded);
  ```

  with

  ```ts
        stopIfAborted();
        await putDeck({ ...loaded, media });
      }
  ```

  The barrels export what other modules use, now or in a written plan, and the rest is imported from its own file (simplicity 7). In `src/render/index.ts`, replace

  ```ts
  // needs a DOM: pure code (src/convert) imports src/render/classify directly.
  export type { ValueKind } from './classify';
  export { classifyValue, mediaRefs, resolveUrl, valueBody } from './classify';
  export { deckMediaRef, displayUrl, fetchDeckMedia, getDeckMedia, LOCAL_MEDIA_ROOT, localDeckUrl, type DeckMediaRef } from './deckMedia';
  ```

  with

  ```ts
  // needs a DOM; what kind a value is, and where its URLs point, is src/format's (values.ts), for
  // code without one. The barrel exports what other modules use (simplicity 7).
  export { getDeckMedia, localDeckUrl, type DeckMediaRef } from './deckMedia';
  ```

  and

  ```ts
  export { loadVoices, pickVoice, speak, whenVoicesReady, type SpeakResult } from './speech';
  export { drawSmiles } from './smiles';
  ```

  with

  ```ts
  export { speak, type SpeakResult } from './speech';
  ```

  In `src/format/index.ts`, replace

  ```ts
  // src/format: both deck formats. Pure: no DOM, no network.
  ```

  with

  ```ts
  // src/format: both deck formats, and what kind each value is. Pure: no DOM, no network. The barrel
  // exports what other modules use, now or in a written plan (simplicity 7); the rest is imported
  // from its own file.
  ```

  and

  ```ts
  export { checkRead, DECK_EXTENSIONS, formatOf, parseDeck, readDeck, readsBack, writeDeck } from './deck';
  export { readBlocks, writeBlocks } from './blocks';
  export { deckFromRows, isHeaderLine, newTableLayout, readRows, readTable, writeTable } from './table';
  export { cardKey, studySides, validateDeck } from './validate';
  export { defaultDirections, formatDirection, KEY_JOINER, nameFromFile, normalValue, parseDirections, parseKey } from './settings';
  ```

  with

  ```ts
  export { checkRead, formatOf, parseDeck, readDeck, readsBack, writeDeck } from './deck';
  export { deckFromRows, isHeaderLine, newTableLayout, readRows } from './table';
  export { cardKey, studySides, validateDeck } from './validate';
  export { formatDirection, nameFromFile } from './settings';
  export { classifyValue, mediaRefs, resolveUrl, valueBody, type ValueKind } from './values';
  ```

  One `studySides` (simplicity 7). In `src/format/settings.ts`, replace

  ```ts
  /** The side names that are studied: every side but the tags side. */
  export function studiedSides(settings: Pick<DeckSettings, 'sides' | 'tags'>): string[] {
    return settings.sides.filter((side) => side !== settings.tags);
  }
  ```

  with

  ```ts
  /** The sides that are studied: every side but the tags side. Takes a deck, or anything with its settings. */
  export function studySides(deck: { settings: Pick<DeckSettings, 'sides' | 'tags'> }): string[] {
    return deck.settings.sides.filter((side) => side !== deck.settings.tags);
  }
  ```

  and `  const [first, ...rest] = studiedSides(settings);` with `  const [first, ...rest] = studySides({ settings });`. In `src/format/validate.ts`, replace

  ```ts
  import { formatDirection, KEY_JOINER, SIDE_NAME_FORBIDDEN, SIDE_NAME_FORBIDDEN_START, studiedSides } from './settings';
  import type { Card, Deck, Issue } from './types';

  /** The sides that are studied: settings.sides without the tags side. */
  export function studySides(deck: Deck): string[] {
    return studiedSides(deck.settings);
  }
  ```

  with

  ```ts
  import { formatDirection, KEY_JOINER, SIDE_NAME_FORBIDDEN, SIDE_NAME_FORBIDDEN_START, studySides } from './settings';
  import type { Card, Deck, Issue } from './types';

  // The one studySides lives in ./settings; the barrel and the editor (Phase 5) import it from here.
  export { studySides };
  ```

  and `  const studied = studiedSides(settings);` with `  const studied = studySides({ settings });`.

  Every stored deck says what was flagged (simplicity 4): no build before this one shipped a deck without it. In `src/store/types.ts`, replace

  ```ts
    /**
     * What parseDeck flagged when the file was read (an empty or repeated key, two directions with one
     * start), each message starting "Line N:", for the Library to show. Absent on a deck kept before
     * flags were stored: the Library then checks the deck again, without lines.
     */
    flagged?: Issue[];
  ```

  with

  ```ts
    /**
     * What parseDeck flagged when the file was read (an empty or repeated key, two directions with one
     * start), each message starting "Line N:", for the Library to show; empty when nothing was. No
     * build before this one shipped a deck without it (simplicity 4).
     */
    flagged: Issue[];
  ```

  In `src/ui/library/LibraryPage.tsx`, the flags' fallback goes, and the Library's two deck lists are one (simplicity 4, 11): replace

  `import { isHeaderLine, nameFromFile, parseDeck, validateDeck } from '../../format';` with `import { isHeaderLine, nameFromFile, parseDeck } from '../../format';`;

  then

  ```tsx
    // A deck kept before its flags were stored is checked again, without lines.
    const flagged = loaded.flagged ?? validateDeck(loaded.deck).filter((issue) => issue.flag);
    if (flagged.length === 0) return null;
    return (
      <ul className="flagged">
        {flagged.map((issue) => (
  ```

  with

  ```tsx
    if (loaded.flagged.length === 0) return null;
    return (
      <ul className="flagged">
        {loaded.flagged.map((issue) => (
  ```

  then

  ```tsx
  function DeckList({ decks }: { decks: LoadedDeck[] }) {
    if (decks.length === 0) return <p className="note">No decks yet.</p>;
    return (
      <ul>
        {decks.map((loaded) => (
          <li key={loaded.id}>
            <a href={href(`/study?deck=${encodeURIComponent(loaded.id)}`)}>{loaded.deck.settings.deck}</a>
            <span className="note">{` · ${loaded.deck.cards.length} cards · ${loaded.path}`}</span>
            <Flags loaded={loaded} />
  ```

  with

  ```tsx
  /** Decks, each linked to Study; with `onRemove`, each has a Remove button (the decks on this device; simplicity 11). */
  function DeckList({ decks, onRemove }: { decks: LoadedDeck[]; onRemove?(loaded: LoadedDeck): void }) {
    if (decks.length === 0) return <p className="note">No decks yet.</p>;
    return (
      <ul>
        {decks.map((loaded) => (
          <li key={loaded.id}>
            <a href={href(`/study?deck=${encodeURIComponent(loaded.id)}`)}>{loaded.deck.settings.deck}</a>
            <span className="note">{` · ${loaded.deck.cards.length} cards · ${loaded.path}`}</span>
            {onRemove && (
              <>
                {' '}
                <button type="button" className="btn small" onClick={() => onRemove(loaded)}>
                  Remove
                </button>
              </>
            )}
            <Flags loaded={loaded} />
  ```

  and the "On this device" list,

  ```tsx
            <ul>
              {local.map((loaded) => (
                <li key={loaded.id}>
                  <a href={href(`/study?deck=${encodeURIComponent(loaded.id)}`)}>{loaded.deck.settings.deck}</a>
                  <span className="note">{` · ${loaded.deck.cards.length} cards · ${loaded.path} `}</span>
                  <button type="button" className="btn small" onClick={() => void removeDeck(loaded.id).then(reloadDecks)}>
                    Remove
                  </button>
                  <Flags loaded={loaded} />
                </li>
              ))}
            </ul>
  ```

  with

  ```tsx
            <DeckList decks={local} onRemove={(loaded) => void removeDeck(loaded.id).then(reloadDecks)} />
  ```

  StudyPage uses `usePractice`'s `itemId` rather than a copy (simplicity 11). In `src/ui/study/usePractice.ts`, replace

  ```ts
  const itemId = (item: StudyItem) => `${item.deckId}␟${item.cardIndex}`;
  ```

  with

  ```ts
  /** A card's place in a session, the same for the copy an Again adds (simplicity 11: StudyPage uses it too). */
  export const itemId = (item: StudyItem) => `${item.deckId}␟${item.cardIndex}`;
  ```

  In `src/ui/study/StudyPage.tsx`, replace `import { usePractice } from './usePractice';` with `import { itemId, usePractice } from './usePractice';`, and

  ```tsx
            again={state.againIds.includes(`${item.deckId}␟${item.cardIndex}`)}
  ```

  with

  ```tsx
            again={state.againIds.includes(itemId(item))}
  ```

- [x] **Step 4: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC` and `America/New_York`, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests. Then `grep -rn "studiedSides\|render/classify\|from './classify'\|report\.decks" src e2e` should find nothing; fix any comment it finds.
- [x] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  refactor: 🤖 flags always kept, no decks in a refresh's report, values in src/format, slimmer barrels

  Every stored deck says what was flagged, so the Library's fallback goes (simplicity 4). A
  refresh's report keeps no decks, which only tests read and each entry's last report held at
  module scope (simplicity 5, wave 4a's Minor). src/render/classify.ts is src/format/values.ts, as
  the spec's layout gives src/format values (simplicity 6). The barrels export only what crosses a
  module, with one studySides (simplicity 7). The Library's two deck lists are one, and StudyPage
  uses usePractice's itemId (simplicity 11).

  New test failed first with: Error: Failed to resolve import "./values" from
  "src/format/values.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 0b
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add src/format/values.ts src/format/values.test.ts src/render/markdown.ts src/render/SideValue.tsx src/render/deckMedia.ts src/render/index.ts src/format/index.ts src/format/settings.ts src/format/validate.ts src/study/typing.ts src/store/types.ts src/ui/library/refresh.ts src/ui/library/LibraryPage.tsx src/ui/study/usePractice.ts src/ui/study/StudyPage.tsx src/recipes.test.ts src/ui/library/refresh.test.ts src/ui/library/refreshes.test.ts src/store/store.test.ts src/study/practice.test.ts src/ui/study/StudyPage.test.tsx src/ui/AppData.test.tsx src/ui/start.test.tsx src/render/render.test.tsx e2e/containment.spec.ts` (the moves' old paths are staged by `git mv`), `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [x] **Step 6: Review, look forward, close.**

  Tier 2: Matt Pocock's `code-review` from `TASK_BASE`, its two axes in two subagents, given this task, the end council's simplicity findings 4, 5, 6, 7 and 11 (`docs/superpowers/plans/2026-11-30-flashcards-phase-1-end-council.md`), its scenario rows and the spec; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Say at dispatch: "Tier 2; two-axis code-review."

  Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Grep the docs for every name this task renamed or removed (`studiedSides`, `src/render/classify`, `RefreshReport.decks`, and every name the two barrels no longer export), and for "not yet", "planned", "unverified" where it touched.

  Forward: Task 8a's `refresh.ts` and `LibraryPage.tsx` edits quote these files as this task leaves
  them; every later test's `LoadedDeck` says what was flagged; Phases 3–5 import the value names
  (`classifyValue`, `mediaRefs`, `resolveUrl`, `valueBody`) from `src/format`, not
  `src/render/classify`, and anything the barrels dropped from its own file (sent to their forward
  look). Check each listing.

  Docs: `docs/architecture.md`: `src/format` gains `values.ts`'s names (and `src/render` loses
  `classify.ts`'s); `LoadedDeck.flagged` required; `RefreshReport` without `decks`.

  Carried here from Phase 1's per-task Minors, on files this task touches (fix now if cheap, else the phase-end list): Task 22's "non-deck-extension files aren't listed as skipped; a truncated refresh's report omits stored decks not in the partial list" (`refresh.ts`; the second half goes with `RefreshReport.decks`); Task 23's "Remove on 'On this device' has no failure path" (`LibraryPage.tsx`, now `DeckList`'s `onRemove`); Task 9's spec Minors "mediaRefs misses 'title'/(title) image forms and URLs containing )" and "HTML_SRC matches data-src", and its Standards M3–M6 (`task-9-review-standards.md`; now `src/format/values.ts`), with wave 4b's "classify.test.ts's 'stays fast on a value built to make a regex backtrack' is still wall-clock" (now `values.test.ts`); Task 15's Standards Minors that fall in `SideValue.tsx`; Task 4's "validateDeck is long" (`validate.ts`); wave 4b's concern 1, "a pasted plain CSV whose quoted cell starts with a fenced code block on its own line reads from that block" (`LibraryPage.tsx`'s `fencedDeck`).

  Close, in its own commit: tick this task's boxes, set **Now** to the next task, add any "Built differently" note and "Ruling:" lines, put deferred findings on the phase-end list, fill this task's scenarios in the spec's Phase and task column and set their status to `built`. The message:

  ```text
  docs(plan): 🤖 close Task 0b: Phase 1's cleanup Minors: required flags, the report without decks, values in src/format, the barrels

  Drift: <how the build departed from the plan, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 2
  Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 0b
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then the ledger line `Task 0b: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) in `.superpowers/sdd/2026-11-30-flashcards-phase-2/progress.md`. CI: the task is closed once a run on its closing commit, or a later one on the branch, is green; a red run reopens it (`docs(plan): 🤖 reopen Task 0b: CI red`).

***

### Task 0c: Deck HTML keeps only the classes the app draws with

> **Ledger note** (review): the automated security review on the commit hook flagged fix item 3's `NOTICE_ROLE` blocklist as incomplete (log, marquee and timer roles, `<output>`, `aria-atomic`, `aria-relevant`). Valid; it went to the fix round as an added commit, and the scoped re-review checked it (no live region left in Chromium's accessibility tree). The re-review was clean and the phase stood at the Tier 1 cap, so an `aria-roledescription` one-liner and doc one-liners were made directly before the close.

> **Forward (Phase 2 start):** the old Task 0's steps 16–20, cut out by the start council's
> simplicity 1 so the sanitiser change has a review of its own. It still lands before sign-in, which
> is now Phase 7's.

**Tier:** 1 · **Scenarios:** S07 (deck HTML keeps only the classes the app draws with) · **Council:**
end council security F5

Tier 1: it changes the sanitising in `src/render/` (AGENTS.md).

Listing run: 2026-12-02, at Phase 2's start: the old Task 0's steps 16–20, green there
(`listing-run.md`). Run again as written here, after Tasks 0a and 0b, in a scratch copy: step 2
failed as quoted (and the second test with `expected 'language-r btn' to be 'language-r'`); then the
suite 444 of 444, again under `TZ=UTC` and `America/New_York`, `tsc --noEmit` and ESLint clean, and
the browser tests 15 of 15. The leak scan didn't run there (it needs this machine's denylist).

A deck could write `class="btn primary"` or `"notice error"` and draw a fake button or banner inside
a card, a step toward a fake "Sign in again" once sign-in exists (phase 1 end council, security F5).
A class now keeps only the names the app's own drawing gives: the highlighter's `hljs…` and a
sub-scope's `name_`, a code block's `language-…`, and a display formula's `math-display`.

**Files:**
- Modify: `src/render/markdown.ts`, `docs/deck-format.md`
- Test: `src/render/sanitize.test.ts`

**Interfaces:**
- Consumes: Phase 1's `renderMarkdown` and its DOMPurify hooks (`purify`), as Task 0b leaves
  `markdown.ts` (its `resolveUrl` from `src/format`).
- Produces: no new name; `renderMarkdown`'s output keeps a `class` only as `hljs`, `hljs-…`, a
  trailing-underscore name, `language-…` or `math-display`.

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [x] **Step 1: Write the failing test.** Add to the end of `src/render/sanitize.test.ts`:

  ```ts
  describe('security F5: deck HTML keeps only the classes the app draws with', () => {
    it("drops a class a deck writes, so a card can't wear the app's buttons or notices", () => {
      const box = render('<a class="btn primary" href="https://example.org/">Sign in again</a> <span class="notice error visually-hidden">Session expired</span>');
      expect(box.querySelector('a')?.getAttribute('class')).toBeNull();
      expect(box.querySelector('span')?.getAttribute('class')).toBeNull();
      expect(box.textContent).toContain('Session expired');
    });

    it("keeps the highlighter's classes, a sub-scope's name_ included, and drops the rest", () => {
      const box = render('```javascript\nclass A extends B {}\n```');
      expect(box.querySelector('code')?.className).toBe('hljs language-javascript');
      expect(box.querySelector('.hljs-keyword')).toBeTruthy();
      expect(box.querySelector('.hljs-title.class_')).toBeTruthy();
      expect(render('<code class="language-r btn">x</code>').querySelector('code')?.className).toBe('language-r');
    });
  });
  ```

  (`markdown.test.ts` already pins a display formula's `div.math-display`.)
- [x] **Step 2: Run it; watch it fail.** `make test ARGS=src/render/sanitize.test.ts`. Expected:
  FAIL, `expected 'btn primary' to be null`, and `expected 'language-r btn' to be 'language-r'`.
- [x] **Step 3: Write the code.** In `src/render/markdown.ts`, replace

  ```ts
  // After DOMPurify has removed every dangerous attribute: resolve each URL attribute against the
  ```

  with

  ```ts
  // A class survives only as a name the app's own drawing gives: the highlighter's hljs, hljs-… and a
  // sub-scope's trailing-underscore name (class_, inherited__), a code block's language-…, and a
  // display formula's math-display. A deck's own class could dress its HTML as the app's buttons or
  // notices inside a card (council security F5).
  const RENDERER_CLASS = /^(hljs(-[\w-]+)?|[a-z]+_+|language-[\w+#.-]+|math-display)$/;
  purify.addHook('uponSanitizeAttribute', (_node, event) => {
    if (event.attrName !== 'class') return;
    const kept = event.attrValue.split(/\s+/).filter((name) => RENDERER_CLASS.test(name));
    if (kept.length === 0) event.keepAttr = false;
    else event.attrValue = kept.join(' ');
  });

  // After DOMPurify has removed every dangerous attribute: resolve each URL attribute against the
  ```

  In `docs/deck-format.md`, replace

  ```markdown
  and `popover` are dropped: a sound plays as Settings' autoplay says.
  ```

  with

  ```markdown
  and `popover` are dropped: a sound plays as Settings' autoplay says. A `class` keeps only the names
  the app's own drawing gives (`hljs…` and `language-…` on code, `math-display` on a formula), so
  deck HTML can't wear the app's buttons or notices.
  ```

- [x] **Step 4: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC` and `America/New_York`, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests.
- [x] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  fix(render): 🤖 deck HTML keeps only the classes the app's own drawing gives

  A deck could write class="btn primary" or "notice error" and draw a fake button or banner
  inside a card, a step toward a fake "Sign in again" once sign-in exists (phase 1 end council,
  security F5). A class now keeps only the highlighter's names, a code block's language-… and a
  display formula's box; deck-format.md says so.

  New test failed first with: expected 'btn primary' to be null

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 0c
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add src/render/markdown.ts src/render/sanitize.test.ts docs/deck-format.md`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [x] **Step 6: Review, look forward, close.**

  Tier 1: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `TASK_BASE`, its two axes (Standards, Spec) in two subagents, given this task, the end council's security F5 (`docs/superpowers/plans/2026-11-30-flashcards-phase-1-end-council.md`), its scenario rows and the spec; plus the security checklist below; at most one re-review (superpowers' `re-review-prompt.md`). Say at dispatch: "Tier 1; two-axis code-review plus the security checklist; one re-review at most."

  Security checklist, one line each in the review and under `Rounds:`:
  - **Secrets:** none handled.
  - **Permissions:** none changed.
  - **Network exposure:** none added; the hook only removes class names, and no URL handling
    changes.
  - **Failing closed:** a class name the pattern doesn't know is dropped, never kept; a class that
    keeps none of the app's names is dropped whole (test).
  - **Injection:** the class filter runs inside DOMPurify's attribute hook, before the value is
    kept; the pattern is anchored at both ends, so a name can't carry another after it.
  - **Logging:** none added.

  Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Grep the docs for every name this task renamed or removed (none), and for "not yet", "planned", "unverified" where it touched.

  Forward: Phase 7's sign-in page (its Task 6) relies on this: a card can't wear the app's buttons
  or notices. Phases 3–4's HTML ⇄ Markdown conversion writes Markdown, which this hook then cleans
  like any deck. Check their listings expect no deck class to survive.

  Docs: done in the step: `docs/deck-format.md`. The spec's *Constraints* line on deck HTML (no
  style attributes) adds the class rule.

  Close, in its own commit: tick this task's boxes, set **Now** to the next task, add any "Built differently" note and "Ruling:" lines, put deferred findings on the phase-end list, fill this task's scenarios in the spec's Phase and task column and set their status to `built`. The message:

  ```text
  docs(plan): 🤖 close Task 0c: Deck HTML keeps only the classes the app draws with

  Drift: <how the build departed from the plan, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 1
  Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 0c
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then the ledger line `Task 0c: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) in `.superpowers/sdd/2026-11-30-flashcards-phase-2/progress.md`. CI: the task is closed once a run on its closing commit, or a later one on the branch, is green; a red run reopens it (`docs(plan): 🤖 reopen Task 0c: CI red`).

***

### Task 1: The shared GitHub fake: sign-in, private repos and commits

> **Moved to Phase 7** as its Task 2, in `docs/superpowers/plans/2026-11-30-flashcards-phase-7.md`
> (Phase 2 Q&A item 3: Dan moved all token work to the very end). It has no boxes and no closing
> commit in Phase 2, and a resumed session skips it. Nothing in Phase 2 consumes it. Phase 2's tests
> run against Phase 1's read-only fake (`requests`, `answer`, `setFile`, `sha`, `file`).

***

### Task 2: The memory-only token, sent only to api.github.com

> **Moved to Phase 7** as its Task 3, in `docs/superpowers/plans/2026-11-30-flashcards-phase-7.md`
> (Phase 2 Q&A item 3: Dan moved all token work to the very end). It has no boxes and no closing
> commit in Phase 2, and a resumed session skips it. Nothing in Phase 2 consumes it. Phase 2 makes
> no request with a token, and Phase 1's `request()` stays as it is.

***

### Task 3: Private repos, write access, and whether a repo is public

> **Moved to Phase 7** as its Task 4, in `docs/superpowers/plans/2026-11-30-flashcards-phase-7.md`
> (Phase 2 Q&A item 3: Dan moved all token work to the very end). It has no boxes and no closing
> commit in Phase 2, and a resumed session skips it. Nothing in Phase 2 consumes it. Phase 2 reads
> public repos only; whose log counts is the learner's answer, "This repo's progress is mine" (Task
> 9), with no `canWrite`.

***

### Task 4: Commits through the Git Data API

> **Moved to Phase 7** as its Task 5, in `docs/superpowers/plans/2026-11-30-flashcards-phase-7.md`
> (Phase 2 Q&A item 3: Dan moved all token work to the very end). It has no boxes and no closing
> commit in Phase 2, and a resumed session skips it. Nothing in Phase 2 consumes it. Phase 2 commits
> nothing: progress is saved by export (Task 9a).

***

### Task 5: The sign-in page, Forget token, and private repos in the Library

> **Moved to Phase 7** as its Task 6, in `docs/superpowers/plans/2026-11-30-flashcards-phase-7.md`
> (Phase 2 Q&A item 3: Dan moved all token work to the very end). It has no boxes and no closing
> commit in Phase 2, and a resumed session skips it. Nothing in Phase 2 consumes it. Phase 2 has no
> sign-in; its "Verify at Phase 2's start" checks are Phase 7's Task 1, `make verify-github`, which
> Dan runs.

***

### Task 6: The review log: layout, reading, writing, merging

> **Built differently (Task 6, commits dc0fcdb, a55294f, e8cc845, 87ca48d, e9091af, 95643e1,
> e4c0fb3, dce1024):** the listing stays as planned. The build (dc0fcdb) is the listing, with
> `docs/architecture.md` in the same commit as the contract asks. The Tier 1 reviews changed the reader
> and the writer:
> - **The formula sign** (a55294f; ruling R10): a field whose first character other than white space
>   is `=`, `+`, `-`, `@` or `"` gets the backslash (`FORMULA_START = /^\s*[=+\-@"]/`), since a
>   spreadsheet drops a leading `"` before it looks (LibreOffice ran `"=1+1"`). The reader drops a
>   backslash only at a field's start, where the listing dropped one before `=+-@` anywhere; mid-field,
>   only `\\`, `\t`, `\n` and `\r` are escapes.
> - **Line ends** (e8cc845): `readLog` starts with `src/format`'s own line, so a byte-order mark is
>   dropped and CR alone or CR CR LF read as line breaks.
> - **Times** (87ca48d): parsed part by part and built with `Date.UTC`; a time whose parts don't come
>   back as written (Feb 30, `T24:00`, month 13, `:60`, `9999-12-31T24:00Z`, and the years 0000–0099,
>   which `Date.UTC` reads as 1900–1999) is named, never moved; at most three digits after the seconds.
> - **Directions** (e9091af, dce1024): one with no `>`, or whose prompt is only white space, is named.
> - **Tests** (95643e1): wrong field counts for each event, a `rename-side` with a key, and the doc's
>   example written back as the same text. `log.test.ts` has 18 tests and `merge.test.ts` 5.
> - **Docs** (e4c0fb3 and this close): `docs/deck-format.md`, the spec, the Q&A page and
>   `docs/architecture.md` say all of the above.

> **Forward (Phase 2 start):** rewritten by the re-plan (2026-12-02), against the code as Tasks
> 0a–0c leave it. Added: `readLog`, one pass that gives a log's readable events and its unreadable
> lines together, so Task 9 caches what it can read with the lines it can't, never all or nothing
> (start council reliability 3); a field that starts with `=`, `+`, `-` or `@` is written behind a
> backslash and read back without it, so a log, and every export of one, opens safely in a
> spreadsheet (security 13; a ruling on the Phase 2 Q&A page); a test reads the layout's example
> in `docs/deck-format.md`. The layout's renames bullet says an alias ends when a rename gives the
> old name to another card (reliability 5, with Task 7), and its closing paragraph says what holds
> until sign-in, which comes in Phase 7 (listing run, Task 6). Phase 1's version test moves to
> version 2 (listing run R3), and the close message's tier is 1 (R9). The spec's log bullet already
> names the formula-sign rule (the re-plan put it there with the ruling); this task adds
> `rename-side`, the escapes and the pointer to `docs/deck-format.md`.

**Tier:** 1 (raised from 2 by Phase 1's retro: it stores, merges or deletes a learner's data) · **Scenarios:** S21, S22 (the merge) · **Council:** start council reliability 3 (`readLog`), reliability 5 (the doc's alias rule), security 13 (formula signs)

Listing run: 2026-12-02, at Phase 2's start (`.superpowers/sdd/2026-11-30-flashcards-phase-2/listing-run.md`): as first written, `log.test.ts` 7 of 7 and `merge.test.ts` 5 of 5 once Phase 1's version test was patched (R3). As rewritten here, in a scratch build of the old Task 0 without its Remove steps (what Tasks 0a–0c leave) plus Tasks 6, 7 and 8 as rewritten: `log.test.ts` 10 of 10, `merge.test.ts` 5 of 5 and `spec-examples.test.ts` green at version 2; the whole suite, 488 of 488, again under `TZ=UTC` and `America/New_York`; `tsc --noEmit` and ESLint clean. Not run there: the build and the browser tests.

**Files:**
- Create: `src/progress/types.ts`, `src/progress/log.ts`, `src/progress/index.ts`
- Modify: `docs/deck-format.md` (a Review logs section; version 2),
  `docs/superpowers/specs/2026-11-30-flashcards-design.md` (*Studying and progress*, the log's
  bullet), as AGENTS.md's table asks of a change to the log's layout;
  `src/format/spec-examples.test.ts` (Phase 1's S15 test pins the version; listing run R3)
- Test: `src/progress/log.test.ts`, `src/progress/merge.test.ts`

**Interfaces:**
- Consumes: Phase 1's `Grade` (`src/study/types.ts`), `Issue` (`src/format`).
- Produces:
  - `type LogEvent` exactly as `docs/architecture.md` gives it; **added**
    `type ReviewEvent = Extract<LogEvent, { event: 'review' }>`.
  - `logPath(deckPath: string): string`; `parseLog(text: string): LogEvent[]` (the readable lines,
    times normalised to `toISOString()`); `writeLog(events: LogEvent[]): string` (in the order
    given, a line break after each); `mergeLogs(a: LogEvent[], b: LogEvent[]): LogEvent[]` (union,
    exact duplicates dropped, sorted by time, then by line text, so either device's merge is the
    same file).
  - **Added:** `readLog(text: string): { events: LogEvent[]; problems: Issue[] }` (one pass, line by
    line: the readable events and every line left out, 1-based; Task 9 caches both);
    `logProblems(text: string): Issue[]` (`readLog`'s problems, so nothing writes a log back
    without them); `eventLine(e: LogEvent): string` (one event's line, the identity `mergeLogs` and
    import dedupe by).
  - **The formula-sign rule:** every field written that starts with `=`, `+`, `-` or `@` gets a
    backslash before it, and reading drops a backslash before any of those four, as it does before
    `\`, `t`, `n` and `r`. Task 9a's exports and Phase 7's commits write through `writeLog`, so they
    keep it.

The layout's choices, beyond the spec's words: no header line; `rename` has 4 fields and
`rename-side` 5 (`time`, empty key, `rename-side`, from, to); a typed answer is written only when
there is one; a tab, a line break or a backslash inside a field is escaped (Review Focus 4); a field
a spreadsheet would read as a formula starts with a backslash (security 13). Phase 1's S15 test
reads only fences with `file=`, so the new ```` ```tsv ```` example in `docs/deck-format.md` isn't
read as a deck; this task's own test reads it as a log. It reads the first ```` ```tsv ```` block in
the file, so a later example (Task 9a's progress file) goes after it.

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [x] **Step 1: Write the failing tests.** `src/progress/log.test.ts` (S21):

  ```ts
  import { readFileSync } from 'node:fs';
  import { describe, expect, it } from 'vitest';
  import { logPath, logProblems, parseLog, readLog, writeLog } from './log';
  import type { LogEvent } from './types';

  describe('the review log layout (S21)', () => {
    it('sits beside its deck', () => {
      expect(logPath('hsk1/chapter-3.txt')).toBe('hsk1/chapter-3.reviews.tsv');
      expect(logPath('reactions.md')).toBe('reactions.reviews.tsv');
      expect(logPath('a.b/deck')).toBe('a.b/deck.reviews.tsv');
    });

    it('writes one tab-separated line per event, in the documented columns', () => {
      const events: LogEvent[] = [
        { time: '2026-12-01T09:30:00.000Z', key: '你好', event: 'review', direction: 'Hanzi>English,Pinyin,Audio', grade: 'good' },
        { time: '2026-12-01T09:31:00.000Z', key: '茶', event: 'review', direction: 'English>Hanzi', grade: 'hard', typed: 'Pinyin: cha4' },
        { time: '2026-12-02T10:00:00.000Z', key: '茶', event: 'rename', newKey: '茶叶' },
        { time: '2026-12-02T10:01:00.000Z', key: '', event: 'rename-side', from: 'English', to: 'Meaning' },
      ];
      expect(writeLog(events)).toBe(
        '2026-12-01T09:30:00.000Z\t你好\treview\tHanzi>English,Pinyin,Audio\tgood\n' +
          '2026-12-01T09:31:00.000Z\t茶\treview\tEnglish>Hanzi\thard\tPinyin: cha4\n' +
          '2026-12-02T10:00:00.000Z\t茶\trename\t茶叶\n' +
          '2026-12-02T10:01:00.000Z\t\trename-side\tEnglish\tMeaning\n',
      );
      expect(parseLog(writeLog(events))).toEqual(events);
    });

    it('appending a graded review adds exactly one line', () => {
      const before: LogEvent[] = [
        { time: '2026-12-01T09:30:00.000Z', key: 'a', event: 'review', direction: 'A>B', grade: 'again' },
      ];
      const graded: LogEvent = { time: '2026-12-01T09:32:00.000Z', key: 'b', event: 'review', direction: 'A>B', grade: 'easy' };
      const text = writeLog([...before, graded]);
      expect(text.split('\n').filter((l) => l !== '')).toHaveLength(2);
      expect(text.endsWith('2026-12-01T09:32:00.000Z\tb\treview\tA>B\teasy\n')).toBe(true);
    });

    it('escapes tabs, line breaks and backslashes inside a field, and reads them back', () => {
      const e: LogEvent = { time: '2026-12-01T09:30:00.000Z', key: 'a\tb\nc\\d\re', event: 'review', direction: 'A>B', grade: 'good', typed: 'x\ty' };
      const text = writeLog([e]);
      expect(text).toBe('2026-12-01T09:30:00.000Z\ta\\tb\\nc\\\\d\\re\treview\tA>B\tgood\tx\\ty\n');
      expect(parseLog(text)).toEqual([e]);
    });

    it('reads CRLF line ends and blank lines, and writes times in one form', () => {
      const text = '2026-12-01T09:30:00Z\tk\treview\tA>B\tgood\r\n\r\n';
      expect(parseLog(text)).toEqual([
        { time: '2026-12-01T09:30:00.000Z', key: 'k', event: 'review', direction: 'A>B', grade: 'good' },
      ]);
      expect(logProblems(text)).toEqual([]);
    });

    it('puts a backslash before a field a spreadsheet would read as a formula, and reads it back (start council security 13)', () => {
      const events: LogEvent[] = [
        { time: '2026-12-01T09:30:00.000Z', key: '=SUM(A1:A3)', event: 'review', direction: 'Formula>Meaning', grade: 'good', typed: '@home' },
        { time: '2026-12-01T09:31:00.000Z', key: '-ing', event: 'rename', newKey: '+ing' },
        { time: '2026-12-01T09:32:00.000Z', key: 'a=b', event: 'review', direction: 'A>B', grade: 'easy' },
      ];
      const text = writeLog(events);
      expect(text).toBe(
        '2026-12-01T09:30:00.000Z\t\\=SUM(A1:A3)\treview\tFormula>Meaning\tgood\t\\@home\n' +
          '2026-12-01T09:31:00.000Z\t\\-ing\trename\t\\+ing\n' +
          '2026-12-01T09:32:00.000Z\ta=b\treview\tA>B\teasy\n',
      );
      expect(text.split(/[\t\n]/).some((cell) => /^[=+\-@]/.test(cell))).toBe(false);
      expect(parseLog(text)).toEqual(events);
    });

    it('reads every readable line and names the rest, in one pass (start council reliability 3)', () => {
      const text = '2026-12-01T09:30:00.000Z\tk\treview\tA>B\tgood\nnot a log line\n2026-12-01T09:31:00.000Z\tk\treview\tA>B\tagain\n';
      expect(readLog(text)).toEqual({
        events: [
          { time: '2026-12-01T09:30:00.000Z', key: 'k', event: 'review', direction: 'A>B', grade: 'good' },
          { time: '2026-12-01T09:31:00.000Z', key: 'k', event: 'review', direction: 'A>B', grade: 'again' },
        ],
        problems: [{ line: 2, message: '"not a log line" is not a UTC time like 2026-12-01T09:30:00.000Z.' }],
      });
    });

    it('reads the example in docs/deck-format.md with no problems', () => {
      // Vitest runs from the repo's root folder (make test).
      const example = /^```tsv\n([\s\S]*?)^```$/m.exec(readFileSync('docs/deck-format.md', 'utf8'))?.[1];
      expect(example).toBeDefined();
      const { events, problems } = readLog(example ?? '');
      expect(problems).toEqual([]);
      expect(events.map((e) => (e.event === 'review' ? e.key : e.event))).toEqual(['你好', '茶', '=SUM(A1:A3)', 'rename', 'rename-side']);
    });

    it('leaves out lines it cannot read, and names each one', () => {
      const text = [
        '2026-12-01T09:30:00.000Z\tk\treview\tA>B\tgood',
        'time\tkey\tevent',
        '2026-12-01T09:31:00.000Z\tk\treview\tA>B\tgreat',
        '2026-12-01 09:32\tk\treview\tA>B\tgood',
        '2026-12-01T09:33:00.000Z\tk\tdelete\tA>B',
        '',
      ].join('\n');
      expect(parseLog(text)).toHaveLength(1);
      expect(logProblems(text).map((p) => p.line)).toEqual([2, 3, 4, 5]);
      expect(logProblems(text)[1]?.message).toBe('"great" is not a grade (again, hard, good or easy).');
    });

    it('an empty log is an empty file', () => {
      expect(writeLog([])).toBe('');
      expect(parseLog('')).toEqual([]);
    });
  });
  ```

  `src/progress/merge.test.ts` (S22):

  ```ts
  import { describe, expect, it } from 'vitest';
  import { mergeLogs, parseLog, writeLog } from './log';
  import type { LogEvent } from './types';

  const review = (time: string, key: string, grade: 'again' | 'hard' | 'good' | 'easy', direction = 'Hanzi>English'): LogEvent => ({
    time, key, event: 'review', direction, grade,
  });

  describe('merging two devices\' logs (S22)', () => {
    const shared = [review('2026-12-01T09:00:00.000Z', '你', 'good'), review('2026-12-01T09:01:00.000Z', '好', 'again')];
    const laptop = [...shared, review('2026-12-02T08:00:00.000Z', '你', 'good'), review('2026-12-02T08:00:00.000Z', '好', 'hard')];
    const phone = [...shared, review('2026-12-01T20:00:00.000Z', '好', 'good'), review('2026-12-03T07:00:00.000Z', '你', 'easy')];

    it('is the union, duplicates dropped, in time order', () => {
      const merged = mergeLogs(laptop, phone);
      expect(merged.map((e) => e.time)).toEqual([
        '2026-12-01T09:00:00.000Z',
        '2026-12-01T09:01:00.000Z',
        '2026-12-01T20:00:00.000Z',
        '2026-12-02T08:00:00.000Z',
        '2026-12-02T08:00:00.000Z',
        '2026-12-03T07:00:00.000Z',
      ]);
      expect(merged).toHaveLength(6);
    });

    it('gives the same file whichever device merges', () => {
      expect(writeLog(mergeLogs(laptop, phone))).toBe(writeLog(mergeLogs(phone, laptop)));
    });

    it('keeps two different events at the same moment', () => {
      const merged = mergeLogs([review('2026-12-02T08:00:00.000Z', 'a', 'good')], [review('2026-12-02T08:00:00.000Z', 'b', 'good')]);
      expect(merged.map((e) => e.key)).toEqual(['a', 'b']);
    });

    it('treats a time written without milliseconds as the same moment', () => {
      const fromFile = parseLog('2026-12-01T09:00:00Z\t你\treview\tHanzi>English\tgood\n');
      expect(mergeLogs(fromFile, shared)).toHaveLength(2);
    });

    it('merging a log with itself changes nothing', () => {
      const merged = mergeLogs(laptop, phone);
      expect(mergeLogs(merged, merged)).toEqual(merged);
    });
  });
  ```

- [x] **Step 2: Run them; watch them fail.** `make test ARGS=src/progress/log.test.ts`. Expected:
  FAIL, `Error: Failed to resolve import "./log" from "src/progress/log.test.ts". Does the file exist?`;
  the same for `merge.test.ts` (`… from "src/progress/merge.test.ts" …`).
- [x] **Step 3: Write the code.** `src/progress/types.ts`:

  ```ts
  import type { Grade } from '../study/types';

  /** One line of a deck's review log, `<deck>.reviews.tsv` (spec, Studying and progress). */
  export type LogEvent =
    | { time: string; key: string; event: 'review'; direction: string; grade: Grade; typed?: string }
    | { time: string; key: string; event: 'rename'; newKey: string }
    | { time: string; key: ''; event: 'rename-side'; from: string; to: string };

  export type ReviewEvent = Extract<LogEvent, { event: 'review' }>;
  ```

  `src/progress/log.ts`:

  ```ts
  import type { Issue } from '../format';
  import type { Grade } from '../study/types';
  import type { LogEvent } from './types';

  const GRADES: readonly string[] = ['again', 'hard', 'good', 'easy'];
  // UTC ISO 8601, seconds and fractions optional; parseLog writes every time back as toISOString().
  const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?Z$/;
  const UNESCAPE: Record<string, string> = { '\\': '\\', t: '\t', n: '\n', r: '\r' };
  // A cell a spreadsheet would read as a formula starts with one of these (start council security 13).
  const FORMULA_START = /^[=+\-@]/;

  /** "hsk1/chapter-3.txt" → "hsk1/chapter-3.reviews.tsv": the log sits beside its deck. */
  export function logPath(deckPath: string): string {
    const slash = deckPath.lastIndexOf('/');
    const dot = deckPath.lastIndexOf('.');
    const stem = dot > slash + 1 ? deckPath.slice(0, dot) : deckPath;
    return `${stem}.reviews.tsv`;
  }

  /** A field as the log writes it: \, a tab and line breaks escaped; a leading =, +, - or @ behind a backslash. */
  function escapeField(value: string): string {
    const escaped = value
      .replace(/\\/g, '\\\\')
      .replace(/\t/g, '\\t')
      .replace(/\n/g, '\\n')
      .replace(/\r/g, '\\r');
    // So a spreadsheet opening the file shows the cell as text, never runs it (security 13).
    return FORMULA_START.test(escaped) ? `\\${escaped}` : escaped;
  }

  /** A field as read: each escape undone, and the backslash before =, +, - or @ dropped. */
  function unescapeField(value: string): string {
    return value.replace(/\\([\\tnr=+\-@])/g, (_match, c: string) => UNESCAPE[c] ?? c);
  }

  /** One event as its tab-separated line, without the line break. */
  export function eventLine(e: LogEvent): string {
    let fields: string[];
    if (e.event === 'review') {
      fields = [e.time, e.key, 'review', e.direction, e.grade];
      if (e.typed !== undefined && e.typed !== '') fields.push(e.typed);
    } else if (e.event === 'rename') {
      fields = [e.time, e.key, 'rename', e.newKey];
    } else {
      fields = [e.time, '', 'rename-side', e.from, e.to];
    }
    return fields.map(escapeField).join('\t');
  }

  function readLine(line: string): LogEvent | string {
    const f = line.split('\t').map(unescapeField);
    const [rawTime = '', key = '', event = ''] = f;
    if (!ISO_UTC.test(rawTime) || Number.isNaN(Date.parse(rawTime))) {
      return `"${rawTime}" is not a UTC time like 2026-12-01T09:30:00.000Z.`;
    }
    const time = new Date(rawTime).toISOString();
    if (event === 'review') {
      const [, , , direction = '', grade = '', typed = ''] = f;
      if (f.length < 5 || f.length > 6) return 'A review line has 5 or 6 fields.';
      if (key === '') return 'A review line needs a key.';
      if (direction === '' || direction.startsWith('>')) return 'A review line needs a direction like Hanzi>English.';
      if (!GRADES.includes(grade)) return `"${grade}" is not a grade (again, hard, good or easy).`;
      return typed === ''
        ? { time, key, event: 'review', direction, grade: grade as Grade }
        : { time, key, event: 'review', direction, grade: grade as Grade, typed };
    }
    if (event === 'rename') {
      const [, , , newKey = ''] = f;
      if (f.length !== 4 || key === '' || newKey === '') return 'A rename line is: time, old key, rename, new key.';
      return { time, key, event: 'rename', newKey };
    }
    if (event === 'rename-side') {
      const [, , , from = '', to = ''] = f;
      if (f.length !== 5 || key !== '' || from === '' || to === '') {
        return 'A rename-side line is: time, an empty key, rename-side, old side, new side.';
      }
      return { time, key: '', event: 'rename-side', from, to };
    }
    return `"${event}" is not an event (review, rename or rename-side).`;
  }

  /**
   * A log's readable events, in file order, and every line it leaves out, with its 1-based line number
   * and why: one pass, line by line, so one bad line never hides the rest (start council reliability 3).
   */
  export function readLog(text: string): { events: LogEvent[]; problems: Issue[] } {
    const events: LogEvent[] = [];
    const problems: Issue[] = [];
    text.split('\n').forEach((raw, i) => {
      const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
      if (line.trim() === '') return;
      const read = readLine(line);
      if (typeof read === 'string') problems.push({ line: i + 1, message: read });
      else events.push(read);
    });
    return { events, problems };
  }

  /** The readable events of a log, in file order; unreadable lines are left out (see logProblems). */
  export function parseLog(text: string): LogEvent[] {
    return readLog(text).events;
  }

  /** Every line parseLog leaves out, with its 1-based line number. The app never writes a log back without them. */
  export function logProblems(text: string): Issue[] {
    return readLog(text).problems;
  }

  /** The events as the file's text, one line each, in the order given, ending with a line break. */
  export function writeLog(events: LogEvent[]): string {
    return events.map((e) => `${eventLine(e)}\n`).join('');
  }

  /** The union of two logs, exact duplicates dropped, sorted by time (ties by line text). */
  export function mergeLogs(a: LogEvent[], b: LogEvent[]): LogEvent[] {
    const byLine = new Map<string, LogEvent>();
    for (const e of [...a, ...b]) {
      const line = eventLine(e);
      if (!byLine.has(line)) byLine.set(line, e);
    }
    return [...byLine.entries()]
      .sort(([lineA, ea], [lineB, eb]) => {
        if (ea.time !== eb.time) return ea.time < eb.time ? -1 : 1;
        if (lineA === lineB) return 0;
        return lineA < lineB ? -1 : 1;
      })
      .map(([, e]) => e);
  }
  ```

  `src/progress/index.ts`:

  ```ts
  // src/progress: the review log beside each deck: its layout, merging, replay through FSRS, whose
  // log counts, and exporting and importing it (Phase 2; committing it, Phase 7).
  export type { LogEvent, ReviewEvent } from './types';
  export { eventLine, logPath, logProblems, mergeLogs, parseLog, readLog, writeLog } from './log';
  ```

  In `docs/deck-format.md`, replace `**Version 1** (2026-11-30).` in the opening paragraph with
  `**Version 2** (<the date this task commits, YYYY-MM-DD>).`, add this section before `## Versions`
  (the example's fields are separated by real tab characters):

  ````markdown
  ## Review logs

  Progress is a plain-text log beside its deck: `hsk1/chapter-3.txt` → `hsk1/chapter-3.reviews.tsv`
  (the deck's file name with `.reviews.tsv` for its extension). The app reads, merges and writes it;
  a person or a script can read it too. UTF-8, one line per event, fields separated by a tab, no
  header line:

  | Event | Fields |
  |---|---|
  | a review | time, key, `review`, direction, grade, typed answer (only when one was typed) |
  | a key renamed | time, old key, `rename`, new key |
  | a side renamed | time, nothing, `rename-side`, old side name, new side name |

  - **time:** UTC, ISO 8601, as `2026-12-01T09:30:00.000Z`. By hand, seconds and milliseconds may be
    left out; the app writes every time back in the long form.
  - **key:** the card's key: its value on the key side, or the key sides' values joined with ` · `
    (`行 · xíng`).
  - **direction:** written in full, `Prompt>Shown,Shown`, for people reading the log. The app uses
    only the prompt side and the first side shown: a direction's history belongs to the card's key,
    its prompt side and its first revealed side, so adding sides, or changing the sides revealed
    after the first, starts nothing over; changing the first revealed side starts it over.
  - **grade:** `again`, `hard`, `good` or `easy`.
  - **typed answer:** `Side: answer`, several joined by `; `.
  - **renames:** after a `rename` or `rename-side`, the old name's history belongs to the new one,
    and so does a review logged later under the old name (by a device that hadn't seen the rename, or
    for a card added by hand under that name), until a rename gives the old name to another card.
  - A tab, a line break or a backslash inside a field is written `\t`, `\n` or `\\` (a carriage
    return `\r`). A field that starts with `=`, `+`, `-` or `@` is written with a backslash before it
    (`\=SUM(A1:A3)`), so a spreadsheet opening the file shows it as text and never runs it as a
    formula; readers drop that backslash.

  ```tsv
  2026-12-01T09:30:00.000Z	你好	review	Hanzi>English,Pinyin,Audio	good
  2026-12-01T09:31:12.000Z	茶	review	English>Hanzi,Pinyin	hard	Pinyin: chá
  2026-12-01T09:32:00.000Z	\=SUM(A1:A3)	review	Formula>Meaning	easy
  2026-12-02T10:00:00.000Z	茶	rename	茶叶
  2026-12-02T10:01:00.000Z		rename-side	English	Meaning
  ```

  Two logs merge by union: each distinct line once, in time order (lines with the same time by their
  text). The app never writes a log back without a line it can't read: it names the line, and an
  export of that deck's progress is refused until the line is fixed. Until the app can sign in to
  GitHub (a later version), it reads a committed log only from a repo the learner has marked as
  theirs ("This repo's progress is mine", in the Library), keeps every review on the device, and
  exports a deck's progress as this same file, to commit beside the deck by hand; anyone else's
  progress stays on their device and exports the same way.
  ````

  and add to the end of its Versions list:

  ```markdown
  - **2** (<the same date>): review logs, `<deck>.reviews.tsv`, beside each deck.
  ```

  In `src/format/spec-examples.test.ts` (listing run R3: Phase 1's S15 test pins version 1), replace

  ```ts
      expect(doc).toMatch(/^\*\*Version 1\*\* \(2026-11-30\)/m);
  ```

  with

  ```ts
      expect(doc).toMatch(/^\*\*Version 2\*\* \(\d{4}-\d{2}-\d{2}\)/m);
  ```

  In the spec's *Studying and progress*, the review log's bullet: replace `event (`review` or `rename`)`
  with `event (`review`, `rename` or `rename-side`)`, and replace `the typed answer if any.` (its one
  occurrence, in that bullet) with:

  ```markdown
  the typed answer if any. A `rename-side` line has an empty key, then the old and new side
    names; a tab, a line break or a backslash inside a field is escaped (`\t`, `\n`, `\\`).
    `docs/deck-format.md` gives the layout in full.
  ```

  (The bullet's next sentence, the formula-sign rule, came with the re-plan's ruling and stays as
  it is.)

- [x] **Step 4: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC` and `America/New_York`, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests.
- [x] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  feat(progress): 🤖 read, write and merge the review log beside each deck

  The review log's layout is now code and a published rule: one tab-separated line per
  event (review, rename, rename-side), fields escaped, times in UTC. Two devices' logs merge by union
  into the same file whichever merges (S22), and a graded review is one line (S21). readLog reads a
  log line by line, keeping every readable event and naming each line it can't read, so one bad
  line never hides the rest (start council reliability 3). A field that starts with =, +, - or @ is
  written behind a backslash and read back without it, so a log or an export opens in a spreadsheet
  as text, never as a formula (start council security 13). docs/deck-format.md gains the layout
  (version 2), with an example a test reads, and Phase 1's version test follows it; the spec's log
  bullet names rename-side and the escapes.

  New tests failed first with: Error: Failed to resolve import "./log" from
  "src/progress/log.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 6
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add src/progress/types.ts src/progress/log.ts src/progress/index.ts src/progress/log.test.ts src/progress/merge.test.ts src/format/spec-examples.test.ts docs/deck-format.md docs/superpowers/specs/2026-11-30-flashcards-design.md`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [x] **Step 6: Review, look forward, close.**

  Tier 1: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `TASK_BASE`, its two axes (Standards, Spec) in two subagents, given this task, its scenario rows and the spec; plus the security checklist (secrets, permissions, network exposure, failing closed, injection, logging), one line per item, failing closed read as "no path loses, or silently drops, a learner's reviews, decks or media, whatever the tab, the network or storage does", and injection covering the formula-sign rule (a field starting `=`, `+`, `-` or `@` never reaches a written log or export bare); at most one re-review (superpowers' `re-review-prompt.md`). Say at dispatch: "Tier 1; two-axis code-review plus the security checklist; one re-review at most."

  Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Grep the docs for every name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.

  Forward: Tasks 7, 8, 9, 9a and 12–14 consume `LogEvent`, `ReviewEvent`, `readLog`, `parseLog`, `writeLog`, `mergeLogs`, `eventLine`, `logPath` and the column layout (Task 9 caches `readLog`'s problems; Task 9a's progress file goes after this task's example in `docs/deck-format.md`); Phase 5's `rename.ts` writes `rename` and `rename-side` with these fields; Phase 6's backup and Phase 7's commits write through `writeLog`, so the formula-sign rule holds there too. Check their listings.

  Docs: done in the step: `docs/deck-format.md` and the spec's log bullet; check `docs/architecture.md`'s `src/progress` block lists `readLog`, `logProblems`, `eventLine` and `ReviewEvent`, and says a written field starting `=`, `+`, `-` or `@` gets a backslash.

  Close, in its own commit: tick this task's boxes, set **Now** to the next task, add any "Built differently" note and "Ruling:" lines, put deferred findings on the phase-end list, fill this task's scenarios in the spec's Phase and task column and set their status to `built`. The message:

  ```text
  docs(plan): 🤖 close Task 6: The review log: layout, reading, writing, merging

  Drift: <how the build departed from the plan, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 1
  Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 6
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then the ledger line `Task 6: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) in `.superpowers/sdd/2026-11-30-flashcards-phase-2/progress.md`. CI: the task is closed once a run on its closing commit, or a later one on the branch, is green; a red run reopens it (`docs(plan): 🤖 reopen Task 6: CI red`).

***

### Task 7: Replay through FSRS

> **Built differently (Task 7, commits f5c404d, d5dd881, 1ec3cb5, 21dec18, 46ead00, 6b6eb0c):** the
> listing stays as planned. The build (f5c404d) is the listing, with `docs/architecture.md` in the
> same commit as the contract asks. The Tier 2 reviews changed:
> - **The preset's config** (d5dd881; standards F2): `schedulerFor` passes DefaultScheduler's own
>   config. The weights come through `migrateFSRS7Parameters()`, and `graduatingInterval` and
>   `clearStatsOnForget` are left unset, so `create()` fills ts-fsrs's defaults. `numRelearningSteps`
>   stays out: FSRS-7's config type has no such field, and `create()` drops it from
>   DefaultScheduler's. The pin runs six retentions and compares the model and chrono, the normalised
>   config, and four grade sequences reviewed late, early and on time, with preview, review, rollback
>   and forget at each step.
> - **A clock set back** (1ec3cb5; standards F3, spec M3): the listing counted a review dated before
>   its direction's last one as made at the last one. One dated at or before the last now counts
>   1 ms after it, and the state's `lastReview` is that time. Task 13 logs it there, so replay grades
>   it where the session did: a new test runs the same reviews live and through replay.
> - **One scheduler kept** (21dec18; standards F5): the last one made, with its retention, where the
>   listing kept one per retention with no bound. The work-count helper says why its
>   `Map.prototype.get` patch can't leak, and two checks pin the restore (F4).
> - **S22's test** (46ead00; spec M4): two devices' logs, a key rename and a side rename split
>   between them, one review at the very time of the rename, replayed in four orders.
> - **Docs** (6b6eb0c and this close): the architecture doc's `Scheduler` line names no private
>   constant (F1). `docs/deck-format.md`, the spec and the architecture doc say a rename from an old
>   name moves no history (spec M1). `replay.test.ts` has 25 tests.

**Ruling:** a review dated at or before its direction's last one counts 1 ms after it, not at it, and
Review logs it at that time (Q&A R13). Start council reliability 8 said "at the last one". At the
last one's own time, the log's tie is broken by line text, so an Again made after a Good would still
replay first; 1 ms later can't tie. Costs if wrong: such a review is logged 1 ms after the last one
instead of at the device's wrong time.

**Ruling:** a rename from an old name moves no history, and from then on the old name means the
rename's new name (Q&A R12; spec M1). It is the code's reading, written down: both readings are
deterministic, so S22 holds either way. Costs if wrong: a card renamed on two devices before they sync
splits its later reviews across two histories.

**Ruling:** Phase 5's editor refuses a new card whose key has history, as it refuses a rename onto
one (Q&A R11; spec I2). The claim stays in `docs/architecture.md` and `replay.ts`, and Phase 5's
Tasks 2 and 5 now build it. Costs if wrong: a deleted card's key can't come back as a new card.

> **Forward (Phase 1 end):** the package goes in through Phase 1's `make add`, not a bare
> `npm install` (end council security F3, f905bd5). `ts-fsrs` 6.0.0 needs Node 24 or later: Phase 1's
> CI runs Node 24 and local checks Node 25 (end council reliability 10).
>
> **Forward (Phase 2 start):** rewritten by the re-plan (2026-12-02). Checked against the listing
> as built (`replay.ts` in the listing run's scratch build), both claims held:
> - **A clock set back** (start council reliability 8): `applyReview` with a time before the
>   direction's last review throws `SRSSchemaError: elapsedDays must be finite and non-negative`
>   (seen in the scratch build), so a phone whose clock is corrected back stops Review at the next
>   grade. Such a review now counts as made at the last one; a test pins it.
> - **A card added by hand under a renamed-away key** (reliability 5): its reviews join the new
>   key's history, and `keysWithHistory` left the old key out, so Phase 5's guard couldn't see it.
>   The rule stays as built (only a rename onto the old name ends the alias: a log can't tell a
>   review from a stale device from a new card's), Task 6's layout now says so ("until a rename
>   gives the old name to another card", the old "until the old name is used again" being
>   impossible to read from a log), and `keysWithHistory` also names the keys a rename still sends
>   elsewhere. Grouping moves into `histories()`, so `keysWithHistory` runs no FSRS.
>
> Kept: the hand-copied preset and the test that holds it to `DefaultScheduler` (simplicity 8, as
> decided). The barrel no longer exports `unmatchedCards`, which only `unmatchedHistory` and the
> test use (simplicity 9).
>
> **Forward (Phase 2, Task 6's close):** Task 6's standards review (F1) timed the listing's
> `histories()` with Task 6's code: `regroup()` rebuilt every history on every `rename` and
> `rename-side`, so 20 k reviews and 20 k renames (1.85 MB) took 93 s, and
> `same.reviews.push(...g.reviews)` threw `RangeError: Maximum call stack size exceeded` once a
> history held about 150 k reviews. Rewritten:
> - Renames go through `Names`, one per namespace (keys, sides): each written name points to the
>   `Name` it means now, a rename looks up two names and changes one or two, and a rename onto a
>   name with history merges the two (`into`, union-find). No rename walks the histories.
> - The histories are gathered once, at the end, one review at a time (never `push(...array)`).
> - A new test counts the Map reads for 10,000 reviews and 10,000 renames (60,000; bound 200,000;
>   the old code passed 200,000 within 0.1 s and threw) instead of timing it.
> - **One behaviour changed:** an old name now follows its card, not the name it was renamed to.
>   The listing kept aliases as name → name, so after `a → b`, `b → c` and then `x → b`, a review
>   under `a` went to the new card `b`; now it joins `c`, as the doc's rule says ("until a rename
>   gives the old name to another card"). A new test pins it. Over 3,000 random logs (5 keys, 4
>   sides), the two codes differed on 16, each a chain of this kind.
> - The other 20 tests and every interface are unchanged. Checked in a scratch copy with
>   `ts-fsrs` 6.0.0 and Task 6 as built (dce1024): `replay.test.ts` 22 of 22, again under `TZ=UTC`
>   and `America/New_York`; `tsc --noEmit` and ESLint clean; the listing's code fails both new tests.
> - At the close, S22 reads "partly built (the merge, Task 6; …)": set it to `built` and add
>   `src/progress/replay.test.ts` to its Proof column (Task 6's spec review, M9).

**Tier:** 2 · **Scenarios:** S56 (the log part), S22 (the same schedule on both devices) ·
**Council:** G9 (a direction is its prompt and first revealed side), R9 (aliases; merging, never
overwriting); start council reliability 5 (aliases named), reliability 8 (a clock set back),
simplicity 8 (the preset kept), simplicity 9 (one-user export)

Listing run: 2026-12-02, at Phase 2's start (`listing-run.md`): as first written, `replay.test.ts` 18 of 18, and `make add PKGS="ts-fsrs@6.0.0"` changed `package.json` by the one line and the lockfile by `ts-fsrs` 6.0.0 and `@open-spaced-repetition/srs-kit` 1.0.0, both published 2026-10-28. As rewritten here, in the scratch build described under Task 6: `replay.test.ts` 20 of 20, with the whole suite and lint as Task 6 gives them; the new clock test failed first, without the clamp, on that `SRSSchemaError`. `make add` was not run again there (the package was already installed).

`ts-fsrs` 6.0.0 (published 2026-10-28; 6.0.1 came 2026-11-22, after the cutoff), read in the
package itself: `fsrs()`, `createEmptyCard`, `repeat` and `next` remain but are deprecated and run
FSRS-6. The current API is `DefaultScheduler(options)`, which is **async** (it loads the model with
a dynamic import) and defaults to FSRS-7, with `newCard({ now, cardId? })` and
`review({ card, grade, now })` returning `{ card, revlog }`. Cards carry `dueAt`, `lastReviewAt`,
`state`, `stability`, `stabilityFast`, `difficulty`, `reps`, `lapses`, `learningStep`, `cardId`.
`Rating` is a frozen object (`Again: 1 … Easy: 4`). `review` throws when `now` is before the card's
last review. `replay()` must stay synchronous (`docs/architecture.md`), so `schedulerFor` builds the
same preset `DefaultScheduler` builds (`defineScheduler({ model: FSRS7Model, chrono: dateChrono })`,
its seven middlewares, `FSRS7_DEFAULT_WEIGHTS`, learning steps `1m, 10m`, relearning `10m`, no
fuzz), and a test checks it against `DefaultScheduler()` card for card. `ts-fsrs` 6 asks for Node 24
or later; Phase 1 pins 24. `cardId` is the state key, so the result is deterministic.

How replay works now (council G9, R9): it takes the events in time order and sorts each review into
a history by (current key, current prompt, current first revealed side). A `rename` re-keys the
histories of the old key and leaves an alias, old → new, so a review logged afterwards under the
old key (a device that hadn't seen the rename, or a card added by hand under that key) joins the new
key; the alias goes when a rename gives the old key to a card (a swap through a spare key keeps each
card's own reviews). A `rename-side` does the same for a side, as prompt or as first revealed side.
Histories that end up under one identity are merged in time order, so a rename onto a key that
already has history merges the two rather than overwriting one (Phase 5's editor refuses that
rename anyway). Then each history is graded through FSRS in time order; a review dated before its
direction's last one counts as made at the last one. A name is an identity (`Name`), not a string:
an alias follows its card through later renames, renames cost a lookup or two each, and the
histories are gathered once at the end, so the work grows with the log (Task 6's review, F1).

**Files:**
- Modify: `package.json`, `package-lock.json` (`ts-fsrs` 6.0.0, exact)
- Create: `src/progress/replay.ts`
- Modify: `src/progress/index.ts`
- Test: `src/progress/replay.test.ts`

**Interfaces:**
- Consumes: Task 6's `LogEvent`, `ReviewEvent`, `mergeLogs`, `eventLine`; Phase 1's `Grade`,
  `Direction`, `Deck`, `cardKey`.
- Produces:
  - `directionId(d: Direction): string`, as `docs/architecture.md` now gives it: `${prompt}>${reveal[0]}`,
    "English>Hanzi"; `replay(events: LogEvent[], now: Date, retention: number): Map<string, ScheduleState>`,
    keyed `` `${cardKey}␟${directionId}` `` (U+241F); events dated after `now` wait.
  - **Added:** `interface ScheduleState { cardKey: string; direction: string; due: Date; card: FsrsCard; firstReview: string; lastReview: string }`
    (`direction` is the directionId); `type FsrsCard`; `type Scheduler`;
    `schedulerFor(retention: number): Scheduler`;
    `applyReview(prev: ScheduleState | undefined, key: string, direction: string, grade: Grade, time: string, retention: number): ScheduleState`
    (a `time` before `prev.lastReview` counts as `prev.lastReview`: Task 13's grades on a clock set
    back never throw);
    `stateKey(cardKey: string, direction: string): string`; `directionIdOf(logged: string): string`
    ("Hanzi>English,Pinyin" → "Hanzi>English");
    `unmatchedHistory(deck: Deck, events: LogEvent[]): number` (the Library's "history no longer
    matches" count); `keysWithHistory(events: LogEvent[]): Set<string>` (the keys with history
    once every rename is applied, and the old keys a rename still sends to another; Phase 5's
    editor refuses a rename, or a new card, onto one of them).
  - `unmatchedCards(states, keys, directions): number` stays exported from `replay.ts` for its test,
    but not from the barrel (simplicity 9).

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [x] **Step 1: Add the scheduler package.** `make add PKGS="ts-fsrs@6.0.0"` (Phase 1's front door
  for every new package: `npm install --save-exact --ignore-scripts`, so no install script runs;
  council S8, end council security F3); check `package.json` gains `"ts-fsrs": "6.0.0"` under
  `dependencies` and nothing else changes, and `package-lock.json` adds exactly two packages,
  `ts-fsrs` 6.0.0 and `@open-spaced-repetition/srs-kit` 1.0.0, each resolved from
  `registry.npmjs.org` with an integrity hash (as the listing run saw).
- [x] **Step 2: Write the failing test,** `src/progress/replay.test.ts`:

  ```ts
  import { DefaultScheduler, Rating } from 'ts-fsrs';
  import { FSRS7Model } from 'ts-fsrs/models/fsrs-7';
  import { describe, expect, it } from 'vitest';
  import type { Grade } from '../study/types';
  import type { Deck } from '../format';
  import { applyReview, directionId, directionIdOf, keysWithHistory, replay, schedulerFor, stateKey, unmatchedCards, unmatchedHistory } from './replay';
  import type { LogEvent } from './types';

  const DAY = 86_400_000;
  const t0 = new Date('2026-12-01T09:00:00.000Z');
  const at = (days: number): string => new Date(t0.getTime() + days * DAY).toISOString();
  const review = (time: string, key: string, direction: string, grade: Grade): LogEvent => ({
    time, key, event: 'review', direction, grade,
  });
  const later = new Date(t0.getTime() + 400 * DAY);

  describe('the scheduler', () => {
    it('is ts-fsrs 6\'s DefaultScheduler, FSRS-7, built synchronously', async () => {
      const reference = await DefaultScheduler({ desiredRetention: 0.85 });
      const ours = schedulerFor(0.85);
      let a = reference.newCard({ now: t0, cardId: 'k' });
      let b = ours.newCard({ now: t0, cardId: 'k' });
      let now = t0;
      for (const grade of [Rating.Again, Rating.Good, Rating.Good, Rating.Hard, Rating.Easy, Rating.Again, Rating.Good]) {
        a = reference.review({ card: a, grade, now }).card;
        b = ours.review({ card: b, grade, now }).card;
        expect(b).toEqual(a);
        now = new Date(a.dueAt.getTime() + 3_600_000);
      }
      expect(reference.definition.model.name).toBe(FSRS7Model.name);
    });

    it('takes a review dated before the last one, from a clock set back, as made at the last one (start council reliability 8)', () => {
      const first = applyReview(undefined, 'k', 'A>B', 'again', at(1), 0.9);
      const setBack = new Date(Date.parse(at(1)) - 5_000).toISOString();
      const graded = applyReview(first, 'k', 'A>B', 'good', setBack, 0.9);
      expect(graded).toEqual(applyReview(first, 'k', 'A>B', 'good', at(1), 0.9));
      expect(graded.lastReview).toBe(at(1));
    });

    it('schedules further out at a lower target retention', () => {
      const at90 = applyReview(undefined, 'k', 'A>B', 'good', at(0), 0.9);
      const at80 = applyReview(undefined, 'k', 'A>B', 'good', at(0), 0.8);
      expect(at80.due.getTime()).toBeGreaterThan(at90.due.getTime());
    });
  });

  describe('replay', () => {
    it('schedules each direction of a card on its own, two from one prompt side included (council G9)', () => {
      const states = replay([
        review(at(0), '你好', 'Hanzi>English', 'good'),
        review(at(0), '你好', 'Hanzi>Pinyin', 'again'),
        review(at(0), '你好', 'English>Hanzi', 'good'),
      ], later, 0.9);
      expect([...states.keys()].sort()).toEqual([stateKey('你好', 'English>Hanzi'), stateKey('你好', 'Hanzi>English'), stateKey('你好', 'Hanzi>Pinyin')].sort());
      const english = states.get(stateKey('你好', 'Hanzi>English'));
      const pinyin = states.get(stateKey('你好', 'Hanzi>Pinyin'));
      expect(english?.due.getTime()).toBeGreaterThan(pinyin?.due.getTime() ?? Infinity);
    });

    it('matches applying the same reviews one by one', () => {
      const one = applyReview(undefined, 'k', 'A>B', 'good', at(0), 0.9);
      const two = applyReview(one, 'k', 'A>B', 'hard', at(5), 0.9);
      const states = replay([review(at(5), 'k', 'A>B,C', 'hard'), review(at(0), 'k', 'A>B', 'good')], later, 0.9);
      expect(states.get(stateKey('k', 'A>B'))).toEqual(two);
      expect(two.firstReview).toBe(at(0));
      expect(two.lastReview).toBe(at(5));
    });

    it('waits on events dated after now', () => {
      const states = replay([review(at(0), 'k', 'A>B', 'good'), review(at(10), 'k', 'A>B', 'good')], new Date(at(1)), 0.9);
      expect(states.get(stateKey('k', 'A>B'))?.card.reps).toBe(1);
    });

    it('gives the same schedule from either device\'s merge (S22)', () => {
      const laptop = [review(at(0), 'a', 'A>B', 'good'), review(at(3), 'a', 'A>B', 'good')];
      const phone = [review(at(0), 'a', 'A>B', 'good'), review(at(1), 'b', 'A>B', 'again'), review(at(2), 'b', 'A>B', 'good')];
      expect(replay([...laptop, ...phone], later, 0.9)).toEqual(replay([...phone, ...laptop], later, 0.9));
    });
  });

  describe('what a direction\'s history is tied to (S56, the log part)', () => {
    it('keeps a card\'s history when sides are added, or revealed after the first', () => {
      const states = replay([
        review(at(0), '茶', 'Hanzi>English', 'good'),
        review(at(5), '茶', 'Hanzi>English,Pinyin', 'good'),
        review(at(30), '茶', 'Hanzi>English,Audio,Pinyin', 'good'),
      ], later, 0.9);
      expect(states.get(stateKey('茶', 'Hanzi>English'))?.card.reps).toBe(3);
      expect(states.size).toBe(1);
    });

    it('starts a direction over when its first revealed side changes', () => {
      const states = replay([review(at(0), '茶', 'Hanzi>English,Pinyin', 'good'), review(at(5), '茶', 'Hanzi>Pinyin,English', 'good')], later, 0.9);
      expect(states.size).toBe(2);
    });

    it('carries a key\'s history to its new key on rename', () => {
      const states = replay([
        review(at(0), '茶', 'Hanzi>English', 'good'),
        review(at(0), '茶', 'English>Hanzi', 'good'),
        { time: at(1), key: '茶', event: 'rename', newKey: '茶叶' },
        review(at(5), '茶叶', 'Hanzi>English', 'good'),
      ], later, 0.9);
      expect(states.get(stateKey('茶叶', 'Hanzi>English'))?.card.reps).toBe(2);
      expect(states.get(stateKey('茶叶', 'English>Hanzi'))?.card.reps).toBe(1);
      expect(states.has(stateKey('茶', 'Hanzi>English'))).toBe(false);
      expect(states.get(stateKey('茶叶', 'Hanzi>English'))?.firstReview).toBe(at(0));
    });

    it('carries history to a side\'s new name on rename-side, as prompt or as first revealed side', () => {
      const states = replay([
        review(at(0), 'a', 'English>Hanzi', 'good'),
        review(at(0), 'a', 'Hanzi>English', 'good'),
        { time: at(1), key: '', event: 'rename-side', from: 'English', to: 'Meaning' },
        review(at(5), 'a', 'Meaning>Hanzi', 'good'),
        review(at(5), 'a', 'Hanzi>Meaning,Pinyin', 'good'),
      ], later, 0.9);
      expect(states.get(stateKey('a', 'Meaning>Hanzi'))?.card.reps).toBe(2);
      expect(states.get(stateKey('a', 'Hanzi>Meaning'))?.card.reps).toBe(2);
      expect([...states.keys()].some((k) => k.includes('English'))).toBe(false);
    });

    it('applies renames in time order, whatever the order given', () => {
      const states = replay([
        review(at(5), 'c', 'A>B', 'good'),
        { time: at(2), key: 'b', event: 'rename', newKey: 'c' },
        { time: at(1), key: 'a', event: 'rename', newKey: 'b' },
        review(at(0), 'a', 'A>B', 'good'),
      ], later, 0.9);
      expect(states.get(stateKey('c', 'A>B'))?.card.reps).toBe(2);
      expect(states.size).toBe(1);
    });
  });

  describe('after a rename (council R9)', () => {
    it('a review logged later under the old key, by a device that hadn\'t seen the rename, joins the new key', () => {
      const states = replay([
        review(at(0), '茶', 'Hanzi>English', 'good'),
        { time: at(1), key: '茶', event: 'rename', newKey: '茶叶' },
        review(at(2), '茶', 'Hanzi>English', 'good'),
      ], later, 0.9);
      expect(states.get(stateKey('茶叶', 'Hanzi>English'))?.card.reps).toBe(2);
      expect(states.size).toBe(1);
    });

    it('a later review under the old side name joins the new side', () => {
      const states = replay([
        review(at(0), 'a', 'English>Hanzi', 'good'),
        { time: at(1), key: '', event: 'rename-side', from: 'English', to: 'Meaning' },
        review(at(2), 'a', 'English>Hanzi', 'good'),
      ], later, 0.9);
      expect(states.get(stateKey('a', 'Meaning>Hanzi'))?.card.reps).toBe(2);
    });

    it('a rename onto a key that has history merges the two in time order, overwriting neither', () => {
      const states = replay([
        review(at(0), 'a', 'A>B', 'good'),
        review(at(1), 'b', 'A>B', 'again'),
        { time: at(2), key: 'a', event: 'rename', newKey: 'b' },
      ], later, 0.9);
      const merged = states.get(stateKey('b', 'A>B'));
      expect(merged?.card.reps).toBe(2);
      expect(merged?.firstReview).toBe(at(0));
      expect(states.size).toBe(1);
    });

    it('a swap through a spare key keeps each card\'s own later reviews', () => {
      const states = replay([
        review(at(0), 'a', 'A>B', 'good'),
        review(at(0), 'b', 'A>B', 'again'),
        { time: '2026-12-02T09:00:00.000Z', key: 'a', event: 'rename', newKey: 'tmp' },
        { time: '2026-12-02T09:00:00.001Z', key: 'b', event: 'rename', newKey: 'a' },
        { time: '2026-12-02T09:00:00.002Z', key: 'tmp', event: 'rename', newKey: 'b' },
        review(at(3), 'a', 'A>B', 'easy'),
      ], later, 0.9);
      expect(states.get(stateKey('a', 'A>B'))?.card.reps).toBe(2);
      expect(states.get(stateKey('b', 'A>B'))?.card.reps).toBe(1);
    });

    it('an old key follows its card, not its name, when a later rename gives that name to another card (Task 6\'s review, F1)', () => {
      const states = replay([
        review(at(0), 'a', 'A>B', 'good'),
        { time: at(1), key: 'a', event: 'rename', newKey: 'b' },
        { time: at(2), key: 'b', event: 'rename', newKey: 'c' },
        { time: at(3), key: 'x', event: 'rename', newKey: 'b' },
        review(at(4), 'a', 'A>B', 'good'),
      ], later, 0.9);
      expect(states.get(stateKey('c', 'A>B'))?.card.reps).toBe(2);
      expect(states.has(stateKey('b', 'A>B'))).toBe(false);
    });

    it('names the keys a log holds history for, and the old keys a rename still sends to one', () => {
      expect(keysWithHistory([
        review(at(0), 'a', 'A>B', 'good'),
        review(at(0), 'b', 'A>B', 'good'),
        { time: at(1), key: 'a', event: 'rename', newKey: 'c' },
      ])).toEqual(new Set(['a', 'b', 'c']));
    });

    it('a card added by hand under a renamed-away key joins the new key, until a rename gives the old key to a card (start council reliability 5)', () => {
      const renamed: LogEvent[] = [
        review(at(0), '茶', 'Hanzi>English', 'good'),
        { time: at(1), key: '茶', event: 'rename', newKey: '茶叶' },
        review(at(5), '茶', 'Hanzi>English', 'again'),
      ];
      expect(replay(renamed, later, 0.9).get(stateKey('茶叶', 'Hanzi>English'))?.card.reps).toBe(2);
      expect(keysWithHistory(renamed)).toEqual(new Set(['茶', '茶叶']));
      const given: LogEvent[] = [
        ...renamed.slice(0, 2),
        { time: at(2), key: '绿茶', event: 'rename', newKey: '茶' },
        review(at(5), '茶', 'Hanzi>English', 'again'),
      ];
      const states = replay(given, later, 0.9);
      expect(states.get(stateKey('茶', 'Hanzi>English'))?.card.reps).toBe(1);
      expect(states.get(stateKey('茶叶', 'Hanzi>English'))?.card.reps).toBe(1);
    });
  });

  describe('history that no longer matches the deck', () => {
    it('counts a deck\'s cards whose key or direction changed outside the editor', () => {
      const deck: Deck = {
        format: 'table',
        settings: { deck: 'd', sides: ['Meaning', 'Hanzi'], key: ['Hanzi'], directions: [{ prompt: 'Meaning', reveal: ['Hanzi'] }] },
        cards: [{ values: { Meaning: 'tea', Hanzi: '茶' }, tags: [] }, { values: { Meaning: 'hello', Hanzi: '你好' }, tags: [] }],
      };
      const log = [review(at(0), '茶', 'English>Hanzi', 'good'), review(at(0), '你好', 'Meaning>Hanzi', 'good'), review(at(0), '再见', 'Meaning>Hanzi', 'good')];
      expect(unmatchedHistory(deck, log)).toBe(2);
      expect(unmatchedHistory(deck, [...log, { time: at(1), key: '', event: 'rename-side', from: 'English', to: 'Meaning' }])).toBe(1);
      const states = replay(log, later, 0.9);
      expect(unmatchedCards(states, new Set(['茶', '你好', '再见']), new Set(['English>Hanzi', 'Meaning>Hanzi']))).toBe(0);
    });

    it('names a direction by its prompt and first revealed side, as written or as logged', () => {
      expect(directionId({ prompt: 'English', reveal: ['Hanzi', 'Pinyin'] })).toBe('English>Hanzi');
      expect(directionIdOf('English>Hanzi,Pinyin')).toBe('English>Hanzi');
      expect(directionIdOf('English>Hanzi')).toBe('English>Hanzi');
    });
  });

  /**
   * How many times `run` reads a Map: the histories are Maps, so this counts the work of sorting a log
   * into them, which a loaded machine doesn't change, where a time would. Past `limit` it throws, so
   * work that grows as renames times histories fails at once instead of running for minutes.
   */
  function mapReads(run: () => void, limit: number): number {
    const { get } = Map.prototype;
    let reads = 0;
    Map.prototype.get = function <K, V>(this: Map<K, V>, key: K): V | undefined {
      reads += 1;
      if (reads > limit) throw new Error(`more than ${String(limit)} Map reads`);
      return get.call(this, key) as V | undefined;
    };
    try {
      run();
    } finally {
      Map.prototype.get = get;
    }
    return reads;
  }

  describe('a long log (Task 6\'s review, F1)', () => {
    it('sorts 10,000 reviews and 10,000 renames with work that grows with the log, not renames times histories', () => {
      const log: LogEvent[] = [];
      for (let i = 0; i < 10_000; i += 1) log.push(review(at(0), `k${String(i)}`, 'A>B', 'good'));
      for (let i = 0; i < 10_000; i += 1) log.push({ time: at(1), key: `k${String(i)}`, event: 'rename', newKey: `n${String(i)}` });
      let keys = new Set<string>();
      const reads = mapReads(() => {
        keys = keysWithHistory(log);
      }, 200_000);
      expect(keys.size).toBe(20_000);
      expect(reads).toBeLessThan(200_000);
    });
  });
  ```

- [x] **Step 3: Run it; watch it fail.** `make test ARGS=src/progress/replay.test.ts`. Expected:
  FAIL, `Error: Failed to resolve import "./replay" from "src/progress/replay.test.ts". Does the file exist?`.
- [x] **Step 4: Write the code.** `src/progress/replay.ts`:

  ```ts
  import {
    DEFAULT_MAXIMUM_INTERVAL,
    Rating,
    dateChrono,
    defaultLearningSteps,
    defaultRelearningSteps,
    defineScheduler,
    schedulerDesiredRetentionMiddleware,
    schedulerFuzzingMiddleware,
    schedulerLearningStepsMiddleware,
    schedulerMaximumIntervalMiddleware,
    schedulerMonotonicIntervalMiddleware,
    schedulerScheduledDaysMiddleware,
    schedulerStatsMiddleware,
  } from 'ts-fsrs';
  import { FSRS7Model, FSRS7_DEFAULT_WEIGHTS } from 'ts-fsrs/models/fsrs-7';
  import { cardKey, type Deck, type Direction } from '../format';
  import type { Grade } from '../study/types';
  import { eventLine, mergeLogs } from './log';
  import type { LogEvent, ReviewEvent } from './types';

  // ts-fsrs 6's DefaultScheduler preset (FSRS-7, no fuzz), built synchronously so replay() can stay
  // synchronous. replay.test.ts checks it against DefaultScheduler() itself.
  const definition = defineScheduler({ model: FSRS7Model, chrono: dateChrono }).use(
    schedulerDesiredRetentionMiddleware,
    schedulerFuzzingMiddleware,
    schedulerStatsMiddleware,
    schedulerScheduledDaysMiddleware,
    schedulerLearningStepsMiddleware,
    schedulerMaximumIntervalMiddleware,
    schedulerMonotonicIntervalMiddleware,
  );

  export type Scheduler = ReturnType<typeof definition.create>;
  export type FsrsCard = ReturnType<Scheduler['newCard']>;

  const schedulers = new Map<number, Scheduler>();

  /** The FSRS scheduler for a target retention (0.9 = 90%), made once per retention. */
  export function schedulerFor(retention: number): Scheduler {
    let s = schedulers.get(retention);
    if (!s) {
      s = definition.create({
        config: {
          fractionalDays: true,
          weights: [...FSRS7_DEFAULT_WEIGHTS],
          enableShortTerm: true,
          desiredRetention: retention,
          learningSteps: [...defaultLearningSteps],
          relearningSteps: [...defaultRelearningSteps],
          allowModelOverride: true,
          enableFuzz: false,
          maximumInterval: DEFAULT_MAXIMUM_INTERVAL,
        },
      });
      schedulers.set(retention, s);
    }
    return s;
  }

  /** Where a direction's schedule stands after its history is replayed. */
  export interface ScheduleState {
    cardKey: string;
    direction: string; // its directionId: "Hanzi>English"
    due: Date;
    card: FsrsCard;
    firstReview: string; // ISO time of the direction's first review: counts it against new cards a day
    lastReview: string;
  }

  const SEP = '␟'; // ␟

  /** The key of replay()'s map: `${cardKey}␟${directionId}`. */
  export function stateKey(cardKey: string, direction: string): string {
    return `${cardKey}${SEP}${direction}`;
  }

  /**
   * A direction's identity in the log: its prompt side and its first revealed side, "English>Hanzi"
   * (council G9). Sides revealed after the first may change freely without starting it over.
   */
  export function directionId(d: Direction): string {
    return `${d.prompt}>${d.reveal[0] ?? ''}`;
  }

  /** The identity of a direction as the log writes it: "Hanzi>English,Pinyin" → "Hanzi>English". Side names hold no ">" or ",". */
  export function directionIdOf(direction: string): string {
    const arrow = direction.indexOf('>');
    if (arrow < 0) return `${direction}>`;
    return `${direction.slice(0, arrow)}>${direction.slice(arrow + 1).split(',')[0] ?? ''}`;
  }

  const RATING = { again: Rating.Again, hard: Rating.Hard, good: Rating.Good, easy: Rating.Easy } as const;

  /**
   * One graded review applied to a direction's state (undefined: its first review). A review dated
   * before the direction's last one (the device's clock was set back) counts as made at the last one:
   * ts-fsrs refuses a review earlier than the card's last, and Review would stop on it (start council
   * reliability 8).
   */
  export function applyReview(
    prev: ScheduleState | undefined,
    key: string,
    direction: string,
    grade: Grade,
    time: string,
    retention: number,
  ): ScheduleState {
    const scheduler = schedulerFor(retention);
    const at = prev !== undefined && Date.parse(time) < Date.parse(prev.lastReview) ? prev.lastReview : time;
    const now = new Date(at);
    const card = prev?.card ?? scheduler.newCard({ now, cardId: stateKey(key, direction) });
    const next = scheduler.review({ card, grade: RATING[grade], now }).card;
    return { cardKey: key, direction, due: next.dueAt, card: next, firstReview: prev?.firstReview ?? at, lastReview: at };
  }

  interface Group {
    key: string;
    prompt: string;
    first: string;
    reviews: ReviewEvent[];
  }

  /** A card key or a side name as it stands now: a rename changes `name`; a rename onto a name in use merges it `into` that one. */
  interface Name {
    name: string;
    into?: Name;
  }

  /** The Name a chain of merges ends at, each Name on the way pointed straight at it, so a later lookup is one step. */
  function root(n: Name): Name {
    let r = n;
    while (r.into) r = r.into;
    let m = n;
    while (m !== r) {
      const next: Name = m.into ?? r;
      m.into = r;
      m = next;
    }
    return r;
  }

  /**
   * One namespace, the card keys or the side names. Each name the log writes points to the Name it means
   * now. After a rename the old name still points to the moved Name, an alias, so a review logged later
   * under the old name (by a device that hadn't seen the rename, or for a card added by hand under it)
   * joins the new one, until a rename gives the old name to another (council R9; start council
   * reliability 5). A rename looks up two names and changes one or two: it never walks the histories, so
   * a log's renames cost nothing per history (Task 6's review, F1).
   */
  class Names {
    private readonly byName = new Map<string, Name>();

    /** The Name a written name means now; a new one when the name is new. */
    of(written: string): Name {
      const found = this.byName.get(written);
      if (found) return root(found);
      const made: Name = { name: written };
      this.byName.set(written, made);
      return made;
    }

    /** The Name called `written` now, if any, rather than one an alias sends it to. */
    private called(written: string): Name | undefined {
      const found = this.byName.get(written);
      const r = found === undefined ? undefined : root(found);
      return r?.name === written ? r : undefined;
    }

    rename(from: string, to: string): void {
      if (from === to) return;
      const source = this.called(from);
      const target = this.called(to);
      if (source && target) {
        source.into = target; // onto a name with history: the two merge, and neither is overwritten
      } else if (source) {
        source.name = to;
        this.byName.set(to, source); // `to` means this Name now, whatever it was an alias for before
      } else {
        const named = target ?? { name: to };
        this.byName.set(to, named);
        this.byName.set(from, named); // no history under `from`: an alias only
      }
    }

    /** The written names an alias still sends to another name. */
    aliased(): string[] {
      return [...this.byName].filter(([written, n]) => root(n).name !== written).map(([written]) => written);
    }
  }

  /**
   * A log's reviews sorted into histories, its events taken in time order (events dated after `until`
   * wait), with the key aliases still standing. Each review belongs to (card key, directionId). A
   * `rename` moves a key's history to the new key, and a `rename-side` moves every history whose
   * prompt or first revealed side is the old side; each also leaves an old→new alias, so a review
   * logged afterwards under the old name (by a device that hadn't seen the rename, or for a card added
   * by hand under it) joins the new one, until a rename gives the old name to another card (council
   * R9; start council reliability 5). Histories that end up under one identity merge: nothing is
   * overwritten. Each review is read once, renames go through `Names`, and the histories are gathered
   * in one pass at the end, so the work grows with the log (Task 6's review, F1).
   */
  function histories(events: LogEvent[], until: string): { groups: Map<string, Group>; aliasedKeys: string[] } {
    const keys = new Names();
    const sides = new Names();
    const read: { e: ReviewEvent; key: Name; prompt: Name; first: Name }[] = [];
    for (const e of mergeLogs(events, [])) {
      if (e.time > until) break;
      if (e.event === 'review') {
        const [prompt = '', first = ''] = directionIdOf(e.direction).split('>');
        read.push({ e, key: keys.of(e.key), prompt: sides.of(prompt), first: sides.of(first) });
      } else if (e.event === 'rename') {
        keys.rename(e.key, e.newKey);
      } else {
        sides.rename(e.from, e.to);
      }
    }
    // Each review joins the history its names lead to after every rename: histories that came to share
    // an identity are one, in a single pass, one review at a time (never push(...a long array)).
    const groups = new Map<string, Group>();
    for (const { e, key, prompt, first } of read) {
      const g = { key: root(key).name, prompt: root(prompt).name, first: root(first).name };
      const id = stateKey(g.key, `${g.prompt}>${g.first}`);
      const same = groups.get(id);
      if (same) same.reviews.push(e);
      else groups.set(id, { ...g, reviews: [e] });
    }
    return { groups, aliasedKeys: keys.aliased() };
  }

  /** Every direction's schedule from a log (histories, above), each graded through FSRS in time order. */
  export function replay(events: LogEvent[], now: Date, retention: number): Map<string, ScheduleState> {
    const states = new Map<string, ScheduleState>();
    for (const [id, g] of histories(events, now.toISOString()).groups) {
      const direction = `${g.prompt}>${g.first}`;
      const ordered = g.reviews
        .map((e) => ({ e, line: eventLine(e) }))
        .sort((a, b) => (a.e.time === b.e.time ? (a.line < b.line ? -1 : a.line > b.line ? 1 : 0) : a.e.time < b.e.time ? -1 : 1));
      let state: ScheduleState | undefined;
      for (const { e } of ordered) state = applyReview(state, g.key, direction, e.grade, e.time, retention);
      if (state) states.set(id, state);
    }
    return states;
  }

  /**
   * How many cards have history that matches nothing in the deck: their key, or a direction's prompt
   * or first revealed side, was changed outside the editor.
   */
  export function unmatchedCards(states: Map<string, ScheduleState>, keys: Set<string>, directions: Set<string>): number {
    const unmatched = new Set<string>();
    for (const s of states.values()) {
      if (!keys.has(s.cardKey) || !directions.has(s.direction)) unmatched.add(s.cardKey);
    }
    return unmatched.size;
  }

  const LAST_DAY = new Date('9999-12-31T23:59:59.999Z'); // every event, however far its clock ran ahead

  /** unmatchedCards for a deck and its log: the Library's "history no longer matches" count. */
  export function unmatchedHistory(deck: Deck, events: LogEvent[]): number {
    const keys = new Set(deck.cards.map((card) => cardKey(deck, card)));
    const directions = new Set(deck.settings.directions.map(directionId));
    return unmatchedCards(replay(events, LAST_DAY, 0.9), keys, directions);
  }

  /**
   * The keys a log holds history for, every rename applied, and the old keys a rename still sends to
   * another (a review or a card under one joins that history): the editor refuses a rename, or a new
   * card, onto any of them (start council reliability 5).
   */
  export function keysWithHistory(events: LogEvent[]): Set<string> {
    const { groups, aliasedKeys } = histories(events, LAST_DAY.toISOString());
    return new Set([...[...groups.values()].map((g) => g.key), ...aliasedKeys]);
  }
  ```

  Add to the end of `src/progress/index.ts`:

  ```ts
  export { applyReview, directionId, directionIdOf, keysWithHistory, replay, schedulerFor, stateKey, unmatchedHistory, type FsrsCard, type ScheduleState } from './replay';
  ```

- [x] **Step 5: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC` and `America/New_York`, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests.
- [x] **Step 6: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  feat(progress): 🤖 replay the review log through FSRS, direction by direction

  replay() turns a deck's log into each direction's schedule with ts-fsrs 6.0.0 (FSRS-7,
  target retention as set), keyed by the card's key and the direction's prompt and first revealed
  side, so Hanzi>Pinyin and Hanzi>English are scheduled apart and sides revealed later can change
  freely (S56, council G9). rename and rename-side carry history to the new name, keep an alias for
  reviews logged later under the old one until a rename gives the old name to a card, and merge
  histories rather than overwrite (council R9); keysWithHistory names the aliased keys too, so the
  editor can refuse them (start council reliability 5). A review dated before its direction's last
  one, from a clock set back, counts as made at the last one: ts-fsrs throws on it, which would stop
  Review (start council reliability 8). The same merged log gives the same schedule on any device
  (S22). The scheduler is ts-fsrs's own DefaultScheduler preset, built synchronously, and a test
  holds it to DefaultScheduler. Renames go through one identity per name, so an old name follows its
  card and no rename walks the histories: a test counts the work for 10,000 renames (Task 6's
  review, F1).

  New test failed first with: Error: Failed to resolve import "./replay" from
  "src/progress/replay.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 7
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add package.json package-lock.json src/progress/replay.ts src/progress/replay.test.ts src/progress/index.ts`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [x] **Step 7: Review, look forward, close.**

  Tier 2: Matt Pocock's `code-review` from `TASK_BASE`, its two axes in two subagents, given this task, its scenario rows and the spec; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Say at dispatch: "Tier 2; two-axis code-review."

  Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Grep the docs for every name this task renamed or removed (`unmatchedCards` in the barrel and `docs/architecture.md`), and for "not yet", "planned", "unverified" where it touched.

  Forward: Tasks 9, 12–14 consume `replay`, `applyReview` (Task 13 grades through it, so a clock set back never stops Review), `stateKey`, `directionId`, `directionIdOf`, `ScheduleState`, `unmatchedHistory`; Phase 5 consumes `keysWithHistory` (which now also names aliased keys: its `namesWithHistory` already adds every renamed-away key, so it loses nothing, and its add-a-card check can use it too) and writes `rename`/`rename-side`; Phase 6's reminders count due directions with `buildReview`. Check their listings use these names.

  Docs: `docs/architecture.md`'s `src/progress` block: define `ScheduleState` and list `applyReview` (a review dated before the last counts at the last), `schedulerFor`, `directionIdOf`, `unmatchedHistory`, `keysWithHistory` (aliased keys included); no `unmatchedCards`.

  Close, in its own commit: tick this task's boxes, set **Now** to the next task, add any "Built differently" note and "Ruling:" lines, put deferred findings on the phase-end list, fill this task's scenarios in the spec's Phase and task column and set their status to `built`. The message:

  ```text
  docs(plan): 🤖 close Task 7: Replay through FSRS

  Drift: <how the build departed from the plan, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 2
  Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 7
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then the ledger line `Task 7: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) in `.superpowers/sdd/2026-11-30-flashcards-phase-2/progress.md`. CI: the task is closed once a run on its closing commit, or a later one on the branch, is green; a red run reopens it (`docs(plan): 🤖 reopen Task 7: CI red`).

***

### Task 8: Unsaved reviews, the cached log and the "mine" answer on the device

> **Ledger note** (no re-review): Tier 1 allows at most one re-review, and Task 8's one code fix was read-only, so the call was "no re-review: read-only fix". The close names it. Chromium checks had found no loss over 18,026 adds and 15 takeovers, and 600 of 600 concurrent adds held.

> **Built differently (Task 8, commits c9ea5d3, 1c9ac4b, b2a1d56):** the listing stays as planned.
> The build (c9ea5d3) is the listing, with `docs/architecture.md` in the same commit as the contract
> asks (Step 5's `git add` leaves it out). The Tier 1 review changed:
> - **`progressDeckIds` reads both stores in one transaction** (1c9ac4b; Standards F2). The listing
>   walked `unsaved`'s index in one transaction and read `logs`' keys in a second, so a newer version
>   taking the database between them threw `InvalidStateError`, not `SupersededError`. A test opens
>   version 3 mid-read and checks the list comes back whole; `reviews.test.ts` has 9 tests.
> - **An upgrade an older tab holds waits; it never refuses** (b2a1d56; Standards F1, Spec M1).
>   Task 13's two comments no longer call it a refusal, and its `ReviewStorage.test.tsx` gains a test
>   of it. `docs/architecture.md` says `addUnsaved` waits then, and that `db.ts`'s version 2 adds the
>   stores while `reviews.ts` reads and writes them (Standards F8).
> - **S25 and S55 are partly built** (Spec I1): this task builds their device side only, and
>   `src/store/reviews.test.ts` joins both Proof cells.

> **Forward (Phase 1 end):** rewritten against `phase-1` at f905bd5. `db.ts`'s meta store also
> holds Practice's kept choices (`'practice'`, `PracticeChoices`; wave 4b, R4), so the edit quotes
> that line as it is and keeps it. Phase 1 also added a superseded flag (wave 4a item 4, 29687dd): a
> Phase 1 tab that gives way to version 2 rejects its later opens with `SupersededError` and shows
> "A newer version … Reload", never "storage refused", which this upgrade fits as it is. Added (end
> council reliability 4): a test that a version-1 connection with no `blocking` handler holds the
> upgrade, and the app still draws at once, with the "close other tabs" notice.
>
> **Forward (Phase 2 start):** rewritten by the re-plan (2026-12-02; Phase 2 Q&A item 3: no token
> until Phase 7). Nothing in Phase 2 commits, so nothing deletes a review: `listUnsavedRecords`,
> `deleteUnsaved` and their test move to Phase 7's Task 8 (the save that deletes exactly what it
> committed, council R3), and `RepoChoice`, `getRepoChoice`, `setRepoChoice`, the `'publicLogs'`
> meta key and their test to Phase 7's Task 7 (the public-repo question, council G3); `meta` is a
> keyless store, so adding a key there later needs no version 3. In their place, the per-repo
> answer "This repo's progress is mine" (`isMine`, `setMine`, meta `'mine'`), keyed by Task 0a's
> `repoKey`, not a hand-lowered string (simplicity 2): the ruling on S55 without a token (Phase 2
> Q&A, *Decided without Dan*), default no, which Task 9 reads. A cached log keeps the lines it
> can't read beside its events (`LogRecord.problems`; start council reliability 3), so a log with a
> bad line is cached, never dropped whole. The `logs` store stays in version 2: Task 9 caches the
> logs of repos answered "mine", and Phase 7 needs the sha. Finishing a Remove now comes after this
> task (Task 8a) and keeps its mark in the repos list, so the meta line quoted below is Phase 1's,
> with no `'removing'`. No summaries store joins the upgrade (simplicity 3: summaries go to Later,
> the spec's S67). The close message's tier is 1 (listing run R9).

**Tier:** 1 (raised from 2 by Phase 1's retro: it stores, merges or deletes a learner's data) · **Scenarios:** S25 and S55 (the device side: a device-only log lives here, and no repo's log is the learner's until the learner says so) · **Council:** R4 (the two-tab upgrade), R8 (which decks have progress); start council reliability 3 (a cached log keeps its problems), simplicity 2 (the answer keyed by `repoKey`)

Listing run: 2026-12-02, at Phase 2's start (`listing-run.md`): as first written, `reviews.test.ts` 8 of 8 and `upgrade.test.tsx` 1 of 1, also without the deferred tasks. As rewritten here, in the scratch build described under Task 6: `reviews.test.ts` 8 of 8 and `upgrade.test.tsx` 1 of 1 (Phase 1's store tests green), with the whole suite and lint as Task 6 gives them. Not run there: the build and the browser tests.

**Files:**
- Create: `src/store/reviews.ts`
- Modify: `src/store/db.ts` (version 2: `unsaved` and `logs`; `'mine'` in `meta`), `src/store/index.ts`
- Test: `src/store/reviews.test.ts`, `src/ui/upgrade.test.tsx` (the upgrade held by an older tab)

**Interfaces:**
- Consumes: Phase 1's `openDb()`, `resetDb()`, `FlashcardsDB` (its meta store keyed `'settings'`,
  `'practice'`, `'repos'` and `skipped:…`), the `if (oldVersion < 1)` upgrade and its `blocking`
  handler (council R4: an older tab closes its connection when a newer version opens, then rejects
  each later open with `SupersededError`), the `blocked` trouble and its "close other tabs" notice,
  `startApp` (`src/ui/start.tsx`: the app draws before the store answers), `Issue` (`src/format`),
  `RepoRef`; Task 0a's `repoKey` (`src/github`); Task 6's `LogEvent`.
- Produces: `addUnsaved(deckId: string, e: LogEvent): Promise<void>`,
  `listUnsaved(deckId: string): Promise<LogEvent[]>` (in the order added),
  `putLog(deckId: string, events: LogEvent[], sha: string | null, problems?: Issue[]): Promise<void>`
  (the committed file as last read: its readable events, its sha, and its unreadable lines,
  `[]` when left out), `getLog(deckId: string): Promise<{ events: LogEvent[]; sha: string | null; problems: Issue[] } | undefined>`;
  **added** `progressDeckIds(): Promise<string[]>` (every deck id with events kept here or a cached
  log, for the Library's orphaned progress), `isMine(ref: RepoRef): Promise<boolean>` and
  `setMine(ref: RepoRef, mine: boolean): Promise<void>` (by `repoKey`: any case, any branch or
  folder; no repo is mine until answered; a record that isn't a list counts as none); in `db.ts`,
  `UnsavedRecord`, `LogRecord` (with `problems: Issue[]`), `DB_VERSION = 2`, and the meta line:

  ```ts
    meta: {
      key: 'settings' | 'practice' | 'repos' | 'mine' | `skipped:${string}`;
      value: Settings | PracticeChoices | RepoRef[] | Record<string, { sha: string; reason: string }> | string[];
    };
  ```

  (Task 8a and Task 13 quote it as this task leaves it.)
- Moved to Phase 7: `listUnsavedRecords`, `deleteUnsaved` (its Task 8), `RepoChoice`,
  `getRepoChoice`, `setRepoChoice` and `'publicLogs'` (its Task 7).

Until Phase 7 nothing is committed, so every review a deck gets stays in `unsaved` for good: the
device-only log of a deck whose repo isn't the learner's (someone else's repo, this app's own
decks, a pasted deck), and the reviews of the learner's own decks until they are exported and
committed by hand. `putLog` is called only for a repo answered "This repo's progress is mine"
(Task 9), so a cached log on the device is the record that it was.

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [x] **Step 1: Write the failing test,** `src/store/reviews.test.ts`:

  ```ts
  import { openDB } from 'idb';
  import { beforeEach, describe, expect, it } from 'vitest';
  import type { LogEvent } from '../progress/types';
  import { openDb, resetDb } from './db';
  import { addUnsaved, getLog, isMine, listUnsaved, progressDeckIds, putLog, setMine } from './reviews';

  const review = (time: string, key: string): LogEvent => ({ time, key, event: 'review', direction: 'A>B', grade: 'good' });

  beforeEach(async () => {
    await resetDb();
  });

  describe('unsaved reviews', () => {
    it('are kept per deck, in the order added', async () => {
      await addUnsaved('deck-1', review('2026-12-01T09:02:00.000Z', 'b'));
      await addUnsaved('deck-2', review('2026-12-01T09:00:00.000Z', 'x'));
      await addUnsaved('deck-1', review('2026-12-01T09:01:00.000Z', 'a'));
      expect((await listUnsaved('deck-1')).map((e) => e.key)).toEqual(['b', 'a']);
      expect((await listUnsaved('deck-2')).map((e) => e.key)).toEqual(['x']);
      expect(await listUnsaved('deck-3')).toEqual([]);
    });

    it('keep every kind of event as it was given', async () => {
      const events: LogEvent[] = [
        { time: '2026-12-01T09:00:00.000Z', key: '行 · xíng', event: 'review', direction: 'A>B', grade: 'hard', typed: 'Pinyin: chá' },
        { time: '2026-12-01T09:01:00.000Z', key: 'a', event: 'rename', newKey: 'b' },
        { time: '2026-12-01T09:02:00.000Z', key: '', event: 'rename-side', from: 'A', to: 'C' },
      ];
      for (const e of events) await addUnsaved('d', e);
      expect(await listUnsaved('d')).toEqual(events);
    });
  });

  describe('the cached committed log', () => {
    it('is stored per deck with its sha and the lines it cannot read, and replaced on the next put (start council reliability 3)', async () => {
      const problem = { line: 2, message: '"great" is not a grade (again, hard, good or easy).' };
      expect(await getLog('deck-1')).toBeUndefined();
      await putLog('deck-1', [review('2026-12-01T09:00:00.000Z', 'a')], 'a'.repeat(40));
      await putLog('deck-2', [review('2026-12-01T09:00:00.000Z', 'b')], 'c'.repeat(40), [problem]);
      await putLog('deck-3', [], null);
      expect(await getLog('deck-1')).toEqual({ events: [review('2026-12-01T09:00:00.000Z', 'a')], sha: 'a'.repeat(40), problems: [] });
      expect(await getLog('deck-2')).toEqual({ events: [review('2026-12-01T09:00:00.000Z', 'b')], sha: 'c'.repeat(40), problems: [problem] });
      expect(await getLog('deck-3')).toEqual({ events: [], sha: null, problems: [] });
      await putLog('deck-2', [], 'b'.repeat(40));
      expect(await getLog('deck-2')).toEqual({ events: [], sha: 'b'.repeat(40), problems: [] });
    });
  });

  describe('progress the device holds', () => {
    it('lists every deck id with unsaved events or a cached log, once', async () => {
      await addUnsaved('b', review('2026-12-01T09:00:00.000Z', 'x'));
      await addUnsaved('b', review('2026-12-01T09:01:00.000Z', 'y'));
      await putLog('a', [], null);
      await putLog('b', [], null);
      expect(await progressDeckIds()).toEqual(['a', 'b']);
    });

  });

  describe('"This repo\'s progress is mine" (S55: no repo is, until the learner says so)', () => {
    it('is kept per repo, whatever the case, branch or folder it was named with', async () => {
      expect(await isMine({ owner: 'Deck-Owner', repo: 'Decks' })).toBe(false);
      await setMine({ owner: 'Deck-Owner', repo: 'Decks', branch: 'main', folder: 'hsk1' }, true);
      await setMine({ owner: 'deck-owner', repo: 'other' }, true);
      expect(await isMine({ owner: 'deck-owner', repo: 'decks' })).toBe(true);
      expect(await isMine({ owner: 'deck-owner', repo: 'decks-2' })).toBe(false);
      await setMine({ owner: 'deck-owner', repo: 'DECKS' }, false);
      expect(await isMine({ owner: 'Deck-Owner', repo: 'Decks' })).toBe(false);
      expect(await isMine({ owner: 'Deck-Owner', repo: 'Other' })).toBe(true);
    });

    it('counts a record that is not a list of repos as none, and the next answer replaces it (fails closed)', async () => {
      await (await openDb()).put('meta', { 'deck-owner/decks': true } as unknown as string[], 'mine');
      expect(await isMine({ owner: 'deck-owner', repo: 'decks' })).toBe(false);
      await setMine({ owner: 'deck-owner', repo: 'other' }, true);
      expect(await isMine({ owner: 'deck-owner', repo: 'other' })).toBe(true);
      expect(await isMine({ owner: 'deck-owner', repo: 'decks' })).toBe(false);
    });
  });

  describe('the database upgrade', () => {
    async function phase1Database() {
      const v1 = await openDB('flashcards', 1, {
        upgrade(db) {
          db.createObjectStore('decks', { keyPath: 'id' });
          db.createObjectStore('media', { keyPath: 'url' });
          db.createObjectStore('meta');
        },
        // As Phase 1's openDb does (council R4): give way when a newer version opens.
        blocking() {
          v1.close();
        },
      });
      await v1.put('decks', { id: 'kept' });
      return v1;
    }

    it('adds the two stores to a Phase 1 database and keeps its decks', async () => {
      (await phase1Database()).close();
      await addUnsaved('kept', review('2026-12-01T09:00:00.000Z', 'a'));
      const db = await openDb();
      expect(db.version).toBe(2);
      expect(await db.get('decks', 'kept')).toEqual({ id: 'kept' });
      expect(await listUnsaved('kept')).toHaveLength(1);
    });

    it('upgrades while another tab still has version 1 open (council R4)', async () => {
      await phase1Database();
      await addUnsaved('kept', review('2026-12-01T09:00:00.000Z', 'a'));
      const db = await openDb();
      expect(db.version).toBe(2);
      expect(await db.get('decks', 'kept')).toEqual({ id: 'kept' });
    });
  });
  ```

  `src/ui/upgrade.test.tsx` (council R4; end council reliability 4: an older tab whose connection
  doesn't give way, as a version-1 tab with no `blocking` handler, holds the upgrade):

  ```tsx
  // DB_VERSION 2 opens while another tab holds version 1 and never closes it. The open waits; the app
  // still draws at once, with the bundled decks, and the notice asks to close the other tab.
  import { act, screen } from '@testing-library/react';
  import { openDB } from 'idb';
  import { afterEach, beforeEach, describe, expect, it } from 'vitest';
  import { DB_VERSION, resetDb } from '../store';
  import { NOTICE_TEXT, notify } from './notices';
  import { startApp } from './start';

  let stop: () => void = () => {};
  beforeEach(async () => {
    notify(null);
    await resetDb();
    window.location.hash = '#/library';
  });
  afterEach(() => {
    act(() => stop());
    document.body.replaceChildren();
  });

  describe('the version 2 upgrade with an older tab open (end council reliability 4)', () => {
    it('draws at once with the bundled decks, and asks for the other tab to close', async () => {
      // An older tab's connection with no blocking handler: it never gives way.
      const v1 = await openDB('flashcards', 1, {
        upgrade(db) {
          db.createObjectStore('decks', { keyPath: 'id' });
          db.createObjectStore('media', { keyPath: 'url' });
          db.createObjectStore('meta');
        },
      });
      try {
        expect(DB_VERSION).toBe(2);
        const root = document.body.appendChild(document.createElement('div'));
        act(() => {
          stop = startApp(root);
        });
        expect(await screen.findByRole('article', { name: 'chendaniely/flashcards decks' })).toBeTruthy();
        expect((await screen.findByRole('alert')).textContent).toContain(NOTICE_TEXT['close-other-tabs']);
      } finally {
        v1.close();
      }
    });
  });
  ```

- [x] **Step 2: Run them; watch them fail.** `make test ARGS=src/store/reviews.test.ts`. Expected:
  FAIL, `Error: Failed to resolve import "./reviews" from "src/store/reviews.test.ts". Does the file exist?`.
  Then `make test ARGS=src/ui/upgrade.test.tsx`: FAIL, `AssertionError: expected 1 to be 2` (with
  version 1 nothing waits; the rest of the test pins the start-up Phase 1 built).
- [x] **Step 3: Write the code.**

  In `src/store/db.ts`, replace

  ```ts
  import type { RepoRef } from '../github';
  ```

  with

  ```ts
  import type { Issue } from '../format';
  import type { RepoRef } from '../github';
  import type { LogEvent } from '../progress/types';
  ```

  then `export const DB_VERSION = 1;` with `export const DB_VERSION = 2;`; then

  ```ts
  export interface FlashcardsDB extends DBSchema {
    decks: { key: string; value: LoadedDeck };
    media: { key: string; value: MediaRecord };
    meta: { key: 'settings' | 'practice' | 'repos' | `skipped:${string}`; value: Settings | PracticeChoices | RepoRef[] | Record<string, { sha: string; reason: string }> };
  }
  ```

  with

  ```ts
  /** A review or rename kept on the device (Phase 2); `id` keeps them in the order they were added. */
  export interface UnsavedRecord {
    id?: number;
    deckId: string;
    event: LogEvent;
  }

  /**
   * A deck's committed log as last read from GitHub: its readable events, its blob SHA (null: none
   * committed yet), and the lines it holds that the app can't read (start council reliability 3).
   */
  export interface LogRecord {
    deckId: string;
    events: LogEvent[];
    sha: string | null;
    problems: Issue[];
  }

  export interface FlashcardsDB extends DBSchema {
    decks: { key: string; value: LoadedDeck };
    media: { key: string; value: MediaRecord };
    meta: {
      key: 'settings' | 'practice' | 'repos' | 'mine' | `skipped:${string}`;
      value: Settings | PracticeChoices | RepoRef[] | Record<string, { sha: string; reason: string }> | string[];
    };
    unsaved: { key: number; value: UnsavedRecord; indexes: { deckId: string } };
    logs: { key: string; value: LogRecord };
  }
  ```

  and, in `upgrade`,

  ```ts
            db.createObjectStore('meta');
          }
  ```

  with

  ```ts
            db.createObjectStore('meta');
          }
          if (oldVersion < 2) {
            db.createObjectStore('unsaved', { keyPath: 'id', autoIncrement: true }).createIndex('deckId', 'deckId');
            db.createObjectStore('logs', { keyPath: 'deckId' });
          }
  ```

  `src/store/reviews.ts`:

  ```ts
  import type { Issue } from '../format';
  import { repoKey, type RepoRef } from '../github';
  import type { LogEvent } from '../progress/types';
  import { openDb } from './db';

  // Reviews kept on the device, each deck's committed log as last read, and the repos the learner has
  // said hold their own progress. Until sign-in (Phase 7) nothing here is committed: every review stays
  // in `unsaved` for good, and a log is cached only for a repo answered "This repo's progress is mine"
  // (S55: no other repo's log is ever read as the learner's).

  /** Keeps one event for a deck on the device. */
  export async function addUnsaved(deckId: string, e: LogEvent): Promise<void> {
    await (await openDb()).add('unsaved', { deckId, event: e });
  }

  /** A deck's events kept on the device, in the order they were added. */
  export async function listUnsaved(deckId: string): Promise<LogEvent[]> {
    const records = await (await openDb()).getAllFromIndex('unsaved', 'deckId', deckId);
    return records.sort((a, b) => (a.id ?? 0) - (b.id ?? 0)).map((r) => r.event);
  }

  /** Every deck id the device holds progress for: events kept here, or a cached log. */
  export async function progressDeckIds(): Promise<string[]> {
    const db = await openDb();
    const ids = new Set<string>();
    let cursor = await db.transaction('unsaved').store.index('deckId').openKeyCursor(null, 'nextunique');
    while (cursor) {
      ids.add(cursor.key);
      cursor = await cursor.continue();
    }
    for (const id of await db.getAllKeys('logs')) ids.add(id);
    return [...ids].sort();
  }

  /**
   * Caches a deck's committed log as just read: its readable events, its blob sha (null: no log
   * committed yet) and the lines it can't read (start council reliability 3). Only for a log that is
   * the learner's own.
   */
  export async function putLog(deckId: string, events: LogEvent[], sha: string | null, problems: Issue[] = []): Promise<void> {
    await (await openDb()).put('logs', { deckId, events, sha, problems });
  }

  /** The committed log cached for a deck, if any. */
  export async function getLog(deckId: string): Promise<{ events: LogEvent[]; sha: string | null; problems: Issue[] } | undefined> {
    const record = await (await openDb()).get('logs', deckId);
    return record ? { events: record.events, sha: record.sha, problems: record.problems } : undefined;
  }

  /** The repos answered "This repo's progress is mine", by repoKey; a record that isn't a list counts as none. */
  async function mineKeys(): Promise<string[]> {
    const saved: unknown = await (await openDb()).get('meta', 'mine');
    return Array.isArray(saved) ? saved.filter((key): key is string => typeof key === 'string') : [];
  }

  /** Whether the learner has said this repo's progress is theirs, the repo named in any case (simplicity 2). No until asked. */
  export async function isMine(ref: RepoRef): Promise<boolean> {
    return (await mineKeys()).includes(repoKey(ref));
  }

  /** Keeps the learner's answer for a repo, by repoKey, so every spelling of it gets the same one. */
  export async function setMine(ref: RepoRef, mine: boolean): Promise<void> {
    const db = await openDb();
    const tx = db.transaction('meta', 'readwrite');
    const saved: unknown = await tx.store.get('mine');
    const key = repoKey(ref);
    const others = Array.isArray(saved) ? saved.filter((k): k is string => typeof k === 'string' && k !== key) : [];
    await tx.store.put((mine ? [...others, key] : others).sort(), 'mine');
    await tx.done;
  }
  ```

  Add to the end of `src/store/index.ts`:

  ```ts
  export { addUnsaved, getLog, isMine, listUnsaved, progressDeckIds, putLog, setMine } from './reviews';
  ```

- [x] **Step 4: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC` and `America/New_York`, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests.
- [x] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  feat(store): 🤖 keep reviews on the device, each cached log, and which repos are the learner's

  The database moves to version 2 with two stores: each deck's reviews kept on the device, in
  the order made (until Phase 7 signs in, nothing deletes them), and a cache of each committed log
  as last read, with its blob sha and the lines it can't read, so a log with a bad line is kept
  whole rather than dropped and Review works offline (start council reliability 3). Which repos the
  learner says hold their own progress ("This repo's progress is mine") is kept per repo, in any
  case, under repoKey (simplicity 2); none is until answered, and a record that isn't a list counts
  as none, so no one else's log is ever read as the learner's (S55). The Library can list every deck
  the device holds progress for (council R8). The upgrade keeps every stored deck, also while an
  older tab still holds version 1 open (council R4); one that never gives way holds the upgrade, and
  the app still draws at once and asks for it to close (end council reliability 4).

  New tests failed first with: Error: Failed to resolve import "./reviews" from
  "src/store/reviews.test.ts". Does the file exist? (upgrade.test.tsx: expected 1 to be 2)

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 8
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add src/store/db.ts src/store/reviews.ts src/store/reviews.test.ts src/store/index.ts src/ui/upgrade.test.tsx`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [x] **Step 6: Review, look forward, close.**

  Tier 1: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `TASK_BASE`, its two axes (Standards, Spec) in two subagents, given this task, its scenario rows and the spec; plus the security checklist (secrets, permissions, network exposure, failing closed, injection, logging), one line per item, failing closed read as "no path loses, or silently drops, a learner's reviews, decks or media, whatever the tab, the network or storage does", and also "no repo counts as the learner's unless they said so: a missing or malformed `'mine'` record is none (S55)"; at most one re-review (superpowers' `re-review-prompt.md`). Say at dispatch: "Tier 1; two-axis code-review plus the security checklist; one re-review at most."

  Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Grep the docs for every name this task renamed or removed (`clearUnsaved`, `listUnsavedRecords`, `deleteUnsaved`, `getRepoChoice`, `setRepoChoice`, `publicLogs` outside Phase 7's plan), and for "not yet", "planned", "unverified" where it touched.

  Forward: Tasks 9, 9a, 12–14 consume these functions (Task 9's `refreshLogs` caches through `putLog` with its problems and reads `isMine`; Task 9's Library checkbox calls `setMine`; Task 9a imports through `addUnsaved`; Task 8a and Task 13 quote the meta line as this task leaves it); Phase 6's reminders and backup read through `loadReviewLogs` and `importProgress`; Phase 7's Task 7 adds `RepoChoice` and its meta key back, and its Task 8 adds `listUnsavedRecords` and `deleteUnsaved` and caches each committed log's sha through `putLog`; Phase 5's editor may keep its `rename` lines through `addUnsaved` until Phase 7 commits them (its start council decides). Check their listings; `clearUnsaved` is gone: grep every plan for it.

  Docs: `docs/architecture.md`'s `src/store` block: `putLog` and `getLog` with `problems`; add `progressDeckIds`, `isMine`, `setMine`; `listUnsavedRecords`, `deleteUnsaved`, `getRepoChoice` and `setRepoChoice` shown as Phase 7's; the Overview diagram's store box adds "reviews kept on the device, cached logs".

  Close, in its own commit: tick this task's boxes, set **Now** to the next task, add any "Built differently" note and "Ruling:" lines, put deferred findings on the phase-end list, fill this task's scenarios in the spec's Phase and task column and set their status to `built`. The message:

  ```text
  docs(plan): 🤖 close Task 8: Unsaved reviews, the cached log and the "mine" answer on the device

  Drift: <how the build departed from the plan, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 1
  Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 8
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then the ledger line `Task 8: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) in `.superpowers/sdd/2026-11-30-flashcards-phase-2/progress.md`. CI: the task is closed once a run on its closing commit, or a later one on the branch, is green; a red run reopens it (`docs(plan): 🤖 reopen Task 8: CI red`).

  Carried here from Phase 1, on the file this task touches (fix now if cheap, else the phase-end list): Task 14's "blocking() clears `opening` without a guard" and "R4's failed-open is tested only for a synchronous throw, and `blocked` can't be tested until DB_VERSION 2" (this task's `upgrade.test.tsx` now tests `blocked`); wave 4a's concern 2, "a store call that already held the connection when `blocking` fired fails with `InvalidStateError`, not `SupersededError`, so `reloadDecks` falls back to the bundled decks in that window" (`db.ts`). At the close (Task 8's
  review, Standards F4, Spec M5): `blocked` is tested (`upgrade.test.tsx`); the unguarded
  `opening = null` has no effect, and the error-name mismatch reaches only a function that opens a
  second transaction after an await; both, with the failed open's synchronous-only test, are on the
  phase-end list.

***

### Task 8a: Storage that's bounded: the folder prompt, pruning media, finishing a Remove

> **Ledger note** (incident, 2026-12-02): during the fix round a test run in a scratch clone emptied the main repo's shared `node_modules` (reported by the implementer). Restored with `make -B node_modules`; checked afterwards: tree clean, `node_modules` a real directory, lockfile unchanged, 550 of 550 tests pass. The implementer contract gained a rule: a scratch copy gets its own `node_modules`, never a link to the main repo's. The re-review's N1 (a Library Remove can delete GitHub copies an unreadable entry would cover) is Minor now and Critical once Phase 5 keeps device-only decks, hence the hard forward constraints on Phase 5 Tasks 5 and 10 and Phase 6 Task 5.

> **Built differently (Task 8a, commits ea5ceb0, fc7d9c4, 1cd92c7; fix round 519866f, f63ac56,
> 5b9e911, 99fd7bb, 97f212e):** the listing stays as planned. The three build commits are the
> listing, with `docs/architecture.md` in both build commits as the contract asks (Steps 5 and 10's
> `git add` leave it out), and a new "Removing a repo" sequence diagram there. The Tier 1 review
> changed:
> - **The 10 MB check counts only what a refresh would newly read** (519866f; standards I1, spec M4
>   and M5). Step 8's `refresh.ts` edit asked only when `stored.size === 0` and summed every
>   candidate, so a whole repo added after a folder entry of it, or after a deck saved for it, read
>   every file unasked. As built, it sums the candidates of 2 MB or less that aren't stored and
>   aren't remembered at their SHA as no deck, asks when that is over `LARGE_REPO_BYTES` on a
>   whole-repo entry, and `large` counts those files. So this task's intro bullet and Step 10's
>   message ("the first refresh of a whole repo"), and Step 8's comments on `RefreshReport.large`
>   ("none of its decks stored yet") and `LARGE_REPO_BYTES` ("a whole repo's first refresh")
>   describe the listing: as built, any refresh of a whole repo with more than 10 MB still to read
>   asks. Leaving out the memo'd files is the implementer's call (the re-review found no bypass).
>   `refresh.test.ts` gains two tests.
> - **The prune's guards are tested past a write** (f63ac56; standards I2, spec M1). Step 6's
>   partial-refresh test answered a truncated tree with no files, so no deck was rewritten. It now
>   lists `a.txt` at its new SHA, and two tests cover a limited and a stopped refresh. Each failed
>   when its guard was broken on purpose.
> - **Finishing a Remove spares what a listed entry covers, tested** (5b9e911; spec I1). Step 1's
>   test marked `{ Learner/Kept, folder: 'x' }`, which covers no stored deck. It now marks
>   `{ Learner/Kept, branch: 'main' }`, whose deck names a media file, and checks that both stay.
> - **The repos record is read element by element** (99fd7bb; standards M2). Step 3's `settings.ts`
>   edit (`asRepos`) read it all or nothing, so one element the app can't read listed no entry, and
>   the next Add wrote the record over. As built (`isRepo`, `elementsOf`), `listRepos` skips such an
>   element, every write keeps it, and `listRemovals` gives no mark while one is there. So the
>   intro's "A record that isn't a list of repos holds no mark", as built, reads "a record holding an
>   element the app can't read finishes nothing". The Library's own Remove still deletes against
>   the readable entries only (the implementer's call; re-review N1, Minor, on the phase-end list,
>   with Forward notes on Phases 5 and 6). There are new tests in `removals.test.tsx` and
>   `LibraryPage.test.tsx`.
> - **`docs/architecture.md`** (97f212e; spec I2, spec M6, standards M7):
>   - it now names the prune's deck reads;
>   - `refresh.ts` is a participant in the Remove diagram;
>   - `pruneMedia` sits beside `forgetMedia`;
>   - both sequence diagrams parse. Mermaid 11 ends a message's text at a `;`, so neither had
>     parsed: the progress diagram since before this task, and the new Remove diagram since its
>     build.
>
> The full suite has 550 tests.

> **Rulings (Task 8a's close, decided without Dan):** the folder prompt (R14), the media prune (R15)
> and finishing a Remove by key (R16). Each is logged on the phase Q&A page with why and what it
> costs if wrong, and R14 and R15 are in the spec's *Deck repos*.

> **Forward (Phase 2 start):** rewritten by the re-plan, from the start council and the listing run
> (`.superpowers/sdd/2026-11-30-flashcards-phase-2/listing-run.md`):
> - **Summaries go to Later** (simplicity 3; the spec's S67): they don't lower memory while every
>   deck is ticked, and the folder prompt is the bound. So no `summaries` store, no `DeckSummary`,
>   `listDeckSummaries` or `loadDecks`; `useAppData().decks` stays `LoadedDeck[]`, as Phase 1 built it.
> - **The renamed-branch prune goes to Later** (simplicity 4; the spec's S68), and with it reliability
>   7 (`pruneRepo` trusting a stale list), which only that prune had: moot. `RefreshOptions.entries`
>   goes. A full refresh still prunes the repo's media no deck names.
> - **One threshold for "large": bytes** (simplicity 5), so a vocab repo of many small chapters reads
>   at once.
> - **Storage use moves to Task 14's Settings** (simplicity 6).
> - **Finishing a Remove moves here from old Task 0** (simplicity 1: "8a already owns refresh,
>   pruning and start-up order"), **as a mark in the repos list** (simplicity 7): one write takes the
>   entry off the Library's list and marks it, so there is no `'removing'` meta key, no
>   `getSavedRepos`, and no order between two writes. `listRepos()` leaves marked entries out.
> - **Key ranges** (start council reliability 6): Refresh, Remove and finishing a Remove read deck ids,
>   and a refresh loads a stored deck only when its file comes up, one at a time; nothing here calls
>   `listDecks()`. Test: finishing a Remove reads no deck.
> - **Listing run R4** (a quoted line's indentation): moot, since the AppData edit it quoted was the
>   summaries'; this task's AppData edit quotes Phase 1's line as it is. **R5** (the StudyPage flake):
>   both causes were the summaries' (`useLoadedDecks` and the chained `loadDecks`), which this task no
>   longer has; the run's third fix stays (StudyPage.test's `openStudy` waits for the card), with
>   reliability 10's `asyncUtilTimeout`, and step 12 runs the full suite ten times. **R9:** the close
>   message says `Tier: 1`.

> **Forward (Phase 2, Task 0a):** Task 0a's review made clearing a repo read stored keys in any case,
> as `sameRepo`, `covers` and this task's `inRepo` do (standards I2): `forgetMedia` matches keys with
> `src/github`'s `isRepoMedia(key, repo)` and `forgetSkipped` compares in lower case, and Add refuses
> a second spelling of a listed repo. `pruneMedia` (step 8) follows the same rule, scanning the media
> keys with `isRepoMedia` rather than deleting `mediaPrefixes`' ranges, so it prunes a repo's
> unnamed media in every spelling; `pruneRepo`'s kept set already names every spelling's decks (it
> reads ids through `inRepo`). `media.ts` already imports `isRepoMedia`. Consumes names it in place
> of `mediaPrefixes`, which nothing here uses now.

**Tier:** 1 (raised from 2 by Phase 1's retro: it stores, merges or deletes a learner's data) ·
**Scenarios:** none of its own; S61 (a refresh costs only the decks) and S12 (offline study of what
was shown) must still hold, and S43's new deck in a repo the Library doesn't list stays ·
**Council:** end council reliability 6, 7, 8 (8 to Later); rereview 4a Minor 2; start council
reliability 6, 10, simplicity 1, 3–7; listing run R4, R5, R9

Listing run: 2026-12-02, at Phase 2's start (`listing-run.md`): old Task 8a ran green file by file
(`summaries` 2, `refresh` 34, `LibraryPage` 30, `StorageUse` 2) after R4's line was fixed by hand,
with the StudyPage flake (R5); old Task 0's removal steps ran green. Rewritten since, by the re-plan;
the rewrite was built and run in a scratch clone of the listing run's (Task 0 without its removal
steps, Tasks 6–8 as the re-plan's contract gives them, then this task): `removals.test.tsx` 8 of 8,
`refresh.test.ts` 35 of 35, `LibraryPage.test.tsx` 30 of 30, the full suite ten runs of ten, also
under `TZ=UTC` and `America/New_York`; `tsc --noEmit` and ESLint clean. Not yet run against Tasks
0a–8 as built.

Phase 1 loads every card of every deck at every start (`listDecks()` in AppData), and its Refresh
and Remove read every deck too: a data-science course repo of forty 2 MB CSV files is about 1 GB
(reliability 7, measured). Nothing deletes media but Remove, so an old copy of every changed file
stays (reliability 6). And closing the app while Remove waits for a refresh leaves the entry's decks
stored with no entry to remove them (rereview 4a, Minor 2). Three green steps, each its own commit:
- **finishing a Remove, by key:** Remove's one write takes the entry off the list and marks it
  (`removing: true` in the record); its last write clears the mark. As the app starts, before it lists
  the decks, each mark left behind deletes the decks it covers that no listed entry covers, and the
  repo's media and memos unless a listed entry names the repo, then goes. Removal-based, not a sweep:
  Phase 5's editor can save a new deck to a repo the Library doesn't list (S43), and that deck stays.
  A record that isn't a list of repos holds no mark, so it finishes nothing. Refresh, Remove and this
  read deck ids, never every deck (`listDeckIds`, `inRepo`, `placesOf`);
- **a large repo asks for a folder, and a full refresh prunes media:** the first refresh of a whole
  repo holding more than 10 MB of deck files reads none and says so, with "Read them all"; a full
  refresh that wrote or deleted a deck deletes the repo's media no stored deck names, on any branch (a
  file kept under no SHA stays);
- **the StudyPage guard:** Testing Library waits 5 s, `openStudy` waits for the card, and the full
  suite runs ten times green.

**Files:**
- Create: `src/ui/library/removals.test.tsx`
- Modify: `src/github/ref.ts` (`inRepo`), `src/github/index.ts`, `src/store/db.ts` (the repos record
  is `SavedRepo[]`), `src/store/settings.ts`, `src/store/decks.ts` (`listDeckIds`), `src/store/media.ts`
  (`pruneMedia`), `src/store/index.ts`, `src/ui/library/refresh.ts`, `src/ui/library/LibraryPage.tsx`,
  `src/ui/AppData.tsx`, `src/test/setup.ts`
- Test (changed): `src/ui/library/refresh.test.ts`, `src/ui/library/LibraryPage.test.tsx`,
  `src/ui/study/StudyPage.test.tsx`

**Interfaces:**
- Consumes: Task 0a's `repoKey`, `entryKey`, `deckId`, `deckPathOf`, `repoPrefix`, `mediaKey`,
  `isRepoMedia`, `sameRepo`; Task 0b's `RefreshReport` (no `decks`) and `LoadedDeck.flagged`; Task
  8's meta line (`'mine'`, `string[]`); Phase 1's `refreshRepo(ref, signal?)`, `forgetRepo(ref,
  remaining?)`, `covers`, `inFolder`, `deckLocation`, `getDeck`, `putDeck`, `removeDeck`, `listRepos`,
  `saveRepos`, `forgetMedia`, `runRefresh`, `stopRefresh`, AppData's start-up list.
- Produces (Tasks 9 and 14, and Phases 3–6, use these):
  - `src/github`: `inRepo(id: string, ref: Pick<RepoRef, 'owner' | 'repo'>): { branch: string; path:
    string } | null` (a store id's branch and path, when it is one of the repo's decks, in any case).
  - `src/store`: `interface SavedRepo extends RepoRef { removing?: true }` (the repos record);
    `listRepos()` leaves marked entries out; `saveRepos(repos)` keeps the marked ones;
    `markRemoval(ref)`, `clearRemoval(ref)`, `listRemovals(): Promise<RepoRef[]>` (one write each);
    `listDeckIds(prefix?: string): Promise<string[]>` (by key range, no deck read);
    `pruneMedia(repo, keep: Set<string>): Promise<number>`.
  - `src/ui/library/refresh.ts`: `placesOf(ref): Promise<Pick<LoadedDeck, 'id' | 'repo' | 'path'>[]>`
    (the stored decks an entry covers, from their ids); `finishRemovals(): Promise<number>` (run as the
    app starts, before the decks are listed); `refreshRepo(ref, signal?, opts?: RefreshOptions)` with
    `interface RefreshOptions { all?: boolean }`; `RefreshReport.large?: { files: number; bytes:
    number }`; `LARGE_REPO_BYTES = 10_000_000`. The Library's button "Read them all".
  - `useAppData().decks` stays `LoadedDeck[]` (no summaries, no `loadDecks`).

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [x] **Step 1: Write the failing tests: finishing a Remove, by key** (rereview 4a, Minor 2; start
  council reliability 6, simplicity 7). `src/ui/library/removals.test.tsx`:

  ```tsx
  import { render, screen } from '@testing-library/react';
  import { beforeEach, describe, expect, it, vi } from 'vitest';
  import { parseDeck } from '../../format';
  import { inRepo } from '../../github';
  import { getMedia, listDecks, listRemovals, listRepos, markRemoval, mediaKey, openDb, putDeck, putMedia, resetDb, saveRepos, type LoadedDeck } from '../../store';
  import { AppDataProvider, useAppData } from '../AppData';
  import { finishRemovals, forgetRepo } from './refresh';

  const read = parseDeck('#columns:A|B\nx|y\n', 'a.txt');
  if (!read.ok) throw new Error('fixture does not read');
  const stored = (id: string, repo: LoadedDeck['repo'], path: string): LoadedDeck => ({
    id, repo, path, url: `https://example.org/${path}`, sha: null, deck: read.deck, flagged: [], fetchedAt: '2026-12-01T00:00:00.000Z',
  });
  const kept = stored('learner/kept@main:a.txt', { owner: 'learner', repo: 'kept', branch: 'main' }, 'a.txt');
  const gone = stored('learner/gone@main:hsk1/a.txt', { owner: 'learner', repo: 'gone', branch: 'main' }, 'hsk1/a.txt');
  // A new deck Phase 5's editor saved to a repo the Library doesn't list (S43).
  const unlisted = stored('learner/new-decks@main:words.txt', { owner: 'learner', repo: 'new-decks', branch: 'main' }, 'words.txt');
  const pasted = stored('local:pasted-1.txt', null, 'pasted-1.txt');
  const goneMedia = mediaKey({ owner: 'learner', repo: 'gone', branch: 'main' }, 'hsk1/m.svg', 's1');
  const ids = async () => (await listDecks()).map((loaded) => loaded.id).sort();

  /** The ids of the decks the app lists, less the bundled ones, once the store has answered. */
  function ListedIds() {
    const { decks, ready } = useAppData();
    return ready ? <p>{decks.filter((loaded) => !loaded.id.startsWith('chendaniely/')).map((loaded) => loaded.id).join(' ')}</p> : null;
  }

  /** The decks store's getAll calls since the spy began: none means no deck was read whole. */
  function deckReads() {
    const getAll = vi.spyOn(IDBObjectStore.prototype, 'getAll');
    const get = vi.spyOn(IDBObjectStore.prototype, 'get');
    return () => [...getAll.mock.contexts, ...get.mock.contexts].filter((store) => (store as IDBObjectStore).name === 'decks').length;
  }

  beforeEach(async () => {
    await resetDb();
    for (const deck of [kept, gone, unlisted, pasted]) await putDeck(deck);
    await putMedia(goneMedia, new Blob(['<svg xmlns="http://www.w3.org/2000/svg"/>']));
    await saveRepos([{ owner: 'learner', repo: 'kept' }, { owner: 'learner', repo: 'gone', folder: 'hsk1' }]);
  });

  describe('a Remove the app closed during (rereview 4a, Minor 2)', () => {
    it("one write takes the entry off the Library's list and marks it", async () => {
      await markRemoval({ owner: 'learner', repo: 'gone', folder: 'hsk1' });
      expect(await listRepos()).toEqual([{ owner: 'learner', repo: 'kept' }]);
      expect(await listRemovals()).toEqual([{ owner: 'learner', repo: 'gone', folder: 'hsk1' }]);
      // The Library saving its list meanwhile keeps the mark.
      await saveRepos([{ owner: 'learner', repo: 'kept' }, { owner: 'learner', repo: 'more' }]);
      expect(await listRemovals()).toEqual([{ owner: 'learner', repo: 'gone', folder: 'hsk1' }]);
    });

    it('is finished at the next start: its decks and media go, and so does its mark', async () => {
      await markRemoval({ owner: 'learner', repo: 'gone', folder: 'hsk1' });
      expect(await finishRemovals()).toBe(1);
      expect(await ids()).toEqual([kept.id, unlisted.id, pasted.id].sort());
      expect(await getMedia(goneMedia)).toBeUndefined();
      expect(await listRemovals()).toEqual([]);
      expect(await listRepos()).toEqual([{ owner: 'learner', repo: 'kept' }]);
    });

    it('leaves a deck saved for a repo the Library does not list, at every start (S43)', async () => {
      expect(await finishRemovals()).toBe(0);
      expect(await ids()).toEqual([kept.id, gone.id, unlisted.id, pasted.id].sort());
    });

    it('keeps the decks of a marked entry another listed entry still covers, and clears the mark', async () => {
      await saveRepos([{ owner: 'learner', repo: 'kept' }, { owner: 'Learner', repo: 'Kept', folder: 'x' }]);
      await markRemoval({ owner: 'Learner', repo: 'Kept', folder: 'x' });
      await finishRemovals();
      expect(await ids()).toContain(kept.id);
      expect(await listRemovals()).toEqual([]);
    });

    it("never runs on a record that isn't a list of repos: nothing goes, and the record stays as it was", async () => {
      await (await openDb()).put('meta', [{ owner: 'learner' }, { owner: 'learner', repo: 'gone', removing: true }] as never, 'repos');
      expect(await finishRemovals()).toBe(0);
      expect(await ids()).toHaveLength(4);
      expect(await (await openDb()).get('meta', 'repos')).toEqual([{ owner: 'learner' }, { owner: 'learner', repo: 'gone', removing: true }]);
    });

    it('start council reliability 6: finishing a Remove reads deck ids, never a deck', async () => {
      await markRemoval({ owner: 'learner', repo: 'gone', folder: 'hsk1' });
      const reads = deckReads();
      await finishRemovals();
      await forgetRepo({ owner: 'learner', repo: 'kept' });
      expect(reads()).toBe(0);
      expect(await ids()).toEqual([unlisted.id, pasted.id].sort());
    });

    it('runs as the app starts, before it lists the decks', async () => {
      await markRemoval({ owner: 'learner', repo: 'gone', folder: 'hsk1' });
      render(
        <AppDataProvider>
          <ListedIds />
        </AppDataProvider>,
      );
      expect((await screen.findByText(/local:pasted-1\.txt/)).textContent).toBe([kept.id, unlisted.id, pasted.id].sort().join(' '));
    });
  });

  describe("a store id's repo, branch and path (inRepo)", () => {
    it('reads them from the id, the repo in any case', () => {
      expect(inRepo('Learner/Chinese@feature/x:hsk1/ch3.txt', { owner: 'learner', repo: 'chinese' })).toEqual({ branch: 'feature/x', path: 'hsk1/ch3.txt' });
      expect(inRepo('learner/chinese-2@main:a.txt', { owner: 'learner', repo: 'chinese' })).toBeNull();
      expect(inRepo('local:pasted-1.txt', { owner: 'learner', repo: 'chinese' })).toBeNull();
    });
  });
  ```

  In `src/ui/library/LibraryPage.test.tsx`, replace

  ```tsx
  import { getDeck, listDecks, listRepos, putDeck, resetDb, saveRepos, type LoadedDeck } from '../../store';
  ```

  with

  ```tsx
  import { getDeck, listDecks, listRemovals, listRepos, putDeck, resetDb, saveRepos, type LoadedDeck } from '../../store';
  ```

  then replace

  ```tsx
        await new Promise((resolve) => setTimeout(resolve, 50));
      });

  ```

  with

  ```tsx
        await new Promise((resolve) => setTimeout(resolve, 50));
      });

    it('rereview 4a Minor 2: Remove marks the entry before its wait, and clears the mark once its decks are gone', async () => {
      const { release } = heldGitHub([{ repo: 'marked', files: ['a', 'b'] }], '/marked/contents/b.txt');
      render(<App />);
      await addRepo('marked');
      await waitFor(async () => expect(await getDeck('learner/marked@main:a.txt')).toBeTruthy());
      await userEvent.click(within(screen.getByRole('article', { name: 'learner/marked decks' })).getByRole('button', { name: 'Remove' }));
      // The app closed now would leave the mark, and its next start would finish the Remove.
      await waitFor(async () => expect(await listRemovals()).toEqual([{ owner: 'learner', repo: 'marked' }]));
      expect(await listRepos()).toEqual([]);
      release();
      await waitFor(async () => expect(await listRemovals()).toEqual([]));
      expect(await listDecks()).toEqual([]);
    });

  ```

- [x] **Step 2: Run them; watch them fail.** `make test ARGS=src/ui/library/removals.test.tsx`, then
  `make test ARGS=src/ui/library/LibraryPage.test.tsx`. Expected: FAIL, `TypeError: markRemoval is not
  a function` (and `finishRemovals`, `inRepo`), and in the Library, `TypeError: listRemovals is not a
  function`.
- [x] **Step 3: Write the code.** The id reader joins Task 0a's other id names in `src/github/ref.ts`:

  Add to the end of `src/github/ref.ts`:

  ```ts
  /**
   * The branch and path of a store id when it is one of the repo's decks, the repo in any case as
   * sameRepo reads it; null for any other id ("local:…", another repo). Read from the id alone, so
   * Remove can find a repo's decks without reading one (start council reliability 6).
   */
  export function inRepo(id: string, ref: Pick<RepoRef, 'owner' | 'repo'>): { branch: string; path: string } | null {
    const prefix = `${repoKey(ref)}@`;
    if (id.slice(0, prefix.length).toLowerCase() !== prefix) return null;
    const rest = id.slice(prefix.length);
    const colon = rest.indexOf(':');
    return colon < 0 ? null : { branch: rest.slice(0, colon), path: rest.slice(colon + 1) };
  }
  ```

  Add to the end of `src/github/index.ts`:

  ```ts
  export { inRepo } from './ref';
  ```

  The repos record holds the mark (simplicity 7); the meta line is Task 8's, with `RepoRef[]` now
  `SavedRepo[]`, and `RepoRef` no longer needed in `db.ts`.

  In `src/store/db.ts`, delete

  ```ts
  import type { RepoRef } from '../github';
  ```

  then replace

  ```ts
  import type { PracticeChoices, Settings } from './settings';
  ```

  with

  ```ts
  import type { PracticeChoices, SavedRepo, Settings } from './settings';
  ```

  then replace

  ```ts
      value: Settings | PracticeChoices | RepoRef[] | Record<string, { sha: string; reason: string }> | string[];
  ```

  with

  ```ts
      value: Settings | PracticeChoices | SavedRepo[] | Record<string, { sha: string; reason: string }> | string[];
  ```

  In `src/store/settings.ts`, replace

  ```ts
  import type { RepoRef } from '../github';
  ```

  with

  ```ts
  import { entryKey, type RepoRef } from '../github';
  ```

  then replace

  ```ts
  /** The deck repos the Library lists, besides this app's own decks. */
  export async function listRepos(): Promise<RepoRef[]> {
    return ((await (await openDb()).get('meta', 'repos')) as RepoRef[] | undefined) ?? [];
  ```

  with

  ```ts
  /**
   * A Library entry as the repos record keeps it. `removing` marks an entry whose Remove began and
   * hasn't finished: it is no longer listed, and if the app closed during Remove's wait, the next start
   * finishes it (rereview 4a, Minor 2). The mark lives in the list, so one write both hides the entry
   * and marks it (start council simplicity 7).
   */
  export interface SavedRepo extends RepoRef {
    removing?: true;
  ```

  then replace

  ```ts

  export async function saveRepos(repos: RepoRef[]): Promise<void> {
  ```

  with

  ```ts

  /** The record as kept, or null when it isn't a list of repos (never saved, or not this app's shape). */
  function asRepos(saved: unknown): SavedRepo[] | null {
    const isRef = (ref: unknown) => typeof ref === 'object' && ref !== null && typeof (ref as RepoRef).owner === 'string' && typeof (ref as RepoRef).repo === 'string';
    return Array.isArray(saved) && saved.every(isRef) ? (saved as SavedRepo[]) : null;
  }

  /** An entry without its mark. */
  function unmarked(ref: SavedRepo): RepoRef {
    const { removing, ...entry } = ref;
    void removing;
    return entry;
  }

  /** The deck repos the Library lists, besides this app's own decks: an entry being removed isn't one. */
  export async function listRepos(): Promise<RepoRef[]> {
    return (asRepos(await (await openDb()).get('meta', 'repos')) ?? []).filter((ref) => !ref.removing);
  }

  /** Saves the Library's list; an entry still being removed stays in the record, marked, until its Remove finishes. */
  export async function saveRepos(repos: RepoRef[]): Promise<void> {
  ```

  then replace

  ```ts
    await (await openDb()).put('meta', repos, 'repos');
  ```

  with

  ```ts
    const tx = (await openDb()).transaction('meta', 'readwrite');
    const marked = (asRepos(await tx.store.get('repos')) ?? []).filter((ref) => ref.removing);
    await tx.store.put([...repos, ...marked], 'repos');
    await tx.done;
  ```

  and add to the end of `src/store/settings.ts`:

  ```ts
  /** The entries whose Remove began and hasn't finished; none when the record isn't a list of repos. */
  export async function listRemovals(): Promise<RepoRef[]> {
    return (asRepos(await (await openDb()).get('meta', 'repos')) ?? []).filter((ref) => ref.removing).map(unmarked);
  }

  /** Remove's first write: the entry leaves the list and is marked, in one write (added marked when the record lacks it). */
  export async function markRemoval(ref: RepoRef): Promise<void> {
    const tx = (await openDb()).transaction('meta', 'readwrite');
    const others = (asRepos(await tx.store.get('repos')) ?? []).filter((known) => entryKey(known) !== entryKey(ref));
    await tx.store.put([...others, { ...unmarked(ref), removing: true }], 'repos');
    await tx.done;
  }

  /** Remove's last write, once the entry's decks, media and memos are gone: its mark goes. A record that isn't a list of repos is left as it is. */
  export async function clearRemoval(ref: RepoRef): Promise<void> {
    const tx = (await openDb()).transaction('meta', 'readwrite');
    const saved = asRepos(await tx.store.get('repos'));
    if (saved) await tx.store.put(saved.filter((known) => !(known.removing && entryKey(known) === entryKey(ref))), 'repos');
    await tx.done;
  }
  ```

  In `src/store/decks.ts`, replace

  ```ts

  /** Every deck on the device, ordered by id. */
  ```

  with

  ```ts

  /**
   * Every deck id on the device, or those starting with `prefix` (one repo's branch, say), read by key
   * without loading a deck (start council reliability 6).
   */
  export async function listDeckIds(prefix?: string): Promise<string[]> {
    const db = await openDb();
    return prefix === undefined ? db.getAllKeys('decks') : db.getAllKeys('decks', IDBKeyRange.bound(prefix, `${prefix}\uffff`));
  }

  /** Every deck on the device, ordered by id. */
  ```

  In `src/store/index.ts`, replace

  ```ts
  export type { PracticeChoices, Settings } from './settings';
  ```

  with

  ```ts
  export type { PracticeChoices, SavedRepo, Settings } from './settings';
  ```

  then replace

  ```ts
  export { getDeck, listDecks, putDeck, removeDeck } from './decks';
  ```

  with

  ```ts
  export { getDeck, listDeckIds, listDecks, putDeck, removeDeck } from './decks';
  ```

  then replace

  ```ts
  export { DEFAULT_SETTINGS, getPracticeChoices, getSettings, listRepos, savePracticeChoices, saveRepos, saveSettings } from './settings';
  ```

  with

  ```ts
  export { clearRemoval, DEFAULT_SETTINGS, getPracticeChoices, getSettings, listRemovals, listRepos, markRemoval, savePracticeChoices, saveRepos, saveSettings } from './settings';
  ```

  Refresh reads its entry's decks by id, one at a time as each file comes up; Remove and finishing a
  Remove decide from the ids alone (reliability 6).

  In `src/ui/library/refresh.ts`, replace

  ```ts
  import { defaultBranch, FileTooLargeError, listTree, NotFoundError, RateLimitError, readText, repoPathFromRawUrl, repoPrefix, sameRepo, StatusError, type RepoRef } from '../../github';
  import { forgetMedia, forgetSkipped, getSkipped, listDecks, putDeck, removeDeck, saveSkipped } from '../../store';
  ```

  with

  ```ts
  import { deckId, deckPathOf, defaultBranch, FileTooLargeError, inRepo, listTree, NotFoundError, RateLimitError, readText, repoPathFromRawUrl, repoPrefix, sameRepo, StatusError, type RepoRef } from '../../github';
  import { clearRemoval, forgetMedia, forgetSkipped, getDeck, getSkipped, listDeckIds, listRemovals, listRepos, putDeck, removeDeck, saveSkipped, type LoadedDeck } from '../../store';
  ```

  then replace

  ```ts
    const stored = new Map(
      (await listDecks()).filter((loaded) => loaded.id.startsWith(prefix) && inFolder(ref, loaded.path)).map((loaded) => [loaded.path, loaded]),
    );
  ```

  with

  ```ts
    // The entry's decks by id, read one at a time as their files come up: never every deck on the
    // device, nor all of this repo's at once (start council reliability 6).
    const stored = new Set((await listDeckIds(prefix)).filter((id) => inFolder(ref, deckPathOf(id))));
  ```

  then replace

  ```ts
      let loaded = stored.get(file.path);
  ```

  with

  ```ts
      const id = deckId(ref, branch, file.path);
      let loaded = stored.has(id) ? await getDeck(id) : undefined;
  ```

  then replace

  ```ts
      stored.delete(file.path);
  ```

  with

  ```ts
      stored.delete(id);
  ```

  then replace

  ```ts
      for (const gone of stored.values()) {
  ```

  with

  ```ts
      for (const gone of stored) {
  ```

  then replace

  ```ts
        await removeDeck(gone.id);
  ```

  with

  ```ts
        await removeDeck(gone);
  ```

  then replace

  ```ts
  /**
   * Removes a repo's decks from the device when the Library forgets the entry, except those one of the
  ```

  with

  ```ts
  /**
   * The stored decks an entry covers, each as its id, repo and path, read from the ids alone: no deck
   * is loaded (start council reliability 6). The repo is the entry's, in its spelling, with the deck's
   * branch.
   */
  export async function placesOf(ref: RepoRef): Promise<Pick<LoadedDeck, 'id' | 'repo' | 'path'>[]> {
    const places: Pick<LoadedDeck, 'id' | 'repo' | 'path'>[] = [];
    for (const id of await listDeckIds()) {
      const place = inRepo(id, ref);
      if (place === null) continue;
      const found = { id, repo: { owner: ref.owner, repo: ref.repo, branch: place.branch }, path: place.path };
      if (covers(ref, found)) places.push(found);
    }
    return places;
  }

  /**
   * Removes a repo's decks from the device when the Library forgets the entry, except those one of the
  ```

  then replace

  ```ts
    for (const loaded of await listDecks()) {
      if (covers(ref, loaded) && !remaining.some((other) => covers(other, loaded))) await removeDeck(loaded.id);
  ```

  with

  ```ts
    for (const place of await placesOf(ref)) {
      if (!remaining.some((other) => covers(other, place))) await removeDeck(place.id);
  ```

  and add to the end of `src/ui/library/refresh.ts`:

  ```ts
  /**
   * Finishes each Remove the app closed during (rereview 4a, Minor 2): an entry marked in the saved list
   * when its Remove began loses the decks it covers that no listed entry covers, and its repo's media and
   * memos unless a listed entry names the repo (forgetRepo); then its mark goes. Removal-based: a repo
   * deck that no entry covers and no mark names stays (Phase 5's editor can save a new deck to a repo the
   * Library doesn't list). A record that isn't a list of repos holds no mark, so it finishes nothing. It
   * reads deck ids only, never a deck (start council reliability 6). Returns the Removes it finished.
   */
  export async function finishRemovals(): Promise<number> {
    const marks = await listRemovals();
    if (marks.length === 0) return 0;
    const entries = await listRepos();
    for (const mark of marks) {
      await forgetRepo(mark, entries);
      await clearRemoval(mark);
    }
    return marks.length;
  }
  ```

  Remove marks with one write, and clears the mark once its decks, media and memos are gone:

  In `src/ui/library/LibraryPage.tsx`, replace

  ```tsx
  import { getDeck, listRepos, putDeck, removeDeck, saveRepos, type LoadedDeck } from '../../store';
  ```

  with

  ```tsx
  import { clearRemoval, getDeck, listRepos, markRemoval, putDeck, removeDeck, saveRepos, type LoadedDeck } from '../../store';
  ```

  then replace

  ```tsx
      const next = reposNow.current.filter((known) => entryKey(known) !== entryKey(ref));
      setRepos(next);
      await saveRepos(next);
  ```

  with

  ```tsx
      setRepos(reposNow.current.filter((known) => entryKey(known) !== entryKey(ref)));
      // One write takes the entry off the saved list and marks it: an app closed from here on finishes
      // this Remove at its next start (finishRemovals), rather than keeping the entry's decks with no
      // entry to remove them (rereview 4a, Minor 2; start council simplicity 7).
      await markRemoval(ref);
  ```

  then replace

  ```tsx
      await forgetRepo(ref, remaining);
  ```

  with

  ```tsx
      await forgetRepo(ref, remaining);
      await clearRemoval(ref);
  ```

  The app finishes what a closed Remove left before it lists the decks:

  In `src/ui/AppData.tsx`, replace

  ```tsx
  import { withBuiltinDecks } from './library/builtin';
  ```

  with

  ```tsx
  import { withBuiltinDecks } from './library/builtin';
  import { finishRemovals } from './library/refresh';
  ```

  then replace

  ```tsx
      Promise.all([getSettings(), listDecks()]).then(
  ```

  with

  ```tsx
      // A Remove the app closed during is finished before the first list (rereview 4a, Minor 2); if
      // finishing fails, its marks stay for the next start, and the list is read either way.
      const listed = finishRemovals().then(listDecks, listDecks);
      Promise.all([getSettings(), listed]).then(
  ```

- [x] **Step 4: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC` and `America/New_York`, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests.
- [x] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  fix(library): 🤖 a Remove the app closed during is finished at its next start, reading no deck

  Closing the app while Remove waited for a refresh left the entry's decks stored with no entry to
  remove them (rereview 4a, Minor 2). Remove's first write now takes the entry off the saved list
  and marks it there, one write (start council simplicity 7: no separate journal, no order between
  two writes), and its last write clears the mark. As the app starts, before it lists the decks,
  each mark left behind deletes the decks it covers that no listed entry covers, and the repo's
  media and memos unless a listed entry names the repo. A repo deck no mark names stays, as Phase
  5's editor needs for a new deck in a repo the Library doesn't list; a record that isn't a list of
  repos finishes nothing. Refresh, Remove and this decide from deck ids (listDeckIds, inRepo,
  placesOf), and a refresh reads a stored deck only when its file comes up, so none of them loads
  every deck on the device (start council reliability 6).

  New tests failed first with: TypeError: markRemoval is not a function

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 8a
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add src/github/ref.ts src/github/index.ts src/store/db.ts src/store/settings.ts src/store/decks.ts src/store/index.ts src/ui/library/refresh.ts src/ui/library/LibraryPage.tsx src/ui/AppData.tsx src/ui/library/removals.test.tsx src/ui/library/LibraryPage.test.tsx`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [x] **Step 6: Write the failing tests: a large repo, and what a full refresh prunes** (end council
  reliability 6, 7; start council reliability 6, simplicity 5). GitHub's tree says how large each
  file is, so a canned tree makes a large repo out of small files:

  In `src/ui/library/refresh.test.ts`, replace

  ```ts
  import { getDeck, getMedia, getSkipped, listDecks, mediaKey, putMedia, resetDb } from '../../store';
  ```

  with

  ```ts
  import { getDeck, getMedia, getSkipped, listDecks, mediaKey, putDeck, putMedia, resetDb } from '../../store';
  ```

  then replace

  ```ts

  describe('refreshRepo without a network', () => {
  ```

  with

  ```ts

  describe('a refresh bounded, and pruned (end council reliability 6, 7; start council reliability 6, simplicity 5)', () => {
    /** The next tree GitHub gives says each of these files is `size` bytes: a large repo, without large fixtures. */
    const sized = (fake: FakeGitHub, repo: string, paths: string[], size: number) =>
      fake.answer(`/repos/learner/${repo}/git/trees/main`, {
        status: 200,
        body: { truncated: false, tree: paths.map((path) => ({ path, type: 'blob', sha: fake.sha('learner', repo, path), size })) },
      });

    it('reliability 7: a whole repo with more than 10 MB of deck files asks for a folder before reading any; many small ones do not', async () => {
      const files = Array.from({ length: 7 }, (_, i) => ({ path: `data/f${i}.csv`, text: 'a,b\n1,2\n' }));
      const fake = github('course', files);
      const big = () => sized(fake, 'course', files.map((file) => file.path), 1_500_000);
      big();
      const report = await refreshRepo({ owner: 'learner', repo: 'course' });
      expect(report.large).toEqual({ files: 7, bytes: 10_500_000 });
      expect(report.fetched).toBe(0);
      expect(fake.requests.some((request) => request.includes('/contents/'))).toBe(false);
      expect(await listDecks()).toEqual([]);
      // Read them all reads every file; with decks stored, a refresh asks nothing; a folder never asks.
      big();
      expect((await refreshRepo({ owner: 'learner', repo: 'course' }, undefined, { all: true })).fetched).toBe(7);
      big();
      expect((await refreshRepo({ owner: 'learner', repo: 'course' })).large).toBeUndefined();
      big();
      expect((await refreshRepo({ owner: 'learner', repo: 'course', folder: 'data' })).large).toBeUndefined();
      // Simplicity 5: 45 small chapters are read at once, however many files.
      github('vocab', Array.from({ length: 45 }, (_, i) => ({ path: `hsk${i}.txt`, text: '#columns:A|B\nx|y\n' })));
      expect((await refreshRepo({ owner: 'learner', repo: 'vocab' })).fetched).toBe(45);
    });

    it("reliability 6: a full refresh that changed a deck deletes the repo's media no stored deck names, on any branch", async () => {
      const fake = github('moved', [{ path: 'a.txt', text: '#columns:A|B\nx|![pic](m/new.svg)\n' }, { path: 'm/new.svg', text: SVG }]);
      const ref = { owner: 'learner', repo: 'moved' };
      const old = parseDeck('#columns:A|B\nx|y\n', 'a.txt');
      if (!old.ok) throw new Error('fixture does not read');
      const copy = (branch: string, sha: string, media: Record<string, string>) => ({
        id: `learner/moved@${branch}:a.txt`, repo: { ...ref, branch }, path: 'a.txt', url: `https://raw.githubusercontent.com/learner/moved/${branch}/a.txt`,
        sha, media, deck: old.deck, flagged: [], fetchedAt: '2026-11-01T00:00:00.000Z',
      });
      // An old copy on main, which the refresh rewrites, and a deck kept from another branch.
      await putDeck(copy('main', 'old', { 'm/old.svg': 'o1' }));
      await putDeck(copy('dev', 'd', { 'm/dev.svg': 'd1' }));
      const keys = {
        oldCopy: mediaKey({ ...ref, branch: 'main' }, 'm/old.svg', 'o1'),
        stale: mediaKey({ ...ref, branch: 'main' }, 'm/new.svg', 'stale'),
        current: mediaKey({ ...ref, branch: 'main' }, 'm/new.svg', fake.sha('learner', 'moved', 'm/new.svg') ?? ''),
        noSha: mediaKey({ ...ref, branch: 'main' }, 'm/typed.svg', null),
        otherBranch: mediaKey({ ...ref, branch: 'dev' }, 'm/dev.svg', 'd1'),
        otherRepo: mediaKey({ owner: 'learner', repo: 'other', branch: 'main' }, 'm/x.svg', 's'),
      };
      for (const key of Object.values(keys)) await putMedia(key, new Blob([SVG]));
      await refreshRepo(ref);
      expect((await listDecks()).map((loaded) => loaded.id)).toEqual(['learner/moved@dev:a.txt', 'learner/moved@main:a.txt']);
      const kept: string[] = [];
      for (const [name, key] of Object.entries(keys)) if (await getMedia(key)) kept.push(name);
      expect(kept).toEqual(['current', 'noSha', 'otherBranch', 'otherRepo']);
    });

    it('a partial refresh, or one that changed nothing, deletes no media', async () => {
      const fake = github('still', [{ path: 'a.txt', text: '#columns:A|B\nx|y\n' }]);
      const ref = { owner: 'learner', repo: 'still' };
      await refreshRepo(ref);
      const stale = mediaKey({ ...ref, branch: 'main' }, 'm/old.svg', 'o1');
      await putMedia(stale, new Blob([SVG]));
      await refreshRepo(ref);
      fake.setFile('learner', 'still', 'a.txt', '#columns:A|B\nx|z\n');
      fake.answer('/repos/learner/still/git/trees/main', { status: 200, body: { truncated: true, tree: [] } });
      await refreshRepo(ref);
      expect(await getMedia(stale)).toBeDefined();
    });

    it("start council reliability 6: a refresh reads only its own repo's decks, by id", async () => {
      github('mine', [{ path: 'a.txt', text: '#columns:A|B\nx|y\n' }]);
      const other = parseDeck('#columns:A|B\nx|y\n', 'b.txt');
      if (!other.ok) throw new Error('fixture does not read');
      await putDeck({ id: 'learner/other@main:b.txt', repo: { owner: 'learner', repo: 'other', branch: 'main' }, path: 'b.txt', url: 'https://example.org/b.txt', sha: 'b', deck: other.deck, flagged: [], fetchedAt: '2026-11-01T00:00:00.000Z' });
      await refreshRepo({ owner: 'learner', repo: 'mine' });
      const getAll = vi.spyOn(IDBObjectStore.prototype, 'getAll');
      const get = vi.spyOn(IDBObjectStore.prototype, 'get');
      await refreshRepo({ owner: 'learner', repo: 'mine' });
      expect(getAll.mock.contexts.filter((store) => (store as IDBObjectStore).name === 'decks')).toEqual([]);
      expect(get.mock.calls.filter((_call, i) => (get.mock.contexts[i] as IDBObjectStore).name === 'decks').map(([key]) => key)).toEqual(['learner/mine@main:a.txt']);
    });
  });

  describe('refreshRepo without a network', () => {
  ```

  In `src/ui/library/LibraryPage.test.tsx`, replace

  ```tsx
  describe('Add', () => {
  ```

  with

  ```tsx
  describe('Add', () => {
    it('reliability 7: a whole repo of more than 10 MB of deck files asks for a folder first, and Read them all reads it', async () => {
      const files = Array.from({ length: 7 }, (_, i) => ({ path: `f${i}.csv`, text: 'a,b\n1,2\n' }));
      const fake = new FakeGitHub({ repos: [{ owner: 'learner', repo: 'course', branch: 'main', files }] });
      // GitHub's first tree says each file is 1.5 MB: 10.5 MB in all.
      fake.answer('/repos/learner/course/git/trees/main', {
        status: 200,
        body: { truncated: false, tree: files.map(({ path }) => ({ path, type: 'blob', sha: fake.sha('learner', 'course', path), size: 1_500_000 })) },
      });
      vi.stubGlobal('fetch', fake.fetch);
      render(<App />);
      await userEvent.type(await screen.findByLabelText('Repo'), 'learner/course');
      await userEvent.click(screen.getByRole('button', { name: 'Add' }));
      const entry = await screen.findByRole('article', { name: 'learner/course decks' });
      expect((await within(entry).findByRole('status')).textContent).toMatch(/^This repo holds 7 files that could be decks, 10\.5 MB in all, so none was read yet\./);
      expect(await listDecks()).toEqual([]);
      await userEvent.click(within(entry).getByRole('button', { name: 'Read them all' }));
      await waitFor(async () => expect(await listDecks()).toHaveLength(7));
    });

  ```

- [x] **Step 7: Run them; watch them fail.** `make test ARGS=src/ui/library/refresh.test.ts`, then
  `make test ARGS=src/ui/library/LibraryPage.test.tsx`. Expected: FAIL, `AssertionError: expected
  undefined to deeply equal { files: 7, bytes: 10500000 }` and `AssertionError: expected [ 'oldCopy',
  'stale', 'current', …(3) ] to deeply equal [ 'current', 'noSha', …(2) ]`, and in the Library
  `AssertionError: expected 'Read 7 changed deck files.' to match /^This repo holds 7 files that
  could b…/`. "A partial refresh, or one that changed nothing, deletes no media" and "a refresh reads
  only its own repo's decks, by id" pass already: they guard what step 8 must not break.
- [x] **Step 8: Write the code.** A prune that reads media keys only:

  Add to the end of `src/store/media.ts`:

  ```ts
  /**
   * Deletes the repo's media on every branch, the repo in any case (isRepoMedia, as forgetMedia),
   * except the keys in `keep` and a file kept under no SHA (named before a refresh saw it): a full
   * refresh's pruning (phase 1 end council, reliability 6). Reads keys only, in one transaction.
   * Returns how many files it deleted.
   */
  export async function pruneMedia(repo: RepoRef, keep: Set<string>): Promise<number> {
    const tx = (await openDb()).transaction('media', 'readwrite');
    let removed = 0;
    for (const key of await tx.store.getAllKeys()) {
      if (!isRepoMedia(key, { owner: repo.owner, repo: repo.repo }) || keep.has(key) || !key.includes('#')) continue;
      await tx.store.delete(key);
      removed += 1;
    }
    await tx.done;
    return removed;
  }
  ```

  In `src/store/index.ts`, replace

  ```ts
  export { forgetMedia, getMedia, MEDIA_TYPES, MediaTypeError, putMedia, sniffMediaType } from './media';
  ```

  with

  ```ts
  export { forgetMedia, getMedia, MEDIA_TYPES, MediaTypeError, pruneMedia, putMedia, sniffMediaType } from './media';
  ```

  The refresh's threshold and its prune:

  In `src/ui/library/refresh.ts`, replace

  ```ts
  import { deckId, deckPathOf, defaultBranch, FileTooLargeError, inRepo, listTree, NotFoundError, RateLimitError, readText, repoPathFromRawUrl, repoPrefix, sameRepo, StatusError, type RepoRef } from '../../github';
  import { clearRemoval, forgetMedia, forgetSkipped, getDeck, getSkipped, listDeckIds, listRemovals, listRepos, putDeck, removeDeck, saveSkipped, type LoadedDeck } from '../../store';
  ```

  with

  ```ts
  import { deckId, deckPathOf, defaultBranch, FileTooLargeError, inRepo, listTree, mediaKey, NotFoundError, RateLimitError, readText, repoPathFromRawUrl, repoPrefix, sameRepo, StatusError, type RepoRef } from '../../github';
  import { clearRemoval, forgetMedia, forgetSkipped, getDeck, getSkipped, listDeckIds, listRemovals, listRepos, pruneMedia, putDeck, removeDeck, saveSkipped, type LoadedDeck } from '../../store';
  ```

  then replace

  ```ts
    /** GitHub listed only part of a very large repo: no deck was removed (council R19). */
    truncated: boolean;
  }
  ```

  with

  ```ts
    /** GitHub listed only part of a very large repo: no deck was removed (council R19). */
    truncated: boolean;
    /**
     * Set when a whole repo, refreshed with none of its decks stored yet, holds more than
     * LARGE_REPO_BYTES of deck files: nothing was read, and the Library suggests a folder, or Read them
     * all (phase 1 end council, reliability 7).
     */
    large?: { files: number; bytes: number };
  }

  /** What a refresh may be told: `all` reads a large repo whole. */
  export interface RefreshOptions {
    all?: boolean;
  }
  ```

  then replace

  ```ts
  export const MAX_DECK_BYTES = 2_000_000;
  ```

  with

  ```ts
  export const MAX_DECK_BYTES = 2_000_000;
  /**
   * Past this many bytes of deck files, a whole repo's first refresh asks for a folder before reading:
   * a parsed deck can take tens of MB (reliability 7). Bytes only, not a file count, so a vocab repo
   * of many small chapters reads at once (start council simplicity 5).
   */
  export const LARGE_REPO_BYTES = 10_000_000;
  ```

  then replace

  ```ts
   * write, so nothing it reads comes back after the repo is forgotten (council reliability 5).
  ```

  with

  ```ts
   * write, so nothing it reads comes back after the repo is forgotten (council reliability 5). A
   * whole repo too large to read unasked reads nothing (`large`), unless `opts.all`; a full refresh
   * that changed a deck prunes the repo's media no deck names (pruneRepo).
  ```

  then replace

  ```ts
  export async function refreshRepo(ref: RepoRef, signal?: AbortSignal): Promise<RefreshReport> {
  ```

  with

  ```ts
  export async function refreshRepo(ref: RepoRef, signal?: AbortSignal, opts: RefreshOptions = {}): Promise<RefreshReport> {
  ```

  then replace

  ```ts
    const candidates = files.filter((candidate) => isDeckCandidate(candidate.path) && inFolder(ref, candidate.path));
  ```

  with

  ```ts
    const candidates = files.filter((candidate) => isDeckCandidate(candidate.path) && inFolder(ref, candidate.path));
    // A whole repo read for the first time that holds many MB of deck files (a course repo's data,
    // say) asks for a folder before reading any (reliability 7).
    const bytes = candidates.reduce((sum, file) => sum + (Number.isFinite(file.size) ? file.size : 0), 0);
    if (!opts.all && !ref.folder && stored.size === 0 && bytes > LARGE_REPO_BYTES) {
      return { ...report, large: { files: candidates.length, bytes } };
    }
    // Whether this refresh wrote or deleted a deck: only then can media have lost its last deck.
    let changed = false;
  ```

  then replace

  ```ts
        await putDeck({ ...loaded, media });
  ```

  with

  ```ts
        await putDeck({ ...loaded, media });
        changed = true;
  ```

  then replace

  ```ts
        await removeDeck(gone);
  ```

  with

  ```ts
        await removeDeck(gone);
        changed = true;
  ```

  then replace

  ```ts
      for (const path of Object.keys(memos)) if (!listed.has(path) && inFolder(ref, path)) delete memos[path];
  ```

  with

  ```ts
      for (const path of Object.keys(memos)) if (!listed.has(path) && inFolder(ref, path)) delete memos[path];
      if (changed) await pruneRepo(ref, stopIfAborted);
  ```

  then replace

  ```ts
    await remember();
    return report;
  }
  ```

  with

  ```ts
    await remember();
    return report;
  }

  /**
   * After a full refresh that wrote or deleted a deck (reliability 6): the repo's media that no deck
   * the device keeps names goes, on every branch, so old copies of changed files stop piling up; a
   * file kept under no SHA stays. The repo's decks are read one at a time for the media they name.
   * The decks of a renamed default branch stay until the entry is removed (start council simplicity
   * 4: the spec's Later, S68).
   */
  async function pruneRepo(ref: RepoRef, stopIfAborted: () => void): Promise<void> {
    const named = new Set<string>();
    for (const id of await listDeckIds()) {
      if (inRepo(id, ref) === null) continue;
      const loaded = await getDeck(id);
      if (!loaded?.repo) continue;
      for (const [path, sha] of Object.entries(loaded.media ?? {})) named.add(mediaKey(loaded.repo, path, sha));
    }
    stopIfAborted();
    await pruneMedia(ref, named);
  }
  ```

  The Library says so, and offers Read them all:

  In `src/ui/library/LibraryPage.tsx`, replace

  ```tsx
  function reportText(report: RefreshReport): string {
  ```

  with

  ```tsx
  function reportText(report: RefreshReport): string {
    if (report.large) {
      return `This repo holds ${report.large.files} files that could be decks, ${(report.large.bytes / 1_000_000).toFixed(1)} MB in all, so none was read yet. Remove it and add it again with a folder, or read them all.`;
    }
  ```

  then replace

  ```tsx
    /** Refreshes an entry; `first` (Add's save of the list) runs inside it, so Remove can stop that too. */
    const refresh = (ref: RepoRef, first?: () => Promise<void>) =>
  ```

  with

  ```tsx
    /**
     * Refreshes an entry; `first` (Add's save of the list) runs inside it, so Remove can stop that too.
     * `all` reads a large repo whole (reliability 7).
     */
    const refresh = (ref: RepoRef, first?: () => Promise<void>, all = false) =>
  ```

  then replace

  ```tsx
          return refreshRepo(ref, signal);
  ```

  with

  ```tsx
          return refreshRepo(ref, signal, { all });
  ```

  then replace

  ```tsx
                  {reportText(state.report)}
  ```

  with

  ```tsx
                  {reportText(state.report)}
                  {state.report.large && (
                    <>
                      {' '}
                      <button type="button" className="btn small" onClick={() => void refresh(ref, undefined, true)}>
                        Read them all
                      </button>
                    </>
                  )}
  ```

- [x] **Step 9: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC` and `America/New_York`, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests.
- [x] **Step 10: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  fix(library): 🤖 a large repo asks for a folder, and a full refresh prunes media no deck names

  The first refresh of a whole repo with more than 10 MB of deck files reads none and says so, with
  Read them all: a course repo's data files would each load as a deck of tens of thousands of cards
  (phase 1 end council, reliability 7). Bytes only, not a file count, so a vocab repo of many small
  chapters reads at once (start council simplicity 5). A full refresh that wrote or deleted a deck
  then deletes the repo's media that no stored deck names, on any branch, so old copies of changed
  files stop piling up (reliability 6); a partial, limited or unchanged refresh prunes nothing, and a
  file kept under no SHA stays. A renamed default branch's old decks stay until the entry is
  removed (start council simplicity 4: the spec's Later, S68).

  New tests failed first with: AssertionError: expected undefined to deeply equal { files: 7,
  bytes: 10500000 }

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 8a
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add src/store/media.ts src/store/index.ts src/ui/library/refresh.ts src/ui/library/LibraryPage.tsx src/ui/library/refresh.test.ts src/ui/library/LibraryPage.test.tsx`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [x] **Step 11: The StudyPage guard** (listing run R5; start council reliability 10). No new test:
  the ten runs in step 12 are its check. Testing Library's waits get 5 s, as each test has 20 s:

  In `src/test/setup.ts`, replace

  ```ts
  import { cleanup } from '@testing-library/react';
  ```

  with

  ```ts
  import { cleanup, configure } from '@testing-library/react';
  ```

  then replace

  ```ts
  import { afterAll, afterEach, beforeEach, expect } from 'vitest';
  ```

  with

  ```ts
  import { afterAll, afterEach, beforeEach, expect } from 'vitest';

  // findBy and waitFor give up after 5 s, not Testing Library's 1 s: page tests run many times slower
  // with six suites at once, which is why each test has 20 s (start council reliability 10).
  configure({ asyncUtilTimeout: 5000 });
  ```

  In `src/ui/study/StudyPage.test.tsx`, replace

  ```tsx
    await userEvent.selectOptions(screen.getByLabelText('Start each card from'), 'Hanzi');
  }
  ```

  with

  ```tsx
    await userEvent.selectOptions(screen.getByLabelText('Start each card from'), 'Hanzi');
    // The session restarts with each choice: wait for its card, so no test reads the page between
    // (listing run R5).
    await screen.findByRole('article');
  }
  ```

- [x] **Step 12: Run the full suite ten times.** `for run in 1 2 3 4 5 6 7 8 9 10; do make test || break; done`:
  ten green runs, each with the same count; note the count and any failure in the commit body. A
  failure here is the flake back: load `superpowers:systematic-debugging` before any fix.
- [x] **Step 13: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC` and `America/New_York`, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests.
- [x] **Step 14: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  test(study): 🤖 page tests wait up to 5 s, and Practice's opener waits for the card

  The listing run saw StudyPage's tests fail about one run in four in the full suite (listing run
  R5), from the summaries this task no longer builds. Two guards stay: Testing Library's findBy and
  waitFor give up after 5 s, not 1 s, as each test already has 20 s for a busy machine (start
  council reliability 10), and StudyPage.test's openStudy waits for the session's card after its
  choices, so no test reads the page between. The full suite then ran ten times green, <N> tests
  each.

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 8a
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add src/test/setup.ts src/ui/study/StudyPage.test.tsx`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [x] **Step 15: Review, look forward, close.**

  Tier 1: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `TASK_BASE`, its two axes (Standards, Spec) in two subagents, given this task, the end council's reliability 6, 7 and 8, the start council's reliability 6 and simplicity 3–7, its scenario rows and the spec; plus the security checklist (secrets, permissions, network exposure, failing closed, injection, logging), one line per item, failing closed read as "no path loses, or silently drops, a learner's reviews, decks or media, whatever the tab, the network or storage does"; at most one re-review (superpowers' `re-review-prompt.md`). Say at dispatch: "Tier 1; two-axis code-review plus the security checklist; one re-review at most." The review also checks that deleting fails closed: finishing a Remove deletes only what a mark covers and no listed entry covers, never a deck no mark names (S43's new deck, test), and nothing on a record that isn't a list of repos (test); a partial (truncated), limited, unchanged or aborted refresh prunes nothing (tests); a file kept under no SHA stays.

  Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Grep the docs for every name this task renamed or removed (`getSavedRepos`, `'removing'`, `LARGE_REPO_FILES`, `RefreshOptions.entries`, `summaries`, `DeckSummary`, `loadDecks`, `listDeckSummaries`), and for "not yet", "planned", "unverified" where it touched.

  Forward: Task 9 reads a repo's decks with `placesOf` to read their logs after a refresh; Task 14 edits the Library after this task's Remove and report; Phase 6's backup reads `listRepos()`, which now leaves an entry being removed out; Phases 3–5's listings that read `useAppData().decks` as summaries or call `loadDecks` read whole decks again (sent to their forward look). Check each listing still matches.

  Docs: `docs/architecture.md`: `src/github` gains `inRepo`; `src/store` gains `SavedRepo`, `markRemoval`, `clearRemoval`, `listRemovals`, `listDeckIds`, `pruneMedia` (no `summaries` store); `refreshRepo`'s options and `large`; `finishRemovals` at start-up, in the Library's Remove sequence. The spec's *Deck repos* (the Library): a whole repo of more than 10 MB of deck files asks for a folder first; a full refresh deletes media no deck names. Log both on the phase Q&A page as "decided without Dan" (end council reliability 6, 7) if the re-plan's rulings don't already name them.

  Close, in its own commit: tick this task's boxes, set **Now** to the next task, add any "Built differently" note and "Ruling:" lines, put deferred findings on the phase-end list, fill this task's scenarios in the spec's Phase and task column and set their status to `built`. The message:

  ```text
  docs(plan): 🤖 close Task 8a: Storage that's bounded: the folder prompt, pruning media, finishing a Remove

  Drift: <how the build departed from the plan, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 1
  Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 8a
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then the ledger line `Task 8a: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) in `.superpowers/sdd/2026-11-30-flashcards-phase-2/progress.md`. CI: the task is closed once a run on its closing commit, or a later one on the branch, is green; a red run reopens it (`docs(plan): 🤖 reopen Task 8a: CI red`).

  Carried here from Phase 1, on files this task touches (fix now if cheap, else the phase-end list): wave 4a's "Loading decks… while the store is late" (`StudyPage.tsx`: all-deck Practice waits for the store, so a blocked upgrade, Task 8's two-tab case, leaves Study on "Loading decks…" behind the notice; one fix is to start on the bundled decks after a short wait, and restart when the store answers only if nothing was graded); Task 14's "the MP3 frame-sync check also matches AAC/MP2, and only ID3 is tested" (`src/store/media.ts`); Task 19's "page tests don't show S08's other deck starting from its first side, or S09's Pinyin-out-of-play and random start" (`StudyPage.tsx`); Old Task 0's carried Minors on `refresh.ts` and `LibraryPage.tsx` that its split left with this task: Task 22's "non-deck-extension files aren't listed as skipped" (`refresh.ts`) and Task 23's "Remove on 'On this device' has no failure path" (`LibraryPage.tsx`, `DeckList`'s `onRemove`), unless Task 0b took them.

***

### Task 9: Whose log counts without a token: the "mine" answer, logs read from public repos, colliding logs, progress left behind

> **Ledger note** (S51): R18 (ticking a fork shows a warning naming the parent) points at S51, which is Later: Phase 7 separates logs per learner. Note to Phase 7: the fork warning stands until then.

> **Built differently (Task 9, commits d7069ee; fix round 8103d20, 2bc5cea, 2ab25db, 1cf5137,
> 12f8533, f9e017b):** the listing stays as planned. The build (d7069ee) is the listing, with
> `docs/architecture.md` in the same commit as the contract asks (Step 5's `git add` leaves it out,
> and its message doesn't name it; standards M9). The Tier 1 review changed:
> - **Unticking forgets the repo's cached logs, and one trust rule reads them** (8103d20; standards
>   I1, spec M7). Step 3's `loadReviewLog` returned the cached log "mine or not", so
>   `orphanedProgress` counted a stranger's reviews after an untick, and Task 9a's export would have
>   handed them back through Import. As built, `setMine(ref, false)` deletes the repo's `logs`
>   records in the answer's own transaction, and `loadReviewLog` and `loadReviewLogs` share one
>   private `learnerEvents` (the cached log only while the repo is ticked), the repo read from the id
>   by `src/github`'s new `deckRepoOf`. `orphanedProgress` counts `progressOf`'s `kept` and leaves
>   out a deck with none, so Step 1's R8 test expects 1 for `course`, not 2. A read already under way
>   at an untick can cache the log again; nothing counts it (re-review N2, on the phase-end list).
> - **The box shows the answer the device kept** (2bc5cea; standards I2, spec I1, M3). Step 3's
>   `changeMine` set the keys before `setMine` and left them on a refusal, so an untick refused showed
>   unticked while `isMine` said yes. As built, once `setMine` settles the box is set from `isMine`
>   read back, through functional updates, and a refused change says "That change wasn't kept".
> - **A log's problems are bounded, and a log over 10 MB isn't read** (2ab25db; standards I3, Q&A
>   R17). `readLog` names the first 100 unreadable lines and counts the rest in one more issue, a
>   quote is at most 40 characters, and `refreshLogs` skips a log over `MAX_FILE_BYTES` by the tree's
>   size, keeping the copy read before and naming it on line 0.
> - **Ticking a fork warns** (1cf5137; standards I4, Q&A R18). `src/github`'s `forkOf` reads `fork`
>   and `parent` from the answer `defaultBranch` keeps, and the box says "This repo is a fork of
>   owner/repo; its review logs may be that owner's." after a tick, until the page is left. It never
>   refuses.
> - **The logs read after a refresh are best effort, the store included** (12f8533; standards M1,
>   spec M2): `refreshLogs` never rejects, and both `placesOf` calls are caught, so a refused store
>   no longer fails the refresh or loses its report.
> - **Three claims gained tests** (f9e017b; spec M6): the stored answer on open, no box on this
>   app's panel, one tree for two decks of a repo.
>
> The full suite has 578 tests.

> **Rulings (Task 9's fix round, decided without Dan):** a committed log over 10 MB isn't read, and a
> log names at most 100 unreadable lines (R17); ticking a fork warns and never refuses, until logs are
> kept per learner (R18). Both are logged on the phase Q&A page, with why and what each costs if wrong,
> and in the spec's *Whose log counts*.

> **Forward (Phase 2, Task 8's close):** Task 8's spec review left a note, not counted, for this
> task's own review: `changeMine` ticks the box before `setMine` answers, and when `setMine` rejects
> it shows `storage-failed` but leaves the box ticked. S55 holds, since `logIsMine` reads the store,
> which still says no; but the box shows a tick the device didn't keep. Putting the keys back in the
> `catch` fixes it. The store's names are used as built; nothing else here changed.

> **Forward (Phase 2 start):** rewritten by the re-plan to stand without the token work, which moves to
> Phase 7 (Phase 2 Q&A item 3), from listing-run.md's notes on this task and its S55 ruling:
> - **Whose log counts** is the learner's own answer until Phase 7: each Library entry but this app's
>   own has a checkbox, **"This repo's progress is mine"**, kept per repo by `repoKey` (Task 8's
>   `isMine`, `setMine`), unticked until the learner ticks it. `logIsMine` reads it; `canWrite` and
>   `signedIn` confirm it in Phase 7 (its Task 7). Only for a repo ticked is its committed log read,
>   cached and replayed, so a student studying someone else's repo never gets its owner's log (S55).
> - **Logs are read with no token** (start council goal 2): `refreshLogs` reads one tree per repo and
>   branch, then only the logs whose blob sha changed, through Phase 1's tokenless `listTree` and
>   `readText`. It runs after each Library refresh of an entry, when the box is ticked, and (Task 13)
>   in the background as Review starts. `readCommittedLog` goes to Phase 7, its only caller there.
> - **Never all or nothing** (start council reliability 3): a log with lines this app can't read caches
>   its readable events with the lines named (`problems`), and Review uses them.
> - **`loadReviewLogs` replays a cached log only while the repo is ticked**; `loadReviewLog(deckId)`
>   is everything the device holds, for export and progress left behind.
> - **`progressOf` gives `DeckProgressState`** (start council goal 1): whether the repo is mine, how
>   many reviews the repo's log holds, how many are kept on this device only, and the log's problems.
> - **Collision keys** come from `src/github/ref.ts` (`fileKey`, added here; simplicity 2), not a
>   hand-built lower-cased id.
> - **Tier 1** (reliability 9, security 5): it decides which logs are trusted and replayed.

> **Forward (Phase 2, Task 0a):** Task 0a's review fixes import `repoName` (the Library's labels,
> standards M4) and `safeBranch` (a branch with a ":" refused, M5) into `LibraryPage.tsx`, so step
> 3's replacement of its `src/github` import quotes the line with both.

**Tier:** 1 (it decides which committed logs are read and replayed as the learner's; start council
reliability 9, security 5) · **Scenarios:** S55 (without a token: a repo not ticked "mine", and this
app's own decks, have their committed log ignored and a device-only log used) · **Council:** R7
(colliding log paths), R8 (progress for decks no longer here); start council goal 1, 2, reliability
3, simplicity 2; listing run, Task 9

Listing run: 2026-12-02, at Phase 2's start (`listing-run.md`): old Task 9's `mine.test.ts` ran 11 of
11, but only with deferred Tasks 1–3 (`signIn`, `canWrite`, the fake's `login`, `token` and `calls`).
Rewritten since, by the re-plan, to need none of them; built and run in the re-plan's scratch clone
(Tasks 0 and 6–8a as the contract gives them): `mine.test.ts` 12 of 12, `LibraryMine.test.tsx` 1 of 1,
`LibraryPage.test.tsx` 30 of 30; `tsc --noEmit` and ESLint clean. Not yet run against Tasks 0a–8a as
built.

**Ruling** (logged on the Phase 2 Q&A page as decided without Dan; the spec's *Whose log counts*):
until sign-in arrives, whether a log is the learner's is the learner's answer, "This repo's progress
is mine", per repo, unticked until ticked. A repo not ticked, and this app's own, are never read for
a log: Review uses the device's reviews alone, as S55 expects. For a ticked repo, `loadReviewLogs`
uses the cached committed log merged with the reviews kept on the device, signed out and offline. The
cost if wrong: a student who ticks someone else's repo replays its owner's log until they untick it;
Phase 7's write check confirms the answer.

**Files:**
- Create: `src/progress/mine.ts`
- Modify: `src/github/ref.ts` (`fileKey`), `src/github/index.ts`, `src/progress/index.ts`,
  `src/ui/library/LibraryPage.tsx` (the checkbox, and logs read after a refresh)
- Test: `src/progress/mine.test.ts`, `src/ui/library/LibraryMine.test.tsx`

**Interfaces:**
- Consumes: Task 0a's `repoKey`, `sameRepo`, `entryKey`, `deckId`, `localDeckId`; Phase 1's
  `APP_REPO`, `listTree`, `readText`, `NotFoundError`, `LoadedDeck`, `FakeGitHub` (`requests`,
  `setFile`, `sha`); Task 6's `logPath`, `readLog`, `mergeLogs`, `eventLine`, `writeLog`; Task 8's
  `getLog`, `putLog`, `listUnsaved`, `addUnsaved`, `progressDeckIds`, `isMine`, `setMine`; Task 8a's
  `placesOf` and the Library's `refresh`.
- Produces (Tasks 9a, 12, 13 and 14, Phase 6's reminders and Phase 7's Task 7 use these):
  - `type DeckPlace = Pick<LoadedDeck, 'id' | 'repo' | 'path'>`, which every function below takes for
    a deck;
  - `logIsMine(deck: DeckPlace): Promise<boolean>` (the repo is ticked "mine", and isn't `APP_REPO`);
  - `refreshLogs(decks: DeckPlace[]): Promise<void>` (tokenless and best effort; mine decks only);
  - `loadReviewLog(deckId: string): Promise<LogEvent[]>` (cached log ∪ unsaved);
  - `loadReviewLogs(decks: DeckPlace[]): Promise<Map<string, LogEvent[]>>` (mine: cached ∪ unsaved;
    any other: unsaved alone);
  - `interface DeckProgressState { mine: boolean; inRepo: number; kept: number; problems: Issue[] }`
    and `progressOf(deck: DeckPlace): Promise<DeckProgressState>`;
  - `logCollisions(decks: DeckPlace[]): Map<string, string[]>` (council R7);
  - `orphanedProgress(decks: DeckPlace[]): Promise<{ deckId: string; reviews: number }[]>` (council R8);
  - `src/github`: `fileKey(ref, branch, path): string` (a file's identity in a checkout);
  - the Library's checkbox "This repo's progress is mine" on each repo entry.

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [x] **Step 1: Write the failing tests.** `src/progress/mine.test.ts` (S55; start council goal 1, 2,
  reliability 3; council R7, R8). The fake GitHub is Phase 1's, with no sign-in:

  ```ts
  import { beforeEach, describe, expect, it, vi } from 'vitest';
  import { APP_REPO, deckId, localDeckId, type RepoRef } from '../github';
  import { addUnsaved, getLog, putLog, setMine, type LoadedDeck } from '../store';
  import { resetDb } from '../store/db';
  import { FakeGitHub } from '../test/fake-github';
  import { writeLog } from './log';
  import { loadReviewLogs, logCollisions, logIsMine, orphanedProgress, progressOf, refreshLogs } from './mine';
  import type { LogEvent } from './types';

  const review = (time: string, key: string): LogEvent => ({ time, key, event: 'review', direction: 'Hanzi>English', grade: 'good' });
  const committed = [review('2026-11-20T09:00:00.000Z', '你好')];

  function loaded(repo: (RepoRef & { branch: string }) | null, path = 'hsk1/ch3.txt'): LoadedDeck {
    return {
      id: repo ? deckId(repo, repo.branch, path) : localDeckId(path), repo, path, url: `https://example.test/${path}`, sha: null, flagged: [], fetchedAt: '2026-11-30T00:00:00.000Z',
      deck: { format: 'table', settings: { deck: 'd', sides: ['Hanzi', 'English'], key: ['Hanzi'], directions: [{ prompt: 'Hanzi', reveal: ['English'] }] }, cards: [] },
    };
  }
  const ownRepo = { owner: 'deck-owner', repo: 'decks', branch: 'main' };
  const own = loaded(ownRepo);
  const course = loaded({ owner: 'a-course', repo: 'decks', branch: 'main' });
  const recipe = loaded({ ...APP_REPO, branch: 'main' }, 'decks/chinese.txt');
  const local = loaded(null, 'imported.csv');
  const LOG = 'hsk1/ch3.reviews.tsv';

  let gh: FakeGitHub;
  beforeEach(async () => {
    await resetDb();
    gh = new FakeGitHub({
      repos: [
        { owner: 'deck-owner', repo: 'decks', branch: 'main', files: [{ path: LOG, text: writeLog(committed) }] },
        { owner: 'a-course', repo: 'decks', branch: 'main', files: [{ path: LOG, text: writeLog(committed) }] },
        { owner: APP_REPO.owner, repo: APP_REPO.repo, branch: 'main', files: [{ path: 'decks/chinese.reviews.tsv', text: writeLog(committed) }] },
      ],
    });
    vi.stubGlobal('fetch', gh.fetch);
  });

  describe('whose log counts, without a token (S55; Phase 2 Q&A, decided without Dan)', () => {
    it('a repo is mine only once the learner says so, in any case, and never this app\'s own or a deck on this device', async () => {
      expect(await logIsMine(own)).toBe(false);
      await setMine({ owner: 'Deck-Owner', repo: 'Decks' }, true);
      expect(await logIsMine(own)).toBe(true);
      expect(await logIsMine(course)).toBe(false);
      await setMine(APP_REPO, true);
      expect(await logIsMine(recipe)).toBe(false);
      expect(await logIsMine(local)).toBe(false);
      await setMine(ownRepo, false);
      expect(await logIsMine(own)).toBe(false);
    });

    it("S55: a repo not ticked is never read, and a log cached while it was stops counting once it isn't", async () => {
      await refreshLogs([own, course, recipe, local]);
      expect(gh.requests).toEqual([]);
      await setMine(ownRepo, true);
      await refreshLogs([own]);
      await addUnsaved(own.id, review('2026-12-01T09:00:00.000Z', '谢谢'));
      expect((await loadReviewLogs([own])).get(own.id)?.map((e) => e.key)).toEqual(['你好', '谢谢']);
      await setMine(ownRepo, false);
      expect((await loadReviewLogs([own])).get(own.id)?.map((e) => e.key)).toEqual(['谢谢']);
    });
  });

  describe('refreshLogs (start council goal 2)', () => {
    beforeEach(async () => {
      await setMine(ownRepo, true);
    });

    it('reads the committed log of decks that are mine, with no token, and of no others', async () => {
      await refreshLogs([own, course, recipe, local]);
      expect(await getLog(own.id)).toEqual({ events: committed, sha: gh.sha('deck-owner', 'decks', LOG), problems: [] });
      expect(await getLog(course.id)).toBeUndefined();
      expect(await getLog(recipe.id)).toBeUndefined();
      expect(gh.requests.some((request) => !request.startsWith('/repos/deck-owner/decks/'))).toBe(false);
    });

    it('reads a log again only when its sha changed: one tree a repo, then the changed logs', async () => {
      await refreshLogs([own]);
      gh.requests.length = 0;
      await refreshLogs([own]);
      expect(gh.requests).toEqual(['/repos/deck-owner/decks/git/trees/main?recursive=1']);
      gh.setFile('deck-owner', 'decks', LOG, writeLog([...committed, review('2026-12-01T09:00:00.000Z', '谢谢')]));
      await refreshLogs([own]);
      expect((await getLog(own.id))?.events.map((e) => e.key)).toEqual(['你好', '谢谢']);
    });

    it('reliability 3: a line it can\'t read keeps the readable events, with the line named, never all or nothing', async () => {
      gh.setFile('deck-owner', 'decks', LOG, `${writeLog(committed)}not a log line\n`);
      await refreshLogs([own]);
      expect(await getLog(own.id)).toEqual({
        events: committed,
        sha: gh.sha('deck-owner', 'decks', LOG),
        problems: [{ line: 2, message: '"not a log line" is not a UTC time like 2026-12-01T09:30:00.000Z.' }],
      });
      expect((await progressOf(own)).problems.map((problem) => problem.line)).toEqual([2]);
    });

    it('a log GitHub no longer lists empties the cached copy; a deck with no log caches nothing', async () => {
      await refreshLogs([own]);
      gh.setFile('deck-owner', 'decks', LOG, null);
      await refreshLogs([own]);
      expect(await getLog(own.id)).toEqual({ events: [], sha: null, problems: [] });
      const other = loaded(ownRepo, 'hsk1/ch4.txt');
      await refreshLogs([other]);
      expect(await getLog(other.id)).toBeUndefined();
    });

    it('keeps the cached copy offline, quietly', async () => {
      await putLog(own.id, committed, 'old');
      vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => { throw new TypeError('Failed to fetch'); }));
      await expect(refreshLogs([own])).resolves.toBeUndefined();
      expect(await getLog(own.id)).toEqual({ events: committed, sha: 'old', problems: [] });
    });
  });

  describe('loadReviewLogs: the device only', () => {
    it('offline: a deck that is mine replays its cached log with its unsaved events; any other its unsaved events alone', async () => {
      await setMine(ownRepo, true);
      await putLog(own.id, committed, 'sha-1');
      await addUnsaved(own.id, review('2026-12-01T09:00:00.000Z', '谢谢'));
      await putLog(course.id, committed, 'sha-1');
      await addUnsaved(course.id, review('2026-12-01T09:05:00.000Z', '你好'));
      vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => { throw new TypeError('offline'); }));
      const logs = await loadReviewLogs([own, course, local]);
      expect(logs.get(own.id)?.map((e) => e.key)).toEqual(['你好', '谢谢']);
      expect(logs.get(course.id)).toEqual([review('2026-12-01T09:05:00.000Z', '你好')]);
      expect(logs.get(local.id)).toEqual([]);
    });
  });

  describe('progressOf (start council goal 1)', () => {
    it("counts what the repo's log holds and what is kept on this device only, for a repo that is mine", async () => {
      await setMine(ownRepo, true);
      await putLog(own.id, committed, 'sha-1');
      await addUnsaved(own.id, committed[0] as LogEvent); // already in the repo's log: committed by hand
      await addUnsaved(own.id, review('2026-12-01T09:00:00.000Z', '谢谢'));
      await addUnsaved(own.id, { time: '2026-12-01T09:01:00.000Z', key: '谢谢', event: 'rename', newKey: '谢' });
      expect(await progressOf(own)).toEqual({ mine: true, inRepo: 1, kept: 1, problems: [] });
    });

    it('for any other deck, every review is kept on this device only', async () => {
      await putLog(course.id, committed, 'sha-1');
      await addUnsaved(course.id, review('2026-12-01T09:05:00.000Z', '你好'));
      expect(await progressOf(course)).toEqual({ mine: false, inRepo: 0, kept: 1, problems: [] });
      expect(await progressOf(local)).toEqual({ mine: false, inRepo: 0, kept: 0, problems: [] });
    });
  });

  describe('decks whose logs would be one file (council R7)', () => {
    it('names each with the others, in any case of the repo and the path; this app\'s decks and local ones never', () => {
      const md = loaded({ owner: 'Deck-Owner', repo: 'decks', branch: 'main' }, 'hsk1/CH3.md');
      const collisions = logCollisions([own, md, course, recipe, loaded({ ...APP_REPO, branch: 'main' }, 'decks/chinese.md'), local]);
      expect([...collisions.entries()]).toEqual([
        [own.id, ['hsk1/CH3.md']],
        [md.id, ['hsk1/ch3.txt']],
      ]);
    });
  });

  describe('progress for decks no longer on the device (council R8)', () => {
    it('lists each, with its review count, and none of the decks still here', async () => {
      await addUnsaved(own.id, review('2026-12-01T09:00:00.000Z', '谢谢'));
      await putLog(course.id, committed, 'sha-1');
      await addUnsaved(course.id, review('2026-12-01T09:01:00.000Z', '你好'));
      await addUnsaved(local.id, review('2026-12-01T09:02:00.000Z', '再见'));
      expect(await orphanedProgress([local])).toEqual([
        { deckId: course.id, reviews: 2 },
        { deckId: own.id, reviews: 1 },
      ]);
    });
  });
  ```

  `src/ui/library/LibraryMine.test.tsx` (the box, and the logs a refresh reads):

  ```tsx
  import { render, screen, waitFor, within } from '@testing-library/react';
  import userEvent from '@testing-library/user-event';
  import { beforeEach, describe, expect, it, vi } from 'vitest';
  import { writeLog, type LogEvent } from '../../progress';
  import { getDeck, getLog, isMine, resetDb } from '../../store';
  import { FakeGitHub } from '../../test/fake-github';
  import { App } from '../App';
  import { forgetRefreshes } from './refreshes';

  const review = (time: string, key: string): LogEvent => ({ time, key, event: 'review', direction: 'A>B', grade: 'good' });
  const ID = 'learner/own@main:a.txt';

  let fake: FakeGitHub;
  beforeEach(async () => {
    forgetRefreshes();
    await resetDb();
    fake = new FakeGitHub({
      repos: [{ owner: 'learner', repo: 'own', branch: 'main', files: [{ path: 'a.txt', text: '#columns:A|B\nx|y\n' }, { path: 'a.reviews.tsv', text: writeLog([review('2026-11-20T09:00:00.000Z', 'x')]) }] }],
    });
    vi.stubGlobal('fetch', fake.fetch);
    window.location.hash = '#/library';
  });

  describe("This repo's progress is mine (S55; start council goal 2)", () => {
    it('reads no log until the learner ticks it; then reads it at once, and again at each refresh', async () => {
      render(<App />);
      await userEvent.type(await screen.findByLabelText('Repo'), 'learner/own');
      await userEvent.click(screen.getByRole('button', { name: 'Add' }));
      const entry = await screen.findByRole('article', { name: 'learner/own decks' });
      await waitFor(async () => expect(await getDeck(ID)).toBeTruthy());
      await within(entry).findByRole('status');
      expect(fake.requests.some((request) => request.includes('reviews.tsv'))).toBe(false);
      expect(await getLog(ID)).toBeUndefined();

      const mine = within(entry).getByRole('checkbox', { name: /This repo's progress is mine/ });
      expect((mine as HTMLInputElement).checked).toBe(false);
      await userEvent.click(mine);
      await waitFor(async () => expect((await getLog(ID))?.events.map((e) => e.time)).toEqual(['2026-11-20T09:00:00.000Z']));
      expect(await isMine({ owner: 'Learner', repo: 'Own' })).toBe(true);

      fake.setFile('learner', 'own', 'a.reviews.tsv', writeLog([review('2026-11-20T09:00:00.000Z', 'x'), review('2026-12-01T09:00:00.000Z', 'x')]));
      await userEvent.click(within(entry).getByRole('button', { name: 'Refresh' }));
      await waitFor(async () => expect((await getLog(ID))?.events).toHaveLength(2));
    });
  });
  ```

- [x] **Step 2: Run them; watch them fail.** `make test ARGS=src/progress/mine.test.ts`. Expected:
  FAIL, `Error: Failed to resolve import "./mine" from "src/progress/mine.test.ts". Does the file
  exist?`. Then `make test ARGS=src/ui/library/LibraryMine.test.tsx`: FAIL,
  `TestingLibraryElementError: Unable to find an accessible element with the role "checkbox" and name
  /This repo's progress is mine/`.
- [x] **Step 3: Write the code.** The collision key joins the other id names in `src/github/ref.ts`
  (simplicity 2):

  Add to the end of `src/github/ref.ts`:

  ```ts
  /**
   * The identity of a file in a checkout: the repo in any case, the branch as written, the path in any
   * case, since a Mac or Windows checkout holds `Ch3.reviews.tsv` and `ch3.reviews.tsv` as one file.
   * Two decks whose logs share one are flagged (council R7).
   */
  export function fileKey(ref: Pick<RepoRef, 'owner' | 'repo'>, branch: string, path: string): string {
    return `${repoKey(ref)}@${branch}:${path.toLowerCase()}`;
  }
  ```

  Add to the end of `src/github/index.ts`:

  ```ts
  export { fileKey } from './ref';
  ```

  `src/progress/mine.ts`:

  ```ts
  import type { Issue } from '../format';
  import { APP_REPO, entryKey, fileKey, listTree, NotFoundError, readText, sameRepo, type RepoRef } from '../github';
  import { getLog, isMine, listUnsaved, progressDeckIds, putLog, type LoadedDeck } from '../store';
  import { eventLine, logPath, mergeLogs, readLog } from './log';
  import type { LogEvent } from './types';

  /** Where a deck is, all these functions need of it: a whole deck, or just its id, repo and path. */
  export type DeckPlace = Pick<LoadedDeck, 'id' | 'repo' | 'path'>;

  /**
   * Whether a deck's committed log is the learner's own history (spec, "Whose log counts"): its repo
   * is one the learner ticked "This repo's progress is mine" for in the Library, and isn't this app's
   * own. The answer is no until the learner says so, so a student studying someone else's public repo
   * never replays its owner's log (S55; Phase 2 Q&A, decided without Dan). Phase 7 confirms the answer
   * with the token's write access. Reads the device only.
   */
  export async function logIsMine(deck: DeckPlace): Promise<boolean> {
    const repo = deck.repo;
    if (repo === null || sameRepo(repo, APP_REPO)) return false;
    return isMine(repo);
  }

  /** Groups decks whose log is mine by repo and branch: one tree each. */
  async function mineByBranch(decks: DeckPlace[]): Promise<{ repo: RepoRef; decks: DeckPlace[] }[]> {
    const groups = new Map<string, { repo: RepoRef; decks: DeckPlace[] }>();
    for (const deck of decks) {
      if (deck.repo === null || !(await logIsMine(deck))) continue;
      const repo = { owner: deck.repo.owner, repo: deck.repo.repo, branch: deck.repo.branch };
      const key = entryKey(repo);
      groups.set(key, { repo, decks: [...(groups.get(key)?.decks ?? []), deck] });
    }
    return [...groups.values()];
  }

  /**
   * Reads the committed log beside each deck whose log is mine into the device's cache, with no token
   * (public repos; start council goal 2): one tree per repo and branch, then only the logs whose blob
   * sha differs from the cached one. A log the tree no longer lists empties the cached copy; a deck
   * with none never had one cached. Lines this app can't read are kept with the record, the readable
   * events beside them (start council reliability 3: never all or nothing). Best effort: offline,
   * refused or out of requests, the cache stays as it was. Never reads a log that isn't mine (S55).
   */
  export async function refreshLogs(decks: DeckPlace[]): Promise<void> {
    for (const { repo, decks: group } of await mineByBranch(decks)) {
      try {
        const { files, truncated } = await listTree(repo);
        const shas = new Map(files.map((file) => [file.path, file.sha]));
        for (const deck of group) {
          const path = logPath(deck.path);
          const sha = shas.get(path);
          const cached = await getLog(deck.id);
          if (sha === undefined) {
            // Gone from GitHub (a partial list proves nothing): the cache follows the repo.
            if (!truncated && cached !== undefined && cached.sha !== null) await putLog(deck.id, [], null);
            continue;
          }
          if (cached?.sha === sha) continue;
          let read: { text: string; sha: string };
          try {
            read = await readText(repo, path);
          } catch (error) {
            if (error instanceof NotFoundError) continue; // gone between the tree and the read
            throw error;
          }
          const { events, problems } = readLog(read.text);
          await putLog(deck.id, events, read.sha, problems);
        }
      } catch {
        // Offline, refused or out of requests: Review goes on with the cached copy.
      }
    }
  }

  /** Everything the device holds for a deck id, on the device or not: its cached committed log merged with its unsaved events (export, and progress left behind). */
  export async function loadReviewLog(deckId: string): Promise<LogEvent[]> {
    const cached = await getLog(deckId);
    return mergeLogs(cached?.events ?? [], await listUnsaved(deckId));
  }

  /**
   * Each deck's events for Review (and Phase 6's reminders): for a deck whose log is mine, its cached
   * committed log merged with its unsaved events; for any other, its unsaved events alone, so a log
   * cached while the learner said "mine" stops counting once they say it isn't. Reads the device only,
   * so it works offline.
   */
  export async function loadReviewLogs(decks: DeckPlace[]): Promise<Map<string, LogEvent[]>> {
    const logs = new Map<string, LogEvent[]>();
    for (const deck of decks) logs.set(deck.id, (await logIsMine(deck)) ? await loadReviewLog(deck.id) : await listUnsaved(deck.id));
    return logs;
  }

  /** A deck's progress as the device holds it (start council goal 1). */
  export interface DeckProgressState {
    /** Its repo is ticked "This repo's progress is mine". */
    mine: boolean;
    /** Review events in the cached committed log: 0 unless mine. */
    inRepo: number;
    /** Review events kept on this device only: unsaved, and not already in the cached committed log. */
    kept: number;
    /** The cached committed log's lines this app can't read (reliability 3): none unless mine. */
    problems: Issue[];
  }

  /** A deck's progress: whether its log is mine, what the repo's log holds, and what is kept on this device only. */
  export async function progressOf(deck: DeckPlace): Promise<DeckProgressState> {
    const mine = await logIsMine(deck);
    const cached = mine ? await getLog(deck.id) : undefined;
    const committed = cached?.events ?? [];
    const inLog = new Set(committed.map(eventLine));
    const kept = (await listUnsaved(deck.id)).filter((e) => e.event === 'review' && !inLog.has(eventLine(e))).length;
    return { mine, inRepo: committed.filter((e) => e.event === 'review').length, kept, problems: cached?.problems ?? [] };
  }

  /**
   * Decks whose logs would be one file (`ch3.txt` and `ch3.md` both log to `ch3.reviews.tsv`), by deck
   * id, with the other decks' paths (council R7). Review studies none of them until one is renamed.
   * This app's own decks and decks on this device only have no log beside them, so they never collide.
   */
  export function logCollisions(decks: DeckPlace[]): Map<string, string[]> {
    const byLog = new Map<string, DeckPlace[]>();
    for (const deck of decks) {
      if (deck.repo === null || sameRepo(deck.repo, APP_REPO)) continue;
      const file = fileKey(deck.repo, deck.repo.branch ?? '', logPath(deck.path));
      byLog.set(file, [...(byLog.get(file) ?? []), deck]);
    }
    const collisions = new Map<string, string[]>();
    for (const sharing of byLog.values()) {
      if (sharing.length < 2) continue;
      for (const deck of sharing) collisions.set(deck.id, sharing.filter((other) => other !== deck).map((other) => other.path));
    }
    return collisions;
  }

  /**
   * Progress the device holds for decks it no longer has (removed, or gone from GitHub at a refresh),
   * with each one's review count, so the Library can offer to export it (council R8).
   */
  export async function orphanedProgress(decks: DeckPlace[]): Promise<{ deckId: string; reviews: number }[]> {
    const present = new Set(decks.map((deck) => deck.id));
    const orphans: { deckId: string; reviews: number }[] = [];
    for (const deckId of await progressDeckIds()) {
      if (present.has(deckId)) continue;
      const events = await loadReviewLog(deckId);
      orphans.push({ deckId, reviews: events.filter((e) => e.event === 'review').length });
    }
    return orphans;
  }
  ```

  Add to the end of `src/progress/index.ts`:

  ```ts
  export { loadReviewLog, loadReviewLogs, logCollisions, logIsMine, orphanedProgress, progressOf, refreshLogs, type DeckPlace, type DeckProgressState } from './mine';
  ```

  The Library: the box on each repo entry, and the logs read after each refresh (goal 2). Both read
  through `refreshLogs`, which reads nothing for a repo not ticked:

  In `src/ui/library/LibraryPage.tsx`, replace

  ```tsx
  import { APP_REPO, entryKey, localDeckId, repoName, safeBranch, safeSegments, sameRepo, type RepoRef } from '../../github';
  ```

  with

  ```tsx
  import { APP_REPO, entryKey, localDeckId, repoKey, repoName, safeBranch, safeSegments, sameRepo, type RepoRef } from '../../github';
  import { refreshLogs } from '../../progress';
  ```

  then replace

  ```tsx
  import { clearRemoval, getDeck, listRepos, markRemoval, putDeck, removeDeck, saveRepos, type LoadedDeck } from '../../store';
  ```

  with

  ```tsx
  import { clearRemoval, getDeck, isMine, listRepos, markRemoval, putDeck, removeDeck, saveRepos, setMine, type LoadedDeck } from '../../store';
  ```

  then replace

  ```tsx
  import { useAppData } from '../AppData';
  ```

  with

  ```tsx
  import { useAppData } from '../AppData';
  import { notify } from '../notices';
  ```

  then replace

  ```tsx
  import { forgetRepo, refreshRepo, type RefreshReport } from './refresh';
  ```

  with

  ```tsx
  import { forgetRepo, placesOf, refreshRepo, type RefreshReport } from './refresh';
  ```

  then replace

  ```tsx
    const local = decks.filter((loaded) => loaded.repo === null);
  ```

  with

  ```tsx
    const local = decks.filter((loaded) => loaded.repo === null);
    // The repos whose progress the learner says is theirs, by repoKey (S55; the Phase 2 Q&A's ruling).
    const [mine, setMineKeys] = useState<ReadonlySet<string>>(() => new Set());
  ```

  then replace

  ```tsx
    }, []);

    /**
     * Refreshes an entry; `first` (Add's save of the list) runs inside it, so Remove can stop that too.
  ```

  with

  ```tsx
    }, []);

    useEffect(() => {
      let cancelled = false;
      void Promise.all((repos ?? []).map(async (ref) => ((await isMine(ref)) ? repoKey(ref) : null))).then(
        (keys) => {
          if (!cancelled) setMineKeys(new Set(keys.filter((key) => key !== null)));
        },
        () => undefined,
      );
      return () => {
        cancelled = true;
      };
    }, [repos]);

    /** "This repo's progress is mine": kept per repo; ticking reads the repo's review logs now (start council goal 2). */
    const changeMine = async (ref: RepoRef, next: boolean) => {
      const others = [...mine].filter((key) => key !== repoKey(ref));
      setMineKeys(new Set(next ? [...others, repoKey(ref)] : others));
      try {
        await setMine(ref, next);
      } catch {
        notify('storage-failed');
        return;
      }
      if (next) await refreshLogs(await placesOf(ref));
    };

    /**
     * Refreshes an entry; `first` (Add's save of the list) runs inside it, so Remove can stop that too.
  ```

  then replace

  ```tsx
          return refreshRepo(ref, signal, { all });
  ```

  with

  ```tsx
          const report = await refreshRepo(ref, signal, { all });
          // The review logs beside the decks, when the repo's progress is the learner's (start council
          // goal 2): best effort, so it never fails the refresh.
          if (!signal.aborted) await refreshLogs(await placesOf(ref));
          return report;
  ```

  then replace

  ```tsx
              </header>
              {state && !state.busy && state.error && (
  ```

  with

  ```tsx
              </header>
              <label className="opt">
                <input type="checkbox" checked={mine.has(repoKey(ref))} onChange={(event) => void changeMine(ref, event.target.checked)} />
                <span>
                  This repo's progress is mine
                  <small>
                    Tick only for your own repo: Review then reads the review logs beside its decks as your history. Until sign-in comes,
                    your reviews stay on this device; export them to commit the file yourself.
                  </small>
                </span>
              </label>
              {state && !state.busy && state.error && (
  ```

- [x] **Step 4: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC` and `America/New_York`, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests.
- [x] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  feat(progress): 🤖 a repo's review logs count once the learner says its progress is theirs

  Until sign-in arrives (Phase 7), whose log counts is the learner's answer: each Library entry
  gets "This repo's progress is mine", kept per repo and unticked until ticked. Only then is the
  repo's committed log read (no token: one tree per repo and branch, then only the logs whose sha
  changed), cached on the device and replayed with the reviews kept here, signed out and offline. A
  repo not ticked, and this app's own decks, are never read for a log: Review uses the device's
  reviews alone (S55). Logs are read when the box is ticked and after each refresh (start council
  goal 2), and a line the app can't read keeps the readable events, with the line named, never all
  or nothing (reliability 3). Each deck's progress says what the repo's log holds and what is kept
  here only (goal 1). Decks whose logs would be one file are named, keyed in src/github/ref.ts
  (council R7; simplicity 2), and so is progress the device holds for decks it no longer has (R8).

  New tests failed first with: Error: Failed to resolve import "./mine" from
  "src/progress/mine.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 9
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add src/github/ref.ts src/github/index.ts src/progress/mine.ts src/progress/mine.test.ts src/progress/index.ts src/ui/library/LibraryPage.tsx src/ui/library/LibraryMine.test.tsx`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [x] **Step 6: Review, look forward, close.**

  Tier 1: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `TASK_BASE`, its two axes (Standards, Spec) in two subagents, given this task, S55's row, the ruling above, its scenario rows and the spec; plus the security checklist below; at most one re-review (superpowers' `re-review-prompt.md`). Say at dispatch: "Tier 1; two-axis code-review plus the security checklist; one re-review at most."

  Security checklist, one line each in the review and under `Rounds:`:
  - **Secrets:** none handled; every request goes through `src/github` without a token.
  - **Permissions:** a log is read, cached and replayed only for a repo the learner ticked, never `APP_REPO`, never a deck on this device only (tests); unticking stops a cached log counting (test); nothing is written to GitHub.
  - **Network exposure:** none added: Phase 1's `listTree` and `readText` to `api.github.com`; one tree per repo and branch, and only changed logs, so the 60-an-hour limit isn't spent on every refresh (test).
  - **Failing closed:** "no path loses, or silently drops, a learner's reviews": offline, refused or out of requests, the cache stays (test); a line the app can't read keeps the rest and is named (test); a log GitHub no longer lists empties only a copy it had seen (test); nothing here deletes a review kept on the device.
  - **Injection:** log fields are read by Task 6's reader; a deck path only names a file beside a listed deck (`logPath`).
  - **Logging:** none added.

  Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Grep the docs for every name this task renamed or removed (`readCommittedLog`, `committed`, `unsavedReviews`, `getRepoChoice`), and for "not yet", "planned", "unverified" where it touched.

  Forward: Task 9a exports and imports through `loadReviewLog`; Tasks 12 and 13 consume `logCollisions`, `loadReviewLogs`, `refreshLogs`, `progressOf` and `DeckPlace` (Task 13 calls `refreshLogs` in the background as Review starts); Task 14 shows `DeckProgressState`; Phase 6's reminders consume `loadReviewLogs`; Phase 7's Task 7 confirms `logIsMine` with `canWrite` and `signedIn` and brings back `readCommittedLog`. Check their listings.

  Docs: `docs/architecture.md`'s `src/progress` block: `logIsMine` is the learner's answer until Phase 7; add `loadReviewLog`, `progressOf`/`DeckProgressState`, `logCollisions`, `orphanedProgress`; `src/github` gains `fileKey`. The Studying and saving diagram: the Library reads a ticked repo's logs after a refresh, tokenless. The spec's *Whose log counts* says what holds until Phase 7 (the re-plan wrote it; check it matches what was built).

  Close, in its own commit: tick this task's boxes, set **Now** to the next task, add any "Built differently" note and "Ruling:" lines, put deferred findings on the phase-end list, fill this task's scenarios in the spec's Phase and task column and set their status to `built`. The message:

  ```text
  docs(plan): 🤖 close Task 9: Whose log counts without a token: the "mine" answer, logs read from public repos, colliding logs, progress left behind

  Drift: <how the build departed from the plan, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 1
  Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 9
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then the ledger line `Task 9: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) in `.superpowers/sdd/2026-11-30-flashcards-phase-2/progress.md`. CI: the task is closed once a run on its closing commit, or a later one on the branch, is green; a red run reopens it (`docs(plan): 🤖 reopen Task 9: CI red`).

***

### Task 9a: Export and import progress

> **Ledger note** (restart and cap): the session restarted on 2026-12-02 after the fix round (7264bf4). The resume checks found the branch in sync, clean and green, with Task 9a open and its re-review left no report, so the re-review was rerun. The rerun found 7 of 9 fixed and none regressed; the one open Important was that `refreshLogs` marks only one deck stale before rethrowing (offline, or a 403). At the Tier 1 cap the ruling moved the few-line fix into Task 14's listing (its Export button refreshes first, and its reviews cover it) and put it on the phase-end list as must-fix-before-PR; Task 14 was raised to Tier 1 for it.

> **Built differently (Task 9a, commits 6e71fd5; fix round ebecc05, 77e3784, 8a39e7a, 51cca5d,
> b099968, 63c5728, 7264bf4):** the listing stays as planned. The build (6e71fd5) is the listing's
> code and tests, with two departures in its docs. The spec's *Saving before Phase 7* already held the
> paragraph Step 3 gives, in the re-plan's words, so its new facts (Import merges the same way; why a
> deck's export is refused; a log over 10 MB refused too) were folded into that bullet, not appended.
> `docs/deck-format.md` gained the 10 MB refusal, which a test pins. The Tier 1 review changed:
> - **The progress file's import drops a byte-order mark** (ebecc05; standards I3, spec I1), as
>   `readLog` does.
> - **A `#deck` line names an id the app makes, written with a field's formula guard** (77e3784;
>   standards I5): `src/github`'s new `isDeckId`; the id is written and read with `log.ts`'s
>   `escapeField` and `unescapeField`, now exported, in place of `transfer.ts`'s copies.
> - **A file's deck lands on this device's deck, its repo in any case** (8a39e7a; standards I4):
>   `src/github`'s new `deckKey`; a stored deck's id, else the id its progress is kept under, else the
>   file's first spelling.
> - **Importing is bounded** (51cca5d; standards I6, Q&A R19): each deck's sections are gathered, then
>   read once and written once (the store's new `addUnsavedEvents`); no progress file over 50 MB, no
>   deck's own log over 10 MB, and none of a deck's events that would take its log over 10 MB.
> - **A deck's Import takes only that deck's lines from a progress file** (b099968; standards I2),
>   through one `readProgressFile` both imports share.
> - **A ticked repo's export says how current its log is** (63c5728; standards I1, spec I2, Q&A R20).
>   - The store keeps `readAt` and `stale` with each cached log: `putLog`'s new `read` argument, and
>     `getLog` returns both.
>   - `refreshLogs` caches a full tree with no log as a read with nothing in it, and marks a copy
>     stale when a newer log went unread.
>   - `progressOf` gives `readAt` and `current`, and `exportLog` returns `{ text, readAt, warning }`
>     (`LogExport`).
>   - The same commit took three `;` out of the sequence diagram's messages, two of them from 6e71fd5
>     and 51cca5d: Mermaid ends a statement there, and the diagram didn't parse (the re-review's check).
> - **Exports are in time order, each line once** (7264bf4; standards M2).
>
> One gap stays open: after a failed read, `refreshLogs` marks only that deck stale, so the repo's
> later changed decks still read as current (the re-review's P12 and P13). It moved to Task 14 at the
> Tier 1 cap, and is on the phase-end list as Important, to fix before the PR. The full suite has 602
> tests.

> **Rulings (Task 9a's fix round and close, decided without Dan):** importing is bounded: one read and
> one write a deck, no progress file over 50 MB, no deck's log over 10 MB (R19). A ticked repo's
> export is the file to commit in the log's place only while the app's copy is current; otherwise it
> says when the log was read, or that it never was, with a warning (R20). Both are logged on the phase
> Q&A page, with why and what each costs if wrong, and in the spec's *Saving before Phase 7*. At the
> Tier 1 cap, the controller ruled that the stale-mark gap moves into Task 14, whose Export reads the
> logs again first and whose review covers it.

> **Forward (Phase 2, Task 9's close):** rewritten against Task 9 as built (d7069ee..f9e017b), from
> its re-review (N1, N5), and built and run in Task 9's scratch clone:
> - **A cached log is the learner's only while its repo is ticked** (Task 9's fix round, standards I1):
>   `loadReviewLog` no longer counts a cached log "mine or not", and unticking deletes it. So the
>   progress-file test ticks `deck-owner/decks` before its `putLog` (re-review N1: as first listed,
>   `own`'s section was left out), and so does the reliability 3 test. `exportLog` takes the problems
>   from `progressOf`, so a copy cached for a repo not ticked (a read in flight at an untick) refuses
>   nothing (N5); a new test pins it.
> - **One cap for the progress file** (N5): `readLog` names 100 unreadable lines and counts the rest
>   (R17). The import now reads the file in one pass with `log.ts`'s `problemTally`, one for the whole
>   file, lines before the first `#deck` line included, through the newly exported `readLogLine`.
>   Before, each section was capped on its own, lines before the first `#deck` weren't, and a
>   section's count landed among later sections' problems after the sort. A new test pins it.
> - **`LogFormatError` says a log over 10 MB is too large** (N5): R17 names such a log on line 0, so
>   the error gives its own sentence, never "line 0"; and past 100 lines it says where the rest start.
>   A new test pins both.
> - Task 9a's tests: `transfer.test.ts` 10 of 10, with `log.test.ts` and `mine.test.ts` green beside
>   it, the full suite 588 of 588, `tsc --noEmit` and ESLint clean, in Task 9's scratch clone at
>   f9e017b.

> **Forward (Phase 2 start):** new, by the re-plan. Old Task 10's `transfer.ts` needed no token, so it
> stays in Phase 2 when the rest of Task 10 moves to Phase 7 (listing run, "Task 14: depends on Task
> 10's `transfer.ts`"; Phase 2 Q&A item 3: until Phase 7, saving progress means keeping it on the
> device and exporting it). It comes before Task 14, whose Library and Settings use it. Changed from
> old Task 10's listing:
> - **One name** (simplicity 9): `exportLog(deckId)`; there is no `exportProgress` alias.
> - **`importProgress(deck, text)` keeps its signature**: Phase 6's backup calls it.
> - **Every deck at once** (start council reliability 4): `exportAllProgress` and `importAllProgress`,
>   one progress file holding each deck's log after a `#deck` line, documented in `docs/deck-format.md`
>   with an example this task's test reads.
> - **Never writes a log back without a line it can't read** (reliability 3, and the published rule):
>   `exportLog` refuses, naming the lines, when the repo's cached log has lines the app can't read,
>   since the learner commits the file in its place. The class is `LogFormatError`, which Phase 7's
>   saving reuses rather than adding `errors.ts` (simplicity 9).
> - **Formula signs** (start council security 13): exports carry Task 6's backslash before a field whose
>   first character other than white space is `=`, `+`, `-`, `@` or `"`, and Import takes it off; a
>   test pins both.

> **Forward (Phase 2, Task 6's close):** the formula signs above gained `"` and leading white space,
> and a reader drops the backslash at a field's start only, as Task 6 built them (its review, I1 and
> spec M2); `transfer.ts` writes and reads through Task 6, so only the wording here changed. Task 6's
> reader also names a time that doesn't exist, more than three digits after the seconds, and a
> direction with no `>` or a blank prompt, and reads CR-only line ends and a byte-order mark: import
> follows it. The Versions edit now goes before version 2's full stop (spec M11).

**Tier:** 1 (Import stores a learner's data, and an export is the file the learner commits in place of
the repo's log: Phase 1's retro raised such tasks) · **Scenarios:** S25 (the log exports as `.tsv`,
and importing one merges) · **Council:** start council reliability 3, 4, security 13, simplicity 9

Listing run: 2026-12-02, at Phase 2's start (`listing-run.md`): old Task 10's `transfer.ts` ran inside
`save.test.ts` (19 of 19), its test "exports it as .tsv, and importing one merges". Rewritten since, by
the re-plan; built and run in the re-plan's scratch clone (Tasks 0 and 6–9 as the contract gives them):
`transfer.test.ts` 7 of 7, Phase 1's `spec-examples.test.ts` green beside the new example; `tsc
--noEmit` and ESLint clean. Rewritten at Task 9's close and run against Tasks 0a–9 as built
(f9e017b), in Task 9's scratch clone: `transfer.test.ts` 10 of 10, the full suite 588 of 588, `tsc
--noEmit` and ESLint clean.

**Files:**
- Create: `src/progress/transfer.ts`, `src/progress/transfer.test.ts`
- Modify: `src/progress/log.ts` (the cap's one home, and the line reader, exported),
  `src/progress/index.ts`, `docs/deck-format.md` (*Review logs*: the progress file),
  `docs/superpowers/specs/2026-11-30-flashcards-design.md` (*Studying and progress*), as AGENTS.md's
  table asks of a change to the log's layout

**Interfaces:**
- Consumes: Task 0a's `deckPathOf`; Task 6's `readLog`, `writeLog`, `eventLine`, `logPath` (and its
  formula-sign escape), with Task 9's cap in `log.ts` (`MAX_LOG_PROBLEMS`, built private; this task
  exports it, `readLogLine` and `problemTally`); Task 8's `addUnsaved`, `progressDeckIds`,
  `listUnsaved`, `putLog`, `setMine`; Task 9's `loadReviewLog` (the cached log only while the repo is
  ticked), `loadReviewLogs`, `progressOf`, `DeckPlace`, and `src/github`'s `deckRepoOf`.
- Produces (Task 14, Phase 6's backup and Phase 7's saving use these):
  - `exportLog(deckId: string): Promise<string>` (all the device holds for a deck id, as its
    `.reviews.tsv`; throws `LogFormatError` when the cached committed log has lines the app can't read);
  - `importProgress(deck: DeckPlace, text: string): Promise<{ added: number; problems: Issue[] }>`;
  - `exportAllProgress(): Promise<string>` (the progress file);
  - `importAllProgress(text: string): Promise<{ added: number; decks: number; problems: Issue[] }>`;
  - `class LogFormatError extends Error { problems: Issue[] }` (`constructor(path, problems)`).

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [x] **Step 1: Write the failing tests.** `src/progress/transfer.test.ts` (S25; reliability 3, 4;
  security 13). The last test reads the example step 3 adds to `docs/deck-format.md`:

  ````ts
  import { readFileSync } from 'node:fs';
  import { beforeEach, describe, expect, it } from 'vitest';
  import { addUnsaved, listUnsaved, putLog, resetDb, setMine, type LoadedDeck } from '../store';
  import { readLog, writeLog } from './log';
  import { loadReviewLogs } from './mine';
  import { exportAllProgress, exportLog, importAllProgress, importProgress, LogFormatError } from './transfer';
  import type { LogEvent } from './types';

  const review = (time: string, key: string): LogEvent => ({ time, key, event: 'review', direction: 'Hanzi>English', grade: 'good' });
  const deck = (owner: string, path: string): LoadedDeck => ({
    id: `${owner}/decks@main:${path}`, repo: { owner, repo: 'decks', branch: 'main' }, path, url: `https://example.test/${path}`, sha: null, flagged: [], fetchedAt: '2026-11-30T00:00:00.000Z',
    deck: { format: 'table', settings: { deck: 'd', sides: ['Hanzi', 'English'], key: ['Hanzi'], directions: [{ prompt: 'Hanzi', reveal: ['English'] }] }, cards: [] },
  });
  const course = deck('a-course', 'hsk1/ch3.txt');
  const own = deck('deck-owner', 'hsk1/ch3.txt');

  beforeEach(async () => {
    await resetDb();
  });

  describe("a deck's progress as its log file (S25)", () => {
    it('exports it as .tsv, and importing one merges, naming the lines it skipped', async () => {
      const kept = [review('2026-12-01T09:00:00.000Z', '你好'), review('2026-12-02T09:00:00.000Z', '谢谢')];
      for (const e of kept) await addUnsaved(course.id, e);
      expect(await exportLog(course.id)).toBe(writeLog(kept));
      const fromOtherDevice = writeLog([kept[0] as LogEvent, review('2026-12-03T09:00:00.000Z', '再见')]) + 'garbage\n';
      expect(await importProgress(course, fromOtherDevice)).toEqual({ added: 1, problems: [{ line: 3, message: '"garbage" is not a UTC time like 2026-12-01T09:30:00.000Z.' }] });
      expect((await loadReviewLogs([course])).get(course.id)?.map((e) => e.key)).toEqual(['你好', '谢谢', '再见']);
    });

    it('security 13: a key starting with a formula sign exports with a backslash, and imports back as it was', async () => {
      const formula = review('2026-12-01T09:00:00.000Z', '=SUM(A1)');
      await addUnsaved(course.id, formula);
      const text = await exportLog(course.id);
      expect(text).toBe('2026-12-01T09:00:00.000Z\t\\=SUM(A1)\treview\tHanzi>English\tgood\n');
      await resetDb();
      await importProgress(course, text);
      expect(await listUnsaved(course.id)).toEqual([formula]);
    });

    it("for a repo that is mine, holds the repo's log and the reviews kept here: the file to commit in its place", async () => {
      await setMine(own.repo!, true);
      await putLog(own.id, [review('2026-11-20T09:00:00.000Z', '你好')], 'sha-1');
      await addUnsaved(own.id, review('2026-12-01T09:00:00.000Z', '谢谢'));
      expect(await exportLog(own.id)).toBe(writeLog([review('2026-11-20T09:00:00.000Z', '你好'), review('2026-12-01T09:00:00.000Z', '谢谢')]));
    });

    it("reliability 3: refuses when the repo's log has lines it can't read, naming them, so a commit can't drop them", async () => {
      await setMine(own.repo!, true);
      await putLog(own.id, [review('2026-11-20T09:00:00.000Z', '你好')], 'sha-1', [{ line: 2, message: 'x' }, { line: 5, message: 'y' }]);
      await expect(exportLog(own.id)).rejects.toThrow(LogFormatError);
      await expect(exportLog(own.id)).rejects.toThrow("hsk1/ch3.reviews.tsv has lines this app can't read (lines 2, 5). Fix them in the repo and refresh first, so the file you commit keeps them.");
    });

    it("refuses a repo's log over 10 MB in its own words, and names at most 100 lines, then where the rest start (Task 9's re-review, N5)", async () => {
      await setMine(own.repo!, true);
      await putLog(own.id, [], null, [{ line: 0, message: "hsk1/ch3.reviews.tsv is over 10 MB, the most this app reads, so it isn't read." }]);
      await expect(exportLog(own.id)).rejects.toThrow('hsk1/ch3.reviews.tsv is over 10 MB, the most this app reads, so it writes no file in its place. Make it smaller in the repo and refresh first.');
      await putLog(own.id, [], 'sha-2', readLog('x\n'.repeat(102)).problems);
      await expect(exportLog(own.id)).rejects.toThrow(`(lines ${Array.from({ length: 100 }, (_, i) => i + 1).join(', ')}, and more from line 101).`);
    });

    it("refuses nothing for a repo not ticked: a copy cached anyway isn't the learner's, and the export is the reviews kept here (Task 9's re-review, N5)", async () => {
      await putLog(own.id, [review('2026-11-20T09:00:00.000Z', '你好')], 'sha-1', [{ line: 2, message: 'x' }]);
      await addUnsaved(own.id, review('2026-12-01T09:00:00.000Z', '谢谢'));
      expect(await exportLog(own.id)).toBe(writeLog([review('2026-12-01T09:00:00.000Z', '谢谢')]));
    });
  });

  describe('the progress file: every deck at once (start council reliability 4)', () => {
    it('exports each deck with progress after its #deck line, and imports on another device into the same decks', async () => {
      await addUnsaved(course.id, review('2026-12-01T09:00:00.000Z', '你好'));
      await addUnsaved('local:pasted\t1.txt', review('2026-12-02T09:00:00.000Z', 'cat'));
      await setMine(own.repo!, true); // its cached log is the learner's only while the repo is ticked (Task 9's re-review, N1)
      await putLog(own.id, [review('2026-11-20T09:00:00.000Z', '谢谢')], 'sha-1');
      const text = await exportAllProgress();
      expect(text).toBe(
        `#deck\t${course.id}\n${writeLog([review('2026-12-01T09:00:00.000Z', '你好')])}` +
          `#deck\t${own.id}\n${writeLog([review('2026-11-20T09:00:00.000Z', '谢谢')])}` +
          `#deck\tlocal:pasted\\t1.txt\n${writeLog([review('2026-12-02T09:00:00.000Z', 'cat')])}`,
      );
      await resetDb();
      expect(await importAllProgress(text)).toEqual({ added: 3, decks: 3, problems: [] });
      expect(await importAllProgress(text)).toEqual({ added: 0, decks: 3, problems: [] });
      expect(await exportAllProgress()).toBe(text);
    });

    it("names a line it can't read by its line in the file, and refuses a deck's own log", async () => {
      const text = `#deck\t${course.id}\n${writeLog([review('2026-12-01T09:00:00.000Z', '你好')])}oops\n`;
      expect(await importAllProgress(text)).toEqual({ added: 1, decks: 1, problems: [{ line: 3, message: '"oops" is not a UTC time like 2026-12-01T09:30:00.000Z.' }] });
      expect((await importAllProgress(writeLog([review('2026-12-01T09:00:00.000Z', '你好')]))).problems[0]?.message).toBe(
        "This isn't a progress file: it names no deck. A deck's own log is imported from that deck in the Library.",
      );
    });

    it('names at most 100 lines across the whole file, those before the first #deck line too, and counts the rest (Task 9\'s re-review, N5)', async () => {
      const text = `${'junk\n'.repeat(60)}#deck\t${course.id}\n${'x\n'.repeat(30)}#deck\t${own.id}\n${'y\n'.repeat(30)}${writeLog([review('2026-12-01T09:00:00.000Z', '你好')])}`;
      const { added, decks, problems } = await importAllProgress(text);
      expect({ added, decks }).toEqual({ added: 1, decks: 2 });
      expect(problems).toHaveLength(101);
      expect(problems[0]).toEqual({ line: 1, message: 'A progress file starts with a #deck line naming the deck its lines belong to.' });
      expect(problems[60]).toEqual({ line: 62, message: '"x" is not a UTC time like 2026-12-01T09:30:00.000Z.' });
      expect(problems[100]).toEqual({ line: 103, message: "And 20 more lines this app can't read, from this one on." });
    });

    it('reads the example in docs/deck-format.md as it says', async () => {
      const doc = readFileSync('docs/deck-format.md', 'utf8');
      const example = /^```tsv progress-file decks=(\d+) events=(\d+)\n([\s\S]*?)^```$/m.exec(doc);
      expect(example).not.toBeNull();
      const [, decks, events, text] = example ?? [];
      expect(await importAllProgress(text ?? '')).toEqual({ added: Number(events), decks: Number(decks), problems: [] });
      expect((await listUnsaved('local:pasted-1.txt'))[0]).toMatchObject({ key: '=SUM(A1)' });
    });
  });
  ````

- [x] **Step 2: Run them; watch them fail.** `make test ARGS=src/progress/transfer.test.ts`. Expected:
  FAIL, `Error: Failed to resolve import "./transfer" from "src/progress/transfer.test.ts". Does the
  file exist?`.
- [x] **Step 3: Write the code.** First `src/progress/log.ts`, where Task 9's fix round put the cap
  (R17): export it and the line reader, and give the cap one home the import shares (re-review N5).
  Replace

  ```ts
  const MAX_LOG_PROBLEMS = 100;
  ```

  with

  ```ts
  export const MAX_LOG_PROBLEMS = 100;
  ```

  then replace

  ```ts
  function readLine(line: string): LogEvent | string {
  ```

  with

  ```ts
  /** One line of a log: its event, or why this app can't read it. readLog reads each line with it, and so does the progress file's import. */
  export function readLogLine(line: string): LogEvent | string {
  ```

  then replace

  ```ts
  /**
   * A log's readable events, in file order, and the lines it leaves out, each with its 1-based line
   * number and why: one pass, line by line, so one bad line never hides the rest (start council
   * reliability 3). The first MAX_LOG_PROBLEMS are named; past them, one more issue, at the first line
   * not named, counts the rest (Task 9's review, standards I3).
   */
  export function readLog(text: string): { events: LogEvent[]; problems: Issue[] } {
    const events: LogEvent[] = [];
    const problems: Issue[] = [];
    let unnamed = 0;
    let firstUnnamed = 0;
    // As src/format reads a deck (table.ts, blocks.ts): a leading byte-order mark dropped, and CRLF or a CR
    // alone read as a line break, so a spreadsheet's or an old Mac's line ends never make one bad line of
    // the whole log (standards I2).
    text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n').forEach((line, i) => {
      if (line.trim() === '') return;
      const read = readLine(line);
      if (typeof read !== 'string') events.push(read);
      else if (problems.length < MAX_LOG_PROBLEMS) problems.push({ line: i + 1, message: read });
      else {
        if (unnamed === 0) firstUnnamed = i + 1;
        unnamed += 1;
      }
    });
    if (unnamed > 0) problems.push({ line: firstUnnamed, message: `And ${unnamed} more lines this app can't read, from this one on.` });
    return { events, problems };
  }
  ```

  with

  ```ts
  /**
   * Problems added in line order, as every reader of logs reports them: the first MAX_LOG_PROBLEMS
   * named, then one issue, at the first line not named, counting the rest (Task 9's review, standards
   * I3). The progress file's import keeps one for the whole file (Task 9's re-review, N5).
   */
  export function problemTally(): { add(problem: Issue): void; issues(): Issue[] } {
    const named: Issue[] = [];
    let unnamed = 0;
    let firstUnnamed = 0;
    return {
      add(problem) {
        if (named.length < MAX_LOG_PROBLEMS) named.push(problem);
        else {
          if (unnamed === 0) firstUnnamed = problem.line;
          unnamed += 1;
        }
      },
      issues: () => (unnamed > 0 ? [...named, { line: firstUnnamed, message: `And ${unnamed} more lines this app can't read, from this one on.` }] : [...named]),
    };
  }

  /**
   * A log's readable events, in file order, and the lines it leaves out, each with its 1-based line
   * number and why, as problemTally keeps them: one pass, line by line, so one bad line never hides the
   * rest (start council reliability 3).
   */
  export function readLog(text: string): { events: LogEvent[]; problems: Issue[] } {
    const events: LogEvent[] = [];
    const problems = problemTally();
    // As src/format reads a deck (table.ts, blocks.ts): a leading byte-order mark dropped, and CRLF or a CR
    // alone read as a line break, so a spreadsheet's or an old Mac's line ends never make one bad line of
    // the whole log (standards I2).
    text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n').forEach((line, i) => {
      if (line.trim() === '') return;
      const read = readLogLine(line);
      if (typeof read === 'string') problems.add({ line: i + 1, message: read });
      else events.push(read);
    });
    return { events, problems: problems.issues() };
  }
  ```

  Then `src/progress/transfer.ts`:

  ```ts
  // Progress in and out of the device as files (S25): one deck's log, `<deck>.reviews.tsv`, to commit
  // beside the deck by hand or keep; and the progress file, every deck's log in one, for a backup or
  // another device (start council reliability 4). Logs are written as Task 6's writer writes them, so a
  // field whose first character other than white space is =, +, -, @ or " carries a backslash and opens
  // as text in a spreadsheet (security 13).
  import { deckPathOf, deckRepoOf } from '../github';
  import type { Issue } from '../format';
  import { addUnsaved, progressDeckIds } from '../store';
  import { eventLine, logPath, MAX_LOG_PROBLEMS, problemTally, readLog, readLogLine, writeLog } from './log';
  import { loadReviewLog, progressOf, type DeckPlace } from './mine';
  import type { LogEvent } from './types';

  /**
   * A committed log holds lines this app can't read, or is too large to read: any file the app writes in
   * its place would leave out what it holds, so it writes none until that's fixed (docs/deck-format.md,
   * Review logs; reliability 3). A log over 10 MB is named on line 0 (Phase 2 Q&A R17) and gets its own
   * sentence; past the first 100 lines named, the sentence says where the rest start (Task 9's
   * re-review, N5).
   */
  export class LogFormatError extends Error {
    readonly problems: Issue[];
    constructor(path: string, problems: Issue[]) {
      const named = problems.slice(0, MAX_LOG_PROBLEMS).map((problem) => problem.line);
      const rest = problems[MAX_LOG_PROBLEMS];
      super(
        problems.some((problem) => problem.line === 0)
          ? `${path} is over 10 MB, the most this app reads, so it writes no file in its place. Make it smaller in the repo and refresh first.`
          : `${path} has lines this app can't read (${named.length === 1 ? 'line' : 'lines'} ${named.join(', ')}${rest ? `, and more from line ${rest.line}` : ''}). Fix them in the repo and refresh first, so the file you commit keeps them.`,
      );
      this.name = 'LogFormatError';
      this.problems = problems;
    }
  }

  /**
   * The learner's events for a deck id, on the device or not (loadReviewLog: the cached committed log
   * only while its repo is ticked "mine"), as its `.reviews.tsv` file's text. Refused with LogFormatError
   * when that committed log has lines this app can't read or is too large, since committing this file
   * would drop them. The problems are progressOf's, so a copy cached for a repo not ticked refuses
   * nothing (Task 9's re-review, N5).
   */
  export async function exportLog(deckId: string): Promise<string> {
    const path = deckPathOf(deckId);
    const { problems } = await progressOf({ id: deckId, repo: deckRepoOf(deckId), path });
    if (problems.length > 0) throw new LogFormatError(logPath(path), problems);
    return writeLog(await loadReviewLog(deckId));
  }

  /**
   * Merges a `.reviews.tsv` into a deck's progress: each event this device doesn't have yet is kept
   * with its reviews. Unreadable lines are skipped and returned.
   */
  export async function importProgress(deck: DeckPlace, text: string): Promise<{ added: number; problems: Issue[] }> {
    const { events, problems } = readLog(text);
    return { added: await addNew(deck.id, events), problems };
  }

  /** Keeps the events a deck doesn't have yet; returns how many. */
  async function addNew(deckId: string, events: LogEvent[]): Promise<number> {
    const known = new Set((await loadReviewLog(deckId)).map(eventLine));
    let added = 0;
    for (const e of events) {
      const line = eventLine(e);
      if (known.has(line)) continue;
      known.add(line);
      await addUnsaved(deckId, e);
      added += 1;
    }
    return added;
  }

  const DECK_LINE = '#deck\t';
  // A deck id in its #deck line, escaped as a log field is: a backslash, tab or line break inside it.
  const escapeId = (id: string) => id.replace(/\\/g, '\\\\').replace(/\t/g, '\\t').replace(/\n/g, '\\n').replace(/\r/g, '\\r');
  const unescapeId = (text: string) => text.replace(/\\([\\tnr])/g, (_match, c: string) => ({ t: '\t', n: '\n', r: '\r' })[c] ?? c);

  /**
   * The progress file: every deck the device holds progress for, by id, each deck's log after a
   * `#deck<TAB><deck id>` line (docs/deck-format.md). A backup, not a file to commit: a deck whose
   * committed log has lines this app can't read gives its readable lines, and the rest stay in the repo.
   */
  export async function exportAllProgress(): Promise<string> {
    let text = '';
    for (const deckId of await progressDeckIds()) {
      const events = await loadReviewLog(deckId);
      if (events.length > 0) text += `${DECK_LINE}${escapeId(deckId)}\n${writeLog(events)}`;
    }
    return text;
  }

  /**
   * Merges a progress file into the device: each deck's events join that deck's, by id, whether or not
   * the deck is here yet (the Library lists progress for a deck it doesn't have). One pass in file order,
   * with one problemTally for the whole file: a line before the first #deck line, and a log line this app
   * can't read, are named by their line in the file, the first 100 of them, and the rest counted (Task 9's
   * re-review, N5).
   */
  export async function importAllProgress(text: string): Promise<{ added: number; decks: number; problems: Issue[] }> {
    const lines = text.replace(/\r\n?/g, '\n').split('\n');
    if (!lines.some((line) => line.startsWith(DECK_LINE))) {
      return { added: 0, decks: 0, problems: [{ line: 1, message: "This isn't a progress file: it names no deck. A deck's own log is imported from that deck in the Library." }] };
    }
    const sections: { deckId: string; events: LogEvent[] }[] = [];
    const problems = problemTally();
    lines.forEach((line, index) => {
      const section = sections[sections.length - 1];
      if (line.startsWith(DECK_LINE)) {
        sections.push({ deckId: unescapeId(line.slice(DECK_LINE.length)), events: [] });
      } else if (line.trim() === '') {
        // A blank line belongs to no event.
      } else if (section === undefined) {
        problems.add({ line: index + 1, message: 'A progress file starts with a #deck line naming the deck its lines belong to.' });
      } else {
        const read = readLogLine(line);
        if (typeof read === 'string') problems.add({ line: index + 1, message: read });
        else section.events.push(read);
      }
    });
    let added = 0;
    for (const section of sections) added += await addNew(section.deckId, section.events);
    return { added, decks: new Set(sections.map((section) => section.deckId)).size, problems: problems.issues() };
  }
  ```

  Add to the end of `src/progress/index.ts`:

  ```ts
  export { exportAllProgress, exportLog, importAllProgress, importProgress, LogFormatError } from './transfer';
  ```

  In `docs/deck-format.md`, add this section at the end of *Review logs*, on the line before `## Versions`
  (the example's fields are separated by real tab characters; its info string names no `file=`, so
  Phase 1's S15 test doesn't read it as a deck):

  ````markdown
  ### A progress file

  The app's Settings page exports every deck's progress in one file, for a backup or another device,
  and imports it back, merging as above. Each deck's log lines follow a line of `#deck`, a tab, and the
  deck's id: `owner/repo@branch:path` for a deck from a repo, `local:<file name>` for one kept on the
  device only (a tab, line break or backslash in the id escaped as in a field). It is not a file to
  commit: a deck's own log is exported from that deck in the Library.

  ```tsv progress-file decks=2 events=3
  #deck	learner/chinese@main:hsk1/chapter-3.txt
  2026-12-01T09:30:00.000Z	你好	review	Hanzi>English,Pinyin,Audio	good
  2026-12-01T09:31:12.000Z	茶	review	English>Hanzi,Pinyin	hard	Pinyin: chá
  #deck	local:pasted-1.txt
  2026-12-02T08:00:00.000Z	\=SUM(A1)	review	Formula>Meaning	again
  ```
  ````

  and add before the full stop at the end of version 2's line in its Versions list: `; a progress
  file of every deck's log, each after a #deck line` (Task 6's review, spec M11: added after the full
  stop, it would read ".;").

  In the spec's *Studying and progress*, at the end of the bullet that says how progress is exported
  and imported until Phase 7 (the re-plan's wording), add:

  ```markdown
  Settings' Export progress writes one progress file holding every deck's log, each after a
    `#deck` line naming its deck, and its Import progress reads one back, merging the same way
    (`docs/deck-format.md`). A deck's own export is refused while the repo's log has lines the app
    can't read, naming them, since the learner commits that file in its place.
  ```

- [x] **Step 4: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC` and `America/New_York`, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests.
- [x] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  feat(progress): 🤖 export and import a deck's log, or every deck's in one progress file

  Until sign-in arrives, export is how progress reaches a repo, and import how it reaches another
  device (S25; Phase 2 Q&A item 3). A deck's log exports as its .reviews.tsv: for a repo whose
  progress is the learner's, the repo's log with the reviews kept here, the file to commit in its
  place; it is refused, naming the lines, while the repo's log has lines the app can't read
  (reliability 3). Importing one adds only the events the device lacks. Every deck's progress also
  exports as one progress file, each deck's log after a #deck line, and imports back the same way
  (start council reliability 4), documented in docs/deck-format.md with an example the test reads.
  A field whose first character other than white space is =, +, -, @ or " is written with a
  backslash, so a spreadsheet shows it as text, and import takes it off (security 13). A deck's
  committed log counts only while its repo is ticked, so only then can it refuse an export, and a log
  over 10 MB is refused in its own words; the progress file's import names at most 100 lines across
  the whole file and counts the rest, through one problemTally in log.ts (Task 9's re-review, N5).

  New tests failed first with: Error: Failed to resolve import "./transfer" from
  "src/progress/transfer.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 9a
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add src/progress/log.ts src/progress/transfer.ts src/progress/transfer.test.ts src/progress/index.ts docs/architecture.md docs/deck-format.md docs/superpowers/specs/2026-11-30-flashcards-design.md`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [x] **Step 6: Review, look forward, close.**

  Tier 1: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `TASK_BASE`, its two axes (Standards, Spec) in two subagents, given this task, its scenario rows and the spec; plus the security checklist below; at most one re-review (superpowers' `re-review-prompt.md`). Say at dispatch: "Tier 1; two-axis code-review plus the security checklist; one re-review at most."

  Security checklist, one line each in the review and under `Rounds:`:
  - **Secrets:** none handled.
  - **Permissions:** an import writes only to the device, to the deck ids the file names; it never reaches GitHub.
  - **Network exposure:** none: no request.
  - **Failing closed:** "no path loses, or silently drops, a learner's reviews": import adds, never replaces or deletes (tests); a deck's export is refused rather than written without a line the repo's log holds and the app can't read (test); a line import can't read is named by its line in the file (test).
  - **Injection:** a field whose first character other than white space is `=`, `+`, `-`, `@` or `"` is exported with a backslash and imported back as it was (test); a deck id in a `#deck` line is escaped as a field is.
  - **Logging:** none added.

  Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Grep the docs for every name this task renamed or removed (`exportProgress`), and for "not yet", "planned", "unverified" where it touched.

  Forward: Task 14's Library and Settings call `exportLog`, `importProgress`, `exportAllProgress`, `importAllProgress` and show `LogFormatError`'s sentence (and, from import, problems that may end with the count issue: Task 9's close left Task 14 a note); Phase 6's backup calls `importProgress(deck, text)` (unchanged) and may export through `exportAllProgress` rather than its own format (its start council's call); Phase 7's saving (its Task 8) throws this `LogFormatError` for a log with lines it can't read. Check their listings.

  Docs: done in the step: `docs/deck-format.md` and the spec's export bullet; `docs/architecture.md`'s `src/progress` block lists `transfer.ts`'s four functions and `LogFormatError`, and `log.ts`'s `MAX_LOG_PROBLEMS`, `readLogLine` and `problemTally`, in the build commit.

  Close, in its own commit: tick this task's boxes, set **Now** to the next task, add any "Built differently" note and "Ruling:" lines, put deferred findings on the phase-end list, fill this task's scenarios in the spec's Phase and task column and set their status to `built`. The message:

  ```text
  docs(plan): 🤖 close Task 9a: Export and import progress

  Drift: <how the build departed from the plan, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 1
  Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 9a
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then the ledger line `Task 9a: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) in `.superpowers/sdd/2026-11-30-flashcards-phase-2/progress.md`. CI: the task is closed once a run on its closing commit, or a later one on the branch, is green; a red run reopens it (`docs(plan): 🤖 reopen Task 9a: CI red`).

***

### Task 10: Saving progress: one read, merge, commit and retry helper; export and import

> **Moved to Phase 7** as its Task 8, in `docs/superpowers/plans/2026-11-30-flashcards-phase-7.md`
> (Phase 2 Q&A item 3: Dan moved all token work to the very end). It has no boxes and no closing
> commit in Phase 2, and a resumed session skips it. Nothing in Phase 2 consumes it. Its
> `transfer.ts` (export and import, no token needed) is now this phase's Task 9a, with
> `LogFormatError` (an export refused over lines the app can't read); the rest (`commitWithLogs`,
> `saveAllProgress`, `saveProgress`, `commitMessage`) is Phase 7's.

***

### Task 11: Auto save

> **Moved to Phase 7** as its Task 9, in `docs/superpowers/plans/2026-11-30-flashcards-phase-7.md`
> (Phase 2 Q&A item 3: Dan moved all token work to the very end). It has no boxes and no closing
> commit in Phase 2, and a resumed session skips it. Nothing in Phase 2 consumes it. Phase 2 has no
> save to GitHub; each grade is kept on the device before the card moves on (Task 13).

***

### Task 12: Review's queue, and what it leaves out

> **Built differently (Task 12, commits a3a38d9; fix round 2f0aef0, e30de75, 7ec9704):** the listing
> stays as planned. The build (a3a38d9) is the listing's code and tests, with three departures, none
> of them in behaviour:
> - `spreadSiblings`' separator is the literal `␟`, where the listing writes `␟`. It is the same
>   string at run time, as `replay.ts` writes it.
> - `src/study/index.ts`'s opening comment no longer says the FSRS queue "comes in Phase 2".
> - `docs/architecture.md` changed in the build commit, not at the close.
>
> The Tier 2 review changed:
> - **`docs/deck-format.md` says what Review leaves out** (2f0aef0; spec I1). It leaves out every card
>   with an empty or repeated key, the first one included, and every direction sharing a prompt and
>   first revealed side. The doc said "that card" only.
> - **`reviewable`'s card note** (e30de75; spec M1, standards M1). For one card it now reads "1 card is
>   left out of Review because its key is empty (card N)". Among several cards, empty keys are named by
>   card number: "(行, empty keys in cards 2, 4)". Two new tests prove S05's empty-key half: a composite
>   key with a blank Pinyin, and empty keys mixed with a repeated one. The wording for repeated keys
>   alone is unchanged, so Task 13's string holds.
> - **`reviewable`'s directions note** (7ec9704; spec M2). It is one sentence per shared start, with its
>   count: "the 2 directions that start Hanzi>Pinyin are left out of Review, because they share that
>   prompt and first revealed side." The S57 test's expected sentence changed with it. A new test has
>   three directions sharing one start and two sharing another.
>
> `review.test.ts` has 24 tests, and the suite has 626.

> **Forward (Phase 2 start):** rewritten by the re-plan (`replan-brief.md`, the start council's
> decisions). New cards are dealt in turn across the ticked decks, each deck's own first directions
> before its second (start council goal 5; the old test that gave one deck every new card becomes two
> 30-card decks that alternate). A card's directions are kept apart in the queue, three other cards
> between them where the queue has them (goal 12). Review's "today" is tested at 01:30 local on the
> days New York's clocks change (reliability 11). Goal F6 (typed glosses) is now its own Task 12a
> (simplicity 10). `reviewable`'s collisions come from Task 9's `logCollisions` as the re-plan keeps
> it; `all` is every deck on the device (`useAppData().decks`), since summaries went to Later. The
> Expected line uses Vite's wording (listing run R1).

**Tier:** 2 · **Scenarios:** S20, S57 (Review's part) · **Council:** G1 (only the clashing cards of
a flagged deck), G9 (directions by prompt and first revealed side), R7 (colliding logs); start
council goal 5, goal 12, reliability 11

Listing run: 2026-12-02, at Phase 2's start (`listing-run.md`): the old listing, `review.test.ts` 12
of 12, also under `TZ=UTC` and `America/New_York`. The rewrite ran on 2026-12-02 in a scratch build
(Tasks 0a–0c as the old Task 0 less its removals, Tasks 6 and 7 as listed, Tasks 8 and 9 to the
re-plan's names): `review.test.ts` 21 of 21, again under `TZ=UTC`, `America/New_York` and
`Australia/Lord_Howe`; `tsc --noEmit` and ESLint clean. With `startOfNextDay` made "24 hours after
the start of the day", both "due before the next local midnight" tests fail in New York.

"Today" is the device's local day; the log's times are UTC. The tests build their dates with local
constructors (`new Date(2026, 11, 1, 9)`), so they hold under `TZ=UTC` and Phase 1's
`make test-dst` zone, and the clock-change tests bite in that zone.

**Files:**
- Create: `src/study/review.ts`
- Modify: `src/study/index.ts`
- Test: `src/study/review.test.ts`

**Interfaces:**
- Consumes: Phase 1's `cardKey` (composite keys joined with " · "), `validateDeck`,
  `formatDirection`, `requeueAgain`, `StudyItem` (with `cardIndex`), `Grade`, `LoadedDeck`,
  `Settings`, `DEFAULT_SETTINGS`; Task 7's `replay`, `applyReview`, `directionId`, `directionIdOf`,
  `stateKey`, `ScheduleState`; Task 9's `logCollisions` and `DeckPlace`; Task 6's `LogEvent`,
  `ReviewEvent`.
- Produces:
  `buildReview(decks: LoadedDeck[], logs: Map<string, LogEvent[]>, now: Date, s: Settings): StudyItem[]`
  as `docs/architecture.md` gives it: every direction due before tomorrow (the next local midnight),
  soonest first; then new directions up to `s.newPerDay` less the directions first reviewed today,
  **dealt in turn across the decks** (each deck's in its own order: every card's first direction in
  deck order, then every second one); then **a card's directions kept apart**, three other cards
  between them where the queue has them. A flagged deck loses only what clashes: every card whose
  key is empty or repeated (all of them, so no two cards share a history), and every direction
  sharing a prompt and first revealed side with another; any other problem leaves the deck out.
  Each item carries its `cardIndex`. **Added:**
  `reviewable(ticked: LoadedDeck[], all: DeckPlace[]): { decks: LoadedDeck[]; notes: string[] }`
  (the ticked decks Review studies, less any whose log would collide with another deck's on the
  device, and one sentence per deck, card group or direction left out and why);
  `clashingKeys(deck: Deck): Set<string>`; `clashingDirections(deck: Deck): Set<string>`;
  `reviewEvent(item: StudyItem, grade: Grade, now: Date, typed?: Record<string, string>): ReviewEvent`
  (the direction in full, typed answers as `Side: answer; …`);
  `afterGrade(queue, index, prev: ScheduleState | undefined, e: ReviewEvent, retention): { state: ScheduleState; queue: StudyItem[] }`
  (an item due again today comes back three cards later); `startOfDay(now)`, `startOfNextDay(now)`.

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [x] **Step 1: Write the failing test,** `src/study/review.test.ts`:

  ```ts
  import { describe, expect, it } from 'vitest';
  import type { Deck } from '../format';
  import { applyReview, replay, stateKey } from '../progress/replay';
  import type { LogEvent } from '../progress/types';
  import { DEFAULT_SETTINGS, type LoadedDeck } from '../store';
  import { afterGrade, buildReview, reviewable, reviewEvent, startOfDay, startOfNextDay } from './review';
  import type { Grade, StudyItem } from './types';

  const settings = { ...DEFAULT_SETTINGS, newPerDay: 20 };
  const keys = Array.from({ length: 30 }, (_, i) => `w${String(i + 1).padStart(2, '0')}`);

  function loaded(id: string, deck: Deck, path = `${id}.txt`, repo: LoadedDeck['repo'] = null): LoadedDeck {
    return { id, repo, path, url: `https://example.test/${path}`, sha: null, deck, flagged: [], fetchedAt: '2026-11-30T00:00:00.000Z' };
  }
  function vocab(id: string, words: string[]): LoadedDeck {
    return loaded(id, {
      format: 'table',
      settings: {
        deck: id, sides: ['Hanzi', 'English'], key: ['Hanzi'],
        directions: [{ prompt: 'Hanzi', reveal: ['English'] }, { prompt: 'English', reveal: ['Hanzi'] }],
      },
      cards: words.map((w) => ({ values: { Hanzi: w, English: `${w}-en` }, tags: [] })),
    });
  }
  const at = (day: number, hour = 9): string => new Date(2026, 11, day, hour).toISOString();
  const review = (time: string, key: string, direction: string, grade: Grade = 'good'): LogEvent => ({ time, key, event: 'review', direction, grade });
  const ids = (items: StudyItem[]): string[] => items.map((i) => `${i.key}/${i.prompt}`);

  describe('Review\'s queue (S20)', () => {
    const deck = vocab('hsk', keys);

    it('a first session: new directions up to 20, direction by direction', () => {
      const queue = buildReview([deck], new Map(), new Date(2026, 11, 1, 9), settings);
      expect(queue).toHaveLength(20);
      expect(ids(queue)).toEqual(keys.slice(0, 20).map((k) => `${k}/Hanzi`));
      expect(queue[0]).toEqual({ deckId: 'hsk', key: 'w01', cardIndex: 0, prompt: 'Hanzi', reveal: ['English'] });
    });

    it('due directions first, soonest first, then new up to 20; each direction on its own', () => {
      const log = [review(at(1), 'w01', 'Hanzi>English', 'easy'), review(at(1), 'w02', 'Hanzi>English'), review(at(1), 'w03', 'Hanzi>English')];
      const now = new Date(2027, 2, 1, 9);
      const states = replay(log, now, settings.retention);
      const queue = buildReview([deck], new Map([['hsk', log]]), now, settings);
      expect(ids(queue.slice(0, 3)).sort()).toEqual(['w01/Hanzi', 'w02/Hanzi', 'w03/Hanzi']);
      const dues = queue.slice(0, 3).map((i) => states.get(stateKey(i.key, 'Hanzi>English'))?.due.getTime() ?? 0);
      expect(dues).toEqual([...dues].sort((a, b) => a - b));
      expect(ids(queue.slice(3))).toEqual(keys.slice(3, 23).map((k) => `${k}/Hanzi`));
    });

    it('leaves out directions not due until after today', () => {
      const queue = buildReview([deck], new Map([['hsk', [review(at(1), 'w01', 'Hanzi>English', 'easy')]]]), new Date(2026, 11, 2, 9), settings);
      expect(ids(queue)).toEqual(keys.slice(1, 21).map((k) => `${k}/Hanzi`));
    });

    it('counts new directions already started today against the 20', () => {
      const log = keys.slice(0, 7).map((k) => review(at(1, 8), k, 'Hanzi>English', 'easy'));
      const queue = buildReview([deck], new Map([['hsk', log]]), new Date(2026, 11, 1, 20), settings);
      expect(queue).toHaveLength(13);
      expect(ids(queue)[0]).toBe('w08/Hanzi');
    });

    it('after every card\'s first direction is started, brings in the second', () => {
      const log = keys.map((k) => review(at(1), k, 'Hanzi>English', 'easy'));
      expect(ids(buildReview([deck], new Map([['hsk', log]]), new Date(2026, 11, 2, 9), settings))).toEqual(keys.slice(0, 20).map((k) => `${k}/English`));
    });

    it('schedules two directions from one prompt side apart (council G9)', () => {
      const two = loaded('two', {
        format: 'table',
        settings: { deck: 'two', sides: ['Hanzi', 'Pinyin', 'English'], key: ['Hanzi'], directions: [{ prompt: 'Hanzi', reveal: ['Pinyin'] }, { prompt: 'Hanzi', reveal: ['English'] }] },
        cards: [{ values: { Hanzi: '茶', Pinyin: 'chá', English: 'tea' }, tags: [] }],
      });
      const queue = buildReview([two], new Map([['two', [review(at(1), '茶', 'Hanzi>Pinyin', 'easy')]]]), new Date(2026, 11, 2, 9), settings);
      expect(queue.map((i) => i.reveal[0])).toEqual(['English']);
    });
  });

  describe('new cards across the ticked decks (start council goal 5)', () => {
    it('deals two 30-card decks\' new cards in turn, each deck\'s cards in order', () => {
      const chinese = vocab('chinese', keys.map((k) => `c${k}`));
      const orgo = vocab('orgo', keys.map((k) => `o${k}`));
      const queue = buildReview([chinese, orgo], new Map(), new Date(2026, 11, 1, 9), settings);
      expect(ids(queue)).toEqual(keys.slice(0, 10).flatMap((k) => [`c${k}/Hanzi`, `o${k}/Hanzi`]));
    });

    it('a deck that runs out of first directions goes on with its second, while the others go on with their first', () => {
      const queue = buildReview([vocab('small', ['a']), vocab('other', ['x1', 'x2'])], new Map(), new Date(2026, 11, 1, 9), settings);
      // Dealt in turn: a, x1, a's second, x2, then the rest; a card's two directions are then kept apart.
      expect(ids(queue)).toEqual(['a/Hanzi', 'x1/Hanzi', 'x2/Hanzi', 'a/English', 'x1/English', 'x2/English']);
    });
  });

  describe('a card\'s directions kept apart (start council goal 12)', () => {
    it('puts three other cards between two directions of one card where the queue has them', () => {
      const five = keys.slice(0, 5);
      // w01's two directions fall due together, before the rest; w02–w05's Hanzi ones a day later.
      const log = [
        review(at(1), 'w01', 'Hanzi>English'),
        review(at(1), 'w01', 'English>Hanzi'),
        ...five.slice(1).map((k) => review(at(2), k, 'Hanzi>English')),
      ];
      const queue = buildReview([vocab('hsk', five)], new Map([['hsk', log]]), new Date(2027, 2, 1, 9), settings);
      expect(ids(queue)).toEqual([
        'w01/Hanzi', 'w02/Hanzi', 'w03/Hanzi', 'w04/Hanzi', 'w01/English', 'w05/Hanzi',
        'w02/English', 'w03/English', 'w04/English', 'w05/English',
      ]);
      queue.forEach((item, i) => {
        const sibling = queue.findIndex((other, j) => j !== i && other.key === item.key);
        expect(Math.abs(sibling - i)).toBeGreaterThan(3);
      });
    });

    it('a card alone in the queue still shows each direction', () => {
      const queue = buildReview([vocab('one', ['a'])], new Map(), new Date(2026, 11, 1, 9), settings);
      expect(ids(queue)).toEqual(['a/Hanzi', 'a/English']);
    });
  });

  describe('today on a day the clocks change (start council reliability 11; make test-dst runs this in New York)', () => {
    // A first Good puts a direction this long ahead, whatever the date (fractional days, no fuzz).
    const first = applyReview(undefined, 'probe', 'Hanzi>English', 'good', '2026-06-01T00:00:00.000Z', settings.retention);
    const interval = first.due.getTime() - Date.parse('2026-06-01T00:00:00.000Z');
    /** A log line whose direction falls due exactly at `due`. */
    const dueAt = (key: string, due: Date): LogEvent => review(new Date(due.getTime() - interval).toISOString(), key, 'Hanzi>English');

    const days = [
      ['spring forward, a 23-hour day in New York', new Date(2027, 2, 14, 1, 30)],
      ['fall back, a 25-hour day in New York', new Date(2026, 10, 1, 1, 30)],
    ] as const;

    for (const [name, now] of days) {
      it(`${name}: due before the next local midnight is today; just after it is not`, () => {
        const midnight = startOfNextDay(now);
        expect([midnight.getHours(), midnight.getMinutes(), midnight.getDate()]).toEqual([0, 0, now.getDate() + 1]);
        expect([startOfDay(now).getHours(), startOfDay(now).getDate()]).toEqual([0, now.getDate()]);
        const log = [dueAt('w01', new Date(midnight.getTime() - 60_000)), dueAt('w02', new Date(midnight.getTime() + 60_000))];
        const queue = buildReview([vocab('hsk', ['w01', 'w02'])], new Map([['hsk', log]]), now, { ...settings, newPerDay: 0 });
        expect(ids(queue)).toEqual(['w01/Hanzi']);
      });

      it(`${name}: a direction first reviewed at 00:30 counts against today's new cards`, () => {
        const log = [review(new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 30).toISOString(), 'w01', 'Hanzi>English', 'easy')];
        expect(buildReview([vocab('hsk', keys)], new Map([['hsk', log]]), now, settings)).toHaveLength(19);
      });

      it(`${name}: Again comes back three cards later; Easy on a new card not today`, () => {
        const item: StudyItem = { deckId: 'hsk', key: 'a', cardIndex: 0, prompt: 'Hanzi', reveal: ['English'] };
        const queue: StudyItem[] = ['a', 'b', 'c', 'd', 'e'].map((key, cardIndex) => ({ ...item, key, cardIndex }));
        expect(afterGrade(queue, 0, undefined, reviewEvent(queue[0] as StudyItem, 'again', now), 0.9).queue.map((i) => i.key)).toEqual(['a', 'b', 'c', 'd', 'a', 'e']);
        expect(afterGrade(queue, 0, undefined, reviewEvent(queue[0] as StudyItem, 'easy', now), 0.9).queue).toBe(queue);
      });
    }
  });

  describe('what Review leaves out, and says so', () => {
    it('only the cards whose keys repeat; a composite key tells homographs apart (council G1)', () => {
      const words = loaded('hsk', {
        format: 'table',
        settings: { deck: 'HSK', sides: ['Hanzi', 'Pinyin', 'English'], key: ['Hanzi'], directions: [{ prompt: 'Hanzi', reveal: ['English'] }] },
        cards: [
          { values: { Hanzi: '行', Pinyin: 'xíng', English: 'to walk' }, tags: [] },
          { values: { Hanzi: '行', Pinyin: 'háng', English: 'row' }, tags: [] },
          { values: { Hanzi: '茶', Pinyin: 'chá', English: 'tea' }, tags: [] },
        ],
      });
      expect(ids(buildReview([words], new Map(), new Date(2026, 11, 1, 9), settings))).toEqual(['茶/Hanzi']);
      expect(buildReview([words], new Map(), new Date(2026, 11, 1, 9), settings)[0]?.cardIndex).toBe(2);
      expect(reviewable([words], [words]).notes).toEqual(['HSK: 2 cards are left out of Review because their keys repeat or are empty (行). Practice still has them.']);
      const composite = { ...words, deck: { ...words.deck, settings: { ...words.deck.settings, key: ['Hanzi', 'Pinyin'] } } };
      expect(ids(buildReview([composite], new Map(), new Date(2026, 11, 1, 9), settings))).toEqual(['行 · xíng/Hanzi', '行 · háng/Hanzi', '茶 · chá/Hanzi']);
      expect(reviewable([composite], [composite]).notes).toEqual([]);
    });

    it('only the directions that share a prompt and first revealed side (S57)', () => {
      const twice = loaded('twice', {
        format: 'table',
        settings: { deck: 'Twice', sides: ['Hanzi', 'Pinyin', 'English'], key: ['Hanzi'], directions: [{ prompt: 'Hanzi', reveal: ['Pinyin'] }, { prompt: 'Hanzi', reveal: ['Pinyin', 'English'] }, { prompt: 'English', reveal: ['Hanzi'] }] },
        cards: [{ values: { Hanzi: '茶', Pinyin: 'chá', English: 'tea' }, tags: [] }],
      });
      expect(ids(buildReview([twice], new Map(), new Date(2026, 11, 1, 9), settings))).toEqual(['茶/English']);
      expect(reviewable([twice], [twice]).notes).toEqual(['Twice: the directions Hanzi>Pinyin are left out of Review, because two directions share that prompt and first revealed side. Practice still has them.']);
    });

    it('decks whose review logs would be one file, neither of them (council R7)', () => {
      const repo = { owner: 'deck-owner', repo: 'decks', branch: 'main' };
      const txt = loaded('t', vocab('t', ['a']).deck, 'hsk1/ch3.txt', repo);
      const md = loaded('m', vocab('m', ['b']).deck, 'hsk1/ch3.md', repo);
      const other = loaded('o', vocab('o', ['c']).deck, 'hsk1/ch4.txt', repo);
      const { decks, notes } = reviewable([txt, other], [txt, md, other]);
      expect(decks.map((d) => d.id)).toEqual(['o']);
      expect(notes).toEqual(['t is left out of Review: its review log would be shared with hsk1/ch3.md. Rename one of the files.']);
    });
  });

  describe('grading in Review', () => {
    const item: StudyItem = { deckId: 'hsk', key: '茶', cardIndex: 0, prompt: 'English', reveal: ['Hanzi', 'Pinyin'] };

    it('writes the direction in full, and the typed answers if any', () => {
      const now = new Date('2026-12-01T09:30:00.000Z');
      expect(reviewEvent(item, 'good', now)).toEqual({ time: '2026-12-01T09:30:00.000Z', key: '茶', event: 'review', direction: 'English>Hanzi,Pinyin', grade: 'good' });
      expect(reviewEvent(item, 'hard', now, { Pinyin: ' chà ', Hanzi: '' }).typed).toBe('Pinyin: chà');
    });

    it('shows a card graded Again three cards later, and a card graded Easy not again today', () => {
      const queue: StudyItem[] = ['a', 'b', 'c', 'd', 'e'].map((key, cardIndex) => ({ ...item, key, cardIndex }));
      const again = afterGrade(queue, 0, undefined, reviewEvent(queue[0] as StudyItem, 'again', new Date(2026, 11, 1, 9)), 0.9);
      expect(again.queue.map((i) => i.key)).toEqual(['a', 'b', 'c', 'd', 'a', 'e']);
      expect(again.state.direction).toBe('English>Hanzi');
      const easy = afterGrade(queue, 0, undefined, reviewEvent(queue[0] as StudyItem, 'easy', new Date(2026, 11, 1, 9)), 0.9);
      expect(easy.queue).toBe(queue);
    });
  });
  ```

- [x] **Step 2: Run it; watch it fail.** `make test ARGS=src/study/review.test.ts`. Expected: FAIL,
  `Error: Failed to resolve import "./review" from "src/study/review.test.ts". Does the file exist?`
- [x] **Step 3: Write the code.** `src/study/review.ts`:

  ```ts
  import { cardKey, formatDirection, validateDeck, type Deck, type Direction } from '../format';
  import { logCollisions, type DeckPlace } from '../progress/mine';
  import { applyReview, directionId, directionIdOf, replay, stateKey, type ScheduleState } from '../progress/replay';
  import type { LogEvent, ReviewEvent } from '../progress/types';
  import type { LoadedDeck, Settings } from '../store';
  import { requeueAgain } from './practice';
  import type { Grade, StudyItem } from './types';

  /** Local midnight at the start of `now`'s day, and of the next. Review's "today" is the local day. */
  export function startOfDay(now: Date): Date {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }
  export function startOfNextDay(now: Date): Date {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  }

  /**
   * The keys Review can't tell apart in a deck: empty, or held by more than one card (a flagged
   * deck, council G1). Every card with such a key is left out of Review, all of them, so no two
   * cards ever share a history; Practice still studies them.
   */
  export function clashingKeys(deck: Deck): Set<string> {
    const count = new Map<string, number>();
    for (const card of deck.cards) {
      const key = cardKey(deck, card);
      count.set(key, (count.get(key) ?? 0) + 1);
    }
    return new Set([...count].filter(([key, n]) => key.trim() === '' || n > 1).map(([key]) => key));
  }

  /** The directions Review can't tell apart: two or more sharing a prompt side and a first revealed side (S57). */
  export function clashingDirections(deck: Deck): Set<string> {
    const count = new Map<string, number>();
    for (const d of deck.settings.directions) count.set(directionId(d), (count.get(directionId(d)) ?? 0) + 1);
    return new Set([...count].filter(([, n]) => n > 1).map(([id]) => id));
  }

  /** What Review studies of a deck: its cards and directions less the clashing ones, or nothing if a problem remains. */
  function studiable(deck: Deck): { cards: number[]; directions: Direction[] } | { problem: string } {
    const keys = clashingKeys(deck);
    const ids = clashingDirections(deck);
    const cards = deck.cards.flatMap((card, i) => (keys.has(cardKey(deck, card)) ? [] : [i]));
    const directions = deck.settings.directions.filter((d) => !ids.has(directionId(d)));
    const rest: Deck = { ...deck, cards: cards.map((i) => deck.cards[i] as Deck['cards'][number]), settings: { ...deck.settings, directions } };
    const problem = validateDeck(rest)[0]?.message;
    return problem === undefined ? { cards, directions } : { problem };
  }

  /** How many other cards stand between two directions of one card, where the queue has them (goal 12). */
  const SIBLING_GAP = 3;

  /** Each list's first item in turn, then each one's second, and so on; a list that runs out drops out. */
  function inTurn<T>(lists: T[][]): T[] {
    const dealt: T[] = [];
    const longest = Math.max(0, ...lists.map((list) => list.length));
    for (let i = 0; i < longest; i += 1) for (const list of lists) if (i < list.length) dealt.push(list[i] as T);
    return dealt;
  }

  /**
   * The queue with a card's directions kept apart (start council goal 12): a direction whose card
   * showed in the last SIBLING_GAP items waits, and goes in as soon as it fits, before the next item
   * in line. What can't be spread (a card alone at the end) goes in as it comes.
   */
  function spreadSiblings(items: StudyItem[]): StudyItem[] {
    const card = (item: StudyItem): string => `${item.deckId}\u241f${item.key}`;
    const out: StudyItem[] = [];
    const waiting: StudyItem[] = [];
    const fits = (item: StudyItem): boolean => !out.slice(-SIBLING_GAP).some((shown) => card(shown) === card(item));
    const placeWaiting = (): void => {
      for (let i = 0; i < waiting.length; ) {
        if (fits(waiting[i] as StudyItem)) {
          out.push(...waiting.splice(i, 1));
          i = 0;
        } else i += 1;
      }
    };
    for (const item of items) {
      placeWaiting();
      if (fits(item)) out.push(item);
      else waiting.push(item);
    }
    while (waiting.length > 0) {
      const before = waiting.length;
      placeWaiting();
      if (waiting.length === before) out.push(...waiting.splice(0, 1));
    }
    return out;
  }

  /**
   * Review's queue across the ticked decks (spec, Studying and progress): every direction due before
   * tomorrow (the next local midnight), soonest first; then new directions, up to `newPerDay` less
   * those first reviewed today. A direction is (card key, directionId), scheduled on its own. New ones
   * are dealt in turn across the decks (start council goal 5: Chinese, orgo and data science each get
   * new cards every day), each deck's in its own order: every card's first direction, in deck order,
   * then every second one, so a card's two directions aren't both new while its deck has other cards
   * new. A card's directions are then kept apart in the queue (goal 12). A flagged deck loses only
   * what clashes: every card whose key is empty or repeated, and every pair of directions sharing a
   * prompt and first revealed side (council G1, S57); any other problem leaves it out.
   */
  export function buildReview(decks: LoadedDeck[], logs: Map<string, LogEvent[]>, now: Date, s: Settings): StudyItem[] {
    const tomorrow = startOfNextDay(now).getTime();
    const today = startOfDay(now).toISOString();
    const due: { item: StudyItem; at: number; order: number }[] = [];
    const fresh: StudyItem[][] = [];
    let newToday = 0;
    for (const loaded of decks) {
      const plan = studiable(loaded.deck);
      if ('problem' in plan) continue;
      const states = replay(logs.get(loaded.id) ?? [], now, s.retention);
      for (const state of states.values()) if (state.firstReview >= today) newToday += 1;
      const deckFresh: StudyItem[] = [];
      for (const direction of plan.directions) {
        for (const cardIndex of plan.cards) {
          const key = cardKey(loaded.deck, loaded.deck.cards[cardIndex] as Deck['cards'][number]);
          const item: StudyItem = { deckId: loaded.id, key, cardIndex, prompt: direction.prompt, reveal: direction.reveal };
          const state = states.get(stateKey(key, directionId(direction)));
          if (state === undefined) deckFresh.push(item);
          else if (state.due.getTime() < tomorrow) due.push({ item, at: state.due.getTime(), order: due.length });
        }
      }
      fresh.push(deckFresh);
    }
    due.sort((a, b) => a.at - b.at || a.order - b.order);
    const dealt = inTurn(fresh).slice(0, Math.max(0, s.newPerDay - newToday));
    return spreadSiblings([...due.map((x) => x.item), ...dealt]);
  }

  /**
   * The ticked decks Review studies, and a sentence for each deck, card or direction it leaves out
   * and why: a review log another deck would share (council R7: both left out until one is renamed),
   * repeated or empty keys (council G1), directions sharing a prompt and first revealed side (S57),
   * or any other problem. `all` is every deck on the device: its place is enough (a summary will do).
   */
  export function reviewable(ticked: LoadedDeck[], all: DeckPlace[]): { decks: LoadedDeck[]; notes: string[] } {
    const collisions = logCollisions(all);
    const decks: LoadedDeck[] = [];
    const notes: string[] = [];
    for (const loaded of ticked) {
      const name = loaded.deck.settings.deck;
      const others = collisions.get(loaded.id);
      if (others) {
        notes.push(`${name} is left out of Review: its review log would be shared with ${others.join(', ')}. Rename one of the files.`);
        continue;
      }
      const plan = studiable(loaded.deck);
      if ('problem' in plan) {
        notes.push(`${name} is left out of Review: ${plan.problem}`);
        continue;
      }
      decks.push(loaded);
      const clashing = clashingKeys(loaded.deck);
      if (clashing.size > 0) {
        const cards = loaded.deck.cards.length - plan.cards.length;
        const keys = [...clashing].map((key) => (key.trim() === '' ? 'an empty key' : key)).join(', ');
        notes.push(`${name}: ${cards} cards are left out of Review because their keys repeat or are empty (${keys}). Practice still has them.`);
      }
      const directions = clashingDirections(loaded.deck);
      if (directions.size > 0) {
        notes.push(`${name}: the directions ${[...directions].join(', ')} are left out of Review, because two directions share that prompt and first revealed side. Practice still has them.`);
      }
    }
    return { decks, notes };
  }

  /** The log line for a graded review: the direction in full, the typed answers if any. */
  export function reviewEvent(item: StudyItem, grade: Grade, now: Date, typed?: Record<string, string>): ReviewEvent {
    const answers = Object.entries(typed ?? {})
      .filter(([, value]) => value.trim() !== '')
      .map(([side, value]) => `${side}: ${value.trim()}`)
      .join('; ');
    const event: ReviewEvent = {
      time: now.toISOString(), key: item.key, event: 'review',
      direction: formatDirection({ prompt: item.prompt, reveal: item.reveal }), grade,
    };
    return answers === '' ? event : { ...event, typed: answers };
  }

  /**
   * A graded review's effect on the session: the direction's new schedule, and the queue with the
   * item shown again three cards later when it is due again today (Again, or a learning step).
   */
  export function afterGrade(
    queue: StudyItem[],
    index: number,
    prev: ScheduleState | undefined,
    e: ReviewEvent,
    retention: number,
  ): { state: ScheduleState; queue: StudyItem[] } {
    const state = applyReview(prev, e.key, directionIdOf(e.direction), e.grade, e.time, retention);
    const again = state.due.getTime() < startOfNextDay(new Date(e.time)).getTime();
    return { state, queue: again ? requeueAgain(queue, index) : queue };
  }
  ```

  Add to the end of `src/study/index.ts`:

  ```ts
  export { afterGrade, buildReview, clashingDirections, clashingKeys, reviewable, reviewEvent, startOfDay, startOfNextDay } from './review';
  ```

- [x] **Step 4: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC` and `America/New_York`, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests.
- [x] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  feat(study): 🤖 build Review's queue: due first, then new dealt in turn across the decks

  buildReview lists the directions due today across the ticked decks, soonest first, then new
  directions up to new-cards-a-day less those started today; each direction, a card's key with its
  prompt and first revealed side, is scheduled on its own by FSRS (S20, council G9). New
  directions are dealt in turn across the decks, so Chinese, orgo and data science each get new
  cards every day (start council goal 5), and a card's directions are kept three cards apart, so
  one doesn't give the other away (goal 12). "Today" ends at the next local midnight, tested on
  both of New York's clock-change days (reliability 11). A flagged deck loses only its cards with
  repeated or empty keys and its clashing directions (council G1, S57), and decks whose logs would
  be one file are left out (council R7); reviewable says which, and why.

  New test failed first with: Error: Failed to resolve import "./review" from
  "src/study/review.test.ts". Does the file exist?

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 12
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add src/study/review.ts src/study/review.test.ts src/study/index.ts`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [x] **Step 6: Review, look forward, close.**

  Tier 2: Matt Pocock's `code-review` from `TASK_BASE`, its two axes in two subagents, given this task, its scenario rows and the spec; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Say at dispatch: "Tier 2; two-axis code-review."

  Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Grep the docs for every name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.

  Forward: Task 13 consumes `reviewable`, `buildReview`, `reviewEvent`, `afterGrade`, and adds `reviewDeckIds` and `reviewChoicesFor` to this file; Phase 6's "N cards due" reminder counts `buildReview(...)`'s due part, which the sibling spread can reorder but never shortens. Check Phase 6's listing names them.

  Docs: `docs/architecture.md`'s `src/study` block: add `reviewable`, `clashingKeys`, `clashingDirections`, `reviewEvent`, `afterGrade`, `startOfDay`, `startOfNextDay`, and `buildReview`'s two rules (new cards dealt in turn across the decks; a card's directions kept apart). The spec's *Studying and progress*, the Review bullet: "new cards up to a daily limit (20 by default), dealt in turn across the ticked decks; a card's directions are kept apart in the queue" (agent's ruling at Phase 2's start, from the start council's goals 5 and 12; log it as decided without Dan at close).

  Carried here from Phase 1's per-task Minors, on files this task touches (fix now if cheap, else the phase-end list): Task 20's "both 行 cards show the same Hanzi prompt (by design; reconsider with Review in Phase 2)": with a composite key Review tells them apart (this task's G1 test), and the recipe's key is checked here. Known, not fixed: `requeueAgain` puts an Again card back three cards later, which can land next to its sibling direction; the spread applies only when the queue is built (a phase-end row if the review rates it Important).

  Close, in its own commit: tick this task's boxes, set **Now** to the next task, add any "Built differently" note and "Ruling:" lines, put deferred findings on the phase-end list, fill this task's scenarios in the spec's Phase and task column and set their status to `built`. The message:

  ```text
  docs(plan): 🤖 close Task 12: Review's queue, and what it leaves out

  Drift: <how the build departed from the plan, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 2
  Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 12
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then the ledger line `Task 12: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) in `.superpowers/sdd/2026-11-30-flashcards-phase-2/progress.md`. CI: the task is closed once a run on its closing commit, or a later one on the branch, is green; a red run reopens it (`docs(plan): 🤖 reopen Task 12: CI red`).

***

### Task 12a: Typed glosses: alternatives, words in parentheses, and "to"

> **Ledger note** (incident, 2026-12-02/03): the Task 12a implementer left a shell (pid 27787) stuck at `cat > /tmp/x` with a Python edit queued behind it that would have overwritten `src/study/typing.ts` (undoing cf59d98) and two docs. The first kill was refused by the permission check; Dan was asked and chose "Let Claude stop it", and it was stopped. Checked afterwards: tree clean, the three files match 44c3c31. The implementer contract gained "No stray processes".

> **Forward (Phase 2 start):** new, split from Task 12's old steps 6–9 (start council simplicity 10),
> so the queue's review isn't asked to judge gloss matching. The code is the old listing, unchanged;
> the Expected line adds what the run saw (listing run R11).

**Tier:** 2 · **Scenarios:** S10 (typed answers; the rule this task widens) · **Council:** phase 1
end council goal F6 (sent to "Phase 2's typing or Review task"); start council simplicity 10

Listing run: 2026-12-02, at Phase 2's start (`listing-run.md`, Task 12 step 9): `typing.test.ts` 50
of 50, also under `TZ=UTC` and `America/New_York`; run again in the re-plan's scratch build, 50 of
50. Seven of the HSK recipe's 30 English sides are glosses like "to eat", "OK; all right" or
"Chinese (language)"; from this phase the suggestion feeds Review's grade, so "eat" must not suggest
Again.

**Files:**
- Modify: `src/study/typing.ts`, `docs/deck-format.md`, the spec's *Answering* bullet (what a typed
  answer matches)
- Test: `src/study/typing.test.ts` (goal F6's tests added)

**Interfaces:**
- Consumes: Phase 1's `checkTyped`, `suggest`, `RANK`, `pinyinFromNumbers` (`src/study/typing.ts`).
- Produces: `checkTyped(typed, expected)` unchanged in its signature; an answer now counts as exact
  against any `;`-separated part of the side, with its words in parentheses and a leading "to"
  optional, on either side.

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [x] **Step 1: Write the failing tests (end council goal F6).** Add to the end of
  `src/study/typing.test.ts`:

  ```ts
  describe('goal F6: a gloss with alternatives, words in parentheses, or "to"', () => {
    it.each([
      ['eat', 'to eat'],
      ['ok', 'OK; all right'],
      ['all right', 'OK; all right'],
      ['row', 'row; line (of text)'],
      ['line', 'row; line (of text)'],
      ['Chinese', 'Chinese (language)'],
      ['to eat', 'eat'],
    ])('"%s" matches "%s" exactly', (typed, expected) => {
      expect(checkTyped(typed, expected).suggestion).toBe('good');
    });

    it('still asks for the words: another word is Again, a slip in one alternative Hard', () => {
      expect(checkTyped('drink', 'to eat').suggestion).toBe('again');
      expect(checkTyped('lin', 'row; line (of text)').suggestion).toBe('hard');
      expect(checkTyped('thanks', 'thank you').suggestion).toBe('again');
    });
  });
  ```

- [x] **Step 2: Run them; watch them fail.** `make test ARGS=src/study/typing.test.ts`. Expected:
  FAIL, `expected 'again' to be 'good'` (for "eat" against "to eat", and the rest), and `expected 'again' to be 'hard'` for "lin" against "row; line (of text)".
- [x] **Step 3: Write the code.** In `src/study/typing.ts`, replace

  ```ts
  /**
   * Checks a typed answer: exact (ignoring case, spaces and punctuation) suggests Good; a wrong tone
   * or a one-letter slip, Hard; anything else, Again. Tone numbers are read as pinyin when that
   * scores at least as well, and `shown` is the answer as it was read ("cha2" → "chá").
   */
  export function checkTyped(typed: string, expected: string): { suggestion: Suggestion; shown: string } {
    const converted = pinyinFromNumbers(typed);
    const asPinyin = suggest(converted, expected);
    const asTyped = suggest(typed, expected);
  ```

  with

  ```ts
  /**
   * The forms a side's value accepts as exact (goal F6): the whole value, and each `;`-separated part,
   * with and without its words in parentheses, and with and without a leading "to" ("to eat" → "eat").
   */
  function accepted(expected: string): string[] {
    const forms = new Set([expected]);
    for (const part of expected.split(';')) {
      const whole = part.trim();
      const bare = whole.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
      for (const form of [whole, bare, whole.replace(/^to\s+/i, ''), bare.replace(/^to\s+/i, '')]) if (form !== '') forms.add(form);
    }
    return [...forms];
  }

  /** The best suggestion for an answer, as typed or without a leading "to", against any accepted form. */
  function bestSuggestion(answer: string, expected: string): Suggestion {
    let best: Suggestion = 'again';
    for (const typed of new Set([answer, answer.replace(/^\s*to\s+/i, '')])) {
      for (const form of accepted(expected)) {
        const suggestion = suggest(typed, form);
        if (RANK[suggestion] > RANK[best]) best = suggestion;
      }
    }
    return best;
  }

  /**
   * Checks a typed answer: exact (ignoring case, spaces and punctuation) against any form the side
   * accepts suggests Good; a wrong tone or a one-letter slip, Hard; anything else, Again. Tone
   * numbers are read as pinyin when that scores at least as well, and `shown` is the answer as it
   * was read ("cha2" → "chá").
   */
  export function checkTyped(typed: string, expected: string): { suggestion: Suggestion; shown: string } {
    const converted = pinyinFromNumbers(typed);
    const asPinyin = bestSuggestion(converted, expected);
    const asTyped = bestSuggestion(typed, expected);
  ```

  In `docs/deck-format.md`, replace

  ```markdown
  Leading and trailing spaces and blank lines around a value are dropped, in both formats.
  ```

  with

  ```markdown
  Leading and trailing spaces and blank lines around a value are dropped, in both formats.

  **A typed answer** (when the study settings type a side) matches the value when it matches any of
  its `;`-separated parts, ignoring case, spaces, punctuation, words in parentheses and a leading
  "to": `eat` matches `to eat`, and `row` matches `row; line (of text)`.
  ```

  In the spec's *Studying and progress*, the *Answering* bullet, replace

  ```markdown
    exact answer suggests Good, a close one (a wrong tone, a one-letter slip) Hard, anything else
  ```

  with

  ```markdown
    exact answer suggests Good (any `;`-separated part of the side counts, its words in parentheses
    and a leading "to" optional: `eat` for "to eat"; phase 1 end council, goal F6), a close one (a
    wrong tone, a one-letter slip) Hard, anything else
  ```

- [x] **Step 4: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC` and `America/New_York`, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests.
- [x] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  fix(study): 🤖 a typed answer matches any alternative of a side, with "to" and parentheses optional

  Seven of the HSK recipe's 30 English sides are glosses like "to eat", "OK; all right" or
  "Chinese (language)", and an answer of "eat", "ok" or "Chinese" suggested Again; from this phase
  that suggestion feeds Review's grade (phase 1 end council, goal F6). An answer now counts as
  exact against any ;-separated part of the side, with its words in parentheses and a leading "to"
  optional, on either side. deck-format.md and the spec's Answering bullet say so.

  New tests failed first with: expected 'again' to be 'good'

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 12a
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add src/study/typing.ts src/study/typing.test.ts docs/deck-format.md docs/superpowers/specs/2026-11-30-flashcards-design.md`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [x] **Step 6: Review, look forward, close.**

  Tier 2: Matt Pocock's `code-review` from `TASK_BASE`, its two axes in two subagents, given this task, its scenario rows and the spec; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Say at dispatch: "Tier 2; two-axis code-review."

  Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Grep the docs for every name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.

  Forward: Task 13's Review suggests a grade through `checkTyped`; Phase 3's Anki-text import keeps glosses as they are (nothing to change). Check no later listing pins the old exact-match rule.

  Docs: done in Step 3: `docs/deck-format.md` and the spec's *Answering* bullet. Log goal F6's rule on the phase Q&A page as decided without Dan (the end council's F6, sent to this phase).

  Carried here from Phase 1's per-task Minors, on files this task touches (fix now if cheap, else the phase-end list): Task 16's "bare thresholds 3 and 60 in typing.ts; the long ternary at typing.ts:241".

  Close, in its own commit: tick this task's boxes, set **Now** to the next task, add any "Built differently" note and "Ruling:" lines, put deferred findings on the phase-end list, fill this task's scenarios in the spec's Phase and task column and set their status to `built`. The message:

  ```text
  docs(plan): 🤖 close Task 12a: Typed glosses: alternatives, words in parentheses, and "to"

  Drift: <how the build departed from the plan, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 2
  Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 12a
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then the ledger line `Task 12a: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) in `.superpowers/sdd/2026-11-30-flashcards-phase-2/progress.md`. CI: the task is closed once a run on its closing commit, or a later one on the branch, is green; a red run reopens it (`docs(plan): 🤖 reopen Task 12a: CI red`).

***

### Task 13: Review on the Study page, with what's kept on the device

> **Built differently (Task 13, commits 6810eed; fix round bf1233b, f46888d, 93c21a2, 86b1805;
> docs 2b6d914, 947ffe7):** the listing stays as planned. The build (6810eed) is the listing's code
> and tests, with one drift:
> - **The unreadable-lines note follows Task 9's forward note** (above; its re-review, N5), which
>   the listing's `useReview.ts` didn't. `lines()` names the first `MAX_LOG_PROBLEMS` lines, then ",
>   and more from line N", as `LogFormatError` does. A new `unreadableNote()` says a `line: 0`
>   problem (a log over 10 MB) in its own message, never "line 0". `MAX_LOG_PROBLEMS` joins
>   `src/progress`'s barrel for it. Two tests in `Review.test.tsx` pin it, both RED first on the
>   listing's note: a 10,000,001-byte log through the fake GitHub, and 150 unreadable lines.
> - `docs/architecture.md` changed in the build commit, and `git add` named it and
>   `src/progress/index.ts` besides the listing's paths.
>
> The Tier 2 review changed:
> - **A grade carries the card it was given for** (bf1233b; standards I1, with M2's double-press
>   test). `grade()` read the card from the latest state, so a key read after a grade was kept,
>   before the next card was drawn, graded the next card unseen, with the old typed answers.
>   `SessionShell` now hands `onGrade` the card it drew (`ShownCard`: index and item), and
>   `useReview` drops a grade whose card isn't the current one.
> - **A key pressed while a grade is still being kept says so** (f46888d; standards M1).
>   `ReviewState.waiting`, and the shell's `status` line: "Still keeping your grade on this device.
>   The next card shows once it's kept."
> - **The Progress region's empty case speaks for Review's decks** (93c21a2; spec I2). It reads
>   "Nothing from these decks is kept on this device yet.", not "Nothing kept on this device yet.",
>   which was false while another deck held reviews kept only here. The two listed tests that
>   quoted the old words take the new ones.
> - **The device's logs are read once as Review opens** (86b1805; standards M4). Review offers its
>   first read through `takeLogs` to the first session's queue, once; a later session reads its own.
> - The docs: the README (2b6d914; spec I1); the 1 ms rule, Review's decks' default and the
>   architecture sequence (947ffe7; spec M7, M9, M10).
>
> `Review.test.tsx` has 20 tests, `ReviewStorage.test.tsx` 3, and the suite 662.
>
> **Ruling:** the Progress region counts and speaks for Review's decks (the session's, less what it
> leaves out), not every deck on the device. Its empty case says "Nothing from these decks…", so it
> is never false (spec I2's cheaper option). Counting across the device would cost store reads per
> deck on every grade. If wrong, the cost is that reviews kept only here for a deck outside Review's
> decks show nowhere in Review; the Library's progress lines (Task 14) show each deck's.

> **Forward (Phase 2, Task 9's close):** Task 9 as built changes two things this listing shows or
> relies on; its Library and store calls are otherwise used as built:
> - **`progressOf(deck).problems` isn't only line numbers** (R17; Task 9's re-review, N5). A log over
>   10 MB is one problem on `line: 0`, whose message says so, and a log with more than 100 unreadable
>   lines ends with one issue counting the rest ("And K more lines this app can't read, from this one
>   on."). The `lines(problems)` helper (Step 3's progress bar) must say the first in its own words,
>   never "line 0", and the second as "and more from line N", as Task 9a's `LogFormatError` does.
> - **A cached log counts only while its repo is ticked, and unticking deletes it** (standards I1):
>   every test here that replays a committed log ticks its repo first, as listed; keep it so.

> **Forward (Phase 2, Task 8's close):** Task 8's review (Standards F1, Spec M1) checked `grade()`
> against the store as built. It already counts a grade as kept only once `addUnsaved` resolves, and
> shows any refusal, `SupersededError` included, with the card left where it is. Two comments were
> wrong: they called an upgrade an older tab holds a refusal. A version-1 tab that never gives way
> makes every store call wait, never reject, so Study stays on "Loading decks…" under the "close
> other tabs" notice and Review deals no card until that tab closes; nothing can be graded meanwhile.
> - `ReviewStorage.test.tsx`'s mock comment and `useReview.ts`'s `reasonOf` comment now say "storage
>   full, evicted, or a newer version took the database", and that the held upgrade waits.
> - `ReviewStorage.test.tsx` gains a test: with a version-1 connection open and no `blocking`
>   handler, Study shows "Loading decks…" and the notice, a key press deals and keeps nothing, and
>   once that tab closes the first card shows, with "Nothing kept on this device yet." and no record.
>   Added after the listing run; run once at Task 8's close against Phase 1's Study, where it fails
>   only at the Progress line (Step 2's Expected).
> - Consumes adds `watchForTrouble`, `NOTICE_TEXT` and idb's `openDB`.

> **Forward (Phase 2, Task 7's close):** Task 7's review found that a review from a clock set back
> was graded after the last one live, and before it on the next replay of the same log, since
> replay sorts by time (Task 7's review, Standards F3, Spec M3; fixed in 1ec3cb5).
> - `applyReview` now counts a review dated at or before its direction's last one as made 1 ms after
>   it, and the state's `lastReview` is that time.
> - `grade()` computes `afterGrade` first and keeps the review with `addUnsaved` at `state.lastReview`
>   (the clock's time unless it was set back), so the log sorts it after the last one. Only then does
>   it move the session on. A grade the device refuses still leaves the card where it is.
> - The clock test checks the third record is logged 1 ms after the first. The browser test's three
>   records, made at one fixed time, are logged at +0, +0 and +1 ms: 你好's second review counts
>   just after its Again.
> - Docs: `docs/deck-format.md`'s **time** and the spec's review log say that a review the device dates
>   at or before its direction's last one is logged 1 ms after that one.

> **Forward (Phase 2 start):** rewritten by the re-plan for Review without a token
> (`replan-brief.md`; listing run, Task 13's dependencies). Gone to Phase 7's Task 10: `AutoSaver`,
> `saveAllProgress`, Save, the public-repo question, the save on hide, About's commit sentence, and
> the five tests that need them (Save, auto save at the end and when hidden, both public-repo tests)
> and the browser test's commit half. What changed here, each claim checked against Phase 1's code
> and the old listing first:
> - **The status says where the progress is** (start council goal 1): a region "Progress" with
>   "N reviews kept on this device." and what Export does, or "In the repo's log.", never "All
>   reviews saved."; the first test asserts it after "Review done".
> - **The first card comes from the device at once** (goal 6, reliability 13): the old `useReview`
>   awaited `refreshLogs` before building the queue. Now the queue is built from the device, then
>   `refreshLogs` runs in the background and the queue is rebuilt only while nothing has been graded
>   (and only if it changed); a test's fetch never answers and the first card still shows.
> - **Review's decks are its own** (goal 4): the old listing read and saved Practice's kept
>   `deckIds`. Now meta `'review'` keeps `ReviewChoices`; the default is every deck with history,
>   else every deck from a repo or a paste, and this app's recipes only when no other deck is on the
>   device (goal 5). How much each tap shows and the typed sides stay Practice's.
> - **Study opens on the mode used last** (goal 9): `#/study` opened Practice always
>   (`src/ui/router.ts` defaults to `/study`, which named no mode). Meta `'mode'` keeps it; an
>   address naming a deck (the Guide's Study this) opens Practice and keeps nothing.
> - **One session shell** (goal 10): Practice and Review share `SessionShell`, and the keys move into
>   `CardView`, so keys 1 to 4 grade with the typed answers (the old key handler called `grade(g)`
>   without them). The keys bind in a layout effect: bound in a plain effect, a key pressed the
>   moment a card showed was lost in about one full run in two of `Review.test.tsx` (seen while
>   checking this listing).
> - **`grade()` lets go of its busy flag in a `finally`** (reliability 8; with Task 7's clamp, a
>   clock that steps back no longer stops Review: a test).
> - **"Left out of Review" names a mine log's unreadable lines** (reliability 3), from
>   `progressOf(deck).problems`.
> - Tests use Phase 1's fake (`FakeGitHub({ repos })`, `requests`), never `signIn` or the token
>   fake; S26 uses a local deck and a fetch spy that must never be called. The browser test routes a
>   public repo with `fakeGitHub(page, repos)` and reads three records from the `unsaved` store; a
>   second one is goal 2's (tick "This repo's progress is mine", reload, GitHub out of reach: Review
>   has the committed schedule). The Expected line is the run's (listing run R12).

**Tier:** 2 · **Scenarios:** S20 (on screen), S21 (in the browser: one record per grade), S23 (the
count of reviews kept on the device; Save and auto save are Phase 7's), S26, S55 (a repo not ticked
as mine: its log never read), S57 (said on screen) · **Council:** G1 and R7 (said on screen), R5
(a grade the device refuses), R16 (a fixed clock), R22 (`askPersistentStorage`); start council goals
1, 2, 4, 5, 6, 9, 10, reliability 3, 8, 9, 13

Listing run: 2026-12-02, at Phase 2's start (`listing-run.md`): the old listing ran green only with
deferred Tasks 1, 2, 10 and 11. The rewrite ran on 2026-12-02 in a scratch build (Tasks 0a–0c as the
old Task 0 less its removals, 6, 7 with the re-plan's clamp, 8 and 9 to the re-plan's names, 8a's
5-second Testing Library wait, a stand-in for Task 9's Library checkbox, then Tasks 12, 12a and
this one): `Review.test.tsx` 14 of 14 eight runs in a row, `ReviewStorage.test.tsx` 1 of 1,
`review.test.ts` 25 of 25; the whole suite 524 of 524 eight times, and under `TZ=UTC` and
`America/New_York`; `tsc --noEmit` and ESLint clean; the browser tests 17 of 17, `review.spec.ts` 2
of 2. Phase 1's Study tests pass unchanged on the shared shell.

Review's session: each grade is kept with `addUnsaved` before the card moves on, so closing the tab
loses nothing, and a grade the device refuses says so (council R5); the session asks the browser
to keep the site's storage (Phase 1's `askPersistentStorage`, council R22); the tests fix the clock
(council R16). Nothing is committed: progress stays on the device until it is exported (Task 14),
or, from Phase 7, saved to GitHub.

**Files:**
- Create: `src/ui/study/SessionShell.tsx` (Practice's and Review's one frame),
  `src/ui/study/useReview.ts` (the session: queue, grades kept first, the background refresh, what's
  kept), `src/ui/study/ReviewSession.tsx` (the screen, what's left out, the Progress region),
  `e2e/review.spec.ts`
- Modify: `src/store/settings.ts` (`ReviewChoices`, `StudyMode`), `src/store/db.ts` (meta `'review'`
  and `'mode'`), `src/store/index.ts`, `src/study/review.ts` (`reviewDeckIds`, `reviewChoicesFor`),
  `src/study/index.ts`, `src/ui/study/CardView.tsx` (the keys), `src/ui/study/StudyPage.tsx` (the
  Review / Practice switch, Review, the last mode), `src/ui/study/PracticeSettings.tsx` (Review hides
  start side, sides in play and order), `src/ui/about/AboutPage.tsx` (where progress lives),
  `src/ui/styles.css`
- Test: `src/ui/study/Review.test.tsx`, `src/ui/study/ReviewStorage.test.tsx`,
  `src/study/review.test.ts` (Review's decks)

**Interfaces:**
- Consumes: Task 12's `reviewable`, `buildReview`, `reviewEvent`, `afterGrade`; Task 9's
  `refreshLogs`, `loadReviewLogs`, `progressOf` (`DeckProgressState`: `mine`, `inRepo`, `kept`,
  `problems`; Task 9a added `readAt` and `current`, which this task doesn't read), `DeckPlace`, and the Library's "This repo's progress is mine" checkbox (the browser
  test); Task 8's `addUnsaved`, `setMine`, `getLog`, `listUnsaved`; Task 7's `replay`, `stateKey`,
  `directionId`, `type ScheduleState` (its `lastReview`, the time a review counted at, is the time
  `grade()` logs it at); Task 6's `writeLog`; Task 8a's 5-second Testing Library wait (`src/test/setup.ts`);
  Task 0a's `APP_REPO`, `sameRepo`; Phase 1's `CardView` (with `grades`, and `onOnlineVoices`,
  which Study passes once the stored settings are read), `PRACTICE_GRADES`, `REVIEW_GRADES`,
  `typeable`, `StudyChoices`, `getPracticeChoices`, `savePracticeChoices`, `usePractice`, `itemId`,
  `askPersistentStorage`, `notify`, `watchForTrouble`, `NOTICE_TEXT`, `FakeGitHub` (`fetch`,
  `requests`), `e2e/fake-github.ts`'s `fakeGitHub(page, repos)`; idb's `openDB` (the upgrade test's
  older tab).
- Produces:
  - `src/store`: `interface ReviewChoices { ticked: string[]; unticked: string[] }` (meta
    `'review'`), `getReviewChoices(): Promise<ReviewChoices | null>`, `saveReviewChoices(c)`;
    `type StudyMode = 'review' | 'practice'` (meta `'mode'`), `getStudyMode(): Promise<StudyMode | null>`,
    `saveStudyMode(mode)`.
  - `src/study`: `reviewDeckIds(decks: DeckPlace[], history: Set<string>, choices: ReviewChoices | null): string[]`;
    `reviewChoicesFor(ids: string[], present: DeckPlace[]): ReviewChoices`.
  - `src/ui/study`: `<SessionShell … />`; `useReview(decks, settings)` returning
    `{ review, kept, item, grade, reveal }` with `ReviewState` and `KeptState`;
    `<ReviewSession decks all choices settings onOnlineVoices? />`; `CardView` handles the keys
    (Space or Enter, then 1, 2, … in its buttons' order, with the typed answers);
    `PracticeSettings` gains `mode?: 'practice' | 'review'`; the "Study mode" navigation with links
    "Review" and "Practice" (each `?mode=…`); the list "Left out of Review"; an alert when a grade
    can't be kept (the card stays; council R5); the region "Progress" (status "N reviews kept on this
    device.", "In the repo's log." or "Nothing kept on this device yet.", and the export note); the
    texts "Card N · M left", "Review done", "Nothing to review today".
  - Phase 7's Task 10 adds Save, auto save and the public-repo question to the Progress region.

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [x] **Step 1: Write the failing tests.** `src/ui/study/Review.test.tsx`:

  ```tsx
  import { act, render, screen, waitFor, within } from '@testing-library/react';
  import userEvent from '@testing-library/user-event';
  import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
  import { parseDeck } from '../../format';
  import { writeLog } from '../../progress';
  import { getLog, getPracticeChoices, getReviewChoices, getStudyMode, listUnsaved, putDeck, resetDb, savePracticeChoices, setMine, type LoadedDeck } from '../../store';
  import { FakeGitHub } from '../../test/fake-github';
  import { App } from '../App';

  // These tests review their own decks: the bundled ones, always in the app's list since Phase 1's
  // wave 4a, are left out (as StudyPage.test.tsx leaves them out).
  vi.mock('../library/builtin', async (importOriginal) => {
    const actual = await importOriginal<typeof import('../library/builtin')>();
    return { ...actual, withBuiltinDecks: (stored: LoadedDeck[]) => stored };
  });

  const TEXT = '#deck:Words\n#columns:English|Hanzi\n#key:Hanzi\ntea|茶\nhello|你好\n';
  const REPO = { owner: 'deck-owner', repo: 'decks', branch: 'main' };
  // 茶 reviewed Easy the day before: on GitHub, in the deck's log; due again days from now.
  const COMMITTED = writeLog([{ time: new Date(2026, 10, 30, 9).toISOString(), key: '茶', event: 'review', direction: 'English>Hanzi', grade: 'easy' }]);

  function loaded(id: string, repo: LoadedDeck['repo'], text = TEXT, path = 'words.txt'): LoadedDeck {
    const result = parseDeck(text, path);
    if (!result.ok) throw new Error(result.errors[0]?.message);
    return { id, repo, path, url: `https://example.org/${path}`, sha: null, deck: result.deck, flagged: result.flagged, fetchedAt: '2026-11-30T00:00:00Z' };
  }
  const local = loaded('local:words.txt', null);
  const own = loaded('deck-owner/decks@main:words.txt', REPO);

  /** A fake GitHub holding the deck and, unless `log` is null, its committed log. */
  function github(log: string | null = COMMITTED): FakeGitHub {
    return new FakeGitHub({ repos: [{ ...REPO, files: [{ path: 'words.txt', text: TEXT }, ...(log === null ? [] : [{ path: 'words.reviews.tsv', text: log }])] }] });
  }

  beforeEach(async () => {
    // A fixed clock (council R16): "today" and the requeue can't move under the test at midnight.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 1, 9) });
    await resetDb();
    window.location.hash = '#/study?mode=review';
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const press = async (key: string) => {
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key }));
    });
  };
  /** Grades the card with a key, then waits until the grade is kept and the next card (or the end) shows. */
  const grade = async (key: string, next: string) => {
    await press(key);
    await screen.findByText(next);
  };
  const progress = () => screen.getByRole('region', { name: 'Progress' });

  describe('Review (S20, S21)', () => {
    it('reviews new cards, keeps each grade on the device at once, and says the reviews are kept here (start council goal 1)', async () => {
      await putDeck(local);
      render(<App />);
      expect(await screen.findByText('Card 1 · 2 left')).toBeTruthy();
      expect(within(progress()).getByRole('status').textContent).toBe('Nothing kept on this device yet.');
      await grade('3', 'Card 2 · 1 left');
      expect(await listUnsaved(local.id)).toEqual([{ time: new Date(2026, 11, 1, 9).toISOString(), key: '茶', event: 'review', direction: 'English>Hanzi', grade: 'good' }]);
      await grade('4', 'Review done');
      await waitFor(() => expect(within(progress()).getByRole('status').textContent).toBe('2 reviews kept on this device.'));
      expect(within(progress()).getByText(/to keep a copy\./).textContent).toBe('Export from the Library to keep a copy.');
      expect(within(progress()).queryByText(/saved/i)).toBeNull();
    });

    it('the next session has nothing due today', async () => {
      await putDeck(local);
      const first = render(<App />);
      await screen.findByText('Card 1 · 2 left');
      await grade('3', 'Card 2 · 1 left');
      await grade('4', 'Review done');
      first.unmount();
      render(<App />);
      expect(await screen.findByText('Nothing to review today')).toBeTruthy();
    });

    it("keys grade with the typed answers, as the buttons do (start council goal 10)", async () => {
      await putDeck(local);
      await savePracticeChoices({ deckIds: null, start: { kind: 'random' }, hidden: [], order: 'shuffle', reveal: 'one', typed: ['Hanzi'] });
      render(<App />);
      await screen.findByText('Card 1 · 2 left');
      await userEvent.type(screen.getByLabelText('Type the Hanzi'), '茶');
      await userEvent.click(screen.getByRole('button', { name: 'Check' }));
      await grade('3', 'Card 2 · 1 left');
      expect((await listUnsaved(local.id))[0]).toMatchObject({ key: '茶', grade: 'good', typed: 'Hanzi: 茶' });
    });

    it("a clock that steps back doesn't stop Review (start council reliability 8)", async () => {
      await putDeck(local);
      render(<App />);
      await screen.findByText('Card 1 · 2 left');
      await grade('1', 'Card 2 · 2 left');
      await grade('4', 'Card 3 · 1 left');
      // The phone's clock is corrected back ten seconds before the Again card returns: ts-fsrs would
      // throw on a review dated before the last (Task 7 counts it 1 ms after the last), and the key
      // still works.
      vi.setSystemTime(new Date(2026, 11, 1, 8, 59, 50));
      await grade('4', 'Review done');
      const kept = await listUnsaved(local.id);
      expect(kept).toHaveLength(3);
      // Logged at the time it counted, so a reload replays it after the Again (Task 7's review, F3).
      expect(kept[2]?.time).toBe(new Date(Date.parse(kept[0]?.time ?? '') + 1).toISOString());
    });
  });

  describe('a repo whose progress is mine (S55, start council goals 2 and 6)', () => {
    it('shows the first card from the device at once, though GitHub never answers', async () => {
      await putDeck(own);
      await setMine(REPO, true);
      vi.stubGlobal('fetch', vi.fn<typeof fetch>(() => new Promise<Response>(() => undefined)));
      render(<App />);
      expect(await screen.findByText('Card 1 · 2 left')).toBeTruthy();
    });

    it('reads its committed log in the background, and rebuilds the queue while nothing is graded', async () => {
      await putDeck(own);
      await setMine(REPO, true);
      const gh = github();
      let answer: () => void = () => undefined;
      const answered = new Promise<void>((resolve) => {
        answer = resolve;
      });
      vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (...args) => {
        await answered;
        return gh.fetch(...args);
      }));
      render(<App />);
      expect(await screen.findByText('Card 1 · 2 left')).toBeTruthy();
      answer();
      // 茶 is due in days by the committed log: today, only 你好 is new.
      expect(await screen.findByText('Card 1 · 1 left')).toBeTruthy();
      await grade('3', 'Review done');
      await waitFor(() => expect(within(progress()).getByRole('status').textContent).toBe('1 review kept on this device.'));
      expect(within(progress()).getByText(/to save them to the repo\./).textContent).toBe('Export them from the Library to save them to the repo.');
    });

    it('keeps the queue once a card is graded, and the log waits for the next session', async () => {
      await putDeck(own);
      await setMine(REPO, true);
      const gh = github();
      let answer: () => void = () => undefined;
      const answered = new Promise<void>((resolve) => {
        answer = resolve;
      });
      vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (...args) => {
        await answered;
        return gh.fetch(...args);
      }));
      render(<App />);
      await screen.findByText('Card 1 · 2 left');
      await grade('3', 'Card 2 · 1 left');
      answer();
      await waitFor(async () => expect((await getLog(own.id))?.events).toHaveLength(1));
      expect(screen.getByText('Card 2 · 1 left')).toBeTruthy();
    });

    it("says when every review is in the repo's log", async () => {
      await putDeck(own);
      await setMine(REPO, true);
      const both = writeLog(['茶', '你好'].map((key) => ({ time: new Date(2026, 10, 30, 9).toISOString(), key, event: 'review' as const, direction: 'English>Hanzi', grade: 'easy' as const })));
      vi.stubGlobal('fetch', github(both).fetch);
      render(<App />);
      expect(await screen.findByText('Nothing to review today')).toBeTruthy();
      await waitFor(() => expect(within(progress()).getByRole('status').textContent).toBe("In the repo's log."));
    });

    it("names the lines of the repo's log it can't read, and reviews by the rest (start council reliability 3)", async () => {
      await putDeck(own);
      await setMine(REPO, true);
      vi.stubGlobal('fetch', github(`${COMMITTED}not a log line\n`).fetch);
      render(<App />);
      expect(await screen.findByText('Card 1 · 1 left')).toBeTruthy();
      const left = await screen.findByRole('list', { name: 'Left out of Review' });
      expect(within(left).getByText("Words: Review leaves out line 2 of the repo's review log, which the app can't read. Fix it there, then refresh the repo in the Library.")).toBeTruthy();
    });

    it('a repo not ticked as mine: its committed log is never read, and its progress stays on the device (S55)', async () => {
      await putDeck(own);
      const gh = github();
      vi.stubGlobal('fetch', gh.fetch);
      render(<App />);
      expect(await screen.findByText('Card 1 · 2 left')).toBeTruthy();
      await grade('3', 'Card 2 · 1 left');
      await waitFor(() => expect(within(progress()).getByRole('status').textContent).toBe('1 review kept on this device.'));
      expect(gh.requests).toEqual([]);
      expect(await getLog(own.id)).toBeUndefined();
    });
  });

  describe("Review's decks (start council goals 4 and 9)", () => {
    const other = loaded('local:other.txt', null, '#deck:Other\n#columns:English|Hanzi\n#key:Hanzi\nwater|水\nfire|火\n', 'other.txt');

    it("are its own: Practice's ticks don't change them, and its ticks don't change Practice's", async () => {
      await putDeck(local);
      await putDeck(other);
      const practice = { deckIds: [local.id], start: { kind: 'first' }, hidden: [], order: 'deck', reveal: 'one', typed: [] } as const;
      await savePracticeChoices({ ...practice, deckIds: [...practice.deckIds], hidden: [], typed: [] });
      render(<App />);
      expect(await screen.findByText('Card 1 · 4 left')).toBeTruthy();
      await userEvent.click(screen.getByRole('checkbox', { name: /^Other/ }));
      expect(await screen.findByText('Card 1 · 2 left')).toBeTruthy();
      await waitFor(async () => expect(await getReviewChoices()).toEqual({ ticked: [local.id], unticked: [other.id] }));
      expect(await getPracticeChoices()).toEqual({ ...practice, deckIds: [local.id], hidden: [], typed: [] });
    });

    it('Study opens on the mode used last; an address naming a deck opens Practice and keeps nothing', async () => {
      await putDeck(local);
      const first = render(<App />);
      await screen.findByText('Card 1 · 2 left');
      await waitFor(async () => expect(await getStudyMode()).toBe('review'));
      first.unmount();
      window.location.hash = '#/study';
      const second = render(<App />);
      expect(await screen.findByRole('region', { name: 'Progress' })).toBeTruthy();
      second.unmount();
      window.location.hash = `#/study?deck=${encodeURIComponent(local.id)}`;
      render(<App />);
      expect(await screen.findByText('Study settings')).toBeTruthy();
      expect(within(screen.getByRole('navigation', { name: 'Study mode' })).getByRole('link', { name: 'Practice' }).getAttribute('aria-current')).toBe('page');
      expect(await getStudyMode()).toBe('review');
    });
  });

  describe('what Review leaves out (council G1)', () => {
    it('only the cards whose keys repeat, and says which', async () => {
      await putDeck(loaded('local:homographs.txt', null, '#deck:Homographs\n#columns:English|Hanzi\n#key:Hanzi\nto walk|行\nrow|行\ntea|茶\n', 'homographs.txt'));
      render(<App />);
      expect(await screen.findByText('Card 1 · 1 left')).toBeTruthy();
      expect(within(screen.getByRole('list', { name: 'Left out of Review' })).getByText('Homographs: 2 cards are left out of Review because their keys repeat or are empty (行). Practice still has them.')).toBeTruthy();
    });
  });

  describe('Practice writes nothing (S26)', () => {
    it('grades every card, and nothing reaches the log, the device or the network', async () => {
      await putDeck(local);
      const network = vi.fn<typeof fetch>(async () => {
        throw new Error('Practice made a request');
      });
      vi.stubGlobal('fetch', network);
      window.location.hash = '#/study?mode=practice';
      render(<App />);
      await screen.findByText('Study settings');
      for (const key of ['1', '2', '1', '2', '2', '2']) await press(key);
      expect(await listUnsaved(local.id)).toEqual([]);
      expect(network).not.toHaveBeenCalled();
    });
  });
  ```

  `src/ui/study/ReviewStorage.test.tsx` (council R5; Task 8's review, Standards F1: an upgrade an
  older tab holds):

  ```tsx
  import { act, render, screen } from '@testing-library/react';
  import { openDB } from 'idb';
  import { beforeEach, describe, expect, it, vi } from 'vitest';
  import { parseDeck } from '../../format';
  import { listUnsaved, putDeck, resetDb, type LoadedDeck } from '../../store';
  import { App } from '../App';
  import { NOTICE_TEXT, notify, watchForTrouble } from '../notices';

  // Only this test's deck: the bundled ones would join a Review of every deck.
  vi.mock('../library/builtin', async (importOriginal) => {
    const actual = await importOriginal<typeof import('../library/builtin')>();
    return { ...actual, withBuiltinDecks: (stored: LoadedDeck[]) => stored };
  });

  // The device refuses to store a grade (storage full, evicted, or a newer version took the database):
  // addUnsaved fails once. An upgrade an older tab holds is no refusal: it waits (the last test).
  const failing = vi.hoisted(() => ({ next: false }));
  vi.mock('../../store', async (importOriginal) => {
    const store = await importOriginal<typeof import('../../store')>();
    return {
      ...store,
      addUnsaved: async (...args: Parameters<typeof store.addUnsaved>) => {
        if (failing.next) {
          failing.next = false;
          throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
        }
        return store.addUnsaved(...args);
      },
    };
  });

  const result = parseDeck('#deck:Words\n#columns:English|Hanzi\n#key:Hanzi\ntea|茶\nhello|你好\n', 'words.txt');
  if (!result.ok) throw new Error('fixture');
  const deck: LoadedDeck = { id: 'local:words.txt', repo: null, path: 'words.txt', url: 'https://example.org/words.txt', sha: null, deck: result.deck, flagged: result.flagged, fetchedAt: '2026-11-30T00:00:00Z' };

  beforeEach(async () => {
    await resetDb();
    await putDeck(deck);
    window.location.hash = '#/study?mode=review';
  });

  describe('a grade the device can\'t keep (council R5)', () => {
    it('says so, and the card stays', async () => {
      render(<App />);
      await screen.findByText('Card 1 · 2 left');
      failing.next = true;
      await act(async () => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: '3' }));
      });
      expect((await screen.findByRole('alert')).textContent).toBe("This review couldn't be kept on the device, so the card stays: The quota has been exceeded.");
      expect(screen.getByText('Card 1 · 2 left')).toBeTruthy();
      await act(async () => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: '3' }));
      });
      expect(await screen.findByText('Card 2 · 1 left')).toBeTruthy();
      expect(screen.queryByRole('alert')).toBeNull();
    });
  });

  describe('an upgrade an older tab holds (Task 8\'s review, Standards F1)', () => {
    it('deals no card while it waits, keeps nothing, and starts once that tab closes', async () => {
      // A Phase 1 tab still open, with no blocking handler: it never gives way, and every store call
      // waits for it (none rejects), so nothing can be graded and nothing is shown as kept.
      await resetDb();
      const v1 = await openDB('flashcards', 1, {
        upgrade(db) {
          db.createObjectStore('decks', { keyPath: 'id' });
          db.createObjectStore('media', { keyPath: 'url' });
          db.createObjectStore('meta');
        },
      });
      await v1.put('decks', deck);
      notify(null);
      const stopWatching = watchForTrouble();
      try {
        render(<App />);
        expect((await screen.findByRole('alert')).textContent).toContain(NOTICE_TEXT['close-other-tabs']);
        expect(screen.getByText('Loading decks…')).toBeTruthy();
        await act(async () => {
          window.dispatchEvent(new KeyboardEvent('keydown', { key: '3' }));
        });
        expect(screen.queryByText(/^Card \d/)).toBeNull();
        v1.close();
        expect(await screen.findByText('Card 1 · 2 left')).toBeTruthy();
        expect(screen.getByText('Nothing kept on this device yet.')).toBeTruthy();
        expect(await listUnsaved(deck.id)).toEqual([]);
      } finally {
        v1.close();
        stopWatching();
        notify(null);
      }
    });
  });
  ```

  In `src/study/review.test.ts`, replace

  ```ts
  import { afterGrade, buildReview, reviewable, reviewEvent, startOfDay, startOfNextDay } from './review';
  ```

  with

  ```ts
  import { afterGrade, buildReview, reviewable, reviewChoicesFor, reviewDeckIds, reviewEvent, startOfDay, startOfNextDay } from './review';
  ```

  and add to its end:

  ```ts

  describe("Review's decks (start council goals 4 and 5)", () => {
    const recipe = loaded('chendaniely/flashcards@main:decks/chinese.txt', vocab('r', ['a']).deck, 'decks/chinese.txt', { owner: 'chendaniely', repo: 'flashcards', branch: 'main', folder: 'decks' });
    const repoDeck = loaded('learner/decks@main:ch1.txt', vocab('c', ['b']).deck, 'ch1.txt', { owner: 'learner', repo: 'decks', branch: 'main' });
    const pasted = loaded('local:pasted-1', vocab('p', ['c']).deck);

    it('before any choice and any history: every deck from a repo or a paste, never the recipes', () => {
      expect(reviewDeckIds([recipe, repoDeck, pasted], new Set(), null)).toEqual([repoDeck.id, pasted.id]);
    });

    it('the recipes when no other deck is on the device', () => {
      expect(reviewDeckIds([recipe], new Set(), null)).toEqual([recipe.id]);
    });

    it('every deck with history, a recipe included, and only those, until a choice is kept', () => {
      expect(reviewDeckIds([recipe, repoDeck, pasted], new Set([recipe.id, pasted.id]), null)).toEqual([recipe.id, pasted.id]);
    });

    it('then the ticked decks, and any deck with history the choice didn\'t leave out', () => {
      const kept = reviewChoicesFor([repoDeck.id], [repoDeck, pasted]);
      expect(kept).toEqual({ ticked: [repoDeck.id], unticked: [pasted.id] });
      // The recipe deck came later, with history (imported progress): it joins; the pasted deck stays out.
      expect(reviewDeckIds([recipe, repoDeck, pasted], new Set([recipe.id, pasted.id]), kept)).toEqual([recipe.id, repoDeck.id]);
      expect(reviewDeckIds([recipe, repoDeck, pasted], new Set(), { ticked: [], unticked: [repoDeck.id, pasted.id] })).toEqual([]);
    });
  });
  ```

  `e2e/review.spec.ts`:

  ```ts
  // Review in the browser, without a token: Practice first writes nothing (S26); Review grades new
  // cards with the keys and keeps one log line per review on the device (S21), saying so (start
  // council goal 1); and a repo ticked as the learner's has its committed log read and kept, so Review
  // has its schedule with GitHub out of reach (goal 2). GitHub is faked; the service worker is off so
  // routing sees every request.
  import { expect, test, type Page } from '@playwright/test';
  import { writeLog } from '../src/progress/log';
  import { fakeGitHub } from './fake-github';

  test.use({ serviceWorkers: 'block' });

  const DECK = '#deck:Words\n#columns:English|Hanzi\n#key:Hanzi\ntea|茶\nhello|你好\n';

  /** The records in one of the device's stores. */
  async function kept(page: Page, store: 'unsaved' | 'logs'): Promise<unknown[]> {
    return page.evaluate(async (name) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const open = indexedDB.open('flashcards');
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error ?? new Error('open failed'));
      });
      const all = await new Promise<unknown[]>((resolve, reject) => {
        const request = db.transaction(name).objectStore(name).getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error('read failed'));
      });
      db.close();
      return all;
    }, store);
  }

  async function addRepo(page: Page) {
    await page.goto('#/library');
    await page.getByLabel('Repo').fill('deck-owner/decks');
    await page.getByRole('button', { name: 'Add' }).click();
    const repo = page.getByRole('article', { name: 'deck-owner/decks decks' });
    await expect(repo.getByRole('link', { name: 'Words', exact: true })).toBeVisible();
    return repo;
  }

  test('S21, S26: Practice writes nothing; Review keeps one line per review on the device, and says so', async ({ page }) => {
    // A fixed clock (council R16): "today" can't move under the test at midnight.
    await page.clock.setFixedTime(new Date(2026, 11, 1, 9));
    const github = await fakeGitHub(page, [{ owner: 'deck-owner', repo: 'decks', branch: 'main', files: [{ path: 'hsk/words.txt', text: DECK }] }]);
    const repo = await addRepo(page);

    // Practice: every grade, and nothing is written anywhere.
    await repo.getByRole('link', { name: 'Words', exact: true }).click();
    await expect(page.getByRole('article', { name: 'Card from Words' })).toBeVisible();
    for (const key of ['1', '2', '2', '2']) await page.keyboard.press(key);
    expect(await kept(page, 'unsaved')).toEqual([]);

    // Review: two new cards, graded with the keys.
    const requests = github.requests.length;
    await page.getByRole('navigation', { name: 'Study mode' }).getByRole('link', { name: 'Review' }).click();
    await expect(page.getByText('Card 1 · 2 left')).toBeVisible();
    await page.keyboard.press('Space');
    await page.keyboard.press('3');
    await expect(page.getByText('Card 2 · 1 left')).toBeVisible();
    await page.keyboard.press('1');
    await expect(page.getByText('Card 3 · 1 left')).toBeVisible();
    await page.keyboard.press('4');
    await expect(page.getByText('Review done')).toBeVisible();
    const progress = page.getByRole('region', { name: 'Progress' });
    await expect(progress.getByRole('status')).toHaveText('3 reviews kept on this device.');
    await expect(progress.getByText('Export from the Library to keep a copy.')).toBeVisible();

    // The clock is fixed, so all three were made at one time; 你好's second review is logged 1 ms after
    // its Again, the time it counted at, so a reload replays it after the Again (Task 7's review, F3).
    const records = (await kept(page, 'unsaved')) as { deckId: string; event: { time: string; key: string; direction: string; grade: string } }[];
    expect(records.map((r) => `${r.deckId} ${r.event.key} ${r.event.direction} ${r.event.grade}`)).toEqual([
      'deck-owner/decks@main:hsk/words.txt 茶 English>Hanzi good',
      'deck-owner/decks@main:hsk/words.txt 你好 English>Hanzi again',
      'deck-owner/decks@main:hsk/words.txt 你好 English>Hanzi easy',
    ]);
    const madeAt = new Date(2026, 11, 1, 9).getTime();
    expect(records.map((r) => Date.parse(r.event.time) - madeAt)).toEqual([0, 0, 1]);
    // A repo not ticked as the learner's: its log is never asked for (S55).
    expect(github.requests.slice(requests)).toEqual([]);
  });

  test("goal 2: a repo ticked as mine has its log read and kept, so Review keeps the schedule with GitHub out of reach", async ({ page }) => {
    await page.clock.setFixedTime(new Date(2026, 11, 1, 9));
    // Both cards reviewed Easy yesterday, on another device: neither is due today.
    const log = writeLog(['茶', '你好'].map((key) => ({ time: new Date(2026, 10, 30, 9).toISOString(), key, event: 'review' as const, direction: 'English>Hanzi', grade: 'easy' as const })));
    await fakeGitHub(page, [{ owner: 'deck-owner', repo: 'decks', branch: 'main', files: [{ path: 'hsk/words.txt', text: DECK }, { path: 'hsk/words.reviews.tsv', text: log }] }]);
    const repo = await addRepo(page);
    await repo.getByRole('checkbox', { name: "This repo's progress is mine" }).check();
    await expect.poll(async () => (await kept(page, 'logs')).length).toBe(1);

    // GitHub out of reach from here on (the subway), and the app started again.
    await page.unroute('https://api.github.com/**');
    await page.route('https://api.github.com/**', (route) => route.abort('internetdisconnected'));
    await page.reload();
    await page.goto('#/study?mode=review');
    await expect(page.getByText('Nothing to review today')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Progress' }).getByRole('status')).toHaveText("In the repo's log.");
  });
  ```

- [x] **Step 2: Run them; watch them fail.** `make test ARGS="src/ui/study src/study/review.test.ts"`.
  Expected: FAIL. The first Review test fails on `Unable to find an accessible element with the role
  "region" and name "Progress"` (the address still shows Practice, whose counter reads the same);
  most of the others on `Unable to find an element with the text: Card 2 · 1 left` or `Card 1 · 1
  left` (Practice doesn't take key 3); `TypeError: reviewDeckIds is not a function`,
  `reviewChoicesFor is not a function` and `getStudyMode is not a function`; `ReviewStorage.test.tsx`
  on `Unable to find role="alert"`, and its upgrade test on `Unable to find an element with the text:
  Nothing kept on this device yet.` (Practice waits, then deals the card, with no Progress line; run
  so at Task 8's close). Two pass already: S26, which pins Practice, and "shows the first
  card from the device at once", whose counter Practice shows too. `make e2e ARGS=e2e/review.spec.ts`:
  FAIL at the "Study mode" link, and at "Nothing to review today".
- [x] **Step 3: Write the code.** Add to `src/store/settings.ts`, after `savePracticeChoices`:

  ```ts
  /**
   * Review's own deck choices (start council goal 4), apart from Practice's: the decks ticked when the
   * learner last chose, and those left out. Review studies every ticked deck and every deck with
   * history, less those left out; how much each tap shows and the typed sides stay Practice's.
   */
  export interface ReviewChoices {
    ticked: string[];
    unticked: string[];
  }

  /** Review's deck choices, or null before any were made. */
  export async function getReviewChoices(): Promise<ReviewChoices | null> {
    return ((await (await openDb()).get('meta', 'review')) as ReviewChoices | undefined) ?? null;
  }

  export async function saveReviewChoices(choices: ReviewChoices): Promise<void> {
    await (await openDb()).put('meta', choices, 'review');
  }

  /** Study's two modes; the last one chosen opens when the address names none (start council goal 9). */
  export type StudyMode = 'review' | 'practice';

  /** The mode chosen last on this device, or null before any was. */
  export async function getStudyMode(): Promise<StudyMode | null> {
    return ((await (await openDb()).get('meta', 'mode')) as StudyMode | undefined) ?? null;
  }

  export async function saveStudyMode(mode: StudyMode): Promise<void> {
    await (await openDb()).put('meta', mode, 'mode');
  }
  ```

  In `src/store/db.ts` (as Task 8a leaves it), replace

  ```ts
  import type { PracticeChoices, SavedRepo, Settings } from './settings';
  ```

  with

  ```ts
  import type { PracticeChoices, ReviewChoices, SavedRepo, Settings, StudyMode } from './settings';
  ```

  and

  ```ts
    meta: {
      key: 'settings' | 'practice' | 'repos' | 'mine' | `skipped:${string}`;
      value: Settings | PracticeChoices | SavedRepo[] | Record<string, { sha: string; reason: string }> | string[];
    };
  ```

  with

  ```ts
    meta: {
      key: 'settings' | 'practice' | 'review' | 'mode' | 'repos' | 'mine' | `skipped:${string}`;
      value: Settings | PracticeChoices | ReviewChoices | StudyMode | SavedRepo[] | Record<string, { sha: string; reason: string }> | string[];
    };
  ```

  Add to the end of `src/store/index.ts`:

  ```ts
  export type { ReviewChoices, StudyMode } from './settings';
  export { getReviewChoices, getStudyMode, saveReviewChoices, saveStudyMode } from './settings';
  ```

  In `src/study/review.ts`, replace

  ```ts
  import { cardKey, formatDirection, validateDeck, type Deck, type Direction } from '../format';
  ```

  with

  ```ts
  import { cardKey, formatDirection, validateDeck, type Deck, type Direction } from '../format';
  import { APP_REPO, sameRepo } from '../github';
  ```

  then

  ```ts
  import type { LoadedDeck, Settings } from '../store';
  ```

  with

  ```ts
  import type { LoadedDeck, ReviewChoices, Settings } from '../store';
  ```

  and add to its end:

  ```ts

  /**
   * The decks Review studies when the address names none (start council goals 4 and 5): every deck
   * with history and every deck ticked for Review, less those unticked. Before any choice is kept and
   * while no deck has history, every deck from a repo or a paste; this app's own recipe decks only
   * when no other deck is on the device (they would take the day's new cards from the learner's own).
   */
  export function reviewDeckIds(decks: DeckPlace[], history: Set<string>, choices: ReviewChoices | null): string[] {
    const picked = decks.filter((deck) => (history.has(deck.id) || choices?.ticked.includes(deck.id)) && !choices?.unticked.includes(deck.id));
    if (choices !== null || decks.some((deck) => history.has(deck.id))) return picked.map((deck) => deck.id);
    const own = decks.filter((deck) => deck.repo === null || !sameRepo(deck.repo, APP_REPO));
    return (own.length > 0 ? own : decks).map((deck) => deck.id);
  }

  /**
   * What to keep when the Review panel's ticks change: the decks ticked, and every other deck on the
   * device, left out. A deck added later joins once it has history (another device's log, an import).
   */
  export function reviewChoicesFor(ids: string[], present: DeckPlace[]): ReviewChoices {
    return { ticked: [...ids], unticked: present.filter((deck) => !ids.includes(deck.id)).map((deck) => deck.id) };
  }
  ```

  In `src/study/index.ts`, replace

  ```ts
  export { afterGrade, buildReview, clashingDirections, clashingKeys, reviewable, reviewEvent, startOfDay, startOfNextDay } from './review';
  ```

  with

  ```ts
  export { afterGrade, buildReview, clashingDirections, clashingKeys, reviewable, reviewChoicesFor, reviewDeckIds, reviewEvent, startOfDay, startOfNextDay } from './review';
  ```

  In `src/ui/study/CardView.tsx`, replace

  ```tsx
  import { useState } from 'react';
  ```

  with

  ```tsx
  import { useLayoutEffect, useState } from 'react';
  ```

  then

  ```tsx
    const check = () => {
      const results = Object.fromEntries(typedSides.map((side) => [side, checkTyped(typed[side] ?? '', card.values[side] ?? '')]));
      setChecked(results);
      onReveal(true);
    };
  ```

  with

  ```tsx
    const check = () => {
      const results = Object.fromEntries(typedSides.map((side) => [side, checkTyped(typed[side] ?? '', card.values[side] ?? '')]));
      setChecked(results);
      onReveal(true);
    };
    /** A grade with the typed answers, as each was read: the same from a button or a key (start council goal 10). */
    const gradeWith = (grade: Grade) => onGrade(grade, checked ? Object.fromEntries(Object.entries(checked).map(([side, result]) => [side, result.shown])) : undefined);

    // Keys, for Practice and Review alike: Space or Enter shows the next side; 1, 2, … grade, in the
    // buttons' order. Not while typing in a field, and not a held key (Phase 1 Task 19's fix). Bound as
    // the card is drawn (a layout effect), so a key pressed the moment it shows is never lost.
    useLayoutEffect(() => {
      const onKey = (event: KeyboardEvent) => {
        if (event.repeat) return;
        const target = event.target instanceof Element ? event.target : null;
        if (target?.closest('input, select, textarea, summary') || event.metaKey || event.ctrlKey || event.altKey) return;
        if (event.key === ' ' || event.key === 'Enter') {
          if (target?.closest('button, a')) return;
          event.preventDefault();
          if (!waitingForTyping) onReveal(false);
          return;
        }
        const button = /^[1-9]$/.test(event.key) ? grades[Number(event.key) - 1] : undefined;
        if (button) gradeWith(button.grade);
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    });
  ```

  and

  ```tsx
              onClick={() => onGrade(grade, checked ? Object.fromEntries(Object.entries(checked).map(([side, result]) => [side, result.shown])) : undefined)}
  ```

  with

  ```tsx
              onClick={() => gradeWith(grade)}
  ```

  `src/ui/study/SessionShell.tsx`:

  ```tsx
  // One session's frame, for Practice and Review alike (start council goal 10): the progress line and
  // meter, the card (its keys are CardView's), autoplay waiting for the first tap, and what shows when
  // the session is done. Each mode passes its own counts, grades and done panel; Review adds the list
  // of what it leaves out above the card, and its Progress region below.
  import { useState, type ReactNode } from 'react';
  import type { LoadedDeck } from '../../store';
  import { typeable, type Grade, type StudyItem } from '../../study';
  import { CardView, type GradeButton } from './CardView';
  import type { StudyChoices } from './PracticeSettings';

  export interface SessionShellProps {
    /** The ticked decks, whole. */
    decks: LoadedDeck[];
    choices: Pick<StudyChoices, 'reveal' | 'typed'>;
    item: StudyItem | undefined;
    index: number;
    length: number;
    /** How many of the item's reveal sides are showing. */
    revealed: number;
    /** The progress line's right-hand end: "2 first try · 1 again", "3 reviewed". */
    tally: string;
    again: boolean;
    grades: GradeButton[];
    autoplay: boolean;
    allowOnlineVoices: boolean | null;
    onOnlineVoices?(allow: boolean): void;
    onReveal(all: boolean): void;
    onGrade(grade: Grade, typed?: Record<string, string>): void;
    /** Above the progress line (Review: what it leaves out, and why). */
    above?: ReactNode;
    /** Under the progress line: why the last grade wasn't kept (Review). */
    problem?: string | null;
    /** Shown in the card's place once the queue is done. */
    done: ReactNode;
    /** Below the card (Review's Progress region). */
    below?: ReactNode;
  }

  export function SessionShell(props: SessionShellProps) {
    const { decks, choices, item, index, length, revealed, tally, again, grades, onReveal, onGrade } = props;
    // Autoplay waits for the first tap or key, so a phone's first card doesn't speak unasked.
    const [interacted, setInteracted] = useState(false);
    const deck = item && decks.find((loaded) => loaded.id === item.deckId);
    const card = item && deck ? deck.deck.cards[item.cardIndex] : undefined;
    const typedSides = item && card ? item.reveal.filter((side) => choices.typed.includes(side) && typeable(card.values[side] ?? '')) : [];
    const remaining = Math.max(0, length - index);
    return (
      <div className="stage">
        {props.above}
        <div className="progress">
          <span>{item ? `Card ${index + 1} · ${remaining} left` : 'Done'}</span>
          <span>{tally}</span>
        </div>
        <div className="meter" aria-hidden="true">
          <i style={{ width: `${length === 0 ? 0 : (100 * index) / length}%` }} />
        </div>
        {props.problem && <p className="note error" role="alert">{props.problem}</p>}
        {item && deck && card ? (
          <CardView
            key={index}
            item={item}
            deck={deck}
            card={card}
            revealed={revealed}
            typedSides={typedSides}
            autoplay={props.autoplay && interacted}
            allowOnlineVoices={props.allowOnlineVoices}
            onOnlineVoices={props.onOnlineVoices}
            again={again}
            grades={grades}
            onReveal={(all) => {
              setInteracted(true);
              onReveal(all || choices.reveal === 'all');
            }}
            onGrade={(grade, typed) => {
              setInteracted(true);
              onGrade(grade, typed);
            }}
          />
        ) : (
          props.done
        )}
        {props.below}
      </div>
    );
  }
  ```

  `src/ui/study/useReview.ts`:

  ```ts
  // A Review session without a token: the queue built at once from what the device holds; each grade
  // kept on the device before the card moves on (so closing the tab loses nothing, and a grade that
  // can't be kept says so); the repo logs refreshed in the background, rebuilding the queue only while
  // nothing has been graded; and a count of the reviews kept on this device only (start council goal 1).
  // Committing to GitHub, Save and auto save come with sign-in, in Phase 7.
  import { useCallback, useEffect, useRef, useState } from 'react';
  import type { Issue } from '../../format';
  import { directionId, loadReviewLogs, progressOf, refreshLogs, replay, stateKey, type ScheduleState } from '../../progress';
  import { addUnsaved, askPersistentStorage, type LoadedDeck, type Settings } from '../../store';
  import { afterGrade, buildReview, reviewEvent, type Grade, type StudyItem } from '../../study';

  export interface ReviewState {
    loading: boolean;
    queue: StudyItem[];
    index: number;
    /** How many of the item's reveal sides are showing. */
    revealed: number;
    /** Reviews graded this session. */
    graded: number;
    /** Why the last grade couldn't be kept on the device; the card stays until it can. */
    problem: string | null;
    /** Why the device's progress couldn't be read; nothing is shown to grade. */
    failed: string | null;
  }

  /** Where the session's decks' progress is (start council goal 1): never "saved" when it isn't. */
  export interface KeptState {
    /** Graded reviews kept on this device only, across the session's decks. */
    kept: number;
    /** Some belong to decks whose repo is ticked as the learner's: exporting saves them to the repo. */
    mine: boolean;
    /** Some belong to other decks: exporting keeps a copy. */
    others: boolean;
    /** Nothing is kept here, and a deck's history is in its repo's log. */
    inRepo: boolean;
    /** One sentence per deck whose repo log has lines the app can't read, which Review leaves out (reliability 3). */
    unreadable: string[];
  }

  const NOTHING_KEPT: KeptState = { kept: 0, mine: false, others: false, inRepo: false, unreadable: [] };

  /** "line 3" or "lines 3, 7". */
  function lines(problems: Issue[]): string {
    return `${problems.length === 1 ? 'line' : 'lines'} ${problems.map((problem) => problem.line).join(', ')}`;
  }

  async function countKept(decks: LoadedDeck[]): Promise<KeptState> {
    const state: KeptState = { ...NOTHING_KEPT, unreadable: [] };
    let history = false;
    for (const deck of decks) {
      const progress = await progressOf(deck);
      state.kept += progress.kept;
      if (progress.kept > 0 && progress.mine) state.mine = true;
      if (progress.kept > 0 && !progress.mine) state.others = true;
      if (progress.mine && progress.inRepo > 0) history = true;
      if (progress.problems.length > 0) {
        state.unreadable.push(
          `${deck.deck.settings.deck}: Review leaves out ${lines(progress.problems)} of the repo's review log, which the app can't read. Fix ${progress.problems.length === 1 ? 'it' : 'them'} there, then refresh the repo in the Library.`,
        );
      }
    }
    state.inRepo = history && state.kept === 0;
    return state;
  }

  /**
   * The words for a refusal: the browser's (a DOMException: storage full or evicted), or the store's
   * when a newer version took the database (SupersededError). An upgrade an older tab holds never
   * refuses: every store call waits until that tab closes.
   */
  function reasonOf(error: unknown): string {
    return typeof error === 'object' && error !== null && 'message' in error ? String(error.message) : String(error);
  }

  export function useReview(decks: LoadedDeck[], settings: Settings) {
    // The decks and settings the session started with: a change starts a new session (a new key).
    const [session] = useState(() => ({ decks, settings }));
    const [review, setReview] = useState<ReviewState>({ loading: true, queue: [], index: 0, revealed: 0, graded: 0, problem: null, failed: null });
    // The latest state, read by handlers that run before React re-renders (a key pressed while the
    // last grade is still being stored): every change goes through update().
    const current = useRef(review);
    const update = (next: ReviewState) => {
      current.current = next;
      setReview(next);
    };
    const [kept, setKept] = useState<KeptState>(NOTHING_KEPT);
    const schedules = useRef(new Map<string, Map<string, ScheduleState>>());
    const busy = useRef(false);
    const live = useRef(true);

    /** Counts again what the device keeps; a store that can't answer (a newer tab has it) leaves the count as it was. */
    const recount = useCallback(async () => {
      try {
        const next = await countKept(session.decks);
        if (live.current) setKept(next);
      } catch {
        // The banner says why the store can't answer; the count shown stays.
      }
    }, [session]);

    useEffect(() => {
      live.current = true;
      /**
       * The queue from the device's logs. A rebuild is shown only while nothing has been graded, and
       * only when the queue changed, so a side already showing isn't hidden again for nothing.
       */
      const build = async (rebuild: boolean) => {
        const logs = await loadReviewLogs(session.decks);
        const now = new Date();
        const states = new Map(session.decks.map((deck) => [deck.id, replay(logs.get(deck.id) ?? [], now, session.settings.retention)]));
        const queue = buildReview(session.decks, logs, now, session.settings);
        if (!live.current || (rebuild && (current.current.graded > 0 || busy.current))) return;
        schedules.current = states;
        if (rebuild && JSON.stringify(queue) === JSON.stringify(current.current.queue)) return;
        update({ ...current.current, loading: false, queue, index: 0, revealed: 0, failed: null });
      };
      void askPersistentStorage();
      void (async () => {
        try {
          // The first card comes from the device at once: studying needs no network (start council goal 6).
          await build(false);
        } catch (error) {
          if (live.current) update({ ...current.current, loading: false, failed: `Review can't read this device's progress: ${reasonOf(error)}` });
          return;
        }
        await recount();
        try {
          // Then each log ticked as the learner's is read again in the background, and the queue rebuilt
          // with it only while nothing has been graded (goal 2: logs cached on every Review start).
          await refreshLogs(session.decks);
          await build(true);
          await recount();
        } catch {
          // Offline or refused: the session goes on with what the device held.
        }
      })();
      return () => {
        live.current = false;
      };
    }, [session, recount]);

    // A key pressed while the last grade is still being stored is let go: the card hasn't moved yet.
    const grade = async (g: Grade, typed?: Record<string, string>) => {
      const r = current.current;
      const item = r.queue[r.index];
      if (!item || busy.current) return;
      busy.current = true;
      try {
        const event = reviewEvent(item, g, new Date(), typed);
        const deckStates = schedules.current.get(item.deckId) ?? new Map<string, ScheduleState>();
        const id = stateKey(item.key, directionId(item));
        const { state, queue } = afterGrade(r.queue, r.index, deckStates.get(id), event, session.settings.retention);
        try {
          // Kept at the time the review counted: the clock's, or 1 ms after the direction's last review
          // when the clock was set back, so a reload replays it where this session graded it (Task 7).
          await addUnsaved(item.deckId, { ...event, time: state.lastReview });
        } catch (error) {
          update({ ...current.current, problem: `This review couldn't be kept on the device, so the card stays: ${reasonOf(error)}` });
          return;
        }
        deckStates.set(id, state);
        schedules.current.set(item.deckId, deckStates);
        update({ ...current.current, queue, index: r.index + 1, revealed: 0, graded: r.graded + 1, problem: null });
      } finally {
        // Whatever went wrong after the grade was kept, the next key is heard (start council reliability 8).
        busy.current = false;
      }
      await recount();
    };

    const reveal = (all: boolean) => {
      const r = current.current;
      const item = r.queue[r.index];
      if (!item) return;
      update({ ...r, revealed: all ? item.reveal.length : Math.min(r.revealed + 1, item.reveal.length) });
    };

    return {
      review,
      kept,
      item: review.queue[review.index] as StudyItem | undefined,
      grade: (g: Grade, typed?: Record<string, string>) => void grade(g, typed),
      reveal,
    };
  }
  ```

  `src/ui/study/ReviewSession.tsx`:

  ```tsx
  // Review: the cards due today across Review's decks, then new ones up to the daily limit, each
  // direction scheduled on its own by FSRS. Above the card, what Review leaves out and why; below it,
  // where the progress is: kept on this device, or in the repo's log (start council goal 1).
  import { useState } from 'react';
  import type { DeckPlace } from '../../progress';
  import type { LoadedDeck, Settings } from '../../store';
  import { reviewable } from '../../study';
  import { href } from '../router';
  import { REVIEW_GRADES } from './CardView';
  import type { StudyChoices } from './PracticeSettings';
  import { SessionShell } from './SessionShell';
  import { useReview, type KeptState } from './useReview';

  /** Where the progress is. Never "saved" while it is only on this device (goal 1). */
  function ProgressBar({ kept }: { kept: KeptState }) {
    const status =
      kept.kept > 0
        ? `${kept.kept} ${kept.kept === 1 ? 'review' : 'reviews'} kept on this device.`
        : kept.inRepo
          ? "In the repo's log."
          : 'Nothing kept on this device yet.';
    return (
      <div className="progressbar" role="region" aria-label="Progress">
        <span role="status">{status}</span>
        {kept.mine && (
          <span className="note">
            Export them from the <a href={href('/library')}>Library</a> to save them to the repo.
          </span>
        )}
        {kept.others && (
          <span className="note">
            Export from the <a href={href('/library')}>Library</a> to keep a copy.
          </span>
        )}
      </div>
    );
  }

  /**
   * `decks` are Review's decks, whole; `all` every deck on the device, for the logs two decks would
   * share. `onOnlineVoices` keeps Play's answer about online voices; Study passes it only once the
   * stored settings are read (phase 1 Q&A item 1).
   */
  export function ReviewSession({ decks, all, choices, settings, onOnlineVoices }: { decks: LoadedDeck[]; all: DeckPlace[]; choices: Pick<StudyChoices, 'reveal' | 'typed'>; settings: Settings; onOnlineVoices?(allow: boolean): void }) {
    const [plan] = useState(() => reviewable(decks, all));
    const { review, kept, item, grade, reveal } = useReview(plan.decks, settings);
    const notes = [...plan.notes, ...kept.unreadable];
    const leftOut = notes.length > 0 && (
      <ul className="note left-out" aria-label="Left out of Review">
        {notes.map((note) => <li key={note}>{note}</li>)}
      </ul>
    );
    if (review.loading) return <p className="note">Working out today's review…</p>;
    if (review.failed !== null) return <p className="note error" role="alert">{review.failed}</p>;
    if (review.queue.length === 0) {
      return (
        <div className="stage">
          {leftOut}
          <div className="card done">
            <h2>Nothing to review today</h2>
            <p className="note">No card in Review's decks is due, and today's new cards are done. Practice studies any card without changing the schedule.</p>
          </div>
          <ProgressBar kept={kept} />
        </div>
      );
    }
    return (
      <SessionShell
        decks={plan.decks}
        choices={choices}
        item={item}
        index={review.index}
        length={review.queue.length}
        revealed={review.revealed}
        tally={`${review.graded} reviewed`}
        again={false}
        grades={REVIEW_GRADES}
        autoplay={settings.autoplay}
        allowOnlineVoices={settings.allowOnlineVoices}
        onOnlineVoices={onOnlineVoices}
        onReveal={reveal}
        onGrade={grade}
        above={leftOut}
        problem={review.problem}
        done={
          <div className="card done">
            <h2>Review done</h2>
            <p>{`${review.graded} ${review.graded === 1 ? 'review' : 'reviews'} this session.`}</p>
          </div>
        }
        below={<ProgressBar kept={kept} />}
      />
    );
  }
  ```

  In `src/ui/study/StudyPage.tsx` (as Task 0b leaves it; no later task touches it), replace the
  opening comment and imports,

  ```tsx
  // Study: Practice, the spike's free mode (Phase 2 adds Review beside it).
  import { useEffect, useState } from 'react';
  import { useAppData } from '../AppData';
  import { href, useRoute } from '../router';
  import { getPracticeChoices, savePracticeChoices, type LoadedDeck, type PracticeChoices } from '../../store';
  import { notify } from '../notices';
  import { typeable, type Grade } from '../../study';
  import { CardView, PRACTICE_GRADES } from './CardView';
  import { PracticeSettings, unionSides, type StudyChoices } from './PracticeSettings';
  import { itemId, usePractice } from './usePractice';
  ```

  with

  ```tsx
  // Study: Review, scheduled by FSRS from the review log (Phase 2), and Practice, the spike's free mode.
  import { useEffect, useState } from 'react';
  import { loadReviewLogs } from '../../progress';
  import { useAppData } from '../AppData';
  import { href, useRoute } from '../router';
  import {
    getPracticeChoices,
    getReviewChoices,
    getStudyMode,
    savePracticeChoices,
    saveReviewChoices,
    saveStudyMode,
    type LoadedDeck,
    type PracticeChoices,
    type ReviewChoices,
    type StudyMode,
  } from '../../store';
  import { notify } from '../notices';
  import { reviewChoicesFor, reviewDeckIds } from '../../study';
  import { PRACTICE_GRADES } from './CardView';
  import { PracticeSettings, unionSides, type StudyChoices } from './PracticeSettings';
  import { ReviewSession } from './ReviewSession';
  import { SessionShell } from './SessionShell';
  import { itemId, usePractice } from './usePractice';
  ```

  then replace everything from `function PracticeSession({ decks, choices, autoplay, allowOnlineVoices, onOnlineVoices }: SessionProps) {`
  up to, not including, `const FIRST_CHOICES` (Phase 1's whole `PracticeSession`: its key handler,
  `interacted`, progress line, meter and `CardView` move into the shell) with

  ```tsx
  function PracticeSession({ decks, choices, autoplay, allowOnlineVoices, onOnlineVoices }: SessionProps) {
    const { state, item, reveal, answer, restart } = usePractice(decks, choices);
    if (state.queue.length === 0) {
      return (
        <div className="card done">
          <h2>No cards to study</h2>
          <p className="note">
            Tick a deck, or turn a side back on, in Study settings. Decks come from the <a href={href('/library')}>Library</a>; the{' '}
            <a href={href('/guide')}>Guide</a> has four to try.
          </p>
        </div>
      );
    }
    return (
      <SessionShell
        decks={decks}
        choices={choices}
        item={item}
        index={state.index}
        length={state.queue.length}
        revealed={state.revealed}
        tally={`${state.firstTry} first try · ${state.agains} again`}
        again={item ? state.againIds.includes(itemId(item)) : false}
        grades={PRACTICE_GRADES}
        autoplay={autoplay}
        allowOnlineVoices={allowOnlineVoices}
        onOnlineVoices={onOnlineVoices}
        onReveal={reveal}
        onGrade={(grade) => answer(grade)}
        done={
          <div className="card done">
            <h2>Session done</h2>
            <p>{`${state.firstTry} of ${state.cards} cards on the first try; ${state.agains} Again ${state.agains === 1 ? 'tap' : 'taps'}.`}</p>
            <div className="row">
              <button type="button" className="btn primary" onClick={restart}>Study these again</button>
            </div>
          </div>
        }
      />
    );
  }

  /** Review or Practice: two links that keep the rest of the address (a deck it names). */
  function ModeSwitch({ mode, params }: { mode: StudyMode; params: URLSearchParams }) {
    const to = (target: StudyMode) => {
      const next = new URLSearchParams(params);
      next.set('mode', target);
      return href(`/study?${next.toString()}`);
    };
    return (
      <nav className="modes" aria-label="Study mode">
        <a href={to('review')} aria-current={mode === 'review' ? 'page' : undefined}>Review</a>
        <a href={to('practice')} aria-current={mode === 'practice' ? 'page' : undefined}>Practice</a>
      </nav>
    );
  }

  ```

  then

  ```tsx
  function Practice({ only }: { only: string | null }) {
  ```

  with

  ```tsx
  function Practice({ only, params }: { only: string | null; params: URLSearchParams }) {
  ```

  then

  ```tsx
      <section className="study">
        <h2 className="visually-hidden">Practice</h2>
        <PracticeSettings decks={decks} choices={full} onChange={change} onRestart={() => setRound(round + 1)} />
        <PracticeSession
          key={sessionKey}
          decks={ticked}
          choices={full}
          autoplay={settings.autoplay}
          allowOnlineVoices={settings.allowOnlineVoices}
          // Not until the stored settings are read, as on the Settings page: an answer saved before
          // then would write the defaults over them, and be lost when they arrive (standards M1).
          onOnlineVoices={ready ? (allow) => void setSettings({ ...settings, allowOnlineVoices: allow }) : undefined}
        />
      </section>
  ```

  with

  ```tsx
      <section className="study">
        <h2 className="visually-hidden">Practice</h2>
        <PracticeSettings decks={decks} choices={full} onChange={change} onRestart={() => setRound(round + 1)} />
        <div className="session">
          <ModeSwitch mode="practice" params={params} />
          <PracticeSession
            key={sessionKey}
            decks={ticked}
            choices={full}
            autoplay={settings.autoplay}
            allowOnlineVoices={settings.allowOnlineVoices}
            // Not until the stored settings are read, as on the Settings page: an answer saved before
            // then would write the defaults over them, and be lost when they arrive (standards M1).
            onOnlineVoices={ready ? (allow) => void setSettings({ ...settings, allowOnlineVoices: allow }) : undefined}
          />
        </div>
      </section>
  ```

  and

  ```tsx
  export function StudyPage() {
    const only = useRoute().params.get('deck');
    return <Practice key={only ?? ''} only={only} />;
  }
  ```

  with

  ```tsx
  /** The decks with any review in the log Review would read for them (start council goal 4). */
  async function withHistory(decks: LoadedDeck[]): Promise<Set<string>> {
    const logs = await loadReviewLogs(decks);
    return new Set([...logs].filter(([, events]) => events.some((e) => e.event === 'review')).map(([id]) => id));
  }

  /**
   * Review with its study settings. Its decks are its own, kept apart from Practice's (start council
   * goal 4): every deck with history and every deck ticked for Review, less those unticked; before any
   * choice and any history, every deck from a repo or a paste, and this app's recipe decks only when
   * no other deck is on the device (goal 5). How much each tap shows and the sides typed are
   * Practice's, read and kept with its choices. An address naming a deck reviews that deck alone and
   * keeps nothing.
   */
  function Review({ only, params }: { only: string | null; params: URLSearchParams }) {
    const { decks, settings, setSettings, ready } = useAppData();
    const [practice, setPractice] = useState<PracticeChoices | null>(null);
    const [kept, setKept] = useState<ReviewChoices | null>(null);
    const [history, setHistory] = useState<Set<string> | null>(null);
    // A visit an address opened changes only itself (standards M3): its ticks live here.
    const [visit, setVisit] = useState<string[] | null>(only === null ? null : [only]);
    const [round, setRound] = useState(0);
    useEffect(() => {
      if (!ready) return;
      let live = true;
      // Storage refused: the banner says so, and Review starts from no history and no kept choices.
      void Promise.all([
        getPracticeChoices().catch(() => null),
        getReviewChoices().catch(() => null),
        withHistory(decks).catch(() => new Set<string>()),
      ]).then(([practiceKept, reviewKept, found]) => {
        if (!live) return;
        setPractice({ ...FIRST_CHOICES, ...practiceKept });
        setKept(reviewKept);
        setHistory(found);
      });
      return () => {
        live = false;
      };
    }, [ready, decks]);

    if (practice === null || history === null) return <p className="note">Loading decks…</p>;
    const ids = visit ?? reviewDeckIds(decks, history, kept);
    const ticked = decks.filter((loaded) => ids.includes(loaded.id));
    const full: StudyChoices = { ...practice, deckIds: ticked.map((loaded) => loaded.id) };
    const change = (next: StudyChoices) => {
      if (next.reveal !== practice.reveal || next.typed.join('\n') !== practice.typed.join('\n')) {
        const shared = { ...practice, reveal: next.reveal, typed: next.typed };
        setPractice(shared);
        if (only === null) void savePracticeChoices(shared).catch(() => notify('storage-failed'));
      }
      if (next.deckIds.join('\n') === full.deckIds.join('\n')) return;
      if (visit !== null) {
        setVisit(next.deckIds);
        return;
      }
      const own = reviewChoicesFor(next.deckIds, decks);
      setKept(own);
      void saveReviewChoices(own).catch(() => notify('storage-failed'));
    };
    // Only what Review's queue reads restarts it: never Play's online-voices answer.
    const sessionKey = JSON.stringify([
      full.deckIds,
      round,
      ticked.map((loaded) => `${loaded.id}@${loaded.sha ?? loaded.fetchedAt}`),
      practice.reveal,
      practice.typed,
      settings.newPerDay,
      settings.retention,
    ]);
    return (
      <section className="study">
        <h2 className="visually-hidden">Review</h2>
        <PracticeSettings mode="review" decks={decks} choices={full} onChange={change} onRestart={() => setRound(round + 1)} />
        <div className="session">
          <ModeSwitch mode="review" params={params} />
          <ReviewSession
            key={sessionKey}
            decks={ticked}
            all={decks}
            choices={full}
            settings={settings}
            // Not until the stored settings are read (standards M1), as Practice does.
            onOnlineVoices={ready ? (allow) => void setSettings({ ...settings, allowOnlineVoices: allow }) : undefined}
          />
        </div>
      </section>
    );
  }

  /**
   * The mode the address names, else the one chosen last on this device, Practice before any (start
   * council goal 9). A mode the address names is kept for next time, unless the address also names a
   * deck (the Guide's Study this, which opens Practice and keeps nothing). Null while it's read.
   */
  function useStudyMode(named: StudyMode | null, keep: boolean): StudyMode | null {
    const [last, setLast] = useState<StudyMode | null>(null);
    useEffect(() => {
      if (named !== null) {
        if (keep) void saveStudyMode(named).catch(() => notify('storage-failed'));
        return;
      }
      let live = true;
      getStudyMode().then(
        (mode) => live && setLast(mode ?? 'practice'),
        () => live && setLast('practice'),
      );
      return () => {
        live = false;
      };
    }, [named, keep]);
    return named ?? last;
  }

  export function StudyPage() {
    const { params } = useRoute();
    const only = params.get('deck');
    const asked = params.get('mode');
    const named = asked === 'review' || asked === 'practice' ? asked : only !== null ? 'practice' : null;
    const mode = useStudyMode(named, only === null);
    if (mode === null) return <p className="note">Loading decks…</p>;
    return mode === 'review' ? <Review key={`review:${only ?? ''}`} only={only} params={params} /> : <Practice key={`practice:${only ?? ''}`} only={only} params={params} />;
  }
  ```

  In `src/ui/study/PracticeSettings.tsx`, replace

  ```tsx
  export function PracticeSettings({ decks, choices, onChange, onRestart }: { decks: LoadedDeck[]; choices: StudyChoices; onChange(next: StudyChoices): void; onRestart(): void }) {
  ```

  with

  ```tsx
  /**
   * The study settings. In Review (`mode`), the decks are Review's own, and the start side, the sides
   * in play and the order are hidden: Review's queue sets them (start council goal 4).
   */
  export function PracticeSettings({ mode = 'practice', decks, choices, onChange, onRestart }: { mode?: 'practice' | 'review'; decks: LoadedDeck[]; choices: StudyChoices; onChange(next: StudyChoices): void; onRestart(): void }) {
  ```

  then

  ```tsx
          <span className="sum">{`${ticked.length} ${ticked.length === 1 ? 'deck' : 'decks'} · ${startLabel} · ${choices.order === 'shuffle' ? 'shuffled' : 'in order'}`}</span>
  ```

  with

  ```tsx
          <span className="sum">{`${ticked.length} ${ticked.length === 1 ? 'deck' : 'decks'} · ${mode === 'review' ? 'due cards, then new' : `${startLabel} · ${choices.order === 'shuffle' ? 'shuffled' : 'in order'}`}`}</span>
  ```

  then

  ```tsx
          <div>
            <label className="lbl" htmlFor="start-side">Start each card from</label>
  ```

  with

  ```tsx
          {mode === 'practice' && (
          <>
          <div>
            <label className="lbl" htmlFor="start-side">Start each card from</label>
  ```

  and

  ```tsx
          <fieldset>
            <legend>Each tap shows</legend>
  ```

  with

  ```tsx
          </>
          )}
          <fieldset>
            <legend>Each tap shows</legend>
  ```

  In `src/ui/about/AboutPage.tsx`, replace

  ```tsx
            The app itself sends requests only to GitHub (<code>api.github.com</code>), to list and read the deck repos in your{' '}
            <a href={href('/library')}>Library</a>. There is no server, no account and no tracking.
  ```

  with

  ```tsx
            The app itself sends requests only to GitHub (<code>api.github.com</code>), to list and read the deck repos in your{' '}
            <a href={href('/library')}>Library</a>, and the review logs beside the decks of a repo you mark as yours. There is no
            server, no account and no tracking.
  ```

  and

  ```tsx
          shown; a sound named by a full address needs the network. The app asks the browser to keep this storage; a phone may
          still clear it after weeks without use.
        </p>
  ```

  with

  ```tsx
          shown; a sound named by a full address needs the network. The app asks the browser to keep this storage; a phone may
          still clear it after weeks without use.
        </p>
        <p>
          Your Review progress is kept here too: each review's time, card, grade and any typed answer. Nothing sends it anywhere.
          Export, in the <a href={href('/library')}>Library</a> or <a href={href('/settings')}>Settings</a>, downloads it as a
          file to keep, to import on another device, or to commit beside the deck in your own repo; tick &ldquo;This repo&apos;s
          progress is mine&rdquo; on that repo in the Library, and Review reads it back from there. Export now and then: what is
          only on this device goes if the phone clears it.
        </p>
  ```

  In `src/ui/styles.css`, replace

  ```css
  .meter i { display: block; height: 100%; background: var(--accent); transition: width 0.25s; }
  ```

  with

  ```css
  .meter i { display: block; height: 100%; background: var(--accent); transition: width 0.25s; }
  .session { display: grid; gap: 12px; min-width: 0; align-content: start; }
  nav.modes { display: flex; gap: 4px; }
  nav.modes a { color: var(--muted); font-weight: 600; padding: 6px 12px; border-radius: 7px; border: 1px solid var(--line); text-decoration: none; }
  nav.modes a[aria-current='page'] { background: var(--accent); color: var(--accent-ink); border-color: var(--accent); }
  .progressbar { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px 12px; font-size: 0.9rem; }
  ul.left-out { margin: 0; padding-left: 1.2em; }
  ```

  The mode links sit at the top of the session's column, not above the settings: a full row above
  them pushed Phase 1's containment browser test's controls below the fold, so the header it
  measures scrolled out of view (seen while checking this listing).

- [x] **Step 4: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC` and `America/New_York`, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests. Then `make test ARGS=src/ui/study/Review.test.tsx` five more times: every run green (a lost key showed as one run in two).
- [x] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  feat(ui): 🤖 review due and new cards, kept on the device, with Review's own decks

  Study gains Review beside Practice: today's due directions then new ones (S20), graded with
  the buttons or keys 1 to 4, each grade kept on the device before the card moves on, or a sentence
  when the device refuses it (council R5), as one log line (S21). The first card comes from the
  device at once, and the logs of a repo ticked as the learner's are read in the background,
  rebuilding the queue only before the first grade (start council goals 2 and 6). A Progress region
  says how many reviews are kept on this device and that Export saves them, or that they are in the
  repo's log, never "saved" when they aren't (goal 1). Review keeps its own decks, defaulting to
  those with history and leaving the recipes out when there are others (goals 4, 5); Study opens on
  the mode used last (goal 9); Practice and Review share one session shell, and a key grade keeps
  the typed answers (goal 10). A clock that steps back no longer stops Review (reliability 8), and a
  repo log's unreadable lines are named (reliability 3). What Review leaves out of a flagged deck,
  or of decks sharing a log, is listed with the reason (S57, council G1, R7). About says where
  progress lives until sign-in. Tests fix the clock (council R16); one pins that Practice writes
  nothing (S26).

  New tests failed first with: Unable to find an accessible element with the role "region" and
  name "Progress"

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 13
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add src/ui/study/SessionShell.tsx src/ui/study/useReview.ts src/ui/study/ReviewSession.tsx src/ui/study/Review.test.tsx src/ui/study/ReviewStorage.test.tsx src/ui/study/StudyPage.tsx src/ui/study/PracticeSettings.tsx src/ui/study/CardView.tsx src/store/settings.ts src/store/db.ts src/store/index.ts src/study/review.ts src/study/review.test.ts src/study/index.ts src/ui/about/AboutPage.tsx src/ui/styles.css e2e/review.spec.ts`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [x] **Step 6: Review, look forward, close.**

  Tier 2: Matt Pocock's `code-review` from `TASK_BASE`, its two axes in two subagents, given this task, its scenario rows and the spec; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Say at dispatch: "Tier 2; two-axis code-review, with the failing-closed line." The review adds one line, failing closed (start council reliability 9): "no path loses, or silently drops, a learner's reviews, whatever the tab, the network or storage does": a grade is kept before the card moves; a refused grade keeps the card; a background refresh never replaces the queue after a grade; every background promise is caught, so `make test` sees no unhandled rejection.

  Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Grep the docs for every name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.

  Forward: Phase 7's Task 10 adds Save, auto save and the public-repo question to this task's Progress region and `useReview`, and About's commit sentence; check its listing quotes `useReview.ts`, `ReviewSession.tsx` and `AboutPage.tsx` as this task leaves them. Phase 6's Android build studies through this page; Phase 5's editor may link "Review this deck" as `#/study?mode=review&deck=<id>`, which reviews that deck alone and keeps nothing. Phase 3–6 listings that render `StudyPage`, or press keys in Practice, still work: the keys moved into `CardView`. Check their listings.

  Docs: the spec's S26 row: its proof is `src/ui/study/Review.test.tsx` and `e2e/review.spec.ts`; S57's row names this task; S23's Phase 2 part (the count of reviews kept on the device) names this task. The spec's *Studying and progress*: Review's bullet gains "Review's decks are its own: every deck with history and every deck ticked for Review; before any, every deck from a repo or a paste, and this app's recipes only when there is no other" and Practice's paragraph "Study opens on the mode used last; an address naming a deck opens Practice"; log both as decided without Dan (start council goals 4, 5 and 9) at close, if the phase start hasn't already. `docs/architecture.md`'s `src/ui` and `src/store` blocks: `SessionShell`, `useReview`, `ReviewSession`, meta `'review'` and `'mode'`. `docs/deck-format.md`'s **time** and the spec's review log: a review the device dates at or before its direction's last one is logged 1 ms after that one, the time it counted at (Task 7's close, Forward).

  Carried here from Phase 1's per-task Minors, on files this task touches (fix now if cheap, else the phase-end list): Task 19's "autoplay's `interacted` flag resets when the settings panel remounts, and the first card's prompt speaks late" (`SessionShell.tsx` now holds it, for both modes); Task 18's "check a consumer reads allowOnlineVoices" (done in Phase 1's wave 4b; Review reads it here too); Task 18's "About names #/library and the four recipe decks before they exist" (`AboutPage.tsx`; true since Task 24, so it can be closed).

  Close, in its own commit: tick this task's boxes, set **Now** to the next task, add any "Built differently" note and "Ruling:" lines, put deferred findings on the phase-end list, fill this task's scenarios in the spec's Phase and task column and set their status to `built`. The message:

  ```text
  docs(plan): 🤖 close Task 13: Review on the Study page, with what's kept on the device

  Drift: <how the build departed from the plan, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 2
  Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 13
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then the ledger line `Task 13: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) in `.superpowers/sdd/2026-11-30-flashcards-phase-2/progress.md`. CI: the task is closed once a run on its closing commit, or a later one on the branch, is green; a red run reopens it (`docs(plan): 🤖 reopen Task 13: CI red`).

***

### Task 14: Review's settings, progress in the Library and Settings, storage use, and the download helper

> **Ledger note** (cap ruling): the scoped Tier 1 re-review found 9 of 9 fixed and none regressed, with one new Important, N1: after an offline Export, a deck reload brings back "Commit it as … in place" beside the warning. At the cap, N1 went to the phase-end list as must-fix-before-PR, for the final review's fix wave (done in step 1); the diagram's `;` one-character fix went into the close. Earlier ruling accepted in the fix round: a log the full tree no longer lists is emptied (counts as read), not marked stale.

> **Built differently (Task 14, commits d9fccfb; fix round 454d720, beb8e8a, 9b3b2e1, 0a31624,
> 0a3626a, 9177d1f; docs df78d73):** the listing stays as planned. The build (d9fccfb) is the
> listing's code and tests, with these drifts:
> - **`lineList` takes `Issue[]` with the N5 rule**, as Task 13's forward note below asks, and
>   `useReview.ts`'s two helpers move into `words.ts`. `unreadableNote` is exported from there, and
>   `src/ui/study/useReview.ts` joined the build commit's paths.
> - **Each note is said in its own words**, as Task 9a's and Task 13's forward notes ask: an import's
>   notes, and a repo log over 10 MB, never "line 0".
>   - `words.ts` gains `repoLogNote`, the Library's unreadable-lines sentence, and `importNote`: the
>     lines an import couldn't read, then each note as given.
>   - `transfer.ts` exports `isImportNote`. Its note messages become named constants.
>   - The listing's `problems.map((p) => p.line)` would have said a refusal as "1 line couldn't be
>     read (line 0)".
> - **A store refusal is caught** in the deck's Import and in Settings' Export and Import, so none
>   is an unhandled rejection.
> - **Tests beyond the listing:**
>   - `src/ui/progress/words.test.ts`;
>   - three DeckProgress tests: the deck Import's 10 MB `file.size` check, a progress file's
>     other-deck note, and a repo log over 10 MB.
> - **`docs/architecture.md` changed in the build commit.**
>
> The Tier 1 review changed:
> - **After a failed read, `refreshLogs` settles the repo's other logs, and a 404 marks stale**
>   (454d720; standards M1 and M2; the build report's concern 1).
>   - `markUnread` gives way to the loop going on. Once a read fails other than by a 404, each
>     later changed log is marked stale (`markStale`) rather than read.
>   - Every other branch is the loop's own: a log the full tree no longer lists is cached as read
>     with nothing in it, and an unchanged log stays current.
> - **R20's read time, and an Export that couldn't check** (beb8e8a; standards I1, spec I1 and M2).
>   - `refreshLogs` returns `Promise<string[]>`: the ids it couldn't check (a tree it couldn't
>     list, or the store refusing).
>   - For a repo ticked mine, the Library's line always says when the device last read the log
>     (`readTime`). It names the file to commit in place only while the copy is current and the last
>     Export reached GitHub.
>   - An Export that couldn't check says so, with the time, and `exportLog`'s "has changed" warning
>     carries the time.
>   - `docs/deck-format.md`, the spec's *Saving before Phase 7* and R20's cost line changed with it.
> - **The mine box re-reads every deck's line** (9b3b2e1; standards I2, spec I2): `changeMine`
>   awaits `reloadDecks()`. Its Library test also covers spec M3.
> - **A `#deck` line naming no deck id is a note at its line, its section skipped** (0a31624; spec
>   I3).
> - **One `reasonOf`, in `src/ui/reason.ts`** (0a3626a; standards M5).
> - **The diagrams:**
>   - the overview's UI→PRO label (9177d1f; standards M10, spec M7);
>   - the sequence diagram's `;`, which it hadn't parsed with since a3a38d9 (df78d73; the
>     re-review's observation). All three blocks parse under mermaid 11.17.2 and 12.4.1.
>
> **Still open, at the Tier 1 cap:** the re-review's N1 (Important, on the phase-end list, to fix
> before the PR). The "couldn't check" mark is the deck object, so a decks reload brings "Commit it
> as … in place of the one there" back beside the Export's "Couldn't reach GitHub" status.
>
> **Tests:** `mine.test.ts` 27, `DeckProgress.test.tsx` 15, `LibraryProgress.test.tsx` 3,
> `words.test.ts` 6, `reason.test.ts` 2; the suite has 702.
>
> **Ruling:** a log the full tree no longer lists, met after a failed read, is emptied and counted as
> read, as the loop's own rule does on the normal path (R20 counts a full tree with no log as a
> read). It isn't marked stale. It drops no review kept only on the device: only the cached copy goes,
> and git history keeps the log (the re-review's K and K2). If wrong, the cost is that a deletion seen
> in the tree goes into the cache in a run whose other read failed; the next refresh would do the same.
>
> **Ruling:** R20's cost line is corrected (beb8e8a). "Since the export makes no request" was untrue
> once this task's Export read the logs first. The learner's guide is now the Export's own read, the
> read time the Library and the Export show, and the Export's word that it couldn't check.

> **Forward (Phase 2, Task 13's close):** Task 13 as built (6810eed; fix round bf1233b..86b1805)
> changes two things this listing relies on (Task 13's review, spec M2):
> - **Review's Progress region doesn't say the same words as `progressWords`.** The forward note
>   below says "Task 13's progress bar says the same"; it doesn't. Built (`ReviewSession.tsx`'s
>   `ProgressBar`), the status is "N reviews kept on this device.", "In the repo's log." or "Nothing
>   from these decks is kept on this device yet." (Review's decks only, Task 13's review, spec I2). A
>   separate note follows it: "Export them from the Library to save them to the repo." when a deck's
>   repo is ticked mine, and "Export from the Library to keep a copy." for any other deck. The
>   Library's words for one deck stay as listed here ("… kept on this device only; export to keep a
>   copy."), and Review's stay as built; `src/ui/study/Review.test.tsx` and `e2e/review.spec.ts`
>   quote them. If this task gives both one home, `ProgressBar` reads `words.ts`, and those tests'
>   strings move with it in the same commit. At this close, check that the Export buttons' names
>   ("Export progress", in a deck's progress group and in Settings) still fit "Export … from the
>   Library".
> - **`lineList` takes the N5 rule** (Task 9's re-review; the note below asks for it too). Task 13
>   built it in `useReview.ts`: `lines(problems)` names the first `MAX_LOG_PROBLEMS` lines, then ",
>   and more from line N", and `unreadableNote()` says a `line: 0` problem (a log over 10 MB) in its
>   own message, never "line 0". `MAX_LOG_PROBLEMS` is exported from `src/progress` since then.
>   `words.ts`'s `lineList` takes `Issue[]` and applies the same rule, importing `MAX_LOG_PROBLEMS`
>   from `../../progress`; it becomes the one home, and `useReview.ts`'s two helpers move into it.
>   The three call sites (the deck's Import, its unreadable-lines note, Settings' Import) pass
>   `problems`, not `problems.map((p) => p.line)`, and say a line-0 problem in its own words, not
>   "1 line couldn't be read".

> **Forward (Phase 2, Task 9a's close):** Task 9a as built (6e71fd5..7264bf4) changes what this task
> is given, and hands it one open Important finding:
> - **The stale-mark gap, moved here at Task 9a's Tier 1 cap** (its re-review's P12 and P13; on the
>   phase-end list as Important, to fix before the PR). When a read fails, `refreshLogs` marks only
>   that deck stale. It then rethrows, so the repo's later decks whose log the tree shows changed keep
>   `current: true`, and their export would pass for the file to commit in the log's place (R20).
>   - Step 3 now marks stale, before the rethrow, every deck from the failed one on whose cached sha
>     differs from the tree's.
>   - Step 1's new `mine.test.ts` test reproduces P12 (offline after the tree) and P13 (a 403).
>   - Both ran in Task 9a's close's scratch clone at 7264bf4: RED `expected [ false, true ] to deeply
>     equal [ false, false ]`, then `mine.test.ts` 20 of 20 and the full suite 603 of 603.
>   - This task is now Tier 1: it changes `refreshLogs`, and the file a learner commits in place of
>     the repo's log.
> - **A deck's Export reads the repo's logs again first** (R20): `refreshLogs([deck])` before
>   `exportLog`, best effort. It shows `exportLog`'s `warning` while the copy isn't current.
> - **While the copy isn't current, the Library doesn't call the file the one to commit.** Its line
>   reads "This device hasn't read the repo's latest log: Export reads it first, and says if it
>   can't." until `progressOf`'s `current` is true.
> - **`exportLog` returns `LogExport`, `{ text, readAt, warning }`, not a string.** The deck's Export
>   and the orphan rows take `.text`, and show `warning`.
> - **`DeckProgressState` gains `readAt` and `current`.**
> - **`file.size` is checked before `file.text()` (R19).** A deck's Import reads no file over 10 MB
>   (`MAX_FILE_BYTES`), and Settings' none over 50 MB (`MAX_PROGRESS_FILE_BYTES`, which `transfer.ts`
>   now exports), so an oversized file is never read into memory.
> - **What Task 9a now does for this task's displays:**
>   - A deck's Import given a progress file takes only that deck's lines. It names the rest, at the
>     first `#deck` line naming another deck, as Settings' to import.
>   - Imports name a malformed `#deck` line, and refuse a file or deck over its size limit on line 0
>     in their own words. The import messages show these as given.
> - **Minors for this task's displays, on the phase-end list:** disable Import while one runs (Task
>   9a's standards M1); a preview before an import writes (M8); the orphan panel's "removed or
>   renamed" also covers a deck imported but never added here (M9).
> - **Not yet run:** the UI steps here (`DeckProgress`, `OrphanedProgress` and Settings) haven't run
>   against Task 9a as built. This task's own listing run comes first.

> **Forward (Phase 2, Task 9's close):** Task 9 as built changes what three of this task's displays
> are given:
> - **Problems** (`DeckProgress`'s "The repo's log has lines … this app can't read", and the import
>   messages' `lineList`): a log over 10 MB is one problem on `line: 0`, named in its message (R17), and
>   past 100 unreadable lines the last issue counts the rest ("And K more lines this app can't read,
>   from this one on."), in a log and across a progress file (Task 9a). Show the first in its own
>   words, never "line 0", and the second as "and more from line N" (Task 9's re-review, N5).
> - **Progress left behind** (`orphanedProgress`) counts the reviews kept on this device only
>   (`progressOf`'s `kept`) and leaves out a deck with none; a committed log is never counted there.
> - **The box** ("This repo's progress is mine") shows the stored answer, says "That change wasn't
>   kept" when the device refuses one, and warns after a tick on a fork (R18). This task's Library
>   edits keep those lines as they are.

> **Forward (Phase 2 start):** rewritten by the re-plan, for a Phase 2 with no token (Phase 2 Q&A
> item 3) and the start council:
> - **What the words say** (goal 1): a deck in a repo ticked "mine" says "In the repo's log." or "N
>   reviews kept on this device; export to save them to the repo."; any other deck "N reviews kept on
>   this device only; export to keep a copy." Never "Progress saved to GitHub" or "not saved yet": no
>   save happens until Phase 7. The words live in `src/ui/progress/words.ts`; Task 13's progress bar
>   says the same.
> - **Only decks with history get a line** (goal 14), and Export and Import sit behind it, in a
>   `<details>` whose summary is the line.
> - **Every deck at once** (reliability 4): Settings gains "Progress on this device", with Export
>   progress and Import progress (Task 9a's progress file).
> - **Storage use** moves here from Task 8a (simplicity 6).
> - **Exports say how a formula sign is written** (security 13), and a deck in a repo ticked "mine"
>   names the file to commit, and where. An export the repo's log refuses (Task 9a's
>   `LogFormatError`) shows its sentence.
> - **No "Save progress automatically"**: auto save is Phase 7's (its Task 9).
> - **No summaries** (Task 8a): `DeckProgress` takes a `LoadedDeck`, and `useAppData().decks` are whole
>   decks.
> - **Listing run R8:** both new effects pass a rejection handler to `.then`, so a store that fails
>   (closed, refused, superseded) is no unhandled rejection; **R13:** step 2's Expected line names the
>   spy as Vitest does ("bound ").
> - Remove asks first when a repo's decks hold reviews kept on this device only, in goal 1's words.

> **Forward (Phase 2, Task 6's close):** `SPREADSHEET_NOTE` and the two tests that read it name `"`
> and leading white space with `=`, `+`, `-` and `@`, as Task 6's writer escapes them (its review, I1).

**Tier:** 1 (was 2 until Task 9a's close: it now changes `refreshLogs`, and the file a learner
commits in place of the repo's log; AGENTS.md's tier table, "lose … data") · **Scenarios:** S25
(export and import on screen), S56 (the Library's count) · **Council:** R7 (the flag in the
Library), R8 (Remove asks first; progress left behind, with Export), Y11 (one `downloadBlob`); start
council goal 1, 14, reliability 4, security 13, simplicity 6; listing run R8, R13; Phase 2 Q&A R19,
R20

Listing run: 2026-12-02, at Phase 2's start (`listing-run.md`): old Task 14 ran green per file
(`download` 1, `ReviewSettings` 1, `DeckProgress` 6, `LibraryProgress` 2) only after R8's two
rejection handlers, and only with deferred Task 10's `transfer.ts`. Rewritten since, by the re-plan;
built and run in the re-plan's scratch clone (Tasks 0 and 6–9a as the contract gives them):
`download.test.ts` 1 of 1, `Settings.test.tsx` 4 of 4, `DeckProgress.test.tsx` 8 of 8,
`LibraryProgress.test.tsx` 2 of 2; the full suite three runs of three with no unhandled error, also
under `TZ=UTC`; `tsc --noEmit` and ESLint clean. Not yet run against Tasks 0a–9a as built.

**Files:**
- Create: `src/ui/download.ts` (council Y11: the one download helper; Phase 3 imports it),
  `src/ui/progress/words.ts`, `src/ui/progress/DeckProgress.tsx`, `src/ui/progress/OrphanedProgress.tsx`
- Modify: `src/ui/settings/SettingsPage.tsx` (storage use, new cards a day, target retention, the
  progress file), `src/ui/library/LibraryPage.tsx` (each deck's progress; Remove asks first; progress
  left behind), `src/progress/mine.ts` (a failed read marks the repo's later changed decks stale; Task
  9a's close), `src/progress/transfer.ts` and `src/progress/index.ts` (`MAX_PROGRESS_FILE_BYTES`
  exported)
- Test: `src/ui/download.test.ts`, `src/ui/settings/Settings.test.tsx`,
  `src/ui/progress/DeckProgress.test.tsx`, `src/ui/library/LibraryProgress.test.tsx`,
  `src/progress/mine.test.ts`

**Interfaces:**
- Consumes: Task 9's `progressOf`, `DeckProgressState` (with Task 9a's `readAt` and `current`),
  `loadReviewLogs`, `logCollisions`, `orphanedProgress`, `refreshLogs`; Task 9a's
  `exportLog(deckId): Promise<LogExport>` (`{ text, readAt, warning }`), `importProgress`,
  `exportAllProgress`, `importAllProgress`, `LogFormatError`, `MAX_PROGRESS_FILE_BYTES` (exported
  here); `src/github`'s `MAX_FILE_BYTES`; Task 7's `unmatchedHistory`; Task 6's `logPath`, `writeLog`;
  Task 8's `addUnsaved`, `listUnsaved`, `putLog` (with Task 9a's `read` argument), `setMine`; Task 8a's Library (`remove` with its mark,
  `reportText`); Task 0a's `deckPathOf`, `repoName`; Phase 1's `Settings` (`newPerDay`, `retention`;
  defaults 20 and 0.9), `useAppData`, `AppDataProvider`, the Library's `DeckList`, `decksOf`,
  `repoLabel`.
- Produces: **added** `downloadBlob(name: string, blob: Blob): void` (a blob: URL, a temporary
  `<a download>`, the URL revoked after 1 s; Phase 3's exports use it);
  `src/ui/progress/words.ts`: `reviews(n)`, `progressWords(p: DeckProgressState): string`,
  `SPREADSHEET_NOTE`, `lineList(lines)`;
  `<DeckProgress deck />` (`deck: LoadedDeck`): nothing without history, else a `<details>` named
  `Progress: <deck name>`, summary `progressWords`, then the repo log's unreadable lines, "Shares its
  review log with …: Review leaves both out until one is renamed.", "History for N cards no longer
  matches this deck: …", where the export goes (the file to commit in place of the repo's log only
  while `progressOf`'s `current`), the buttons "Export progress" (reads a ticked repo's logs again
  first, then downloads `<deck>.reviews.tsv` and shows `exportLog`'s `warning`) and "Import progress"
  (a `.tsv`, none over 10 MB read); `progressFileName(deckPath): string`. `refreshLogs`, after a
  failed read, marks stale every deck of the repo from that one on whose log the tree shows changed
  (R20; Task 9a's close).
  `<OrphanedProgress />`, an article named "Progress for decks no longer here" listing each deck id
  with its review count and "Export progress for <id>". The Library's Remove asks first when the
  repo's decks hold reviews kept on this device only. Settings' "New cards a day" (0 to 999),
  "Target retention" (a range, 70 to 99, shown as a percent), the storage sentence "The app keeps N MB
  on this device, of about M GB the browser allows it. …", and "Progress on this device" with "Export
  progress" (`flashcards-progress-<date>.tsv`) and "Import progress" (none over 50 MB read).

- [x] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [x] **Step 1: Write the failing tests.** `src/ui/download.test.ts`:

  ```ts
  import { afterEach, describe, expect, it, vi } from 'vitest';
  import { downloadBlob } from './download';

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('downloadBlob', () => {
    it('saves the blob under the name through a temporary link, and frees the URL a second later', async () => {
      vi.useFakeTimers();
      const blob = new Blob(['a\tb\n'], { type: 'text/tab-separated-values' });
      URL.createObjectURL = vi.fn(() => 'blob:progress');
      URL.revokeObjectURL = vi.fn();
      const clicked: { href: string; download: string; attached: boolean }[] = [];
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
        clicked.push({ href: this.href, download: this.download, attached: this.isConnected });
      });
      downloadBlob('words.reviews.tsv', blob);
      expect(URL.createObjectURL).toHaveBeenCalledWith(blob);
      expect(clicked).toEqual([{ href: 'blob:progress', download: 'words.reviews.tsv', attached: true }]);
      expect(document.querySelector('a[download]')).toBeNull();
      expect(URL.revokeObjectURL).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1000);
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:progress');
    });
  });
  ```

  `src/ui/settings/Settings.test.tsx` (Review's settings; storage use, end council reliability 6;
  the progress file, start council reliability 4):

  ```tsx
  import { fireEvent, render, screen, waitFor } from '@testing-library/react';
  import userEvent from '@testing-library/user-event';
  import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
  import { writeLog, type LogEvent } from '../../progress';
  import { addUnsaved, getSettings, listUnsaved, resetDb } from '../../store';
  import { App } from '../App';

  const review = (time: string, key: string): LogEvent => ({ time, key, event: 'review', direction: 'English>Hanzi', grade: 'good' });
  const original = Object.getOwnPropertyDescriptor(navigator, 'storage');
  const estimate = (value: object) => Object.defineProperty(navigator, 'storage', { configurable: true, value });

  beforeEach(async () => {
    await resetDb();
    window.location.hash = '#/settings';
  });
  afterEach(() => {
    if (original) Object.defineProperty(navigator, 'storage', original);
    else delete (navigator as { storage?: unknown }).storage;
  });

  describe("Review's settings", () => {
    it('new cards a day and target retention, saved on this device; no auto save before sign-in', async () => {
      render(<App />);
      const perDay = await screen.findByLabelText('New cards a day');
      expect((perDay as HTMLInputElement).value).toBe('20');
      const retention = screen.getByLabelText('Target retention');
      expect((retention as HTMLInputElement).value).toBe('90');
      expect(screen.getByText('90%')).toBeTruthy();
      await userEvent.clear(perDay);
      await userEvent.type(perDay, '35');
      fireEvent.change(retention, { target: { value: '85' } });
      await waitFor(async () => expect(await getSettings()).toMatchObject({ newPerDay: 35, retention: 0.85 }));
      expect(screen.getByText('85%')).toBeTruthy();
      expect(screen.queryByRole('checkbox', { name: /Save progress automatically/ })).toBeNull();
    });
  });

  describe('Settings says what the app keeps on this device (end council reliability 6)', () => {
    it('how much is kept, of how much the browser allows', async () => {
      estimate({ estimate: async () => ({ usage: 12_345_678, quota: 2_100_000_000 }) });
      render(<App />);
      expect(await screen.findByText(/^The app keeps 12\.3 MB on this device, of about 2\.1 GB the browser allows it\./)).toBeTruthy();
    });

    it("nothing when the browser can't say", async () => {
      estimate({});
      render(<App />);
      await screen.findByRole('heading', { name: 'Settings' });
      expect(screen.queryByText(/^The app keeps/)).toBeNull();
    });
  });

  describe('every deck\'s progress in one file (start council reliability 4)', () => {
    it('Export progress downloads the progress file; Import progress reads one back, merging', async () => {
      await addUnsaved('local:words.txt', review('2026-12-01T09:00:00.000Z', '茶'));
      const blobs: Blob[] = [];
      const names: string[] = [];
      URL.createObjectURL = vi.fn((blob: Blob) => {
        blobs.push(blob);
        return 'blob:progress';
      });
      URL.revokeObjectURL = vi.fn();
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
        names.push(this.download);
      });
      render(<App />);
      await userEvent.click(await screen.findByRole('button', { name: 'Export progress' }));
      await waitFor(() => expect(names).toHaveLength(1));
      expect(names[0]).toMatch(/^flashcards-progress-\d{4}-\d{2}-\d{2}\.tsv$/);
      expect(await blobs[0]?.text()).toBe(`#deck\tlocal:words.txt\n${writeLog([review('2026-12-01T09:00:00.000Z', '茶')])}`);
      expect(screen.getByText(/A cell whose first character other than white space is =, \+, -, @ or " is written with a backslash/)).toBeTruthy();

      const file = new File([`#deck\tlocal:words.txt\n${writeLog([review('2026-12-01T09:00:00.000Z', '茶'), review('2026-12-02T09:00:00.000Z', '你好')])}`], 'progress.tsv');
      await userEvent.upload(screen.getByLabelText('Import progress'), file);
      expect(await screen.findByText('Imported 1 event for 1 deck.')).toBeTruthy();
      expect(await listUnsaved('local:words.txt')).toHaveLength(2);
    });

    it('reads no progress file over 50 MB, not even into memory (Phase 2 Q&A R19)', async () => {
      render(<App />);
      const file = new File(['#deck\tlocal:words.txt\n'], 'progress.tsv');
      Object.defineProperty(file, 'size', { value: 50_000_001 });
      const text = vi.spyOn(file, 'text');
      await userEvent.upload(await screen.findByLabelText('Import progress'), file);
      expect(await screen.findByText("This progress file is over 50 MB, the most this app reads, so it isn't read.")).toBeTruthy();
      expect(text).not.toHaveBeenCalled();
    });
  });
  ```

  `src/ui/progress/DeckProgress.test.tsx` (S25; start council goal 1, 14, reliability 3, security 13):

  ```tsx
  import { render, screen, waitFor, within } from '@testing-library/react';
  import userEvent from '@testing-library/user-event';
  import type { ReactNode } from 'react';
  import { beforeEach, describe, expect, it, vi } from 'vitest';
  import { parseDeck } from '../../format';
  import { writeLog, type LogEvent } from '../../progress';
  import { addUnsaved, listUnsaved, putDeck, putLog, resetDb, setMine, type LoadedDeck } from '../../store';
  import { FakeGitHub } from '../../test/fake-github';
  import { AppDataProvider } from '../AppData';
  import { DeckProgress } from './DeckProgress';

  const result = parseDeck('#deck:Words\n#columns:English|Hanzi\n#key:Hanzi\ntea|茶\nhello|你好\n', 'words.txt');
  if (!result.ok) throw new Error('fixture');
  const repo = { owner: 'a-course', repo: 'decks', branch: 'main' };
  const at = (path: string): LoadedDeck => ({ id: `a-course/decks@main:${path}`, repo, path, url: `https://example.org/${path}`, sha: null, deck: result.deck, flagged: [], fetchedAt: '2026-11-30T00:00:00Z' });
  const deck = at('hsk/words.txt');
  const review = (time: string, key: string): LogEvent => ({ time, key, event: 'review', direction: 'English>Hanzi', grade: 'good' });
  const show = (node: ReactNode) => render(<AppDataProvider>{node}</AppDataProvider>);
  const progress = () => screen.findByRole('group', { name: 'Progress: Words' });

  /** Downloads, by name and text. */
  function downloads() {
    const saved: { name: string; blob: Blob }[] = [];
    let pending: Blob | null = null;
    URL.createObjectURL = vi.fn((blob: Blob) => {
      pending = blob;
      return 'blob:progress';
    });
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      if (pending) saved.push({ name: this.download, blob: pending });
    });
    return saved;
  }

  beforeEach(async () => {
    await resetDb();
    await putDeck(deck);
    // Offline unless a test says otherwise: a ticked repo's Export reads its logs first (R20), and no test reaches GitHub.
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => { throw new TypeError('Failed to fetch'); }));
  });

  describe("a deck's progress in the Library (S25; start council goals 1 and 14)", () => {
    it('shows nothing for a deck with no history', async () => {
      show(<DeckProgress deck={deck} />);
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(screen.queryByRole('group', { name: 'Progress: Words' })).toBeNull();
    });

    it("someone else's repo: kept on this device only, with the count", async () => {
      await addUnsaved(deck.id, review('2026-12-01T09:00:00.000Z', '茶'));
      await addUnsaved(deck.id, review('2026-12-01T09:01:00.000Z', '你好'));
      show(<DeckProgress deck={deck} />);
      expect(within(await progress()).getByText('2 reviews kept on this device only; export to keep a copy.')).toBeTruthy();
    });

    it("a repo that is mine: in the repo's log, or what is kept on this device until it is", async () => {
      await setMine(repo, true);
      await putLog(deck.id, [review('2026-11-20T09:00:00.000Z', '茶')], 'a'.repeat(40));
      const view = show(<DeckProgress deck={deck} />);
      expect(within(await progress()).getByText("In the repo's log.")).toBeTruthy();
      view.unmount();
      await addUnsaved(deck.id, review('2026-12-01T09:00:00.000Z', '茶'));
      show(<DeckProgress deck={deck} />);
      const group = await progress();
      expect(within(group).getByText('1 review kept on this device; export to save them to the repo.')).toBeTruthy();
      expect(within(group).getByText(/Commit it as hsk\/words\.reviews\.tsv in a-course\/decks \(branch main\), in place of the one there\./)).toBeTruthy();
    });

    it("a repo that is mine whose log this device hasn't read: Export reads it first, and warns while it can't (R20; Task 9a's close)", async () => {
      await setMine(repo, true);
      await addUnsaved(deck.id, review('2026-12-01T09:00:00.000Z', '茶'));
      const saved = downloads();
      show(<DeckProgress deck={deck} />);
      const group = await progress();
      expect(within(group).getByText(/This device hasn't read the repo's latest log: Export reads it first, and says if it can't\./)).toBeTruthy();
      await userEvent.click(within(group).getByText('1 review kept on this device; export to save them to the repo.'));
      await userEvent.click(within(group).getByRole('button', { name: 'Export progress' }));
      expect((await within(group).findByRole('status')).textContent).toBe(
        "hsk/words.reviews.tsv hasn't been read from the repo yet, so this file may leave out reviews it holds. Refresh the repo, then export again before you commit this file in its place.",
      );
      expect(saved.map((file) => file.name)).toEqual(['words.reviews.tsv']);
      const gh = new FakeGitHub({ repos: [{ ...repo, files: [{ path: 'hsk/words.reviews.tsv', text: writeLog([review('2026-11-20T09:00:00.000Z', '你好')]) }] }] });
      vi.stubGlobal('fetch', gh.fetch);
      await userEvent.click(within(group).getByRole('button', { name: 'Export progress' }));
      await waitFor(() => expect(saved).toHaveLength(2));
      expect(await saved[1]?.blob.text()).toBe(writeLog([review('2026-11-20T09:00:00.000Z', '你好'), review('2026-12-01T09:00:00.000Z', '茶')]));
      expect(await within(group).findByText(/Commit it as hsk\/words\.reviews\.tsv in a-course\/decks \(branch main\), in place of the one there\./)).toBeTruthy();
      expect(within(group).queryByRole('status')).toBeNull();
    });

    it("says when the repo's log has lines it can't read, and refuses to export, naming them (reliability 3)", async () => {
      await setMine(repo, true);
      await putLog(deck.id, [review('2026-11-20T09:00:00.000Z', '茶')], 'a'.repeat(40), [{ line: 2, message: 'x' }]);
      const saved = downloads();
      show(<DeckProgress deck={deck} />);
      const group = await progress();
      expect(within(group).getByText("The repo's log has line 2 this app can't read: Review uses the rest. Fix them there before exporting.")).toBeTruthy();
      await userEvent.click(within(group).getByText("In the repo's log."));
      await userEvent.click(within(group).getByRole('button', { name: 'Export progress' }));
      expect((await within(group).findByRole('status')).textContent).toBe("hsk/words.reviews.tsv has lines this app can't read (line 2). Fix them in the repo and refresh first, so the file you commit keeps them.");
      expect(saved).toEqual([]);
    });

    it("says how many cards' history no longer matches the deck", async () => {
      await addUnsaved(deck.id, review('2026-12-01T09:00:00.000Z', '再见'));
      show(<DeckProgress deck={deck} />);
      expect(within(await progress()).getByText("History for 1 card no longer matches this deck: a key or a direction's sides were changed outside the editor.")).toBeTruthy();
    });

    it("says when its review log would be shared with another deck's (council R7)", async () => {
      await putDeck(at('hsk/words.md'));
      await addUnsaved(deck.id, review('2026-12-01T09:00:00.000Z', '茶'));
      show(<DeckProgress deck={deck} />);
      expect(within(await progress()).getByText('Shares its review log with hsk/words.md: Review leaves both out until one is renamed.')).toBeTruthy();
    });

    it('exports the log as words.reviews.tsv, saying how a formula sign is written (security 13)', async () => {
      const events = [review('2026-12-01T09:00:00.000Z', '茶')];
      await addUnsaved(deck.id, events[0] as LogEvent);
      const saved = downloads();
      show(<DeckProgress deck={deck} />);
      const group = await progress();
      expect(within(group).getByText(/A cell whose first character other than white space is =, \+, -, @ or " is written with a backslash/)).toBeTruthy();
      await userEvent.click(within(group).getByRole('button', { name: 'Export progress' }));
      await waitFor(() => expect(saved.map((file) => file.name)).toEqual(['words.reviews.tsv']));
      expect(await saved[0]?.blob.text()).toBe(writeLog(events));
    });

    it("imports a .tsv, merging, and names the lines it couldn't read", async () => {
      await addUnsaved(deck.id, review('2026-12-01T09:00:00.000Z', '茶'));
      show(<DeckProgress deck={deck} />);
      const file = new File([writeLog([review('2026-12-01T09:00:00.000Z', '茶'), review('2026-12-02T09:00:00.000Z', '你好')]) + 'oops\n'], 'words.reviews.tsv');
      await userEvent.upload(within(await progress()).getByLabelText('Import progress'), file);
      expect(await screen.findByText("Imported 1 event. 1 line couldn't be read (line 3).")).toBeTruthy();
      expect(await screen.findByText('2 reviews kept on this device only; export to keep a copy.')).toBeTruthy();
      expect(await listUnsaved(deck.id)).toHaveLength(2);
    });
  });
  ```

  `src/ui/library/LibraryProgress.test.tsx` (council R8):

  ```tsx
  import { render, screen, within } from '@testing-library/react';
  import userEvent from '@testing-library/user-event';
  import { beforeEach, describe, expect, it, vi } from 'vitest';
  import { parseDeck } from '../../format';
  import { addUnsaved, putDeck, resetDb, saveRepos, type LoadedDeck } from '../../store';
  import { App } from '../App';
  import { forgetRefreshes } from './refreshes';

  const result = parseDeck('#deck:Words\n#columns:English|Hanzi\n#key:Hanzi\ntea|茶\n', 'words.txt');
  if (!result.ok) throw new Error('fixture');
  const repo = { owner: 'a-course', repo: 'decks', branch: 'main' };
  const deck: LoadedDeck = { id: 'a-course/decks@main:words.txt', repo, path: 'words.txt', url: 'https://example.org/words.txt', sha: 'b1', deck: result.deck, flagged: [], fetchedAt: '2026-11-30T00:00:00Z' };

  beforeEach(async () => {
    forgetRefreshes();
    await resetDb();
    await saveRepos([repo]);
    await putDeck(deck);
    await addUnsaved(deck.id, { time: '2026-12-01T09:00:00.000Z', key: '茶', event: 'review', direction: 'English>Hanzi', grade: 'good' });
    window.location.hash = '#/library';
  });

  describe('a deck leaving the device with reviews kept only here (council R8)', () => {
    it('Remove asks first, and does nothing when told no', async () => {
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
      render(<App />);
      const article = await screen.findByRole('article', { name: 'a-course/decks @ main decks' });
      await userEvent.click(within(article).getByRole('button', { name: 'Remove' }));
      expect(confirm).toHaveBeenCalledWith('1 review of a-course/decks @ main is kept on this device only. Remove the repo anyway? It stays on this device, under "Progress for decks no longer here", to export.');
      expect(screen.getByRole('article', { name: 'a-course/decks @ main decks' })).toBeTruthy();
    });

    it('once removed, the Library lists the progress left behind, with Export', async () => {
      vi.spyOn(window, 'confirm').mockReturnValue(true);
      render(<App />);
      const article = await screen.findByRole('article', { name: 'a-course/decks @ main decks' });
      await userEvent.click(within(article).getByRole('button', { name: 'Remove' }));
      const orphans = await screen.findByRole('article', { name: 'Progress for decks no longer here' });
      expect(within(orphans).getByText(deck.id)).toBeTruthy();
      expect(within(orphans).getByText('· 1 review', { exact: false })).toBeTruthy();
      expect(within(orphans).getByRole('button', { name: `Export progress for ${deck.id}` })).toBeTruthy();
    });
  });
  ```

  In `src/progress/mine.test.ts` (R20; Task 9a's re-review, P12 and P13), add at the end of
  `describe('refreshLogs (start council goal 2)', …)`, after its test "R20: a newer log the tree shows
  but the app couldn't read marks the copy stale, until a read":

  ```ts
    it("R20: a failed read marks stale every later deck of the repo whose log the tree shows changed, not only its own (Task 9a's re-review, P12 and P13)", async () => {
      const ch4 = loaded(ownRepo, 'hsk1/ch4.txt');
      const LOG4 = 'hsk1/ch4.reviews.tsv';
      const change = (day: number) => {
        gh.setFile('deck-owner', 'decks', LOG, writeLog([...committed, review(`2026-12-0${day}T09:00:00.000Z`, '再见')]));
        gh.setFile('deck-owner', 'decks', LOG4, writeLog([review(`2026-12-0${day}T09:00:00.000Z`, '茶')]));
      };
      const current = async () => [(await progressOf(own)).current, (await progressOf(ch4)).current];
      change(1);
      await refreshLogs([own, ch4]);
      expect(await current()).toEqual([true, true]);
      change(2);
      // P12: offline just after the tree, so the first log's read fails and the second is never tried.
      vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (input, init) => (String(input).includes('/git/trees/') ? gh.fetch(input, init) : Promise.reject(new TypeError('Failed to fetch')))));
      await refreshLogs([own, ch4]);
      expect(await current()).toEqual([false, false]);
      vi.stubGlobal('fetch', gh.fetch);
      await refreshLogs([own, ch4]);
      expect(await current()).toEqual([true, true]);
      change(3);
      // P13: out of requests, a 403 on the first log's read.
      gh.answer(`/repos/deck-owner/decks/contents/${LOG}`, { status: 403, body: { message: 'API rate limit exceeded' }, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1764666000' } });
      await refreshLogs([own, ch4]);
      expect(await current()).toEqual([false, false]);
      expect((await getLog(ch4.id))?.events.map((e) => e.key)).toEqual(['茶']);
    });
  ```

- [x] **Step 2: Run them; watch them fail.** `make test ARGS=src/progress/mine.test.ts`: FAIL,
  `AssertionError: expected [ false, true ] to deeply equal [ false, false ]` (P12: the second deck
  still reads as current; seen in Task 9a's close's scratch clone). `make test
  ARGS=src/ui/download.test.ts`: FAIL, `Error:
  Failed to resolve import "./download" from "src/ui/download.test.ts". Does the file exist?`.
  `make test ARGS=src/ui/settings/Settings.test.tsx`: FAIL, `Unable to find a label with the text of:
  New cards a day`, `Unable to find an element with the text: /^The app keeps 12\.3 MB on this
  device…/` and `Unable to find role="button" and name "Export progress"` ("nothing when the browser
  can't say" passes already). `make test ARGS=src/ui/progress/DeckProgress.test.tsx`: FAIL, `Error:
  Failed to resolve import "./DeckProgress" from "src/ui/progress/DeckProgress.test.tsx". Does the file
  exist?`. `make test ARGS=src/ui/library/LibraryProgress.test.tsx`: FAIL, `AssertionError: expected
  "bound " to be called with arguments: [ Array(1) ]` (Vitest names the `window.confirm` spy "bound ")
  and `Unable to find role="article" and name "Progress for decks no longer here"`.
- [x] **Step 3: Write the code.** `src/ui/download.ts`:

  ```ts
  // Saves a file on the device: a blob: URL, a temporary <a download>, the URL revoked after a
  // second. The one download helper (council Y11): progress export here, Phase 3's exports too.
  export function downloadBlob(name: string, blob: Blob): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.rel = 'noopener';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  ```

  `src/ui/progress/words.ts` (goal 1's words, said the same way everywhere):

  ```ts
  // What the app says about progress, the same everywhere (start council goal 1): reviews are in the
  // repo's log only once a log read from the repo holds them; until sign-in comes (Phase 7), the app
  // keeps the rest on the device, and export is how they get to a repo.
  import type { DeckProgressState } from '../../progress';

  export const reviews = (n: number): string => `${n} ${n === 1 ? 'review' : 'reviews'}`;

  /** A deck's progress in a sentence: "In the repo's log.", or how many reviews are kept on this device. */
  export function progressWords(progress: DeckProgressState): string {
    if (!progress.mine) return `${reviews(progress.kept)} kept on this device only; export to keep a copy.`;
    if (progress.kept === 0) return "In the repo's log.";
    return `${reviews(progress.kept)} kept on this device; export to save them to the repo.`;
  }

  /** Said beside every export (start council security 13). */
  export const SPREADSHEET_NOTE = 'A cell whose first character other than white space is =, +, -, @ or " is written with a backslash before it, so a spreadsheet shows it as text; importing takes the backslash off.';

  /** "Line 3" or "lines 3, 7". */
  export const lineList = (lines: number[]): string => `${lines.length === 1 ? 'line' : 'lines'} ${lines.join(', ')}`;
  ```

  `src/ui/progress/DeckProgress.tsx`:

  ```tsx
  // A deck's progress in the Library, shown only once the deck has history (start council goal 14):
  // in the repo's log, or kept on this device; whether its review log would be shared with another
  // deck's; how many cards' history no longer matches the deck; and, behind it, the log exported or
  // imported as .tsv.
  import { useEffect, useState, type ChangeEvent } from 'react';
  import { exportLog, importProgress, loadReviewLogs, logCollisions, logPath, progressOf, refreshLogs, unmatchedHistory, type DeckProgressState } from '../../progress';
  import { MAX_FILE_BYTES, repoName } from '../../github';
  import type { LoadedDeck } from '../../store';
  import { useAppData } from '../AppData';
  import { downloadBlob } from '../download';
  import { lineList, progressWords, SPREADSHEET_NOTE } from './words';

  interface Info extends DeckProgressState {
    unmatched: number;
  }

  async function readInfo(deck: LoadedDeck): Promise<Info> {
    const progress = await progressOf(deck);
    const events = (await loadReviewLogs([deck])).get(deck.id) ?? [];
    return { ...progress, unmatched: unmatchedHistory(deck.deck, events) };
  }

  /** The file name a deck's progress exports as: its log's name, "words.reviews.tsv". */
  export function progressFileName(deckPath: string): string {
    return logPath(deckPath).split('/').pop() ?? 'progress.reviews.tsv';
  }

  export function DeckProgress({ deck }: { deck: LoadedDeck }) {
    const { decks } = useAppData();
    const [info, setInfo] = useState<Info | null>(null);
    const [note, setNote] = useState<string | null>(null);
    const [round, setRound] = useState(0);
    const sharing = logCollisions(decks).get(deck.id);

    useEffect(() => {
      let live = true;
      // A store that fails (closed, refused, superseded) shows no line, as before any history.
      void readInfo(deck).then((next) => live && setInfo(next), () => undefined);
      return () => {
        live = false;
      };
    }, [deck, round]);

    const exportIt = async () => {
      try {
        // A ticked repo's log is read again first, so the file holds what the repo's log holds now;
        // offline or refused, exportLog's warning says the file isn't yet the one to commit (R20).
        await refreshLogs([deck]);
        const { text, warning } = await exportLog(deck.id);
        downloadBlob(progressFileName(deck.path), new Blob([text], { type: 'text/tab-separated-values;charset=utf-8' }));
        setNote(warning);
      } catch (error) {
        setNote(error instanceof Error ? error.message : String(error));
      }
      setRound(round + 1);
    };

    const importIt = async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) return;
      // Never read into memory past the most a log holds (Phase 2 Q&A R17, R19).
      if (file.size > MAX_FILE_BYTES) {
        setNote("This log is over 10 MB, the most this app reads, so it isn't read.");
        return;
      }
      const { added, problems } = await importProgress(deck, await file.text());
      const skipped = problems.length > 0 ? ` ${problems.length} ${problems.length === 1 ? 'line' : 'lines'} couldn't be read (${lineList(problems.map((p) => p.line))}).` : '';
      setNote(`Imported ${added} ${added === 1 ? 'event' : 'events'}.${skipped}`);
      setRound(round + 1);
    };

    if (info === null || (info.inRepo === 0 && info.kept === 0 && info.problems.length === 0)) return null;
    // The file to commit in place of the repo's log only while this device's copy of it is current (R20).
    const where = !(info.mine && deck.repo)
      ? 'Keep it, or import it on another device.'
      : info.current
        ? `Commit it as ${logPath(deck.path)} in ${repoName(deck.repo)}${deck.repo.branch ? ` (branch ${deck.repo.branch})` : ''}, in place of the one there.`
        : "This device hasn't read the repo's latest log: Export reads it first, and says if it can't.";
    return (
      <details className="deck-progress" aria-label={`Progress: ${deck.deck.settings.deck}`}>
        <summary className="note">{progressWords(info)}</summary>
        {info.problems.length > 0 && (
          <p className="note error">{`The repo's log has ${lineList(info.problems.map((p) => p.line))} this app can't read: Review uses the rest. Fix them there before exporting.`}</p>
        )}
        {sharing && <p className="note error">{`Shares its review log with ${sharing.join(', ')}: Review leaves both out until one is renamed.`}</p>}
        {info.unmatched > 0 && (
          <p className="note">{`History for ${info.unmatched} ${info.unmatched === 1 ? 'card' : 'cards'} no longer matches this deck: a key or a direction's sides were changed outside the editor.`}</p>
        )}
        <p className="note">{`Export gives this deck's log. ${where} ${SPREADSHEET_NOTE}`}</p>
        <span className="row">
          <button type="button" className="btn small" onClick={() => void exportIt()}>
            Export progress
          </button>
          <label className="btn small">
            Import progress
            <input type="file" accept=".tsv,text/tab-separated-values" className="visually-hidden" onChange={(event) => void importIt(event)} />
          </label>
        </span>
        {note !== null && (
          <p className="note" role="status">
            {note}
          </p>
        )}
      </details>
    );
  }
  ```

  `src/ui/progress/OrphanedProgress.tsx`:

  ```tsx
  // The Library's list of progress the device holds for decks it no longer has (removed, or gone
  // from GitHub), each with Export, so no review is lost unseen (council R8).
  import { useEffect, useState } from 'react';
  import { deckPathOf } from '../../github';
  import { exportLog, orphanedProgress } from '../../progress';
  import { useAppData } from '../AppData';
  import { downloadBlob } from '../download';
  import { progressFileName } from './DeckProgress';
  import { reviews } from './words';

  export function OrphanedProgress() {
    const { decks } = useAppData();
    const [orphans, setOrphans] = useState<{ deckId: string; reviews: number }[]>([]);
    const [note, setNote] = useState<string | null>(null);

    useEffect(() => {
      let live = true;
      // A store that fails lists nothing, as with nothing left behind (listing run R8).
      void orphanedProgress(decks).then((found) => live && setOrphans(found), () => undefined);
      return () => {
        live = false;
      };
    }, [decks]);

    const exportIt = async (deckId: string) => {
      try {
        const { text, warning } = await exportLog(deckId);
        downloadBlob(progressFileName(deckPathOf(deckId)), new Blob([text], { type: 'text/tab-separated-values;charset=utf-8' }));
        setNote(warning); // a ticked repo's log this device hasn't read lately (R20)
      } catch (error) {
        setNote(error instanceof Error ? error.message : String(error));
      }
    };

    if (orphans.length === 0) return null;
    return (
      <article className="panel repo" aria-label="Progress for decks no longer here">
        <h3>Progress for decks no longer here</h3>
        <p className="note">These decks were removed or renamed, but their reviews are still on this device. Export them to keep them.</p>
        <ul>
          {orphans.map(({ deckId, reviews: count }) => (
            <li key={deckId}>
              <code>{deckId}</code>
              <span className="note">{` · ${reviews(count)}`}</span>{' '}
              <button type="button" className="btn small" aria-label={`Export progress for ${deckId}`} onClick={() => void exportIt(deckId)}>
                Export progress
              </button>
            </li>
          ))}
        </ul>
        {note !== null && (
          <p className="note error" role="status">
            {note}
          </p>
        )}
      </article>
    );
  }
  ```

  Settings (the number field is uncontrolled, so it can be cleared and retyped; only whole numbers from
  0 to 999 are saved):

  In `src/ui/settings/SettingsPage.tsx`, replace

  ```tsx
  // Settings: each change is saved at once, on this device only.
  import { useAppData } from '../AppData';
  import type { Settings } from '../../store';
  ```

  with

  ```tsx
  // Settings: each change is saved at once, on this device only; how much the app keeps here; and
  // every deck's progress exported or imported in one file.
  import { useEffect, useState, type ChangeEvent } from 'react';
  import { exportAllProgress, importAllProgress, MAX_PROGRESS_FILE_BYTES } from '../../progress';
  import type { Settings } from '../../store';
  import { useAppData } from '../AppData';
  import { downloadBlob } from '../download';
  import { lineList, SPREADSHEET_NOTE } from '../progress/words';

  /** "12.3 MB", or "2.1 GB" from 1 GB up. */
  function size(bytes: number): string {
    return bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${(bytes / 1e6).toFixed(1)} MB`;
  }

  /** How much the app keeps on this device, and how much the browser allows it, when the browser says (end council reliability 6). */
  function StorageUse() {
    const [use, setUse] = useState<{ usage: number; quota: number } | null>(null);
    useEffect(() => {
      let live = true;
      if (typeof globalThis.navigator?.storage?.estimate !== 'function') return;
      navigator.storage.estimate().then(
        ({ usage, quota }) => {
          if (live && usage !== undefined && quota !== undefined) setUse({ usage, quota });
        },
        () => undefined,
      );
      return () => {
        live = false;
      };
    }, []);
    if (use === null) return null;
    return (
      <p className="note">
        {`The app keeps ${size(use.usage)} on this device, of about ${size(use.quota)} the browser allows it. Decks, pictures and sounds, and reviews all count.`}
      </p>
    );
  }

  /** Every deck's progress in one file, out and in (start council reliability 4). */
  function ProgressFile() {
    const [note, setNote] = useState<string | null>(null);
    const exportAll = async () => {
      const text = await exportAllProgress();
      if (text === '') {
        setNote('No progress on this device yet.');
        return;
      }
      downloadBlob(`flashcards-progress-${new Date().toISOString().slice(0, 10)}.tsv`, new Blob([text], { type: 'text/tab-separated-values;charset=utf-8' }));
      setNote(null);
    };
    const importAll = async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) return;
      // Never read into memory past the most a progress file holds (Phase 2 Q&A R19).
      if (file.size > MAX_PROGRESS_FILE_BYTES) {
        setNote("This progress file is over 50 MB, the most this app reads, so it isn't read.");
        return;
      }
      const { added, decks, problems } = await importAllProgress(await file.text());
      const skipped = problems.length > 0 ? ` ${problems.length} ${problems.length === 1 ? 'line' : 'lines'} couldn't be read (${lineList(problems.map((p) => p.line))}).` : '';
      setNote(`Imported ${added} ${added === 1 ? 'event' : 'events'} for ${decks} ${decks === 1 ? 'deck' : 'decks'}.${skipped}`);
    };
    return (
      <>
        <h3>Progress on this device</h3>
        <p className="note">
          {`Until sign-in comes, your reviews are kept on this device, and a phone may clear what a site keeps after days unused. Export progress saves every deck's reviews in one file, for a backup or another device; Import progress reads one back, adding only what this device doesn't have. ${SPREADSHEET_NOTE}`}
        </p>
        <span className="row">
          <button type="button" className="btn small" onClick={() => void exportAll()}>
            Export progress
          </button>
          <label className="btn small">
            Import progress
            <input type="file" accept=".tsv,text/tab-separated-values" className="visually-hidden" onChange={(event) => void importAll(event)} />
          </label>
        </span>
        {note !== null && (
          <p className="note" role="status">
            {note}
          </p>
        )}
      </>
    );
  }
  ```

  then replace

  ```tsx
        <p className="note">Saved on this device as you change them.</p>
  ```

  with

  ```tsx
        <p className="note">Saved on this device as you change them.</p>
        <StorageUse />
  ```

  then replace

  ```tsx
          </span>
        </label>
        <fieldset>
  ```

  with

  ```tsx
          </span>
        </label>
        <h3>Review</h3>
        <label className="lbl" htmlFor="new-per-day">New cards a day</label>
        <input
          id="new-per-day"
          type="number"
          min={0}
          max={999}
          step={1}
          defaultValue={settings.newPerDay}
          onChange={(event) => {
            const n = Number(event.target.value);
            if (event.target.value !== '' && Number.isInteger(n) && n >= 0 && n <= 999) change({ newPerDay: n });
          }}
        />
        <label className="lbl" htmlFor="retention">Target retention</label>
        <input id="retention" type="range" min={70} max={99} step={1} value={Math.round(settings.retention * 100)} onChange={(event) => change({ retention: Number(event.target.value) / 100 })} />
        <output htmlFor="retention">{`${Math.round(settings.retention * 100)}%`}</output>
        <p className="note">How likely you are to remember a card when it comes due. Higher means more reviews; 90% suits most people.</p>
        <ProgressFile />
        <fieldset>
  ```

  The Library, as Tasks 0a–0c, 8a and 9 leave it (each deck's line goes in its one `DeckList`, so decks
  on this device and the recipes show theirs too):

  In `src/ui/library/LibraryPage.tsx`, replace

  ```tsx
  import { refreshLogs } from '../../progress';
  ```

  with

  ```tsx
  import { progressOf, refreshLogs } from '../../progress';
  ```

  then replace

  ```tsx
  import { runRefresh, stopRefresh, useRefreshStatus } from './refreshes';
  ```

  with

  ```tsx
  import { runRefresh, stopRefresh, useRefreshStatus } from './refreshes';
  import { DeckProgress } from '../progress/DeckProgress';
  import { OrphanedProgress } from '../progress/OrphanedProgress';
  import { reviews } from '../progress/words';
  ```

  then replace

  ```tsx
            <span className="note">{` · ${loaded.deck.cards.length} cards · ${loaded.path}`}</span>
  ```

  with

  ```tsx
            <span className="note">{` · ${loaded.deck.cards.length} cards · ${loaded.path}`}</span>
            <DeckProgress deck={loaded} />
  ```

  then replace

  ```tsx
    const remove = async (ref: RepoRef) => {
  ```

  with

  ```tsx
    const remove = async (ref: RepoRef) => {
      // Asks first when the repo's decks hold reviews kept on this device only; they stay, listed under
      // "Progress for decks no longer here" (council R8, in start council goal 1's words).
      const kept = (await Promise.all(decksOf(ref).map((loaded) => progressOf(loaded).catch(() => null)))).reduce((n, p) => n + (p?.kept ?? 0), 0);
      if (
        kept > 0 &&
        !window.confirm(
          `${reviews(kept)} of ${repoLabel(ref)} ${kept === 1 ? 'is' : 'are'} kept on this device only. Remove the repo anyway? ${kept === 1 ? 'It stays' : 'They stay'} on this device, under "Progress for decks no longer here", to export.`,
        )
      ) {
        return;
      }
  ```

  then replace

  ```tsx
            </article>
          );
        })}
      </section>
    );
  ```

  with

  ```tsx
            </article>
          );
        })}

        <OrphanedProgress />
      </section>
    );
  ```

  `src/progress/mine.ts`, as Task 9a's fix round left it (63c5728), gains the stale marks a failed read
  owes the repo's later decks (R20; Task 9a's re-review, P12 and P13). Replace

  ```ts
  import { APP_REPO, deckPathOf, deckRepoOf, entryKey, fileKey, listTree, MAX_FILE_BYTES, NotFoundError, readText, sameRepo, type RepoRef } from '../github';
  ```

  with

  ```ts
  import { APP_REPO, deckPathOf, deckRepoOf, entryKey, fileKey, listTree, MAX_FILE_BYTES, NotFoundError, readText, sameRepo, type RepoFile, type RepoRef } from '../github';
  ```

  then replace

  ```ts
        for (const deck of group) {
  ```

  with

  ```ts
        for (const [index, deck] of group.entries()) {
  ```

  then replace

  ```ts
            // The tree shows a newer log than the copy, and it couldn't be read: the copy is stale, so an
            // export says so rather than offering itself as the file to commit in its place (R20).
            if (cached !== undefined) await putLog(deck.id, cached.events, cached.sha, cached.problems, { readAt: cached.readAt, stale: true });
  ```

  with

  ```ts
            // The tree shows a newer log than the copy, and it couldn't be read; nor will the group's later
            // logs this run. Each copy the tree shows changed is stale, so its export says so rather than
            // offering itself as the file to commit in its place (R20; Task 9a's re-review, P12 and P13).
            await markUnread(group.slice(index), listed);
  ```

  then replace

  ```ts
  /** A deck's place read from its store id alone: progress whose deck is no longer on the device has nothing else. */
  ```

  with

  ```ts
  /**
   * Marks stale each deck's cached copy whose log the tree lists with another sha: logs this run won't
   * read, after a read failed (R20). A deck never read already warns, and a copy marked stays so.
   */
  async function markUnread(decks: DeckPlace[], listed: Map<string, RepoFile>): Promise<void> {
    for (const deck of decks) {
      const cached = await getLog(deck.id);
      const file = listed.get(logPath(deck.path));
      if (cached === undefined || file === undefined || cached.sha === file.sha || cached.stale) continue;
      await putLog(deck.id, cached.events, cached.sha, cached.problems, { readAt: cached.readAt, stale: true });
    }
  }

  /** A deck's place read from its store id alone: progress whose deck is no longer on the device has nothing else. */
  ```

  In `src/progress/transfer.ts`, replace

  ```ts
  const MAX_PROGRESS_FILE_BYTES = 50_000_000;
  ```

  with

  ```ts
  export const MAX_PROGRESS_FILE_BYTES = 50_000_000;
  ```

  and in `src/progress/index.ts` replace

  ```ts
  export { exportAllProgress, exportLog, importAllProgress, importProgress, LogFormatError, type LogExport } from './transfer';
  ```

  with

  ```ts
  export { exportAllProgress, exportLog, importAllProgress, importProgress, LogFormatError, MAX_PROGRESS_FILE_BYTES, type LogExport } from './transfer';
  ```

- [x] **Step 4: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC` and `America/New_York`, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests.
- [x] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  feat(ui): 🤖 Review's limits, each deck's progress, and every deck's progress in one file

  Settings gains new cards a day and target retention, how much the app keeps on this device (moved
  from Task 8a, start council simplicity 6), and Progress on this device: Export progress saves
  every deck's reviews in one file, Import progress reads one back (reliability 4). A deck with
  history gets a line in the Library in the same words as Review's: in the repo's log, or how many
  reviews are kept on this device, and how to export them (goals 1 and 14); behind it, whether its
  log would be shared with another deck's (council R7), how many cards' history no longer matches
  it, where the export goes, and Export and Import, which say how a formula sign is written
  (security 13). Removing a repo whose decks hold reviews kept only here asks first, and progress
  left by decks no longer on the device is listed with Export (council R8). Downloads go through one
  helper, downloadBlob, which Phase 3 uses too (council Y11). Each new effect handles a store that
  fails, so none is an unhandled rejection (listing run R8). A ticked repo's Export reads its logs
  again first, and calls the file the one to commit in the log's place only while this device's copy
  is current, else showing exportLog's warning. A failed read now marks stale every later deck of its
  repo whose log the tree shows changed, not only its own (Phase 2 Q&A R20; Task 9a's re-review, P12
  and P13). Neither import reads a file past R19's limits into memory.

  New tests failed first with: Error: Failed to resolve import "./download" from
  "src/ui/download.test.ts". Does the file exist? And: AssertionError: expected [ false, true ] to
  deeply equal [ false, false ]

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 14
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add src/ui/download.ts src/ui/download.test.ts src/ui/progress/words.ts src/ui/progress/DeckProgress.tsx src/ui/progress/DeckProgress.test.tsx src/ui/progress/OrphanedProgress.tsx src/ui/library/LibraryProgress.test.tsx src/ui/settings/SettingsPage.tsx src/ui/settings/Settings.test.tsx src/ui/library/LibraryPage.tsx src/progress/mine.ts src/progress/mine.test.ts src/progress/transfer.ts src/progress/index.ts docs/architecture.md`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [x] **Step 6: Review, look forward, close.**

  Tier 1 (from Task 9a's close: this task now changes `refreshLogs` and the file a learner commits in place of the repo's log): Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `TASK_BASE`, its two axes (Standards, Spec) in two subagents, given this task, its scenario rows and the spec; plus the security checklist below; at most one re-review (superpowers' `re-review-prompt.md`). Say at dispatch: "Tier 1; two-axis code-review plus the security checklist; one re-review at most."

  Security checklist, one line each in the review and under `Rounds:`:
  - **Secrets:** none handled.
  - **Permissions:** writes stay on the device; a deck's Import writes only that deck, Settings' only the ids `isDeckId` takes; nothing reaches GitHub but `refreshLogs`' reads.
  - **Network exposure:** a ticked repo's Export adds one tree listing and a read for each changed log, through `src/github` only, with no token.
  - **Failing closed:** "no file passes for the one to commit in place of the repo's log while this device's copy of it is behind": after a failed read every later changed deck of the repo is stale (the P12 and P13 test); the Library names the file to commit only while `current`, and the Export shows `warning` (test); no import reads a file past R19's limits into memory (test).
  - **Injection:** messages are React text; deck ids and warnings are never HTML.
  - **Logging:** none added.

  Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Grep the docs for every name this task renamed or removed (`ReviewSettings.test.tsx`, `StorageUse.test.tsx`, "Progress saved to GitHub", "not saved yet", "Save progress automatically"), and for "not yet", "planned", "unverified" where it touched.

  Forward: Phase 3 imports `downloadBlob` from `src/ui/download.ts` rather than writing its own (council Y11); Phase 5's editor may show `<DeckProgress>`; Phase 6's Settings adds after the progress file's part; Phase 7's Task 9 adds "Save progress automatically" to Settings and its Task 10 the words for a log in the repo after a save (`progressWords`). Check their listings.

  Docs: the README (if it lists features) and the Guide's "how decks work" if it mentions progress; the About page's what-works-offline line names Export progress if it mentions progress; the spec's S25 row gains `src/progress/transfer.test.ts` and `src/ui/progress/DeckProgress.test.tsx` as proof. `docs/architecture.md`'s `refreshLogs` line says a failed read marks the repo's later changed decks stale, and the `src/progress` block lists `MAX_PROGRESS_FILE_BYTES` with `transfer.ts`.

  Carried here from Phase 1's per-task Minors, on files this task touches (fix now if cheap, else the phase-end list): Task 23's "the skipped-files list lives only in React state and vanishes on reload" (`LibraryPage.tsx`; since wave 4a it lives at module scope, until the app reloads); Task 22's standards Minors M2–M11 that remain in `LibraryPage.tsx` (`task-22-review-standards.md`).

  Close, in its own commit: tick this task's boxes, set **Now** to the next task, add any "Built differently" note and "Ruling:" lines, put deferred findings on the phase-end list, fill this task's scenarios in the spec's Phase and task column and set their status to `built`. The message:

  ```text
  docs(plan): 🤖 close Task 14: Review's settings, progress in the Library and Settings, storage use, and the download helper

  Drift: <how the build departed from the plan, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 1
  Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 14
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then the ledger line `Task 14: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) in `.superpowers/sdd/2026-11-30-flashcards-phase-2/progress.md`. CI: the task is closed once a run on its closing commit, or a later one on the branch, is green; a red run reopens it (`docs(plan): 🤖 reopen Task 14: CI red`).

***

### Task 15: Phase end

> **Run notes** (from the ledger): the run was subagent per task, fully vibed, on the standing push OK. Two incidents added contract rules: a scratch clone emptied the main repo's `node_modules` (Task 8a: scratch copies get their own), and a stray shell left by Task 12a was stopped with Dan's approval (rule: no stray processes). The final fix wave (47723ad..1f859dc) also reported a contract breach, a heredoc into `python3` that finished at once; checked: no stray process, tree clean, the `AGENTS.md` change is the one-line Tier 1 extension. Session restart: Task 9a (see its note). Task 0a closed before its re-review (see its note). Cap rulings: Task 9a and Task 14 (see theirs); Task 8 had no re-review, its one code fix being read-only.

> **Forward (Phase 1 end):** step 1's security checklist also covers Task 0 (Tier 1), and the
> review checks each Phase 1 end council finding this phase carries.

> **Forward (Phase 2 start):** re-planned for a Phase 2 without a token (Phase 2 Q&A item 3): step
> 1's security checklist covers this phase's Tier 1 tasks (0a, 0c, 6, 8, 8a, 9, 9a), the kickoff
> rows are this phase's share (Phase 7 carries the rest), and the review also checks each Phase 2
> start council decision this phase applies; step 4's missing docs and step 9's check no longer name
> sign-in; step 5's forward look includes Phase 7, whose listings consume what this phase builds;
> the PR's title is the phase's new name.

Each step is one box and ends with its own commit, `docs(plan): 🤖 phase end step K: <what it did>`,
with the trailer `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Phase end`, which ticks the box and sets **Now** to the next step
(`**Now:** Phase end, step K: <title>.`). The first unticked box is where a resumed session starts.
Read the skill's `references/phase-end.md` before step 1.

- [x] **1. The final whole-branch review:** Matt Pocock's two-axis `code-review` from
  `git merge-base main HEAD`, with the security checklist over Tasks 0a, 0c, 6, 8, 8a, 9 and 9a
  (secrets, permissions, network exposure, failing closed, injection, logging; failing closed read
  as "no path loses, or silently drops, a learner's reviews, decks or media, and no log of a repo
  not marked as the learner's is read or replayed"), and a line for each of the kickoff council's
  rows this phase carries (G1, G9, R1's export side, R4, R5, R7, R8, R9's replay side, R16, R22's
  persistent storage, Y11), for the Phase 1 end council's findings sent to this phase (simplicity
  2, 4–7, 10, 11; security F5; reliability 5–8; goal F2, F6), and for each Phase 2 start council
  decision this phase applies (the start council file's *Decisions*): done, and where. Then one fix
  dispatch and one scoped re-review, with a ruling on whatever is left. Each fix is its own commit.
- [x] **2. The rest of the ledger copied into the plan:** whatever
  `.superpowers/sdd/2026-11-30-flashcards-phase-2/progress.md` holds that no closing commit carries,
  under its task, before superpowers deletes its workspace.
- [x] **3. The phase-end council:** four read-only reviewers (goal fit and scenarios, reliability,
  security, simplicity) on the whole branch, the report committed first in
  `docs/superpowers/plans/2026-11-30-flashcards-phase-2-end-council.md`; each claim checked against
  the code; each finding a severity and a decision.
- [x] **4. The phase-end list worked through:** each row fixed in its own commit at its tier, or
  moved to the spec's Later with a reason. Missing docs written now: the About page's lines on what
  leaves the device (a log is read only from a repo the learner marks as theirs) and where progress
  lives until Phase 7 (on the device; saved by export); `docs/architecture.md`'s diagrams turn this
  phase's parts solid (`src/progress`, `src/store`'s unsaved reviews, cached logs and "mine"
  answers, Review, export and import) while Phase 7's stay dashed, and its interfaces match the code.
- [x] **5. The forward look:** Phases 3–7's plans rewritten to fit what was built (Phase 3's and
  Phase 5's saving to the device until Phase 7, Phase 5's `rename`/`rename-side` lines and its
  guard over `keysWithHistory`, Phase 6's reminders over `loadReviewLogs` and `buildReview` and its
  backup beside the progress file, Phase 7's listings against `mine.ts`, `reviews.ts`, Review's
  "Progress" region and the Library as built); each change named in the commit.
- [x] **6. The retro:** `docs/superpowers/plans/2026-11-30-flashcards-phase-2-retro.md`, its four
  parts, the metrics tallied from the closing commits, and the retuning rules applied to Phase 3's
  tiers.
- [x] **7. A dated `CHANGELOG.md` entry,** and the spec's status line: `Phase 2 PR open (#N)`, the
  number filled in once step 8 opens the PR.
- [x] **8. The PR:** title `chore(repo): 🤖 merge Phase 2: Spaced repetition`; the body summarises
  each task (and says which moved to Phase 7), the council's findings and the retro's link, lists
  every file the leak check couldn't scan, and ends
  `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Phase end`; the scans, then
  `gh pr create`, as the skill's *The PR* gives them. Fully vibed: merge once CI is green and the
  phase end is done, with `gh pr merge <N> --merge --match-head-commit <sha>`, never squash,
  rebase, `--admin` or `--delete-branch`.
- [ ] **9. After the merge:** the Pages URL (the spec's *Intent* gives it) serves the new build: open
  it at `#/study?mode=review` and see Review (or "Nothing to review today"), then the Library, where
  each repo entry other than this app's own has "This repo's progress is mine"; the status line's
  `merged` entry comes with Phase 3's start.

***

> **Step 1 done** (2026-12-03): the final review on both axes, the most capable model, from c49a840 (Standards: 0 Critical, 2 Important, 17 Minor; Spec: 0 Critical, 2 Important, 7 Minor; Standards M1, speed with heavy history, rated up to Important). One fix wave, 47723ad..1f859dc (9 commits, each code fix test-first): N1 for every in-app reload; the Guide names Review; downloads revoked after 40 s for iOS, with Export, a hand commit and Import added to Dan's phone check; each deck replayed once per load (the Library's count 219 → 29 ms, a queue 470 → 274 ms); the Tier 1 line extended to `resolveUrl` (R22, decided without Dan); Pages drawn solid; Review's choices failing closed; a browser test of Export then Import; Q&A rows R23–R25. One scoped re-review: all seven fixed, none regressed; N1's app-reload edge (Important) and two Minors go to step 4 (rows below).

> **Step 4 done** (2026-12-04): two fix waves on the end council's Decisions and Dan's answers (Q&A items 4–6), each reviewed on both axes with one fix round. Wave 4a (Tier 1), 88592f0..40f351f, fixes 09e36ae..bbbd5c9: GitHub reads never cached (`no-cache`); one stored reason for a log's currency with the check time distinct from the content read, `unchecked.ts` and `isImportNote` gone; the S55 rule held once; deck HTML can't pose as app controls (legacy presentational attributes, widget roles, positive `tabindex`, ARIA id references, `for`, MathML colours; folds made inert); progress files bounded; `confirmLog` writes only over the copy it read; rulings R26–R30, R20 rewritten. Its re-review: all fixed; two wrong sentences fixed as one-liners at the cap (77a03a7, 63a8db6). Wave 4b (Tier 2 and 3), 40f351f..09e36ae, fixes bbbd5c9..5a8ecc6: Review deals every deck, recipes aside (Dan's item 4, S69, R31); a deck's Import for every deck; a renamed log skipped with its name to give; Review rebuilds only on a change, counted across writers (main-thread work after the first card halved); the check time written hourly (R32); the Guide's two saving paths (Dan's item 6); S57's page test. Dan's item 5 (new cards deck by deck) changed nothing. Carried to the retro: older pasted decks whose names break the new rule no longer round-trip through a progress file (R27's cost; not data loss); `confirmLog`'s narrow case (wave 4a re-review m2); and the Minors no wave took.

> **Steps 8 and 9** (2026-12-04): PR #8 green on fadd934 and merged as 975a5f7; `main`'s run, the `pages` job included, green. The live page serves `assets/index-C14qt-yp.js`, the merge build's, with the Content Security Policy first in `<head>`. In Chromium, a profile still running Phase 1 from its service worker showed "A new version of the app is ready… Reload"; pressing Reload loaded Phase 2, with Review and Practice, over that profile's Phase 1 data (the `DB_VERSION` 2 upgrade), and the console was clean after it. Box 9 stays open for Dan's phone checks. Six Dependabot PRs (#2–#7) are open; they aren't this run's to merge.

## Phase-end list

- Minor (Task 0a re-review O1): Phase 5's `ensureInLibrary` (exact case) and Phase 6's `restoreBackup` can still add a second spelling of a repo the Library holds; route both through `sameRepo` (forward notes on both plans).
- Minor (Task 0a re-review O2): two Phase 1 entries that differ only in case share an `entryKey`; neither orphans data.
- Minor, from Phase 1's live check (step 9): the page has no `<link rel="icon">`, so browsers ask `/favicon.ico` at the origin root and get a 404; add one pointing at the app's own icon.

| Source task | Severity | File | Status |
|---|---|---|---|
| Phase 1 end council (S12; phase 1 step 5) | Minor | e2e/offline.spec.ts | open: a browser test that a full-URL image shown once is shown offline (S12's full-URL part is still unproven; no Phase 2 task touches the file) |
| Phase 2 start council, goal 13 | Minor | src/ui/library/LibraryPage.tsx | open: a corrected paste is a new deck and starts with no history; the Paste note says so, and that exporting the old deck's progress and importing it into the new one carries it over |
| Phase 2 start council, security 12 | Minor | Makefile | open: `make add` pins only the package named; the age rule for the packages it pulls in is unenforced (npm's `--before`, or a check of each new lockfile entry's publish time) |
| Phase 2 start council, goal 15; Phase 2 Q&A item 1 | Minor | (by what they find) | open: Dan's S13 check on his phones and his by-ear check of 一行字 (Phase 1's Q&A, *Waiting on Dan*); and on each phone, in the browser and in the installed app, Phase 2's save loop (the final review's spec F2): Review a deck offline, then Export its progress (and Settings' progress file), commit the deck's file by hand on GitHub, refresh the repo and see "In the repo's log", and Import a progress file; each thing they find becomes a fix here, or a Later row |
| Task 0a (standards M2, spec Minor 2) | Minor | src/github/read.test.ts, src/render/render.test.tsx, src/ui/library/LibraryPage.test.tsx | open: the wiring of rules `ref.test.ts` pins alone: `repoPathFromRawUrl` and local media refusing `%5C` and `%09`; the Add form's folder field refusing `a//b`; a first showing not reading its file again after `putMedia` |
| Task 0c (spec Minor 2) | Minor | src/render/markdown.ts | open: a deck can hand-write `hljs-*` or `x_` classes, which the allowlist keeps; harmless while no app CSS keys on them |
| Task 0c (re-review) | Minor | src/render/markdown.ts | open: the class and role filter is gated on the render-state variable `slots`, not an explicit flag |
| Task 6 (re-review; standards I1) | Minor | src/progress/log.ts | open: Excel and Google Sheets are unverified for a full-width `＝` (U+FF1D) or `＂` leading a field, which the writer leaves bare; LibreOffice evaluates neither (the re-review's control rows) |
| Task 6 (re-review) | Minor | src/progress/log.ts | open: lines at the same millisecond merge in the order of their escaped text, which the formula-sign fix changed for `"`- and white-space-led fields; replay's order is the same (a flip needs two reviews alike in all but the typed answer), and no deployed copy sorted the old way |
| Task 6 (standards M3) | Minor | src/progress/types.ts, src/progress/log.ts | open: `LogEvent.time` must be in `toISOString()` form, since `mergeLogs` dedupes and sorts on it as given; say so on the type and in `mergeLogs`' comment, or normalise there (every listed producer complies) |
| Task 6 (standards M4, F2) | Minor | src/progress/log.ts; Task 9a's src/progress/transfer.ts | partly done: Task 9's fix round (2ab25db, R17) quotes at most 40 characters and names at most 100 lines, counting the rest, and Task 9a's listing gives `LogFormatError` "and more from line N" past 100 (Task 9's close). Open: a quote shows control and format characters as they are, not escaped |
| Task 6 (standards M5) | Minor | src/progress/log.ts | open: `writeLog` never reads back what it writes, so an empty key or name, a blank prompt or a time not in `toISOString()` form writes a line `readLog` names; check `eventLine` with the reader at export, or in a round-trip test |
| Task 6 (standards M6, the rest) | Minor | src/progress/log.ts | open: a direction with an empty first shown side (`Hanzi>,Pinyin`) or a second `>` (`A>B>C`) is read; replay can match neither to a deck direction |
| Task 6 (standards M7) | Minor | src/progress/log.ts | open: a spreadsheet's trailing tabs make a `rename` or `rename-side` line with one more empty field, or a review with two, unreadable; drop trailing empty fields beyond each event's count |
| Task 6 (standards M8) | Minor | src/progress/log.ts, src/progress/types.ts | open: `Grade` is imported from `../study/types`, past the `src/study` barrel that exports it |
| Task 6 (standards M9, the rest) | Minor | src/progress/index.ts | open: its opening comment describes replay, whose log counts and import as if present |
| Task 7 (spec M2) | Minor | src/study/review.ts (Task 12), src/progress/replay.ts | open: a card added by hand in a text editor under an old key is dealt as new every day. Review looks it up by the deck's key, replay keys states by the current name only, and its grades land in the history the alias sends them to. Expose the alias (for example `currentKey(written)`) for Tasks 12 and 13's lookups, or say in the spec that such a card is dealt as new (Phase 5's editor refuses one, Q&A R11). Task 12 built `buildReview`'s lookup without it (its spec review M8), and Task 13's listing does the same lookup |
| Task 7 (spec M1) | Minor | src/progress/replay.test.ts | open: a rename from an old name moves no history (Q&A R12, written down in 6b6eb0c), and no test of its own pins it; the spec review's probes and its 4,000-log model of the rule matched the code |
| Task 7 (spec M4, the rest) | Minor | (Playwright's WebKit, or a phone) | open: S22 is proved within one engine. ts-fsrs's `Math.exp` and `Math.pow` may round differently in Safari's JavaScriptCore, by under a millisecond on `due`; check one log's schedule there once |
| Task 8 (standards F4, spec M5; Phase 1 Task 14, wave 4a concern 2) | Minor | src/store/db.ts, src/store/skipped.ts | open: `blocking()`'s unguarded `opening = null` has no effect, since `superseded` is set beside it and every later `openDb()` returns before reading `opening` (a guard like the failed open's would only match it). `InvalidStateError` in place of `SupersededError` reaches only a function that opens a second transaction after an await, now only `forgetSkipped`'s key-by-key delete (`progressDeckIds` reads in one, 1c9ac4b): map it to `SupersededError` in one helper once superseded, or keep each store function to one transaction. R4's failed open is still tested only for a synchronous throw |
| Task 8 (standards F3, spec M6) | Minor | src/store/reviews.test.ts | open: the upgrade tests seed only a deck. Seed `'settings'`, `'practice'`, `'repos'` and a `skipped:` memo in `meta` and a media record, as the review's probe did, and check each at version 2; and pin "waits, then lands": with a version-1 connection with no `blocking` handler open, `addUnsaved` hasn't settled after a tick, and after `v1.close()` it resolves and `listUnsaved` holds it |
| Task 8 (standards F5) | Minor | src/store/reviews.ts | open: `addUnsaved` takes the browser's default durability, so a power loss or OS crash can lose the last grades (a tab close or browser crash can't). `{ durability: 'strict' }` on its transaction holds them, at a disk flush per grade; or Task 13's start council decides |
| Task 8 (standards F6) | Minor | src/store/index.ts, eslint.config.js | open: `resetDb`, which deletes the whole database (now with reviews kept nowhere else), is exported from the production barrel; an ESLint `no-restricted-imports` rule allowing it only in tests and e2e helpers adds a guard |
| Task 8 (standards F7) | Minor | src/store/reviews.ts, src/store/db.ts | open: `mineKeys` and `setMine` repeat the filter that turns an unknown record into its strings (one `stringsOf`); the meta value union doesn't tie keys to values, so every reader casts (a per-key value map with typed get and put); `setMine` leaves `tx.done`'s rejection unhandled if its `get` or `put` request itself rejects (`Promise.all` with `tx.done`, or a `catch` before the first await; a quota refusal comes at commit and rejects cleanly) |
| Phase 1 Task 22, carried to Task 0a | Minor | src/store/skipped.ts | open: skipped-file memos carry no parser version, so a file a later parser accepts stays hidden until it changes |
| Phase 1 Tasks 10 and 15, carried to Task 0a | Minor | src/render/deckMedia.ts | open: `holdMedia` has no test of its own; Task 15's M4 blob-by-SHA helper; Task 15's Standards M1–M3, M5–M8, M10 and M11 that fall in `deckMedia.ts` (`task-15-review-standards.md`) |
| Phase 1 Task 22, carried to Task 0a | Minor | src/ui/library/builtin.ts | open: a bundled deck's relative media points at nothing served; no bundled deck has media yet |
| Phase 1 Task 13, carried to Task 0a | Minor | src/github/read.test.ts | open: a test that a `%2F` slashed branch passes (the real-API half is Phase 7's `make verify-github`) |
| Task 8a (standards M1, spec M9) | Minor | src/ui/library/refresh.ts, src/store/media.ts | open: the prune builds its kept set with one transaction per deck and deletes in another. A second refresh of the repo meanwhile (another entry of it, or another tab) that comes to name new media, with a card showing and keeping that file, loses the file: it is missing offline until it is shown online again (S12). Run the prune in one readwrite transaction over `decks` and `media` |
| Task 8a (standards M6) | Minor | src/ui/AppData.tsx | open: a `finishRemovals` that rejects is swallowed (`.then(listDecks, listDecks)`), with no notice and no log, so a bug there repeats at every start with its marks kept; `notify` or `console.warn` the error's name, and still list the decks |
| Task 8a (re-review N1) | Minor | src/ui/library/LibraryPage.tsx, src/store/settings.ts | open: the Library's Remove deletes against the readable entries only, so the decks and media that only an element the app can't read covers go. They are copies of GitHub's and can be fetched again; progress stays. This becomes Critical once a deck can exist only on the device: the Forward notes on Phase 5's Tasks 5 and 10 and Phase 6's Task 5 make sparing such decks a hard constraint |
| Task 8a (re-review N2) | Minor | src/ui/library/refresh.ts | open: `finishRemovals` reads the record twice (`listRemovals`, then `listRepos`), so it misses an element written between the reads or during its loop; take the marks and the listed entries from one read |
| Task 8a (re-review N3) | Minor | src/store/settings.ts, src/ui/library/LibraryPage.tsx | open: an element the app can't read blocks every finish for good, and nothing in this build can take it out (it isn't listed, so it has no Remove); a Remove the app closed during then keeps its decks, unlisted. Show such an element in the Library as "an entry this version can't read", with a Remove |
| Task 8a (re-review N4, spec M3) | Minor | src/ui/library/refresh.ts; the spec's S67 | open: decks already stored can grow past the 10 MB bound without a prompt (a stored id counts nothing), and a refresh that changes a deck reads each of the repo's stored decks, one at a time, for the prune. Record both beside S67, whose summaries would take away the second |
| Task 8a (re-review N5, standards M5) | Minor | src/ui/library/LibraryPage.tsx | open: the large report reads "This repo holds N files … so none was read yet", but N counts only the files still to read ("N more files that could be decks, X MB, weren't read"). It lives only in memory, so after a reload a too-large entry shows "No decks yet." with nothing saying why. This could go to Task 14, which edits the Library |
| Task 8a (standards M3) | Minor | src/ui/library/refresh.ts, src/store/media.ts | open: Remove's media step works per repo. With no listed entry naming the repo, `forgetRepo` deletes all of its media, including files that kept decks of the repo still name (an S43 deck outside the entry's folder, another branch's copy). Prune with the remaining decks' keys (`pruneMedia`) in place of `forgetMedia` |
| Task 8a (standards M8) | Minor | src/ui/library/LibraryPage.tsx, src/ui/library/refresh.ts | open: `refresh(ref, undefined, true)` passes a bare flag (use an options object); `refreshRepo` is about 100 lines with a mutable `changed` flag; `placesOf` writes out `Pick<LoadedDeck, 'id' \| 'repo' \| 'path'>` twice |
| Task 8a (spec M2) | Minor | src/ui/library/refresh.test.ts | open: the prune test shows no unnamed key pruned on another branch or in another spelling; add `mediaKey({ ...ref, branch: 'dev' }, 'm/gone.svg', 'g1')` and a key spelled `Learner/Moved`, both expected to be pruned |
| Task 8a (spec M8) | Minor | the spec's *Scenarios* | open: no scenario row describes the folder prompt (S67's Situation relies on "Read them all") or the media prune; a new row alters no approved scenario |
| Task 9 (standards M2, spec M3; build report concern 4) | Minor | src/progress/mine.ts | partly fixed in Task 14 (454d720): a failed read no longer ends the repo's run, and a 404 now marks that log stale and goes on, but after any other failure the later changed logs are marked stale rather than read. Still open: in `refreshLogs`, a `readText` error other than `NotFoundError` (a `StatusError` on one log, or a `FileTooLargeError` the tree's size didn't foresee) stops the rest of that repo and branch's logs for the run; reuse `refresh.ts`'s `fileOwnFailure`, moved beside `listTree`, to skip that file and name it |
| Task 9 (standards M4) | Minor | src/progress/mine.ts | open: `logCollisions` compares decks by object, so one deck given twice (two entries' `placesOf` joined) collides with itself; dedupe by id first. Colliding decks each cache the shared log, so `loadReviewLogs` gives both the whole log: Task 13 and Phase 6's reminders apply `logCollisions` |
| Task 9 (standards M5, spec M5) | Minor | src/ui/library/LibraryPage.tsx, src/progress/mine.ts | open: a refresh of a ticked repo lists the tree twice (`refreshRepo`'s, then `refreshLogs`'), and reads logs after a refresh the hourly limit stopped (`report.limited`), where it can only fail; skip it then, and later hand `refreshRepo`'s tree to `refreshLogs` |
| Task 9 (standards M6) | Minor | src/progress/mine.ts, src/ui/library/LibraryPage.tsx, docs/architecture.md | open: `refreshLogs` takes no signal, so Remove waits for each changed log read, and `changeMine`'s read isn't under `runRefresh`, so it can cache logs for decks Remove just forgot; pass the signal and check it between reads, and fix the doc's "unless Remove stopped it" |
| Task 9 (standards M7) | Minor, for Dan | src/store/reviews.ts, the Library's Remove | open: the "mine" answer outlives Remove (added again, the repo shows ticked), and it is kept by name, so an account renamed and its name reclaimed carries it over (Phase 7's write check covers that); whether Remove clears the answer is Dan's call; Phase 7 could key it by GitHub's repo id |
| Task 9 (standards M8) | Minor | src/ui/library/LibraryPage.tsx | open: a ticked log's `rename` and `rename-side` lines re-key the learner's own device reviews in replay (storage never changes, and unticking undoes it); the box's help text could say so |
| Task 9 (spec M1) | Minor | src/ui/library/LibraryPage.tsx | open: the box's help text names sign-in ("Until sign-in comes") and export before either exists, and says neither what unticked means nor that ticking someone else's repo gives their schedule; plainer words, keeping the label the tests match (or Task 14, which writes the Library's progress words) |
| Task 9 (spec M4) | Minor | src/ui/library/LibraryPage.tsx | open: a tick reads only the clicked entry's decks' logs, though the answer is per repo, so another entry of the repo waits for its own refresh or Review's start (the docs say "this entry's" since 2bc5cea); run `refreshLogs` over every entry with `sameRepo` |
| Task 9 (re-review N2) | Minor | src/progress/mine.ts, src/store/reviews.ts | open: a `refreshLogs` already past its `isMine` check when the box is unticked caches the log again after the untick's delete. Nothing counts it, since every reader asks the answer, but it stays stored until the next untick. A store write `putLogIfMine` that reads `meta`'s `mine` and puts the log in one `['meta', 'logs']` transaction closes it |
| Task 9 (re-review N3) | Minor | src/progress/mine.ts | open: a log named over 10 MB keeps the old sha, so one reverted to the copy read before (the same blob sha) stays named "over 10 MB", and Task 9a's export refuses it until the log changes or the repo is ticked again; don't skip while the record holds the `line: 0` mark |
| Task 9 (re-review N6) | Minor | src/ui/library/LibraryPage.tsx | open: `changeMine` waits for `forkOf` before `refreshLogs`, so with a branch typed the tick's log read waits for the repo request, up to the 30 s idle deadline; run the two side by side |
| Task 9 (re-review O2) | Minor | src/progress/mine.ts | open: R17 caps each log, not a ticked repo's total: a valid 10 MB log is about 277,000 events, 27 MB as JSON, read in about 0.5 s, and a repo's logs have no total cap (the rate limit allows about 59 an hour); unticking clears all of it. Within R17's price |
| Task 9 (re-review O3) | Minor | Phase 7's plan, Tasks 7 and 8 | open: once Phase 7's save deletes the unsaved records it committed, an untick drops the device's copy of those reviews; GitHub holds them, but offline they are gone until the repo is ticked again and refreshed. A line in each task's listing |
| Task 9a (re-review; standards I1, spec I2) | Important, must fix before the PR | src/progress/mine.ts (owned by Task 14) | fixed in Task 14: d9fccfb marks the later changed decks stale (P12 and P13), and 454d720 lets the loop go on after a failed read, a 404 included; Task 14's re-review confirmed both. Was: after a failed read, `refreshLogs` marks only that deck stale and rethrows, so the repo's later decks whose log the tree shows changed keep `current: true`, and their export passes for the file to commit in place (the re-review's P12 offline, P13 a 403). Moved into Task 14 at Task 9a's Tier 1 cap: its listing has the fix (`markUnread`) and the test, run in Task 9a's close's scratch clone |
| Task 9a (re-review m1) | Minor | src/progress/transfer.ts | open: a malformed `#deck` line (a BOM before it in mid-file, `#Deck`, a space for the tab, a leading space, a bare `#deck`) is read as an event line and named "not a UTC time", and the lines after it join the previous deck's section, in both imports. A line starting `#` that isn't a `#deck` and tab line should skip its section, named with `NOT_A_DECK_ID` |
| Task 9a (re-review m2) | Minor | src/github/ref.ts, src/ui/library/refresh.ts | open: `isDeckId` refuses ids the app makes for a deck at a path with a backslash or a control character (git allows both, and `refresh.ts` stores such a deck), so that deck's progress-file section is refused on import, though named; its own log still imports. Refuse such paths at refresh, or name the problem truthfully |
| Task 9a (re-review m3) | Minor | src/progress/transfer.ts | open: a progress file over 10 MB picked in a deck's Import is refused as "This log is over 10 MB"; when it has a `#deck` line, say "This progress file…" and point to Settings |
| Task 9a (re-review m4) | Minor | src/progress/mine.ts | open: a cached log from before R20 (`readAt` null) is read again though the tree lists the same sha, one request per ticked deck the first time after the update, of 60 an hour; a matching sha proves the copy current, so record `readAt` without a request |
| Task 9a (standards M1) | Minor | src/progress/transfer.ts; Task 14's import buttons | open: two imports at once each read what the deck has before either writes, so every event is added twice (replay dedupes, and since 7264bf4 the exports do); Task 14 disables Import while one runs |
| Task 9a (standards M3) | Minor, or Dan | src/progress/transfer.ts | open: an import dedupes against a ticked repo's cached log, so an event already there isn't kept on the device, and unticking (which forgets the cache) drops it from this device though the file was the learner's; dedupe against `listUnsaved` only |
| Task 9a (standards M7) | Minor | src/progress/log.ts, src/progress/mine.ts, src/progress/transfer.ts | open: "too large" is carried by `line: 0`, a number two modules share; a named constant in `log.ts` |
| Task 9a (standards M8) | Minor | Task 14's imports | open: an import can't be undone, and shows nothing before it writes; a pure `readProgressFile(text)` preview (decks, events, decks not on the device) before writing |
| Task 9a (standards M9) | Minor | Task 14's `OrphanedProgress` | open: "These decks were removed or renamed" is wrong for an imported deck never added on this device; "…removed, renamed, or not added on this device yet" |
| Task 9a (spec M7) | Minor, a ruling | src/progress/transfer.ts; the spec's *Saving before Phase 7*; Q&A R18 | open: a progress-file round trip turns a ticked repo's committed reviews into unsaved events on the other device, which then count whether or not the repo is ticked there, and survive an untick. Say so in the spec and R18's cost line, or export only unsaved events in the progress file (a ruling: it changes R8's "every deck's progress the device keeps") |
| Task 9a (fix report concern) | Minor | src/github/ref.ts, src/ui/library/LibraryPage.tsx | open: `isDeckId`'s owner and repo patterns copy `parseRepoInput`'s; give them one home in `ref.ts` |
| Task 9a (fix report concern) | Minor | src/github/ref.ts | open: a `local:` id takes any name that isn't empty, so bidi or control characters in a crafted local id aren't refused |
| Task 12 (spec M3) | Minor | the spec's *Studying and progress*, docs/architecture.md | open: the spread can put a due direction behind up to three new ones. A card with both directions due and new cards after them gives `[w01/Hanzi, n1, n2, n3, w01/English, …]`, which goal 12's ruling allows. Neither the spec's Review bullet nor `buildReview`'s line in `docs/architecture.md` says so, and no test pins either order. Say "a due direction may wait behind up to three new ones, to keep it apart from its sibling", or spread the due part and the new part separately |
| Task 12 (spec M4; build report concern 3) | Minor | src/study/review.ts, src/study/practice.ts | open: `afterGrade` puts an Again back three cards later (`requeueAgain`, index + 4), which can land next to the card's other direction. The spread runs only when the queue is built, and the spec's "a card's directions are kept apart in the queue" is unqualified. Requeue past a sibling in the next three, or qualify the spec's words |
| Phase 1 Task 20, carried to Task 12 (spec M5) | Minor, or Dan | src/ui/study (Review's card), the HSK recipe | partly done: with a composite key, Review keeps 行 xíng's and 行 háng's histories apart (Task 12's G1 test). Open: both still prompt with the same 行 under a `Hanzi>…` direction, and the spread treats them as two cards, so they can come back to back. A learner shown 行 can't tell which reading is asked. Whether a homograph's prompt needs a hint (a side that tells them apart, shown with the prompt) is a design question for Dan |
| Task 12 (standards M2) | Minor | src/study/review.ts | open: `studiable(deck)` runs for each deck in both `buildReview` and `reviewable`, and `reviewable` then computes `clashingKeys` and `clashingDirections` again. It's cheap now, but Task 13 calls both on every render. Have `studiable` return the clashing sets with the cards and directions |
| Task 12 (standards M3) | Minor | src/study/review.ts, src/study/practice.ts | open: both build the `StudyItem` literal `{ deckId, cardIndex, key, prompt, reveal }`, with no shared helper. The shapes differ (Review's direction is fixed, while Practice picks a side), so the reviewer judged a helper not yet worth it. Revisit it if a third site appears |
| Task 12 (fix round, found by the implementer) | Minor | src/ui/library/LibraryPage.tsx | open: a repeated key's flag sits on the second card ("Card 2 repeats the key … of card 1"), and the Library adds "Review leaves the card out". That says nothing of card 1, which Review leaves out too (council G1; `docs/deck-format.md` says so since 2f0aef0). Say "Review leaves out every card with this key" |
| Phase 1 wave 4a, carried to Task 8a | Minor | src/ui/study/StudyPage.tsx | open: all-deck Practice waits for the store, so a blocked upgrade (Task 8's two-tab case) leaves Study on "Loading decks…" behind the notice. Start on the bundled decks after a short wait, and restart when the store answers only if nothing was graded |
| Phase 1 Task 14, carried to Task 8a | Minor | src/store/media.ts | open: the MP3 frame-sync check also matches AAC and MP2, and only ID3 is tested |
| Phase 1 Task 19, carried to Task 8a | Minor | src/ui/study/StudyPage.test.tsx | open: the page tests don't show S08's other deck starting from its first side, or S09's Pinyin out of play and its random start |
| Phase 1 Task 22, carried to Tasks 0b and 8a | Minor | src/ui/library/refresh.ts | open: files without a deck extension aren't listed as skipped |
| Phase 1 Task 23, carried to Tasks 0b and 8a | Minor | src/ui/library/LibraryPage.tsx | open: Remove on "On this device" (`DeckList`'s `onRemove`) has no failure path |
| Phase 2 Task 12a, Spec review | Minor | src/study/typing.test.ts | open: no test reads the HSK recipe's seven glosses themselves, so a gloss added to the deck later is not covered by one |
| Phase 2 Task 12a, Standards review M1 | Minor | docs/deck-format.md | open: a Pinyin or Hanzi side listing several readings with an ASCII `;` takes any one reading as Good (R21 rules it so); say so in the Guide's recipes if a recipe lists such a side |
| Phase 2 Task 12a, Standards review M2 | Minor | src/study/typing.ts | open: the one-line `for ... of [4 forms] if (...) add` in `accepted()` is dense (a small strip helper would read better), and `new Set([expected])` is redundant when the side has no `;` (the other M2 parts were fixed in cf59d98) |
| Task 13 (standards M3) | Minor | src/ui/study/StudyPage.tsx | open: `Practice` and `Review` repeat one skeleton: the `ready`-gated `onOnlineVoices` lambda, the session key's ticked ids with `sha ?? fetchedAt`, and the section with its `ModeSwitch`. Lift a `ticksKey(ticked)` helper and one `voicesProps(ready, settings, setSettings)` |
| Task 13 (spec M3) | Minor | src/ui/study/Review.test.tsx; the spec's S57 | fixed at phase end step 4 (wave 4b, a29a868): "what Review leaves out" has page tests of its own for S57 (a deck with a clashing pair of directions: English>Hanzi alone dealt, the two named) and council R7 (two decks sharing a log, both named and left out), and S57 is built, its Proof naming both its page tests (527bbd5). Was: S57 and R7 were said on screen only through the shared list, which the G1 test proves |
| Task 13 (spec M4) | Minor | src/ui/study/Review.test.tsx, e2e/review.spec.ts | open: the S26 tests press keys in Practice and check that nothing was kept, never that Practice moved, so they would pass if the keys did nothing; "shows the first card from the device at once" never checks that it is Review. Assert "Session done" (or the tally) after the presses, and the Progress region in the goal 6 test |
| Task 13 (spec M5) | Minor | src/ui/study/StudyPage.tsx | open: `useStudyMode` keeps a stale `last` when the address names a mode, and StudyPage stays mounted across hash changes. Going from `#/study?mode=practice` to `#/study` mounts Review for a moment, and starts its reads, until `getStudyMode` answers. Set `last` beside the save (`if (keep) setLast(named)`) |
| Task 13 (spec M8) | Minor | this plan's *Review Focus* | open: it quotes three Task 13 test names that don't exist. The built ones are "shows the first card from the device at once, though GitHub never answers", "keeps the queue once a card is graded, and the log waits for the next session" and "goal 2: a repo ticked as mine has its log read and kept, so Review keeps the schedule with GitHub out of reach" |
| Task 13 (spec M11) | Minor | src/ui/study/ReviewSession.tsx; Task 14's `progressWords`; Phase 7's Task 10 | open: "Export them from the Library to save them to the repo." can read as if Export writes to GitHub; it downloads a file the learner commits. Say "Export them from the Library, then commit the file beside the deck." in all three |
| Task 13 (spec M12) | Minor | src/ui/study/useReview.ts | open: the 10 MB note under "Left out of Review" doesn't say that Review still uses the copy read before (R17); add "Review uses the copy read before." |
| Task 13 (spec M13) | Minor | src/ui/study/useReview.ts | open: a throw before `addUnsaved` (from `reviewEvent`, `directionId` or `afterGrade`) lets go of the busy flag but rejects the promise behind `void grade(…)`: an unhandled rejection, no alert, and a card that won't grade (start council reliability 9). Put the whole block before the card moves in the `try` whose `catch` sets `problem` |
| Phase 1 Task 19, carried to Task 13 | Minor | src/ui/study/SessionShell.tsx | open: autoplay's `interacted` flag resets whenever the session key changes, so after a settings change the first card's prompt speaks late. It is now held once, in `SessionShell`, for both modes |
| Phase 2 Q&A item 2, found by Task 13's spec review | Minor | docs/superpowers/plans/2026-11-30-flashcards-phase-2-qa.md | open: item 2's "Built in Phase 2's sign-in task" is stale since item 3 moved sign-in to Phase 7 |
| Task 14 (re-review N1) | Important, must fix before the PR | src/ui/progress/DeckProgress.tsx; the spec's *Saving before Phase 7*; docs/architecture.md | fixed in the final review's fix wave (c22f569) for every in-app reload; the app-reload edge is the row below |
| Final fix-wave re-review (N1 after an app reload) | Important | src/ui/progress/DeckProgress.tsx and the unchecked marks; the spec's R20 sentence (about :379); docs/architecture.md:575 | fixed in phase end step 4, wave 4a (69719ac): one stored reason with the check time, kept across an app reload |
| Final fix-wave re-review (D, E) | Minor | the Phase 3, 5 and 6 plans; the Phase 2 Q&A page | the old Tier 1 line quoted in later plans; R22's Commits cell without its SHA (2677b9b) |
| Task 14 (standards M3) | Minor | src/progress/mine.ts; Q&A R20 | open: a truncated tree that leaves a changed log out keeps the copy current, so the Export offers it silently as the file to commit; leave `current` false (marked stale, events unchanged), or say in R20 that a truncated tree is trusted. GitHub truncates only past 100,000 entries or 7 MB |
| Task 14 (standards M4) | Minor | src/ui/progress/DeckProgress.tsx | open: two tabs: when another tab marks the copy stale, this tab's line still says "Commit it as …" until a click (the Export itself warns); re-read on `visibilitychange` or `focus`, or on a `BroadcastChannel` message from `putLog` |
| Task 14 (standards M5, the rest) | Minor | src/ui/progress/DeckProgress.tsx, src/ui/settings/SettingsPage.tsx, src/ui/library/refresh.ts | open: a refusal note is the browser's text alone, with no sentence saying what wasn't kept (e.g. "Nothing was imported: this device refused to keep it (…)"), where Review's and the Library's say so; `refresh.ts` keeps two inline copies of `reasonOf`'s rule |
| Task 14 (standards M6) | Minor | src/ui/progress/DeckProgress.tsx, src/ui/progress/OrphanedProgress.tsx, src/ui/settings/SettingsPage.tsx | open: the two size refusals repeat `transfer.ts`'s sentences word for word; the TSV `Blob` is built three times (a `downloadTsv(name, text)` beside `downloadBlob`); `progressFileName` is a component module's non-component export, with a dead `?? 'progress.reviews.tsv'` (move it beside `logPath` or into `words.ts`) |
| Task 14 (standards M7) | Minor, raised to Important by the final review (spec F2) | src/ui/download.ts | fixed in the final review's fix wave: the blob URL is revoked after 40 s, as FileSaver.js waits, pinned in `download.test.ts`. Was: revoked after 1 s (as council Y11 listed), before iOS Safari's "Download?" prompt reads it. Still unverified on a phone: the phone-check row above carries it |
| Task 14 (standards M8) | Minor | src/ui/settings/SettingsPage.tsx | open: the progress file's name takes the UTC date (`toISOString().slice(0, 10)`), so in the evening west of UTC it is named for tomorrow; use the local date |
| Task 14 (standards M9) | Minor | src/ui/settings/Settings.test.tsx, src/ui/progress/DeckProgress.test.tsx | open: the store-refusal catches (Settings' Export and Import, the deck's Import refused by the store) and `estimate()` rejecting have no test; the reviewer's probes showed each works. 0a3626a tests a file the browser can't read |
| Task 14 (standards M11) | Minor | src/ui/progress/OrphanedProgress.tsx, src/progress/transfer.ts | open: Remove keeps the mine answer and the cached log, so an orphan from a ticked repo whose cached log has an unreadable line is refused for good ("Fix them in the repo and refresh first"), since no refresh reads a removed deck's log; its stale warning's "Refresh the repo" can't help either. Point to Settings' Export progress, which gets those reviews out, or export with the problems named |
| Task 14 (standards M12) | Minor | src/ui/progress/DeckProgress.tsx | open: each Export of a ticked deck lists the repo's tree, one of 60 requests an hour without a token, and exporting every deck of a repo lists it once per deck; reuse a tree listed in the last minute, or say so in the Guide |
| Task 14 (spec M4) | Minor | src/ui/library/LibraryProgress.test.tsx, src/ui/progress/DeckProgress.test.tsx | open: (a) the orphan row's "Export progress for <id>" is found, never clicked, so its file name and text aren't proved; (b) "shows nothing for a deck with no history" waits 50 ms, then checks absence: render a deck with history beside it and await that first; (d) no Library test shows the line for a copy read and now stale (DeckProgress's own test does). (c) was fixed in 454d720 |
| Task 14 (spec M5) | Minor | src/ui/library/LibraryPage.tsx | open: Remove on "On this device" doesn't ask first, though kickoff council R8 says Remove asks when a deck has reviews kept only here; the reviews stay, under "Progress for decks no longer here", but the pasted deck's text, which has no other copy, goes |
| Task 14 (spec M6) | Minor | src/ui/progress/DeckProgress.tsx | open: "in place of the one there" is wrong for a ticked repo with no log yet (a full tree lists none, so the cached sha is null); say "beside the deck" then |
| Task 14 (spec M8) | Minor | the spec (*Deck repos* or *Saving before Phase 7*) | open: no words yet for three things built: Remove's question (kickoff R8), "Progress for decks no longer here" with Export (R8), and each deck's progress line, shown only once it has history, with Export and Import behind it (goal 14) |
| Task 14 (spec M10) | Minor | src/ui/progress/words.ts, src/ui/settings/SettingsPage.tsx | open: Settings' import of a file that isn't a progress file reads "Imported 0 events for 0 decks. This isn't a progress file: …"; past the cap an import says "More than 100 lines", though the tally's last issue has the exact count |
| Task 14 (re-review N2) | Minor | src/progress/transfer.ts, src/ui/progress/words.ts | open: past the 100-problem cap the `#deck` note is miscounted or lost. One among the first 100 problems makes "100 lines couldn't be read", with no "more than"; one after 100 bad lines is folded into "And N more lines", so the skipped section is never said. Gather the `#deck` notes outside the tally, as `tooLarge` is, and append them after it. A real progress file is the app's own, so 100 bad lines are unlikely |
| Task 14 (re-review N3) | Minor | src/progress/mine.ts | fixed in phase end step 4, wave 4a (69719ac): one stored reason with the check time, kept across an app reload |
| Task 14 (re-review N4) | Minor | src/ui/progress/DeckProgress.tsx | open: when `refreshLogs` names a deck because the store refused (the mine answers, or the cache partway), the Export says "Couldn't reach GitHub", though GitHub was never asked (fails closed) |
| Task 14 (found at its close) | Minor | src/ui/library/LibraryPage.tsx | open: Remove's question counts `decksOf(ref)`, so an entry with no branch counts the reviews of decks another remaining entry also covers, which Remove spares (`forgetRepo` with the remaining entries): it can ask when none of those reviews would be left behind (fails safe) |
| Phase 1 Task 23, carried to Task 14 | Minor | src/ui/library/refreshes.ts, src/ui/library/LibraryPage.tsx | open: the skipped-files list lives at module scope since wave 4a, so it vanishes when the app reloads |
| Phase 1 Task 22 (standards M2–M11), carried to Task 14 | Minor | src/ui/library/refresh.ts, src/ui/library/messages.ts, src/ui/library/builtin.ts | open, not re-checked at Task 14's close: those findings sit in `refresh.ts`, `messages.ts` and `builtin.ts`, not `LibraryPage.tsx`, which this task touched only for the progress line, Remove's question and the orphan panel; the final review checks which still hold (`.superpowers/sdd/2026-11-30-flashcards-phase-1/task-22-review-standards.md`) |
| Phase end step 4, wave 4a spec review (M7); Q&A R28's cost | Minor | src/progress/transfer.ts, docs/deck-format.md | open: the cap on new decks is per import, and the `too-many-decks` note ends "Import the file again to add up to 1,000 more." (`docs/deck-format.md` says the same), so a hostile progress file imported again adds another 1,000 decks each time, and nothing in `src/` deletes progress (the end council's security F1). Drop the invitation (say the file names more decks than one import adds, and to check it came from this app), or bound it per file |
