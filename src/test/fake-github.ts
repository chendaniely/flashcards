// A stateful stand-in for api.github.com, shared by the unit tests (`vi.stubGlobal('fetch',
// github.fetch)`) and the browser tests (e2e/fake-github.ts routes the page through `handle`). It
// answers the reads src/github makes: the repo, trees, contents, blobs, the branch ref and commits.
// Phase 2 adds sign-in, private repos and the Git Data API writes to this same class. Test-only:
// nothing in the app imports it.
import { createHash, randomUUID } from 'node:crypto';

export interface FakeFile { path: string; text?: string; bytes?: Buffer }
/** `fork` names the repo this one was forked from: GitHub's answer for the repo then says so, with that parent. */
export interface FakeRepo { owner: string; repo: string; branch: string; files: FakeFile[]; fork?: { owner: string; repo: string } }
export interface FakeResponse { status: number; body: unknown; headers?: Record<string, string> }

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
  private readonly repos = new Map<string, RepoState>();
  private readonly blobs = new Map<string, Buffer>();
  private readonly trees = new Map<string, Tree>();
  private readonly commitObjects = new Map<string, CommitObject>();
  private readonly answers = new Map<string, FakeResponse>();

  constructor(opts: { repos: FakeRepo[] }) {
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
    request.headers.forEach((value, name) => {
      headers[name] = value;
    });
    const body = request.method === 'GET' ? null : await request.text();
    const res = this.handle(request.method, request.url, headers, body);
    return new Response(res.status === 204 ? null : JSON.stringify(res.body), {
      status: res.status,
      headers: { 'content-type': 'application/json', ...res.headers },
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

  /** The next request for exactly this path (no query) gets this answer, once: a 403, a 409, a truncated tree. */
  answer(path: string, response: FakeResponse): void {
    this.answers.set(path, response);
  }

  handle(method: string, url: string, headers: Record<string, string>, body: string | null): FakeResponse {
    void headers;
    void body;
    const u = new URL(url);
    if (u.origin !== 'https://api.github.com') throw new TypeError(`fake GitHub: no route to ${u.origin}`);
    this.requests.push(`${u.pathname}${u.search}`);
    const canned = this.answers.get(u.pathname);
    if (canned) {
      this.answers.delete(u.pathname);
      return canned;
    }
    const path = decodeURIComponent(u.pathname);
    const m = /^\/repos\/([^/]+)\/([^/]+)(\/.*)?$/.exec(path);
    if (!m || method !== 'GET') return notFound();
    const [, owner = '', repoName = '', rest = ''] = m;
    const state = this.repos.get(this.repoKey(owner, repoName));
    if (!state) return notFound();

    if (rest === '') {
      const { fork } = state.def;
      const parent = fork ? { parent: { name: fork.repo, full_name: `${fork.owner}/${fork.repo}`, owner: { login: fork.owner } } } : {};
      return { status: 200, body: { name: state.def.repo, full_name: `${state.def.owner}/${state.def.repo}`, private: false, default_branch: state.def.branch, fork: fork !== undefined, ...parent } };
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
        body: { type: 'file', name: filePath.split('/').pop(), path: filePath, sha, size: b.length, encoding: big ? 'none' : 'base64', content: big ? '' : b.toString('base64') },
      };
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
