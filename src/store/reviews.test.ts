import { openDB } from 'idb';
import { beforeEach, describe, expect, it } from 'vitest';
import type { LogEvent } from '../progress/types';
import { DB_NAME, DB_VERSION, openDb, resetDb, SupersededError } from './db';
import { addUnsaved, addUnsavedEvents, confirmLog, getLog, isMine, listUnsaved, progressDeckIds, putLog, setMine } from './reviews';

const review = (time: string, key: string): LogEvent => ({ time, key, event: 'review', direction: 'A>B', grade: 'good' });

beforeEach(async () => {
  await resetDb();
});

describe('unsaved reviews', () => {
  it('are kept per deck, in the order added', async () => {
    await addUnsaved('deck-1', review('2026-12-01T09:02:00.000Z', 'b'));
    await addUnsaved('deck-2', review('2026-12-01T09:00:00.000Z', 'x'));
    await addUnsaved('deck-1', review('2026-12-01T09:01:00.000Z', 'a'));
    expect((await listUnsaved('deck-1')).map((e) => e.key)).toEqual(['b', 'a']);
    expect((await listUnsaved('deck-2')).map((e) => e.key)).toEqual(['x']);
    expect(await listUnsaved('deck-3')).toEqual([]);
  });

  it("are added in one write, in the order given, after a deck's earlier ones (Phase 2 Q&A R19)", async () => {
    await addUnsaved('deck-1', review('2026-12-01T09:05:00.000Z', 'z'));
    await addUnsavedEvents('deck-1', [review('2026-12-01T09:02:00.000Z', 'b'), review('2026-12-01T09:01:00.000Z', 'a')]);
    await addUnsavedEvents('deck-2', []);
    expect((await listUnsaved('deck-1')).map((e) => e.key)).toEqual(['z', 'b', 'a']);
    expect(await progressDeckIds()).toEqual(['deck-1']);
  });

  it('keep every kind of event as it was given', async () => {
    const events: LogEvent[] = [
      { time: '2026-12-01T09:00:00.000Z', key: '行 · xíng', event: 'review', direction: 'A>B', grade: 'hard', typed: 'Pinyin: chá' },
      { time: '2026-12-01T09:01:00.000Z', key: 'a', event: 'rename', newKey: 'b' },
      { time: '2026-12-01T09:02:00.000Z', key: '', event: 'rename-side', from: 'A', to: 'C' },
    ];
    for (const e of events) await addUnsaved('d', e);
    expect(await listUnsaved('d')).toEqual(events);
  });
});

