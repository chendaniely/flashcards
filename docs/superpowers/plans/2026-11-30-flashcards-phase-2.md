# flashcards Phase 2: Sign-in and spaced repetition Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sign in with a GitHub token held in memory only, read private deck repos, and study with
FSRS-scheduled Review whose progress is a plain-text review log beside each deck: merged by union,
committed without ever overwriting, auto saved, exported and imported.

**Architecture:** `src/github/` gains the token (one module's memory, keyed by owner), the host
check inside Phase 1's `request()`, `canWrite`, and `commitFiles` over GitHub's Git Data API.
`src/progress/` is new and pure apart from its saving: the log's layout (parse, write, merge), its
replay through `ts-fsrs` keyed by (card key, prompt side), whose log counts, and saving. `src/store/`
keeps unsaved events and a cache of each committed log in IndexedDB, so Review works signed out and
offline. `src/study/review.ts` builds Review's queue; `src/ui/` adds the sign-in page, the Review
screen, the save bar, the settings and each deck's progress line.

**Tech Stack:** TypeScript 6.0.3, React 19.1.10, Vite 8.3.8, Vitest 5.1.0 with jsdom 31.0.1 and
fake-indexeddb 6.2.8, Playwright 1.65.1, idb 8.0.4 (all pinned by Phase 1); new in this phase:
`ts-fsrs` 6.0.0 (published 2026-10-28; FSRS-7; its dependency `@open-spaced-repetition/srs-kit`
1.0.0 comes with it).

**Spec:** `docs/superpowers/specs/2026-11-30-flashcards-design.md`

**Now:** Task 1: The shared GitHub fake, open.

***

## Global Constraints

Every task's requirements include these, copied from the spec.

- **The token:** "a fine-grained personal access token with "Contents: read and write" on the deck
  repos Dan picks"; "one token, one sign-in"; "Tokens are held keyed by owner inside the app, so
  more owners can be added later as a sign-in change only."
- **Memory only:** "It is held in memory only: never in `localStorage`, `sessionStorage`,
  IndexedDB, a URL, a log or an error message; cleared when the tab closes and by "Forget token".
  `src/github/` is the only module that makes requests, and with a token present it refuses any
  host but `api.github.com`." AGENTS.md adds: never in a test fixture.
- **The form:** "a sign-in form a password manager can fill (GitHub login, then the token as the
  password)."
- **Without a token:** "public repos are read-only, and progress is kept on the device, queued, and
  committed once signed in."
- **Review:** "the cards due today across the ticked decks, then new cards up to a daily limit (20
  by default). Each direction is scheduled on its own, as Anki schedules each card type."
- **Grades:** "Again, Hard, Good, Easy, on keys 1 to 4".
- **The scheduler:** "FSRS via `ts-fsrs`, target retention 90% by default, changeable."
- **The log:** "`hsk1/chapter-3.txt` → `hsk1/chapter-3.reviews.tsv`. One line per event,
  tab-separated: time (UTC, ISO 8601), key, event (`review` or `rename`), direction
  (`Prompt>Shown,…`, written in full for people reading the log; replay uses only the prompt side)
  or the new key, grade, the typed answer if any." Plus `rename-side` (old name, new name).
- **History:** tied to "the card's key and the direction's prompt side. The sides it reveals can
  change, and sides can be added, without any card starting over."
- **Whose log counts:** "a committed `.reviews.tsv` is read and replayed only when the signed-in
  token can write to its repo … Decks in this app's own repo (`decks/`, the recipes) are never
  given a committed log". Ruling, logged in the spec as decided without Dan: whether a log is
  mine is decided while signed in, and only then is it cached; Review uses a cached committed log
  whenever one exists, signed in or not, online or not.
- **Merging:** "logs merge by union, duplicates dropped, sorted by time. A commit that finds the
  file changed on GitHub fetches it, merges and tries again; it never overwrites."
- **Saving:** "auto save commits at a session's end and at most every 5 minutes; Save commits now;
  the screen shows how many reviews aren't saved yet. Progress exports as the `.tsv` and imports
  from one, merging the same way. Without write access (someone else's repo), the log stays on the
  device, with export. Commit message: `flashcards: 23 reviews of hsk1/chapter-3`."
- **Practice** "leaves the schedule alone and writes nothing".
- **GitHub's limits:** "60 requests an hour per device without a token, 5,000 with one."
- **Failure even if it works:** "review history lost without you being told"; "the token stored on
  the device, logged, or sent anywhere but `api.github.com`".
- **Dependencies:** exact versions published on or before 2026-11-16; all computing in the browser.

## Review Focus

The five inputs the spec implies but doesn't spell out that are most likely to bite, each with the
test that pins it:

1. **A committed log with a line this app can't read** (typed by hand, or a later version's event):
   Review uses the readable lines; saving refuses, naming the lines, and never rewrites the file
   without them. Task 6 `logProblems`; Task 9 "keeps the cached copy when the committed log has
   lines it can't read"; Task 10 "refuses to save over lines it can't read, and says which".
2. **Two saves at once, or a review graded while a save runs:** one commit, nothing lost, the new
   review left for the next save. Task 10 "runs one save per deck at a time" and "keeps a review
   graded while the save runs for the next save".
3. **The browser's HTTP cache:** GitHub answers with `Cache-Control: private, max-age=60`, so a
   re-read after a conflict could get the stale log and loop. Every request revalidates. Task 2
   "asks GitHub afresh each time rather than trusting the browser's cache".
4. **A key or typed answer holding a tab, a line break or a backslash:** escaped in the log and
   read back unchanged. Task 6 "escapes tabs, line breaks and backslashes inside a field".
5. **Dan's own deck in a new tab, signed out or offline:** the token is gone, but his schedule
   isn't: the cached committed log is replayed, and reviews made meanwhile commit at the next
   signed-in save. Task 9 "signed out and offline: a deck with a cached log replays it …"; Task 10
   "reviews made signed out are committed at the next save signed in with write access".

***

### Task 1: The shared GitHub fake

**Tier:** 3 · **Scenarios:** none of its own; it is the GitHub that S17, S19, S21, S23–S26 and S55's
tests run against (Tier 3: test-only code)

Listing run: 2026-11-30, in a scratch build of Phase 1's listings as its plan writer ran them that day (all green there: 190 unit tests, 11 browser tests), with every Phase 2 task applied (313 of 313 unit tests, again under `TZ=UTC`; 14 of 14 browser tests): `src/test/fake-github.test.ts` 6 of 6; with the rewritten `e2e/fake-github.ts`, Phase 1's own browser specs (`library`, `csp`, `guide`, `offline`, `smoke`) 11 of 11 in Chromium; `tsc --noEmit` and ESLint clean. Run again at Phase 2's start against Phase 1 as merged (consumes code from Phase 1).

**Files:**
- Create: `src/test/fake-github.ts`, `src/test/fake-github.test.ts`
- Modify: `e2e/fake-github.ts` (Phase 1's): the whole file below, on the shared fake, its API kept

**Interfaces:**
- Consumes: Phase 1's `e2e/fake-github.ts` API, kept: `FakeFile { path; text?; bytes?: Buffer }`,
  `FakeRepo { owner; repo; branch; files: FakeFile[] }`, `blobSha(bytes)`,
  `fakeGitHub(page, repos): Promise<{ requests: string[] }>`, with its CORS and rate-limit headers.
- Produces (Phases 2–5's tests use these):
  - `src/test/fake-github.ts`: `class FakeGitHub` with
    `constructor(opts: { repos: FakeRepo[]; login?: string; token?: string })`; `fetch: typeof fetch`;
    `handle(method: string, url: string, headers: Record<string, string>, body: string | null): FakeResponse`;
    `requests: string[]` (path and query, as Phase 1's); `calls: FakeCall[]` (`{ method; path; authorized }`);
    `commits: FakeCommit[]` (`{ owner; repo; message; paths }`); `file(owner, repo, path): string | undefined`;
    `sha(owner, repo, path): string | undefined`; `setFile(owner, repo, path, text: string | null): void`
    (another device's commit: the head moves); `failNextPatch(status: 409 | 422): void`.
    Also `fakeToken(): string` (`fake-token-<uuid>`, fresh per test, so a search for it can't hit
    anything else and no token is ever a fixture), `blobSha(bytes: Uint8Array): string`, and
    `FakeRepo` gains `private?: boolean`.
  - `e2e/fake-github.ts`: `fakeGitHub(page: Page, repos: FakeRepo[], auth?: { login: string; token: string }): Promise<FakeGitHub>`;
    `signInAs(page: Page, login: string, token: string): Promise<void>` (it drives Task 5's page);
    re-exports `blobSha`, `FakeGitHub`, `fakeToken`, `FakeFile`, `FakeRepo`.

The fake's rules, as GitHub's: a request with an `Authorization` that isn't `Bearer <token>` gets
401; a private repo read without it gets 404; writes need the token and the owner's login (else 401
or 403); `PATCH …/git/refs/heads/<branch>` refuses with 422 unless the new commit's parent is the
head (`force: false`). Playwright 1.65.1 answers a routed request's CORS preflight itself (the
scratch run's route handler never saw an `OPTIONS`); the `OPTIONS` branch stays as Phase 1 wrote it.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [ ] **Step 1: Write the failing test,** `src/test/fake-github.test.ts`:

  ```ts
  import { describe, expect, it } from 'vitest';
  import { FakeGitHub, blobSha, fakeToken } from './fake-github';

  const token = fakeToken();
  const auth = { authorization: `Bearer ${token}` };
  const repos = [
    { owner: 'deck-owner', repo: 'decks', branch: 'main', files: [{ path: 'hsk1/a.txt', text: 'one' }] },
    { owner: 'deck-owner', repo: 'secret', branch: 'main', private: true, files: [{ path: 'b.md', text: 'two' }] },
    { owner: 'someone-else', repo: 'course', branch: 'trunk', files: [] },
  ];
  const api = (path: string): string => `https://api.github.com${path}`;
  const post = (fake: FakeGitHub, path: string, body: unknown) => fake.handle('POST', api(path), auth, JSON.stringify(body));

  describe('the fake GitHub', () => {
    it('names blobs as git does', () => {
      expect(blobSha(new Uint8Array())).toBe('e69de29bb2d1d6434b8b29ae775ad8c2e48c5391');
    });

    it('reads public repos without a token, and private ones only with it', () => {
      const fake = new FakeGitHub({ repos, login: 'deck-owner', token });
      expect(fake.handle('GET', api('/repos/deck-owner/decks/contents/hsk1/a.txt?ref=main'), {}, null).status).toBe(200);
      expect(fake.handle('GET', api('/repos/deck-owner/secret'), {}, null).status).toBe(404);
      expect(fake.handle('GET', api('/repos/deck-owner/secret'), auth, null).body).toMatchObject({ private: true, permissions: { push: true } });
      expect(fake.handle('GET', api('/repos/someone-else/course'), auth, null).body).toMatchObject({ permissions: { push: false } });
      expect(fake.handle('GET', api('/user'), { authorization: 'Bearer wrong' }, null).status).toBe(401);
      expect(fake.handle('GET', api('/user'), auth, null).body).toMatchObject({ login: 'deck-owner' });
      expect(fake.requests).toContain('/repos/deck-owner/decks/contents/hsk1/a.txt?ref=main');
      expect(fake.calls.at(-1)).toEqual({ method: 'GET', path: '/user', authorized: true });
    });

    it('commits through the Git Data API, and later reads see the commit', () => {
      const fake = new FakeGitHub({ repos, login: 'deck-owner', token });
      const head = (fake.handle('GET', api('/repos/deck-owner/decks/git/ref/heads/main'), auth, null).body as { object: { sha: string } }).object.sha;
      const tree = (fake.handle('GET', api(`/repos/deck-owner/decks/git/commits/${head}`), auth, null).body as { tree: { sha: string } }).tree.sha;
      const blob = (post(fake, '/repos/deck-owner/decks/git/blobs', { content: Buffer.from('log').toString('base64'), encoding: 'base64' }).body as { sha: string }).sha;
      const newTree = (post(fake, '/repos/deck-owner/decks/git/trees', {
        base_tree: tree,
        tree: [{ path: 'hsk1/a.reviews.tsv', mode: '100644', type: 'blob', sha: blob }, { path: 'hsk1/a.txt', mode: '100644', type: 'blob', sha: null }],
      }).body as { sha: string }).sha;
      const commit = (post(fake, '/repos/deck-owner/decks/git/commits', { message: 'm', tree: newTree, parents: [head] }).body as { sha: string }).sha;
      expect(fake.handle('PATCH', api('/repos/deck-owner/decks/git/refs/heads/main'), auth, JSON.stringify({ sha: commit, force: false })).status).toBe(200);
      expect(fake.file('deck-owner', 'decks', 'hsk1/a.reviews.tsv')).toBe('log');
      expect(fake.file('deck-owner', 'decks', 'hsk1/a.txt')).toBeUndefined();
      expect(fake.commits).toEqual([{ owner: 'deck-owner', repo: 'decks', message: 'm', paths: ['hsk1/a.reviews.tsv', 'hsk1/a.txt'] }]);
    });

    it('refuses a branch update that is not a fast forward', () => {
      const fake = new FakeGitHub({ repos, login: 'deck-owner', token });
      const head = (fake.handle('GET', api('/repos/deck-owner/decks/git/ref/heads/main'), auth, null).body as { object: { sha: string } }).object.sha;
      const tree = (fake.handle('GET', api(`/repos/deck-owner/decks/git/commits/${head}`), auth, null).body as { tree: { sha: string } }).tree.sha;
      const commit = (post(fake, '/repos/deck-owner/decks/git/commits', { message: 'm', tree, parents: [head] }).body as { sha: string }).sha;
      fake.setFile('deck-owner', 'decks', 'hsk1/a.txt', 'changed elsewhere');
      expect(fake.handle('PATCH', api('/repos/deck-owner/decks/git/refs/heads/main'), auth, JSON.stringify({ sha: commit, force: false })).status).toBe(422);
      expect(fake.file('deck-owner', 'decks', 'hsk1/a.txt')).toBe('changed elsewhere');
    });

    it('refuses writes without a token, or to another owner\'s repo', () => {
      const fake = new FakeGitHub({ repos, login: 'deck-owner', token });
      expect(fake.handle('POST', api('/repos/deck-owner/decks/git/blobs'), {}, '{}').status).toBe(401);
      expect(post(fake, '/repos/someone-else/course/git/blobs', { content: 'x' }).status).toBe(403);
    });

    it('works as fetch', async () => {
      const fake = new FakeGitHub({ repos, login: 'deck-owner', token });
      const res = await fake.fetch(api('/repos/deck-owner/decks/git/trees/main?recursive=1'), { headers: { Accept: 'application/vnd.github+json' } });
      const body = (await res.json()) as { tree: { path: string; type: string }[] };
      expect(body.tree.filter((e) => e.type === 'blob').map((e) => e.path)).toEqual(['hsk1/a.txt']);
      await expect(fake.fetch('https://example.com/x')).rejects.toThrow(TypeError);
    });
  });
  ```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/test/fake-github.test.ts`. Expected:
  FAIL, `Error: Cannot find module './fake-github' imported from …/src/test/fake-github.test.ts`.
- [ ] **Step 3: Write the code.** `src/test/fake-github.ts`:

  ```ts
  // A stateful stand-in for api.github.com, shared by the unit tests (`vi.stubGlobal('fetch',
  // fake.fetch)`) and the browser tests (e2e/fake-github.ts routes the page through `handle`). It
  // answers the calls src/github makes: the user, the repo, trees, contents and blobs for reads, and
  // the Git Data API for commits. A commit changes what later reads return. Test-only: nothing in
  // the app imports it.
  import { createHash, randomUUID } from 'node:crypto';

  export interface FakeFile { path: string; text?: string; bytes?: Buffer }
  export interface FakeRepo { owner: string; repo: string; branch: string; files: FakeFile[]; private?: boolean }
  export interface FakeCall { method: string; path: string; authorized: boolean }
  export interface FakeCommit { owner: string; repo: string; message: string; paths: string[] }
  export interface FakeResponse { status: number; body: unknown }

  /** A token made fresh for each test, so a search of the page's storage can't match anything else. */
  export function fakeToken(): string {
    return `fake-token-${randomUUID()}`;
  }

  /** Git's blob id: SHA-1 of "blob <size>\0" and the bytes. */
  export function blobSha(bytes: Uint8Array): string {
    return createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
  }

  const ONE_MB = 1024 * 1024;
  type Tree = Map<string, string>; // path → blob sha
  interface CommitObject { tree: string; parents: string[]; message: string }
  interface RepoState { def: FakeRepo; head: string }

  export class FakeGitHub {
    readonly requests: string[] = [];
    readonly calls: FakeCall[] = [];
    readonly commits: FakeCommit[] = [];
    private readonly login: string | undefined;
    private readonly token: string | undefined;
    private readonly repos = new Map<string, RepoState>();
    private readonly blobs = new Map<string, Buffer>();
    private readonly trees = new Map<string, Tree>();
    private readonly commitObjects = new Map<string, CommitObject>();
    private nextPatchFailure: 409 | 422 | null = null;

    constructor(opts: { repos: FakeRepo[]; login?: string; token?: string }) {
      this.login = opts.login;
      this.token = opts.token;
      for (const def of opts.repos) {
        const tree: Tree = new Map();
        for (const f of def.files) tree.set(f.path, this.putBlob(f.bytes ?? Buffer.from(f.text ?? '', 'utf8')));
        const head = this.putCommit({ tree: this.putTree(tree), parents: [], message: 'initial' });
        this.repos.set(this.repoKey(def.owner, def.repo), { def, head });
      }
    }

    /** The same handler as `handle`, as a drop-in for the global fetch. */
    readonly fetch: typeof fetch = async (input, init) => {
      const request = new Request(input, init);
      const headers: Record<string, string> = {};
      request.headers.forEach((value, name) => { headers[name] = value; });
      const body = request.method === 'GET' ? null : await request.text();
      const res = this.handle(request.method, request.url, headers, body);
      return new Response(res.status === 204 ? null : JSON.stringify(res.body), {
        status: res.status,
        headers: { 'content-type': 'application/json' },
      });
    };

    /** The text of a file at the branch head, or undefined. */
    file(owner: string, repo: string, path: string): string | undefined {
      const sha = this.sha(owner, repo, path);
      return sha === undefined ? undefined : this.blobs.get(sha)?.toString('utf8');
    }

    /** The blob sha of a file at the branch head, or undefined. */
    sha(owner: string, repo: string, path: string): string | undefined {
      const state = this.repos.get(this.repoKey(owner, repo));
      return state ? this.headTree(state).get(path) : undefined;
    }

    /** Another device's commit: sets (or, with null, deletes) one file and moves the head. */
    setFile(owner: string, repo: string, path: string, text: string | null): void {
      const state = this.mustRepo(owner, repo);
      const tree = new Map(this.headTree(state));
      if (text === null) tree.delete(path);
      else tree.set(path, this.putBlob(Buffer.from(text, 'utf8')));
      state.head = this.putCommit({ tree: this.putTree(tree), parents: [state.head], message: `edit ${path}` });
    }

    /** The next branch update answers this status, as if the head moved during the commit. */
    failNextPatch(status: 409 | 422): void {
      this.nextPatchFailure = status;
    }

    handle(method: string, url: string, headers: Record<string, string>, body: string | null): FakeResponse {
      const u = new URL(url);
      if (u.origin !== 'https://api.github.com') throw new TypeError(`fake GitHub: no route to ${u.origin}`);
      const path = decodeURIComponent(u.pathname);
      this.requests.push(`${u.pathname}${u.search}`);
      const auth = headers.authorization ?? headers.Authorization;
      const authorized = auth !== undefined && this.token !== undefined && auth === `Bearer ${this.token}`;
      this.calls.push({ method, path, authorized });
      if (auth !== undefined && !authorized) return { status: 401, body: { message: 'Bad credentials' } };

      if (method === 'GET' && path === '/user') {
        return authorized ? { status: 200, body: { login: this.login, id: 1, type: 'User' } } : { status: 401, body: { message: 'Requires authentication' } };
      }
      const m = /^\/repos\/([^/]+)\/([^/]+)(\/.*)?$/.exec(path);
      if (!m) return notFound();
      const [, owner = '', repoName = '', rest = ''] = m;
      const state = this.repos.get(this.repoKey(owner, repoName));
      if (!state || (state.def.private && !authorized)) return notFound();
      const canPush = authorized && this.login?.toLowerCase() === state.def.owner.toLowerCase();
      const json = (b: unknown): Record<string, unknown> => JSON.parse(b === null ? '{}' : String(b)) as Record<string, unknown>;

      if (method === 'GET') {
        if (rest === '') {
          return {
            status: 200,
            body: {
              name: state.def.repo, full_name: `${state.def.owner}/${state.def.repo}`, private: state.def.private ?? false,
              default_branch: state.def.branch,
              ...(authorized ? { permissions: { admin: canPush, maintain: canPush, push: canPush, triage: canPush, pull: true } } : {}),
            },
          };
        }
        let g = /^\/git\/trees\/(.+)$/.exec(rest);
        if (g) {
          const ref = g[1] ?? '';
          const tree = ref === state.def.branch ? this.headTree(state) : this.trees.get(ref);
          if (!tree) return notFound();
          const sha = ref === state.def.branch ? this.commit(state.head).tree : ref;
          return { status: 200, body: { sha, truncated: false, tree: treeEntries(tree, this.blobs, u.searchParams.has('recursive')) } };
        }
        g = /^\/git\/ref\/heads\/(.+)$/.exec(rest);
        if (g) {
          if (g[1] !== state.def.branch) return notFound();
          return { status: 200, body: { ref: `refs/heads/${state.def.branch}`, object: { type: 'commit', sha: state.head } } };
        }
        g = /^\/git\/commits\/([0-9a-f]{40})$/.exec(rest);
        if (g) {
          const c = this.commitObjects.get(g[1] ?? '');
          return c ? { status: 200, body: { sha: g[1], tree: { sha: c.tree }, parents: c.parents.map((sha) => ({ sha })), message: c.message } } : notFound();
        }
        g = /^\/git\/blobs\/([0-9a-f]{40})$/.exec(rest);
        if (g) {
          const b = this.blobs.get(g[1] ?? '');
          return b ? { status: 200, body: { sha: g[1], size: b.length, encoding: 'base64', content: b.toString('base64') } } : notFound();
        }
        g = /^\/contents\/(.+)$/.exec(rest);
        if (g) {
          const filePath = g[1] ?? '';
          const ref = u.searchParams.get('ref') ?? state.def.branch;
          if (ref !== state.def.branch) return notFound();
          const sha = this.headTree(state).get(filePath);
          const b = sha === undefined ? undefined : this.blobs.get(sha);
          if (sha === undefined || !b) return notFound();
          const big = b.length > ONE_MB;
          return {
            status: 200,
            body: {
              type: 'file', name: filePath.split('/').pop(), path: filePath, sha, size: b.length,
              encoding: big ? 'none' : 'base64', content: big ? '' : b.toString('base64'),
            },
          };
        }
        return notFound();
      }

      if (!authorized) return { status: 401, body: { message: 'Requires authentication' } };
      if (!canPush) return { status: 403, body: { message: 'Resource not accessible by personal access token' } };

      if (method === 'POST' && rest === '/git/blobs') {
        const b = json(body);
        const bytes = b.encoding === 'base64' ? Buffer.from(String(b.content), 'base64') : Buffer.from(String(b.content), 'utf8');
        return { status: 201, body: { sha: this.putBlob(bytes) } };
      }
      if (method === 'POST' && rest === '/git/trees') {
        const b = json(body);
        const base = typeof b.base_tree === 'string' ? this.trees.get(b.base_tree) : new Map<string, string>();
        if (!base) return { status: 422, body: { message: 'base_tree is not a tree' } };
        const tree = new Map(base);
        for (const entry of b.tree as { path: string; sha: string | null }[]) {
          if (entry.sha === null) {
            if (!tree.delete(entry.path)) return { status: 422, body: { message: `${entry.path} does not exist` } };
          } else {
            if (!this.blobs.has(entry.sha)) return { status: 422, body: { message: `${entry.sha} is not a blob` } };
            tree.set(entry.path, entry.sha);
          }
        }
        const sha = this.putTree(tree);
        return { status: 201, body: { sha, truncated: false, tree: treeEntries(tree, this.blobs, true) } };
      }
      if (method === 'POST' && rest === '/git/commits') {
        const b = json(body);
        const tree = String(b.tree);
        if (!this.trees.has(tree)) return { status: 422, body: { message: 'tree is not a tree' } };
        const sha = this.putCommit({ tree, parents: b.parents as string[], message: String(b.message) });
        return { status: 201, body: { sha, tree: { sha: tree }, parents: (b.parents as string[]).map((p) => ({ sha: p })) } };
      }
      const patch = /^\/git\/refs\/heads\/(.+)$/.exec(rest);
      if (method === 'PATCH' && patch) {
        if (patch[1] !== state.def.branch) return { status: 422, body: { message: 'Reference does not exist' } };
        if (this.nextPatchFailure !== null) {
          const status = this.nextPatchFailure;
          this.nextPatchFailure = null;
          return { status, body: { message: 'Update is not a fast forward' } };
        }
        const b = json(body);
        const next = this.commitObjects.get(String(b.sha));
        if (!next) return { status: 422, body: { message: 'Object does not exist' } };
        if (b.force !== true && next.parents[0] !== state.head) return { status: 422, body: { message: 'Update is not a fast forward' } };
        const before = this.headTree(state);
        state.head = String(b.sha);
        const after = this.headTree(state);
        const paths = [...new Set([...before.keys(), ...after.keys()])].filter((p) => before.get(p) !== after.get(p)).sort();
        this.commits.push({ owner: state.def.owner, repo: state.def.repo, message: next.message, paths });
        return { status: 200, body: { ref: `refs/heads/${state.def.branch}`, object: { type: 'commit', sha: state.head } } };
      }
      return notFound();
    }

    private repoKey(owner: string, repo: string): string {
      return `${owner}/${repo}`.toLowerCase();
    }

    private mustRepo(owner: string, repo: string): RepoState {
      const state = this.repos.get(this.repoKey(owner, repo));
      if (!state) throw new Error(`fake GitHub: no repo ${owner}/${repo}`);
      return state;
    }

    private commit(sha: string): CommitObject {
      const c = this.commitObjects.get(sha);
      if (!c) throw new Error(`fake GitHub: no commit ${sha}`);
      return c;
    }

    private headTree(state: RepoState): Tree {
      return this.trees.get(this.commit(state.head).tree) ?? new Map();
    }

    private putBlob(bytes: Buffer): string {
      const sha = blobSha(bytes);
      this.blobs.set(sha, bytes);
      return sha;
    }

    private putTree(tree: Tree): string {
      const sha = createHash('sha1').update(JSON.stringify([...tree].sort())).digest('hex');
      this.trees.set(sha, new Map(tree));
      return sha;
    }

    private putCommit(c: CommitObject): string {
      const sha = createHash('sha1').update(JSON.stringify(c)).update(randomUUID()).digest('hex');
      this.commitObjects.set(sha, c);
      return sha;
    }
  }

  function notFound(): FakeResponse {
    return { status: 404, body: { message: 'Not Found' } };
  }

  function treeEntries(tree: Tree, blobs: Map<string, Buffer>, recursive: boolean): object[] {
    const entries: object[] = [];
    const dirs = new Set<string>();
    for (const [path, sha] of [...tree].sort(([a], [b]) => (a < b ? -1 : 1))) {
      const parts = path.split('/');
      if (!recursive && parts.length > 1) {
        dirs.add(parts[0] ?? '');
        continue;
      }
      for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join('/'));
      entries.push({ path, mode: '100644', type: 'blob', sha, size: blobs.get(sha)?.length ?? 0 });
    }
    for (const dir of [...dirs].sort()) entries.push({ path: dir, mode: '040000', type: 'tree', sha: createHash('sha1').update(dir).digest('hex') });
    return entries;
  }
  ```

  `e2e/fake-github.ts`, the whole file:

  ```ts
  // A fake api.github.com for the browser tests, through Playwright's routing, with the CORS headers
  // the real API sends. The answers come from the shared fake in src/test/fake-github.ts, so the
  // browser tests and the unit tests see the same GitHub: public and private repos, the sign-in, and
  // commits through the Git Data API (a commit changes what later reads return). Phase 1's
  // `fakeGitHub(page, repos)` keeps working. Specs that route the API set
  // `test.use({ serviceWorkers: 'block' })`.
  import { expect, type Page } from '@playwright/test';
  import { FakeGitHub, type FakeRepo } from '../src/test/fake-github';

  export { blobSha, FakeGitHub, fakeToken, type FakeFile, type FakeRepo } from '../src/test/fake-github';

  const CORS = {
    'access-control-allow-origin': '*',
    'access-control-expose-headers': 'ETag, Link, Retry-After, X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset, X-RateLimit-Used, X-RateLimit-Resource',
  };

  /** Answers GitHub API requests for these repos (and, with `auth`, that login's token). */
  export async function fakeGitHub(page: Page, repos: FakeRepo[], auth?: { login: string; token: string }): Promise<FakeGitHub> {
    const fake = new FakeGitHub({ repos, ...auth });
    await page.route('https://api.github.com/**', async (route) => {
      const request = route.request();
      if (request.method() === 'OPTIONS') {
        await route.fulfill({
          status: 204,
          headers: {
            ...CORS,
            'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE',
            'access-control-allow-headers': 'Authorization, Accept, Content-Type, If-None-Match, X-GitHub-Api-Version',
          },
        });
        return;
      }
      const res = fake.handle(request.method(), request.url(), request.headers(), request.postData());
      await route.fulfill({
        status: res.status,
        contentType: 'application/json',
        headers: { ...CORS, 'x-ratelimit-limit': '60', 'x-ratelimit-remaining': '59' },
        body: JSON.stringify(res.body),
      });
    });
    return fake;
  }

  /** Signs in through the sign-in page, as a password manager would fill it. */
  export async function signInAs(page: Page, login: string, token: string): Promise<void> {
    await page.goto('#/signin');
    await page.getByLabel('GitHub login').fill(login);
    await page.getByLabel('Token').fill(token);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('group', { name: 'GitHub sign-in' }).getByText(`Signed in as ${login}`)).toBeVisible();
  }
  ```

- [ ] **Step 4: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC`, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests.
- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  test(github): 🤖 share one stateful GitHub fake between unit and browser tests

  The unit tests and the browser tests now answer api.github.com from one fake, which also
  takes commits through the Git Data API, so Phase 2's sign-in, private-repo and saving tests, and
  Phase 5's editor tests, see the same GitHub. Phase 1's fakeGitHub(page, repos) keeps its API and
  its answers.

  New test failed first with: Error: Cannot find module './fake-github' imported from
  src/test/fake-github.test.ts

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 1
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add src/test/fake-github.ts src/test/fake-github.test.ts e2e/fake-github.ts`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [ ] **Step 6: Review, look forward, close.**

  Tier 3: a self-review of `git diff "$(cat "$(git rev-parse --git-dir)/TASK_BASE")"...HEAD` under the two headings (Standards: AGENTS.md's rules; Spec: the scenario rows), plus the mechanical checks; Minor recorded, never looped; an Important fixed and counted.

  Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Grep the docs for every name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.

  Forward: Tasks 2–5, 9, 10 and 13 and Phase 5's plan consume the fake as Produces gives it (`FakeGitHub`, `fakeToken`, `setFile`, `failNextPatch`, `signInAs`, `fake.fetch`); check each still matches.

  Docs: none expected (test-only); if a Phase 1 spec needed a change to pass, name it under `Drift:`.

  Close, in its own commit: tick this task's boxes, set **Now** to the next task, add any "Built differently" note and "Ruling:" lines, put deferred findings on the phase-end list, fill this task's scenarios in the spec's Phase and task column and set their status to `built`. The message:

  ```text
  docs(plan): 🤖 close Task 1: The shared GitHub fake

  Drift: <how the build departed from the plan, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 3
  Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 1
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then the ledger line `Task 1: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) in `.superpowers/sdd/2026-11-30-flashcards-phase-2/progress.md`. CI: the task is closed once a run on its closing commit, or a later one on the branch, is green; a red run reopens it (`docs(plan): 🤖 reopen Task 1: CI red`).

***

### Task 2: The memory-only token, sent only to api.github.com

**Tier:** 1 · **Scenarios:** S17 (the unit part), S18, S27 (the error)

Listing run: 2026-11-30, in a scratch build of Phase 1's listings as its plan writer ran them that day (all green there: 190 unit tests, 11 browser tests), with every Phase 2 task applied (313 of 313 unit tests, again under `TZ=UTC`; 14 of 14 browser tests): `token.test.ts` 7 of 7, `client.test.ts` 11 of 11, Phase 1's `read.test.ts` 11 of 11; `tsc --noEmit` and ESLint clean. Run again at Phase 2's start against Phase 1 as merged (consumes code from Phase 1).

**Files:**
- Create: `src/github/token.ts` (the token's only home), `src/github/auth.ts` (sign-in)
- Modify: `src/github/errors.ts` (four errors), `src/github/client.ts` (the whole file below),
  `src/github/index.ts`
- Test: `src/github/token.test.ts`, `src/github/client.test.ts`

**Interfaces:**
- Consumes: Phase 1's `request(path, init?)`, `requestJson<T>(path, init?)`, `API_ORIGIN`,
  `RateLimitError` (`constructor(resetAt: Date)`), `NotFoundError` (`constructor(message: string)`),
  `readText(ref, path)`; Task 1's `FakeGitHub`, `fakeToken`.
- Produces:
  - From the `src/github` barrel: `signIn(login: string, token: string): Promise<{ login: string }>`
    (checks `GET /user`; refuses a token that belongs to another login), `signOut(): void`,
    `signedIn(): string | null`, **added** `onAuthChange(listener: () => void): () => void` (for
    React's `useSyncExternalStore`); `class AuthRequiredError` and `class ConflictError`
    (`constructor(message: string, options?: ErrorOptions)`), `class HostRefusedError`
    (`constructor(message = 'Refused a request outside https://api.github.com.')`, Phase 1's words),
    **added** `class StatusError` (`readonly status: number`; message `GitHub answered <status> for <path>.`,
    Phase 1's words).
  - Inside `src/github` only, never from the barrel: `token.ts`'s `holdToken(login, token)`,
    `tokenFor(owner): string | undefined`, `heldLogin(): string | null`, `forgetTokens()`,
    `onTokenChange(listener)`; `client.ts`'s `tokenForPath(path): string | undefined`, and a third
    parameter on `request(path, init = {}, token = tokenForPath(path))` and on `requestJson`.

What changes in `request()`: the off-origin refusal becomes `HostRefusedError` (S18), still before
`fetch`. The token goes in `Authorization: Bearer …`, by default the one held for the owner in
`/repos/{owner}/…`. With a token, a redirect is not followed (`redirect: 'manual'`; an opaque
redirect throws `HostRefusedError`). Every request is `cache: 'no-cache'`, because GitHub answers
`Cache-Control: private, max-age=60` and a save that re-reads a log after a conflict must not get
the browser's copy (Review Focus 3). A 401 becomes `AuthRequiredError`, and any other failure
`StatusError`, with Phase 1's message. Phase 1's `credentials: 'omit'` and
`referrerPolicy: 'no-referrer'` stay.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [ ] **Step 1: Write the failing tests.** `src/github/token.test.ts` (S17):

  ```ts
  import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
  import { FakeGitHub, fakeToken } from '../test/fake-github';
  import { onAuthChange, readText, signIn, signOut, signedIn } from './index';

  const token = fakeToken();
  const fake = (): FakeGitHub => new FakeGitHub({
    login: 'deck-owner', token,
    repos: [{ owner: 'deck-owner', repo: 'private-decks', branch: 'main', private: true, files: [{ path: 'a.txt', text: 'Front|Back\nx|y\n' }] }],
  });

  /** Everything a page can persist or show, as text, to search for the token. */
  async function everythingStored(): Promise<string> {
    const parts: string[] = [location.href, document.cookie, document.title];
    for (const store of [localStorage, sessionStorage]) {
      for (let i = 0; i < store.length; i++) {
        const k = store.key(i) ?? '';
        parts.push(k, store.getItem(k) ?? '');
      }
    }
    for (const info of await indexedDB.databases()) {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const open = indexedDB.open(info.name ?? '');
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error);
      });
      for (const name of Array.from(db.objectStoreNames)) {
        const all = await new Promise<unknown[]>((resolve, reject) => {
          const req = db.transaction(name).objectStore(name).getAll();
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
        parts.push(JSON.stringify(all));
      }
      db.close();
    }
    return parts.join('\n');
  }

  describe('the token lives in memory only (S17)', () => {
    let logged: unknown[][];
    beforeEach(() => {
      logged = [];
      for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const) {
        vi.spyOn(console, level).mockImplementation((...args: unknown[]) => { logged.push(args); });
      }
    });
    afterEach(() => signOut());

    it('signs in with a login and token, and shows the login, never the token', async () => {
      const gh = fake();
      vi.stubGlobal('fetch', gh.fetch);
      await expect(signIn('deck-owner', token)).resolves.toEqual({ login: 'deck-owner' });
      expect(signedIn()).toBe('deck-owner');
      expect(gh.calls).toEqual([{ method: 'GET', path: '/user', authorized: true }]);
    });

    it('writes the token to no storage, URL or log', async () => {
      vi.stubGlobal('fetch', fake().fetch);
      await signIn('deck-owner', token);
      await readText({ owner: 'deck-owner', repo: 'private-decks', branch: 'main' }, 'a.txt');
      expect(await everythingStored()).not.toContain(token);
      expect(JSON.stringify(logged)).not.toContain(token);
    });

    it('sends it with requests for its owner\'s repos, and with no others', async () => {
      const gh = new FakeGitHub({
        login: 'deck-owner', token,
        repos: [
          { owner: 'deck-owner', repo: 'private-decks', branch: 'main', private: true, files: [{ path: 'a.txt', text: 'x' }] },
          { owner: 'a-course', repo: 'decks', branch: 'main', files: [{ path: 'b.txt', text: 'y' }] },
        ],
      });
      vi.stubGlobal('fetch', gh.fetch);
      await signIn('Deck-Owner', token);
      await readText({ owner: 'deck-owner', repo: 'private-decks', branch: 'main' }, 'a.txt');
      await readText({ owner: 'a-course', repo: 'decks', branch: 'main' }, 'b.txt');
      expect(gh.calls.map((c) => [c.path, c.authorized])).toEqual([
        ['/user', true],
        ['/repos/deck-owner/private-decks/contents/a.txt', true],
        ['/repos/a-course/decks/contents/b.txt', false],
      ]);
    });

    it('keeps nothing, and names no token, when GitHub refuses it', async () => {
      vi.stubGlobal('fetch', fake().fetch);
      const wrong = fakeToken();
      const err = await signIn('deck-owner', wrong).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(Error);
      expect(String((err as Error).message)).not.toContain(wrong);
      expect(String((err as Error).stack)).not.toContain(wrong);
      expect(signedIn()).toBeNull();
      expect(JSON.stringify(logged)).not.toContain(wrong);
    });

    it('refuses a token that belongs to another login', async () => {
      vi.stubGlobal('fetch', fake().fetch);
      await expect(signIn('someone-else', token)).rejects.toThrow('That token belongs to deck-owner, not someone-else.');
      expect(signedIn()).toBeNull();
    });

    it('forgets the token on sign-out, and requests go without it', async () => {
      const gh = fake();
      vi.stubGlobal('fetch', gh.fetch);
      const changes = vi.fn();
      const stop = onAuthChange(changes);
      await signIn('deck-owner', token);
      signOut();
      stop();
      expect(signedIn()).toBeNull();
      expect(changes).toHaveBeenCalledTimes(2);
      await expect(readText({ owner: 'deck-owner', repo: 'private-decks', branch: 'main' }, 'a.txt')).rejects.toThrow();
      expect(gh.calls.at(-1)?.authorized).toBe(false);
    });

    it('asks for both fields', async () => {
      await expect(signIn(' ', token)).rejects.toThrow('Enter your GitHub login and a token.');
      await expect(signIn('deck-owner', '')).rejects.toThrow('Enter your GitHub login and a token.');
    });
  });
  ```

  `src/github/client.test.ts` (S18; S27):

  ```ts
  import { afterEach, describe, expect, it, vi } from 'vitest';
  import { FakeGitHub, fakeToken } from '../test/fake-github';
  import { request } from './client';
  import { HostRefusedError, RateLimitError, signIn, signOut } from './index';

  const token = fakeToken();

  async function signInWithFake(): Promise<ReturnType<typeof vi.fn<typeof fetch>>> {
    const gh = new FakeGitHub({ login: 'deck-owner', token, repos: [] });
    const spy = vi.fn<typeof fetch>(gh.fetch);
    vi.stubGlobal('fetch', spy);
    await signIn('deck-owner', token);
    spy.mockClear();
    return spy;
  }

  describe('with a token held, requests go to api.github.com only (S18)', () => {
    afterEach(() => signOut());

    it.each([
      'https://example.com/repos/deck-owner/x',
      '//example.com/repos/deck-owner/x',
      'http://api.github.com/repos/deck-owner/x',
      'https://api.github.com.example.com/repos/deck-owner/x',
      'https://api.github.com:8443/repos/deck-owner/x',
      'data:text/plain,hello',
    ])('refuses %s before it is sent', async (target) => {
      const spy = await signInWithFake();
      await expect(request(target)).rejects.toBeInstanceOf(HostRefusedError);
      await expect(request(target, {}, token)).rejects.toBeInstanceOf(HostRefusedError);
      expect(spy).not.toHaveBeenCalled();
    });

    it('says what it refused, and never the token', async () => {
      await signInWithFake();
      const err = await request('https://example.com/x', {}, token).catch((e: unknown) => e);
      expect((err as Error).message).toBe('Refused a request outside https://api.github.com.');
      expect((err as Error).message).not.toContain(token);
    });

    it('never follows a redirect while it carries the token', async () => {
      const spy = vi.fn<typeof fetch>(async () => ({ type: 'opaqueredirect', ok: false, status: 0, headers: new Headers() }) as Response);
      vi.stubGlobal('fetch', spy);
      await expect(request('/repos/deck-owner/x', {}, token)).rejects.toBeInstanceOf(HostRefusedError);
      expect(spy.mock.calls[0]?.[1]?.redirect).toBe('manual');
    });

    it('asks GitHub afresh each time rather than trusting the browser\'s cache', async () => {
      const spy = await signInWithFake();
      await request('/user').catch(() => undefined);
      expect(spy.mock.calls[0]?.[1]?.cache).toBe('no-cache');
    });
  });

  describe('GitHub\'s hourly limit (S27)', () => {
    it('reached without a token: a RateLimitError with the time it resets', async () => {
      const reset = new Date(2026, 11, 1, 14, 5);
      const spy = vi.fn<typeof fetch>(async () => new Response('{"message":"API rate limit exceeded"}', {
        status: 403,
        headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(reset.getTime() / 1000) },
      }));
      vi.stubGlobal('fetch', spy);
      const err = await request('/repos/a-course/decks/git/trees/main?recursive=1').catch((e: unknown) => e);
      expect(err).toBeInstanceOf(RateLimitError);
      expect((err as RateLimitError).resetAt).toEqual(reset);
      expect(new Headers(spy.mock.calls[0]?.[1]?.headers).has('Authorization')).toBe(false);
    });

    it('a 429 with retry-after counts from now', async () => {
      vi.useFakeTimers({ now: new Date(2026, 11, 1, 14, 0) });
      try {
        vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => new Response('{}', { status: 429, headers: { 'retry-after': '120' } })));
        const err = await request('/repos/a-course/decks').catch((e: unknown) => e);
        expect((err as RateLimitError).resetAt).toEqual(new Date(2026, 11, 1, 14, 2));
      } finally {
        vi.useRealTimers();
      }
    });
  });
  ```

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS=src/github/token.test.ts`, then
  `make test ARGS=src/github/client.test.ts`. Expected: FAIL, `TypeError: signIn is not a function`
  in both. The two S27 tests pass already on Phase 1's code: they pin it.
