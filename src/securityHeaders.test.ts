import { describe, expect, it } from 'vitest';
import vercel from '../vercel.json';
import indexHtml from '../index.html?raw';
import { API_BASE_URL } from './api/api';
import { TURNSTILE_SCRIPT_URL } from './lib/turnstile';

// SEC-08: the security headers production gets from vercel.json. The policy was
// checked in a browser against every page; these tests keep it from drifting.

const headers = Object.fromEntries(
  vercel.headers.find((rule) => rule.source === '/(.*)')!.headers.map((h) => [h.key, h.value]),
);
const directives = new Map(
  headers['Content-Security-Policy'].split(';').map((part) => {
    const [name, ...sources] = part.trim().split(/\s+/);
    return [name, sources] as const;
  }),
);
const sources = (name: string) => directives.get(name) ?? [];

describe('security headers (vercel.json)', () => {
  it('apply to every path', () => {
    expect(headers['Content-Security-Policy']).toBeTruthy();
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
  });

  it('allow scripts only from the app and Turnstile, never inline', () => {
    const turnstile = new URL(TURNSTILE_SCRIPT_URL).origin;
    expect(sources('script-src')).toEqual(["'self'", turnstile]);
    expect(sources('frame-src')).toEqual([turnstile]);
  });

  it('let the app reach its backend and Supabase', () => {
    expect(sources('connect-src')).toContain(new URL(API_BASE_URL).origin);
    const supabase = sources('connect-src').filter((s) => /^https:\/\/[a-z0-9]+\.supabase\.co$/.test(s));
    expect(supabase).toHaveLength(1);
    // Story pictures are signed URLs on the same project.
    expect(sources('img-src')).toContain(supabase[0]);
  });

  it('keep the page out of frames and plugins', () => {
    expect(sources('frame-ancestors')).toEqual(["'none'"]);
    expect(sources('object-src')).toEqual(["'none'"]);
    expect(sources('base-uri')).toEqual(["'self'"]);
  });
});

describe('index.html', () => {
  it('has no inline script, which the CSP would refuse', () => {
    const scripts = [...indexHtml.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
    expect(scripts.length).toBeGreaterThan(0);
    for (const [, attributes, body] of scripts) {
      expect(attributes).toMatch(/\bsrc=/);
      expect(body.trim()).toBe('');
    }
  });
});
