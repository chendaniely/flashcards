// Study: Review, scheduled by FSRS from the review log (Phase 2), and Practice, the spike's free mode.
import { useCallback, useEffect, useRef, useState } from 'react';
import { loadReviewLogs, type LogEvent } from '../../progress';
import { useAppData } from '../AppData';
import { href, useRoute } from '../router';
import {
  getPracticeChoices,
  getReviewChoices,
  getStudyMode,
  savePracticeChoices,
  saveReviewChoices,
  saveStudyMode,
  type LoadedDeck,
  type PracticeChoices,
  type ReviewChoices,
  type StudyMode,
} from '../../store';
import { notify } from '../notices';
import { reviewChoicesFor, reviewDeckIds } from '../../study';
import { PRACTICE_GRADES } from './CardView';
import { PracticeSettings, unionSides, type StudyChoices } from './PracticeSettings';
import { ReviewSession } from './ReviewSession';
import { SessionShell } from './SessionShell';
import { itemId, usePractice } from './usePractice';

interface SessionProps {
  decks: LoadedDeck[];
  choices: StudyChoices;
  autoplay: boolean;
  allowOnlineVoices: boolean | null;
  onOnlineVoices?(allow: boolean): void;
}

function PracticeSession({ decks, choices, autoplay, allowOnlineVoices, onOnlineVoices }: SessionProps) {
  const { state, item, reveal, answer, restart } = usePractice(decks, choices);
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
  return (
    <SessionShell
      decks={decks}
      choices={choices}
      item={item}
      index={state.index}
      length={state.queue.length}
      revealed={state.revealed}
      tally={`${state.firstTry} first try · ${state.agains} again`}
      again={item ? state.againIds.includes(itemId(item)) : false}
      grades={PRACTICE_GRADES}
      autoplay={autoplay}
      allowOnlineVoices={allowOnlineVoices}
      onOnlineVoices={onOnlineVoices}
      onReveal={reveal}
      onGrade={(grade) => answer(grade)}
      done={
        <div className="card done">
          <h2>Session done</h2>
          <p>{`${state.firstTry} of ${state.cards} cards on the first try; ${state.agains} Again ${state.agains === 1 ? 'tap' : 'taps'}.`}</p>
          <div className="row">
            <button type="button" className="btn primary" onClick={restart}>Study these again</button>
          </div>
        </div>
      }
    />
  );
}

/** Review or Practice: two links that keep the rest of the address (a deck it names). */
function ModeSwitch({ mode, params }: { mode: StudyMode; params: URLSearchParams }) {
  const to = (target: StudyMode) => {
    const next = new URLSearchParams(params);
    next.set('mode', target);
    return href(`/study?${next.toString()}`);
  };
  return (
    <nav className="modes" aria-label="Study mode">
      <a href={to('review')} aria-current={mode === 'review' ? 'page' : undefined}>Review</a>
      <a href={to('practice')} aria-current={mode === 'practice' ? 'page' : undefined}>Practice</a>
    </nav>
  );
}

const FIRST_CHOICES: PracticeChoices = { deckIds: null, start: { kind: 'random' }, hidden: [], order: 'shuffle', reveal: 'one', typed: [] };

/**
 * Practice with its study settings; a new address (Guide's "Study this") starts it afresh, with that
 * deck alone. With no deck in the address it opens on the last choices made there, kept on the
 * device (goal F2).
 */
function Practice({ only, params }: { only: string | null; params: URLSearchParams }) {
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
      <div className="session">
        <ModeSwitch mode="practice" params={params} />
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
      </div>
    </section>
  );
}

/** The decks with any review in the logs Review read for them (start council goal 4); none when they couldn't be read. */
function withHistory(logs: Map<string, LogEvent[]> | null): Set<string> {
  return new Set([...(logs ?? [])].filter(([, events]) => events.some((e) => e.event === 'review')).map(([id]) => id));
}

/**
 * Review with its study settings. Its decks are its own, kept apart from Practice's (start council
 * goal 4): every deck with history and every deck ticked for Review, less those unticked; before any
 * choice and any history, every deck from a repo or a paste, and this app's recipe decks only when
 * no other deck is on the device (goal 5). How much each tap shows and the sides typed are
 * Practice's, read and kept with its choices. An address naming a deck reviews that deck alone and
 * keeps nothing.
 */
