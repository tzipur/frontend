import { useSyncExternalStore } from 'react';

const root = () => document.documentElement;

function subscribe(onChange: () => void) {
  const watcher = new MutationObserver(onChange);
  watcher.observe(root(), { attributes: true, attributeFilter: ['class'] });
  return () => watcher.disconnect();
}

/** Dark mode is on: the `dark` class on the page root (public/theme.js, useDarkMode). Follows a change at once. */
export function useIsDark(): boolean {
  return useSyncExternalStore(subscribe, () => root().classList.contains('dark'), () => false);
}