describe('the cached committed log', () => {
  it('is stored per deck with its sha and the lines it cannot read, and replaced on the next put (start council reliability 3)', async () => {
    const problem = { kind: 'unreadable' as const, line: 2, message: '"great" is not a grade (again, hard, good or easy).' };
    expect(await getLog('deck-1')).toBeUndefined();
    const read = { readAt: '2026-12-02T08:00:00.000Z' };
    const checked = { ...read, checkedAt: read.readAt };
    await putLog('deck-1', [review('2026-12-01T09:00:00.000Z', 'a')], 'a'.repeat(40), [], read);
    await putLog('deck-2', [review('2026-12-01T09:00:00.000Z', 'b')], 'c'.repeat(40), [problem], read);
    await putLog('deck-3', [], null, [], read);
    expect(await getLog('deck-1')).toEqual({ events: [review('2026-12-01T09:00:00.000Z', 'a')], sha: 'a'.repeat(40), problems: [], ...checked, stale: false });
    expect(await getLog('deck-2')).toEqual({ events: [review('2026-12-01T09:00:00.000Z', 'b')], sha: 'c'.repeat(40), problems: [problem], ...checked, stale: false });
    expect(await getLog('deck-3')).toEqual({ events: [], sha: null, problems: [], ...checked, stale: false });
    await putLog('deck-2', [], 'b'.repeat(40), [], { readAt: null, checkedAt: null, stale: 'changed' });
    expect(await getLog('deck-2')).toEqual({ events: [], sha: 'b'.repeat(40), problems: [], readAt: null, checkedAt: null, stale: 'changed' });
    await putLog('deck-3', [], null, [], { ...read, checkedAt: '2026-12-02T09:00:00.000Z', stale: 'unreached' });
    expect(await getLog('deck-3')).toEqual({ events: [], sha: null, problems: [], ...read, checkedAt: '2026-12-02T09:00:00.000Z', stale: 'unreached' });
  });

  it('keeps when it was read, now unless given, and reads a record from before that as never read (Phase 2 Q&A R20)', async () => {
    const before = Date.now();
    await putLog('deck-1', [], null);
    const readAt = (await getLog('deck-1'))?.readAt ?? '';
    expect(Date.parse(readAt)).toBeGreaterThanOrEqual(before);
    expect((await getLog('deck-1'))?.checkedAt).toBe(readAt);
    await (await openDb()).put('logs', { deckId: 'deck-2', events: [], sha: 'a'.repeat(40), problems: [] });
    expect(await getLog('deck-2')).toEqual({ events: [], sha: 'a'.repeat(40), problems: [], readAt: null, checkedAt: null, stale: false });
  });

  it("confirmLog writes a check only while the record is the copy that was read, and never clears 'changed' (the wave 4a standards review's M1)", async () => {
    const READ = '2026-12-02T08:00:00.000Z';
    const NOW = '2026-12-02T10:00:00.000Z';
    await putLog('deck-1', [review('2026-12-01T09:00:00.000Z', 'a')], 'a'.repeat(40), [], { readAt: READ, stale: 'unreached' });
    const seen = { sha: 'a'.repeat(40), readAt: READ };
    expect(await confirmLog('deck-1', seen, NOW)).toBe(true);
    expect(await getLog('deck-1')).toEqual({ events: [review('2026-12-01T09:00:00.000Z', 'a')], sha: 'a'.repeat(40), problems: [], readAt: READ, checkedAt: NOW, stale: false });
    // Another tab, on its own connection, keeps a newer read: the check of the older copy is dropped.
    const other = await openDB(DB_NAME, DB_VERSION);
    await other.put('logs', { deckId: 'deck-1', events: [], sha: 'b'.repeat(40), problems: [], readAt: NOW, checkedAt: NOW, stale: false });
    other.close();
    expect(await confirmLog('deck-1', seen, '2026-12-02T11:00:00.000Z')).toBe(false);
    expect(await getLog('deck-1')).toMatchObject({ sha: 'b'.repeat(40), readAt: NOW, checkedAt: NOW });
    // A newer reason that the log changed stays; so does no record at all.
    await putLog('deck-1', [], 'b'.repeat(40), [], { readAt: NOW, stale: 'changed' });
    expect(await confirmLog('deck-1', { sha: 'b'.repeat(40), readAt: NOW }, '2026-12-02T11:00:00.000Z')).toBe(false);
    expect(await getLog('deck-1')).toMatchObject({ stale: 'changed' });
    expect(await confirmLog('deck-2', seen, NOW)).toBe(false);
    expect(await getLog('deck-2')).toBeUndefined();
  });

  it("reads a record from before the Phase 2 end as today's: checked when it was read, a true stale as changed, and notes by kind (the end council's simplicity 1 and 3)", async () => {
    const readAt = '2026-12-02T08:00:00.000Z';
    const tooLarge = 'hsk1/ch3.reviews.tsv is over 10 MB, the most this app reads, so it isn\'t read.';
    const unreadable = '"great" is not a grade (again, hard, good or easy).';
    await (await openDb()).put('logs', { deckId: 'deck-1', events: [], sha: 'a'.repeat(40), problems: [{ line: 0, message: tooLarge }], readAt, stale: true });
    await (await openDb()).put('logs', { deckId: 'deck-2', events: [], sha: 'b'.repeat(40), problems: [{ line: 2, message: unreadable }], readAt, stale: false });
    expect(await getLog('deck-1')).toEqual({ events: [], sha: 'a'.repeat(40), problems: [{ kind: 'too-large', line: 0, message: tooLarge }], readAt, checkedAt: readAt, stale: 'changed' });
    expect(await getLog('deck-2')).toEqual({ events: [], sha: 'b'.repeat(40), problems: [{ kind: 'unreadable', line: 2, message: unreadable }], readAt, checkedAt: readAt, stale: false });
  });
});

describe('progress the device holds', () => {
  it('lists every deck id with unsaved events or a cached log, once', async () => {
    await addUnsaved('b', review('2026-12-01T09:00:00.000Z', 'x'));
    await addUnsaved('b', review('2026-12-01T09:01:00.000Z', 'y'));
    await putLog('a', [], null);
    await putLog('b', [], null);
    expect(await progressDeckIds()).toEqual(['a', 'b']);
  });

  it('reads both stores in one transaction, so a newer version taking the database midway fails nothing (Task 8 review, F2)', async () => {
    const ids = Array.from({ length: 40 }, (_, i) => `deck-${String(i).padStart(2, '0')}`);
    for (const id of ids) await addUnsaved(id, review('2026-12-01T09:00:00.000Z', 'x'));
    await putLog('logged', [], null);
    const reading = progressDeckIds();
    // Another tab opens a newer version while the device's events are read: this tab gives way (council R4).
    const newer = openDB('flashcards', 3);
    try {
      expect(await reading).toEqual([...ids, 'logged']);
      await expect(openDb()).rejects.toBeInstanceOf(SupersededError);
    } finally {
      (await newer).close();
    }
  });
});

