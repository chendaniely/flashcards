import { afterEach, describe, expect, it, vi } from 'vitest';
import { FakeGitHub } from '../test/fake-github';
import { request, REQUEST_TIMEOUT_MS, requestJson } from './client';
import { FileTooLargeError, NotFoundError, RateLimitError, RequestTimeoutError, StatusError } from './errors';
import { rawPrefix, rawUrl, repoPathFromRawUrl } from './raw';
import { defaultBranch, forkOf, listFiles, listTree, readBytes, readText } from './repo';

/** A fake api.github.com with these repos, in place of the global fetch. */
function github(...repos: ConstructorParameters<typeof FakeGitHub>[0]['repos']): FakeGitHub {
  const fake = new FakeGitHub({ repos });
  vi.stubGlobal('fetch', vi.fn(fake.fetch));
  return fake;
}

afterEach(() => {
  vi.useRealTimers();
});

describe('listFiles', () => {
  it('S11: lists the files in a folder of the default branch, from one tree request', async () => {
    const fake = github({
      owner: 'learner',
      repo: 'chinese-decks',
      branch: 'main',
      files: [
        { path: 'README.md', text: '# Decks\n' },
        { path: 'hsk1/chapter-1.txt', text: '#columns:A|B\n' },
        { path: 'hsk1/audio/nihao.mp3', text: 'ID3' },
        { path: 'hsk10/x.txt', text: 'x' },
      ],
    });
    expect((await listFiles({ owner: 'learner', repo: 'chinese-decks', folder: 'hsk1/' })).map((file) => file.path)).toEqual([
      'hsk1/audio/nihao.mp3',
      'hsk1/chapter-1.txt',
    ]);
    expect(fake.requests).toEqual(['/repos/learner/chinese-decks', '/repos/learner/chinese-decks/git/trees/main?recursive=1']);
  });

  it('asks for the default branch once per repo', async () => {
    const fake = github({ owner: 'learner', repo: 'once', branch: 'trunk', files: [] });
    expect(await defaultBranch({ owner: 'learner', repo: 'once' })).toBe('trunk');
    expect(await defaultBranch({ owner: 'Learner', repo: 'Once' })).toBe('trunk');
    expect(fake.requests).toHaveLength(1);
  });

  it("names the repo a fork was made from, from the answer defaultBranch reads, asked once per repo (Task 9's review, standards I4)", async () => {
    const fake = github(
      { owner: 'learner', repo: 'course-fork', branch: 'main', fork: { owner: 'teacher', repo: 'course' }, files: [] },
      { owner: 'teacher', repo: 'course', branch: 'main', files: [] },
    );
    expect(await defaultBranch({ owner: 'learner', repo: 'course-fork' })).toBe('main');
    expect(await forkOf({ owner: 'Learner', repo: 'Course-Fork' })).toEqual({ owner: 'teacher', repo: 'course' });
    expect(await forkOf({ owner: 'teacher', repo: 'course' })).toBeNull();
    expect(fake.requests).toEqual(['/repos/learner/course-fork', '/repos/teacher/course']);
  });

  it('R19: an empty repo has no files, and a truncated tree says so', async () => {
    const fake = github({ owner: 'learner', repo: 'new', branch: 'main', files: [] });
    fake.answer('/repos/learner/new/git/trees/main', { status: 409, body: { message: 'Git Repository is empty.' } });
    expect(await listFiles({ owner: 'learner', repo: 'new', branch: 'main' })).toEqual([]);
    fake.answer('/repos/learner/new/git/trees/main', { status: 200, body: { truncated: true, tree: [{ path: 'a.txt', type: 'blob', sha: 's1', size: 3 }] } });
    expect(await listTree({ owner: 'learner', repo: 'new', branch: 'main' })).toEqual({ files: [{ path: 'a.txt', sha: 's1', size: 3 }], truncated: true });
  });
});

describe('listTree sizes', () => {
  it('S16: a tree entry with a missing or non-numeric size is Infinity, so a size cap refuses it', async () => {
    const fake = github({ owner: 'learner', repo: 'sizes', branch: 'main', files: [] });
    fake.answer('/repos/learner/sizes/git/trees/main', {
      status: 200,
      body: { truncated: false, tree: [{ path: 'a.txt', type: 'blob', sha: 's1' }, { path: 'b.txt', type: 'blob', sha: 's2', size: '3' }, { path: 'c.txt', type: 'blob', sha: 's3', size: 3 }] },
    });
    const { files } = await listTree({ owner: 'learner', repo: 'sizes', branch: 'main' });
    expect(files.map((file) => file.size)).toEqual([Infinity, Infinity, 3]);
  });
});

