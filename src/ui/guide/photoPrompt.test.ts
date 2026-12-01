// G13: the photo prompt's header, with a row as the AI would write it, is a deck the app reads,
// keyed on Hanzi and Pinyin, with the HSK recipe's three directions.
import { describe, expect, it } from 'vitest';
import { parseDeck } from '../../format';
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
});