describe('"This repo\'s progress is mine" (S55: no repo is, until the learner says so)', () => {
  it('is kept per repo, whatever the case, branch or folder it was named with', async () => {
    expect(await isMine({ owner: 'Deck-Owner', repo: 'Decks' })).toBe(false);
    await setMine({ owner: 'Deck-Owner', repo: 'Decks', branch: 'main', folder: 'hsk1' }, true);
    await setMine({ owner: 'deck-owner', repo: 'other' }, true);
    expect(await isMine({ owner: 'deck-owner', repo: 'decks' })).toBe(true);
    expect(await isMine({ owner: 'deck-owner', repo: 'decks-2' })).toBe(false);
    await setMine({ owner: 'deck-owner', repo: 'DECKS' }, false);
    expect(await isMine({ owner: 'Deck-Owner', repo: 'Decks' })).toBe(false);
    expect(await isMine({ owner: 'Deck-Owner', repo: 'Other' })).toBe(true);
  });

  it("forgets the repo's cached logs when the answer is no, every branch and spelling, and nothing else (S55; Task 9's review, standards I1)", async () => {
    const logged = [review('2026-11-20T09:00:00.000Z', 'x')];
    await setMine({ owner: 'Deck-Owner', repo: 'Decks' }, true);
    await putLog('Deck-Owner/Decks@main:a.txt', logged, 'sha-1');
    await putLog('deck-owner/decks@dev:b.txt', logged, 'sha-2');
    await putLog('deck-owner/decks-2@main:a.txt', logged, 'sha-3');
    await putLog('local:a.txt', logged, 'sha-4');
    await addUnsaved('Deck-Owner/Decks@main:a.txt', review('2026-12-01T09:00:00.000Z', 'x'));
    await setMine({ owner: 'deck-owner', repo: 'DECKS' }, true);
    expect(await getLog('Deck-Owner/Decks@main:a.txt')).toBeDefined();
    await setMine({ owner: 'deck-owner', repo: 'DECKS' }, false);
    expect(await getLog('Deck-Owner/Decks@main:a.txt')).toBeUndefined();
    expect(await getLog('deck-owner/decks@dev:b.txt')).toBeUndefined();
    expect(await getLog('deck-owner/decks-2@main:a.txt')).toBeDefined();
    expect(await getLog('local:a.txt')).toBeDefined();
    expect(await listUnsaved('Deck-Owner/Decks@main:a.txt')).toHaveLength(1);
  });

  it('counts a record that is not a list of repos as none, and the next answer replaces it (fails closed)', async () => {
    await (await openDb()).put('meta', { 'deck-owner/decks': true } as unknown as string[], 'mine');
    expect(await isMine({ owner: 'deck-owner', repo: 'decks' })).toBe(false);
    await setMine({ owner: 'deck-owner', repo: 'other' }, true);
    expect(await isMine({ owner: 'deck-owner', repo: 'other' })).toBe(true);
    expect(await isMine({ owner: 'deck-owner', repo: 'decks' })).toBe(false);
  });
});

describe('the database upgrade', () => {
  async function phase1Database() {
    const v1 = await openDB('flashcards', 1, {
      upgrade(db) {
        db.createObjectStore('decks', { keyPath: 'id' });
        db.createObjectStore('media', { keyPath: 'url' });
        db.createObjectStore('meta');
      },
      // As Phase 1's openDb does (council R4): give way when a newer version opens.
      blocking() {
        v1.close();
      },
    });
    await v1.put('decks', { id: 'kept' });
    return v1;
  }

  it('adds the two stores to a Phase 1 database and keeps its decks', async () => {
    (await phase1Database()).close();
    await addUnsaved('kept', review('2026-12-01T09:00:00.000Z', 'a'));
    const db = await openDb();
    expect(db.version).toBe(2);
    expect(await db.get('decks', 'kept')).toEqual({ id: 'kept' });
    expect(await listUnsaved('kept')).toHaveLength(1);
  });

  it('upgrades while another tab still has version 1 open (council R4)', async () => {
    await phase1Database();
    await addUnsaved('kept', review('2026-12-01T09:00:00.000Z', 'a'));
    const db = await openDb();
    expect(db.version).toBe(2);
    expect(await db.get('decks', 'kept')).toEqual({ id: 'kept' });
  });
});
