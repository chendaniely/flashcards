// @vitest-environment node
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { writeAnkiText } from './anki-text';
import { checkDeck, sampleDeck } from './test-decks';

// `make anki-check` sets ANKI_TEXT_OUT, and this writes the two files scripts/anki_check.py then
// imports with Anki's own code: the check deck, whose sides are Anki's Basic fields, and the HSK
// sample, with four sides and tags (the Phase 3 start council's goal fit 11). Without it, the test
// only checks they carry the app's headers and read back here whole.
it('writes the Anki-text files for make anki-check, when asked', () => {
  const check = writeAnkiText(checkDeck());
  const hsk = writeAnkiText(sampleDeck());
  expect([check.warnings, hsk.warnings]).toEqual([[], []]);
  expect(check.text).toContain('#key:Front\n#tts:zh-CN\n#directions:Front>Back; Back>Front\n');
  // The check deck again, with a deck name and a tag that are HTML: Anki must keep them as text
  // (the Task 5b standards review, I1).
  const hostileDeck = structuredClone(checkDeck());
  hostileDeck.settings.deck = '<img src=x onerror=alert(1)> check';
  const first = hostileDeck.cards[0];
  if (first) first.tags = ['<b>x</b>'];
  const hostile = writeAnkiText(hostileDeck);
  expect(hostile.warnings).toEqual([]);
  expect(hostile.text).not.toContain('<img');
  expect(hostile.text).not.toContain('<b>');
  const dir = process.env.ANKI_TEXT_OUT;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'flashcards-check.txt'), check.text);
  writeFileSync(join(dir, 'flashcards-hsk.txt'), hsk.text);
  writeFileSync(join(dir, 'flashcards-hostile.txt'), hostile.text);
});
