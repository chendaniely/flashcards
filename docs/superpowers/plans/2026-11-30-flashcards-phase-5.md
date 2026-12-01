# flashcards Phase 5: Deck editor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An Editor page that opens a deck from a repo the token can write to, or starts a new one, edits it in a grid or card by card with live previews and uploads, runs the checks, and saves it in one commit only if the deck is unchanged on GitHub, carrying key and side renames into the review log.

**Architecture:** Pure pieces first: the side edits and save checks in `src/format/edit.ts`; the rename log lines in `src/progress/rename.ts`; the editor's draft (rows with ids that survive any edit, each row's key when opened, each side's original name, uploads waiting for Save) in `src/ui/editor/draft.ts`; upload naming in `src/ui/editor/media.ts`. `src/ui/editor/open.ts` and `save.ts` reach GitHub only through `src/github` (`canWrite`, `readText`, `listFiles`, `commitFiles` with each file's expected sha) and the device only through `src/store`. React screens in `src/ui/editor/` sit on top, registered as `#/editor` in `src/ui/pages.tsx`. No new dependency.

**Tech Stack:** TypeScript, React 19, Vite, Vitest (jsdom, fake-indexeddb), Playwright, ESLint, all at the versions Phase 1 pins; Phase 2's `FakeGitHub` (`src/test/fake-github.ts`, `e2e/fake-github.ts`) for every test that reaches GitHub.

**Spec:** `docs/superpowers/specs/2026-11-30-flashcards-design.md`

**Now:** Task 1: Side edits and the checks before saving, open.

***

## Global Constraints

From the spec, verbatim; every task's requirements include these.

- **The editor:** "The editor opens a deck in a repo the token can write to, or starts one (format, repo, folder, file name). Two views: a grid, one row per card, for vocab; a card view with a live preview beside each side for long sides. Add, delete and reorder cards and sides; edit the settings. Media: paste a URL, or upload an image or audio file, which is committed into the deck's folder and linked by a relative path."
- **Checks:** "Checks before saving: no empty or duplicate keys; every side named in `directions` exists." And from *Deck files*: "Keys must be non-empty and unique within a deck, and no two directions may share a prompt side".
- **Save:** "Save commits only if the deck is unchanged on GitHub since it was loaded; otherwise the app reloads it and shows both versions (Q&A 11). A key change writes a `rename` line to the review log in the same commit. Commit message: `flashcards: edit hsk1/chapter-3 (1 added, 2 changed)`."
- **Side renames:** "Renaming a side in the editor writes a `rename-side` line (old name, new name) to the log, as a key change writes `rename`."
- **One standard layout:** "the writer is stable, so writing a deck read from its own output changes nothing; the first save of a hand-written deck may tidy its spacing or header order once."
- **The review log:** "The review log sits beside its deck: `hsk1/chapter-3.txt` → `hsk1/chapter-3.reviews.tsv`. One line per event, tab-separated: time (UTC, ISO 8601), key, event …". "Merging: logs merge by union, duplicates dropped, sorted by time. A commit that finds the file changed on GitHub fetches it, merges and tries again; it never overwrites."
- **Whose log counts:** "Decks in this app's own repo (`decks/`, the recipes) are never given a committed log: their progress stays on the device." The editor's renames for such a deck go to the device log (`addUnsaved`).
- **Values and URLs:** "A URL is a full `https` address or a path relative to the deck file (Q&A 5). Values are never inserted as raw HTML: Markdown is rendered, then cleaned (D3)." Audio is "`[sound:url]` … written as Anki writes it".
- **Failure even if it works:** "a deck you can't read or fix in a text editor; review history lost without you being told; the token stored on the device, logged, or sent anywhere but `api.github.com`".
- **AGENTS.md, *This project*:** all computing in the browser; `src/github/` is the only code that makes network requests; the token lives in memory only, never in a test fixture (tests use Phase 2's `fakeToken()`); deck text is never inserted as raw HTML; any change to `src/github/` or the sanitising is Tier 1.
- **Dependencies:** none added in this phase.

## Review Focus

The inputs the spec implies but no scenario row names, most likely to bite first; each has its test in the task that owns the code.

1. **Two cards' keys, or two side names, swapped in one save.** Replaying the `rename` lines in order would pour one history into the other; a person expects either the histories carried over correctly or a refusal that says why. A swap is refused with the reason; a chain (A→B, B→C) is ordered so each history moves once. Tests: Task 2, `src/progress/rename.test.ts` ("orders a chain…", "refuses a swap…"); Task 5, `src/ui/editor/save.test.ts` ("refuses a swap of two keys").
2. **A side name holding a character the formats use as structure** (`Notes: extra`, `A>B`, `Q|A`, a line break). The writer would make a file that reads back with other sides; a person expects the editor to refuse before saving. Tests: Task 1, `src/format/edit.test.ts` ("refuses empty names, structural characters…"), `src/format/validate.test.ts` ("refuses a side name the formats cannot hold").
3. **The review log changing on GitHub while a key change saves** (another device's auto save). A person expects both their reviews and the rename kept, and an unchanged deck not reported as a conflict. Tests: Task 5, `src/ui/editor/save.test.ts` ("merges into a log another device changed meanwhile…"); `src/github/commit.test.ts` ("writes nothing when the branch moves during the commit").
4. **An upload that isn't an image or audio file, is empty, is over 10 MB, or was uploaded before.** A person expects the reason for a refusal, and one picture used twice to be one file. Tests: Task 4, `src/ui/editor/media.test.ts`; Task 5, `save.test.ts` ("leaves out an upload no card links to any more, and one already in the repo").
5. **A deck that fails its own checks (a key repeated by a hand edit), or a file that isn't a deck at all.** A person expects to open the first and fix it in the editor, and for the second the reasons and a way to fix it. Tests: Task 5, `src/ui/editor/open.test.ts` ("opens a deck with a repeated key…", "gives the reasons and GitHub's editor…").

***

### Task 1: Side edits and the checks before saving

**Tier:** 2 · **Scenarios:** S39, S44, S56 (a renamed side carried through the settings)

Listing run: at Phase 5's start (consumes code from Phases 1–4).

**Files:**
- Create: `src/format/edit.ts`
- Modify: `src/format/index.ts` (one export line)
- Modify: `docs/architecture.md` (the `src/format` interface block)
- Test: `src/format/edit.test.ts`, `src/format/validate.test.ts` (both new); `src/format/roundtrip.test.ts` (Phase 1's: one `describe` block added)

**Interfaces:**
- Consumes (Phase 1, `src/format`): `Card`, `Deck`, `DeckSettings`, `Direction` from `./types`; from `./deck`: `studySides(deck: Deck): string[]` and `validateDeck(deck: Deck): Issue[]`, whose messages are `Card ${n} has an empty key (${key}).`, `Card ${n} repeats the key "${k}" of card ${m}.` and `The direction ${label} names ${side}, which is not a side.`; `parseDeck(text, fileName): ParseResult` and `writeDeck(deck): string` from the barrel. Phase 1's tags rule: `Card.tags` is the only source, `card.values` never holds the tags side, and `settings.sides` still lists it.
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
export function checkForSave(deck: Deck): string[];
```

**Ruling (planning, decided without Dan):** a side name may not hold `: | , ; > # [ ] { } "`, a tab, a line break or the table's separator. Each is structure in one format (a `Side:` line and the YAML `sides:` list in blocks; `#columns`, `#directions` and cells in tables), so such a name would write a deck that reads back with other sides. Cost if wrong: a wanted name is refused with the reason, and the rule can be loosened per format later.

**Ruling (planning, decided without Dan):** `checkForSave` adds two checks to the spec's three: a blank deck name, and unusable side names. It returns `validateDeck`'s own messages for the spec's checks, so the editor and the Library say the same thing. Cost if wrong: one more refusal message.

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
  it('refuses empty names, structural characters, the separator and names in use', () => {
    const deck = vocab();
    expect(sideNameProblem(deck, '  ')).toBe('A side needs a name.');
    expect(sideNameProblem(deck, ' Audio')).toBe(`A side name can't start or end with a space: " Audio".`);
    expect(sideNameProblem(deck, 'Notes: extra')).toBe(
      `A side name can't contain : | , ; > # [ ] { } " a tab or a line break: Notes: extra`,
    );
    expect(sideNameProblem(deck, 'A>B')).not.toBeNull();
    expect(sideNameProblem(deck, 'Two\nlines')).not.toBeNull();
    expect(sideNameProblem(deck, 'Pinyin')).toBe('There is already a side named Pinyin.');
    expect(sideNameProblem(deck, 'Pinyin', 'Pinyin')).toBeNull();
    expect(sideNameProblem(deck, 'Audio clip')).toBeNull();
    expect(sideNameProblem({ ...deck, table: { separator: ' ', html: false, headerLines: true } }, 'Audio clip')).toBe(
      `A side name can't contain this deck's separator (" "): Audio clip`,
    );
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
    expect(deck.settings.key).toBe('Characters');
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
      reason: 'Hanzi is the key side, which identifies each card. Choose another key side first.',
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

  `src/format/validate.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { checkForSave, parseDeck, setValue, type Deck } from '.';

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
  const result = parseDeck(VOCAB, 'hsk1.txt');
  if (!result.ok) throw new Error(result.errors.map((e) => e.message).join('; '));
  return result.deck;
}

describe('the checks before saving (S39)', () => {
  it('passes a deck with nothing wrong', () => {
    expect(checkForSave(vocab())).toEqual([]);
  });

  it('refuses an empty key, naming the card', () => {
    expect(checkForSave(setValue(vocab(), 1, 'Hanzi', ''))).toEqual(['Card 2 has an empty key (Hanzi).']);
  });

  it('refuses a duplicate key, naming both cards', () => {
    expect(checkForSave(setValue(vocab(), 1, 'Hanzi', '你好'))).toEqual([
      'Card 2 repeats the key "你好" of card 1.',
    ]);
  });

  it('refuses a direction naming a side the deck lacks', () => {
    const deck = vocab();
    const broken: Deck = {
      ...deck,
      settings: { ...deck.settings, directions: [{ prompt: 'English', reveal: ['Hanzi', 'Audio'] }] },
    };
    expect(checkForSave(broken)).toEqual(['The direction English>Hanzi,Audio names Audio, which is not a side.']);
  });

  it('refuses a deck without a name', () => {
    const deck = vocab();
    expect(checkForSave({ ...deck, settings: { ...deck.settings, deck: ' ' } })).toEqual(['The deck needs a name.']);
  });

  it('refuses a side name the formats cannot hold', () => {
    const deck = vocab();
    const broken: Deck = {
      ...deck,
      settings: { ...deck.settings, sides: ['English', 'Hanzi', 'Pinyin', 'Notes: extra'] },
    };
    expect(checkForSave(broken)).toContain(
      `A side name can't contain : | , ; > # [ ] { } " a tab or a line break: Notes: extra`,
    );
  });
});
```

  `src/format/roundtrip.test.ts`: add `parseDeck`, `setValue`, `writeDeck` and `type Deck` to the file's imports wherever it already imports from `src/format` (add `import { parseDeck, setValue, writeDeck, type Deck } from '.';` if it has no such import; add `describe`, `expect`, `it` to its `vitest` import), then append:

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
```

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS="src/format/edit.test.ts src/format/validate.test.ts src/format/roundtrip.test.ts"`. Expected: FAIL. The new tests fail with `TypeError: … is not a function` (`sideNameProblem`, `setValue`, `checkForSave` don't exist yet); Phase 1's own tests in `roundtrip.test.ts` still pass.
- [ ] **Step 3: Write the code.**

  `src/format/edit.ts`:

```ts
// Edits the deck editor makes to a deck's sides and values, each keeping the settings consistent:
// a renamed side is renamed in the key, the tags setting and every direction. Pure.
import { studySides, validateDeck } from './deck';
import type { Card, Deck, DeckSettings, Direction } from './types';

export type EditResult = { ok: true; deck: Deck } | { ok: false; reason: string };

