// A deck's progress in the Library, folded (start council goal 14): once the deck has history, in the
// repo's log, or kept on this device; whether its review log would be shared with another deck's; how
// many cards' history no longer matches the deck; and, behind it, the log exported or imported as
// .tsv. A deck with no history on this device has Import alone, so another device's log can come in
// (the Phase 2 end council's goal fit 3).
import { useContext, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { exportLog, importProgress, logCollisions, logPath, readTime, refreshLogs } from '../../progress';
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
 * Where the export goes. For a repo ticked mine: that this device never read the repo's log; or when it
 * last read a copy the repo's log has changed since; or when it last checked a copy and that it couldn't
 * reach GitHub to check it since; or, only while the copy is current, when it last checked it and the
 * file to commit in place of the repo's log (R20; Task 14's review, standards I1, spec I1, and
 * re-review N1 and N3). The reason is the one refreshLogs keeps on the device, so a reload of the decks
 * or of the app never loses it; `unchecked`, this row's last Export's refresh named the deck as not
 * checked, says so too while the store couldn't keep the mark (the wave 4a standards review's I1). The
 * file is named only while progressOf says current, whatever else the record holds (its M4).
 */
function whereItGoes(deck: LoadedDeck, info: Info, unchecked: boolean): string {
  if (!(info.mine && deck.repo)) return 'Keep it, or import it on another device.';
  if (info.readAt === null) return "This device hasn't read the repo's latest log: Export reads it first, and says if it can't.";
  if (info.stale === 'changed') return `This device last read the repo's log ${readTime(info.readAt)}. It has changed since: Export reads it again first, and says if it can't.`;
  const checked = readTime(info.checkedAt ?? info.readAt);
  if (unchecked || !info.current) {
    return `This device last checked the repo's log ${checked}, and couldn't reach GitHub to check it since: the file may leave out reviews committed there after that, so replace the repo's log with it only if none were.`;
  }
  // The exact name: a browser that has the file already saves the next download as "words.reviews (1).tsv",
  // which the app never reads as the log (the Phase 2 end council's goal fit 4).
  const renamed = progressFileName(deck.path).replace(/\.tsv$/, ' (1).tsv');
  return `This device last checked the repo's log ${checked}. Commit it as ${logPath(deck.path)} in ${repoName(deck.repo)}${deck.repo.branch ? ` (branch ${deck.repo.branch})` : ''}, in place of the one there. Use exactly that name: a browser that downloaded it before may save it as ${renamed}.`;
}

export function DeckProgress({ deck }: { deck: LoadedDeck }) {
  const { decks } = useAppData();
  const [info, setInfo] = useState<Info | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  // The deck, as loaded, whose Export's refresh named it as not checked: its line says so even when the
  // store couldn't keep the mark (the wave 4a standards review's I1). A reload of the decks makes a new
  // deck object, and the line follows the stored record again, which a later check may have cleared.
  const [uncheckedFor, setUncheckedFor] = useState<LoadedDeck | null>(null);
  const unchecked = uncheckedFor === deck;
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
      // A ticked repo's log is read again first, so the file holds what the repo's log holds now. When it
      // has changed and couldn't be read, or GitHub couldn't be reached to check it, refreshLogs keeps why
      // on the device, and exportLog's warning says so, with when (R20; Task 14's review, standards I1).
      // Its answer goes along too, so a store that couldn't keep the mark still gets the warning (the wave
      // 4a standards review's I1).
      const missed = (await refreshLogs([deck])).unchecked.includes(deck.id);
      setUncheckedFor(missed ? deck : null);
      const { text, warning } = await exportLog(deck.id, { unchecked: missed });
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

  // A store that fails (closed, refused, superseded) shows no line.
  if (info === null) return null;
  // A deck with no history on this device still has a line, folded, with Import alone: a second device
  // takes the deck's log there (the Phase 2 end council's goal fit 3). One <details> either way, so an
  // import that gives the deck history leaves it open.
  const history = info.inRepo > 0 || info.kept > 0 || info.problems.length > 0;
  return (
    <details className="deck-progress" aria-label={`Progress: ${deck.deck.settings.deck}`}>
      <summary className="note">{history ? progressWords(info) : 'No progress on this device yet.'}</summary>
      {history ? (
        <>
          {info.problems.length > 0 && <p className="note error">{repoLogNote(info.problems)}</p>}
          {sharing && <p className="note error">{`Shares its review log with ${sharing.join(', ')}: Review leaves both out until one is renamed.`}</p>}
          {info.unmatched > 0 && (
            <p className="note">{`History for ${info.unmatched} ${info.unmatched === 1 ? 'card' : 'cards'} no longer matches this deck: a key or a direction's sides were changed outside the editor.`}</p>
          )}
          <p className="note">{`Export gives this deck's log. ${whereItGoes(deck, info, unchecked)} ${SPREADSHEET_NOTE}`}</p>
        </>
      ) : (
        <p className="note">{`Import brings in this deck's log, ${progressFileName(deck.path)}, exported on another device.`}</p>
      )}
      <span className="row">
        {history && (
          <button type="button" className="btn small" onClick={() => void exportIt()}>
            Export progress
          </button>
        )}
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
