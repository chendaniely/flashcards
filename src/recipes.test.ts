// The four recipe decks in decks/: each parses as the Guide says, and its content is checked as far
// as code can check it (pinyin spelling, SMILES that draw, formulas that KaTeX renders).
import { readFileSync } from 'node:fs';
import katex from 'katex';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseDeck, studySides, validateDeck, type Deck } from './format';
import { classifyValue, valueBody } from './render/classify';
import { drawSmiles } from './render/smiles';

function deck(path: string): Deck {
  const result = parseDeck(readFileSync(path, 'utf8'), path);
  if (!result.ok) throw new Error(result.errors.map((error) => error.message).join('\n'));
  expect(result.warnings).toEqual([]);
  return result.deck;
}

describe('HSK 1 · first words', () => {
  const hsk = deck('decks/chinese/hsk1-first-words.txt');

  it('is a table deck of 30 cards keyed on Hanzi and Pinyin, spoken in zh-CN, with three directions', () => {
    expect(hsk.format).toBe('table');
    expect(hsk.settings).toMatchObject({ deck: 'HSK 1 · first words', key: ['Hanzi', 'Pinyin'], tts: 'zh-CN' });
    expect(hsk.settings.directions.map((direction) => direction.prompt)).toEqual(['Hanzi', 'English', 'Audio']);
    expect(hsk.cards).toHaveLength(30);
  });

  it('G1: holds a homograph as two cards, and nothing is flagged', () => {
    expect(hsk.cards.filter((card) => card.values.Hanzi === '行').map((card) => card.values.Pinyin)).toEqual(['xíng', 'háng']);
    expect(validateDeck(hsk)).toEqual([]);
    // A voice reads 行 alone as xíng, so the háng card speaks a phrase that gives it the right reading.
    expect(hsk.cards.find((card) => card.values.Pinyin === 'háng')?.values.Audio).toBe('tts:一行字');
  });

  it('draws every Hanzi on the grid, speaks it, and spells the pinyin with tone marks only', () => {
    for (const card of hsk.cards) {
      expect(classifyValue(card.values.Hanzi)).toBe('hanzi');
      // tts: speaks the word, or (行 háng) a phrase that gives it the right reading.
      expect(card.values.Audio).toMatch(/^tts:/);
      expect(card.values.Audio).toContain(card.values.Hanzi);
      expect(card.values.Pinyin).toMatch(/^[a-zA-ZāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüĀÁǍÀĒÉĚÈŌÓǑÒ' ]+$/);
      expect(card.values.Pinyin).not.toMatch(/\d/);
      expect(card.values.Example).toContain(card.values.Hanzi);
    }
  });
});

describe('Named reactions', () => {
  const reactions = deck('decks/chemistry/named-reactions.md');

  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  });

  it('is a block deck of 8 reactions, each with conditions, numbered steps, a reaction and tags', () => {
    expect(reactions.format).toBe('blocks');
    expect(studySides(reactions)).toEqual(['Name', 'Conditions', 'Steps', 'Reaction']);
    expect(reactions.cards).toHaveLength(8);
    for (const card of reactions.cards) {
      expect(card.values.Conditions.length).toBeGreaterThan(20);
      expect(card.values.Steps).toMatch(/^1\. /);
      expect(classifyValue(card.values.Reaction)).toBe('smiles');
      expect(card.tags.length).toBeGreaterThan(0);
    }
  });

  it('draws every reaction', async () => {
    for (const card of reactions.cards) {
      await expect(drawSmiles(valueBody(card.values.Reaction), 'light')).resolves.toContain('<svg');
    }
  });
});

describe('Data wrangling Rosetta', () => {
  const rosetta = deck('decks/data-science/wrangling-rosetta.md');

  it('gives each of 9 tasks in pandas, dplyr and SQL, as highlighted code', () => {
    expect(rosetta.cards).toHaveLength(9);
    expect(rosetta.settings.directions.map((direction) => direction.prompt)).toEqual(['Task', 'pandas', 'dplyr', 'SQL']);
    for (const card of rosetta.cards) {
      expect(card.values.pandas).toMatch(/^```python\npenguins[\s\S]*\n```$/);
      expect(card.values.dplyr).toMatch(/^```r\npenguins \|>[\s\S]*\n```$/);
      expect(card.values.SQL).toMatch(/^```sql\nSELECT [\s\S]*;\n```$/);
    }
  });

  it('sorts with kind="stable", so pandas keeps tied rows in table order like dplyr and SQL', () => {
    const sort = rosetta.cards.find((card) => card.values.Task.startsWith('Sort the rows'));
    expect(sort?.values.pandas).toContain('kind="stable"');
  });
});

describe('Machine learning concepts', () => {
  const ml = deck('decks/data-science/ml-concepts.md');

  it('has 14 concepts whose formulas KaTeX renders without an error', () => {
    expect(ml.cards).toHaveLength(14);
    for (const card of ml.cards) {
      const tex = /^\$\$\n([\s\S]+)\n\$\$$/.exec(card.values.Formula)?.[1];
      expect(tex, card.values.Concept).toBeTruthy();
      expect(() => katex.renderToString(tex ?? '', { displayMode: true, throwOnError: true, trust: false })).not.toThrow();
      for (const inline of card.values.Meaning.matchAll(/\$([^$]+)\$/g)) {
        expect(() => katex.renderToString(inline[1], { throwOnError: true, trust: false })).not.toThrow();
      }
    }
  });
});

describe('decks/README.md and decks/LICENSE.md', () => {
  it('are not decks, so the Library lists them as skipped', () => {
    expect(parseDeck(readFileSync('decks/README.md', 'utf8'), 'decks/README.md')).toMatchObject({ ok: false });
    expect(parseDeck(readFileSync('decks/LICENSE.md', 'utf8'), 'decks/LICENSE.md')).toMatchObject({ ok: false });
  });

  it('license the decks CC BY 4.0, crediting the repo', () => {
    const license = readFileSync('decks/LICENSE.md', 'utf8');
    expect(license).toContain('https://creativecommons.org/licenses/by/4.0/');
    expect(license).toContain('https://github.com/chendaniely/flashcards');
  });
});
