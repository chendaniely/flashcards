import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { watchAppUpdates } from './appUpdate';
import * as notices from './notices';

type Options = { onNeedRefresh?: () => void; onNeedReload?: () => void };

let options: Options;
let update: ReturnType<typeof vi.fn>;
let serviceWorker: EventTarget;
let reload: ReturnType<typeof vi.fn>;

/** The notice showing now. */
const shown = () => {
  const { result } = renderHook(() => notices.useNotice());
  return result.current;
};

beforeEach(() => {
  update = vi.fn(async () => undefined);
  serviceWorker = new EventTarget();
  reload = vi.fn();
  vi.stubGlobal('navigator', { serviceWorker });
  vi.stubGlobal('location', { reload });
  notices.notify(null);
  watchAppUpdates(((given: Options) => {
    options = given;
    return update;
  }) as never);
});
afterEach(() => notices.notify(null));

describe('the app owns every reload after a service worker update', () => {
  it('asks for a reload through the notice and never reloads on its own', () => {
    options.onNeedRefresh?.();
    expect(reload).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it('reloads the tab whose Reload was pressed once the new worker controls it, even if the tab began with no worker', () => {
    const notify = vi.spyOn(notices, 'announceAppUpdate');
    options.onNeedRefresh?.();
    notify.mock.calls[0][0]();
    expect(update).toHaveBeenCalledWith(true);
    expect(reload).not.toHaveBeenCalled();
    serviceWorker.dispatchEvent(new Event('controllerchange'));
    expect(reload).toHaveBeenCalledOnce();
  });

  it("another tab applying the update shows the stale-app notice there and doesn't reload it", () => {
    options.onNeedRefresh?.();
    options.onNeedReload?.();
    expect(shown()).toBe('stale-app');
    expect(reload).not.toHaveBeenCalled();
    serviceWorker.dispatchEvent(new Event('controllerchange'));
    expect(reload).not.toHaveBeenCalled();
  });
});
