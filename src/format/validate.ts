// The checks every deck must pass (docs/deck-format.md, "Checks"). A deck-level problem stops the
// deck being read; an empty or repeated key only flags its card (Practice still studies the deck).
import { formatDirection, KEY_JOINER, SIDE_NAME_FORBIDDEN, SIDE_NAME_FORBIDDEN_START, studiedSides } from './settings';
import type { Card, Deck, Issue } from './types';

/** The sides that are studied: settings.sides without the tags side. */
export function studySides(deck: Deck): string[] {
  return studiedSides(deck.settings);
}

/** The card's key: the values of the key's sides, joined with " · " ("" when any one is empty). */
export function cardKey(deck: Deck, card: Card): string {
  const parts = deck.settings.key.map((side) => (card.values[side] ?? '').trim());
  return parts.some((part) => !part) ? '' : parts.join(KEY_JOINER);
}

/**
 * Every problem in a deck, the one side-name rule included. Deck-level issues carry `setting`;
 * card-level ones (an empty or repeated key) carry `card`, the 0-based card index. Lines are 0:
 * this sees the deck, not its file (parseDeck adds the lines).
 */
export function validateDeck(deck: Deck): Issue[] {
  const issues: Issue[] = [];
  const { settings } = deck;
  const sides = settings.sides;
  const deckIssue = (setting: Issue['setting'], message: string, flag?: true) =>
      issues.push({ line: 0, setting, message, ...(flag ? { flag } : {}) });

  if (!settings.deck.trim()) deckIssue('deck', 'The deck has no name.');
  if (sides.length === 0) deckIssue('sides', 'The deck names no sides.');
  const separator = deck.format === 'table' ? deck.table?.separator : undefined;
  const seenSides = new Set<string>();
  sides.forEach((side, index) => {
    if (!side.trim()) deckIssue('sides', `Side ${index + 1} has no name.`);
    else if (seenSides.has(side)) deckIssue('sides', `The side ${side} appears twice.`);
    else if (SIDE_NAME_FORBIDDEN.test(side) || SIDE_NAME_FORBIDDEN_START.test(side)) {
      deckIssue('sides', `The side name "${side}" can't hold : > , ; | or a tab or line break, or start with #, " or \\.`);
    } else if (separator && side.includes(separator)) {
      deckIssue('sides', `The side name "${side}" holds the deck's separator.`);
    }
    seenSides.add(side);
  });

  const studied = studiedSides(settings);
  if (settings.tags !== undefined && !sides.includes(settings.tags)) deckIssue('tags', `The tags side ${settings.tags} is not a side.`);
  if (settings.key.length === 0) deckIssue('key', 'The deck names no key side.');
  for (const side of settings.key) {
    if (side === settings.tags) deckIssue('key', `The key ${side} is the tags side; a key must be a studied side.`);
    else if (!studied.includes(side)) deckIssue('key', `The key ${side} is not a side.`);
  }

  // A direction's history is tied to its prompt and its first revealed side (council G9).
  const starts = new Set<string>();
  for (const direction of settings.directions) {
    const label = formatDirection(direction);
    for (const side of [direction.prompt, ...direction.reveal]) {
      if (!studied.includes(side)) deckIssue('directions', `The direction ${label} names ${side}, which is not a side.`);
    }
    const start = `${direction.prompt}>${direction.reveal[0] ?? ''}`;
    if (starts.has(start)) {
      deckIssue('directions', `Two directions start ${start}; a prompt side and the first side it reveals may lead only one direction.`, true);
    }
    starts.add(start);
  }

  const keyUsable = settings.key.length > 0 && settings.key.every((side) => studied.includes(side));
  if (keyUsable) {
    const firstCardWithKey = new Map<string, number>();
    deck.cards.forEach((card, index) => {
      const empty = settings.key.some((side) => !(card.values[side] ?? '').trim());
      if (empty) {
        issues.push({ line: 0, card: index, flag: true, message: `Card ${index + 1} has an empty key (${settings.key.join(', ')}).` });
        return;
      }
      const key = cardKey(deck, card);
      const first = firstCardWithKey.get(key);
      if (first !== undefined) {
        issues.push({ line: 0, card: index, flag: true, message: `Card ${index + 1} repeats the key "${key}" of card ${first + 1}.` });
      } else {
        firstCardWithKey.set(key, index);
      }
    });
  }
  return issues;
}