- [ ] **Step 3: Write the code.**

  Add to the end of `src/github/errors.ts`:

  ```ts
  // Phase 2. No message ever carries the token: messages name a repo, a path or a host only.

  /** Reading needs a token GitHub accepts: none held for the repo's owner, or the one held was refused. */
  export class AuthRequiredError extends Error {
    constructor(message: string, options?: ErrorOptions) {
      super(message, options);
      this.name = 'AuthRequiredError';
    }
  }

  /** A file changed on GitHub since it was loaded, or the branch moved during a commit. Nothing was written. */
  export class ConflictError extends Error {
    constructor(message: string, options?: ErrorOptions) {
      super(message, options);
      this.name = 'ConflictError';
    }
  }

  /** A request that would have left api.github.com, refused before it was sent. */
  export class HostRefusedError extends Error {
    constructor(message = 'Refused a request outside https://api.github.com.') {
      super(message);
      this.name = 'HostRefusedError';
    }
  }

  /** Any other answer GitHub gives that isn't OK, with its status; the message is Phase 1's. */
  export class StatusError extends Error {
    readonly status: number;

    constructor(status: number, path: string) {
      super(`GitHub answered ${status} for ${path}.`);
      this.name = 'StatusError';
      this.status = status;
    }
  }
  ```

  `src/github/token.ts`:

  ```ts
  // The GitHub token, held in this module's memory and nowhere else (AGENTS.md, This project): never
  // in localStorage, sessionStorage, IndexedDB, a URL, a log or an error message. It goes when the tab
  // closes or on signOut(). Held per owner (the login, in lower case), so more owners can be added later.
  // Only src/github/ imports this file; the barrel exports signedIn(), never the token.

  const held = new Map<string, { login: string; token: string }>();
  const listeners = new Set<() => void>();

  function changed(): void {
    for (const listener of listeners) listener();
  }

  export function holdToken(login: string, token: string): void {
    held.set(login.toLowerCase(), { login, token });
    changed();
  }

  export function tokenFor(owner: string): string | undefined {
    return held.get(owner.toLowerCase())?.token;
  }

  export function heldLogin(): string | null {
    for (const { login } of held.values()) return login;
    return null;
  }

  export function forgetTokens(): void {
    held.clear();
    changed();
  }

  /** Calls `listener` whenever a token is held or forgotten; returns the unsubscribe. */
  export function onTokenChange(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }
  ```

  `src/github/client.ts`, the whole file:

  ```ts
  // The only code in the app that makes network requests. Every request goes through request(),
  // which can reach api.github.com and nowhere else (Tier 1).
  import { AuthRequiredError, HostRefusedError, NotFoundError, RateLimitError, StatusError } from './errors';
  import { tokenFor } from './token';

  export const API_ORIGIN = 'https://api.github.com';

  /** The token held for the owner a path names (`/repos/{owner}/…`), if any. */
  export function tokenForPath(path: string): string | undefined {
    const owner = /^\/repos\/([^/?#]+)(?:[/?#]|$)/.exec(path)?.[1];
    return owner === undefined ? undefined : tokenFor(decodeURIComponent(owner));
  }

  /**
   * Sends one request to GitHub's API. `path` starts with "/" and may carry a query. With a token
   * (by default the one held for the owner the path names) it sends `Authorization: Bearer …` and
   * follows no redirect. Every answer is revalidated (`cache: 'no-cache'`): GitHub's are cacheable
   * for 60 seconds, and a save must never work from a stale copy. Errors: anything off
   * api.github.com is HostRefusedError, before it is sent; a 404 is NotFoundError; a 403 or 429 for
   * the rate limit is RateLimitError; a 401 is AuthRequiredError; any other failure is StatusError,
   * naming the status and the path, never a header or the response body.
   */
  export async function request(path: string, init: RequestInit = {}, token: string | undefined = tokenForPath(path)): Promise<Response> {
    const url = new URL(path, API_ORIGIN);
    if (!path.startsWith('/') || path.startsWith('//') || url.origin !== API_ORIGIN) {
      throw new HostRefusedError();
    }
    const headers = new Headers(init.headers);
    if (!headers.has('Accept')) headers.set('Accept', 'application/vnd.github+json');
    if (token !== undefined) headers.set('Authorization', `Bearer ${token}`);
    const response = await fetch(url, {
      ...init,
      headers,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-cache',
      redirect: token === undefined ? 'follow' : 'manual',
    });
    if (response.type === 'opaqueredirect') {
      throw new HostRefusedError(`GitHub redirected ${url.pathname}; a request carrying the token never follows a redirect.`);
    }
    if (response.ok) return response;

    if (response.status === 404) throw new NotFoundError(`GitHub has nothing at ${url.pathname}.`);
    if (response.status === 401) throw new AuthRequiredError('GitHub refused the token. Sign in again with one that hasn\'t expired.');
    if (response.status === 403 || response.status === 429) {
      const remaining = response.headers.get('x-ratelimit-remaining');
      const reset = Number(response.headers.get('x-ratelimit-reset'));
      const retryAfter = Number(response.headers.get('retry-after'));
      if (remaining === '0' && reset > 0) throw new RateLimitError(new Date(reset * 1000));
      if (retryAfter > 0) throw new RateLimitError(new Date(Date.now() + retryAfter * 1000));
    }
    throw new StatusError(response.status, url.pathname);
  }

  /** request(), then the body as JSON. */
  export async function requestJson<T>(path: string, init?: RequestInit, token: string | undefined = tokenForPath(path)): Promise<T> {
    return (await request(path, init, token)).json() as Promise<T>;
  }
  ```

  `src/github/auth.ts`:

  ```ts
  import { requestJson } from './client';
  import { AuthRequiredError } from './errors';
  import { forgetTokens, heldLogin, holdToken, onTokenChange } from './token';

  /**
   * Checks the token with GitHub (GET /user) and, if it belongs to `login`, holds it in memory for
   * that owner. Throws AuthRequiredError, naming the login but never the token, when GitHub refuses
   * it or it belongs to someone else.
   */
  export async function signIn(login: string, token: string): Promise<{ login: string }> {
    const name = login.trim();
    const secret = token.trim();
    if (name === '' || secret === '') throw new AuthRequiredError('Enter your GitHub login and a token.');
    const user = await requestJson<{ login?: unknown }>('/user', {}, secret);
    if (typeof user.login !== 'string') throw new AuthRequiredError('GitHub sent no login for that token.');
    if (user.login.toLowerCase() !== name.toLowerCase()) {
      throw new AuthRequiredError(`That token belongs to ${user.login}, not ${name}.`);
    }
    holdToken(user.login, secret);
    return { login: user.login };
  }

  /** Forgets every token held. */
  export function signOut(): void {
    forgetTokens();
  }

  /** The login signed in, never the token; null when signed out. */
  export function signedIn(): string | null {
    return heldLogin();
  }

  /** Calls `listener` on every sign-in and sign-out; returns the unsubscribe. For React's useSyncExternalStore. */
  export function onAuthChange(listener: () => void): () => void {
    return onTokenChange(listener);
  }
  ```

  In `src/github/index.ts`, replace

  ```ts
  export { NotFoundError, RateLimitError } from './errors';
  ```

  with

  ```ts
  export { AuthRequiredError, ConflictError, HostRefusedError, NotFoundError, RateLimitError, StatusError } from './errors';
  ```

  and add to its end (`token.ts` is never exported):

  ```ts
  export { onAuthChange, signIn, signOut, signedIn } from './auth';
  ```

- [ ] **Step 4: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC`, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests.
- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  feat(github): 🤖 hold the token in memory and send it only to api.github.com

  Sign-in checks the token with GET /user and holds it in one module's memory, keyed by
  owner; nothing writes it to storage, a URL, a log or an error message (S17). request() sends it only
  with its owner's repos, refuses any origin but api.github.com before fetch (S18), follows no
  redirect while carrying it, and revalidates every answer so a save never works from the browser's
  60-second copy. The hourly limit's RateLimitError is pinned by tests (S27).

  New tests failed first with: TypeError: signIn is not a function

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 2
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add src/github/token.ts src/github/auth.ts src/github/errors.ts src/github/client.ts src/github/index.ts src/github/token.test.ts src/github/client.test.ts`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [ ] **Step 6: Review, look forward, close.**

  Tier 1: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `TASK_BASE`, its two axes (Standards, Spec) in two subagents, given this task, its scenario rows and the spec; plus the security checklist below; at most one re-review (superpowers' `re-review-prompt.md`). Say at dispatch: "Tier 1; two-axis code-review plus the security checklist; one re-review at most."

  Security checklist, one line each in the review and under `Rounds:`:
  - **Secrets:** the token lives in `token.ts`'s Map and the one request header; grep the diff for `localStorage`, `sessionStorage`, `indexedDB`, `console.` and any string built from the token besides the header. Messages name a login, a path or a host.
  - **Permissions:** the token goes only with its owner's `/repos/{owner}/…` paths and `/user` at sign-in; another owner's public repo is read without it (test "sends it with requests for its owner's repos, and with no others").
  - **Network exposure:** each refused form has a test: another host, protocol-relative, `http:`, a look-alike host, another port, `data:`; no redirect is followed while signed in.
  - **Failing closed:** a refused host throws before `fetch`; a refused or mismatched token holds nothing; an unreadable `/user` answer holds nothing.
  - **Injection:** the owner only selects a token; URLs come from `new URL(path, API_ORIGIN)` with Phase 1's path checks, never by joining a host.
  - **Logging:** nothing in `src/github` logs; the test spies every console level through sign-in, success and failure.

  Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Grep the docs for every name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.

  Forward: Tasks 3–5, 9, 10 and 13 consume `signIn`, `signedIn`, `onAuthChange`, `tokenFor`, the errors and `request`'s third parameter; Phase 5 consumes `ConflictError` and `signIn`. Rewrite any listing the build changed.

  Docs: `docs/architecture.md`'s `src/github` block: add `onAuthChange` and `StatusError`, and say `request` takes a token as its third parameter inside `src/github` only.

  Close, in its own commit: tick this task's boxes, set **Now** to the next task, add any "Built differently" note and "Ruling:" lines, put deferred findings on the phase-end list, fill this task's scenarios in the spec's Phase and task column and set their status to `built`. The message:

  ```text
  docs(plan): 🤖 close Task 2: The memory-only token, sent only to api.github.com

  Drift: <how the build departed from the plan, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 1
  Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 2
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then the ledger line `Task 2: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) in `.superpowers/sdd/2026-11-30-flashcards-phase-2/progress.md`. CI: the task is closed once a run on its closing commit, or a later one on the branch, is green; a red run reopens it (`docs(plan): 🤖 reopen Task 2: CI red`).

***

### Task 3: Private repos and write access

**Tier:** 1 · **Scenarios:** S19 (the unit part)

Listing run: 2026-11-30, in a scratch build of Phase 1's listings as its plan writer ran them that day (all green there: 190 unit tests, 11 browser tests), with every Phase 2 task applied (313 of 313 unit tests, again under `TZ=UTC`; 14 of 14 browser tests): `access.test.ts` 5 of 5, Phase 1's `read.test.ts` 11 of 11 with its one edit below; `tsc --noEmit` and ESLint clean. Run again at Phase 2's start against Phase 1 as merged (consumes code from Phase 1).

