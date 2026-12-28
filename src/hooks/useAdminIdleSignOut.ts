import { useEffect, useRef } from 'react';
import { logOutAndReload } from '../lib/account';
import { ADMIN_IDLE_MS, loginFor } from '../lib/admin';

/** The input that counts as activity for the 30-minute sign-out (ADM 2.3). */
const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'mousemove', 'wheel', 'scroll', 'touchstart'] as const;
const IDLE_CHECK_MS = 30_000;

/**
 * 30 minutes with no input while a staff account is signed in: sign out on
 * this device, then Login, back to `here` after (ADM 2.3). The admin frame
 * runs it, and so does the app's frame, so a staff account left open on the
 * main page doesn't stay one menu tap from the admin pages.
 */
export function useAdminIdleSignOut(here: string, enabled: boolean) {
  const lastInput = useRef(0);
  const target = useRef(here);
  useEffect(() => {
    target.current = here;
  }, [here]);
  useEffect(() => {
    if (!enabled) return;
    lastInput.current = Date.now();
    const touch = () => {
      lastInput.current = Date.now();
    };
    for (const name of ACTIVITY_EVENTS) window.addEventListener(name, touch, { passive: true, capture: true });
    const timer = window.setInterval(() => {
      if (Date.now() - lastInput.current >= ADMIN_IDLE_MS) {
        window.clearInterval(timer);
        void logOutAndReload(loginFor(target.current));
      }
    }, IDLE_CHECK_MS);
    return () => {
      for (const name of ACTIVITY_EVENTS) window.removeEventListener(name, touch, { capture: true });
      window.clearInterval(timer);
    };
  }, [enabled]);
}
