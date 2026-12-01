// Study: Practice, the spike's free mode (Phase 2 adds Review beside it).
import { useEffect, useState } from 'react';
import { useAppData } from '../AppData';
import { href, useRoute } from '../router';
import { getPracticeChoices, savePracticeChoices, type LoadedDeck, type PracticeChoices } from '../../store';
import { notify } from '../notices';
import { typeable, type Grade } from '../../study';
import { CardView, PRACTICE_GRADES } from './CardView';
import { PracticeSettings, unionSides, type StudyChoices } from './PracticeSettings';
import { usePractice } from './usePractice';

interface SessionProps {
  decks: LoadedDeck[];
  choices: StudyChoices;
  autoplay: boolean;
  allowOnlineVoices: boolean | null;
  onOnlineVoices?(allow: boolean): void;
}

function PracticeSession({ decks, choices, autoplay, allowOnlineVoices, onOnlineVoices }: SessionProps) {
  const { state, item, reveal, answer, restart } = usePractice(decks, choices);
  const [interacted, setInteracted] = useState(false);
  const deck = item && decks.find((loaded) => loaded.id === item.deckId);
  const card = item ? deck?.deck.cards[item.cardIndex] : undefined;
  const typedSides = item && card ? item.reveal.filter((side) => choices.typed.includes(side) && typeable(card.values[side] ?? '')) : [];

  const doReveal = (all: boolean) => {
    setInteracted(true);
    reveal(all || choices.reveal === 'all');
  };
  const doAnswer = (grade: Grade) => {
    setInteracted(true);
    answer(grade);
  };

  // Keys: Space or Enter shows the next side; 1 is Again, 2 is Got it. Not while typing in a field.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest('input, select, textarea, summary') || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === ' ' || event.key === 'Enter') {
        if (target?.closest('button, a')) return;
        event.preventDefault();
        if (typedSides.length === 0) doReveal(false);
      } else if (PRACTICE_GRADES[Number(event.key) - 1]) {
        doAnswer(PRACTICE_GRADES[Number(event.key) - 1].grade);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (state.queue.length === 0) {
    return (
      <div className="card done">
        <h2>No cards to study</h2>
        <p className="note">
          Tick a deck, or turn a side back on, in Study settings. Decks come from the <a href={href('/library')}>Library</a>; the{' '}
          <a href={href('/guide')}>Guide</a> has four to try.
        </p>
      </div>
    );
  }
  const remaining = Math.max(0, state.queue.length - state.index);
  return (
    <div className="stage">
      <div className="progress">
        <span>{item ? `Card ${state.index + 1} · ${remaining} left` : 'Done'}</span>
        <span>{`${state.firstTry} first try · ${state.agains} again`}</span>
      </div>
      <div className="meter" aria-hidden="true">
        <i style={{ width: `${(100 * state.index) / state.queue.length}%` }} />
      </div>
      {item && deck && card ? (
        <CardView
          key={state.index}
          item={item}
          deck={deck}
          card={card}
          revealed={state.revealed}
          typedSides={typedSides}
          autoplay={autoplay && interacted}
          allowOnlineVoices={allowOnlineVoices}
          onOnlineVoices={onOnlineVoices}
          again={state.againIds.includes(`${item.deckId}␟${item.cardIndex}`)}
          grades={PRACTICE_GRADES}
          onReveal={doReveal}
          onGrade={doAnswer}
        />
      ) : (
        <div className="card done">
          <h2>Session done</h2>
          <p>{`${state.firstTry} of ${state.cards} cards on the first try; ${state.agains} Again ${state.agains === 1 ? 'tap' : 'taps'}.`}</p>
          <div className="row">
            <button type="button" className="btn primary" onClick={restart}>Study these again</button>
          </div>
        </div>
      )}
    </div>
  );
}

const FIRST_CHOICES: PracticeChoices = { deckIds: null, start: { kind: 'random' }, hidden: [], order: 'shuffle', reveal: 'one', typed: [] };

/**
 * Practice with its study settings; a new address (Guide's "Study this") starts it afresh, with that
 * deck alone. With no deck in the address it opens on the last choices made there, kept on the
 * device (goal F2).
 */
function Practice({ only }: { only: string | null }) {
  const { decks, settings, setSettings, ready } = useAppData();
  // deckIds null: until a deck is ticked or unticked, the deck the address names, or all.
  const [choices, setChoices] = useState<PracticeChoices>(FIRST_CHOICES);
  const [kept, setKept] = useState(only !== null);
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (only !== null) return;
    let cancelled = false;
    // Storage refused: the banner says so, and Practice starts from the usual choices.
    const done = (saved: PracticeChoices | null) => {
      if (cancelled) return;
      if (saved) setChoices({ ...FIRST_CHOICES, ...saved });
      setKept(true);
    };
    getPracticeChoices().then(done, () => done(null));
    return () => {
      cancelled = true;
    };
  }, [only]);
  // Choices that no longer fit drop out quietly (standards M2): a ticked deck that is no longer on
  // the device (every deck when none of the ticked ones is left), and a start side no ticked deck has.
  const here = choices.deckIds?.filter((id) => decks.some((loaded) => loaded.id === id));
  const allGone = here !== undefined && here.length === 0 && (choices.deckIds?.length ?? 0) > 0;
  const deckIds = here && !allGone ? here : only ? [only] : decks.map((loaded) => loaded.id);
  const ticked = decks.filter((loaded) => deckIds.includes(loaded.id));
  // A start side no ticked deck has: each deck's first side, as buildPractice does for a deck without it.
  const start = choices.start.kind === 'side' && !unionSides(ticked).includes(choices.start.side) ? { kind: 'first' as const } : choices.start;
  const full: StudyChoices = { ...choices, deckIds, start };
  const change = (next: StudyChoices) => {
    const sameDecks = next.deckIds.length === deckIds.length && next.deckIds.every((id) => deckIds.includes(id));
    const changed = { ...next, deckIds: sameDecks && (choices.deckIds === null || allGone) ? null : next.deckIds };
    setChoices(changed);
    // Kept for the next visit with no deck in the address; a visit an address opened changes only
    // itself (standards M3).
    if (only === null) void savePracticeChoices(changed).catch(() => notify('storage-failed'));
  };

  // A deck the address names that is here already (a bundled one) studies before the store answers.
  if (!kept || (!ready && !(only && decks.some((loaded) => loaded.id === only)))) return <p className="note">Loading decks…</p>;
  const sessionKey = JSON.stringify([full, round, ticked.map((loaded) => `${loaded.id}@${loaded.sha ?? loaded.fetchedAt}`)]);
  return (
    <section className="study">
      <h2 className="visually-hidden">Practice</h2>
      <PracticeSettings decks={decks} choices={full} onChange={change} onRestart={() => setRound(round + 1)} />
      <PracticeSession
        key={sessionKey}
        decks={ticked}
        choices={full}
        autoplay={settings.autoplay}
        allowOnlineVoices={settings.allowOnlineVoices}
        // Not until the stored settings are read, as on the Settings page: an answer saved before
        // then would write the defaults over them, and be lost when they arrive (standards M1).
        onOnlineVoices={ready ? (allow) => void setSettings({ ...settings, allowOnlineVoices: allow }) : undefined}
      />
    </section>
  );
}

export function StudyPage() {
  const only = useRoute().params.get('deck');
  return <Practice key={only ?? ''} only={only} />;
}