// Characters that carry structure in one of the two formats: `Side:` lines and YAML lists in
// blocks; `#columns`, `#directions` (`Prompt>A,B; …`) and the separator in tables.
const STRUCTURAL = /[:|,;>#[\]{}"\t\r\n]/;

const refused = (reason: string): EditResult => ({ ok: false, reason });

/** Why a side can't be named `name`, or null. `current` is the side being renamed, if any. */
export function sideNameProblem(deck: Deck, name: string, current?: string): string | null {
  if (name.trim() === '') return 'A side needs a name.';
  if (name !== name.trim()) return `A side name can't start or end with a space: "${name}".`;
  if (STRUCTURAL.test(name)) {
    return `A side name can't contain : | , ; > # [ ] { } " a tab or a line break: ${name}`;
  }
  if (deck.format === 'table' && deck.table && name.includes(deck.table.separator)) {
    return `A side name can't contain this deck's separator ("${deck.table.separator}"): ${name}`;
  }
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
    key: swap(s.key),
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
  if (name === s.key) {
    return refused(`${name} is the key side, which identifies each card. Choose another key side first.`);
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
    if (side === s.key) return refused(`${side} is the key side, so it can't hold tags.`);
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

/**
 * The reasons a save is refused, or none: a deck name, usable side names, and validateDeck's checks
 * (empty or duplicate keys, directions naming a missing side, two directions with one prompt).
 */
export function checkForSave(deck: Deck): string[] {
  const reasons: string[] = [];
  if (deck.settings.deck.trim() === '') reasons.push('The deck needs a name.');
  deck.settings.sides.forEach((side, i) => {
    const others: Deck = {
      ...deck,
      settings: { ...deck.settings, sides: deck.settings.sides.filter((_, j) => j !== i) },
    };
    const problem = sideNameProblem(others, side);
    if (problem) reasons.push(problem);
  });
  if (deck.settings.tags !== undefined && deck.settings.tags === deck.settings.key) {
    reasons.push(`${deck.settings.key} is both the key side and the tags side.`);
  }
  reasons.push(...validateDeck(deck).map((issue) => issue.message));
  return [...new Set(reasons)];
}
```

  `src/format/index.ts`: add the line

```ts
export * from './edit';
```

  `docs/architecture.md`: at the end of the `ts` block under the `src/format` heading, add

```ts
// Phase 5: the editor's edits (src/format/edit.ts)
export type EditResult = { ok: true; deck: Deck } | { ok: false; reason: string };
export function sideNameProblem(deck: Deck, name: string, current?: string): string | null; // no : | , ; > # [ ] { } " tab, line break or separator
export function valueOf(settings: DeckSettings, card: Card, side: string): string;            // the tags side reads card.tags
export function setValue(deck: Deck, index: number, side: string, value: string): Deck;       // the tags side writes card.tags
export function addSide(deck: Deck, name: string): EditResult;
export function renameSide(deck: Deck, from: string, to: string): EditResult;                 // key, tags, directions and cards follow
export function removeSide(deck: Deck, name: string): EditResult;                             // never the key side
export function moveSide(deck: Deck, name: string, by: -1 | 1): Deck;
export function setTagsSide(deck: Deck, side: string | null): EditResult;
export function checkForSave(deck: Deck): string[];                                           // deck name, side names, then validateDeck's messages
```

- [ ] **Step 4: Run the checks; they pass.** `make check` (the suite, the suite again under `TZ=UTC`, lint, the leak scan, the build and the browser tests). Expected: all green.
- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
feat(format): 🤖 add the editor's side edits and save checks

The deck editor (Phase 5) edits a Deck: values (the tags side through
card.tags), and sides added, renamed, removed and moved, each keeping the
key, the tags setting and the directions consistent. checkForSave gathers
the reasons a save is refused: a blank deck name, side names the formats
can't hold, then validateDeck's messages (S39). roundtrip.test.ts gains
S44: a hand-written deck's second save changes only the edited line.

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
  2. **Forward review.** Tasks 3 and 5 consume `setValue`, `valueOf`, `checkForSave` and the side edits; check their listings against what was built. Rewrite now, in this plan, every later listing that uses something this task changed, and name each under `Forward:`.
  3. **Docs.** `docs/architecture.md` already lists the new exports (Step 3). In the spec's scenario table: S39 and S44: status `built`, Phase and task `Phase 5, Task 1` (S39 also names Tasks 5 and 6); S56 stays `planned` until Task 5.
  4. **Close.** In this plan: tick this task's boxes; set **Now** to `Task 2: Renames carried into the review log, open.`; add any `> **Built differently** …` note at the task's head and its `**Ruling:**` lines; put deferred findings on the phase-end list. Then the close commit:

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
docs(plan): 🤖 close Task 1: Side edits and the checks before saving

Drift: <how the build departed from the listing, and why; or "none">
Rulings: side names refuse : | , ; > # [ ] { } " a tab, a line break and the separator (planning); checkForSave also refuses a blank deck name (planning)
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

**Tier:** 2 · **Scenarios:** S41, S56 (the editor's `rename-side` line)

Listing run: at Phase 5's start (consumes code from Phases 1–4).

**Files:**
- Create: `src/progress/rename.ts`
- Modify: `src/progress/index.ts` (one export line)
- Modify: `docs/architecture.md` (the `src/progress` interface block)
- Test: `src/progress/rename.test.ts`

**Interfaces:**
- Consumes (Phase 2, `src/progress`): `LogEvent` from `./types`; `parseLog(text: string): LogEvent[]`, `writeLog(events: LogEvent[]): string` and `mergeLogs(a: LogEvent[], b: LogEvent[]): LogEvent[]` (dedups by the escaped line, sorts by time then line) from `./log`; `replay(events: LogEvent[], now: Date, retention: number): Map<string, ScheduleState>` (state key `${cardKey}␟${promptSide}`, applying `rename` and `rename-side` in time order) from the barrel. Log columns: `rename` is `time, key, rename, newKey`; `rename-side` is `time, (empty), rename-side, from, to`; times are `toISOString()`.
- Produces (`src/progress`, through its barrel):

```ts
export interface Rename { from: string; to: string }
export function orderRenames(renames: Rename[]): Rename[] | null;
export function renameEvents(keys: Rename[], sides: Rename[], now: Date): { ok: true; events: LogEvent[] } | { ok: false; reason: string };
export function addToLog(logText: string | null, events: LogEvent[]): { events: LogEvent[]; text: string };
```

**Ruling (planning, decided without Dan):** two cards swapping keys (or two sides swapping names) in one save is refused with the reason, and a chain is ordered so each history moves once. Replay applies renames one at a time, so a swap would merge the two histories. Cost if wrong: a swap takes three saves (A→C, B→A, C→B).

**Ruling (planning, decided without Dan):** one save's rename lines are 1 ms apart, starting at the save's time, keys first, so `mergeLogs`' sort keeps their order. Cost if wrong: none found; a review logged in the same millisecond on another device would sort by its line.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [ ] **Step 1: Write the failing test,** `src/progress/rename.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { addToLog, orderRenames, renameEvents, replay, writeLog, type LogEvent } from '.';

const SAVED_AT = new Date('2026-11-10T09:00:00.000Z');
const NOW = new Date('2026-11-20T09:00:00.000Z');
const SEP = '␟';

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
    const renames = events(renameEvents([{ from: '茶', to: '茶叶' }], [], SAVED_AT));
    expect(renames).toEqual([{ time: '2026-11-10T09:00:00.000Z', key: '茶', event: 'rename', newKey: '茶叶' }]);
    expect(writeLog(renames).split('\n')).toContain('2026-11-10T09:00:00.000Z\t茶\trename\t茶叶');
  });

  it('keeps the card its history in every direction', () => {
    const before = replay(REVIEWS, NOW, 0.9);
    const renames = events(renameEvents([{ from: '茶', to: '茶叶' }], [], SAVED_AT));
    const after = replay([...REVIEWS, ...renames], NOW, 0.9);
    expect(after.get(`茶叶${SEP}English`)).toEqual(before.get(`茶${SEP}English`));
    expect(after.get(`茶叶${SEP}Hanzi`)).toEqual(before.get(`茶${SEP}Hanzi`));
    expect(after.has(`茶${SEP}English`)).toBe(false);
  });
});

describe('a side renamed in the editor (S56)', () => {
  it('becomes one rename-side line', () => {
    const renames = events(renameEvents([], [{ from: 'English', to: 'Meaning' }], SAVED_AT));
    expect(renames).toEqual([
      { time: '2026-11-10T09:00:00.000Z', key: '', event: 'rename-side', from: 'English', to: 'Meaning' },
    ]);
    expect(writeLog(renames).split('\n')).toContain('2026-11-10T09:00:00.000Z\t\trename-side\tEnglish\tMeaning');
  });

  it('keeps the directions it prompts their history', () => {
    const before = replay(REVIEWS, NOW, 0.9);
    const renames = events(renameEvents([], [{ from: 'English', to: 'Meaning' }], SAVED_AT));
    const after = replay([...REVIEWS, ...renames], NOW, 0.9);
    expect(after.get(`茶${SEP}Meaning`)).toEqual(before.get(`茶${SEP}English`));
    expect(after.get(`茶${SEP}Hanzi`)).toEqual(before.get(`茶${SEP}Hanzi`));
  });
});

describe('several renames in one save', () => {
  it('orders a chain so each history moves once', () => {
    expect(orderRenames([{ from: 'A', to: 'B' }, { from: 'B', to: 'C' }])).toEqual([
      { from: 'B', to: 'C' },
      { from: 'A', to: 'B' },
    ]);
    const log = [review('2026-11-01T10:00:00.000Z', 'A', 'English>Hanzi'), review('2026-11-02T10:00:00.000Z', 'B', 'English>Hanzi', 'again')];
    const renames = events(renameEvents([{ from: 'A', to: 'B' }, { from: 'B', to: 'C' }], [], SAVED_AT));
    expect(renames.map((e) => e.time)).toEqual(['2026-11-10T09:00:00.000Z', '2026-11-10T09:00:00.001Z']);
    const before = replay(log, NOW, 0.9);
    const after = replay([...log, ...renames], NOW, 0.9);
    expect(after.get(`B${SEP}English`)).toEqual(before.get(`A${SEP}English`));
    expect(after.get(`C${SEP}English`)).toEqual(before.get(`B${SEP}English`));
  });

  it('refuses a swap of two keys, with the reason', () => {
    expect(renameEvents([{ from: 'A', to: 'B' }, { from: 'B', to: 'A' }], [], SAVED_AT)).toEqual({
      ok: false,
      reason:
        'These key changes swap keys between cards (A → B, B → A), which would mix their review histories. Save one change, then the other.',
    });
  });

  it('refuses a swap of two side names, with the reason', () => {
    const result = renameEvents([], [{ from: 'English', to: 'Pinyin' }, { from: 'Pinyin', to: 'English' }], SAVED_AT);
    expect(result.ok).toBe(false);
  });

  it('ignores a rename back to the original name', () => {
    expect(events(renameEvents([{ from: 'A', to: 'A' }], [], SAVED_AT))).toEqual([]);
  });
});

describe('adding renames to a committed log', () => {
  it('keeps every line already there and adds the new ones in time order', () => {
    const existing = writeLog(REVIEWS);
    const renames = events(renameEvents([{ from: '茶', to: '茶叶' }], [], SAVED_AT));
    const result = addToLog(existing, renames);
    expect(result.events).toEqual([...REVIEWS, ...renames]);
    expect(result.text).toBe(writeLog([...REVIEWS, ...renames]));
    expect(addToLog(null, renames).text).toBe(writeLog(renames));
  });
});
```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/progress/rename.test.ts`. Expected: FAIL, `TypeError: … renameEvents is not a function` (and `orderRenames`, `addToLog`).
- [ ] **Step 3: Write the code.**

  `src/progress/rename.ts`:

```ts
// The editor's renames, as review-log events: a key change is a `rename` line and a side rename a
// `rename-side` line, so replay carries each card's and each direction's history across. Pure.
import { mergeLogs, parseLog, writeLog } from './log';
import type { LogEvent } from './types';

export interface Rename {
  from: string;
  to: string;
}

/**
 * Orders renames so each history moves once: a rename into a name that another rename is moving
 * away from runs after that one (A→B waits for B→C). Null when they form a cycle (a swap).
 */
export function orderRenames(renames: Rename[]): Rename[] | null {
  const pending = renames.filter((r) => r.from !== r.to);
  const ordered: Rename[] = [];
  while (pending.length > 0) {
    const next = pending.findIndex((r) => !pending.some((other) => other !== r && other.from === r.to));
    if (next === -1) return null;
    ordered.push(...pending.splice(next, 1));
  }
  return ordered;
}

const listed = (renames: Rename[]) =>
  renames
    .filter((r) => r.from !== r.to)
    .map((r) => `${r.from} → ${r.to}`)
    .join(', ');

/** The log lines for one save's renames, a millisecond apart from `now`, keys first. */
export function renameEvents(
  keys: Rename[],
  sides: Rename[],
  now: Date,
): { ok: true; events: LogEvent[] } | { ok: false; reason: string } {
  const keyOrder = orderRenames(keys);
  if (keyOrder === null) {
    return {
      ok: false,
      reason: `These key changes swap keys between cards (${listed(keys)}), which would mix their review histories. Save one change, then the other.`,
    };
  }
  const sideOrder = orderRenames(sides);
  if (sideOrder === null) {
    return {
      ok: false,
      reason: `These side renames swap names (${listed(sides)}), which would mix their directions' histories. Rename one side and save, then the other.`,
    };
  }
  const at = (i: number) => new Date(now.getTime() + i).toISOString();
  return {
    ok: true,
    events: [
      ...keyOrder.map((r, i): LogEvent => ({ time: at(i), key: r.from, event: 'rename', newKey: r.to })),
      ...sideOrder.map(
        (r, i): LogEvent => ({ time: at(keyOrder.length + i), key: '', event: 'rename-side', from: r.from, to: r.to }),
      ),
    ],
  };
}

/** A log with `events` merged in by union, as text and as events (`logText` null: no log yet). */
export function addToLog(logText: string | null, events: LogEvent[]): { events: LogEvent[]; text: string } {
  const merged = mergeLogs(logText === null ? [] : parseLog(logText), events);
  return { events: merged, text: writeLog(merged) };
}
```

  `src/progress/index.ts`: add the line

```ts
export * from './rename';
```

  `docs/architecture.md`: at the end of the `ts` block under the `src/progress` heading, add

```ts
// Phase 5: the editor's renames (src/progress/rename.ts)
export interface Rename { from: string; to: string }
export function orderRenames(renames: Rename[]): Rename[] | null;              // A→B after B→C; null for a swap
export function renameEvents(keys: Rename[], sides: Rename[], now: Date):
  { ok: true; events: LogEvent[] } | { ok: false; reason: string };            // 'rename' then 'rename-side', 1 ms apart from now
export function addToLog(logText: string | null, events: LogEvent[]): { events: LogEvent[]; text: string }; // parse, mergeLogs, writeLog
```

- [ ] **Step 4: Run the checks; they pass.** `make check` (the suite, the suite again under `TZ=UTC`, lint, the leak scan, the build and the browser tests). Expected: all green.
- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
feat(progress): 🤖 write the editor's renames as log lines

A key changed in the editor becomes a rename line and a renamed side a
rename-side line, so replay carries each card's and each direction's
history across (S41, S56). Chains are ordered so each history moves once;
a swap is refused with the reason, since replaying it would mix two
histories. addToLog merges the lines into the committed log by union.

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
  2. **Forward review.** Tasks 3 and 5 consume `Rename`, `renameEvents` and `addToLog`. Rewrite now, in this plan, every later listing that uses something this task changed, and name each under `Forward:`.
  3. **Docs.** `docs/architecture.md` lists the new exports (Step 3). In the spec's scenario table: S41: Phase and task `Phase 5, Tasks 2 and 5`, status stays `planned` until Task 5 commits the line with the deck.
  4. **Close.** In this plan: tick this task's boxes; set **Now** to `Task 3: The editor's draft, open.`; add any `> **Built differently** …` note at the task's head and its `**Ruling:**` lines; put deferred findings on the phase-end list. Then the close commit:

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
docs(plan): 🤖 close Task 2: Renames carried into the review log

Drift: <how the build departed from the listing, and why; or "none">
Rulings: a swap of keys or side names in one save is refused, chains ordered (planning); rename lines 1 ms apart from the save time (planning)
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

**Tier:** 2 · **Scenarios:** S38 (both views send the same edits), S41 (key changes tracked), S43 (a new deck planned), S56 (side renames tracked)

Listing run: at Phase 5's start (consumes code from Phases 1–4).

