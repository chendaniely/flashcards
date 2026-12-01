// Updates to the installed app: a new version waits in the service worker, and every reload is the
// app's own (ruling F2), never the plugin's default, so no Practice session is dropped.
import type { registerSW } from 'virtual:pwa-register';
import { announceAppUpdate, notify } from './notices';

/** Registers the worker through `register`; a waiting version raises the notice, and only that tab's Reload applies it. */
export function watchAppUpdates(register: typeof registerSW): void {
  let pressed = false;
  let watching = false;
  const update = register({
    onNeedRefresh: () => {
      if (!watching) {
        watching = true;
        // A new worker took control, whichever tab applied it, and whether or not this tab began
        // under a worker (the plugin tells only tabs that did, so a first-visit tab heard nothing).
        // `pressed` is read now, so only this tab's own press reloads it.
        navigator.serviceWorker.addEventListener('controllerchange', () => (pressed ? window.location.reload() : notify('stale-app')));
      }
      announceAppUpdate(() => void apply());
    },
    // The plugin's own reload on a new controller would reload every tab by itself: the listener
    // above does what is needed instead.
    onNeedReload: () => undefined,
  });

  /**
   * This tab's Reload: hand the waiting version to the worker, and reload when it takes control.
   * With no version left waiting (another tab applied it), reload now, so a press never does
   * nothing and never leaves a reload armed for a later update.
   */
  async function apply(): Promise<void> {
    const registration = await navigator.serviceWorker.getRegistration().catch(() => undefined);
    if (!registration?.waiting) {
      window.location.reload();
      return;
    }
    pressed = true;
    await update(true);
  }
}
