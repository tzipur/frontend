import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, vi } from 'vitest';
import { act, cleanup } from '@testing-library/react';
import toast from 'react-hot-toast';
import i18n from '../i18n';
import { resetSupabaseMock } from './supabaseMock';
import { recoverySession } from '../lib/recoverySession';

vi.mock('../lib/supabase', () => import('./supabaseMock'));
vi.mock('framer-motion', () => import('./framerMotionMock'));
// The wake-up ping would reach the real backend from jsdom.
vi.mock('../api/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/api')>()),
  pingServer: vi.fn(),
}));

// jsdom lacks these browser APIs.
if (!window.matchMedia) {
  window.matchMedia = (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  });
}

class NoopObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() { return []; }
}
if (!('ResizeObserver' in window)) {
  Object.assign(window, { ResizeObserver: NoopObserver });
}
if (!('IntersectionObserver' in window)) {
  Object.assign(window, { IntersectionObserver: NoopObserver });
}
if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => {};
}

beforeEach(() => {
  resetSupabaseMock();
  // A recovery session is module state; each test starts without one.
  recoverySession.release();
});

afterEach(() => {
  // Toasts live in a module-level store, so one test's toasts would show in the next.
  act(() => toast.remove());
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  vi.useRealTimers();
  // A test that chose English leaves the next one in Hebrew.
  if (i18n.language !== 'he') void i18n.changeLanguage('he');
});