**Files:**
- Create: `src/github/access.ts` (`canWrite`)
- Modify: `src/github/repo.ts` (a repo hidden without a token reads as "sign in to read this
  repo"), `src/github/read.test.ts` (one of Phase 1's tests, whose expectation this changes),
  `src/github/index.ts`
- Test: `src/github/access.test.ts`

**Interfaces:**
- Consumes: Task 2's `tokenFor`, `onTokenChange`, `requestJson`, `AuthRequiredError`; Phase 1's
  `NotFoundError`, `defaultBranch`, `listFiles`, `RepoRef` (`src/github/types.ts`).
- Produces: `canWrite(ref: RepoRef): Promise<boolean>`. With no token held for `ref.owner` it
  answers false without a request. Otherwise it reads `GET /repos/{owner}/{repo}` and answers
  `permissions.push === true`, false on a 404, and caches the answer per repo until the sign-in
  changes. `defaultBranch(ref)` and `listFiles(ref)` throw `AuthRequiredError` with the message
  `<owner>/<repo> wasn't found. If it's private, sign in to read this repo.` when GitHub answers
  404 and no token is held for the owner.

Phase 1's Library calls `defaultBranch` before `listFiles` (`refreshRepo`), so both map the 404.
Phase 1's test "maps a 404 to NotFoundError" listed a missing repo without a token, which now reads
as `AuthRequiredError` (S19); it moves to a missing file, still `NotFoundError`.

**Verify at Phase 2's start:** GitHub's docs don't say whether `permissions.push` in
`GET /repos/{owner}/{repo}` reflects a fine-grained token's own grant or only the user's role.
Check with a real token covering one repo with "Contents: read and write" and one with "Contents:
read" only, and record the answer under this task. If it is the role only, `canWrite` stays, a
commit's 403 surfaces as `StatusError` and the save says so; rule on it then and log the ruling.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [ ] **Step 1: Write the failing test,** `src/github/access.test.ts`:

  ```ts
  import { afterEach, describe, expect, it, vi } from 'vitest';
  import { FakeGitHub, fakeToken } from '../test/fake-github';
  import { AuthRequiredError, canWrite, defaultBranch, listFiles, NotFoundError, signIn, signOut } from './index';

  const token = fakeToken();
  const fake = (): FakeGitHub => new FakeGitHub({
    login: 'deck-owner', token,
    repos: [
      { owner: 'deck-owner', repo: 'private-decks', branch: 'main', private: true, files: [{ path: 'hsk1/a.txt', text: 'x' }, { path: 'README.md', text: 'y' }] },
      { owner: 'deck-owner', repo: 'public-decks', branch: 'main', files: [] },
      { owner: 'a-course', repo: 'decks', branch: 'main', files: [] },
    ],
  });
  afterEach(() => signOut());

  describe('a private repo (S19, the unit part)', () => {
    it('without a token: "sign in to read this repo", whether or not the branch is named', async () => {
      vi.stubGlobal('fetch', fake().fetch);
      const err = await listFiles({ owner: 'deck-owner', repo: 'private-decks' }).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(AuthRequiredError);
      expect((err as Error).message).toBe('deck-owner/private-decks wasn\'t found. If it\'s private, sign in to read this repo.');
      await expect(listFiles({ owner: 'deck-owner', repo: 'private-decks', branch: 'main' })).rejects.toBeInstanceOf(AuthRequiredError);
      await expect(defaultBranch({ owner: 'deck-owner', repo: 'private-decks' })).rejects.toBeInstanceOf(AuthRequiredError);
    });

    it('with a token: listed', async () => {
      vi.stubGlobal('fetch', fake().fetch);
      await signIn('deck-owner', token);
      const files = await listFiles({ owner: 'deck-owner', repo: 'private-decks', folder: 'hsk1' });
      expect(files.map((f) => f.path)).toEqual(['hsk1/a.txt']);
    });

    it('signed in, a repo that isn\'t there is still not found', async () => {
      vi.stubGlobal('fetch', fake().fetch);
      await signIn('deck-owner', token);
      await expect(listFiles({ owner: 'deck-owner', repo: 'no-such-repo' })).rejects.toBeInstanceOf(NotFoundError);
    });
  });

  describe('canWrite', () => {
    it('is false without a token for the owner, with no request', async () => {
      const spy = vi.fn<typeof fetch>(fake().fetch);
      vi.stubGlobal('fetch', spy);
      expect(await canWrite({ owner: 'deck-owner', repo: 'public-decks' })).toBe(false);
      expect(spy).not.toHaveBeenCalled();
    });

    it('follows GitHub\'s push permission, asking once per repo until the sign-in changes', async () => {
      const gh = fake();
      vi.stubGlobal('fetch', gh.fetch);
      await signIn('deck-owner', token);
      expect(await canWrite({ owner: 'deck-owner', repo: 'public-decks' })).toBe(true);
      expect(await canWrite({ owner: 'deck-owner', repo: 'public-decks' })).toBe(true);
      expect(gh.calls.filter((c) => c.path === '/repos/deck-owner/public-decks')).toHaveLength(1);
      expect(await canWrite({ owner: 'a-course', repo: 'decks' })).toBe(false);
      expect(await canWrite({ owner: 'deck-owner', repo: 'no-such-repo' })).toBe(false);
      signOut();
      expect(await canWrite({ owner: 'deck-owner', repo: 'public-decks' })).toBe(false);
    });
  });
  ```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/github/access.test.ts`. Expected:
  FAIL, `TypeError: canWrite is not a function`, and `expected NotFoundError: GitHub has nothing at
  /repos/deck-owner/private-decks. to be an instance of AuthRequiredError`.
- [ ] **Step 3: Write the code.** `src/github/access.ts`:

  ```ts
  import { requestJson } from './client';
  import { NotFoundError } from './errors';
  import type { RepoRef } from './types';
  import { onTokenChange, tokenFor } from './token';

  // Answers per repo for this sign-in; a sign-in or sign-out starts them over.
  const answers = new Map<string, boolean>();
  onTokenChange(() => answers.clear());

  /**
   * Whether the token held for the repo's owner can write to it: GitHub's `permissions.push` for the
   * repo. No token for that owner means no, without a request.
   */
  export async function canWrite(ref: RepoRef): Promise<boolean> {
    if (tokenFor(ref.owner) === undefined) return false;
    const key = `${ref.owner}/${ref.repo}`.toLowerCase();
    const known = answers.get(key);
    if (known !== undefined) return known;
    let can: boolean;
    try {
      const repo = await requestJson<{ permissions?: { push?: boolean } }>(`/repos/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.repo)}`);
      can = repo.permissions?.push === true;
    } catch (e) {
      if (!(e instanceof NotFoundError)) throw e;
      can = false;
    }
    answers.set(key, can);
    return can;
  }
  ```

  In `src/github/repo.ts`, replace

  ```ts
  import { NotFoundError } from './errors';
  ```

  with

  ```ts
  import { AuthRequiredError, NotFoundError } from './errors';
  import { tokenFor } from './token';
  ```

  then replace

  ```ts
  const branches = new Map<string, Promise<string>>();
  ```

  with

  ```ts
  const branches = new Map<string, Promise<string>>();

  /** GitHub answers 404 for a private repo read without a token: say that, rather than "not found". */
  function hiddenRepo(ref: RepoRef, error: unknown): unknown {
    if (error instanceof NotFoundError && tokenFor(ref.owner) === undefined) {
      return new AuthRequiredError(`${ref.owner}/${ref.repo} wasn't found. If it's private, sign in to read this repo.`, { cause: error });
    }
    return error;
  }
  ```

  then replace

  ```ts
      branch = requestJson<{ default_branch: string }>(repoPath(ref)).then((repo) => repo.default_branch);
  ```

  with

  ```ts
      branch = requestJson<{ default_branch: string }>(repoPath(ref)).then(
        (repo) => repo.default_branch,
        (error: unknown) => {
          throw hiddenRepo(ref, error);
        },
      );
  ```

  then replace (Phase 1's `listFiles` keeps its body under a new, unexported name)

  ```ts
  /** Every file in the repo's branch (the default one when the ref names none), inside its folder. */
  export async function listFiles(ref: RepoRef): Promise<RepoFile[]> {
  ```

  with

  ```ts
  /** Every file in the repo's branch (the default one when the ref names none), inside its folder. */
  async function listRepoFiles(ref: RepoRef): Promise<RepoFile[]> {
  ```

  and replace

  ```ts
  function fromBase64(base64: string): Uint8Array {
  ```

  with

  ```ts
  /** listRepoFiles, with a repo GitHub hides without a token read as "sign in to read this repo". */
  export async function listFiles(ref: RepoRef): Promise<RepoFile[]> {
    try {
      return await listRepoFiles(ref);
    } catch (error) {
      throw hiddenRepo(ref, error);
    }
  }

  function fromBase64(base64: string): Uint8Array {
  ```

  In `src/github/read.test.ts`, the test "maps a 404 to NotFoundError" lists a missing repo
  without a token, which now reads as `AuthRequiredError`; it reads a missing file instead, so it
  still pins the 404 mapping. Replace

  ```ts
      await expect(listFiles({ owner: 'learner', repo: 'missing', branch: 'main' })).rejects.toBeInstanceOf(NotFoundError);
  ```

  with

  ```ts
      await expect(readText({ owner: 'learner', repo: 'missing', branch: 'main' }, 'a.txt')).rejects.toBeInstanceOf(NotFoundError);
  ```

  Add to the end of `src/github/index.ts`:

  ```ts
  export { canWrite } from './access';
  ```

- [ ] **Step 4: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC`, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests.
- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  feat(github): 🤖 read private repos signed in, and ask whether the token can write

  Without a token, a repo GitHub hides reads as "sign in to read this repo" rather than
  "not found", from defaultBranch and listFiles alike (S19). canWrite asks GitHub for the repo's push
  permission once per repo per sign-in, and says no without a request when no token is held for the
  owner; saving uses it to decide whose log counts. Phase 1's 404 test moves to a missing file.

  New test failed first with: TypeError: canWrite is not a function

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 3
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add src/github/access.ts src/github/access.test.ts src/github/repo.ts src/github/read.test.ts src/github/index.ts`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [ ] **Step 6: Review, look forward, close.**

  Tier 1: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `TASK_BASE`, its two axes (Standards, Spec) in two subagents, given this task, its scenario rows and the spec; plus the security checklist below; at most one re-review (superpowers' `re-review-prompt.md`). Say at dispatch: "Tier 1; two-axis code-review plus the security checklist; one re-review at most."

  Security checklist, one line each in the review and under `Rounds:`:
  - **Secrets:** no new place holds the token; `access.ts` caches booleans.
  - **Permissions:** `canWrite` answers only for the token's owner; any other owner is false with no request; the cache empties on every sign-in and sign-out (test).
  - **Network exposure:** one `GET /repos/{owner}/{repo}` per repo per sign-in, through `request()`.
  - **Failing closed:** a 404 is "can't write"; any other failure (offline, the rate limit) propagates rather than answering yes.
  - **Injection:** owner and repo are `encodeURIComponent`-ed into the path.
  - **Logging:** none added; the message names the repo only.

  Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Grep the docs for every name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.

  Forward: Task 5's specs quote the exact message; Task 9 consumes `canWrite`; Phase 5 uses `canWrite` to offer repos. Rewrite any listing the build changed.

  Docs: `docs/architecture.md`: `canWrite`'s comment becomes "push permission, asked once per repo per sign-in".

  Close, in its own commit: tick this task's boxes, set **Now** to the next task, add any "Built differently" note and "Ruling:" lines, put deferred findings on the phase-end list, fill this task's scenarios in the spec's Phase and task column and set their status to `built`. The message:

  ```text
  docs(plan): 🤖 close Task 3: Private repos and write access

  Drift: <how the build departed from the plan, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 1
  Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 3
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then the ledger line `Task 3: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) in `.superpowers/sdd/2026-11-30-flashcards-phase-2/progress.md`. CI: the task is closed once a run on its closing commit, or a later one on the branch, is green; a red run reopens it (`docs(plan): 🤖 reopen Task 3: CI red`).

***

### Task 4: Commits through the Git Data API

**Tier:** 1 · **Scenarios:** S24 (the check that never overwrites; Task 10 adds fetch, merge, retry)

Listing run: 2026-11-30, in a scratch build of Phase 1's listings as its plan writer ran them that day (all green there: 190 unit tests, 11 browser tests), with every Phase 2 task applied (313 of 313 unit tests, again under `TZ=UTC`; 14 of 14 browser tests): `commit.test.ts` 10 of 10; `tsc --noEmit` and ESLint clean. Run again at Phase 2's start against Phase 1 as merged (consumes code from Phase 1).

GitHub's REST docs, read 2026-11-30: `GET …/git/ref/heads/{b}` (singular `ref`); `GET
…/git/commits/{sha}` (`tree.sha`); `GET …/git/trees/{sha}?recursive=1` (`truncated` past 100,000
entries or 7 MB); `POST …/git/blobs` (`encoding: "base64"`); `POST …/git/trees` (`base_tree`; an
entry with `sha: null` deletes, and deleting a path that isn't there is an error); `POST
…/git/commits` (`parents: [head]`); `PATCH …/git/refs/heads/{b}` (plural `refs`; `force: false`
allows a fast-forward only; 409 and 422 listed). **Verify at Phase 2's start:** the docs don't tie
the 409 on the ref read to an empty repository; check with a new empty repo, and correct the
"no commits yet" test's status if GitHub answers otherwise.

**Files:**
- Create: `src/github/commit.ts`
- Modify: `src/github/index.ts`
- Test: `src/github/commit.test.ts`

**Interfaces:**
- Consumes: Task 2's `request`, `requestJson`, `tokenFor`, `AuthRequiredError`, `ConflictError`,
  `StatusError`; Phase 1's `defaultBranch(ref): Promise<string>`, `RepoRef`.
- Produces (as `docs/architecture.md` gives them; Phase 5 builds on them):
  - `interface FileChange { path: string; content: string | Uint8Array | null; expectedSha?: string | null }`:
    content null deletes; `expectedSha` undefined, don't check; null, the file must not exist yet;
    a sha, the file must still have it. Paths are from the repo root.
  - `commitFiles(ref: RepoRef, changes: FileChange[], message: string): Promise<{ commitSha: string; shas: Record<string, string> }>`:
    one commit for every change; `shas`, each written path's new blob sha. A mismatch, or a head
    that moved meanwhile, throws `ConflictError` and changes nothing on the branch. No token for
    `ref.owner`: `AuthRequiredError`, nothing sent. A repo with no commits: `Error('<owner>/<repo>
    has no commits yet: add a README on GitHub first, then save again.')`.

The calls, in order: [`GET /repos/{o}/{r}` for the default branch, when `ref.branch` is unset] →
`GET git/ref/heads/{b}` → `GET git/commits/{head}` → [`GET git/trees/{tree}?recursive=1`, when a
change has an `expectedSha` or deletes] → `POST git/blobs` per written file → `POST git/trees` →
`POST git/commits` → `PATCH git/refs/heads/{b}` with `force: false`.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [ ] **Step 1: Write the failing test,** `src/github/commit.test.ts`:

  ```ts
  import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
  import { FakeGitHub, fakeToken } from '../test/fake-github';
  import { AuthRequiredError, ConflictError, commitFiles, signIn, signOut } from './index';

  const token = fakeToken();
  const ref = { owner: 'deck-owner', repo: 'decks', branch: 'main' };
  let gh: FakeGitHub;
  let bodies: { method: string; path: string; body: unknown }[];

  beforeEach(async () => {
    gh = new FakeGitHub({
      login: 'deck-owner', token,
      repos: [{
        owner: 'deck-owner', repo: 'decks', branch: 'main',
        files: [{ path: 'hsk1/ch3.txt', text: 'English|Hanzi\nhello|你好\n' }, { path: 'hsk1/old.png', bytes: Buffer.from([1, 2]) }],
      }],
    });
    bodies = [];
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (input, init) => {
      const method = init?.method ?? 'GET';
      bodies.push({ method, path: new URL(String(input)).pathname, body: init?.body ? JSON.parse(String(init.body)) : null });
      return gh.fetch(input, init);
    }));
    await signIn('deck-owner', token);
  });
  afterEach(() => signOut());

  const writes = (): string[] => bodies.filter((b) => b.method !== 'GET').map((b) => `${b.method} ${b.path}`);

  describe('commitFiles', () => {
    it('writes several files, text and bytes, in one commit through the Git Data API', async () => {
      const deckSha = gh.sha('deck-owner', 'decks', 'hsk1/ch3.txt');
      const result = await commitFiles(ref, [
        { path: 'hsk1/ch3.txt', content: 'English|Hanzi\nhello|你好\ntea|茶\n', expectedSha: deckSha },
        { path: 'hsk1/ch3.reviews.tsv', content: '2026-12-01T09:00:00.000Z\t你好\treview\tEnglish>Hanzi\tgood\n', expectedSha: null },
        { path: 'hsk1/media/tea.png', content: new Uint8Array([137, 80, 78, 71, 0, 255]) },
      ], 'flashcards: edit hsk1/ch3 (1 added)');
      expect(gh.commits).toEqual([{ owner: 'deck-owner', repo: 'decks', message: 'flashcards: edit hsk1/ch3 (1 added)', paths: ['hsk1/ch3.reviews.tsv', 'hsk1/ch3.txt', 'hsk1/media/tea.png'] }]);
      expect(gh.file('deck-owner', 'decks', 'hsk1/ch3.txt')).toBe('English|Hanzi\nhello|你好\ntea|茶\n');
      expect(result.shas).toEqual({
        'hsk1/ch3.txt': gh.sha('deck-owner', 'decks', 'hsk1/ch3.txt'),
        'hsk1/ch3.reviews.tsv': gh.sha('deck-owner', 'decks', 'hsk1/ch3.reviews.tsv'),
        'hsk1/media/tea.png': gh.sha('deck-owner', 'decks', 'hsk1/media/tea.png'),
      });
      expect(writes()).toEqual([
        'POST /repos/deck-owner/decks/git/blobs',
        'POST /repos/deck-owner/decks/git/blobs',
        'POST /repos/deck-owner/decks/git/blobs',
        'POST /repos/deck-owner/decks/git/trees',
        'POST /repos/deck-owner/decks/git/commits',
        'PATCH /repos/deck-owner/decks/git/refs/heads/main',
      ]);
      expect(bodies.at(-1)?.body).toMatchObject({ force: false });
    });

    it('checks every expected sha before writing anything (S24)', async () => {
      await expect(commitFiles(ref, [
        { path: 'hsk1/ch3.reviews.tsv', content: 'x', expectedSha: null },
        { path: 'hsk1/ch3.txt', content: 'changed', expectedSha: 'a'.repeat(40) },
      ], 'm')).rejects.toBeInstanceOf(ConflictError);
      expect(writes()).toEqual([]);
      expect(gh.file('deck-owner', 'decks', 'hsk1/ch3.txt')).toBe('English|Hanzi\nhello|你好\n');
    });

    it('with expectedSha null, refuses to replace a file that appeared meanwhile (S24)', async () => {
      gh.setFile('deck-owner', 'decks', 'hsk1/ch3.reviews.tsv', 'another device\'s log\n');
      await expect(commitFiles(ref, [{ path: 'hsk1/ch3.reviews.tsv', content: 'mine\n', expectedSha: null }], 'm')).rejects.toBeInstanceOf(ConflictError);
      expect(gh.file('deck-owner', 'decks', 'hsk1/ch3.reviews.tsv')).toBe('another device\'s log\n');
    });

    it('refuses when the branch moves during the commit, and keeps the other commit (S24)', async () => {
      const inner = gh.fetch;
      vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (input, init) => {
        const res = await inner(input, init);
        if (init?.method === 'POST' && String(input).endsWith('/git/commits')) gh.setFile('deck-owner', 'decks', 'other.txt', 'elsewhere');
        return res;
      }));
      await expect(commitFiles(ref, [{ path: 'hsk1/ch3.reviews.tsv', content: 'mine\n' }], 'm')).rejects.toBeInstanceOf(ConflictError);
      expect(gh.file('deck-owner', 'decks', 'other.txt')).toBe('elsewhere');
      expect(gh.file('deck-owner', 'decks', 'hsk1/ch3.reviews.tsv')).toBeUndefined();
    });

    it.each([409, 422] as const)('turns a %i on the branch update into ConflictError', async (status) => {
      gh.failNextPatch(status);
      await expect(commitFiles(ref, [{ path: 'a.txt', content: 'x' }], 'm')).rejects.toBeInstanceOf(ConflictError);
    });

    it('deletes a file with content null, and skips deleting one that is not there', async () => {
      await commitFiles(ref, [{ path: 'hsk1/old.png', content: null }, { path: 'never-was.png', content: null }, { path: 'a.txt', content: 'x' }], 'm');
      expect(gh.file('deck-owner', 'decks', 'hsk1/old.png')).toBeUndefined();
      expect(gh.commits[0]?.paths).toEqual(['a.txt', 'hsk1/old.png']);
    });

    it('uses the default branch when the ref names none', async () => {
      await commitFiles({ owner: 'deck-owner', repo: 'decks' }, [{ path: 'a.txt', content: 'x' }], 'm');
      expect(gh.file('deck-owner', 'decks', 'a.txt')).toBe('x');
    });

    it('needs a token for the repo\'s owner, and sends nothing without one', async () => {
      signOut();
      bodies = [];
      await expect(commitFiles(ref, [{ path: 'a.txt', content: 'x' }], 'm')).rejects.toBeInstanceOf(AuthRequiredError);
      expect(bodies).toEqual([]);
    });

    it('says so when the repo has no commits yet', async () => {
      vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => new Response('{"message":"Git Repository is empty."}', { status: 409 })));
      await expect(commitFiles(ref, [{ path: 'a.txt', content: 'x' }], 'm')).rejects.toThrow('deck-owner/decks has no commits yet: add a README on GitHub first, then save again.');
    });
  });
  ```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/github/commit.test.ts`. Expected:
  FAIL, `TypeError: commitFiles is not a function`.
- [ ] **Step 3: Write the code.** `src/github/commit.ts`:

  ```ts
  import { request, requestJson } from './client';
  import { AuthRequiredError, ConflictError, StatusError } from './errors';
  import { defaultBranch } from './repo';
  import type { RepoRef } from './types';
  import { tokenFor } from './token';

  /**
   * One file in a commit. `content` null deletes the file. `expectedSha`: undefined, don't check;
   * null, the file must not exist yet; a sha, the file must still have that blob sha.
   */
  export interface FileChange { path: string; content: string | Uint8Array | null; expectedSha?: string | null }

  const enc = encodeURIComponent;

  function toBase64(content: string | Uint8Array): string {
    const bytes = typeof content === 'string' ? new TextEncoder().encode(content) : content;
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(binary);
  }

  function send(method: 'POST' | 'PATCH', body: unknown): RequestInit {
    return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
  }

  /**
   * Writes every change as one commit on the branch, through GitHub's Git Data API: blobs, a tree on
   * the head's tree, a commit whose parent is the head, then a fast-forward-only branch update. Every
   * expectedSha is checked against the head's tree before anything is written. A mismatch, or a head
   * that moved meanwhile, throws ConflictError and writes nothing: a commit never overwrites. Returns
   * the commit and the new blob sha of each written path.
   */
  export async function commitFiles(
    ref: RepoRef,
    changes: FileChange[],
    message: string,
  ): Promise<{ commitSha: string; shas: Record<string, string> }> {
    const repoName = `${ref.owner}/${ref.repo}`;
    if (tokenFor(ref.owner) === undefined) throw new AuthRequiredError(`Sign in to save to ${repoName}.`);
    if (new Set(changes.map((c) => c.path)).size !== changes.length) throw new Error('A commit changes each path once.');
    const base = `/repos/${enc(ref.owner)}/${enc(ref.repo)}`;
    const branch = (ref.branch ?? (await defaultBranch(ref))).split('/').map(enc).join('/');

    let head: string;
    try {
      head = (await requestJson<{ object: { sha: string } }>(`${base}/git/ref/heads/${branch}`)).object.sha;
    } catch (e) {
      if (e instanceof StatusError && e.status === 409) {
        throw new Error(`${repoName} has no commits yet: add a README on GitHub first, then save again.`, { cause: e });
      }
      throw e;
    }
    const baseTree = (await requestJson<{ tree: { sha: string } }>(`${base}/git/commits/${head}`)).tree.sha;

    let current = new Map<string, string>();
    if (changes.some((c) => c.expectedSha !== undefined || c.content === null)) {
      const tree = await requestJson<{ truncated: boolean; tree: { path: string; type: string; sha: string }[] }>(
        `${base}/git/trees/${baseTree}?recursive=1`,
      );
      current = new Map(tree.tree.filter((e) => e.type === 'blob').map((e) => [e.path, e.sha]));
      for (const c of changes) {
        if (c.expectedSha === undefined && c.content !== null) continue;
        const sha = current.get(c.path) ?? null;
        if (sha === null && tree.truncated) throw new Error(`${repoName} is too large to check ${c.path} before saving.`);
        if (c.expectedSha !== undefined && sha !== c.expectedSha) {
          throw new ConflictError(`${c.path} changed on GitHub since it was loaded.`);
        }
      }
    }

    const entries: { path: string; mode: '100644'; type: 'blob'; sha: string | null }[] = [];
    const shas: Record<string, string> = {};
    for (const c of changes) {
      if (c.content === null) {
        if (current.has(c.path)) entries.push({ path: c.path, mode: '100644', type: 'blob', sha: null });
        continue;
      }
      const blob = await requestJson<{ sha: string }>(`${base}/git/blobs`, send('POST', { content: toBase64(c.content), encoding: 'base64' }));
      shas[c.path] = blob.sha;
      entries.push({ path: c.path, mode: '100644', type: 'blob', sha: blob.sha });
    }
    if (entries.length === 0) return { commitSha: head, shas };

    const tree = await requestJson<{ sha: string }>(`${base}/git/trees`, send('POST', { base_tree: baseTree, tree: entries }));
    const commit = await requestJson<{ sha: string }>(`${base}/git/commits`, send('POST', { message, tree: tree.sha, parents: [head] }));
    try {
      await request(`${base}/git/refs/heads/${branch}`, send('PATCH', { sha: commit.sha, force: false }));
    } catch (e) {
      if (e instanceof StatusError && (e.status === 409 || e.status === 422)) {
        throw new ConflictError(`${repoName} changed on GitHub while saving.`, { cause: e });
      }
      throw e;
    }
    return { commitSha: commit.sha, shas };
  }
  ```

  Add to the end of `src/github/index.ts`:

  ```ts
  export { commitFiles, type FileChange } from './commit';
  ```

- [ ] **Step 4: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC`, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests.
- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  feat(github): 🤖 commit any number of files at once, never over a newer version

  commitFiles writes every change as one commit through GitHub's Git Data API. It checks
  each expected blob sha against the head's tree before writing anything (null: the file must not
  exist yet), and moves the branch fast-forward only, so a file or branch that changed on GitHub
  meanwhile raises ConflictError instead of being overwritten (S24). It returns each written path's
  new blob sha for the caller to keep.

  New test failed first with: TypeError: commitFiles is not a function

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 4
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add src/github/commit.ts src/github/commit.test.ts src/github/index.ts`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [ ] **Step 6: Review, look forward, close.**

  Tier 1: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `TASK_BASE`, its two axes (Standards, Spec) in two subagents, given this task, its scenario rows and the spec; plus the security checklist below; at most one re-review (superpowers' `re-review-prompt.md`). Say at dispatch: "Tier 1; two-axis code-review plus the security checklist; one re-review at most."

  Security checklist, one line each in the review and under `Rounds:`:
  - **Secrets:** the token is only in `request()`'s header; messages and contents come from the caller.
  - **Permissions:** writing needs the owner's token (AuthRequiredError otherwise, nothing sent); a 403 from GitHub surfaces as `StatusError` and is never retried.
  - **Network exposure:** seven or eight requests per commit, all through `request()`; no `force: true` anywhere (the test reads the PATCH body).
  - **Failing closed:** every expected sha is checked before the first POST; a truncated tree that hides a checked path throws; a 409 or 422 on the branch update is ConflictError, never a forced retry.
  - **Injection:** paths travel in JSON bodies, never in URLs; branch segments are `encodeURIComponent`-ed; the message is the caller's plain text.
  - **Logging:** none; ConflictError names a path or the repo.

  Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Grep the docs for every name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.

  Forward: Task 10's `saveProgress` consumes `commitFiles`, `FileChange` and `shas`; Phase 5's save of a deck, its log and uploads consumes them too. Rewrite any listing that quotes a call or message the build changed.

  Docs: `docs/architecture.md`'s saving sequence diagram stays true ("commit log (expected sha)"); add "Git Data API, one commit" to `commitFiles`'s comment.

  Close, in its own commit: tick this task's boxes, set **Now** to the next task, add any "Built differently" note and "Ruling:" lines, put deferred findings on the phase-end list, fill this task's scenarios in the spec's Phase and task column and set their status to `built`. The message:

  ```text
  docs(plan): 🤖 close Task 4: Commits through the Git Data API

  Drift: <how the build departed from the plan, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 1
  Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 4
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then the ledger line `Task 4: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) in `.superpowers/sdd/2026-11-30-flashcards-phase-2/progress.md`. CI: the task is closed once a run on its closing commit, or a later one on the branch, is green; a red run reopens it (`docs(plan): 🤖 reopen Task 4: CI red`).

***

### Task 5: The sign-in page, Forget token, and private repos in the Library

**Tier:** 1 · **Scenarios:** S17 (the browser part), S19 (the browser part), S27 (the message)

Listing run: 2026-11-30, in a scratch build of Phase 1's listings as its plan writer ran them that day (all green there: 190 unit tests, 11 browser tests), with every Phase 2 task applied (313 of 313 unit tests, again under `TZ=UTC`; 14 of 14 browser tests): `SignIn.test.tsx` 4 of 4, `messages.test.ts` 3 of 3; in Chromium, `e2e/signin.spec.ts` and `e2e/private-repo.spec.ts` 1 of 1 each, Phase 1's `e2e/library.spec.ts` 2 of 2 with its one edit below; `tsc --noEmit` and ESLint clean. Run again at Phase 2's start against Phase 1 as merged (consumes code from Phase 1).

**Files:**
- Create: `src/ui/signin/useSignedIn.ts`, `src/ui/signin/SignInPage.tsx`,
  `src/ui/signin/SignInStatus.tsx`, `e2e/signin.spec.ts`, `e2e/private-repo.spec.ts`
- Modify: `src/ui/pages.tsx` (the `/signin` page, off the nav), `src/ui/Header.tsx` (the
  `header-end` slot), `src/ui/library/messages.ts` (the 404 and rate-limit sentences, now that
  sign-in exists), `e2e/library.spec.ts` (Phase 1's "a repo GitHub does not have" expectation)
- Test: `src/ui/signin/SignIn.test.tsx`, `src/ui/library/messages.test.ts`

**Interfaces:**
- Consumes: Task 2's `signIn`, `signOut`, `signedIn`, `onAuthChange`; Task 3's message; Task 1's
  `fakeGitHub(page, repos, auth)`, `signInAs`, `fakeToken`; Phase 1's `PAGES`, `Header`,
  `useRoute`, `navigate`, `href`, `errorMessage(error: unknown): string`, the Library's labels
  ("Repo", "Add", "Refresh", each repo an `article` named `<owner>/<repo> decks`).
- Produces: route `#/signin` (`?back=<path>` returns there; else `#/library`); labels "GitHub login"
  (`autocomplete="username"`) and "Token" (`type="password"`, `autocomplete="current-password"`),
  button "Sign in", in a `<form method="post">` whose inputs have no `name`; the header's
  `role="group"` named "GitHub sign-in" holding a "Sign in" link or "Signed in as <login>" and a
  "Forget token" button; `useSignedIn(): string | null`.

Why no `name` on the inputs: a native submission (script failed, or a stray Enter before React
loads) sends only named fields, so the token can't reach a URL or a server. Phase 1's policy also
has `form-action 'none'`, which blocks native submission outright. Password managers fill by
`autocomplete` and the field types.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [ ] **Step 1: Write the failing tests.** `src/ui/signin/SignIn.test.tsx`:

  ```tsx
  import { render, screen, within } from '@testing-library/react';
  import userEvent from '@testing-library/user-event';
  import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
  import { signOut, signedIn } from '../../github';
  import { resetDb } from '../../store';
  import { FakeGitHub, fakeToken } from '../../test/fake-github';
  import { App } from '../App';

  const token = fakeToken();

  beforeEach(async () => {
    await resetDb();
    vi.stubGlobal('fetch', new FakeGitHub({ login: 'deck-owner', token, repos: [] }).fetch);
    window.location.hash = '#/signin';
  });
  afterEach(() => signOut());

  describe('the sign-in form (S17)', () => {
    it('is a real form a password manager can fill: a username field and a password field, neither named', async () => {
      render(<App />);
      const login = await screen.findByLabelText('GitHub login');
      const secret = screen.getByLabelText('Token');
      expect(login.getAttribute('autocomplete')).toBe('username');
      expect(secret.getAttribute('type')).toBe('password');
      expect(secret.getAttribute('autocomplete')).toBe('current-password');
      expect(login.closest('form')).toBe(secret.closest('form'));
      expect(login.closest('form')?.getAttribute('method')).toBe('post');
      expect(login.hasAttribute('name')).toBe(false);
      expect(secret.hasAttribute('name')).toBe(false);
    });

    it('signs in, goes on to the Library, and shows the login in the header', async () => {
      render(<App />);
      await userEvent.type(await screen.findByLabelText('GitHub login'), 'deck-owner');
      await userEvent.type(screen.getByLabelText('Token'), token);
      await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
      expect(await within(screen.getByRole('group', { name: 'GitHub sign-in' })).findByText('Signed in as deck-owner')).toBeTruthy();
      expect(signedIn()).toBe('deck-owner');
      expect(window.location.hash).toBe('#/library');
      expect(document.body.innerHTML).not.toContain(token);
    });

    it('says why when GitHub refuses the token, and shows no token', async () => {
      render(<App />);
      const wrong = fakeToken();
      await userEvent.type(await screen.findByLabelText('GitHub login'), 'deck-owner');
      await userEvent.type(screen.getByLabelText('Token'), wrong);
      await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
      expect((await screen.findByRole('alert')).textContent).toBe('GitHub refused the token. Sign in again with one that hasn\'t expired.');
      expect((screen.getByLabelText('Token') as HTMLInputElement).value).toBe('');
      expect(document.body.innerHTML).not.toContain(wrong);
      expect(signedIn()).toBeNull();
    });

    it('Forget token in the header signs out', async () => {
      render(<App />);
      await userEvent.type(await screen.findByLabelText('GitHub login'), 'deck-owner');
      await userEvent.type(screen.getByLabelText('Token'), token);
      await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
      const status = await screen.findByRole('group', { name: 'GitHub sign-in' });
      await userEvent.click(await within(status).findByRole('button', { name: 'Forget token' }));
      expect(signedIn()).toBeNull();
      expect(within(status).getByRole('link', { name: 'Sign in' })).toBeTruthy();
    });
  });
  ```

  `src/ui/library/messages.test.ts`:

  ```ts
  import { afterEach, describe, expect, it, vi } from 'vitest';
  import { AuthRequiredError, NotFoundError, RateLimitError, signIn, signOut } from '../../github';
  import { FakeGitHub, fakeToken } from '../../test/fake-github';
  import { errorMessage } from './messages';

  afterEach(() => signOut());

  describe('what the Library says', () => {
    it('GitHub\'s hourly limit without a token: the time it resets, and that signing in raises it (S27)', () => {
      const reset = new Date(2026, 11, 1, 14, 5);
      const time = reset.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      expect(errorMessage(new RateLimitError(reset))).toBe(`GitHub's hourly limit for this device (60 requests without sign-in) is used up. It resets at ${time}. Signing in raises it to 5,000.`);
    });

    it('the same limit signed in', async () => {
      const token = fakeToken();
      vi.stubGlobal('fetch', new FakeGitHub({ login: 'deck-owner', token, repos: [] }).fetch);
      await signIn('deck-owner', token);
      const reset = new Date(2026, 11, 1, 14, 5);
      const time = reset.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      expect(errorMessage(new RateLimitError(reset))).toBe(`GitHub's hourly limit for this token (5,000 requests) is used up. It resets at ${time}.`);
    });

    it('a private repo without sign-in, and a repo that isn\'t there', () => {
      expect(errorMessage(new AuthRequiredError('deck-owner/private-decks wasn\'t found. If it\'s private, sign in to read this repo.'))).toBe('deck-owner/private-decks wasn\'t found. If it\'s private, sign in to read this repo.');
      expect(errorMessage(new NotFoundError('x'))).toBe('GitHub can\'t find that repo, branch or folder. Check the spelling, and that your token covers a private repo.');
    });
  });
  ```

  `e2e/signin.spec.ts` (S17 in the browser: storage, address, page, console, every request):

  ```ts
  // S17: signing in with a login and a token from a password manager. The token is held in memory
  // only: in no browser storage, address, page or log, and sent to api.github.com alone; Forget and
  // closing the tab clear it. GitHub is faked; the service worker is off so routing sees every request.
  import { expect, test, type Page } from '@playwright/test';
  import { fakeGitHub, fakeToken, signInAs, type FakeRepo } from './fake-github';

  test.use({ serviceWorkers: 'block' });

  const DECK = '#deck:Private words\n#columns:English|Hanzi\n#key:Hanzi\nhello|你好\n';
  const repos: FakeRepo[] = [{ owner: 'deck-owner', repo: 'private-decks', branch: 'main', private: true, files: [{ path: 'words.txt', text: DECK }] }];

  /** Everything the page keeps or shows, as one text to search. */
  async function everythingKept(page: Page): Promise<string> {
    return page.evaluate(async () => {
      const parts: string[] = [location.href, document.cookie, document.documentElement.outerHTML];
      for (const store of [localStorage, sessionStorage]) {
        for (let i = 0; i < store.length; i += 1) {
          const key = store.key(i) ?? '';
          parts.push(key, store.getItem(key) ?? '');
        }
      }
      for (const info of await indexedDB.databases()) {
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
          const open = indexedDB.open(info.name ?? '');
          open.onsuccess = () => resolve(open.result);
          open.onerror = () => reject(open.error ?? new Error('open failed'));
        });
        for (const name of Array.from(db.objectStoreNames)) {
          const all = await new Promise<unknown[]>((resolve, reject) => {
            const request = db.transaction(name).objectStore(name).getAll();
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error ?? new Error('read failed'));
          });
          parts.push(JSON.stringify(all));
        }
        db.close();
      }
      for (const name of await caches.keys()) {
        for (const request of await (await caches.open(name)).keys()) parts.push(request.url);
      }
      return parts.join('\n');
    });
  }

  test('S17: the token is held in memory only, sent only to api.github.com, and forgotten', async ({ page, context }) => {
    const token = fakeToken();
    const github = await fakeGitHub(page, repos, { login: 'deck-owner', token });
    const logs: string[] = [];
    page.on('console', (message) => logs.push(message.text()));
    page.on('pageerror', (error) => logs.push(String(error)));
    const sent: { url: string; auth: string | undefined; body: string | null }[] = [];
    page.on('request', (request) => sent.push({ url: request.url(), auth: request.headers().authorization, body: request.postData() }));

    await signInAs(page, 'deck-owner', token);
    await page.getByLabel('Repo').fill('deck-owner/private-decks');
    await page.getByRole('button', { name: 'Add' }).click();
    const repo = page.getByRole('article', { name: 'deck-owner/private-decks decks' });
    await expect(repo.getByRole('link', { name: 'Private words' })).toBeVisible();

    expect(await everythingKept(page)).not.toContain(token);
    expect(logs.join('\n')).not.toContain(token);
    for (const request of sent) {
      expect(request.url).not.toContain(token);
      expect(request.body ?? '').not.toContain(token);
      if (request.auth !== undefined) expect(new URL(request.url).origin).toBe('https://api.github.com');
    }
    expect(github.calls.filter((call) => call.authorized).length).toBeGreaterThan(1);

    // Forget token: signed out, and the next request goes without it.
    const status = page.getByRole('group', { name: 'GitHub sign-in' });
    await status.getByRole('button', { name: 'Forget token' }).click();
    await expect(status.getByRole('link', { name: 'Sign in' })).toBeVisible();
    await repo.getByRole('button', { name: 'Refresh' }).click();
    await expect(repo.getByRole('alert')).toHaveText("deck-owner/private-decks wasn't found. If it's private, sign in to read this repo.");
    expect(github.calls.at(-1)?.authorized).toBe(false);

    // Closing the tab: the next tab starts signed out.
    await signInAs(page, 'deck-owner', token);
    await page.close();
    const next = await context.newPage();
    await fakeGitHub(next, repos, { login: 'deck-owner', token });
    await next.goto('#/library');
    await expect(next.getByRole('group', { name: 'GitHub sign-in' }).getByRole('link', { name: 'Sign in' })).toBeVisible();
    expect(await everythingKept(next)).not.toContain(token);
  });
  ```

  `e2e/private-repo.spec.ts` (S19):

  ```ts
  // S19: a private repo in the Library: without a token, "sign in to read this repo"; with one, its
  // decks listed and read. GitHub is faked; the service worker is off so routing sees every request.
  import { expect, test } from '@playwright/test';
  import { fakeGitHub, fakeToken, signInAs } from './fake-github';

  test.use({ serviceWorkers: 'block' });

  const DECK = '#deck:Private words\n#columns:English|Hanzi\n#key:Hanzi\nhello|你好\n';

  test('S19: a private repo is read once signed in', async ({ page }) => {
    const token = fakeToken();
    await fakeGitHub(page, [{ owner: 'deck-owner', repo: 'private-decks', branch: 'main', private: true, files: [{ path: 'words.txt', text: DECK }] }], { login: 'deck-owner', token });

    await page.goto('#/library');
    await page.getByLabel('Repo').fill('deck-owner/private-decks');
    await page.getByRole('button', { name: 'Add' }).click();
    const repo = page.getByRole('article', { name: 'deck-owner/private-decks decks' });
    await expect(repo.getByRole('alert')).toHaveText("deck-owner/private-decks wasn't found. If it's private, sign in to read this repo.");

    await signInAs(page, 'deck-owner', token);
    await repo.getByRole('button', { name: 'Refresh' }).click();
    await expect(repo.getByRole('link', { name: 'Private words' })).toBeVisible();
    await repo.getByRole('link', { name: 'Private words' }).click();
    await expect(page.getByRole('article', { name: 'Card from Private words' })).toBeVisible();
  });
  ```

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS=src/ui/signin/SignIn.test.tsx`:
  FAIL, `Unable to find a label with the text of: GitHub login` (the route shows Study).
  `make test ARGS=src/ui/library/messages.test.ts`: FAIL on the sentences. `make e2e
  ARGS=e2e/signin.spec.ts`: FAIL in `signInAs`, `getByLabel('GitHub login')` not found.
