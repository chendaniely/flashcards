// Runs before every test file: an in-memory IndexedDB (fake-indexeddb) for src/store, and React
// Testing Library unmounting what a test rendered.
import 'fake-indexeddb/auto';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => {
  cleanup();
});
