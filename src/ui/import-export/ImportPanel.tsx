// Import (S32): choose a file, see what it holds, then study it on this device, or download it as a
// deck file to commit to a deck repo, the way to every device until Phase 7 commits for you (the Phase
// 3 start council's goal fit 2). Values are shown as plain text here; the study screen renders them.
import { useState, type ChangeEvent } from 'react';
import { IMPORT_EXTENSIONS, readImport, type ImportedDeck, type ImportResult } from '../../convert';
import { count, type Issue } from '../../format';
import { useAppData } from '../AppData';
import { isLocalName, localDeckId, repoName } from '../../github';
import { getDeck, type LoadedDeck } from '../../store';
import { downloadBlob } from '../download';
import { href } from '../router';
import { MAX_DECK_BYTES } from '../library/refresh';
import { EXPORT_OPTIONS, issuesOf } from './exportFormats';
import { badName, exportedFrom, localDeck, numberedNote, studyHere, type RepoMatch, type Replacing, type StudyOutcome } from './importActions';
import { IssueList } from './IssueList';

const PREVIEW_CARDS = 5;
// Cut on characters (code points), so an emoji or a rare character is never split in half. Only what can
// be shown is spread: 80 code points are at most 160 code units, however long the value (the end council's
// reliability 1).
const short = (text: string) => {
  const chars = [...text.slice(0, 160)];
  return chars.length > 80 || text.length > 160 ? `${chars.slice(0, 79).join('')}…` : text;
};
/** What "Download for your repo" offers: Export's builders for the deck files the Library reads. */
const REPO_FORMATS = EXPORT_OPTIONS.filter((o) => ['table', 'blocks', 'csv', 'tsv'].includes(o.id));
const FORMAT_OF_EXTENSION: Record<string, string> = { txt: 'table', md: 'blocks', csv: 'csv', tsv: 'tsv' };
const extensionOf = (name: string) => /\.([^./]+)$/.exec(name)?.[1]?.toLowerCase() ?? '';
const baseName = (path: string) => path.slice(path.lastIndexOf('/') + 1);
/** The name a browser gives a second download of the same file. */
const secondCopy = (name: string) => name.replace(/(\.[^.]+)$/, ' (1)$1');
/** Where a repo deck is, as a line says it. */
const placeOf = (deck: LoadedDeck) => (deck.repo ? `${deck.path} in ${repoName(deck.repo)}${deck.repo.branch ? ` (branch ${deck.repo.branch})` : ''}` : deck.path);

/**
 * What to commit, and where. A deck saved in the format of the repo file it came from, under that file's
 * name, replaces it, progress and all; any other name or format is a new deck (Task 8a's review, S-I1).
 * A browser that has the file already saves the next download as "name (1).ext", which the Library
 * never reads as the deck, so the line says to commit the exact name.
 */
function commitLine(files: string[], matches: (LoadedDeck | undefined)[]): string {
  const one = files.length === 1;
  const replaced = (name: string, match: LoadedDeck | undefined) => match !== undefined && baseName(match.path) === name;
  const first = matches[0];
  let where: string;
  if (one && first && replaced(files[0] ?? '', first)) where = `Commit it as ${placeOf(first)}, in place of the one there.`;
  else if (one && first) where = `Commit it to your deck repo: it is not ${placeOf(first)}, so committed it is a new deck, its progress not carried.`;
  else {
    const places = files.flatMap((name, i) => {
      const match = matches[i];
      if (!match) return [];
      return replaced(name, match) ? [`${name} goes in place of ${placeOf(match)}.`] : [`${name} is not ${placeOf(match)}, so committed it is a new deck, its progress not carried.`];
    });
    where = [`Commit ${one ? 'it' : 'each'} to your deck repo.`, ...places].join(' ');
  }
  return `${where} Use exactly ${one ? 'that name' : 'those names'}: a browser that downloaded ${one ? 'it' : 'one'} before may save it as ${files.map(secondCopy).join(', ')}; rename ${one ? 'it' : 'that one'} before committing.`;
}

/**
 * What this device keeps beside a download, as the status says it (the end council's reliability 3 and
 * goal fit 8): a copy kept by "Study on this device" stays a second deck once the download is committed
 * and refreshed, its progress its own; a repo deck replaced here holds the file's cards only until the
 * next refresh reads the repo's file over it. Read when the download is made, so a Replace after the
 * file was chosen counts. A store that can't be read says nothing.
 */
