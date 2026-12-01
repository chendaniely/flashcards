import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { watchAppUpdates } from './appUpdate';
import * as notices from './notices';

type Options = { onNeedRefresh?: () => void; onNeedReload?: () => void };

let options: Options;
let update: ReturnType<typeof vi.fn>;
let serviceWorker: EventTarget & { getRegistration: ReturnType<typeof vi.fn> };
let registration: { waiting: object | null };
let reload: ReturnType<typeof vi.fn>;

/** The notice showing now. */
const shown = () => {
  const { result } = renderHook(() => notices.useNotice());
  return result.current;
};

/** Presses the banner's Reload on the app-update notice. */
const press = (spy: MockInstance<typeof notices.announceAppUpdate>) => spy.mock.calls.at(-1)?.[0]();

beforeEach(() => {
  update = vi.fn(async () => undefined);
  registration = { waiting: {} };
  serviceWorker = Object.assign(new EventTarget(), { getRegistration: vi.fn(async () => registration) });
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
    expect(shown()).toBe('app-update');
    expect(reload).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it("the plugin's own reload never runs", () => {
    options.onNeedRefresh?.();
    options.onNeedReload?.();
    expect(reload).not.toHaveBeenCalled();
  });

  it('reloads the tab whose Reload was pressed once the new worker controls it, once, even if the plugin announced twice', async () => {
    const announce = vi.spyOn(notices, 'announceAppUpdate');
    options.onNeedRefresh?.();
    options.onNeedRefresh?.();
    press(announce);
    await vi.waitFor(() => expect(update).toHaveBeenCalledWith(true));
    expect(reload).not.toHaveBeenCalled();
    serviceWorker.dispatchEvent(new Event('controllerchange'));
    expect(reload).toHaveBeenCalledOnce();
  });

  it('I1: a tab that began with no worker shows stale-app when another tab applies the update, and never reloads by itself', () => {
    // The plugin calls onNeedReload only in a tab that began under a worker, so it isn't called here.
    options.onNeedRefresh?.();
    serviceWorker.dispatchEvent(new Event('controllerchange'));
    expect(shown()).toBe('stale-app');
    expect(reload).not.toHaveBeenCalled();
  });

  it('B1: a Reload press with no version left waiting reloads at once, and leaves nothing armed to reload the tab later', async () => {
    const announce = vi.spyOn(notices, 'announceAppUpdate');
    options.onNeedRefresh?.();
    registration.waiting = null;
    press(announce);
    await vi.waitFor(() => expect(reload).toHaveBeenCalledOnce());
    expect(update).not.toHaveBeenCalled();
    // A later version applied from another tab: this tab says so, and doesn't reload by itself.
    serviceWorker.dispatchEvent(new Event('controllerchange'));
    expect(reload).toHaveBeenCalledOnce();
    expect(shown()).toBe('stale-app');
  });
});
