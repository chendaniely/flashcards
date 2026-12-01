// Hash routes (#/study, #/library?…): GitHub Pages can't redirect paths, so addresses live after #.
import { useSyncExternalStore } from 'react';

export interface Route {
  path: string;
  params: URLSearchParams;
}

const subscribe = (onChange: () => void) => {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
};

/** The route in the address bar: "#/library?x=1" → { path: "/library", params: x=1 }. */
export function parseRoute(hash: string): Route {
  const raw = hash.replace(/^#/, '') || '/study';
  const [path, query = ''] = raw.split('?');
  return { path: path.startsWith('/') ? path : `/${path}`, params: new URLSearchParams(query) };
}

/** The current route, re-rendering on every change of the hash. */
export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash, () => '');
  return parseRoute(hash);
}

/** The href for a route: href('/library') → "#/library". */
export function href(path: string): string {
  return `#${path}`;
}

export function navigate(path: string): void {
  window.location.hash = path;
}
