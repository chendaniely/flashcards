// G13: the photo prompt's header, with rows as the prompt asks an AI to write them, is a deck the
// app reads, keyed on Hanzi and Pinyin, with the HSK recipe's three directions.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseDeck } from '../../format';
import { RECIPES } from './GuidePage';
import { PHOTO_PROMPT } from './photoPrompt';

describe('the photo prompt', () => {
  it("asks for a deck the app reads, homographs and all", () => {
    const header = PHOTO_PROMPT.split('\n').filter((line) => line.startsWith('#'));
    const deck = [...header.map((line) => line.replace('<a short name for the sheet>', 'Sheet 1')), 'OK|行|xíng|tts:行', 'row|行|háng|tts:一行字', ''].join('\n');
    const result = parseDeck(deck, 'sheet-1.txt');
    expect(result).toMatchObject({ ok: true, flagged: [] });
    if (result.ok) {
      expect(result.deck.settings.key).toEqual(['Hanzi', 'Pinyin']);
      expect(result.deck.settings.directions.map((direction) => direction.prompt)).toEqual(['Hanzi', 'English', 'Audio']);
      expect(result.deck.cards).toHaveLength(2);
    }
  });

  it('goal F5: asks for a phrase that fixes the reading of a character with two, as the HSK recipe speaks 行 háng', () => {
    // The rows above follow this: 行 xíng is spoken alone, 行 háng from 一行字.
    expect(PHOTO_PROMPT).toContain('for example tts:一行字 for 行 háng');
    const recipe = readFileSync('decks/chinese/hsk1-first-words.txt', 'utf8');
    expect(recipe).toContain('|行|háng|tts:一行字|');
    expect(recipe).toContain('|行|xíng|tts:行|');
  });
});

describe("the Guide's HSK recipe", () => {
  it("goal F7: says how Practice starts its cards, and doesn't promise directions Practice doesn't use", () => {
    const hsk = RECIPES.find((recipe) => recipe.path === 'decks/chinese/hsk1-first-words.txt')?.what ?? '';
    expect(hsk).not.toMatch(/directions study it/);
    expect(hsk).toContain('In Study settings, start each card from the Hanzi, the English or the Audio');
  });
});
