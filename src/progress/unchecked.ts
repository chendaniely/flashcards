// The decks whose last Export couldn't reach GitHub to check the repo's log (Phase 2 Q&A R20), by
// deck id, kept in memory outside the page, as the Library's refresh statuses are (refreshes.ts):
// the Library's line goes on saying the log wasn't checked, and names no file to commit in its
// place, whatever reloads the decks meanwhile (an offline Refresh, a tick, a paste, a Remove, another
// page), until a later refreshLogs checks that deck's log (Task 14's re-review, N1). A reload of the
// app forgets the marks.

let marked: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();

function setMarked(next: ReadonlySet<string>): void {
  marked = next;
  for (const listener of listeners) listener();
}

/** Marks a deck whose Export couldn't reach GitHub to check its log. */
export function markUnchecked(deckId: string): void {
  if (!marked.has(deckId)) setMarked(new Set([...marked, deckId]));
}

/** refreshLogs' end: the decks given that it didn't name as not checked had their log checked, so their marks go. */
export function clearChecked(deckIds: string[], missed: string[]): void {
  const named = new Set(missed);
  const checked = deckIds.filter((id) => marked.has(id) && !named.has(id));
  if (checked.length > 0) setMarked(new Set([...marked].filter((id) => !checked.includes(id))));
}

/** The decks marked now: the same set until a mark changes, so React's useSyncExternalStore can read it. */
export function uncheckedDecks(): ReadonlySet<string> {
  return marked;
}

/** Calls the listener whenever a mark changes; returns its unsubscribe. */
export function subscribeUnchecked(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Tests: forgets every mark. */
export function forgetUnchecked(): void {
  setMarked(new Set());
}
