// Settings: each change is saved at once, on this device only; how much the app keeps here; and
// every deck's progress exported or imported in one file.
import { useEffect, useState, type ChangeEvent } from 'react';
import { exportAllProgress, importAllProgress, MAX_PROGRESS_FILE_BYTES } from '../../progress';
import type { Settings } from '../../store';
import { useAppData } from '../AppData';
import { downloadBlob } from '../download';
import { importNote, SPREADSHEET_NOTE } from '../progress/words';

/** "12.3 MB", or "2.1 GB" from 1 GB up. */
function size(bytes: number): string {
  return bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${(bytes / 1e6).toFixed(1)} MB`;
}

/** How much the app keeps on this device, and how much the browser allows it, when the browser says (end council reliability 6). */
function StorageUse() {
  const [use, setUse] = useState<{ usage: number; quota: number } | null>(null);
  useEffect(() => {
    let live = true;
    if (typeof globalThis.navigator?.storage?.estimate !== 'function') return;
    navigator.storage.estimate().then(
      ({ usage, quota }) => {
        if (live && usage !== undefined && quota !== undefined) setUse({ usage, quota });
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, []);
  if (use === null) return null;
  return (
    <p className="note">
      {`The app keeps ${size(use.usage)} on this device, of about ${size(use.quota)} the browser allows it. Decks, pictures and sounds, and reviews all count.`}
    </p>
  );
}

/** A refusal's words: an Error's message (a DOMException from a store that refused included), else the value. */
const reasonOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** Every deck's progress in one file, out and in (start council reliability 4). */
function ProgressFile() {
  const [note, setNote] = useState<string | null>(null);
  const exportAll = async () => {
    try {
      const text = await exportAllProgress();
      if (text === '') {
        setNote('No progress on this device yet.');
        return;
      }
      downloadBlob(`flashcards-progress-${new Date().toISOString().slice(0, 10)}.tsv`, new Blob([text], { type: 'text/tab-separated-values;charset=utf-8' }));
      setNote(null);
    } catch (error) {
      setNote(reasonOf(error)); // a store that refused the read: said, never an unhandled rejection
    }
  };
  const importAll = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    // Never read into memory past the most a progress file holds (Phase 2 Q&A R19).
    if (file.size > MAX_PROGRESS_FILE_BYTES) {
      setNote("This progress file is over 50 MB, the most this app reads, so it isn't read.");
      return;
    }
    try {
      const { added, decks, problems } = await importAllProgress(await file.text());
      setNote(importNote(`Imported ${added} ${added === 1 ? 'event' : 'events'} for ${decks} ${decks === 1 ? 'deck' : 'decks'}.`, problems));
    } catch (error) {
      setNote(reasonOf(error)); // a store that refused the write: said, never an unhandled rejection
    }
  };
  return (
    <>
      <h3>Progress on this device</h3>
      <p className="note">
        {`Until sign-in comes, your reviews are kept on this device, and a phone may clear what a site keeps after days unused. Export progress saves every deck's reviews in one file, for a backup or another device; Import progress reads one back, adding only what this device doesn't have. ${SPREADSHEET_NOTE}`}
      </p>
      <span className="row">
        <button type="button" className="btn small" onClick={() => void exportAll()}>
          Export progress
        </button>
        <label className="btn small">
          Import progress
          <input type="file" accept=".tsv,text/tab-separated-values" className="visually-hidden" onChange={(event) => void importAll(event)} />
        </label>
      </span>
      {note !== null && (
        <p className="note" role="status">
          {note}
        </p>
      )}
    </>
  );
}

export function SettingsPage() {
  const { settings, setSettings, ready } = useAppData();
  const change = (patch: Partial<Settings>) => void setSettings({ ...settings, ...patch });
  // Until the saved settings are read, a change could be overwritten by them.
  if (!ready) return <p className="note">Loading settings…</p>;
  return (
    <section className="page">
      <h2>Settings</h2>
      <p className="note">Saved on this device as you change them.</p>
      <StorageUse />
      <label className="opt">
        <input type="checkbox" checked={settings.autoplay} onChange={(event) => change({ autoplay: event.target.checked })} />
        <span>
          Play audio when it appears
          <small>Speaks tts: sides and plays sounds as they are shown.</small>
        </span>
      </label>
      <label className="opt">
        <input type="checkbox" checked={settings.allowOnlineVoices === true} onChange={(event) => change({ allowOnlineVoices: event.target.checked })} />
        <span>
          Allow online voices
          <small>
            Some browsers' voices send the text to the browser's maker, for example Google or Apple, to speak it. Off: only
            voices on this device are used.
            {settings.allowOnlineVoices === null && ' Not decided yet: the first Play that needs an online voice asks.'}
          </small>
        </span>
      </label>
      <h3>Review</h3>
      <label className="lbl" htmlFor="new-per-day">New cards a day</label>
      <input
        id="new-per-day"
        type="number"
        min={0}
        max={999}
        step={1}
        defaultValue={settings.newPerDay}
        onChange={(event) => {
          const n = Number(event.target.value);
          if (event.target.value !== '' && Number.isInteger(n) && n >= 0 && n <= 999) change({ newPerDay: n });
        }}
      />
      <label className="lbl" htmlFor="retention">Target retention</label>
      <input id="retention" type="range" min={70} max={99} step={1} value={Math.round(settings.retention * 100)} onChange={(event) => change({ retention: Number(event.target.value) / 100 })} />
      <output htmlFor="retention">{`${Math.round(settings.retention * 100)}%`}</output>
      <p className="note">How likely you are to remember a card when it comes due. Higher means more reviews; 90% suits most people.</p>
      <ProgressFile />
      <fieldset>
        <legend>Theme</legend>
        {(['system', 'light', 'dark'] as const).map((theme) => (
          <label className="opt" key={theme}>
            <input type="radio" name="theme" value={theme} checked={settings.theme === theme} onChange={() => change({ theme })} />
            <span>{theme === 'system' ? 'Same as this device' : theme === 'light' ? 'Light' : 'Dark'}</span>
          </label>
        ))}
      </fieldset>
    </section>
  );
}
