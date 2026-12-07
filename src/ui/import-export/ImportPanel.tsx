// Import (S32): choose a file, see what it holds, then study it on this device, or download it as a
// deck file to commit to a deck repo, the way to every device until Phase 7 commits for you (the Phase
// 3 start council's goal fit 2). Values are shown as plain text here; the study screen renders them.
import { useState, type ChangeEvent } from 'react';
import { IMPORT_EXTENSIONS, readImport, type ImportResult } from '../../convert';
import { count, type Issue } from '../../format';
import { useAppData } from '../AppData';
import { downloadBlob } from '../download';
import { href } from '../router';
import { EXPORT_OPTIONS, issuesOf } from './exportFormats';
import { localDeck, studyHere, type Replacing, type StudyOutcome } from './importActions';
import { IssueList } from './IssueList';

const PREVIEW_CARDS = 5;
// Cut on characters (code points), so an emoji or a rare character is never split in half.
const short = (text: string) => {
  const chars = [...text];
  return chars.length > 80 ? `${chars.slice(0, 79).join('')}…` : text;
};
/** What "Download for your repo" offers: Export's builders for the deck files the Library reads. */
const REPO_FORMATS = EXPORT_OPTIONS.filter((o) => ['table', 'blocks', 'csv', 'tsv'].includes(o.id));

