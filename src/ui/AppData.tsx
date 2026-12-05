// The decks on the device and the settings, shared by every page.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { DEFAULT_SETTINGS, getSettings, listDecks, saveSettings, SupersededError, type LoadedDeck, type Settings } from '../store';
import { withBuiltinDecks } from './library/builtin';
import { finishRemovals } from './library/refresh';
import { notify } from './notices';

export interface AppData {
  /** The bundled decks from the start, and the device's once the store has answered. */
  decks: LoadedDeck[];
  settings: Settings;
  /** False until the first read from the device has finished. */
  ready: boolean;
  reloadDecks(): Promise<void>;
  setSettings(settings: Settings): Promise<void>;
}

const AppDataContext = createContext<AppData | null>(null);

/** Applies the theme setting: "system" follows the device; light and dark are fixed. */
function applyTheme(theme: Settings['theme']) {
  if (theme === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
}

export function AppDataProvider({ children }: { children: ReactNode }) {
  // The bundled decks are in the app itself: they show and study before the store answers, and
  // when the browser refuses storage (decks/ is always listed).
  const [decks, setDecks] = useState<LoadedDeck[]>(() => withBuiltinDecks([]));
  const [settings, setSettingsState] = useState<Settings>(DEFAULT_SETTINGS);
  const [ready, setReady] = useState(false);

  const reloadDecks = useCallback(async () => {
    try {
      setDecks(withBuiltinDecks(await listDecks()));
    } catch (error) {
      // A newer version has the database: the decks showing stay until this tab reloads (council
      // reliability 3). Otherwise storage was refused, and the bundled decks are what can be shown.
      if (!(error instanceof SupersededError)) setDecks(withBuiltinDecks([]));
    }
  }, []);

  const setSettings = useCallback(async (next: Settings) => {
    setSettingsState(next);
    // Storage refused: the change stays for this visit, and the banner says it won't be kept.
    await saveSettings(next).catch(() => notify('storage-failed'));
  }, []);

  useEffect(() => {
    let cancelled = false;
    // A Remove the app closed during is finished before the first list (rereview 4a, Minor 2); if
    // finishing fails, its marks stay for the next start, and the list is read either way.
    const listed = finishRemovals().then(listDecks, listDecks);
    Promise.all([getSettings(), listed]).then(
      ([savedSettings, savedDecks]) => {
        if (cancelled) return;
        setSettingsState(savedSettings);
        setDecks(withBuiltinDecks(savedDecks));
        setReady(true);
      },
      // Storage refused: the notice says so (watchForTrouble), and the app runs with the defaults
      // and the bundled decks it already has.
      () => {
        if (!cancelled) setReady(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    applyTheme(settings.theme);
  }, [settings.theme]);

  const value = useMemo(() => ({ decks, settings, ready, reloadDecks, setSettings }), [decks, settings, ready, reloadDecks, setSettings]);
  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData(): AppData {
  const data = useContext(AppDataContext);
  if (!data) throw new Error('useAppData needs an AppDataProvider above it.');
  return data;
}
