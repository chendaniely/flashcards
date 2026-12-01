// App-wide notices that need a reload: a newer version in another tab, an older one holding the
// database, storage refused, or a part of the app that went missing after an update (council R4,
// R18). The banner offers the reload; nothing reloads on its own, so no draft is lost.
import { useSyncExternalStore } from 'react';
import { onDbTrouble } from '../store';

export type Notice = 'update-ready' | 'close-other-tabs' | 'storage-failed' | 'stale-app';

export const NOTICE_TEXT: Record<Notice, string> = {
  'update-ready': 'A newer version of the app is open in another tab. Reload this one to keep going.',
  'close-other-tabs': 'An older copy of the app is open in another tab. Close it, then reload.',
  'storage-failed': "This browser won't let the app keep decks on the device (private browsing can do this). Decks you open won't be kept.",
  'stale-app': 'The app was updated while this page was open. Reload to finish loading it.',
};

let current: Notice | null = null;
const listeners = new Set<() => void>();

export function notify(notice: Notice | null): void {
  current = notice;
  for (const listener of listeners) listener();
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
