// One home for what names a repo, a deck and a file (phase 1 end council, simplicity 2): store ids,
// the Library's entry keys, media keys, the API's repo path, and how a path is encoded into a URL
// and read back. Every other module builds these here, so a deck has one id however it was reached
// and a key one shape wherever it is made. Owner and repo stay as written in ids (GitHub's answer,
// or the learner's typing); repoKey, sameRepo and entryKey read them in any case, as GitHub does.
// Pure: no requests.
import type { RepoRef } from './types';

type RepoName = Pick<RepoRef, 'owner' | 'repo'>;

/** "owner/repo", as written: a label for people. An answer kept per repo is keyed by repoKey (simplicity 2). */
export function repoName(ref: RepoName): string {
  return `${ref.owner}/${ref.repo}`;
}

/** "owner/repo" in lower case: the key for answers kept per repo, since GitHub's names ignore case. */
export function repoKey(ref: RepoName): string {
  return repoName(ref).toLowerCase();
}

/** True when two refs name one repo, in any case. */
export function sameRepo(a: RepoRef, b: RepoRef): boolean {
  return repoKey(a) === repoKey(b);
}

/** The API's path for a repo: "/repos/owner/repo", each name percent-encoded. */
export function repoApiPath(ref: RepoName): string {
  return `/repos/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.repo)}`;
}

/** The store-id prefix of a repo's decks on a branch: "owner/repo@branch:". */
export function repoPrefix(ref: RepoName, branch: string): string {
  return `${repoName(ref)}@${branch}:`;
}

/** A repo deck's id in the store: "owner/repo@branch:hsk1/ch3.txt". */
export function deckId(ref: RepoName, branch: string, path: string): string {
  return `${repoPrefix(ref, branch)}${path}`;
}

/** The id of a deck kept on this device only: "local:words.txt", for a name isLocalName takes. */
export function localDeckId(fileName: string): string {
  return `local:${fileName}`;
}

/** The most characters a local deck's name holds: a file name with its folders, never a file's worth (the Phase 2 end council's security F1). */
export const MAX_LOCAL_NAME = 1_000;

/**
 * A C0 or C1 control character, or a mark, embedding, override or isolate that turns the text's
 * direction (U+061C, U+200E, U+200F, U+202A to U+202E, U+2066 to U+2069): one in a name reorders
 * what the Library shows after it.
 */
const CONTROL_OR_DIRECTION = /[\p{Cc}؜‎‏‪-‮⁦-⁩]/u;

/**
 * localDeckId's rule: a name the app makes a deck kept on this device under, a paste's file name or an
 * imported deck's path. A safeSegments path (no \, or empty, . or .. folder) of at most MAX_LOCAL_NAME
 * characters, with no C0 or C1 control character and no mark that turns the text's direction, so a
 * progress file can't keep progress under a name the app never makes (the Phase 2 end council's
 * security F1; the wave 4a reviews: spec M3, standards M3). safeSegments, which repo paths use too,
 * stays as it was.
 */
export function isLocalName(name: string): boolean {
  return name.length > 0 && name.length <= MAX_LOCAL_NAME && safeSegments(name) && !CONTROL_OR_DIRECTION.test(name);
}

/** A deck id's path: "owner/repo@main:hsk1/ch3.txt" → "hsk1/ch3.txt"; "local:words.csv" → "words.csv". No owner, repo or branch name holds a ":". */
export function deckPathOf(id: string): string {
  return id.slice(id.indexOf(':') + 1);
}

/**
 * A repo deck id's repo and branch, as written in it: "owner/repo@main:hsk1/ch3.txt" → owner, repo
 * and "main"; null for a deck kept on this device only ("local:…"). No owner or repo name holds a
 * "/", "@" or ":", and no branch a ":" (safeBranch), so the id alone says it: progress whose deck is
 * no longer on the device has nothing else to go on (Task 9's review, standards I1).
 */
export function deckRepoOf(id: string): { owner: string; repo: string; branch: string } | null {
  const match = /^([^/@:]+)\/([^/@:]+)@([^:]+):/.exec(id);
  if (!match) return null;
  const [, owner = '', repo = '', branch = ''] = match;
  return { owner, repo, branch };
}

/**
 * A deck's identity, from its id: the repo in any case, as sameRepo reads it, and the branch and path
 * as written; a local id as it is. Ids with one key name one deck, so progress another device kept
 * under the repo typed in another case finds this device's deck (Task 9a's review, standards I4).
 */
export function deckKey(id: string): string {
  const repo = deckRepoOf(id);
  return repo === null ? id : `${repoKey(repo)}@${repo.branch}:${deckPathOf(id)}`;
}

// GitHub's owner and repo names, as the Library's repo box takes them (LibraryPage.tsx's parseRepoInput).
const OWNER_NAME = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/;
const REPO_NAME = /^[A-Za-z0-9._-]+$/;

/**
 * True when text is a deck id this app could have made: `local:` and a name isLocalName takes, or
 * `owner/repo@branch:path` with GitHub's owner and repo names, a safeBranch branch and a safeSegments
 * path. A progress file's #deck lines are read with it, so a file the app didn't write can't keep
 * progress under an id no deck has (Task 9a's review, standards I5; the Phase 2 end council's
 * security F1).
 */
