import { openDB } from 'idb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Deck } from '../format';
import {
  askPersistentStorage,
  DB_NAME,
  DB_VERSION,
  DEFAULT_SETTINGS,
  forgetSkipped,
  getDeck,
  getMedia,
  getPracticeChoices,
  getReviewChoices,
  getSettings,
  getSkipped,
  listDecks,
  listRepos,
  localMediaKey,
  mediaKey,
  MediaTypeError,
  onDbTrouble,
  openDb,
  putDeck,
  putImport,
  putMedia,
  removeDeck,
  resetDb,
  savePracticeChoices,
  saveRepos,
  saveReviewChoices,
  saveSettings,
  saveSkipped,
  sniffMediaType,
  SupersededError,
} from '.';
import type { LoadedDeck } from '.';

const deck: Deck = {
  format: 'table',
  settings: { deck: 'HSK 1', sides: ['English', 'Hanzi'], key: ['Hanzi'], directions: [{ prompt: 'English', reveal: ['Hanzi'] }] },
  cards: [{ values: { English: 'tea', Hanzi: '茶' }, tags: [] }],
  table: { separator: '|', html: false, headerLines: true },
};

const loaded = (path: string): LoadedDeck => ({
  id: `learner/decks@main:${path}`,
  repo: { owner: 'learner', repo: 'decks', branch: 'main' },
  path,
  url: `https://raw.githubusercontent.com/learner/decks/main/${path}`,
  sha: 'b1',
  deck,
  flagged: [],
  fetchedAt: '2026-11-30T12:00:00.000Z',
});

beforeEach(async () => {
  await resetDb();
});

describe('decks', () => {
  it("putImport keeps an import's decks and media in one write, or none of them (the Phase 3 start council's reliability 5)", async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const file = { key: localMediaKey('local:a.txt', 'media/a.png'), type: 'image/png' as const, bytes: png };
    await putImport([loaded('a.txt'), loaded('b.txt')], [file]);
    expect((await listDecks()).map((d) => d.path)).toEqual(['a.txt', 'b.txt']);
    expect((await getMedia(file.key))?.type).toBe('image/png');
    await resetDb();
    // A record the store can't keep (a function can't be stored) after a good one: neither is kept.
    const unkeepable = { ...loaded('d.txt'), fetchedAt: (() => '') as unknown as string };
    await expect(putImport([loaded('c.txt'), unkeepable], [file])).rejects.toThrow();
    expect(await listDecks()).toEqual([]);
    expect(await getMedia(file.key)).toBeUndefined();
  });

  it("putImport keeps none of an import when the device refuses a later write as it runs, not only one thrown at its put (Task 7a's review, S-M9)", async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const file = { key: localMediaKey('local:a.txt', 'media/a.png'), type: 'image/png' as const, bytes: png };
    // IndexedDB's own put, wrapped: b.txt's write lands after the media's and a.txt's, then its
    // transaction aborts, as a full quota aborts it.
    const proto = IDBObjectStore.prototype;
    const put = Object.getOwnPropertyDescriptor(proto, 'put')?.value as IDBObjectStore['put'];
    proto.put = function (this: IDBObjectStore, value: unknown, key?: IDBValidKey) {
      const request = put.call(this, value, key);
      if (typeof value === 'object' && value !== null && 'id' in value && value.id === loaded('b.txt').id) request.addEventListener('success', () => request.transaction?.abort());
      return request;
    };
    try {
      await expect(putImport([loaded('a.txt'), loaded('b.txt'), loaded('c.txt')], [file])).rejects.toThrow();
    } finally {
      proto.put = put;
    }
    expect(await listDecks()).toEqual([]);
    expect(await getMedia(file.key)).toBeUndefined();
  });

  it("putImport writes over only what it was shown: a deck that appeared, or one shown that changed since, keeps the whole import out (Task 7a's review, S-I2)", async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const file = { key: localMediaKey('local:b.txt', 'media/b.png'), type: 'image/png' as const, bytes: png };
    const edited = { ...loaded('a.txt'), sha: null, fetchedAt: '2026-12-01T09:30:00.000Z' };
    await putDeck(loaded('a.txt'));
    // a.txt was absent when the import read it, and is there now: nothing is written.
    expect(await putImport([loaded('b.txt'), edited], [file])).toBe('changed');
    expect(await listDecks()).toEqual([loaded('a.txt')]);
    expect(await getMedia(file.key)).toBeUndefined();
    // a.txt was shown, then another write changed it: nothing is written.
    const shown = await getDeck(loaded('a.txt').id);
    const changed = { ...loaded('a.txt'), sha: 'b2' };
    await putDeck(changed);
    expect(await putImport([loaded('b.txt'), edited], [file], shown ? [shown] : [])).toBe('changed');
    expect(await listDecks()).toEqual([changed]);
    // Still as shown: replaced, with the rest of the import.
    expect(await putImport([loaded('b.txt'), edited], [file], [changed])).toBe('kept');
    expect(await listDecks()).toEqual([edited, loaded('b.txt')]);
    expect((await getMedia(file.key))?.type).toBe('image/png');
  });

  it('keeps a deck and gives it back as it was', async () => {
    await putDeck(loaded('hsk1.txt'));
    expect(await getDeck('learner/decks@main:hsk1.txt')).toEqual(loaded('hsk1.txt'));
    expect(await getDeck('nope')).toBeUndefined();
  });

  it('lists, replaces and removes decks', async () => {
    await putDeck(loaded('b.txt'));
    await putDeck(loaded('a.txt'));
    await putDeck({ ...loaded('a.txt'), sha: 'b2' });
    expect((await listDecks()).map((d) => [d.path, d.sha])).toEqual([
      ['a.txt', 'b2'],
      ['b.txt', 'b1'],
    ]);
    await removeDeck('learner/decks@main:a.txt');
    expect((await listDecks()).map((d) => d.path)).toEqual(['b.txt']);
  });

  it('reads a deck stored before flags existed as flagging nothing', async () => {
    const old = loaded('old.txt') as Partial<LoadedDeck>;
    delete old.flagged;
    await (await openDb()).put('decks', old as LoadedDeck);
    expect((await getDeck(loaded('old.txt').id))?.flagged).toEqual([]);
    expect((await listDecks()).map((d) => d.flagged)).toEqual([[]]);
  });
});