- [ ] **Step 3: Write the code.** `src/ui/signin/useSignedIn.ts`:

  ```ts
  // The signed-in login for React: re-renders on every sign-in and sign-out. Never the token.
  import { useSyncExternalStore } from 'react';
  import { onAuthChange, signedIn } from '../../github';

  export function useSignedIn(): string | null {
    return useSyncExternalStore(onAuthChange, signedIn, () => null);
  }
  ```

  `src/ui/signin/SignInPage.tsx`:

  ```tsx
  // Sign-in: a GitHub login and a fine-grained token, in a form a password manager can fill (the
  // token is the password). The token goes to src/github's memory and nowhere else: the inputs have
  // no name, so even a native submission couldn't carry it, and the policy's form-action 'none'
  // blocks one anyway.
  import { useState, type FormEvent } from 'react';
  import { signIn, signOut } from '../../github';
  import { navigate, useRoute } from '../router';
  import { useSignedIn } from './useSignedIn';

  export function SignInPage() {
    const login = useSignedIn();
    const { params } = useRoute();
    const [name, setName] = useState('');
    const [token, setToken] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const submit = async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      setBusy(true);
      setError(null);
      try {
        await signIn(name, token);
        navigate(params.get('back') ?? '/library');
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Signing in failed.');
      } finally {
        setToken('');
        setBusy(false);
      }
    };

    if (login !== null) {
      return (
        <section className="page">
          <h2>Signed in</h2>
          <p>{`You're signed in to GitHub as ${login}. The token is held in this tab's memory only: closing the tab forgets it.`}</p>
          <button type="button" className="btn" onClick={signOut}>Forget token</button>
        </section>
      );
    }
    return (
      <section className="page">
        <h2>Sign in to GitHub</h2>
        <p className="note">
          Signing in reads your private deck repos and saves your progress to them. Use a fine-grained personal access token
          with "Contents: read and write" on your deck repos only. Keep it in your password manager: this app holds it in
          this tab's memory, sends it to api.github.com and nowhere else, and never stores it.
        </p>
        <form method="post" onSubmit={(event) => void submit(event)}>
          <label className="lbl" htmlFor="signin-login">GitHub login</label>
          <input id="signin-login" type="text" autoComplete="username" autoCapitalize="none" spellCheck={false} required value={name} onChange={(event) => setName(event.target.value)} />
          <label className="lbl" htmlFor="signin-token">Token</label>
          <input id="signin-token" type="password" autoComplete="current-password" required value={token} onChange={(event) => setToken(event.target.value)} />
          <button type="submit" className="btn primary" disabled={busy}>Sign in</button>
          {error !== null && <p className="note error" role="alert">{error}</p>}
        </form>
      </section>
    );
  }
  ```

  `src/ui/signin/SignInStatus.tsx`:

  ```tsx
  // The header's end: a Sign in link, or the login and Forget token.
  import { signOut } from '../../github';
  import { href } from '../router';
  import { useSignedIn } from './useSignedIn';

  export function SignInStatus() {
    const login = useSignedIn();
    return (
      <div role="group" aria-label="GitHub sign-in" className="signin-status">
        {login === null ? (
          <a href={href('/signin')}>Sign in</a>
        ) : (
          <>
            <span>{`Signed in as ${login}`}</span>{' '}
            <button type="button" className="btn" onClick={signOut}>Forget token</button>
          </>
        )}
      </div>
    );
  }
  ```

  In `src/ui/pages.tsx`, replace

  ```tsx
  import { SettingsPage } from './settings/SettingsPage';
  ```

  with

  ```tsx
  import { SettingsPage } from './settings/SettingsPage';
  import { SignInPage } from './signin/SignInPage';
  ```

  and the last `\n];` of `PAGES` with

  ```tsx
  { path: '/signin', label: 'Sign in', nav: false, Component: SignInPage },
  ];
  ```

  In `src/ui/Header.tsx`, replace

  ```tsx
  import { href } from './router';
  ```

  with

  ```tsx
  import { href } from './router';
  import { SignInStatus } from './signin/SignInStatus';
  ```

  and

  ```tsx
  <div className="header-end" />
  ```

  with

  ```tsx
  <div className="header-end">
          <SignInStatus />
        </div>
  ```

  In `src/ui/library/messages.ts`, replace

  ```ts
  import { NotFoundError, RateLimitError } from '../../github';
  ```

  with

  ```ts
  import { NotFoundError, RateLimitError, signedIn } from '../../github';
  ```

  then

  ```ts
      return `GitHub's hourly limit for this device (60 requests without sign-in) is used up. It resets at ${time}.`;
  ```

  with

  ```ts
      return signedIn() === null
        ? `GitHub's hourly limit for this device (60 requests without sign-in) is used up. It resets at ${time}. Signing in raises it to 5,000.`
        : `GitHub's hourly limit for this token (5,000 requests) is used up. It resets at ${time}.`;
  ```

  and

  ```ts
      return "GitHub can't find that repo, branch or folder. Check the spelling: a private repo needs sign-in, which comes in a later version.";
  ```

  with

  ```ts
      return "GitHub can't find that repo, branch or folder. Check the spelling, and that your token covers a private repo.";
  ```

  In `e2e/library.spec.ts`, replace

  ```ts
    await expect(page.getByRole('alert')).toHaveText(
      "GitHub can't find that repo, branch or folder. Check the spelling: a private repo needs sign-in, which comes in a later version.",
    );
  ```

  with

  ```ts
    await expect(page.getByRole('alert')).toHaveText("learner/no-such-repo wasn't found. If it's private, sign in to read this repo.");
  ```

- [ ] **Step 4: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC`, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests.
- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  feat(ui): 🤖 sign in from a password manager, forget the token, read private repos

  A sign-in page at #/signin takes the GitHub login and the token in a form a password
  manager fills (username and current-password fields, unnamed, so no native submission can carry
  the token); the header shows who is signed in, with Forget token. The browser test searches every
  storage, the address, the page, the console and every request for the token, and checks a new tab
  starts signed out (S17). A private repo in the Library says "sign in to read this repo", then reads
  once signed in (S19); the hourly-limit sentence says signing in raises it (S27).

  New tests failed first with: Unable to find a label with the text of: GitHub login

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 5
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add src/ui/signin/useSignedIn.ts src/ui/signin/SignInPage.tsx src/ui/signin/SignInStatus.tsx src/ui/signin/SignIn.test.tsx src/ui/pages.tsx src/ui/Header.tsx src/ui/library/messages.ts src/ui/library/messages.test.ts e2e/signin.spec.ts e2e/private-repo.spec.ts e2e/library.spec.ts`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [ ] **Step 6: Review, look forward, close.**

  Tier 1: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `TASK_BASE`, its two axes (Standards, Spec) in two subagents, given this task, its scenario rows and the spec; plus the security checklist below; at most one re-review (superpowers' `re-review-prompt.md`). Say at dispatch: "Tier 1; two-axis code-review plus the security checklist; one re-review at most."

  Security checklist, one line each in the review and under `Rounds:`:
  - **Secrets:** the token sits in the form's React state until submit, then is cleared on success and failure alike; the browser test searches localStorage, sessionStorage, every IndexedDB store, Cache Storage, cookies, the address and the page.
  - **Permissions:** Forget token drops it at once (test); a new tab starts signed out (browser test).
  - **Network exposure:** every request that carried an Authorization header went to api.github.com (browser test over all requests); no request body or URL holds the token.
  - **Failing closed:** the inputs are unnamed and the form is `method="post"`; with the policy's `form-action 'none'` a native submission goes nowhere. Check `src/csp.ts` still holds `form-action 'none'` (Phase 1's).
  - **Injection:** the login and any error are rendered as React text, never as HTML.
  - **Logging:** the browser test collects console messages and page errors through the whole flow: none holds the token.

  Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Grep the docs for every name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.

  Forward: Phase 5's editor specs use `signInAs` and the "GitHub sign-in" group; Task 13's browser test signs in through this page. Rewrite any listing that quotes a label the build changed.

  Docs: the README's feature list (if it lists pages) gains Sign in; About (Phase 1's) says "only requests to GitHub leave the device" and stays true; the spec's Scenarios: S17 and S19 proofs as built.

  Close, in its own commit: tick this task's boxes, set **Now** to the next task, add any "Built differently" note and "Ruling:" lines, put deferred findings on the phase-end list, fill this task's scenarios in the spec's Phase and task column and set their status to `built`. The message:

  ```text
  docs(plan): 🤖 close Task 5: The sign-in page, Forget token, and private repos in the Library

  Drift: <how the build departed from the plan, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 1
  Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 5
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then the ledger line `Task 5: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) in `.superpowers/sdd/2026-11-30-flashcards-phase-2/progress.md`. CI: the task is closed once a run on its closing commit, or a later one on the branch, is green; a red run reopens it (`docs(plan): 🤖 reopen Task 5: CI red`).

***

### Task 6: The review log: layout, reading, writing, merging

**Tier:** 2 · **Scenarios:** S21, S22 (the merge)

Listing run: in a scratch folder with only these files, `ts-fsrs` not needed, `Grade` and `Issue`
declared locally, 2026-11-30: `log.test.ts` 7 of 7, `merge.test.ts` 5 of 5, under `TZ=UTC` and
`Pacific/Auckland` too; and 2026-11-30, in a scratch build of Phase 1's listings as its plan writer ran them that day (all green there: 190 unit tests, 11 browser tests), with every Phase 2 task applied (313 of 313 unit tests, again under `TZ=UTC`; 14 of 14 browser tests), the same. `tsc` and ESLint clean with Phase 1's config.

**Files:**
- Create: `src/progress/types.ts`, `src/progress/log.ts`, `src/progress/index.ts`
- Modify: `docs/deck-format.md` (a Review logs section; version 2),
  `docs/superpowers/specs/2026-11-30-flashcards-design.md` (*Studying and progress*, the log's
  bullet), as AGENTS.md's table asks of a change to the log's layout
- Test: `src/progress/log.test.ts`, `src/progress/merge.test.ts`

**Interfaces:**
- Consumes: Phase 1's `Grade` (`src/study/types.ts`), `Issue` (`src/format`).
- Produces:
  - `type LogEvent` exactly as `docs/architecture.md` gives it; **added**
    `type ReviewEvent = Extract<LogEvent, { event: 'review' }>`.
  - `logPath(deckPath: string): string`; `parseLog(text: string): LogEvent[]` (the readable lines,
    times normalised to `toISOString()`); `writeLog(events: LogEvent[]): string` (in the order
    given, a line break after each); `mergeLogs(a: LogEvent[], b: LogEvent[]): LogEvent[]` (union,
    exact duplicates dropped, sorted by time, then by line text, so either device's merge is the
    same file).
  - **Added:** `logProblems(text: string): Issue[]` (every line `parseLog` leaves out, 1-based, so
    saving can refuse to drop it) and `eventLine(e: LogEvent): string` (one event's line, the
    identity `mergeLogs` and import dedupe by).

The layout's choices, beyond the spec's words: no header line; `rename` has 4 fields and
`rename-side` 5 (`time`, empty key, `rename-side`, from, to); a typed answer is written only when
there is one; a tab, a line break or a backslash inside a field is escaped (Review Focus 4). Phase
1's S15 test reads only fences with `file=`, so the new ```` ```tsv ```` example in
`docs/deck-format.md` isn't read as a deck.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [ ] **Step 1: Write the failing tests.** `src/progress/log.test.ts` (S21):

  ```ts
  import { describe, expect, it } from 'vitest';
  import { logPath, logProblems, parseLog, writeLog } from './log';
  import type { LogEvent } from './types';

  describe('the review log layout (S21)', () => {
    it('sits beside its deck', () => {
      expect(logPath('hsk1/chapter-3.txt')).toBe('hsk1/chapter-3.reviews.tsv');
      expect(logPath('reactions.md')).toBe('reactions.reviews.tsv');
      expect(logPath('a.b/deck')).toBe('a.b/deck.reviews.tsv');
    });

    it('writes one tab-separated line per event, in the documented columns', () => {
      const events: LogEvent[] = [
        { time: '2026-12-01T09:30:00.000Z', key: '你好', event: 'review', direction: 'Hanzi>English,Pinyin,Audio', grade: 'good' },
        { time: '2026-12-01T09:31:00.000Z', key: '茶', event: 'review', direction: 'English>Hanzi', grade: 'hard', typed: 'Pinyin: cha4' },
        { time: '2026-12-02T10:00:00.000Z', key: '茶', event: 'rename', newKey: '茶叶' },
        { time: '2026-12-02T10:01:00.000Z', key: '', event: 'rename-side', from: 'English', to: 'Meaning' },
      ];
      expect(writeLog(events)).toBe(
        '2026-12-01T09:30:00.000Z\t你好\treview\tHanzi>English,Pinyin,Audio\tgood\n' +
          '2026-12-01T09:31:00.000Z\t茶\treview\tEnglish>Hanzi\thard\tPinyin: cha4\n' +
          '2026-12-02T10:00:00.000Z\t茶\trename\t茶叶\n' +
          '2026-12-02T10:01:00.000Z\t\trename-side\tEnglish\tMeaning\n',
      );
      expect(parseLog(writeLog(events))).toEqual(events);
    });

    it('appending a graded review adds exactly one line', () => {
      const before: LogEvent[] = [
        { time: '2026-12-01T09:30:00.000Z', key: 'a', event: 'review', direction: 'A>B', grade: 'again' },
      ];
      const graded: LogEvent = { time: '2026-12-01T09:32:00.000Z', key: 'b', event: 'review', direction: 'A>B', grade: 'easy' };
      const text = writeLog([...before, graded]);
      expect(text.split('\n').filter((l) => l !== '')).toHaveLength(2);
      expect(text.endsWith('2026-12-01T09:32:00.000Z\tb\treview\tA>B\teasy\n')).toBe(true);
    });

    it('escapes tabs, line breaks and backslashes inside a field, and reads them back', () => {
      const e: LogEvent = { time: '2026-12-01T09:30:00.000Z', key: 'a\tb\nc\\d\re', event: 'review', direction: 'A>B', grade: 'good', typed: 'x\ty' };
      const text = writeLog([e]);
      expect(text).toBe('2026-12-01T09:30:00.000Z\ta\\tb\\nc\\\\d\\re\treview\tA>B\tgood\tx\\ty\n');
      expect(parseLog(text)).toEqual([e]);
    });

    it('reads CRLF line ends and blank lines, and writes times in one form', () => {
      const text = '2026-12-01T09:30:00Z\tk\treview\tA>B\tgood\r\n\r\n';
      expect(parseLog(text)).toEqual([
        { time: '2026-12-01T09:30:00.000Z', key: 'k', event: 'review', direction: 'A>B', grade: 'good' },
      ]);
      expect(logProblems(text)).toEqual([]);
    });

    it('leaves out lines it cannot read, and names each one', () => {
      const text = [
        '2026-12-01T09:30:00.000Z\tk\treview\tA>B\tgood',
        'time\tkey\tevent',
        '2026-12-01T09:31:00.000Z\tk\treview\tA>B\tgreat',
        '2026-12-01 09:32\tk\treview\tA>B\tgood',
        '2026-12-01T09:33:00.000Z\tk\tdelete\tA>B',
        '',
      ].join('\n');
      expect(parseLog(text)).toHaveLength(1);
      expect(logProblems(text).map((p) => p.line)).toEqual([2, 3, 4, 5]);
      expect(logProblems(text)[1]?.message).toBe('"great" is not a grade (again, hard, good or easy).');
    });

    it('an empty log is an empty file', () => {
      expect(writeLog([])).toBe('');
      expect(parseLog('')).toEqual([]);
    });
  });
  ```

  `src/progress/merge.test.ts` (S22):

  ```ts
  import { describe, expect, it } from 'vitest';
  import { mergeLogs, parseLog, writeLog } from './log';
  import type { LogEvent } from './types';

  const review = (time: string, key: string, grade: 'again' | 'hard' | 'good' | 'easy', direction = 'Hanzi>English'): LogEvent => ({
    time, key, event: 'review', direction, grade,
  });

  describe('merging two devices\' logs (S22)', () => {
    const shared = [review('2026-12-01T09:00:00.000Z', '你', 'good'), review('2026-12-01T09:01:00.000Z', '好', 'again')];
    const laptop = [...shared, review('2026-12-02T08:00:00.000Z', '你', 'good'), review('2026-12-02T08:00:00.000Z', '好', 'hard')];
    const phone = [...shared, review('2026-12-01T20:00:00.000Z', '好', 'good'), review('2026-12-03T07:00:00.000Z', '你', 'easy')];

    it('is the union, duplicates dropped, in time order', () => {
      const merged = mergeLogs(laptop, phone);
      expect(merged.map((e) => e.time)).toEqual([
        '2026-12-01T09:00:00.000Z',
        '2026-12-01T09:01:00.000Z',
        '2026-12-01T20:00:00.000Z',
        '2026-12-02T08:00:00.000Z',
        '2026-12-02T08:00:00.000Z',
        '2026-12-03T07:00:00.000Z',
      ]);
      expect(merged).toHaveLength(6);
    });

    it('gives the same file whichever device merges', () => {
      expect(writeLog(mergeLogs(laptop, phone))).toBe(writeLog(mergeLogs(phone, laptop)));
    });

    it('keeps two different events at the same moment', () => {
      const merged = mergeLogs([review('2026-12-02T08:00:00.000Z', 'a', 'good')], [review('2026-12-02T08:00:00.000Z', 'b', 'good')]);
      expect(merged.map((e) => e.key)).toEqual(['a', 'b']);
    });

    it('treats a time written without milliseconds as the same moment', () => {
      const fromFile = parseLog('2026-12-01T09:00:00Z\t你\treview\tHanzi>English\tgood\n');
      expect(mergeLogs(fromFile, shared)).toHaveLength(2);
    });

    it('merging a log with itself changes nothing', () => {
      const merged = mergeLogs(laptop, phone);
      expect(mergeLogs(merged, merged)).toEqual(merged);
    });
  });
  ```

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS=src/progress/log.test.ts`. Expected:
  FAIL, `Error: Cannot find module './log' imported from …/src/progress/log.test.ts`; the same for
  `merge.test.ts`.
- [ ] **Step 3: Write the code.** `src/progress/types.ts`:

  ```ts
  import type { Grade } from '../study/types';

  /** One line of a deck's review log, `<deck>.reviews.tsv` (spec, Studying and progress). */
  export type LogEvent =
    | { time: string; key: string; event: 'review'; direction: string; grade: Grade; typed?: string }
    | { time: string; key: string; event: 'rename'; newKey: string }
    | { time: string; key: ''; event: 'rename-side'; from: string; to: string };

  export type ReviewEvent = Extract<LogEvent, { event: 'review' }>;
  ```

  `src/progress/log.ts`:

  ```ts
  import type { Issue } from '../format';
  import type { Grade } from '../study/types';
  import type { LogEvent } from './types';

  const GRADES: readonly string[] = ['again', 'hard', 'good', 'easy'];
  // UTC ISO 8601, seconds and fractions optional; parseLog writes every time back as toISOString().
  const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?Z$/;
  const UNESCAPE: Record<string, string> = { '\\': '\\', t: '\t', n: '\n', r: '\r' };

  /** "hsk1/chapter-3.txt" → "hsk1/chapter-3.reviews.tsv": the log sits beside its deck. */
  export function logPath(deckPath: string): string {
    const slash = deckPath.lastIndexOf('/');
    const dot = deckPath.lastIndexOf('.');
    const stem = dot > slash + 1 ? deckPath.slice(0, dot) : deckPath;
    return `${stem}.reviews.tsv`;
  }

  function escapeField(value: string): string {
    return value
      .replace(/\\/g, '\\\\')
      .replace(/\t/g, '\\t')
      .replace(/\n/g, '\\n')
      .replace(/\r/g, '\\r');
  }

  function unescapeField(value: string): string {
    return value.replace(/\\([\\tnr])/g, (_match, c: string) => UNESCAPE[c] ?? c);
  }

  /** One event as its tab-separated line, without the line break. */
  export function eventLine(e: LogEvent): string {
    let fields: string[];
    if (e.event === 'review') {
      fields = [e.time, e.key, 'review', e.direction, e.grade];
      if (e.typed !== undefined && e.typed !== '') fields.push(e.typed);
    } else if (e.event === 'rename') {
      fields = [e.time, e.key, 'rename', e.newKey];
    } else {
      fields = [e.time, '', 'rename-side', e.from, e.to];
    }
    return fields.map(escapeField).join('\t');
  }

  function readLine(line: string): LogEvent | string {
    const f = line.split('\t').map(unescapeField);
    const [rawTime = '', key = '', event = ''] = f;
    if (!ISO_UTC.test(rawTime) || Number.isNaN(Date.parse(rawTime))) {
      return `"${rawTime}" is not a UTC time like 2026-12-01T09:30:00.000Z.`;
    }
    const time = new Date(rawTime).toISOString();
    if (event === 'review') {
      const [, , , direction = '', grade = '', typed = ''] = f;
      if (f.length < 5 || f.length > 6) return 'A review line has 5 or 6 fields.';
      if (key === '') return 'A review line needs a key.';
      if (direction === '' || direction.startsWith('>')) return 'A review line needs a direction like Hanzi>English.';
      if (!GRADES.includes(grade)) return `"${grade}" is not a grade (again, hard, good or easy).`;
      return typed === ''
        ? { time, key, event: 'review', direction, grade: grade as Grade }
        : { time, key, event: 'review', direction, grade: grade as Grade, typed };
    }
    if (event === 'rename') {
      const [, , , newKey = ''] = f;
      if (f.length !== 4 || key === '' || newKey === '') return 'A rename line is: time, old key, rename, new key.';
      return { time, key, event: 'rename', newKey };
    }
    if (event === 'rename-side') {
      const [, , , from = '', to = ''] = f;
      if (f.length !== 5 || key !== '' || from === '' || to === '') {
        return 'A rename-side line is: time, an empty key, rename-side, old side, new side.';
      }
      return { time, key: '', event: 'rename-side', from, to };
    }
    return `"${event}" is not an event (review, rename or rename-side).`;
  }

  function scan(text: string): { events: LogEvent[]; problems: Issue[] } {
    const events: LogEvent[] = [];
    const problems: Issue[] = [];
    text.split('\n').forEach((raw, i) => {
      const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
      if (line.trim() === '') return;
      const read = readLine(line);
      if (typeof read === 'string') problems.push({ line: i + 1, message: read });
      else events.push(read);
    });
    return { events, problems };
  }

  /** The readable events of a log, in file order; unreadable lines are left out (see logProblems). */
  export function parseLog(text: string): LogEvent[] {
    return scan(text).events;
  }

  /** Every line parseLog leaves out, with its 1-based line number. Saving refuses a log that has any. */
  export function logProblems(text: string): Issue[] {
    return scan(text).problems;
  }

  /** The events as the file's text, one line each, in the order given, ending with a line break. */
  export function writeLog(events: LogEvent[]): string {
    return events.map((e) => `${eventLine(e)}\n`).join('');
  }

  /** The union of two logs, exact duplicates dropped, sorted by time (ties by line text). */
  export function mergeLogs(a: LogEvent[], b: LogEvent[]): LogEvent[] {
    const byLine = new Map<string, LogEvent>();
    for (const e of [...a, ...b]) {
      const line = eventLine(e);
      if (!byLine.has(line)) byLine.set(line, e);
    }
    return [...byLine.entries()]
      .sort(([lineA, ea], [lineB, eb]) => {
        if (ea.time !== eb.time) return ea.time < eb.time ? -1 : 1;
        if (lineA === lineB) return 0;
        return lineA < lineB ? -1 : 1;
      })
      .map(([, e]) => e);
  }
  ```

  `src/progress/index.ts`:

  ```ts
  // src/progress: the review log beside each deck: its layout, merging, replay through FSRS, whose
  // log counts, and saving it (Phase 2).
  export type { LogEvent, ReviewEvent } from './types';
  export { eventLine, logPath, logProblems, mergeLogs, parseLog, writeLog } from './log';
  ```

  In `docs/deck-format.md`, replace `**Version 1** (2026-11-30).` in the opening paragraph with
  `**Version 2** (<the date this task commits, YYYY-MM-DD>).`, add this section before `## Versions` (the example's fields are
  separated by real tab characters):

  ````markdown
  ## Review logs

  Progress is a plain-text log beside its deck: `hsk1/chapter-3.txt` → `hsk1/chapter-3.reviews.tsv`
  (the deck's file name with `.reviews.tsv` for its extension). The app reads, merges and writes it;
  a person or a script can read it too. UTF-8, one line per event, fields separated by a tab, no
  header line:

  | Event | Fields |
  |---|---|
  | a review | time, key, `review`, direction, grade, typed answer (only when one was typed) |
  | a key renamed | time, old key, `rename`, new key |
  | a side renamed | time, nothing, `rename-side`, old side name, new side name |

  - **time:** UTC, ISO 8601, as `2026-12-01T09:30:00.000Z`. By hand, seconds and milliseconds may be
    left out; the app writes every time back in the long form.
  - **key:** the card's value on the deck's key side.
  - **direction:** written in full, `Prompt>Shown,Shown`, for people reading the log. The app uses
    only the prompt side: a direction's history belongs to the card's key and its prompt side, so
    adding sides, or changing the sides a direction reveals, starts nothing over.
  - **grade:** `again`, `hard`, `good` or `easy`.
  - **typed answer:** `Side: answer`, several joined by `; `.
  - A tab, a line break or a backslash inside a field is written `\t`, `\n` or `\\` (a carriage
    return `\r`).

  ```tsv
  2026-12-01T09:30:00.000Z	你好	review	Hanzi>English,Pinyin,Audio	good
  2026-12-01T09:31:12.000Z	茶	review	English>Hanzi,Pinyin	hard	Pinyin: chá
  2026-12-02T10:00:00.000Z	茶	rename	茶叶
  2026-12-02T10:01:00.000Z		rename-side	English	Meaning
  ```

  Two logs merge by union: each distinct line once, in time order (lines with the same time by their
  text). The app never writes a log back without a line it can't read: it names the line and saves
  nothing until it is fixed. A committed log is read only by someone signed in who can write to its
  repo; anyone else's progress stays on their device and exports as this same file.
  ````

  and add to the end of its Versions list:

  ```markdown
  - **2** (<the same date>): review logs, `<deck>.reviews.tsv`, beside each deck.
  ```

  In the spec's *Studying and progress*, replace

  ```markdown
  One line per event, tab-separated: time (UTC, ISO 8601), key, event (`review` or `rename`),
    direction (`Prompt>Shown,…`, written in full for people reading the log; replay uses only the
    prompt side) or the new key, grade, the typed answer if any.
  ```

  with

  ```markdown
  One line per event, tab-separated: time (UTC, ISO 8601), key, event (`review`, `rename` or
    `rename-side`), direction (`Prompt>Shown,…`, written in full for people reading the log; replay
    uses only the prompt side) or the new key, grade, the typed answer if any; a `rename-side` line
    has an empty key, then the old and new side names. A tab, line break or backslash inside a field
    is escaped (`\t`, `\n`, `\\`). `docs/deck-format.md` gives the layout in full.
  ```

- [ ] **Step 4: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC`, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests.
- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  feat(progress): 🤖 read, write and merge the review log beside each deck

  The review log's layout is now code and a published rule: one tab-separated line per
  event (review, rename, rename-side), fields escaped, times in UTC. Two devices' logs merge by union
  into the same file whichever merges (S22), and a graded review is one line (S21). Lines the app
  can't read are named, so saving can refuse to drop them. docs/deck-format.md gains the layout
  (version 2), and the spec's log bullet names rename-side and the escaping.

  New tests failed first with: Error: Cannot find module './log' imported from
  src/progress/log.test.ts

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 6
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add src/progress/types.ts src/progress/log.ts src/progress/index.ts src/progress/log.test.ts src/progress/merge.test.ts docs/deck-format.md docs/superpowers/specs/2026-11-30-flashcards-design.md`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [ ] **Step 6: Review, look forward, close.**

  Tier 2: Matt Pocock's `code-review` from `TASK_BASE`, its two axes in two subagents, given this task, its scenario rows and the spec; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Say at dispatch: "Tier 2; two-axis code-review."

  Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Grep the docs for every name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.

  Forward: Tasks 7–11 and Phase 5's `rename.ts` consume `LogEvent`, `parseLog`, `writeLog`, `mergeLogs`, `eventLine` and the column layout; check Phase 5's listings write `rename` and `rename-side` with these fields.

  Docs: done in the step: `docs/deck-format.md` and the spec's log bullet; check `docs/architecture.md`'s `src/progress` block lists `logProblems`, `eventLine` and `ReviewEvent`.

  Close, in its own commit: tick this task's boxes, set **Now** to the next task, add any "Built differently" note and "Ruling:" lines, put deferred findings on the phase-end list, fill this task's scenarios in the spec's Phase and task column and set their status to `built`. The message:

  ```text
  docs(plan): 🤖 close Task 6: The review log: layout, reading, writing, merging

  Drift: <how the build departed from the plan, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 2
  Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 6
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then the ledger line `Task 6: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) in `.superpowers/sdd/2026-11-30-flashcards-phase-2/progress.md`. CI: the task is closed once a run on its closing commit, or a later one on the branch, is green; a red run reopens it (`docs(plan): 🤖 reopen Task 6: CI red`).

***

### Task 7: Replay through FSRS

**Tier:** 2 · **Scenarios:** S56 (the log part), S22 (the same schedule on both devices)

Listing run: in a scratch folder with `ts-fsrs` 6.0.0 and local stand-ins for `Grade`, `Direction`
and `cardKey`, 2026-11-30: `replay.test.ts` green under `TZ=UTC` and `Pacific/Auckland`; and
2026-11-30, in a scratch build of Phase 1's listings as its plan writer ran them that day (all green there: 190 unit tests, 11 browser tests), with every Phase 2 task applied (313 of 313 unit tests, again under `TZ=UTC`; 14 of 14 browser tests): `replay.test.ts` 13 of 13. `tsc` and ESLint clean.

`ts-fsrs` 6.0.0 (published 2026-10-28; 6.0.1 came 2026-11-22, after the cutoff), read in the
package itself: `fsrs()`, `createEmptyCard`, `repeat` and `next` remain but are deprecated and run
FSRS-6. The current API is `DefaultScheduler(options)`, which is **async** (it loads the model with
a dynamic import) and defaults to FSRS-7, with `newCard({ now, cardId? })` and
`review({ card, grade, now })` returning `{ card, revlog }`. Cards carry `dueAt`, `lastReviewAt`,
`state`, `stability`, `stabilityFast`, `difficulty`, `reps`, `lapses`, `learningStep`, `cardId`.
`Rating` is a frozen object (`Again: 1 … Easy: 4`). `replay()` must stay synchronous
(`docs/architecture.md`), so `schedulerFor` builds the same preset `DefaultScheduler` builds
(`defineScheduler({ model: FSRS7Model, chrono: dateChrono })`, its seven middlewares,
`FSRS7_DEFAULT_WEIGHTS`, learning steps `1m, 10m`, relearning `10m`, no fuzz), and a test checks it
against `DefaultScheduler()` card for card. `ts-fsrs` 6 asks for Node 24 or later; Phase 1 pins 24.
`cardId` is set to the direction's key so the result is deterministic (fuzz is off; were it on, it
would seed from `cardId`).

**Files:**
- Modify: `package.json`, `package-lock.json` (`ts-fsrs` 6.0.0, exact)
- Create: `src/progress/replay.ts`
- Modify: `src/progress/index.ts`
- Test: `src/progress/replay.test.ts`

