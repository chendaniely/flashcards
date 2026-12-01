import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetDb, saveSettings } from '../store';
import { App } from './App';
import { NOTICE_TEXT, notify } from './notices';

vi.mock('../store', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../store')>();
  return { ...actual, saveSettings: vi.fn(actual.saveSettings) };
});

beforeEach(async () => {
  notify(null);
  await resetDb();
  window.location.hash = '';
});

describe('saving a setting', () => {
  it('R4: storage refusing the save shows the storage notice, and the page keeps the change', async () => {
    vi.mocked(saveSettings).mockRejectedValueOnce(new DOMException('refused', 'QuotaExceededError'));
    render(<App />);
    await act(async () => {
      window.location.hash = '#/settings';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    const box = (await screen.findByRole('checkbox', { name: /Allow online voices/ })) as HTMLInputElement;
    await userEvent.click(box);
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain(NOTICE_TEXT['storage-failed']);
    expect(box.checked).toBe(true);
  });
});

describe('storage refused', () => {
  it('I3: the bundled recipe decks still show and study, and the banner says what is kept', async () => {
    vi.stubGlobal('indexedDB', {
      open: () => {
        throw new DOMException('refused', 'SecurityError');
      },
    });
    window.location.hash = '#/library';
    render(<App />);
    const builtin = await screen.findByRole('article', { name: 'chendaniely/flashcards decks' });
    await waitFor(() => expect(within(builtin).getAllByRole('link')).toHaveLength(4));
    expect(within(builtin).queryByText('No decks yet.')).toBeNull();
    expect((await screen.findByRole('alert')).textContent).toContain(
      "This browser won't let the app keep anything on this device (private browsing can do this). The built-in decks still work; decks from repos or pasted ones, settings and progress can't be kept.",
    );
    await userEvent.click(within(builtin).getByRole('link', { name: 'HSK 1 · first words' }));
    expect(await screen.findByRole('article', { name: 'Card from HSK 1 · first words' })).toBeTruthy();
  });
});
