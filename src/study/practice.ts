// Practice: the spike's free mode. Pure, and it writes nothing: no schedule, no log (D4).
import { cardKey, studySides } from '../format';
import type { LoadedDeck } from '../store';
import type { PracticeOptions, StudyItem } from './types';

function shuffle<T>(items: T[], rand: () => number): T[] {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

/**
 * One study item per card of the ticked decks, flagged decks included (Practice needs no keys). Each card starts from the side the options name
 * (a random one, the first, or a named side; a card without the named side starts from its first),
 * among the sides in play that have a value, and reveals the others in deck order.
 */
export function buildPractice(decks: LoadedDeck[], opts: PracticeOptions, rand: () => number): StudyItem[] {
  const items: StudyItem[] = [];
  for (const loaded of decks) {
    const inPlay = studySides(loaded.deck).filter((side) => !opts.hidden.includes(side));
    for (const [cardIndex, card] of loaded.deck.cards.entries()) {
      const sides = inPlay.filter((side) => card.values[side]?.trim());
      if (sides.length === 0) continue;
      let prompt = sides[0];
      if (opts.start.kind === 'random') prompt = sides[Math.floor(rand() * sides.length)];
      else if (opts.start.kind === 'side' && sides.includes(opts.start.side)) prompt = opts.start.side;
      items.push({ deckId: loaded.id, cardIndex, key: cardKey(loaded.deck, card), prompt, reveal: sides.filter((side) => side !== prompt) });
    }
  }
  return opts.order === 'shuffle' ? shuffle(items, rand) : items;
}

/** Again: the card comes back three cards later (a copy goes in at index + 4, or at the end). */
export function requeueAgain(queue: StudyItem[], index: number): StudyItem[] {
  const next = [...queue];
  next.splice(Math.min(index + 4, next.length), 0, { ...queue[index] });
  return next;
}

/** The ticked decks that have no side of this name, so the settings can say they start elsewhere. */
export function decksMissingSide(decks: LoadedDeck[], side: string): LoadedDeck[] {
  return decks.filter((loaded) => !studySides(loaded.deck).includes(side));
}