**Interfaces:**
- Consumes: Task 6's `LogEvent`, `mergeLogs`; Phase 1's `Grade`, `Direction`, `Deck`, `cardKey`.
- Produces:
  - `directionId(d: Direction): string` (the prompt side);
    `replay(events: LogEvent[], now: Date, retention: number): Map<string, ScheduleState>`, keyed
    `` `${cardKey}␟${promptSide}` `` (U+241F): events in time order; a `review` grades (key,
    prompt side); `rename` moves a key's history to the new key; `rename-side` moves the history of
    directions prompted by the old side; events dated after `now` wait.
  - **Added:** `interface ScheduleState { cardKey: string; prompt: string; due: Date; card: FsrsCard; firstReview: string; lastReview: string }`
    (the type `docs/architecture.md` names but doesn't define); `type FsrsCard`; `type Scheduler`;
    `schedulerFor(retention: number): Scheduler`;
    `applyReview(prev: ScheduleState | undefined, cardKey: string, prompt: string, grade: Grade, time: string, retention: number): ScheduleState`;
    `stateKey(cardKey: string, prompt: string): string`; `promptOf(direction: string): string`;
    `unmatchedCards(states, keys: Set<string>, prompts: Set<string>): number` and
    `unmatchedHistory(deck: Deck, events: LogEvent[]): number` (the Library's "history no longer
    matches" count, spec *What a direction's history is tied to*).

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [ ] **Step 1: Add the scheduler package.** `npm install --save-exact ts-fsrs@6.0.0`; check
  `package.json` gains `"ts-fsrs": "6.0.0"` under `dependencies` and nothing else changes.
- [ ] **Step 2: Write the failing test,** `src/progress/replay.test.ts`:

  ```ts
  import { DefaultScheduler, Rating } from 'ts-fsrs';
  import { FSRS7Model } from 'ts-fsrs/models/fsrs-7';
  import { describe, expect, it } from 'vitest';
  import type { Grade } from '../study/types';
  import type { Deck } from '../format';
  import { applyReview, directionId, replay, schedulerFor, stateKey, unmatchedCards, unmatchedHistory } from './replay';
  import type { LogEvent } from './types';

  const DAY = 86_400_000;
  const t0 = new Date('2026-12-01T09:00:00.000Z');
  const at = (days: number): string => new Date(t0.getTime() + days * DAY).toISOString();
  const review = (time: string, key: string, direction: string, grade: Grade): LogEvent => ({
    time, key, event: 'review', direction, grade,
  });
  const later = new Date(t0.getTime() + 400 * DAY);

  describe('the scheduler', () => {
    it('is ts-fsrs 6\'s DefaultScheduler, FSRS-7, built synchronously', async () => {
      const reference = await DefaultScheduler({ desiredRetention: 0.85 });
      const ours = schedulerFor(0.85);
      let a = reference.newCard({ now: t0, cardId: 'k' });
      let b = ours.newCard({ now: t0, cardId: 'k' });
      let now = t0;
      for (const grade of [Rating.Again, Rating.Good, Rating.Good, Rating.Hard, Rating.Easy, Rating.Again, Rating.Good]) {
        a = reference.review({ card: a, grade, now }).card;
        b = ours.review({ card: b, grade, now }).card;
        expect(b).toEqual(a);
        now = new Date(a.dueAt.getTime() + 3_600_000);
      }
      expect(reference.definition.model.name).toBe(FSRS7Model.name);
    });

    it('schedules further out at a lower target retention', () => {
      const at90 = applyReview(undefined, 'k', 'A', 'good', at(0), 0.9);
      const at80 = applyReview(undefined, 'k', 'A', 'good', at(0), 0.8);
      expect(at80.due.getTime()).toBeGreaterThan(at90.due.getTime());
    });
  });

  describe('replay', () => {
    it('schedules each direction of a card on its own', () => {
      const states = replay([
        review(at(0), '你好', 'Hanzi>English', 'good'),
        review(at(0), '你好', 'English>Hanzi', 'again'),
      ], later, 0.9);
      const hanzi = states.get(stateKey('你好', 'Hanzi'));
      const english = states.get(stateKey('你好', 'English'));
      expect(hanzi?.card.reps).toBe(1);
      expect(english?.card.reps).toBe(1);
      expect(hanzi?.due.getTime()).toBeGreaterThan(english?.due.getTime() ?? Infinity);
      expect(states.size).toBe(2);
    });

    it('matches applying the same reviews one by one', () => {
      const one = applyReview(undefined, 'k', 'A', 'good', at(0), 0.9);
      const two = applyReview(one, 'k', 'A', 'hard', at(5), 0.9);
      const states = replay([review(at(5), 'k', 'A>B', 'hard'), review(at(0), 'k', 'A>B', 'good')], later, 0.9);
      expect(states.get(stateKey('k', 'A'))).toEqual(two);
      expect(two.firstReview).toBe(at(0));
      expect(two.lastReview).toBe(at(5));
    });

    it('waits on events dated after now', () => {
      const states = replay([review(at(0), 'k', 'A>B', 'good'), review(at(10), 'k', 'A>B', 'good')], new Date(at(1)), 0.9);
      expect(states.get(stateKey('k', 'A'))?.card.reps).toBe(1);
    });

    it('gives the same schedule from either device\'s merge (S22)', () => {
      const laptop = [review(at(0), 'a', 'A>B', 'good'), review(at(3), 'a', 'A>B', 'good')];
      const phone = [review(at(0), 'a', 'A>B', 'good'), review(at(1), 'b', 'A>B', 'again'), review(at(2), 'b', 'A>B', 'good')];
      expect(replay([...laptop, ...phone], later, 0.9)).toEqual(replay([...phone, ...laptop], later, 0.9));
    });
  });

  describe('what a direction\'s history is tied to (S56, the log part)', () => {
    it('keeps a card\'s history when sides are added to the deck or to a direction\'s reveal list', () => {
      const states = replay([
        review(at(0), '茶', 'Hanzi>English', 'good'),
        review(at(5), '茶', 'Hanzi>English,Pinyin', 'good'),
        review(at(30), '茶', 'Hanzi>English,Pinyin,Audio', 'good'),
      ], later, 0.9);
      expect(states.get(stateKey('茶', 'Hanzi'))?.card.reps).toBe(3);
      expect(states.size).toBe(1);
    });

    it('carries a key\'s history to its new key on rename', () => {
      const states = replay([
        review(at(0), '茶', 'Hanzi>English', 'good'),
        review(at(0), '茶', 'English>Hanzi', 'good'),
        { time: at(1), key: '茶', event: 'rename', newKey: '茶叶' },
        review(at(5), '茶叶', 'Hanzi>English', 'good'),
      ], later, 0.9);
      expect(states.get(stateKey('茶叶', 'Hanzi'))?.card.reps).toBe(2);
      expect(states.get(stateKey('茶叶', 'English'))?.card.reps).toBe(1);
      expect(states.has(stateKey('茶', 'Hanzi'))).toBe(false);
      expect(states.get(stateKey('茶叶', 'Hanzi'))?.firstReview).toBe(at(0));
    });

    it('carries the history of directions prompted by a side to its new name on rename-side', () => {
      const states = replay([
        review(at(0), 'a', 'English>Hanzi', 'good'),
        review(at(0), 'b', 'English>Hanzi', 'good'),
        review(at(0), 'a', 'Hanzi>English', 'good'),
        { time: at(1), key: '', event: 'rename-side', from: 'English', to: 'Meaning' },
        review(at(5), 'a', 'Meaning>Hanzi', 'good'),
      ], later, 0.9);
      expect(states.get(stateKey('a', 'Meaning'))?.card.reps).toBe(2);
      expect(states.get(stateKey('b', 'Meaning'))?.card.reps).toBe(1);
      expect(states.get(stateKey('a', 'Hanzi'))?.card.reps).toBe(1);
      expect([...states.keys()].some((k) => k.endsWith('␟English'))).toBe(false);
    });

    it('applies renames in time order, whatever the order given', () => {
      const events: LogEvent[] = [
        review(at(5), 'c', 'A>B', 'good'),
        { time: at(2), key: 'b', event: 'rename', newKey: 'c' },
        { time: at(1), key: 'a', event: 'rename', newKey: 'b' },
        review(at(0), 'a', 'A>B', 'good'),
      ];
      const states = replay(events, later, 0.9);
      expect(states.get(stateKey('c', 'A'))?.card.reps).toBe(2);
      expect(states.size).toBe(1);
    });

    it('starts a direction over when its prompt side is renamed outside the editor, and counts it', () => {
      const states = replay([review(at(0), 'a', 'English>Hanzi', 'good'), review(at(0), 'b', 'English>Hanzi', 'good')], later, 0.9);
      expect(unmatchedCards(states, new Set(['a', 'b']), new Set(['Meaning', 'Hanzi']))).toBe(2);
      expect(unmatchedCards(states, new Set(['a', 'b']), new Set(['English']))).toBe(0);
      expect(unmatchedCards(states, new Set(['a']), new Set(['English']))).toBe(1);
    });

    it('counts a deck\'s cards whose history no longer matches it', () => {
      const deck: Deck = {
        format: 'table',
        settings: { deck: 'd', sides: ['Meaning', 'Hanzi'], key: 'Hanzi', directions: [{ prompt: 'Meaning', reveal: ['Hanzi'] }] },
        cards: [{ values: { Meaning: 'tea', Hanzi: '茶' }, tags: [] }, { values: { Meaning: 'hello', Hanzi: '你好' }, tags: [] }],
      };
      const log = [review(at(0), '茶', 'English>Hanzi', 'good'), review(at(0), '你好', 'Meaning>Hanzi', 'good'), review(at(0), '再见', 'Meaning>Hanzi', 'good')];
      expect(unmatchedHistory(deck, log)).toBe(2);
      expect(unmatchedHistory(deck, [...log, { time: at(1), key: '', event: 'rename-side', from: 'English', to: 'Meaning' }])).toBe(1);
    });

    it('names a direction by its prompt side', () => {
      expect(directionId({ prompt: 'English', reveal: ['Hanzi', 'Pinyin'] })).toBe('English');
    });
  });
  ```

- [ ] **Step 3: Run it; watch it fail.** `make test ARGS=src/progress/replay.test.ts`. Expected:
  FAIL, `Error: Cannot find module './replay' imported from …/src/progress/replay.test.ts`.
- [ ] **Step 4: Write the code.** `src/progress/replay.ts`:

  ```ts
  import {
    DEFAULT_MAXIMUM_INTERVAL,
    Rating,
    dateChrono,
    defaultLearningSteps,
    defaultRelearningSteps,
    defineScheduler,
    schedulerDesiredRetentionMiddleware,
    schedulerFuzzingMiddleware,
    schedulerLearningStepsMiddleware,
    schedulerMaximumIntervalMiddleware,
    schedulerMonotonicIntervalMiddleware,
    schedulerScheduledDaysMiddleware,
    schedulerStatsMiddleware,
  } from 'ts-fsrs';
  import { FSRS7Model, FSRS7_DEFAULT_WEIGHTS } from 'ts-fsrs/models/fsrs-7';
  import { cardKey, type Deck, type Direction } from '../format';
  import type { Grade } from '../study/types';
  import { mergeLogs } from './log';
  import type { LogEvent } from './types';

  // ts-fsrs 6's DefaultScheduler preset (FSRS-7, no fuzz), built synchronously so replay() can stay
  // synchronous. replay.test.ts checks it against DefaultScheduler() itself.
  const definition = defineScheduler({ model: FSRS7Model, chrono: dateChrono }).use(
    schedulerDesiredRetentionMiddleware,
    schedulerFuzzingMiddleware,
    schedulerStatsMiddleware,
    schedulerScheduledDaysMiddleware,
    schedulerLearningStepsMiddleware,
    schedulerMaximumIntervalMiddleware,
    schedulerMonotonicIntervalMiddleware,
  );

  export type Scheduler = ReturnType<typeof definition.create>;
  export type FsrsCard = ReturnType<Scheduler['newCard']>;

  const schedulers = new Map<number, Scheduler>();

  /** The FSRS scheduler for a target retention (0.9 = 90%), made once per retention. */
  export function schedulerFor(retention: number): Scheduler {
    let s = schedulers.get(retention);
    if (!s) {
      s = definition.create({
        config: {
          fractionalDays: true,
          weights: [...FSRS7_DEFAULT_WEIGHTS],
          enableShortTerm: true,
          desiredRetention: retention,
          learningSteps: [...defaultLearningSteps],
          relearningSteps: [...defaultRelearningSteps],
          allowModelOverride: true,
          enableFuzz: false,
          maximumInterval: DEFAULT_MAXIMUM_INTERVAL,
        },
      });
      schedulers.set(retention, s);
    }
    return s;
  }

  /** Where a direction's schedule stands after its history is replayed. */
  export interface ScheduleState {
    cardKey: string;
    prompt: string;
    due: Date;
    card: FsrsCard;
    firstReview: string; // ISO time of the direction's first review: counts it against new cards a day
    lastReview: string;
  }

  const SEP = '␟'; // ␟

  /** The key of replay()'s map: `${cardKey}␟${promptSide}`. */
  export function stateKey(cardKey: string, prompt: string): string {
    return `${cardKey}${SEP}${prompt}`;
  }

  /** A direction's identity in the log: its prompt side ("English"). Reveal lists may change freely. */
  export function directionId(d: Direction): string {
    return d.prompt;
  }

  /** The prompt side of a logged direction: the text before its ">" (side names can't hold one). */
  export function promptOf(direction: string): string {
    const i = direction.indexOf('>');
    return i < 0 ? direction : direction.slice(0, i);
  }

  const RATING = { again: Rating.Again, hard: Rating.Hard, good: Rating.Good, easy: Rating.Easy } as const;

  /** One graded review applied to a direction's state (undefined: its first review). */
  export function applyReview(
    prev: ScheduleState | undefined,
    cardKey: string,
    prompt: string,
    grade: Grade,
    time: string,
    retention: number,
  ): ScheduleState {
    const scheduler = schedulerFor(retention);
    const now = new Date(time);
    const card = prev?.card ?? scheduler.newCard({ now, cardId: stateKey(cardKey, prompt) });
    const next = scheduler.review({ card, grade: RATING[grade], now }).card;
    return { cardKey, prompt, due: next.dueAt, card: next, firstReview: prev?.firstReview ?? time, lastReview: time };
  }

  function move(states: Map<string, ScheduleState>, rename: (s: ScheduleState) => ScheduleState | null): void {
    const moves: ScheduleState[] = [];
    for (const [id, s] of [...states]) {
      const moved = rename(s);
      if (moved) {
        states.delete(id);
        moves.push(moved);
      }
    }
    for (const s of moves) states.set(stateKey(s.cardKey, s.prompt), s);
  }

  /**
   * Every direction's schedule from a log, applying its events in time order: a review grades
   * (key, prompt side); `rename` moves a key's history to the new key; `rename-side` moves the
   * history of directions prompted by the old side to the new side. Events after `now` wait.
   */
  export function replay(events: LogEvent[], now: Date, retention: number): Map<string, ScheduleState> {
    const states = new Map<string, ScheduleState>();
    const until = now.toISOString();
    for (const e of mergeLogs(events, [])) {
      if (e.time > until) break;
      if (e.event === 'review') {
        const prompt = promptOf(e.direction);
        const id = stateKey(e.key, prompt);
        states.set(id, applyReview(states.get(id), e.key, prompt, e.grade, e.time, retention));
      } else if (e.event === 'rename') {
        move(states, (s) => (s.cardKey === e.key ? { ...s, cardKey: e.newKey } : null));
      } else {
        move(states, (s) => (s.prompt === e.from ? { ...s, prompt: e.to } : null));
      }
    }
    return states;
  }

  /**
   * How many cards have history that matches nothing in the deck: their key, or the prompt side of
   * a direction, was changed outside the editor (spec: "the Library says how many cards' history no
   * longer matches").
   */
  export function unmatchedCards(states: Map<string, ScheduleState>, keys: Set<string>, prompts: Set<string>): number {
    const unmatched = new Set<string>();
    for (const s of states.values()) {
      if (!keys.has(s.cardKey) || !prompts.has(s.prompt)) unmatched.add(s.cardKey);
    }
    return unmatched.size;
  }

  const LAST_DAY = new Date('9999-12-31T23:59:59.999Z'); // every event, however far its clock ran ahead

  /** unmatchedCards for a deck and its log: the Library's "history no longer matches" count. */
  export function unmatchedHistory(deck: Deck, events: LogEvent[]): number {
    const states = replay(events, LAST_DAY, 0.9);
    const keys = new Set(deck.cards.map((card) => cardKey(deck, card)));
    const prompts = new Set(deck.settings.directions.map(directionId));
    return unmatchedCards(states, keys, prompts);
  }
  ```

  Add to the end of `src/progress/index.ts`:

  ```ts
  export { applyReview, directionId, promptOf, replay, schedulerFor, stateKey, unmatchedCards, unmatchedHistory, type FsrsCard, type ScheduleState } from './replay';
  ```

- [ ] **Step 5: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC`, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests.
- [ ] **Step 6: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  feat(progress): 🤖 replay the review log through FSRS, direction by direction

  replay() turns a deck's log into each direction's schedule with ts-fsrs 6.0.0 (FSRS-7,
  target retention as set), keyed by the card's key and the prompt side: sides added or revealed
  differently keep their history, and rename and rename-side lines carry it to the new name (S56).
  The same merged log gives the same schedule on any device (S22). The scheduler is ts-fsrs's own
  DefaultScheduler preset, built synchronously, and a test holds it to DefaultScheduler.

  New test failed first with: Error: Cannot find module './replay' imported from
  src/progress/replay.test.ts

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 7
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add package.json package-lock.json src/progress/replay.ts src/progress/replay.test.ts src/progress/index.ts`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [ ] **Step 7: Review, look forward, close.**

  Tier 2: Matt Pocock's `code-review` from `TASK_BASE`, its two axes in two subagents, given this task, its scenario rows and the spec; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Say at dispatch: "Tier 2; two-axis code-review."

  Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Grep the docs for every name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.

  Forward: Tasks 12–14 consume `replay`, `applyReview`, `stateKey`, `ScheduleState`, `unmatchedHistory`; Phase 6's reminders count due directions with `replay`/`buildReview`. Check their listings use these names.

  Docs: `docs/architecture.md`'s `src/progress` block: define `ScheduleState` and list `applyReview`, `schedulerFor`, `unmatchedHistory`; the spec's Tech line or Constraints if it names an FSRS version (it names `ts-fsrs` only).

  Close, in its own commit: tick this task's boxes, set **Now** to the next task, add any "Built differently" note and "Ruling:" lines, put deferred findings on the phase-end list, fill this task's scenarios in the spec's Phase and task column and set their status to `built`. The message:

  ```text
  docs(plan): 🤖 close Task 7: Replay through FSRS

  Drift: <how the build departed from the plan, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 2
  Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 7
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then the ledger line `Task 7: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) in `.superpowers/sdd/2026-11-30-flashcards-phase-2/progress.md`. CI: the task is closed once a run on its closing commit, or a later one on the branch, is green; a red run reopens it (`docs(plan): 🤖 reopen Task 7: CI red`).

***

### Task 8: Unsaved reviews and the cached log on the device

**Tier:** 2 · **Scenarios:** S25 and S55 (the device side: a device-only log lives here)

Listing run: 2026-11-30, in a scratch build of Phase 1's listings as its plan writer ran them that day (all green there: 190 unit tests, 11 browser tests), with every Phase 2 task applied (313 of 313 unit tests, again under `TZ=UTC`; 14 of 14 browser tests): `reviews.test.ts` 5 of 5 (one of them upgrades a version-1 database holding a deck), Phase 1's `store.test.ts` 5 of 5; `tsc --noEmit` and ESLint clean. Run again at Phase 2's start against Phase 1 as merged (consumes code from Phase 1).

**Files:**
- Create: `src/store/reviews.ts`
- Modify: `src/store/db.ts` (version 2: `unsaved` and `logs`), `src/store/index.ts`
- Test: `src/store/reviews.test.ts`

**Interfaces:**
- Consumes: Phase 1's `openDb()`, `resetDb()`, `FlashcardsDB`, the `if (oldVersion < 1)` upgrade;
  Task 6's `LogEvent`.
- Produces (as `docs/architecture.md` gives them): `addUnsaved(deckId: string, e: LogEvent): Promise<void>`,
  `listUnsaved(deckId: string): Promise<LogEvent[]>` (in the order added),
  `clearUnsaved(deckId: string, upTo: string): Promise<void>` (that deck's events with
  `time <= upTo`), `putLog(deckId: string, events: LogEvent[], sha: string | null): Promise<void>`,
  `getLog(deckId: string): Promise<{ events: LogEvent[]; sha: string | null } | undefined>`;
  **added** in `db.ts`: `interface UnsavedRecord { id?: number; deckId: string; event: LogEvent }`,
  `interface LogRecord { deckId: string; events: LogEvent[]; sha: string | null }`, `DB_VERSION = 2`.

A deck whose log isn't the user's to commit keeps its whole log in `unsaved`: `clearUnsaved` runs
only after a commit (Task 10), so that log is never cleared. `putLog` is called only for logs that
are the user's own (Tasks 9 and 10), so a cached log on the device is the record that it is.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [ ] **Step 1: Write the failing test,** `src/store/reviews.test.ts`:

  ```ts
  import { beforeEach, describe, expect, it } from 'vitest';
  import type { LogEvent } from '../progress/types';
  import { openDB } from 'idb';
  import { openDb, resetDb } from './db';
  import { addUnsaved, clearUnsaved, getLog, listUnsaved, putLog } from './reviews';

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

    it('are cleared up to a time, for that deck only', async () => {
      await addUnsaved('deck-1', review('2026-12-01T09:00:00.000Z', 'a'));
      await addUnsaved('deck-1', review('2026-12-01T09:05:00.000Z', 'b'));
      await addUnsaved('deck-2', review('2026-12-01T09:00:00.000Z', 'x'));
      await clearUnsaved('deck-1', '2026-12-01T09:00:00.000Z');
      expect((await listUnsaved('deck-1')).map((e) => e.key)).toEqual(['b']);
      expect(await listUnsaved('deck-2')).toHaveLength(1);
    });

    it('keep every kind of event as it was given', async () => {
      const events: LogEvent[] = [
        { time: '2026-12-01T09:00:00.000Z', key: 'a', event: 'review', direction: 'A>B', grade: 'hard', typed: 'Pinyin: cha2' },
        { time: '2026-12-01T09:01:00.000Z', key: 'a', event: 'rename', newKey: 'b' },
        { time: '2026-12-01T09:02:00.000Z', key: '', event: 'rename-side', from: 'A', to: 'C' },
      ];
      for (const e of events) await addUnsaved('d', e);
      expect(await listUnsaved('d')).toEqual(events);
    });
  });

  describe('the cached committed log', () => {
    it('is stored per deck with its sha, and replaced on the next put', async () => {
      expect(await getLog('deck-1')).toBeUndefined();
      await putLog('deck-1', [review('2026-12-01T09:00:00.000Z', 'a')], 'a'.repeat(40));
      await putLog('deck-2', [], null);
      expect(await getLog('deck-1')).toEqual({ events: [review('2026-12-01T09:00:00.000Z', 'a')], sha: 'a'.repeat(40) });
      expect(await getLog('deck-2')).toEqual({ events: [], sha: null });
      await putLog('deck-1', [], 'b'.repeat(40));
      expect(await getLog('deck-1')).toEqual({ events: [], sha: 'b'.repeat(40) });
    });

  });

  describe('the database upgrade', () => {
    it('adds the two stores to a Phase 1 database and keeps its decks', async () => {
      const v1 = await openDB('flashcards', 1, {
        upgrade(db) {
          db.createObjectStore('decks', { keyPath: 'id' });
          db.createObjectStore('media', { keyPath: 'url' });
          db.createObjectStore('meta');
        },
      });
      await v1.put('decks', { id: 'kept' });
      v1.close();
      await addUnsaved('kept', review('2026-12-01T09:00:00.000Z', 'a'));
      const db = await openDb();
      expect(db.version).toBe(2);
      expect(await db.get('decks', 'kept')).toEqual({ id: 'kept' });
      expect(await listUnsaved('kept')).toHaveLength(1);
    });
  });
  ```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/store/reviews.test.ts`. Expected:
  FAIL, `Error: Cannot find module './reviews' imported from …/src/store/reviews.test.ts`.
- [ ] **Step 3: Write the code.**

  In `src/store/db.ts`, replace

  ```ts
  import type { RepoRef } from '../github';
  ```

  with

  ```ts
  import type { RepoRef } from '../github';
  import type { LogEvent } from '../progress/types';
  ```

  then `export const DB_VERSION = 1;` with `export const DB_VERSION = 2;`; then

  ```ts
  export interface FlashcardsDB extends DBSchema {
    decks: { key: string; value: LoadedDeck };
    media: { key: string; value: MediaRecord };
    meta: { key: 'settings' | 'repos'; value: Settings | RepoRef[] };
  }
  ```

  with

  ```ts
  /** An event not yet committed (Phase 2); `id` keeps them in the order they were added. */
  export interface UnsavedRecord {
    id?: number;
    deckId: string;
    event: LogEvent;
  }

  /** A deck's committed log as last read or written, and its blob SHA (null: none committed yet). */
  export interface LogRecord {
    deckId: string;
    events: LogEvent[];
    sha: string | null;
  }

  export interface FlashcardsDB extends DBSchema {
    decks: { key: string; value: LoadedDeck };
    media: { key: string; value: MediaRecord };
    meta: { key: 'settings' | 'repos'; value: Settings | RepoRef[] };
    unsaved: { key: number; value: UnsavedRecord; indexes: { deckId: string } };
    logs: { key: string; value: LogRecord };
  }
  ```

  and, in `upgrade`,

  ```ts
          db.createObjectStore('meta');
        }
  ```

  with

  ```ts
          db.createObjectStore('meta');
        }
        if (oldVersion < 2) {
          db.createObjectStore('unsaved', { keyPath: 'id', autoIncrement: true }).createIndex('deckId', 'deckId');
          db.createObjectStore('logs', { keyPath: 'deckId' });
        }
  ```

  `src/store/reviews.ts`:

  ```ts
  import type { LogEvent } from '../progress/types';
  import { openDb } from './db';

  // Reviews not yet committed, and each deck's committed log as last read or written. A deck whose
  // log isn't Dan's to commit (someone else's repo, this app's own decks) keeps its whole log in
  // `unsaved`: clearUnsaved runs only after a commit, so that log is never cleared.

  /** Keeps one event for a deck until it is committed. */
  export async function addUnsaved(deckId: string, e: LogEvent): Promise<void> {
    await (await openDb()).add('unsaved', { deckId, event: e });
  }

  /** A deck's events not yet committed, in the order they were added. */
  export async function listUnsaved(deckId: string): Promise<LogEvent[]> {
    const records = await (await openDb()).getAllFromIndex('unsaved', 'deckId', deckId);
    return records.sort((a, b) => (a.id ?? 0) - (b.id ?? 0)).map((r) => r.event);
  }

  /** Drops a deck's unsaved events with time <= upTo: those a commit has just saved. */
  export async function clearUnsaved(deckId: string, upTo: string): Promise<void> {
    const tx = (await openDb()).transaction('unsaved', 'readwrite');
    let cursor = await tx.store.index('deckId').openCursor(deckId);
    while (cursor) {
      if (cursor.value.event.time <= upTo) await cursor.delete();
      cursor = await cursor.continue();
    }
    await tx.done;
  }

  /** Caches a deck's committed log and its blob sha (null: no log committed yet). Only for logs that are the user's own. */
  export async function putLog(deckId: string, events: LogEvent[], sha: string | null): Promise<void> {
    await (await openDb()).put('logs', { deckId, events, sha });
  }

  /** The committed log cached for a deck, if any. */
  export async function getLog(deckId: string): Promise<{ events: LogEvent[]; sha: string | null } | undefined> {
    const record = await (await openDb()).get('logs', deckId);
    return record ? { events: record.events, sha: record.sha } : undefined;
  }
  ```

  Add to the end of `src/store/index.ts`:

  ```ts
  export { addUnsaved, clearUnsaved, getLog, listUnsaved, putLog } from './reviews';
  ```

- [ ] **Step 4: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC`, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests.
- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  feat(store): 🤖 keep unsaved reviews and each committed log on the device

  The database moves to version 2 with two stores: each deck's events not yet committed
  (a device-only log stays there for good), and a cache of each committed log with its blob sha, so
  Review works signed out and offline. Upgrading keeps every deck already stored.

  New test failed first with: Error: Cannot find module './reviews' imported from
  src/store/reviews.test.ts

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 8
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add src/store/db.ts src/store/reviews.ts src/store/reviews.test.ts src/store/index.ts`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [ ] **Step 6: Review, look forward, close.**

  Tier 2: Matt Pocock's `code-review` from `TASK_BASE`, its two axes in two subagents, given this task, its scenario rows and the spec; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Say at dispatch: "Tier 2; two-axis code-review."

  Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Grep the docs for every name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.

  Forward: Tasks 9–14 consume these five functions; Phase 5 uses `putLog`/`getLog` after an editor save that writes the log; Phase 6's reminders read through `loadReviewLogs`. Check their listings.

  Docs: `docs/architecture.md`'s Overview diagram: `src/store` already names "unsaved reviews"; add "cached logs".

  Close, in its own commit: tick this task's boxes, set **Now** to the next task, add any "Built differently" note and "Ruling:" lines, put deferred findings on the phase-end list, fill this task's scenarios in the spec's Phase and task column and set their status to `built`. The message:

  ```text
  docs(plan): 🤖 close Task 8: Unsaved reviews and the cached log on the device

  Drift: <how the build departed from the plan, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 2
  Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 8
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then the ledger line `Task 8: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) in `.superpowers/sdd/2026-11-30-flashcards-phase-2/progress.md`. CI: the task is closed once a run on its closing commit, or a later one on the branch, is green; a red run reopens it (`docs(plan): 🤖 reopen Task 8: CI red`).

***

### Task 9: Whose log counts

**Tier:** 2 · **Scenarios:** S55

Listing run: 2026-11-30, in a scratch build of Phase 1's listings as its plan writer ran them that day (all green there: 190 unit tests, 11 browser tests), with every Phase 2 task applied (313 of 313 unit tests, again under `TZ=UTC`; 14 of 14 browser tests): `mine.test.ts` 9 of 9; `tsc --noEmit` and ESLint clean. Run again at Phase 2's start against Phase 1 as merged (consumes code from Phase 1).

**Ruling** (the spec's, logged there as decided without Dan): whether a log is mine is decided
while signed in, and only then is it cached; `loadReviewLogs` uses a cached committed log whenever
one exists, signed in or not, online or not, else the unsaved events alone. So Dan's own decks keep
their schedule in a new tab and offline, a student never gets his log, and reviews made signed out
commit at the next save signed in with write access.

**Files:**
- Create: `src/progress/mine.ts`
- Modify: `src/progress/index.ts`
- Test: `src/progress/mine.test.ts`

**Interfaces:**
- Consumes: Task 2's `signedIn`, `signIn`, `signOut`; Task 3's `canWrite`; Phase 1's `APP_REPO`,
  `readText`, `NotFoundError`, `LoadedDeck`; Task 6's `logPath`, `logProblems`, `parseLog`,
  `mergeLogs`; Task 8's `getLog`, `putLog`, `listUnsaved`.
- Produces: `logIsMine(deck: LoadedDeck): Promise<boolean>` (signed in as the repo's owner, the
  token can write, not `APP_REPO`); `loadReviewLogs(decks: LoadedDeck[]): Promise<Map<string, LogEvent[]>>`
  (device only, per the ruling); **added** `refreshLogs(decks: LoadedDeck[]): Promise<void>`
  (fetches each mine deck's committed log into the cache; best effort; never caches a log with
  unreadable lines), `readCommittedLog(deck: LoadedDeck): Promise<{ text: string; sha: string | null }>`
  (a missing log is empty, sha null), and
  `progressOf(deck: LoadedDeck): Promise<{ committed: boolean; unsavedReviews: number }>` (for the
  save bar and the Library).

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [ ] **Step 1: Write the failing test,** `src/progress/mine.test.ts`:

  ```ts
  import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
  import { APP_REPO, signIn, signOut, type RepoRef } from '../github';
  import { addUnsaved, getLog, putLog, type LoadedDeck } from '../store';
  import { resetDb } from '../store/db';
  import { FakeGitHub, fakeToken } from '../test/fake-github';
  import { writeLog } from './log';
  import { loadReviewLogs, logIsMine, progressOf, refreshLogs } from './mine';
  import type { LogEvent } from './types';

  const token = fakeToken();
  const review = (time: string, key: string): LogEvent => ({ time, key, event: 'review', direction: 'Hanzi>English', grade: 'good' });
  const committed = [review('2026-11-20T09:00:00.000Z', '你好')];

  function loaded(repo: RepoRef | null, path = 'hsk1/ch3.txt'): LoadedDeck {
    const id = repo ? `${repo.owner}/${repo.repo}@${repo.branch ?? 'main'}:${path}` : `local:${path}`;
    return {
      id, repo, path, url: `https://example.test/${path}`, sha: null, fetchedAt: '2026-11-30T00:00:00.000Z',
      deck: { format: 'table', settings: { deck: 'd', sides: ['Hanzi', 'English'], key: 'Hanzi', directions: [{ prompt: 'Hanzi', reveal: ['English'] }] }, cards: [] },
    };
  }
  const own = loaded({ owner: 'deck-owner', repo: 'decks', branch: 'main' });
  const course = loaded({ owner: 'a-course', repo: 'decks', branch: 'main' });
  const recipe = loaded(APP_REPO, 'decks/chinese.txt');
  const local = loaded(null, 'imported.csv');

  let gh: FakeGitHub;
  beforeEach(async () => {
    await resetDb();
    gh = new FakeGitHub({
      login: 'deck-owner', token,
      repos: [
        { owner: 'deck-owner', repo: 'decks', branch: 'main', files: [{ path: 'hsk1/ch3.reviews.tsv', text: writeLog(committed) }] },
        { owner: 'a-course', repo: 'decks', branch: 'main', files: [{ path: 'hsk1/ch3.reviews.tsv', text: writeLog(committed) }] },
        { owner: APP_REPO.owner, repo: APP_REPO.repo, branch: 'main', files: [{ path: 'decks/chinese.reviews.tsv', text: writeLog(committed) }] },
      ],
    });
    vi.stubGlobal('fetch', gh.fetch);
  });
  afterEach(() => signOut());

  describe('logIsMine', () => {
    it('is true only signed in as the owner, with write access, outside this app\'s repo', async () => {
      expect(await logIsMine(own)).toBe(false);
      await signIn('deck-owner', token);
      expect(await logIsMine(own)).toBe(true);
      expect(await logIsMine(course)).toBe(false);
      expect(await logIsMine(local)).toBe(false);
    });

    it('is false for this app\'s own decks, even signed in as their owner', async () => {
      const appOwner = new FakeGitHub({ login: APP_REPO.owner, token, repos: [{ owner: APP_REPO.owner, repo: APP_REPO.repo, branch: 'main', files: [] }] });
      vi.stubGlobal('fetch', appOwner.fetch);
      await signIn(APP_REPO.owner, token);
      expect(await logIsMine(recipe)).toBe(false);
      expect(appOwner.calls.filter((c) => c.path !== '/user')).toEqual([]);
    });
  });

  describe('refreshLogs', () => {
    it('caches the committed log of decks that are mine, and of no others', async () => {
      await signIn('deck-owner', token);
      await refreshLogs([own, course, recipe, local]);
      expect(await getLog(own.id)).toEqual({ events: committed, sha: gh.sha('deck-owner', 'decks', 'hsk1/ch3.reviews.tsv') });
      expect(await getLog(course.id)).toBeUndefined();
      expect(await getLog(recipe.id)).toBeUndefined();
      expect(gh.requests.some((r) => r.includes('a-course') && r.includes('reviews.tsv'))).toBe(false);
    });

    it('caches an empty log with sha null when none is committed yet', async () => {
      gh.setFile('deck-owner', 'decks', 'hsk1/ch3.reviews.tsv', null);
      await signIn('deck-owner', token);
      await refreshLogs([own]);
      expect(await getLog(own.id)).toEqual({ events: [], sha: null });
    });

    it('keeps the cached copy when the committed log has lines it can\'t read', async () => {
      await putLog(own.id, committed, 'old');
      gh.setFile('deck-owner', 'decks', 'hsk1/ch3.reviews.tsv', 'not a log line\n');
      await signIn('deck-owner', token);
      await refreshLogs([own]);
      expect(await getLog(own.id)).toEqual({ events: committed, sha: 'old' });
    });

    it('gives up quietly offline', async () => {
      await signIn('deck-owner', token);
      vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => { throw new TypeError('Failed to fetch'); }));
      await expect(refreshLogs([own])).resolves.toBeUndefined();
    });
  });

  describe('loadReviewLogs (ruling: a cached committed log is the record that it is mine)', () => {
    it('signed out and offline: a deck with a cached log replays it with its unsaved events; one without uses its unsaved events alone', async () => {
      await putLog(own.id, committed, 'sha-1');
      await addUnsaved(own.id, review('2026-12-01T09:00:00.000Z', '谢谢'));
      await addUnsaved(course.id, review('2026-12-01T09:05:00.000Z', '你好'));
      vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => { throw new TypeError('offline'); }));
      const logs = await loadReviewLogs([own, course]);
      expect(logs.get(own.id)?.map((e) => e.key)).toEqual(['你好', '谢谢']);
      expect(logs.get(course.id)).toEqual([review('2026-12-01T09:05:00.000Z', '你好')]);
    });

    it('gives every deck an entry, empty when it has no history', async () => {
      expect((await loadReviewLogs([local])).get(local.id)).toEqual([]);
    });
  });

  describe('progressOf', () => {
    it('says whether a deck\'s log is committed, and counts its unsaved reviews', async () => {
      await putLog(own.id, committed, 'sha-1');
      await addUnsaved(own.id, review('2026-12-01T09:00:00.000Z', '谢谢'));
      await addUnsaved(own.id, { time: '2026-12-01T09:01:00.000Z', key: '谢谢', event: 'rename', newKey: '谢' });
      await addUnsaved(course.id, review('2026-12-01T09:05:00.000Z', '你好'));
      expect(await progressOf(own)).toEqual({ committed: true, unsavedReviews: 1 });
      expect(await progressOf(course)).toEqual({ committed: false, unsavedReviews: 1 });
      expect(await progressOf(local)).toEqual({ committed: false, unsavedReviews: 0 });
    });
  });
  ```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/progress/mine.test.ts`. Expected:
  FAIL, `Error: Cannot find module './mine' imported from …/src/progress/mine.test.ts`.
