// One session's frame, for Practice and Review alike (start council goal 10): the progress line and
// meter, the card (its keys are CardView's), autoplay waiting for the first tap, and what shows when
// the session is done. Each mode passes its own counts, grades and done panel; Review adds the list
// of what it leaves out above the card, and its Progress region below.
import { useState, type ReactNode } from 'react';
import type { LoadedDeck } from '../../store';
import { typeable, type Grade, type StudyItem } from '../../study';
import { CardView, type GradeButton } from './CardView';
import type { StudyChoices } from './PracticeSettings';

/** The card a grade was given for, as it was drawn: its place in the queue, and the item itself. */
export interface ShownCard {
  index: number;
  item: StudyItem;
}

export interface SessionShellProps {
  /** The ticked decks, whole. */
  decks: LoadedDeck[];
  choices: Pick<StudyChoices, 'reveal' | 'typed'>;
  item: StudyItem | undefined;
  index: number;
  length: number;
  /** How many of the item's reveal sides are showing. */
  revealed: number;
  /** The progress line's right-hand end: "2 first try · 1 again", "3 reviewed". */
  tally: string;
  again: boolean;
  grades: GradeButton[];
  autoplay: boolean;
  allowOnlineVoices: boolean | null;
  onOnlineVoices?(allow: boolean): void;
  onReveal(all: boolean): void;
  /** `shown`: the card the grade was given for, so a mode can drop a grade meant for a card it has moved past (Review). */
  onGrade(grade: Grade, typed: Record<string, string> | undefined, shown: ShownCard): void;
  /** Above the progress line (Review: what it leaves out, and why). */
  above?: ReactNode;
  /** Under the progress line: why the last grade wasn't kept (Review). */
  problem?: string | null;
  /** Under the progress line: what the session is still doing, such as keeping a grade (Review). */
  status?: string | null;
  /** Shown in the card's place once the queue is done. */
  done: ReactNode;
  /** Below the card (Review's Progress region). */
  below?: ReactNode;
}

export function SessionShell(props: SessionShellProps) {
  const { decks, choices, item, index, length, revealed, tally, again, grades, onReveal, onGrade } = props;
  // Autoplay waits for the first tap or key, so a phone's first card doesn't speak unasked.
  const [interacted, setInteracted] = useState(false);
  const deck = item && decks.find((loaded) => loaded.id === item.deckId);
  const card = item && deck ? deck.deck.cards[item.cardIndex] : undefined;
  const typedSides = item && card ? item.reveal.filter((side) => choices.typed.includes(side) && typeable(card.values[side] ?? '')) : [];
  const remaining = Math.max(0, length - index);
  return (
    <div className="stage">
      {props.above}
      <div className="progress">
        <span>{item ? `Card ${index + 1} · ${remaining} left` : 'Done'}</span>
        <span>{tally}</span>
      </div>
      <div className="meter" aria-hidden="true">
        <i style={{ width: `${length === 0 ? 0 : (100 * index) / length}%` }} />
      </div>
      {props.problem && <p className="note error" role="alert">{props.problem}</p>}
      {props.status && <p className="note" role="status">{props.status}</p>}
      {item && deck && card ? (
        <CardView
          key={index}
          item={item}
          deck={deck}
          card={card}
          revealed={revealed}
          typedSides={typedSides}
          autoplay={props.autoplay && interacted}
          allowOnlineVoices={props.allowOnlineVoices}
          onOnlineVoices={props.onOnlineVoices}
          again={again}
          grades={grades}
          onReveal={(all) => {
            setInteracted(true);
            onReveal(all || choices.reveal === 'all');
          }}
          onGrade={(grade, typed) => {
            setInteracted(true);
            onGrade(grade, typed, { index, item });
          }}
        />
      ) : (
        props.done
      )}
      {props.below}
    </div>
  );
}
