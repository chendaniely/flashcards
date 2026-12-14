// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { convertDeck, readImport, type ImportedDeck } from '../../convert';
import { sampleDeck } from '../../convert/test-decks';
import { parseDeck, type Deck } from '../../format';
import { loadReviewLog, unmatchedHistory } from '../../progress';
import { addUnsaved, getDeck, getMedia, listDecks, localMediaKey, putDeck, removeDeck, resetDb, type LoadedDeck } from '../../store';
import { EXPORT_OPTIONS } from './exportFormats';
import { exportedFrom, localDeck, numberedNote, studyHere, type Replacing, type StudyOutcome } from './importActions';

const NOW = new Date('2026-12-01T09:30:00Z');
const CHANGED = 'Nothing was kept on this device: its decks changed after this import looked at them. Try again to see what it would replace now.';

/** The `exists` answer's list: what the learner was shown, and agrees to with Replace. */
function asked(outcome: StudyOutcome): Replacing[] {
  if (outcome.kind !== 'exists') throw new Error(`expected the question, got ${JSON.stringify(outcome)}`);
  return outcome.replacing;
}
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function imported(media: [string, number[]][] = [], suggestedPath = 'hsk-1-first-words.txt', deck: Deck = sampleDeck()): ImportedDeck {
  return { deck, media: new Map(media.map(([path, bytes]) => [path, new Uint8Array(bytes)])), suggestedPath, warnings: [] };
}

/** A review of the sample's 你好, kept on this device for the deck with this id. */
const reviewed = (deckId: string, key = '你好') => addUnsaved(deckId, { time: '2026-11-30T09:00:00.000Z', event: 'review', key, direction: 'Hanzi>English,Pinyin', grade: 'good' });

/** The deck's progress after Replace: its one review, on a card the deck still has (the Phase 3 start council's reliability 6). */
async function expectProgressKept(deckId: string, deck: Deck) {
  const events = await loadReviewLog(deckId);
  expect(events).toHaveLength(1);
  expect(unmatchedHistory(deck, events)).toBe(0);
}

/**
 * Runs `work` while the device refuses the write of the deck with this id as the write runs, after
 * the writes before it landed: its transaction aborts, as a full quota aborts it. The refusal comes
 * through IndexedDB's own put and abort, not a library's internals.
 */
async function refusingWrite<T>(id: string, work: () => Promise<T>): Promise<T> {
  const proto = IDBObjectStore.prototype;
  const put = Object.getOwnPropertyDescriptor(proto, 'put')?.value as IDBObjectStore['put'];
  proto.put = function (this: IDBObjectStore, value: unknown, key?: IDBValidKey) {
    const request = put.call(this, value, key);
    if (typeof value === 'object' && value !== null && 'id' in value && value.id === id) request.addEventListener('success', () => request.transaction?.abort());
    return request;
  };
  try {
    return await work();
  } finally {
    proto.put = put;
  }
}

beforeEach(async () => {
  await resetDb();
});

