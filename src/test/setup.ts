// Runs before every test file: an in-memory IndexedDB (fake-indexeddb) for src/store, React Testing
// Library unmounting what a test rendered, and no real network. A test that needs GitHub stubs
// fetch with the fake (src/test/fake-github.ts); without one, fetch rejects, and the test fails
// even when the code under test swallows the error (council security F8).
import 'fake-indexeddb/auto';
import { cleanup, configure } from '@testing-library/react';
import { afterAll, afterEach, beforeEach, expect } from 'vitest';

// findBy and waitFor give up after 5 s, not Testing Library's 1 s: page tests run many times slower
// with six suites at once, which is why each test has 20 s (start council reliability 10).
configure({ asyncUtilTimeout: 5000 });

let unstubbed: string[] = [];

/** fetch while no test has stubbed its own: it rejects, naming the fake, and records the request. */
const guard = Object.assign(
  async (input: RequestInfo | URL): Promise<Response> => {
    const url = input instanceof Request ? input.url : String(input);
    unstubbed.push(url);
    throw new Error(`A unit test reached for the network (${url}): stub fetch with the fake GitHub (src/test/fake-github.ts).`);
  },
  { unitTestGuard: true as const },
);

// In place before anything in the file runs, so its module scope and beforeAll are covered too (a
// per-test stub started only at the first beforeEach); vitest's unstubGlobals puts back what it
// found here, the guard, before each test, after a test's own stub.
globalThis.fetch = guard as typeof fetch;

beforeEach(() => {
  unstubbed = [];
});

afterEach(() => {
  cleanup();
  expect(unstubbed, 'requests made with no fetch stubbed (use the fake GitHub)').toEqual([]);
});

afterAll(() => {
  expect(unstubbed, 'requests made after the last test with no fetch stubbed (use the fake GitHub)').toEqual([]);
});
