import { useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { historyIndex } from '../layouts/shell';

/**
 * A sheet or dialog kept in the page's history entry, as the menu is (RootLayout):
 * opening it adds an entry, so the phone's back button closes it (LIB 3.4, 3.8).
 * What it shows is stored under `key` in the location state, so it must be plain
 * data (a story id, a small object). Switching from one open sheet to another
 * replaces the entry; closing goes back to the entry before it.
 *
 * Returns [the open value or null, open, close].
 */
export function useHistoryOverlay<T>(key: string) {
  const location = useLocation();
  const navigate = useNavigate();
  const state = (location.state ?? null) as Record<string, unknown> | null;
  const value = (state?.[key] ?? null) as T | null;

  // close() can run from a callback made before the sheet closed (a save that
  // answers after back was pressed). It reads what is open now, and goes back
  // at most once per entry, so it never leaves the page.
  const live = useRef({ value, key: location.key, state, here: location.pathname + location.search });
  const closedAt = useRef<string | null>(null);
  useLayoutEffect(() => {
    live.current = { value, key: location.key, state, here: location.pathname + location.search };
  });

  const open = (next: T) => {
    const now = live.current;
    navigate(now.here, { replace: now.value !== null, state: { ...now.state, [key]: next } });
  };

  const close = () => {
    const now = live.current;
    if (now.value === null || closedAt.current === now.key) return;
    closedAt.current = now.key;
    if (historyIndex() > 0) {
      navigate(-1);
    } else {
      // The tab opened here (a reload or a shared link): nothing to go back to.
      const rest = { ...now.state };
      delete rest[key];
      navigate(now.here, { replace: true, state: rest });
    }
  };

  return [value, open, close] as const;
}
