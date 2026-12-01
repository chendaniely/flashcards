// The decks on the device and the settings, shared by every page.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { DEFAULT_SETTINGS, getSettings, listDecks, saveSettings, SupersededError, type LoadedDeck, type Settings } from '../store';
import { builtinDecks } from './library/builtin';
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

/**
 * The decks to use when the browser refuses storage: the bundled ones, which are in the app itself,
 * so they still show and study (decks/ is always listed). Otherwise the start-up sync has put them
 * in the store with the rest.
 */
const storageRefused = (): LoadedDeck[] => builtinDecks().decks;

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
    try {
      setDecks(await listDecks());
    } catch (error) {
      // A newer version has the database: the decks showing stay until this tab reloads (council
      // reliability 3). Otherwise storage was refused, and the bundled decks are what can be shown.
      if (!(error instanceof SupersededError)) setDecks(storageRefused());
    }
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
      // Storage refused: the notice says so (watchForTrouble), and the app runs with the defaults
      // and the bundled decks.
      () => {
        if (cancelled) return;
        setDecks(storageRefused());
        setReady(true);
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
