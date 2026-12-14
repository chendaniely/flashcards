// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readImport } from '../../convert';
import { content, sampleDeck } from '../../convert/test-decks';
import { parseDeck, type Deck } from '../../format';
import type { LoadedDeck } from '../../store';
import { EXPORT_OPTIONS, exportNames, formulaWarnings, skippedInRepo } from './exportFormats';

const loaded = (name = 'HSK 1 · first words', deck: Deck = sampleDeck(), path = 'hsk-1-first-words.txt'): LoadedDeck => ({
  id: `local:${path}`,
  repo: null,
  path,
  url: `https://local.invalid/local:${path}/${path}`,
  sha: null,
  fetchedAt: '2026-12-01T00:00:00Z',
  flagged: [],
  deck: { ...deck, settings: { ...deck.settings, deck: name } },
});
const option = (id: string) => {
  const found = EXPORT_OPTIONS.find((o) => o.id === id);
  if (!found) throw new Error(`no ${id} option`);
  return found;
};

/** The four recipe decks in decks/, Dan's deck kinds: Hanzi, SMILES and maths, code. */
const RECIPES = ['chinese/hsk1-first-words.txt', 'chemistry/named-reactions.md', 'data-science/wrangling-rosetta.md', 'data-science/ml-concepts.md'].map((path) => {
  const read = parseDeck(readFileSync(`decks/${path}`, 'utf8'), path);
  if (!read.ok) throw new Error(`decks/${path} doesn't read`);
  return { ...loaded(read.deck.settings.deck, read.deck, path), repo: { owner: 'chendaniely', repo: 'flashcards', branch: 'main' } };
});

describe("a deck file the Library won't read from a repo (the end council, reliability 2)", () => {
  /** The sample deck with its first card's example this long. */
  const sized = (length: number) => {
    const deck = structuredClone(sampleDeck());
    const first = deck.cards[0];
    if (first) first.values.Example = 'x'.repeat(length);
    return loaded(undefined, deck);
  };
  it.each(['table', 'blocks', 'csv', 'tsv'])('a %s file past 2 MB says no device will read it from a repo, and one within says nothing', async (id) => {
    const [big] = await option(id).build([sized(2_100_000)]);
    expect(big?.warnings?.map((w) => w.message)).toContain(
      "It is 2.1 MB, and no device will read it from a repo: the Library reads a deck file of up to 2 MB. Split it into smaller decks before committing it.",
    );
    const [small] = await option(id).build([sized(1_000_000)]);
    expect(small?.warnings ?? []).not.toContainEqual(expect.objectContaining({ message: expect.stringMatching(/no device will read it/) }));
  });

  it('says so for Anki text too, which a refresh reads as a .txt deck, and nothing of the kind for .xlsx, which it never reads as one (wave 4b review, M3)', async () => {
    const [anki] = await option('anki-text').build([sized(2_100_000)]);
    expect(anki?.name).toMatch(/\.anki\.txt$/);
    expect(anki?.warnings ?? []).toContainEqual(expect.objectContaining({ message: expect.stringMatching(/no device will read it/) }));
    const [workbook] = await option('xlsx').build([sized(2_100_000)]);
    expect(workbook?.warnings ?? []).not.toContainEqual(expect.objectContaining({ message: expect.stringMatching(/no device will read it/) }));
    expect([skippedInRepo({ name: 'a.anki.txt', blob: new Blob(['x'.repeat(2_000_001)]) }), skippedInRepo({ name: 'a.txt', blob: new Blob(['x'.repeat(2_000_000)]) })]).toEqual([true, false]);
  });
});