describe('studyHere', () => {
  it('keeps each deck on this device under a local id (S32)', async () => {
    const deck = localDeck(imported(), NOW);
    expect(deck).toMatchObject({ id: 'local:hsk-1-first-words.txt', repo: null, path: 'hsk-1-first-words.txt', sha: null, fetchedAt: '2026-12-01T09:30:00.000Z' });
    expect(await studyHere([imported()], NOW)).toMatchObject({ kind: 'studied', warnings: [] });
    expect((await getDeck('local:hsk-1-first-words.txt'))?.deck).toEqual(sampleDeck());
  });

  // A right-to-left override and a C1 control, made from their code points so no invisible character sits in this file.
  it.each(['notes/../words.txt', 'a//b.txt', `${'x'.repeat(1_000)}.txt`, `${String.fromCharCode(0x202e)}txt.exe.txt`, `a${String.fromCharCode(0x85)}b.txt`])(
    "localDeck makes no local: id for a name isLocalName refuses, %#, as Phase 2's rule says (Task 7a's review, S-M6)",
    (name) => {
      expect(() => localDeck(imported([], name), NOW)).toThrow(RangeError);
    },
  );

  it("keeps the import's flagged issues as the deck's flags, and its other warnings out of them", () => {
    const flag = { line: 5, card: 2, flag: true as const, message: 'Line 5: Card 3 repeats the key "你好" of card 1.' };
    expect(localDeck(imported(), NOW).flagged).toEqual([]);
    expect(localDeck({ ...imported(), warnings: [{ line: 0, message: 'a note' }, flag] }, NOW).flagged).toEqual([flag]);
  });

  it('asks before replacing a deck already on this device at the same path, then keeps its progress (R21)', async () => {
    await studyHere([imported()], NOW);
    await reviewed('local:hsk-1-first-words.txt');
    const held = await getDeck('local:hsk-1-first-words.txt');
    const question = await studyHere([imported()], NOW);
    expect(question).toEqual({ kind: 'exists', replacing: [{ held, name: 'HSK 1 · first words', from: 'this device', notes: [] }] });
    expect(await studyHere([imported()], NOW, asked(question))).toMatchObject({ kind: 'studied' });
    expect((await listDecks()).map((d) => d.id)).toEqual(['local:hsk-1-first-words.txt']);
    await expectProgressKept('local:hsk-1-first-words.txt', sampleDeck());
  });

  it("keeps nothing on the question: not the deck it asks about, nor a new deck in the same import (Task 7a's review, P-M1)", async () => {
    await studyHere([imported()], NOW);
    const before = await listDecks();
    const edited = structuredClone(sampleDeck());
    const first = edited.cards[0];
    if (first) first.values.English = 'hello, hi';
    const second = { ...sampleDeck(), settings: { ...sampleDeck().settings, deck: 'second' } };
    const question = await studyHere([imported([], 'hsk-1-first-words.txt', edited), imported([], 'second.txt', second)], NOW);
    expect(asked(question).map((r) => r.held)).toEqual(before);
    expect(await listDecks()).toEqual(before);
  });

  it("leaves the deck shown as it was when the device refuses a later write of the import as it runs (Task 7a's review, S-M9 and P-M3)", async () => {
    await studyHere([imported()], NOW);
    const edited = structuredClone(sampleDeck());
    const first = edited.cards[0];
    if (first) first.values.English = 'hello, hi';
    const second = { ...sampleDeck(), settings: { ...sampleDeck().settings, deck: 'second' } };
    const both = [imported([], 'hsk-1-first-words.txt', edited), imported([], 'second.txt', second)];
    const question = await studyHere(both, NOW);
    const before = await listDecks();
    // The replaced deck's write lands first; second.txt's, the last, is refused as it runs.
    const outcome = await refusingWrite('local:second.txt', () => studyHere(both, NOW, asked(question)));
    expect(outcome.kind === 'failed' && outcome.message).toMatch(/^Nothing was kept on this device: /);
    expect(await listDecks()).toEqual(before);
  });

  it("replaces only what the learner was shown: a deck kept here after the question keeps the whole import out (Task 7a's review, S-I2)", async () => {
    await studyHere([imported()], NOW);
    const second = { ...sampleDeck(), settings: { ...sampleDeck().settings, deck: 'second' } };
    const both = [imported(), imported([], 'second.txt', second)];
    const question = await studyHere(both, NOW);
    expect(asked(question).map((r) => r.held.id)).toEqual(['local:hsk-1-first-words.txt']);
    // Another tab pastes a deck at second.txt while the question is shown.
    await putDeck(localDeck(imported([], 'second.txt', { ...sampleDeck(), settings: { ...sampleDeck().settings, deck: 'PASTED' } }), NOW));
    const before = await listDecks();
    expect(await studyHere(both, NOW, asked(question))).toEqual({ kind: 'failed', message: CHANGED });
    expect(await listDecks()).toEqual(before);
  });

  it('replaces only what the learner was shown: a deck that changed after the question keeps the whole import out', async () => {
    await studyHere([imported()], NOW);
    const question = await studyHere([imported()], NOW);
    // Another tab edits the deck while the question is shown.
    const edited = { ...(asked(question)[0]?.held as LoadedDeck), fetchedAt: '2026-12-01T10:00:00.000Z' };
    await putDeck(edited);
    expect(await studyHere([imported()], NOW, asked(question))).toEqual({ kind: 'failed', message: CHANGED });
    expect(await listDecks()).toEqual([edited]);
  });

  it('writes over nothing unasked: a deck kept at a path after the import looked there keeps the whole import out', async () => {
    const second = { ...sampleDeck(), settings: { ...sampleDeck().settings, deck: 'second' } };
    const pasted = localDeck(imported([], 'second.txt', { ...sampleDeck(), settings: { ...sampleDeck().settings, deck: 'PASTED' } }), NOW);
    // studyHere reads second.txt first, finds nothing, then the paste lands before its write.
    const [outcome] = await Promise.all([studyHere([imported([], 'second.txt', second), imported()], NOW), putDeck(pasted)]);
    expect(outcome).toEqual({ kind: 'failed', message: CHANGED });
    expect(await listDecks()).toEqual([pasted]);
  });

  it("says what Replace does to progress: a changed key, and cards whose progress matches no new card (the Phase 3 start council, reliability 6)", async () => {
    await studyHere([imported()], NOW);
    await reviewed('local:hsk-1-first-words.txt');
    const edited = structuredClone(sampleDeck());
    edited.settings.key = ['English'];
    const held = await getDeck('local:hsk-1-first-words.txt');
    const outcome = await studyHere([imported([], 'hsk-1-first-words.txt', edited)], NOW);
    expect(outcome).toEqual({
      kind: 'exists',
      replacing: [
        {
          held,
          name: 'HSK 1 · first words',
          from: 'this device',
          notes: [
            "its key changes from Hanzi to English, so each card's progress is matched on the new key",
            'the progress of 1 card ("你好") matches no card or direction in the new file, and stays on this device unused',
          ],
        },
      ],
    });
    expect(await getDeck('local:hsk-1-first-words.txt')).toEqual(held);
  });

  it("names each card whose progress Replace would detach, even when an orphan's progress matches again (Task 7a's review, I1)", async () => {
    await studyHere([imported()], NOW);
    await reviewed('local:hsk-1-first-words.txt'); // 你好: a card of the deck kept here
    await reviewed('local:hsk-1-first-words.txt', '茶'); // a card no longer in it
    const edited = structuredClone(sampleDeck());
    const first = edited.cards[0];
    if (first) first.values.Hanzi = '茶'; // 你好 goes, 茶 comes back
    const outcome = await studyHere([imported([], 'hsk-1-first-words.txt', edited)], NOW);
    expect(outcome.kind === 'exists' && outcome.replacing.map((r) => r.notes)).toEqual([
      ['the progress of 1 card ("你好") matches no card or direction in the new file, and stays on this device unused'],
    ]);
  });

  it('names the first ten cards whose progress Replace would detach, and counts the rest', async () => {
    const many = structuredClone(sampleDeck());
    many.cards = Array.from({ length: 12 }, (_, i) => ({ values: { English: `word ${i + 1}`, Hanzi: `字${i + 1}`, Pinyin: '', Example: '' }, tags: [] }));
    await studyHere([imported([], 'hsk-1-first-words.txt', many)], NOW);
    for (let i = 1; i <= 12; i += 1) await reviewed('local:hsk-1-first-words.txt', `字${i}`);
    const outcome = await studyHere([imported()], NOW);
    expect(outcome.kind === 'exists' && outcome.replacing.map((r) => r.notes)).toEqual([
      ['the progress of 12 cards ("字1", "字2", "字3", "字4", "字5", "字6", "字7", "字8", "字9", "字10" and 2 more) matches no card or direction in the new file, and stays on this device unused'],
    ]);
  });

  it('quotes at most 40 characters of each key it names (the end council, reliability 1)', async () => {
    const long = structuredClone(sampleDeck());
    const key = '字'.repeat(10_000);
    long.cards = [{ values: { English: 'long', Hanzi: key, Pinyin: '', Example: '' }, tags: [] }];
    await studyHere([imported([], 'hsk-1-first-words.txt', long)], NOW);
    await reviewed('local:hsk-1-first-words.txt', key);
    const outcome = await studyHere([imported()], NOW);
    expect(outcome.kind === 'exists' && outcome.replacing.map((r) => r.notes)).toEqual([
      [`the progress of 1 card ("${'字'.repeat(40)}…") matches no card or direction in the new file, and stays on this device unused`],
    ]);
  });

  it('replaces the repo deck a file was exported from, under its own id, so its progress stays (goal fit 7)', async () => {
    const repoDeck: LoadedDeck = {
      id: 'learner/chinese@main:hsk1/hsk-1-first-words.txt',
      repo: { owner: 'learner', repo: 'chinese', branch: 'main' },
      path: 'hsk1/hsk-1-first-words.txt',
      url: 'https://raw.githubusercontent.com/learner/chinese/main/hsk1/hsk-1-first-words.txt',
      sha: 'abc123',
      deck: sampleDeck(),
      flagged: [],
      fetchedAt: '2026-11-30T00:00:00.000Z',
    };
    await putDeck(repoDeck);
    await reviewed(repoDeck.id);
    const edited = structuredClone(sampleDeck());
    const first = edited.cards[0];
    if (first) first.values.English = 'hello, hi';
    const question = await studyHere([imported([], 'hsk-1-first-words.txt', edited)], NOW);
    expect(question).toEqual({
      kind: 'exists',
      replacing: [{ held: repoDeck, name: 'HSK 1 · first words', from: 'learner/chinese, hsk1/hsk-1-first-words.txt', notes: [] }],
    });
    expect(await listDecks()).toEqual([repoDeck]);
    expect(await studyHere([imported([], 'hsk-1-first-words.txt', edited)], NOW, asked(question))).toMatchObject({ kind: 'studied' });
    expect(await listDecks()).toEqual([{ ...repoDeck, deck: edited, sha: null, fetchedAt: NOW.toISOString() }]);
    await expectProgressKept(repoDeck.id, edited);
  });

  it.each([
    ['hsk1/HSK1.txt', 'HSK1', 'hsk1.txt', 'HSK1'],
    ['chapter_3.txt', 'chapter_3', 'chapter-3.txt', 'chapter_3'],
    ['notes/Chapter 3.txt', 'Chapter 3', 'chapter-3.txt', 'Chapter 3'],
    // Committed from a Mac: the file and the deck named in NFD; Import names both in NFC.
    ['Pínyìn.txt'.normalize('NFD'), 'Pínyìn'.normalize('NFD'), 'pínyìn.txt'.normalize('NFC'), 'Pínyìn'.normalize('NFC')],
  ])("recognises the repo deck at %s by its stem as Import folds it, so a re-import replaces it rather than adding a copy (Task 7a's review, P-I2)", async (path, name, suggested, importedName) => {
    const repoDeck: LoadedDeck = {
      id: `learner/chinese@main:${path}`,
      repo: { owner: 'learner', repo: 'chinese', branch: 'main' },
      path,
      url: `https://raw.githubusercontent.com/learner/chinese/main/${encodeURI(path)}`,
      sha: 'abc123',
      deck: { ...sampleDeck(), settings: { ...sampleDeck().settings, deck: name } },
      flagged: [],
      fetchedAt: '2026-11-30T00:00:00.000Z',
    };
    await putDeck(repoDeck);
    const edited = { ...sampleDeck(), settings: { ...sampleDeck().settings, deck: importedName } };
    const question = await studyHere([imported([], suggested, edited)], NOW);
    expect(asked(question).map((r) => r.held)).toEqual([repoDeck]);
    expect(await studyHere([imported([], suggested, edited)], NOW, asked(question))).toMatchObject({ kind: 'studied' });
    expect((await listDecks()).map((d) => d.id)).toEqual([repoDeck.id]);
  });

  describe('a deck exported as Anki text and imported again (ruling R11)', () => {
    const hsk = { ...sampleDeck(), settings: { ...sampleDeck().settings, deck: 'HSK 1' } };
    const repoDeck: LoadedDeck = {
      id: 'learner/chinese@main:notes/chapter-3.txt',
      repo: { owner: 'learner', repo: 'chinese', branch: 'main' },
      path: 'notes/chapter-3.txt',
      url: 'https://raw.githubusercontent.com/learner/chinese/main/notes/chapter-3.txt',
      sha: 'abc123',
      deck: hsk,
      flagged: [],
      fetchedAt: '2026-11-30T00:00:00.000Z',
    };

    it.each([
      ['on this device', () => localDeck(imported([], 'chapter-3.txt', hsk), NOW)],
      ['from a repo', () => repoDeck],
    ])('is the deck it came from, %s, so Import asks to replace it rather than adding a copy', async (_, make) => {
      const stored = make();
      await putDeck(stored);
      const [file] = (await EXPORT_OPTIONS.find((o) => o.id === 'anki-text')?.build([stored])) ?? [];
      if (!file) throw new Error('the Anki text export made no file');
      const read = await readImport(new File([file.blob], file.name));
      if (!read.ok) throw new Error(JSON.stringify(read.errors));
      expect(asked(await studyHere(read.decks, NOW)).map((r) => r.held)).toEqual([stored]);
    });
  });

  describe("a deck exported and imported again is the deck it came from, wherever its file name went (the final review's P-I3; the end council's goal fit 1, reliability 4)", () => {
    const named = (name: string): Deck => ({ ...sampleDeck(), settings: { ...sampleDeck().settings, deck: name } });
    const fromRepo = (path: string, deck: Deck): LoadedDeck => ({
      id: `learner/chinese@main:${path}`,
      repo: { owner: 'learner', repo: 'chinese', branch: 'main' },
      path,
      url: `https://raw.githubusercontent.com/learner/chinese/main/${path}`,
      sha: 'abc123',
      deck,
      flagged: [],
      fetchedAt: '2026-11-30T00:00:00.000Z',
    });
    /** The files Export makes of `decks` in the format with this id. */
    const build = async (format: string, decks: LoadedDeck[]) => (await EXPORT_OPTIONS.find((o) => o.id === format)?.build(decks)) ?? [];
    /** What Import reads from `blob` saved under `name`. */
    const reimport = async (blob: Blob, name: string) => {
      const read = await readImport(new File([blob], name));
      if (!read.ok) throw new Error(JSON.stringify(read.errors));
      return read.decks;
    };
    const blocks = convertDeck(named('Named reactions'), 'blocks');
    if (!blocks.ok) throw new Error(JSON.stringify(blocks.errors));

    it.each([
      ['kept as blocks, comes back as .txt', 'named-reactions.md', blocks.deck, 'xlsx', 'named-reactions.txt'],
      ['pasted under a typed name, comes back folded', 'My Verbs.txt', named('My Verbs'), 'xlsx', 'my-verbs.txt'],
      ['pasted as words.csv, comes back as words.txt', 'words.csv', named('words'), 'csv', 'words.txt'],
    ])('a deck on this device %s: Import asks to replace it, and Replace keeps it under its own id, progress and all', async (_, path, deck, format, kept) => {
      const stored = localDeck(imported([], path, deck), NOW);
      await putDeck(stored);
      await reviewed(stored.id);
      const [file] = await build(format, [stored]);
      if (!file) throw new Error('the export made no file');
      const back = await reimport(file.blob, file.name);
      expect(back.map((d) => d.suggestedPath)).toEqual([kept]);
      const question = await studyHere(back, NOW);
      expect(asked(question)).toEqual([{ held: stored, name: deck.settings.deck, from: `this device, ${path}`, notes: [] }]);
      expect(await studyHere(back, NOW, asked(question))).toMatchObject({ kind: 'studied' });
      expect((await listDecks()).map((d) => d.id)).toEqual([stored.id]);
      await expectProgressKept(stored.id, back[0]?.deck as Deck);
    });

    it('a numbered file name, from one export (lesson-01-2.xlsx) or a browser (lesson-01 (1).xlsx), is the repo deck with its deck name', async () => {
      const one = fromRepo('hsk1/lesson-01.txt', named('HSK 1 · lesson 1'));
      const two = fromRepo('hsk2/lesson-01.txt', named('HSK 2 · lesson 1'));
      await putDeck(one);
      await putDeck(two);
      await reviewed(two.id);
      const files = await build('xlsx', [one, two]);
      expect(files.map((f) => f.name)).toEqual(['lesson-01.xlsx', 'lesson-01-2.xlsx']);
      const [first, second] = files;
      if (!first || !second) throw new Error('the export made too few files');
      for (const [blob, name, from] of [
        [first.blob, 'lesson-01.xlsx', one],
        [second.blob, 'lesson-01-2.xlsx', two],
        [first.blob, 'lesson-01 (1).xlsx', one],
      ] as const) {
        const back = await reimport(blob, name);
        expect(asked(await studyHere(back, NOW)).map((r) => r.held)).toEqual([from]);
        // "Download for your repo" names its file after the same deck.
        expect((await exportedFrom(back)).map((m) => m.deck)).toEqual([from]);
      }
      const back = await reimport(second.blob, 'lesson-01-2.xlsx');
      expect(await studyHere(back, NOW, asked(await studyHere(back, NOW)))).toMatchObject({ kind: 'studied' });
      expect((await listDecks()).map((d) => d.id)).toEqual([one.id, two.id]);
      await expectProgressKept(two.id, back[0]?.deck as Deck);
    });

    it("says when a copy's number found the deck, on the question and in the download's note, and only then (wave 4a's re-review, N1)", async () => {
      const one = fromRepo('hsk1/lesson-01.txt', named('HSK 1 · lesson 1'));
      await putDeck(one);
      const exact = [imported([], 'lesson-01.txt', named('HSK 1 · lesson 1'))];
      expect(asked(await studyHere(exact, NOW))).toEqual([{ held: one, name: 'HSK 1 · lesson 1', from: 'learner/chinese, hsk1/lesson-01.txt', notes: [] }]);
      expect(await exportedFrom(exact)).toEqual([{ deck: one }]);
      // A browser's second copy of the recipe, or a different deck made from it under the same deck name.
      const copy = [imported([], 'lesson-01-1.txt', named('HSK 1 · lesson 1'))];
      const said = 'It was found as a numbered copy of lesson-01.txt, with the same deck name: if this file is a different deck, give it its own deck name in the file, then import it again.';
      expect(asked(await studyHere(copy, NOW))).toEqual([{ held: one, name: 'HSK 1 · lesson 1', from: 'learner/chinese, hsk1/lesson-01.txt', notes: [], numbered: true }]);
      expect(numberedNote(one)).toBe(said);
      expect(await exportedFrom(copy)).toEqual([{ deck: one, copy: { line: 0, message: `HSK 1 · lesson 1: ${said}` } }]);
    });

    it('one file name in two folders, each deck named by its #deck: line, is the deck it came from, exported alone or together', async () => {
      const one = fromRepo('hsk1/chapter-1.txt', named('HSK 1 · chapter 1'));
      const two = fromRepo('hsk2/chapter-1.txt', named('HSK 2 · chapter 1'));
      await putDeck(one);
      await putDeck(two);
      const [alone] = await build('xlsx', [two]);
      const together = await build('xlsx', [one, two]);
      expect([alone, ...together].map((f) => f?.name)).toEqual(['chapter-1.xlsx', 'chapter-1.xlsx', 'chapter-1-2.xlsx']);
      for (const [file, from] of [
        [alone, two],
        [together[0], one],
        [together[1], two],
      ] as const) {
        if (!file) throw new Error('the export made too few files');
        expect(asked(await studyHere(await reimport(file.blob, file.name), NOW)).map((r) => r.held)).toEqual([from]);
      }
    });

    it('one file name in two folders with no #deck: line: both decks match, so none is chosen, and a sentence names them and says what tells them apart', async () => {
      const text = '#columns:English|Hanzi\n#key:Hanzi\ntea|茶\n';
      const [a, b] = [parseDeck(text, 'hsk1/chapter-1.txt'), parseDeck(text.replace('茶', '水'), 'hsk2/chapter-1.txt')];
      if (!a.ok || !b.ok) throw new Error('the decks did not parse');
      const one = fromRepo('hsk1/chapter-1.txt', a.deck);
      const two = fromRepo('hsk2/chapter-1.txt', b.deck);
      await putDeck(one);
      await putDeck(two);
      const [alone] = await build('xlsx', [one]);
      if (!alone) throw new Error('the export made no file');
      const back = await reimport(alone.blob, alone.name);
      expect((await exportedFrom(back)).map((m) => m.deck)).toEqual([undefined]);
      expect(await studyHere(back, NOW)).toEqual({
        kind: 'studied',
        decks: [expect.objectContaining({ id: 'local:chapter-1.txt' })],
        warnings: [
          {
            line: 0,
            message:
              'chapter-1 was kept as a new deck, replacing none: 2 decks on this device match it, chapter-1 (learner/chinese, hsk1/chapter-1.txt) and chapter-1 (learner/chinese, hsk2/chapter-1.txt), so none was chosen. To replace the one this file came from, give each of the others its own deck name (a #deck: line in its file, then Refresh its repo), remove this new copy in the Library, then import the file again.',
          },
        ],
      });
      expect(await getDeck(one.id)).toEqual(one);
      expect(await getDeck(two.id)).toEqual(two);
      // The advice followed (the wave's review, S-I1): the other deck's file gains its own #deck: line, a
      // refresh reads it, and the new copy is removed. The same file then finds its deck, on both paths.
      const renamed = parseDeck(`#deck:HSK 2 · chapter 1\n${text.replace('茶', '水')}`, 'hsk2/chapter-1.txt');
      if (!renamed.ok) throw new Error('the renamed deck did not parse');
      await putDeck({ ...two, deck: renamed.deck });
      await removeDeck('local:chapter-1.txt');
      expect(asked(await studyHere(back, NOW)).map((r) => r.held)).toEqual([one]);
      expect((await exportedFrom(back)).map((m) => m.deck)).toEqual([one]);
    });

    it('refuses an import two of whose decks would replace one deck here, keeping none', async () => {
      const stored = localDeck(imported([], 'lesson-01.txt', named('Vocab')), NOW);
      await putDeck(stored);
      // The first is kept at its path; the second is a numbered copy of its file, with its deck name.
      const outcome = await studyHere([imported([], 'lesson-01.txt', named('HSK 1')), imported([], 'lesson-01-2.txt', named('Vocab'))], NOW);
      expect(outcome).toEqual({ kind: 'refused', errors: [{ line: 0, message: 'Two decks would both replace Vocab (this device, lesson-01.txt); neither was kept.' }] });
      expect(await listDecks()).toEqual([stored]);
    });

    it("two decks made from one template, under their own file names, are each a new deck, and neither downloads as the other's file (the wave's review, S-I3, P-F1)", async () => {
      // The Guide's recipe: a recipe deck exported as .xlsx, kept as a template; a recipe is never in the store.
      const [template] = await build('xlsx', [localDeck(imported(), NOW)]);
      if (!template) throw new Error('the export made no file');
      const first = await reimport(template.blob, 'ch1.xlsx');
      expect(await studyHere(first, NOW)).toMatchObject({ kind: 'studied', decks: [{ id: 'local:ch1.txt' }], warnings: [] });
      const second = await reimport(template.blob, 'ch2.xlsx');
      expect(await studyHere(second, NOW)).toMatchObject({ kind: 'studied', decks: [{ id: 'local:ch2.txt' }], warnings: [] });
      // ch1, committed through "Download for your repo" and read by a refresh: ch2 still downloads as its own file.
      await putDeck(fromRepo('chinese/ch1.txt', first[0]?.deck as Deck));
      expect((await exportedFrom(second)).map((m) => m.deck)).toEqual([undefined]);
      expect((await listDecks()).map((d) => d.id)).toEqual(['learner/chinese@main:chinese/ch1.txt', 'local:ch1.txt', 'local:ch2.txt']);
    });

    it("a new deck that shares only its deck name with a repo deck is a new deck, and never downloads as that deck's file (the wave's review, S-I2)", async () => {
      const spanish = fromRepo('spanish/verbs.txt', named('Verbs'));
      await putDeck(spanish);
      const french = [imported([], 'french-verbs.txt', named('Verbs'))];
      expect((await exportedFrom(french)).map((m) => m.deck)).toEqual([undefined]);
      expect(await studyHere(french, NOW)).toMatchObject({ kind: 'studied', decks: [{ id: 'local:french-verbs.txt' }], warnings: [] });
      expect(await getDeck(spanish.id)).toEqual(spanish);
    });

    it('a stem ending in a zero-led number is its own name, not a copy (the wave re-review, N2)', async () => {
      const lesson = fromRepo('hsk/lesson.txt', named('Vocab'));
      await putDeck(lesson);
      const first = [imported([], 'lesson-01.txt', named('Vocab'))];
      expect((await exportedFrom(first)).map((m) => m.deck)).toEqual([undefined]);
      expect(await studyHere(first, NOW)).toMatchObject({ kind: 'studied', decks: [{ id: 'local:lesson-01.txt' }] });
      expect(await getDeck(lesson.id)).toEqual(lesson);
    });
  });

  it("refuses the import, keeping none of it, when a deck's path breaks localDeckId's rule (Phase 2 Q&A R27)", async () => {
    const long = imported([], `${'a'.repeat(1_000)}.txt`);
    expect(await studyHere([imported(), long], NOW)).toEqual({
      kind: 'refused',
      errors: [{ line: 0, message: expect.stringMatching(/^HSK 1 · first words: its file name, made from its name, breaks the rule for a deck kept on this device: at most 1,000 characters/) }],
    });
    expect(await getDeck('local:hsk-1-first-words.txt')).toBeUndefined();
  });

  it('refuses two decks on one path, keeping neither (the Phase 3 start council, reliability 4)', async () => {
    expect(await studyHere([imported(), imported()], NOW)).toEqual({
      kind: 'refused',
      errors: [{ line: 0, message: 'Two decks would both be kept as hsk-1-first-words.txt; neither was kept.' }],
    });
    expect(await listDecks()).toEqual([]);
  });

  it("answers a read the device refuses before the write with failed, in the browser's words, never a rejection (Task 7a's review, S-M4)", async () => {
    vi.stubGlobal('indexedDB', {
      open: () => {
        throw new DOMException('The database is closed.', 'InvalidStateError');
      },
    });
    try {
      expect(await studyHere([imported()], NOW)).toEqual({ kind: 'failed', message: 'Nothing was kept on this device: The database is closed.' });
    } finally {
      vi.unstubAllGlobals();
    }
    expect(await listDecks()).toEqual([]);
  });

  it('keeps all of an import or none: a deck the device refuses leaves nothing behind (reliability 5, security F6)', async () => {
    const unkeepable = imported([], 'second.txt', { ...sampleDeck(), settings: { ...sampleDeck().settings, deck: 'second' } });
    // A function can't be stored: the device refuses the second deck after the first was put.
    (unkeepable.deck as unknown as { extra: () => void }).extra = () => undefined;
    const outcome = await studyHere([imported(), unkeepable], NOW);
    expect(outcome.kind === 'failed' && outcome.message).toMatch(/^Nothing was kept on this device: /);
    expect(await listDecks()).toEqual([]);
  });

  it("stores allowlisted media, typed, under the path from the deck's root, and skips the rest (S5)", async () => {
    const result = await studyHere([imported([['media/a.png', PNG], ['media/x.html', [0x3c, 0x68]]], 'languages/chinese.txt')], NOW);
    expect(result.kind === 'studied' && result.warnings.map((w) => w.message)).toEqual([
      "media/x.html isn't a picture or sound this app keeps (PNG, JPEG, GIF, WebP, SVG, MP3, M4A, Ogg or WAV), so it was left out.",
    ]);
    const stored = await getMedia(localMediaKey('local:languages/chinese.txt', 'languages/media/a.png'));
    expect(stored?.type).toBe('image/png');
  });
});
