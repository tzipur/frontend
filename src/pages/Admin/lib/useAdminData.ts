import { useCallback, useEffect, useRef, useState } from 'react';
import type { AdminResult } from '../../../api/admin';
import { useAdminShell } from './shell';

/**
 * Loads one admin answer whenever `key` changes, and again on reload(). A
 * failed load keeps what the page showed and reports the failure with a
 * נסו שוב that loads again (ADM 3.2-3.4), or runs `retry` when given (a page
 * whose parts load apart reloads them all). Nothing is cached or kept on the
 * device (ADM 2.3).
 */
export function useAdminData<T>(
  load: () => Promise<AdminResult<T>>,
  key: string,
  { retry }: { retry?: () => void } = {},
) {
  const { fail } = useAdminShell();
  const [data, setData] = useState<T | null>(null);
  const [attempt, setAttempt] = useState(0);
  /** The key and attempt of the last answer; the page is loading until it matches both. */
  const [answered, setAnswered] = useState<{ key: string; attempt: number } | null>(null);
  const latest = useRef({ load, fail, retry });

  useEffect(() => {
    latest.current = { load, fail, retry };
  });

  const reload = useCallback(() => setAttempt((count) => count + 1), []);

  useEffect(() => {
    // A newer load, or the page closed, makes this answer stale.
    let live = true;
    void latest.current.load().then((result) => {
      if (!live) return;
      setAnswered({ key, attempt });
      if (result.ok) setData(result.data);
      else latest.current.fail(result.failure, { retry: latest.current.retry ?? reload });
    });
    return () => {
      live = false;
    };
  }, [key, attempt, reload]);

  const loading = answered?.key !== key || answered.attempt !== attempt;
  return { data, loading, reload };
}