describe('EXPORT_OPTIONS', () => {
  it("gives CSV and TSV a hint naming all five signs a spreadsheet may read as a formula (Task 8's review, S-M5)", () => {
    for (const id of ['csv', 'tsv']) {
      expect(option(id).hint).toMatch(/starts with =, \+, -, @ or ", as a formula/);
      expect(option(id).hint).toMatch(/choose \.xlsx/);
    }
  });

  it('offers table, blocks, CSV, TSV, .xlsx and Anki text, in that order', () => {
    expect(EXPORT_OPTIONS.map((o) => o.id)).toEqual(['table', 'blocks', 'csv', 'tsv', 'xlsx', 'anki-text']);
  });

  it.each(['table', 'blocks', 'csv', 'tsv', 'xlsx', 'anki-text'])('exports %s as a file that imports as the same deck', async (id) => {
    const [file] = await option(id).build([loaded()]);
    expect(file?.name).toMatch(/^hsk-1-first-words\.(txt|md|csv|tsv|xlsx|anki\.txt)$/);
    if (!file) return;
    const read = await readImport(new File([file.blob], file.name));
    expect(read.ok && read.decks.length).toBe(1);
    if (read.ok && read.decks[0]) expect(content(read.decks[0].deck)).toEqual(content(loaded().deck));
  });

  // A blocks file comes back as a .md path, so a table deck exported as blocks isn't here (the final
  // review's P-I3, Phase 3 end step 4).
  it.each(['table', 'csv', 'tsv', 'xlsx', 'anki-text'])("exports %s as a file that imports at its deck's own path, whatever the deck is named (ruling R11)", async (id) => {
    const [file] = await option(id).build([loaded('HSK 1', sampleDeck(), 'chapter-3.txt')]);
    if (!file) throw new Error(`${id} made no file`);
    const read = await readImport(new File([file.blob], file.name));
    expect(read.ok && read.decks.map((d) => [d.deck.settings.deck, d.suggestedPath])).toEqual([['HSK 1', 'chapter-3.txt']]);
  });

  it("puts the four recipe decks through every format and back: each comes back the same, or the file's notes say what won't (the Phase 3 start council's goal fit 10)", async () => {
    for (const recipe of RECIPES) {
      for (const { id, build } of EXPORT_OPTIONS) {
        const [file] = await build([recipe]);
        if (!file) throw new Error(`${id} made no file`);
        const read = await readImport(new File([file.blob], file.name));
        expect(read.ok, `${recipe.path} as ${id}`).toBe(true);
        const back = read.ok ? read.decks[0]?.deck : undefined;
        const same = back !== undefined && JSON.stringify(content(back)) === JSON.stringify(content(recipe.deck));
        const named = (file.warnings ?? []).some((w) => /doesn't read back the same|reads back with/.test(w.message));
        expect([`${recipe.path} as ${id}`, same || named]).toEqual([`${recipe.path} as ${id}`, true]);
        if (id !== 'anki-text') expect(same, `${recipe.path} as ${id}`).toBe(true);
      }
    }
  });

  it('starts CSV and TSV files with the UTF-8 mark (S29)', async () => {
    for (const id of ['csv', 'tsv']) {
      const [file] = await option(id).build([loaded()]);
      const bytes = new Uint8Array((await file?.blob.arrayBuffer()) ?? new ArrayBuffer(0));
      expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    }
  });

  it('exports Anki text as name.anki.txt with Anki headers', async () => {
    const [file] = await option('anki-text').build([loaded()]);
    expect(file?.name).toBe('hsk-1-first-words.anki.txt');
    expect((await file?.blob.text())?.startsWith('#separator:tab\n#html:true\n')).toBe(true);
  });
});

describe('formulaWarnings', () => {
  it('warns about CSV and TSV values Excel would read as formulas, and changes none (S14)', async () => {
    const [csv] = await option('csv').build([loaded()]);
    expect(csv?.warnings).toEqual([
      { line: 0, message: 'In 1 cell, the first character other than white space is =, +, -, @ or ", which a spreadsheet may read as a formula when it opens this file. To edit in Excel, export .xlsx instead.' },
    ]);
    expect(await csv?.blob.text()).toContain('=SUM(A1:A3) @dataclass');
    const [xlsx] = await option('xlsx').build([loaded()]);
    expect(xlsx?.warnings).toBeUndefined();
  });

  it("counts every cell of the file: a deck name, a side name and a tag too (the Phase 3 start council's security F2)", () => {
    const text = '#separator:Comma\n#deck:Vocab,=1+1\n#columns:English,=SUM(1+1),Tags\n#tags column:3\nhello,你好,=HYPERLINK("x")\n';
    expect(formulaWarnings(text, ',')[0]?.message).toMatch(/^In 3 cells, /);
    expect(formulaWarnings('English\tHanzi\nhello\t你好\n', '\t')).toEqual([]);
  });
});

describe('formulaWarnings never throws', () => {
  it('exports a deck named with a quoted word after a comma, as CSV, with its file (the Task 8 standards review, I2)', async () => {
    const [file] = await option('csv').build([loaded('Words, "basic" set')]);
    expect(file?.name).toBe('hsk-1-first-words.csv');
    expect(await file?.blob.text()).toContain('#deck:Words, "basic" set');
  });

  it('counts a malformed quoted cell as it can, and never throws', () => {
    expect(formulaWarnings('#deck:Words, "basic" set\nEnglish,Hanzi\n=1,x\n', ',')[0]?.message).toMatch(/^In 1 cell, /);
  });
});

describe('formulaWarnings across separators', () => {
  it('warns about a CSV cell a spreadsheet splitting at ; or a tab would read as a formula, and keeps the value (the Task 8 standards review, I3)', async () => {
    expect(formulaWarnings('English,Hanzi\nx;=1+1,y\n', ',')[0]?.message).toMatch(/^In 1 cell, /);
    expect(formulaWarnings('English,Hanzi\nx\t=1+1,y\n', ',')[0]?.message).toMatch(/^In 1 cell, /);
    expect(formulaWarnings('English\tHanzi\nx;=1+1\ty\n', '\t')).toEqual([]);
    const deck = parseDeck('English,Hanzi\nx;=1+1,y\n', 'a.csv');
    if (!deck.ok) throw new Error('the sheet reads');
    const [file] = await option('csv').build([loaded('Vocab', deck.deck)]);
    expect(file?.warnings?.[0]?.message).toMatch(/^In 1 cell, /);
    expect(await file?.blob.text()).toContain('x;=1+1');
  });
});

describe('exportNames', () => {
  it("names each file after the deck's own file, so a repo deck sent out and back keeps its progress (goal fit 6), and gives a repeated name its own", () => {
    const repo = { ...loaded('HSK 1 · chapter 3', sampleDeck(), 'hsk1/ch3.txt'), repo: { owner: 'learner', repo: 'chinese', branch: 'main' } };
    expect(exportNames([repo, loaded('Verbs', sampleDeck(), 'verbs.txt'), loaded('verbs', sampleDeck(), 'verbs.txt'), loaded('Nouns', sampleDeck(), 'nouns.md')], 'csv')).toEqual([
      'ch3.csv',
      'verbs.csv',
      'verbs-2.csv',
      'nouns.csv',
    ]);
  });

  it("never gives one deck's file the name another deck's own file would take, nor one that differs only in case (the Task 8 standards review, I1)", () => {
    const named = (...paths: string[]) => exportNames(paths.map((p) => loaded('Deck', sampleDeck(), p)), 'csv');
    expect(named('a/verbs.txt', 'b/verbs.txt', 'verbs-2.txt')).toEqual(['verbs.csv', 'verbs-3.csv', 'verbs-2.csv']);
    expect(named('a/Verbs.txt', 'b/verbs.txt')).toEqual(['Verbs.csv', 'verbs-2.csv']);
    expect(exportNames([loaded('Deck', sampleDeck(), 'a/ch3.txt'), loaded('Deck', sampleDeck(), 'b/ch3.txt')], 'anki.txt')).toEqual(['ch3.anki.txt', 'ch3-2.anki.txt']);
  });

  it('keeps a plain spreadsheet\'s deck name in a file named otherwise (the Phase 3 start council, reliability 8)', async () => {
    const plain = parseDeck('English,Hanzi\nhello,你好\n', 'Vocab List.csv');
    if (!plain.ok) throw new Error('the plain sheet reads');
    for (const id of ['table', 'csv']) {
      const [file] = await option(id).build([loaded('Vocab List', plain.deck, 'vocab-list.txt')]);
      const read = file ? await readImport(new File([file.blob], file.name)) : null;
      expect(read?.ok && read.decks[0]?.deck.settings.deck).toBe('Vocab List');
    }
  });
});
