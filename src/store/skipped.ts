// What a refresh remembers about deck-extension files that did not read as decks, by git SHA, so an
// unchanged README or a flagged deck is not fetched again. One record per repo branch in the meta store.
import { repoKey, type RepoRef } from '../github';
import { openDb } from './db';

export interface SkippedMemo {
  sha: string;
  reason: string;
}

export type SkippedMemos = Record<string, SkippedMemo>;

/** A memo record's key: "skipped:" and the repo's store-id prefix on a branch (src/github's repoPrefix). */
const key = (prefix: string) => `skipped:${prefix}` as const;

export async function getSkipped(prefix: string): Promise<SkippedMemos> {
  return ((await (await openDb()).get('meta', key(prefix))) as SkippedMemos | undefined) ?? {};
}

export async function saveSkipped(prefix: string, memos: SkippedMemos): Promise<void> {
  await (await openDb()).put('meta', memos, key(prefix));
}

/**
 * Forgets a repo's memos on every branch, when the Library forgets the repo. The keys keep the repo as
 * written; they are read here in any case, as sameRepo reads a repo, so a repo the Library once spelled
 * two ways leaves no memo behind.
 */
export async function forgetSkipped(ref: Pick<RepoRef, 'owner' | 'repo'>): Promise<void> {
  const head = key(`${repoKey(ref)}@`); // "skipped:owner/repo@", in lower case
  const db = await openDb();
  for (const stored of await db.getAllKeys('meta')) {
    if (typeof stored === 'string' && stored.slice(0, head.length).toLowerCase() === head) await db.delete('meta', stored);
  }
}
