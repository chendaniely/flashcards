import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { openDB } from 'idb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DB_NAME, DB_VERSION, getSettings, openDb, resetDb } from '../store';
import { App } from './App';
import { notify, watchForTrouble } from './notices';
import { PAGES } from './pages';
import { parseRoute } from './router';

// startApp (start.tsx) watches for trouble before it renders App; these tests render App alone.
let stopWatching: () => void = () => {};
beforeEach(async () => {
  notify(null);
  await resetDb();
  window.location.hash = '';
  delete document.documentElement.dataset.theme;
  stopWatching = watchForTrouble();
});
afterEach(() => stopWatching());

async function go(hash: string) {
  await act(async () => {
    window.location.hash = hash;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
}

describe('App', () => {
  it('shows the app name as the page heading, and a nav of the pages', () => {
    render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: 'Flashcards' })).toBeTruthy();
    const nav = screen.getByRole('navigation', { name: 'Pages' });
    expect([...nav.querySelectorAll('a')].map((link) => link.getAttribute('href'))).toContain('#/about');
  });

  it('shows the page the hash route names, and marks it in the nav', async () => {
    render(<App />);
    await go('#/about');
    expect(screen.getByRole('heading', { level: 2, name: 'About' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'About' }).getAttribute('aria-current')).toBe('page');
  });

  it('S59: "Allow online voices" is undecided at first and says Play asks; saved on this device when turned on or off', async () => {
    render(<App />);
    await go('#/settings');
    const box = (await screen.findByRole('checkbox', { name: /Allow online voices/ })) as HTMLInputElement;
    await waitFor(() => expect(box.checked).toBe(false));
    expect(box.closest('label')?.textContent).toContain('Not decided yet: the first Play that needs an online voice asks.');
    await userEvent.click(box);
    await waitFor(async () => expect((await getSettings()).allowOnlineVoices).toBe(true));
    expect(box.closest('label')?.textContent).not.toContain('Not decided yet');
    await userEvent.click(box);
    await waitFor(async () => expect((await getSettings()).allowOnlineVoices).toBe(false));
  });

  it('R1: a page that fails to draw keeps the header, says so with a link to the Library, and the next route draws', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined); // React reports the caught error
    const about = PAGES.find((candidate) => candidate.path === '/about');
    if (!about) throw new Error('no About page');
    const real = about.Component;
    about.Component = () => {
      throw new Error('a page that fails');
    };
    try {
      render(<App />);
      await go('#/about');
      expect(screen.getByRole('heading', { level: 1, name: 'Flashcards' })).toBeTruthy();
      expect(screen.getByText("This page couldn't be shown.", { exact: false })).toBeTruthy();
      expect(screen.getByRole('link', { name: 'the Library' }).getAttribute('href')).toBe('#/library');
      await go('#/library');
      expect(await screen.findByRole('heading', { level: 2, name: 'Library' })).toBeTruthy();
    } finally {
      about.Component = real;
    }
  });

  it('applies the theme setting to the page', async () => {
    render(<App />);
    await go('#/settings');
    await userEvent.click(await screen.findByRole('radio', { name: 'Dark' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    await userEvent.click(screen.getByRole('radio', { name: 'Same as this device' }));
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });
});

describe('notices that need a reload', () => {
  it('R18: a part of the app gone after an update offers a reload, and nothing reloads on its own', async () => {
    render(<App />);
    const event = new Event('vite:preloadError', { cancelable: true });
    await act(async () => {
      window.dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(true);
    expect(screen.getByRole('alert').textContent).toContain('The app was updated while this page was open. Reload to finish loading it.');
    expect(screen.getByRole('button', { name: 'Reload' })).toBeTruthy();
  });

  it('R4: a newer version in another tab gets the database, and this tab is told to reload', async () => {
    render(<App />);
    await openDb();
    const newer = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open(DB_NAME, DB_VERSION + 1);
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('A newer version of the app is open in another tab.'));
    newer.close();
  });

  it('R3: once a newer version has the database, a later store call keeps asking for a reload, not saying storage is refused', async () => {
    render(<App />);
    await openDb();
    const newer = await openDB(DB_NAME, DB_VERSION + 1);
    try {
      await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('A newer version of the app is open in another tab.'));
      await go('#/library'); // the Library reads the repo list from the store
      expect(await screen.findByRole('heading', { level: 2, name: 'Library' })).toBeTruthy();
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
      });
      expect(screen.getByRole('alert').textContent).toContain('A newer version of the app is open in another tab.');
    } finally {
      newer.close();
    }
  });
});

describe('parseRoute', () => {
  it('reads the path and query after the #, defaulting to /study', () => {
    expect(parseRoute('')).toEqual({ path: '/study', params: new URLSearchParams() });
    const route = parseRoute('#/study?deck=learner%2Fdecks%40main%3Ahsk1.txt');
    expect(route.path).toBe('/study');
    expect(route.params.get('deck')).toBe('learner/decks@main:hsk1.txt');
  });
});
