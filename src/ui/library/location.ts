// Where a repo deck lives: its id in the store and the URL its relative media resolve against.
// The Library and the editor both use this, so a deck has one id however it was opened; the id's
// shape is src/github's deckId.
import { deckId, defaultBranch, rawUrl, sameRepo, type RepoRef } from '../../github';
import type { LoadedDeck } from '../../store';

export async function deckLocation(ref: RepoRef, path: string): Promise<{ id: string; url: string; branch: string }> {
  const branch = ref.branch ?? (await defaultBranch(ref));
  return { id: deckId(ref, branch, path), url: rawUrl({ ...ref, branch }, path), branch };
}

/** True when a repo path is inside the ref's folder (or the ref names no folder). */
export function inFolder(ref: RepoRef, path: string): boolean {
  const folder = ref.folder?.replace(/^\/+|\/+$/g, '');
  return !folder || path.startsWith(`${folder}/`);
}

/** True when a Library entry covers a stored deck: the same repo in any case, its branch (any, when the entry names none), inside its folder. */
export function covers(ref: RepoRef, loaded: Pick<LoadedDeck, 'repo' | 'path'>): boolean {
  return loaded.repo !== null && sameRepo(ref, loaded.repo) && (!ref.branch || loaded.repo.branch === ref.branch) && inFolder(ref, loaded.path);
}
