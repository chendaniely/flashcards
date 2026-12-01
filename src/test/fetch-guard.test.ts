// Council security F8: no unit test reaches the network, during a test or in a file's beforeAll and
// afterAll. setup.ts puts a guard in place of fetch that rejects; a test's own
// vi.stubGlobal('fetch', …) replaces it, and vitest's unstubGlobals puts the guard back before the
// next test (not after the test: a late callback still meets that test's own stub).
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const guarded = () => (globalThis.fetch as typeof fetch & { unitTestGuard?: true }).unitTestGuard === true;

let beforeTheTests = false;
beforeAll(() => {
  beforeTheTests = guarded();
});

describe("the unit tests' fetch", () => {
  it('is the guard before any test of the file runs', () => {
    expect(beforeTheTests).toBe(true);
  });

  it("is a test's own stub while that test runs", () => {
    vi.stubGlobal('fetch', vi.fn());
    expect(guarded()).toBe(false);
  });

  it('is the guard again in the next test', () => {
    expect(guarded()).toBe(true);
  });
});

afterAll(() => {
  expect(guarded()).toBe(true);
});