- [ ] **Step 3: Write the code.** `src/progress/mine.ts`:

  ```ts
  import { APP_REPO, canWrite, NotFoundError, readText, signedIn } from '../github';
  import { getLog, listUnsaved, putLog, type LoadedDeck } from '../store';
  import { logPath, logProblems, mergeLogs, parseLog } from './log';
  import type { LogEvent } from './types';

  function sameRepo(a: { owner: string; repo: string }, b: { owner: string; repo: string }): boolean {
    return a.owner.toLowerCase() === b.owner.toLowerCase() && a.repo.toLowerCase() === b.repo.toLowerCase();
  }

  /**
   * Whether a deck's committed log is the signed-in user's to read and commit (spec, "Whose log
   * counts"): signed in as the repo's owner, the token can write to it, and it isn't this app's own
   * repo. Asks GitHub (once per repo per sign-in), so it needs the network unless already answered.
   */
  export async function logIsMine(deck: LoadedDeck): Promise<boolean> {
    const repo = deck.repo;
    if (repo === null || sameRepo(repo, APP_REPO)) return false;
    if (signedIn()?.toLowerCase() !== repo.owner.toLowerCase()) return false;
    return canWrite(repo);
  }

  /** The deck's committed log on GitHub, or an empty one with sha null if none is committed. */
  export async function readCommittedLog(deck: LoadedDeck): Promise<{ text: string; sha: string | null }> {
    if (deck.repo === null) return { text: '', sha: null };
    try {
      return await readText(deck.repo, logPath(deck.path));
    } catch (e) {
      if (e instanceof NotFoundError) return { text: '', sha: null };
      throw e;
    }
  }

  /**
   * Fetches the committed log of each deck whose log is mine into the device's cache, for Review
   * and offline use. Best effort: a deck it can't check or read (offline, a log with lines this app
   * can't read) keeps whatever was cached. Never fetches or caches a log that isn't mine.
   */
  export async function refreshLogs(decks: LoadedDeck[]): Promise<void> {
    for (const deck of decks) {
      try {
        if (!(await logIsMine(deck))) continue;
        const { text, sha } = await readCommittedLog(deck);
        if (logProblems(text).length > 0) continue;
        await putLog(deck.id, parseLog(text), sha);
      } catch {
        // Offline or refused: Review goes on with the cached copy; saving reports the problem.
      }
    }
  }

  /**
   * Each deck's events for Review (and Phase 6's reminders): its cached committed log merged with
   * its unsaved events, or the unsaved events alone when no log is cached. Reads the device only,
   * so it works signed out and offline. A cached log exists only for logs that were the user's own
   * when last checked (putLog runs only then), so a cached log is the record that it is mine.
   */
  export async function loadReviewLogs(decks: LoadedDeck[]): Promise<Map<string, LogEvent[]>> {
    const logs = new Map<string, LogEvent[]>();
    for (const deck of decks) {
      const cached = await getLog(deck.id);
      const unsaved = await listUnsaved(deck.id);
      logs.set(deck.id, mergeLogs(cached?.events ?? [], unsaved));
    }
    return logs;
  }

  /**
   * A deck's progress as the device holds it: `committed`, whether its log is committed to GitHub
   * (a cached committed log, by the same ruling), and how many graded reviews wait in its unsaved
   * events: to be committed, or, for a device-only log, kept here.
   */
  export async function progressOf(deck: LoadedDeck): Promise<{ committed: boolean; unsavedReviews: number }> {
    const cached = await getLog(deck.id);
    const unsaved = await listUnsaved(deck.id);
    return { committed: cached !== undefined, unsavedReviews: unsaved.filter((e) => e.event === 'review').length };
  }
  ```

  Add to the end of `src/progress/index.ts`:

  ```ts
  export { loadReviewLogs, logIsMine, progressOf, readCommittedLog, refreshLogs } from './mine';
  ```

- [ ] **Step 4: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC`, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests.
- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  feat(progress): 🤖 decide whose log counts, and load Review's logs offline

  A committed log is read and cached only when the signed-in token can write to its repo,
  and never for this app's own decks (S55). Review loads each deck's events from the device: the
  cached committed log with the unsaved events, or the unsaved events alone, signed in or not, online
  or not (the ruling logged in the spec), so Dan's schedule survives a new tab and a student never
  inherits it.

  New test failed first with: Error: Cannot find module './mine' imported from
  src/progress/mine.test.ts

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 9
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add src/progress/mine.ts src/progress/mine.test.ts src/progress/index.ts`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [ ] **Step 6: Review, look forward, close.**

  Tier 2: Matt Pocock's `code-review` from `TASK_BASE`, its two axes in two subagents, given this task, its scenario rows and the spec; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Say at dispatch: "Tier 2; two-axis code-review."

  Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Grep the docs for every name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.

  Forward: Tasks 10, 13 and 14 consume `logIsMine`, `refreshLogs`, `loadReviewLogs`, `progressOf`; Phase 6's reminders consume `loadReviewLogs`. Check their listings.

  Docs: `docs/architecture.md`'s `src/progress` block: `loadReviewLogs`'s comment states the ruling (a cached log, signed in or not); add `refreshLogs`, `readCommittedLog`, `progressOf`.

  Close, in its own commit: tick this task's boxes, set **Now** to the next task, add any "Built differently" note and "Ruling:" lines, put deferred findings on the phase-end list, fill this task's scenarios in the spec's Phase and task column and set their status to `built`. The message:

  ```text
  docs(plan): 🤖 close Task 9: Whose log counts

  Drift: <how the build departed from the plan, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 2
  Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 9
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then the ledger line `Task 9: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) in `.superpowers/sdd/2026-11-30-flashcards-phase-2/progress.md`. CI: the task is closed once a run on its closing commit, or a later one on the branch, is green; a red run reopens it (`docs(plan): 🤖 reopen Task 9: CI red`).

***

### Task 10: Saving progress: commit, merge and retry, export and import

**Tier:** 1 · **Scenarios:** S24, S25, S55

Tier 1 although outside `src/github/`: if wrong, it loses review history, one of the spec's
"Failure even if it works" lines (AGENTS.md's tier table: "lose or leak data").

Listing run: 2026-11-30, in a scratch build of Phase 1's listings as its plan writer ran them that day (all green there: 190 unit tests, 11 browser tests), with every Phase 2 task applied (313 of 313 unit tests, again under `TZ=UTC`; 14 of 14 browser tests): `save.test.ts` 15 of 15 (this task's part); `tsc --noEmit` and ESLint clean. Run again at Phase 2's start against Phase 1 as merged (consumes code from Phase 1).

**Files:**
- Create: `src/progress/save.ts`, `src/progress/transfer.ts`
- Modify: `src/progress/index.ts`
- Test: `src/progress/save.test.ts`

**Interfaces:**
- Consumes: Task 4's `commitFiles`, `ConflictError`; Task 9's `logIsMine`, `readCommittedLog`,
  `loadReviewLogs`, `refreshLogs`; Task 8's store functions; Task 6's log functions.
- Produces: `saveProgress(deck: LoadedDeck): Promise<'saved' | 'nothing' | 'local-only'>`:
  'local-only' when the log isn't mine (nothing sent, the events stay); 'nothing' with no unsaved
  events; else one commit of the merged log with `expectedSha` = the cached sha (or the one read,
  null when no log exists); on `ConflictError` it reads GitHub's log, merges and tries again, three
  tries in all, and never overwrites; on success it caches the merged log with its new sha and
  clears the events it saved (`upTo` = the latest one saved). One save per deck runs at a time.
  **Added:** `class LogFormatError` (the committed log has unreadable lines; nothing saved),
  `commitMessage(deckPath: string, reviews: number): string` (`flashcards: 23 reviews of
  hsk1/chapter-3`), `exportProgress(deck): Promise<string>` (the `.reviews.tsv` text of every event
  the device knows), `importProgress(deck, text): Promise<{ added: number; problems: Issue[] }>`
  (events the device lacks join the unsaved ones).

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [ ] **Step 1: Write the failing test,** `src/progress/save.test.ts`:

  ```ts
  import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
  import { APP_REPO, signIn, signOut, type RepoRef } from '../github';
  import { addUnsaved, getLog, listUnsaved, putLog, type LoadedDeck } from '../store';
  import { resetDb } from '../store/db';
  import { FakeGitHub, fakeToken } from '../test/fake-github';
  import { parseLog, writeLog } from './log';
  import { loadReviewLogs, refreshLogs } from './mine';
  import { commitMessage, LogFormatError, saveProgress } from './save';
  import { exportProgress, importProgress } from './transfer';
  import type { LogEvent } from './types';

  const token = fakeToken();
  const review = (time: string, key: string, grade: 'again' | 'good' = 'good'): LogEvent => ({ time, key, event: 'review', direction: 'Hanzi>English', grade });
  const committed = [review('2026-11-20T09:00:00.000Z', '你好')];
  const LOG = 'hsk1/ch3.reviews.tsv';

  function loaded(repo: RepoRef | null, path = 'hsk1/ch3.txt'): LoadedDeck {
    const id = repo ? `${repo.owner}/${repo.repo}@${repo.branch ?? 'main'}:${path}` : `local:${path}`;
    return {
      id, repo, path, url: `https://example.test/${path}`, sha: null, fetchedAt: '2026-11-30T00:00:00.000Z',
      deck: { format: 'table', settings: { deck: 'd', sides: ['Hanzi', 'English'], key: 'Hanzi', directions: [{ prompt: 'Hanzi', reveal: ['English'] }] }, cards: [] },
    };
  }
  const own = loaded({ owner: 'deck-owner', repo: 'decks', branch: 'main' });
  const course = loaded({ owner: 'a-course', repo: 'decks', branch: 'main' });
  const recipe = loaded(APP_REPO, 'decks/chinese.txt');

  let gh: FakeGitHub;
  beforeEach(async () => {
    await resetDb();
    gh = new FakeGitHub({
      login: 'deck-owner', token,
      repos: [
        { owner: 'deck-owner', repo: 'decks', branch: 'main', files: [{ path: LOG, text: writeLog(committed) }] },
        { owner: 'a-course', repo: 'decks', branch: 'main', files: [{ path: LOG, text: writeLog(committed) }] },
      ],
    });
    vi.stubGlobal('fetch', gh.fetch);
  });
  afterEach(() => signOut());

  describe('saveProgress', () => {
    it('commits the unsaved reviews into the log beside the deck, then clears them', async () => {
      await signIn('deck-owner', token);
      await refreshLogs([own]);
      await addUnsaved(own.id, review('2026-12-01T09:00:00.000Z', '谢谢'));
      await addUnsaved(own.id, review('2026-12-01T09:01:00.000Z', '再见', 'again'));
      expect(await saveProgress(own)).toBe('saved');
      expect(gh.file('deck-owner', 'decks', LOG)).toBe(writeLog([...committed, review('2026-12-01T09:00:00.000Z', '谢谢'), review('2026-12-01T09:01:00.000Z', '再见', 'again')]));
      expect(gh.commits.map((c) => c.message)).toEqual(['flashcards: 2 reviews of hsk1/ch3']);
      expect(await listUnsaved(own.id)).toEqual([]);
      expect((await getLog(own.id))?.sha).toBe(gh.sha('deck-owner', 'decks', LOG));
    });

    it('starts the log when none is committed yet', async () => {
      gh.setFile('deck-owner', 'decks', LOG, null);
      await signIn('deck-owner', token);
      await addUnsaved(own.id, review('2026-12-01T09:00:00.000Z', '谢谢'));
      expect(await saveProgress(own)).toBe('saved');
      expect(gh.file('deck-owner', 'decks', LOG)).toBe(writeLog([review('2026-12-01T09:00:00.000Z', '谢谢')]));
    });

    it('has nothing to do without unsaved reviews', async () => {
      await signIn('deck-owner', token);
      expect(await saveProgress(own)).toBe('nothing');
      expect(gh.commits).toEqual([]);
    });

    it('names the deck and counts reviews in the commit message', () => {
      expect(commitMessage('hsk1/chapter-3.txt', 23)).toBe('flashcards: 23 reviews of hsk1/chapter-3');
      expect(commitMessage('reactions.md', 1)).toBe('flashcards: 1 review of reactions');
    });

    it('keeps a review graded while the save runs for the next save', async () => {
      await signIn('deck-owner', token);
      await refreshLogs([own]);
      await addUnsaved(own.id, review('2026-12-01T09:00:00.000Z', '谢谢'));
      const during = review('2026-12-01T09:00:30.000Z', '再见');
      const inner = gh.fetch;
      vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (input, init) => {
        if (init?.method === 'PATCH') await addUnsaved(own.id, during);
        return inner(input, init);
      }));
      expect(await saveProgress(own)).toBe('saved');
      expect(await listUnsaved(own.id)).toEqual([during]);
      expect(parseLog(gh.file('deck-owner', 'decks', LOG) ?? '')).toHaveLength(2);
    });

    it('runs one save per deck at a time', async () => {
      await signIn('deck-owner', token);
      await refreshLogs([own]);
      await addUnsaved(own.id, review('2026-12-01T09:00:00.000Z', '谢谢'));
      const [a, b] = await Promise.all([saveProgress(own), saveProgress(own)]);
      expect([a, b]).toEqual(['saved', 'saved']);
      expect(gh.commits).toHaveLength(1);
    });
  });

  describe('when the log changed on GitHub since it was loaded (S24)', () => {
    it('fetches it, merges, and tries again; nothing is overwritten', async () => {
      await signIn('deck-owner', token);
      await refreshLogs([own]);
      const phone = review('2026-12-01T08:00:00.000Z', '谢谢');
      gh.setFile('deck-owner', 'decks', LOG, writeLog([...committed, phone]));
      await addUnsaved(own.id, review('2026-12-01T09:00:00.000Z', '再见'));
      expect(await saveProgress(own)).toBe('saved');
      expect(parseLog(gh.file('deck-owner', 'decks', LOG) ?? '')).toEqual([...committed, phone, review('2026-12-01T09:00:00.000Z', '再见')]);
      expect((await getLog(own.id))?.events).toHaveLength(3);
    });

    it('gives up after three tries, keeping the reviews unsaved', async () => {
      await signIn('deck-owner', token);
      await refreshLogs([own]);
      await addUnsaved(own.id, review('2026-12-01T09:00:00.000Z', '再见'));
      const inner = gh.fetch;
      let patches = 0;
      vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (input, init) => {
        if (init?.method === 'PATCH') {
          patches += 1;
          gh.failNextPatch(422);
        }
        return inner(input, init);
      }));
      await expect(saveProgress(own)).rejects.toThrow('changed on GitHub');
      expect(patches).toBe(3);
      expect(await listUnsaved(own.id)).toHaveLength(1);
      expect(gh.file('deck-owner', 'decks', LOG)).toBe(writeLog(committed));
    });

    it('refuses to save over lines it can\'t read, and says which', async () => {
      await signIn('deck-owner', token);
      await refreshLogs([own]);
      gh.setFile('deck-owner', 'decks', LOG, `${writeLog(committed)}a line someone typed\n`);
      await addUnsaved(own.id, review('2026-12-01T09:00:00.000Z', '再见'));
      const err = await saveProgress(own).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(LogFormatError);
      expect((err as Error).message).toBe(`Not saved: ${LOG} has lines this app can't read (line 2). Fix them on GitHub, then save again.`);
      expect(gh.file('deck-owner', 'decks', LOG)).toBe(`${writeLog(committed)}a line someone typed\n`);
      expect(await listUnsaved(own.id)).toHaveLength(1);
    });
  });

  describe('studying a repo the token can\'t write to (S25)', () => {
    it('keeps the log on the device', async () => {
      await signIn('deck-owner', token);
      await addUnsaved(course.id, review('2026-12-01T09:00:00.000Z', '你好'));
      expect(await saveProgress(course)).toBe('local-only');
      expect(gh.commits).toEqual([]);
      expect(await listUnsaved(course.id)).toHaveLength(1);
    });

    it('exports it as .tsv, and importing one merges', async () => {
      const mine = [review('2026-12-01T09:00:00.000Z', '你好'), review('2026-12-02T09:00:00.000Z', '谢谢')];
      for (const e of mine) await addUnsaved(course.id, e);
      const file = await exportProgress(course);
      expect(file).toBe(writeLog(mine));
      const fromOtherDevice = writeLog([mine[0] as LogEvent, review('2026-12-03T09:00:00.000Z', '再见')]) + 'garbage\n';
      expect(await importProgress(course, fromOtherDevice)).toEqual({ added: 1, problems: [{ line: 3, message: '"garbage" is not a UTC time like 2026-12-01T09:30:00.000Z.' }] });
      expect((await loadReviewLogs([course])).get(course.id)?.map((e) => e.key)).toEqual(['你好', '谢谢', '再见']);
    });
  });

  describe('whose log counts (S55)', () => {
    it('signed out, a committed log is ignored and a device-only log is used', async () => {
      await refreshLogs([own, course]);
      await addUnsaved(course.id, review('2026-12-01T09:00:00.000Z', '谢谢'));
      expect((await loadReviewLogs([course])).get(course.id)).toEqual([review('2026-12-01T09:00:00.000Z', '谢谢')]);
      expect(await saveProgress(course)).toBe('local-only');
      expect(gh.requests.some((r) => r.endsWith('.reviews.tsv?ref=main'))).toBe(false);
    });

    it('signed in without write access, the same', async () => {
      await signIn('deck-owner', token);
      await refreshLogs([course]);
      expect(await getLog(course.id)).toBeUndefined();
      expect((await loadReviewLogs([course])).get(course.id)).toEqual([]);
    });

    it('a recipe deck from this app\'s repo is never committed, whoever is signed in', async () => {
      const app = new FakeGitHub({ login: APP_REPO.owner, token, repos: [{ owner: APP_REPO.owner, repo: APP_REPO.repo, branch: 'main', files: [] }] });
      vi.stubGlobal('fetch', app.fetch);
      await signIn(APP_REPO.owner, token);
      await addUnsaved(recipe.id, review('2026-12-01T09:00:00.000Z', '你好'));
      expect(await saveProgress(recipe)).toBe('local-only');
      expect(app.commits).toEqual([]);
      expect(await listUnsaved(recipe.id)).toHaveLength(1);
    });

    it('reviews made signed out are committed at the next save signed in with write access', async () => {
      await putLog(own.id, committed, gh.sha('deck-owner', 'decks', LOG) ?? null);
      await addUnsaved(own.id, review('2026-12-01T09:00:00.000Z', '谢谢'));
      expect(await saveProgress(own)).toBe('local-only');
      await signIn('deck-owner', token);
      expect(await saveProgress(own)).toBe('saved');
      expect(parseLog(gh.file('deck-owner', 'decks', LOG) ?? '')).toHaveLength(2);
    });
  });
  ```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/progress/save.test.ts`. Expected:
  FAIL, `Error: Cannot find module './save' imported from …/src/progress/save.test.ts`.
- [ ] **Step 3: Write the code.** `src/progress/save.ts`:

  ```ts
  import { commitFiles, ConflictError } from '../github';
  import type { Issue } from '../format';
  import { clearUnsaved, getLog, listUnsaved, putLog, type LoadedDeck } from '../store';
  import { logPath, logProblems, mergeLogs, parseLog, writeLog } from './log';
  import { logIsMine, readCommittedLog } from './mine';

  const TRIES = 3;

  /** The committed log has lines this app can't read: saving would drop them, so nothing is saved. */
  export class LogFormatError extends Error {
    constructor(path: string, problems: Issue[]) {
      const lines = problems.map((p) => p.line).join(', ');
      super(`Not saved: ${path} has lines this app can't read (${problems.length === 1 ? 'line' : 'lines'} ${lines}). Fix them on GitHub, then save again.`);
      this.name = 'LogFormatError';
    }
  }

  /** "flashcards: 23 reviews of hsk1/chapter-3" (spec, Saving). */
  export function commitMessage(deckPath: string, reviews: number): string {
    const name = deckPath.replace(/\.[^./]+$/, '');
    return `flashcards: ${reviews} ${reviews === 1 ? 'review' : 'reviews'} of ${name}`;
  }

  async function readRemote(deck: LoadedDeck): Promise<{ events: ReturnType<typeof parseLog>; sha: string | null }> {
    const { text, sha } = await readCommittedLog(deck);
    const problems = logProblems(text);
    if (problems.length > 0) throw new LogFormatError(logPath(deck.path), problems);
    return { events: parseLog(text), sha };
  }

  const saving = new Map<string, Promise<'saved' | 'nothing' | 'local-only'>>();

  /**
   * Commits a deck's unsaved events to its log beside the deck, when the log is mine; otherwise
   * 'local-only', and the events stay on the device. The commit expects the log as last cached; if
   * GitHub's copy changed, it reads that copy, merges, and tries again (three tries), so nothing is
   * ever overwritten. On success it caches the merged log and clears the events it saved. One save
   * per deck runs at a time; a second call while one runs gets the same result.
   */
  export function saveProgress(deck: LoadedDeck): Promise<'saved' | 'nothing' | 'local-only'> {
    const running = saving.get(deck.id);
    if (running) return running;
    const run = save(deck).finally(() => saving.delete(deck.id));
    saving.set(deck.id, run);
    return run;
  }

  async function save(deck: LoadedDeck): Promise<'saved' | 'nothing' | 'local-only'> {
    if (deck.repo === null || !(await logIsMine(deck))) return 'local-only';
    const unsaved = await listUnsaved(deck.id);
    if (unsaved.length === 0) return 'nothing';
    const upTo = unsaved.reduce((latest, e) => (e.time > latest ? e.time : latest), '');
    const path = logPath(deck.path);
    const reviews = unsaved.filter((e) => e.event === 'review').length;
    let base = (await getLog(deck.id)) ?? (await readRemote(deck));
    for (let attempt = 1; ; attempt++) {
      const events = mergeLogs(base.events, unsaved);
      const text = writeLog(events);
      try {
        let sha = base.sha;
        if (base.sha === null || text !== writeLog(base.events)) {
          const { shas } = await commitFiles(deck.repo, [{ path, content: text, expectedSha: base.sha }], commitMessage(deck.path, reviews));
          sha = shas[path] ?? null;
        }
        await putLog(deck.id, events, sha);
        await clearUnsaved(deck.id, upTo);
        return 'saved';
      } catch (e) {
        if (!(e instanceof ConflictError) || attempt === TRIES) throw e;
        const remote = await readRemote(deck);
        base = { events: mergeLogs(base.events, remote.events), sha: remote.sha };
      }
    }
  }
  ```

  `src/progress/transfer.ts`:

  ```ts
  import type { Issue } from '../format';
  import { addUnsaved, type LoadedDeck } from '../store';
  import { eventLine, logProblems, parseLog, writeLog } from './log';
  import { loadReviewLogs } from './mine';

  /** A deck's progress as a `.reviews.tsv` file's text: every event this device knows. */
  export async function exportProgress(deck: LoadedDeck): Promise<string> {
    return writeLog((await loadReviewLogs([deck])).get(deck.id) ?? []);
  }

  /**
   * Merges a `.reviews.tsv` into a deck's progress: each event this device doesn't have yet joins
   * the unsaved events (committed at the next save when the log is mine). Unreadable lines are
   * skipped and returned.
   */
  export async function importProgress(deck: LoadedDeck, text: string): Promise<{ added: number; problems: Issue[] }> {
    const known = new Set(((await loadReviewLogs([deck])).get(deck.id) ?? []).map(eventLine));
    let added = 0;
    for (const e of parseLog(text)) {
      const line = eventLine(e);
      if (known.has(line)) continue;
      known.add(line);
      await addUnsaved(deck.id, e);
      added += 1;
    }
    return { added, problems: logProblems(text) };
  }
  ```

  Add to the end of `src/progress/index.ts`:

  ```ts
  export { commitMessage, LogFormatError, saveProgress } from './save';
  export { exportProgress, importProgress } from './transfer';
  ```

- [ ] **Step 4: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC`, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests.
- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  feat(progress): 🤖 save the review log without ever overwriting, export and import it

  saveProgress commits a deck's unsaved events into its log beside the deck when the log is
  the user's. If GitHub's copy changed since it was loaded, it reads it, merges and tries again, and
  never overwrites (S24); it refuses to rewrite a log with lines it can't read. Someone else's repo,
  or this app's own decks, keep the log on the device (S25, S55). Progress exports as the .tsv and
  imports from one, merging the same way (S25).

  New test failed first with: Error: Cannot find module './save' imported from
  src/progress/save.test.ts

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 10
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add src/progress/save.ts src/progress/transfer.ts src/progress/save.test.ts src/progress/index.ts`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [ ] **Step 6: Review, look forward, close.**

  Tier 1: Matt Pocock's `code-review` (`mattpocock-skills:code-review`) from `TASK_BASE`, its two axes (Standards, Spec) in two subagents, given this task, its scenario rows and the spec; plus the security checklist below; at most one re-review (superpowers' `re-review-prompt.md`). Say at dispatch: "Tier 1; two-axis code-review plus the security checklist; one re-review at most."

  Security checklist, one line each in the review and under `Rounds:`:
  - **Secrets:** no token handled here; commit messages hold a count and a deck path.
  - **Permissions:** commits only when `logIsMine` (signed in as the owner, write access, not this app's repo); tests cover signed out, no write access, and the app's own decks even signed in as their owner.
  - **Network exposure:** only through `src/github`: a read of the log on conflict and one commit per try, three tries at most.
  - **Failing closed:** a conflict re-reads and merges; a third conflict throws and keeps every event unsaved; a log with unreadable lines throws `LogFormatError` and writes nothing; events graded during a save stay unsaved (test).
  - **Injection:** events reach the file through `writeLog`'s escaping; an imported file goes through `parseLog`, unreadable lines skipped and reported.
  - **Logging:** none; errors name the log's path and line numbers.

  Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Grep the docs for every name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.

  Forward: Tasks 11, 13 and 14 consume `saveProgress`, `exportProgress`, `importProgress`; Phase 5's editor save, which writes `rename` lines into the log with the deck, should share `readCommittedLog` and the merge-and-retry shape. Check Phase 5's listing.

  Docs: `docs/architecture.md`'s saving sequence: "readFile(log), mergeLogs, commit again" stays true; add export and import to `src/progress`'s block.

  Close, in its own commit: tick this task's boxes, set **Now** to the next task, add any "Built differently" note and "Ruling:" lines, put deferred findings on the phase-end list, fill this task's scenarios in the spec's Phase and task column and set their status to `built`. The message:

  ```text
  docs(plan): 🤖 close Task 10: Saving progress: commit, merge and retry, export and import

  Drift: <how the build departed from the plan, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 1
  Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 10
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then the ledger line `Task 10: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) in `.superpowers/sdd/2026-11-30-flashcards-phase-2/progress.md`. CI: the task is closed once a run on its closing commit, or a later one on the branch, is green; a red run reopens it (`docs(plan): 🤖 reopen Task 10: CI red`).

***

### Task 11: Auto save

**Tier:** 2 · **Scenarios:** S23

Listing run: 2026-11-30, in a scratch build of Phase 1's listings as its plan writer ran them that day (all green there: 190 unit tests, 11 browser tests), with every Phase 2 task applied (313 of 313 unit tests, again under `TZ=UTC`; 14 of 14 browser tests): `save.test.ts` 19 of 19 with this task's four; `tsc --noEmit` and ESLint clean. Run again at Phase 2's start against Phase 1 as merged (consumes code from Phase 1).

**Files:**
- Create: `src/progress/autosave.ts`
- Modify: `src/progress/index.ts`
- Test: `src/progress/save.test.ts` (four tests added)

**Interfaces:**
- Consumes: nothing beyond timers; the screen passes `save` (Task 13).
- Produces: `AUTO_SAVE_EVERY_MS = 300000`;
  `class AutoSaver` with `constructor(opts: { save: () => Promise<void>; enabled: () => boolean; onError: (e: unknown) => void })`,
  `reviewed(): void` (a save at the 5-minute mark since the last one, unless one is waiting),
  `end(): Promise<void>` (saves now when auto save is on), `saveNow(): Promise<void>` (Save, on or
  off), `dispose(): void`.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [ ] **Step 1: Write the failing tests.** In `src/progress/save.test.ts`, add below
  `import { loadReviewLogs, refreshLogs } from './mine';`:

  ```ts
  import { AUTO_SAVE_EVERY_MS, AutoSaver } from './autosave';
  ```

  and at the end of the file:

  ```ts
  describe('auto save (S23)', () => {
    beforeEach(() => {
      vi.useFakeTimers({ now: new Date(2026, 11, 1, 9, 0) });
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    function saver(enabled = true) {
      const save = vi.fn(async () => undefined);
      const onError = vi.fn();
      return { save, onError, auto: new AutoSaver({ save, enabled: () => enabled, onError }) };
    }

    it('saves at most every 5 minutes while reviewing', async () => {
      const { save, auto } = saver();
      auto.reviewed();
      await vi.advanceTimersByTimeAsync(AUTO_SAVE_EVERY_MS - 1000);
      auto.reviewed();
      expect(save).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1000);
      expect(save).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(60_000);
      auto.reviewed();
      await vi.advanceTimersByTimeAsync(AUTO_SAVE_EVERY_MS - 60_001);
      expect(save).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      expect(save).toHaveBeenCalledTimes(2);
    });

    it('saves at the session\'s end, and on Save at once', async () => {
      const { save, auto } = saver();
      auto.reviewed();
      await auto.end();
      expect(save).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(AUTO_SAVE_EVERY_MS);
      expect(save).toHaveBeenCalledTimes(1);
      await auto.saveNow();
      expect(save).toHaveBeenCalledTimes(2);
    });

    it('with auto save off, only Save saves', async () => {
      const { save, auto } = saver(false);
      auto.reviewed();
      await vi.advanceTimersByTimeAsync(AUTO_SAVE_EVERY_MS * 2);
      await auto.end();
      expect(save).not.toHaveBeenCalled();
      await auto.saveNow();
      expect(save).toHaveBeenCalledTimes(1);
    });

    it('reports a failed save and tries again at the next mark', async () => {
      const { save, onError, auto } = saver();
      save.mockRejectedValueOnce(new Error('offline'));
      auto.reviewed();
      await vi.advanceTimersByTimeAsync(AUTO_SAVE_EVERY_MS);
      expect(onError).toHaveBeenCalledWith(new Error('offline'));
      auto.reviewed();
      await vi.advanceTimersByTimeAsync(AUTO_SAVE_EVERY_MS);
      expect(save).toHaveBeenCalledTimes(2);
    });
  });
  ```

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS=src/progress/save.test.ts`. Expected:
  FAIL, `Error: Cannot find module './autosave' imported from …/src/progress/save.test.ts`.
- [ ] **Step 3: Write the code.** `src/progress/autosave.ts`:

  ```ts
  /** Auto save commits at most this often during a session (spec, Saving). */
  export const AUTO_SAVE_EVERY_MS = 5 * 60 * 1000;

  /**
   * When a session's progress gets saved: at most every 5 minutes while reviewing, at the session's
   * end, and at once on Save. `save` does the work (saveProgress for each deck); a failure goes to
   * `onError` and the reviews stay unsaved for the next try.
   */
  export class AutoSaver {
    private timer: ReturnType<typeof setTimeout> | null = null;
    private lastSave = Date.now();

    constructor(private readonly opts: { save: () => Promise<void>; enabled: () => boolean; onError: (e: unknown) => void }) {}

    /** After each graded review: a save at the 5-minute mark since the last one, if none is waiting. */
    reviewed(): void {
      if (!this.opts.enabled() || this.timer !== null) return;
      const wait = Math.max(0, this.lastSave + AUTO_SAVE_EVERY_MS - Date.now());
      this.timer = setTimeout(() => {
        this.timer = null;
        void this.run();
      }, wait);
    }

    /** The session ended: save now, if auto save is on. */
    async end(): Promise<void> {
      this.cancel();
      if (this.opts.enabled()) await this.run();
    }

    /** The Save button: save now, auto save on or off. */
    async saveNow(): Promise<void> {
      this.cancel();
      await this.run();
    }

    /** Stops a waiting save (the screen closed without ending the session). */
    dispose(): void {
      this.cancel();
    }

    private cancel(): void {
      if (this.timer !== null) clearTimeout(this.timer);
      this.timer = null;
    }

    private async run(): Promise<void> {
      this.lastSave = Date.now();
      try {
        await this.opts.save();
      } catch (e) {
        this.opts.onError(e);
      }
    }
  }
  ```

  Add to the end of `src/progress/index.ts`:

  ```ts
  export { AUTO_SAVE_EVERY_MS, AutoSaver } from './autosave';
  ```

- [ ] **Step 4: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC`, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests.
- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  feat(progress): 🤖 auto save at most every 5 minutes and at a session's end

  AutoSaver decides when a session's progress is saved: at the 5-minute mark after the last
  save while reviewing, at the session's end when auto save is on, and at once on Save; a failed save
  is reported and the reviews wait for the next (S23).

  New tests failed first with: Error: Cannot find module './autosave' imported from
  src/progress/save.test.ts

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 11
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add src/progress/autosave.ts src/progress/save.test.ts src/progress/index.ts`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [ ] **Step 6: Review, look forward, close.**

  Tier 2: Matt Pocock's `code-review` from `TASK_BASE`, its two axes in two subagents, given this task, its scenario rows and the spec; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Say at dispatch: "Tier 2; two-axis code-review."

  Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Grep the docs for every name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.

  Forward: Task 13 wires `AutoSaver` to the Review screen; check its listing.

  Docs: none beyond `docs/architecture.md`'s `src/progress` block gaining `AutoSaver`.

  Close, in its own commit: tick this task's boxes, set **Now** to the next task, add any "Built differently" note and "Ruling:" lines, put deferred findings on the phase-end list, fill this task's scenarios in the spec's Phase and task column and set their status to `built`. The message:

  ```text
  docs(plan): 🤖 close Task 11: Auto save

  Drift: <how the build departed from the plan, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 2
  Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 11
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then the ledger line `Task 11: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) in `.superpowers/sdd/2026-11-30-flashcards-phase-2/progress.md`. CI: the task is closed once a run on its closing commit, or a later one on the branch, is green; a red run reopens it (`docs(plan): 🤖 reopen Task 11: CI red`).

