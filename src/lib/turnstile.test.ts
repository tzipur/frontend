import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';

type Turnstile = typeof import('./turnstile');

/** A stand-in for Cloudflare's window.turnstile that lets a test finish each challenge. */
function fakeTurnstile() {
  let options: Record<string, unknown> = {};
  const api = {
    render: vi.fn((_container: HTMLElement, given: Record<string, unknown>) => {
      options = given;
      return 'widget-1';
    }),
    execute: vi.fn(),
    reset: vi.fn(),
    remove: vi.fn(),
  };
  const run = (name: string, ...args: unknown[]) => (options[name] as (...a: unknown[]) => void)(...args);
  return {
    api,
    options: () => options,
    solve: (token: string) => run('callback', token),
    error: () => run('error-callback'),
    timeout: () => run('timeout-callback'),
  };
}

describe('useTurnstile', () => {
  // The script loads once per module, so each test gets a fresh copy.
  let mod: Turnstile;

  beforeEach(async () => {
    vi.resetModules();
    mod = await import('./turnstile');
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', 'site-key');
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    delete window.turnstile;
    document.head.querySelectorAll('script').forEach((script) => script.remove());
  });

  function setup({ container = true } = {}) {
    const hook = renderHook(() => mod.useTurnstile());
    if (container) hook.result.current.containerRef.current = document.createElement('div');
    return hook;
  }

  it('sends no CAPTCHA without a site key', async () => {
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', '');
    const { result } = setup();
    await expect(result.current.getToken()).resolves.toBeUndefined();
    expect(document.head.querySelector('script')).toBeNull();
  });

  it('fails when the container is not on the page', async () => {
    const { result } = setup({ container: false });
    await expect(result.current.getToken()).rejects.toBeInstanceOf(mod.CaptchaError);
  });

  it('renders an invisible widget once, runs it and resolves with the token', async () => {
    const fake = fakeTurnstile();
    window.turnstile = fake.api;
    const { result } = setup();

    const token = result.current.getToken();
    await vi.waitFor(() => expect(fake.api.execute).toHaveBeenCalledWith('widget-1'));
    expect(fake.api.render).toHaveBeenCalledWith(result.current.containerRef.current, expect.any(Object));
    expect(fake.options()).toMatchObject({ sitekey: 'site-key', appearance: 'interaction-only', execution: 'execute' });
    fake.solve('token-1');
    await expect(token).resolves.toBe('token-1');
  });

  it('resets the widget for the next token, since tokens are single-use', async () => {
    const fake = fakeTurnstile();
    window.turnstile = fake.api;
    const { result } = setup();

    const first = result.current.getToken();
    await vi.waitFor(() => expect(fake.api.execute).toHaveBeenCalledTimes(1));
    fake.solve('token-1');
    await first;

    const second = result.current.getToken();
    await vi.waitFor(() => expect(fake.api.execute).toHaveBeenCalledTimes(2));
    expect(fake.api.render).toHaveBeenCalledTimes(1);
    expect(fake.api.reset).toHaveBeenCalledWith('widget-1');
    fake.solve('token-2');
    await expect(second).resolves.toBe('token-2');
  });

  it.each([
    ['an error', 'error'],
    ['a timeout', 'timeout'],
  ] as const)('rejects on %s', async (_, outcome) => {
    const fake = fakeTurnstile();
    window.turnstile = fake.api;
    const { result } = setup();

    const token = result.current.getToken();
    await vi.waitFor(() => expect(fake.api.execute).toHaveBeenCalled());
    fake[outcome]();
    await expect(token).rejects.toBeInstanceOf(mod.CaptchaError);
  });

  it('rejects when the widget throws', async () => {
    const fake = fakeTurnstile();
    fake.api.render.mockImplementation(() => {
      throw new Error('bad sitekey');
    });
    window.turnstile = fake.api;
    const { result } = setup();
    await expect(result.current.getToken()).rejects.toBeInstanceOf(mod.CaptchaError);
  });

  it('rejects an older request when a new one starts', async () => {
    const fake = fakeTurnstile();
    window.turnstile = fake.api;
    const { result } = setup();

    const first = result.current.getToken();
    const firstCheck = expect(first).rejects.toBeInstanceOf(mod.CaptchaError);
    await vi.waitFor(() => expect(fake.api.execute).toHaveBeenCalledTimes(1));
    const second = result.current.getToken();
    await firstCheck;
    await vi.waitFor(() => expect(fake.api.execute).toHaveBeenCalledTimes(2));
    fake.solve('token-2');
    await expect(second).resolves.toBe('token-2');
  });

  it('removes the widget and rejects a waiting request on unmount', async () => {
    const fake = fakeTurnstile();
    window.turnstile = fake.api;
    const { result, unmount } = setup();

    const token = result.current.getToken();
    await vi.waitFor(() => expect(fake.api.execute).toHaveBeenCalled());
    unmount();
    expect(fake.api.remove).toHaveBeenCalledWith('widget-1');
    await expect(token).rejects.toBeInstanceOf(mod.CaptchaError);
  });

  describe('loading the script', () => {
    const script = () => document.head.querySelector<HTMLScriptElement>('script[src*="challenges.cloudflare.com"]');

    it('loads Cloudflare explicitly and continues once it is ready', async () => {
      const fake = fakeTurnstile();
      const { result } = setup();

      const token = result.current.getToken();
      await vi.waitFor(() => expect(script()).not.toBeNull());
      expect(script()!.src).toContain('render=explicit');
      window.turnstile = fake.api;
      script()!.dispatchEvent(new Event('load'));
      await vi.waitFor(() => expect(fake.api.execute).toHaveBeenCalled());
      fake.solve('token-1');
      await expect(token).resolves.toBe('token-1');
    });

    it('fails when the script does not load, and tries again on the next call', async () => {
      const { result } = setup();

      const first = result.current.getToken();
      await vi.waitFor(() => expect(script()).not.toBeNull());
      script()!.dispatchEvent(new Event('error'));
      await expect(first).rejects.toBeInstanceOf(mod.CaptchaError);
      expect(script()).toBeNull();

      void result.current.getToken().catch(() => {});
      await vi.waitFor(() => expect(script()).not.toBeNull());
    });

    it('fails when the script loads without defining turnstile', async () => {
      const { result } = setup();

      const token = result.current.getToken();
      await vi.waitFor(() => expect(script()).not.toBeNull());
      script()!.dispatchEvent(new Event('load'));
      await expect(token).rejects.toBeInstanceOf(mod.CaptchaError);
    });
  });
});
