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

describe('which notice shows', () => {
  it.each(['update-ready', 'stale-app', 'app-update'] as const)('R3: storage-failed does not replace %s, whose reload is the fix', (first) => {
    const { result } = renderHook(() => useNotice());
    act(() => notify(first));
    act(() => report('failed'));
    expect(result.current).toBe(first);
  });

  it('R3: storage-failed shows when nothing that needs a reload is showing', () => {
    const { result } = renderHook(() => useNotice());
    act(() => notify('close-other-tabs'));
    act(() => report('failed'));
    expect(result.current).toBe('storage-failed');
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
