import { useEffect } from 'react';
import { pingServer } from '../api/api';

/**
 * Wakes the backend before a screen needs it. Render's free plan stops the server after
 * 15 idle minutes, and it can take a minute to start again, longer than a call's timeout
 * (REG E-01). The ping on app load doesn't help a page left open that long, so screens
 * that are about to call the backend ping again when they open and whenever `key` changes.
 */
export function useWakeServer(key?: unknown) {
  useEffect(() => {
    pingServer();
  }, [key]);
}
