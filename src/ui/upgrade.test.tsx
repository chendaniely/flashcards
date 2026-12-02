// DB_VERSION 2 opens while another tab holds version 1 and never closes it. The open waits; the app
// still draws at once, with the bundled decks, and the notice asks to close the other tab.
import { act, screen } from '@testing-library/react';
import { openDB } from 'idb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DB_VERSION, resetDb } from '../store';
import { NOTICE_TEXT, notify } from './notices';
import { startApp } from './start';

let stop: () => void = () => {};
beforeEach(async () => {
  notify(null);
  await resetDb();
  window.location.hash = '#/library';
});
afterEach(() => {
  act(() => stop());
  document.body.replaceChildren();
});

describe('the version 2 upgrade with an older tab open (end council reliability 4)', () => {
  it('draws at once with the bundled decks, and asks for the other tab to close', async () => {
    // An older tab's connection with no blocking handler: it never gives way.
    const v1 = await openDB('flashcards', 1, {
      upgrade(db) {
        db.createObjectStore('decks', { keyPath: 'id' });
        db.createObjectStore('media', { keyPath: 'url' });
        db.createObjectStore('meta');
      },
    });
    try {
      expect(DB_VERSION).toBe(2);
      const root = document.body.appendChild(document.createElement('div'));
      act(() => {
        stop = startApp(root);
      });
      expect(await screen.findByRole('article', { name: 'chendaniely/flashcards decks' })).toBeTruthy();
      expect((await screen.findByRole('alert')).textContent).toContain(NOTICE_TEXT['close-other-tabs']);
    } finally {
      v1.close();
    }
  });
});