describe('media', () => {
  const MP3 = new Uint8Array([0x49, 0x44, 0x33, 4, 0, 0]);

  it('S3: keys a file by repo, branch, path and blob sha, or by local deck', () => {
    expect(mediaKey({ owner: 'learner', repo: 'decks', branch: 'main' }, 'hsk1/audio/nihao.mp3', 'abc123')).toBe('learner/decks@main:hsk1/audio/nihao.mp3#abc123');
    expect(mediaKey({ owner: 'learner', repo: 'decks', branch: 'main' }, 'hsk1/audio/nihao.mp3', null)).toBe('learner/decks@main:hsk1/audio/nihao.mp3');
    expect(localMediaKey('local:pasted.txt', 'media/cat.png')).toBe('local:local:pasted.txt:media/cat.png');
  });

  it('S3: two different files never share a key', () => {
    const repo = { owner: 'learner', repo: 'decks', branch: 'main' };
    expect(mediaKey(repo, 'a#b', null)).not.toBe(mediaKey(repo, 'a', 'b'));
    expect(mediaKey({ owner: 'learner', repo: 'decks' }, 'x', null)).not.toBe(mediaKey({ ...repo, branch: '' }, 'x', null));
    expect(mediaKey({ owner: 'learner', repo: 'decks' }, 'main:x', null)).not.toBe(mediaKey(repo, 'x', null));
    expect(mediaKey(repo, 'a@b.png', null)).toBe('learner/decks@main:a%40b.png');
  });

  it('keeps a file by its key and gives back a Blob typed by its bytes', async () => {
    const key = mediaKey({ owner: 'learner', repo: 'decks', branch: 'main' }, 'audio/nihao.mp3', 'abc123');
    expect(await getMedia(key)).toBeUndefined();
    // Given back typed, so a first showing needn't read it again (simplicity 10).
    expect((await putMedia(key, new Blob([MP3], { type: 'text/html' }))).type).toBe('audio/mpeg');
    const blob = await getMedia(key);
    expect(blob?.type).toBe('audio/mpeg');
    expect([...new Uint8Array(await blob!.arrayBuffer())]).toEqual([...MP3]);
  });

  it('S5: refuses anything that is not a picture or sound on the list, whatever it claims', async () => {
    await expect(putMedia('k', new Blob(['<html><script>alert(1)</script>'], { type: 'image/png' }))).rejects.toBeInstanceOf(MediaTypeError);
    expect(await getMedia('k')).toBeUndefined();
  });

  it('S5: knows each allowed type by its bytes', () => {
    const bytes = (...values: (number | string)[]) => new Uint8Array(values.flatMap((v) => (typeof v === 'string' ? [...v].map((c) => c.charCodeAt(0)) : [v])));
    expect(sniffMediaType(bytes(0x89, 'PNG', 0x0d, 0x0a, 0x1a, 0x0a))).toBe('image/png');
    expect(sniffMediaType(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('image/jpeg');
    expect(sniffMediaType(bytes('GIF89a'))).toBe('image/gif');
    expect(sniffMediaType(bytes('RIFF', 0, 0, 0, 0, 'WEBP'))).toBe('image/webp');
    expect(sniffMediaType(bytes('RIFF', 0, 0, 0, 0, 'WAVE'))).toBe('audio/wav');
    expect(sniffMediaType(bytes('OggS'))).toBe('audio/ogg');
    expect(sniffMediaType(bytes(0, 0, 0, 0x20, 'ftypM4A '))).toBe('audio/mp4');
    expect(sniffMediaType(bytes(0, 0, 0, 0x20, 'ftypisom'))).toBeNull();
    expect(sniffMediaType(bytes(0, 0, 0, 0x20, 'ftypmp42'))).toBeNull();
    expect(sniffMediaType(bytes('ID3'))).toBe('audio/mpeg');
    expect(sniffMediaType(bytes('<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBe('image/svg+xml');
    expect(sniffMediaType(bytes('<html><svg>'))).toBeNull();
    expect(sniffMediaType(bytes('%PDF-1.7'))).toBeNull();
  });
});

describe('trouble opening the database', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('R4: a newer version opened in another tab is let in, and the app is told to reload', async () => {
    const troubles: string[] = [];
    const stop = onDbTrouble((trouble) => troubles.push(trouble));
    await putDeck(loaded('a.txt'));
    const newer = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open(DB_NAME, DB_VERSION + 1);
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    expect(troubles).toEqual(['blocking']);
    newer.close();
    stop();
  });

  it('R3: once a newer version has the database, each later open rejects with SupersededError and reports blocking, never failed', async () => {
    const troubles: string[] = [];
    const stop = onDbTrouble((trouble) => troubles.push(trouble));
    await openDb();
    const newer = await openDB(DB_NAME, DB_VERSION + 1);
    try {
      expect(troubles).toEqual(['blocking']);
      await expect(openDb()).rejects.toBeInstanceOf(SupersededError);
      await expect(listDecks()).rejects.toBeInstanceOf(SupersededError);
      await Promise.resolve();
      expect(troubles).toEqual(['blocking', 'blocking', 'blocking']);
    } finally {
      newer.close();
      stop();
    }
  });

  it('R4: a refused open is reported, and the next call tries again', async () => {
    const troubles: string[] = [];
    const stop = onDbTrouble((trouble) => troubles.push(trouble));
    const real = indexedDB;
    vi.stubGlobal('indexedDB', {
      open: () => {
        throw new DOMException('refused', 'InvalidStateError');
      },
    });
    await expect(openDb()).rejects.toThrow();
    await Promise.resolve();
    expect(troubles).toEqual(['failed']);
    vi.stubGlobal('indexedDB', real);
    await expect(openDb()).resolves.toBeTruthy();
    stop();
  });
});

describe('persistent storage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('R22: asks the browser to keep the storage, once it is not kept already', async () => {
    const persist = vi.fn(async () => true);
    vi.stubGlobal('navigator', { storage: { persisted: async () => false, persist } });
    expect(await askPersistentStorage()).toBe(true);
    expect(persist).toHaveBeenCalledTimes(1);
  });
});

describe('skipped-file memos', () => {
  it("Task 0a: forgetSkipped(ref) forgets a repo's memos on every branch, the repo in any case, and nothing else", async () => {
    const memo = { 'README.md': { sha: 's1', reason: 'No front matter.' } };
    const gone = ['learner/decks@main:', 'learner/decks@feature/x:', 'Learner/Decks@dev:'];
    const kept = ['learner/decks-2@main:', 'other/decks@main:'];
    for (const prefix of [...gone, ...kept]) await saveSkipped(prefix, memo);
    await saveSettings({ ...DEFAULT_SETTINGS, theme: 'dark' });
    await forgetSkipped({ owner: 'learner', repo: 'decks' });
    for (const prefix of gone) expect(await getSkipped(prefix)).toEqual({});
    for (const prefix of kept) expect(await getSkipped(prefix)).toEqual(memo);
    expect(await getSettings()).toEqual({ ...DEFAULT_SETTINGS, theme: 'dark' });
  });
});

describe('settings and repos', () => {
  it('starts from the defaults and keeps what is saved', async () => {
    expect(await getSettings()).toEqual(DEFAULT_SETTINGS);
    // Online voices start undecided: the first Play that needs one asks (phase Q&A item 1).
    expect(DEFAULT_SETTINGS).toEqual({ newPerDay: 20, retention: 0.9, autoplay: true, allowOnlineVoices: null, theme: 'system', autoSave: true });
    await saveSettings({ ...DEFAULT_SETTINGS, allowOnlineVoices: true, theme: 'dark' });
    expect(await getSettings()).toEqual({ ...DEFAULT_SETTINGS, allowOnlineVoices: true, theme: 'dark' });
  });

  it("goal F2: keeps Practice's last choices, none at first", async () => {
    expect(await getPracticeChoices()).toBeNull();
    const choices = { deckIds: ['hsk'], start: { kind: 'side', side: 'Hanzi' }, hidden: ['Example'], order: 'deck', reveal: 'all', typed: ['Pinyin'] } as const;
    await savePracticeChoices({ ...choices, deckIds: [...choices.deckIds], hidden: [...choices.hidden], typed: [...choices.typed] });
    expect(await getPracticeChoices()).toEqual(choices);
  });

  it("keeps Review's choices, none at first; a record not of their shape reads as none, never throwing later (fails closed; final review, standards M9)", async () => {
    expect(await getReviewChoices()).toBeNull();
    await saveReviewChoices({ leftOut: ['a'], added: ['b'] });
    expect(await getReviewChoices()).toEqual({ leftOut: ['a'], added: ['b'] });
    // Another version's record, then a rollback: Review's render would throw at choices.leftOut.includes on every visit.
    for (const record of [{ leftOut: 'a', added: [] }, { leftOut: ['a'] }, { leftOut: ['a'], added: [2] }, { ticked: ['a'] }, { ticked: ['a'], unticked: [2] }, ['a'], 'review', null]) {
      await (await openDb()).put('meta', record as unknown as string[], 'review');
      expect(await getReviewChoices()).toBeNull();
    }
  });

  it("reads Review's choices kept in the shape before Phase 2's end (the decks ticked in, every other deck then present unticked) as they were shown: the unticked left out, the ticked kept in (Dan, phase 2 Q&A item 4)", async () => {
    await (await openDb()).put('meta', { ticked: ['recipe', 'ch1'], unticked: ['ch2'] } as unknown as string[], 'review');
    expect(await getReviewChoices()).toEqual({ leftOut: ['ch2'], added: ['recipe', 'ch1'] });
  });

  it("reads this app's recipe decks in an old record's unticked as not left out, so they come back once no other deck is on the device (the wave 4b standards review's M2)", async () => {
    // The old shape listed every deck present and not ticked as unticked, the recipes Review then left out unasked included.
    const recipe = 'chendaniely/flashcards@main:decks/chinese/hsk1-first-words.txt';
    await (await openDb()).put('meta', { ticked: ['learner/decks@main:ch1.txt'], unticked: [recipe, 'learner/decks@main:ch2.txt', 'local:pasted-1.txt'] } as unknown as string[], 'review');
    expect(await getReviewChoices()).toEqual({ leftOut: ['learner/decks@main:ch2.txt', 'local:pasted-1.txt'], added: ['learner/decks@main:ch1.txt'] });
  });

  it('keeps the Library repo list, empty at first', async () => {
    expect(await listRepos()).toEqual([]);
    await saveRepos([{ owner: 'learner', repo: 'chinese-decks', folder: 'hsk1' }]);
    expect(await listRepos()).toEqual([{ owner: 'learner', repo: 'chinese-decks', folder: 'hsk1' }]);
  });
});
