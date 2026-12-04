import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseDeck } from '../../format';
import { readTime, writeLog, type LogEvent } from '../../progress';
import { addUnsaved, listUnsaved, putDeck, putLog, resetDb, setMine, type LoadedDeck } from '../../store';
import { FakeGitHub } from '../../test/fake-github';
import { AppDataProvider } from '../AppData';
import { DeckProgress } from './DeckProgress';

// The store as it is, the cache's writes spied on so a test can make the store refuse them.
vi.mock('../../store', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../store')>();
  return { ...actual, putLog: vi.fn(actual.putLog) };
});

const result = parseDeck('#deck:Words\n#columns:English|Hanzi\n#key:Hanzi\ntea|茶\nhello|你好\n', 'words.txt');
if (!result.ok) throw new Error('fixture');
const repo = { owner: 'a-course', repo: 'decks', branch: 'main' };
const at = (path: string): LoadedDeck => ({ id: `a-course/decks@main:${path}`, repo, path, url: `https://example.org/${path}`, sha: null, deck: result.deck, flagged: [], fetchedAt: '2026-11-30T00:00:00Z' });
const deck = at('hsk/words.txt');
const review = (time: string, key: string): LogEvent => ({ time, key, event: 'review', direction: 'English>Hanzi', grade: 'good' });
const show = (node: ReactNode) => render(<AppDataProvider>{node}</AppDataProvider>);
const progress = () => screen.findByRole('group', { name: 'Progress: Words' });

/** Downloads, by name and text. */
function downloads() {
  const saved: { name: string; blob: Blob }[] = [];
  let pending: Blob | null = null;
  URL.createObjectURL = vi.fn((blob: Blob) => {
    pending = blob;
    return 'blob:progress';
  });
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    if (pending) saved.push({ name: this.download, blob: pending });
  });
  return saved;
}

beforeEach(async () => {
  vi.mocked(putLog).mockReset(); // back to the real putLog (restoreMocks leaves a vi.fn's own implementations)
  await resetDb();
  await putDeck(deck);
  // Offline unless a test says otherwise: a ticked repo's Export reads its logs first (R20), and no test reaches GitHub.
  vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => { throw new TypeError('Failed to fetch'); }));
});

