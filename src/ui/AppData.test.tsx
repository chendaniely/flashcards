import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetDb, saveSettings } from '../store';
import { App } from './App';
import { notify } from './notices';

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
    expect(screen.getByRole('alert').textContent).toContain("won't let the app keep decks on the device");
    expect(box.checked).toBe(true);
  });
});
