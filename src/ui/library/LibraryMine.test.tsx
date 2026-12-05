import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { writeLog, type LogEvent } from '../../progress';
import { getDeck, getLog, isMine, listDeckIds, resetDb, saveRepos, setMine } from '../../store';
import { FakeGitHub } from '../../test/fake-github';
import { App } from '../App';
import { forgetRefreshes } from './refreshes';

// The store as it is, a few of its calls spied on so a test can have one refused (restoreMocks puts each back).
vi.mock('../../store', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../store')>();
  return { ...actual, isMine: vi.fn(actual.isMine), listDeckIds: vi.fn(actual.listDeckIds), setMine: vi.fn(actual.setMine) };
});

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

  it("shows the answer the device kept: a refused untick leaves the box ticked, saying the change wasn't kept (Task 9's review, standards I2, spec I1)", async () => {
    render(<App />);
    const entry = await addOwn();
    const box = within(entry).getByRole('checkbox', { name: /This repo's progress is mine/ }) as HTMLInputElement;
    vi.mocked(setMine).mockRejectedValueOnce(new DOMException('refused', 'QuotaExceededError'));
    await userEvent.click(box);
    expect(await within(entry).findByText(/That change wasn't kept/)).toBeTruthy();
    expect(box.checked).toBe(false);
    expect(await getLog(ID)).toBeUndefined();

    await userEvent.click(box);
    await waitFor(async () => expect(await getLog(ID)).toBeTruthy());
    expect(box.checked).toBe(true);
    expect(within(entry).queryByText(/That change wasn't kept/)).toBeNull();

    vi.mocked(setMine).mockRejectedValueOnce(new DOMException('refused', 'QuotaExceededError'));
    await userEvent.click(box);
    expect(await within(entry).findByText(/That change wasn't kept/)).toBeTruthy();
    expect(box.checked).toBe(true);
    expect(await isMine({ owner: 'learner', repo: 'own' })).toBe(true);
  });

  it("warns, without refusing, when the repo ticked is a fork, from the answer the refresh read (Task 9's review, standards I4; Phase 2 Q&A R18)", async () => {
    const deck = { path: 'a.txt', text: '#columns:A|B\nx|y\n' };
    fake = new FakeGitHub({
      repos: [
        { owner: 'learner', repo: 'course', branch: 'main', fork: { owner: 'teacher', repo: 'course' }, files: [deck] },
        { owner: 'learner', repo: 'notes', branch: 'main', files: [deck] },
      ],
    });
    vi.stubGlobal('fetch', fake.fetch);
    render(<App />);
    const warning = "This repo is a fork of teacher/course; its review logs may be that owner's.";
    const course = await addOwn('learner/course');
    const box = within(course).getByRole('checkbox', { name: /This repo's progress is mine/ }) as HTMLInputElement;
    expect(within(course).queryByText(warning)).toBeNull();
    await userEvent.click(box);
    expect(await within(course).findByText(warning)).toBeTruthy();
    expect(box.checked).toBe(true);
    expect(await isMine({ owner: 'learner', repo: 'course' })).toBe(true);
    expect(fake.requests.filter((request) => request === '/repos/learner/course')).toHaveLength(1);
    await userEvent.click(box);
    await waitFor(() => expect(within(course).queryByText(warning)).toBeNull());

    const notes = await addOwn('learner/notes');
    await userEvent.click(within(notes).getByRole('checkbox', { name: /This repo's progress is mine/ }));
    await waitFor(async () => expect(await isMine({ owner: 'learner', repo: 'notes' })).toBe(true));
    // The tick's log read is the tree's second listing (the refresh's was the first): wait for it, so no request outlives the test.
    await waitFor(() => expect(fake.requests.filter((request) => request === '/repos/learner/notes/git/trees/main?recursive=1')).toHaveLength(2));
    expect(within(notes).queryByText(/is a fork of/)).toBeNull();
  });
});

describe("what the box shows, and where (spec review M6)", () => {
  it('shows the answer the device keeps when the Library opens: ticked for a repo answered mine, in any spelling', async () => {
    await saveRepos([{ owner: 'learner', repo: 'own' }, { owner: 'learner', repo: 'notes' }]);
    await setMine({ owner: 'Learner', repo: 'Own' }, true);
    render(<App />);
    const own = await screen.findByRole('article', { name: 'learner/own decks' });
    const notes = await screen.findByRole('article', { name: 'learner/notes decks' });
    const box = (entry: HTMLElement) => within(entry).getByRole('checkbox', { name: /This repo's progress is mine/ }) as HTMLInputElement;
    await waitFor(() => expect(box(own).checked).toBe(true));
    expect(box(notes).checked).toBe(false);
  });

  it("is never offered for this app's own decks", async () => {
    render(<App />);
    const builtin = await screen.findByRole('article', { name: 'chendaniely/flashcards decks' });
    expect(within(builtin).queryByRole('checkbox')).toBeNull();
  });
});

describe("the logs read after a refresh are best effort (Task 9's review, standards M1)", () => {
  it('a store refusing as they are read fails neither the refresh, nor its report, nor a tick', async () => {
    render(<App />);
    const entry = await addOwn();
    const refused = () => Promise.reject(new DOMException('closed', 'InvalidStateError'));
    const realIsMine = vi.mocked(isMine).getMockImplementation() ?? isMine;
    const realListDeckIds = vi.mocked(listDeckIds).getMockImplementation() ?? listDeckIds;

    // refreshLogs' isMine refused, after a refresh that read two deck files.
    vi.mocked(isMine).mockImplementation(refused);
    fake.setFile('learner', 'own', 'a.txt', '#columns:A|B\nx|z\n');
    fake.setFile('learner', 'own', 'b.txt', '#columns:A|B\nq|r\n');
    await userEvent.click(within(entry).getByRole('button', { name: 'Refresh' }));
    expect(await within(entry).findByText('Read 2 changed deck files.')).toBeTruthy();
    expect(within(entry).queryByRole('alert')).toBeNull();

    // placesOf's listing of every deck id refused, after a refresh that changed nothing (so nothing is pruned).
    vi.mocked(isMine).mockImplementation(realIsMine);
    vi.mocked(listDeckIds).mockImplementation((prefix?: string) => (prefix === undefined ? refused() : realListDeckIds(prefix)));
    await userEvent.click(within(entry).getByRole('button', { name: 'Refresh' }));
    expect(await within(entry).findByText('Read 0 changed deck files.')).toBeTruthy();
    expect(within(entry).queryByRole('alert')).toBeNull();

    // A tick kept while placesOf is refused: kept and shown, and nothing rejects unhandled.
    const box = within(entry).getByRole('checkbox', { name: /This repo's progress is mine/ }) as HTMLInputElement;
    await userEvent.click(box);
    await waitFor(async () => expect(await realIsMine({ owner: 'learner', repo: 'own' })).toBe(true));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(box.checked).toBe(true);
  });
});

/** Adds a repo (learner/own unless named) in the Library and waits for its first refresh to report. */
async function addOwn(name = 'learner/own'): Promise<HTMLElement> {
  await userEvent.type(await screen.findByLabelText('Repo'), name);
  await userEvent.click(screen.getByRole('button', { name: 'Add' }));
  const entry = await screen.findByRole('article', { name: `${name} decks` });
  await waitFor(async () => expect(await getDeck(`${name}@main:a.txt`)).toBeTruthy());
  await within(entry).findByRole('status');
  return entry;
}
