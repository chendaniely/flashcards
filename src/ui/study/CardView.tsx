// One card on the desk: its prompt side, the sides revealed so far, typed answers, and the grades.
import { useLayoutEffect, useState } from 'react';
import type { Card } from '../../format';
import { SideValue } from '../../render';
import type { LoadedDeck } from '../../store';
import { checkTyped, type Grade, type StudyItem, type Suggestion } from '../../study';

export interface CardViewProps {
  item: StudyItem;
  deck: LoadedDeck;
  card: Card;
  /** How many of item.reveal are showing. */
  revealed: number;
  /** The reveal sides to type before they show (already only typeable values). */
  typedSides: string[];
  autoplay: boolean;
  /** Settings' "Allow online voices": null until Play has asked. */
  allowOnlineVoices: boolean | null;
  /** Keeps the answer when a tts: side's Play asks whether to allow online voices; absent, Play doesn't ask. */
  onOnlineVoices?(allow: boolean): void;
  /** Shown in the corner when the card is back after an Again. */
  again: boolean;
  /** The grade buttons, in key order (1, 2, …): PRACTICE_GRADES or REVIEW_GRADES. */
  grades: GradeButton[];
  onReveal(all: boolean): void;
  onGrade(grade: Grade, typed?: Record<string, string>): void;
}

export interface GradeButton {
  grade: Grade;
  label: string;
}

/** Practice's two answers, as in the spike (council G15): Again brings the card back; Got it moves on. */
export const PRACTICE_GRADES: GradeButton[] = [
  { grade: 'again', label: 'Again' },
  { grade: 'good', label: 'Got it' },
];

/** Review's four grades, on keys 1 to 4. */
export const REVIEW_GRADES: GradeButton[] = [
  { grade: 'again', label: 'Again' },
  { grade: 'hard', label: 'Hard' },
  { grade: 'good', label: 'Good' },
  { grade: 'easy', label: 'Easy' },
];

const RANK: Record<Suggestion, number> = { again: 0, hard: 1, good: 2 };
const SAID: Record<Suggestion, string> = { good: 'Right', hard: 'Close', again: 'Not this time' };

interface SideProps extends Pick<CardViewProps, 'deck' | 'autoplay' | 'allowOnlineVoices' | 'onOnlineVoices'> {
  name: string;
  value: string;
  prompt: boolean;
}

function Side({ name, value, deck, prompt, autoplay, allowOnlineVoices, onOnlineVoices }: SideProps) {
  return (
    <div className={`side ${prompt ? 'prompt' : 'rest'}`}>
      <div className="name">{name}</div>
      <SideValue value={value} deck={deck} autoplay={autoplay} allowOnlineVoices={allowOnlineVoices} onOnlineVoices={onOnlineVoices} />
    </div>
  );
}

/** The button a typed answer's suggestion marks: its own grade, or Got it for Hard when there's no Hard. */
function suggestedGrade(suggestion: Suggestion | null, grades: GradeButton[]): Grade | null {
  if (!suggestion) return null;
  if (grades.some((button) => button.grade === suggestion)) return suggestion;
  return suggestion === 'again' ? 'again' : 'good';
}

