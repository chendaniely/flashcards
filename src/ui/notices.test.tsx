import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { announceAppUpdate, NOTICE_TEXT, notify, reloadForNotice, useNotice, watchForTrouble } from './notices';

let report: (trouble: 'blocking' | 'blocked' | 'failed') => void = () => {};
vi.mock('../store', () => ({
  onDbTrouble: (listener: typeof report) => {
    report = listener;
    return () => {};
  },
}));

let stop: () => void;
beforeEach(() => {
  notify(null);
  stop = watchForTrouble();
});
afterEach(() => stop());

describe('database trouble becomes a notice', () => {
  it.each([
    ['blocking', 'update-ready'],
    ['blocked', 'close-other-tabs'],
    ['failed', 'storage-failed'],
  ] as const)('%s shows %s', (trouble, notice) => {
    const { result } = renderHook(() => useNotice());
    expect(result.current).toBeNull();
    act(() => report(trouble));
    expect(result.current).toBe(notice);
    expect(NOTICE_TEXT[notice].length).toBeGreaterThan(0);
  });
});

describe('a new version of the app waiting in the service worker', () => {
  it('shows a notice, and Reload applies it through the worker rather than only reloading', () => {
    const apply = vi.fn();
    const { result } = renderHook(() => useNotice());
    act(() => {
      announceAppUpdate(apply);
    });
    expect(result.current).toBe('app-update');
    expect(NOTICE_TEXT['app-update']).toMatch(/new version/i);
    act(() => reloadForNotice('app-update'));
    expect(apply).toHaveBeenCalledOnce();
  });
});
