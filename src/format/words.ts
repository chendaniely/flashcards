// Words the app says about numbers, one helper everywhere, so nothing says "1 cards" (the Phase 3
// start council's simplicity 4).

/** "1 card", "3 cards": a count and its noun, plural unless the count is 1. */
export function count(n: number, noun: string, nouns = `${noun}s`): string {
  return `${n} ${n === 1 ? noun : nouns}`;
}
