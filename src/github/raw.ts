// Where a repo's files live on raw.githubusercontent.com. Only names are built here: the app never
// fetches these URLs (relative media goes through the API, readBytes); they are the URLs a deck's
// relative links resolve against, and the keys media is stored under come from them.
import { decodePath, encodePath } from './ref';
import type { RepoRef } from './types';

/** "https://raw.githubusercontent.com/{owner}/{repo}/{branch}/": the root of a branch's files. */
export function rawPrefix(ref: RepoRef & { branch: string }): string {
  return `https://raw.githubusercontent.com/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.repo)}/${encodePath(ref.branch)}/`;
}

/** The raw URL of a file in a branch. */
export function rawUrl(ref: RepoRef & { branch: string }, path: string): string {
  return `${rawPrefix(ref)}${encodePath(path)}`;
}

/**
 * The repo path an absolute URL names, when it lies inside this branch's files; null for anything
 * else (another repo, another branch, a path that climbs out, or a malformed % escape).
 */
export function repoPathFromRawUrl(url: string, ref: RepoRef & { branch: string }): string | null {
  const prefix = rawPrefix(ref);
  return url.startsWith(prefix) ? decodePath(url.slice(prefix.length)) : null;
}
