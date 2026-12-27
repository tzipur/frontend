import { useEffect, useSyncExternalStore } from 'react';
import { useBlocker, type Blocker } from 'react-router-dom';

/**
 * Leave guards (KIDS 3.1.1, PROF 3.7): a screen with unsaved changes stops
 * back, a menu item and the Android back button with the leave dialog. The
 * count of screens holding changes also tells the logout dialog to warn
 * (PROF 3.4).
 */
let holders = 0;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Whether the screen behind holds unsaved changes. */
export function useHasUnsavedChanges(): boolean {
  return useSyncExternalStore(subscribe, () => holders > 0, () => false);
}

/**
 * Blocks leaving the page while `dirty`. Opening or closing the menu stays on
 * the page and isn't blocked. Show the returned blocker with <LeaveDialog>.
 */
export function useLeaveGuard(dirty: boolean): Blocker {
  useEffect(() => {
    if (!dirty) return;
    holders += 1;
    notify();
    return () => {
      holders -= 1;
      notify();
    };
  }, [dirty]);
  return useBlocker(({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname);
}
