# flashcards Phase 5: Deck editor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An Editor page that opens a deck from a repo the token can write to, or starts a new one, edits it in a grid or card by card with live previews and uploads, runs the checks, and saves it in one commit only if the deck is unchanged on GitHub, carrying key and side renames into the review log.

**Architecture:** Pure pieces first: the side edits in `src/format/edit.ts` (the naming rule, the checks and the read-back check stay Phase 1's `validateDeck` and `readsBack`); the rename log lines in `src/progress/rename.ts`, refused onto a name that already has history; the editor's draft (rows with ids that survive any edit, each row's key when opened, each side's original name, uploads waiting for Save) in `src/ui/editor/draft.ts`; upload naming in `src/ui/editor/media.ts`, through Phase 1's one media list. `src/ui/editor/open.ts` and `save.ts` reach GitHub only through `src/github`; until Phase 7 Save keeps the deck on the device (its renames as the deck's unsaved events) and downloads the file, and from Phase 7 it commits through Phase 7's `commitWithLogs`, which owns reading, merging and retrying the log. React screens in `src/ui/editor/` sit on top, loaded lazily at `#/editor`; unsaved edits are kept on the device and leaving asks first. No new dependency.

**Tech Stack:** TypeScript, React 19, Vite, Vitest (jsdom, fake-indexeddb; `// @vitest-environment node` where Web Crypto is needed), Playwright, ESLint, all at the versions Phase 1 pins; Phase 2's `FakeGitHub` (`src/test/fake-github.ts`, `e2e/fake-github.ts`) for every test that reaches GitHub.

**Spec:** `docs/superpowers/specs/2026-11-30-flashcards-design.md`

**Now:** Task 1: Side edits that keep the settings in step, open.

***

