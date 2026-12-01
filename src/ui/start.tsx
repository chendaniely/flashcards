// Start-up: database trouble is watched before anything opens the database, then the app draws at
// once, with the bundled decks in memory; the device's decks join when the store answers. A start-up
// that waited on IndexedDB first was a blank page while an upgrade was blocked (council reliability
// 4). Then the browser is asked to keep the storage (council R22).
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { askPersistentStorage } from '../store';
import { App } from './App';
import { watchForTrouble } from './notices';

/** Starts the app in `root`; returns the stop (for tests). */
export function startApp(root: HTMLElement): () => void {
  const stopWatching = watchForTrouble();
  const app = createRoot(root);
  app.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  void askPersistentStorage();
  return () => {
    app.unmount();
    stopWatching();
  };
}
