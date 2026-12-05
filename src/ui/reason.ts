// The words for a refusal, said the same way everywhere: an error's own message (a store that
// refused, the browser's DOMException included; another tab's newer version, SupersededError; a
// file the browser can't read), else the value as text. Duck-typed, since a DOMException isn't
// always an Error, and its name before the message says nothing to a learner (Task 14's review,
// standards M5).
export function reasonOf(error: unknown): string {
  return typeof error === 'object' && error !== null && 'message' in error ? String(error.message) : String(error);
}
