import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { writeLog, type LogEvent } from '../../progress';
import { addUnsaved, getSettings, listUnsaved, resetDb } from '../../store';
import { App } from '../App';

const review = (time: string, key: string): LogEvent => ({ time, key, event: 'review', direction: 'English>Hanzi', grade: 'good' });
const original = Object.getOwnPropertyDescriptor(navigator, 'storage');
const estimate = (value: object) => Object.defineProperty(navigator, 'storage', { configurable: true, value });

beforeEach(async () => {
  await resetDb();
  window.location.hash = '#/settings';
});
afterEach(() => {
  if (original) Object.defineProperty(navigator, 'storage', original);
  else delete (navigator as { storage?: unknown }).storage;
});

describe("Review's settings", () => {
  it('new cards a day and target retention, saved on this device; no auto save before sign-in', async () => {
    render(<App />);
    const perDay = await screen.findByLabelText('New cards a day');
    expect((perDay as HTMLInputElement).value).toBe('20');
    const retention = screen.getByLabelText('Target retention');
    expect((retention as HTMLInputElement).value).toBe('90');
    expect(screen.getByText('90%')).toBeTruthy();
    await userEvent.clear(perDay);
    await userEvent.type(perDay, '35');
    fireEvent.change(retention, { target: { value: '85' } });
    await waitFor(async () => expect(await getSettings()).toMatchObject({ newPerDay: 35, retention: 0.85 }));
    expect(screen.getByText('85%')).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: /Save progress automatically/ })).toBeNull();
  });
});

describe('Settings says what the app keeps on this device (end council reliability 6)', () => {
  it('how much is kept, of how much the browser allows', async () => {
    estimate({ estimate: async () => ({ usage: 12_345_678, quota: 2_100_000_000 }) });
    render(<App />);
    expect(await screen.findByText(/^The app keeps 12\.3 MB on this device, of about 2\.1 GB the browser allows it\./)).toBeTruthy();
  });

  it("nothing when the browser can't say", async () => {
    estimate({});
    render(<App />);
    await screen.findByRole('heading', { name: 'Settings' });
    expect(screen.queryByText(/^The app keeps/)).toBeNull();
  });
});

describe('every deck\'s progress in one file (start council reliability 4)', () => {
  it('Export progress downloads the progress file; Import progress reads one back, merging', async () => {
    await addUnsaved('local:words.txt', review('2026-12-01T09:00:00.000Z', '茶'));
    const blobs: Blob[] = [];
    const names: string[] = [];
    URL.createObjectURL = vi.fn((blob: Blob) => {
      blobs.push(blob);
      return 'blob:progress';
    });
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      names.push(this.download);
    });
    render(<App />);
    await userEvent.click(await screen.findByRole('button', { name: 'Export progress' }));
    await waitFor(() => expect(names).toHaveLength(1));
    expect(names[0]).toMatch(/^flashcards-progress-\d{4}-\d{2}-\d{2}\.tsv$/);
    expect(await blobs[0]?.text()).toBe(`#deck\tlocal:words.txt\n${writeLog([review('2026-12-01T09:00:00.000Z', '茶')])}`);
    expect(screen.getByText(/A cell whose first character other than white space is =, \+, -, @ or " is written with a backslash/)).toBeTruthy();

    const file = new File([`#deck\tlocal:words.txt\n${writeLog([review('2026-12-01T09:00:00.000Z', '茶'), review('2026-12-02T09:00:00.000Z', '你好')])}`], 'progress.tsv');
    await userEvent.upload(screen.getByLabelText('Import progress'), file);
    expect(await screen.findByText('Imported 1 event for 1 deck.')).toBeTruthy();
    expect(await listUnsaved('local:words.txt')).toHaveLength(2);
  });

  it('reads no progress file over 50 MB, not even into memory (Phase 2 Q&A R19)', async () => {
    render(<App />);
    const file = new File(['#deck\tlocal:words.txt\n'], 'progress.tsv');
    Object.defineProperty(file, 'size', { value: 50_000_001 });
    const text = vi.spyOn(file, 'text');
    await userEvent.upload(await screen.findByLabelText('Import progress'), file);
    expect(await screen.findByText("This progress file is over 50 MB, the most this app reads, so it isn't read.")).toBeTruthy();
    expect(text).not.toHaveBeenCalled();
  });
});