export function isDeckId(id: string): boolean {
  if (id.startsWith('local:')) return isLocalName(id.slice('local:'.length));
  const repo = deckRepoOf(id);
  if (repo === null) return false;
  const named = OWNER_NAME.test(repo.owner) && REPO_NAME.test(repo.repo) && repo.repo !== '.' && repo.repo !== '..';
  return named && safeBranch(repo.branch) && safeSegments(deckPathOf(id));
}

/** A Library entry's key: its repo in any case, its branch and its folder as typed. Two entries with one key are one entry. */
export function entryKey(ref: RepoRef): string {
  return `${repoKey(ref)}@${ref.branch ?? ''}:${ref.folder ?? ''}`;
}

/** A path with each segment percent-encoded and its slashes kept: for a URL, or a key no two paths share. */
export function encodePath(path: string): string {
  return path.split('/').map(encodeURIComponent).join('/');
}

/** True when every segment of a path is a name: none empty, "." or "..", and no backslash or control character anywhere. */
export function safeSegments(path: string): boolean {
  for (const char of path) {
    const code = char.charCodeAt(0);
    if (char === '\\' || code < 0x20 || code === 0x7f) return false;
  }
  return path.split('/').every((segment) => segment !== '' && segment !== '.' && segment !== '..');
}

/** True when a branch a learner types is safeSegments' and holds no ":": git forbids one in a ref, and deckId, deckPathOf and entryKey use it as their separator. */
export function safeBranch(branch: string): boolean {
  return safeSegments(branch) && !branch.includes(':');
}

/**
 * A relative path read back from the encoded end of a URL (any ?query or #fragment cut off): null
 * when a % escape is malformed or the decoded path fails safeSegments, so it can't climb out of
 * the place it was found in (council S3).
 */
export function decodePath(encoded: string): string | null {
  try {
    const path = encoded.split(/[?#]/)[0].split('/').map(decodeURIComponent).join('/');
    return safeSegments(path) ? path : null;
  } catch {
    return null;
  }
}

/**
 * The media key of a repo's file: `owner/repo@branch:path#sha`, every part percent-encoded (the
 * path's slashes kept), so no two files share one (council S3). No `#…` when the SHA isn't known
 * yet; no `@…` when the ref names no branch, which mediaPrefixes uses for every branch at once.
 */
export function mediaKey(repo: RepoRef, path: string, sha: string | null): string {
  const branch = repo.branch === undefined ? '' : `@${encodeURIComponent(repo.branch)}`;
  return `${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.repo)}${branch}:${encodePath(path)}${sha ? `#${encodeURIComponent(sha)}` : ''}`;
}

/** The media key of a file beside a deck kept on this device only: `local:<deck id>:<path>`. */
export function localMediaKey(deckId: string, path: string): string {
  return `local:${deckId}:${encodePath(path)}`;
}

/** The key prefixes of a repo's media: on the ref's branch, or on every branch when it names none. */
export function mediaPrefixes(repo: RepoRef): string[] {
  const repoOnly = mediaKey({ owner: repo.owner, repo: repo.repo }, '', null); // "owner/repo:"
  return repo.branch === undefined ? [repoOnly, `${repoOnly.slice(0, -1)}@`] : [mediaKey(repo, '', null)];
}

/**
 * True when a media key is one of the repo's files, on the ref's branch or on every branch when it
 * names none (mediaPrefixes): the owner and repo read in any case, as sameRepo reads them, and the
 * branch and path as written. Keys keep the repo as written, so a key range alone would miss a
 * second spelling. GitHub's owner and repo names are ASCII, so their encoded form lower-cases as
 * they do.
 */
export function isRepoMedia(key: string, repo: RepoRef): boolean {
  const name = mediaKey({ owner: repo.owner, repo: repo.repo }, '', null).slice(0, -1); // "owner/repo", encoded
  return key.slice(0, name.length).toLowerCase() === name.toLowerCase() && mediaPrefixes(repo).some((prefix) => key.startsWith(prefix.slice(name.length), name.length));
}

/**
 * The branch and path of a store id when it is one of the repo's decks, the repo in any case as
 * sameRepo reads it; null for any other id ("local:…", another repo). Read from the id alone, so
 * Remove can find a repo's decks without reading one (start council reliability 6).
 */
export function inRepo(id: string, ref: Pick<RepoRef, 'owner' | 'repo'>): { branch: string; path: string } | null {
  const prefix = `${repoKey(ref)}@`;
  if (id.slice(0, prefix.length).toLowerCase() !== prefix) return null;
  const rest = id.slice(prefix.length);
  const colon = rest.indexOf(':');
  return colon < 0 ? null : { branch: rest.slice(0, colon), path: rest.slice(colon + 1) };
}

/**
 * The identity of a file in a checkout: the repo in any case, the branch as written, the path in any
 * case, since a Mac or Windows checkout holds `Ch3.reviews.tsv` and `ch3.reviews.tsv` as one file.
 * Two decks whose logs share one are flagged (council R7).
 */
export function fileKey(ref: Pick<RepoRef, 'owner' | 'repo'>, branch: string, path: string): string {
  return `${repoKey(ref)}@${branch}:${path.toLowerCase()}`;
}
