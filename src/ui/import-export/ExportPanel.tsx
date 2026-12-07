// Export: any deck, or several, in any format; one file per deck (Phase 4's .apkg: one for all).
// downloadBlob is Phase 2's (src/ui/download.ts). The decks are useAppData's, whole, so the files
// hold the ticked decks as they are when Export is pressed. Laid out as Import is (Task 7b's fix
// round): the repo's classes, the hint tied to its select, the status mounted empty and filled.
import { useState } from 'react';
import type { Issue } from '../../format';
import { repoName } from '../../github';
import { useAppData } from '../AppData';
import { downloadBlob } from '../download';
import { EXPORT_OPTIONS, issuesOf } from './exportFormats';
import { IssueList } from './IssueList';

export function ExportPanel() {
  const { decks } = useAppData();
  const [chosen, setChosen] = useState<string[]>([]);
  const [formatId, setFormatId] = useState(EXPORT_OPTIONS[0]?.id ?? '');
  const [saved, setSaved] = useState<string[]>([]);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [notes, setNotes] = useState<Issue[]>([]);
  const [busy, setBusy] = useState(false);
  const option = EXPORT_OPTIONS.find((o) => o.id === formatId);
  // The ticked decks in the list's order, so files come out in the order the decks are listed; a deck
  // removed meanwhile drops out.
  const picked = decks.filter((d) => chosen.includes(d.id));

  function toggle(id: string) {
    setChosen((ids) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]));
  }

  async function run() {
    if (!option || picked.length === 0) return;
    setBusy(true);
    setSaved([]);
    setIssues([]);
    setNotes([]);
    try {
      const files = await option.build(picked);
      for (const file of files) downloadBlob(file.name, file.blob);
      setSaved(files.map((f) => f.name));
      setNotes(files.flatMap((f) => (f.warnings ?? []).map((w) => ({ line: 0, message: `${f.name}: ${w.message}` }))));
    } catch (error) {
      setIssues(issuesOf(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="panel">
      <fieldset>
        <legend>Decks</legend>
        {decks.length === 0 && <p className="note">No decks on this device yet.</p>}
        {decks.map((d) => (
          <label className="opt" key={d.id}>
            <input type="checkbox" checked={chosen.includes(d.id)} onChange={() => toggle(d.id)} />
            <span>
              {d.deck.settings.deck} <small>({d.repo ? repoName(d.repo) : 'this device'})</small>
            </span>
          </label>
        ))}
      </fieldset>
      <label>
        Format
        <select value={formatId} onChange={(e) => setFormatId(e.target.value)} aria-describedby="export-hint">
          {EXPORT_OPTIONS.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      <p className="note" id="export-hint">
        {option?.hint ?? ''}
      </p>
      <div>
        <button type="button" className="btn primary" onClick={() => void run()} disabled={busy || picked.length === 0}>
          Export
        </button>
      </div>
      {/* Mounted empty and filled, so a screen reader announces what it comes to say. */}
      <p className="note" role="status">
        {busy && 'Working…'}
        {!busy && saved.length > 0 && `Downloaded ${saved.join(', ')}.`}
      </p>
      {issues.length > 0 && <p className="note error" role="alert">Nothing was exported:</p>}
      <IssueList issues={issues} label="Export errors" error />
      <IssueList issues={notes} label="Export notes" />
    </div>
  );
}
