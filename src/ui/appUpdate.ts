// Updates to the installed app: a new version waits in the service worker, and every reload is the
// app's own (ruling F2), never the plugin's default, so no Practice session is dropped.
import type { registerSW } from 'virtual:pwa-register';
import { announceAppUpdate, notify } from './notices';

/** Registers the worker through `register`; a waiting version raises the notice, and only that tab's Reload applies it. */
export function watchAppUpdates(register: typeof registerSW): void {
  let pressed = false;
  const update = register({
    onNeedRefresh: () =>
      announceAppUpdate(() => {
        pressed = true;
        // This tab asked: reload when the new worker controls it, whether or not the tab began under
        // an older worker (the plugin reloads only when it did, so a first-visit tab's button was dead).
        navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true });
        void update(true);
      }),
    // Another tab applied the update: say so here and wait for this tab's own Reload.
    onNeedReload: () => {
      if (!pressed) notify('stale-app');
    },
  });
}