***

### Task 12: Review's queue

**Tier:** 2 · **Scenarios:** S20

Listing run: 2026-11-30, in a scratch build of Phase 1's listings as its plan writer ran them that day (all green there: 190 unit tests, 11 browser tests), with every Phase 2 task applied (313 of 313 unit tests, again under `TZ=UTC`; 14 of 14 browser tests): `review.test.ts` 8 of 8, under `TZ=UTC` too; `tsc --noEmit` and ESLint clean. Run again at Phase 2's start against Phase 1 as merged (consumes code from Phase 1).

**Files:**
- Create: `src/study/review.ts`
- Modify: `src/study/index.ts`
- Test: `src/study/review.test.ts`

**Interfaces:**
- Consumes: Phase 1's `cardKey`, `validateDeck`, `formatDirection` (`src/format`), `requeueAgain`,
  `StudyItem`, `Grade`, `LoadedDeck`, `Settings`, `DEFAULT_SETTINGS`; Task 7's `replay`,
  `applyReview`, `promptOf`, `stateKey`, `ScheduleState`; Task 6's `LogEvent`, `ReviewEvent`.
- Produces:
  `buildReview(decks: LoadedDeck[], logs: Map<string, LogEvent[]>, now: Date, s: Settings): StudyItem[]`
  as `docs/architecture.md` gives it: every direction due before tomorrow (local midnight), soonest
  first; then new directions up to `s.newPerDay` less the directions first reviewed today; new
  ones each deck's first direction first (decks in the order given, cards in deck order), then
  each second direction, so a card's two directions aren't both new on one day while other cards
  are new; flagged decks left out. **Added:** `reviewEvent(item: StudyItem, grade: Grade, now: Date, typed?: Record<string, string>): ReviewEvent`
  (the direction in full, typed answers as `Side: answer; …`);
  `afterGrade(queue: StudyItem[], index: number, prev: ScheduleState | undefined, e: ReviewEvent, retention: number): { state: ScheduleState; queue: StudyItem[] }`
  (an item due again today, after Again or a learning step, comes back three cards later, as
  Practice's Again does); `startOfDay(now: Date): Date`, `startOfNextDay(now: Date): Date`.

"Today" is the device's local day; the log's times are UTC. The tests build their dates with local
constructors (`new Date(2026, 11, 1, 9)`), so they hold under `TZ=UTC` and any other zone.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [ ] **Step 1: Write the failing test,** `src/study/review.test.ts`:

  ```ts
  import { describe, expect, it } from 'vitest';
  import type { Deck } from '../format';
  import { replay, stateKey } from '../progress/replay';
  import type { LogEvent } from '../progress/types';
  import { DEFAULT_SETTINGS, type LoadedDeck } from '../store';
  import { afterGrade, buildReview, reviewEvent } from './review';
  import type { Grade, StudyItem } from './types';

  const settings = { ...DEFAULT_SETTINGS, newPerDay: 20 };
  const keys = Array.from({ length: 30 }, (_, i) => `w${String(i + 1).padStart(2, '0')}`);

  function vocab(id: string, words: string[]): LoadedDeck {
    const deck: Deck = {
      format: 'table',
      settings: {
        deck: id, sides: ['Hanzi', 'English'], key: 'Hanzi',
        directions: [{ prompt: 'Hanzi', reveal: ['English'] }, { prompt: 'English', reveal: ['Hanzi'] }],
      },
      cards: words.map((w) => ({ values: { Hanzi: w, English: `${w}-en` }, tags: [] })),
    };
    return { id, repo: null, path: `${id}.txt`, url: `https://example.test/${id}.txt`, sha: null, deck, fetchedAt: '2026-11-30T00:00:00.000Z' };
  }
  const at = (day: number, hour = 9): string => new Date(2026, 11, day, hour).toISOString();
  const review = (time: string, key: string, direction: string, grade: Grade = 'good'): LogEvent => ({ time, key, event: 'review', direction, grade });
  const ids = (items: StudyItem[]): string[] => items.map((i) => `${i.key}/${i.prompt}`);

  describe('Review\'s queue (S20)', () => {
    const deck = vocab('hsk', keys);

    it('a first session: new directions up to 20, direction by direction', () => {
      const queue = buildReview([deck], new Map(), new Date(2026, 11, 1, 9), settings);
      expect(queue).toHaveLength(20);
      expect(ids(queue)).toEqual(keys.slice(0, 20).map((k) => `${k}/Hanzi`));
      expect(queue[0]).toEqual({ deckId: 'hsk', key: 'w01', prompt: 'Hanzi', reveal: ['English'] });
    });

    it('due directions first, soonest first, then new up to 20; each direction on its own', () => {
      const log = [
        review(at(1), 'w01', 'Hanzi>English', 'easy'),
        review(at(1), 'w02', 'Hanzi>English', 'good'),
        review(at(1), 'w03', 'Hanzi>English', 'good'),
      ];
      const now = new Date(2027, 2, 1, 9);
      const states = replay(log, now, settings.retention);
      const queue = buildReview([deck], new Map([['hsk', log]]), now, settings);
      expect(ids(queue.slice(0, 3)).sort()).toEqual(['w01/Hanzi', 'w02/Hanzi', 'w03/Hanzi']);
      const dues = queue.slice(0, 3).map((i) => states.get(stateKey(i.key, i.prompt))?.due.getTime() ?? 0);
      expect(dues).toEqual([...dues].sort((a, b) => a - b));
      expect(ids(queue.slice(3))).toEqual(keys.slice(3, 23).map((k) => `${k}/Hanzi`));
      expect(queue).toHaveLength(23);
    });

    it('leaves out directions not due until after today', () => {
      const log = [review(at(1), 'w01', 'Hanzi>English', 'easy')];
      const queue = buildReview([deck], new Map([['hsk', log]]), new Date(2026, 11, 2, 9), settings);
      expect(ids(queue)).toEqual(keys.slice(1, 21).map((k) => `${k}/Hanzi`));
    });

    it('counts new directions already started today against the 20', () => {
      const log = keys.slice(0, 7).map((k) => review(at(1, 8), k, 'Hanzi>English', 'easy'));
      const queue = buildReview([deck], new Map([['hsk', log]]), new Date(2026, 11, 1, 20), settings);
      expect(queue).toHaveLength(13);
      expect(ids(queue)[0]).toBe('w08/Hanzi');
    });

    it('after every card\'s first direction is started, brings in the second', () => {
      const log = keys.map((k) => review(at(1), k, 'Hanzi>English', 'easy'));
      const queue = buildReview([deck], new Map([['hsk', log]]), new Date(2026, 11, 2, 9), settings);
      expect(ids(queue)).toEqual(keys.slice(0, 20).map((k) => `${k}/English`));
    });

    it('spans the ticked decks, and leaves out a flagged deck', () => {
      const other = vocab('other', ['x1', 'x2']);
      const flagged = vocab('flagged', ['y', 'y']);
      const queue = buildReview([vocab('small', ['a']), other, flagged], new Map(), new Date(2026, 11, 1, 9), settings);
      expect(ids(queue)).toEqual(['a/Hanzi', 'x1/Hanzi', 'x2/Hanzi', 'a/English', 'x1/English', 'x2/English']);
    });
  });

  describe('grading in Review', () => {
    const item: StudyItem = { deckId: 'hsk', key: '茶', prompt: 'English', reveal: ['Hanzi', 'Pinyin'] };

    it('writes the direction in full, and the typed answers if any', () => {
      const now = new Date('2026-12-01T09:30:00.000Z');
      expect(reviewEvent(item, 'good', now)).toEqual({ time: '2026-12-01T09:30:00.000Z', key: '茶', event: 'review', direction: 'English>Hanzi,Pinyin', grade: 'good' });
      expect(reviewEvent(item, 'hard', now, { Pinyin: ' cha4 ', Hanzi: '' }).typed).toBe('Pinyin: cha4');
    });

    it('shows a card graded Again three cards later, and a card graded Easy not again today', () => {
      const queue: StudyItem[] = ['a', 'b', 'c', 'd', 'e'].map((key) => ({ ...item, key }));
      const again = afterGrade(queue, 0, undefined, reviewEvent(queue[0] as StudyItem, 'again', new Date(2026, 11, 1, 9)), 0.9);
      expect(again.queue.map((i) => i.key)).toEqual(['a', 'b', 'c', 'd', 'a', 'e']);
      expect(again.state.card.reps).toBe(1);
      const easy = afterGrade(queue, 0, undefined, reviewEvent(queue[0] as StudyItem, 'easy', new Date(2026, 11, 1, 9)), 0.9);
      expect(easy.queue).toBe(queue);
    });
  });
  ```

- [ ] **Step 2: Run it; watch it fail.** `make test ARGS=src/study/review.test.ts`. Expected: FAIL,
  `Error: Cannot find module './review' imported from …/src/study/review.test.ts`.
- [ ] **Step 3: Write the code.** `src/study/review.ts`:

  ```ts
  import { cardKey, formatDirection, validateDeck } from '../format';
  import { applyReview, promptOf, replay, stateKey, type ScheduleState } from '../progress/replay';
  import type { LogEvent, ReviewEvent } from '../progress/types';
  import type { LoadedDeck, Settings } from '../store';
  import { requeueAgain } from './practice';
  import type { Grade, StudyItem } from './types';

  /** Local midnight at the start of `now`'s day, and of the next. Review's "today" is the local day. */
  export function startOfDay(now: Date): Date {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }
  export function startOfNextDay(now: Date): Date {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  }

  /**
   * Review's queue across the ticked decks (spec, Studying and progress): every direction due before
   * tomorrow, soonest first; then new directions, up to `newPerDay` less those first reviewed today.
   * A direction is (card key, prompt side), scheduled on its own. New ones come each deck's first
   * direction first (decks in the order given, cards in deck order), then each second direction, so
   * a card's two directions aren't both new on one day while other cards are new. Flagged decks are
   * left out.
   */
  export function buildReview(decks: LoadedDeck[], logs: Map<string, LogEvent[]>, now: Date, s: Settings): StudyItem[] {
    const tomorrow = startOfNextDay(now).getTime();
    const today = startOfDay(now).toISOString();
    const due: { item: StudyItem; at: number; order: number }[] = [];
    const fresh: { item: StudyItem; rank: number; order: number }[] = [];
    let newToday = 0;
    for (const loaded of decks) {
      if (validateDeck(loaded.deck).length > 0) continue;
      const states = replay(logs.get(loaded.id) ?? [], now, s.retention);
      for (const state of states.values()) if (state.firstReview >= today) newToday += 1;
      loaded.deck.settings.directions.forEach((direction, rank) => {
        for (const card of loaded.deck.cards) {
          const key = cardKey(loaded.deck, card);
          const item: StudyItem = { deckId: loaded.id, key, prompt: direction.prompt, reveal: direction.reveal };
          const state = states.get(stateKey(key, direction.prompt));
          if (state === undefined) fresh.push({ item, rank, order: fresh.length });
          else if (state.due.getTime() < tomorrow) due.push({ item, at: state.due.getTime(), order: due.length });
        }
      });
    }
    due.sort((a, b) => a.at - b.at || a.order - b.order);
    fresh.sort((a, b) => a.rank - b.rank || a.order - b.order);
    return [...due, ...fresh.slice(0, Math.max(0, s.newPerDay - newToday))].map((x) => x.item);
  }

  /** The log line for a graded review: the direction in full, the typed answers if any. */
  export function reviewEvent(item: StudyItem, grade: Grade, now: Date, typed?: Record<string, string>): ReviewEvent {
    const answers = Object.entries(typed ?? {})
      .filter(([, value]) => value.trim() !== '')
      .map(([side, value]) => `${side}: ${value.trim()}`)
      .join('; ');
    const event: ReviewEvent = {
      time: now.toISOString(), key: item.key, event: 'review',
      direction: formatDirection({ prompt: item.prompt, reveal: item.reveal }), grade,
    };
    return answers === '' ? event : { ...event, typed: answers };
  }

  /**
   * A graded review's effect on the session: the direction's new schedule, and the queue with the
   * item shown again three cards later when it is due again today (Again, or a learning step).
   */
  export function afterGrade(
    queue: StudyItem[],
    index: number,
    prev: ScheduleState | undefined,
    e: ReviewEvent,
    retention: number,
  ): { state: ScheduleState; queue: StudyItem[] } {
    const state = applyReview(prev, e.key, promptOf(e.direction), e.grade, e.time, retention);
    const again = state.due.getTime() < startOfNextDay(new Date(e.time)).getTime();
    return { state, queue: again ? requeueAgain(queue, index) : queue };
  }
  ```

  Add to the end of `src/study/index.ts`:

  ```ts
  export { afterGrade, buildReview, reviewEvent, startOfDay, startOfNextDay } from './review';
  ```

- [ ] **Step 4: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC`, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests.
- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  feat(study): 🤖 build Review's queue: due directions first, then new up to the day's limit

  buildReview lists the directions due today across the ticked decks, soonest first, then new
  directions up to new-cards-a-day less those started today; each direction, a card's key and its
  prompt side, is scheduled on its own by FSRS (S20). A graded review becomes one log event, and an
  item due again today comes back three cards later.

  New test failed first with: Error: Cannot find module './review' imported from
  src/study/review.test.ts

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 12
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add src/study/review.ts src/study/review.test.ts src/study/index.ts`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [ ] **Step 6: Review, look forward, close.**

  Tier 2: Matt Pocock's `code-review` from `TASK_BASE`, its two axes in two subagents, given this task, its scenario rows and the spec; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Say at dispatch: "Tier 2; two-axis code-review."

  Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Grep the docs for every name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.

  Forward: Task 13 consumes `buildReview`, `reviewEvent`, `afterGrade`; Phase 6's "N cards due" reminder can count `buildReview(...)`'s due part. Check Phase 6's listing names it.

  Docs: `docs/architecture.md`'s `src/study` block: add `reviewEvent`, `afterGrade`, `startOfDay`, `startOfNextDay`.

  Close, in its own commit: tick this task's boxes, set **Now** to the next task, add any "Built differently" note and "Ruling:" lines, put deferred findings on the phase-end list, fill this task's scenarios in the spec's Phase and task column and set their status to `built`. The message:

  ```text
  docs(plan): 🤖 close Task 12: Review's queue

  Drift: <how the build departed from the plan, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 2
  Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 12
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then the ledger line `Task 12: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) in `.superpowers/sdd/2026-11-30-flashcards-phase-2/progress.md`. CI: the task is closed once a run on its closing commit, or a later one on the branch, is green; a red run reopens it (`docs(plan): 🤖 reopen Task 12: CI red`).

***

### Task 13: Review on the Study page, with the save bar

**Tier:** 2 · **Scenarios:** S20 (on screen), S21 and S23 (in the browser), S26

Listing run: 2026-11-30, in a scratch build of Phase 1's listings as its plan writer ran them that day (all green there: 190 unit tests, 11 browser tests), with every Phase 2 task applied (313 of 313 unit tests, again under `TZ=UTC`; 14 of 14 browser tests): `Review.test.tsx` 5 of 5, Phase 1's `StudyPage.test.tsx` 5 of 5 with Practice unchanged; in Chromium, `e2e/review.spec.ts` 1 of 1; `tsc --noEmit` and ESLint clean. Run again at Phase 2's start against Phase 1 as merged (consumes code from Phase 1).

Agent's call, to log as a ruling at close: Study still opens on Practice, as in Phase 1, so its
specs, the Guide's "Study this" and offline study behave as before. Review is the first of two
links at the top (`#/study?mode=review`). If Dan would rather land on Review, it is a one-line
change.

**Files:**
- Create: `src/ui/study/useReview.ts` (the session: queue, grades kept at once, saving),
  `src/ui/study/ReviewSession.tsx` (the screen and the save bar), `e2e/review.spec.ts`
- Modify: `src/ui/study/StudyPage.tsx` (the Review / Practice switch), `src/ui/study/PracticeSettings.tsx`
  (Review hides start side, sides in play and order)
- Test: `src/ui/study/Review.test.tsx`

**Interfaces:**
- Consumes: Task 12's `buildReview`, `reviewEvent`, `afterGrade`; Task 9's `refreshLogs`,
  `loadReviewLogs`, `progressOf`; Task 10's `saveProgress`; Task 11's `AutoSaver`; Task 8's
  `addUnsaved`; Task 7's `replay`, `stateKey`; Phase 1's `CardView`, `typeable`, `StudyChoices`,
  `errorMessage`.
- Produces: `useReview(decks, settings)` returning `{ review, save, item, grade, reveal, saveNow }`;
  `<ReviewSession decks choices settings />`; the "Study mode" navigation with links "Review" and
  "Practice"; the region "Saving progress" (status "N reviews not saved yet", "All reviews saved.",
  "Saving…", or the error; the device-only note; the Save button); the texts "Card N · M left",
  "Review done", "Nothing to review today". `PracticeSettings` gains `mode?: 'practice' | 'review'`.

