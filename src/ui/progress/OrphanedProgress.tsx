// The Library's list of progress the device holds for decks it no longer has (removed, or gone
// from GitHub), each with Export, so no review is lost unseen (council R8).
import { useEffect, useState } from 'react';
import { deckPathOf } from '../../github';
import { exportLog, MAX_LEFT_BEHIND, orphanedProgress } from '../../progress';
import { useAppData } from '../AppData';
import { downloadBlob } from '../download';
import { reasonOf } from '../reason';
import { progressFileName } from './DeckProgress';
import { reviews } from './words';

export function OrphanedProgress() {
  const { decks, ready } = useAppData();
  const [orphans, setOrphans] = useState<{ deckId: string; reviews: number }[]>([]);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    // Not before the device's decks are read: until then every deck with progress would count as gone,
    // and each one's history would be read for nothing (final review, standards M1).
    if (!ready) return;
    let live = true;
    // A store that fails lists nothing, as with nothing left behind (listing run R8).
    void orphanedProgress(decks).then((found) => live && setOrphans(found), () => undefined);
    return () => {
      live = false;
    };
  }, [decks, ready]);

  const exportIt = async (deckId: string) => {
    try {
      const { text, warning } = await exportLog(deckId);
      downloadBlob(progressFileName(deckPathOf(deckId)), new Blob([text], { type: 'text/tab-separated-values;charset=utf-8' }));
      setNote(warning); // a ticked repo's log this device hasn't read lately (R20)
    } catch (error) {
      setNote(reasonOf(error));
    }
  };

  if (orphans.length === 0) return null;
  return (
    <article className="panel repo" aria-label="Progress for decks no longer here">
      <h3>Progress for decks no longer here</h3>
      <p className="note">These decks were removed or renamed, but their reviews are still on this device. Export them to keep them.</p>
      {orphans.length === MAX_LEFT_BEHIND && (
        <p className="note">{`At most ${MAX_LEFT_BEHIND.toLocaleString('en')} are listed here: Export progress in Settings saves every deck's.`}</p>
      )}
      <ul>
        {orphans.map(({ deckId, reviews: count }) => (
          <li key={deckId}>
            <code>{deckId}</code>
            <span className="note">{` · ${reviews(count)}`}</span>{' '}
            <button type="button" className="btn small" aria-label={`Export progress for ${deckId}`} onClick={() => void exportIt(deckId)}>
              Export progress
            </button>
          </li>
        ))}
      </ul>
      {note !== null && (
        <p className="note error" role="status">
          {note}
        </p>
      )}
    </article>
  );
}
