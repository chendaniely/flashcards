// Settings: each change is saved at once, on this device only.
import { useAppData } from '../AppData';
import type { Settings } from '../../store';

export function SettingsPage() {
  const { settings, setSettings, ready } = useAppData();
  const change = (patch: Partial<Settings>) => void setSettings({ ...settings, ...patch });
  // Until the saved settings are read, a change could be overwritten by them.
  if (!ready) return <p className="note">Loading settings…</p>;
  return (
    <section className="page">
      <h2>Settings</h2>
      <p className="note">Saved on this device as you change them.</p>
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