export function CardView({ item, deck, card, revealed, typedSides, autoplay, allowOnlineVoices, onOnlineVoices, again, grades, onReveal, onGrade }: CardViewProps) {
  const voices = { autoplay, allowOnlineVoices, onOnlineVoices };
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState<Record<string, { suggestion: Suggestion; shown: string }> | null>(null);
  const waitingForTyping = typedSides.length > 0 && checked === null;
  const shownSides = waitingForTyping ? [] : item.reveal.slice(0, revealed);
  const left = item.reveal.length - shownSides.length;
  const suggestion = checked
    ? Object.values(checked).reduce<Suggestion>((lowest, result) => (RANK[result.suggestion] < RANK[lowest] ? result.suggestion : lowest), 'good')
    : null;
  const suggested = suggestedGrade(suggestion, grades);

  const check = () => {
    const results = Object.fromEntries(typedSides.map((side) => [side, checkTyped(typed[side] ?? '', card.values[side] ?? '')]));
    setChecked(results);
    onReveal(true);
  };
  /** A grade with the typed answers, as each was read: the same from a button or a key (start council goal 10). */
  const gradeWith = (grade: Grade) => onGrade(grade, checked ? Object.fromEntries(Object.entries(checked).map(([side, result]) => [side, result.shown])) : undefined);

  // Keys, for Practice and Review alike: Space or Enter shows the next side; 1, 2, … grade, in the
  // buttons' order. Not while typing in a field, and not a held key (Phase 1 Task 19's fix). Bound as
  // the card is drawn (a layout effect), so a key pressed the moment it shows is never lost.
  useLayoutEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest('input, select, textarea, summary') || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === ' ' || event.key === 'Enter') {
        if (target?.closest('button, a')) return;
        event.preventDefault();
        if (!waitingForTyping) onReveal(false);
        return;
      }
      const button = /^[1-9]$/.test(event.key) ? grades[Number(event.key) - 1] : undefined;
      if (button) gradeWith(button.grade);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <>
      <article
        className="card"
        tabIndex={0}
        aria-live="polite"
        aria-label={`Card from ${deck.deck.settings.deck}`}
        onClick={(event) => {
          if ((event.target as Element).closest('button, a, input, audio, summary')) return;
          if (!waitingForTyping) onReveal(false);
        }}
      >
        <div className="deckname">
          <span>{deck.deck.settings.deck}</span>
          <span>{again ? 'Again' : ''}</span>
        </div>
        <Side name={item.prompt} value={card.values[item.prompt] ?? ''} deck={deck} prompt {...voices} />
        {waitingForTyping && (
          <form
            className="typed"
            onSubmit={(event) => {
              event.preventDefault();
              check();
            }}
          >
            {typedSides.map((side, index) => (
              <label key={side} className="lbl">
                {`Type the ${side}`}
                <input type="text" autoComplete="off" autoCapitalize="off" spellCheck={false} autoFocus={index === 0} value={typed[side] ?? ''} onChange={(event) => setTyped({ ...typed, [side]: event.target.value })} />
              </label>
            ))}
            <button type="submit" className="btn primary">Check</button>
          </form>
        )}
        {shownSides.map((side) => (
          <div key={side}>
            <Side name={side} value={card.values[side] ?? ''} deck={deck} prompt={false} {...voices} />
            {checked?.[side] && (
              <p className={`result ${checked[side].suggestion}`}>{`${SAID[checked[side].suggestion]}: you typed ${checked[side].shown}`}</p>
            )}
          </div>
        ))}
        <div className="next-hint">
          {waitingForTyping ? 'Type your answer, then Check.' : left === 0 ? 'Every side is showing. How did it go?' : `Tap to show ${item.reveal[shownSides.length]}${left > 1 ? ` (${left - 1} more after it)` : ''}`}
        </div>
      </article>
      <div className="row reveal">
        <button type="button" className="btn primary" disabled={waitingForTyping || left === 0} onClick={() => onReveal(false)}>
          Show next<kbd>Space</kbd>
        </button>
        <button type="button" className="btn" disabled={waitingForTyping || left === 0} onClick={() => onReveal(true)}>
          Show all
        </button>
      </div>
      <div className="grades" role="group" aria-label="Grade this card" style={{ gridTemplateColumns: `repeat(${grades.length}, 1fr)` }}>
        {grades.map(({ grade, label }, index) => (
          <button
            key={grade}
            type="button"
            className={`btn ${grade}${suggested === grade ? ' suggested' : ''}`}
            aria-describedby={suggested === grade ? 'suggested-grade' : undefined}
            onClick={() => gradeWith(grade)}
          >
            {label}
            <kbd>{index + 1}</kbd>
          </button>
        ))}
      </div>
      {suggested && (
        <p className="note" id="suggested-grade">{`Suggested: ${grades.find((button) => button.grade === suggested)?.label}. Any answer is yours to choose.`}</p>
      )}
    </>
  );
}
