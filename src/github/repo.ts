// Reading public deck repos: the default branch, the file list, and file contents.
import { requestJson } from './client';
import { FileTooLargeError, NotFoundError, StatusError } from './errors';
import type { RepoFile, RepoRef } from './types';

/** This app's own repo, whose decks/ folder the Library always lists (bundled with the app). */
export const APP_REPO: RepoRef = { owner: 'chendaniely', repo: 'flashcards', branch: 'main', folder: 'decks' };

/** The largest file the app reads, deck or media. */
export const MAX_FILE_BYTES = 10_000_000;

const repoPath = (ref: RepoRef): string => `/repos/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.repo)}`;
const encodePath = (path: string): string => path.split('/').map(encodeURIComponent).join('/');

const branches = new Map<string, Promise<string>>();

/** The repo's default branch, asked once per repo per session. */
export function defaultBranch(ref: RepoRef): Promise<string> {
  const key = `${ref.owner}/${ref.repo}`.toLowerCase();
  let branch = branches.get(key);
  if (!branch) {
    branch = requestJson<{ default_branch: string }>(repoPath(ref)).then((repo) => repo.default_branch);
    branch.catch(() => branches.delete(key));
    branches.set(key, branch);
  }
  return branch;
}

/**
 * Every file in the repo's branch (the default one when the ref names none), inside its folder,
 * from one trees request. `truncated` is GitHub's word that the list is incomplete (a very large
 * repo), so a caller must not treat a missing file as deleted. An empty repo has no files.
 */
export async function listTree(ref: RepoRef): Promise<{ files: RepoFile[]; truncated: boolean }> {
  const branch = ref.branch ?? (await defaultBranch(ref));
  let tree: { tree: { path: string; type: string; sha: string; size?: number }[]; truncated?: boolean };
  try {
    tree = await requestJson(`${repoPath(ref)}/git/trees/${encodeURIComponent(branch)}?recursive=1`);
  } catch (error) {
    // GitHub answers 409 for a repo with no commits yet.
    if (error instanceof StatusError && error.status === 409) return { files: [], truncated: false };
    throw error;
  }
  const folder = ref.folder?.replace(/^\/+|\/+$/g, '');
  const prefix = folder ? `${folder}/` : '';
  const files = tree.tree
    .filter((entry) => entry.type === 'blob' && entry.path.startsWith(prefix))
    .map((entry) => ({ path: entry.path, sha: entry.sha, size: typeof entry.size === 'number' ? entry.size : Infinity }));
  return { files, truncated: tree.truncated === true };
}

/** listTree's files only. */
export async function listFiles(ref: RepoRef): Promise<RepoFile[]> {
  return (await listTree(ref)).files;
}

function fromBase64(base64: string): Uint8Array {
  const binary = atob(base64.replace(/\s/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/**
 * A file's bytes and blob SHA, through the contents API; files over 1 MB through the blobs API.
 * A file over MAX_FILE_BYTES is refused with FileTooLargeError before its bytes are asked for.
 */
export async function readBytes(ref: RepoRef, path: string): Promise<{ bytes: Uint8Array; sha: string }> {
  const query = ref.branch ? `?ref=${encodeURIComponent(ref.branch)}` : '';
  const file = await requestJson<{ type?: string; sha: string; size?: number; encoding?: string; content?: string }>(
    `${repoPath(ref)}/contents/${encodePath(path)}${query}`,
  );
  if (Array.isArray(file) || file.type !== 'file') throw new NotFoundError(`${path} isn't a file.`);
  // The size cap fails closed: a file that doesn't say how large it is is refused.
  if (typeof file.size !== 'number') throw new NotFoundError(`${path} didn't say how large it is.`);
  if (file.size > MAX_FILE_BYTES) throw new FileTooLargeError(path, file.size);
  let bytes: Uint8Array;
  if (file.encoding === 'base64' && file.content !== undefined) bytes = fromBase64(file.content);
  else {
    const blob = await requestJson<{ content: string }>(`${repoPath(ref)}/git/blobs/${encodeURIComponent(file.sha)}`);
    bytes = fromBase64(blob.content);
  }
  if (bytes.length > MAX_FILE_BYTES) throw new FileTooLargeError(path, bytes.length);
  return { bytes, sha: file.sha };
}

/** A text file (a deck), decoded as UTF-8, and its blob SHA. */
export async function readText(ref: RepoRef, path: string): Promise<{ text: string; sha: string }> {
  const { bytes, sha } = await readBytes(ref, path);
  return { text: new TextDecoder('utf-8').decode(bytes), sha };
}