Each grade goes to `addUnsaved` at once, so closing the tab loses nothing (the spec's "Phones
clearing web storage" risk: the save bar shows the unsaved count). Leaving Review ends the session,
which saves when auto save is on.

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [ ] **Step 1: Write the failing tests.** `src/ui/study/Review.test.tsx`:

  ```tsx
  import { act, render, screen, waitFor, within } from '@testing-library/react';
  import userEvent from '@testing-library/user-event';
  import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
  import { parseDeck } from '../../format';
  import { signIn, signOut } from '../../github';
  import { listUnsaved, putDeck, resetDb, type LoadedDeck } from '../../store';
  import { FakeGitHub, fakeToken } from '../../test/fake-github';
  import { App } from '../App';

  const TEXT = '#deck:Words\n#columns:English|Hanzi\n#key:Hanzi\ntea|茶\nhello|你好\n';
  const token = fakeToken();

  function loaded(id: string, repo: LoadedDeck['repo']): LoadedDeck {
    const result = parseDeck(TEXT, 'words.txt');
    if (!result.ok) throw new Error(result.errors[0].message);
    return { id, repo, path: 'words.txt', url: 'https://example.org/words.txt', sha: null, deck: result.deck, fetchedAt: '2026-11-30T00:00:00Z' };
  }
  const local = loaded('local:words.txt', null);
  const own = loaded('deck-owner/decks@main:words.txt', { owner: 'deck-owner', repo: 'decks', branch: 'main' });

  let github: FakeGitHub;
  beforeEach(async () => {
    await resetDb();
    github = new FakeGitHub({ login: 'deck-owner', token, repos: [{ owner: 'deck-owner', repo: 'decks', branch: 'main', files: [{ path: 'words.txt', text: TEXT }] }] });
    vi.stubGlobal('fetch', github.fetch);
  });
  afterEach(() => signOut());

  const press = async (key: string) => {
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key }));
    });
  };
  const saving = () => screen.getByRole('region', { name: 'Saving progress' });

  describe('Review (S20, S21, S23)', () => {
    it('reviews new cards, keeps each grade on the device at once, and says the progress stays here', async () => {
      await putDeck(local);
      window.location.hash = '#/study?mode=review';
      render(<App />);
      expect(await screen.findByText('Card 1 · 2 left')).toBeTruthy();
      expect(within(saving()).getByText(/Progress for 1 deck stays on this device/)).toBeTruthy();
      await press('3');
      await waitFor(async () => expect(await listUnsaved(local.id)).toHaveLength(1));
      const [event] = await listUnsaved(local.id);
      expect(event).toMatchObject({ key: '茶', event: 'review', direction: 'English>Hanzi', grade: 'good' });
      await press('4');
      expect(await screen.findByText('Review done')).toBeTruthy();
      expect(github.commits).toEqual([]);
    });

    it('the next session has nothing due today', async () => {
      await putDeck(local);
      window.location.hash = '#/study?mode=review';
      const first = render(<App />);
      await screen.findByText('Card 1 · 2 left');
      await press('3');
      await press('4');
      await screen.findByText('Review done');
      await waitFor(async () => expect(await listUnsaved(local.id)).toHaveLength(2));
      first.unmount();
      render(<App />);
      expect(await screen.findByText('Nothing to review today')).toBeTruthy();
    });

    it('signed in, counts what isn\'t saved, and Save commits it beside the deck', async () => {
      await putDeck(own);
      await signIn('deck-owner', token);
      window.location.hash = '#/study?mode=review';
      render(<App />);
      await screen.findByText('Card 1 · 2 left');
      await press('1');
      expect(await within(saving()).findByText('1 review not saved yet')).toBeTruthy();
      await userEvent.click(within(saving()).getByRole('button', { name: 'Save' }));
      expect(await within(saving()).findByText('All reviews saved.')).toBeTruthy();
      expect(github.commits.map((c) => c.message)).toEqual(['flashcards: 1 review of words']);
      expect(github.file('deck-owner', 'decks', 'words.reviews.tsv')).toMatch(/^\d{4}-\d\d-\d\dT[\d:.]+Z\t茶\treview\tEnglish>Hanzi\tagain\n$/);
    });

    it('auto saves at the session\'s end', async () => {
      await putDeck(own);
      await signIn('deck-owner', token);
      window.location.hash = '#/study?mode=review';
      render(<App />);
      await screen.findByText('Card 1 · 2 left');
      await press('3');
      await press('3');
      await screen.findByText('Review done');
      await waitFor(() => expect(github.commits).toHaveLength(1));
      expect(github.commits[0]?.message).toBe('flashcards: 2 reviews of words');
    });
  });

  describe('Practice writes nothing (S26)', () => {
    it('grades every card with every grade, and nothing reaches the log, the device or GitHub', async () => {
      await putDeck(own);
      await signIn('deck-owner', token);
      const calls = github.calls.length;
      window.location.hash = '#/study';
      render(<App />);
      await screen.findByText('Study settings');
      for (const key of ['1', '2', '3', '4', '3', '3']) await press(key);
      expect(await listUnsaved(own.id)).toEqual([]);
      expect(github.calls.slice(calls)).toEqual([]);
      expect(github.commits).toEqual([]);
    });
  });
  ```

  `e2e/review.spec.ts`:

  ```ts
  // Review in the browser: Practice first writes nothing (S26); then Review grades two new cards with
  // the keys, and Save commits one line per review to the log beside the deck (S21, S23). GitHub is
  // faked; the service worker is off so routing sees every request.
  import { expect, test } from '@playwright/test';
  import { parseLog } from '../src/progress/log';
  import { fakeGitHub, fakeToken, signInAs } from './fake-github';

  test.use({ serviceWorkers: 'block' });

  const DECK = '#deck:Words\n#columns:English|Hanzi\n#key:Hanzi\ntea|茶\nhello|你好\n';

  test('S21, S23, S26: Practice writes nothing; Review saves one line per review beside the deck', async ({ page }) => {
    const token = fakeToken();
    const github = await fakeGitHub(page, [{ owner: 'deck-owner', repo: 'decks', branch: 'main', files: [{ path: 'hsk/words.txt', text: DECK }] }], { login: 'deck-owner', token });
    await signInAs(page, 'deck-owner', token);
    await page.getByLabel('Repo').fill('deck-owner/decks');
    await page.getByRole('button', { name: 'Add' }).click();
    const words = page.getByRole('article', { name: 'deck-owner/decks decks' }).getByRole('link', { name: 'Words', exact: true });
    await expect(words).toBeVisible();

    // Practice: every grade, and nothing is written anywhere.
    await words.click();
    await expect(page.getByRole('article', { name: 'Card from Words' })).toBeVisible();
    for (const key of ['1', '4', '3', '2']) await page.keyboard.press(key);
    const unsaved = await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const open = indexedDB.open('flashcards');
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error ?? new Error('open failed'));
      });
      const count = await new Promise<number>((resolve) => {
        const request = db.transaction('unsaved').objectStore('unsaved').count();
        request.onsuccess = () => resolve(request.result);
      });
      db.close();
      return count;
    });
    expect(unsaved).toBe(0);
    expect(github.commits).toEqual([]);

    // Review: two new cards, graded with the keys, then Save.
    await page.getByRole('navigation', { name: 'Study mode' }).getByRole('link', { name: 'Review' }).click();
    await expect(page.getByText('Card 1 · 2 left')).toBeVisible();
    await page.keyboard.press('Space');
    await page.keyboard.press('3');
    await expect(page.getByText('1 review not saved yet')).toBeVisible();
    await page.keyboard.press('1');
    await page.keyboard.press('4');
    await page.keyboard.press('4');
    await expect(page.getByText('Review done')).toBeVisible();
    await expect(page.getByText('All reviews saved.')).toBeVisible();

    expect(github.commits.map((commit) => commit.message)).toEqual(['flashcards: 3 reviews of hsk/words']);
    const log = parseLog(github.file('deck-owner', 'decks', 'hsk/words.reviews.tsv') ?? '');
    expect(log.map((e) => (e.event === 'review' ? `${e.key} ${e.direction} ${e.grade}` : ''))).toEqual([
      '茶 English>Hanzi good',
      '你好 English>Hanzi again',
      '你好 English>Hanzi easy',
    ]);
  });
  ```

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS=src/ui/study/Review.test.tsx`.
  Expected: FAIL, `Unable to find an accessible element with the role "region" and name "Saving
  progress"` (the address still shows Practice, whose counter reads the same). The S26 test
  passes already: it pins Practice. `make e2e ARGS=e2e/review.spec.ts`: FAIL at the "Study mode"
  link.
- [ ] **Step 3: Write the code.** `src/ui/study/useReview.ts`:

  ```ts
  // A Review session: the queue from the ticked decks' logs, each grade kept on the device at once
  // (so closing the tab loses nothing), and saving: at most every 5 minutes and at the session's end
  // when auto save is on, and whenever Save is pressed. Leaving Review ends the session.
  import { useEffect, useRef, useState } from 'react';
  import { AutoSaver, loadReviewLogs, progressOf, refreshLogs, replay, saveProgress, stateKey, type ScheduleState } from '../../progress';
  import { addUnsaved, type LoadedDeck, type Settings } from '../../store';
  import { afterGrade, buildReview, reviewEvent, type Grade, type StudyItem } from '../../study';
  import { errorMessage } from '../library/messages';

  export interface ReviewState {
    loading: boolean;
    queue: StudyItem[];
    index: number;
    /** How many of the item's reveal sides are showing. */
    revealed: number;
    /** Reviews graded this session. */
    graded: number;
  }

  export interface SaveState {
    /** Graded reviews waiting to be committed, in decks whose log is committed to GitHub. */
    unsaved: number;
    /** Ticked decks whose progress stays on this device. */
    deviceOnly: number;
    saving: boolean;
    /** What the last save came to: "All reviews saved.", or why it failed. */
    message: string | null;
  }

  async function countProgress(decks: LoadedDeck[]): Promise<Pick<SaveState, 'unsaved' | 'deviceOnly'>> {
    let unsaved = 0;
    let deviceOnly = 0;
    for (const deck of decks) {
      const progress = await progressOf(deck);
      if (progress.committed) unsaved += progress.unsavedReviews;
      else deviceOnly += 1;
    }
    return { unsaved, deviceOnly };
  }

  export function useReview(decks: LoadedDeck[], settings: Settings) {
    // The decks and settings the session started with: a change starts a new session (a new key).
    const [session] = useState(() => ({ decks, settings }));
    const [review, setReview] = useState<ReviewState>({ loading: true, queue: [], index: 0, revealed: 0, graded: 0 });
    const [save, setSave] = useState<SaveState>({ unsaved: 0, deviceOnly: 0, saving: false, message: null });
    const schedules = useRef(new Map<string, Map<string, ScheduleState>>());
    const saver = useRef<AutoSaver | null>(null);

    useEffect(() => {
      let live = true;
      const saveAll = async () => {
        setSave((current) => ({ ...current, saving: true }));
        const failures: string[] = [];
        for (const deck of session.decks) {
          try {
            await saveProgress(deck);
          } catch (error) {
            failures.push(errorMessage(error));
          }
        }
        const counts = await countProgress(session.decks);
        if (!live) return;
        const message = failures.length > 0 ? failures.join(' ') : counts.unsaved === 0 ? 'All reviews saved.' : null;
        setSave({ ...counts, saving: false, message });
      };
      const auto = new AutoSaver({ save: saveAll, enabled: () => session.settings.autoSave, onError: () => undefined });
      saver.current = auto;
      void (async () => {
        await refreshLogs(session.decks);
        const logs = await loadReviewLogs(session.decks);
        const now = new Date();
        for (const deck of session.decks) schedules.current.set(deck.id, replay(logs.get(deck.id) ?? [], now, session.settings.retention));
        const queue = buildReview(session.decks, logs, now, session.settings);
        const counts = await countProgress(session.decks);
        if (!live) return;
        setReview({ loading: false, queue, index: 0, revealed: 0, graded: 0 });
        setSave((current) => ({ ...current, ...counts }));
      })();
      return () => {
        live = false;
        void auto.end();
      };
    }, [session]);

    const grade = (g: Grade, typed?: Record<string, string>) => {
      const item = review.queue[review.index];
      if (!item) return;
      const event = reviewEvent(item, g, new Date(), typed);
      const deckStates = schedules.current.get(item.deckId) ?? new Map<string, ScheduleState>();
      const id = stateKey(item.key, item.prompt);
      const { state, queue } = afterGrade(review.queue, review.index, deckStates.get(id), event, session.settings.retention);
      deckStates.set(id, state);
      schedules.current.set(item.deckId, deckStates);
      const finished = review.index + 1 >= queue.length;
      setReview({ ...review, queue, index: review.index + 1, revealed: 0, graded: review.graded + 1 });
      void addUnsaved(item.deckId, event).then(async () => {
        const counts = await countProgress(session.decks);
        setSave((current) => ({ ...current, ...counts, message: null }));
        if (finished) await saver.current?.end();
        else saver.current?.reviewed();
      });
    };

    const reveal = (all: boolean) => {
      const item = review.queue[review.index];
      if (!item) return;
      setReview({ ...review, revealed: all ? item.reveal.length : Math.min(review.revealed + 1, item.reveal.length) });
    };

    return {
      review,
      save,
      item: review.queue[review.index] as StudyItem | undefined,
      grade,
      reveal,
      saveNow: () => void saver.current?.saveNow(),
    };
  }
  ```

  `src/ui/study/ReviewSession.tsx`:

  ```tsx
  // Review: the cards due today across the ticked decks, then new ones up to the daily limit, each
  // direction scheduled on its own by FSRS. Below the card, how many reviews aren't saved yet, and Save.
  import { useEffect, useState } from 'react';
  import type { LoadedDeck, Settings } from '../../store';
  import { typeable, type Grade } from '../../study';
  import { CardView } from './CardView';
  import type { StudyChoices } from './PracticeSettings';
  import { useReview, type SaveState } from './useReview';

  const KEYS: Record<string, Grade> = { '1': 'again', '2': 'hard', '3': 'good', '4': 'easy' };

  function SaveBar({ save, onSave }: { save: SaveState; onSave(): void }) {
    const waiting = save.unsaved === 1 ? '1 review not saved yet' : `${save.unsaved} reviews not saved yet`;
    return (
      <div className="savebar" role="region" aria-label="Saving progress">
        <span role="status">{save.saving ? 'Saving…' : save.message ?? waiting}</span>
        {save.deviceOnly > 0 && (
          <span className="note">{`Progress for ${save.deviceOnly === 1 ? '1 deck stays' : `${save.deviceOnly} decks stays`} on this device: sign in with write access to save it to GitHub, or export it from the Library.`}</span>
        )}
        <button type="button" className="btn small" disabled={save.saving} onClick={onSave}>Save</button>
      </div>
    );
  }

  export function ReviewSession({ decks, choices, settings }: { decks: LoadedDeck[]; choices: StudyChoices; settings: Settings }) {
    const { review, save, item, grade, reveal, saveNow } = useReview(decks, settings);
    const [interacted, setInteracted] = useState(false);
    const deck = item && decks.find((loaded) => loaded.id === item.deckId);
    const card = deck?.deck.cards.find((candidate) => candidate.values[deck.deck.settings.key] === item?.key);
    const typedSides = item && card ? item.reveal.filter((side) => choices.typed.includes(side) && typeable(card.values[side] ?? '')) : [];

    const doReveal = (all: boolean) => {
      setInteracted(true);
      reveal(all || choices.reveal === 'all');
    };
    const doGrade = (g: Grade, typed?: Record<string, string>) => {
      setInteracted(true);
      grade(g, typed);
    };

    // Keys: Space or Enter shows the next side; 1 to 4 grade. Not while typing in a field.
    useEffect(() => {
      const onKey = (event: KeyboardEvent) => {
        const target = event.target instanceof Element ? event.target : null;
        if (target?.closest('input, select, textarea, summary') || event.metaKey || event.ctrlKey || event.altKey) return;
        if (event.key === ' ' || event.key === 'Enter') {
          if (target?.closest('button, a')) return;
          event.preventDefault();
          if (typedSides.length === 0) doReveal(false);
        } else if (KEYS[event.key]) {
          doGrade(KEYS[event.key]);
        }
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    });

    if (review.loading) return <p className="note">Working out today's review…</p>;
    if (review.queue.length === 0) {
      return (
        <div className="stage">
          <div className="card done">
            <h2>Nothing to review today</h2>
            <p className="note">No card in the ticked decks is due, and today's new cards are done. Practice studies any card without changing the schedule.</p>
          </div>
          <SaveBar save={save} onSave={saveNow} />
        </div>
      );
    }
    const remaining = Math.max(0, review.queue.length - review.index);
    return (
      <div className="stage">
        <div className="progress">
          <span>{item ? `Card ${review.index + 1} · ${remaining} left` : 'Done'}</span>
          <span>{`${review.graded} reviewed`}</span>
        </div>
        <div className="meter" aria-hidden="true">
          <i style={{ width: `${(100 * review.index) / review.queue.length}%` }} />
        </div>
        {item && deck && card ? (
          <CardView
            key={review.index}
            item={item}
            deck={deck}
            card={card}
            revealed={review.revealed}
            typedSides={typedSides}
            autoplay={settings.autoplay && interacted}
            allowOnlineVoices={settings.allowOnlineVoices}
            again={false}
            onReveal={doReveal}
            onGrade={doGrade}
          />
        ) : (
          <div className="card done">
            <h2>Review done</h2>
            <p>{`${review.graded} ${review.graded === 1 ? 'review' : 'reviews'} this session.`}</p>
          </div>
        )}
        <SaveBar save={save} onSave={saveNow} />
      </div>
    );
  }
  ```

  In `src/ui/study/StudyPage.tsx`, replace

  ```tsx
  import { PracticeSettings, type StudyChoices } from './PracticeSettings';
  ```

  with

  ```tsx
  import { PracticeSettings, type StudyChoices } from './PracticeSettings';
  import { ReviewSession } from './ReviewSession';
  ```

  then

  ```tsx
  export function StudyPage() {
  ```

  with

  ```tsx
  /** Review or Practice: two links that keep the rest of the address (a ticked deck). */
  function ModeSwitch({ mode, params }: { mode: 'review' | 'practice'; params: URLSearchParams }) {
    const to = (target: 'review' | 'practice') => {
      const next = new URLSearchParams(params);
      if (target === 'review') next.set('mode', 'review');
      else next.delete('mode');
      const query = next.toString();
      return href(`/study${query ? `?${query}` : ''}`);
    };
    return (
      <nav className="modes" aria-label="Study mode">
        <a href={to('review')} aria-current={mode === 'review' ? 'page' : undefined}>Review</a>
        <a href={to('practice')} aria-current={mode === 'practice' ? 'page' : undefined}>Practice</a>
      </nav>
    );
  }

  export function StudyPage() {
  ```

  then

  ```tsx
    const only = params.get('deck');
  ```

  with

  ```tsx
    const only = params.get('deck');
    const mode = params.get('mode') === 'review' ? 'review' : 'practice';
  ```

  and

  ```tsx
    const sessionKey = JSON.stringify([full, round, ticked.map((loaded) => `${loaded.id}@${loaded.sha ?? loaded.fetchedAt}`)]);
    return (
      <section className="study">
        <h2 className="visually-hidden">Practice</h2>
        <PracticeSettings decks={decks} choices={full} onChange={(next) => setChoices(next)} onRestart={() => setRound(round + 1)} />
        <PracticeSession key={sessionKey} decks={ticked} choices={full} autoplay={settings.autoplay} allowOnlineVoices={settings.allowOnlineVoices} />
      </section>
    );
  ```

  with

  ```tsx
    const sessionKey = JSON.stringify([mode, full, round, ticked.map((loaded) => `${loaded.id}@${loaded.sha ?? loaded.fetchedAt}`), mode === 'review' ? settings : null]);
    return (
      <section className="study">
        <h2 className="visually-hidden">{mode === 'review' ? 'Review' : 'Practice'}</h2>
        <ModeSwitch mode={mode} params={params} />
        <PracticeSettings mode={mode} decks={decks} choices={full} onChange={(next) => setChoices(next)} onRestart={() => setRound(round + 1)} />
        {mode === 'review' ? (
          <ReviewSession key={sessionKey} decks={ticked} choices={full} settings={settings} />
        ) : (
          <PracticeSession key={sessionKey} decks={ticked} choices={full} autoplay={settings.autoplay} allowOnlineVoices={settings.allowOnlineVoices} />
        )}
      </section>
    );
  ```

  In `src/ui/study/PracticeSettings.tsx`, replace

  ```tsx
  export function PracticeSettings({ decks, choices, onChange, onRestart }: { decks: LoadedDeck[]; choices: StudyChoices; onChange(next: StudyChoices): void; onRestart(): void }) {
  ```

  with

  ```tsx
  export function PracticeSettings({ mode = 'practice', decks, choices, onChange, onRestart }: { mode?: 'practice' | 'review'; decks: LoadedDeck[]; choices: StudyChoices; onChange(next: StudyChoices): void; onRestart(): void }) {
  ```

  then

  ```tsx
          <span className="sum">{`${ticked.length} ${ticked.length === 1 ? 'deck' : 'decks'} · ${startLabel} · ${choices.order === 'shuffle' ? 'shuffled' : 'in order'}`}</span>
  ```

  with

  ```tsx
          <span className="sum">{`${ticked.length} ${ticked.length === 1 ? 'deck' : 'decks'} · ${mode === 'review' ? 'due cards, then new' : `${startLabel} · ${choices.order === 'shuffle' ? 'shuffled' : 'in order'}`}`}</span>
  ```

  then

  ```tsx
          <div>
            <label className="lbl" htmlFor="start-side">Start each card from</label>
  ```

  with

  ```tsx
          {mode === 'practice' && (
          <>
          <div>
            <label className="lbl" htmlFor="start-side">Start each card from</label>
  ```

  and

  ```tsx
          <fieldset>
            <legend>Each tap shows</legend>
  ```

  with

  ```tsx
          </>
          )}
          <fieldset>
            <legend>Each tap shows</legend>
  ```

- [ ] **Step 4: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC`, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests.
- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  feat(ui): 🤖 review due and new cards, with the unsaved count and Save

  Study gains Review beside Practice: today's due directions then new ones (S20), graded with
  the buttons or keys 1 to 4, each grade kept on the device at once and written as one log line
  (S21). A save bar shows how many reviews aren't saved yet, saves on Save, at most every 5 minutes
  and at the session's end (S23), and says when a deck's progress stays on this device. A test pins
  that Practice writes nothing (S26).

  New tests failed first with: Unable to find an accessible element with the role "region" and
  name "Saving progress"

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 13
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add src/ui/study/useReview.ts src/ui/study/ReviewSession.tsx src/ui/study/Review.test.tsx src/ui/study/StudyPage.tsx src/ui/study/PracticeSettings.tsx e2e/review.spec.ts`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [ ] **Step 6: Review, look forward, close.**

  Tier 2: Matt Pocock's `code-review` from `TASK_BASE`, its two axes in two subagents, given this task, its scenario rows and the spec; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Say at dispatch: "Tier 2; two-axis code-review."

  Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Grep the docs for every name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.

  Forward: Phase 6's Android build studies through this page; Phase 5's editor may link "Review this deck" as `#/study?mode=review&deck=<id>`. Check their listings.

  Docs: the spec's S26 row: its proof is `src/ui/study/Review.test.tsx` and `e2e/review.spec.ts` (Practice's grades go through `usePractice` in `src/ui`, not `src/study/practice.ts`); log the Study-opens-on-Practice ruling.

  Close, in its own commit: tick this task's boxes, set **Now** to the next task, add any "Built differently" note and "Ruling:" lines, put deferred findings on the phase-end list, fill this task's scenarios in the spec's Phase and task column and set their status to `built`. The message:

  ```text
  docs(plan): 🤖 close Task 13: Review on the Study page, with the save bar

  Drift: <how the build departed from the plan, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 2
  Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 13
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then the ledger line `Task 13: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) in `.superpowers/sdd/2026-11-30-flashcards-phase-2/progress.md`. CI: the task is closed once a run on its closing commit, or a later one on the branch, is green; a red run reopens it (`docs(plan): 🤖 reopen Task 13: CI red`).

***

### Task 14: Review's settings, and each deck's progress in the Library

**Tier:** 2 · **Scenarios:** S25 (export and import on screen), S56 (the Library's count)

Listing run: 2026-11-30, in a scratch build of Phase 1's listings as its plan writer ran them that day (all green there: 190 unit tests, 11 browser tests), with every Phase 2 task applied (313 of 313 unit tests, again under `TZ=UTC`; 14 of 14 browser tests): `ReviewSettings.test.tsx` 1 of 1, `DeckProgress.test.tsx` 5 of 5; Phase 1's Library spec in Chromium 2 of 2; `tsc --noEmit` and ESLint clean. Run again at Phase 2's start against Phase 1 as merged (consumes code from Phase 1).

**Files:**
- Create: `src/ui/progress/DeckProgress.tsx`
- Modify: `src/ui/settings/SettingsPage.tsx` (new cards a day, target retention, auto save),
  `src/ui/library/LibraryPage.tsx` (each deck's progress line)
- Test: `src/ui/settings/ReviewSettings.test.tsx`, `src/ui/progress/DeckProgress.test.tsx`

**Interfaces:**
- Consumes: Task 9's `progressOf`, `loadReviewLogs`; Task 10's `exportProgress`, `importProgress`;
  Task 7's `unmatchedHistory`; Task 6's `logPath`; Phase 1's `Settings` (`newPerDay`, `retention`,
  `autoSave` already in it, defaults 20, 0.9, true), `useAppData`, the Library's `DeckList`.
- Produces: `<DeckProgress deck />`, a group named `Progress: <deck name>` with "Progress saved to
  GitHub", "N reviews not saved yet" or "Progress kept on this device (N reviews)"; "History for N
  cards no longer matches this deck: …"; the buttons "Export progress" (downloads
  `<deck>.reviews.tsv`) and "Import progress" (a `.tsv` file). Settings' labels "New cards a day"
  (a number, 0 to 999), "Target retention" (a range, 70 to 99, shown as a percent) and "Save
  progress automatically".

- [ ] **Step 0: Record the base:** `git rev-parse HEAD > "$(git rev-parse --git-dir)/TASK_BASE"`.
- [ ] **Step 1: Write the failing tests.** `src/ui/settings/ReviewSettings.test.tsx`:

  ```tsx
  import { fireEvent, render, screen, waitFor } from '@testing-library/react';
  import userEvent from '@testing-library/user-event';
  import { beforeEach, describe, expect, it } from 'vitest';
  import { getSettings, resetDb } from '../../store';
  import { App } from '../App';

  beforeEach(async () => {
    await resetDb();
    window.location.hash = '#/settings';
  });

  describe('Review\'s settings', () => {
    it('new cards a day, target retention and auto save, saved on this device', async () => {
      render(<App />);
      const perDay = await screen.findByLabelText('New cards a day');
      expect((perDay as HTMLInputElement).value).toBe('20');
      const retention = screen.getByLabelText('Target retention');
      expect((retention as HTMLInputElement).value).toBe('90');
      expect(screen.getByText('90%')).toBeTruthy();
      await userEvent.clear(perDay);
      await userEvent.type(perDay, '35');
      fireEvent.change(retention, { target: { value: '85' } });
      await userEvent.click(screen.getByRole('checkbox', { name: /Save progress automatically/ }));
      await waitFor(async () => expect(await getSettings()).toMatchObject({ newPerDay: 35, retention: 0.85, autoSave: false }));
      expect(screen.getByText('85%')).toBeTruthy();
    });
  });
  ```

  `src/ui/progress/DeckProgress.test.tsx`:

  ```tsx
  import { render, screen, waitFor } from '@testing-library/react';
  import userEvent from '@testing-library/user-event';
  import { beforeEach, describe, expect, it, vi } from 'vitest';
  import { parseDeck } from '../../format';
  import { writeLog, type LogEvent } from '../../progress';
  import { addUnsaved, listUnsaved, putLog, resetDb, type LoadedDeck } from '../../store';
  import { DeckProgress } from './DeckProgress';

  const result = parseDeck('#deck:Words\n#columns:English|Hanzi\n#key:Hanzi\ntea|茶\nhello|你好\n', 'words.txt');
  if (!result.ok) throw new Error('fixture');
  const deck: LoadedDeck = { id: 'a-course/decks@main:hsk/words.txt', repo: { owner: 'a-course', repo: 'decks', branch: 'main' }, path: 'hsk/words.txt', url: 'https://example.org/words.txt', sha: null, deck: result.deck, fetchedAt: '2026-11-30T00:00:00Z' };
  const review = (time: string, key: string): LogEvent => ({ time, key, event: 'review', direction: 'English>Hanzi', grade: 'good' });

  beforeEach(async () => {
    await resetDb();
  });

  describe('a deck\'s progress in the Library (S25)', () => {
    it('kept on this device, with the count', async () => {
      await addUnsaved(deck.id, review('2026-12-01T09:00:00.000Z', '茶'));
      await addUnsaved(deck.id, review('2026-12-01T09:01:00.000Z', '你好'));
      render(<DeckProgress deck={deck} />);
      expect(await screen.findByText('Progress kept on this device (2 reviews)')).toBeTruthy();
    });

    it('committed: what waits to be saved, or that all is saved', async () => {
      await putLog(deck.id, [review('2026-11-20T09:00:00.000Z', '茶')], 'a'.repeat(40));
      const view = render(<DeckProgress deck={deck} />);
      expect(await screen.findByText('Progress saved to GitHub')).toBeTruthy();
      view.unmount();
      await addUnsaved(deck.id, review('2026-12-01T09:00:00.000Z', '茶'));
      render(<DeckProgress deck={deck} />);
      expect(await screen.findByText('1 review not saved yet')).toBeTruthy();
    });

    it('says how many cards\' history no longer matches the deck', async () => {
      await addUnsaved(deck.id, review('2026-12-01T09:00:00.000Z', '再见'));
      render(<DeckProgress deck={deck} />);
      expect(await screen.findByText('History for 1 card no longer matches this deck: a key or a prompt side was changed outside the editor.')).toBeTruthy();
    });

    it('exports the log as words.reviews.tsv', async () => {
      const events = [review('2026-12-01T09:00:00.000Z', '茶')];
      await addUnsaved(deck.id, events[0] as LogEvent);
      const blobs: Blob[] = [];
      URL.createObjectURL = vi.fn((blob: Blob) => {
        blobs.push(blob);
        return 'blob:progress';
      });
      URL.revokeObjectURL = vi.fn();
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
        expect(this.download).toBe('words.reviews.tsv');
      });
      render(<DeckProgress deck={deck} />);
      await userEvent.click(await screen.findByRole('button', { name: 'Export progress' }));
      await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
      expect(await blobs[0]?.text()).toBe(writeLog(events));
    });

    it('imports a .tsv, merging, and names the lines it couldn\'t read', async () => {
      await addUnsaved(deck.id, review('2026-12-01T09:00:00.000Z', '茶'));
      render(<DeckProgress deck={deck} />);
      const file = new File([writeLog([review('2026-12-01T09:00:00.000Z', '茶'), review('2026-12-02T09:00:00.000Z', '你好')]) + 'oops\n'], 'words.reviews.tsv');
      await userEvent.upload(await screen.findByLabelText('Import progress'), file);
      expect(await screen.findByText('Imported 1 event. 1 line couldn\'t be read (line 3).')).toBeTruthy();
      expect(await screen.findByText('Progress kept on this device (2 reviews)')).toBeTruthy();
      expect(await listUnsaved(deck.id)).toHaveLength(2);
    });
  });
  ```

- [ ] **Step 2: Run them; watch them fail.** `make test ARGS=src/ui/settings/ReviewSettings.test.tsx`:
  FAIL, `Unable to find a label with the text of: New cards a day`. `make test
  ARGS=src/ui/progress/DeckProgress.test.tsx`: FAIL, `Error: Cannot find module './DeckProgress'`.
- [ ] **Step 3: Write the code.** `src/ui/progress/DeckProgress.tsx`:

  ```tsx
  // A deck's progress in the Library: saved to GitHub, waiting to be saved, or kept on this device;
  // how many cards' history no longer matches the deck; and the log exported or imported as .tsv.
  import { useEffect, useState, type ChangeEvent } from 'react';
  import { exportProgress, importProgress, loadReviewLogs, logPath, progressOf, unmatchedHistory } from '../../progress';
  import type { LoadedDeck } from '../../store';

  interface Info {
    committed: boolean;
    unsavedReviews: number;
    unmatched: number;
  }

  const reviews = (n: number) => `${n} ${n === 1 ? 'review' : 'reviews'}`;

  async function readInfo(deck: LoadedDeck): Promise<Info> {
    const progress = await progressOf(deck);
    const events = (await loadReviewLogs([deck])).get(deck.id) ?? [];
    return { ...progress, unmatched: unmatchedHistory(deck.deck, events) };
  }

  export function DeckProgress({ deck }: { deck: LoadedDeck }) {
    const [info, setInfo] = useState<Info | null>(null);
    const [note, setNote] = useState<string | null>(null);
    const [round, setRound] = useState(0);

    useEffect(() => {
      let live = true;
      void readInfo(deck).then((next) => live && setInfo(next));
      return () => {
        live = false;
      };
    }, [deck, round]);

    const exportIt = async () => {
      const text = await exportProgress(deck);
      const url = URL.createObjectURL(new Blob([text], { type: 'text/tab-separated-values;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = logPath(deck.path).split('/').pop() ?? 'progress.reviews.tsv';
      link.click();
      URL.revokeObjectURL(url);
    };

    const importIt = async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) return;
      const { added, problems } = await importProgress(deck, await file.text());
      const skipped = problems.length > 0 ? ` ${problems.length} ${problems.length === 1 ? 'line' : 'lines'} couldn't be read (line ${problems.map((p) => p.line).join(', ')}).` : '';
      setNote(`Imported ${added} ${added === 1 ? 'event' : 'events'}.${skipped}`);
      setRound(round + 1);
    };

    if (info === null) return null;
    const state = info.committed
      ? info.unsavedReviews > 0 ? `${reviews(info.unsavedReviews)} not saved yet` : 'Progress saved to GitHub'
      : `Progress kept on this device${info.unsavedReviews > 0 ? ` (${reviews(info.unsavedReviews)})` : ''}`;
    return (
      <div className="deck-progress" role="group" aria-label={`Progress: ${deck.deck.settings.deck}`}>
        <span className="note">{state}</span>
        {info.unmatched > 0 && (
          <span className="note">{`History for ${info.unmatched} ${info.unmatched === 1 ? 'card' : 'cards'} no longer matches this deck: a key or a prompt side was changed outside the editor.`}</span>
        )}
        <button type="button" className="btn small" onClick={() => void exportIt()}>Export progress</button>
        <label className="btn small">
          Import progress
          <input type="file" accept=".tsv,text/tab-separated-values" className="visually-hidden" onChange={(event) => void importIt(event)} />
        </label>
        {note !== null && <span className="note" role="status">{note}</span>}
      </div>
    );
  }
  ```

  In `src/ui/settings/SettingsPage.tsx`, replace (the number field is uncontrolled, so it can be
  cleared and retyped; only whole numbers from 0 to 999 are saved)

  ```tsx
        <fieldset>
          <legend>Theme</legend>
  ```

  with

  ```tsx
        <h3>Review</h3>
        <label className="lbl" htmlFor="new-per-day">New cards a day</label>
        <input
          id="new-per-day"
          type="number"
          min={0}
          max={999}
          step={1}
          defaultValue={settings.newPerDay}
          onChange={(event) => {
            const n = Number(event.target.value);
            if (event.target.value !== '' && Number.isInteger(n) && n >= 0 && n <= 999) change({ newPerDay: n });
          }}
        />
        <label className="lbl" htmlFor="retention">Target retention</label>
        <input id="retention" type="range" min={70} max={99} step={1} value={Math.round(settings.retention * 100)} onChange={(event) => change({ retention: Number(event.target.value) / 100 })} />
        <output htmlFor="retention">{`${Math.round(settings.retention * 100)}%`}</output>
        <p className="note">How likely you are to remember a card when it comes due. Higher means more reviews; 90% suits most people.</p>
        <label className="opt">
          <input type="checkbox" checked={settings.autoSave} onChange={(event) => change({ autoSave: event.target.checked })} />
          <span>
            Save progress automatically
            <small>Commits your reviews beside each deck at most every 5 minutes and when a session ends. Off: only Save does.</small>
          </span>
        </label>
        <fieldset>
          <legend>Theme</legend>
  ```

  In `src/ui/library/LibraryPage.tsx`, replace

  ```tsx
  import { errorMessage } from './messages';
  ```

  with

  ```tsx
  import { errorMessage } from './messages';
  import { DeckProgress } from '../progress/DeckProgress';
  ```

  and

  ```tsx
            <span className="note">{` · ${loaded.deck.cards.length} cards · ${loaded.path}`}</span>
  ```

  with

  ```tsx
            <span className="note">{` · ${loaded.deck.cards.length} cards · ${loaded.path}`}</span>
            <DeckProgress deck={loaded} />
  ```

- [ ] **Step 4: Run the checks; they pass.** `make check`: the suite, the suite again under `TZ=UTC`, lint (`tsc --noEmit`, ESLint), the leak scan, the build and the browser tests.
- [ ] **Step 5: Commit.** Write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"`:

  ```text
  feat(ui): 🤖 set Review's limits, and show, export and import each deck's progress

  Settings gains new cards a day, target retention and auto save. Each deck in the Library
  says whether its progress is saved to GitHub, waiting, or kept on this device, how many cards'
  history no longer matches it after a rename outside the editor, and exports or imports the log as
  .tsv, merging (S25).

  New tests failed first with: Unable to find a label with the text of: New cards a day

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 14
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then `git add src/ui/progress/DeckProgress.tsx src/ui/progress/DeckProgress.test.tsx src/ui/settings/SettingsPage.tsx src/ui/settings/ReviewSettings.test.tsx src/ui/library/LibraryPage.tsx`, `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`, and
  `git log -1 --format='%(trailers)'`, which must show the `Plan:` line.
- [ ] **Step 6: Review, look forward, close.**

  Tier 2: Matt Pocock's `code-review` from `TASK_BASE`, its two axes in two subagents, given this task, its scenario rows and the spec; fix Critical and Important; at most one re-review, only if a fix changed behaviour beyond its finding. Say at dispatch: "Tier 2; two-axis code-review."

  Each finding gets file and line, why, the fix, a severity and a decision (fix now, the phase-end list, or Dan). Grep the docs for every name this task renamed or removed, and for "not yet", "planned", "unverified" where it touched.

  Forward: Phase 3's Import page and Phase 5's editor show decks too; if they list a deck they can reuse `<DeckProgress>`. Check their listings for the Library's rows.

  Docs: the README (if it lists features) and the Guide's "how decks work" if it mentions progress; the spec's S25 row gains `src/ui/progress/DeckProgress.test.tsx` as proof.

  Close, in its own commit: tick this task's boxes, set **Now** to the next task, add any "Built differently" note and "Ruling:" lines, put deferred findings on the phase-end list, fill this task's scenarios in the spec's Phase and task column and set their status to `built`. The message:

  ```text
  docs(plan): 🤖 close Task 14: Review's settings, and each deck's progress in the Library

  Drift: <how the build departed from the plan, and why; or "none">
  Rulings: <each ruling: what was decided, why, what it costs if wrong; or "none">
  Phase-end: <findings deferred to the phase-end list, each with its severity and file; or "none">
  Forward: <later tasks or phases the forward review changed, and how; or "none">
  Tier: 2
  Rounds: <the reviews and re-reviews run; "self-review (no subagent tool)" when so>
  Findings: <Critical n, Important n, Minor n, and what became of each>

  Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Task 14
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  ```

  Then the ledger line `Task 14: complete (commits <base7>..<close7>, review clean)` (or `, <K> parked`) in `.superpowers/sdd/2026-11-30-flashcards-phase-2/progress.md`. CI: the task is closed once a run on its closing commit, or a later one on the branch, is green; a red run reopens it (`docs(plan): 🤖 reopen Task 14: CI red`).

***

### Task 15: Phase end

Each step is one box and ends with its own commit, `docs(plan): 🤖 phase end step K: <what it did>`,
with the trailer `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Phase end`, which ticks the box and sets **Now** to the next step
(`**Now:** Phase end, step K: <title>.`). The first unticked box is where a resumed session starts.
Read the skill's `references/phase-end.md` before step 1.

- [ ] **1. The final whole-branch review:** Matt Pocock's two-axis `code-review` from
  `git merge-base main HEAD`, with the security checklist over Tasks 2–5 and 10 (secrets,
  permissions, network exposure, failing closed, injection, logging); then one fix dispatch and one
  scoped re-review, with a ruling on whatever is left. Each fix is its own commit.
- [ ] **2. The rest of the ledger copied into the plan:** whatever
  `.superpowers/sdd/2026-11-30-flashcards-phase-2/progress.md` holds that no closing commit carries,
  under its task, before superpowers deletes its workspace.
- [ ] **3. The phase-end council:** four read-only reviewers (goal fit and scenarios, reliability,
  security, simplicity) on the whole branch, the report committed first in
  `docs/superpowers/plans/2026-11-30-flashcards-phase-2-end-council.md`; each claim checked against
  the code; each finding a severity and a decision.
- [ ] **4. The phase-end list worked through:** each row fixed in its own commit at its tier, or
  moved to the spec's Later with a reason. Missing docs written now: the About page's line on what
  leaves the device names the sign-in; `docs/architecture.md`'s diagrams turn this phase's parts
  solid (`src/github`'s token and commits, `src/progress`, `src/store`'s unsaved reviews, Review)
  and its interfaces match the code.
- [ ] **5. The forward look:** Phases 3–6's plans rewritten to fit what was built (Phase 5's editor
  save and `rename`/`rename-side` lines, Phase 6's reminders over `loadReviewLogs` and
  `buildReview`); each change named in the commit.
- [ ] **6. The retro:** `docs/superpowers/plans/2026-11-30-flashcards-phase-2-retro.md`, its four
  parts, the metrics tallied from the closing commits, and the retuning rules applied to Phase 3's
  tiers.
- [ ] **7. A dated `CHANGELOG.md` entry,** and the spec's status line: `Phase 2 PR open (#N)`, the
  number filled in once step 8 opens the PR.
- [ ] **8. The PR:** title `chore(repo): 🤖 merge Phase 2: Sign-in and spaced repetition`; the body
  summarises each task, the council's findings and the retro's link, lists every file the leak
  check couldn't scan, and ends `Plan: docs/superpowers/plans/2026-11-30-flashcards-phase-2.md Phase end`; the scans, then `gh pr create`, as the
  skill's *The PR* gives them. Fully vibed: merge once CI is green and the phase end is done, with
  `gh pr merge <N> --merge --match-head-commit <sha>`, never squash, rebase, `--admin` or
  `--delete-branch`.
- [ ] **9. After the merge:** the Pages URL (the spec's *Intent* gives it) serves the new build:
  open it at `#/signin` and see the sign-in form, then `#/study?mode=review`; the status line's
  `merged` entry comes with Phase 3's start.

***

## Phase-end list

| Source task | Severity | File | Status |
|---|---|---|---|

