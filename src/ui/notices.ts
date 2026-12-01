// App-wide notices that need a reload: a newer version in another tab, an older one holding the
// database, storage refused, or a part of the app that went missing after an update (council R4,
// R18). The banner offers the reload; nothing reloads on its own, so no draft is lost.
import { useSyncExternalStore } from 'react';
import { onDbTrouble } from '../store';

export type Notice = 'update-ready' | 'close-other-tabs' | 'storage-failed' | 'stale-app' | 'app-update';

export const NOTICE_TEXT: Record<Notice, string> = {
  'update-ready': 'A newer version of the app is open in another tab. Reload this one to keep going.',
  'close-other-tabs': 'An older copy of the app is open in another tab. Close it, then reload.',
  'storage-failed': "This browser won't let the app keep anything on this device (private browsing can do this). The built-in decks still work; decks from repos or pasted ones, settings and progress can't be kept.",
  'stale-app': 'The app was updated while this page was open. Reload to finish loading it.',
  'app-update': 'A new version of the app is ready. Reload to use it; nothing reloads until you do, so a session in progress is safe.',
};

let current: Notice | null = null;
let applyUpdate: (() => void) | null = null;
const listeners = new Set<() => void>();

/** Notices whose Reload is the fix: storage-failed, which a store call can report after them, doesn't replace one (council reliability 3). */
const RELOAD_FIRST: readonly Notice[] = ['update-ready', 'stale-app', 'app-update'];

export function notify(notice: Notice | null): void {
  if (notice === 'storage-failed' && current !== null && RELOAD_FIRST.includes(current)) return;
  current = notice;
  for (const listener of listeners) listener();
}

/** The service worker has a newer version waiting; `apply` activates it and reloads the page. */
export function announceAppUpdate(apply: () => void): void {
  applyUpdate = apply;
  notify('app-update');
}

/** What the banner's Reload button does: hand a waiting app update to the worker, else reload. */
export function reloadForNotice(notice: Notice): void {
  if (notice === 'app-update' && applyUpdate) applyUpdate();
  else window.location.reload();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** The notice showing now, if any. */
export function useNotice(): Notice | null {
  return useSyncExternalStore(subscribe, () => current, () => null);
}

/** Starts turning database trouble and failed lazy loads into notices; returns the stop. */
export function watchForTrouble(): () => void {
  const stopDb = onDbTrouble((trouble) =>
    notify(trouble === 'blocking' ? 'update-ready' : trouble === 'blocked' ? 'close-other-tabs' : 'storage-failed'),
  );
  // Vite fires this when a lazily loaded part of the app is gone (an older build's file).
  const onPreloadError = (event: Event) => {
    event.preventDefault();
    notify('stale-app');
  };
  window.addEventListener('vite:preloadError', onPreloadError);
  return () => {
    stopDb();
    window.removeEventListener('vite:preloadError', onPreloadError);
  };
}
