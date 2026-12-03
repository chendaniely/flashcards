// Review: the cards due today across Review's decks, then new ones up to the daily limit, each
// direction scheduled on its own by FSRS. Above the card, what Review leaves out and why; below it,
// where the progress is: kept on this device, or in the repo's log (start council goal 1).
import { useState } from 'react';
import type { DeckPlace, LogEvent } from '../../progress';
import type { LoadedDeck, Settings } from '../../store';
import { reviewable } from '../../study';
import { href } from '../router';
import { REVIEW_GRADES } from './CardView';
import type { StudyChoices } from './PracticeSettings';
import { SessionShell } from './SessionShell';
import { useReview, type KeptState } from './useReview';

/**
 * Where the progress of Review's decks is. Never "saved" while it is only on this device (goal 1), and
 * never "nothing kept" of the device, which may hold another deck's reviews (Task 13's review, spec I2).
 */
function ProgressBar({ kept }: { kept: KeptState }) {
  const status =
    kept.kept > 0
      ? `${kept.kept} ${kept.kept === 1 ? 'review' : 'reviews'} kept on this device.`
      : kept.inRepo
        ? "In the repo's log."
        : 'Nothing from these decks is kept on this device yet.';
  return (
    <div className="progressbar" role="region" aria-label="Progress">
      <span role="status">{status}</span>
      {kept.mine && (
        <span className="note">
          Export them from the <a href={href('/library')}>Library</a> to save them to the repo.
        </span>
      )}
      {kept.others && (
        <span className="note">
          Export from the <a href={href('/library')}>Library</a> to keep a copy.
        </span>
      )}
    </div>
  );
}

/**
 * `decks` are Review's decks, whole; `all` every deck on the device, for the logs two decks would
 * share. `takeLogs` hands over the device's logs Study read as Review opened, once, for the first
 * queue (useReview). `onOnlineVoices` keeps Play's answer about online voices; Study passes it only
 * once the stored settings are read (phase 1 Q&A item 1).
 */
export function ReviewSession({ decks, all, choices, settings, takeLogs, onOnlineVoices }: { decks: LoadedDeck[]; all: DeckPlace[]; choices: Pick<StudyChoices, 'reveal' | 'typed'>; settings: Settings; takeLogs?(): Map<string, LogEvent[]> | null; onOnlineVoices?(allow: boolean): void }) {
  const [plan] = useState(() => reviewable(decks, all));
  const { review, kept, item, grade, reveal } = useReview(plan.decks, settings, takeLogs);
  const notes = [...plan.notes, ...kept.unreadable];
  const leftOut = notes.length > 0 && (
    <ul className="note left-out" aria-label="Left out of Review">
      {notes.map((note) => <li key={note}>{note}</li>)}
    </ul>
  );
  if (review.loading) return <p className="note">Working out today's review…</p>;
  if (review.failed !== null) return <p className="note error" role="alert">{review.failed}</p>;
  if (review.queue.length === 0) {
    return (
      <div className="stage">
        {leftOut}
        <div className="card done">
          <h2>Nothing to review today</h2>
          <p className="note">No card in Review's decks is due, and today's new cards are done. Practice studies any card without changing the schedule.</p>
        </div>
        <ProgressBar kept={kept} />
      </div>
    );
  }
  return (
    <SessionShell
      decks={plan.decks}
      choices={choices}
      item={item}
      index={review.index}
      length={review.queue.length}
      revealed={review.revealed}
      tally={`${review.graded} reviewed`}
      again={false}
      grades={REVIEW_GRADES}
      autoplay={settings.autoplay}
      allowOnlineVoices={settings.allowOnlineVoices}
      onOnlineVoices={onOnlineVoices}
      onReveal={reveal}
      onGrade={grade}
      above={leftOut}
      problem={review.problem}
      status={review.waiting ? "Still keeping your grade on this device. The next card shows once it's kept." : null}
      done={
        <div className="card done">
          <h2>Review done</h2>
          <p>{`${review.graded} ${review.graded === 1 ? 'review' : 'reviews'} this session.`}</p>
        </div>
      }
      below={<ProgressBar kept={kept} />}
    />
  );
}