> **Forward (Phase 3 end):** checked against Phase 3 as built (e8ef487, phase end step 5): Tasks 1, 3, 5, 6 and 10 changed, each saying how at its head (`convertDeck` for the save's text, `putImport`'s check and R13's matching for what the editor keeps on the device, `count`, `isBuiltin`, `pages.tsx`). No task adds a package, so `make add` and its supply check don't come in.

> **Forward (Phase 2 end):** checked against `phase-2` at 45968cb (phase end step 5). What Phase 2's
> end changed for this plan, beyond the task notes below:
> - **The Tier 1 line** is AGENTS.md's current one (Global Constraints): `src/github/`, the
>   sanitising in `src/render/` and the URL rule it applies (`src/format/values.ts`'s
>   `resolveUrl`), and the Content Security Policy. No task here touches `resolveUrl` or the
>   sanitiser, so no tier changes; Task 5 stays Tier 1 for the learner's data.
> - **Names gone or changed:** `unchecked.ts` and `isImportNote` are gone (no listing here named
>   them); a cached log carries `stale: false | 'changed' | 'unreached'` with `checkedAt`
>   (`LogStale`), written by `refreshLogs` alone, and `confirmLog` writes a check only over the copy
>   it read; `refreshLogs(decks)` returns `{ unchecked: string[]; changed: string[] }`; notes are
>   `LogNote[]` (`kind`, `line`, `message`), and `LogFormatError.problems` is `LogNote[]`. No code
>   here writes or reads a cached log record directly: the editor reads history through
>   `loadReviewLogs` and keeps its rename lines as unsaved events (Task 5), never `putLog` or
>   `confirmLog`.
> - **Every GitHub read goes with `cache: 'no-cache'`** (`exchange()`, Phase 2 Q&A R29), so Task
>   5's "opened fresh from GitHub" holds without any change here.
> - **Deck ids:** a `local:` id is made only with `localDeckId` from a name `isLocalName` takes (at
>   most 1,000 characters, `safeSegments`, no control character or direction mark; R27), and a repo
>   id round-trips through a progress file only when `isDeckId` takes it. Task 3's `planNewDeck`
>   now holds a new deck's path and branch to both, so whichever id Task 5 and Task 10 keep it under
>   comes back through Settings' progress file.
> - **Review deals every deck from a repo or a paste unasked** (Dan, Phase 2 Q&A item 4;
>   `ReviewChoices { leftOut, added }`, `reviewDeckIds`): a deck the editor saves under a new id
>   joins Review on its own, and a `leftOut` or `added` entry for an id a save stops using goes
>   stale (Task 5's note).
> - **Deck HTML** drops more attributes and roles (`docs/deck-format.md`, R26): the editor's
>   previews render through Phase 1's `SideValue`, so they follow it with no change here.
> - **Downloads** go through Phase 2's `downloadBlob` (`src/ui/download.ts`, revoked after 40 s),
>   and a deck's log through `exportLog` or `<DeckProgress>` (Task 5's note), never a new helper.

> **Forward (Phase 2 start):** Dan moved all token work to a new last phase, Phase 7 (phase 2 Q&A
> item 3). Until Phase 7 the editor works without a token: it saves the deck on the device and
> downloads the file for the learner to commit by hand; committing to GitHub, the save-if-unchanged
> check and the conflict view come with Phase 7's Task 11. `signIn`, `signedIn`, `canWrite`,
> `commitFiles`, `ConflictError`, `commitWithLogs` and the test helpers `fakeToken` and `signInAs`
> are Phase 7's (its Tasks 2 to 5 and 8). `logIsMine` stays in Phase 2 without a token (a repo the
> learner ticked "This repo's progress is mine", never this app's own; Phase 7 adds write access),
> and `refreshLogs` reads only such repos' logs. Phase 2's Task 8a no longer keeps per-deck
> summaries (Phase 2 start council, simplicity 3; spec S67): `useAppData().decks` stays Phase 1's
> `LoadedDeck[]`, with every card, and there is no `DeckSummary`, `listDeckSummaries` or
> `useAppData().loadDecks`. Phase 2's Task 0 is now three tasks: 0a (`src/github/ref.ts`:
> `entryKey`, `localDeckId`, `localMediaKey`, `mediaKey` and the rest), 0b (`LoadedDeck.flagged`
> required, `src/format/values.ts`, the barrels) and 0c (deck HTML's classes); a "Phase 2's Task 0"
> below means those, and the names are unchanged. In the spec, S40 is Phase 7's, and S41, S42 and
> S43 keep their device part here and their commit part in Phase 7's Task 11. Only these notes are
> rewritten now; the full rewrite is Phase 5's start council's.

## Global Constraints

From the spec, verbatim; every task's requirements include these.

- **The editor:** "The editor opens a deck in a repo the token can write to, or starts one (format, repo, folder, file name). Two views: a grid, one row per card, for vocab; a card view with a live preview beside each side for long sides. Add, delete and reorder cards and sides; edit the settings. Media: paste a URL, or upload an image or audio file, which is committed into the deck's folder and linked by a relative path."
- **Checks:** "Checks before saving: no empty or duplicate keys; every side named in `directions` exists; the written text reads back as the same deck (*Deck files*)." And: "A key may name several sides (`#key:Hanzi,Pinyin`), joined into one key, so homographs such as 行 xíng and 行 háng are two cards".
- **Save:** "Save commits only if the deck is unchanged on GitHub since it was loaded; otherwise the app reloads it and shows both versions (Q&A 11). That view offers "Use GitHub's version" and keeps the user's text visible to copy; it has no "Keep mine" that would overwrite GitHub's version, which waits on the Later list (S62) … A key change writes a `rename` line to the review log in the same commit. Commit message: `flashcards: edit hsk1/chapter-3 (1 added, 2 changed)`."
- **Read-back:** "A value line that would read as a declared side name and a colon, or as `---`, is written with a leading backslash (`\Conditions:`, `\---`), and the reader removes it. Every path that writes a deck (export, convert, the editor) checks that the text reads back as the same deck before saving".
- **Directions and renames:** "the card's key, the direction's prompt side and its first revealed side … Revealed sides after the first can change, and sides can be added, without any card starting over; changing the first revealed side starts that direction over. Renaming a side in the editor writes a `rename-side` line (old name, new name) to the log, as a key change writes `rename`".
- **One standard layout:** "the writer is stable, so writing a deck read from its own output changes nothing; the first save of a hand-written deck may tidy its spacing or header order once."
- **The review log and merging:** "The review log sits beside its deck: `hsk1/chapter-3.txt` → `hsk1/chapter-3.reviews.tsv`." "Merging: logs merge by union, duplicates dropped, sorted by time. A commit that finds the file changed on GitHub fetches it, merges and tries again; it never overwrites." "Decks in this app's own repo (`decks/`, the recipes) are never given a committed log: their progress stays on the device."
- **Media:** "one allowlist everywhere, PNG, JPEG, GIF, WebP, SVG, MP3, M4A, Ogg and WAV, checked by content and always stored with its type. An SVG is shown from a `data:` URL in an `<img>`, never as a `blob:` document in the app's origin. Stored media is keyed by repo, branch, path and blob sha".
- **Values and URLs:** "A URL is a full `https` address or a path relative to the deck file (Q&A 5). Values are never inserted as raw HTML: Markdown is rendered, then cleaned (D3)."
- **Failure even if it works:** "a deck you can't read or fix in a text editor; review history lost without you being told; the token stored on the device, logged, or sent anywhere but `api.github.com`".
- **AGENTS.md, *This project*:** all computing in the browser; `src/github/` is the only code that makes network requests; the token lives in memory only, never in a test fixture (tests use Phase 2's `fakeToken()`); deck text is never inserted as raw HTML; Tier 1 covers any change to `src/github/`, the sanitising in `src/render/` and the URL rule it applies (`src/format/values.ts`'s `resolveUrl`), and the Content Security Policy.
- **Dependencies:** none added in this phase.

## Review Focus

The inputs the spec implies but no scenario row names, most likely to bite first; each has its test in the task that owns the code.

1. **A key renamed onto one that already has history** (a deleted card's key, an old key replay now aliases, or two cards swapping keys in one save), **or a new card added under one.** Replay would pour one history into the other; a person expects a refusal that says why. Tests: Task 2, `src/progress/rename.test.ts` ("refuses a key that already has review history…", "refuses a key another rename in the same save moves away from…", "refuses a new card under a key that has review history…"); Task 5, `src/ui/editor/save.test.ts` ("refuses renaming a key onto one that already has review history", "refuses a new card under a key that has review history").
2. **A value typed with a line that reads as a side name and a colon, or as `---`** (`Conditions: dry` inside Steps). Written raw, it would move text into another side or split the card; a person expects it back exactly as typed. Tests: Task 1, `src/format/roundtrip.test.ts` ("keeps a value line that looks like a side name, or a --- line, inside its side"); Task 10, `e2e/editor.spec.ts` (S43's `\Conditions: dry`).
3. **The review log changing on GitHub during a save, or holding lines this app can't read.** A person expects both their reviews and the rename kept, never a log rewritten without its unreadable lines, and a retry that waits rather than hammering GitHub. Tests: Task 5, `save.test.ts` ("merges into a log another device changed meanwhile…", "refuses to rewrite a log with lines it can't read…", "tries again after the branch moves, pausing 1 to 3 seconds first").
4. **An upload that isn't on the media list (a PDF, or one renamed `.png`), is empty, is over 10 MB, or was uploaded before.** A person expects the reason for a refusal, and one picture used twice to be one file. Tests: Task 4, `src/ui/editor/media.test.ts`; Task 5, `save.test.ts` ("leaves out an upload no card links to any more, and one already in the repo").
5. **Leaving the editor with unsaved edits** (a nav link, the back button, closing the tab). A person expects to be asked, and the edits back when they return. Tests: Task 8, `src/ui/router.test.tsx`, `src/store/drafts.test.ts` and `e2e/editor.spec.ts` ("council R14: leaving with unsaved edits asks first, and the edits come back").

***

### Task 1: Side edits that keep the settings in step

**Tier:** 2 · **Scenarios:** S39, S44, S56 (a renamed side carried through the settings)

> **Forward (Phase 3 end):** the Consumes line gives `readsBack`'s `fileName` parameter and the repeated-key message's clipped key, as Phase 3 built them; the tests' keys are short, so no quoted message changes.

> **Forward (Phase 1 end):** Phase 1's `src/format/roundtrip.test.ts` imports `parseDeck`, `readsBack` and `writeDeck` from `./deck` and `Deck` from `./types`, not from the barrel, so Step 1 adds only `setValue`, from `./edit`; importing the others again from `'.'` would declare them twice. `validateDeck`'s issues also carry `setting?` and `flag?: true` now; the tests here compare messages only, so none changes.

Listing run: at Phase 5's start (consumes code from Phases 1–4).

**Files:**
- Create: `src/format/edit.ts`
- Modify: `src/format/index.ts` (one export line)
- Modify: `docs/architecture.md` (the `src/format` interface block)
- Test: `src/format/edit.test.ts`, `src/format/validate.test.ts` (both new: Phase 1 tests its checks in `errors.test.ts`); `src/format/roundtrip.test.ts` (Phase 1's: two `describe` blocks added)

**Interfaces:**
- Consumes (Phase 1, `src/format`): `Card`, `Deck`, `DeckSettings`, `Direction` from `./types`; `studySides` from `./validate` (council R13: never from `./deck`); from the barrel, `validateDeck(deck: Deck): Issue[]`, `readDeck(text, fileName): ReadResult` (by extension, without checks), `parseDeck`, `writeDeck`, `readsBack(deck: Deck, format?: DeckFormat, fileName?: string): Issue[]` (`fileName` the deck's own name with its format's extension by default, since Phase 3). `DeckSettings.key` is `string[]` (council G1). `validateDeck`'s messages, which the tests quote: `Card ${n} has an empty key (${keySides}).` (the key's sides joined by ", ", clipped to 40 characters with "…" since Phase 3's Task 6), `Card ${n} repeats the key "${key}" of card ${m}.` (`key` clipped the same way since Phase 3's end, 6916f18), `The direction ${label} names ${side}, which is not a side.` (`label` clipped to 40 characters, each missing side named once, since Phase 3's Task 6), `The deck has no name.`, `The side name "${side}" can't hold : > , ; | or a tab or line break, or start with #, " or \.` Tags: `Card.tags` is the only source, `card.values` never holds the tags side, and `settings.sides` still lists it.
- Produces (`src/format`, through its barrel):

```ts
export type EditResult = { ok: true; deck: Deck } | { ok: false; reason: string };
export function sideNameProblem(deck: Deck, name: string, current?: string): string | null;
export function valueOf(settings: DeckSettings, card: Card, side: string): string;
export function setValue(deck: Deck, index: number, side: string, value: string): Deck;
export function addSide(deck: Deck, name: string): EditResult;
export function renameSide(deck: Deck, from: string, to: string): EditResult;
export function removeSide(deck: Deck, name: string): EditResult;
export function moveSide(deck: Deck, name: string, by: -1 | 1): Deck;
export function setTagsSide(deck: Deck, side: string | null): EditResult;
```

The editor's checks before saving are Phase 1's: `validateDeck` (keys, directions, the side-name rule, a blank deck name, a key on the tags side) and `readsBack` (council Y3, R6). `sideNameProblem` refuses only a name another side has, so a rename can't merge two sides while editing.

**Ruling (planning, decided without Dan):** a side added to the deck joins the reveal list of every direction that revealed all the other sides, after the first revealed side, so no direction's history moves. Cost if wrong: one checkbox to untick.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [ ] **Step 1: Write the failing tests.**

  `src/format/edit.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  addSide,
  moveSide,
  parseDeck,
  removeSide,
  renameSide,
  setTagsSide,
  setValue,
  sideNameProblem,
  valueOf,
  type Deck,
  type EditResult,
} from '.';

const VOCAB = [
  '#separator:Pipe',
  '#deck:HSK 1',
  '#key:Hanzi',
  '#directions:English>Hanzi,Pinyin; Hanzi>English,Pinyin',
  '#tags column:4',
  '#columns:English|Hanzi|Pinyin|Tags',
  'hello|你好|nǐ hǎo|greeting hsk1',
  'tea|茶|chá|drink',
  '',
].join('\n');

function vocab(): Deck {
  const result = parseDeck(VOCAB, 'hsk1.txt');
  if (!result.ok) throw new Error(result.errors.map((e) => e.message).join('; '));
  return result.deck;
}

function done(result: EditResult): Deck {
  if (!result.ok) throw new Error(result.reason);
  return result.deck;
}

describe('side names', () => {
  it("refuses only a name another side has; the rest is validateDeck's rule, at save (council Y3)", () => {
    const deck = vocab();
    expect(sideNameProblem(deck, 'Pinyin')).toBe('There is already a side named Pinyin.');
    expect(sideNameProblem(deck, 'Pinyin', 'Pinyin')).toBeNull();
    expect(sideNameProblem(deck, 'Audio clip')).toBeNull();
  });
});

describe('editing values', () => {
  it('sets a value on one card only', () => {
    const deck = setValue(vocab(), 1, 'English', 'tea (the drink)');
    expect(deck.cards[1].values.English).toBe('tea (the drink)');
    expect(deck.cards[0].values.English).toBe('hello');
  });

  it('reads and writes the tags side through card.tags', () => {
    const deck = setValue(vocab(), 0, 'Tags', 'greeting  hsk2 ');
    expect(deck.cards[0].tags).toEqual(['greeting', 'hsk2']);
    expect(deck.cards[0].values.Tags).toBeUndefined();
    expect(valueOf(deck.settings, deck.cards[0], 'Tags')).toBe('greeting hsk2');
    expect(valueOf(deck.settings, deck.cards[0], 'Hanzi')).toBe('你好');
  });
});

describe('editing sides (S56: settings follow a renamed side)', () => {
  it('renames a side in the key, the directions and every card', () => {
    const deck = done(renameSide(vocab(), 'Hanzi', 'Characters'));
    expect(deck.settings.sides).toEqual(['English', 'Characters', 'Pinyin', 'Tags']);
    expect(deck.settings.key).toEqual(['Characters']);
    expect(deck.settings.directions).toEqual([
      { prompt: 'English', reveal: ['Characters', 'Pinyin'] },
      { prompt: 'Characters', reveal: ['English', 'Pinyin'] },
    ]);
    expect(deck.cards[1].values).toEqual({ English: 'tea', Characters: '茶', Pinyin: 'chá' });
  });

  it('renames the tags side without touching card values', () => {
    const deck = done(renameSide(vocab(), 'Tags', 'Labels'));
    expect(deck.settings.tags).toBe('Labels');
    expect(deck.cards[0].tags).toEqual(['greeting', 'hsk1']);
  });

  it('refuses a rename to a name in use, with the reason', () => {
    expect(renameSide(vocab(), 'Pinyin', 'English')).toEqual({
      ok: false,
      reason: 'There is already a side named English.',
    });
  });

  it('adds an empty side, revealed by directions that revealed every other side', () => {
    const deck = done(addSide(vocab(), 'Audio'));
    expect(deck.settings.sides).toEqual(['English', 'Hanzi', 'Pinyin', 'Tags', 'Audio']);
    expect(deck.cards[0].values.Audio).toBe('');
    expect(deck.settings.directions[0].reveal).toEqual(['Hanzi', 'Pinyin', 'Audio']);
  });

  it('removes a side from every card and direction, but never the key side', () => {
    const deck = done(removeSide(vocab(), 'Pinyin'));
    expect(deck.settings.sides).toEqual(['English', 'Hanzi', 'Tags']);
    expect(deck.cards[0].values).toEqual({ English: 'hello', Hanzi: '你好' });
    expect(deck.settings.directions).toEqual([
      { prompt: 'English', reveal: ['Hanzi'] },
      { prompt: 'Hanzi', reveal: ['English'] },
    ]);
    expect(removeSide(vocab(), 'Hanzi')).toEqual({
      ok: false,
      reason: 'Hanzi is part of the key, which identifies each card. Take it out of the key first.',
    });
    expect(removeSide(deck, 'English')).toEqual({ ok: false, reason: 'A deck needs at least two sides to study.' });
  });

  it('moves a side within the column order', () => {
    expect(moveSide(vocab(), 'Pinyin', -1).settings.sides).toEqual(['English', 'Pinyin', 'Hanzi', 'Tags']);
    expect(moveSide(vocab(), 'English', -1).settings.sides).toEqual(['English', 'Hanzi', 'Pinyin', 'Tags']);
  });

  it('turns a side into the tags side and back', () => {
    const untagged = done(setTagsSide(vocab(), null));
    expect(untagged.settings.tags).toBeUndefined();
    expect(untagged.cards[0].values.Tags).toBe('greeting hsk1');
    expect(untagged.cards[0].tags).toEqual([]);
    const retagged = done(setTagsSide(untagged, 'Tags'));
    expect(retagged.cards[0].tags).toEqual(['greeting', 'hsk1']);
    expect(retagged.cards[0].values.Tags).toBeUndefined();
    expect(setTagsSide(vocab(), 'English')).toEqual({
      ok: false,
      reason: 'A direction starts from English, so it can\'t hold tags. Change that direction first.',
    });
  });
});
```

  `src/format/validate.test.ts` (S39: what the editor's Save refuses, in `validateDeck`'s words):

```ts
import { describe, expect, it } from 'vitest';
import { readDeck, setValue, validateDeck, type Deck } from '.';

const VOCAB = [
  '#separator:Pipe',
  '#key:Hanzi',
  '#directions:English>Hanzi,Pinyin',
  '#columns:English|Hanzi|Pinyin',
  'hello|你好|nǐ hǎo',
  'tea|茶|chá',
  '',
].join('\n');

function vocab(): Deck {
  const result = readDeck(VOCAB, 'hsk1.txt');
  if (!result.ok) throw new Error(result.errors.map((e) => e.message).join('; '));
  return result.deck;
}

/** What the editor's Save shows: validateDeck's messages for the deck as edited. */
const checks = (deck: Deck) => validateDeck(deck).map((issue) => issue.message);

describe('the checks before saving (S39)', () => {
  it('passes a deck with nothing wrong', () => {
    expect(checks(vocab())).toEqual([]);
  });

  it('refuses an empty key, naming the card', () => {
    expect(checks(setValue(vocab(), 1, 'Hanzi', ''))).toEqual(['Card 2 has an empty key (Hanzi).']);
  });

  it('refuses a duplicate key, naming both cards', () => {
    expect(checks(setValue(vocab(), 1, 'Hanzi', '你好'))).toEqual([
      'Card 2 repeats the key "你好" of card 1.',
    ]);
  });

  it('refuses a direction naming a side the deck lacks', () => {
    const deck = vocab();
    const broken: Deck = {
      ...deck,
      settings: { ...deck.settings, directions: [{ prompt: 'English', reveal: ['Hanzi', 'Audio'] }] },
    };
    expect(checks(broken)).toEqual(['The direction English>Hanzi,Audio names Audio, which is not a side.']);
  });

  it('refuses a deck without a name', () => {
    const deck = vocab();
    expect(checks({ ...deck, settings: { ...deck.settings, deck: '' } })).toEqual(['The deck has no name.']);
  });

  it('refuses a side name the formats cannot hold (council Y3: one rule, in validateDeck)', () => {
    const deck = vocab();
    const broken: Deck = {
      ...deck,
      settings: { ...deck.settings, sides: ['English', 'Hanzi', 'Pinyin', 'Notes: extra'] },
    };
    expect(checks(broken)).toContain(
      'The side name "Notes: extra" can\'t hold : > , ; | or a tab or line break, or start with #, " or \\.',
    );
  });
});
```

  `src/format/roundtrip.test.ts`: its imports already bring `describe`, `expect` and `it` from `vitest`, `parseDeck`, `readsBack` and `writeDeck` from `./deck`, and `type Deck` from `./types`. Add, after the `./deck` import:

```ts
import { setValue } from './edit';
```

  then append:

```ts
function readS44(text: string, fileName: string): Deck {
  const result = parseDeck(text, fileName);
  if (!result.ok) throw new Error(result.errors.map((e) => e.message).join('; '));
  return result.deck;
}

/** Line numbers where two texts of the same length differ. */
function differingLines(a: string, b: string): number[] {
  const left = a.split('\n');
  const right = b.split('\n');
  expect(right).toHaveLength(left.length);
  return left.flatMap((line, i) => (line === right[i] ? [] : [i]));
}

describe('a hand-written deck saved twice (S44)', () => {
  it('table: the first save may tidy it; the second changes only the edited line', () => {
    const handWritten = [
      '#columns:English|Hanzi|Pinyin',
      '#separator:Pipe',
      '#key:Hanzi',
      '#deck:HSK 1',
      '',
      'hello|你好|nǐ hǎo',
      'tea|茶|chá',
      'water|水|shuǐ',
      '',
    ].join('\n');
    const first = writeDeck(readS44(handWritten, 'hsk1.txt'));
    expect(writeDeck(readS44(first, 'hsk1.txt'))).toBe(first);
    const second = writeDeck(setValue(readS44(first, 'hsk1.txt'), 1, 'English', 'tea (the drink)'));
    const teaLine = first.split('\n').indexOf('tea|茶|chá');
    expect(teaLine).toBeGreaterThan(-1);
    expect(differingLines(first, second)).toEqual([teaLine]);
    expect(second.split('\n')[teaLine]).toBe('tea (the drink)|茶|chá');
  });

  it('blocks: the second save changes only the edited line of a multi-line side', () => {
    const handWritten = [
      '---',
      'sides: [Name, Conditions, Steps]',
      'deck: Named reactions',
      'key: Name',
      '---',
      'Name: Fischer esterification',
      'Conditions: acid catalyst, heat',
      '',
      'Steps:',
      '1. Protonate the carbonyl oxygen.',
      '2. The alcohol attacks the carbonyl carbon.',
      '---',
      'Name: Saponification',
      '',
      'Conditions: base, water',
      '',
      'Steps:',
      '1. Hydroxide attacks the ester carbonyl.',
      '2. The alkoxide leaves.',
      '---',
      '',
    ].join('\n');
    const first = writeDeck(readS44(handWritten, 'reactions.md'));
    expect(writeDeck(readS44(first, 'reactions.md'))).toBe(first);
    const edited = setValue(
      readS44(first, 'reactions.md'),
      0,
      'Steps',
      '1. Protonate the carbonyl oxygen.\n2. The alcohol attacks the carbonyl C.',
    );
    const second = writeDeck(edited);
    const changed = differingLines(first, second);
    expect(changed).toHaveLength(1);
    expect(second.split('\n')[changed[0]]).toBe('2. The alcohol attacks the carbonyl C.');
  });
});

describe("the editor's values read back as typed (council R6)", () => {
  it('keeps a value line that looks like a side name, or a --- line, inside its side', () => {
    const text = ['---', 'deck: Named reactions', 'sides: [Name, Conditions, Steps]', 'key: Name', '---', 'Name: Fischer esterification', '', 'Conditions: acid', '', 'Steps: protonate', '---', ''].join('\n');
    const typed = '1. Protonate.\nConditions: anhydrous\n---\n2. Attack.';
    const edited = setValue(readS44(text, 'reactions.md'), 0, 'Steps', typed);
    expect(readsBack(edited)).toEqual([]);
    expect(readS44(writeDeck(edited), 'reactions.md').cards[0].values.Steps).toBe(typed);
  });
});
```

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS="src/format/edit.test.ts src/format/validate.test.ts src/format/roundtrip.test.ts"`. Expected: FAIL. The new tests fail with `TypeError: … is not a function` (`sideNameProblem`, `setValue` don't exist yet); Phase 1's own tests in `roundtrip.test.ts` still pass.
- [ ] **Step 3: Write the code.**

  `src/format/edit.ts`:

```ts
// Edits the deck editor makes to a deck's sides and values, each keeping the settings consistent:
// a renamed side is renamed in the key, the tags setting and every direction. Which names a side
// may have is validateDeck's rule, checked when the deck is saved. Pure.
import type { Card, Deck, DeckSettings, Direction } from './types';
import { studySides } from './validate';

export type EditResult = { ok: true; deck: Deck } | { ok: false; reason: string };

const refused = (reason: string): EditResult => ({ ok: false, reason });

/** Why a side can't be named `name` here, or null: only a name another side has (council Y3). */
export function sideNameProblem(deck: Deck, name: string, current?: string): string | null {
  if (name !== current && deck.settings.sides.includes(name)) return `There is already a side named ${name}.`;
  return null;
}

/** What a side shows in the editor: the tags side reads card.tags, the others card.values. */
export function valueOf(settings: DeckSettings, card: Card, side: string): string {
  return side === settings.tags ? card.tags.join(' ') : (card.values[side] ?? '');
}

/** Sets one card's side; on the tags side, the value is split into card.tags. */
export function setValue(deck: Deck, index: number, side: string, value: string): Deck {
  const cards = deck.cards.map((card, i) => {
    if (i !== index) return card;
    if (side === deck.settings.tags) return { ...card, tags: value.split(/\s+/).filter(Boolean) };
    return { ...card, values: { ...card.values, [side]: value } };
  });
  return { ...deck, cards };
}

function study(settings: DeckSettings): string[] {
  return settings.sides.filter((side) => side !== settings.tags);
}

/** Drops directions left with nothing to reveal; none left means the default direction. */
function tidyDirections(settings: DeckSettings, directions: Direction[]): Direction[] {
  const kept = directions.filter((d) => d.reveal.length > 0);
  if (kept.length > 0) return kept;
  const [first, ...rest] = study(settings);
  return [{ prompt: first, reveal: rest }];
}

/** Adds a side at the end, empty on every card. A direction that revealed every other side keeps doing so. */
export function addSide(deck: Deck, name: string): EditResult {
  const problem = sideNameProblem(deck, name);
  if (problem) return refused(problem);
  const others = (d: Direction) => studySides(deck).filter((side) => side !== d.prompt);
  const directions = deck.settings.directions.map((d) =>
    others(d).every((side) => d.reveal.includes(side)) ? { ...d, reveal: [...d.reveal, name] } : d,
  );
  return {
    ok: true,
    deck: {
      ...deck,
      settings: { ...deck.settings, sides: [...deck.settings.sides, name], directions },
      cards: deck.cards.map((card) => ({ ...card, values: { ...card.values, [name]: '' } })),
    },
  };
}

/** Renames a side everywhere it is named: sides, key, tags, directions and every card. */
export function renameSide(deck: Deck, from: string, to: string): EditResult {
  const s = deck.settings;
  if (!s.sides.includes(from)) return refused(`There is no side named ${from}.`);
  if (from === to) return { ok: true, deck };
  const problem = sideNameProblem(deck, to, from);
  if (problem) return refused(problem);
  const swap = (side: string) => (side === from ? to : side);
  const settings: DeckSettings = {
    ...s,
    sides: s.sides.map(swap),
    key: s.key.map(swap),
    directions: s.directions.map((d) => ({ prompt: swap(d.prompt), reveal: d.reveal.map(swap) })),
  };
  if (s.tags !== undefined) settings.tags = swap(s.tags);
  const cards =
    from === s.tags
      ? deck.cards
      : deck.cards.map((card) => ({
          ...card,
          values: Object.fromEntries(Object.entries(card.values).map(([side, value]) => [swap(side), value])),
        }));
  return { ok: true, deck: { ...deck, settings, cards } };
}

/** Removes a side and its values. The key side stays; a deck keeps at least two sides to study. */
export function removeSide(deck: Deck, name: string): EditResult {
  const s = deck.settings;
  if (!s.sides.includes(name)) return refused(`There is no side named ${name}.`);
  if (s.key.includes(name)) {
    return refused(`${name} is part of the key, which identifies each card. Take it out of the key first.`);
  }
  const settings: DeckSettings = { ...s, sides: s.sides.filter((side) => side !== name) };
  if (name === s.tags) delete settings.tags;
  if (study(settings).length < 2) return refused('A deck needs at least two sides to study.');
  settings.directions = tidyDirections(
    settings,
    s.directions
      .filter((d) => d.prompt !== name)
      .map((d) => ({ ...d, reveal: d.reveal.filter((side) => side !== name) })),
  );
  const cards = deck.cards.map((card) => {
    if (name === s.tags) return { ...card, tags: [] };
    const values = { ...card.values };
    delete values[name];
    return { ...card, values };
  });
  return { ok: true, deck: { ...deck, settings, cards } };
}

/** Moves a side one place left (-1) or right (1) in the deck's column order. */
export function moveSide(deck: Deck, name: string, by: -1 | 1): Deck {
  const sides = [...deck.settings.sides];
  const from = sides.indexOf(name);
  const to = from + by;
  if (from < 0 || to < 0 || to >= sides.length) return deck;
  [sides[from], sides[to]] = [sides[to], sides[from]];
  return { ...deck, settings: { ...deck.settings, sides } };
}

/** Makes `side` the tags side (its values become each card's tags), or none with null. */
export function setTagsSide(deck: Deck, side: string | null): EditResult {
  const s = deck.settings;
  if ((s.tags ?? null) === side) return { ok: true, deck };
  if (side !== null) {
    if (!s.sides.includes(side)) return refused(`There is no side named ${side}.`);
    if (s.key.includes(side)) return refused(`${side} is part of the key, so it can't hold tags.`);
    if (s.directions.some((d) => d.prompt === side)) {
      return refused(`A direction starts from ${side}, so it can't hold tags. Change that direction first.`);
    }
  }
  const cards = deck.cards.map((card) => {
    const values = { ...card.values };
    if (s.tags !== undefined) values[s.tags] = card.tags.join(' ');
    let tags: string[] = [];
    if (side !== null) {
      tags = (values[side] ?? '').split(/\s+/).filter(Boolean);
      delete values[side];
    }
    return { ...card, values, tags };
  });
  const settings: DeckSettings = { ...s };
  if (side === null) delete settings.tags;
  else settings.tags = side;
  settings.directions = tidyDirections(
    settings,
    s.directions.map((d) => ({ ...d, reveal: d.reveal.filter((r) => r !== side) })),
  );
  return { ok: true, deck: { ...deck, settings, cards } };
}
```

  `src/format/index.ts`: add the line

```ts
export * from './edit';
```

  `docs/architecture.md`: at the end of the `ts` block under the `src/format` heading, add

```ts
// Phase 5, the editor's edits (src/format/edit.ts). Each keeps the key, the tags setting and the directions in step.
export type EditResult = { ok: true; deck: Deck } | { ok: false; reason: string };
export function setValue(deck: Deck, index: number, side: string, value: string): Deck;  // the tags side writes card.tags
export function valueOf(settings: DeckSettings, card: Card, side: string): string;        // the tags side reads card.tags
export function addSide(deck: Deck, name: string): EditResult;  // also renameSide(deck, from, to), removeSide(deck, name), setTagsSide(deck, side | null)
export function moveSide(deck: Deck, name: string, by: -1 | 1): Deck;
export function sideNameProblem(deck: Deck, name: string, current?: string): string | null; // another side's name only; the rule is validateDeck's
```

- [ ] **Step 4: Run the checks; they pass.** `make check` (the suite, the suite again under `TZ=UTC`, lint, the leak scan, the build and the browser tests). Expected: all green.
- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
feat(format): 🤖 add the editor's side edits

The deck editor (Phase 5) edits a Deck: values (the tags side through
card.tags), and sides added, renamed, removed and moved, each keeping
the key (one side or several), the tags setting and the directions in
step. Its checks are Phase 1's validateDeck and readsBack (council Y3,
R6); validate.test.ts pins the messages a refused save shows (S39), and
roundtrip.test.ts gains S44 (the second save changes only the edited
line) and R6 (a value line that looks like a side name reads back).

Failing first: <the first failure line from Step 2>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Task 1
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
git add src/format/edit.ts \
  src/format/index.ts \
  src/format/edit.test.ts \
  src/format/validate.test.ts \
  src/format/roundtrip.test.ts \
  docs/architecture.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

  Expected: the trailers show `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Task 1`.
- [ ] **Step 6: Review, look forward, close.**
  1. **Backward review.** **Tier 2:** Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from the task's base, `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, Standards and Spec in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Say at dispatch: "Tier 2: two-axis code-review, fixes for Critical and Important." Give the reviewers this task, the spec's rows for S39, S44 and S56 and the spec. Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Fixes are their own commits, `fix(editor): 🤖 …` with this task's `Plan:` trailer. Grep the docs for any name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.
  2. **Forward review.** Tasks 3 and 5 consume `setValue`, `valueOf` and the side edits; check their listings against what was built. Rewrite now, in this plan, every later listing that uses something this task changed, and name each under `Forward:`.
  3. **Docs.** `docs/architecture.md` lists the new exports (Step 3). In the spec's scenario table: S44: status `built`, Phase and task `Phase 5, Task 1`; S39 and S56: `Phase 5, Task 1` added, status `planned` until Tasks 5 and 6.
  4. **Close.** In this plan: tick this task's boxes; set **Now** to `Task 2: Renames carried into the review log, open.`; add any `> **Built differently** …` note at the task's head and its `**Ruling:**` lines; put deferred findings on the phase-end list. Then the close commit:

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
docs(plan): 🤖 close Task 1: Side edits that keep the settings in step

Drift: <how the build departed from the listing, and why; or "none">
Rulings: a new side joins directions that revealed every other side, after their first (planning)
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <the later listings rewritten, by task, and how; or "none">
Tier: 2
Rounds: <the reviews and re-reviews run>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Task 1
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
git add docs/superpowers/plans/2026-11-30-flashcards-phase-5.md docs/superpowers/specs/2026-11-30-flashcards-design.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

  5. **Ledger.** Only now add `Task 1: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) to `.superpowers/sdd/2026-11-30-flashcards-phase-5/progress.md`.
  6. **CI.** The task is closed once a run on its closing commit, or a later one on `phase-5`, is green; a red run first reopens the newest task closed before it (`docs(plan): 🤖 reopen Task N: CI red`).

***

### Task 2: Renames carried into the review log

> **Forward (Phase 2 end):** checked against `replay.ts`, `log.ts` and the `src/progress` barrel at
> 45968cb: `keysWithHistory`, `writeLog`, `replay` and `ScheduleState` are as this listing reads
> them, and R11 (a new card under a key with history refused) is still this task's `added` check.
> One rewrite: `docs/architecture.md`'s `src/progress` block now ends with Phase 7's lines, so
> Step 3 adds the rename lines before `// Phase 7 (moved from Phase 2)` rather than at the block's
> end.

> **Forward (Phase 2 start):** the `rename` and `rename-side` lines this task writes are kept on the
> device with the deck's other unsaved events when the editor saves (Task 5, on the device until
> Phase 7); they go into one commit with the deck only in Phase 7's Task 11. So S41's and S56's
> statuses can turn `built` at Task 5's save to the device, and S41's commit part stays Phase 7's.

> **Forward (Phase 2, Task 7's close):** checked against `replay.ts` as built.
> - A state carries its name: `cardKey`, `direction`, and `card.cardId` (`stateKey(key, direction)`).
>   The two tests that compared a state before and after a rename compared those too, and failed on
>   Task 7 as built though every schedule field matched (Task 7's spec review, I1). They now compare
>   the schedule with the name set aside (`schedule()`), and check the reps, so two missing states
>   can't pass.
> - `keysWithHistory` also names the old keys a rename still sends to another card.
>   `namesWithHistory` already added every renamed-away key, so it loses nothing.
> - **Ruling (Phase 2, Task 7's close, decided without Dan; Task 7's spec review, I2):** a new card
>   whose key has history is refused as a rename onto it is. `docs/architecture.md` and `replay.ts`
>   promised it, and no task built it: without it, a card added under an old key takes another
>   card's grades unseen (start council reliability 5). `renameEvents` takes the keys of the cards
>   the save adds (`added`, default none). It refuses one in `namesWithHistory(...).keys`, and one
>   another key change in the same save moves away from. Task 5 passes them (`addedKeys`), with a
>   save test. Cost if wrong: a deleted card's key can't come back as a new card, and the user picks
>   another key.

**Tier:** 2 · **Scenarios:** S41, S56 (the editor's `rename-side` line)

Listing run: at Phase 5's start (consumes code from Phases 1–4).

**Files:**
- Create: `src/progress/rename.ts`
- Modify: `src/progress/index.ts` (one export line)
- Modify: `docs/architecture.md` (the `src/progress` interface block)
- Test: `src/progress/rename.test.ts`

**Interfaces:**
- Consumes (Phase 2, `src/progress`): `LogEvent` from `./types`; `keysWithHistory(events: LogEvent[]): Set<string>` (the keys with history once every rename is applied, and the old keys a rename still sends to another) from `./replay`; from the barrel, `writeLog(events: LogEvent[]): string`, `type ScheduleState` (`{ cardKey, direction, due, card, firstReview, lastReview }`, its card's `cardId` being the state key) and `replay(events: LogEvent[], now: Date, retention: number): Map<string, ScheduleState>`, whose state key is `${cardKey}␟${directionId}` with `directionId` = `${prompt}>${reveal[0]}`, and which applies `rename` and `rename-side` in time order and keeps an old→new alias for events logged later (council G9, R9). Log columns: `rename` is `time, key, rename, newKey`; `rename-side` is `time, (empty), rename-side, from, to`; the key column holds `cardKey`, several key sides joined with " · "; times are `toISOString()`.
- Produces (`src/progress`, through its barrel):

```ts
export interface Rename { from: string; to: string }
export function namesWithHistory(events: LogEvent[]): { keys: Set<string>; sides: Set<string> };
export function renameEvents(keys: Rename[], sides: Rename[], now: Date, logged: LogEvent[], added?: string[]): { ok: true; events: LogEvent[] } | { ok: false; reason: string }; // added: the keys of the cards the save adds
```

**Ruling (planning, decided without Dan):** council R9's refusal ("the editor refuses renaming onto a key that already has history") also covers a key that an earlier rename moved away from, since replay aliases it to its new key; a key another rename in the same save moves away from (a swap or a chain); and side names, in the same three cases. One rule replaces ordering renames, so the order of one save's lines doesn't matter. Cost if wrong: a name once used is never reused by a rename; the user picks another.

**Ruling (planning, decided without Dan):** one save's rename lines are 1 ms apart, starting at the save's time, keys first. Cost if wrong: none found.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [ ] **Step 1: Write the failing test,** `src/progress/rename.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { namesWithHistory, renameEvents, replay, writeLog, type LogEvent, type ScheduleState } from '.';

const SAVED_AT = new Date('2026-11-10T09:00:00.000Z');
const NOW = new Date('2026-11-20T09:00:00.000Z');
const SEP = '␟';

/** A direction's schedule with its name set aside: a state names its key and direction, and its card its id. */
function schedule(s: ScheduleState | undefined) {
  return s && { ...s, cardKey: '', direction: '', card: { ...s.card, cardId: '' } };
}

function review(time: string, key: string, direction: string, grade: 'again' | 'good' = 'good'): LogEvent {
  return { time, key, event: 'review', direction, grade };
}

const REVIEWS: LogEvent[] = [
  review('2026-11-01T10:00:00.000Z', '茶', 'English>Hanzi,Pinyin', 'again'),
  review('2026-11-03T10:00:00.000Z', '茶', 'English>Hanzi,Pinyin'),
  review('2026-11-05T10:00:00.000Z', '茶', 'Hanzi>English,Pinyin'),
];

function events(result: ReturnType<typeof renameEvents>): LogEvent[] {
  if (!result.ok) throw new Error(result.reason);
  return result.events;
}

describe('a key change in the editor (S41)', () => {
  it('becomes one rename line', () => {
    const renames = events(renameEvents([{ from: '茶', to: '茶叶' }], [], SAVED_AT, REVIEWS));
    expect(renames).toEqual([{ time: '2026-11-10T09:00:00.000Z', key: '茶', event: 'rename', newKey: '茶叶' }]);
    expect(writeLog(renames).split('\n')).toContain('2026-11-10T09:00:00.000Z\t茶\trename\t茶叶');
  });

  it('keeps the card its history in every direction', () => {
    const before = replay(REVIEWS, NOW, 0.9);
    const renames = events(renameEvents([{ from: '茶', to: '茶叶' }], [], SAVED_AT, REVIEWS));
    const after = replay([...REVIEWS, ...renames], NOW, 0.9);
    expect(after.get(`茶叶${SEP}English>Hanzi`)?.card.reps).toBe(2);
    expect(after.get(`茶叶${SEP}Hanzi>English`)?.card.reps).toBe(1);
    expect(schedule(after.get(`茶叶${SEP}English>Hanzi`))).toEqual(schedule(before.get(`茶${SEP}English>Hanzi`)));
    expect(schedule(after.get(`茶叶${SEP}Hanzi>English`))).toEqual(schedule(before.get(`茶${SEP}Hanzi>English`)));
    expect(after.has(`茶${SEP}English>Hanzi`)).toBe(false);
  });

  it('joins a key of several sides as the log writes it', () => {
    const renames = events(renameEvents([{ from: '行 · xíng', to: '行 · xíng (walk)' }], [], SAVED_AT, []));
    expect(renames[0]).toMatchObject({ key: '行 · xíng', newKey: '行 · xíng (walk)' });
  });
});

describe('a side renamed in the editor (S56)', () => {
  it('becomes one rename-side line', () => {
    const renames = events(renameEvents([], [{ from: 'English', to: 'Meaning' }], SAVED_AT, REVIEWS));
    expect(renames).toEqual([
      { time: '2026-11-10T09:00:00.000Z', key: '', event: 'rename-side', from: 'English', to: 'Meaning' },
    ]);
    expect(writeLog(renames).split('\n')).toContain('2026-11-10T09:00:00.000Z\t\trename-side\tEnglish\tMeaning');
  });

  it('keeps the directions it prompts or first reveals their history', () => {
    const before = replay(REVIEWS, NOW, 0.9);
    const renames = events(renameEvents([], [{ from: 'English', to: 'Meaning' }], SAVED_AT, REVIEWS));
    const after = replay([...REVIEWS, ...renames], NOW, 0.9);
    expect(after.get(`茶${SEP}Meaning>Hanzi`)?.card.reps).toBe(2);
    expect(after.get(`茶${SEP}Hanzi>Meaning`)?.card.reps).toBe(1);
    expect(schedule(after.get(`茶${SEP}Meaning>Hanzi`))).toEqual(schedule(before.get(`茶${SEP}English>Hanzi`)));
    expect(schedule(after.get(`茶${SEP}Hanzi>Meaning`))).toEqual(schedule(before.get(`茶${SEP}Hanzi>English`)));
  });
});

describe('renames that would mix two histories (council R9)', () => {
  it('lists the keys and sides a log has history under, old keys of renames included', () => {
    const log: LogEvent[] = [
      ...REVIEWS,
      { time: '2026-11-06T10:00:00.000Z', key: '水', event: 'review', direction: 'English>Hanzi', grade: 'good' },
      { time: '2026-11-07T10:00:00.000Z', key: '水', event: 'rename', newKey: '水儿' },
    ];
    expect(namesWithHistory(log)).toEqual({ keys: new Set(['茶', '水儿', '水']), sides: new Set(['English', 'Hanzi']) });
  });

  it('refuses a key that already has review history, with the reason', () => {
    expect(renameEvents([{ from: '茶叶', to: '茶' }], [], SAVED_AT, REVIEWS)).toEqual({
      ok: false,
      reason: '茶叶 → 茶: the key 茶 already has review history, which this card\'s would mix with. Choose another key.',
    });
  });

  it('refuses a key another rename in the same save moves away from (a swap or a chain)', () => {
    const swap = renameEvents([{ from: 'A', to: 'B' }, { from: 'B', to: 'A' }], [], SAVED_AT, []);
    expect(swap).toEqual({
      ok: false,
      reason: "A → B: B is also changing in this save, which would mix two cards' histories. Save one change, then the other.",
    });
    expect(renameEvents([{ from: 'A', to: 'B' }, { from: 'B', to: 'C' }], [], SAVED_AT, []).ok).toBe(false);
  });

  it('refuses a side name that already has review history', () => {
    expect(renameEvents([], [{ from: 'Pinyin', to: 'English' }], SAVED_AT, REVIEWS)).toEqual({
      ok: false,
      reason: 'Pinyin → English: the side name English already has review history, which this side\'s would mix with. Choose another name.',
    });
  });

  it('ignores a rename back to the original name', () => {
    expect(events(renameEvents([{ from: 'A', to: 'A' }], [], SAVED_AT, []))).toEqual([]);
  });

  it('refuses a new card under a key that has review history, an old key a rename moved away from included (Phase 2 Task 7\'s review, I2)', () => {
    const log: LogEvent[] = [...REVIEWS, { time: '2026-11-07T10:00:00.000Z', key: '茶', event: 'rename', newKey: '茶叶' }];
    expect(renameEvents([], [], SAVED_AT, log, ['茶'])).toEqual({
      ok: false,
      reason: 'New card 茶: the key 茶 already has review history, which the new card would take over. Choose another key.',
    });
    expect(renameEvents([], [], SAVED_AT, log, ['茶叶']).ok).toBe(false);
    expect(renameEvents([{ from: '书', to: '书本' }], [], SAVED_AT, [], ['书'])).toEqual({
      ok: false,
      reason: "New card 书: the key 书 is also changing in this save, so the new card would take over that card's history. Save one change, then the other.",
    });
    expect(events(renameEvents([], [], SAVED_AT, log, ['水']))).toEqual([]);
  });
});
```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/progress/rename.test.ts`. Expected: FAIL, `TypeError: … renameEvents is not a function` (and `namesWithHistory`).
- [ ] **Step 3: Write the code.**

  `src/progress/rename.ts`:

```ts
// The editor's renames, as review-log events: a key change is a `rename` line and a side rename a
// `rename-side` line, so replay carries each card's and each direction's history across. A rename
// onto a name the log already has history under is refused (council R9), as is one onto a name
// another rename in the same save moves away from, and a new card under either kind of key, so no
// two histories ever mix. Pure.
import { keysWithHistory } from './replay';
import type { LogEvent } from './types';

export interface Rename {
  from: string;
  to: string;
}

/**
 * The names a rename may not land on: keys with history (Phase 2's keysWithHistory) and every key a
 * rename has moved away from, since replay aliases it to its new key; and every side a review was
 * prompted by or first revealed, or a side rename named.
 */
export function namesWithHistory(events: LogEvent[]): { keys: Set<string>; sides: Set<string> } {
  const keys = new Set(keysWithHistory(events));
  const sides = new Set<string>();
  for (const e of events) {
    if (e.event === 'review') {
      const [prompt, shown = ''] = e.direction.split('>');
      sides.add(prompt);
      const first = shown.split(',')[0];
      if (first) sides.add(first);
    } else if (e.event === 'rename') {
      keys.add(e.key);
    } else {
      sides.add(e.from);
      sides.add(e.to);
    }
  }
  return { keys, sides };
}

function problem(renames: Rename[], logged: Set<string>, what: 'key' | 'side'): string | null {
  for (const r of renames) {
    if (renames.some((other) => other !== r && other.from === r.to)) {
      return `${r.from} → ${r.to}: ${r.to} is also changing in this save, which would mix two ${what === 'key' ? 'cards' : 'sides'}' histories. Save one change, then the other.`;
    }
    if (logged.has(r.to)) {
      return what === 'key'
        ? `${r.from} → ${r.to}: the key ${r.to} already has review history, which this card's would mix with. Choose another key.`
        : `${r.from} → ${r.to}: the side name ${r.to} already has review history, which this side's would mix with. Choose another name.`;
    }
  }
  return null;
}

/**
 * Why a new card's key would take over another card's history, if it would: the key has history, or
 * an old key's alias sends it to another card, or another key change in this save moves it away
 * (Phase 2 Task 7's review, I2; start council reliability 5).
 */
function addedProblem(added: string[], keyMoves: Rename[], logged: Set<string>): string | null {
  for (const key of added) {
    if (keyMoves.some((r) => r.from === key)) {
      return `New card ${key}: the key ${key} is also changing in this save, so the new card would take over that card's history. Save one change, then the other.`;
    }
    if (logged.has(key)) {
      return `New card ${key}: the key ${key} already has review history, which the new card would take over. Choose another key.`;
    }
  }
  return null;
}

/**
 * The log lines for one save's renames, a millisecond apart from `now`, keys first; or the reason
 * the save is refused. `logged` is every event the deck's log already holds, here and on GitHub;
 * `added` is the keys of the cards the save adds, refused onto a key with history as a rename is.
 */
export function renameEvents(
  keys: Rename[],
  sides: Rename[],
  now: Date,
  logged: LogEvent[],
  added: string[] = [],
): { ok: true; events: LogEvent[] } | { ok: false; reason: string } {
  const keyMoves = keys.filter((r) => r.from !== r.to);
  const sideMoves = sides.filter((r) => r.from !== r.to);
  const names = namesWithHistory(logged);
  const reason =
    problem(keyMoves, names.keys, 'key') ??
    problem(sideMoves, names.sides, 'side') ??
    addedProblem(added, keyMoves, names.keys);
  if (reason !== null) return { ok: false, reason };
  const at = (i: number) => new Date(now.getTime() + i).toISOString();
  return {
    ok: true,
    events: [
      ...keyMoves.map((r, i): LogEvent => ({ time: at(i), key: r.from, event: 'rename', newKey: r.to })),
      ...sideMoves.map(
        (r, i): LogEvent => ({ time: at(keyMoves.length + i), key: '', event: 'rename-side', from: r.from, to: r.to }),
      ),
    ],
  };
}
```

  `src/progress/index.ts`: add the line

```ts
export * from './rename';
```

  `docs/architecture.md`: in the `ts` block under the `src/progress` heading, just before its `// Phase 7 (moved from Phase 2)` line, add

```ts
// Phase 5, the editor's renames (src/progress/rename.ts)
export interface Rename { from: string; to: string }
export function renameEvents(keys: Rename[], sides: Rename[], now: Date, logged: LogEvent[], added?: string[]):
  { ok: true; events: LogEvent[] } | { ok: false; reason: string };  // refused onto a name with history (council R9), and so is a new card's key (added)
export function namesWithHistory(events: LogEvent[]): { keys: Set<string>; sides: Set<string> };
```

- [ ] **Step 4: Run the checks; they pass.** `make check` (the suite, the suite again under `TZ=UTC`, lint, the leak scan, the build and the browser tests). Expected: all green.
- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
feat(progress): 🤖 write the editor's renames as log lines

A key changed in the editor becomes a rename line and a renamed side a
rename-side line, so replay carries each card's and each direction's
history across (S41, S56). A rename onto a name the log already has
history under, or onto one another rename in the same save moves away
from, is refused with the reason, since replay would mix two histories
(council R9); so is a new card under such a key (Phase 2 Task 7's
review, I2).

Failing first: <the first failure line from Step 2>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Task 2
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
git add src/progress/rename.ts \
  src/progress/index.ts \
  src/progress/rename.test.ts \
  docs/architecture.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

  Expected: the trailers show `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Task 2`.
- [ ] **Step 6: Review, look forward, close.**
  1. **Backward review.** **Tier 2:** Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from the task's base, `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, Standards and Spec in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Say at dispatch: "Tier 2: two-axis code-review, fixes for Critical and Important." Give the reviewers this task, the spec's rows for S41 and S56 and the spec. Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Fixes are their own commits, `fix(editor): 🤖 …` with this task's `Plan:` trailer. Grep the docs for any name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.
  2. **Forward review.** Tasks 3 and 5 consume `Rename` and `renameEvents`. Rewrite now, in this plan, every later listing that uses something this task changed, and name each under `Forward:`.
  3. **Docs.** `docs/architecture.md` lists the new exports (Step 3). In the spec's scenario table: S41 and S56: `Phase 5, Task 2` added; statuses stay `planned` until Task 5 commits the lines with the deck.
  4. **Close.** In this plan: tick this task's boxes; set **Now** to `Task 3: The editor's draft, open.`; add any `> **Built differently** …` note at the task's head and its `**Ruling:**` lines; put deferred findings on the phase-end list. Then the close commit:

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
docs(plan): 🤖 close Task 2: Renames carried into the review log

Drift: <how the build departed from the listing, and why; or "none">
Rulings: R9 refusal widened to old keys, same-save renames and side names (planning); rename lines 1 ms apart (planning)
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <the later listings rewritten, by task, and how; or "none">
Tier: 2
Rounds: <the reviews and re-reviews run>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Task 2
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
git add docs/superpowers/plans/2026-11-30-flashcards-phase-5.md docs/superpowers/specs/2026-11-30-flashcards-design.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

  5. **Ledger.** Only now add `Task 2: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) to `.superpowers/sdd/2026-11-30-flashcards-phase-5/progress.md`.
  6. **CI.** The task is closed once a run on its closing commit, or a later one on `phase-5`, is green; a red run first reopens the newest task closed before it (`docs(plan): 🤖 reopen Task N: CI red`).

***

### Task 3: The editor's draft

> **Forward (Phase 3 end):** `editMessage` counts with `src/format`'s `count`, Phase 3's one plural helper (its start council's simplicity 4), in place of a `plural` of its own; the words are unchanged. `hasChanges` also counts a settings change, since Task 5's save now writes through Phase 3's `convertDeck`, which gives a header-less table its header lines when its deck is renamed, a change `writeDeck`'s text alone doesn't show; one test more.

> **Forward (Phase 3, Task 0c):** Step 3's `src/ui` line for `editor/` was 373 characters, and `src/architecture.test.ts` (Phase 3's Task 0c) holds each line of the page's *Module interfaces* to 160; it is now three `//` comment lines, the same words.

> **Forward (Phase 2 end):** two rewrites.
> - **`planNewDeck` holds a new deck's path and branch to the id rules** Phase 2 built after this
>   listing was written: a repo deck id round-trips through Settings' progress file only when
>   `isDeckId` takes it (`safeSegments` path, `safeBranch` branch, a repo name other than `.` or
>   `..`; Task 9a's review, standards I5), and a `local:` id only when `isLocalName` takes its name
>   (R27: no C1 control character or direction mark, at most 1,000 characters). The old checks let
>   a DEL, a C1 control, a right-to-left override or a branch with `:` through, so a deck saved
>   under either kind of id could lose its progress on the way through a progress file. The path is
>   now checked with `isLocalName` (which holds `safeSegments` too) and the branch with
>   `safeBranch`, from `src/github`; three test lines pin it. Task 5 and Task 10 choose which id a
>   device-only deck keeps; either passes.
> - **`docs/architecture.md`'s `src/ui` section is a `ts` block** of one comment line per module
>   since Phase 2 (kickoff council Y7), not a list: Step 3 adds the editor's line inside it, as a
>   `//` comment, and says that until Phase 7 Save keeps the deck on the device and downloads it.

> **Forward (Phase 2 start):** the draft's uploads waiting for Save, and a new deck's plan, are
> saved on the device and in the download until Phase 7; the draft plans no `commitWithLogs` call
> (Phase 7's Tasks 8 and 11).

**Tier:** 2 · **Scenarios:** S38 (both views send the same edits), S41 (key changes tracked), S43 (a new deck planned), S56 (side renames tracked)

> **Forward (Phase 1 end):** `LoadedDeck.flagged` is required (Phase 2's Task 0). `loadedOf` sets it to `[]`: the deck it gives is either a preview or the deck as Save commits it, after `validateDeck` has passed with nothing flagged. The test's opened deck sets it too.

Listing run: at Phase 5's start (consumes code from Phases 1–4).

**Files:**
- Create: `src/ui/editor/draft.ts`
- Modify: `docs/architecture.md` (one line for `src/ui/editor/`, council Y7)
- Test: `src/ui/editor/draft.test.ts`

**Interfaces:**
- Consumes: Task 1's `addSide`, `moveSide`, `removeSide`, `renameSide`, `setTagsSide`, `setValue`, `valueOf`, `EditResult`; Phase 3's `count(n, noun)` ("1 card", "2 cards"); Phase 1's `cardKey` (several key sides joined with " · "), `studySides`, `validateDeck`, `writeDeck`, `parseDeck`, `newTableLayout(fileName): TableLayout` (council Y11: `'\t'` for `.tsv`, `','` for `.csv`, `'|'` otherwise) and the types (all from `src/format`); `RepoRef` (`src/github`); `LoadedDeck`, whose new `media?: Record<string, string>` maps a repo path to the blob sha the deck shows, and whose `flagged: Issue[]` Phase 2's Task 0 makes required (`src/store`); Task 2's `Rename`.
- Produces (`src/ui/editor/draft.ts`; UI-internal, so `docs/architecture.md` gets one line, not these):

```ts
export interface PendingUpload { path: string; link: string; sha: string; bytes: Uint8Array<ArrayBuffer>; type: string }
export interface Row { id: string; card: Card; original: Card | null; originalKey: string | null }
export interface Draft { target: DeckTarget; deckId: string; url: string; baseSha: string | null; baseWritten: string | null;
  media: Record<string, string>; format: DeckFormat; table?: TableLayout; settings: DeckSettings; originalSettings: DeckSettings | null;
  rows: Row[]; deleted: number; sideOrigin: Record<string, string | null>; uploads: PendingUpload[]; nextId: number }
export type EditAction = /* set-value, append-value, add-card, delete-card, move-card, add-side, rename-side, remove-side, move-side, set-tags-side, set-settings (key: string[]), add-upload */;
export function openDraft(loaded: LoadedDeck): Draft;
export function newDraft(plan: NewDeckPlan, location: DeckLocation): Draft;
export function planNewDeck(input: NewDeckInput): { ok: true; plan: NewDeckPlan } | { ok: false; reason: string };
export function applyEdit(draft: Draft, action: EditAction): DraftEdit;
export function applyEdits(draft: Draft, actions: EditAction[]): DraftEdit;
export function deckOf(draft: Draft): Deck;
export function loadedOf(draft: Draft, fetchedAt: string): LoadedDeck;
export function linkedUploads(draft: Draft): PendingUpload[];
export function summarize(draft: Draft): DraftSummary;
export function editMessage(draft: Draft): string;
export function hasChanges(draft: Draft, written?: string): boolean;
export function keyRenames(draft: Draft): Rename[];
export function sideRenames(draft: Draft): Rename[];
```

**Ruling (planning, decided without Dan):** the commit message extends the spec's example by the same pattern: the parts are `N added`, `N changed`, `N deleted`, `reordered`, `settings changed` and `N file(s) uploaded`, each only when it applies, and `layout tidied` when only the writer's tidying changed the file; a new deck is `flashcards: new deck <path without extension> (N cards)`. Cost if wrong: a reworded message.

**Ruling (planning, decided without Dan):** changing which sides make the key counts as a key change for every card (old key → new key), so histories carry over; a key with an empty side is no key, and gives no rename. Cost if wrong: one rename line per card, once.

**Ruling (planning, decided without Dan):** a link appended to a value (an upload) follows a space in a table deck and starts a new line in a block deck, so a table cell needs no quoting. Cost if wrong: none; both render the same.

**Ruling (planning, decided without Dan):** a new deck starts with one empty card and its first side as the key, and is not on GitHub until its first Save; its sides are checked by `validateDeck` before it starts. Cost if wrong: none; the first save refuses the empty key until it is filled.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [ ] **Step 1: Write the failing test,** `src/ui/editor/draft.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { parseDeck, writeDeck } from '../../format';
import type { LoadedDeck } from '../../store';
import {
  applyEdit,
  applyEdits,
  deckOf,
  editMessage,
  hasChanges,
  keyRenames,
  newDraft,
  openDraft,
  planNewDeck,
  sideRenames,
  summarize,
  type Draft,
  type EditAction,
  type NewDeckInput,
} from './draft';

const TEXT = [
  '#separator:Pipe',
  '#deck:HSK 1',
  '#key:Hanzi',
  '#columns:English|Hanzi|Pinyin',
  'hello|你好|nǐ hǎo',
  'tea|茶|chá',
  'water|水|shuǐ',
  '',
].join('\n');

function opened(): Draft {
  const result = parseDeck(TEXT, 'chapter-3.txt');
  if (!result.ok) throw new Error(result.errors.map((e) => e.message).join('; '));
  const loaded: LoadedDeck = {
    id: 'learner/decks@main:hsk1/chapter-3.txt',
    repo: { owner: 'learner', repo: 'decks', branch: 'main' },
    path: 'hsk1/chapter-3.txt',
    url: 'https://raw.githubusercontent.com/learner/decks/main/hsk1/chapter-3.txt',
    sha: 'a'.repeat(40),
    deck: result.deck,
    flagged: result.flagged,
    fetchedAt: '2026-11-30T10:00:00.000Z',
  };
  return openDraft(loaded);
}

function edited(draft: Draft, ...actions: EditAction[]): Draft {
  const result = applyEdits(draft, actions);
  if (!result.ok) throw new Error(result.reason);
  return result.draft;
}

describe('opening a deck', () => {
  it('gives each card a row id and remembers what it held', () => {
    const draft = opened();
    expect(draft.rows.map((row) => row.id)).toEqual(['r0', 'r1', 'r2']);
    expect(draft.rows[1].originalKey).toBe('茶');
    expect(draft.sideOrigin).toEqual({ English: 'English', Hanzi: 'Hanzi', Pinyin: 'Pinyin' });
    expect(hasChanges(draft)).toBe(false);
  });
});

describe('editing cards (S38: both views send these same edits)', () => {
  it('changes a value by row id, whatever the row order', () => {
    const draft = edited(opened(), { type: 'move-card', row: 'r1', by: -1 }, { type: 'set-value', row: 'r1', side: 'English', value: 'green tea' });
    expect(draft.rows.map((row) => row.id)).toEqual(['r1', 'r0', 'r2']);
    expect(deckOf(draft).cards[0].values.English).toBe('green tea');
  });

  it('appends to a value: after a space in a table deck, on a new line in a block deck', () => {
    const table = edited(opened(), { type: 'append-value', row: 'r0', side: 'English', text: '![wave](media/wave-12345678.png)' });
    expect(table.rows[0].card.values.English).toBe('hello ![wave](media/wave-12345678.png)');
    const blocks = edited({ ...opened(), format: 'blocks' }, { type: 'append-value', row: 'r0', side: 'English', text: '[sound:media/hi-12345678.mp3]' });
    expect(blocks.rows[0].card.values.English).toBe('hello\n[sound:media/hi-12345678.mp3]');
  });

  it('adds a card after another, empty on every side', () => {
    const draft = edited(opened(), { type: 'add-card', after: 'r0' });
    expect(draft.rows.map((row) => row.id)).toEqual(['r0', 'r3', 'r1', 'r2']);
    expect(draft.rows[1].card).toEqual({ values: { English: '', Hanzi: '', Pinyin: '' }, tags: [] });
  });

  it('counts what changed, for the commit message', () => {
    const draft = edited(
      opened(),
      { type: 'add-card' },
      { type: 'set-value', row: 'r3', side: 'Hanzi', value: '书' },
      { type: 'set-value', row: 'r0', side: 'Pinyin', value: 'nǐ hǎo!' },
      { type: 'set-value', row: 'r1', side: 'English', value: 'green tea' },
    );
    expect(summarize(draft)).toEqual({ added: 1, changed: 2, deleted: 0, reordered: false, settings: false, uploads: 0 });
    expect(editMessage(draft)).toBe('flashcards: edit hsk1/chapter-3 (1 added, 2 changed)');
  });

  it('names deletions, reordering and settings in the message', () => {
    const draft = edited(
      opened(),
      { type: 'delete-card', row: 'r2' },
      { type: 'move-card', row: 'r1', by: -1 },
      { type: 'set-settings', patch: { tts: 'zh-CN' } },
    );
    expect(editMessage(draft)).toBe('flashcards: edit hsk1/chapter-3 (1 deleted, reordered, settings changed)');
  });

  it('does not count a value typed and typed back', () => {
    const draft = edited(
      opened(),
      { type: 'set-value', row: 'r0', side: 'English', value: 'hi' },
      { type: 'set-value', row: 'r0', side: 'English', value: 'hello' },
    );
    expect(hasChanges(draft)).toBe(false);
  });

  it("counts a new deck name as a change, though a table read without header lines doesn't write it", () => {
    const plain = parseDeck('English,Hanzi\nhello,你好\n', 'plain.csv');
    if (!plain.ok) throw new Error(plain.errors.map((e) => e.message).join('; '));
    const draft = openDraft({
      id: 'learner/decks@main:plain.csv',
      repo: { owner: 'learner', repo: 'decks', branch: 'main' },
      path: 'plain.csv',
      url: 'https://raw.githubusercontent.com/learner/decks/main/plain.csv',
      sha: 'b'.repeat(40),
      deck: plain.deck,
      flagged: plain.flagged,
      fetchedAt: '2026-11-30T10:00:00.000Z',
    });
    const renamed = edited(draft, { type: 'set-settings', patch: { deck: 'Plain words' } });
    expect(writeDeck(deckOf(renamed))).toBe(writeDeck(deckOf(draft)));
    expect(hasChanges(renamed)).toBe(true);
  });

  it('refuses an edit to a card that is gone', () => {
    expect(applyEdit(opened(), { type: 'set-value', row: 'r9', side: 'English', value: 'x' })).toEqual({
      ok: false,
      reason: 'That card is no longer in the deck.',
    });
  });
});

describe('renames for the review log (S41, S56)', () => {
  it('lists each card whose key changed, old to new', () => {
    const draft = edited(opened(), { type: 'set-value', row: 'r1', side: 'Hanzi', value: '茶叶' }, { type: 'add-card' }, { type: 'set-value', row: 'r3', side: 'Hanzi', value: '书' });
    expect(keyRenames(draft)).toEqual([{ from: '茶', to: '茶叶' }]);
  });

  it('lists every key when the key side itself changes', () => {
    const draft = edited(opened(), { type: 'set-settings', patch: { key: ['English'] } });
    expect(keyRenames(draft)).toEqual([
      { from: '你好', to: 'hello' },
      { from: '茶', to: 'tea' },
      { from: '水', to: 'water' },
    ]);
  });

  it('joins a key of several sides, and renames it when any of them changes (council G1)', () => {
    const draft = edited(
      opened(),
      { type: 'set-settings', patch: { key: ['Hanzi', 'Pinyin'] } },
      { type: 'set-value', row: 'r1', side: 'Pinyin', value: 'chá!' },
    );
    expect(keyRenames(draft)).toEqual([
      { from: '你好', to: '你好 · nǐ hǎo' },
      { from: '茶', to: '茶 · chá!' },
      { from: '水', to: '水 · shuǐ' },
    ]);
  });

  it('follows a side through several renames to one net rename', () => {
    const draft = edited(
      opened(),
      { type: 'rename-side', from: 'English', to: 'Gloss' },
      { type: 'rename-side', from: 'Gloss', to: 'Meaning' },
      { type: 'add-side', name: 'Audio' },
    );
    expect(sideRenames(draft)).toEqual([{ from: 'English', to: 'Meaning' }]);
    expect(summarize(draft).changed).toBe(0);
    expect(summarize(draft).settings).toBe(true);
  });

  it('refuses a side rename onto another side, with the reason', () => {
    expect(applyEdit(opened(), { type: 'rename-side', from: 'English', to: 'Pinyin' })).toEqual({
      ok: false,
      reason: 'There is already a side named Pinyin.',
    });
  });
});

describe('starting a new deck (S43)', () => {
  const input: NewDeckInput = {
    format: 'table',
    repo: 'learner/decks',
    branch: '',
    folder: '/hsk1/',
    fileName: 'chapter-4',
    sides: 'English, Hanzi, Pinyin',
  };

  it('plans the path, the extension and the sides', () => {
    expect(planNewDeck(input)).toEqual({
      ok: true,
      plan: {
        repo: { owner: 'learner', repo: 'decks' },
        path: 'hsk1/chapter-4.txt',
        format: 'table',
        sides: ['English', 'Hanzi', 'Pinyin'],
        deck: 'chapter-4',
      },
    });
    const blocks = planNewDeck({ ...input, format: 'blocks', branch: 'drafts', folder: '' });
    expect(blocks.ok && blocks.plan.path).toBe('chapter-4.md');
    expect(blocks.ok && blocks.plan.repo).toEqual({ owner: 'learner', repo: 'decks', branch: 'drafts' });
  });

  it('refuses what would make a bad file, with the reason', () => {
    expect(planNewDeck({ ...input, repo: 'decks' })).toEqual({
      ok: false,
      reason: 'Write the repo as owner/name, for example learner/flashcards-chinese.',
    });
    expect(planNewDeck({ ...input, folder: 'hsk1/../x' }).ok).toBe(false);
    expect(planNewDeck({ ...input, fileName: 'chapter-4.reviews.tsv' })).toEqual({
      ok: false,
      reason: 'Names ending in .reviews.tsv are review logs. Choose another name.',
    });
    expect(planNewDeck({ ...input, format: 'blocks', fileName: 'chapter-4.txt' })).toEqual({
      ok: false,
      reason: 'A block deck is a .md file.',
    });
    expect(planNewDeck({ ...input, sides: 'English' })).toEqual({
      ok: false,
      reason: 'A deck needs at least two sides, separated by commas.',
    });
    expect(planNewDeck({ ...input, sides: 'English, English' })).toEqual({
      ok: false,
      reason: 'There is already a side named English.',
    });
    expect(planNewDeck({ ...input, sides: 'English, Notes: extra' })).toEqual({
      ok: false,
      reason: 'The side name "Notes: extra" can\'t hold : > , ; | or a tab or line break, or start with #, " or \\.',
    });
  });

  it('refuses a path or branch whose deck id a progress file would refuse (Phase 2: isDeckId, isLocalName)', () => {
    expect(planNewDeck({ ...input, folder: 'hsk1\u007f' })).toEqual({
      ok: false,
      reason: "The folder and file name can't hold a control character or a mark that turns the text's direction, or run past 1,000 characters.",
    });
    expect(planNewDeck({ ...input, fileName: `chapter${String.fromCodePoint(0x202e)}4` }).ok).toBe(false); // a right-to-left override
    expect(planNewDeck({ ...input, branch: 'drafts:old' })).toEqual({ ok: false, reason: 'The branch is a name like main or drafts.' });
    expect(planNewDeck({ ...input, repo: 'learner/..' }).ok).toBe(false);
  });

  it('starts a draft with one empty card, not on GitHub yet', () => {
    const planned = planNewDeck(input);
    if (!planned.ok) throw new Error(planned.reason);
    const draft = newDraft(planned.plan, {
      id: 'learner/decks@main:hsk1/chapter-4.txt',
      url: 'https://raw.githubusercontent.com/learner/decks/main/hsk1/chapter-4.txt',
      branch: 'main',
    });
    expect(draft.baseSha).toBeNull();
    expect(draft.target).toEqual({ repo: { owner: 'learner', repo: 'decks', branch: 'main' }, path: 'hsk1/chapter-4.txt' });
    expect(draft.table).toEqual({ separator: '|', html: false, headerLines: true });
    expect(draft.settings).toEqual({
      deck: 'chapter-4',
      sides: ['English', 'Hanzi', 'Pinyin'],
      key: ['English'],
      directions: [{ prompt: 'English', reveal: ['Hanzi', 'Pinyin'] }],
    });
    expect(hasChanges(draft)).toBe(true);
    const filled = edited(draft, { type: 'set-value', row: 'r0', side: 'English', value: 'book' });
    expect(editMessage(filled)).toBe('flashcards: new deck hsk1/chapter-4 (1 card)');
    expect(writeDeck(deckOf(filled))).toContain('book||');
  });
});
```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/ui/editor/draft.test.ts`. Expected: FAIL, `Failed to resolve import "./draft"`.
- [ ] **Step 3: Write the code.**

  `src/ui/editor/draft.ts`:

```ts
// The deck being edited: its cards as rows with ids that survive any edit, what each row held
// when the deck was opened, and where each side's name came from, so a save can count its changes
// and write the key and side renames to the review log. Pure: no React, no network.
import {
  addSide,
  cardKey,
  count,
  moveSide,
  newTableLayout,
  removeSide,
  renameSide,
  setTagsSide,
  setValue,
  studySides,
  validateDeck,
  valueOf,
  writeDeck,
  type Card,
  type Deck,
  type DeckFormat,
  type DeckSettings,
  type Direction,
  type EditResult,
  type TableLayout,
} from '../../format';
import { isLocalName, safeBranch, type RepoRef } from '../../github';
import type { Rename } from '../../progress';
import type { LoadedDeck } from '../../store';

/** A file chosen for upload, committed with the deck on the next save. */
export interface PendingUpload {
  path: string; // in the repo: "hsk1/media/tea-ce013625.png"
  link: string; // from the deck file: "media/tea-ce013625.png"
  sha: string; // the content's git blob sha
  bytes: Uint8Array<ArrayBuffer>;
  type: string; // its MIME type
}

export interface Row {
  id: string; // "r0", "r1", … in the order the deck was opened; added cards continue the count
  card: Card;
  original: Card | null; // as opened; null for a card added since
  originalKey: string | null;
}

export interface DeckTarget {
  repo: RepoRef; // branch always set
  path: string;
}

export interface Draft {
  target: DeckTarget;
  deckId: string;
  url: string; // LoadedDeck.url: relative media resolve against it
  baseSha: string | null; // the deck file's blob sha when opened; null when it isn't on GitHub yet
  baseWritten: string | null; // the deck as opened, written out; a save that matches it has nothing to do
  media: Record<string, string>; // LoadedDeck.media: repo path → blob sha of the media the deck shows
  format: DeckFormat;
  table?: TableLayout;
  settings: DeckSettings;
  originalSettings: DeckSettings | null;
  rows: Row[];
  deleted: number; // cards deleted that were there when opened
  sideOrigin: Record<string, string | null>; // each side's name when opened; null for a side added since
  uploads: PendingUpload[];
  nextId: number;
}

export interface SettingsPatch {
  deck?: string;
  key?: string[];
  tts?: string;
  directions?: Direction[];
}

export type EditAction =
  | { type: 'set-value'; row: string; side: string; value: string }
  | { type: 'append-value'; row: string; side: string; text: string }
  | { type: 'add-card'; after?: string }
  | { type: 'delete-card'; row: string }
  | { type: 'move-card'; row: string; by: -1 | 1 }
  | { type: 'add-side'; name: string }
  | { type: 'rename-side'; from: string; to: string }
  | { type: 'remove-side'; name: string }
  | { type: 'move-side'; name: string; by: -1 | 1 }
  | { type: 'set-tags-side'; side: string | null }
  | { type: 'set-settings'; patch: SettingsPatch }
  | { type: 'add-upload'; upload: PendingUpload };

export type DraftEdit = { ok: true; draft: Draft } | { ok: false; reason: string };

export interface DraftSummary {
  added: number;
  changed: number;
  deleted: number;
  reordered: boolean;
  settings: boolean;
  uploads: number;
}

export interface DeckLocation {
  id: string;
  url: string;
  branch: string;
}

export interface NewDeckInput {
  format: DeckFormat;
  repo: string; // "owner/name"
  branch: string; // "" for the default branch
  folder: string;
  fileName: string;
  sides: string; // comma-separated
}

export interface NewDeckPlan {
  repo: RepoRef;
  path: string;
  format: DeckFormat;
  sides: string[];
  deck: string;
}

export function deckOf(draft: Draft): Deck {
  const deck: Deck = { format: draft.format, settings: draft.settings, cards: draft.rows.map((row) => row.card) };
  if (draft.table) deck.table = draft.table;
  return deck;
}

/** The draft as a deck to show or to keep. Nothing is flagged: a preview has no flags of its own,
 * and Save keeps a deck only once validateDeck has found nothing, flags included. */
export function loadedOf(draft: Draft, fetchedAt: string): LoadedDeck {
  return {
    id: draft.deckId,
    repo: draft.target.repo,
    path: draft.target.path,
    url: draft.url,
    sha: draft.baseSha,
    deck: deckOf(draft),
    flagged: [],
    fetchedAt,
    media: draft.media,
  };
}

export function openDraft(loaded: LoadedDeck): Draft {
  if (loaded.repo === null) throw new Error('Only a deck in a GitHub repo can be edited here.');
  const { deck } = loaded;
  return {
    target: { repo: loaded.repo, path: loaded.path },
    deckId: loaded.id,
    url: loaded.url,
    baseSha: loaded.sha,
    baseWritten: writeDeck(deck),
    media: loaded.media ?? {},
    format: deck.format,
    ...(deck.table ? { table: deck.table } : {}),
    settings: deck.settings,
    originalSettings: deck.settings,
    rows: deck.cards.map((card, i) => ({ id: `r${i}`, card, original: card, originalKey: keyOf(deck, card) })),
    deleted: 0,
    sideOrigin: Object.fromEntries(deck.settings.sides.map((side) => [side, side])),
    uploads: [],
    nextId: deck.cards.length,
  };
}

export function newDraft(plan: NewDeckPlan, location: DeckLocation): Draft {
  const [first, ...rest] = plan.sides;
  const draft: Draft = {
    target: { repo: { owner: plan.repo.owner, repo: plan.repo.repo, branch: location.branch }, path: plan.path },
    deckId: location.id,
    url: location.url,
    baseSha: null,
    baseWritten: null,
    media: {},
    format: plan.format,
    settings: { deck: plan.deck, sides: plan.sides, key: [first], directions: [{ prompt: first, reveal: rest }] },
    originalSettings: null,
    rows: [{ id: 'r0', card: { values: Object.fromEntries(plan.sides.map((side) => [side, ''])), tags: [] }, original: null, originalKey: null }],
    deleted: 0,
    sideOrigin: Object.fromEntries(plan.sides.map((side) => [side, null])),
    uploads: [],
    nextId: 1,
  };
  if (plan.format === 'table') draft.table = newTableLayout(plan.path);
  return draft;
}

const REPO = /^([A-Za-z0-9][A-Za-z0-9-]{0,38})\/([A-Za-z0-9._-]{1,100})$/;
const UNSAFE_PATH = /[\\:*?"<>|\u0000-\u001f]/;

/** Checks the new-deck form and turns it into a path and settings, or says what to fix. */
export function planNewDeck(input: NewDeckInput): { ok: true; plan: NewDeckPlan } | { ok: false; reason: string } {
  const refused = (reason: string) => ({ ok: false as const, reason });
  const repo = REPO.exec(input.repo.trim());
  if (!repo || repo[2] === '.' || repo[2] === '..') return refused('Write the repo as owner/name, for example learner/flashcards-chinese.');
  const folder = input.folder.trim().replace(/^\/+|\/+$/g, '');
  if (folder !== '' && (UNSAFE_PATH.test(folder) || folder.split('/').some((part) => part === '' || part === '.' || part === '..'))) {
    return refused('The folder is a path inside the repo, like hsk1 or chinese/hsk1.');
  }
  let fileName = input.fileName.trim();
  if (fileName === '' || fileName.includes('/') || fileName.startsWith('.') || UNSAFE_PATH.test(fileName)) {
    return refused('The file name is a name only, like chapter-3; put folders in Folder.');
  }
  if (/\.reviews\.tsv$/i.test(fileName)) return refused('Names ending in .reviews.tsv are review logs. Choose another name.');
  if (!/\.(md|txt|tsv|csv)$/i.test(fileName)) fileName += input.format === 'blocks' ? '.md' : '.txt';
  const isMarkdown = /\.md$/i.test(fileName);
  if (input.format === 'blocks' && !isMarkdown) return refused('A block deck is a .md file.');
  if (input.format === 'table' && isMarkdown) return refused('A table deck is a .txt, .tsv or .csv file.');
  const path = folder === '' ? fileName : `${folder}/${fileName}`;
  // The id a save keeps the deck under, its repo's or localDeckId's, must come back through a progress
  // file: isDeckId takes a repo id's path by safeSegments and its branch by safeBranch, and a local id's
  // name by isLocalName, which holds safeSegments too (Phase 2 Q&A R27).
  if (!isLocalName(path)) {
    return refused("The folder and file name can't hold a control character or a mark that turns the text's direction, or run past 1,000 characters.");
  }
  const branch = input.branch.trim();
  if (branch !== '' && !safeBranch(branch)) return refused('The branch is a name like main or drafts.');
  const sides = input.sides.split(',').map((side) => side.trim()).filter((side) => side !== '');
  if (sides.length < 2) return refused('A deck needs at least two sides, separated by commas.');
  const duplicate = sides.find((side, i) => sides.indexOf(side) !== i);
  if (duplicate !== undefined) return refused(`There is already a side named ${duplicate}.`);
  const [first, ...rest] = sides;
  const deck = fileName.replace(/\.[^.]+$/, '');
  const probe: Deck = {
    format: input.format,
    settings: { deck, sides, key: [first], directions: [{ prompt: first, reveal: rest }] },
    cards: [],
    ...(input.format === 'table' ? { table: newTableLayout(path) } : {}),
  };
  const issues = validateDeck(probe);
  if (issues.length > 0) return refused(issues[0].message);
  return {
    ok: true,
    plan: {
      repo: { owner: repo[1], repo: repo[2], ...(branch ? { branch } : {}) },
      path,
      format: input.format,
      sides,
      deck,
    },
  };
}

const GONE: DraftEdit = { ok: false, reason: 'That card is no longer in the deck.' };

function rowIndex(draft: Draft, id: string): number {
  return draft.rows.findIndex((row) => row.id === id);
}

/** Takes a deck back from an edit in src/format: its settings, and each row's card in place. */
function withDeck(draft: Draft, deck: Deck): Draft {
  return { ...draft, settings: deck.settings, rows: draft.rows.map((row, i) => ({ ...row, card: deck.cards[i] })) };
}

function sideEdit(draft: Draft, result: EditResult, origin: (o: Draft['sideOrigin']) => Draft['sideOrigin']): DraftEdit {
  if (!result.ok) return result;
  return { ok: true, draft: { ...withDeck(draft, result.deck), sideOrigin: origin(draft.sideOrigin) } };
}

function without(origin: Draft['sideOrigin'], side: string): Draft['sideOrigin'] {
  const next = { ...origin };
  delete next[side];
  return next;
}

function patched(settings: DeckSettings, patch: SettingsPatch): DeckSettings {
  const next: DeckSettings = { ...settings };
  if (patch.deck !== undefined) next.deck = patch.deck;
  if (patch.key !== undefined) next.key = patch.key;
  if (patch.directions !== undefined) next.directions = patch.directions;
  if (patch.tts !== undefined) {
    const tts = patch.tts.trim();
    if (tts === '') delete next.tts;
    else next.tts = tts;
  }
  return next;
}

export function applyEdit(draft: Draft, action: EditAction): DraftEdit {
  switch (action.type) {
    case 'set-value':
    case 'append-value': {
      const index = rowIndex(draft, action.row);
      if (index < 0) return GONE;
      // An appended link goes on a new line in a block deck and after a space in a table deck,
      // where a line break would need a quoted cell.
      const current = valueOf(draft.settings, draft.rows[index].card, action.side);
      const joiner = draft.format === 'blocks' ? '\n' : ' ';
      const value =
        action.type === 'set-value' ? action.value : current === '' ? action.text : `${current}${joiner}${action.text}`;
      return { ok: true, draft: withDeck(draft, setValue(deckOf(draft), index, action.side, value)) };
    }
    case 'add-card': {
      const at = action.after === undefined ? draft.rows.length : rowIndex(draft, action.after) + 1;
      if (at === 0 && action.after !== undefined) return GONE;
      const card: Card = { values: Object.fromEntries(studySides(deckOf(draft)).map((side) => [side, ''])), tags: [] };
      const row: Row = { id: `r${draft.nextId}`, card, original: null, originalKey: null };
      return {
        ok: true,
        draft: { ...draft, rows: [...draft.rows.slice(0, at), row, ...draft.rows.slice(at)], nextId: draft.nextId + 1 },
      };
    }
    case 'delete-card': {
      const index = rowIndex(draft, action.row);
      if (index < 0) return GONE;
      const wasThere = draft.rows[index].original !== null;
      return {
        ok: true,
        draft: { ...draft, rows: draft.rows.filter((_, i) => i !== index), deleted: draft.deleted + (wasThere ? 1 : 0) },
      };
    }
    case 'move-card': {
      const index = rowIndex(draft, action.row);
      const to = index + action.by;
      if (index < 0 || to < 0 || to >= draft.rows.length) return { ok: true, draft };
      const rows = [...draft.rows];
      [rows[index], rows[to]] = [rows[to], rows[index]];
      return { ok: true, draft: { ...draft, rows } };
    }
    case 'add-side':
      return sideEdit(draft, addSide(deckOf(draft), action.name), (o) => ({ ...o, [action.name]: null }));
    case 'rename-side':
      return sideEdit(draft, renameSide(deckOf(draft), action.from, action.to), (o) =>
        action.from === action.to ? o : { ...without(o, action.from), [action.to]: o[action.from] ?? null },
      );
    case 'remove-side':
      return sideEdit(draft, removeSide(deckOf(draft), action.name), (o) => without(o, action.name));
    case 'move-side':
      return { ok: true, draft: withDeck(draft, moveSide(deckOf(draft), action.name, action.by)) };
    case 'set-tags-side':
      return sideEdit(draft, setTagsSide(deckOf(draft), action.side), (o) => o);
    case 'set-settings':
      return { ok: true, draft: { ...draft, settings: patched(draft.settings, action.patch) } };
    case 'add-upload': {
      if (draft.uploads.some((upload) => upload.path === action.upload.path)) return { ok: true, draft };
      return { ok: true, draft: { ...draft, uploads: [...draft.uploads, action.upload] } };
    }
  }
}

/** Applies several edits in order; the first refusal stops them all. */
export function applyEdits(draft: Draft, actions: EditAction[]): DraftEdit {
  let next = draft;
  for (const action of actions) {
    const result = applyEdit(next, action);
    if (!result.ok) return result;
    next = result.draft;
  }
  return { ok: true, draft: next };
}

/** Uploads some card still links to; one whose link was deleted is not committed. */
export function linkedUploads(draft: Draft): PendingUpload[] {
  return draft.uploads.filter((upload) =>
    draft.rows.some((row) => Object.values(row.card.values).some((value) => value.includes(upload.link))),
  );
}

function rowChanged(draft: Draft, row: Row): boolean {
  const before = draft.originalSettings;
  const original = row.original;
  if (original === null || before === null) return false;
  return draft.settings.sides.some((side) => {
    const origin = draft.sideOrigin[side] ?? null;
    const was = origin === null ? '' : valueOf(before, original, origin);
    return valueOf(draft.settings, row.card, side) !== was;
  });
}

function sameSettings(a: DeckSettings, b: DeckSettings): boolean {
  const shape = (s: DeckSettings) =>
    JSON.stringify([s.deck, s.sides, s.key, s.tts ?? '', s.tags ?? '', s.directions.map((d) => [d.prompt, d.reveal])]);
  return shape(a) === shape(b);
}

export function summarize(draft: Draft): DraftSummary {
  const kept = draft.rows.filter((row) => row.original !== null);
  const order = kept.map((row) => Number(row.id.slice(1)));
  return {
    added: draft.rows.length - kept.length,
    changed: kept.filter((row) => rowChanged(draft, row)).length,
    deleted: draft.deleted,
    reordered: order.some((n, i) => i > 0 && n < order[i - 1]),
    settings: draft.originalSettings !== null && !sameSettings(draft.settings, draft.originalSettings),
    uploads: linkedUploads(draft).length,
  };
}

/** The commit message: `flashcards: edit hsk1/chapter-3 (1 added, 2 changed)`. */
export function editMessage(draft: Draft): string {
  const name = draft.target.path.replace(/\.[^./]+$/, '');
  if (draft.baseSha === null) return `flashcards: new deck ${name} (${count(draft.rows.length, 'card')})`;
  const s = summarize(draft);
  const parts = [
    s.added > 0 ? `${s.added} added` : '',
    s.changed > 0 ? `${s.changed} changed` : '',
    s.deleted > 0 ? `${s.deleted} deleted` : '',
    s.reordered ? 'reordered' : '',
    s.settings ? 'settings changed' : '',
    s.uploads > 0 ? `${count(s.uploads, 'file')} uploaded` : '',
  ].filter((part) => part !== '');
  return `flashcards: edit ${name} (${parts.length > 0 ? parts.join(', ') : 'layout tidied'})`;
}

/**
 * Whether a save would commit anything. `written` is the text Save writes, if already made, else
 * writeDeck(deckOf(draft)). A settings change counts even where writeDeck's text doesn't show it: a
 * table read without header lines doesn't write its deck's name, and Save's convertDeck gives it its
 * header lines then (Phase 3's end), so a renamed deck is a change to keep and to ask about.
 */
export function hasChanges(draft: Draft, written: string = writeDeck(deckOf(draft))): boolean {
  const settingsChanged = draft.originalSettings !== null && !sameSettings(draft.settings, draft.originalSettings);
  return draft.baseSha === null || settingsChanged || written !== draft.baseWritten || linkedUploads(draft).length > 0;
}

/** A card's key as the log writes it (cardKey), or null while any key side is empty. */
function keyOf(deck: Deck, card: Card): string | null {
  return deck.settings.key.some((side) => (card.values[side] ?? '').trim() === '') ? null : cardKey(deck, card);
}

/** Each card whose key changed since the deck was opened, the key sides changing included: old → new. */
export function keyRenames(draft: Draft): Rename[] {
  const deck = deckOf(draft);
  return draft.rows.flatMap((row) => {
    const key = keyOf(deck, row.card);
    return row.originalKey !== null && key !== null && row.originalKey !== key ? [{ from: row.originalKey, to: key }] : [];
  });
}

/** Each side whose name changed since the deck was opened: old name → new name. */
export function sideRenames(draft: Draft): Rename[] {
  return Object.entries(draft.sideOrigin).flatMap(([side, origin]) =>
    origin !== null && origin !== side ? [{ from: origin, to: side }] : [],
  );
}
```

  `docs/architecture.md`: in the `ts` block under the `src/ui` heading, which gives each UI module a comment line (council Y7), add after the `pages.tsx` lines

```ts
// editor/ (Phase 5): the Editor page at #/editor, loaded lazily (council Y4); its pure draft (draft.ts) and upload (media.ts) helpers,
// and open.ts and save.ts, which read decks through src/github only; until Phase 7 Save keeps the deck on the device,
// its renames as the deck's unsaved events, and downloads the file, and Phase 7's Task 11 commits it through commitWithLogs
```

- [ ] **Step 4: Run the checks; they pass.** `make check` (the suite, the suite again under `TZ=UTC`, lint, the leak scan, the build and the browser tests). Expected: all green.
- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
feat(editor): 🤖 add the editor's draft of a deck

The draft holds a deck's cards as rows whose ids survive any edit, each
row's card and key as opened (a key of several sides joined, council
G1), each side's original name and the deck's media map. From those it
counts the changes for the commit message, lists the key changes (S41)
and side renames (S56) for the review log, and says whether a save has
anything to do. Both views send the same edits to it (S38).
planNewDeck checks the new-deck form, the sides through validateDeck,
and its path and branch by the rules a progress file reads a deck id
back with (isLocalName, safeBranch; Phase 2 Q&A R27), and the table
layout comes from newTableLayout (S43, council Y11).

Failing first: <the first failure line from Step 2>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Task 3
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
git add src/ui/editor/draft.ts \
  src/ui/editor/draft.test.ts \
  docs/architecture.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

  Expected: the trailers show `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Task 3`.
- [ ] **Step 6: Review, look forward, close.**
  1. **Backward review.** **Tier 2:** Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from the task's base, `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, Standards and Spec in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Say at dispatch: "Tier 2: two-axis code-review, fixes for Critical and Important." Give the reviewers this task, the spec's rows for S38, S41, S43 and S56 and the spec. Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Fixes are their own commits, `fix(editor): 🤖 …` with this task's `Plan:` trailer. Grep the docs for any name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.
  2. **Forward review.** Tasks 5 to 10 consume the draft; check every `EditAction` they send and every draft function they call. Rewrite now, in this plan, every later listing that uses something this task changed, and name each under `Forward:`.
  3. **Docs.** `docs/architecture.md` gains the one line for `src/ui/editor/` (Step 3). In the spec's scenario table: S38, S41, S43 and S56: `Phase 5, Task 3` added; statuses stay `planned` until the tasks that prove them end to end.
  4. **Close.** In this plan: tick this task's boxes; set **Now** to `Task 4: Uploads named and placed beside the deck, open.`; add any `> **Built differently** …` note at the task's head and its `**Ruling:**` lines; put deferred findings on the phase-end list. Then the close commit:

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
docs(plan): 🤖 close Task 3: The editor's draft

Drift: <how the build departed from the listing, and why; or "none">
Rulings: commit message parts and the new-deck message (planning); a change of key sides renames every card (planning); an appended link after a space in tables, a new line in blocks (planning); a new deck starts with one empty card (planning)
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <the later listings rewritten, by task, and how; or "none">
Tier: 2
Rounds: <the reviews and re-reviews run>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Task 3
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
git add docs/superpowers/plans/2026-11-30-flashcards-phase-5.md docs/superpowers/specs/2026-11-30-flashcards-design.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

  5. **Ledger.** Only now add `Task 3: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) to `.superpowers/sdd/2026-11-30-flashcards-phase-5/progress.md`.
  6. **CI.** The task is closed once a run on its closing commit, or a later one on `phase-5`, is green; a red run first reopens the newest task closed before it (`docs(plan): 🤖 reopen Task N: CI red`).

***

### Task 4: Uploads named and placed beside the deck

> **Forward (Phase 2 start):** an upload is made ready to keep beside its deck on the device, and
> goes into the download, until Phase 7; Phase 7's Task 11 commits it beside the deck (S42's commit
> part).

**Tier:** 2 · **Scenarios:** S42

Listing run: at Phase 5's start (consumes code from Phases 1–4).

**Files:**
- Create: `src/ui/editor/media.ts`
- Test: `src/ui/editor/media.test.ts`

**Interfaces:**
- Consumes: Phase 1's `sniffMediaType(bytes: Uint8Array): string | null` and `MEDIA_TYPES` (a readonly array of the MIME types for PNG, JPEG, GIF, WebP, SVG, MP3, M4A, Ogg and WAV), from `src/store` (council S5's one list; a file's type comes from its bytes, never its name, so the extension each type is saved with is this task's own map); Task 3's `PendingUpload`; Web Crypto's `crypto.subtle.digest('SHA-1', …)` (council Y8; Node 24 has it, jsdom 31 doesn't, so the test runs under `// @vitest-environment node`).
- Produces (`src/ui/editor/media.ts`, UI-internal):

```ts
export const MAX_UPLOAD_BYTES: number;   // 10 MB
export const UPLOAD_ACCEPT: string;      // MEDIA_TYPES joined, for the file input's accept
export function gitBlobSha(bytes: Uint8Array): Promise<string>;   // as `git hash-object`
export function prepareUpload(file: { name: string; bytes: Uint8Array<ArrayBuffer> }, deckPath: string):
  Promise<{ ok: true; upload: PendingUpload; value: string } | { ok: false; reason: string }>;
```

**Ruling (planning, decided without Dan):** an upload goes in a `media/` folder beside the deck, as `.apkg` import's media does (Phase 4), named `<the file's name, as ASCII>-<the first 8 hex of its git blob sha>.<the extension of its sniffed type>`; an image is linked as `![name](media/…)`, a sound as `[sound:media/…]`. The spec says "committed into the deck's folder"; `media/` is inside it. A content-derived name means the same file always gets the same name, and two different files can't share one. Cost if wrong: a moved folder; links are relative.

**Ruling (planning, decided without Dan):** uploads are at most 10 MB. Cost if wrong: a large file is refused with the reason.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [ ] **Step 1: Write the failing test,** `src/ui/editor/media.test.ts` (its blob ids are `git hash-object` output):

```ts
// @vitest-environment node
// (jsdom has no crypto.subtle; Node 24 does.)
import { describe, expect, it } from 'vitest';
import { MAX_UPLOAD_BYTES, gitBlobSha, prepareUpload } from './media';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const MP3 = new Uint8Array([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 0]);
const SVG = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"></svg>');
const PDF = new TextEncoder().encode('%PDF-1.7\n');

async function prepared(name: string, bytes: Uint8Array<ArrayBuffer>, deckPath = 'hsk1/chapter-3.txt') {
  const result = await prepareUpload({ name, bytes }, deckPath);
  if (!result.ok) throw new Error(result.reason);
  return result;
}

describe('gitBlobSha', () => {
  it('matches git hash-object', async () => {
    expect(await gitBlobSha(new TextEncoder().encode('hello\n'))).toBe('ce013625030ba8dba906f756967f9e9ca394464a');
    expect(await gitBlobSha(new Uint8Array(0))).toBe('e69de29bb2d1d6434b8b29ae775ad8c2e48c5391');
    expect(await gitBlobSha(new TextEncoder().encode('你好\n'))).toBe('e6076a05b53658ebd812398523da7f38fc552aa1');
  });
});

describe('preparing an upload (S42)', () => {
  it('names an image after the file and its content, beside the deck, linked by a relative path', async () => {
    const short = (await gitBlobSha(PNG)).slice(0, 8);
    expect(await prepareUpload({ name: 'Green Tea.PNG', bytes: PNG }, 'hsk1/chapter-3.txt')).toEqual({
      ok: true,
      upload: {
        path: `hsk1/media/green-tea-${short}.png`,
        link: `media/green-tea-${short}.png`,
        sha: await gitBlobSha(PNG),
        bytes: PNG,
        type: 'image/png',
      },
      value: `![green-tea](media/green-tea-${short}.png)`,
    });
  });

  it('links a sound the way Anki writes it, at the repo root too', async () => {
    const short = (await gitBlobSha(MP3)).slice(0, 8);
    const result = await prepared('nǐ hǎo.mp3', MP3, 'chapter-3.txt');
    expect(result.upload.path).toBe(`media/ni-hao-${short}.mp3`);
    expect(result.value).toBe(`[sound:media/ni-hao-${short}.mp3]`);
  });

  it('takes an SVG as an image (council S5: shown from a data: URL, never a blob: document)', async () => {
    const result = await prepared('diagram.svg', SVG);
    expect(result.upload.type).toBe('image/svg+xml');
    expect(result.value).toMatch(/^!\[diagram\]\(media\/diagram-[0-9a-f]{8}\.svg\)$/);
  });

  it('names the file by its content, whatever its extension says', async () => {
    const result = await prepared('photo.jpg', PNG);
    expect(result.upload.type).toBe('image/png');
    expect(result.upload.link).toMatch(/\.png$/);
  });

  it('gives the same file the same name, and different content a different one', async () => {
    const a = await prepared('茶.png', PNG);
    const b = await prepared('茶.png', PNG);
    const c = await prepared('茶.png', new Uint8Array([...PNG, 9]));
    expect(a.upload.path).toBe(b.upload.path);
    expect(a.upload.path).not.toBe(c.upload.path);
    expect(a.upload.link).toMatch(/^media\/file-[0-9a-f]{8}\.png$/);
  });

  it('refuses content off the media list, empty files and files over 10 MB, with the reason', async () => {
    expect(await prepareUpload({ name: 'notes.pdf', bytes: PDF }, 'a.txt')).toEqual({
      ok: false,
      reason: "notes.pdf isn't an image or a sound the app keeps: PNG, JPEG, GIF, WebP, SVG, MP3, M4A, Ogg or WAV.",
    });
    expect((await prepareUpload({ name: 'fake.png', bytes: PDF }, 'a.txt')).ok).toBe(false);
    expect(await prepareUpload({ name: 'blank.png', bytes: new Uint8Array(0) }, 'a.txt')).toEqual({
      ok: false,
      reason: 'blank.png is empty.',
    });
    expect(await prepareUpload({ name: 'huge.wav', bytes: new Uint8Array(MAX_UPLOAD_BYTES + 1) }, 'a.txt')).toEqual({
      ok: false,
      reason: 'huge.wav is 10.0 MB; uploads are limited to 10 MB.',
    });
  });
});
```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/ui/editor/media.test.ts`. Expected: FAIL, `Failed to resolve import "./media"`.
- [ ] **Step 3: Write the code,** `src/ui/editor/media.ts`:

```ts
// An uploaded image or sound, made ready to commit beside its deck: checked by its content against
// the app's one media list (council S5), named from the file's own name and its git blob sha (so the
// same file always gets the same name), placed in the deck's media/ folder, and linked by a relative
// path. Pure, apart from Web Crypto's digest.
import { MEDIA_TYPES, sniffMediaType } from '../../store';
import type { PendingUpload } from './draft';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/** For the file input's accept attribute: the media list's own types. */
export const UPLOAD_ACCEPT = MEDIA_TYPES.join(',');

// The extension a file of each listed type is saved with. Its type comes from its bytes, never its name.
const EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
  'audio/ogg': 'ogg',
  'audio/wav': 'wav',
};

/** git's id for some content, as `git hash-object` gives it: SHA-1 of "blob <length>\0" and the bytes. */
export async function gitBlobSha(bytes: Uint8Array): Promise<string> {
  const head = new TextEncoder().encode(`blob ${bytes.length}\0`);
  const all = new Uint8Array(head.length + bytes.length);
  all.set(head);
  all.set(bytes, head.length);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-1', all));
  return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('');
}

function slug(name: string): string {
  const ascii = name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '');
  return ascii === '' ? 'file' : ascii;
}

export async function prepareUpload(
  file: { name: string; bytes: Uint8Array<ArrayBuffer> },
  deckPath: string,
): Promise<{ ok: true; upload: PendingUpload; value: string } | { ok: false; reason: string }> {
  if (file.bytes.length === 0) return { ok: false, reason: `${file.name} is empty.` };
  if (file.bytes.length > MAX_UPLOAD_BYTES) {
    const mb = (file.bytes.length / (1024 * 1024)).toFixed(1);
    return { ok: false, reason: `${file.name} is ${mb} MB; uploads are limited to 10 MB.` };
  }
  const type = sniffMediaType(file.bytes);
  if (type === null) {
    return {
      ok: false,
      reason: `${file.name} isn't an image or a sound the app keeps: PNG, JPEG, GIF, WebP, SVG, MP3, M4A, Ogg or WAV.`,
    };
  }
  const sha = await gitBlobSha(file.bytes);
  const dot = file.name.lastIndexOf('.');
  const base = slug(dot < 0 ? file.name : file.name.slice(0, dot));
  const link = `media/${base}-${sha.slice(0, 8)}.${EXTENSIONS[type] ?? 'bin'}`;
  const folder = deckPath.includes('/') ? deckPath.slice(0, deckPath.lastIndexOf('/') + 1) : '';
  return {
    ok: true,
    upload: { path: `${folder}${link}`, link, sha, bytes: file.bytes, type },
    value: type.startsWith('image/') ? `![${base}](${link})` : `[sound:${link}]`,
  };
}
```

- [ ] **Step 4: Run the checks; they pass.** `make check` (the suite, the suite again under `TZ=UTC`, lint, the leak scan, the build and the browser tests). Expected: all green.
- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
feat(editor): 🤖 name uploads by content and place them beside the deck

An uploaded image or sound is checked by its content against the app's
one media list (council S5; SVG included), named from its own name and
its git blob sha, placed in the deck's media/ folder, and linked
relatively: ![name](media/...) or [sound:media/...] (S42). Empty files
and files over 10 MB are refused with the reason. The blob sha uses
crypto.subtle (council Y8), so the test runs in Node's environment.

Failing first: <the first failure line from Step 2>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Task 4
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
git add src/ui/editor/media.ts \
  src/ui/editor/media.test.ts
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

  Expected: the trailers show `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Task 4`.
- [ ] **Step 6: Review, look forward, close.**
  1. **Backward review.** **Tier 2:** Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from the task's base, `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, Standards and Spec in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Say at dispatch: "Tier 2: two-axis code-review, fixes for Critical and Important." Give the reviewers this task, the spec's rows for S42 and the spec. Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Fixes are their own commits, `fix(editor): 🤖 …` with this task's `Plan:` trailer. Grep the docs for any name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.
  2. **Forward review.** Tasks 5 and 9 consume `prepareUpload` (now async) and `UPLOAD_ACCEPT`. Rewrite now, in this plan, every later listing that uses something this task changed, and name each under `Forward:`.
  3. **Docs.** None: `media.ts` is UI-internal, under Task 3's one line. In the spec's scenario table: S42: `Phase 5, Task 4` added; status stays `planned` until Task 9.
  4. **Close.** In this plan: tick this task's boxes; set **Now** to `Task 5: Opening and saving: one commit, refused if the deck changed, open.`; add any `> **Built differently** …` note at the task's head and its `**Ruling:**` lines; put deferred findings on the phase-end list. Then the close commit:

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
docs(plan): 🤖 close Task 4: Uploads named and placed beside the deck

Drift: <how the build departed from the listing, and why; or "none">
Rulings: uploads in media/ beside the deck, named by content (planning); the 10 MB cap (planning)
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <the later listings rewritten, by task, and how; or "none">
Tier: 2
Rounds: <the reviews and re-reviews run>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Task 4
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
git add docs/superpowers/plans/2026-11-30-flashcards-phase-5.md docs/superpowers/specs/2026-11-30-flashcards-design.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

  5. **Ledger.** Only now add `Task 4: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) to `.superpowers/sdd/2026-11-30-flashcards-phase-5/progress.md`.
  6. **CI.** The task is closed once a run on its closing commit, or a later one on `phase-5`, is green; a red run first reopens the newest task closed before it (`docs(plan): 🤖 reopen Task N: CI red`).

***

### Task 5: Opening and saving: one commit, refused if the deck changed

> **Forward (Phase 3 end):** checked against Phase 3 as built (e8ef487): `saveDraft` writes and checks through `convertDeck` under the deck's own file name, which answers Phase 1 Task 8's Minor (the phase-end row; its Phase 1 end sentence, applied, is gone); the Consumes lines give `readsBack`'s file name, `convertDeck`, `putImport`, `textBlob` and `skippedInRepo`; the start council's device-save list gains `putImport`'s check, R13, and `sha: null` on a replaced repo deck.

> **Forward (Phase 2 end):** checked against `src/progress`, `src/store` and `src/ui` at 45968cb.
> The listing below is still the token design, which Phase 5's start council rewrites into the
> device save (the Phase 2 start note); these are what Phase 2's end makes it keep or change.
> - **Rewritten here:** a save keeps its rename lines with `addUnsavedEvents(deckId, events)`, one
>   transaction (Phase 2 Q&A R19's writer), not `addUnsaved` once per line: a save refused partway
>   would have kept some of its renames and not others, splitting a card's history. The Consumes
>   line, the import, the ruling, the diagram and `saveDraft` say so. The Consumes line also gives
>   `refreshLogs`' return as built, `{ unchecked, changed }`; and the diagram's `putLog(log)` step
>   is now the cache write Phase 7's Task 8 makes through its one writer, since `putLog` is
>   `refreshLogs`' alone and `confirmLog` writes a check only over the copy it read. Step 3's
>   diagram goes after the *Removing a repo* section, which now sits before *Module interfaces*.
> - **For the device save the start council writes:**
>   - It writes no cached log record: the renames go with the deck's unsaved events (above), and
>     the log's currency (`LogStale`, `checkedAt`) stays `refreshLogs`' alone (R20, R30, R32).
>     Review, the Library's line and Export then see the renames as they see grades.
>   - The R9 and R11 checks (`renamesFor`, `addedKeys`) stay, over `loadReviewLogs`: the history
>     counted as the learner's (a ticked repo's cached log with the unsaved events; any other deck's
>     unsaved events alone, S55). When `refreshLogs` names the deck in `unchecked`, the check ran on
>     the copy last read: the save should say so rather than pass in silence.
>   - **The text is `convertDeck`'s** (Phase 3; the listing's `saveDraft` already writes through it,
>     with the deck's own path as its file name), so the device copy, the download and Phase 7's
>     commit are one text, checked one way; no second writer.
>   - **The device write is `putImport`'s** (Phase 3): `putImport([saved], uploads, [held])`, `held`
>     the record the editor opened from the device, as read (none for a new deck), and the uploads
>     as `ImportedMedia` (`{ key, type, bytes }`, typed by `sniffMediaType`), so the deck and its
>     uploads go in one transaction, written only over what the editor read. A refresh, another
>     tab or an Import's Replace that changed the record since answers `'changed'`: nothing is
>     written, the draft stays, and the save says so, as Import's "its decks changed" does. Never a
>     bare `putDeck`.
>   - **`sha: null` no longer means a new deck** (Phase 3 Q&A R3): a repo deck Import replaced on
>     this device holds the file's cards with `sha: null` until the Library's next refresh reads the
>     repo's file over it. The draft tells a new deck by `originalSettings === null`, never by its
>     sha, and `editMessage`, `hasChanges` and the save's checks follow; the editor offers such a
>     deck with the others (Task 6's filter is `isBuiltin`).
>   - **R13's matching** (Phase 3 Q&A R13, `importActions.ts`' `matchOf`): Import finds the deck a
>     file came from by its path, else by its folded file stem and its deck name, else by a copy's
>     number; a deck name alone never matches, and decks that tie match none. A saved deck keeps
>     its `path` and its deck name in step with the download, so a download edited elsewhere and
>     imported again finds it and asks before Replace; a new deck is Task 10's.
>   - The download is the deck's file through `downloadBlob(name, textBlob(text, type))`, named exactly as the deck's path ends,
>     with a sentence to commit it under that name (a browser may save "chapter-3 (1).txt"; the
>     Phase 2 end council's goal fit 4), and, by `exportFormats.ts`' `skippedInRepo`, a note when the
>     file is over the 2 MB the Library reads from a repo, as Export's and Import's downloads have
>     (Phase 3, wave 4b's M3). When the save wrote rename lines, the deck's log must be
>     committed beside it in the same commit, or another device replays the old keys: offer the
>     log through `exportLog(deckId, { unchecked })` (its `LogFormatError` refusal and its R20
>     warning shown as they are), or show the deck's `<DeckProgress>`, which already does both
>     (Phase 2 Task 14's forward note). Never a second export path.
>   - **Which id a saved edit keeps** (Task 10's hard constraint): an edited repo deck kept under a
>     new `local:` id would be a second deck. Review would deal both (Dan's item 4 deals every deck
>     unasked), its reviews kept under the repo id wouldn't count for the copy, and a `leftOut` or
>     `added` entry for the old id would no longer apply. A "device only" mark on the deck, keeping
>     its id, keeps Review and history whole; `localDeckId` suits a new deck (Task 10). Whichever
>     is chosen, an id a save stops using takes its unsaved events, its kept draft and its Review
>     choice with it, or the save says what stays behind.

> **Forward (Phase 2 Task 8a):** Task 10's hard constraint holds for every save to the device here.
> Until Phase 7 commits it, an edit that Save writes to the device exists only there. It must never
> be deleted by a refresh, a prune, a Remove or a finished Remove, nor lost under GitHub's copy.
>
> As Phase 2 builds them:
> - a refresh reads a stored deck again once GitHub's SHA differs from its `sha`, and writes
>   GitHub's text over it;
> - every full refresh rebuilds a deck's `media` from GitHub's tree, which has none of its uploads,
>   and the prune then deletes the uploads' SHA-keyed files;
> - Remove deletes the deck by id.
>
> Keep a saved edit where none of these reach it (Task 10's device-only id space or mark), with its
> uploads under keys the prune keeps. Test that a refresh and a Remove of its repo keep both the edit
> and its uploads.
>
> The *Editing and saving a deck* diagram's two `;` are now a comma and "and": mermaid 11 ends a
> message's text at a `;`, and it rejected the diagram.

> **Forward (Phase 2 start):** until Phase 7, Save writes the deck to the device (its `rename` and
> `rename-side` lines as the deck's unsaved events) and downloads the file; it opens decks the
> device keeps, needs no sign-in or `canWrite`, and makes no save-if-unchanged check. The commit
> half of this task (`commitWithLogs`, `commitFiles`, `ConflictError`, the signed-in tests with
> `fakeToken`, and `refreshLogs` and `logIsMine` before a commit) moves to Phase 7's Task 11,
> carried by Phase 5's start council. S40 is Phase 7's.

**Tier:** 1 · **Scenarios:** S39, S40, S41, S42, S43, S56

> **Forward (Phase 1 end):** `openDraft` is given a `LoadedDeck`, whose `flagged` Phase 2's Task 0 makes required: `openDeck` and `reopen` pass `flagged: []`, since the editor reads without checking and the draft keeps no flags. Phase 2's Task 0 also narrows `mediaKey` to a repo deck's `mediaKey(repo, path, sha)`, which is how `saveDraft` already calls it.

> **Forward (Phase 2, Task 0a):** the save test's media check named the key with
> `mediaKey(saved?.repo ?? null, …)`, a nullable repo that `mediaKey(repo: RepoRef, …)` refuses at
> `tsc` (Task 0a's review, spec Important 2). It names the deck's repo instead,
> `{ owner: OWNER, repo: 'decks', branch: 'main' }`, the repo the saved id `deck-owner/decks@main:…`
> is in.

> **Forward (Phase 2, Task 7's close):**
> - The key-change test read `replay(...).get('茶叶␟English')`. A state key always holds a `>`
>   (`directionId`), so both sides were `undefined` and it passed on nothing (Task 7's spec review,
>   I1). It reads `'茶叶␟English>Hanzi'`, checks its 2 reviews, and compares the schedule with its
>   name set aside, since a state carries its key, direction and card id.
> - `renamesFor` also passes the new cards' keys (`addedKeys`, the rows not in the deck as opened)
>   to `renameEvents`, which refuses one that has history (Task 2's Forward note, the ruling on
>   Task 7's spec review I2). A new test adds a card under `水`, a key with history and no card.

Tier 1 because it adds tests to `src/github/`, and a wrong save would lose a deck's edits or a log's history.

Listing run: at Phase 5's start (consumes code from Phases 1–4).

**Files:**
- Create: `src/ui/editor/open.ts`, `src/ui/editor/save.ts`
- Modify: `docs/architecture.md` (a new *Editing and saving a deck* diagram)
- Test: `src/ui/editor/open.test.ts`, `src/ui/editor/save.test.ts` (both new); `src/github/commit.test.ts` (Phase 2's: one `describe` block added)

**Interfaces:**
- Consumes:
  - `src/github` (Phases 1 and 2): `canWrite(ref: RepoRef): Promise<boolean>` (false with no token for `ref.owner`); `readText(ref: RepoRef, path: string): Promise<{ text: string; sha: string }>`; `listFiles(ref: RepoRef): Promise<RepoFile[]>` (repo-relative paths under `ref.folder`); `commitFiles` (`FileChange.expectedSha`: undefined, don't check; null, must not exist; a string, the current blob sha); `ConflictError` with `readonly path?: string` (the file whose sha didn't match; undefined when the branch moved, which is only a 422 "not a fast forward", council R11); `NotFoundError`; `signIn`, `signOut`.
  - `src/progress` (Phase 2): `commitWithLogs(plan: CommitPlan, opts?: RetryOptions): Promise<{ commitSha: string | null; shas: Record<string, string>; logs: Map<string, LogEvent[]> }>` with `CommitPlan { repo; logs: { deck: LoadedDeck; add: LogEvent[] }[]; extra?: (attempt: number) => FileChange[]; message }` and `RetryOptions { pause?: (ms: number) => Promise<void>; tries?: number }` (council Y9, R11: it reads, merges and writes each log, refuses a log with lines it can't read with `LogFormatError`, rethrows a conflict on a non-log path at once, and otherwise re-reads and retries three times, pausing 1000 + random·2000 ms; it caches each log it commits, through Phase 7 Task 8's one writer); `logIsMine(deck)`, `refreshLogs(decks): Promise<{ unchecked: string[]; changed: string[] }>` (never rejects; `unchecked`: the decks it couldn't check, whether or not the store kept their `'unreached'` mark; `changed`: the decks whose cached events or notes it rewrote), `loadReviewLogs(decks)` (the history counted as the learner's, S55), `logPath`, `parseLog`, `writeLog`, `replay`, `LogEvent`, `type ScheduleState`; Task 2's `renameEvents`, given the new cards' keys (`added`).
  - `src/format` (Phase 1): `readDeck(text, fileName)` (by extension, before validation, with `warnings`), `validateDeck`, `readsBack(deck, format?, fileName?)` (the file's name the deck's own by default, Phase 3), `writeDeck`, `Issue`.
  - `src/convert` (Phase 3), from `src/convert/convert.ts` and never the barrel (which brings the spreadsheet libraries; the Library takes `fileBase` from `paths.ts` the same way): `convertDeck(deck, to, { fileName? }): ConvertResult`, `{ ok: true; deck; text } | { ok: false; errors: Issue[] }`: the deck written in `to`'s format, checked by `readsBack` under `fileName`, a table written without header lines given them when `fileName` wouldn't give its deck's name back (Phase 3 start council, reliability 8).
  - `src/store` (Phases 1 to 3): `putDeck`, `getDeck`, `addUnsavedEvents(deckId, events)` (a deck's events kept in one transaction, in order: all or none), `getLog`, `mediaKey(repo: RepoRef, path, sha: string | null)` (a repo deck's file; Phase 2's Task 0), `putMedia(key, blob)`, `getMedia(key)`, `LoadedDeck` (with `media?`, and `flagged: Issue[]`, required; a repo deck Import replaced has `sha: null` until the Library's next refresh, Phase 3 Q&A R3); Phase 3's `putImport(decks, media: ImportedMedia[], replacing?): Promise<'kept' | 'changed'>` (one transaction: each id must hold the record `replacing` gives, or nothing; else nothing is written, `'changed'`); `resetDb()` from `src/store/db.ts`.
  - `src/ui` (Phases 2 and 3): `downloadBlob(name, blob)` and `textBlob(text, type)` (`src/ui/download.ts`); `skippedInRepo({ name, blob })` (`src/ui/import-export/exportFormats.ts`: a deck file over the Library's 2 MB, `MAX_DECK_BYTES`).
  - `src/ui/library/messages.ts` (Phases 1 and 2): `errorMessage(error: unknown): string`, a sentence for every error `src/github` and `src/progress` throw (council Y11: one place). `src/ui/library/location.ts` (Phase 1): `deckLocation(ref, path): Promise<{ id; url; branch }>`.
  - `src/test/fake-github.ts` (Phase 2): `FakeGitHub` (`new FakeGitHub({ repos, login, token })`; `fetch`, `commits`, `calls`, `file`, `sha`, `setFile`, `failNextPatch`), `fakeToken()`; repos the login owns answer `permissions.push: true`.
  - Task 3's draft functions; Task 4's `prepareUpload`.
- Produces (UI-internal):

```ts
// src/ui/editor/open.ts
export type OpenResult = { kind: 'ok'; draft: Draft; warnings: string[] } | { kind: 'read-only' } | { kind: 'missing' }
  | { kind: 'unreadable'; errors: Issue[]; editUrl: string } | { kind: 'failed'; reason: string };
export function openDeck(ref: RepoRef, path: string): Promise<OpenResult>;
export function reopen(draft: Draft, theirs: { text: string; sha: string }): { ok: true; draft: Draft } | { ok: false; errors: Issue[] };
export function githubEditUrl(repo: RepoRef, branch: string, path: string): string;
// src/ui/editor/save.ts
export type SaveResult = { kind: 'saved'; loaded: LoadedDeck; message: string } | { kind: 'nothing' } | { kind: 'refused'; reasons: string[] }
  | { kind: 'conflict'; mine: string; theirs: { text: string; sha: string } | null } | { kind: 'failed'; reason: string };
export interface SaveOptions { now?: Date; pause?: (ms: number) => Promise<void> }
export function saveDraft(draft: Draft, options?: SaveOptions): Promise<SaveResult>;
```

**Ruling (planning, decided without Dan):** the editor opens a deck fresh from GitHub, not from the device's copy, and reads it without validation, so a deck flagged for a repeated key can be opened and fixed; a file that isn't a deck shows its errors and a link to GitHub's own editor; the reader's warnings (lines a save leaves out, council R23) come back with the draft. Cost if wrong: one request more per open.

**Ruling (planning, decided without Dan):** uploads wait in the draft and go in the save's one commit, with `expectedSha: null`; an upload already in the repo with the same content is left out, as is one no card links to any more. After the save each committed upload is stored under its sha and added to the deck's media map, so it shows offline at once. Cost if wrong: an upload not yet saved lives only in the draft, which Task 8 keeps on the device.

**Ruling (planning, decided without Dan):** R9's check reads the deck's history from the device after `refreshLogs` (the committed log when it is the user's, plus unsaved reviews), and a deck whose log isn't the user's gets its rename lines in the device log (`addUnsavedEvents`, one write for the save's lines). Cost if wrong: a review logged on another device since the last refresh isn't seen by the check.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [ ] **Step 1: Write the failing tests.**

  `src/ui/editor/open.test.ts`:

```ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { signIn, signOut } from '../../github';
import { FakeGitHub, fakeToken } from '../../test/fake-github';
import { openDeck, reopen } from './open';

const OWNER = 'deck-owner';
const DECK = '#separator:Pipe\n#key:Hanzi\n#columns:English|Hanzi\nhello|你好\ntea|茶\n';
let fake: FakeGitHub;

beforeEach(async () => {
  const token = fakeToken();
  fake = new FakeGitHub({
    login: OWNER,
    token,
    repos: [
      {
        owner: OWNER,
        repo: 'decks',
        branch: 'main',
        files: [
          { path: 'hsk1/chapter-3.txt', text: DECK },
          { path: 'hsk1/twice.txt', text: '#separator:Pipe\n#key:Hanzi\n#columns:English|Hanzi\ntea|茶\nchai|茶\n' },
          { path: 'hsk1/notes.md', text: '# Notes\n\nJust some notes.\n' },
          { path: 'hsk1/from-anki.txt', text: `#notetype:Basic\n${DECK}` },
        ],
      },
      { owner: 'someone-else', repo: 'public-decks', branch: 'main', files: [{ path: 'a.txt', text: DECK }] },
    ],
  });
  vi.stubGlobal('fetch', fake.fetch);
  await signIn(OWNER, token);
});

afterEach(() => {
  signOut();
});

describe('opening a deck for editing', () => {
  it('opens a deck from a repo the token can write to, fresh from GitHub', async () => {
    const result = await openDeck({ owner: OWNER, repo: 'decks' }, 'hsk1/chapter-3.txt');
    if (result.kind !== 'ok') throw new Error(result.kind);
    expect(result.draft.deckId).toBe('deck-owner/decks@main:hsk1/chapter-3.txt');
    expect(result.draft.target).toEqual({ repo: { owner: OWNER, repo: 'decks', branch: 'main' }, path: 'hsk1/chapter-3.txt' });
    expect(result.draft.url).toBe('https://raw.githubusercontent.com/deck-owner/decks/main/hsk1/chapter-3.txt');
    expect(result.draft.baseSha).toBe(fake.sha(OWNER, 'decks', 'hsk1/chapter-3.txt'));
    expect(result.draft.rows).toHaveLength(2);
  });

  it('opens a deck with a repeated key, so it can be fixed', async () => {
    const result = await openDeck({ owner: OWNER, repo: 'decks' }, 'hsk1/twice.txt');
    expect(result.kind).toBe('ok');
  });

  it("passes on the reader's warnings about lines a save leaves out (council R23)", async () => {
    const result = await openDeck({ owner: OWNER, repo: 'decks' }, 'hsk1/from-anki.txt');
    if (result.kind !== 'ok') throw new Error(result.kind);
    expect(result.warnings.join(' ')).toMatch(/notetype/);
    const plain = await openDeck({ owner: OWNER, repo: 'decks' }, 'hsk1/chapter-3.txt');
    expect(plain.kind === 'ok' && plain.warnings).toEqual([]);
  });

  it("says so for a repo the token can't write to", async () => {
    expect(await openDeck({ owner: 'someone-else', repo: 'public-decks' }, 'a.txt')).toEqual({ kind: 'read-only' });
  });

  it('says so for a missing file', async () => {
    expect(await openDeck({ owner: OWNER, repo: 'decks' }, 'hsk1/nope.txt')).toEqual({ kind: 'missing' });
  });

  it("gives the reasons and GitHub's editor for a file that isn't a deck", async () => {
    const result = await openDeck({ owner: OWNER, repo: 'decks' }, 'hsk1/notes.md');
    expect(result).toMatchObject({
      kind: 'unreadable',
      editUrl: 'https://github.com/deck-owner/decks/edit/main/hsk1/notes.md',
    });
    expect(result.kind === 'unreadable' && result.errors.length).toBeGreaterThan(0);
  });
});

describe("using GitHub's version after a conflict", () => {
  it('opens their text as a fresh draft at their sha', async () => {
    const result = await openDeck({ owner: OWNER, repo: 'decks' }, 'hsk1/chapter-3.txt');
    if (result.kind !== 'ok') throw new Error(result.kind);
    const theirs = reopen(result.draft, { text: DECK.replace('tea|茶', 'green tea|茶'), sha: 'c'.repeat(40) });
    if (!theirs.ok) throw new Error('unreadable');
    expect(theirs.draft.baseSha).toBe('c'.repeat(40));
    expect(theirs.draft.rows[1].card.values.English).toBe('green tea');
    expect(theirs.draft.deckId).toBe(result.draft.deckId);
  });
});
```

  `src/ui/editor/save.test.ts`:

```ts
// @vitest-environment node
// (uploads hash with crypto.subtle, which jsdom lacks.)
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { signIn, signOut } from '../../github';
import { parseLog, replay, writeLog, type LogEvent, type ScheduleState } from '../../progress';
import { getDeck, getLog, getMedia, mediaKey } from '../../store';
import { resetDb } from '../../store/db';
import { FakeGitHub, fakeToken } from '../../test/fake-github';
import { applyEdits, newDraft, planNewDeck, type Draft, type EditAction } from './draft';
import { prepareUpload } from './media';
import { openDeck } from './open';
import { saveDraft } from './save';

const OWNER = 'deck-owner';
const REF = { owner: OWNER, repo: 'decks' };
const DECK_PATH = 'hsk1/chapter-3.txt';
const LOG_PATH = 'hsk1/chapter-3.reviews.tsv';
const SAVED_AT = new Date('2026-11-30T10:00:00.000Z');
const OPTIONS = { now: SAVED_AT, pause: async () => undefined };
const DECK = [
  '#separator:Pipe',
  '#deck:HSK 1',
  '#key:Hanzi',
  '#directions:English>Hanzi,Pinyin',
  '#columns:English|Hanzi|Pinyin',
  'hello|你好|nǐ hǎo',
  'tea|茶|chá',
  '',
].join('\n');
const REVIEWS: LogEvent[] = [
  { time: '2026-11-01T10:00:00.000Z', key: '茶', event: 'review', direction: 'English>Hanzi,Pinyin', grade: 'again' },
  { time: '2026-11-03T10:00:00.000Z', key: '茶', event: 'review', direction: 'English>Hanzi,Pinyin', grade: 'good' },
  { time: '2026-11-04T10:00:00.000Z', key: '水', event: 'review', direction: 'English>Hanzi,Pinyin', grade: 'good' },
];
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

let fake: FakeGitHub;

beforeEach(async () => {
  await resetDb();
  const token = fakeToken();
  fake = new FakeGitHub({
    login: OWNER,
    token,
    repos: [
      {
        owner: OWNER,
        repo: 'decks',
        branch: 'main',
        files: [
          { path: DECK_PATH, text: DECK },
          { path: LOG_PATH, text: writeLog(REVIEWS) },
        ],
      },
    ],
  });
  vi.stubGlobal('fetch', fake.fetch);
  await signIn(OWNER, token);
});

afterEach(() => {
  signOut();
});

async function opened(): Promise<Draft> {
  const result = await openDeck(REF, DECK_PATH);
  if (result.kind !== 'ok') throw new Error(`could not open: ${result.kind}`);
  return result.draft;
}

function edited(draft: Draft, ...actions: EditAction[]): Draft {
  const result = applyEdits(draft, actions);
  if (!result.ok) throw new Error(result.reason);
  return result.draft;
}

const file = (path: string) => fake.file(OWNER, 'decks', path);

describe('saving a key change (S41)', () => {
  it('commits the deck and a rename line in its log together, and the card keeps its history', async () => {
    const draft = edited(await opened(), { type: 'set-value', row: 'r1', side: 'Hanzi', value: '茶叶' });
    const before = fake.commits.length;
    const result = await saveDraft(draft, OPTIONS);
    expect(result.kind).toBe('saved');
    expect(fake.commits).toHaveLength(before + 1);
    expect(fake.commits.at(-1)?.message).toBe('flashcards: edit hsk1/chapter-3 (1 changed)');
    expect([...(fake.commits.at(-1)?.paths ?? [])].sort()).toEqual([LOG_PATH, DECK_PATH].sort());
    expect(file(DECK_PATH)).toContain('tea|茶叶|chá');
    const log = parseLog(file(LOG_PATH) ?? '');
    expect(log).toContainEqual({ time: '2026-11-30T10:00:00.000Z', key: '茶', event: 'rename', newKey: '茶叶' });
    const now = new Date('2026-12-01T00:00:00.000Z');
    // The schedule with its name set aside: a state names its key and direction, and its card its id.
    const schedule = (s: ScheduleState | undefined) => s && { ...s, cardKey: '', direction: '', card: { ...s.card, cardId: '' } };
    const carried = replay(log, now, 0.9).get('茶叶␟English>Hanzi');
    expect(carried?.card.reps).toBe(2);
    expect(schedule(carried)).toEqual(schedule(replay(REVIEWS, now, 0.9).get('茶␟English>Hanzi')));
    expect((await getLog('deck-owner/decks@main:hsk1/chapter-3.txt'))?.events).toEqual(log);
    expect((await getDeck('deck-owner/decks@main:hsk1/chapter-3.txt'))?.sha).toBe(fake.sha(OWNER, 'decks', DECK_PATH));
  });

  it('merges into a log another device changed meanwhile, never overwriting it', async () => {
    const draft = edited(await opened(), { type: 'set-value', row: 'r1', side: 'Hanzi', value: '茶叶' });
    const elsewhere: LogEvent = { time: '2026-11-29T08:00:00.000Z', key: '你好', event: 'review', direction: 'English>Hanzi,Pinyin', grade: 'easy' };
    fake.setFile(OWNER, 'decks', LOG_PATH, writeLog([...REVIEWS, elsewhere]));
    expect((await saveDraft(draft, OPTIONS)).kind).toBe('saved');
    const log = parseLog(file(LOG_PATH) ?? '');
    expect(log).toContainEqual(elsewhere);
    expect(log).toContainEqual({ time: '2026-11-30T10:00:00.000Z', key: '茶', event: 'rename', newKey: '茶叶' });
  });
});

describe('saving a side rename (S56)', () => {
  it('commits a rename-side line with the deck', async () => {
    const draft = edited(await opened(), { type: 'rename-side', from: 'English', to: 'Meaning' });
    const result = await saveDraft(draft, OPTIONS);
    expect(result.kind).toBe('saved');
    expect(fake.commits.at(-1)?.message).toBe('flashcards: edit hsk1/chapter-3 (settings changed)');
    expect(parseLog(file(LOG_PATH) ?? '')).toContainEqual({
      time: '2026-11-30T10:00:00.000Z',
      key: '',
      event: 'rename-side',
      from: 'English',
      to: 'Meaning',
    });
  });
});

describe('saving a deck that changed on GitHub (S40)', () => {
  it('saves nothing and returns both versions', async () => {
    const draft = edited(await opened(), { type: 'set-value', row: 'r0', side: 'English', value: 'hi' });
    const theirs = DECK.replace('tea|茶|chá', 'green tea|茶|chá');
    fake.setFile(OWNER, 'decks', DECK_PATH, theirs);
    const before = fake.commits.length;
    const result = await saveDraft(draft, OPTIONS);
    expect(result).toEqual({
      kind: 'conflict',
      mine: expect.stringContaining('hi|你好|nǐ hǎo'),
      theirs: { text: theirs, sha: fake.sha(OWNER, 'decks', DECK_PATH) },
    });
    expect(fake.commits).toHaveLength(before);
    expect(file(DECK_PATH)).toBe(theirs);
  });

  it('reports a deck deleted on GitHub as a conflict with nothing on their side', async () => {
    const draft = edited(await opened(), { type: 'set-value', row: 'r0', side: 'English', value: 'hi' });
    fake.setFile(OWNER, 'decks', DECK_PATH, null);
    expect(await saveDraft(draft, OPTIONS)).toEqual({ kind: 'conflict', mine: expect.any(String), theirs: null });
  });
});

describe('saving an upload (S42)', () => {
  it('commits the file beside the deck in the same commit, linked by a relative path', async () => {
    const prepared = await prepareUpload({ name: 'Tea.png', bytes: PNG }, DECK_PATH);
    if (!prepared.ok) throw new Error(prepared.reason);
    const draft = edited(
      await opened(),
      { type: 'add-upload', upload: prepared.upload },
      { type: 'append-value', row: 'r1', side: 'English', text: prepared.value },
    );
    expect((await saveDraft(draft, OPTIONS)).kind).toBe('saved');
    expect(fake.commits.at(-1)?.message).toBe('flashcards: edit hsk1/chapter-3 (1 changed, 1 file uploaded)');
    expect([...(fake.commits.at(-1)?.paths ?? [])].sort()).toEqual([DECK_PATH, prepared.upload.path].sort());
    expect(prepared.upload.path).toMatch(/^hsk1\/media\/tea-[0-9a-f]{8}\.png$/);
    expect(fake.sha(OWNER, 'decks', prepared.upload.path)).toBe(prepared.upload.sha);
    expect(file(DECK_PATH)).toContain(`![tea](${prepared.upload.link})`);
    const saved = await getDeck('deck-owner/decks@main:hsk1/chapter-3.txt');
    expect(saved?.media?.[prepared.upload.path]).toBe(prepared.upload.sha);
    const stored = await getMedia(mediaKey({ owner: OWNER, repo: 'decks', branch: 'main' }, prepared.upload.path, prepared.upload.sha));
    expect(stored?.type).toBe('image/png');
  });

  it('leaves out an upload no card links to any more, and one already in the repo', async () => {
    const prepared = await prepareUpload({ name: 'Tea.png', bytes: PNG }, DECK_PATH);
    if (!prepared.ok) throw new Error(prepared.reason);
    const unlinked = edited(
      await opened(),
      { type: 'add-upload', upload: prepared.upload },
      { type: 'set-value', row: 'r1', side: 'English', value: 'green tea' },
    );
    expect((await saveDraft(unlinked, OPTIONS)).kind).toBe('saved');
    expect(fake.commits.at(-1)?.paths).toEqual([DECK_PATH]);
    const first = edited(await opened(), { type: 'add-upload', upload: prepared.upload }, { type: 'append-value', row: 'r0', side: 'English', text: prepared.value });
    expect((await saveDraft(first, OPTIONS)).kind).toBe('saved');
    const again = edited(await opened(), { type: 'add-upload', upload: prepared.upload }, { type: 'append-value', row: 'r1', side: 'English', text: prepared.value });
    expect((await saveDraft(again, OPTIONS)).kind).toBe('saved');
    expect(fake.commits.at(-1)?.paths).toEqual([DECK_PATH]);
  });
});

describe('saving a new deck (S43)', () => {
  async function started(fileName: string): Promise<Draft> {
    const planned = planNewDeck({ format: 'table', repo: `${OWNER}/decks`, branch: '', folder: 'hsk1', fileName, sides: 'English, Hanzi' });
    if (!planned.ok) throw new Error(planned.reason);
    const id = `${OWNER}/decks@main:${planned.plan.path}`;
    const url = `https://raw.githubusercontent.com/${OWNER}/decks/main/${planned.plan.path}`;
    return edited(
      newDraft(planned.plan, { id, url, branch: 'main' }),
      { type: 'set-value', row: 'r0', side: 'English', value: 'book' },
      { type: 'set-value', row: 'r0', side: 'Hanzi', value: '书' },
    );
  }

  it('commits the deck at its path', async () => {
    expect((await saveDraft(await started('chapter-4'), OPTIONS)).kind).toBe('saved');
    expect(fake.commits.at(-1)).toMatchObject({ message: 'flashcards: new deck hsk1/chapter-4 (1 card)', paths: ['hsk1/chapter-4.txt'] });
    expect(file('hsk1/chapter-4.txt')).toContain('book|书');
  });

  it('refuses a path that already holds a file, overwriting nothing', async () => {
    const before = fake.commits.length;
    expect(await saveDraft(await started('chapter-3'), OPTIONS)).toEqual({
      kind: 'refused',
      reasons: ['hsk1/chapter-3.txt already exists in deck-owner/decks. Choose another file name, or open that deck to edit it.'],
    });
    expect(fake.commits).toHaveLength(before);
    expect(file(DECK_PATH)).toBe(DECK);
  });
});

describe('checks and no-ops', () => {
  it('refuses a save that fails the checks, with the reasons, committing nothing (S39)', async () => {
    const draft = edited(await opened(), { type: 'set-value', row: 'r1', side: 'Hanzi', value: '' });
    const before = fake.commits.length;
    expect(await saveDraft(draft, OPTIONS)).toEqual({ kind: 'refused', reasons: ['Card 2 has an empty key (Hanzi).'] });
    expect(fake.commits).toHaveLength(before);
  });

  it('refuses renaming a key onto one that already has review history (council R9)', async () => {
    const draft = edited(await opened(), { type: 'set-value', row: 'r1', side: 'Hanzi', value: '水' });
    const before = fake.commits.length;
    expect(await saveDraft(draft, OPTIONS)).toEqual({
      kind: 'refused',
      reasons: ["茶 → 水: the key 水 already has review history, which this card's would mix with. Choose another key."],
    });
    expect(fake.commits).toHaveLength(before);
  });

  it('refuses a new card under a key that has review history (Phase 2 Task 7\'s review, I2)', async () => {
    const draft = edited(
      await opened(),
      { type: 'add-card' },
      { type: 'set-value', row: 'r2', side: 'English', value: 'water' },
      { type: 'set-value', row: 'r2', side: 'Hanzi', value: '水' },
      { type: 'set-value', row: 'r2', side: 'Pinyin', value: 'shuǐ' },
    );
    const before = fake.commits.length;
    expect(await saveDraft(draft, OPTIONS)).toEqual({
      kind: 'refused',
      reasons: ['New card 水: the key 水 already has review history, which the new card would take over. Choose another key.'],
    });
    expect(fake.commits).toHaveLength(before);
  });

  it("refuses to rewrite a log with lines it can't read, committing nothing (council R1)", async () => {
    fake.setFile(OWNER, 'decks', LOG_PATH, `${writeLog(REVIEWS)}a line from a newer app\n`);
    const draft = edited(await opened(), { type: 'set-value', row: 'r1', side: 'Hanzi', value: '茶叶' });
    const before = fake.commits.length;
    expect(await saveDraft(draft, OPTIONS)).toEqual({
      kind: 'failed',
      reason: expect.stringMatching(/^Not saved: hsk1\/chapter-3\.reviews\.tsv has lines this app can't read/),
    });
    expect(fake.commits).toHaveLength(before);
    expect(file(DECK_PATH)).toBe(DECK);
  });

  it('tries again after the branch moves, pausing 1 to 3 seconds first (council R11)', async () => {
    const pause = vi.fn(async (_ms: number) => undefined);
    const draft = edited(await opened(), { type: 'set-value', row: 'r0', side: 'English', value: 'hi' });
    fake.failNextPatch(422);
    expect((await saveDraft(draft, { now: SAVED_AT, pause })).kind).toBe('saved');
    expect(pause).toHaveBeenCalledTimes(1);
    expect(pause.mock.calls[0][0]).toBeGreaterThanOrEqual(1000);
    expect(pause.mock.calls[0][0]).toBeLessThanOrEqual(3000);
    expect(file(DECK_PATH)).toContain('hi|你好|nǐ hǎo');
  });

  it('refuses a swap of two keys', async () => {
    const draft = edited(
      await opened(),
      { type: 'set-value', row: 'r0', side: 'Hanzi', value: 'x' },
      { type: 'set-value', row: 'r1', side: 'Hanzi', value: '你好' },
      { type: 'set-value', row: 'r0', side: 'Hanzi', value: '茶' },
    );
    const result = await saveDraft(draft, OPTIONS);
    expect(result.kind).toBe('refused');
  });

  it('has nothing to save for a deck opened and left alone', async () => {
    const before = fake.commits.length;
    expect(await saveDraft(await opened(), OPTIONS)).toEqual({ kind: 'nothing' });
    expect(fake.commits).toHaveLength(before);
  });
});
```

  `src/github/commit.test.ts` (S40): add to the file's imports whichever of `afterEach`, `beforeEach`, `describe`, `expect`, `it`, `vi` (from `vitest`), `ConflictError`, `commitFiles`, `signIn`, `signOut` (from wherever the file imports `src/github`'s names; `'.'` is the barrel) and `FakeGitHub`, `fakeToken` (from `'../test/fake-github'`) it lacks, then append:

```ts
describe('a deck save that touches several files (S40)', () => {
  const OWNER = 'deck-owner';
  const REF = { owner: OWNER, repo: 'decks', branch: 'main' };
  const DECK = '#separator:Pipe\n#columns:English|Hanzi\nhello|你好\n';
  const LOG = '2026-11-01T10:00:00.000Z\t你好\treview\tEnglish>Hanzi\tgood\n';
  const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
  const MEDIA = 'hsk1/media/water-0123abcd.png';
  let fake: FakeGitHub;

  beforeEach(async () => {
    const token = fakeToken();
    fake = new FakeGitHub({
      login: OWNER,
      token,
      repos: [
        {
          owner: OWNER,
          repo: 'decks',
          branch: 'main',
          files: [
            { path: 'hsk1/ch3.txt', text: DECK },
            { path: 'hsk1/ch3.reviews.tsv', text: LOG },
          ],
        },
      ],
    });
    vi.stubGlobal('fetch', fake.fetch);
    await signIn(OWNER, token);
  });

  afterEach(() => {
    signOut();
  });

  const sha = (path: string) => fake.sha(OWNER, 'decks', path);

  function edit(deckSha: string | null | undefined) {
    return [
      { path: 'hsk1/ch3.txt', content: `${DECK}water|水\n`, expectedSha: deckSha },
      { path: 'hsk1/ch3.reviews.tsv', content: `${LOG}2026-11-30T10:00:00.000Z\t水\trename\t水儿\n`, expectedSha: sha('hsk1/ch3.reviews.tsv') },
      { path: MEDIA, content: PNG, expectedSha: null },
    ];
  }

  it('commits the deck, its log and an upload together when nothing changed', async () => {
    const result = await commitFiles(REF, edit(sha('hsk1/ch3.txt')), 'flashcards: edit hsk1/ch3 (1 added, 1 file uploaded)');
    expect(fake.commits.at(-1)?.message).toBe('flashcards: edit hsk1/ch3 (1 added, 1 file uploaded)');
    expect([...(fake.commits.at(-1)?.paths ?? [])].sort()).toEqual(['hsk1/ch3.reviews.tsv', 'hsk1/ch3.txt', MEDIA]);
    expect(result.shas['hsk1/ch3.txt']).toBe(sha('hsk1/ch3.txt'));
    expect(result.shas[MEDIA]).toBe(sha(MEDIA));
  });

  it('writes nothing when the deck changed on GitHub since it was loaded', async () => {
    const loadedSha = sha('hsk1/ch3.txt');
    fake.setFile(OWNER, 'decks', 'hsk1/ch3.txt', `${DECK}tea|茶\n`);
    const commits = fake.commits.length;
    const writesBefore = fake.calls.filter((call) => call.method !== 'GET').length;
    const error = await commitFiles(REF, edit(loadedSha), 'flashcards: edit hsk1/ch3 (1 added)').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConflictError);
    expect((error as ConflictError).path).toBe('hsk1/ch3.txt');
    expect(fake.commits).toHaveLength(commits);
    expect(fake.calls.filter((call) => call.method !== 'GET')).toHaveLength(writesBefore);
    expect(fake.file(OWNER, 'decks', 'hsk1/ch3.txt')).toBe(`${DECK}tea|茶\n`);
    expect(sha(MEDIA)).toBeUndefined();
  });

  it('writes nothing when a new deck would replace a file already there', async () => {
    const commits = fake.commits.length;
    const error = await commitFiles(REF, edit(null), 'flashcards: new deck hsk1/ch3 (2 cards)').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConflictError);
    expect((error as ConflictError).path).toBe('hsk1/ch3.txt');
    expect(fake.commits).toHaveLength(commits);
    expect(fake.file(OWNER, 'decks', 'hsk1/ch3.txt')).toBe(DECK);
  });

  it('writes nothing when the branch moves during the commit (a 422 "not a fast forward")', async () => {
    fake.failNextPatch(422);
    const commits = fake.commits.length;
    const error = await commitFiles(REF, edit(sha('hsk1/ch3.txt')), 'flashcards: edit hsk1/ch3 (1 added)').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConflictError);
    expect((error as ConflictError).path).toBeUndefined();
    expect(fake.commits).toHaveLength(commits);
    expect(fake.file(OWNER, 'decks', 'hsk1/ch3.txt')).toBe(DECK);
  });
});
```

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS="src/ui/editor/open.test.ts src/ui/editor/save.test.ts src/github/commit.test.ts"`. Expected: `open.test.ts` and `save.test.ts` FAIL with `Failed to resolve import "./open"` (and `"./save"`). The four S40 tests in `commit.test.ts` pin Phase 2's conflict check for a three-file commit and should pass already; if one fails, that is a Phase 2 bug: load `superpowers:systematic-debugging`, fix it in `src/github` in its own commit with "escaped from Phase 2 (Tier 1), found by Phase 5 Task 5's S40 test" in the body, under this task's review.
- [ ] **Step 3: Write the code.**

  `src/ui/editor/open.ts`:

```ts
// Opening a deck for editing: only from a repo the token can write to, always fresh from GitHub,
// and read without validation, so a deck with a repeated or empty key can be opened and fixed. The
// reader's warnings (lines it leaves out) come back to be shown (council R23). Reading is
// src/format's readDeck, by extension and without validation.
import { readDeck, type Issue } from '../../format';
import { NotFoundError, canWrite, readText, type RepoRef } from '../../github';
import { errorMessage } from '../library/messages';
import { deckLocation } from '../library/location';
import { openDraft, type Draft } from './draft';

export type OpenResult =
  | { kind: 'ok'; draft: Draft; warnings: string[] }
  | { kind: 'read-only' }
  | { kind: 'missing' }
  | { kind: 'unreadable'; errors: Issue[]; editUrl: string }
  | { kind: 'failed'; reason: string };

/** GitHub's own editor for the file: a link the user follows, never a request the app makes. */
export function githubEditUrl(repo: RepoRef, branch: string, path: string): string {
  const segments = path.split('/').map(encodeURIComponent).join('/');
  return `https://github.com/${repo.owner}/${repo.repo}/edit/${encodeURIComponent(branch)}/${segments}`;
}

const warningText = (issue: Issue) => (issue.line > 0 ? `Line ${issue.line}: ${issue.message}` : issue.message);

export async function openDeck(ref: RepoRef, path: string): Promise<OpenResult> {
  try {
    if (!(await canWrite(ref))) return { kind: 'read-only' };
    const location = await deckLocation(ref, path);
    const repo: RepoRef = { owner: ref.owner, repo: ref.repo, branch: location.branch };
    const { text, sha } = await readText(repo, path);
    const read = readDeck(text, path);
    if (!read.ok) return { kind: 'unreadable', errors: read.errors, editUrl: githubEditUrl(repo, location.branch, path) };
    const fetchedAt = new Date().toISOString();
    return {
      kind: 'ok',
      draft: openDraft({ id: location.id, repo, path, url: location.url, sha, deck: read.deck, flagged: [], fetchedAt }),
      warnings: read.warnings.map(warningText),
    };
  } catch (error) {
    if (error instanceof NotFoundError) return { kind: 'missing' };
    return { kind: 'failed', reason: errorMessage(error) };
  }
}

/** The draft for GitHub's version, after a conflict: "Use GitHub's version". */
export function reopen(
  draft: Draft,
  theirs: { text: string; sha: string },
): { ok: true; draft: Draft } | { ok: false; errors: Issue[] } {
  const read = readDeck(theirs.text, draft.target.path);
  if (!read.ok) return { ok: false, errors: read.errors };
  return {
    ok: true,
    draft: openDraft({
      id: draft.deckId,
      repo: draft.target.repo,
      path: draft.target.path,
      url: draft.url,
      sha: theirs.sha,
      deck: read.deck,
      flagged: [],
      fetchedAt: new Date().toISOString(),
      media: draft.media,
    }),
  };
}
```

  `src/ui/editor/save.ts`:

```ts
// Saving a draft: the checks first (validateDeck, then Phase 3's convertDeck: the text as written must
// read back as the same deck under the file's own name, council R6, and a table read without header
// lines gains them once the deck's name is no longer the file's, so a new name isn't lost), then one
// commit through src/progress's commitWithLogs: the deck at the sha it was opened at,
// its new uploads, and, when the review log is the user's, the log with the save's renames. A deck
// changed or deleted on GitHub comes back to be shown beside the user's text, unsaved. A log or a
// branch that moved is the helper's to re-read, merge and retry, pausing between tries.
// convert.ts alone, never the src/convert barrel, which brings the spreadsheet libraries (as the Library imports paths.ts).
import { convertDeck } from '../../convert/convert';
import { cardKey, validateDeck } from '../../format';
import { ConflictError, NotFoundError, listFiles, readText, type FileChange, type RepoRef } from '../../github';
import { commitWithLogs, loadReviewLogs, logIsMine, refreshLogs, renameEvents, type LogEvent } from '../../progress';
import { addUnsavedEvents, mediaKey, putDeck, putMedia, type LoadedDeck } from '../../store';
import { errorMessage } from '../library/messages';
import { deckOf, editMessage, hasChanges, keyRenames, linkedUploads, loadedOf, sideRenames, type Draft } from './draft';

export type SaveResult =
  | { kind: 'saved'; loaded: LoadedDeck; message: string }
  | { kind: 'nothing' }
  | { kind: 'refused'; reasons: string[] }
  | { kind: 'conflict'; mine: string; theirs: { text: string; sha: string } | null }
  | { kind: 'failed'; reason: string };

export interface SaveOptions {
  now?: Date;
  pause?: (ms: number) => Promise<void>; // passed to commitWithLogs; tests pass one that doesn't wait
}

async function readIfThere(repo: RepoRef, path: string): Promise<{ text: string; sha: string } | null> {
  try {
    return await readText(repo, path);
  } catch (error) {
    if (error instanceof NotFoundError) return null;
    throw error;
  }
}

/** The uploads still linked from a card and not already in the repo with the same content. */
async function uploadChanges(draft: Draft): Promise<FileChange[]> {
  const uploads = linkedUploads(draft);
  if (uploads.length === 0) return [];
  const present = new Map<string, string>();
  for (const folder of new Set(uploads.map((upload) => upload.path.slice(0, upload.path.lastIndexOf('/'))))) {
    for (const file of await listFiles({ ...draft.target.repo, folder })) present.set(file.path, file.sha);
  }
  return uploads
    .filter((upload) => present.get(upload.path) !== upload.sha)
    .map((upload) => ({ path: upload.path, content: upload.bytes, expectedSha: null }));
}

/** The keys of the cards this save adds: rows not in the deck as opened (the checks have refused an empty key). */
function addedKeys(draft: Draft): string[] {
  const deck = deckOf(draft);
  return draft.rows.filter((row) => row.original === null).map((row) => cardKey(deck, row.card));
}

/**
 * This save's rename lines, checked against the history the deck's log already has (council R9), with
 * the new cards' keys checked the same way (Phase 2 Task 7's review, I2).
 */
async function renamesFor(draft: Draft, loaded: LoadedDeck, mine: boolean, now: Date) {
  const keys = keyRenames(draft);
  const sides = sideRenames(draft);
  const added = addedKeys(draft);
  if (keys.length === 0 && sides.length === 0 && added.length === 0) return { ok: true as const, events: [] as LogEvent[] };
  if (mine) await refreshLogs([loaded]);
  const logged = (await loadReviewLogs([loaded])).get(loaded.id) ?? [];
  return renameEvents(keys, sides, now, logged, added);
}

export async function saveDraft(draft: Draft, options: SaveOptions = {}): Promise<SaveResult> {
  const now = options.now ?? new Date();
  const deck = deckOf(draft);
  const { repo, path } = draft.target;
  const written = convertDeck(deck, deck.format, { fileName: path });
  const problems = [...validateDeck(deck), ...(written.ok ? [] : written.errors)].map((issue) => issue.message);
  if (problems.length > 0 || !written.ok) return { kind: 'refused', reasons: problems };
  const { text } = written;
  if (!hasChanges(draft, text)) return { kind: 'nothing' };
  // The deck as written: a table that gained its header lines keeps them.
  const loaded: LoadedDeck = { ...loadedOf(draft, now.toISOString()), deck: written.deck };
  try {
    const mine = draft.baseSha !== null && (await logIsMine(loaded));
    const renames = await renamesFor(draft, loaded, mine, now);
    if (!renames.ok) return { kind: 'refused', reasons: [renames.reason] };
    const uploads = await uploadChanges(draft);
    const { shas } = await commitWithLogs(
      {
        repo,
        logs: mine && renames.events.length > 0 ? [{ deck: loaded, add: renames.events }] : [],
        extra: () => [{ path, content: text, expectedSha: draft.baseSha }, ...uploads],
        message: editMessage(draft),
      },
      { pause: options.pause },
    );
    // The save's rename lines in one write, so none is kept without the others (Phase 2 Q&A R19's writer).
    if (!mine && renames.events.length > 0) await addUnsavedEvents(draft.deckId, renames.events);
    // The committed uploads, kept under their sha so they show offline at once.
    const media = { ...loaded.media };
    for (const upload of linkedUploads(draft)) {
      media[upload.path] = upload.sha;
      await putMedia(mediaKey(repo, upload.path, upload.sha), new Blob([upload.bytes], { type: upload.type }));
    }
    const saved: LoadedDeck = { ...loaded, sha: shas[path] ?? null, media };
    await putDeck(saved);
    return { kind: 'saved', loaded: saved, message: editMessage(draft) };
  } catch (error) {
    if (!(error instanceof ConflictError) || error.path !== path) return { kind: 'failed', reason: errorMessage(error) };
    let current: { text: string; sha: string } | null;
    try {
      current = await readIfThere(repo, path);
    } catch (readError) {
      return { kind: 'failed', reason: errorMessage(readError) };
    }
    if (draft.baseSha !== null) return { kind: 'conflict', mine: text, theirs: current };
    if (current === null) return { kind: 'failed', reason: errorMessage(error) };
    return {
      kind: 'refused',
      reasons: [`${path} already exists in ${repo.owner}/${repo.repo}. Choose another file name, or open that deck to edit it.`],
    };
  }
}
```

  `docs/architecture.md`: after the *Removing a repo* section, before *Module interfaces*, add the section:

````markdown
## Editing and saving a deck

Built in Phase 5. The editor reads the deck fresh, edits a draft on the device, and saves it in one
commit only if the deck is unchanged on GitHub.

```mermaid
sequenceDiagram
  autonumber
  participant E as Editor (src/ui/editor)
  participant P as src/progress
  participant G as src/github
  participant S as src/store
  E->>G: canWrite(repo), readText(deck) → text, sha
  Note over E,S: edits in the grid or the card view, kept on the device (keepDraft),<br/>uploads wait in the draft, stored under a key without sha for the preview
  E->>E: validateDeck, convertDeck (read back under the file's own name)
  E->>P: refreshLogs, loadReviewLogs → renameEvents (refused onto a name with history)
  E->>P: commitWithLogs(deck @ its sha + new uploads, log + renames)
  P->>G: commitFiles (log re-read, merged and retried, 1–3 s apart)
  alt the deck changed on GitHub (ConflictError.path is the deck)
    G-->>E: ConflictError, at once
    E->>G: readText(deck) → their version
    Note over E: both versions shown: use GitHub's, and mine stays to copy
  else saved
    G-->>P: commitSha, shas
    P->>S: the committed log cached, by Phase 7 Task 8's one writer
    E->>S: putDeck(new sha), putMedia(uploads), addUnsavedEvents(renames) when the log isn't mine, dropDraft
  end
```
````

- [ ] **Step 4: Run the checks; they pass.** `make check` (the suite, the suite again under `TZ=UTC`, lint, the leak scan, the build and the browser tests). Expected: all green.
- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
feat(editor): 🤖 open decks fresh and save them in one guarded commit

openDeck opens a deck from a repo the token can write to, fresh from
GitHub and before validation, with the reader's warnings (council R23).
saveDraft refuses what validateDeck or convertDeck's read-back under
the file's own name finds (S39, council R6; a header-less table whose
deck was renamed gains its header lines, so the name is kept) and a
rename onto a name with history (council R9), then commits
through commitWithLogs (council Y9): the deck at the sha it was opened
at, its new uploads (S42) and, when the log is the user's, the log with
the save's rename lines (S41, S56). A deck changed or deleted on GitHub
returns both versions and saves nothing (S40); a log or branch that
moved is the helper's to re-read and retry, pausing (council R11); a log
with unreadable lines is never rewritten (council R1). A new deck's
path must be free (S43).

Failing first: <the first failure line from Step 2>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Task 5
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
git add src/ui/editor/open.ts \
  src/ui/editor/save.ts \
  src/ui/editor/open.test.ts \
  src/ui/editor/save.test.ts \
  src/github/commit.test.ts \
  docs/architecture.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

  Expected: the trailers show `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Task 5`.
- [ ] **Step 6: Review, look forward, close.**
  1. **Backward review.** **Tier 1:** Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from the task's base, `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, Standards and Spec in two subagents, plus the security checklist (secrets, permissions, network exposure, failing closed, injection, logging), one line each under `Rounds:`; at most one re-review, with superpowers' `re-review-prompt.md`. Say at dispatch: "Tier 1: two-axis code-review plus the security checklist, one re-review at most." Give the reviewers this task, the spec's rows for S39, S40, S41, S42, S43 and S56 and the spec. Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Fixes are their own commits, `fix(editor): 🤖 …` with this task's `Plan:` trailer. Grep the docs for any name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.
  2. **Forward review.** Tasks 6 to 10 consume `openDeck`, `saveDraft`, `SaveResult`, `reopen` and `OpenResult.warnings`; Phase 6 (Android) runs the same code, so check its plan names nothing here differently. Rewrite now, in this plan, every later listing that uses something this task changed, and name each under `Forward:`.
  3. **Docs.** `docs/architecture.md` gains the diagram (Step 3). In the spec's scenario table: S41 and S56: status `built`, Phase and task `Phase 5, Tasks 2 and 5` (S56: "Phase 2 (log); Phase 5, Tasks 1, 2 and 5 (editor)"); S39, S40, S42, S43: `Task 5` added.
  4. **Close.** In this plan: tick this task's boxes; set **Now** to `Task 6: The Editor page and the grid view, open.`; add any `> **Built differently** …` note at the task's head and its `**Ruling:**` lines; put deferred findings on the phase-end list. Then the close commit:

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
docs(plan): 🤖 close Task 5: Opening and saving: one commit, refused if the deck changed

Drift: <how the build departed from the listing, and why; or "none">
Rulings: opened fresh and before validation, warnings passed on (planning); uploads in the save commit, stored under their sha after (planning); R9 checked against the device history after refreshLogs, device log when not mine (planning)
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <the later listings rewritten, by task, and how; or "none">
Tier: 1
Rounds: <the reviews and re-reviews run; then the security checklist, one item per line: fine, a finding, or not applicable and why>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Task 5
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
git add docs/superpowers/plans/2026-11-30-flashcards-phase-5.md docs/superpowers/specs/2026-11-30-flashcards-design.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

  5. **Ledger.** Only now add `Task 5: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) to `.superpowers/sdd/2026-11-30-flashcards-phase-5/progress.md`.
  6. **CI.** The task is closed once a run on its closing commit, or a later one on `phase-5`, is green; a red run first reopens the newest task closed before it (`docs(plan): 🤖 reopen Task N: CI red`).

***

### Task 6: The Editor page and the grid view

> **Forward (Phase 3 end):** `pages.tsx` gained Phase 3's Import / Export entry and import (the Phase 2 end note's "unchanged since Phase 1", no longer true, is gone): Step 3's entry goes after the Library's, before Import / Export, and the file's `react` import, type-only, becomes `import { lazy, type ComponentType } from 'react';`. "Your decks" leaves out bundled decks by `isBuiltin`, not by a null `sha`, which a repo deck Import replaced also has until the next refresh.

> **Forward (Phase 2 end):** `useAppData()` is checked against `src/ui/AppData.tsx` at 45968cb:
> `{ decks: LoadedDeck[]; settings; ready; reloadDecks; setSettings }`, with no `DeckSummary`. The
> Phase 2 start note said so, but the listing still named a deck by `summary.name`, which
> `LoadedDeck` hasn't (`tsc` refuses it): "Your decks" now names it by `deck.settings.deck`, or
> its path when that is blank, and the Consumes line gives the shape as built. The sign-in gate and
> its e2e helpers stay as the Phase 2 start note says (Phase 7's).

> **Forward (Phase 2 start):** the page's sign-in gate (`signedIn`) and its e2e's `fakeToken` and
> `signInAs` come with Phase 7: until then the page opens a deck the device keeps, with no sign-in.
> Phase 2's Task 8a no longer keeps per-deck summaries (Phase 2 start council, simplicity 3; spec
> S67): `useAppData().decks` stays Phase 1's `LoadedDeck[]`, with every card, and there is no
> `DeckSummary`, `listDeckSummaries` or `useAppData().loadDecks`. So the Forward (Phase 1 end) note
> below no longer holds: the page reads `useAppData().decks` as `LoadedDeck[]`.

**Tier:** 2 · **Scenarios:** S39 (the refusal shown)

> **Forward (Phase 1 end):** Phase 2's Task 8a keeps only per-deck summaries in `useAppData().decks` (`DeckSummary`: the deck's `name`, no `deck`), so `EditorPage`'s "Your decks" names each deck by `name`. The list leaves out bundled decks by their null `sha`, which Phase 1's in-memory bundled decks (ruling R6) still have.

Listing run: at Phase 5's start (consumes code from Phases 1–4).

**Files:**
- Create: `src/ui/editor/EditorPage.tsx`, `src/ui/editor/DeckEditor.tsx`, `src/ui/editor/GridView.tsx`, `src/ui/editor/SideInput.tsx`, `src/ui/editor/Notice.tsx`, `src/ui/editor/editor.css`
- Modify: `src/ui/pages.tsx` (a lazy entry, council Y4)
- Test: `e2e/editor.spec.ts`

**Interfaces:**
- Consumes: Phase 1's `PAGES` (`src/ui/pages.tsx`; `Page.Component` is a React `ComponentType`, and `App.tsx` wraps the page in `<Suspense>`), `href(path)` (`src/ui/router.ts`), `useAppData(): { decks: LoadedDeck[]; settings: Settings; ready: boolean; reloadDecks(): Promise<void>; setSettings(s: Settings): Promise<void> }` (`src/ui/AppData.tsx`; every deck whole, its name in `deck.settings.deck`; bundled decks, from memory, pasted and imported ones, and a repo deck Import replaced until the Library's next refresh (Phase 3 Q&A R3) have `sha: null`); Phase 1's `isBuiltin(loaded)` (`src/ui/library/builtin.ts`: a deck bundled with the app); Phase 2's `signedIn(): string | null`, the `#/signin` page, and `e2e/fake-github.ts` (`fakeGitHub(page, repos, { login, token }): Promise<FakeGitHub>`, `signInAs(page, login, token)`) with `fakeToken()`; Tasks 3 and 5.
- Produces: `export function EditorPage(): JSX.Element` (`src/ui/editor/EditorPage.tsx`); `export type Edit = (...actions: EditAction[]) => void` and `DeckEditor({ initial, initialNotice?, onClose })` (`src/ui/editor/DeckEditor.tsx`); `Notice`, `NoticeContent` (`src/ui/editor/Notice.tsx`); `SideInput` (`src/ui/editor/SideInput.tsx`). Tasks 7 to 10 edit these.

**Ruling (planning, decided without Dan):** the start screen lists the decks the Library fetched from the signed-in login's own repos, and opens any other deck file by repo and path. Decks bundled with the app (`isBuiltin`) are not listed: they change through this repo's phase PRs. Cost if wrong: one more step to open a bundled deck.

**Ruling (planning, decided without Dan):** Save is the only thing that commits. A save with nothing changed commits nothing ("Nothing to save"), so a hand-written deck is tidied only by its first save with an edit (S44). Cost if wrong: none found.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [ ] **Step 1: Write the failing test,** `e2e/editor.spec.ts`:

```ts
import { expect, test, type Page } from '@playwright/test';
import { fakeToken } from '../src/test/fake-github';
import { fakeGitHub, signInAs } from './fake-github';

test.use({ serviceWorkers: 'block' });

const OWNER = 'deck-owner';
const DECK = [
  '#separator:Pipe',
  '#deck:HSK 1 · chapter 3',
  '#key:Hanzi',
  '#columns:English|Hanzi|Pinyin',
  'hello|你好|nǐ hǎo',
  'tea|茶|chá',
  '',
].join('\n');

async function start(page: Page, files: { path: string; text: string }[]) {
  const token = fakeToken();
  const fake = await fakeGitHub(page, [{ owner: OWNER, repo: 'decks', branch: 'main', files }], { login: OWNER, token });
  await signInAs(page, OWNER, token);
  await page.goto('#/editor');
  return fake;
}

async function openDeck(page: Page, path: string) {
  const form = page.getByRole('form', { name: 'Open a deck file' });
  await form.getByLabel('Repo').fill(`${OWNER}/decks`);
  await form.getByLabel('Deck file').fill(path);
  await form.getByRole('button', { name: 'Open', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeVisible();
}

async function save(page: Page) {
  await page.getByRole('button', { name: 'Save', exact: true }).click();
}

test('a grid edit is saved to GitHub in one commit', async ({ page }) => {
  const fake = await start(page, [{ path: 'hsk1/chapter-3.txt', text: DECK }]);
  await openDeck(page, 'hsk1/chapter-3.txt');
  const commits = fake.commits.length;
  await page.getByLabel('English, card 2').fill('tea (the drink)');
  await save(page);
  await expect(page.getByText('Saved: flashcards: edit hsk1/chapter-3 (1 changed)')).toBeVisible();
  expect(fake.commits).toHaveLength(commits + 1);
  expect(fake.file(OWNER, 'decks', 'hsk1/chapter-3.txt')).toContain('tea (the drink)|茶|chá');
});

test('S39: a save with an empty key is refused with the reason, committing nothing', async ({ page }) => {
  const fake = await start(page, [{ path: 'hsk1/chapter-3.txt', text: DECK }]);
  await openDeck(page, 'hsk1/chapter-3.txt');
  const commits = fake.commits.length;
  await page.getByLabel('Hanzi, card 2').fill('');
  await save(page);
  await expect(page.getByRole('alert')).toContainText('Card 2 has an empty key (Hanzi).');
  expect(fake.commits).toHaveLength(commits);
});
```

- [ ] **Step 2: Run it; watch it fail.** `make e2e ARGS=e2e/editor.spec.ts`. Expected: FAIL, both tests timing out on `getByRole('form', { name: 'Open a deck file' })`: there is no `#/editor` page yet.
- [ ] **Step 3: Write the code.**

  `src/ui/editor/Notice.tsx`:

```tsx
export interface NoticeContent {
  tone: 'ok' | 'error';
  title?: string;
  lines: string[];
}

/** A message above the editor: an alert for a refusal or failure, a status line otherwise. */
export function Notice({ content, onDismiss }: { content: NoticeContent; onDismiss: () => void }) {
  return (
    <div className={`notice notice-${content.tone}`} role={content.tone === 'error' ? 'alert' : 'status'}>
      {content.title && <strong>{content.title}</strong>}
      {content.lines.length === 1 ? (
        <p>{content.lines[0]}</p>
      ) : (
        <ul>
          {content.lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
      <button type="button" onClick={onDismiss}>
        Dismiss
      </button>
    </div>
  );
}
```

  `src/ui/editor/SideInput.tsx`:

```tsx
import { useState } from 'react';
import type { Edit } from './DeckEditor';
import type { Draft, Row } from './draft';

/** One side of one card, as typed text; the tags side is a line of space-separated tags. */
export function SideInput({ draft, row, side, label, edit }: { draft: Draft; row: Row; side: string; label: string; edit: Edit }) {
  if (side === draft.settings.tags) {
    return (
      <TagsInput
        key={row.id}
        tags={row.card.tags}
        label={label}
        onChange={(value) => edit({ type: 'set-value', row: row.id, side, value })}
      />
    );
  }
  const value = row.card.values[side] ?? '';
  return (
    <textarea
      aria-label={label}
      value={value}
      rows={Math.min(8, Math.max(1, value.split('\n').length))}
      onChange={(event) => edit({ type: 'set-value', row: row.id, side, value: event.target.value })}
    />
  );
}

// Keeps its own text, so a trailing space survives while typing the next tag.
function TagsInput({ tags, label, onChange }: { tags: string[]; label: string; onChange: (value: string) => void }) {
  const [text, setText] = useState(tags.join(' '));
  return (
    <input
      aria-label={label}
      value={text}
      placeholder="space-separated"
      onChange={(event) => {
        setText(event.target.value);
        onChange(event.target.value);
      }}
    />
  );
}
```

  `src/ui/editor/GridView.tsx`:

```tsx
import type { Edit } from './DeckEditor';
import type { Draft } from './draft';
import { SideInput } from './SideInput';

/** Every card as a row and every side as a column: for vocab decks with short sides. */
export function GridView({ draft, edit }: { draft: Draft; edit: Edit }) {
  const { sides, key, tags } = draft.settings;
  return (
    <div className="grid-scroll">
      <table className="editor-grid">
        <thead>
          <tr>
            <th scope="col">#</th>
            {sides.map((side) => (
              <th scope="col" key={side}>
                {side}
                {key.includes(side) ? ' (key)' : ''}
                {side === tags ? ' (tags)' : ''}
              </th>
            ))}
            <th scope="col">Card</th>
          </tr>
        </thead>
        <tbody>
          {draft.rows.map((row, i) => (
            <tr key={row.id}>
              <th scope="row">{i + 1}</th>
              {sides.map((side) => (
                <td key={side}>
                  <SideInput draft={draft} row={row} side={side} label={`${side}, card ${i + 1}`} edit={edit} />
                </td>
              ))}
              <td className="row-actions">
                <button type="button" aria-label={`Move card ${i + 1} up`} disabled={i === 0} onClick={() => edit({ type: 'move-card', row: row.id, by: -1 })}>
                  ↑
                </button>
                <button
                  type="button"
                  aria-label={`Move card ${i + 1} down`}
                  disabled={i === draft.rows.length - 1}
                  onClick={() => edit({ type: 'move-card', row: row.id, by: 1 })}
                >
                  ↓
                </button>
                <button type="button" aria-label={`Delete card ${i + 1}`} onClick={() => edit({ type: 'delete-card', row: row.id })}>
                  Delete
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button type="button" onClick={() => edit({ type: 'add-card' })}>
        Add card
      </button>
    </div>
  );
}
```

  `src/ui/editor/DeckEditor.tsx`:

```tsx
import { useState } from 'react';
import { useAppData } from '../AppData';
import { applyEdits, hasChanges, openDraft, type Draft, type EditAction } from './draft';
import { GridView } from './GridView';
import { Notice, type NoticeContent } from './Notice';
import { saveDraft } from './save';

/** Applies edits to the draft, in order; a refusal shows its reason and changes nothing. */
export type Edit = (...actions: EditAction[]) => void;

export function DeckEditor({
  initial,
  initialNotice = null,
  onClose,
}: {
  initial: Draft;
  initialNotice?: NoticeContent | null;
  onClose: () => void;
}) {
  const { reloadDecks } = useAppData();
  const [draft, setDraft] = useState(initial);
  const [notice, setNotice] = useState<NoticeContent | null>(initialNotice);
  const [saving, setSaving] = useState(false);
  const dirty = hasChanges(draft);

  const edit: Edit = (...actions) => {
    const trial = applyEdits(draft, actions);
    if (!trial.ok) {
      setNotice({ tone: 'error', lines: [trial.reason] });
      return;
    }
    setDraft((current) => {
      const result = applyEdits(current, actions);
      return result.ok ? result.draft : current;
    });
  };

  const save = async () => {
    setSaving(true);
    setNotice(null);
    const result = await saveDraft(draft);
    setSaving(false);
    switch (result.kind) {
      case 'saved':
        setDraft(openDraft(result.loaded));
        setNotice({ tone: 'ok', lines: [`Saved: ${result.message}`] });
        await reloadDecks();
        return;
      case 'nothing':
        setNotice({ tone: 'ok', lines: ['Nothing to save: the deck is as it was opened.'] });
        return;
      case 'refused':
        setNotice({ tone: 'error', title: 'Not saved', lines: result.reasons });
        return;
      case 'failed':
        setNotice({ tone: 'error', title: 'Not saved', lines: [result.reason] });
        return;
      case 'conflict':
        setNotice({ tone: 'error', title: 'Not saved', lines: ['This deck changed on GitHub since you opened it.'] });
        return;
    }
  };

  const close = () => {
    if (!dirty || window.confirm('Close this deck without saving your changes?')) onClose();
  };

  const { repo, path } = draft.target;
  return (
    <section className="deck-editor" aria-label={`Editing ${path}`}>
      <header className="editor-bar">
        <div>
          <h1>{draft.settings.deck || path}</h1>
          <p className="muted">
            {repo.owner}/{repo.repo}: {path}
            {draft.baseSha === null ? ' (new: not on GitHub until you save)' : ''}
          </p>
        </div>
        <span className="muted">{dirty ? 'Changes not saved' : 'No unsaved changes'}</span>
        <button type="button" onClick={() => void save()} disabled={saving}>
          {saving ? 'Saving…' : 'Save'}
        </button>
        <button type="button" onClick={close}>
          Close
        </button>
      </header>
      {notice && <Notice content={notice} onDismiss={() => setNotice(null)} />}
      <fieldset className="editor-body" disabled={saving}>
        <GridView draft={draft} edit={edit} />
      </fieldset>
    </section>
  );
}
```

  `src/ui/editor/EditorPage.tsx`:

```tsx
import { useState, type FormEvent } from 'react';
import { signedIn, type RepoRef } from '../../github';
import { useAppData } from '../AppData';
import { isBuiltin } from '../library/builtin';
import { href } from '../router';
import { DeckEditor } from './DeckEditor';
import type { Draft } from './draft';
import type { NoticeContent } from './Notice';
import { openDeck, type OpenResult } from './open';
import './editor.css';

type Problem = Exclude<OpenResult, { kind: 'ok' }>;
type Screen =
  | { kind: 'start' }
  | { kind: 'opening' }
  | { kind: 'editing'; draft: Draft; notice: NoticeContent | null }
  | { kind: 'problem'; problem: Problem };

const REPO = /^([^/\s]+)\/([^/\s]+)$/;

/** #/editor: pick a deck to edit, then edit it. Loaded only when visited (council Y4). */
export function EditorPage() {
  const { decks } = useAppData();
  const [screen, setScreen] = useState<Screen>({ kind: 'start' });
  const login = signedIn();
  if (login === null) {
    return (
      <section className="editor-start">
        <h1>Editor</h1>
        <p>
          The editor saves decks to GitHub with your token. <a href={href('/signin')}>Sign in</a> first.
        </p>
      </section>
    );
  }
  if (screen.kind === 'editing') {
    return (
      <DeckEditor
        key={screen.draft.deckId}
        initial={screen.draft}
        initialNotice={screen.notice}
        onClose={() => setScreen({ kind: 'start' })}
      />
    );
  }

  /** Opens a draft, showing the reader's warnings (council R23). */
  const begin = (draft: Draft, warnings: string[]) => {
    const notice: NoticeContent | null =
      warnings.length > 0 ? { tone: 'ok', title: 'Opened, with lines a save leaves out', lines: warnings } : null;
    setScreen({ kind: 'editing', draft, notice });
  };
  const open = async (repo: RepoRef, path: string) => {
    setScreen({ kind: 'opening' });
    const result = await openDeck(repo, path);
    if (result.kind === 'ok') begin(result.draft, result.warnings);
    else setScreen({ kind: 'problem', problem: result });
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const repo = REPO.exec(String(form.get('repo') ?? '').trim());
    const path = String(form.get('path') ?? '').trim().replace(/^\/+/, '');
    const branch = String(form.get('branch') ?? '').trim();
    if (!repo || path === '') {
      setScreen({ kind: 'problem', problem: { kind: 'failed', reason: "Give the repo as owner/name, and the deck file's path in it." } });
      return;
    }
    void open({ owner: repo[1], repo: repo[2], ...(branch ? { branch } : {}) }, path);
  };
  // Decks the Library fetched from this login's own repos; decks bundled with the app are edited in its repo. Not
  // by sha: a repo deck Import replaced here has sha null until the next refresh (Phase 3 Q&A R3).
  const editable = decks.flatMap((d) => (d.repo !== null && !isBuiltin(d) && d.repo.owner === login ? [{ summary: d, repo: d.repo }] : []));

  return (
    <section className="editor-start">
      <h1>Editor</h1>
      {screen.kind === 'opening' && <p role="status">Opening…</p>}
      {screen.kind === 'problem' && <OpenProblem problem={screen.problem} />}
      {editable.length > 0 && (
        <>
          <h2>Your decks</h2>
          <ul className="deck-list">
            {editable.map(({ summary, repo }) => (
              <li key={summary.id}>
                <button type="button" onClick={() => void open(repo, summary.path)}>
                  Edit {summary.deck.settings.deck || summary.path}
                </button>{' '}
                <span className="muted">
                  {repo.owner}/{repo.repo}: {summary.path}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <form aria-label="Open a deck file" onSubmit={submit}>
        <h2>Open a deck file</h2>
        <label>
          Repo
          <input name="repo" placeholder="owner/name" required />
        </label>
        <label>
          Branch
          <input name="branch" placeholder="the default branch" />
        </label>
        <label>
          Deck file
          <input name="path" placeholder="hsk1/chapter-3.txt" required />
        </label>
        <button type="submit">Open</button>
      </form>
    </section>
  );
}

function OpenProblem({ problem }: { problem: Problem }) {
  switch (problem.kind) {
    case 'read-only':
      return <p role="alert">This token can't write to that repo, so its decks can't be edited here.</p>;
    case 'missing':
      return <p role="alert">That repo has no such file.</p>;
    case 'failed':
      return <p role="alert">{problem.reason}</p>;
    case 'unreadable':
      return (
        <div role="alert">
          <p>That file can't be read as a deck:</p>
          <ul>
            {problem.errors.map((issue) => (
              <li key={`${issue.line}:${issue.message}`}>
                {issue.line > 0 ? `Line ${issue.line}: ` : ''}
                {issue.message}
              </li>
            ))}
          </ul>
          <p>
            <a href={problem.editUrl} target="_blank" rel="noopener noreferrer">
              Fix it in GitHub's editor
            </a>
          </p>
        </div>
      );
  }
}
```

  `src/ui/editor/editor.css`:

```css
/* The deck editor's layout. Colours and fonts come from the app's own stylesheet. */
.editor-start form,
.editor-start .deck-list {
  display: grid;
  gap: 0.5rem;
  max-width: 32rem;
}
.editor-start label,
.settings-fields label {
  display: grid;
  gap: 0.25rem;
}
.editor-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
}
.editor-bar > div:first-child {
  flex: 1 1 16rem;
}
.editor-body {
  border: 0;
  padding: 0;
  margin: 0;
  min-width: 0;
}
.notice {
  border: 1px solid currentColor;
  border-radius: 0.5rem;
  padding: 0.5rem 0.75rem;
  margin: 0.75rem 0;
}
.settings-fields {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
  gap: 0.75rem;
}
.side-row,
.direction,
.card-nav {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  margin: 0.25rem 0;
}
.grid-scroll {
  overflow-x: auto;
}
.editor-grid {
  border-collapse: collapse;
}
.editor-grid th,
.editor-grid td {
  padding: 0.25rem;
  text-align: left;
  vertical-align: top;
}
.editor-grid textarea,
.editor-grid input {
  width: 100%;
  min-width: 8rem;
  font: inherit;
}
.side-pair {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 1rem;
  margin-bottom: 1rem;
}
.side-pair textarea,
.side-pair input:not([type='file']) {
  width: 100%;
  font: inherit;
}
.side-preview {
  border: 1px dashed currentColor;
  border-radius: 0.5rem;
  padding: 0.5rem;
  min-height: 2.5rem;
  overflow-wrap: anywhere;
}
@media (max-width: 40rem) {
  .side-pair {
    grid-template-columns: minmax(0, 1fr);
  }
}
```

  `src/ui/pages.tsx`: its `react` import, `import type { ComponentType } from 'react';`, becomes the first line below, and the entry goes in `PAGES` after the Library's, before Phase 3's Import / Export (the spec's order: Study, Library, Editor, Import / Export, Guide, About, Settings). The page loads only when visited, so the study path never downloads the editor (council Y4; Phase 3's Import / Export page is imported directly and loads its panels lazily inside, which suits a page with a static shell; the editor has none):

```tsx
import { lazy, type ComponentType } from 'react';

  { path: '/editor', label: 'Editor', nav: true, Component: lazy(() => import('./editor/EditorPage').then((m) => ({ default: m.EditorPage }))) },
```

- [ ] **Step 4: Run the checks; they pass.** `make check` (the suite, the suite again under `TZ=UTC`, lint, the leak scan, the build and the browser tests). Expected: all green.
- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
feat(editor): 🤖 add the Editor page with the grid view

#/editor, loaded lazily (council Y4), opens a deck by repo and path or
from the decks the Library fetched from the signed-in login's repos, and
shows the reader's warnings (council R23). The deck is edited in a grid,
a row per card; Save runs the checks and shows a refusal's reasons (S39),
or commits. The page joins the nav.

Failing first: <the first failure line from Step 2>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Task 6
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
git add src/ui/editor/EditorPage.tsx \
  src/ui/editor/DeckEditor.tsx \
  src/ui/editor/GridView.tsx \
  src/ui/editor/SideInput.tsx \
  src/ui/editor/Notice.tsx \
  src/ui/editor/editor.css \
  src/ui/pages.tsx \
  e2e/editor.spec.ts
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

  Expected: the trailers show `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Task 6`.
- [ ] **Step 6: Review, look forward, close.**
  1. **Backward review.** **Tier 2:** Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from the task's base, `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, Standards and Spec in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Say at dispatch: "Tier 2: two-axis code-review, fixes for Critical and Important." Give the reviewers this task, the spec's rows for S39 and the spec. Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Fixes are their own commits, `fix(editor): 🤖 …` with this task's `Plan:` trailer. Grep the docs for any name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.
  2. **Forward review.** Tasks 7 to 10 edit `DeckEditor.tsx` and `EditorPage.tsx` by exact replacement: re-check each replaced block against the files as built, and rewrite those listings if they drifted. Rewrite now, in this plan, every later listing that uses something this task changed, and name each under `Forward:`.
  3. **Docs.** None: the screens are UI-internal, under Task 3's one line. In the spec's scenario table: S39: status `built`, Phase and task `Phase 5, Tasks 1, 5 and 6`.
  4. **Close.** In this plan: tick this task's boxes; set **Now** to `Task 7: The card view, previews and the settings panel, open.`; add any `> **Built differently** …` note at the task's head and its `**Ruling:**` lines; put deferred findings on the phase-end list. Then the close commit:

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
docs(plan): 🤖 close Task 6: The Editor page and the grid view

Drift: <how the build departed from the listing, and why; or "none">
Rulings: decks listed from the login's own repos, bundled decks left out (planning); Save the only commit, a no-change save commits nothing (planning)
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <the later listings rewritten, by task, and how; or "none">
Tier: 2
Rounds: <the reviews and re-reviews run>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Task 6
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
git add docs/superpowers/plans/2026-11-30-flashcards-phase-5.md docs/superpowers/specs/2026-11-30-flashcards-design.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

  5. **Ledger.** Only now add `Task 6: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) to `.superpowers/sdd/2026-11-30-flashcards-phase-5/progress.md`.
  6. **CI.** The task is closed once a run on its closing commit, or a later one on `phase-5`, is green; a red run first reopens the newest task closed before it (`docs(plan): 🤖 reopen Task N: CI red`).

***

### Task 7: The card view, previews and the settings panel

**Tier:** 2 · **Scenarios:** S38, and council G1 (a key of several sides chosen in the editor)

> **Forward (Phase 1 end):** Phase 1's `SideValue` takes `allowOnlineVoices?: boolean | null` and `onOnlineVoices?(allow)` (phase Q&A item 1, wave 4b): left out, it treats online voices as off, so a preview's Play on a `tts:` side would say they are off even when Settings allows them. The card view's previews now pass Settings' `allowOnlineVoices`, and `onOnlineVoices` once the stored settings are read (`ready`), as Study does, so Play asks the first time only an online voice speaks the side's language. Each preview also stays inside Phase 1's per-side limits (ruling R1): a side over them shows as its text, with the reason.

Listing run: at Phase 5's start (consumes code from Phases 1–4).

**Files:**
- Create: `src/ui/editor/CardView.tsx`, `src/ui/editor/SettingsPanel.tsx`
- Modify: `src/ui/editor/DeckEditor.tsx` (five replacements)
- Test: `e2e/editor.spec.ts` (two tests appended)

**Interfaces:**
- Consumes: Phase 1's `<SideValue value deck autoplay? allowOnlineVoices? onOnlineVoices? />` (`src/render`), which finds a relative image's stored copy by `mediaKey` from `LoadedDeck.media`, shows an SVG from a `data:` URL (council S5), treats a missing `allowOnlineVoices` as off, and asks on Play only when given `onOnlineVoices`; `useAppData(): { settings; setSettings(s): Promise<void>; ready; … }` (`src/ui/AppData.tsx`; `settings.allowOnlineVoices: boolean | null`); `Direction` (`src/format`); Task 3's `loadedOf`, `Draft`; Task 6's `Edit`, `SideInput`.
- Produces: `CardView({ draft, edit })` and `SettingsPanel({ draft, edit })` (UI-internal); Task 9 edits `CardView`.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [ ] **Step 1: Write the failing tests.** `e2e/editor.spec.ts`: append

```ts
test('S38: the grid and the card view make the same deck, and previews follow typing', async ({ page }) => {
  const fake = await start(page, [
    { path: 'hsk1/grid.txt', text: DECK },
    { path: 'hsk1/cards.txt', text: DECK },
  ]);

  await openDeck(page, 'hsk1/grid.txt');
  await page.getByLabel('Pinyin, card 1').fill('nǐ hǎo!');
  await page.getByLabel('English, card 2').fill('tea (the drink)');
  await save(page);
  await expect(page.getByText('Saved: flashcards: edit hsk1/grid (2 changed)')).toBeVisible();
  await page.getByRole('button', { name: 'Close', exact: true }).click();

  await openDeck(page, 'hsk1/cards.txt');
  await page.getByRole('button', { name: 'Cards', exact: true }).click();
  const card = page.getByRole('region', { name: 'Card', exact: true });
  await card.getByLabel('Pinyin', { exact: true }).fill('nǐ hǎo!');
  await expect(card.getByRole('region', { name: 'Preview of Pinyin' })).toContainText('nǐ hǎo!');
  await card.getByRole('button', { name: 'Next', exact: true }).click();
  await card.getByLabel('English', { exact: true }).fill('tea (the drink)');
  await expect(card.getByRole('region', { name: 'Preview of English' })).toContainText('tea (the drink)');
  await save(page);
  await expect(page.getByText('Saved: flashcards: edit hsk1/cards (2 changed)')).toBeVisible();

  expect(fake.file(OWNER, 'decks', 'hsk1/cards.txt')).toBe(fake.file(OWNER, 'decks', 'hsk1/grid.txt'));
  expect(fake.file(OWNER, 'decks', 'hsk1/grid.txt')).toContain('tea (the drink)|茶|chá');
});

test('council G1: a key of two sides is chosen in the settings and saved', async ({ page }) => {
  const fake = await start(page, [{ path: 'hsk1/chapter-3.txt', text: DECK }]);
  await openDeck(page, 'hsk1/chapter-3.txt');
  await page.getByText('Deck settings, sides and directions').click();
  await page.getByLabel('Key includes Pinyin').check();
  await save(page);
  await expect(page.getByText('Saved: flashcards: edit hsk1/chapter-3 (settings changed)')).toBeVisible();
  expect(fake.file(OWNER, 'decks', 'hsk1/chapter-3.txt')).toContain('#key:Hanzi,Pinyin');
});
```

- [ ] **Step 2: Run them; watch them fail.** `make e2e ARGS=e2e/editor.spec.ts`. Expected: Task 6's tests pass; S38 times out on `getByRole('button', { name: 'Cards', exact: true })`, and G1 on `getByText('Deck settings, sides and directions')`.
- [ ] **Step 3: Write the code.**

  `src/ui/editor/CardView.tsx`:

```tsx
import { useState } from 'react';
import { SideValue } from '../../render';
import { useAppData } from '../AppData';
import type { Edit } from './DeckEditor';
import { loadedOf, type Draft } from './draft';
import { SideInput } from './SideInput';

/** One card at a time, each side's text beside a live preview: for long sides. */
export function CardView({ draft, edit }: { draft: Draft; edit: Edit }) {
  const [index, setIndex] = useState(0);
  const { settings, setSettings, ready } = useAppData();
  // A tts: preview speaks as Study does: with Settings' online-voices answer, asking for it the first
  // time only an online voice speaks the language, once the stored settings are read (phase 1 Q&A 1).
  const onOnlineVoices = ready ? (allow: boolean) => void setSettings({ ...settings, allowOnlineVoices: allow }) : undefined;
  const count = draft.rows.length;
  if (count === 0) {
    return (
      <p>
        No cards yet.{' '}
        <button type="button" onClick={() => edit({ type: 'add-card' })}>
          Add card
        </button>
      </p>
    );
  }
  const at = Math.min(index, count - 1);
  const row = draft.rows[at];
  const preview = loadedOf(draft, 'preview');
  return (
    <section className="card-view" aria-label="Card">
      <nav className="card-nav" aria-label="Cards">
        <button type="button" onClick={() => setIndex(at - 1)} disabled={at === 0}>
          Previous
        </button>
        <span>
          Card {at + 1} of {count}
        </span>
        <button type="button" onClick={() => setIndex(at + 1)} disabled={at === count - 1}>
          Next
        </button>
        <button
          type="button"
          onClick={() => {
            edit({ type: 'add-card', after: row.id });
            setIndex(at + 1);
          }}
        >
          Add card
        </button>
        <button type="button" onClick={() => edit({ type: 'delete-card', row: row.id })}>
          Delete card
        </button>
      </nav>
      {draft.settings.sides.map((side) => (
        <div className="side-pair" key={side}>
          <div className="side-edit">
            <h3>{side}</h3>
            <SideInput draft={draft} row={row} side={side} label={side} edit={edit} />
          </div>
          <section className="side-preview" aria-label={`Preview of ${side}`}>
            {side === draft.settings.tags ? (
              <p>{row.card.tags.join(' ')}</p>
            ) : (
              <SideValue
                value={row.card.values[side] ?? ''}
                deck={preview}
                autoplay={false}
                allowOnlineVoices={settings.allowOnlineVoices}
                onOnlineVoices={onOnlineVoices}
              />
            )}
          </section>
        </div>
      ))}
    </section>
  );
}
```

  `src/ui/editor/SettingsPanel.tsx`:

```tsx
import { useState } from 'react';
import type { Direction } from '../../format';
import type { Edit } from './DeckEditor';
import type { Draft } from './draft';

/** The deck's settings, its sides and its directions. */
export function SettingsPanel({ draft, edit }: { draft: Draft; edit: Edit }) {
  const s = draft.settings;
  const study = s.sides.filter((side) => side !== s.tags);
  const [newSide, setNewSide] = useState('');
  return (
    <details className="editor-settings" open={draft.baseSha === null}>
      <summary>Deck settings, sides and directions</summary>
      <div className="settings-fields">
        <label>
          Deck name
          <input value={s.deck} onChange={(event) => edit({ type: 'set-settings', patch: { deck: event.target.value } })} />
        </label>
        <label>
          Speech language for tts: values
          <input value={s.tts ?? ''} placeholder="zh-CN" onChange={(event) => edit({ type: 'set-settings', patch: { tts: event.target.value } })} />
        </label>
        <label>
          Tags side
          <select value={s.tags ?? ''} onChange={(event) => edit({ type: 'set-tags-side', side: event.target.value || null })}>
            <option value="">none</option>
            {s.sides
              .filter((side) => !s.key.includes(side))
              .map((side) => (
                <option key={side}>{side}</option>
              ))}
          </select>
        </label>
      </div>
      <fieldset>
        <legend>Key sides</legend>
        {study.map((side) => (
          <label key={side}>
            <input
              type="checkbox"
              aria-label={`Key includes ${side}`}
              checked={s.key.includes(side)}
              disabled={s.key.length === 1 && s.key.includes(side)}
              onChange={(event) => {
                const key = event.target.checked
                  ? study.filter((x) => x === side || s.key.includes(x))
                  : s.key.filter((x) => x !== side);
                edit({ type: 'set-settings', patch: { key } });
              }}
            />
            {side}
          </label>
        ))}
        <p className="muted">
          A card is known by these sides together, so homographs such as 行 xíng and 行 háng are two cards.
          Changing them carries each card's review history to its new key.
        </p>
      </fieldset>
      <fieldset>
        <legend>Sides</legend>
        <ol className="side-list">
          {s.sides.map((side, i) => (
            <SideRow key={side} side={side} index={i} count={s.sides.length} isKey={s.key.includes(side)} edit={edit} />
          ))}
        </ol>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            edit({ type: 'add-side', name: newSide.trim() });
            setNewSide('');
          }}
        >
          <label>
            New side
            <input value={newSide} onChange={(event) => setNewSide(event.target.value)} />
          </label>
          <button type="submit" disabled={newSide.trim() === ''}>
            Add side
          </button>
        </form>
      </fieldset>
      <fieldset>
        <legend>Directions</legend>
        <p className="muted">
          A direction's history follows its prompt and the first side it reveals; changing either starts it over.
        </p>
        <Directions directions={s.directions} study={study} edit={edit} />
      </fieldset>
    </details>
  );
}

function SideRow({ side, index, count, isKey, edit }: { side: string; index: number; count: number; isKey: boolean; edit: Edit }) {
  const [name, setName] = useState(side);
  return (
    <li>
      <form
        className="side-row"
        onSubmit={(event) => {
          event.preventDefault();
          edit({ type: 'rename-side', from: side, to: name.trim() });
        }}
      >
        <input aria-label={`Name of side ${side}`} value={name} onChange={(event) => setName(event.target.value)} />
        <button type="submit" disabled={name.trim() === side || name.trim() === ''}>
          Rename
        </button>
        <button type="button" aria-label={`Move ${side} left`} disabled={index === 0} onClick={() => edit({ type: 'move-side', name: side, by: -1 })}>
          ←
        </button>
        <button type="button" aria-label={`Move ${side} right`} disabled={index === count - 1} onClick={() => edit({ type: 'move-side', name: side, by: 1 })}>
          →
        </button>
        <button
          type="button"
          aria-label={`Remove ${side}`}
          disabled={isKey}
          onClick={() => {
            const message = `Remove ${side} and its value on every card? A direction that starts from ${side} or reveals it first starts its history over.`;
            if (window.confirm(message)) edit({ type: 'remove-side', name: side });
          }}
        >
          Remove
        </button>
        {isKey && <span className="muted">in the key</span>}
      </form>
    </li>
  );
}

function Directions({ directions, study, edit }: { directions: Direction[]; study: string[]; edit: Edit }) {
  const set = (next: Direction[]) => edit({ type: 'set-settings', patch: { directions: next } });
  const unused = study.find((side) => !directions.some((d) => d.prompt === side));
  return (
    <>
      {directions.map((d, i) => (
        <div className="direction" key={`${i}:${d.prompt}`} role="group" aria-label={`Direction ${i + 1}`}>
          <label>
            Prompt
            <select
              value={d.prompt}
              onChange={(event) => {
                const prompt = event.target.value;
                set(directions.map((x, j) => (j === i ? { prompt, reveal: x.reveal.filter((side) => side !== prompt) } : x)));
              }}
            >
              {study.map((side) => (
                <option key={side}>{side}</option>
              ))}
            </select>
          </label>
          <span>reveals</span>
          {study
            .filter((side) => side !== d.prompt)
            .map((side) => (
              <label key={side}>
                <input
                  type="checkbox"
                  aria-label={`Direction ${i + 1} reveals ${side}`}
                  checked={d.reveal.includes(side)}
                  onChange={(event) => {
                    const reveal = event.target.checked
                      ? study.filter((x) => x === side || d.reveal.includes(x))
                      : d.reveal.filter((x) => x !== side);
                    set(directions.map((x, j) => (j === i ? { ...x, reveal } : x)));
                  }}
                />
                {side}
              </label>
            ))}
          <button type="button" disabled={directions.length === 1} onClick={() => set(directions.filter((_, j) => j !== i))}>
            Remove direction
          </button>
        </div>
      ))}
      <button
        type="button"
        disabled={unused === undefined}
        onClick={() => {
          if (unused !== undefined) set([...directions, { prompt: unused, reveal: study.filter((side) => side !== unused) }]);
        }}
      >
        Add direction
      </button>
    </>
  );
}
```

Edit 1, in `src/ui/editor/DeckEditor.tsx`: replace

```tsx
import { useAppData } from '../AppData';
import { applyEdits
```

with

```tsx
import { useAppData } from '../AppData';
import { CardView } from './CardView';
import { applyEdits
```

Edit 2, in `src/ui/editor/DeckEditor.tsx`: replace

```tsx
import { saveDraft } from './save';

```

with

```tsx
import { saveDraft } from './save';
import { SettingsPanel } from './SettingsPanel';

```

Edit 3, in `src/ui/editor/DeckEditor.tsx`: replace

```tsx
  const [draft, setDraft] = useState(initial);
  const [notice
```

with

```tsx
  const [draft, setDraft] = useState(initial);
  const [view, setView] = useState<'grid' | 'cards'>('grid');
  const [notice
```

Edit 4, in `src/ui/editor/DeckEditor.tsx`: replace

```tsx
        </div>
        <span className="muted">
```

with

```tsx
        </div>
        <div role="group" aria-label="View">
          <button type="button" aria-pressed={view === 'grid'} onClick={() => setView('grid')}>
            Grid
          </button>
          <button type="button" aria-pressed={view === 'cards'} onClick={() => setView('cards')}>
            Cards
          </button>
        </div>
        <span className="muted">
```

Edit 5, in `src/ui/editor/DeckEditor.tsx`: replace

```tsx
        <GridView draft={draft} edit={edit} />
      </fieldset>
```

with

```tsx
        <SettingsPanel draft={draft} edit={edit} />
        {view === 'grid' ? <GridView draft={draft} edit={edit} /> : <CardView draft={draft} edit={edit} />}
      </fieldset>
```

- [ ] **Step 4: Run the checks; they pass.** `make check` (the suite, the suite again under `TZ=UTC`, lint, the leak scan, the build and the browser tests). Expected: all green.
- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
feat(editor): 🤖 add the card view and the settings panel

The card view shows one card at a time with a live preview beside each
side; both views send the same edits to the draft, so they make the same
deck (S38). The settings panel edits the deck's name, its key sides (one
or several, council G1), its speech language and tags side, its sides
and its directions, saying which changes start a direction's history
over.

Failing first: <the first failure line from Step 2>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Task 7
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
git add src/ui/editor/CardView.tsx \
  src/ui/editor/SettingsPanel.tsx \
  src/ui/editor/DeckEditor.tsx \
  e2e/editor.spec.ts
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

  Expected: the trailers show `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Task 7`.
- [ ] **Step 6: Review, look forward, close.**
  1. **Backward review.** **Tier 2:** Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from the task's base, `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, Standards and Spec in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Say at dispatch: "Tier 2: two-axis code-review, fixes for Critical and Important." Give the reviewers this task, the spec's rows for S38 and the spec. Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Fixes are their own commits, `fix(editor): 🤖 …` with this task's `Plan:` trailer. Grep the docs for any name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.
  2. **Forward review.** Tasks 8 and 9 edit `DeckEditor.tsx` and `CardView.tsx`: re-check their replaced blocks against the files as built. Rewrite now, in this plan, every later listing that uses something this task changed, and name each under `Forward:`.
  3. **Docs.** None: the screens are UI-internal, under Task 3's one line. In the spec's scenario table: S38: status `built`, Phase and task `Phase 5, Tasks 3 and 7`.
  4. **Close.** In this plan: tick this task's boxes; set **Now** to `Task 8: Unsaved edits: asked before leaving, kept on the device, open.`; add any `> **Built differently** …` note at the task's head and its `**Ruling:**` lines; put deferred findings on the phase-end list. Then the close commit:

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
docs(plan): 🤖 close Task 7: The card view, previews and the settings panel

Drift: <how the build departed from the listing, and why; or "none">
Rulings: none
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <the later listings rewritten, by task, and how; or "none">
Tier: 2
Rounds: <the reviews and re-reviews run>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Task 7
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
git add docs/superpowers/plans/2026-11-30-flashcards-phase-5.md docs/superpowers/specs/2026-11-30-flashcards-design.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

  5. **Ledger.** Only now add `Task 7: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) to `.superpowers/sdd/2026-11-30-flashcards-phase-5/progress.md`.
  6. **CI.** The task is closed once a run on its closing commit, or a later one on `phase-5`, is green; a red run first reopens the newest task closed before it (`docs(plan): 🤖 reopen Task N: CI red`).

***

### Task 8: Unsaved edits: asked before leaving, kept on the device

> **Forward (Phase 3, Task 0c):** Step 3's `useLeaveGuard` line was 217 characters, over the 160 that `src/architecture.test.ts` allows each line of the page's *Module interfaces*: its signature is now one line and its comment the next. The anchors hold on the trimmed page: the `src/store` block still has its `// Phase 7 (moved from Phase 2)` line, and `src/ui`'s `router.ts` lines are the comment and four one-line signatures, `navigate` last.

> **Forward (Phase 2 end):** the `db.ts` meta lines the replacement quotes are byte for byte the
> file at 45968cb (`'review'` now holds `ReviewChoices { leftOut, added }`, still under the same
> type name), and `router.ts` is unchanged since Phase 1, so neither listing moves. One rewrite:
> `docs/architecture.md`'s `src/store` block now ends with Phase 7's lines, and its `src/ui`
> section is a `ts` block of comment lines, so Step 3 puts `KeptDraft` and the three draft
> functions before `// Phase 7 (moved from Phase 2)`, and `useLeaveGuard` as a line beside
> `router.ts`'s, not as a list item. A kept draft is keyed by deck id: Task 5's start-council
> rewrite moves it with the deck if a save changes the id.

> **Forward (Phase 2 start):** `EditorPage`'s `signedIn` gate is Phase 7's (Task 6's note), so a
> kept draft is offered without a sign-in until then. Phase 2 leaves `db.ts`'s meta line in its
> multi-line form, its keys `'settings'`, `'practice'`, `'review'`, `'mode'`, `'repos'`, `'mine'`
> and the `skipped:` template, its values `Settings | PracticeChoices | ReviewChoices | StudyMode |
> SavedRepo[] | Record<string, { sha: string; reason: string }> | string[]`: match it as Phase 2
> leaves it, and add only the draft key and `KeptDraft`.

**Tier:** 2 · **Scenarios:** council R14 (no scenario row: the editor's edits are never lost without asking)

> **Forward (Phase 1 end):** Phase 1's `meta` store also keeps Practice's last choices (ruling R4: the `'practice'` key, a `PracticeChoices` value), and its line is indented two spaces. The `db.ts` replacement quotes that line and keeps both; the old listing would have dropped them, and `getPracticeChoices` and `savePracticeChoices` with them. Phase 2's DB_VERSION 2 may widen the same line again (its stores and keys): match the line as Phase 2 leaves it, and add only `` `draft:${string}` `` and `KeptDraft`. Writes to the store after a newer version takes it reject with Phase 1's `SupersededError`; `keep` already catches every rejection.

Listing run: at Phase 5's start (consumes code from Phases 1–4).

**Files:**
- Create: `src/store/drafts.ts`
- Modify: `src/store/db.ts` (the `meta` store's types), `src/store/index.ts` (one export line), `src/ui/router.ts` (`useLeaveGuard`), `src/ui/editor/DeckEditor.tsx` (five replacements), `src/ui/editor/EditorPage.tsx` (four)
- Modify: `docs/architecture.md` (the `src/store` block; the `src/ui` lines)
- Test: `src/store/drafts.test.ts`, `src/ui/router.test.tsx` (both new); `e2e/editor.spec.ts` (one test appended)

**Interfaces:**
- Consumes: Phase 1's `openDb(): Promise<IDBPDatabase<FlashcardsDB>>`, `resetDb()` and `FlashcardsDB` (`src/store/db.ts`; `meta` holds `'settings'`, `'practice'` (Practice's last choices, `PracticeChoices`), `'repos'` and `` `skipped:${string}` `` with out-of-line keys, so new keys need no version bump); Phase 1's `parseRoute(hash: string): Route` and `useRoute()` (`src/ui/router.ts`, which follows `hashchange`); `@testing-library/react`'s `renderHook`; Tasks 3 and 6.
- Produces:

```ts
// Phase 5: the editor's unsaved edits, kept until saved or discarded (council R14), in `meta` under `draft:<deck id>`
export interface KeptDraft { savedAt: string; draft: unknown }
export function keepDraft(deckId: string, draft: unknown, savedAt: string): Promise<void>;
export function keptDraft(deckId: string): Promise<KeptDraft | undefined>;
export function dropDraft(deckId: string): Promise<void>;
```

```ts
// src/ui/router.ts
export function useLeaveGuard(when: boolean, message: string): void;
```

**Ruling (planning, decided without Dan):** unsaved edits are kept in the `meta` store under `draft:<deck id>`, its key and value types widened, with no version bump; they are written half a second after the last edit and when the editor closes, dropped once saved, and restored with a notice the next time that deck (or a new deck at that path) is opened; "Discard changes" drops them. Cost if wrong: an upload's bytes are stored twice on the device until the save.

**Ruling (planning, decided without Dan):** the guard asks on a hash change to another page and on `beforeunload`, and puts the address back when the answer is no. Android's back button is Phase 6's. Cost if wrong: none found.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [ ] **Step 1: Write the failing tests.**

  `src/store/drafts.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest';
import { dropDraft, keepDraft, keptDraft } from '.';
import { resetDb } from './db';

beforeEach(async () => {
  await resetDb();
});

describe("the editor's unsaved edits on the device (council R14)", () => {
  it('keeps a draft, bytes included, until it is dropped', async () => {
    const draft = { rows: [{ id: 'r0' }], uploads: [{ bytes: new Uint8Array([1, 2, 3]) }] };
    await keepDraft('learner/decks@main:hsk1/a.txt', draft, '2026-11-30T10:00:00.000Z');
    const kept = await keptDraft('learner/decks@main:hsk1/a.txt');
    expect(kept?.savedAt).toBe('2026-11-30T10:00:00.000Z');
    const back = kept?.draft as typeof draft;
    expect(back.rows).toEqual([{ id: 'r0' }]);
    expect(Array.from(back.uploads[0].bytes)).toEqual([1, 2, 3]);
    expect(await keptDraft('learner/decks@main:hsk1/b.txt')).toBeUndefined();
    await dropDraft('learner/decks@main:hsk1/a.txt');
    expect(await keptDraft('learner/decks@main:hsk1/a.txt')).toBeUndefined();
  });
});
```

  `src/ui/router.test.tsx`:

```tsx
import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useLeaveGuard } from './router';

function goTo(hash: string) {
  const oldURL = window.location.href;
  window.history.replaceState(null, '', hash);
  window.dispatchEvent(new HashChangeEvent('hashchange', { oldURL, newURL: window.location.href }));
}

beforeEach(() => {
  window.history.replaceState(null, '', '#/editor');
});

afterEach(() => {
  window.history.replaceState(null, '', '#/');
});

describe('useLeaveGuard (council R14)', () => {
  it('asks before leaving the page, and stays when the answer is no', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderHook(() => useLeaveGuard(true, 'Leave?'));
    goTo('#/library');
    expect(confirm).toHaveBeenCalledWith('Leave?');
    expect(window.location.hash).toBe('#/editor');
  });

  it('lets the page go when the answer is yes', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderHook(() => useLeaveGuard(true, 'Leave?'));
    goTo('#/library');
    expect(window.location.hash).toBe('#/library');
  });

  it('asks nothing when there is nothing to lose, or the page stays the same', () => {
    const confirm = vi.spyOn(window, 'confirm');
    const { rerender } = renderHook(({ when }) => useLeaveGuard(when, 'Leave?'), { initialProps: { when: false } });
    goTo('#/library');
    window.history.replaceState(null, '', '#/editor');
    rerender({ when: true });
    goTo('#/editor?deck=x');
    expect(confirm).not.toHaveBeenCalled();
  });
});
```

  `e2e/editor.spec.ts`: append

```ts
test('council R14: leaving with unsaved edits asks first, and the edits come back', async ({ page }) => {
  await start(page, [{ path: 'hsk1/chapter-3.txt', text: DECK }]);
  await openDeck(page, 'hsk1/chapter-3.txt');
  await page.getByLabel('English, card 1').fill('hi');

  page.once('dialog', (dialog) => void dialog.dismiss());
  await page.getByRole('link', { name: 'Library', exact: true }).click();
  await expect(page.getByLabel('English, card 1')).toHaveValue('hi');

  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('link', { name: 'Library', exact: true }).click();
  await expect(page.getByLabel('English, card 1')).toHaveCount(0);

  await page.goto('#/editor');
  await openDeck(page, 'hsk1/chapter-3.txt');
  await expect(page.getByText(/Restored the edits you hadn't saved/)).toBeVisible();
  await expect(page.getByLabel('English, card 1')).toHaveValue('hi');
});
```

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS="src/store/drafts.test.ts src/ui/router.test.tsx"`: FAIL, `TypeError: … keepDraft is not a function` and `… useLeaveGuard is not a function`. `make e2e ARGS=e2e/editor.spec.ts`: the R14 test fails: no dialog opens, and the edit is gone after leaving.
- [ ] **Step 3: Write the code.**

  `src/store/drafts.ts`:

```ts
// The editor's unsaved edits, kept on the device until they are saved or discarded, so leaving the
// Editor or closing the tab loses nothing (council R14). Kept in the `meta` store under
// `draft:<deck id>`; the store doesn't know a draft's shape, the editor does.
import { openDb } from './db';

export interface KeptDraft {
  savedAt: string; // ISO 8601
  draft: unknown;
}

const keyOf = (deckId: string) => `draft:${deckId}` as const;

export async function keepDraft(deckId: string, draft: unknown, savedAt: string): Promise<void> {
  await (await openDb()).put('meta', { savedAt, draft }, keyOf(deckId));
}

export async function keptDraft(deckId: string): Promise<KeptDraft | undefined> {
  return (await (await openDb()).get('meta', keyOf(deckId))) as KeptDraft | undefined;
}

export async function dropDraft(deckId: string): Promise<void> {
  await (await openDb()).delete('meta', keyOf(deckId));
}
```

  `src/store/db.ts`: add `import type { KeptDraft } from './drafts';` beside its other type imports, and replace the meta line as Phase 2's Task 13 leaves it

```ts
  meta: {
    key: 'settings' | 'practice' | 'review' | 'mode' | 'repos' | 'mine' | `skipped:${string}`;
    value: Settings | PracticeChoices | ReviewChoices | StudyMode | SavedRepo[] | Record<string, { sha: string; reason: string }> | string[];
  };
```

  with

```ts
  meta: {
    key: 'settings' | 'practice' | 'review' | 'mode' | 'repos' | 'mine' | `skipped:${string}` | `draft:${string}`;
    value: Settings | PracticeChoices | ReviewChoices | StudyMode | SavedRepo[] | Record<string, { sha: string; reason: string }> | string[] | KeptDraft;
  };
```

  (`meta` has no key path, so a new key needs no `DB_VERSION` change.)

  `src/store/index.ts`: add the line

```ts
export * from './drafts';
```

  `src/ui/router.ts`: add `useEffect` to the file's `react` import, and append

```ts
/**
 * While `when` is true, leaving the current page asks first (council R14): a nav link, the back
 * button, navigate(), or closing the tab. Declining puts the address back, so the page stays.
 */
export function useLeaveGuard(when: boolean, message: string): void {
  useEffect(() => {
    if (!when) return;
    const onHashChange = (event: HashChangeEvent) => {
      const from = parseRoute(new URL(event.oldURL).hash).path;
      if (parseRoute(window.location.hash).path === from || window.confirm(message)) return;
      window.history.replaceState(window.history.state, '', event.oldURL);
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [when, message]);
}
```

Edit 1, in `src/ui/editor/DeckEditor.tsx`: replace

```tsx
import { useState } from 'react';
import { useAppData } from '../AppData';

```

with

```tsx
import { useEffect, useRef, useState } from 'react';
import { dropDraft, keepDraft } from '../../store';
import { useAppData } from '../AppData';
import { useLeaveGuard } from '../router';

```

Edit 2, in `src/ui/editor/DeckEditor.tsx`: replace

```tsx
export type Edit = (...actions: EditAction[]) => void;

```

with

```tsx
export type Edit = (...actions: EditAction[]) => void;

const LEAVE = 'Leave this deck? Your unsaved edits stay on this device and come back when you open it again.';

/** Keeps unsaved edits on the device, or drops them once there are none (council R14). */
function keep(draft: Draft, dirty: boolean): void {
  const kept = dirty ? keepDraft(draft.deckId, draft, new Date().toISOString()) : dropDraft(draft.deckId);
  // A device that can't store them still has them on screen; the leave guard asks before they go.
  kept.catch(() => undefined);
}

```

Edit 3, in `src/ui/editor/DeckEditor.tsx`: replace

```tsx
  const dirty = hasChanges(draft);

  const edit
```

with

```tsx
  const dirty = hasChanges(draft);
  useLeaveGuard(dirty, LEAVE);

  // Unsaved edits go to the device half a second after the last one, and when the editor closes.
  const latest = useRef({ draft, dirty });
  useEffect(() => {
    latest.current = { draft, dirty };
    const timer = window.setTimeout(() => keep(draft, dirty), 500);
    return () => window.clearTimeout(timer);
  }, [draft, dirty]);
  useEffect(() => {
    const state = latest;
    return () => keep(state.current.draft, state.current.dirty);
  }, []);

  const edit
```

Edit 4, in `src/ui/editor/DeckEditor.tsx`: replace

```tsx
  const close = () => {
    if (!dirty || window.confirm('Close this deck without saving your changes?')) onClose();
  };

```

with

```tsx
  const close = () => {
    if (!dirty || window.confirm(LEAVE)) onClose();
  };

  const discard = () => {
    if (!window.confirm('Discard your unsaved edits to this deck?')) return;
    latest.current = { draft, dirty: false };
    keep(draft, false);
    onClose();
  };

```

Edit 5, in `src/ui/editor/DeckEditor.tsx`: replace

```tsx
          {saving ? 'Saving…' : 'Save'}
        </button>
        <button type="button" onClick={close}>
```

with

```tsx
          {saving ? 'Saving…' : 'Save'}
        </button>
        {dirty && (
          <button type="button" onClick={discard}>
            Discard changes
          </button>
        )}
        <button type="button" onClick={close}>
```

Edit 1, in `src/ui/editor/EditorPage.tsx`: replace

```tsx
import { signedIn, type RepoRef } from '../../github';

```

with

```tsx
import { signedIn, type RepoRef } from '../../github';
import { keptDraft } from '../../store';

```

Edit 2, in `src/ui/editor/EditorPage.tsx`: replace

```tsx
const REPO = /^([^/\s]+)\/([^/\s]+)$/;

```

with

```tsx
const REPO = /^([^/\s]+)\/([^/\s]+)$/;

/** A draft kept on this device by an earlier visit: enough of one to resume. */
function isDraft(value: unknown): value is Draft {
  return typeof value === 'object' && value !== null && 'target' in value && 'rows' in value && 'settings' in value;
}

```

Edit 3, in `src/ui/editor/EditorPage.tsx`: replace

```tsx
  /** Opens a draft, showing the reader's warnings (council R23). */
  const begin = (draft: Draft, warnings: string[]) => {
    const notice
```

with

```tsx
  /** Opens a draft, or the unsaved edits this device kept for that deck (council R14). */
  const begin = async (draft: Draft, warnings: string[]) => {
    const kept = await keptDraft(draft.deckId).catch(() => undefined);
    if (kept !== undefined && isDraft(kept.draft)) {
      const when = new Date(kept.savedAt).toLocaleString();
      const lines = [`Restored the edits you hadn't saved, from ${when}. Discard changes drops them.`];
      setScreen({ kind: 'editing', draft: kept.draft, notice: { tone: 'ok', lines } });
      return;
    }
    const notice
```

Edit 4, in `src/ui/editor/EditorPage.tsx`: replace

```tsx
    if (result.kind === 'ok') begin(result.draft, result.warnings);
```

with

```tsx
    if (result.kind === 'ok') await begin(result.draft, result.warnings);
```

  `docs/architecture.md`: in the `ts` block under the `src/store` heading, just before its `// Phase 7 (moved from Phase 2)` line, add the `KeptDraft` block above (from `// Phase 5`); and in the `ts` block under the `src/ui` heading, after the `router.ts` line's signatures, add

```ts
export function useLeaveGuard(when: boolean, message: string): void;
// useLeaveGuard (router.ts, Phase 5): while `when`, a nav link, the back button, navigate() or closing the tab asks first; declining keeps the page (R14)
```

- [ ] **Step 4: Run the checks; they pass.** `make check` (the suite, the suite again under `TZ=UTC`, lint, the leak scan, the build and the browser tests). Expected: all green.
- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
feat(editor): 🤖 keep unsaved edits and ask before leaving them

Leaving the editor with unsaved edits, by a nav link, the back button
or closing the tab, now asks first (useLeaveGuard), and the edits are
kept on the device (keepDraft, in the meta store) until they are saved
or discarded, then restored the next time the deck is opened (council
R14).

Failing first: <the first failure line from Step 2>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Task 8
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
git add src/store/drafts.ts \
  src/store/db.ts \
  src/store/index.ts \
  src/ui/router.ts \
  src/ui/editor/DeckEditor.tsx \
  src/ui/editor/EditorPage.tsx \
  src/store/drafts.test.ts \
  src/ui/router.test.tsx \
  e2e/editor.spec.ts \
  docs/architecture.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

  Expected: the trailers show `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Task 8`.
- [ ] **Step 6: Review, look forward, close.**
  1. **Backward review.** **Tier 2:** Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from the task's base, `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, Standards and Spec in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Say at dispatch: "Tier 2: two-axis code-review, fixes for Critical and Important." Give the reviewers this task, the spec's rows for S38 and S41, whose edits it keeps and the spec. Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Fixes are their own commits, `fix(editor): 🤖 …` with this task's `Plan:` trailer. Grep the docs for any name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.
  2. **Forward review.** Tasks 9 and 10 edit `DeckEditor.tsx` and `EditorPage.tsx` again: re-check their replaced blocks. Phase 6 adds the Android back button: tell its plan `useLeaveGuard` exists. Rewrite now, in this plan, every later listing that uses something this task changed, and name each under `Forward:`.
  3. **Docs.** `docs/architecture.md` lists `KeptDraft` and `useLeaveGuard` (Step 3). In the spec's scenario table: no row changes (council R14 has none).
  4. **Close.** In this plan: tick this task's boxes; set **Now** to `Task 9: Uploads and the conflict view, open.`; add any `> **Built differently** …` note at the task's head and its `**Ruling:**` lines; put deferred findings on the phase-end list. Then the close commit:

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
docs(plan): 🤖 close Task 8: Unsaved edits: asked before leaving, kept on the device

Drift: <how the build departed from the listing, and why; or "none">
Rulings: drafts in meta under draft:<deck id>, restored with a notice (planning); the guard on hash changes and beforeunload (planning)
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <the later listings rewritten, by task, and how; or "none">
Tier: 2
Rounds: <the reviews and re-reviews run>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Task 8
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
git add docs/superpowers/plans/2026-11-30-flashcards-phase-5.md docs/superpowers/specs/2026-11-30-flashcards-design.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

  5. **Ledger.** Only now add `Task 8: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) to `.superpowers/sdd/2026-11-30-flashcards-phase-5/progress.md`.
  6. **CI.** The task is closed once a run on its closing commit, or a later one on `phase-5`, is green; a red run first reopens the newest task closed before it (`docs(plan): 🤖 reopen Task N: CI red`).

***

### Task 9: Uploads and the conflict view

> **Forward (Phase 2 start):** the conflict view (S40) answers a commit GitHub refused, which comes
> with Phase 7: it moves to Phase 7's Task 11. Until then this task's uploads are kept beside the
> deck on the device and go into the download.

**Tier:** 2 · **Scenarios:** S40, S42

Listing run: at Phase 5's start (consumes code from Phases 1–4).

**Files:**
- Create: `src/ui/editor/ConflictView.tsx`, `src/ui/editor/UploadButton.tsx`
- Modify: `src/ui/editor/DeckEditor.tsx` (five replacements), `src/ui/editor/CardView.tsx` (two), `src/ui/editor/editor.css` (appended rules)
- Test: `e2e/editor.spec.ts` (two tests appended)

**Interfaces:**
- Consumes: Phase 1's `mediaKey(repo, path, sha)` and `putMedia(key, blob)` (`src/store`; a key with no sha is where `<SideValue>` looks for a file the deck's media map doesn't list yet); Task 3's `Draft`, `Row`; Task 4's `prepareUpload`, `UPLOAD_ACCEPT`; Task 5's `reopen`, `SaveResult`; Task 6's `Edit`.
- Produces: `ConflictView({ mine, theirs, onUseTheirs })` and `UploadButton({ draft, row, side, edit })` (UI-internal).

The conflict view follows the spec's ruling (council Y17): both texts, "Use GitHub's version", and the user's text kept on screen to copy from; no "Keep mine" (Later, S62) and no card-by-card comparison.

**Ruling (planning, decided without Dan):** uploads are offered in the card view, beside each side and its preview; the grid takes pasted URLs. Cost if wrong: one view switch to upload.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [ ] **Step 1: Write the failing tests.** `e2e/editor.spec.ts`: append

```ts
test('S40: a deck changed on GitHub is not saved; both versions are shown, and mine stays to copy', async ({ page }) => {
  const fake = await start(page, [{ path: 'hsk1/chapter-3.txt', text: DECK }]);
  await openDeck(page, 'hsk1/chapter-3.txt');
  fake.setFile(OWNER, 'decks', 'hsk1/chapter-3.txt', DECK.replace('tea|茶|chá', 'green tea|茶|chá'));
  const commits = fake.commits.length;
  await page.getByLabel('English, card 1').fill('hi');
  await save(page);

  const conflict = page.getByRole('region', { name: 'Changed on GitHub' });
  await expect(conflict.getByLabel('Your version')).toContainText('hi|你好|nǐ hǎo');
  await expect(conflict.getByLabel('On GitHub now')).toContainText('green tea|茶|chá');
  await expect(conflict.getByRole('button', { name: 'Keep mine' })).toHaveCount(0);
  expect(fake.commits).toHaveLength(commits);

  await conflict.getByRole('button', { name: "Use GitHub's version" }).click();
  await expect(page.getByLabel('English, card 1')).toHaveValue('hello');
  await expect(page.getByLabel('English, card 2')).toHaveValue('green tea');
  await expect(page.getByLabel('Your version, to copy from')).toHaveValue(/hi\|你好\|nǐ hǎo/);
});

test('S42: an uploaded image is committed beside the deck and linked by a relative path', async ({ page }) => {
  const fake = await start(page, [{ path: 'hsk1/chapter-3.txt', text: DECK }]);
  await openDeck(page, 'hsk1/chapter-3.txt');
  await page.getByRole('button', { name: 'Cards', exact: true }).click();
  const card = page.getByRole('region', { name: 'Card', exact: true });
  await card.getByLabel('Upload a file for English').setInputFiles({
    name: 'Wave.png',
    mimeType: 'image/png',
    buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]),
  });
  await expect(card.getByLabel('English', { exact: true })).toHaveValue(/^hello !\[wave\]\(media\/wave-[0-9a-f]{8}\.png\)$/);
  await expect(card.getByRole('region', { name: 'Preview of English' }).locator('img')).toHaveAttribute('src', /^blob:/);
  await save(page);
  await expect(page.getByText('Saved: flashcards: edit hsk1/chapter-3 (1 changed, 1 file uploaded)')).toBeVisible();

  const paths = fake.commits.at(-1)?.paths ?? [];
  const media = paths.find((path) => path.startsWith('hsk1/media/wave-')) ?? '';
  expect(media).toMatch(/^hsk1\/media\/wave-[0-9a-f]{8}\.png$/);
  expect(paths).toContain('hsk1/chapter-3.txt');
  expect(fake.file(OWNER, 'decks', 'hsk1/chapter-3.txt')).toContain(`hello ![wave](${media.slice('hsk1/'.length)})|你好|nǐ hǎo`);
});
```

- [ ] **Step 2: Run them; watch them fail.** `make e2e ARGS=e2e/editor.spec.ts`: the earlier tests pass; S40 times out on `getByRole('region', { name: 'Changed on GitHub' })`, and S42 on `getByLabel('Upload a file for English')`.
- [ ] **Step 3: Write the code.**

  `src/ui/editor/ConflictView.tsx`:

```tsx
/**
 * Both versions of a deck that changed on GitHub since it was opened (S40): nothing was saved. The
 * only choice is GitHub's version; the user's text stays on screen to copy from (council Y17).
 */
export function ConflictView({
  mine,
  theirs,
  onUseTheirs,
}: {
  mine: string;
  theirs: { text: string; sha: string } | null;
  onUseTheirs: () => void;
}) {
  return (
    <section className="conflict" aria-label="Changed on GitHub">
      <h2>This deck changed on GitHub since you opened it</h2>
      <p>
        Nothing was saved.{' '}
        {theirs === null
          ? 'It was deleted on GitHub. Copy your version from below if you need it.'
          : "Use GitHub's version and copy your changes back into it; your version stays on screen to copy from."}
      </p>
      <div className="versions">
        <figure>
          <figcaption>Your version (not saved)</figcaption>
          <pre aria-label="Your version">{mine}</pre>
        </figure>
        <figure>
          <figcaption>On GitHub now</figcaption>
          <pre aria-label="On GitHub now">{theirs === null ? '(deleted)' : theirs.text}</pre>
        </figure>
      </div>
      <p>
        <button type="button" onClick={onUseTheirs} disabled={theirs === null}>
          Use GitHub's version
        </button>
      </p>
    </section>
  );
}
```

  `src/ui/editor/UploadButton.tsx`:

```tsx
import { useState, type ChangeEvent } from 'react';
import { mediaKey, putMedia } from '../../store';
import type { Edit } from './DeckEditor';
import type { Draft, Row } from './draft';
import { prepareUpload, UPLOAD_ACCEPT } from './media';

/**
 * Uploads an image or a sound into a card's side. The file waits in the draft until Save commits it
 * beside the deck; meanwhile the store holds it under a key with no sha, which is where the preview
 * looks for a file the deck's media map doesn't list yet.
 */
export function UploadButton({ draft, row, side, edit }: { draft: Draft; row: Row; side: string; edit: Edit }) {
  const [problem, setProblem] = useState<string | null>(null);
  const choose = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file === undefined) return;
    const prepared = await prepareUpload({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) }, draft.target.path);
    if (!prepared.ok) {
      setProblem(prepared.reason);
      return;
    }
    setProblem(null);
    const { upload, value } = prepared;
    await putMedia(mediaKey(draft.target.repo, upload.path, null), new Blob([upload.bytes], { type: upload.type }));
    edit({ type: 'add-upload', upload }, { type: 'append-value', row: row.id, side, text: value });
  };
  return (
    <div className="upload">
      <label>
        Upload an image or sound{' '}
        <input type="file" accept={UPLOAD_ACCEPT} aria-label={`Upload a file for ${side}`} onChange={(event) => void choose(event)} />
      </label>
      {problem && <p role="alert">{problem}</p>}
    </div>
  );
}
```

Edit 1, in `src/ui/editor/DeckEditor.tsx`: replace

```tsx
import { CardView } from './CardView';
import { applyEdits
```

with

```tsx
import { CardView } from './CardView';
import { ConflictView } from './ConflictView';
import { applyEdits
```

Edit 2, in `src/ui/editor/DeckEditor.tsx`: replace

```tsx
import { Notice, type NoticeContent } from './Notice';
import { saveDraft } from './save';
```

with

```tsx
import { Notice, type NoticeContent } from './Notice';
import { reopen } from './open';
import { saveDraft, type SaveResult } from './save';
```

Edit 3, in `src/ui/editor/DeckEditor.tsx`: replace

```tsx
  const [saving, setSaving] = useState(false);
  const dirty
```

with

```tsx
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState<Extract<SaveResult, { kind: 'conflict' }> | null>(null);
  const [setAside, setSetAside] = useState<string | null>(null);
  const dirty
```

Edit 4, in `src/ui/editor/DeckEditor.tsx`: replace

```tsx
      case 'conflict':
        setNotice({ tone: 'error', title: 'Not saved', lines: ['This deck changed on GitHub since you opened it.'] });
        return;
    }
  };

```

with

```tsx
      case 'conflict':
        setConflict(result);
        return;
    }
  };

  const takeTheirs = () => {
    if (conflict === null || conflict.theirs === null) return;
    const result = reopen(draft, conflict.theirs);
    if (!result.ok) {
      setNotice({ tone: 'error', title: "GitHub's version can't be read as a deck", lines: result.errors.map((e) => e.message) });
      return;
    }
    setSetAside(conflict.mine);
    setDraft(result.draft);
    setConflict(null);
    setNotice({ tone: 'ok', lines: ["Loaded GitHub's version. Yours is below, to copy from."] });
  };

  const copyMine = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setNotice({ tone: 'ok', lines: ['Your version is on the clipboard.'] });
    } catch {
      setNotice({ tone: 'error', lines: ["The clipboard isn't available here: select the text and copy it."] });
    }
  };

```

Edit 5, in `src/ui/editor/DeckEditor.tsx`: replace

```tsx
      {notice && <Notice content={notice} onDismiss={() => setNotice(null)} />}
      <fieldset className="editor-body" disabled={saving}>
```

with

```tsx
      {notice && <Notice content={notice} onDismiss={() => setNotice(null)} />}
      {conflict && <ConflictView mine={conflict.mine} theirs={conflict.theirs} onUseTheirs={takeTheirs} />}
      {setAside !== null && (
        <section className="set-aside" aria-label="Your version, set aside">
          <h2>Your version, not saved</h2>
          <p>Copy what you need from it into the deck above.</p>
          <textarea readOnly value={setAside} aria-label="Your version, to copy from" rows={8} />
          <p>
            <button type="button" onClick={() => void copyMine(setAside)}>
              Copy
            </button>{' '}
            <button type="button" onClick={() => setSetAside(null)}>
              Dismiss
            </button>
          </p>
        </section>
      )}
      <fieldset className="editor-body" disabled={saving || conflict !== null}>
```

Edit 1, in `src/ui/editor/CardView.tsx`: replace

```tsx
import { SideInput } from './SideInput';
```

with

```tsx
import { SideInput } from './SideInput';
import { UploadButton } from './UploadButton';
```

Edit 2, in `src/ui/editor/CardView.tsx`: replace

```tsx
            <SideInput draft={draft} row={row} side={side} label={side} edit={edit} />
          </div>
```

with

```tsx
            <SideInput draft={draft} row={row} side={side} label={side} edit={edit} />
            {side !== draft.settings.tags && <UploadButton draft={draft} row={row} side={side} edit={edit} />}
          </div>
```

  `src/ui/editor/editor.css`: append

```css
.conflict .versions {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 1rem;
}
.conflict pre {
  max-height: 24rem;
  overflow: auto;
  white-space: pre-wrap;
}
@media (max-width: 40rem) {
  .conflict .versions {
    grid-template-columns: minmax(0, 1fr);
  }
}
.set-aside textarea {
  width: 100%;
  font: inherit;
}
```

- [ ] **Step 4: Run the checks; they pass.** `make check` (the suite, the suite again under `TZ=UTC`, lint, the leak scan, the build and the browser tests). Expected: all green.
- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
feat(editor): 🤖 add uploads and the both-versions conflict view

The card view takes an image or a sound beside each side: it waits in
the draft, the store holds it so the preview shows it, and Save commits
it beside the deck, linked by a relative path (S42). A save that finds
the deck changed on GitHub saves nothing and shows both versions; "Use
GitHub's version" loads theirs and keeps the user's text on screen to
copy from (S40, council Y17).

Failing first: <the first failure line from Step 2>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Task 9
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
git add src/ui/editor/ConflictView.tsx \
  src/ui/editor/UploadButton.tsx \
  src/ui/editor/DeckEditor.tsx \
  src/ui/editor/CardView.tsx \
  src/ui/editor/editor.css \
  e2e/editor.spec.ts
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

  Expected: the trailers show `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Task 9`.
- [ ] **Step 6: Review, look forward, close.**
  1. **Backward review.** **Tier 2:** Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from the task's base, `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, Standards and Spec in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Say at dispatch: "Tier 2: two-axis code-review, fixes for Critical and Important." Give the reviewers this task, the spec's rows for S40 and S42 and the spec. Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Fixes are their own commits, `fix(editor): 🤖 …` with this task's `Plan:` trailer. Grep the docs for any name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.
  2. **Forward review.** Task 10 edits `DeckEditor.tsx` again: re-check its replaced blocks. Rewrite now, in this plan, every later listing that uses something this task changed, and name each under `Forward:`.
  3. **Docs.** None: the screens are UI-internal, under Task 3's one line. In the spec's scenario table: S40 and S42: status `built`, Phase and task `Phase 5, Tasks 5 and 9` (S42 also Task 4).
  4. **Close.** In this plan: tick this task's boxes; set **Now** to `Task 10: Starting a new deck, open.`; add any `> **Built differently** …` note at the task's head and its `**Ruling:**` lines; put deferred findings on the phase-end list. Then the close commit:

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
docs(plan): 🤖 close Task 9: Uploads and the conflict view

Drift: <how the build departed from the listing, and why; or "none">
Rulings: uploads in the card view (planning)
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <the later listings rewritten, by task, and how; or "none">
Tier: 2
Rounds: <the reviews and re-reviews run>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Task 9
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
git add docs/superpowers/plans/2026-11-30-flashcards-phase-5.md docs/superpowers/specs/2026-11-30-flashcards-design.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

  5. **Ledger.** Only now add `Task 9: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) to `.superpowers/sdd/2026-11-30-flashcards-phase-5/progress.md`.
  6. **CI.** The task is closed once a run on its closing commit, or a later one on `phase-5`, is green; a red run first reopens the newest task closed before it (`docs(plan): 🤖 reopen Task N: CI red`).

***

### Task 10: Starting a new deck

> **Forward (Phase 3 end):** the Phase 2 end note's list, which the start council's device design follows, gains two items from Phase 3 as built: the first save writes through `putImport`, only over nothing, and the form says when a new deck would tie with one on this device under R13's matching.

> **Forward (Phase 2 end):** checked against `refresh.ts`, `settings.ts` and `ref.ts` at 45968cb:
> the hard constraint below still describes the code (a refresh drops a stored deck its full tree
> doesn't list and prunes SHA-keyed media; `forgetRepo` and `finishRemovals` delete by `inRepo`
> and `placesOf`; `listRemovals` finishes nothing while the record holds an element the app can't
> read). Rewrites and additions:
> - **`ensureInLibrary` compares through `sameRepo`** (Task 0a's re-review O1, a row on Phase 2's
>   phase-end list): the listing compared exact case, so `Deck-Owner/Chinese` became a second
>   entry for a repo the Library holds. One test line pins it. `saveRepos` keeps an entry being
>   removed and any element the app can't read, as Phase 2 built it, so the write drops neither.
> - **A `local:` id** for the new deck is made with `localDeckId` from a name `isLocalName` takes
>   (R27); Task 3's `planNewDeck` already holds the path to it. Two new decks at one path in two
>   repos would share `local:<path>`, so a name that holds the repo too (for example
>   `owner/repo/<path>`, which `isLocalName` takes) keeps them apart; the start council chooses.
>   Its uploads go under `localMediaKey(deckId, path)`, which no repo prune or `forgetMedia`
>   reaches, and the deck's `url` is `localDeckUrl(id, path)`, as Phase 1's pasted decks.
> - **Its first save to the device is `putImport`'s** (Phase 3): `putImport([deck], uploads, [])`,
>   the deck and its uploads in one transaction, written only over nothing, as the Library's paste
>   writes a pasted deck since Phase 3. `'changed'` (a deck another tab or an import kept at that
>   id meanwhile) writes nothing, keeps the draft, and says so.
> - **R13's matching** (Phase 3 Q&A R13): Import finds the deck a file came from by its path, else
>   by its folded file stem (`fileBase(nameFromFile(path))`) and its deck name, and two decks that
>   share both tie, so it keeps any later import of either's file new, with a sentence. When a new
>   deck's folded stem and deck name are already another deck's on this device, the form says so
>   before it starts, naming that deck, as Import's tie sentence does, so the learner can give it
>   its own name.
> - **Review deals the new deck unasked** (Dan, Phase 2 Q&A item 4): it isn't a recipe, so no
>   `ReviewChoices` entry is needed; a test of this task may show it dealt.
> - **The Library's "On this device" Remove asks nothing** and deletes a `local:` deck at once
>   (Phase 2's phase-end row, Task 14's spec M5), though kickoff council R8 asks first when reviews
>   are kept only here, and such a deck's text has no other copy either. Once a new deck lives only
>   there, that Remove must ask: this plan's phase-end list carries the row, for this task or the
>   phase end.

> **Forward (Phase 2 Task 8a):** a hard constraint (Task 8a's standards M4 and re-review N1; Critical
> once such a deck exists): **a deck that exists only on the device must never be deleted by a
> refresh, a prune, a Remove or a finished Remove.**
>
> As Phase 2 builds them, all four find a repo's decks by id alone:
> - a refresh drops a stored deck under `owner/repo@branch:` whose file GitHub's full tree doesn't
>   list, then prunes the repo's SHA-keyed media that no stored deck names;
> - Remove, and a Remove finished at start-up, delete every deck the entry covers (`inRepo`,
>   `placesOf`).
>
> This task's new deck is saved under its repo's id, its repo is added to the Library on the first
> save (the ruling below), and nothing commits it until Phase 7. So the next refresh of that entry
> deletes it, with its uploads. Therefore:
> - **Give a device-only deck its own id space.** That can be `localDeckId` (`local:…`), which
>   Phase 1's pasted decks already use and which `inRepo`, `listDeckIds(repoPrefix(…))` and
>   `isRepoMedia` never match. Or it can be an explicit "device only" mark on `LoadedDeck` that
>   `refreshRepo`'s `stored` set, `placesOf` and the prune all honour.
> - **Keep its uploads where the prune and `forgetMedia` don't reach,** such as `localMediaKey`, or
>   a key with no SHA.
> - **Test** that a full refresh of its repo keeps the deck and its uploads, and so does a Remove of
>   its repo's entry, both in the Library and finished at start-up.
> - **A Remove made while the repos record holds an element the app can't read** must spare that
>   repo's device-only decks, or refuse (re-review N1).

> **Forward (Phase 2 Task 0a re-review, O1):** `ensureInLibrary` must refuse or merge a second spelling of a repo the Library already holds, through `ref.ts`'s `sameRepo`, as Phase 2's Add does; today's listing compares exact case.

> **Forward (Phase 2 start):** a new deck's format, repo, folder and file name are chosen, and the
> deck is saved on the device and downloaded, with no sign-in; choosing among repos the token can
> write to (`canWrite`) and the commit come with Phase 7's Task 11 (S43's commit part).

**Tier:** 2 · **Scenarios:** S43

Listing run: at Phase 5's start (consumes code from Phases 1–4).

**Files:**
- Create: `src/ui/editor/NewDeckForm.tsx`, `src/ui/editor/library.ts`
- Modify: `src/ui/editor/EditorPage.tsx` (three replacements), `src/ui/editor/DeckEditor.tsx` (two), `README.md`
- Test: `src/ui/editor/library.test.ts` (new); `e2e/editor.spec.ts` (one test appended)

**Interfaces:**
- Consumes: Phase 1's `listRepos(): Promise<RepoRef[]>`, `saveRepos(repos: RepoRef[]): Promise<void>` (`src/store`), `resetDb()` (`src/store/db.ts`), `deckLocation` (`src/ui/library/location.ts`), `errorMessage` (`src/ui/library/messages.ts`); Phase 2's `canWrite`; Phase 3's `putImport(decks, media, replacing?)` (`src/store`) and `fileBase` (`src/convert/paths.ts`, never the barrel), for the device design above; Task 3's `planNewDeck`, `newDraft`; Task 8's `begin` in `EditorPage`, which restores a kept draft for the new deck's id too.
- Produces: `ensureInLibrary(repo: RepoRef): Promise<boolean>` (`src/ui/editor/library.ts`) and `NewDeckForm({ onStart })` (UI-internal).

**Ruling (planning, decided without Dan):** a new deck's first save adds its repo to the Library when the Library doesn't list it, so the deck shows up there for study. Cost if wrong: one Library entry to remove.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [ ] **Step 1: Write the failing tests.**

  `src/ui/editor/library.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest';
import { listRepos, saveRepos } from '../../store';
import { resetDb } from '../../store/db';
import { ensureInLibrary } from './library';

beforeEach(async () => {
  await resetDb();
});

describe('a new deck in a repo the Library lacks (S43)', () => {
  it('adds the repo once, keeping the others', async () => {
    await saveRepos([{ owner: 'deck-owner', repo: 'chinese', folder: 'hsk1' }]);
    expect(await ensureInLibrary({ owner: 'deck-owner', repo: 'chemistry', branch: 'main' })).toBe(true);
    expect(await ensureInLibrary({ owner: 'deck-owner', repo: 'chemistry', branch: 'main' })).toBe(false);
    expect(await ensureInLibrary({ owner: 'deck-owner', repo: 'chinese', branch: 'main' })).toBe(false);
    // The repo in another case is the same repo (Phase 2 Task 0a's re-review, O1).
    expect(await ensureInLibrary({ owner: 'Deck-Owner', repo: 'Chinese', branch: 'main' })).toBe(false);
    expect(await listRepos()).toEqual([
      { owner: 'deck-owner', repo: 'chinese', folder: 'hsk1' },
      { owner: 'deck-owner', repo: 'chemistry', branch: 'main' },
    ]);
  });
});
```

  `e2e/editor.spec.ts`: append

```ts
test('S43: a new deck is committed with the chosen format, repo, folder and file name', async ({ page }) => {
  const fake = await start(page, [{ path: 'README.md', text: '# decks\n' }]);
  const form = page.getByRole('form', { name: 'Start a new deck' });
  await form.getByLabel(/^Blocks/).check();
  await form.getByLabel('Repo').fill(`${OWNER}/decks`);
  await form.getByLabel('Folder').fill('chemistry');
  await form.getByLabel('File name').fill('named-reactions');
  await form.getByLabel('Sides').fill('Name, Conditions, Steps');
  await form.getByRole('button', { name: 'Start the deck' }).click();

  await page.getByLabel('Name, card 1').fill('Fischer esterification');
  await page.getByLabel('Conditions, card 1').fill('acid catalyst, heat');
  await page.getByLabel('Steps, card 1').fill('1. Protonate the carbonyl oxygen.\nConditions: dry\n2. The alcohol attacks the carbonyl carbon.');
  await save(page);
  await expect(page.getByText('Saved: flashcards: new deck chemistry/named-reactions (1 card)')).toBeVisible();

  expect(fake.commits.at(-1)?.paths).toEqual(['chemistry/named-reactions.md']);
  const text = fake.file(OWNER, 'decks', 'chemistry/named-reactions.md') ?? '';
  expect(text).toContain('Name: Fischer esterification');
  expect(text).toContain('\\Conditions: dry');
  expect(text).toContain('2. The alcohol attacks the carbonyl carbon.');
});
```

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS=src/ui/editor/library.test.ts`: FAIL, `Failed to resolve import "./library"`. `make e2e ARGS=e2e/editor.spec.ts`: the earlier tests pass; S43 times out on `getByRole('form', { name: 'Start a new deck' })`.
- [ ] **Step 3: Write the code.**

  `src/ui/editor/library.ts`:

```ts
import { sameRepo, type RepoRef } from '../../github';
import { listRepos, saveRepos } from '../../store';

/**
 * Adds a repo to the Library unless it is listed already, in any case (sameRepo, as the Library's Add
 * compares; Phase 2 Task 0a's re-review, O1), so a deck just created there shows up.
 */
export async function ensureInLibrary(repo: RepoRef): Promise<boolean> {
  const repos = await listRepos();
  if (repos.some((listed) => sameRepo(listed, repo))) return false;
  await saveRepos([...repos, { owner: repo.owner, repo: repo.repo, ...(repo.branch ? { branch: repo.branch } : {}) }]);
  return true;
}
```

  `src/ui/editor/NewDeckForm.tsx`:

```tsx
import { useEffect, useState, type FormEvent } from 'react';
import { canWrite, type RepoRef } from '../../github';
import { listRepos } from '../../store';
import { deckLocation } from '../library/location';
import { errorMessage } from '../library/messages';
import { newDraft, planNewDeck, type Draft } from './draft';

/** Starts a deck: format, repo, folder, file name and sides. It reaches GitHub on its first Save. */
export function NewDeckForm({ onStart }: { onStart: (draft: Draft) => void }) {
  const [repos, setRepos] = useState<RepoRef[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void listRepos().then(setRepos);
  }, []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const field = (name: string) => String(form.get(name) ?? '');
    const planned = planNewDeck({
      format: field('format') === 'blocks' ? 'blocks' : 'table',
      repo: field('repo'),
      branch: field('branch'),
      folder: field('folder'),
      fileName: field('fileName'),
      sides: field('sides'),
    });
    if (!planned.ok) {
      setProblem(planned.reason);
      return;
    }
    const { plan } = planned;
    setBusy(true);
    try {
      if (!(await canWrite(plan.repo))) {
        setProblem(`This token can't write to ${plan.repo.owner}/${plan.repo.repo}.`);
        return;
      }
      setProblem(null);
      onStart(newDraft(plan, await deckLocation(plan.repo, plan.path)));
    } catch (error) {
      setProblem(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form aria-label="Start a new deck" onSubmit={(event) => void submit(event)}>
      <h2>Start a new deck</h2>
      <fieldset>
        <legend>Format</legend>
        <label>
          <input type="radio" name="format" value="table" defaultChecked /> Table (.txt): one card per line, for vocab
        </label>
        <label>
          <input type="radio" name="format" value="blocks" /> Blocks (.md): one card per block, for long sides
        </label>
      </fieldset>
      <label>
        Repo
        <input name="repo" list="editor-repos" placeholder="owner/name" required />
      </label>
      <datalist id="editor-repos">
        {repos.map((repo) => (
          <option key={`${repo.owner}/${repo.repo}`} value={`${repo.owner}/${repo.repo}`} />
        ))}
      </datalist>
      <label>
        Branch
        <input name="branch" placeholder="the default branch" />
      </label>
      <label>
        Folder
        <input name="folder" placeholder="hsk1" />
      </label>
      <label>
        File name
        <input name="fileName" placeholder="chapter-3" required />
      </label>
      <label>
        Sides
        <input name="sides" defaultValue="Front, Back" />
      </label>
      {problem && <p role="alert">{problem}</p>}
      <button type="submit" disabled={busy}>
        Start the deck
      </button>
    </form>
  );
}
```

Edit 1, in `src/ui/editor/EditorPage.tsx`: replace

```tsx
import type { Draft } from './draft';
import type { NoticeContent }
```

with

```tsx
import type { Draft } from './draft';
import { NewDeckForm } from './NewDeckForm';
import type { NoticeContent }
```

Edit 2, in `src/ui/editor/EditorPage.tsx`: replace

```tsx
        <button type="submit">Open</button>
      </form>
    </section>
```

with

```tsx
        <button type="submit">Open</button>
      </form>
      <NewDeckForm onStart={(draft) => void begin(draft, [])} />
    </section>
```

Edit 3, in `src/ui/editor/EditorPage.tsx`: replace

```tsx
/** #/editor: pick a deck to edit, then edit it. Loaded only when visited (council Y4). */
```

with

```tsx
/** #/editor: pick a deck to edit or start one, then edit it. Loaded only when visited (council Y4). */
```

Edit 1, in `src/ui/editor/DeckEditor.tsx`: replace

```tsx
import { GridView } from './GridView';

```

with

```tsx
import { GridView } from './GridView';
import { ensureInLibrary } from './library';

```

Edit 2, in `src/ui/editor/DeckEditor.tsx`: replace

```tsx
        setNotice({ tone: 'ok', lines: [`Saved: ${result.message}`] });
        await reloadDecks();
```

with

```tsx
        setNotice({ tone: 'ok', lines: [`Saved: ${result.message}`] });
        if (draft.baseSha === null) await ensureInLibrary(draft.target.repo);
        await reloadDecks();
```

  `README.md`: remove `- a deck editor that commits to GitHub;` from the *Planned* list, and add to the list of what the app does (the README's section Phase 1 wrote for the pages):

```markdown
- **Editor** (`#/editor`): open a deck from your own repo or start one, edit it in a grid or card by card with live previews, upload images and sounds, and save it to GitHub. A deck changed on GitHub since you opened it is never overwritten: you see both versions. A changed key keeps its review history, and unsaved edits wait on the device until you come back.
```

- [ ] **Step 4: Run the checks; they pass.** `make check` (the suite, the suite again under `TZ=UTC`, lint, the leak scan, the build and the browser tests). Expected: all green.
- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
feat(editor): 🤖 start a new deck from the Editor page

The Editor page's new-deck form takes the format, repo, folder, file
name and sides, checks them, and checks the token can write to the repo.
The deck is edited like any other and committed by its first Save, which
refuses a path already taken (S43); its repo then joins the Library if
it isn't listed. The README lists the Editor among the pages.

Failing first: <the first failure line from Step 2>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Task 10
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
git add src/ui/editor/NewDeckForm.tsx \
  src/ui/editor/library.ts \
  src/ui/editor/EditorPage.tsx \
  src/ui/editor/DeckEditor.tsx \
  src/ui/editor/library.test.ts \
  e2e/editor.spec.ts \
  README.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

  Expected: the trailers show `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Task 10`.
- [ ] **Step 6: Review, look forward, close.**
  1. **Backward review.** **Tier 2:** Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from the task's base, `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, Standards and Spec in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Say at dispatch: "Tier 2: two-axis code-review, fixes for Critical and Important." Give the reviewers this task, the spec's rows for S43 and the spec. Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Fixes are their own commits, `fix(editor): 🤖 …` with this task's `Plan:` trailer. Grep the docs for any name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.
  2. **Forward review.** Phase 6 (Android) builds this same site with Capacitor: check its plan for anything that assumes the Editor is absent, or that names these files. Rewrite now, in this plan, every later listing that uses something this task changed, and name each under `Forward:`.
  3. **Docs.** `README.md` (Step 3). In the spec's scenario table: S43: status `built`, Phase and task `Phase 5, Tasks 3, 5 and 10`. The spec's status line stays `Phase 5 in progress on phase-5` until the phase end opens its PR.
  4. **Close.** In this plan: tick this task's boxes; set **Now** to `Phase end, step 1: The final whole-branch review.`; add any `> **Built differently** …` note at the task's head and its `**Ruling:**` lines; put deferred findings on the phase-end list. Then the close commit:

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
docs(plan): 🤖 close Task 10: Starting a new deck

Drift: <how the build departed from the listing, and why; or "none">
Rulings: a new deck's repo joins the Library on its first save (planning)
Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
Forward: <the later listings rewritten, by task, and how; or "none">
Tier: 2
Rounds: <the reviews and re-reviews run>
Findings: <Critical n, Important n, Minor n, and what became of each>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Task 10
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
git add docs/superpowers/plans/2026-11-30-flashcards-phase-5.md docs/superpowers/specs/2026-11-30-flashcards-design.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

  5. **Ledger.** Only now add `Task 10: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) to `.superpowers/sdd/2026-11-30-flashcards-phase-5/progress.md`.
  6. **CI.** The task is closed once a run on its closing commit, or a later one on `phase-5`, is green; a red run first reopens the newest task closed before it (`docs(plan): 🤖 reopen Task N: CI red`).

***

### Task 11: Phase end

> **Forward (Phase 2 end):** three steps still read as if the editor committed. Step 4's missing docs
> add the Guide's line on saving an edited deck until Phase 7 (kept on the device, then the
> downloaded file committed by hand under exactly its name, with the deck's log beside it when a key
> or side was renamed), beside the two ways to keep progress the Guide gained at Phase 2's end
> (Dan, Phase 2 Q&A item 6); step 7's changelog entry names the device save, not save-if-unchanged;
> and step 9's live check opens a deck in `#/editor` with no sign-in (the Phase 2 start note
> below). The phase-end list gains Phase 2's Task 14 spec M5 row, which this phase's device-only
> decks make bite (Task 10's note).

> **Forward (Phase 2 start):** S40 isn't this phase's, and S41, S42 and S43's commit parts are Phase
> 7's: this phase end checks their device parts, and the PR's live check edits a deck without
> signing in.

**Tier:** each step at the tier of what it touches · **Scenarios:** S38 to S44, S56 (all built), and the council rows this plan applied

Read `plan-driven-development`'s `references/phase-end.md` before the first unticked box. Each step ends with its own commit, which ticks its box and sets **Now** to the next step (`**Now:** Phase end, step K: <title>.`); after a crash, the first unticked box is where this resumes. Step 10 of the reference, Dan's closing commit, is the last phase's alone (Phase 6), so it is not here.

- [ ] **1. The final whole-branch review.** superpowers' final-review step, run as Matt Pocock's two-axis review (`mattpocock-skills:code-review`) from `git merge-base main HEAD`, given the spec, this plan and S38 to S44 and S56; then one fix dispatch and one scoped re-review (superpowers' `re-review-prompt.md`), and a ruling on whatever is left. Each fix is its own commit (`fix(editor): 🤖 …`, with `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Phase end`). Then:

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
docs(plan): 🤖 phase end step 1: record the final whole-branch review

<what this step did and why>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Phase end
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
git add <each path this step changed>
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [ ] **2. The rest of the ledger copied into the plan.** Whatever `.superpowers/sdd/2026-11-30-flashcards-phase-5/progress.md` holds that no closing commit carries goes under the task it belongs to, before superpowers deletes its workspace.

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
docs(plan): 🤖 phase end step 2: copy the ledger into the plan

<what this step did and why>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Phase end
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
git add <each path this step changed>
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [ ] **3. The phase-end council** on the whole branch: four read-only reviewers (goal fit and scenarios; reliability; security, with the security checklist one line per item and every task's tier re-checked, Task 5 being the only Tier 1; simplicity), each given the spec, this plan, the kickoff council's decisions for Phase 5 (G1, R1, R6, R9, R11, R13, R14, R23, S5, Y3, Y4, Y7, Y8, Y9, Y11, Y14, Y17) and `git merge-base main HEAD..HEAD`. Their reports are committed first, in `docs/superpowers/plans/2026-11-30-flashcards-phase-5-end-council.md`; each claim is then checked against the code or doc it cites, and each finding gets a severity and a decision (fixed in its own commit, the phase-end list, Later with a reason, or Dan).

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
docs(plan): 🤖 phase end step 3: record the phase-end council and its decisions

<what this step did and why>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Phase end
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
git add <each path this step changed>
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [ ] **4. The phase-end list worked through.** Each row below fixed in its own commit at the tier of what it touches, or moved to the spec's *Later* with a reason. Missing docs written now: at least a line in the Guide's "how decks work" pointing to the Editor (if Phase 1's Guide has no mention), and, beside the Guide's two ways to keep progress (Phase 2 Q&A item 6), how an edited deck is kept until Phase 7: on the device, then the downloaded file committed by hand under exactly its name, with the deck's log beside it in the same commit when a key or side was renamed; and `docs/architecture.md`'s overview diagram showing `src/ui` (with the Editor) solid, and the *Editing and saving a deck* diagram checked against the code.

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
docs(plan): 🤖 phase end step 4: work through the phase-end list

<what this step did and why>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Phase end
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
git add <each path this step changed>
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [ ] **5. The forward look** over Phase 6's plan (`docs/superpowers/plans/2026-11-30-flashcards-phase-6.md`): rewrite its listings to fit what Phase 5 built (the `#/editor` page in the Android build, Android's back button and `useLeaveGuard`, any test that counts nav entries or pages, any listing naming `src/ui/editor/`).

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
docs(plan): 🤖 phase end step 5: rewrite Phase 6 to fit what Phase 5 built

<what this step did and why>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Phase end
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
git add <each path this step changed>
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [ ] **6. The retro,** `docs/superpowers/plans/2026-11-30-flashcards-phase-5-retro.md`, in four parts: departures from the plan (each Built differently note and ruling, the planning rulings included, and why); items carried forward; metrics per tier (tasks, review rounds, fix commits, findings by severity, bugs found later by CI or use), tallied in the project's root folder from:

```bash
base=$(git merge-base main HEAD)
git log --format='%h %s%n%b' --grep='close Task' "$base..HEAD"
git log --format='%h %s' --grep='reopen Task' --grep='escaped from Task' "$base..HEAD"
```

  and starting over: what this phase would do differently. Then the retuning rules set Phase 6's tiers (a Tier 3 kind of task that hid an Important bug twice moves up; a Tier 1 re-review that found nothing may be dropped; a bug CI caught that a local check could have caught becomes a check; Tier 2's Standards axis with no Important or Critical means Phase 6 runs Tier 2 with one reviewer under both headings), each change written into Phase 6's plan and the retro.

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
docs(plan): 🤖 phase end step 6: write the retro and retune Phase 6

<what this step did and why>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Phase end
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
git add <each path this step changed>
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [ ] **7. A dated `CHANGELOG.md` entry** (`## <date>: Phase 5, the deck editor`: the Editor page, grid and card views, uploads, the checks, saving on the device and downloading the file to commit by hand until Phase 7, renames carried into the log, unsaved edits kept on the device, new decks), and the spec's status line set to `Phase 5 PR open (#N)`, the number filled in once step 8 opens the PR.

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
docs(plan): 🤖 phase end step 7: add the changelog entry and mark the PR open

<what this step did and why>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Phase end
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
git add <each path this step changed>
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [ ] **8. The PR,** by superpowers' `finishing-a-development-branch`, its PR option. Title `chore(repo): 🤖 merge Phase 5: Deck editor` in `$(git rev-parse --git-dir)/PR_TITLE`; body in `$(git rev-parse --git-dir)/PR_BODY.md`: what each task built, the council's findings and what became of them, the retro's link, every file the leak check couldn't scan (from `git log --format= --numstat origin/main..HEAD | awk '$1 == "-" { print "not scanned, check by eye: " $3 }'`; any such file waits for Dan), and last the line `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Phase end`. In the project's root folder, on `phase-5`:

```bash
if uv run --quiet --script scripts/leakcheck.py --message "$(git rev-parse --git-dir)/PR_TITLE" &&
   uv run --quiet --script scripts/leakcheck.py --message "$(git rev-parse --git-dir)/PR_BODY.md" &&
   cat "$(git rev-parse --git-dir)/PR_TITLE" "$(git rev-parse --git-dir)/PR_BODY.md" |
     gitleaks stdin --redact --no-banner --ignore-gitleaks-allow --config .githooks/gitleaks.toml; then
  gh pr create --base main --head phase-5 \
    --title "$(cat "$(git rev-parse --git-dir)/PR_TITLE")" --body-file "$(git rev-parse --git-dir)/PR_BODY.md"
else
  echo "STOP: the PR text has a finding; tell Dan its kind and where, never the matched text"
fi
```

  Fully vibed: once CI is green and steps 1 to 7 are done, merge, with `chore(repo): 🤖 merge Phase 5: Deck editor (#N)` in `$(git rev-parse --git-dir)/MERGE_SUBJECT`:

```bash
if uv run --quiet --script scripts/leakcheck.py --message "$(git rev-parse --git-dir)/MERGE_SUBJECT" &&
   gitleaks stdin --redact --no-banner --ignore-gitleaks-allow --config .githooks/gitleaks.toml < "$(git rev-parse --git-dir)/MERGE_SUBJECT"; then
  gh pr merge <N> --merge --match-head-commit <the scanned SHA> \
    --subject "$(cat "$(git rev-parse --git-dir)/MERGE_SUBJECT")" --body-file "$(git rev-parse --git-dir)/PR_BODY.md"
else
  echo "STOP: the merge subject has a finding; tell Dan its kind, never the matched text"
fi
```

  Never `--admin`, `--delete-branch`, squash or rebase. A file the leak check couldn't scan, or an open Critical, waits for Dan whatever the mode.

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
docs(plan): 🤖 phase end step 8: open the phase PR

<what this step did and why>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Phase end
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
git add <each path this step changed>
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

- [ ] **9. After the merge:** the live site, `https://chendaniely.github.io/flashcards/`, serves the new build: its nav shows Editor, and `#/editor` opens a deck the device keeps and saves an edit with no sign-in (sign-in is Phase 7's). The status line's `merged <commit> <date>` entry for Phase 5 comes with Phase 6's start (its step 3).

***

## Phase-end list

| Source task | Severity | File | Status |
|---|---|---|---|
| Phase 1 Task 8 Spec Minor (attached at Phase 1's end; this phase's Task 5 saves through it) | Minor | src/format/deck.ts (`readsBack`), src/ui/editor/save.ts | open: a table deck read without header lines (a plain CSV) is written without them unless a setting other than the name needs one, so a deck name changed in the editor is lost on Save; `readsBack` names its file after the deck, so it can't see the loss. Read back under the deck's own file name, or write the header lines when the name differs from the file's. Phase 3 built both (`readsBack`'s `fileName`, `convertDeck`), and since Phase 3's end Task 5's `saveDraft` writes through `convertDeck` with the deck's own path: it closes with Task 5's build, given a test that a header-less CSV renamed in the editor keeps its new name |
| Phase 2 Task 14 spec M5 (carried at Phase 2's end; this phase's Task 10 makes it bite) | Minor, Important once a deck lives only on the device | src/ui/library/LibraryPage.tsx (the "On this device" list's Remove) | open: Remove on "On this device" deletes a `local:` deck at once, without asking, though kickoff council R8 says Remove asks when a deck has reviews kept only here; its reviews stay under "Progress for decks no longer here", but the deck's text, which has no other copy, goes. Once the editor keeps a new or edited deck there until Phase 7, ask first, naming that the deck exists only on this device |
