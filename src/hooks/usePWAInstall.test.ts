import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Hook = typeof import('./usePWAInstall');

/** A fresh copy of the module each test, so no offer leaks between tests. */
async function load(): Promise<Hook> {
  vi.resetModules();
  return import('./usePWAInstall');
}

function offer(outcome: 'accepted' | 'dismissed' = 'accepted') {
  const event = new Event('beforeinstallprompt', { cancelable: true });
  return Object.assign(event, {
    platforms: ['web'],
    prompt: vi.fn(() => Promise.resolve()),
    userChoice: Promise.resolve({ outcome, platform: 'web' }),
  });
}

describe('usePWAInstall', () => {
  let hook: Hook;
  beforeEach(async () => {
    hook = await load();
  });

  it('keeps an offer that came before any component mounted', () => {
    hook.listenForInstallOffer();
    const event = offer();
    window.dispatchEvent(event);

    const { result } = renderHook(() => hook.usePWAInstall());
    expect(result.current.isInstallable).toBe(true);
    expect(event.defaultPrevented).toBe(true);
  });

  it('keeps the offer when the component remounts', () => {
    hook.listenForInstallOffer();
    window.dispatchEvent(offer());

    renderHook(() => hook.usePWAInstall()).unmount();
    const { result } = renderHook(() => hook.usePWAInstall());
    expect(result.current.isInstallable).toBe(true);
  });

  it('shows the offer once, then hides the button', async () => {
    hook.listenForInstallOffer();
    const event = offer('dismissed');
    window.dispatchEvent(event);
    const { result } = renderHook(() => hook.usePWAInstall());

    await act(async () => {
      await result.current.promptInstall();
      await result.current.promptInstall();
    });
    expect(event.prompt).toHaveBeenCalledTimes(1);
    expect(result.current.isInstallable).toBe(false);
    expect(result.current.isInstalled).toBe(false);
  });

  it('marks the app installed when the parent accepts', async () => {
    hook.listenForInstallOffer();
    window.dispatchEvent(offer('accepted'));
    const { result } = renderHook(() => hook.usePWAInstall());

    await act(() => result.current.promptInstall());
    expect(result.current.isInstalled).toBe(true);
  });

  it('marks the app installed on appinstalled', () => {
    hook.listenForInstallOffer();
    window.dispatchEvent(offer());
    const { result } = renderHook(() => hook.usePWAInstall());

    act(() => {
      window.dispatchEvent(new Event('appinstalled'));
    });
    expect(result.current.isInstallable).toBe(false);
    expect(result.current.isInstalled).toBe(true);
  });

  it('knows the app is installed when it runs standalone', () => {
    const matchMedia = vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
    hook.listenForInstallOffer();
    const { result } = renderHook(() => hook.usePWAInstall());
    expect(result.current.isInstalled).toBe(true);
    matchMedia.mockRestore();
  });
});
