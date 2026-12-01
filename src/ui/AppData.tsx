// The decks on the device and the settings, shared by every page.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { DEFAULT_SETTINGS, getSettings, listDecks, saveSettings, type LoadedDeck, type Settings } from '../store';
import { notify } from './notices';

export interface AppData {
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
  const [decks, setDecks] = useState<LoadedDeck[]>([]);
  const [settings, setSettingsState] = useState<Settings>(DEFAULT_SETTINGS);
  const [ready, setReady] = useState(false);

  const reloadDecks = useCallback(async () => {
    setDecks(await listDecks().catch(() => []));
  }, []);

  const setSettings = useCallback(async (next: Settings) => {
    setSettingsState(next);
    // Storage refused: the change stays for this visit, and the banner says it won't be kept.
    await saveSettings(next).catch(() => notify('storage-failed'));
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getSettings(), listDecks()]).then(
      ([savedSettings, savedDecks]) => {
        if (cancelled) return;
        setSettingsState(savedSettings);
        setDecks(savedDecks);
        setReady(true);
      },
      // Storage refused: the notice says so (watchForTrouble), and the app runs with the defaults.
      () => !cancelled && setReady(true),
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
