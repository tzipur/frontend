import { useEffect, useRef } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { logOutAndReload } from '../lib/account';
import { ADMIN_IDLE_MS, adminIdleExpired, loginFor } from '../lib/admin';
import { deviceStore } from '../lib/deviceStore';

/** The input that counts as activity for the 30-minute sign-out (ADM 2.3). */
const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'mousemove', 'wheel', 'scroll', 'touchstart'] as const;
const IDLE_CHECK_MS = 30_000;
/** How often input is written to the device's clock; the check needs it only to the minute. */
const SAVE_EVERY_MS = 10_000;

/**
 * 30 minutes with no input while a staff account is signed in: sign out on
 * this device, then Login, back to `here` after (ADM 2.3). The admin frame
 * runs it, and so does the app's frame, so a staff account left open on the
 * main page doesn't stay one menu tap from the admin pages.
 *
 * The last input is kept on the device (deviceStore), not only in memory: a
 * reload, or a tab closed and opened again hours later, signs out at once
 * instead of starting a new 30 minutes. Another tab's input counts too.
 */
export function useAdminIdleSignOut(here: string, enabled: boolean) {
  const { session } = useAuth();
  const live = useRef({ here, session });
  useEffect(() => {
    live.current = { here, session };
  }, [here, session]);
  useEffect(() => {
    if (!enabled) return;
    let done = false;
    let lastInput = Date.now();
    let saved = lastInput;
    const timer = window.setInterval(() => {
      const now = Date.now();
      // This tab's input, or the clock on the device (another tab's), whichever is later.
      if (now - Math.max(lastInput, deviceStore.getAdminLastInput(now) ?? 0) >= ADMIN_IDLE_MS) signOut();
    }, IDLE_CHECK_MS);
    function signOut() {
      if (done) return;
      done = true;
      window.clearInterval(timer);
      const { here: at } = live.current;
      void logOutAndReload(at === '/login' || at.startsWith('/login?') ? at : loginFor(at));
    }
    // Opened after 30 minutes away (a reload, a tab opened again): out now.
    if (adminIdleExpired(live.current.session, lastInput)) {
      signOut();
      return () => window.clearInterval(timer);
    }
    deviceStore.setAdminLastInput(lastInput);
    const touch = () => {
      lastInput = Date.now();
      if (lastInput - saved >= SAVE_EVERY_MS) {
        saved = lastInput;
        deviceStore.setAdminLastInput(lastInput);
      }
    };
    for (const name of ACTIVITY_EVENTS) window.addEventListener(name, touch, { passive: true, capture: true });
    return () => {
      for (const name of ACTIVITY_EVENTS) window.removeEventListener(name, touch, { capture: true });
      window.clearInterval(timer);
      // Leaving (the admin pages for the app's, or the other way): the frame that comes next reads it.
      if (!done && lastInput > saved) deviceStore.setAdminLastInput(lastInput);
    };
  }, [enabled]);
}
