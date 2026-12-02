import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { writeLog, type LogEvent } from '../../progress';
import { getDeck, getLog, isMine, resetDb } from '../../store';
import { FakeGitHub } from '../../test/fake-github';
import { App } from '../App';
import { forgetRefreshes } from './refreshes';

const review = (time: string, key: string): LogEvent => ({ time, key, event: 'review', direction: 'A>B', grade: 'good' });
const ID = 'learner/own@main:a.txt';

let fake: FakeGitHub;
beforeEach(async () => {
  forgetRefreshes();
  await resetDb();
  fake = new FakeGitHub({
    repos: [{ owner: 'learner', repo: 'own', branch: 'main', files: [{ path: 'a.txt', text: '#columns:A|B\nx|y\n' }, { path: 'a.reviews.tsv', text: writeLog([review('2026-11-20T09:00:00.000Z', 'x')]) }] }],
  });
  vi.stubGlobal('fetch', fake.fetch);
  window.location.hash = '#/library';
});

describe("This repo's progress is mine (S55; start council goal 2)", () => {
  it('reads no log until the learner ticks it; then reads it at once, and again at each refresh', async () => {
    render(<App />);
    await userEvent.type(await screen.findByLabelText('Repo'), 'learner/own');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    const entry = await screen.findByRole('article', { name: 'learner/own decks' });
    await waitFor(async () => expect(await getDeck(ID)).toBeTruthy());
    await within(entry).findByRole('status');
    expect(fake.requests.some((request) => request.includes('reviews.tsv'))).toBe(false);
    expect(await getLog(ID)).toBeUndefined();

    const mine = within(entry).getByRole('checkbox', { name: /This repo's progress is mine/ });
    expect((mine as HTMLInputElement).checked).toBe(false);
    await userEvent.click(mine);
    await waitFor(async () => expect((await getLog(ID))?.events.map((e) => e.time)).toEqual(['2026-11-20T09:00:00.000Z']));
    expect(await isMine({ owner: 'Learner', repo: 'Own' })).toBe(true);

    fake.setFile('learner', 'own', 'a.reviews.tsv', writeLog([review('2026-11-20T09:00:00.000Z', 'x'), review('2026-12-01T09:00:00.000Z', 'x')]));
    await userEvent.click(within(entry).getByRole('button', { name: 'Refresh' }));
    await waitFor(async () => expect((await getLog(ID))?.events).toHaveLength(2));
  });
});