async function keptHere(decks: readonly ImportedDeck[], matches: readonly (LoadedDeck | undefined)[]): Promise<string[]> {
  try {
    const lines: string[] = [];
    for (const [i, d] of decks.entries()) {
      const copy = isLocalName(d.suggestedPath) ? await getDeck(localDeckId(d.suggestedPath)) : undefined;
      if (copy) {
        lines.push(
          `This device also keeps ${copy.deck.settings.deck} as ${copy.path}, apart from the repo: once the repo's deck is in the Library, export this copy's progress there, commit it beside the deck, and remove the copy in the Library, or Review deals both.`,
        );
      }
      const match = matches[i];
      const held = match ? await getDeck(match.id) : undefined;
      if (held?.repo && held.sha === null) {
        lines.push(`This device's ${held.deck.settings.deck} holds this file's cards only until the Library's next refresh, which reads the repo's file over it: commit this one first.`);
      }
    }
    return lines;
  } catch {
    return [];
  }
}

export function ImportPanel() {
  const { reloadDecks } = useAppData();
  const [fileName, setFileName] = useState('');
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [studied, setStudied] = useState<StudyOutcome | null>(null);
  const [repoFormat, setRepoFormat] = useState(REPO_FORMATS[0]?.id ?? 'table');
  const [downloaded, setDownloaded] = useState<{ names: string[]; commit: string; notes: Issue[]; large: boolean } | { errors: Issue[] } | null>(null);
  // The repo deck each imported deck is the edit of, if any (importActions' exportedFrom): what a download is named after.
  const [matches, setMatches] = useState<(LoadedDeck | undefined)[]>([]);
  // For each deck that ties between repo decks, or was found through a copy's number, the sentence a download
  // notes (the wave's review, P-F5; wave 4a's re-review, N1).
  const [matchNotes, setMatchNotes] = useState<Issue[]>([]);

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
    setMatches([]);
    setMatchNotes([]);
    const read = await readImport(file);
    // A store that can't be read finds no repo deck: the download is then named as the import would be kept.
    const found: RepoMatch[] = read.ok ? await exportedFrom(read.decks).catch(() => read.decks.map(() => ({}))) : [];
    const decks = found.map((m) => m.deck);
    // The format of the file the first deck replaces, so the choice starts at the one that keeps its progress.
    const own = FORMAT_OF_EXTENSION[extensionOf(decks.find((m) => m)?.path ?? '')];
    if (own && REPO_FORMATS.some((o) => o.id === own)) setRepoFormat(own);
    setMatches(decks);
    setMatchNotes(found.flatMap((m) => [m.tie, m.copy].filter((note): note is Issue => note !== undefined)));
    setResult(read);
    setBusy(false);
  }

  async function download() {
    const option = REPO_FORMATS.find((o) => o.id === repoFormat);
    if (!result?.ok || !option) return;
    // A name the device's rule refuses is said before anything is built, by the sentence Study uses.
    const refused = result.decks.filter((d) => !isLocalName(d.suggestedPath));
    if (refused.length > 0) {
      setDownloaded({ errors: refused.map(badName) });
      return;
    }
    setBusy(true);
    try {
      // A deck found in a repo is named after that file ("Chapter 3.txt", "ch3.csv"), so committed in its
      // place it is the same deck; any other as the import would be kept: "ch3.xlsx" downloads as "ch3.txt".
      const decks = result.decks.map((d, i) => {
        const kept = localDeck(d, new Date());
        const match = matches[i];
        return match ? { ...kept, path: baseName(match.path) } : kept;
      });
      const files = await option.build(decks);
      for (const file of files) downloadBlob(file.name, file.blob);
      const names = files.map((f) => f.name);
      setDownloaded({
        names,
        large: files.some((f) => f.blob.size > MAX_DECK_BYTES),
        commit: [commitLine(names, matches), ...(await keptHere(result.decks, matches))].join(' '),
        notes: [...matchNotes, ...files.flatMap((f) => (f.warnings ?? []).map((w) => ({ line: 0, message: `${f.name}: ${w.message}` })))],
      });
    } catch (error) {
      setDownloaded({ errors: issuesOf(error) });
    } finally {
      setBusy(false);
    }
  }

  // Why the choice of format matters, for each deck that came from a repo file in another format.
  const mismatch = matches.flatMap((m) => (m && FORMAT_OF_EXTENSION[extensionOf(m.path)] !== repoFormat ? [m] : []));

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
            Downloaded {downloaded.names.join(', ')}. {downloaded.commit} Then refresh the repo in the <a href={href('/library')}>Library</a>
            {downloaded.large ? ', which skips a deck file over 2 MB: see the notes below.' : ': every device that has the repo studies it.'}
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
              <select value={repoFormat} onChange={(e) => setRepoFormat(e.target.value)} aria-describedby="repo-format-hint">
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
          <p className="note" id="repo-format-hint">
            The Library reads each of these. Choose the format of the file it replaces.
            {mismatch.map((m) => ` ${m.path} is a .${extensionOf(m.path)} file: another format won't replace it: committed, it is a new deck, and its progress isn't carried over.`).join('')}
          </p>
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
                    {r.numbered && ` ${numberedNote(r.held)}`}
                    {r.held.repo && ' The Library reads it from its repo again at its next refresh: commit the edited file there first.'}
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
