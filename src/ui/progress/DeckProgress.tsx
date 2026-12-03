// A deck's progress in the Library, shown only once the deck has history (start council goal 14):
// in the repo's log, or kept on this device; whether its review log would be shared with another
// deck's; how many cards' history no longer matches the deck; and, behind it, the log exported or
// imported as .tsv.
import { useContext, useEffect, useRef, useState, useSyncExternalStore, type ChangeEvent } from 'react';
import { exportLog, importProgress, logCollisions, logPath, markUnchecked, readTime, refreshLogs, subscribeUnchecked, uncheckedDecks } from '../../progress';
import { MAX_FILE_BYTES, repoName } from '../../github';
import type { LoadedDeck } from '../../store';
import { useAppData } from '../AppData';
import { downloadBlob } from '../download';
import { reasonOf } from '../reason';
import { ProgressReadsContext, readInfo, sharedRead, type Info } from './reads';
import { importNote, progressWords, repoLogNote, SPREADSHEET_NOTE } from './words';

/** The file name a deck's progress exports as: its log's name, "words.reviews.tsv". */
export function progressFileName(deckPath: string): string {
  return logPath(deckPath).split('/').pop() ?? 'progress.reviews.tsv';
}

/**
 * Where the export goes. For a repo ticked mine, always when this device last read the repo's log, or
 * that it never has; and the file to commit in place of the repo's log only while the copy is current
 * and the last Export didn't fail to reach GitHub (R20; Task 14's review, standards I1, spec I1).
 */
function whereItGoes(deck: LoadedDeck, info: Info, unchecked: boolean): string {
  if (!(info.mine && deck.repo)) return 'Keep it, or import it on another device.';
  if (info.readAt === null) return "This device hasn't read the repo's latest log: Export reads it first, and says if it can't.";
  const read = `This device last read the repo's log ${readTime(info.readAt)}.`;
  if (!info.current) return `${read} It has changed since: Export reads it again first, and says if it can't.`;
  if (unchecked) return `${read} Export couldn't reach GitHub to check it since, so the file may leave out reviews committed there after that: replace the repo's log with it only if none were.`;
  return `${read} Commit it as ${logPath(deck.path)} in ${repoName(deck.repo)}${deck.repo.branch ? ` (branch ${deck.repo.branch})` : ''}, in place of the one there.`;
}

export function DeckProgress({ deck }: { deck: LoadedDeck }) {
  const { decks } = useAppData();
  const [info, setInfo] = useState<Info | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  // The decks whose last Export couldn't reach GitHub to check their log, by id, kept outside the page, so a
  // reload of the decks (an offline Refresh among them) keeps the mark until refreshLogs checks the log (N1).
  const unchecked = useSyncExternalStore(subscribeUnchecked, uncheckedDecks, uncheckedDecks);
  const sharing = logCollisions(decks).get(deck.id);
  // The Library's reads for this load, shared by the deck's rows (standards M1); the round this row last read at.
  const reads = useContext(ProgressReadsContext);
  const readRound = useRef(round);

  useEffect(() => {
    let live = true;
    // An Export or Import in this row reads the deck again, and that read becomes the load's; otherwise
    // the load's read, shared by the deck's rows.
    const own = reads === null || round !== readRound.current;
    const read = own ? readInfo(deck) : sharedRead(reads, deck);
    if (own) reads?.set(deck, read);
    readRound.current = round;
    // A store that fails (closed, refused, superseded) shows no line, as before any history.
    void read.then((next) => live && setInfo(next), () => undefined);
    return () => {
      live = false;
    };
  }, [deck, round, reads]);

  const exportIt = async () => {
    try {
      // A ticked repo's log is read again first, so the file holds what the repo's log holds now. When
      // the log has changed and couldn't be read, exportLog's warning says the file isn't yet the one to
      // commit; when GitHub couldn't be reached at all, the copy is as last read, and that is said, with
      // when (R20; Task 14's review, standards I1).
      const missed = (await refreshLogs([deck])).includes(deck.id);
      const { text, readAt, warning } = await exportLog(deck.id);
      downloadBlob(progressFileName(deck.path), new Blob([text], { type: 'text/tab-separated-values;charset=utf-8' }));
      const unverified = missed && warning === null ? readAt : null;
      // Checked, refreshLogs has cleared the mark itself.
      if (unverified !== null) markUnchecked(deck.id);
      setNote(
        warning ??
          (unverified === null
            ? null
            : `Couldn't reach GitHub to check ${logPath(deck.path)} (last read ${readTime(unverified)}), so this file may leave out reviews committed there since. Replace the repo's log with it only if none were; else refresh the repo, then export again.`),
      );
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
  const where = whereItGoes(deck, info, unchecked.has(deck.id));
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