export function ImportPanel() {
  const { reloadDecks } = useAppData();
  const [fileName, setFileName] = useState('');
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [studied, setStudied] = useState<StudyOutcome | null>(null);
  const [repoFormat, setRepoFormat] = useState(REPO_FORMATS[0]?.id ?? 'table');
  const [downloaded, setDownloaded] = useState<{ names: string[]; notes: Issue[] } | { errors: Issue[] } | null>(null);

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    // Cleared, so choosing the same name again (an edited file) fires `change` again.
    input.value = '';
    if (!file) return;
    setBusy(true);
    setFileName(file.name);
    setResult(null);
    setStudied(null);
    setDownloaded(null);
    setResult(await readImport(file));
    setBusy(false);
  }

  async function download() {
    const option = REPO_FORMATS.find((o) => o.id === repoFormat);
    if (!result?.ok || !option) return;
    setBusy(true);
    try {
      // Named as the import would be kept: "ch3.xlsx" downloads as "ch3.txt".
      const files = await option.build(result.decks.map((d) => localDeck(d, new Date())));
      for (const file of files) downloadBlob(file.name, file.blob);
      setDownloaded({ names: files.map((f) => f.name), notes: files.flatMap((f) => (f.warnings ?? []).map((w) => ({ line: 0, message: `${f.name}: ${w.message}` }))) });
    } catch (error) {
      // localDeck throws a RangeError for a name the device's rule refuses (Task 7a's fix round): say it as
      // a sentence, never in the code's words.
      setDownloaded({
        errors:
          error instanceof RangeError
            ? [{ line: 0, message: "This deck's name can't be kept on this device: its file name, made from its name, is too long or has a character the rule for a deck kept here refuses. Shorten its name in the file, then import it again." }]
            : issuesOf(error),
      });
    } finally {
      setBusy(false);
    }
  }

  // Replace passes back the `replacing` list the question gave (`studied.replacing`), so studyHere writes over
  // only the decks the learner was shown, as shown; a plain study passes nothing.
  async function study(replace?: readonly Replacing[]) {
    if (!result?.ok) return;
    setBusy(true);
    try {
      setStudied(await studyHere(result.decks, new Date(), replace));
    } finally {
      // The Library and Study show what the device holds now, whatever happened.
      await reloadDecks();
      setBusy(false);
    }
  }

  return (
    <div className="panel">
      <label>
        Choose a file
        <input type="file" accept={IMPORT_EXTENSIONS.join(',')} aria-describedby="import-hint" onChange={(e) => void choose(e)} disabled={busy} />
      </label>
      <p className="note" id="import-hint">{IMPORT_EXTENSIONS.join(', ')}: a deck file, a spreadsheet, or Anki's plain-text export.</p>
      {/* One region, mounted empty and filled, so a screen reader announces what it comes to say; a line per piece of news. */}
      <div role="status">
        {busy && <p className="note">Working…</p>}
        {!busy && studied?.kind === 'studied' && (
          <p className="note">
            On this device now: {studied.decks.map((d) => d.deck.settings.deck).join(', ')}.{' '}
            <a href={href(`/study?deck=${encodeURIComponent(studied.decks[0]?.id ?? '')}`)}>Study it</a>
          </p>
        )}
        {!busy && downloaded && 'names' in downloaded && (
          <p className="note">
            Downloaded {downloaded.names.join(', ')}. Commit it to your deck repo, in place of the file it came from if it came
            from one, then refresh the repo in the <a href={href('/library')}>Library</a>: every device that has the repo studies it.
          </p>
        )}
      </div>
      {result && !result.ok && (
        <>
          <p className="note error" role="alert">{fileName} can't be imported:</p>
          <IssueList issues={result.errors} label="Import errors" error />
        </>
      )}
      {result?.ok && (
        <>
          {result.decks.map(({ deck, warnings }, index) => (
            <article key={index} className="panel" aria-label={`Preview of ${deck.settings.deck}`}>
              <h4>{deck.settings.deck}</h4>
              <p>
                {count(deck.cards.length, 'card')} · sides: {deck.settings.sides.join(', ')} · key: {deck.settings.key.join(', ')}
              </p>
              <IssueList issues={warnings} label="Import warnings" />
              <table>
                <thead>
                  <tr>
                    {deck.settings.sides.map((side) => (
                      <th key={side}>{side}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {deck.cards.slice(0, PREVIEW_CARDS).map((card, i) => (
                    <tr key={i}>
                      {deck.settings.sides.map((side) => (
                        <td key={side}>{short(side === deck.settings.tags ? card.tags.join(' ') : (card.values[side] ?? ''))}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </article>
          ))}
          <div className="row">
            <button type="button" className="btn primary" onClick={() => void study()} disabled={busy}>
              Study on this device
            </button>
            <label>
              Deck file
              <select value={repoFormat} onChange={(e) => setRepoFormat(e.target.value)}>
                {REPO_FORMATS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className="btn" onClick={() => void download()} disabled={busy}>
              Download for your repo
            </button>
          </div>
          {downloaded && 'names' in downloaded && <IssueList issues={downloaded.notes} label="Download notes" />}
          {downloaded && 'errors' in downloaded && (
            <>
              <p className="note error" role="alert">Nothing was downloaded:</p>
              <IssueList issues={downloaded.errors} label="Download errors" error />
            </>
          )}
          {studied?.kind === 'exists' && (
            <>
              <p className="note error" role="alert">Already on this device, and replaced only if you say so; each card keeps its progress by its key:</p>
              <ul className="note" aria-label="Replacing">
                {studied.replacing.map((r, i) => (
                  <li key={`${i}:${r.from}:${r.name}`}>
                    {r.name} ({r.from}){r.notes.length > 0 ? `: ${r.notes.join('; ')}.` : '.'}
                    {r.from !== 'this device' && ' The Library reads it from its repo again at its next refresh: commit the edited file there first.'}
                  </li>
                ))}
              </ul>
              <button type="button" className="btn" onClick={() => void study(studied.replacing)} disabled={busy}>
                Replace on this device
              </button>
            </>
          )}
          {studied?.kind === 'refused' && (
            <>
              <p className="note error" role="alert">Nothing was kept on this device:</p>
              <IssueList issues={studied.errors} label="Study errors" error />
            </>
          )}
          {studied?.kind === 'failed' && <p className="note error" role="alert">{studied.message}</p>}
          {studied?.kind === 'studied' && <IssueList issues={studied.warnings} label="Study warnings" />}
        </>
      )}
    </div>
  );
}
