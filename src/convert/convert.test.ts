// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { parseDeck } from '../format';
import { convertDeck } from './convert';
import { content, SAMPLE_NAME, sampleDeck } from './test-decks';

describe('convertDeck', () => {
  it('turns a table deck into blocks and back into the same deck (S30)', () => {
    const deck = sampleDeck();
    const blocks = convertDeck(deck, 'blocks');
    expect(blocks.ok).toBe(true);
    if (!blocks.ok) return;
    expect(blocks.deck.format).toBe('blocks');
    const fromBlocks = parseDeck(blocks.text, `${SAMPLE_NAME}.md`);
    expect(fromBlocks.ok && content(fromBlocks.deck)).toEqual(content(deck));
    const table = convertDeck(blocks.deck, 'table');
    expect(table.ok).toBe(true);
    if (!table.ok) return;
    expect(table.deck.format).toBe('table');
    expect(content(table.deck)).toEqual(content(deck));
    const reread = parseDeck(table.text, `${SAMPLE_NAME}.txt`);
    expect(reread.ok && content(reread.deck)).toEqual(content(deck));
  });

  it('gives a deck that came from blocks the new-table layout', () => {
    const blocks = convertDeck(sampleDeck(), 'blocks');
    const table = blocks.ok ? convertDeck(blocks.deck, 'table') : blocks;
    expect(table.ok && table.deck.table).toEqual({ separator: '|', html: false, headerLines: true });
  });

  it('keeps a --- line and a "Side:" line inside a value, which the blocks writer escapes', () => {
    const tricky = structuredClone(sampleDeck());
    const second = tricky.cards[1];
    if (!second) throw new Error('the sample has three cards');
    second.values.Example = 'before\n---\nEnglish: after';
    const blocks = convertDeck(tricky, 'blocks');
    expect(blocks.ok).toBe(true);
    if (!blocks.ok) return;
    expect(blocks.text).toContain('\\---\n\\English: after');
    const reread = parseDeck(blocks.text, 'tricky.md');
    expect(reread.ok && content(reread.deck)).toEqual(content(tricky));
  });

  it("keeps a plain spreadsheet's deck name in a file named otherwise, and stays plain where the name comes back (the Phase 3 start council, reliability 8)", () => {
    const plain = parseDeck('English,Hanzi\nhello,你好\n', 'Vocab List.csv');
    if (!plain.ok) throw new Error('the plain sheet reads');
    const renamed = convertDeck(plain.deck, 'table', { fileName: 'vocab-list.csv' });
    expect(renamed.ok && renamed.text.startsWith('#separator:Comma\n')).toBe(true);
    const back = renamed.ok ? parseDeck(renamed.text, 'vocab-list.csv') : null;
    expect(back?.ok && back.deck.settings.deck).toBe('Vocab List');
    const same = convertDeck(plain.deck, 'table', { fileName: 'Vocab List.csv' });
    expect(same.ok && same.text).toBe('English,Hanzi\nhello,你好\n');
  });
});