describe("a deck's progress in the Library (S25; start council goals 1 and 14)", () => {
  it("a deck with no history on this device: a folded line with Import alone, so a second device can take the deck's log (the Phase 2 end council's goal fit 3)", async () => {
    show(<DeckProgress deck={deck} />);
    const group = await progress();
    expect(within(group).getByText('No progress on this device yet.')).toBeTruthy();
    expect(within(group).getByText("Import brings in this deck's log, words.reviews.tsv, exported on another device.")).toBeTruthy();
    expect(within(group).queryByRole('button', { name: 'Export progress' })).toBeNull();
    const file = new File([writeLog([review('2026-12-01T09:00:00.000Z', '茶'), review('2026-12-01T09:01:00.000Z', '你好')])], 'words.reviews.tsv', { type: 'text/tab-separated-values' });
    await userEvent.upload(within(group).getByLabelText('Import progress'), file);
    expect(await within(await progress()).findByText('Imported 2 events.')).toBeTruthy();
    expect(await within(await progress()).findByText('2 reviews kept on this device only; export to keep a copy.')).toBeTruthy();
    expect(await listUnsaved(deck.id)).toHaveLength(2);
  });

  it("someone else's repo: kept on this device only, with the count", async () => {
    await addUnsaved(deck.id, review('2026-12-01T09:00:00.000Z', '茶'));
    await addUnsaved(deck.id, review('2026-12-01T09:01:00.000Z', '你好'));
    show(<DeckProgress deck={deck} />);
    expect(within(await progress()).getByText('2 reviews kept on this device only; export to keep a copy.')).toBeTruthy();
  });

  it("a repo that is mine: in the repo's log, or what is kept on this device until it is", async () => {
    await setMine(repo, true);
    await putLog(deck.id, [review('2026-11-20T09:00:00.000Z', '茶')], 'a'.repeat(40));
    const view = show(<DeckProgress deck={deck} />);
    expect(within(await progress()).getByText("In the repo's log.")).toBeTruthy();
    view.unmount();
    await addUnsaved(deck.id, review('2026-12-01T09:00:00.000Z', '茶'));
    show(<DeckProgress deck={deck} />);
    const group = await progress();
    expect(within(group).getByText('1 review kept on this device; export to save them to the repo.')).toBeTruthy();
    expect(within(group).getByText(/Commit it as hsk\/words\.reviews\.tsv in a-course\/decks \(branch main\), in place of the one there\./)).toBeTruthy();
    // The exact name, since a browser renames a second download (the Phase 2 end council's goal fit 4).
    expect(within(group).getByText(/in place of the one there\. Use exactly that name: a browser that downloaded it before may save it as words\.reviews \(1\)\.tsv\./)).toBeTruthy();
  });

  it("a repo that is mine whose log this device hasn't read: Export reads it first, and warns while it can't (R20; Task 9a's close)", async () => {
    await setMine(repo, true);
    await addUnsaved(deck.id, review('2026-12-01T09:00:00.000Z', '茶'));
    const saved = downloads();
    show(<DeckProgress deck={deck} />);
    const group = await progress();
    expect(within(group).getByText(/This device hasn't read the repo's latest log: Export reads it first, and says if it can't\./)).toBeTruthy();
    await userEvent.click(within(group).getByText('1 review kept on this device; export to save them to the repo.'));
    await userEvent.click(within(group).getByRole('button', { name: 'Export progress' }));
    expect((await within(group).findByRole('status')).textContent).toBe(
      "hsk/words.reviews.tsv hasn't been read from the repo yet, so this file may leave out reviews it holds. Refresh the repo, then export again before you commit this file in its place.",
    );
    expect(saved.map((file) => file.name)).toEqual(['words.reviews.tsv']);
    const gh = new FakeGitHub({ repos: [{ ...repo, files: [{ path: 'hsk/words.reviews.tsv', text: writeLog([review('2026-11-20T09:00:00.000Z', '你好')]) }] }] });
    vi.stubGlobal('fetch', gh.fetch);
    await userEvent.click(within(group).getByRole('button', { name: 'Export progress' }));
    await waitFor(() => expect(saved).toHaveLength(2));
    expect(await saved[1]?.blob.text()).toBe(writeLog([review('2026-11-20T09:00:00.000Z', '你好'), review('2026-12-01T09:00:00.000Z', '茶')]));
    expect(await within(group).findByText(/Commit it as hsk\/words\.reviews\.tsv in a-course\/decks \(branch main\), in place of the one there\./)).toBeTruthy();
    expect(within(group).queryByRole('status')).toBeNull();
  });

  it("a copy checked before shows when; an Export that can't reach GitHub says the log wasn't checked, and the line stops saying to commit it in place (R20; Task 14's review, standards I1, spec I1, and re-review N3)", async () => {
    const READ = '2026-11-20T10:00:00.000Z';
    const CHECKED = '2026-11-25T10:00:00.000Z';
    await setMine(repo, true);
    await putLog(deck.id, [review('2026-11-20T09:00:00.000Z', '你好')], 'a'.repeat(40), [], { readAt: READ, checkedAt: CHECKED });
    await addUnsaved(deck.id, review('2026-12-01T09:00:00.000Z', '茶'));
    const saved = downloads();
    show(<DeckProgress deck={deck} />);
    const group = await progress();
    const where = () => within(group).getByText(/^Export gives this deck's log\./).textContent;
    expect(where()).toContain(`This device last checked the repo's log ${readTime(CHECKED)}. Commit it as hsk/words.reviews.tsv in a-course/decks (branch main), in place of the one there.`);
    await userEvent.click(within(group).getByText('1 review kept on this device; export to save them to the repo.'));
    await userEvent.click(within(group).getByRole('button', { name: 'Export progress' }));
    expect((await within(group).findByRole('status')).textContent).toBe(
      `Couldn't reach GitHub to check hsk/words.reviews.tsv (last checked ${readTime(CHECKED)}), so this file may leave out reviews committed there since. Replace the repo's log with it only if none were; else refresh the repo, then export again.`,
    );
    expect(saved.map((file) => file.name)).toEqual(['words.reviews.tsv']);
    await waitFor(() => expect(where()).toContain(`This device last checked the repo's log ${readTime(CHECKED)}, and couldn't reach GitHub to check it since`));
    expect(where()).not.toContain('Commit it as');
    expect(where()).not.toContain('in place of the one there');
  });

  it("an Export that couldn't reach GitHub is still said after the app reloads, with a fresh store connection, and the line never names the file to commit in place (the final fix-wave re-review's N1 after an app reload)", async () => {
    const READ = '2026-11-20T10:00:00.000Z';
    await setMine(repo, true);
    await putLog(deck.id, [review('2026-11-20T09:00:00.000Z', '你好')], 'a'.repeat(40), [], { readAt: READ });
    await addUnsaved(deck.id, review('2026-12-01T09:00:00.000Z', '茶'));
    downloads();
    const view = show(<DeckProgress deck={deck} />);
    const before = await progress();
    await userEvent.click(within(before).getByText('1 review kept on this device; export to save them to the repo.'));
    await userEvent.click(within(before).getByRole('button', { name: 'Export progress' }));
    await within(before).findByRole('status');
    view.unmount();
    // The app reloads: every module afresh, so nothing kept in memory survives, and the store opens a new connection.
    vi.resetModules();
    const { AppDataProvider: Reloaded } = await import('../AppData');
    const { DeckProgress: ReloadedProgress } = await import('./DeckProgress');
    render(
      <Reloaded>
        <ReloadedProgress deck={deck} />
      </Reloaded>,
    );
    const where = within(await progress()).getByText(/^Export gives this deck's log\./).textContent;
    expect(where).not.toContain('Commit it as');
    expect(where).not.toContain('in place of the one there');
    expect(where).toContain(`This device last checked the repo's log ${readTime(READ)}, and couldn't reach GitHub to check it since`);
  });

  it("an Export that couldn't reach GitHub warns, and the line stops naming the file to commit, even when the store refused to keep the mark (the wave 4a standards review's I1)", async () => {
    const READ = '2026-11-20T10:00:00.000Z';
    await setMine(repo, true);
    await putLog(deck.id, [review('2026-11-20T09:00:00.000Z', '你好')], 'a'.repeat(40), [], { readAt: READ });
    await addUnsaved(deck.id, review('2026-12-01T09:00:00.000Z', '茶'));
    const saved = downloads();
    // Offline, and the store full: the refresh names the deck as not checked, and can't keep its mark.
    vi.mocked(putLog).mockRejectedValue(new DOMException('The quota has been exceeded.', 'QuotaExceededError'));
    show(<DeckProgress deck={deck} />);
    const group = await progress();
    const where = () => within(group).getByText(/^Export gives this deck's log\./).textContent;
    await userEvent.click(within(group).getByText('1 review kept on this device; export to save them to the repo.'));
    await userEvent.click(within(group).getByRole('button', { name: 'Export progress' }));
    expect((await within(group).findByRole('status')).textContent).toBe(
      `Couldn't reach GitHub to check hsk/words.reviews.tsv (last checked ${readTime(READ)}), so this file may leave out reviews committed there since. Replace the repo's log with it only if none were; else refresh the repo, then export again.`,
    );
    expect(saved.map((file) => file.name)).toEqual(['words.reviews.tsv']);
    await waitFor(() => expect(where()).toContain(`This device last checked the repo's log ${readTime(READ)}, and couldn't reach GitHub to check it since`));
    expect(where()).not.toContain('Commit it as');
  });

  it("a copy the repo's log has changed since shows when it was read, and its Export warns with the time (R20; Task 14's review, spec I1)", async () => {
    const READ = '2026-11-20T10:00:00.000Z';
    await setMine(repo, true);
    await putLog(deck.id, [review('2026-11-20T09:00:00.000Z', '你好')], 'a'.repeat(40), [], { readAt: READ, stale: 'changed' });
    await addUnsaved(deck.id, review('2026-12-01T09:00:00.000Z', '茶'));
    downloads();
    show(<DeckProgress deck={deck} />);
    const group = await progress();
    const where = within(group).getByText(/^Export gives this deck's log\./).textContent;
    expect(where).toContain(`This device last read the repo's log ${readTime(READ)}. It has changed since: Export reads it again first, and says if it can't.`);
    expect(where).not.toContain('Commit it as');
    await userEvent.click(within(group).getByText('1 review kept on this device; export to save them to the repo.'));
    await userEvent.click(within(group).getByRole('button', { name: 'Export progress' }));
    expect((await within(group).findByRole('status')).textContent).toBe(
      `hsk/words.reviews.tsv has changed in the repo since this device read it (${readTime(READ)}), so this file may leave out reviews it holds. Refresh the repo, then export again before you commit this file in its place.`,
    );
  });

  it("says when the repo's log has lines it can't read, and refuses to export, naming them (reliability 3)", async () => {
    await setMine(repo, true);
    await putLog(deck.id, [review('2026-11-20T09:00:00.000Z', '茶')], 'a'.repeat(40), [{ kind: 'unreadable', line: 2, message: 'x' }]);
    const saved = downloads();
    show(<DeckProgress deck={deck} />);
    const group = await progress();
    expect(within(group).getByText("The repo's log has line 2 this app can't read: Review uses the rest. Fix them there before exporting.")).toBeTruthy();
    await userEvent.click(within(group).getByText("In the repo's log."));
    await userEvent.click(within(group).getByRole('button', { name: 'Export progress' }));
    expect((await within(group).findByRole('status')).textContent).toBe("hsk/words.reviews.tsv has lines this app can't read (line 2). Fix them in the repo and refresh first, so the file you commit keeps them.");
    expect(saved).toEqual([]);
  });

  it("says how many cards' history no longer matches the deck", async () => {
    await addUnsaved(deck.id, review('2026-12-01T09:00:00.000Z', '再见'));
    show(<DeckProgress deck={deck} />);
    expect(within(await progress()).getByText("History for 1 card no longer matches this deck: a key or a direction's sides were changed outside the editor.")).toBeTruthy();
  });

  it("says when its review log would be shared with another deck's (council R7)", async () => {
    await putDeck(at('hsk/words.md'));
    await addUnsaved(deck.id, review('2026-12-01T09:00:00.000Z', '茶'));
    show(<DeckProgress deck={deck} />);
    expect(within(await progress()).getByText('Shares its review log with hsk/words.md: Review leaves both out until one is renamed.')).toBeTruthy();
  });

  it('exports the log as words.reviews.tsv, saying how a formula sign is written (security 13)', async () => {
    const events = [review('2026-12-01T09:00:00.000Z', '茶')];
    await addUnsaved(deck.id, events[0] as LogEvent);
    const saved = downloads();
    show(<DeckProgress deck={deck} />);
    const group = await progress();
    expect(within(group).getByText(/A cell whose first character other than white space is =, \+, -, @ or " is written with a backslash/)).toBeTruthy();
    await userEvent.click(within(group).getByRole('button', { name: 'Export progress' }));
    await waitFor(() => expect(saved.map((file) => file.name)).toEqual(['words.reviews.tsv']));
    expect(await saved[0]?.blob.text()).toBe(writeLog(events));
  });

  it("imports a .tsv, merging, and names the lines it couldn't read", async () => {
    await addUnsaved(deck.id, review('2026-12-01T09:00:00.000Z', '茶'));
    show(<DeckProgress deck={deck} />);
    const file = new File([writeLog([review('2026-12-01T09:00:00.000Z', '茶'), review('2026-12-02T09:00:00.000Z', '你好')]) + 'oops\n'], 'words.reviews.tsv');
    await userEvent.upload(within(await progress()).getByLabelText('Import progress'), file);
    expect(await screen.findByText("Imported 1 event. 1 line couldn't be read (line 3).")).toBeTruthy();
    expect(await screen.findByText('2 reviews kept on this device only; export to keep a copy.')).toBeTruthy();
    expect(await listUnsaved(deck.id)).toHaveLength(2);
  });

  it('reads no log over 10 MB, not even into memory (Phase 2 Q&A R19)', async () => {
    await addUnsaved(deck.id, review('2026-12-01T09:00:00.000Z', '茶'));
    show(<DeckProgress deck={deck} />);
    const file = new File([writeLog([review('2026-12-02T09:00:00.000Z', '你好')])], 'words.reviews.tsv');
    Object.defineProperty(file, 'size', { value: 10_000_001 });
    const text = vi.spyOn(file, 'text');
    await userEvent.upload(within(await progress()).getByLabelText('Import progress'), file);
    expect(await screen.findByText("This log is over 10 MB, the most this app reads, so it isn't read.")).toBeTruthy();
    expect(text).not.toHaveBeenCalled();
    expect(await listUnsaved(deck.id)).toHaveLength(1);
  });

  it("a file the browser can't read says why in the browser's words, with no unhandled rejection (Task 14's review, standards M5)", async () => {
    await addUnsaved(deck.id, review('2026-12-01T09:00:00.000Z', '茶'));
    show(<DeckProgress deck={deck} />);
    const group = await progress();
    const file = new File(['x'], 'words.reviews.tsv');
    vi.spyOn(file, 'text').mockRejectedValue(new DOMException('The file could not be read', 'NotReadableError'));
    await userEvent.upload(within(group).getByLabelText('Import progress'), file);
    expect((await within(group).findByRole('status')).textContent).toBe('The file could not be read');
  });

  it("given a progress file, takes this deck's lines only, and says the rest are Settings' to import, in its own words (Task 9a's close)", async () => {
    await addUnsaved(deck.id, review('2026-12-01T09:00:00.000Z', '茶'));
    show(<DeckProgress deck={deck} />);
    const file = new File(
      [`#deck\t${deck.id}\n${writeLog([review('2026-12-02T09:00:00.000Z', '你好')])}#deck\tlocal:other.txt\n${writeLog([review('2026-12-02T09:00:00.000Z', '茶')])}`],
      'progress.tsv',
    );
    await userEvent.upload(within(await progress()).getByLabelText('Import progress'), file);
    expect(
      await screen.findByText("Imported 1 event. This progress file holds other decks' progress too: only this deck's was imported here. Import the whole file in Settings, with Import progress, for the rest."),
    ).toBeTruthy();
    expect(await listUnsaved('local:other.txt')).toEqual([]);
  });

  it("says a repo log over 10 MB in its own words, never \"line 0\" (Phase 2 Q&A R17; Task 13's close)", async () => {
    await setMine(repo, true);
    const tooLarge = [{ kind: 'too-large' as const, line: 0, message: "hsk/words.reviews.tsv is over 10 MB, the most this app reads, so it isn't read." }];
    await putLog(deck.id, [review('2026-11-20T09:00:00.000Z', '茶')], 'a'.repeat(40), tooLarge, { stale: 'changed' });
    show(<DeckProgress deck={deck} />);
    const group = await progress();
    expect(
      within(group).getByText("hsk/words.reviews.tsv is over 10 MB, the most this app reads, so it isn't read. Review uses the copy read before; make the log smaller there before exporting."),
    ).toBeTruthy();
    expect(within(group).queryByText(/line 0/)).toBeNull();
  });
});