function Review({ only, params }: { only: string | null; params: URLSearchParams }) {
  const { decks, settings, setSettings, ready } = useAppData();
  const [practice, setPractice] = useState<PracticeChoices | null>(null);
  const [kept, setKept] = useState<ReviewChoices | null>(null);
  const [history, setHistory] = useState<Set<string> | null>(null);
  // A visit an address opened changes only itself (standards M3): its ticks live here.
  const [visit, setVisit] = useState<string[] | null>(only === null ? null : [only]);
  const [round, setRound] = useState(0);
  // The device's logs as Review opened, read once (Task 13's review, standards M4): they pick Review's
  // decks (history), then build the first session's queue, which takes them. Only the first read is
  // offered, and only once, so a later session, after grades kept since, reads its own.
  const opening = useRef<Map<string, LogEvent[]> | null>(null);
  const opened = useRef(false);
  const takeLogs = useCallback(() => {
    const logs = opening.current;
    opening.current = null;
    return logs;
  }, []);
  useEffect(() => {
    if (!ready) return;
    let live = true;
    // Storage refused: the banner says so, and Review starts from no history and no kept choices.
    void Promise.all([
      getPracticeChoices().catch(() => null),
      getReviewChoices().catch(() => null),
      loadReviewLogs(decks).catch(() => null),
    ]).then(([practiceKept, reviewKept, logs]) => {
      if (!live) return;
      if (!opened.current) {
        opened.current = true;
        opening.current = logs;
      }
      setPractice({ ...FIRST_CHOICES, ...practiceKept });
      setKept(reviewKept);
      setHistory(withHistory(logs));
    });
    return () => {
      live = false;
    };
  }, [ready, decks]);

  if (practice === null || history === null) return <p className="note">Loading decks…</p>;
  const ids = visit ?? reviewDeckIds(decks, history, kept);
  const ticked = decks.filter((loaded) => ids.includes(loaded.id));
  const full: StudyChoices = { ...practice, deckIds: ticked.map((loaded) => loaded.id) };
  const change = (next: StudyChoices) => {
    if (next.reveal !== practice.reveal || next.typed.join('\n') !== practice.typed.join('\n')) {
      const shared = { ...practice, reveal: next.reveal, typed: next.typed };
      setPractice(shared);
      if (only === null) void savePracticeChoices(shared).catch(() => notify('storage-failed'));
    }
    if (next.deckIds.join('\n') === full.deckIds.join('\n')) return;
    if (visit !== null) {
      setVisit(next.deckIds);
      return;
    }
    const own = reviewChoicesFor(next.deckIds, decks);
    setKept(own);
    void saveReviewChoices(own).catch(() => notify('storage-failed'));
  };
  // Only what Review's queue reads restarts it: never Play's online-voices answer.
  const sessionKey = JSON.stringify([
    full.deckIds,
    round,
    ticked.map((loaded) => `${loaded.id}@${loaded.sha ?? loaded.fetchedAt}`),
    practice.reveal,
    practice.typed,
    settings.newPerDay,
    settings.retention,
  ]);
  return (
    <section className="study">
      <h2 className="visually-hidden">Review</h2>
      <PracticeSettings mode="review" decks={decks} choices={full} onChange={change} onRestart={() => setRound(round + 1)} />
      <div className="session">
        <ModeSwitch mode="review" params={params} />
        <ReviewSession
          key={sessionKey}
          decks={ticked}
          all={decks}
          choices={full}
          settings={settings}
          takeLogs={takeLogs}
          // Not until the stored settings are read (standards M1), as Practice does.
          onOnlineVoices={ready ? (allow) => void setSettings({ ...settings, allowOnlineVoices: allow }) : undefined}
        />
      </div>
    </section>
  );
}

/**
 * The mode the address names, else the one chosen last on this device, Practice before any (start
 * council goal 9). A mode the address names is kept for next time, unless the address also names a
 * deck (the Guide's Study this, which opens Practice and keeps nothing). Null while it's read.
 */
function useStudyMode(named: StudyMode | null, keep: boolean): StudyMode | null {
  const [last, setLast] = useState<StudyMode | null>(null);
  useEffect(() => {
    if (named !== null) {
      if (keep) void saveStudyMode(named).catch(() => notify('storage-failed'));
      return;
    }
    let live = true;
    getStudyMode().then(
      (mode) => live && setLast(mode ?? 'practice'),
      () => live && setLast('practice'),
    );
    return () => {
      live = false;
    };
  }, [named, keep]);
  return named ?? last;
}

export function StudyPage() {
  const { params } = useRoute();
  const only = params.get('deck');
  const asked = params.get('mode');
  const named = asked === 'review' || asked === 'practice' ? asked : only !== null ? 'practice' : null;
  const mode = useStudyMode(named, only === null);
  if (mode === null) return <p className="note">Loading decks…</p>;
  return mode === 'review' ? <Review key={`review:${only ?? ''}`} only={only} params={params} /> : <Practice key={`practice:${only ?? ''}`} only={only} params={params} />;
}
