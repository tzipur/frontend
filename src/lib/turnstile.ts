import { useCallback, useEffect, useRef } from 'react';

/** Its origin must stay in script-src and frame-src of the CSP in vercel.json. */
export const TURNSTILE_SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

interface TurnstileApi {
  render(container: HTMLElement, options: Record<string, unknown>): string;
  execute(widgetId: string): void;
  reset(widgetId: string): void;
  remove(widgetId: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

/** No CAPTCHA token could be had (E-04). */
export class CaptchaError extends Error {
  constructor() {
    super('CAPTCHA failed');
    this.name = 'CaptchaError';
  }
}

let loading: Promise<TurnstileApi> | null = null;

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!loading) {
    loading = new Promise<TurnstileApi>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = TURNSTILE_SCRIPT_URL;
      script.async = true;
      const fail = () => {
        loading = null;
        script.remove();
        reject(new CaptchaError());
      };
      script.onload = () => (window.turnstile ? resolve(window.turnstile) : fail());
      script.onerror = fail;
      document.head.appendChild(script);
    });
  }
  return loading;
}

interface Pending {
  resolve: (token: string) => void;
  reject: (error: CaptchaError) => void;
}

/**
 * Cloudflare Turnstile in managed mode, invisible unless Cloudflare asks for a
 * click. Render `containerRef` once on the page; `getToken` runs a fresh
 * challenge each time, since tokens are single-use. Without a site key
 * (VITE_TURNSTILE_SITE_KEY) it resolves to undefined and no CAPTCHA is sent.
 * `action` names the form, for a backend that checks it (contact, PROF 4.2).
 */
export function useTurnstile(action?: string) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetRef = useRef<string | null>(null);
  const pendingRef = useRef<Pending | null>(null);

  useEffect(
    () => () => {
      if (widgetRef.current !== null) window.turnstile?.remove(widgetRef.current);
      widgetRef.current = null;
      pendingRef.current?.reject(new CaptchaError());
      pendingRef.current = null;
    },
    [],
  );

  const getToken = useCallback(async (): Promise<string | undefined> => {
    const sitekey: string | undefined = import.meta.env.VITE_TURNSTILE_SITE_KEY;
    if (!sitekey) return undefined;
    const container = containerRef.current;
    if (!container) throw new CaptchaError();
    const turnstile = await loadTurnstile();

    return new Promise<string>((resolve, reject) => {
      pendingRef.current?.reject(new CaptchaError());
      pendingRef.current = { resolve, reject };
      const settle = (token: string | null) => {
        const pending = pendingRef.current;
        pendingRef.current = null;
        if (token) pending?.resolve(token);
        else pending?.reject(new CaptchaError());
      };
      try {
        if (widgetRef.current === null) {
          widgetRef.current = turnstile.render(container, {
            sitekey,
            ...(action ? { action } : {}),
            appearance: 'interaction-only',
            execution: 'execute',
            callback: (token: string) => settle(token),
            'error-callback': () => settle(null),
            'timeout-callback': () => settle(null),
          });
        } else {
          turnstile.reset(widgetRef.current);
        }
        turnstile.execute(widgetRef.current);
      } catch {
        settle(null);
      }
    });
  }, [action]);

  return { containerRef, getToken };
}
