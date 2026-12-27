import { useCallback, useState } from 'react';
import { DEFAULT_VIEW, type LibraryView } from './libraryView';

/** Kept while the app stays open, per screen and user; never saved to the device (LIB 2.4). */
const views = new Map<string, LibraryView>();

export type ViewUpdate = LibraryView | ((view: LibraryView) => LibraryView);

/**
 * The search, sort and filters of one screen: the library (05), or one shelf
 * (06). `key` names the screen and the user, so one parent never sees
 * another's search on a shared device.
 */
export function useLibraryView(key: string): [LibraryView, (update: ViewUpdate) => void] {
  const [, render] = useState(0);
  const setView = useCallback((update: ViewUpdate) => {
    const before = views.get(key) ?? DEFAULT_VIEW;
    const next = typeof update === 'function' ? update(before) : update;
    if (next === before) return;
    views.set(key, next);
    render((count) => count + 1);
  }, [key]);
  return [views.get(key) ?? DEFAULT_VIEW, setView];
}

/** Sign-out and tests: every screen starts from the default again. */
export const resetLibraryViews = () => views.clear();
