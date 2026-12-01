import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { askPersistentStorage } from './store';
import { App } from './ui/App';
import { announceAppUpdate } from './ui/notices';
import { syncBuiltinDecks } from './ui/library/builtin';

const root = document.getElementById('root');
if (!root) throw new Error('index.html has no #root element');

// The bundled recipe decks go into the store first, so every page sees them; the app starts
// anyway if the browser refuses storage. Then it asks the browser to keep that storage (R22).
void syncBuiltinDecks()
  .catch(() => undefined)
  .finally(() => {
    createRoot(root).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
    void askPersistentStorage();
  });

// The offline install. A new version waits until the banner's Reload is pressed, so a Practice
// session is never dropped by an update.
const updateServiceWorker = registerSW({ onNeedRefresh: () => announceAppUpdate(() => void updateServiceWorker(true)) });
