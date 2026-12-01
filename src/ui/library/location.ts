// Where a repo deck lives: its id in the store and the URL its relative media resolve against.
// The Library and the editor both use this, so a deck has one id however it was opened.
import { defaultBranch, rawUrl, type RepoRef } from '../../github';
import type { LoadedDeck } from '../../store';

export async function deckLocation(ref: RepoRef, path: string): Promise<{ id: string; url: string; branch: string }> {
  const branch = ref.branch ?? (await defaultBranch(ref));
  return { id: `${ref.owner}/${ref.repo}@${branch}:${path}`, url: rawUrl({ ...ref, branch }, path), branch };
}

/** The store-id prefix of a repo's decks on a branch: "owner/repo@branch:". */
export function repoPrefix(ref: RepoRef, branch: string): string {
  return `${ref.owner}/${ref.repo}@${branch}:`;
}

/** True when a repo path is inside the ref's folder (or the ref names no folder). */
export function inFolder(ref: RepoRef, path: string): boolean {
  const folder = ref.folder?.replace(/^\/+|\/+$/g, '');
  return !folder || path.startsWith(`${folder}/`);
}

/** True when a Library entry covers a stored deck: the same repo, its branch (any, when the entry names none), inside its folder. */
export function covers(ref: RepoRef, loaded: LoadedDeck): boolean {
  return loaded.repo?.owner === ref.owner && loaded.repo.repo === ref.repo && (!ref.branch || loaded.repo.branch === ref.branch) && inFolder(ref, loaded.path);
}
