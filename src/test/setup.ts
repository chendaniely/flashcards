// Runs before every test file: an in-memory IndexedDB (fake-indexeddb) for src/store, React Testing
// Library unmounting what a test rendered, and no real network. A test that needs GitHub stubs
// fetch with the fake (src/test/fake-github.ts); without one, fetch rejects, and the test fails
// even when the code under test swallows the error (council security F8).
import 'fake-indexeddb/auto';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, expect, vi } from 'vitest';

let unstubbed: string[] = [];

beforeEach(() => {
  unstubbed = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = input instanceof Request ? input.url : String(input);
      unstubbed.push(url);
      throw new Error(`A unit test reached for the network (${url}): stub fetch with the fake GitHub (src/test/fake-github.ts).`);
    }),
  );
});

afterEach(() => {
  cleanup();
  expect(unstubbed, 'requests made with no fetch stubbed (use the fake GitHub)').toEqual([]);
});