describe('readText and readBytes', () => {
  it('decode a UTF-8 file from the contents API, with its sha', async () => {
    const fake = github({ owner: 'learner', repo: 'decks', branch: 'main', files: [{ path: 'hsk1/chapter 1.txt', text: '#columns:English|Hanzi\nhello|你好\n' }] });
    expect(await readText({ owner: 'learner', repo: 'decks', branch: 'main' }, 'hsk1/chapter 1.txt')).toEqual({
      text: '#columns:English|Hanzi\nhello|你好\n',
      sha: fake.sha('learner', 'decks', 'hsk1/chapter 1.txt'),
    });
    expect(fake.requests).toEqual(['/repos/learner/decks/contents/hsk1/chapter%201.txt?ref=main']);
  });

  it('fall back to the blobs API for a file over 1 MB', async () => {
    const big = Buffer.alloc(1_100_000, 7);
    const fake = github({ owner: 'learner', repo: 'decks', branch: 'main', files: [{ path: 'media/big.png', bytes: big }] });
    const { bytes, sha } = await readBytes({ owner: 'learner', repo: 'decks', branch: 'main' }, 'media/big.png');
    expect(bytes.length).toBe(big.length);
    expect(sha).toBe(fake.sha('learner', 'decks', 'media/big.png'));
    expect(fake.requests[1]).toBe(`/repos/learner/decks/git/blobs/${sha}`);
  });

  it('S16: refuse a file over 10 MB before asking for its bytes', async () => {
    const fake = github({ owner: 'learner', repo: 'decks', branch: 'main', files: [] });
    fake.answer('/repos/learner/decks/contents/media/huge.mp3', { status: 200, body: { type: 'file', sha: 'h1', size: 12_000_000, encoding: 'none', content: '' } });
    await expect(readBytes({ owner: 'learner', repo: 'decks', branch: 'main' }, 'media/huge.mp3')).rejects.toBeInstanceOf(FileTooLargeError);
    expect(fake.requests).toHaveLength(1);
  });

  it('M4: refuse a file that does not say its size, or whose bytes are over the cap', async () => {
    const fake = github({ owner: 'learner', repo: 'decks', branch: 'main', files: [] });
    fake.answer('/repos/learner/decks/contents/a.txt', { status: 200, body: { type: 'file', sha: 'h1', encoding: 'base64', content: 'aGk=' } });
    await expect(readBytes({ owner: 'learner', repo: 'decks', branch: 'main' }, 'a.txt')).rejects.toBeInstanceOf(NotFoundError);
    fake.answer('/repos/learner/decks/contents/b.txt', {
      status: 200,
      body: { type: 'file', sha: 'h2', size: 1, encoding: 'base64', content: Buffer.alloc(10_000_001).toString('base64') },
    });
    await expect(readBytes({ owner: 'learner', repo: 'decks', branch: 'main' }, 'b.txt')).rejects.toBeInstanceOf(FileTooLargeError);
  });

  it('M5: encode the blob sha in the path', async () => {
    const fake = github({ owner: 'learner', repo: 'decks', branch: 'main', files: [] });
    fake.answer('/repos/learner/decks/contents/c.txt', { status: 200, body: { type: 'file', sha: 'a?b#c', size: 3, encoding: 'none', content: '' } });
    await readBytes({ owner: 'learner', repo: 'decks', branch: 'main' }, 'c.txt').catch(() => undefined);
    expect(fake.requests[1]).toBe('/repos/learner/decks/git/blobs/a%3Fb%23c');
  });

  it('refuse a folder', async () => {
    const fake = github({ owner: 'learner', repo: 'decks', branch: 'main', files: [] });
    fake.answer('/repos/learner/decks/contents/hsk1', { status: 200, body: [{ type: 'file' }] });
    await expect(readText({ owner: 'learner', repo: 'decks', branch: 'main' }, 'hsk1')).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe('request', () => {
  it('sends to api.github.com only, with no cookies and no referrer', async () => {
    const fetch = vi.fn(async () => new Response('{}'));
    vi.stubGlobal('fetch', fetch);
    await request('/rate_limit');
    const [input, init] = fetch.mock.calls[0] as unknown as [URL, RequestInit];
    expect(String(input)).toBe('https://api.github.com/rate_limit');
    expect(init.credentials).toBe('omit');
    expect(init.referrerPolicy).toBe('no-referrer');
    expect(new Headers(init.headers).get('Accept')).toBe('application/vnd.github+json');
  });

  it("never answers from the browser's cache: every read is revalidated, whatever the caller asks (the Phase 2 end council's reliability 2)", async () => {
    const fetch = vi.fn(async () => new Response('{}'));
    vi.stubGlobal('fetch', fetch);
    await request('/repos/learner/decks/git/trees/main?recursive=1');
    await requestJson('/repos/learner/decks/contents/words.reviews.tsv');
    await request('/rate_limit', { cache: 'force-cache' });
    const modes = (fetch.mock.calls as unknown as [URL, RequestInit][]).map(([, init]) => init.cache);
    expect(modes).toEqual(['no-cache', 'no-cache', 'no-cache']);
  });

  it('S17: refuses, before sending, a path that could leave the API: another host, a backslash, . or ..', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    for (const path of ['//evil.example/x', 'https://evil.example/x', '/repos/a/../../user', '/repos/a/%2e%2e/b', '/repos/./b', '/repos\\a']) {
      await expect(request(path)).rejects.toThrow('Refused a request outside https://api.github.com.');
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it('I1: refuses a tab, LF, CR, trailing space or trailing control character, which URL would strip to hide a dot segment', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    for (const path of ['/repos/a/.\t./user', '/repos/a/.\n./b', '/repos/a/..\r', '/repos/o/r/contents/x/.. ', '/repos/o/r/.\u0000', '/repos/a/%E0%A4%A']) {
      await expect(request(path)).rejects.toThrow('Refused a request outside https://api.github.com.');
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it('I2: gives up when the body stalls after the headers', async () => {
    vi.useFakeTimers();
    const stalled = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('{"a":'));
      },
    });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(stalled)));
    const pending = requestJson('/repos/learner/stalled-body').catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
    expect(await pending).toBeInstanceOf(RequestTimeoutError);
  });

  /** A body sent in parts, `gapMs` apart; with `stall`, it sends nothing more after the last part and never ends. */
  function slowBody(parts: string[], gapMs: number, { stall = false } = {}): ReadableStream<Uint8Array> {
    let sent = 0;
    return new ReadableStream<Uint8Array>({
      async pull(controller) {
        if (sent === parts.length) return new Promise<void>(() => undefined);
        if (sent > 0) await new Promise((resolve) => setTimeout(resolve, gapMs));
        controller.enqueue(new TextEncoder().encode(parts[sent]));
        sent += 1;
        if (sent === parts.length && !stall) controller.close();
      },
    });
  }

  it('idle deadline: a slow but steady body is read in full, however long it takes in total', async () => {
    vi.useFakeTimers();
    const parts = ['{"name":', '"a slow', ' answer",', '"size":', '5}'];
    vi.stubGlobal('fetch', vi.fn(async () => new Response(slowBody(parts, 20_000))));
    const pending = requestJson('/repos/learner/slow-body').catch((e: unknown) => e);
    // Five parts 20 seconds apart: 80 seconds in all, never 30 without a byte.
    await vi.advanceTimersByTimeAsync(4 * 20_000);
    expect(await pending).toEqual({ name: 'a slow answer', size: 5 });
  });

  it('idle deadline: a body that stops sending is abandoned 30 seconds after its last part', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn(async () => new Response(slowBody(['{"a":', '1,', '"b":'], 20_000, { stall: true }))));
    let settled = false;
    const pending = requestJson('/repos/learner/stops')
      .catch((e: unknown) => e)
      .finally(() => {
        settled = true;
      });
    // The last part arrives at 40 seconds.
    await vi.advanceTimersByTimeAsync(40_000 + REQUEST_TIMEOUT_MS - 1);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await pending).toBeInstanceOf(RequestTimeoutError);
  });

  it('M3: a body that is not JSON gets a fixed sentence, not a quote of it', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<!DOCTYPE html><p>secret</p>')));
    const error = await requestJson('/repos/learner/html').catch((e: unknown) => e);
    expect((error as Error).message).toBe("GitHub's answer (200) for /repos/learner/html wasn't valid JSON.");
  });

  it('maps a 404 to NotFoundError', async () => {
    github();
    await expect(listFiles({ owner: 'learner', repo: 'missing', branch: 'main' })).rejects.toBeInstanceOf(NotFoundError);
  });

  it('maps the hourly limit to RateLimitError with the reset time', async () => {
    const fake = github();
    fake.answer('/repos/learner/busy', { status: 403, body: { message: 'API rate limit exceeded' }, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1764547200' } });
    const error = await defaultBranch({ owner: 'learner', repo: 'busy' }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(RateLimitError);
    expect((error as RateLimitError).resetAt.toISOString()).toBe('2025-12-01T00:00:00.000Z');
  });

  it('T13: a 403 with no requests left and no reset time is the hourly limit, reset at the latest in an hour', async () => {
    vi.useFakeTimers({ now: new Date('2026-11-30T12:00:00Z'), toFake: ['Date'] });
    const fake = github();
    fake.answer('/repos/learner/spent', { status: 403, body: { message: 'API rate limit exceeded' }, headers: { 'x-ratelimit-remaining': '0' } });
    const error = await defaultBranch({ owner: 'learner', repo: 'spent' }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(RateLimitError);
    expect((error as RateLimitError).resetAt.toISOString()).toBe('2026-11-30T13:00:00.000Z');
  });

  it("T13: the limit's own message gives the reset time in local time, as the Library's does", () => {
    const resetAt = new Date('2026-11-30T18:30:00Z');
    const local = resetAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    expect(new RateLimitError(resetAt).message).toBe(`GitHub's hourly request limit is used up; it resets at ${local}.`);
  });

  it('maps a 429 with retry-after to RateLimitError', async () => {
    vi.useFakeTimers({ now: new Date('2026-11-30T12:00:00Z'), toFake: ['Date'] });
    const fake = github();
    fake.answer('/repos/learner/slow', { status: 429, body: {}, headers: { 'retry-after': '60' } });
    const error = await defaultBranch({ owner: 'learner', repo: 'slow' }).catch((e: unknown) => e);
    expect((error as RateLimitError).resetAt.toISOString()).toBe('2026-11-30T12:01:00.000Z');
  });

  it('names the status and path of any other failure, as StatusError', async () => {
    const fake = github();
    fake.answer('/repos/learner/broken', { status: 500, body: {} });
    const error = await defaultBranch({ owner: 'learner', repo: 'broken' }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(StatusError);
    expect((error as StatusError).status).toBe(500);
    expect((error as Error).message).toBe('GitHub answered 500 for /repos/learner/broken.');
  });

  it('R10: gives up after 30 seconds with RequestTimeoutError', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_input: URL, init: RequestInit) =>
          new Promise((_resolve, reject) => init.signal?.addEventListener('abort', () => reject(init.signal?.reason))),
      ),
    );
    const pending = request('/repos/learner/stalled').catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
    const error = await pending;
    expect(error).toBeInstanceOf(RequestTimeoutError);
    expect((error as Error).message).toBe('GitHub sent nothing for 30 seconds. Check the connection, then try again.');
  });
});

describe('raw URLs', () => {
  const ref = { owner: 'learner', repo: 'decks', branch: 'feature/x' };

  it('name a branch\'s files, and map a URL back to its repo path only inside that branch', () => {
    expect(rawPrefix(ref)).toBe('https://raw.githubusercontent.com/learner/decks/feature/x/');
    expect(rawUrl(ref, 'hsk 1/a.txt')).toBe('https://raw.githubusercontent.com/learner/decks/feature/x/hsk%201/a.txt');
    expect(repoPathFromRawUrl('https://raw.githubusercontent.com/learner/decks/feature/x/media/cat%201.png', ref)).toBe('media/cat 1.png');
    expect(repoPathFromRawUrl('https://raw.githubusercontent.com/someone/else/main/cat.png', ref)).toBeNull();
    expect(repoPathFromRawUrl('https://raw.githubusercontent.com/learner/decks/feature/x/bad%E0%A4%A.png', ref)).toBeNull();
  });
});