**Files:**
- Create: `src/ui/editor/draft.ts`
- Modify: `docs/architecture.md` (a new `src/ui/editor` interface block, after the `src/convert` one)
- Test: `src/ui/editor/draft.test.ts`

**Interfaces:**
- Consumes: Task 1's `addSide`, `moveSide`, `removeSide`, `renameSide`, `setTagsSide`, `setValue`, `sideNameProblem`, `valueOf`, `EditResult`; Phase 1's `cardKey`, `studySides`, `writeDeck`, `parseDeck` and the types `Card`, `Deck`, `DeckFormat`, `DeckSettings`, `Direction`, `TableLayout` (all from `src/format`); `RepoRef` (`src/github`); `LoadedDeck` (`src/store`); Task 2's `Rename` (`src/progress`).
- Produces (`src/ui/editor/draft.ts`): the block below, which Step 3 also adds to `docs/architecture.md`; the types `EditAction`, `SettingsPatch`, `DraftSummary`, `DeckLocation` (`{ id; url; branch }`, the shape of Phase 1's `deckLocation` result), `NewDeckInput` and `NewDeckPlan` are as the listing gives them.

```ts
// draft.ts: the deck being edited. Pure.
export interface PendingUpload { path: string; link: string; sha: string; bytes: Uint8Array<ArrayBuffer>; type: string }
export interface Row { id: string; card: Card; original: Card | null; originalKey: string | null }
export interface DeckTarget { repo: RepoRef; path: string }                    // repo.branch always set
export interface Draft {
  target: DeckTarget; deckId: string; url: string;
  baseSha: string | null;        // the deck's blob sha when opened; null when not on GitHub yet
  baseWritten: string | null;    // the deck as opened, written out
  format: DeckFormat; table?: TableLayout; settings: DeckSettings; originalSettings: DeckSettings | null;
  rows: Row[]; deleted: number; sideOrigin: Record<string, string | null>; uploads: PendingUpload[]; nextId: number;
}
export type EditAction = /* set-value, append-value, add-card, delete-card, move-card, add-side, rename-side,
                            remove-side, move-side, set-tags-side, set-settings, add-upload */;
export type DraftEdit = { ok: true; draft: Draft } | { ok: false; reason: string };
export function openDraft(loaded: LoadedDeck): Draft;
export function newDraft(plan: NewDeckPlan, location: DeckLocation): Draft;
export function planNewDeck(input: NewDeckInput): { ok: true; plan: NewDeckPlan } | { ok: false; reason: string };
export function applyEdit(draft: Draft, action: EditAction): DraftEdit;
export function applyEdits(draft: Draft, actions: EditAction[]): DraftEdit;
export function deckOf(draft: Draft): Deck;
export function loadedOf(draft: Draft, fetchedAt: string): LoadedDeck;
export function linkedUploads(draft: Draft): PendingUpload[];
export function summarize(draft: Draft): DraftSummary;
export function editMessage(draft: Draft): string;              // "flashcards: edit hsk1/chapter-3 (1 added, 2 changed)"
export function hasChanges(draft: Draft, written?: string): boolean;
export function keyRenames(draft: Draft): Rename[];
export function sideRenames(draft: Draft): Rename[];
export function rebase(draft: Draft, theirs: { text: string; sha: string } | null): Draft;
```

**Ruling (planning, decided without Dan):** the commit message extends the spec's example by the same pattern: the parts are `N added`, `N changed`, `N deleted`, `reordered`, `settings changed` and `N file(s) uploaded`, each only when it applies, and `layout tidied` when only the writer's tidying changed the file; a new deck is `flashcards: new deck <path without extension> (N cards)`. Cost if wrong: a reworded message, nothing else.

**Ruling (planning, decided without Dan):** changing the key *side* in the settings counts as a key change for every card (old key → new key), so the histories carry over; the spec's "a key change writes a `rename` line" read at deck scale. Cost if wrong: a deck's rename lines grow by one per card, once.

**Ruling (planning, decided without Dan):** a link appended to a value (an upload, Task 7) follows a space in a table deck and starts a new line in a block deck, so a table cell needs no quoting. Cost if wrong: none; both render the same.

**Ruling (planning, decided without Dan):** a new deck starts with one empty card and its first side as the key, and is not on GitHub until its first Save. Cost if wrong: none; the first save refuses the empty key until it is filled.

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
  rebase,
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
    const draft = edited(opened(), { type: 'set-settings', patch: { key: 'English' } });
    expect(keyRenames(draft)).toEqual([
      { from: '你好', to: 'hello' },
      { from: '茶', to: 'tea' },
      { from: '水', to: 'water' },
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

  it('refuses a side rename with the reason', () => {
    expect(applyEdit(opened(), { type: 'rename-side', from: 'English', to: 'Pin:yin' })).toEqual({
      ok: false,
      reason: `A side name can't contain : | , ; > # [ ] { } " a tab or a line break: Pin:yin`,
    });
  });
});

describe('a conflict kept as mine', () => {
  it('takes their version as the base, keeping the edits', () => {
    const draft = edited(opened(), { type: 'set-value', row: 'r0', side: 'English', value: 'hi' });
    const kept = rebase(draft, { text: 'their text', sha: 'b'.repeat(40) });
    expect(kept.baseSha).toBe('b'.repeat(40));
    expect(kept.rows).toBe(draft.rows);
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
      key: 'English',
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
  moveSide,
  removeSide,
  renameSide,
  setTagsSide,
  setValue,
  sideNameProblem,
  studySides,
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
import type { RepoRef } from '../../github';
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
  key?: string;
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

export function loadedOf(draft: Draft, fetchedAt: string): LoadedDeck {
  return {
    id: draft.deckId,
    repo: draft.target.repo,
    path: draft.target.path,
    url: draft.url,
    sha: draft.baseSha,
    deck: deckOf(draft),
    fetchedAt,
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
    format: deck.format,
    ...(deck.table ? { table: deck.table } : {}),
    settings: deck.settings,
    originalSettings: deck.settings,
    rows: deck.cards.map((card, i) => ({ id: `r${i}`, card, original: card, originalKey: cardKey(deck, card) || null })),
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
    format: plan.format,
    settings: { deck: plan.deck, sides: plan.sides, key: first, directions: [{ prompt: first, reveal: rest }] },
    originalSettings: null,
    rows: [{ id: 'r0', card: { values: Object.fromEntries(plan.sides.map((side) => [side, ''])), tags: [] }, original: null, originalKey: null }],
    deleted: 0,
    sideOrigin: Object.fromEntries(plan.sides.map((side) => [side, null])),
    uploads: [],
    nextId: 1,
  };
  if (plan.format === 'table') draft.table = { separator: separatorFor(plan.path), html: false, headerLines: true };
  return draft;
}

function separatorFor(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith('.tsv')) return '\t';
  if (lower.endsWith('.csv')) return ',';
  return '|';
}

const REPO = /^([A-Za-z0-9][A-Za-z0-9-]{0,38})\/([A-Za-z0-9._-]{1,100})$/;
const UNSAFE_PATH = /[\\:*?"<>|\u0000-\u001f]/;

/** Checks the new-deck form and turns it into a path and settings, or says what to fix. */
export function planNewDeck(input: NewDeckInput): { ok: true; plan: NewDeckPlan } | { ok: false; reason: string } {
  const refused = (reason: string) => ({ ok: false as const, reason });
  const repo = REPO.exec(input.repo.trim());
  if (!repo) return refused('Write the repo as owner/name, for example learner/flashcards-chinese.');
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
  const sides = input.sides.split(',').map((side) => side.trim()).filter((side) => side !== '');
  if (sides.length < 2) return refused('A deck needs at least two sides, separated by commas.');
  const accepted: string[] = [];
  for (const side of sides) {
    const probe: Deck = {
      format: input.format,
      settings: { deck: '', sides: accepted, key: '', directions: [] },
      cards: [],
      ...(input.format === 'table' ? { table: { separator: separatorFor(path), html: false, headerLines: true } } : {}),
    };
    const problem = sideNameProblem(probe, side);
    if (problem) return refused(problem);
    accepted.push(side);
  }
  const branch = input.branch.trim();
  return {
    ok: true,
    plan: {
      repo: { owner: repo[1], repo: repo[2], ...(branch ? { branch } : {}) },
      path,
      format: input.format,
      sides,
      deck: fileName.replace(/\.[^.]+$/, ''),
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

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** The commit message: `flashcards: edit hsk1/chapter-3 (1 added, 2 changed)`. */
export function editMessage(draft: Draft): string {
  const name = draft.target.path.replace(/\.[^./]+$/, '');
  if (draft.baseSha === null) return `flashcards: new deck ${name} (${plural(draft.rows.length, 'card')})`;
  const s = summarize(draft);
  const parts = [
    s.added > 0 ? `${s.added} added` : '',
    s.changed > 0 ? `${s.changed} changed` : '',
    s.deleted > 0 ? `${s.deleted} deleted` : '',
    s.reordered ? 'reordered' : '',
    s.settings ? 'settings changed' : '',
    s.uploads > 0 ? `${plural(s.uploads, 'file')} uploaded` : '',
  ].filter((part) => part !== '');
  return `flashcards: edit ${name} (${parts.length > 0 ? parts.join(', ') : 'layout tidied'})`;
}

/** Whether a save would commit anything. `written` is writeDeck(deckOf(draft)), if already made. */
export function hasChanges(draft: Draft, written: string = writeDeck(deckOf(draft))): boolean {
  return draft.baseSha === null || written !== draft.baseWritten || linkedUploads(draft).length > 0;
}

/** Each card whose key changed since the deck was opened: old key → new key. */
export function keyRenames(draft: Draft): Rename[] {
  return draft.rows.flatMap((row) => {
    const key = row.card.values[draft.settings.key] ?? '';
    return row.originalKey && key && row.originalKey !== key ? [{ from: row.originalKey, to: key }] : [];
  });
}

/** Each side whose name changed since the deck was opened: old name → new name. */
export function sideRenames(draft: Draft): Rename[] {
  return Object.entries(draft.sideOrigin).flatMap(([side, origin]) =>
    origin !== null && origin !== side ? [{ from: origin, to: side }] : [],
  );
}

/** Keeps these edits on top of `theirs`, so the next save replaces it; null when the file is gone. */
export function rebase(draft: Draft, theirs: { text: string; sha: string } | null): Draft {
  return { ...draft, baseSha: theirs?.sha ?? null, baseWritten: theirs?.text ?? null };
}
```

  `docs/architecture.md`: after the `src/convert` interface block, add

````markdown
### `src/ui/editor` (Phase 5)

```ts
// draft.ts: the deck being edited. Pure.
export interface PendingUpload { path: string; link: string; sha: string; bytes: Uint8Array<ArrayBuffer>; type: string }
export interface Row { id: string; card: Card; original: Card | null; originalKey: string | null }
export interface DeckTarget { repo: RepoRef; path: string }                    // repo.branch always set
export interface Draft {
  target: DeckTarget; deckId: string; url: string;
  baseSha: string | null;        // the deck's blob sha when opened; null when not on GitHub yet
  baseWritten: string | null;    // the deck as opened, written out
  format: DeckFormat; table?: TableLayout; settings: DeckSettings; originalSettings: DeckSettings | null;
  rows: Row[]; deleted: number; sideOrigin: Record<string, string | null>; uploads: PendingUpload[]; nextId: number;
}
export type EditAction = /* set-value, append-value, add-card, delete-card, move-card, add-side, rename-side,
                            remove-side, move-side, set-tags-side, set-settings, add-upload */;
export type DraftEdit = { ok: true; draft: Draft } | { ok: false; reason: string };
export function openDraft(loaded: LoadedDeck): Draft;
export function newDraft(plan: NewDeckPlan, location: DeckLocation): Draft;
export function planNewDeck(input: NewDeckInput): { ok: true; plan: NewDeckPlan } | { ok: false; reason: string };
export function applyEdit(draft: Draft, action: EditAction): DraftEdit;
export function applyEdits(draft: Draft, actions: EditAction[]): DraftEdit;
export function deckOf(draft: Draft): Deck;
export function loadedOf(draft: Draft, fetchedAt: string): LoadedDeck;
export function linkedUploads(draft: Draft): PendingUpload[];
export function summarize(draft: Draft): DraftSummary;
export function editMessage(draft: Draft): string;              // "flashcards: edit hsk1/chapter-3 (1 added, 2 changed)"
export function hasChanges(draft: Draft, written?: string): boolean;
export function keyRenames(draft: Draft): Rename[];
export function sideRenames(draft: Draft): Rename[];
export function rebase(draft: Draft, theirs: { text: string; sha: string } | null): Draft;
```
````

- [ ] **Step 4: Run the checks; they pass.** `make check` (the suite, the suite again under `TZ=UTC`, lint, the leak scan, the build and the browser tests). Expected: all green.
- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
feat(editor): 🤖 add the editor's draft of a deck

The draft holds a deck's cards as rows whose ids survive any edit, each
row's card and key as opened, and each side's original name. From those
it counts the changes for the commit message, lists the key changes
(S41) and side renames (S56) for the review log, and says whether a save
has anything to do. Both views send the same edits to it (S38).
planNewDeck checks the new-deck form: repo, folder, file name, format
and sides (S43).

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
  2. **Forward review.** Tasks 5 to 8 consume the draft; check every `EditAction` they send and every draft function they call. Rewrite now, in this plan, every later listing that uses something this task changed, and name each under `Forward:`.
  3. **Docs.** `docs/architecture.md` gains the `src/ui/editor` block (Step 3). In the spec's scenario table: S38, S41, S43 and S56: add `Phase 5, Task 3` to Phase and task; statuses stay `planned` until the tasks that prove them end to end (5, 6, 8).
  4. **Close.** In this plan: tick this task's boxes; set **Now** to `Task 4: Uploads named and placed beside the deck, open.`; add any `> **Built differently** …` note at the task's head and its `**Ruling:**` lines; put deferred findings on the phase-end list. Then the close commit:

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
docs(plan): 🤖 close Task 3: The editor's draft

Drift: <how the build departed from the listing, and why; or "none">
Rulings: commit message parts beyond the spec example, and the new-deck message (planning); a key-side change renames every card (planning); an appended link after a space in tables, a new line in blocks (planning); a new deck starts with one empty card (planning)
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

**Tier:** 2 · **Scenarios:** S42

Listing run: at Phase 5's start (consumes code from Phases 1–4).

**Files:**
- Create: `src/ui/editor/blobsha.ts`, `src/ui/editor/media.ts`
- Modify: `docs/architecture.md` (the `src/ui/editor` block)
- Test: `src/ui/editor/blobsha.test.ts`, `src/ui/editor/media.test.ts`

**Interfaces:**
- Consumes: Task 3's `PendingUpload`.
- Produces:

```ts
// src/ui/editor/blobsha.ts
export function gitBlobSha(content: string | Uint8Array): string;
// src/ui/editor/media.ts
export const MAX_UPLOAD_BYTES: number;
export const UPLOAD_ACCEPT: string;
export function prepareUpload(file: { name: string; bytes: Uint8Array<ArrayBuffer> }, deckPath: string): { ok: true; upload: PendingUpload; value: string } | { ok: false; reason: string };
```

**Ruling (planning, decided without Dan):** an upload goes in a `media/` folder beside the deck, as `.apkg` import's media does (Phase 4), named `<the file's name, as ASCII>-<the first 8 hex of its git blob sha>.<ext>`; an image is linked as `![name](media/…)`, audio as `[sound:media/…]`. The spec says "committed into the deck's folder"; `media/` is inside it and keeps the deck files apart from the media. A content-derived name means the same file always gets the same name, so a second upload of it is not a second file, and two different files can't share one. Cost if wrong: a moved folder; links are relative, so moving it is one edit per link.

**Ruling (planning, decided without Dan):** uploads are PNG, JPEG, GIF, WebP, MP3, M4A, Ogg and WAV, at most 10 MB; SVG is left out, because an SVG opened from an object URL is a document in the app's origin. Cost if wrong: a wanted type or size is refused with the reason.

**Ruling (planning, decided without Dan):** `gitBlobSha` is a small SHA-1 in plain TypeScript, not Web Crypto, because the tests' jsdom has no `crypto.subtle` (jsdom 31 implements only `getRandomValues` and `randomUUID`) and the hash must match git's. Cost if wrong: none; it is checked against `git hash-object` values.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [ ] **Step 1: Write the failing tests.**

  `src/ui/editor/blobsha.test.ts` (its values are `git hash-object` output):

```ts
import { describe, expect, it } from 'vitest';
import { gitBlobSha } from './blobsha';

describe('gitBlobSha', () => {
  it('matches git hash-object', () => {
    expect(gitBlobSha('hello\n')).toBe('ce013625030ba8dba906f756967f9e9ca394464a');
    expect(gitBlobSha('')).toBe('e69de29bb2d1d6434b8b29ae775ad8c2e48c5391');
    expect(gitBlobSha('你好\n')).toBe('e6076a05b53658ebd812398523da7f38fc552aa1');
    expect(gitBlobSha(new TextEncoder().encode('hello\n'))).toBe('ce013625030ba8dba906f756967f9e9ca394464a');
  });
});
```

  `src/ui/editor/media.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { gitBlobSha } from './blobsha';
import { MAX_UPLOAD_BYTES, prepareUpload } from './media';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const MP3 = new Uint8Array([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 0]);

describe('preparing an upload (S42)', () => {
  it('names an image after the file and its content, beside the deck, linked by a relative path', () => {
    const result = prepareUpload({ name: 'Green Tea.PNG', bytes: PNG }, 'hsk1/chapter-3.txt');
    const short = gitBlobSha(PNG).slice(0, 8);
    expect(result).toEqual({
      ok: true,
      upload: {
        path: `hsk1/media/green-tea-${short}.png`,
        link: `media/green-tea-${short}.png`,
        sha: gitBlobSha(PNG),
        bytes: PNG,
        type: 'image/png',
      },
      value: `![green-tea](media/green-tea-${short}.png)`,
    });
  });

  it('links audio the way Anki writes it', () => {
    const result = prepareUpload({ name: 'nǐ hǎo.mp3', bytes: MP3 }, 'chapter-3.txt');
    const short = gitBlobSha(MP3).slice(0, 8);
    expect(result.ok && result.upload.path).toBe(`media/ni-hao-${short}.mp3`);
    expect(result.ok && result.value).toBe(`[sound:media/ni-hao-${short}.mp3]`);
  });

  it('gives the same file the same name, and different content a different one', () => {
    const a = prepareUpload({ name: '茶.png', bytes: PNG }, 'hsk1/a.txt');
    const b = prepareUpload({ name: '茶.png', bytes: PNG }, 'hsk1/a.txt');
    const c = prepareUpload({ name: '茶.png', bytes: new Uint8Array([...PNG, 9]) }, 'hsk1/a.txt');
    expect(a.ok && a.upload.path).toBe(b.ok && b.upload.path);
    expect(a.ok && a.upload.path).not.toBe(c.ok && c.upload.path);
    expect(a.ok && a.upload.link).toMatch(/^media\/file-[0-9a-f]{8}\.png$/);
  });

  it('refuses other kinds of file, empty files and files over 10 MB, with the reason', () => {
    expect(prepareUpload({ name: 'diagram.svg', bytes: PNG }, 'a.txt')).toEqual({
      ok: false,
      reason: "diagram.svg isn't a file the editor uploads: png, jpg, jpeg, gif, webp, mp3, m4a, ogg, oga, wav.",
    });
    expect(prepareUpload({ name: 'notes', bytes: PNG }, 'a.txt').ok).toBe(false);
    expect(prepareUpload({ name: 'blank.png', bytes: new Uint8Array(0) }, 'a.txt')).toEqual({
      ok: false,
      reason: 'blank.png is empty.',
    });
    expect(prepareUpload({ name: 'huge.wav', bytes: new Uint8Array(MAX_UPLOAD_BYTES + 1) }, 'a.txt')).toEqual({
      ok: false,
      reason: 'huge.wav is 10.0 MB; uploads are limited to 10 MB.',
    });
  });
});
```

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS="src/ui/editor/blobsha.test.ts src/ui/editor/media.test.ts"`. Expected: FAIL, `Failed to resolve import "./blobsha"` and `"./media"`.
- [ ] **Step 3: Write the code.**

  `src/ui/editor/blobsha.ts`:

```ts
// src/github/blobsha.ts: git's blob id, computed on the device so no request is needed.

function sha1(bytes: Uint8Array): string {
  const length = bytes.length;
  const padded = new Uint8Array(((length + 9 + 63) >> 6) << 6);
  padded.set(bytes);
  padded[length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor(length / 0x20000000));
  view.setUint32(padded.length - 4, (length * 8) >>> 0);
  let h0 = 0x67452301, h1 = 0xefcdab89, h2 = 0x98badcfe, h3 = 0x10325476, h4 = 0xc3d2e1f0;
  const w = new Uint32Array(80);
  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4);
    for (let i = 16; i < 80; i++) {
      const x = w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16];
      w[i] = (x << 1) | (x >>> 31);
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4;
    for (let i = 0; i < 80; i++) {
      const f = i < 20 ? (b & c) | (~b & d) : i < 40 ? b ^ c ^ d : i < 60 ? (b & c) | (b & d) | (c & d) : b ^ c ^ d;
      const k = i < 20 ? 0x5a827999 : i < 40 ? 0x6ed9eba1 : i < 60 ? 0x8f1bbcdc : 0xca62c1d6;
      const t = (((a << 5) | (a >>> 27)) + f + e + k + w[i]) >>> 0;
      e = d; d = c; c = (b << 30) | (b >>> 2); b = a; a = t;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0; h4 = (h4 + e) >>> 0;
  }
  return [h0, h1, h2, h3, h4].map((h) => h.toString(16).padStart(8, '0')).join('');
}

/** The id git gives a file's content: SHA-1 of "blob <byte length>\0" then the bytes. */
export function gitBlobSha(content: string | Uint8Array): string {
  const body = typeof content === 'string' ? new TextEncoder().encode(content) : content;
  const head = new TextEncoder().encode(`blob ${body.length}\0`);
  const all = new Uint8Array(head.length + body.length);
  all.set(head);
  all.set(body, head.length);
  return sha1(all);
}
```

  `src/ui/editor/media.ts`:

```ts
// An uploaded image or audio file, made ready to commit beside its deck: a name from the file's
// own name and content (so the same file always gets the same name), its path in the repo, and
// the value that links it by a relative path. Pure.
import { gitBlobSha } from './blobsha';
import type { PendingUpload } from './draft';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

const TYPES: Record<string, { kind: 'image' | 'audio'; mime: string }> = {
  png: { kind: 'image', mime: 'image/png' },
  jpg: { kind: 'image', mime: 'image/jpeg' },
  jpeg: { kind: 'image', mime: 'image/jpeg' },
  gif: { kind: 'image', mime: 'image/gif' },
  webp: { kind: 'image', mime: 'image/webp' },
  mp3: { kind: 'audio', mime: 'audio/mpeg' },
  m4a: { kind: 'audio', mime: 'audio/mp4' },
  ogg: { kind: 'audio', mime: 'audio/ogg' },
  oga: { kind: 'audio', mime: 'audio/ogg' },
  wav: { kind: 'audio', mime: 'audio/wav' },
};

/** For the file input's accept attribute. */
export const UPLOAD_ACCEPT = Object.keys(TYPES)
  .map((ext) => `.${ext}`)
  .join(',');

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

export function prepareUpload(
  file: { name: string; bytes: Uint8Array<ArrayBuffer> },
  deckPath: string,
): { ok: true; upload: PendingUpload; value: string } | { ok: false; reason: string } {
  const dot = file.name.lastIndexOf('.');
  const ext = dot < 0 ? '' : file.name.slice(dot + 1).toLowerCase();
  const type = TYPES[ext];
  if (type === undefined) {
    return { ok: false, reason: `${file.name} isn't a file the editor uploads: ${Object.keys(TYPES).join(', ')}.` };
  }
  if (file.bytes.length === 0) return { ok: false, reason: `${file.name} is empty.` };
  if (file.bytes.length > MAX_UPLOAD_BYTES) {
    const mb = (file.bytes.length / (1024 * 1024)).toFixed(1);
    return { ok: false, reason: `${file.name} is ${mb} MB; uploads are limited to 10 MB.` };
  }
  const sha = gitBlobSha(file.bytes);
  const base = slug(file.name.slice(0, dot));
  const link = `media/${base}-${sha.slice(0, 8)}.${ext}`;
  const folder = deckPath.includes('/') ? deckPath.slice(0, deckPath.lastIndexOf('/') + 1) : '';
  return {
    ok: true,
    upload: { path: `${folder}${link}`, link, sha, bytes: file.bytes, type: type.mime },
    value: type.kind === 'image' ? `![${base}](${link})` : `[sound:${link}]`,
  };
}
```

  `docs/architecture.md`: at the end of the `src/ui/editor` block's `ts` code, add

```ts
// blobsha.ts, media.ts: uploads. Pure.
export function gitBlobSha(content: string | Uint8Array): string;          // as `git hash-object`
export const MAX_UPLOAD_BYTES: number;                                      // 10 MB
export const UPLOAD_ACCEPT: string;                                         // ".png,.jpg,…" for the file input
export function prepareUpload(file: { name: string; bytes: Uint8Array<ArrayBuffer> }, deckPath: string):
  { ok: true; upload: PendingUpload; value: string } | { ok: false; reason: string }; // "<deck folder>/media/<name>-<sha8>.<ext>"
```

- [ ] **Step 4: Run the checks; they pass.** `make check` (the suite, the suite again under `TZ=UTC`, lint, the leak scan, the build and the browser tests). Expected: all green.
- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
feat(editor): 🤖 name uploads by content and place them beside the deck

An uploaded image or audio file gets a name from its own name and its
git blob sha, a path in the deck's media/ folder, and the value that
links it relatively: ![name](media/...) or [sound:media/...] (S42).
Other types, empty files and files over 10 MB are refused with the
reason. gitBlobSha is plain TypeScript, matching git hash-object.

Failing first: <the first failure line from Step 2>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Task 4
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
git add src/ui/editor/blobsha.ts \
  src/ui/editor/media.ts \
  src/ui/editor/blobsha.test.ts \
  src/ui/editor/media.test.ts \
  docs/architecture.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

  Expected: the trailers show `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Task 4`.
- [ ] **Step 6: Review, look forward, close.**
  1. **Backward review.** **Tier 2:** Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from the task's base, `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, Standards and Spec in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Say at dispatch: "Tier 2: two-axis code-review, fixes for Critical and Important." Give the reviewers this task, the spec's rows for S42 and the spec. Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Fixes are their own commits, `fix(editor): 🤖 …` with this task's `Plan:` trailer. Grep the docs for any name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.
  2. **Forward review.** Tasks 5 and 7 consume `prepareUpload` and `UPLOAD_ACCEPT`. Rewrite now, in this plan, every later listing that uses something this task changed, and name each under `Forward:`.
  3. **Docs.** `docs/architecture.md` lists the new exports (Step 3). In the spec's scenario table: S42: add `Phase 5, Task 4` to Phase and task; status stays `planned` until Task 7.
  4. **Close.** In this plan: tick this task's boxes; set **Now** to `Task 5: Opening and saving: one commit, refused if the deck changed, open.`; add any `> **Built differently** …` note at the task's head and its `**Ruling:**` lines; put deferred findings on the phase-end list. Then the close commit:

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
docs(plan): 🤖 close Task 4: Uploads named and placed beside the deck

Drift: <how the build departed from the listing, and why; or "none">
Rulings: uploads in media/ beside the deck, named by content (planning); the upload types and the 10 MB cap, no SVG (planning); a plain-TypeScript SHA-1 (planning)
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

**Tier:** 1 · **Scenarios:** S39, S40, S41, S42, S43, S56

Tier 1 because it adds tests to `src/github/`, and a wrong save would lose a deck's edits or a log's history.

Listing run: at Phase 5's start (consumes code from Phases 1–4).

**Files:**
- Create: `src/ui/editor/open.ts`, `src/ui/editor/save.ts`
- Modify: `docs/architecture.md` (the `src/ui/editor` block; a new *Editing and saving a deck* diagram)
- Test: `src/ui/editor/open.test.ts`, `src/ui/editor/save.test.ts` (both new); `src/github/commit.test.ts` (Phase 2's: one `describe` block added)

**Interfaces:**
- Consumes:
  - `src/github` (Phases 1 and 2): `canWrite(ref: RepoRef): Promise<boolean>` (false with no token for `ref.owner`); `readText(ref: RepoRef, path: string): Promise<{ text: string; sha: string }>`; `listFiles(ref: RepoRef): Promise<RepoFile[]>` (repo-relative paths under `ref.folder`); `commitFiles(ref: RepoRef, changes: FileChange[], message: string): Promise<{ commitSha: string; shas: Record<string, string> }>`, where `FileChange.expectedSha` undefined means don't check, null means the file must not exist yet, a string is its current blob sha, and any mismatch or a moved branch throws `ConflictError` before anything is written; `NotFoundError`, `RateLimitError` (`resetAt: Date`), `AuthRequiredError`; `signIn(login, token)`, `signOut()`.
  - `src/ui/library/location.ts` (Phase 1): `deckLocation(ref: RepoRef, path: string): Promise<{ id: string; url: string; branch: string }>`.
  - `src/format` (Phase 1): `readTable(text, fileName)` and `readBlocks(text, fileName)`, which return the deck before validation (`{ ok: true; deck; warnings; cardLines } | { ok: false; errors }`); `Issue`; `writeDeck`; Task 1's `checkForSave`.
  - `src/progress` (Phase 2): `logIsMine(deck: LoadedDeck): Promise<boolean>`, `logPath(deckPath: string): string`, `parseLog`, `writeLog`, `replay`, `LogEvent`; Task 2's `renameEvents`, `addToLog`.
  - `src/store` (Phases 1 and 2): `putDeck`, `getDeck`, `addUnsaved(deckId, e)`, `putLog(deckId, events, sha)`, `getLog(deckId)`, `LoadedDeck`; `resetDb()` from `src/store/db.ts`.
  - `src/test/fake-github.ts` (Phase 2): `FakeGitHub` (`new FakeGitHub({ repos, login, token })`; `fetch`, `commits`, `calls`, `file`, `sha`, `setFile`, `failNextPatch`), `fakeToken()`. Repos the login owns answer `permissions.push: true`.
  - Task 3's draft functions; Task 4's `prepareUpload`.
- Produces: the `open.ts` and `save.ts` exports in the block Step 3 adds to `docs/architecture.md`:

```ts
// open.ts, save.ts: GitHub through src/github only.
export type OpenResult = { kind: 'ok'; draft: Draft } | { kind: 'read-only' } | { kind: 'missing' }
  | { kind: 'unreadable'; errors: Issue[]; editUrl: string } | { kind: 'failed'; reason: string };
export function openDeck(ref: RepoRef, path: string): Promise<OpenResult>;   // canWrite, then readText fresh, read without validation
export function readAny(text: string, path: string): { ok: true; deck: Deck } | { ok: false; errors: Issue[] };
export function reopen(draft: Draft, theirs: { text: string; sha: string }): { ok: true; draft: Draft } | { ok: false; errors: Issue[] };
export function githubEditUrl(repo: RepoRef, branch: string, path: string): string;
export function whyFailed(error: unknown): string;
export type SaveResult = { kind: 'saved'; loaded: LoadedDeck; message: string } | { kind: 'nothing' }
  | { kind: 'refused'; reasons: string[] } | { kind: 'conflict'; mine: string; theirs: { text: string; sha: string } | null }
  | { kind: 'failed'; reason: string };
export function saveDraft(draft: Draft, now?: Date): Promise<SaveResult>;   // one commit: deck @ base sha, new uploads, log + renames
```

**Ruling (planning, decided without Dan):** the editor opens a deck fresh from GitHub, not from the device's copy, and reads it without validation (`readTable`/`readBlocks`), so a deck the Library skips for a repeated key can be opened and fixed; a file that isn't a deck shows its errors and a link to GitHub's own editor. Cost if wrong: one request more per open.

**Ruling (planning, decided without Dan):** uploads wait in the draft and go in the save's one commit (deck, uploads, log), with `expectedSha: null`; an upload already in the repo with the same content is left out, and one no card links to any more is not committed. Cost if wrong: an upload is lost if the tab closes before Save, as unsaved edits are.

**Ruling (planning, decided without Dan):** when the commit meets a conflict and the deck itself is unchanged (the log, an upload or the branch moved), the save re-reads and rebuilds the commit, three tries in all, merging the log by union; only a changed or deleted deck returns `conflict`. A new deck whose path is taken is refused with the reason, overwriting nothing. Cost if wrong: a busy repo makes a save fail after three tries, with nothing lost.

**Ruling (planning, decided without Dan):** after a save that committed the log, the editor caches it with `putLog`, so Review on this device sees the rename at once; when the log isn't the user's (this app's own repo), the renames go to the device log with `addUnsaved`. Cost if wrong: none found.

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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { signIn, signOut } from '../../github';
import { parseLog, replay, writeLog, type LogEvent } from '../../progress';
import { getDeck, getLog } from '../../store';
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
    const result = await saveDraft(draft, SAVED_AT);
    expect(result.kind).toBe('saved');
    expect(fake.commits).toHaveLength(before + 1);
    expect(fake.commits.at(-1)?.message).toBe('flashcards: edit hsk1/chapter-3 (1 changed)');
    expect([...(fake.commits.at(-1)?.paths ?? [])].sort()).toEqual([LOG_PATH, DECK_PATH].sort());
    expect(file(DECK_PATH)).toContain('tea|茶叶|chá');
    const log = parseLog(file(LOG_PATH) ?? '');
    expect(log).toContainEqual({ time: '2026-11-30T10:00:00.000Z', key: '茶', event: 'rename', newKey: '茶叶' });
    const now = new Date('2026-12-01T00:00:00.000Z');
    expect(replay(log, now, 0.9).get('茶叶␟English')).toEqual(replay(REVIEWS, now, 0.9).get('茶␟English'));
    expect((await getLog('deck-owner/decks@main:hsk1/chapter-3.txt'))?.events).toEqual(log);
    expect((await getDeck('deck-owner/decks@main:hsk1/chapter-3.txt'))?.sha).toBe(fake.sha(OWNER, 'decks', DECK_PATH));
  });

  it('merges into a log another device changed meanwhile, never overwriting it', async () => {
    const draft = edited(await opened(), { type: 'set-value', row: 'r1', side: 'Hanzi', value: '茶叶' });
    const elsewhere: LogEvent = { time: '2026-11-29T08:00:00.000Z', key: '你好', event: 'review', direction: 'English>Hanzi,Pinyin', grade: 'easy' };
    fake.setFile(OWNER, 'decks', LOG_PATH, writeLog([...REVIEWS, elsewhere]));
    expect((await saveDraft(draft, SAVED_AT)).kind).toBe('saved');
    const log = parseLog(file(LOG_PATH) ?? '');
    expect(log).toContainEqual(elsewhere);
    expect(log).toContainEqual({ time: '2026-11-30T10:00:00.000Z', key: '茶', event: 'rename', newKey: '茶叶' });
  });
});

describe('saving a side rename (S56)', () => {
  it('commits a rename-side line with the deck', async () => {
    const draft = edited(await opened(), { type: 'rename-side', from: 'English', to: 'Meaning' });
    const result = await saveDraft(draft, SAVED_AT);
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
    const result = await saveDraft(draft, SAVED_AT);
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
    expect(await saveDraft(draft, SAVED_AT)).toEqual({ kind: 'conflict', mine: expect.any(String), theirs: null });
  });
});

describe('saving an upload (S42)', () => {
  it('commits the file beside the deck in the same commit, linked by a relative path', async () => {
    const prepared = prepareUpload({ name: 'Tea.png', bytes: PNG }, DECK_PATH);
    if (!prepared.ok) throw new Error(prepared.reason);
    const draft = edited(
      await opened(),
      { type: 'add-upload', upload: prepared.upload },
      { type: 'append-value', row: 'r1', side: 'English', text: prepared.value },
    );
    expect((await saveDraft(draft, SAVED_AT)).kind).toBe('saved');
    expect(fake.commits.at(-1)?.message).toBe('flashcards: edit hsk1/chapter-3 (1 changed, 1 file uploaded)');
    expect([...(fake.commits.at(-1)?.paths ?? [])].sort()).toEqual([DECK_PATH, prepared.upload.path].sort());
    expect(prepared.upload.path).toMatch(/^hsk1\/media\/tea-[0-9a-f]{8}\.png$/);
    expect(fake.sha(OWNER, 'decks', prepared.upload.path)).toBe(prepared.upload.sha);
    expect(file(DECK_PATH)).toContain(`![tea](${prepared.upload.link})`);
  });

  it('leaves out an upload no card links to any more, and one already in the repo', async () => {
    const prepared = prepareUpload({ name: 'Tea.png', bytes: PNG }, DECK_PATH);
    if (!prepared.ok) throw new Error(prepared.reason);
    const unlinked = edited(
      await opened(),
      { type: 'add-upload', upload: prepared.upload },
      { type: 'set-value', row: 'r1', side: 'English', value: 'green tea' },
    );
    expect((await saveDraft(unlinked, SAVED_AT)).kind).toBe('saved');
    expect(fake.commits.at(-1)?.paths).toEqual([DECK_PATH]);
    const first = edited(await opened(), { type: 'add-upload', upload: prepared.upload }, { type: 'append-value', row: 'r0', side: 'English', text: prepared.value });
    expect((await saveDraft(first, SAVED_AT)).kind).toBe('saved');
    const again = edited(await opened(), { type: 'add-upload', upload: prepared.upload }, { type: 'append-value', row: 'r1', side: 'English', text: prepared.value });
    expect((await saveDraft(again, SAVED_AT)).kind).toBe('saved');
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
    expect((await saveDraft(await started('chapter-4'), SAVED_AT)).kind).toBe('saved');
    expect(fake.commits.at(-1)).toMatchObject({ message: 'flashcards: new deck hsk1/chapter-4 (1 card)', paths: ['hsk1/chapter-4.txt'] });
    expect(file('hsk1/chapter-4.txt')).toContain('book|书');
  });

  it('refuses a path that already holds a file, overwriting nothing', async () => {
    const before = fake.commits.length;
    expect(await saveDraft(await started('chapter-3'), SAVED_AT)).toEqual({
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
    expect(await saveDraft(draft, SAVED_AT)).toEqual({ kind: 'refused', reasons: ['Card 2 has an empty key (Hanzi).'] });
    expect(fake.commits).toHaveLength(before);
  });

  it('refuses a swap of two keys', async () => {
    const draft = edited(
      await opened(),
      { type: 'set-value', row: 'r0', side: 'Hanzi', value: 'x' },
      { type: 'set-value', row: 'r1', side: 'Hanzi', value: '你好' },
      { type: 'set-value', row: 'r0', side: 'Hanzi', value: '茶' },
    );
    const result = await saveDraft(draft, SAVED_AT);
    expect(result.kind).toBe('refused');
  });

  it('has nothing to save for a deck opened and left alone', async () => {
    const before = fake.commits.length;
    expect(await saveDraft(await opened(), SAVED_AT)).toEqual({ kind: 'nothing' });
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
    await expect(commitFiles(REF, edit(loadedSha), 'flashcards: edit hsk1/ch3 (1 added)')).rejects.toBeInstanceOf(ConflictError);
    expect(fake.commits).toHaveLength(commits);
    expect(fake.calls.filter((call) => call.method !== 'GET')).toHaveLength(writesBefore);
    expect(fake.file(OWNER, 'decks', 'hsk1/ch3.txt')).toBe(`${DECK}tea|茶\n`);
    expect(sha(MEDIA)).toBeUndefined();
  });

  it('writes nothing when a new deck would replace a file already there', async () => {
    const commits = fake.commits.length;
    await expect(commitFiles(REF, edit(null), 'flashcards: new deck hsk1/ch3 (2 cards)')).rejects.toBeInstanceOf(ConflictError);
    expect(fake.commits).toHaveLength(commits);
    expect(fake.file(OWNER, 'decks', 'hsk1/ch3.txt')).toBe(DECK);
  });

  it('writes nothing when the branch moves during the commit', async () => {
    fake.failNextPatch(422);
    const commits = fake.commits.length;
    await expect(commitFiles(REF, edit(sha('hsk1/ch3.txt')), 'flashcards: edit hsk1/ch3 (1 added)')).rejects.toBeInstanceOf(ConflictError);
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
// and read without validation, so a deck with a duplicate or empty key can be opened and fixed.
import { readBlocks, readTable, type Deck, type Issue } from '../../format';
import {
  AuthRequiredError,
  NotFoundError,
  RateLimitError,
  canWrite,
  readText,
  type RepoRef,
} from '../../github';
import { deckLocation } from '../library/location';
import { openDraft, type Draft } from './draft';

export type OpenResult =
  | { kind: 'ok'; draft: Draft }
  | { kind: 'read-only' }
  | { kind: 'missing' }
  | { kind: 'unreadable'; errors: Issue[]; editUrl: string }
  | { kind: 'failed'; reason: string };

/** A message for a failed request; src/github's errors never carry the token. */
export function whyFailed(error: unknown): string {
  if (error instanceof RateLimitError) {
    return `GitHub's request limit is reached until ${error.resetAt.toLocaleTimeString()}. Your edits stay here; try again then.`;
  }
  if (error instanceof AuthRequiredError) return 'Sign in again: GitHub needs your token for this repo.';
  if (error instanceof NotFoundError) return 'GitHub could not find that repo or file, or the token cannot see it.';
  if (error instanceof Error) return error.message;
  return 'Something went wrong talking to GitHub.';
}

/** Reads a deck file by its extension, before validation. */
export function readAny(text: string, path: string): { ok: true; deck: Deck } | { ok: false; errors: Issue[] } {
  const fileName = path.slice(path.lastIndexOf('/') + 1);
  const result = /\.md$/i.test(fileName) ? readBlocks(text, fileName) : readTable(text, fileName);
  return result.ok ? { ok: true, deck: result.deck } : { ok: false, errors: result.errors };
}

/** GitHub's own editor for the file: a link the user follows, never a request the app makes. */
export function githubEditUrl(repo: RepoRef, branch: string, path: string): string {
  const segments = path.split('/').map(encodeURIComponent).join('/');
  return `https://github.com/${repo.owner}/${repo.repo}/edit/${encodeURIComponent(branch)}/${segments}`;
}

export async function openDeck(ref: RepoRef, path: string): Promise<OpenResult> {
  try {
    if (!(await canWrite(ref))) return { kind: 'read-only' };
    const location = await deckLocation(ref, path);
    const repo: RepoRef = { owner: ref.owner, repo: ref.repo, branch: location.branch };
    const { text, sha } = await readText(repo, path);
    const read = readAny(text, path);
    if (!read.ok) return { kind: 'unreadable', errors: read.errors, editUrl: githubEditUrl(repo, location.branch, path) };
    const fetchedAt = new Date().toISOString();
    return { kind: 'ok', draft: openDraft({ id: location.id, repo, path, url: location.url, sha, deck: read.deck, fetchedAt }) };
  } catch (error) {
    if (error instanceof NotFoundError) return { kind: 'missing' };
    return { kind: 'failed', reason: whyFailed(error) };
  }
}

/** The draft for their version, after a conflict: "Use GitHub's version". */
export function reopen(
  draft: Draft,
  theirs: { text: string; sha: string },
): { ok: true; draft: Draft } | { ok: false; errors: Issue[] } {
  const read = readAny(theirs.text, draft.target.path);
  if (!read.ok) return read;
  return {
    ok: true,
    draft: openDraft({
      id: draft.deckId,
      repo: draft.target.repo,
      path: draft.target.path,
      url: draft.url,
      sha: theirs.sha,
      deck: read.deck,
      fetchedAt: new Date().toISOString(),
    }),
  };
}
```

  `src/ui/editor/save.ts`:

```ts
// Saving a draft: checks first, then one commit holding the deck, its new uploads and (when the
// review log is the user's own) the log with the save's renames. The deck goes only if it is
// unchanged on GitHub since it was opened; otherwise its current version comes back to be shown
// beside the user's. A log or upload that moved meanwhile is re-read and the commit built again.
import { checkForSave, writeDeck } from '../../format';
import {
  ConflictError,
  NotFoundError,
  commitFiles,
  listFiles,
  readText,
  type FileChange,
  type RepoRef,
} from '../../github';
import { addToLog, logIsMine, logPath, renameEvents, type LogEvent } from '../../progress';
import { addUnsaved, putDeck, putLog, type LoadedDeck } from '../../store';
import { deckOf, editMessage, hasChanges, keyRenames, linkedUploads, loadedOf, sideRenames, type Draft } from './draft';
import { whyFailed } from './open';

export type SaveResult =
  | { kind: 'saved'; loaded: LoadedDeck; message: string }
  | { kind: 'nothing' }
  | { kind: 'refused'; reasons: string[] }
  | { kind: 'conflict'; mine: string; theirs: { text: string; sha: string } | null }
  | { kind: 'failed'; reason: string };

const ATTEMPTS = 3;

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

/** The review log as it is on GitHub now, with this save's renames merged in. */
async function logChange(draft: Draft, renames: LogEvent[]): Promise<{ change: FileChange; events: LogEvent[] }> {
  const path = logPath(draft.target.path);
  const current = await readIfThere(draft.target.repo, path);
  const merged = addToLog(current?.text ?? null, renames);
  return { change: { path, content: merged.text, expectedSha: current?.sha ?? null }, events: merged.events };
}

export async function saveDraft(draft: Draft, now: Date = new Date()): Promise<SaveResult> {
  const deck = deckOf(draft);
  const problems = checkForSave(deck);
  if (problems.length > 0) return { kind: 'refused', reasons: problems };
  const renames = renameEvents(keyRenames(draft), sideRenames(draft), now);
  if (!renames.ok) return { kind: 'refused', reasons: [renames.reason] };
  const text = writeDeck(deck);
  if (!hasChanges(draft, text)) return { kind: 'nothing' };
  const { repo, path } = draft.target;
  const message = editMessage(draft);
  const loaded = loadedOf(draft, now.toISOString());
  try {
    const logMine = renames.events.length > 0 && (await logIsMine(loaded));
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      const changes: FileChange[] = [{ path, content: text, expectedSha: draft.baseSha }, ...(await uploadChanges(draft))];
      const log = logMine ? await logChange(draft, renames.events) : null;
      if (log) changes.push(log.change);
      try {
        const { shas } = await commitFiles(repo, changes, message);
        if (log) await putLog(draft.deckId, log.events, shas[log.change.path] ?? null);
        else for (const event of renames.events) await addUnsaved(draft.deckId, event);
        const saved: LoadedDeck = { ...loaded, sha: shas[path] ?? null };
        await putDeck(saved);
        return { kind: 'saved', loaded: saved, message };
      } catch (error) {
        if (!(error instanceof ConflictError)) throw error;
        const current = await readIfThere(repo, path);
        if (draft.baseSha === null && current !== null) {
          return {
            kind: 'refused',
            reasons: [`${path} already exists in ${repo.owner}/${repo.repo}. Choose another file name, or open that deck to edit it.`],
          };
        }
        if (draft.baseSha !== null && current?.sha !== draft.baseSha) return { kind: 'conflict', mine: text, theirs: current };
        // The deck is as it was opened: the log, an upload or the branch moved. Build the commit again.
      }
    }
    return { kind: 'failed', reason: 'GitHub kept changing while saving. Nothing was saved; try Save again.' };
  } catch (error) {
    return { kind: 'failed', reason: whyFailed(error) };
  }
}
```

  `docs/architecture.md`: at the end of the `src/ui/editor` block's `ts` code, add

```ts
// open.ts, save.ts: GitHub through src/github only.
export type OpenResult = { kind: 'ok'; draft: Draft } | { kind: 'read-only' } | { kind: 'missing' }
  | { kind: 'unreadable'; errors: Issue[]; editUrl: string } | { kind: 'failed'; reason: string };
export function openDeck(ref: RepoRef, path: string): Promise<OpenResult>;   // canWrite, then readText fresh, read without validation
export function readAny(text: string, path: string): { ok: true; deck: Deck } | { ok: false; errors: Issue[] };
export function reopen(draft: Draft, theirs: { text: string; sha: string }): { ok: true; draft: Draft } | { ok: false; errors: Issue[] };
export function githubEditUrl(repo: RepoRef, branch: string, path: string): string;
export function whyFailed(error: unknown): string;
export type SaveResult = { kind: 'saved'; loaded: LoadedDeck; message: string } | { kind: 'nothing' }
  | { kind: 'refused'; reasons: string[] } | { kind: 'conflict'; mine: string; theirs: { text: string; sha: string } | null }
  | { kind: 'failed'; reason: string };
export function saveDraft(draft: Draft, now?: Date): Promise<SaveResult>;   // one commit: deck @ base sha, new uploads, log + renames
```

  and after the *Studying and saving progress* section, before *Module interfaces*, add the section:

````markdown
## Editing and saving a deck

Built in Phase 5. The editor reads the deck fresh, edits a draft on the device, and saves it in one
commit only if the deck is unchanged on GitHub.

```mermaid
sequenceDiagram
  autonumber
  participant E as Editor (src/ui/editor)
  participant G as src/github
  participant P as src/progress
  participant S as src/store
  E->>G: canWrite(repo), readText(deck) → text, sha
  Note over E: edits in the grid or the card view;<br/>uploads wait in the draft (putMedia for the preview)
  E->>E: checkForSave(deck), renameEvents(key and side renames)
  E->>G: listFiles(media folder), readText(log)
  E->>P: addToLog(log, renames)
  E->>G: commitFiles(deck @ its sha, new uploads, log @ its sha)
  alt the deck changed on GitHub
    G-->>E: ConflictError
    E->>G: readText(deck) → their version
    Note over E: both versions shown: use GitHub's, or keep mine
  else the log, an upload or the branch moved
    G-->>E: ConflictError
    E->>G: read again, merge, commit again (3 tries at most)
  else saved
    G-->>E: commitSha, shas
    E->>S: putDeck(new sha); putLog(log), or addUnsaved(renames) when the log isn't mine
  end
```
````

- [ ] **Step 4: Run the checks; they pass.** `make check` (the suite, the suite again under `TZ=UTC`, lint, the leak scan, the build and the browser tests). Expected: all green.
- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
feat(editor): 🤖 open decks fresh and save them in one guarded commit

openDeck opens a deck from a repo the token can write to, fresh from
GitHub and before validation, so a broken deck can be fixed. saveDraft
runs the checks (S39), then commits the deck at the sha it was opened at,
its new uploads (S42) and, when the log is the user's, the log with the
save's rename lines (S41, S56), all in one commit. A deck changed or
deleted on GitHub returns both versions and saves nothing (S40); a log,
upload or branch that moved is re-read and the commit rebuilt, three
tries at most. A new deck's path must be free (S43). commit.test.ts pins
the conflict check for a three-file commit.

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
  2. **Forward review.** Tasks 6 to 8 consume `openDeck`, `saveDraft`, `SaveResult`, `reopen`, `readAny` and `whyFailed`; Phase 6 (Android) runs the same code, so check its plan names nothing here differently. Rewrite now, in this plan, every later listing that uses something this task changed, and name each under `Forward:`.
  3. **Docs.** `docs/architecture.md` lists the new exports and the new diagram (Step 3). In the spec's scenario table: S41 and S56: status `built`, Phase and task `Phase 5, Tasks 2 and 5` (S56: "Phase 2 (log), Phase 5, Tasks 1, 2 and 5 (editor)"); S40: add `Phase 5, Task 5`; S39, S42, S43: add `Task 5`.
  4. **Close.** In this plan: tick this task's boxes; set **Now** to `Task 6: The Editor page: grid, card view and settings, open.`; add any `> **Built differently** …` note at the task's head and its `**Ruling:**` lines; put deferred findings on the phase-end list. Then the close commit:

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
docs(plan): 🤖 close Task 5: Opening and saving: one commit, refused if the deck changed

Drift: <how the build departed from the listing, and why; or "none">
Rulings: opened fresh and before validation (planning); uploads committed with the deck, expectedSha null, unlinked or present ones left out (planning); a conflict that spares the deck is retried, three tries (planning); putLog after a committed log, addUnsaved otherwise (planning)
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

### Task 6: The Editor page: grid, card view and settings

**Tier:** 2 · **Scenarios:** S38, S39 (the refusal shown)

Listing run: at Phase 5's start (consumes code from Phases 1–4).

**Files:**
- Create: `src/ui/editor/EditorPage.tsx`, `src/ui/editor/DeckEditor.tsx`, `src/ui/editor/GridView.tsx`, `src/ui/editor/CardView.tsx`, `src/ui/editor/SettingsPanel.tsx`, `src/ui/editor/SideInput.tsx`, `src/ui/editor/Notice.tsx`, `src/ui/editor/editor.css`
- Modify: `src/ui/pages.tsx` (one import, one entry)
- Modify: `docs/architecture.md` (the `src/ui/editor` block)
- Test: `e2e/editor.spec.ts`

**Interfaces:**
- Consumes: Phase 1's `PAGES` (`src/ui/pages.tsx`, `interface Page { path; label; nav; Component: () => JSX.Element }`), `href(path)` (`src/ui/router.ts`), `useAppData(): { decks: LoadedDeck[]; reloadDecks(): Promise<void>; … }` (`src/ui/AppData.tsx`), `<SideValue value deck autoplay? />` (`src/render`, which shows a relative image from `getMedia` when the store holds it); Phase 2's `signedIn(): string | null` and the `#/signin` page; Phase 2's `e2e/fake-github.ts` (`fakeGitHub(page, repos, { login, token }): Promise<FakeGitHub>`, `signInAs(page, login, token)`) and `fakeToken()`; Tasks 3 and 5.
- Produces: `export function EditorPage(): JSX.Element` (`src/ui/editor/EditorPage.tsx`), and `export type Edit = (...actions: EditAction[]) => void` (`src/ui/editor/DeckEditor.tsx`), which Tasks 7 and 8 use.

**Ruling (planning, decided without Dan):** the start screen lists the decks the Library fetched from the signed-in login's own repos, and opens any other deck file by repo and path. Decks bundled with the app (`sha` null) are not listed: they change through this repo's phase PRs. Cost if wrong: one more click to open a bundled deck by path.

**Ruling (planning, decided without Dan):** Save is the only thing that commits; leaving the page or closing a deck with unsaved edits asks first. A save with nothing changed commits nothing ("Nothing to save"), so a hand-written deck is tidied only by its first save with an edit (S44). Cost if wrong: none found.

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
                {side === key ? ' (key)' : ''}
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

  `src/ui/editor/CardView.tsx`:

```tsx
import { useState } from 'react';
import { SideValue } from '../../render';
import type { Edit } from './DeckEditor';
import { loadedOf, type Draft } from './draft';
import { SideInput } from './SideInput';

/** One card at a time, each side's text beside a live preview: for long sides. */
export function CardView({ draft, edit }: { draft: Draft; edit: Edit }) {
  const [index, setIndex] = useState(0);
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
              <SideValue value={row.card.values[side] ?? ''} deck={preview} autoplay={false} />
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
          Key side
          <select value={s.key} onChange={(event) => edit({ type: 'set-settings', patch: { key: event.target.value } })}>
            {study.map((side) => (
              <option key={side}>{side}</option>
            ))}
          </select>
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
              .filter((side) => side !== s.key)
              .map((side) => (
                <option key={side}>{side}</option>
              ))}
          </select>
        </label>
      </div>
      <fieldset>
        <legend>Sides</legend>
        <ol className="side-list">
          {s.sides.map((side, i) => (
            <SideRow key={side} side={side} index={i} count={s.sides.length} isKey={side === s.key} edit={edit} />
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
        <button type="submit" disabled={name.trim() === side}>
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
            if (window.confirm(`Remove ${side} and its value on every card?`)) edit({ type: 'remove-side', name: side });
          }}
        >
          Remove
        </button>
        {isKey && <span className="muted">key side</span>}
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

  `src/ui/editor/DeckEditor.tsx`:

```tsx
import { useEffect, useState } from 'react';
import { useAppData } from '../AppData';
import { CardView } from './CardView';
import { applyEdits, hasChanges, openDraft, type Draft, type EditAction } from './draft';
import { GridView } from './GridView';
import { Notice, type NoticeContent } from './Notice';
import { saveDraft } from './save';
import { SettingsPanel } from './SettingsPanel';

/** Applies edits to the draft, in order; a refusal shows its reason and changes nothing. */
export type Edit = (...actions: EditAction[]) => void;

export function DeckEditor({ initial, onClose }: { initial: Draft; onClose: () => void }) {
  const { reloadDecks } = useAppData();
  const [draft, setDraft] = useState(initial);
  const [view, setView] = useState<'grid' | 'cards'>('grid');
  const [notice, setNotice] = useState<NoticeContent | null>(null);
  const [saving, setSaving] = useState(false);
  const dirty = hasChanges(draft);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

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
        <div role="group" aria-label="View">
          <button type="button" aria-pressed={view === 'grid'} onClick={() => setView('grid')}>
            Grid
          </button>
          <button type="button" aria-pressed={view === 'cards'} onClick={() => setView('cards')}>
            Cards
          </button>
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
        <SettingsPanel draft={draft} edit={edit} />
        {view === 'grid' ? <GridView draft={draft} edit={edit} /> : <CardView draft={draft} edit={edit} />}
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
import { href } from '../router';
import { DeckEditor } from './DeckEditor';
import type { Draft } from './draft';
import { openDeck, type OpenResult } from './open';
import './editor.css';

type Problem = Exclude<OpenResult, { kind: 'ok' }>;
type Screen = { kind: 'start' } | { kind: 'opening' } | { kind: 'editing'; draft: Draft } | { kind: 'problem'; problem: Problem };

const REPO = /^([^/\s]+)\/([^/\s]+)$/;

/** #/editor: pick a deck to edit (or, from Task 8, start one), then edit it. */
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
    return <DeckEditor key={screen.draft.deckId} initial={screen.draft} onClose={() => setScreen({ kind: 'start' })} />;
  }

  const open = async (repo: RepoRef, path: string) => {
    setScreen({ kind: 'opening' });
    const result = await openDeck(repo, path);
    setScreen(result.kind === 'ok' ? { kind: 'editing', draft: result.draft } : { kind: 'problem', problem: result });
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
  // Decks the Library fetched from this login's own repos; decks bundled with the app (sha null) are edited in its repo.
  const editable = decks.flatMap((d) => (d.repo !== null && d.sha !== null && d.repo.owner === login ? [{ loaded: d, repo: d.repo }] : []));

  return (
    <section className="editor-start">
      <h1>Editor</h1>
      {screen.kind === 'opening' && <p role="status">Opening…</p>}
      {screen.kind === 'problem' && <OpenProblem problem={screen.problem} />}
      {editable.length > 0 && (
        <>
          <h2>Your decks</h2>
          <ul className="deck-list">
            {editable.map(({ loaded, repo }) => (
              <li key={loaded.id}>
                <button type="button" onClick={() => void open(repo, loaded.path)}>
                  Edit {loaded.deck.settings.deck}
                </button>{' '}
                <span className="muted">
                  {repo.owner}/{repo.repo}: {loaded.path}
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

  `src/ui/pages.tsx`: add the import beside the other pages' imports, and the entry to `PAGES` after the Library's entry (the spec's order: Study, Library, Editor, Import / Export, Guide, About, Settings):

```tsx
import { EditorPage } from './editor/EditorPage';

  { path: '/editor', label: 'Editor', nav: true, Component: EditorPage },
```

  `docs/architecture.md`: at the end of the `src/ui/editor` block's `ts` code, add

```ts
// The screens (React), at #/editor: EditorPage (sign-in note, your decks, open a deck file; Task 8 adds
// start a new deck) → DeckEditor (Grid | Cards, Save, Close, notices) → SettingsPanel, GridView, CardView.
export type Edit = (...actions: EditAction[]) => void;   // DeckEditor.tsx: applies in order; a refusal shows its reason
```

- [ ] **Step 4: Run the checks; they pass.** `make check` (the suite, the suite again under `TZ=UTC`, lint, the leak scan, the build and the browser tests). Expected: all green.
- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
feat(editor): 🤖 add the Editor page with grid and card views

#/editor opens a deck by repo and path, or from the decks the Library
fetched from the signed-in login's repos. A deck is edited in a grid (a
row per card) or card by card with a live preview beside each side, and
its settings, sides and directions in a panel; both views send the same
edits to the draft, so they make the same deck (S38). Save runs the
checks and shows a refusal's reasons (S39). The page joins the nav.

Failing first: <the first failure line from Step 2>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Task 6
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
git add src/ui/editor/EditorPage.tsx \
  src/ui/editor/DeckEditor.tsx \
  src/ui/editor/GridView.tsx \
  src/ui/editor/CardView.tsx \
  src/ui/editor/SettingsPanel.tsx \
  src/ui/editor/SideInput.tsx \
  src/ui/editor/Notice.tsx \
  src/ui/editor/editor.css \
  src/ui/pages.tsx \
  e2e/editor.spec.ts \
  docs/architecture.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

  Expected: the trailers show `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Task 6`.
- [ ] **Step 6: Review, look forward, close.**
  1. **Backward review.** **Tier 2:** Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from the task's base, `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, Standards and Spec in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Say at dispatch: "Tier 2: two-axis code-review, fixes for Critical and Important." Give the reviewers this task, the spec's rows for S38 and S39 and the spec. Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Fixes are their own commits, `fix(editor): 🤖 …` with this task's `Plan:` trailer. Grep the docs for any name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.
  2. **Forward review.** Tasks 7 and 8 edit `DeckEditor.tsx`, `CardView.tsx` and `EditorPage.tsx` by exact replacement: re-check each replaced block against the files as built, and rewrite those listings if they drifted. Rewrite now, in this plan, every later listing that uses something this task changed, and name each under `Forward:`.
  3. **Docs.** `docs/architecture.md` lists the screens (Step 3). The overview diagram already shows `src/ui` for Phases 1 to 5. In the spec's scenario table: S38 and S39: status `built`, Phase and task `Phase 5, Task 6` (S38 also Task 3; S39 `Phase 5, Tasks 1, 5 and 6`).
  4. **Close.** In this plan: tick this task's boxes; set **Now** to `Task 7: Uploads and the conflict view in the editor, open.`; add any `> **Built differently** …` note at the task's head and its `**Ruling:**` lines; put deferred findings on the phase-end list. Then the close commit:

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
docs(plan): 🤖 close Task 6: The Editor page: grid, card view and settings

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

### Task 7: Uploads and the conflict view in the editor

**Tier:** 2 · **Scenarios:** S40, S42

Listing run: at Phase 5's start (consumes code from Phases 1–4).

**Files:**
- Create: `src/ui/editor/compare.ts`, `src/ui/editor/ConflictView.tsx`, `src/ui/editor/UploadButton.tsx`
- Modify: `src/ui/editor/DeckEditor.tsx` (five replacements), `src/ui/editor/CardView.tsx` (two), `src/ui/editor/editor.css` (appended rules)
- Modify: `docs/architecture.md` (the `src/ui/editor` block)
- Test: `src/ui/editor/compare.test.ts` (new); `e2e/editor.spec.ts` (three tests appended)

**Interfaces:**
- Consumes: Phase 1's `cardKey` and `parseDeck` (`src/format`), `resolveUrl(url: string, deckUrl: string): string` (`src/render`) and `putMedia(url: string, blob: Blob): Promise<void>` (`src/store`); Task 1's `valueOf`; Task 3's `rebase`, `deckOf`, `Draft`, `Row`; Task 4's `prepareUpload`, `UPLOAD_ACCEPT`; Task 5's `reopen`, `readAny`, `SaveResult`; Task 6's `Edit`.
- Produces:

```ts
// src/ui/editor/compare.ts
export interface Comparison { onlyMine: string[]; onlyTheirs: string[]; different: string[] }
export function compareDecks(mine: Deck, theirs: Deck): Comparison;
// src/ui/editor/ConflictView.tsx
export function ConflictView(props: { draft: Draft; mine: string; theirs: { text: string; sha: string } | null; onUseTheirs: () => void; onKeepMine: () => void }): JSX.Element;
// src/ui/editor/UploadButton.tsx
export function UploadButton(props: { draft: Draft; row: Row; side: string; edit: Edit }): JSX.Element;
```

**Ruling (planning, decided without Dan):** after a conflict the editor shows both texts and which cards differ, and offers two choices: "Use GitHub's version" (drops the unsaved edits) or "Keep mine" (the draft takes GitHub's sha as its base, so the next Save replaces GitHub's version). The spec says the app "shows both versions" and stops there; the overwrite happens only by the user's choice after seeing both. Cost if wrong: an edit made elsewhere is replaced by someone who chose to, having seen it.

**Ruling (planning, decided without Dan):** uploads are offered in the card view, beside each side and its preview; the grid takes pasted URLs. Cost if wrong: one view switch to upload.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [ ] **Step 1: Write the failing tests.**

  `src/ui/editor/compare.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { parseDeck, type Deck } from '../../format';
import { compareDecks } from './compare';

function deck(rows: string[]): Deck {
  const result = parseDeck(['#separator:Pipe', '#key:Hanzi', '#columns:English|Hanzi', ...rows, ''].join('\n'), 'd.txt');
  if (!result.ok) throw new Error(result.errors.map((e) => e.message).join('; '));
  return result.deck;
}

describe('comparing two versions of a deck (S40)', () => {
  it('names the cards only in mine, only on GitHub, and changed in both, by key', () => {
    const mine = deck(['hello|你好', 'tea|茶', 'book|书']);
    const theirs = deck(['hello|你好', 'green tea|茶', 'water|水']);
    expect(compareDecks(mine, theirs)).toEqual({ onlyMine: ['书'], onlyTheirs: ['水'], different: ['茶'] });
  });

  it('finds nothing in two equal decks', () => {
    expect(compareDecks(deck(['tea|茶']), deck(['tea|茶']))).toEqual({ onlyMine: [], onlyTheirs: [], different: [] });
  });
});
```

  `e2e/editor.spec.ts`: append

```ts
test('S40: a deck changed on GitHub is not saved; both versions are shown', async ({ page }) => {
  const fake = await start(page, [{ path: 'hsk1/chapter-3.txt', text: DECK }]);
  await openDeck(page, 'hsk1/chapter-3.txt');
  fake.setFile(OWNER, 'decks', 'hsk1/chapter-3.txt', DECK.replace('tea|茶|chá', 'green tea|茶|chá'));
  const commits = fake.commits.length;
  await page.getByLabel('English, card 1').fill('hi');
  await save(page);

  const conflict = page.getByRole('region', { name: 'Changed on GitHub' });
  await expect(conflict.getByLabel('Your version')).toContainText('hi|你好|nǐ hǎo');
  await expect(conflict.getByLabel('On GitHub now')).toContainText('green tea|茶|chá');
  await expect(conflict).toContainText('Cards that differ: 你好, 茶');
  expect(fake.commits).toHaveLength(commits);

  await conflict.getByRole('button', { name: "Use GitHub's version" }).click();
  await expect(page.getByLabel('English, card 1')).toHaveValue('hello');
  await expect(page.getByLabel('English, card 2')).toHaveValue('green tea');
});

test('S40: keeping mine after a conflict replaces GitHub’s version on the next save', async ({ page }) => {
  const fake = await start(page, [{ path: 'hsk1/chapter-3.txt', text: DECK }]);
  await openDeck(page, 'hsk1/chapter-3.txt');
  fake.setFile(OWNER, 'decks', 'hsk1/chapter-3.txt', DECK.replace('tea|茶|chá', 'green tea|茶|chá'));
  await page.getByLabel('English, card 1').fill('hi');
  await save(page);
  await page.getByRole('region', { name: 'Changed on GitHub' }).getByRole('button', { name: 'Keep mine' }).click();
  await save(page);
  await expect(page.getByText('Saved: flashcards: edit hsk1/chapter-3 (1 changed)')).toBeVisible();
  expect(fake.file(OWNER, 'decks', 'hsk1/chapter-3.txt')).toContain('hi|你好|nǐ hǎo');
  expect(fake.file(OWNER, 'decks', 'hsk1/chapter-3.txt')).toContain('tea|茶|chá');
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

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS=src/ui/editor/compare.test.ts`: FAIL, `Failed to resolve import "./compare"`. `make e2e ARGS=e2e/editor.spec.ts`: S38 and S39 pass; both S40 tests time out on `getByRole('region', { name: 'Changed on GitHub' })` and S42 on `getByLabel('Upload a file for English')`.
- [ ] **Step 3: Write the code.**

  `src/ui/editor/compare.ts`:

```ts
// Which cards differ between the user's version of a deck and GitHub's, matched by key. Pure.
import { cardKey, valueOf, type Deck } from '../../format';

export interface Comparison {
  onlyMine: string[];
  onlyTheirs: string[];
  different: string[];
}

function byKey(deck: Deck): Map<string, string> {
  return new Map(
    deck.cards.map((card) => [
      cardKey(deck, card),
      deck.settings.sides.map((side) => `${side}=${valueOf(deck.settings, card, side)}`).join('\u0000'),
    ]),
  );
}

export function compareDecks(mine: Deck, theirs: Deck): Comparison {
  const a = byKey(mine);
  const b = byKey(theirs);
  return {
    onlyMine: [...a.keys()].filter((key) => !b.has(key)),
    onlyTheirs: [...b.keys()].filter((key) => !a.has(key)),
    different: [...a.keys()].filter((key) => b.has(key) && a.get(key) !== b.get(key)),
  };
}
```

  `src/ui/editor/ConflictView.tsx`:

```tsx
import { compareDecks } from './compare';
import { deckOf, type Draft } from './draft';
import { readAny } from './open';

/** Both versions of a deck that changed on GitHub since it was opened, and the choice between them. */
export function ConflictView({
  draft,
  mine,
  theirs,
  onUseTheirs,
  onKeepMine,
}: {
  draft: Draft;
  mine: string;
  theirs: { text: string; sha: string } | null;
  onUseTheirs: () => void;
  onKeepMine: () => void;
}) {
  const read = theirs === null ? null : readAny(theirs.text, draft.target.path);
  const comparison = read?.ok ? compareDecks(deckOf(draft), read.deck) : null;
  const names = (keys: string[]) => (keys.length > 0 ? keys.join(', ') : 'none');
  return (
    <section className="conflict" aria-label="Changed on GitHub">
      <h2>This deck changed on GitHub since you opened it</h2>
      <p>
        Nothing was saved.{' '}
        {theirs === null ? 'It was deleted on GitHub.' : 'Here are both versions: keep one of them.'}
      </p>
      {comparison && (
        <ul>
          <li>Cards only in yours: {names(comparison.onlyMine)}</li>
          <li>Cards only on GitHub: {names(comparison.onlyTheirs)}</li>
          <li>Cards that differ: {names(comparison.different)}</li>
        </ul>
      )}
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
        <button type="button" onClick={onUseTheirs} disabled={!read?.ok}>
          Use GitHub's version
        </button>{' '}
        <button type="button" onClick={onKeepMine}>
          Keep mine
        </button>
      </p>
      <p className="muted">
        Use GitHub's version drops your unsaved edits. Keep mine goes back to editing yours, and your next Save
        replaces the version on GitHub.
      </p>
    </section>
  );
}
```

  `src/ui/editor/UploadButton.tsx`:

```tsx
import { useState, type ChangeEvent } from 'react';
import { resolveUrl } from '../../render';
import { putMedia } from '../../store';
import type { Edit } from './DeckEditor';
import type { Draft, Row } from './draft';
import { prepareUpload, UPLOAD_ACCEPT } from './media';

/**
 * Uploads an image or audio file into a card's side: the file waits in the draft until Save
 * commits it beside the deck; meanwhile the store holds a copy so the preview can show it.
 */
export function UploadButton({ draft, row, side, edit }: { draft: Draft; row: Row; side: string; edit: Edit }) {
  const [problem, setProblem] = useState<string | null>(null);
  const choose = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file === undefined) return;
    const prepared = prepareUpload({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) }, draft.target.path);
    if (!prepared.ok) {
      setProblem(prepared.reason);
      return;
    }
    setProblem(null);
    const { upload, value } = prepared;
    await putMedia(resolveUrl(upload.link, draft.url), new Blob([upload.bytes], { type: upload.type }));
    edit({ type: 'add-upload', upload }, { type: 'append-value', row: row.id, side, text: value });
  };
  return (
    <div className="upload">
      <label>
        Upload an image or audio file{' '}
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
import { applyEdits, hasChanges, openDraft, type Draft, type EditAction } from './draft';
```

with

```tsx
import { CardView } from './CardView';
import { ConflictView } from './ConflictView';
import { applyEdits, hasChanges, openDraft, rebase, type Draft, type EditAction } from './draft';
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
  const dirty = hasChanges(draft);
```

with

```tsx
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState<Extract<SaveResult, { kind: 'conflict' }> | null>(null);
  const dirty = hasChanges(draft);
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
    setDraft(result.draft);
    setConflict(null);
    setNotice({ tone: 'ok', lines: ["Loaded GitHub's version; your unsaved edits were dropped."] });
  };

  const keepMine = () => {
    if (conflict === null) return;
    setDraft(rebase(draft, conflict.theirs));
    setConflict(null);
    setNotice({ tone: 'ok', lines: ["Kept your version. Save to replace the one on GitHub."] });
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
      {conflict && (
        <ConflictView draft={draft} mine={conflict.mine} theirs={conflict.theirs} onUseTheirs={takeTheirs} onKeepMine={keepMine} />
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
```

  `docs/architecture.md`: at the end of the `src/ui/editor` block's `ts` code, add

```ts
// compare.ts: which cards differ between two versions, by key. Pure.
export function compareDecks(mine: Deck, theirs: Deck): { onlyMine: string[]; onlyTheirs: string[]; different: string[] };
// ConflictView (both versions: use GitHub's, or keep mine), UploadButton (card view, beside each side).
```

- [ ] **Step 4: Run the checks; they pass.** `make check` (the suite, the suite again under `TZ=UTC`, lint, the leak scan, the build and the browser tests). Expected: all green.
- [ ] **Step 5: Commit.** Write the message to a file, stage by path, commit, and check the trailer:

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
feat(editor): 🤖 add uploads and the both-versions conflict view

The card view takes an image or audio file beside each side: it waits in
the draft, the store holds a copy so the preview shows it, and Save
commits it beside the deck, linked by a relative path (S42). A save that
finds the deck changed on GitHub saves nothing and shows both versions
and the cards that differ, with "Use GitHub's version" or "Keep mine"
(S40).

Failing first: <the first failure line from Step 2>

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Task 7
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
git add src/ui/editor/compare.ts \
  src/ui/editor/ConflictView.tsx \
  src/ui/editor/UploadButton.tsx \
  src/ui/editor/DeckEditor.tsx \
  src/ui/editor/CardView.tsx \
  src/ui/editor/editor.css \
  src/ui/editor/compare.test.ts \
  e2e/editor.spec.ts \
  docs/architecture.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

  Expected: the trailers show `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Task 7`.
- [ ] **Step 6: Review, look forward, close.**
  1. **Backward review.** **Tier 2:** Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from the task's base, `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, Standards and Spec in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Say at dispatch: "Tier 2: two-axis code-review, fixes for Critical and Important." Give the reviewers this task, the spec's rows for S40 and S42 and the spec. Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Fixes are their own commits, `fix(editor): 🤖 …` with this task's `Plan:` trailer. Grep the docs for any name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.
  2. **Forward review.** Task 8 edits `DeckEditor.tsx` again: re-check its replaced blocks against the file as built. Rewrite now, in this plan, every later listing that uses something this task changed, and name each under `Forward:`.
  3. **Docs.** `docs/architecture.md` lists the new exports (Step 3). In the spec's scenario table: S40 and S42: status `built`, Phase and task `Phase 5, Tasks 5 and 7` (S42 also Task 4).
  4. **Close.** In this plan: tick this task's boxes; set **Now** to `Task 8: Starting a new deck, open.`; add any `> **Built differently** …` note at the task's head and its `**Ruling:**` lines; put deferred findings on the phase-end list. Then the close commit:

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
docs(plan): 🤖 close Task 7: Uploads and the conflict view in the editor

Drift: <how the build departed from the listing, and why; or "none">
Rulings: after a conflict: use GitHub's version or keep mine, the next save replacing theirs (planning); uploads in the card view (planning)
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

### Task 8: Starting a new deck

**Tier:** 2 · **Scenarios:** S43

Listing run: at Phase 5's start (consumes code from Phases 1–4).

**Files:**
- Create: `src/ui/editor/NewDeckForm.tsx`, `src/ui/editor/library.ts`
- Modify: `src/ui/editor/EditorPage.tsx` (three replacements), `src/ui/editor/DeckEditor.tsx` (two)
- Modify: `README.md`, `docs/architecture.md` (the `src/ui/editor` block)
- Test: `src/ui/editor/library.test.ts` (new); `e2e/editor.spec.ts` (one test appended)

**Interfaces:**
- Consumes: Phase 1's `listRepos(): Promise<RepoRef[]>`, `saveRepos(repos: RepoRef[]): Promise<void>` (`src/store`), `resetDb()` (`src/store/db.ts`), `deckLocation` (`src/ui/library/location.ts`); Phase 2's `canWrite`; Task 3's `planNewDeck`, `newDraft`; Task 5's `whyFailed`.
- Produces:

```ts
// src/ui/editor/library.ts
export function ensureInLibrary(repo: RepoRef): Promise<boolean>;
// src/ui/editor/NewDeckForm.tsx
export function NewDeckForm(props: { onStart: (draft: Draft) => void }): JSX.Element;
```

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
  await page.getByLabel('Steps, card 1').fill('1. Protonate the carbonyl oxygen.\n2. The alcohol attacks the carbonyl carbon.');
  await save(page);
  await expect(page.getByText('Saved: flashcards: new deck chemistry/named-reactions (1 card)')).toBeVisible();

  expect(fake.commits.at(-1)?.paths).toEqual(['chemistry/named-reactions.md']);
  const text = fake.file(OWNER, 'decks', 'chemistry/named-reactions.md') ?? '';
  expect(text).toContain('Name: Fischer esterification');
  expect(text).toContain('2. The alcohol attacks the carbonyl carbon.');
});
```

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS=src/ui/editor/library.test.ts`: FAIL, `Failed to resolve import "./library"`. `make e2e ARGS=e2e/editor.spec.ts`: the earlier tests pass; S43 times out on `getByRole('form', { name: 'Start a new deck' })`.
- [ ] **Step 3: Write the code.**

  `src/ui/editor/library.ts`:

```ts
import type { RepoRef } from '../../github';
import { listRepos, saveRepos } from '../../store';

/** Adds a repo to the Library unless it is listed already, so a deck just created there shows up. */
export async function ensureInLibrary(repo: RepoRef): Promise<boolean> {
  const repos = await listRepos();
  if (repos.some((listed) => listed.owner === repo.owner && listed.repo === repo.repo)) return false;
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
import { newDraft, planNewDeck, type Draft } from './draft';
import { whyFailed } from './open';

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
      setProblem(whyFailed(error));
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
import { openDeck, type OpenResult } from './open';
```

with

```tsx
import type { Draft } from './draft';
import { NewDeckForm } from './NewDeckForm';
import { openDeck, type OpenResult } from './open';
```

Edit 2, in `src/ui/editor/EditorPage.tsx`: replace

```tsx
/** #/editor: pick a deck to edit (or, from Task 8, start one), then edit it. */
```

with

```tsx
/** #/editor: pick a deck to edit or start one, then edit it. */
```

Edit 3, in `src/ui/editor/EditorPage.tsx`: replace

```tsx
        <button type="submit">Open</button>
      </form>
    </section>
```

with

```tsx
        <button type="submit">Open</button>
      </form>
      <NewDeckForm onStart={(draft) => setScreen({ kind: 'editing', draft })} />
    </section>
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
      case 'saved':
        setDraft(openDraft(result.loaded));
        setNotice({ tone: 'ok', lines: [`Saved: ${result.message}`] });
        await reloadDecks();
```

with

```tsx
      case 'saved':
        setDraft(openDraft(result.loaded));
        setNotice({ tone: 'ok', lines: [`Saved: ${result.message}`] });
        if (draft.baseSha === null) await ensureInLibrary(draft.target.repo);
        await reloadDecks();
```

  `README.md`: remove `- a deck editor that commits to GitHub;` from the *Planned* list, and add to the list of what the app does (the README's section Phase 1 wrote for the pages):

```markdown
- **Editor** (`#/editor`): open a deck from your own repo or start one, edit it in a grid or card by card with live previews, upload images and audio, and save it to GitHub. A deck changed on GitHub since you opened it is never overwritten without showing you both versions, and a changed key keeps its review history.
```

  `docs/architecture.md`: at the end of the `src/ui/editor` block's `ts` code, add

```ts
// library.ts, NewDeckForm: a new deck (format, repo, folder, file name, sides), committed by its first Save.
export function ensureInLibrary(repo: RepoRef): Promise<boolean>;   // adds the repo to the Library unless listed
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

Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Task 8
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
EOF
git add src/ui/editor/NewDeckForm.tsx \
  src/ui/editor/library.ts \
  src/ui/editor/EditorPage.tsx \
  src/ui/editor/DeckEditor.tsx \
  src/ui/editor/library.test.ts \
  e2e/editor.spec.ts \
  README.md \
  docs/architecture.md
git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"
git log -1 --format='%(trailers)'
```

  Expected: the trailers show `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-5.md Task 8`.
- [ ] **Step 6: Review, look forward, close.**
  1. **Backward review.** **Tier 2:** Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from the task's base, `$(cat "$(git rev-parse --git-dir)/TASK_BASE")`, Standards and Spec in two subagents; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Say at dispatch: "Tier 2: two-axis code-review, fixes for Critical and Important." Give the reviewers this task, the spec's rows for S43 and the spec. Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Fixes are their own commits, `fix(editor): 🤖 …` with this task's `Plan:` trailer. Grep the docs for any name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.
  2. **Forward review.** Phase 6 (Android) builds this same site with Capacitor: check its plan for anything that assumes the Editor is absent, or that names these files. Rewrite now, in this plan, every later listing that uses something this task changed, and name each under `Forward:`.
  3. **Docs.** `README.md` and `docs/architecture.md` (Step 3). In the spec's scenario table: S43: status `built`, Phase and task `Phase 5, Tasks 3, 5 and 8`. With S38 to S44 built, the spec's status line keeps `Phase 5 in progress on phase-5` until the phase end opens its PR.
  4. **Close.** In this plan: tick this task's boxes; set **Now** to `Phase end, step 1: The final whole-branch review.`; add any `> **Built differently** …` note at the task's head and its `**Ruling:**` lines; put deferred findings on the phase-end list. Then the close commit:

```bash
cat > "$(git rev-parse --git-dir)/COMMIT_MSG" <<'EOF'
docs(plan): 🤖 close Task 8: Starting a new deck

Drift: <how the build departed from the listing, and why; or "none">
Rulings: a new deck's repo joins the Library on its first save (planning)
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

### Task 9: Phase end

**Tier:** each step at the tier of what it touches · **Scenarios:** S38 to S44, S56 (all built)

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

- [ ] **3. The phase-end council** on the whole branch: four read-only reviewers (goal fit and scenarios; reliability; security, with the security checklist one line per item and every task's tier re-checked, Task 5 being the only Tier 1; simplicity), each given the spec, this plan and `git merge-base main HEAD..HEAD`. Their reports are committed first, in `docs/superpowers/plans/2026-11-30-flashcards-phase-5-end-council.md`; each claim is then checked against the code or doc it cites, and each finding gets a severity and a decision (fixed in its own commit, the phase-end list, Later with a reason, or Dan).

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

- [ ] **4. The phase-end list worked through.** Each row below fixed in its own commit at the tier of what it touches, or moved to the spec's *Later* with a reason. Missing docs written now: at least a line in the Guide's "how decks work" pointing to the Editor (if Phase 1's Guide has no mention), and `docs/architecture.md`'s overview diagram showing `src/ui` (with the Editor) solid.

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

- [ ] **5. The forward look** over Phase 6's plan (`docs/superpowers/plans/2026-11-30-flashcards-phase-6.md`): rewrite its listings to fit what Phase 5 built (the `#/editor` page in the Android build, any test that counts nav entries or pages, any listing naming `src/ui/editor/`).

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

- [ ] **7. A dated `CHANGELOG.md` entry** (`## <date>: Phase 5, the deck editor`: the Editor page, grid and card views, uploads, the checks, save-if-unchanged with both versions shown, renames carried into the log, new decks), and the spec's status line set to `Phase 5 PR open (#N)`, the number filled in once step 8 opens the PR.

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

- [ ] **9. After the merge:** the live site, `https://chendaniely.github.io/flashcards/`, serves the new build: its nav shows Editor, and `#/editor` asks a signed-out visitor to sign in. The status line's `merged <commit> <date>` entry for Phase 5 comes with Phase 6's start (its step 3).

***

## Phase-end list

| Source task | Severity | File | Status |
|---|---|---|---|
