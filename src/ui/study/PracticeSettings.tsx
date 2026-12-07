// The study settings beside the card (folded above it on phones): decks, start side, sides in play,
// order, how much each tap shows, and which sides to type.
import { count, studySides } from '../../format';
import type { LoadedDeck, PracticeChoices } from '../../store';
import { decksMissingSide } from '../../study';

/** Practice's choices as the settings show them (the kept PracticeChoices), with the ticked decks named. */
export type StudyChoices = Omit<PracticeChoices, 'deckIds'> & {
  /** The ticked decks' ids. */
  deckIds: string[];
};

/** Every side name of these decks, in first-seen order. */
export function unionSides(decks: LoadedDeck[]): string[] {
  return [...new Set(decks.flatMap((loaded) => studySides(loaded.deck)))];
}

const toggle = (list: string[], item: string, on: boolean) => (on ? [...list, item] : list.filter((x) => x !== item));

/**
 * The study settings. In Review (`mode`), the decks are Review's own, and the start side, the sides
 * in play and the order are hidden: Review's queue sets them (start council goal 4).
 */
export function PracticeSettings({ mode = 'practice', decks, choices, onChange, onRestart }: { mode?: 'practice' | 'review'; decks: LoadedDeck[]; choices: StudyChoices; onChange(next: StudyChoices): void; onRestart(): void }) {
  const ticked = decks.filter((loaded) => choices.deckIds.includes(loaded.id));
  const sides = unionSides(ticked);
  const startValue = choices.start.kind === 'side' ? `side:${choices.start.side}` : choices.start.kind;
  const missing = choices.start.kind === 'side' ? decksMissingSide(ticked, choices.start.side) : [];
  const startLabel = choices.start.kind === 'random' ? 'random side' : choices.start.kind === 'first' ? 'first side' : `from ${choices.start.side}`;

  return (
    <details className="settings" open={typeof window !== 'undefined' && window.matchMedia?.('(min-width: 860px)').matches}>
      <summary>
        <span>Study settings</span>
        <span className="sum">{`${ticked.length} ${ticked.length === 1 ? 'deck' : 'decks'} · ${mode === 'review' ? 'due cards, then new' : `${startLabel} · ${choices.order === 'shuffle' ? 'shuffled' : 'in order'}`}`}</span>
      </summary>
      <div className="set-body">
        <fieldset>
          <legend>Decks</legend>
          {decks.map((loaded) => (
            <label className="opt" key={loaded.id}>
              <input type="checkbox" checked={choices.deckIds.includes(loaded.id)} onChange={(event) => onChange({ ...choices, deckIds: toggle(choices.deckIds, loaded.id, event.target.checked) })} />
              <span>
                {loaded.deck.settings.deck}
                <small>{`${count(loaded.deck.cards.length, 'card')} · ${studySides(loaded.deck).join(', ')}`}</small>
              </span>
            </label>
          ))}
        </fieldset>
        {mode === 'practice' && (
        <>
        <div>
          <label className="lbl" htmlFor="start-side">Start each card from</label>
          <select
            id="start-side"
            value={startValue}
            onChange={(event) => {
              const value = event.target.value;
              onChange({ ...choices, start: value === 'random' || value === 'first' ? { kind: value } : { kind: 'side', side: value.slice(5) } });
            }}
          >
            <option value="random">A random side of each card</option>
            <option value="first">Each deck's first side</option>
            {sides.map((side) => (
              <option key={side} value={`side:${side}`}>{side}</option>
            ))}
          </select>
          {missing.length > 0 && choices.start.kind === 'side' && (
            <p className="note">{`${missing.map((loaded) => loaded.deck.settings.deck).join(', ')} ${missing.length === 1 ? 'has' : 'have'} no ${choices.start.side} side, so ${missing.length === 1 ? 'its' : 'their'} cards start from the first side.`}</p>
          )}
        </div>
        <fieldset>
          <legend>Sides in play</legend>
          <div className="chips">
            {sides.map((side) => (
              <label key={side}>
                <input type="checkbox" checked={!choices.hidden.includes(side)} onChange={(event) => onChange({ ...choices, hidden: toggle(choices.hidden, side, !event.target.checked) })} />
                <span>{side}</span>
              </label>
            ))}
          </div>
          <p className="note">Untick a side to leave it out, for example Pinyin to make Hanzi harder.</p>
        </fieldset>
        <fieldset>
          <legend>Order</legend>
          <label className="opt">
            <input type="radio" name="order" checked={choices.order === 'shuffle'} onChange={() => onChange({ ...choices, order: 'shuffle' })} />
            <span>Shuffle the cards</span>
          </label>
          <label className="opt">
            <input type="radio" name="order" checked={choices.order === 'deck'} onChange={() => onChange({ ...choices, order: 'deck' })} />
            <span>Deck order</span>
          </label>
        </fieldset>
        </>
        )}
        <fieldset>
          <legend>Each tap shows</legend>
          <label className="opt">
            <input type="radio" name="reveal" checked={choices.reveal === 'one'} onChange={() => onChange({ ...choices, reveal: 'one' })} />
            <span>The next side</span>
          </label>
          <label className="opt">
            <input type="radio" name="reveal" checked={choices.reveal === 'all'} onChange={() => onChange({ ...choices, reveal: 'all' })} />
            <span>All the other sides</span>
          </label>
        </fieldset>
        <fieldset>
          <legend>Type these sides</legend>
          <div className="chips">
            {sides.map((side) => (
              <label key={side}>
                <input type="checkbox" aria-label={`Type ${side}`} checked={choices.typed.includes(side)} onChange={(event) => onChange({ ...choices, typed: toggle(choices.typed, side, event.target.checked) })} />
                <span>{side}</span>
              </label>
            ))}
          </div>
          <p className="note">Only short text is typed; audio, diagrams, steps and code stay flip-only. Tone numbers become marks: cha2 is chá.</p>
        </fieldset>
        <button type="button" className="btn primary" onClick={onRestart}>Start a new session</button>
      </div>
    </details>
  );
}
