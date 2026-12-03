// A deck's progress in the Library, shown only once the deck has history (start council goal 14):
// in the repo's log, or kept on this device; whether its review log would be shared with another
// deck's; how many cards' history no longer matches the deck; and, behind it, the log exported or
// imported as .tsv.
import { useEffect, useState, type ChangeEvent } from 'react';
import { exportLog, importProgress, loadReviewLogs, logCollisions, logPath, progressOf, refreshLogs, unmatchedHistory, type DeckProgressState } from '../../progress';
import { MAX_FILE_BYTES, repoName } from '../../github';
import type { LoadedDeck } from '../../store';
import { useAppData } from '../AppData';
import { downloadBlob } from '../download';
import { importNote, progressWords, repoLogNote, SPREADSHEET_NOTE } from './words';

interface Info extends DeckProgressState {
  unmatched: number;
}

async function readInfo(deck: LoadedDeck): Promise<Info> {
  const progress = await progressOf(deck);
  const events = (await loadReviewLogs([deck])).get(deck.id) ?? [];
  return { ...progress, unmatched: unmatchedHistory(deck.deck, events) };
}

/** The file name a deck's progress exports as: its log's name, "words.reviews.tsv". */
export function progressFileName(deckPath: string): string {
  return logPath(deckPath).split('/').pop() ?? 'progress.reviews.tsv';
}

/** A refusal's words: an Error's message (a DOMException from a store that refused included), else the value. */
const reasonOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export function DeckProgress({ deck }: { deck: LoadedDeck }) {
  const { decks } = useAppData();
  const [info, setInfo] = useState<Info | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const sharing = logCollisions(decks).get(deck.id);

  useEffect(() => {
    let live = true;
    // A store that fails (closed, refused, superseded) shows no line, as before any history.
    void readInfo(deck).then((next) => live && setInfo(next), () => undefined);
    return () => {
      live = false;
    };
  }, [deck, round]);

  const exportIt = async () => {
    try {
      // A ticked repo's log is read again first, so the file holds what the repo's log holds now;
      // offline or refused, exportLog's warning says the file isn't yet the one to commit (R20).
      await refreshLogs([deck]);
      const { text, warning } = await exportLog(deck.id);
      downloadBlob(progressFileName(deck.path), new Blob([text], { type: 'text/tab-separated-values;charset=utf-8' }));
      setNote(warning);
    } catch (error) {
      setNote(reasonOf(error));
    }
    setRound(round + 1);
  };

  const importIt = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    // Never read into memory past the most a log holds (Phase 2 Q&A R17, R19).
    if (file.size > MAX_FILE_BYTES) {
      setNote("This log is over 10 MB, the most this app reads, so it isn't read.");
      return;
    }
    try {
      const { added, problems } = await importProgress(deck, await file.text());
      setNote(importNote(`Imported ${added} ${added === 1 ? 'event' : 'events'}.`, problems));
    } catch (error) {
      // A store that refuses the write (full, or another tab's newer version) says so, never an unhandled rejection.
      setNote(reasonOf(error));
    }
    setRound(round + 1);
  };

  if (info === null || (info.inRepo === 0 && info.kept === 0 && info.problems.length === 0)) return null;
  // The file to commit in place of the repo's log only while this device's copy of it is current (R20).
  const where = !(info.mine && deck.repo)
    ? 'Keep it, or import it on another device.'
    : info.current
      ? `Commit it as ${logPath(deck.path)} in ${repoName(deck.repo)}${deck.repo.branch ? ` (branch ${deck.repo.branch})` : ''}, in place of the one there.`
      : "This device hasn't read the repo's latest log: Export reads it first, and says if it can't.";
  return (
    <details className="deck-progress" aria-label={`Progress: ${deck.deck.settings.deck}`}>
      <summary className="note">{progressWords(info)}</summary>
      {info.problems.length > 0 && <p className="note error">{repoLogNote(info.problems)}</p>}
      {sharing && <p className="note error">{`Shares its review log with ${sharing.join(', ')}: Review leaves both out until one is renamed.`}</p>}
      {info.unmatched > 0 && (
        <p className="note">{`History for ${info.unmatched} ${info.unmatched === 1 ? 'card' : 'cards'} no longer matches this deck: a key or a direction's sides were changed outside the editor.`}</p>
      )}
      <p className="note">{`Export gives this deck's log. ${where} ${SPREADSHEET_NOTE}`}</p>
      <span className="row">
        <button type="button" className="btn small" onClick={() => void exportIt()}>
          Export progress
        </button>
        <label className="btn small">
          Import progress
          <input type="file" accept=".tsv,text/tab-separated-values" className="visually-hidden" onChange={(event) => void importIt(event)} />
        </label>
      </span>
      {note !== null && (
        <p className="note" role="status">
          {note}
        </p>
      )}
    </details>
  );
}
